import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  buildSampleCafeUpiId,
  calculatePerPersonSplitAmount,
  isValidUpiVpa,
  normalizeUpiVpa,
} from '../lib/payments';
import type {
  Booking,
  BookingPaymentStatus,
  BookingStatus,
  Cafe,
  CafeReview,
  SeatLock,
  SnackOrderStatus,
  SquadShare,
  SquadShareStatus,
  SquadSplit,
  SquadSplitStatus,
  SquadSplitTargetMode,
  UserRole,
  UserSession,
  WeeklySettlement,
} from '../types/wasdo';

const PREFERRED_ROLE_KEY = 'wasdo_preferred_role';

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate?: unknown }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof value === 'string' && value.trim()) {
    return value;
  }
  return new Date().toISOString();
}

function clampString(val: string | undefined, maxLen: number): string {
  return (val || '').trim().slice(0, maxLen);
}

function stripUndefinedFields<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      result[key] = value;
    }
  }
  return result;
}

export function getPreferredRole(): UserRole {
  try {
    const saved = localStorage.getItem(PREFERRED_ROLE_KEY);
    return saved === 'owner' ? 'owner' : 'gamer';
  } catch {
    return 'gamer';
  }
}

export function setPreferredRole(role: UserRole): void {
  try {
    localStorage.setItem(PREFERRED_ROLE_KEY, role);
  } catch {
    // Ignore storage restrictions
  }
}

