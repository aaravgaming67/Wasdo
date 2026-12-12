import {
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { auth, db } from '../lib/firebase';
import type {
  Booking,
  BookingStatus,
  Cafe,
  SnackOrderStatus,
  UserRole,
  UserSession,
} from '../types/wasdo';

const CAFES_KEY = 'wasdo_v3_cafes';
const BOOKINGS_KEY = 'wasdo_v3_bookings';
const USER_SESSION_KEY = 'wasdo_v3_user_session';
const LOCAL_USERS_KEY = 'wasdo_v3_local_users';
const PROFILES_MAP_KEY = 'wasdo_v3_profiles';
const FRESH_RESET_MARKER = 'wasdo_v3_fresh_initialized';

const LEGACY_KEYS = [
  'wasdo_cafes_v1',
  'wasdo_bookings_v1',
  'wasdo_owner_session_v1',
  'wasdo_local_owners_v1',
  'wasdo_user_session_v2',
  'wasdo_local_users_v2',
  'wasdo_profiles_v2',
];

function ensureFreshStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    if (!localStorage.getItem(FRESH_RESET_MARKER)) {
      for (const key of LEGACY_KEYS) {
        localStorage.removeItem(key);
      }
      localStorage.setItem(FRESH_RESET_MARKER, '1');
    }
  } catch {
    // Ignore storage restrictions
  }
}

ensureFreshStorage();

interface LocalUserRecord {
  uid: string;
  email: string;
  name: string;
  role: UserRole;
  phone?: string;
  bio?: string;
  avatarUrl?: string;
  passwordHash: string;
}

interface StoredProfile {
  name?: string;
  phone?: string;
  bio?: string;
  avatarUrl?: string;
  role?: UserRole;
}

export interface RegisterDetails {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  phone?: string;
  bio?: string;
  avatarUrl?: string;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error('REQUEST_TIMEOUT'));
    }, ms);
    promise
      .then((val) => {
        window.clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        window.clearTimeout(timer);
        reject(err);
      });
  });
}

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function mergeById<T extends { id: string }>(primary: T[], secondary: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of secondary) {
    map.set(item.id, item);
  }
  for (const item of primary) {
    map.set(item.id, item);
  }
  return Array.from(map.values());
}

function getProfileOverride(email: string): StoredProfile {
  const map = readLocal<Record<string, StoredProfile>>(PROFILES_MAP_KEY, {});
  return map[email.toLowerCase()] || {};
}

function saveProfileOverride(email: string, profile: StoredProfile): void {
  const map = readLocal<Record<string, StoredProfile>>(PROFILES_MAP_KEY, {});
  map[email.toLowerCase()] = { ...map[email.toLowerCase()], ...profile };
  writeLocal(PROFILES_MAP_KEY, map);
}

function stripUndefined<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

export async function loadCafes(): Promise<Cafe[]> {
  let merged = readLocal<Cafe[]>(CAFES_KEY, []);

  try {
    const snapshot = await withTimeout(getDocs(collection(db, 'cafes')), 1800);
    if (!snapshot.empty) {
      const remoteCafes = snapshot.docs.map((d) => d.data() as Cafe);
      merged = mergeById(remoteCafes, merged);
    }
  } catch {
    // Firestore unavailable or rules not yet configured; local state used.
  }

  merged.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  writeLocal(CAFES_KEY, merged);
  return merged;
}

export async function saveCafe(cafe: Cafe): Promise<Cafe> {
  const existing = readLocal<Cafe[]>(CAFES_KEY, []);
  const updated = [cafe, ...existing.filter((c) => c.id !== cafe.id)];
  writeLocal(CAFES_KEY, updated);

  void setDoc(doc(db, 'cafes', cafe.id), stripUndefined(cafe)).catch(() => {});
  return cafe;
}

export async function loadBookings(): Promise<Booking[]> {
  let merged = readLocal<Booking[]>(BOOKINGS_KEY, []);

  try {
    const snapshot = await withTimeout(getDocs(collection(db, 'bookings')), 1800);
    if (!snapshot.empty) {
      const remoteBookings = snapshot.docs.map((d) => d.data() as Booking);
      merged = mergeById(remoteBookings, merged);
    }
  } catch {
    // Local fallback when Firestore rules are not configured.
  }

  merged.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  writeLocal(BOOKINGS_KEY, merged);
  return merged;
}