async function ensureUserProfileDoc(
  firebaseUser: User,
  requestedRole?: UserRole
): Promise<UserSession> {
  const userPath = `users/${firebaseUser.uid}`;
  const userRef = doc(db, 'users', firebaseUser.uid);

  let existingData: Record<string, unknown> | null = null;
  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      existingData = snap.data() as Record<string, unknown>;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  const email = clampString(firebaseUser.email || '', 254);
  const fallbackName =
    clampString(firebaseUser.displayName || '', 120) ||
    clampString(email.split('@')[0] || 'Wasdo User', 120);

  if (!existingData) {
    const role: UserRole = requestedRole || getPreferredRole();
    const avatar = clampString(firebaseUser.photoURL || '', 200000);
    const payload = stripUndefinedFields({
      uid: firebaseUser.uid,
      email,
      name: fallbackName,
      accountRole: role,
      phone: '',
      bio: '',
      avatarUrl: avatar || undefined,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    try {
      await setDoc(userRef, payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }

    setPreferredRole(role);
    return {
      uid: firebaseUser.uid,
      email,
      name: fallbackName,
      role,
      phone: '',
      bio: '',
      avatarUrl: avatar || '',
      isFirebaseAuth: true,
    };
  }

  const storedRole: UserRole =
    existingData.accountRole === 'owner' ? 'owner' : 'gamer';
  const finalRole: UserRole = requestedRole || storedRole;

  if (requestedRole && requestedRole !== storedRole) {
    try {
      await updateDoc(userRef, {
        accountRole: requestedRole,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, userPath);
    }
  }

  setPreferredRole(finalRole);
  return {
    uid: firebaseUser.uid,
    email: typeof existingData.email === 'string' ? existingData.email : email,
    name:
      typeof existingData.name === 'string' && existingData.name.trim()
        ? existingData.name
        : fallbackName,
    role: finalRole,
    phone: typeof existingData.phone === 'string' ? existingData.phone : '',
    bio: typeof existingData.bio === 'string' ? existingData.bio : '',
    avatarUrl:
      typeof existingData.avatarUrl === 'string'
        ? existingData.avatarUrl
        : firebaseUser.photoURL || '',
    isFirebaseAuth: true,
  };
}

export async function signInWithGoogleAccount(
  role: UserRole
): Promise<{ session: UserSession; isNewUser: boolean }> {
  setPreferredRole(role);
  const credential = await signInWithPopup(auth, googleProvider);
  const userRef = doc(db, 'users', credential.user.uid);

  let existed = false;
  try {
    const snap = await getDoc(userRef);
    existed = snap.exists();
  } catch {
    existed = false;
  }

  const session = await ensureUserProfileDoc(credential.user, role);
  return { session, isNewUser: !existed };
}

export function subscribeAuthState(
  callback: (state: { authReady: boolean; session: UserSession | null }) => void
): Unsubscribe {
  return onAuthStateChanged(auth, async (firebaseUser) => {
    if (!firebaseUser) {
      callback({ authReady: true, session: null });
      return;
    }

    try {
      const session = await ensureUserProfileDoc(firebaseUser);
      callback({ authReady: true, session });
    } catch (err) {
      console.error('Could not hydrate user profile:', err);
      callback({
        authReady: true,
        session: {
          uid: firebaseUser.uid,
          email: firebaseUser.email || '',
          name:
            firebaseUser.displayName ||
            (firebaseUser.email || 'Wasdo User').split('@')[0],
          role: getPreferredRole(),
          avatarUrl: firebaseUser.photoURL || '',
          isFirebaseAuth: true,
        },
      });
    }
  });
}

export async function signOutUserAccount(): Promise<void> {
  await signOut(auth);
}

export async function updateUserProfile(
  session: UserSession,
  updates: Partial<
    Pick<UserSession, 'name' | 'phone' | 'bio' | 'avatarUrl' | 'role'>
  >
): Promise<UserSession> {
  const uid = auth.currentUser?.uid || session.uid;
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  const nextName = clampString(updates.name ?? session.name, 120) || session.name;
  const nextPhone = clampString(updates.phone ?? session.phone, 24);
  const nextBio = clampString(updates.bio ?? session.bio, 240);
  const nextAvatar = clampString(updates.avatarUrl ?? session.avatarUrl, 200000);
  const nextRole: UserRole = updates.role ?? session.role;

  const updatePayload = stripUndefinedFields({
    name: nextName,
    phone: nextPhone,
    bio: nextBio,
    avatarUrl: nextAvatar,
    accountRole: nextRole,
    updatedAt: serverTimestamp(),
  });

  try {
    await updateDoc(userRef, updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }

  setPreferredRole(nextRole);
  return {
    ...session,
    name: nextName,
    phone: nextPhone,
    bio: nextBio,
    avatarUrl: nextAvatar,
    role: nextRole,
  };
}

// =============================================================================
// Cafes (Live Cloud Firestore Sync Across All Devices & Accounts)
// =============================================================================

function mapDocToCafe(docId: string, raw: Record<string, unknown>): Cafe {
  const pcSpecsRaw = (raw.pcSpecs || {}) as Record<string, unknown>;
  const payoutRaw = (raw.payoutDetails || {}) as Record<string, unknown>;
  const cafeName = typeof raw.name === 'string' ? raw.name : 'Gaming Cafe';
  const rawUpi = typeof payoutRaw.upiId === 'string' ? payoutRaw.upiId.trim() : '';
  const hasPcs = raw.hasPcs !== false;

  return {
    id: typeof raw.id === 'string' ? raw.id : docId,
    name: cafeName,
    city: typeof raw.city === 'string' ? raw.city : '',
    area: typeof raw.area === 'string' ? raw.area : '',
    address: typeof raw.address === 'string' ? raw.address : '',
    openHours: typeof raw.openHours === 'string' ? raw.openHours : '',
    description: typeof raw.description === 'string' ? raw.description : undefined,
    hasPcs,
    hourlyPcPrice: Number(raw.hourlyPcPrice) || 100,
    pcSpecs: {
      gpu: typeof pcSpecsRaw.gpu === 'string' ? pcSpecsRaw.gpu : '',
      cpu: typeof pcSpecsRaw.cpu === 'string' ? pcSpecsRaw.cpu : '',
      ram: typeof pcSpecsRaw.ram === 'string' ? pcSpecsRaw.ram : '',
      monitorHz: Number(pcSpecsRaw.monitorHz) || 144,
      monitorDetails:
        typeof pcSpecsRaw.monitorDetails === 'string'
          ? pcSpecsRaw.monitorDetails
          : undefined,
      pcCount: hasPcs ? Math.max(1, Number(pcSpecsRaw.pcCount) || 1) : 0,
    },
    hasConsoles: Boolean(raw.hasConsoles),
    consoles: Array.isArray(raw.consoles)
      ? (raw.consoles as Record<string, unknown>[]).map((c, idx) => ({
          id: typeof c.id === 'string' && c.id ? c.id : `con-${idx}`,
          name: typeof c.name === 'string' ? c.name : 'Console',
          pricePerHour: Math.max(1, Math.round(Number(c.pricePerHour) || 100)),
          extraPlayerPricePerHour: Math.max(
            0,
            Math.round(Number(c.extraPlayerPricePerHour) || 0)
          ),
          maxPlayersPerConsole: Math.max(
            1,
            Math.min(8, Math.round(Number(c.maxPlayersPerConsole) || 4))
          ),
          count: Math.max(1, Math.round(Number(c.count) || 1)),
        }))
      : [],
    hasRacingSims: Boolean(raw.hasRacingSims),
    racingSims: Array.isArray(raw.racingSims)
      ? (raw.racingSims as Record<string, unknown>[]).map((s, idx) => ({
          id: typeof s.id === 'string' && s.id ? s.id : `sim-${idx}`,
          name: typeof s.name === 'string' ? s.name : 'Racing Sim',
          wheelbaseSpec:
            typeof s.wheelbaseSpec === 'string' ? s.wheelbaseSpec : 'Direct Drive Wheel',
          motionAndDisplay:
            typeof s.motionAndDisplay === 'string'
              ? s.motionAndDisplay
              : 'Cockpit + Ultrawide Display',
          pricePerHour: Math.max(1, Math.round(Number(s.pricePerHour) || 250)),
          count: Math.max(1, Math.round(Number(s.count) || 1)),
        }))
      : [],
    hasVrRigs: Boolean(raw.hasVrRigs),
    vrRigs: Array.isArray(raw.vrRigs)
      ? (raw.vrRigs as Record<string, unknown>[]).map((v, idx) => ({
          id: typeof v.id === 'string' && v.id ? v.id : `vr-${idx}`,
          name: typeof v.name === 'string' ? v.name : 'VR Rig',
          headsetSpec:
            typeof v.headsetSpec === 'string' ? v.headsetSpec : 'Standalone / PCVR Headset',
          playSpace:
            typeof v.playSpace === 'string' ? v.playSpace : 'Roomscale Tracked Bay',
          pricePerHour: Math.max(1, Math.round(Number(v.pricePerHour) || 300)),
          count: Math.max(1, Math.round(Number(v.count) || 1)),
        }))
      : [],
    snacks: Array.isArray(raw.snacks) ? (raw.snacks as Cafe['snacks']) : [],
    payoutDetails: {
      payoutMethod: 'upi',
      accountHolderName:
        typeof payoutRaw.accountHolderName === 'string' &&
        payoutRaw.accountHolderName.trim()
          ? payoutRaw.accountHolderName
          : cafeName,
      upiId: rawUpi ? normalizeUpiVpa(rawUpi) : buildSampleCafeUpiId(cafeName),
    },
    imageUrl: typeof raw.imageUrl === 'string' ? raw.imageUrl : undefined,
    galleryImages: Array.isArray(raw.galleryImages)
      ? raw.galleryImages
          .filter((img): img is string => typeof img === 'string' && img.length > 0)
          .slice(0, 6)
      : undefined,
    specsProofImageUrl:
      typeof raw.specsProofImageUrl === 'string'
        ? raw.specsProofImageUrl
        : undefined,
    specsVerified: Boolean(raw.specsVerified || raw.specsProofImageUrl),
    ownerId: typeof raw.ownerId === 'string' ? raw.ownerId : '',
    isListed: raw.isListed !== false,
    createdAt: timestampToIso(raw.createdAt),
  };
}

function sanitizeCafeMutableFields(cafe: Cafe): Record<string, unknown> {
  const hasPcs = cafe.hasPcs !== false;
  const pcSpecs = stripUndefinedFields({
    gpu: clampString(cafe.pcSpecs.gpu, 120) || (hasPcs ? 'Gaming GPU' : 'N/A (No PC Zone)'),
    cpu: clampString(cafe.pcSpecs.cpu, 120) || (hasPcs ? 'Gaming CPU' : 'N/A (No PC Zone)'),
    ram: clampString(cafe.pcSpecs.ram, 60) || (hasPcs ? '16GB' : 'N/A'),
    monitorHz: Math.max(60, Math.min(1000, Math.round(Number(cafe.pcSpecs.monitorHz) || 144))),
    monitorDetails: cafe.pcSpecs.monitorDetails
      ? clampString(cafe.pcSpecs.monitorDetails, 120)
      : undefined,
    pcCount: hasPcs
      ? Math.max(1, Math.min(500, Math.round(Number(cafe.pcSpecs.pcCount) || 1)))
      : 0,
  });

  const normalizedUpi = normalizeUpiVpa(
    cafe.payoutDetails.upiId || buildSampleCafeUpiId(cafe.name)
  );
  const payoutDetails = stripUndefinedFields({
    payoutMethod: 'upi',
    accountHolderName:
      clampString(cafe.payoutDetails.accountHolderName, 120) ||
      clampString(cafe.name, 120),
    upiId: clampString(normalizedUpi, 100),
  });

  const consoles = (cafe.consoles || []).slice(0, 50).map((c) => ({
    id: clampString(c.id, 80) || `con-${Date.now()}`,
    name: clampString(c.name, 80),
    pricePerHour: Math.max(1, Math.min(50000, Math.round(Number(c.pricePerHour) || 100))),
    extraPlayerPricePerHour: Math.max(
      0,
      Math.min(10000, Math.round(Number(c.extraPlayerPricePerHour) || 0))
    ),
    maxPlayersPerConsole: Math.max(
      1,
      Math.min(8, Math.round(Number(c.maxPlayersPerConsole) || 4))
    ),
    count: Math.max(1, Math.min(50, Math.round(Number(c.count) || 1))),
  }));

  const racingSims = (cafe.racingSims || []).slice(0, 50).map((s, idx) => ({
    id: clampString(s.id, 80) || `sim-${Date.now()}-${idx}`,
    name: clampString(s.name, 80) || `Racing Sim #${idx + 1}`,
    wheelbaseSpec:
      clampString(s.wheelbaseSpec, 120) || 'Direct Drive Wheel + Pedals',
    motionAndDisplay:
      clampString(s.motionAndDisplay, 120) || 'Cockpit + Ultrawide Display',
    pricePerHour: Math.max(1, Math.min(50000, Math.round(Number(s.pricePerHour) || 250))),
    count: Math.max(1, Math.min(50, Math.round(Number(s.count) || 1))),
  }));

  const vrRigs = (cafe.vrRigs || []).slice(0, 50).map((v, idx) => ({
    id: clampString(v.id, 80) || `vr-${Date.now()}-${idx}`,
    name: clampString(v.name, 80) || `VR Rig #${idx + 1}`,
    headsetSpec:
      clampString(v.headsetSpec, 120) || 'Meta Quest 3 / PCVR Headset',
    playSpace:
      clampString(v.playSpace, 120) || 'Roomscale Tracked Bay',
    pricePerHour: Math.max(1, Math.min(50000, Math.round(Number(v.pricePerHour) || 300))),
    count: Math.max(1, Math.min(50, Math.round(Number(v.count) || 1))),
  }));

  const snacks = (cafe.snacks || []).slice(0, 60).map((s) =>
    stripUndefinedFields({
      id: clampString(s.id, 80) || `snk-${Date.now()}`,
      name: clampString(s.name, 80),
      category: s.category,
      price: Math.max(1, Math.min(20000, Math.round(Number(s.price) || 50))),
      description: s.description ? clampString(s.description, 160) : undefined,
      inStock: s.inStock !== false,
    })
  );

  const safeImageUrl =
    cafe.imageUrl && cafe.imageUrl.length <= 250000 ? cafe.imageUrl : undefined;

  const safeGalleryImages = (cafe.galleryImages || [])
    .filter(
      (img): img is string =>
        typeof img === 'string' && img.length > 0 && img.length <= 150000
    )
    .slice(0, 6);

  const safeSpecsProofUrl =
    cafe.specsProofImageUrl && cafe.specsProofImageUrl.length <= 250000
      ? cafe.specsProofImageUrl
      : undefined;

  return stripUndefinedFields({
    name: clampString(cafe.name, 120),
    city: clampString(cafe.city, 80),
    area: clampString(cafe.area, 80),
    address: clampString(cafe.address || `${cafe.area}, ${cafe.city}`, 240),
    openHours: clampString(cafe.openHours || '10:00 AM – 11:00 PM', 80),
    description: cafe.description ? clampString(cafe.description, 600) : undefined,
    hasPcs,
    hourlyPcPrice: Math.max(1, Math.min(50000, Math.round(Number(cafe.hourlyPcPrice) || 100))),
    pcSpecs,
    hasConsoles: Boolean(cafe.hasConsoles && consoles.length > 0),
    consoles,
    hasRacingSims: Boolean(cafe.hasRacingSims && racingSims.length > 0),
    racingSims,
    hasVrRigs: Boolean(cafe.hasVrRigs && vrRigs.length > 0),
    vrRigs,
    snacks,
    payoutDetails,
    imageUrl: safeImageUrl,
    galleryImages: safeGalleryImages,
    specsProofImageUrl: safeSpecsProofUrl,
    specsVerified: Boolean(safeSpecsProofUrl || cafe.specsVerified),
    isListed: true,
  });
}

export function subscribeListedCafes(
  onData: (cafes: Cafe[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'cafes';
  const q = query(
    collection(db, path),
    where('isListed', '==', true),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const cafes = snapshot.docs
        .map((d) => mapDocToCafe(d.id, d.data() as Record<string, unknown>))
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      onData(cafes);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export async function createCafeInCloud(cafe: Cafe): Promise<Cafe> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Please sign in with Google to register a gaming cafe.');
  }

  const safeId = clampString(cafe.id, 128).replace(/[^a-zA-Z0-9_-]/g, '') || `cafe-${Date.now()}`;
  const path = `cafes/${safeId}`;
  const mutable = sanitizeCafeMutableFields(cafe);

  const payload = {
    ...mutable,
    id: safeId,
    ownerId: uid,
    isListed: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'cafes', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return {
    ...cafe,
    id: safeId,
    ownerId: uid,
    isListed: true,
    createdAt: new Date().toISOString(),
  };
}

export async function updateCafeInCloud(cafe: Cafe): Promise<Cafe> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Please sign in with Google to update your cafe.');
  }

  const path = `cafes/${cafe.id}`;
  const mutable = sanitizeCafeMutableFields(cafe);

  try {
    await updateDoc(doc(db, 'cafes', cafe.id), {
      ...mutable,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  return cafe;
}

export async function deleteCafeInCloud(cafeId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Please sign in with Google to delete your cafe.');
  }

  const path = `cafes/${cafeId}`;
  try {
    await deleteDoc(doc(db, 'cafes', cafeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// =============================================================================
// Bookings & Zero-PII SeatLocks (Live Cloud Firestore Sync)
// =============================================================================

function mapDocToBooking(docId: string, raw: Record<string, unknown>): Booking {
  return {
    id: typeof raw.id === 'string' ? raw.id : docId,
    passCode: typeof raw.passCode === 'string' ? raw.passCode : 'WSD-0000',
    cafeId: typeof raw.cafeId === 'string' ? raw.cafeId : '',
    cafeOwnerId: typeof raw.cafeOwnerId === 'string' ? raw.cafeOwnerId : undefined,
    cafeName: typeof raw.cafeName === 'string' ? raw.cafeName : 'Gaming Cafe',
    cafeLocation: typeof raw.cafeLocation === 'string' ? raw.cafeLocation : '',
    gamerId: typeof raw.gamerId === 'string' ? raw.gamerId : undefined,
    gamerName: typeof raw.gamerName === 'string' ? raw.gamerName : 'Gamer',
    gamerPhone: typeof raw.gamerPhone === 'string' ? raw.gamerPhone : '',
    stationType:
      raw.stationType === 'console' ||
      raw.stationType === 'racing_sim' ||
      raw.stationType === 'vr' ||
      raw.stationType === 'mixed'
        ? raw.stationType
        : 'pc',
    stationLabel: typeof raw.stationLabel === 'string' ? raw.stationLabel : '',
    seatAssigned: typeof raw.seatAssigned === 'string' ? raw.seatAssigned : '',
    selectedSeats: Array.isArray(raw.selectedSeats)
      ? (raw.selectedSeats as string[])
      : [],
    quantity: Number(raw.quantity) || 1,
    customerCount:
      typeof raw.customerCount === 'number' && Number.isFinite(raw.customerCount)
        ? Math.max(1, Math.min(100, Math.round(raw.customerCount)))
        : undefined,
    hourlyRate: Number(raw.hourlyRate) || 100,
    date: typeof raw.date === 'string' ? raw.date : '',
    timeSlot: typeof raw.timeSlot === 'string' ? raw.timeSlot : '',
    durationHours: Number(raw.durationHours) || 1,
    stationSubtotal: Number(raw.stationSubtotal) || 0,
    snacks: Array.isArray(raw.snacks) ? (raw.snacks as Booking['snacks']) : [],
    snacksSubtotal: Number(raw.snacksSubtotal) || 0,
    loyaltyRewardSnackId:
      typeof raw.loyaltyRewardSnackId === 'string'
        ? raw.loyaltyRewardSnackId
        : undefined,
    loyaltyRewardSnackName:
      typeof raw.loyaltyRewardSnackName === 'string'
        ? raw.loyaltyRewardSnackName
        : undefined,
    loyaltyDiscountAmount:
      typeof raw.loyaltyDiscountAmount === 'number'
        ? raw.loyaltyDiscountAmount
        : undefined,
    platformFee: Number(raw.platformFee) || 5,
    cafePlatformFee:
      typeof raw.cafePlatformFee === 'number' && Number.isFinite(raw.cafePlatformFee)
        ? Math.max(0, Math.round(raw.cafePlatformFee))
        : undefined,
    cafePayoutAmount: Number(raw.cafePayoutAmount) || 0,
    totalAmount: Number(raw.totalAmount) || 5,
    amountPaidNow: Number(raw.amountPaidNow) || 5,
    balanceDueAtCafe: Number(raw.balanceDueAtCafe) || 0,
    cafeBalanceSettled: Boolean(raw.cafeBalanceSettled),
    paymentId: typeof raw.paymentId === 'string' ? raw.paymentId : '',
    platformFeeUtr:
      typeof raw.platformFeeUtr === 'string' ? raw.platformFeeUtr : undefined,
    cafePaymentUtr:
      typeof raw.cafePaymentUtr === 'string' ? raw.cafePaymentUtr : undefined,
    paymentStatus:
      raw.paymentStatus === 'paid' ||
      raw.paymentStatus === 'pay_at_cafe' ||
      raw.paymentStatus === 'pending_verification'
        ? raw.paymentStatus
        : undefined,
    paymentMode: raw.paymentMode === 'pay_at_cafe' ? 'pay_at_cafe' : 'direct_upi',
    paymentMethod:
      raw.paymentMethod === 'card' || raw.paymentMethod === 'wallet'
        ? raw.paymentMethod
        : 'upi',
    paymentDetail: typeof raw.paymentDetail === 'string' ? raw.paymentDetail : '',
    bookingStatus:
      raw.bookingStatus === 'checked-in' ||
      raw.bookingStatus === 'completed' ||
      raw.bookingStatus === 'cancelled'
        ? raw.bookingStatus
        : 'confirmed',
    snackStatus:
      raw.snackStatus === 'pending' ||
      raw.snackStatus === 'preparing' ||
      raw.snackStatus === 'delivered'
        ? raw.snackStatus
        : 'none',
    createdAt: timestampToIso(raw.createdAt),
  };
}

export function subscribeUserBookings(
  uid: string,
  onData: (bookings: Booking[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const gamerMap = new Map<string, Booking>();
  const ownerMap = new Map<string, Booking>();

  const emitMerged = () => {
    const combined = new Map<string, Booking>();
    for (const [k, v] of gamerMap) combined.set(k, v);
    for (const [k, v] of ownerMap) combined.set(k, v);
    const list = Array.from(combined.values()).sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    onData(list);
  };

  const gamerQ = query(
    collection(db, 'bookings'),
    where('gamerId', '==', uid),
    limit(100)
  );
  const ownerQ = query(
    collection(db, 'bookings'),
    where('cafeOwnerId', '==', uid),
    limit(100)
  );

  const unsubGamer = onSnapshot(
    gamerQ,
    (snap) => {
      gamerMap.clear();
      for (const d of snap.docs) {
        gamerMap.set(d.id, mapDocToBooking(d.id, d.data() as Record<string, unknown>));
      }
      emitMerged();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'bookings');
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );

  const unsubOwner = onSnapshot(
    ownerQ,
    (snap) => {
      ownerMap.clear();
      for (const d of snap.docs) {
        ownerMap.set(d.id, mapDocToBooking(d.id, d.data() as Record<string, unknown>));
      }
      emitMerged();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'bookings');
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );

  return () => {
    unsubGamer();
    unsubOwner();
  };
}

export function subscribeAdminAllBookings(
  onData: (bookings: Booking[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'bookings'), limit(250));

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapDocToBooking(d.id, d.data() as Record<string, unknown>))
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'bookings');
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeCafeSeatLocks(
  cafeId: string,
  onData: (locks: SeatLock[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `cafes/${cafeId}/seatLocks`;
  const q = query(
    collection(db, 'cafes', cafeId, 'seatLocks'),
    where('cafeId', '==', cafeId),
    limit(200)
  );

  return onSnapshot(
    q,
    (snap) => {
      const locks: SeatLock[] = snap.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          bookingId: typeof raw.bookingId === 'string' ? raw.bookingId : d.id,
          cafeId: typeof raw.cafeId === 'string' ? raw.cafeId : cafeId,
          cafeOwnerId: typeof raw.cafeOwnerId === 'string' ? raw.cafeOwnerId : '',
          gamerId: typeof raw.gamerId === 'string' ? raw.gamerId : '',
          date: typeof raw.date === 'string' ? raw.date : '',
          timeSlot: typeof raw.timeSlot === 'string' ? raw.timeSlot : '',
          durationHours: Number(raw.durationHours) || 1,
          selectedSeats: Array.isArray(raw.selectedSeats)
            ? (raw.selectedSeats as string[])
            : [],
          bookingStatus:
            raw.bookingStatus === 'checked-in' ||
            raw.bookingStatus === 'completed' ||
            raw.bookingStatus === 'cancelled'
              ? raw.bookingStatus
              : 'confirmed',
          createdAt: timestampToIso(raw.createdAt),
        };
      });
      onData(locks);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export async function createBooking(
  booking: Booking,
  cafeOwnerId: string
): Promise<Booking> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Please sign in with Google to confirm your booking.');
  }

  const safeId =
    clampString(booking.id, 128).replace(/[^a-zA-Z0-9_-]/g, '') ||
    `bkg-${Date.now()}`;
  const seats =
    booking.selectedSeats && booking.selectedSeats.length > 0
      ? booking.selectedSeats.slice(0, 20).map((s) => clampString(s, 40))
      : [clampString(booking.seatAssigned || 'PC-01', 40)];

  const snacks = (booking.snacks || []).slice(0, 30).map((s) => ({
    snackId: clampString(s.snackId, 80),
    name: clampString(s.name, 80),
    price: Math.max(0, Math.round(Number(s.price) || 0)),
    quantity: Math.max(1, Math.round(Number(s.quantity) || 1)),
  }));

  const bookingPayload = stripUndefinedFields({
    id: safeId,
    passCode: clampString(booking.passCode, 32) || 'WSD-1000',
    cafeId: clampString(booking.cafeId, 128),
    cafeOwnerId: clampString(cafeOwnerId, 128),
    cafeName: clampString(booking.cafeName, 120),
    cafeLocation: clampString(booking.cafeLocation, 180),
    gamerId: uid,
    gamerName: clampString(booking.gamerName, 120) || 'Gamer',
    gamerPhone: clampString(booking.gamerPhone, 24) || '0000000000',
    stationType: booking.stationType,
    stationLabel: clampString(booking.stationLabel, 120),
    seatAssigned: clampString(seats.join(', '), 240),
    selectedSeats: seats,
    quantity: Math.max(1, Math.min(20, Math.round(booking.quantity || seats.length))),
    customerCount: Math.max(
      1,
      Math.min(
        100,
        Math.round(booking.customerCount ?? booking.quantity ?? seats.length)
      )
    ),
    hourlyRate: Math.max(1, Math.min(50000, Math.round(booking.hourlyRate || 100))),
    date: clampString(booking.date, 10),
    timeSlot: clampString(booking.timeSlot, 32),
    durationHours: Math.max(1, Math.min(24, Math.round(booking.durationHours || 1))),
    stationSubtotal: Math.max(0, Math.round(booking.stationSubtotal || 0)),
    snacks,
    snacksSubtotal: Math.max(0, Math.round(booking.snacksSubtotal || 0)),
    loyaltyRewardSnackId: booking.loyaltyRewardSnackId
      ? clampString(booking.loyaltyRewardSnackId, 128)
      : undefined,
    loyaltyRewardSnackName: booking.loyaltyRewardSnackName
      ? clampString(booking.loyaltyRewardSnackName, 120)
      : undefined,
    loyaltyDiscountAmount:
      typeof booking.loyaltyDiscountAmount === 'number'
        ? Math.max(0, Math.round(booking.loyaltyDiscountAmount))
        : undefined,
    platformFee: 5,
    cafePlatformFee: Math.max(
      0,
      Math.min(
        100000,
        Math.round(
          booking.cafePlatformFee ??
            5 *
              Math.max(1, Math.min(20, Math.round(booking.quantity || seats.length))) *
              Math.max(1, Math.min(24, Math.round(booking.durationHours || 1)))
        )
      )
    ),
    cafePayoutAmount: Math.max(0, Math.round(booking.cafePayoutAmount || 0)),
    totalAmount: Math.max(5, Math.round(booking.totalAmount || 5)),
    amountPaidNow: Math.max(5, Math.round(booking.amountPaidNow || 5)),
    balanceDueAtCafe: Math.max(0, Math.round(booking.balanceDueAtCafe || 0)),
    cafeBalanceSettled: Boolean(booking.cafeBalanceSettled),
    paymentId: clampString(booking.paymentId, 120) || `WSD${Date.now()}`,
    platformFeeUtr: booking.platformFeeUtr
      ? clampString(booking.platformFeeUtr, 64)
      : undefined,
    cafePaymentUtr: booking.cafePaymentUtr
      ? clampString(booking.cafePaymentUtr, 64)
      : undefined,
    paymentStatus: booking.paymentStatus,
    paymentMode: booking.paymentMode,
    paymentMethod: booking.paymentMethod,
    paymentDetail: clampString(booking.paymentDetail, 200) || 'Direct UPI Payment',
    bookingStatus: 'confirmed',
    snackStatus: booking.snackStatus,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const seatLockPayload = {
    bookingId: safeId,
    cafeId: clampString(booking.cafeId, 128),
    cafeOwnerId: clampString(cafeOwnerId, 128),
    gamerId: uid,
    date: clampString(booking.date, 10),
    timeSlot: clampString(booking.timeSlot, 32),
    durationHours: Math.max(1, Math.min(24, Math.round(booking.durationHours || 1))),
    selectedSeats: seats,
    bookingStatus: 'confirmed',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  // Atomic batch write ensures Booking and Zero-PII SeatLock stay in sync (Pillar 7)
  const batch = writeBatch(db);
  batch.set(doc(db, 'bookings', safeId), bookingPayload);
  batch.set(
    doc(db, 'cafes', booking.cafeId, 'seatLocks', safeId),
    seatLockPayload
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `bookings/${safeId}`);
  }

  return {
    ...booking,
    id: safeId,
    gamerId: uid,
    cafeOwnerId,
    createdAt: new Date().toISOString(),
  };
}

export async function updateBookingStatus(
  bookingId: string,
  cafeId: string,
  bookingStatus: BookingStatus
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'bookings', bookingId), {
    bookingStatus,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'cafes', cafeId, 'seatLocks', bookingId), {
    bookingStatus,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `bookings/${bookingId}`);
  }
}

export async function updateSnackStatus(
  bookingId: string,
  snackStatus: SnackOrderStatus
): Promise<void> {
  try {
    await updateDoc(doc(db, 'bookings', bookingId), {
      snackStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `bookings/${bookingId}`);
  }
}

export async function updateCafeBalanceSettled(
  bookingId: string,
  cafeBalanceSettled: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'bookings', bookingId), {
      cafeBalanceSettled,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `bookings/${bookingId}`);
  }
}

export async function updateBookingPaymentStatus(
  bookingId: string,
  paymentStatus: BookingPaymentStatus
): Promise<void> {
  try {
    await updateDoc(doc(db, 'bookings', bookingId), {
      paymentStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `bookings/${bookingId}`);
  }
}

// =============================================================================
// Cafe Reviews & Ratings (1 Rating per Gamer per Cafe)
// =============================================================================

function mapDocToCafeReview(
  docId: string,
  raw: Record<string, unknown>
): CafeReview {
  return {
    id: typeof raw.id === 'string' ? raw.id : docId,
    cafeId: typeof raw.cafeId === 'string' ? raw.cafeId : '',
    userId: typeof raw.userId === 'string' ? raw.userId : '',
    userName: typeof raw.userName === 'string' ? raw.userName : 'Gamer',
    rating: Math.max(1, Math.min(5, Math.round(Number(raw.rating) || 5))),
    comment: typeof raw.comment === 'string' ? raw.comment : undefined,
    createdAt: timestampToIso(raw.createdAt),
    updatedAt: timestampToIso(raw.updatedAt),
  };
}

export function subscribeCafeReviews(
  onData: (reviews: CafeReview[]) => void
): Unsubscribe {
  const q = query(collection(db, 'cafeReviews'), limit(500));

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) =>
          mapDocToCafeReview(d.id, d.data() as Record<string, unknown>)
        )
        .sort(
          (a, b) =>
            new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        );
      onData(list);
    },
    (error) => {
      console.warn('Cafe reviews listener unavailable:', error);
      onData([]);
    }
  );
}

export async function upsertCafeReview(params: {
  cafeId: string;
  userName: string;
  rating: number;
  comment?: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Please sign in with Google to rate a cafe.');
  }

  const safeCafeId = clampString(params.cafeId, 128).replace(/[^a-zA-Z0-9_-]/g, '');
  const reviewId = `${safeCafeId}__${uid}`;
  const reviewRef = doc(db, 'cafeReviews', reviewId);
  const safeRating = Math.max(1, Math.min(5, Math.round(params.rating)));
  const safeUserName = clampString(params.userName, 120) || 'Gamer';
  const safeComment = params.comment ? clampString(params.comment, 400) : '';

  try {
    const existingSnap = await getDoc(reviewRef);
    if (existingSnap.exists()) {
      await updateDoc(
        reviewRef,
        stripUndefinedFields({
          userName: safeUserName,
          rating: safeRating,
          comment: safeComment || undefined,
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      await setDoc(
        reviewRef,
        stripUndefinedFields({
          id: reviewId,
          cafeId: safeCafeId,
          userId: uid,
          userName: safeUserName,
          rating: safeRating,
          comment: safeComment || undefined,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (code.includes('permission-denied')) {
      throw new Error(
        'Ratings permission denied. Please publish the latest firestore.rules in Firebase Console.'
      );
    }
    handleFirestoreError(error, OperationType.WRITE, `cafeReviews/${reviewId}`);
  }
}

// =============================================================================
// Weekly Wasdo ₹5/Sale Settlements (Cafe Owner -> Wasdo)
// =============================================================================

function mapDocToWeeklySettlement(
  docId: string,
  raw: Record<string, unknown>
): WeeklySettlement {
  return {
    id: typeof raw.id === 'string' ? raw.id : docId,
    cafeId: typeof raw.cafeId === 'string' ? raw.cafeId : '',
    cafeOwnerId: typeof raw.cafeOwnerId === 'string' ? raw.cafeOwnerId : '',
    cafeName: typeof raw.cafeName === 'string' ? raw.cafeName : 'Gaming Cafe',
    weekKey: typeof raw.weekKey === 'string' ? raw.weekKey : '',
    ordersCount: Math.max(1, Math.round(Number(raw.ordersCount) || 1)),
    feeAmount: Math.max(5, Math.round(Number(raw.feeAmount) || 5)),
    utr: typeof raw.utr === 'string' ? raw.utr : '',
    status: raw.status === 'verified' ? 'verified' : 'submitted',
    createdAt: timestampToIso(raw.createdAt),
    updatedAt: timestampToIso(raw.updatedAt),
  };
}

export function subscribeOwnerWeeklySettlements(
  uid: string,
  onData: (settlements: WeeklySettlement[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'weeklySettlements'),
    where('cafeOwnerId', '==', uid),
    limit(150)
  );

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) =>
          mapDocToWeeklySettlement(d.id, d.data() as Record<string, unknown>)
        )
        .sort((a, b) => b.weekKey.localeCompare(a.weekKey));
      onData(list);
    },
    (error) => {
      console.warn('Owner weekly settlements listener unavailable:', error);
      onData([]);
    }
  );
}

export function subscribeAdminWeeklySettlements(
  onData: (settlements: WeeklySettlement[]) => void
): Unsubscribe {
  const q = query(collection(db, 'weeklySettlements'), limit(250));

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) =>
          mapDocToWeeklySettlement(d.id, d.data() as Record<string, unknown>)
        )
        .sort((a, b) => b.weekKey.localeCompare(a.weekKey));
      onData(list);
    },
    (error) => {
      console.warn('Admin weekly settlements listener unavailable:', error);
      onData([]);
    }
  );
}

export async function upsertWeeklySettlement(params: {
  cafeId: string;
  cafeOwnerId: string;
  cafeName: string;
  weekKey: string;
  ordersCount: number;
  feeAmount: number;
  utr: string;
  status?: 'submitted' | 'verified';
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Please sign in with Google to record weekly settlement.');
  }

  const safeCafeId = clampString(params.cafeId, 128).replace(/[^a-zA-Z0-9_-]/g, '');
  const safeWeekKey = clampString(params.weekKey, 10);
  const settlementId = `${safeCafeId}__${safeWeekKey}`;
  const ref = doc(db, 'weeklySettlements', settlementId);
  const safeOrdersCount = Math.max(1, Math.min(10000, Math.round(params.ordersCount)));
  const safeFeeAmount = Math.max(
    safeOrdersCount * 5,
    Math.min(1000000, Math.round(Number(params.feeAmount) || safeOrdersCount * 5))
  );
  const safeUtr = clampString(params.utr, 64) || 'CONFIRMED';
  const nextStatus = params.status === 'verified' ? 'verified' : 'submitted';

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        ordersCount: safeOrdersCount,
        feeAmount: safeFeeAmount,
        utr: safeUtr,
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: settlementId,
        cafeId: safeCafeId,
        cafeOwnerId: clampString(params.cafeOwnerId, 128),
        cafeName: clampString(params.cafeName, 120) || 'Gaming Cafe',
        weekKey: safeWeekKey,
        ordersCount: safeOrdersCount,
        feeAmount: safeFeeAmount,
        utr: safeUtr,
        status: nextStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (code.includes('permission-denied')) {
      throw new Error(
        'Weekly settlement permission denied. Please publish the latest firestore.rules in Firebase Console.'
      );
    }
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `weeklySettlements/${settlementId}`
    );
  }
}

// =============================================================================
// Squad Sharing & UPI Bill Splits (/squadSplits/{squadId} & /shares/{userId})
// =============================================================================

function mapDocToSquadSplit(
  docId: string,
  raw: Record<string, unknown>
): SquadSplit {
  const totalAmount = Math.max(5, Math.min(1000005, Number(raw.totalAmount) || 5));
  const squadSize = Math.max(2, Math.min(12, Math.round(Number(raw.squadSize) || 2)));
  const rawPerPerson = Number(raw.perPersonAmount);
  const perPersonAmount =
    Number.isFinite(rawPerPerson) && rawPerPerson >= 1
      ? Math.round(rawPerPerson * 100) / 100
      : calculatePerPersonSplitAmount(totalAmount, squadSize);

  return {
    id: typeof raw.id === 'string' ? raw.id : docId,
    creatorId: typeof raw.creatorId === 'string' ? raw.creatorId : '',
    creatorName: typeof raw.creatorName === 'string' ? raw.creatorName : 'Host',
    bookingId: typeof raw.bookingId === 'string' ? raw.bookingId : undefined,
    passCode: typeof raw.passCode === 'string' ? raw.passCode : undefined,
    cafeId: typeof raw.cafeId === 'string' ? raw.cafeId : '',
    cafeName: typeof raw.cafeName === 'string' ? raw.cafeName : 'Gaming Cafe',
    cafeLocation: typeof raw.cafeLocation === 'string' ? raw.cafeLocation : '',
    stationLabel: typeof raw.stationLabel === 'string' ? raw.stationLabel : '',
    seatAssigned: typeof raw.seatAssigned === 'string' ? raw.seatAssigned : '',
    date: typeof raw.date === 'string' ? raw.date : '',
    timeSlot: typeof raw.timeSlot === 'string' ? raw.timeSlot : '',
    durationHours: Math.max(1, Math.min(24, Math.round(Number(raw.durationHours) || 1))),
    totalAmount,
    squadSize,
    perPersonAmount,
    splitTargetMode: raw.splitTargetMode === 'host' ? 'host' : 'cafe',
    targetUpiId: typeof raw.targetUpiId === 'string' ? raw.targetUpiId : '',
    targetPayeeName:
      typeof raw.targetPayeeName === 'string' ? raw.targetPayeeName : 'Gaming Cafe',
    memberIds: Array.isArray(raw.memberIds)
      ? raw.memberIds.filter((m): m is string => typeof m === 'string')
      : [],
    status:
      raw.status === 'settled' || raw.status === 'cancelled'
        ? raw.status
        : 'open',
    createdAt: timestampToIso(raw.createdAt),
    updatedAt: timestampToIso(raw.updatedAt),
  };
}

function mapDocToSquadShare(
  docId: string,
  raw: Record<string, unknown>
): SquadShare {
  return {
    id: typeof raw.id === 'string' ? raw.id : docId,
    squadId: typeof raw.squadId === 'string' ? raw.squadId : '',
    userId: typeof raw.userId === 'string' ? raw.userId : docId,
    userName: typeof raw.userName === 'string' ? raw.userName : 'Squad Member',
    shareAmount: Math.max(1, Math.round((Number(raw.shareAmount) || 1) * 100) / 100),
    paymentStatus: raw.paymentStatus === 'paid' ? 'paid' : 'pending',
    utr: typeof raw.utr === 'string' && raw.utr ? raw.utr : undefined,
    createdAt: timestampToIso(raw.createdAt),
    updatedAt: timestampToIso(raw.updatedAt),
  };
}

export function subscribeUserSquadSplits(
  uid: string,
  onData: (splits: SquadSplit[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'squadSplits'),
    where('memberIds', 'array-contains', uid),
    limit(50)
  );

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapDocToSquadSplit(d.id, d.data() as Record<string, unknown>))
        .sort(
          (a, b) =>
            new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        );
      onData(list);
    },
    (error) => {
      console.warn('User squad splits listener unavailable:', error);
      onError?.(error as Error);
      onData([]);
    }
  );
}

export function subscribeSquadSplitById(
  squadId: string,
  onData: (split: SquadSplit | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const ref = doc(db, 'squadSplits', squadId);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(mapDocToSquadSplit(snap.id, snap.data() as Record<string, unknown>));
    },
    (error) => {
      console.warn('Squad split document listener unavailable:', error);
      onError?.(error as Error);
    }
  );
}

export function subscribeSquadShares(
  squadId: string,
  onData: (shares: SquadShare[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'squadSplits', squadId, 'shares'),
    where('squadId', '==', squadId),
    limit(20)
  );

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapDocToSquadShare(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => {
          if (a.paymentStatus !== b.paymentStatus) {
            return a.paymentStatus === 'paid' ? -1 : 1;
          }
          return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        });
      onData(list);
    },
    (error) => {
      console.warn('Squad shares listener unavailable:', error);
      onError?.(error as Error);
      onData([]);
    }
  );
}

export async function createSquadSplitInCloud(params: {
  creatorName: string;
  bookingId?: string;
  passCode?: string;
  cafeId: string;
  cafeName: string;
  cafeLocation: string;
  stationLabel: string;
  seatAssigned: string;
  date: string;
  timeSlot: string;
  durationHours: number;
  totalAmount: number;
  squadSize: number;
  splitTargetMode: SquadSplitTargetMode;
  targetUpiId: string;
  targetPayeeName: string;
  creatorPaid?: boolean;
  creatorUtr?: string;
}): Promise<SquadSplit> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Please sign in with Google to create a squad split.');
  }

  const safeId = `sqd-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 7)}`;
  const safeCafeId = clampString(params.cafeId, 128).replace(/[^a-zA-Z0-9_-]/g, '');
  const safeSize = Math.max(2, Math.min(12, Math.round(params.squadSize || 2)));
  const safeTotal = Math.max(
    5,
    Math.min(1000005, Math.round((Number(params.totalAmount) || 5) * 100) / 100)
  );
  const perPersonAmount = calculatePerPersonSplitAmount(safeTotal, safeSize);
  const normalizedTargetUpi = normalizeUpiVpa(params.targetUpiId);
  if (!isValidUpiVpa(normalizedTargetUpi)) {
    throw new Error('Enter a valid UPI ID or 10-digit mobile number for the split target.');
  }

  const safeBookingId = params.bookingId
    ? clampString(params.bookingId, 128).replace(/[^a-zA-Z0-9_-]/g, '')
    : undefined;
  const safePassCode = params.passCode
    ? clampString(params.passCode, 32)
    : undefined;
  const safeCreatorName = clampString(params.creatorName, 120) || 'Host';
  const safeCafeName = clampString(params.cafeName, 120) || 'Gaming Cafe';
  const safePayeeName =
    clampString(params.targetPayeeName, 120) ||
    (params.splitTargetMode === 'host' ? safeCreatorName : safeCafeName);

  const squadPayload = stripUndefinedFields({
    id: safeId,
    creatorId: uid,
    creatorName: safeCreatorName,
    bookingId: safeBookingId || undefined,
    passCode: safePassCode && safePassCode.length >= 4 ? safePassCode : undefined,
    cafeId: safeCafeId,
    cafeName: safeCafeName,
    cafeLocation: clampString(params.cafeLocation, 180) || safeCafeName,
    stationLabel: clampString(params.stationLabel, 120) || 'Gaming Station',
    seatAssigned: clampString(params.seatAssigned, 240) || 'Station',
    date: clampString(params.date, 10),
    timeSlot: clampString(params.timeSlot, 32) || '12:00 PM',
    durationHours: Math.max(1, Math.min(24, Math.round(params.durationHours || 1))),
    totalAmount: safeTotal,
    squadSize: safeSize,
    perPersonAmount,
    splitTargetMode: params.splitTargetMode,
    targetUpiId: clampString(normalizedTargetUpi, 100),
    targetPayeeName: safePayeeName,
    memberIds: [uid],
    status: 'open',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const creatorSharePayload = stripUndefinedFields({
    id: uid,
    squadId: safeId,
    userId: uid,
    userName: safeCreatorName,
    shareAmount: perPersonAmount,
    paymentStatus: params.creatorPaid ? 'paid' : 'pending',
    utr: params.creatorUtr ? clampString(params.creatorUtr, 64) : undefined,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Sequential write: create parent squadSplits doc first so subcollection get() Master Gate validates it cleanly.
  try {
    await setDoc(doc(db, 'squadSplits', safeId), squadPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `squadSplits/${safeId}`);
  }

  try {
    await setDoc(doc(db, 'squadSplits', safeId, 'shares', uid), creatorSharePayload);
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `squadSplits/${safeId}/shares/${uid}`
    );
  }

  const nowIso = new Date().toISOString();
  return {
    id: safeId,
    creatorId: uid,
    creatorName: safeCreatorName,
    bookingId: safeBookingId,
    passCode: safePassCode,
    cafeId: safeCafeId,
    cafeName: safeCafeName,
    cafeLocation: clampString(params.cafeLocation, 180) || safeCafeName,
    stationLabel: clampString(params.stationLabel, 120) || 'Gaming Station',
    seatAssigned: clampString(params.seatAssigned, 240) || 'Station',
    date: clampString(params.date, 10),
    timeSlot: clampString(params.timeSlot, 32) || '12:00 PM',
    durationHours: Math.max(1, Math.min(24, Math.round(params.durationHours || 1))),
    totalAmount: safeTotal,
    squadSize: safeSize,
    perPersonAmount,
    splitTargetMode: params.splitTargetMode,
    targetUpiId: clampString(normalizedTargetUpi, 100),
    targetPayeeName: safePayeeName,
    memberIds: [uid],
    status: 'open',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function updateSquadSplitConfig(
  squadId: string,
  updates: {
    squadSize?: number;
    totalAmount?: number;
    splitTargetMode?: SquadSplitTargetMode;
    targetUpiId?: string;
    targetPayeeName?: string;
    bookingId?: string;
    passCode?: string;
    status?: SquadSplitStatus;
  }
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Please sign in with Google to update this squad split.');
  }

  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (typeof updates.squadSize === 'number') {
    const safeSize = Math.max(2, Math.min(12, Math.round(updates.squadSize)));
    payload.squadSize = safeSize;
    if (typeof updates.totalAmount === 'number') {
      payload.perPersonAmount = calculatePerPersonSplitAmount(
        updates.totalAmount,
        safeSize
      );
    }
  }

  if (updates.splitTargetMode) {
    payload.splitTargetMode = updates.splitTargetMode;
  }

  if (updates.targetUpiId !== undefined) {
    const normalized = normalizeUpiVpa(updates.targetUpiId);
    if (!isValidUpiVpa(normalized)) {
      throw new Error('Enter a valid UPI ID or 10-digit mobile number.');
    }
    payload.targetUpiId = clampString(normalized, 100);
  }

  if (updates.targetPayeeName !== undefined) {
    payload.targetPayeeName =
      clampString(updates.targetPayeeName, 120) || 'Squad Host';
  }

  if (updates.bookingId) {
    payload.bookingId = clampString(updates.bookingId, 128).replace(
      /[^a-zA-Z0-9_-]/g,
      ''
    );
  }

  if (updates.passCode && updates.passCode.trim().length >= 4) {
    payload.passCode = clampString(updates.passCode, 32);
  }

  if (updates.status) {
    payload.status = updates.status;
  }

  try {
    await updateDoc(doc(db, 'squadSplits', squadId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `squadSplits/${squadId}`);
  }
}

export async function joinAndUpsertSquadShare(params: {
  squadSplit: SquadSplit;
  userName: string;
  paymentStatus: SquadShareStatus;
  utr?: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Please sign in with Google to update your squad share.');
  }

  const { squadSplit } = params;
  if (squadSplit.status !== 'open') {
    throw new Error('This squad split is no longer open for updates.');
  }

  const safeName = clampString(params.userName, 120) || 'Squad Member';
  const safeUtr = clampString(params.utr, 64);

  if (!squadSplit.memberIds.includes(uid)) {
    if (squadSplit.memberIds.length >= squadSplit.squadSize) {
      throw new Error(
        `All ${squadSplit.squadSize} squad slots are already claimed. Ask ${squadSplit.creatorName} to increase the squad size.`
      );
    }

    try {
      await updateDoc(doc(db, 'squadSplits', squadSplit.id), {
        memberIds: [...squadSplit.memberIds, uid],
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `squadSplits/${squadSplit.id}`
      );
    }
  }

  const shareRef = doc(db, 'squadSplits', squadSplit.id, 'shares', uid);
  const sharePath = `squadSplits/${squadSplit.id}/shares/${uid}`;
  try {
    const existingSnap = await getDoc(shareRef);
    if (existingSnap.exists()) {
      await updateDoc(shareRef, {
        userName: safeName,
        shareAmount: squadSplit.perPersonAmount,
        paymentStatus: params.paymentStatus,
        utr: safeUtr,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        shareRef,
        stripUndefinedFields({
          id: uid,
          squadId: squadSplit.id,
          userId: uid,
          userName: safeName,
          shareAmount: squadSplit.perPersonAmount,
          paymentStatus: params.paymentStatus,
          utr: safeUtr || undefined,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, sharePath);
  }
}

export async function markSquadShareStatusAsHost(params: {
  squadId: string;
  memberUserId: string;
  paymentStatus: SquadShareStatus;
  utr?: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Please sign in with Google to update member status.');
  }

  const sharePath = `squadSplits/${params.squadId}/shares/${params.memberUserId}`;
  try {
    await updateDoc(
      doc(db, 'squadSplits', params.squadId, 'shares', params.memberUserId),
      stripUndefinedFields({
        paymentStatus: params.paymentStatus,
        utr: params.utr !== undefined ? clampString(params.utr, 64) : undefined,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, sharePath);
  }
}