export async function createBooking(booking: Booking): Promise<Booking> {
  const existing = readLocal<Booking[]>(BOOKINGS_KEY, []);
  const updated = [booking, ...existing.filter((b) => b.id !== booking.id)];
  writeLocal(BOOKINGS_KEY, updated);

  void setDoc(doc(db, 'bookings', booking.id), stripUndefined(booking)).catch(() => {});
  return booking;
}

export async function updateBookingStatus(
  bookingId: string,
  bookingStatus: BookingStatus
): Promise<void> {
  const existing = readLocal<Booking[]>(BOOKINGS_KEY, []);
  const updated = existing.map((b) =>
    b.id === bookingId ? { ...b, bookingStatus } : b
  );
  writeLocal(BOOKINGS_KEY, updated);

  void updateDoc(doc(db, 'bookings', bookingId), { bookingStatus }).catch(() => {});
}

export async function updateSnackStatus(
  bookingId: string,
  snackStatus: SnackOrderStatus
): Promise<void> {
  const existing = readLocal<Booking[]>(BOOKINGS_KEY, []);
  const updated = existing.map((b) =>
    b.id === bookingId ? { ...b, snackStatus } : b
  );
  writeLocal(BOOKINGS_KEY, updated);

  void updateDoc(doc(db, 'bookings', bookingId), { snackStatus }).catch(() => {});
}

export async function updateCafeBalanceSettled(
  bookingId: string,
  cafeBalanceSettled: boolean
): Promise<void> {
  const existing = readLocal<Booking[]>(BOOKINGS_KEY, []);
  const updated = existing.map((b) =>
    b.id === bookingId ? { ...b, cafeBalanceSettled } : b
  );
  writeLocal(BOOKINGS_KEY, updated);

  void updateDoc(doc(db, 'bookings', bookingId), { cafeBalanceSettled }).catch(
    () => {}
  );
}

export function getSavedUserSession(): UserSession | null {
  return readLocal<UserSession | null>(USER_SESSION_KEY, null);
}

export function saveUserSession(session: UserSession | null): void {
  if (!session) {
    try {
      localStorage.removeItem(USER_SESSION_KEY);
    } catch {
      // Ignore storage restrictions
    }
  } else {
    writeLocal(USER_SESSION_KEY, session);
  }
}

export async function updateUserProfile(
  session: UserSession,
  updates: Partial<Pick<UserSession, 'name' | 'phone' | 'bio' | 'avatarUrl'>>
): Promise<UserSession> {
  const updated: UserSession = {
    ...session,
    ...updates,
  };

  saveProfileOverride(updated.email, {
    name: updated.name,
    phone: updated.phone,
    bio: updated.bio,
    avatarUrl: updated.avatarUrl,
    role: updated.role,
  });

  const localUsers = readLocal<LocalUserRecord[]>(LOCAL_USERS_KEY, []);
  const nextLocalUsers = localUsers.map((u) =>
    u.email === updated.email
      ? {
          ...u,
          name: updated.name,
          phone: updated.phone,
          bio: updated.bio,
          avatarUrl: updated.avatarUrl,
        }
      : u
  );
  writeLocal(LOCAL_USERS_KEY, nextLocalUsers);
  saveUserSession(updated);

  if (auth.currentUser && updates.name) {
    void updateProfile(auth.currentUser, { displayName: updates.name }).catch(() => {});
  }
  void setDoc(
    doc(db, 'users', updated.uid),
    stripUndefined({
      uid: updated.uid,
      email: updated.email,
      name: updated.name,
      role: updated.role,
      phone: updated.phone || '',
      bio: updated.bio || '',
      avatarUrl: updated.avatarUrl || '',
      updatedAt: new Date().toISOString(),
    }),
    { merge: true }
  ).catch(() => {});

  return updated;
}

export async function registerUserAccount(
  details: RegisterDetails
): Promise<UserSession> {
  const cleanEmail = details.email.trim().toLowerCase();
  const cleanName = details.name.trim();
  const cleanPhone = details.phone?.trim() || '';
  const cleanBio = details.bio?.trim() || '';
  const cleanAvatar = details.avatarUrl || '';

  try {
    const credential = await withTimeout(
      createUserWithEmailAndPassword(auth, cleanEmail, details.password),
      3500
    );
    if (cleanName) {
      void updateProfile(credential.user, { displayName: cleanName }).catch(() => {});
    }
    const session: UserSession = {
      uid: credential.user.uid,
      email: credential.user.email || cleanEmail,
      name: cleanName || cleanEmail.split('@')[0],
      role: details.role,
      phone: cleanPhone,
      bio: cleanBio,
      avatarUrl: cleanAvatar,
      isFirebaseAuth: true,
    };
    saveProfileOverride(cleanEmail, {
      name: session.name,
      role: session.role,
      phone: cleanPhone,
      bio: cleanBio,
      avatarUrl: cleanAvatar,
    });
    saveUserSession(session);

    void setDoc(
      doc(db, 'users', session.uid),
      stripUndefined({
        ...session,
        createdAt: new Date().toISOString(),
      }),
      { merge: true }
    ).catch(() => {});

    return session;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/email-already-in-use') {
      throw new Error('An account with this email already exists. Please sign in instead.');
    }
    if (code === 'auth/weak-password') {
      throw new Error('Password must be at least 6 characters.');
    }

    const accounts = readLocal<LocalUserRecord[]>(LOCAL_USERS_KEY, []);
    if (accounts.some((a) => a.email === cleanEmail)) {
      throw new Error('An account with this email already exists. Please sign in instead.');
    }

    const uid = `${details.role}-${Date.now()}`;
    accounts.push({
      uid,
      email: cleanEmail,
      name: cleanName || cleanEmail.split('@')[0],
      role: details.role,
      phone: cleanPhone,
      bio: cleanBio,
      avatarUrl: cleanAvatar,
      passwordHash: btoa(details.password),
    });
    writeLocal(LOCAL_USERS_KEY, accounts);

    const session: UserSession = {
      uid,
      email: cleanEmail,
      name: cleanName || cleanEmail.split('@')[0],
      role: details.role,
      phone: cleanPhone,
      bio: cleanBio,
      avatarUrl: cleanAvatar,
      isFirebaseAuth: false,
    };
    saveProfileOverride(cleanEmail, {
      name: session.name,
      role: session.role,
      phone: cleanPhone,
      bio: cleanBio,
      avatarUrl: cleanAvatar,
    });
    saveUserSession(session);
    return session;
  }
}

export async function signInUserAccount(
  email: string,
  password: string,
  role: UserRole
): Promise<UserSession> {
  const cleanEmail = email.trim().toLowerCase();
  const savedProfile = getProfileOverride(cleanEmail);

  try {
    const credential = await withTimeout(
      signInWithEmailAndPassword(auth, cleanEmail, password),
      3500
    );
    const session: UserSession = {
      uid: credential.user.uid,
      email: credential.user.email || cleanEmail,
      name: savedProfile.name || credential.user.displayName || cleanEmail.split('@')[0],
      role,
      phone: savedProfile.phone,
      bio: savedProfile.bio,
      avatarUrl: savedProfile.avatarUrl,
      isFirebaseAuth: true,
    };
    saveUserSession(session);
    return session;
  } catch (err: unknown) {
    const accounts = readLocal<LocalUserRecord[]>(LOCAL_USERS_KEY, []);
    const matched = accounts.find(
      (a) => a.email === cleanEmail && a.passwordHash === btoa(password)
    );
    if (matched) {
      const session: UserSession = {
        uid: matched.uid,
        email: matched.email,
        name: savedProfile.name || matched.name,
        role,
        phone: savedProfile.phone ?? matched.phone,
        bio: savedProfile.bio ?? matched.bio,
        avatarUrl: savedProfile.avatarUrl ?? matched.avatarUrl,
        isFirebaseAuth: false,
      };
      saveUserSession(session);
      return session;
    }

    const code = (err as { code?: string })?.code || '';
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found'
    ) {
      throw new Error('Invalid email or password. Please check your credentials or Sign Up.');
    }
    throw new Error('Account not found or invalid password. Please Sign Up to create an account.');
  }
}

export async function signOutUserAccount(): Promise<void> {
  saveUserSession(null);
  void signOut(auth).catch(() => {});
}
