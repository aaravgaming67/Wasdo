import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AppTab,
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
} from './types/wasdo';
import {
  createBooking,
  createCafeInCloud,
  createSquadSplitInCloud,
  deleteCafeInCloud,
  joinAndUpsertSquadShare,
  markSquadShareStatusAsHost,
  signOutUserAccount,
  subscribeAdminAllBookings,
  subscribeAdminWeeklySettlements,
  subscribeAuthState,
  subscribeCafeReviews,
  subscribeCafeSeatLocks,
  subscribeListedCafes,
  subscribeOwnerWeeklySettlements,
  subscribeSquadShares,
  subscribeSquadSplitById,
  subscribeUserBookings,
  subscribeUserSquadSplits,
  updateBookingPaymentStatus,
  updateBookingStatus,
  updateCafeBalanceSettled,
  updateCafeInCloud,
  updateSnackStatus,
  updateSquadSplitConfig,
  updateUserProfile,
  upsertCafeReview,
  upsertWeeklySettlement,
} from './services/wasdoStore';
import { AuthGate } from './components/AuthGate';
import { Navbar } from './components/Navbar';
import { ExploreCafes } from './components/ExploreCafes';
import {
  CafeDetailBooking,
  type PendingBookingDraft,
} from './components/CafeDetailBooking';
import {
  UpiCheckoutModal,
  type CompletedPaymentResult,
} from './components/UpiCheckoutModal';
import { BookingPassModal } from './components/BookingPassModal';
import { MyPassesView } from './components/MyPassesView';
import { ProfileView } from './components/ProfileView';
import { CafeOnboardingWizard } from './components/CafeOnboardingWizard';
import { CafeAdminDashboard } from './components/CafeAdminDashboard';
import { PlatformLedgerView } from './components/PlatformLedgerView';
import {
  SquadSplitModal,
  type SquadSplitCreateSeed,
} from './components/SquadSplitModal';
import { Toast } from './components/Toast';
import { getAllCafeLoyaltyCards } from './lib/loyalty';
import {
  buildSampleCafeUpiId,
  isPlatformAdminEmail,
  normalizeUpiVpa,
  WASDO_CAFE_HOURLY_FEE_INR,
} from './lib/payments';
import { isBookingNoShowExpired, isCafeInFreeTrial } from './lib/weeks';

function generatePassCode(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `WSD-${num}`;
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [activeTab, setActiveTab] = useState<AppTab>('explore');

  const [cafes, setCafes] = useState<Cafe[]>([]);
  const [cafesLoaded, setCafesLoaded] = useState(false);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [adminBookings, setAdminBookings] = useState<Booking[]>([]);
  const [reviews, setReviews] = useState<CafeReview[]>([]);
  const [ownerSettlements, setOwnerSettlements] = useState<WeeklySettlement[]>([]);
  const [adminSettlements, setAdminSettlements] = useState<WeeklySettlement[]>([]);
  const [seatLocks, setSeatLocks] = useState<SeatLock[]>([]);
  const [userSquadSplits, setUserSquadSplits] = useState<SquadSplit[]>([]);
  const [activeSquadId, setActiveSquadId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const sq = params.get('squad')?.trim() || '';
    return sq || null;
  });
  const [activeSquadSplit, setActiveSquadSplit] = useState<SquadSplit | null>(
    null
  );
  const [activeSquadLoading, setActiveSquadLoading] = useState(false);
  const [activeSquadShares, setActiveSquadShares] = useState<SquadShare[]>([]);
  const [squadCreateSeed, setSquadCreateSeed] =
    useState<SquadSplitCreateSeed | null>(null);

  const [selectedCafeId, setSelectedCafeId] = useState<string | null>(null);
  const [pendingDraft, setPendingDraft] = useState<PendingBookingDraft | null>(
    null
  );
  const [activePassModal, setActivePassModal] = useState<Booking | null>(null);
  const [showOnboardingWizard, setShowOnboardingWizard] = useState(false);
  const [scannedCheckIn, setScannedCheckIn] = useState<{
    bookingId?: string;
    passCode?: string;
  } | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const checkinId = params.get('checkin')?.trim() || '';
    const pass = params.get('pass')?.trim() || '';
    if (!checkinId && !pass) return null;
    return {
      bookingId: checkinId || undefined,
      passCode: pass || undefined,
    };
  });

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const autoCancelledIdsRef = useRef<Set<string>>(new Set());

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 3400);
  }, []);

  // 1. Auth Readiness Gate (Firebase onAuthStateChanged)
  useEffect(() => {
    const unsubscribe = subscribeAuthState(({ authReady: ready, session }) => {
      setAuthReady(ready);
      setCurrentUser(session);
      if (session) {
        setActiveTab((prev) =>
          session.role === 'owner' && prev === 'explore' ? 'partner' : prev
        );
      }
    });

    return () => {
      unsubscribe();
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const currentUid = currentUser?.uid || null;
  const isPlatformAdmin = isPlatformAdminEmail(currentUser?.email);

  // 2. Live Cloud Firestore listeners (gated strictly on authReady && currentUid)
  useEffect(() => {
    if (!authReady || !currentUid) {
      setCafes([]);
      setBookings([]);
      setAdminBookings([]);
      setReviews([]);
      setOwnerSettlements([]);
      setAdminSettlements([]);
      setUserSquadSplits([]);
      setCafesLoaded(false);
      return;
    }

    setCafesLoaded(false);
    const unsubCafes = subscribeListedCafes(
      (liveCafes) => {
        setCafes(liveCafes);
        setCafesLoaded(true);
      },
      () => {
        setCafesLoaded(true);
        showToast('Unable to sync cafes right now. Please refresh.');
      }
    );

    const unsubBookings = subscribeUserBookings(
      currentUid,
      (liveBookings) => {
        setBookings(liveBookings);
      },
      () => {
        showToast('Unable to sync bookings right now.');
      }
    );

    const unsubSquadSplits = subscribeUserSquadSplits(
      currentUid,
      (liveSplits) => {
        setUserSquadSplits(liveSplits);
      }
    );

    const unsubReviews = subscribeCafeReviews((liveReviews) => {
      setReviews(liveReviews);
    });

    const unsubOwnerSettlements = subscribeOwnerWeeklySettlements(
      currentUid,
      (liveSettlements) => {
        setOwnerSettlements(liveSettlements);
      }
    );

    const unsubAdminBookings = isPlatformAdmin
      ? subscribeAdminAllBookings((allBookings) => {
          setAdminBookings(allBookings);
        })
      : undefined;

    const unsubAdminSettlements = isPlatformAdmin
      ? subscribeAdminWeeklySettlements((allSettlements) => {
          setAdminSettlements(allSettlements);
        })
      : undefined;

    return () => {
      unsubCafes();
      unsubBookings();
      unsubSquadSplits();
      unsubReviews();
      unsubOwnerSettlements();
      unsubAdminBookings?.();
      unsubAdminSettlements?.();
    };
  }, [authReady, currentUid, isPlatformAdmin, showToast]);

  // 3. Real-time zero-PII SeatLocks listener for the currently viewed cafe
  useEffect(() => {
    if (!authReady || !currentUid || !selectedCafeId) {
      setSeatLocks([]);
      return;
    }

    const unsubLocks = subscribeCafeSeatLocks(selectedCafeId, (locks) => {
      setSeatLocks(locks);
    });

    return () => unsubLocks();
  }, [authReady, currentUid, selectedCafeId]);

  // 3b. Real-time SquadSplit & SquadShares listener for opened or ?squad= invite room
  useEffect(() => {
    if (!authReady || !currentUid || !activeSquadId) {
      setActiveSquadSplit(null);
      setActiveSquadShares([]);
      setActiveSquadLoading(false);
      return;
    }

    if (typeof window !== 'undefined' && window.location.search.includes('squad=')) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    setActiveSquadLoading(true);
    const unsubSplit = subscribeSquadSplitById(
      activeSquadId,
      (split) => {
        setActiveSquadSplit(split);
        setActiveSquadLoading(false);
      },
      () => {
        setActiveSquadLoading(false);
      }
    );

    const unsubShares = subscribeSquadShares(activeSquadId, (shares) => {
      setActiveSquadShares(shares);
    });

    return () => {
      unsubSplit();
      unsubShares();
    };
  }, [authReady, currentUid, activeSquadId]);

  // 4. Open scanned QR check-in target cleanly once signed in
  useEffect(() => {
    if (!authReady || !currentUser || !scannedCheckIn) return;
    if (typeof window !== 'undefined' && window.location.search.includes('checkin=')) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    if (currentUser.role === 'owner') {
      setActiveTab('partner');
      return;
    }

    const matched = bookings.find(
      (b) =>
        (scannedCheckIn.bookingId && b.id === scannedCheckIn.bookingId) ||
        (scannedCheckIn.passCode &&
          b.passCode.toUpperCase() === scannedCheckIn.passCode.toUpperCase())
    );
    if (matched) {
      setActivePassModal(matched);
      setScannedCheckIn(null);
    }
  }, [authReady, currentUser, scannedCheckIn, bookings]);

  // 5. Auto-cancel confirmed bookings if gamer doesn't check in within 15 minutes of slot start
  useEffect(() => {
    if (!authReady || !currentUid) return;

    const enforceNoShowCancellations = () => {
      const now = Date.now();
      for (const b of bookings) {
        if (b.bookingStatus !== 'confirmed') continue;
        if (b.gamerId !== currentUid && b.cafeOwnerId !== currentUid) continue;
        if (autoCancelledIdsRef.current.has(b.id)) continue;
        if (!isBookingNoShowExpired(b, now)) continue;

        autoCancelledIdsRef.current.add(b.id);
        void updateBookingStatus(b.id, b.cafeId, 'cancelled')
          .then(() => {
            showToast(
              `Pass ${b.passCode} auto-cancelled (15-min no-show) — seats released.`
            );
          })
          .catch(() => {
            autoCancelledIdsRef.current.delete(b.id);
          });
      }
    };

    enforceNoShowCancellations();
    const timer = window.setInterval(enforceNoShowCancellations, 20000);
    return () => window.clearInterval(timer);
  }, [authReady, currentUid, bookings, showToast]);

  const ownerCafes = useMemo(() => {
    if (!currentUser || currentUser.role !== 'owner') return [];
    return cafes.filter((c) => c.ownerId === currentUser.uid);
  }, [cafes, currentUser]);

  const gamerBookings = useMemo(() => {
    if (!currentUser) return [];
    return bookings.filter((b) => b.gamerId === currentUser.uid);
  }, [bookings, currentUser]);

  const gamerLoyaltyCards = useMemo(
    () => getAllCafeLoyaltyCards(bookings, cafes, currentUser?.uid),
    [bookings, cafes, currentUser?.uid]
  );

  const selectedCafe = selectedCafeId
    ? cafes.find((c) => c.id === selectedCafeId) || null
    : null;

  const loading = !authReady || (Boolean(currentUser) && !cafesLoaded);

  // Mandatory onboarding if signed in as Cafe Owner and has 0 cafes
  const mustCompleteOnboarding =
    !loading &&
    currentUser?.role === 'owner' &&
    (showOnboardingWizard || ownerCafes.length === 0);

  const handleAuthenticated = (session: UserSession, isNewSignUp: boolean) => {
    setCurrentUser(session);
    setSelectedCafeId(null);
    if (session.role === 'owner') {
      setActiveTab('partner');
      setShowOnboardingWizard(false);
      showToast(
        isNewSignUp
          ? 'Welcome! Complete your gaming cafe setup.'
          : `Signed in as ${session.name}`
      );
    } else {
      setActiveTab('explore');
      setShowOnboardingWizard(false);
      showToast(
        isNewSignUp
          ? `Welcome to Wasdo, ${session.name}!`
          : `Signed in as ${session.name}`
      );
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = async () => {
    await signOutUserAccount();
    setCurrentUser(null);
    setSelectedCafeId(null);
    setPendingDraft(null);
    setActivePassModal(null);
    setActiveSquadId(null);
    setActiveSquadSplit(null);
    setActiveSquadShares([]);
    setSquadCreateSeed(null);
    setUserSquadSplits([]);
    setShowOnboardingWizard(false);
    setActiveTab('explore');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectTab = (tab: AppTab) => {
    setActiveTab(tab);
    if (tab !== 'explore') {
      setSelectedCafeId(null);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveProfile = async (
    updates: Partial<Pick<UserSession, 'name' | 'phone' | 'bio' | 'avatarUrl'>>
  ) => {
    if (!currentUser) return;
    const saved = await updateUserProfile(currentUser, updates);
    setCurrentUser(saved);
    showToast('Saved! Profile synced to cloud.');
  };

  const handleSwitchRole = async (nextRole: UserRole) => {
    if (!currentUser) return;
    try {
      const saved = await updateUserProfile(currentUser, { role: nextRole });
      setCurrentUser(saved);
      setSelectedCafeId(null);
      setShowOnboardingWizard(false);
      setActiveTab(nextRole === 'owner' ? 'partner' : 'explore');
      showToast(
        nextRole === 'owner'
          ? 'Switched to Cafe Owner view.'
          : 'Switched to Gamer view.'
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      showToast('Could not switch account mode. Please try again.');
    }
  };

  const finalizeBooking = async (
    draft: PendingBookingDraft,
    payment: CompletedPaymentResult
  ) => {
    if (!currentUser) return;

    const customerCount = Math.max(
      1,
      Math.min(100, Math.round(draft.customerCount ?? draft.quantity ?? 1))
    );
    const rigCount = Math.max(
      1,
      Math.min(20, Math.round(draft.quantity || draft.selectedSeats.length || 1))
    );
    const inFreeTrial = isCafeInFreeTrial(draft.cafe);
    const cafePlatformFee = inFreeTrial
      ? 0
      : WASDO_CAFE_HOURLY_FEE_INR *
        rigCount *
        Math.max(1, Math.round(draft.durationHours || 1));

    const newBooking: Booking = {
      id: `bkg-${Date.now()}`,
      passCode: generatePassCode(),
      cafeId: draft.cafe.id,
      cafeOwnerId: draft.cafe.ownerId,
      cafeName: draft.cafe.name,
      cafeLocation: `${draft.cafe.area}, ${draft.cafe.city}`,
      gamerId: currentUser.uid,
      gamerName: draft.gamerName,
      gamerPhone: draft.gamerPhone,
      stationType: draft.stationType,
      stationLabel: draft.stationLabel,
      seatAssigned: draft.selectedSeats.join(', '),
      selectedSeats: draft.selectedSeats,
      quantity: draft.quantity,
      customerCount,
      hourlyRate: draft.hourlyRate,
      date: draft.date,
      timeSlot: draft.timeSlot,
      durationHours: draft.durationHours,
      stationSubtotal: draft.stationSubtotal,
      snacks: draft.snacks,
      snacksSubtotal: draft.snacksSubtotal,
      loyaltyRewardSnackId: draft.loyaltyRewardSnackId,
      loyaltyRewardSnackName: draft.loyaltyRewardSnackName,
      loyaltyDiscountAmount: draft.loyaltyDiscountAmount,
      platformFee: draft.platformFee,
      cafePlatformFee,
      cafePayoutAmount: draft.cafePayoutAmount,
      totalAmount: draft.totalAmount,
      amountPaidNow: payment.amountPaidNow,
      balanceDueAtCafe: payment.balanceDueAtCafe,
      cafeBalanceSettled: payment.balanceDueAtCafe === 0,
      paymentId: payment.paymentId,
      paymentMode: payment.paymentMode,
      paymentStatus: payment.paymentStatus,
      cafePaymentUtr: payment.cafePaymentUtr,
      paymentMethod: payment.paymentMethod,
      paymentDetail: payment.paymentDetail,
      bookingStatus: 'confirmed',
      snackStatus: draft.snacks.length > 0 ? 'pending' : 'none',
      createdAt: new Date().toISOString(),
    };

    try {
      const saved = await createBooking(newBooking, draft.cafe.ownerId);
      if (payment.squadSplitId) {
        void updateSquadSplitConfig(payment.squadSplitId, {
          bookingId: saved.id,
          passCode: saved.passCode,
        }).catch(() => {
          // Non-fatal linking fallback
        });
      }
      setPendingDraft(null);
      setActivePassModal(saved);
      showToast(`Booking confirmed! Pass ${saved.passCode} ready.`);
    } catch {
      showToast('Could not save booking to cloud. Please try again.');
    }
  };

  const handlePaymentSuccess = async (payment: CompletedPaymentResult) => {
    if (!pendingDraft) return;
    await finalizeBooking(pendingDraft, payment);
  };

  const handleConfirmPayAtCafe = async (draft: PendingBookingDraft) => {
    await finalizeBooking(draft, {
      paymentId: `CAFE-${Date.now().toString().slice(-8)}`,
      paymentMode: 'pay_at_cafe',
      paymentMethod: 'upi',
      paymentStatus: 'pay_at_cafe',
      paymentDetail: `Pay ₹${draft.totalAmount} at ${draft.cafe.name} Counter`,
      amountPaidNow: draft.platformFee,
      balanceDueAtCafe: draft.totalAmount,
    });
  };

  const handleCafeCreated = async (newCafe: Cafe) => {
    const saved = await createCafeInCloud(newCafe);
    setCafes((prev) => [saved, ...prev.filter((c) => c.id !== saved.id)]);
    setShowOnboardingWizard(false);
    setActiveTab('partner');
    showToast(`Published! ${saved.name} is now live across all devices.`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCafeUpdated = async (updatedCafe: Cafe) => {
    await updateCafeInCloud(updatedCafe);
    showToast('Published! Cafe listing updated live.');
  };

  const handleDeleteCafe = async (cafeId: string) => {
    const target = cafes.find((c) => c.id === cafeId);
    await deleteCafeInCloud(cafeId);
    setCafes((prev) => prev.filter((c) => c.id !== cafeId));
    if (selectedCafeId === cafeId) {
      setSelectedCafeId(null);
    }
    showToast(`${target?.name || 'Cafe'} has been shut down and removed.`);
  };

  const handleSubmitReview = async (params: {
    cafeId: string;
    rating: number;
    comment?: string;
  }) => {
    if (!currentUser) return;
    await upsertCafeReview({
      cafeId: params.cafeId,
      userName: currentUser.name,
      rating: params.rating,
      comment: params.comment,
    });
    showToast('Rating saved!');
  };

  const handleSubmitWeeklySettlement = async (params: {
    cafeId: string;
    cafeOwnerId: string;
    cafeName: string;
    weekKey: string;
    ordersCount: number;
    feeAmount: number;
    utr: string;
  }) => {
    await upsertWeeklySettlement({
      ...params,
      status: 'submitted',
    });
    showToast('Weekly Wasdo fee UTR submitted!');
  };

  const handleVerifyWeeklySettlement = async (params: {
    cafeId: string;
    cafeOwnerId: string;
    cafeName: string;
    weekKey: string;
    ordersCount: number;
    feeAmount: number;
    utr: string;
  }) => {
    await upsertWeeklySettlement({
      ...params,
      status: 'verified',
    });
    showToast(`Verified weekly settlement for ${params.cafeName}.`);
  };

  const handleUpdateBookingStatus = async (
    bookingId: string,
    status: BookingStatus
  ) => {
    const booking = bookings.find((b) => b.id === bookingId);
    if (!booking) return;
    try {
      await updateBookingStatus(bookingId, booking.cafeId, status);
    } catch {
      showToast('Could not update booking status.');
    }
  };

  const handleUpdateSnackStatus = async (
    bookingId: string,
    status: SnackOrderStatus
  ) => {
    try {
      await updateSnackStatus(bookingId, status);
    } catch {
      showToast('Could not update snack status.');
    }
  };

  const handleToggleCafeBalanceSettled = async (
    bookingId: string,
    settled: boolean
  ) => {
    try {
      await updateCafeBalanceSettled(bookingId, settled);
      showToast(
        settled
          ? 'Counter balance marked as paid.'
          : 'Counter balance marked as due.'
      );
    } catch {
      showToast('Could not update counter balance status.');
    }
  };

  const handleUpdatePaymentStatus = async (
    bookingId: string,
    paymentStatus: BookingPaymentStatus
  ) => {
    try {
      await updateBookingPaymentStatus(bookingId, paymentStatus);
      showToast(
        paymentStatus === 'paid'
          ? 'UPI payment verified as Paid.'
          : 'Payment marked Pending Verification.'
      );
    } catch {
      showToast('Could not update payment verification status.');
    }
  };

  const handleOpenSquadSplitForBooking = (booking: Booking) => {
    setActivePassModal(null);
    const existingSplit = userSquadSplits.find(
      (s) => s.bookingId === booking.id && s.status !== 'cancelled'
    );
    if (existingSplit) {
      setSquadCreateSeed(null);
      setActiveSquadId(existingSplit.id);
      return;
    }

    const cafe = cafes.find((c) => c.id === booking.cafeId);
    const cafeUpiId = normalizeUpiVpa(
      cafe?.payoutDetails?.upiId?.trim() || buildSampleCafeUpiId(booking.cafeName)
    );
    const cafePayeeName =
      cafe?.payoutDetails?.accountHolderName?.trim() || booking.cafeName;

    setActiveSquadId(null);
    setSquadCreateSeed({
      bookingId: booking.id,
      passCode: booking.passCode,
      cafeId: booking.cafeId,
      cafeName: booking.cafeName,
      cafeLocation: booking.cafeLocation,
      cafeUpiId,
      cafePayeeName,
      stationLabel: booking.stationLabel,
      seatAssigned: booking.seatAssigned,
      date: booking.date,
      timeSlot: booking.timeSlot,
      durationHours: booking.durationHours,
      totalAmount: booking.totalAmount,
      suggestedSquadSize: Math.max(2, Math.min(12, booking.quantity || 2)),
      defaultCreatorPaid: booking.paymentMode !== 'pay_at_cafe',
    });
  };

  const handleCreateSquadSplitFromCheckout = async (params: {
    draft: PendingBookingDraft;
    squadSize: number;
    splitTargetMode: SquadSplitTargetMode;
    targetUpiId: string;
    targetPayeeName: string;
    creatorPaid: boolean;
  }): Promise<SquadSplit> => {
    if (!currentUser) {
      throw new Error('Please sign in first.');
    }
    const created = await createSquadSplitInCloud({
      creatorName: currentUser.name,
      cafeId: params.draft.cafe.id,
      cafeName: params.draft.cafe.name,
      cafeLocation: `${params.draft.cafe.area}, ${params.draft.cafe.city}`,
      stationLabel: params.draft.stationLabel,
      seatAssigned: params.draft.selectedSeats.join(', '),
      date: params.draft.date,
      timeSlot: params.draft.timeSlot,
      durationHours: params.draft.durationHours,
      totalAmount: params.draft.totalAmount,
      squadSize: params.squadSize,
      splitTargetMode: params.splitTargetMode,
      targetUpiId: params.targetUpiId,
      targetPayeeName: params.targetPayeeName,
      creatorPaid: params.creatorPaid,
    });
    showToast('Live squad UPI invite created!');
    return created;
  };

  const handleCreateSquadSplitFromModal = async (params: {
    seed: SquadSplitCreateSeed;
    squadSize: number;
    splitTargetMode: SquadSplitTargetMode;
    targetUpiId: string;
    targetPayeeName: string;
    creatorPaid: boolean;
  }): Promise<SquadSplit> => {
    if (!currentUser) {
      throw new Error('Please sign in first.');
    }
    const created = await createSquadSplitInCloud({
      creatorName: currentUser.name,
      bookingId: params.seed.bookingId,
      passCode: params.seed.passCode,
      cafeId: params.seed.cafeId,
      cafeName: params.seed.cafeName,
      cafeLocation: params.seed.cafeLocation,
      stationLabel: params.seed.stationLabel,
      seatAssigned: params.seed.seatAssigned,
      date: params.seed.date,
      timeSlot: params.seed.timeSlot,
      durationHours: params.seed.durationHours,
      totalAmount: params.seed.totalAmount,
      squadSize: params.squadSize,
      splitTargetMode: params.splitTargetMode,
      targetUpiId: params.targetUpiId,
      targetPayeeName: params.targetPayeeName,
      creatorPaid: params.creatorPaid,
    });
    setSquadCreateSeed(null);
    setActiveSquadId(created.id);
    showToast('Squad split live! Copy invite link to share with friends.');
    return created;
  };

  const handleUpdateSquadSplitConfig = async (
    squadId: string,
    updates: {
      squadSize?: number;
      totalAmount?: number;
      splitTargetMode?: SquadSplitTargetMode;
      targetUpiId?: string;
      targetPayeeName?: string;
      status?: SquadSplitStatus;
    }
  ) => {
    await updateSquadSplitConfig(squadId, updates);
    showToast('Squad split updated.');
  };

  const handleUpsertMySquadShare = async (params: {
    squadSplit: SquadSplit;
    userName: string;
    paymentStatus: SquadShareStatus;
    utr?: string;
  }) => {
    await joinAndUpsertSquadShare(params);
    showToast(
      params.paymentStatus === 'paid'
        ? 'Your split share marked Paid!'
        : 'Your split share set to Pending.'
    );
  };

  const handleHostMarkMemberShare = async (params: {
    squadId: string;
    memberUserId: string;
    paymentStatus: SquadShareStatus;
  }) => {
    await markSquadShareStatusAsHost(params);
    showToast(
      params.paymentStatus === 'paid'
        ? 'Member share confirmed Paid.'
        : 'Member share marked Pending.'
    );
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <p className="text-lg font-bold tracking-tight text-[#111827]">Wasdo</p>
          <p className="text-xs text-[#6B7280]">Connecting to live cloud...</p>
        </div>
      </div>
    );
  }

  // Mandatory first-page Google Sign-In Auth Gate
  if (!currentUser) {
    return (
      <>
        <AuthGate onAuthenticated={handleAuthenticated} />
        <Toast message={toastMessage} onDismiss={() => setToastMessage(null)} />
      </>
    );
  }

  const livePassModal = activePassModal
    ? bookings.find((b) => b.id === activePassModal.id) || activePassModal
    : null;

  const isOnboardingLocked =
    currentUser.role === 'owner' && ownerCafes.length === 0 && !loading;

  return (
    <div className="min-h-screen bg-white text-[#111827] flex flex-col">
      <Navbar
        user={currentUser}
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onLogout={handleLogout}
        passesCount={gamerBookings.length}
        isOnboardingLocked={isOnboardingLocked}
      />

      <Toast message={toastMessage} onDismiss={() => setToastMessage(null)} />

      <main className="flex-1">
        {loading ? (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-12">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {[0, 1].map((idx) => (
                <div
                  key={idx}
                  className="bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl h-80 animate-pulse"
                />
              ))}
            </div>
          </div>
        ) : mustCompleteOnboarding ? (
          <CafeOnboardingWizard
            owner={currentUser}
            onComplete={handleCafeCreated}
            onCancel={
              ownerCafes.length > 0
                ? () => setShowOnboardingWizard(false)
                : undefined
            }
            onSwitchToGamer={
              ownerCafes.length === 0
                ? () => void handleSwitchRole('gamer')
                : undefined
            }
          />
        ) : activeTab === 'partner' && currentUser.role === 'owner' ? (
          <CafeAdminDashboard
            owner={currentUser}
            ownerCafes={ownerCafes}
            bookings={bookings}
            reviews={reviews}
            weeklySettlements={ownerSettlements}
            initialCheckInBookingId={scannedCheckIn?.bookingId || null}
            initialCheckInPassCode={scannedCheckIn?.passCode || null}
            onClearCheckIn={() => setScannedCheckIn(null)}
            onRegisterAnotherCafe={() => setShowOnboardingWizard(true)}
            onOpenProfileEditor={() => handleSelectTab('profile')}
            onUpdateBookingStatus={handleUpdateBookingStatus}
            onUpdateSnackStatus={handleUpdateSnackStatus}
            onToggleCafeBalanceSettled={handleToggleCafeBalanceSettled}
            onUpdatePaymentStatus={handleUpdatePaymentStatus}
            onUpdateCafe={handleCafeUpdated}
            onDeleteCafe={handleDeleteCafe}
            onSubmitWeeklySettlement={handleSubmitWeeklySettlement}
            onPreviewCafeInFeed={(cafe) => {
              setSelectedCafeId(cafe.id);
              setActiveTab('explore');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : activeTab === 'platform' && isPlatformAdmin ? (
          <PlatformLedgerView
            bookings={adminBookings}
            cafes={cafes}
            weeklySettlements={adminSettlements}
            adminEmail={currentUser.email}
            onVerifyWeeklySettlement={handleVerifyWeeklySettlement}
          />
        ) : activeTab === 'profile' ? (
          <ProfileView
            user={currentUser}
            ownerCafes={ownerCafes}
            loyaltyCards={
              currentUser.role === 'gamer' ? gamerLoyaltyCards : undefined
            }
            onSaveProfile={handleSaveProfile}
            onSwitchRole={handleSwitchRole}
            onUpdateCafe={handleCafeUpdated}
            onLogout={handleLogout}
          />
        ) : activeTab === 'passes' ? (
          <MyPassesView
            bookings={gamerBookings}
            loyaltyCards={
              currentUser.role === 'gamer' ? gamerLoyaltyCards : undefined
            }
            squadSplits={userSquadSplits}
            currentUserUid={currentUser.uid}
            onOpenPass={(booking) => setActivePassModal(booking)}
            onOpenSquadSplitForBooking={handleOpenSquadSplitForBooking}
            onOpenSquadSplit={(split) => {
              setSquadCreateSeed(null);
              setActiveSquadId(split.id);
            }}
            onExploreCafes={() => handleSelectTab('explore')}
          />
        ) : selectedCafe ? (
          <CafeDetailBooking
            cafe={selectedCafe}
            bookings={bookings}
            reviews={reviews}
            seatLocks={seatLocks}
            currentUser={currentUser}
            onBack={() => setSelectedCafeId(null)}
            onProceedToCheckout={(draft) => setPendingDraft(draft)}
            onConfirmPayAtCafe={handleConfirmPayAtCafe}
            onSubmitReview={handleSubmitReview}
          />
        ) : (
          <ExploreCafes
            cafes={cafes}
            reviews={reviews}
            loyaltyCards={
              currentUser.role === 'gamer' ? gamerLoyaltyCards : undefined
            }
            onSelectCafe={(cafe) => {
              setSelectedCafeId(cafe.id);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onListCafeClick={() => {
              if (currentUser.role === 'owner') {
                setShowOnboardingWizard(true);
                setActiveTab('partner');
              } else {
                void handleSwitchRole('owner');
              }
            }}
          />
        )}
      </main>

      {/* Quiet Desktop Footer */}
      <footer className="hidden md:block border-t border-[#E5E7EB] bg-white">
        <div className="max-w-6xl mx-auto px-6 py-6 flex items-center justify-between text-xs text-[#6B7280]">
          <span>Wasdo Gaming Network</span>
          <span>
            Signed in as {currentUser.name} (
            {currentUser.role === 'owner' ? 'Cafe Owner' : 'Gamer'})
          </span>
        </div>
      </footer>

      {/* Direct Fixed-Amount UPI Checkout Modal */}
      {pendingDraft && (
        <UpiCheckoutModal
          draft={pendingDraft}
          currentUserName={currentUser.name}
          onClose={() => setPendingDraft(null)}
          onPaymentSuccess={handlePaymentSuccess}
          onCreateSquadSplit={handleCreateSquadSplitFromCheckout}
          onOpenLiveSquadSplit={(split) => {
            setSquadCreateSeed(null);
            setActiveSquadId(split.id);
          }}
        />
      )}

      {/* Confirmed Booking Pass Modal */}
      {livePassModal && (
        <BookingPassModal
          booking={livePassModal}
          onClose={() => setActivePassModal(null)}
          onOpenSquadSplit={handleOpenSquadSplitForBooking}
          onViewAllPasses={
            currentUser.role === 'gamer' && activeTab !== 'passes'
              ? () => {
                  setActivePassModal(null);
                  setSelectedCafeId(null);
                  setActiveTab('passes');
                }
              : undefined
          }
        />
      )}

      {/* Squad Sharing & UPI Split Modal */}
      {(Boolean(activeSquadId) || Boolean(squadCreateSeed)) && (
        <SquadSplitModal
          currentUser={currentUser}
          liveSplit={activeSquadSplit}
          shares={activeSquadShares}
          createSeed={squadCreateSeed}
          loadingLiveSplit={activeSquadLoading}
          onClose={() => {
            setActiveSquadId(null);
            setSquadCreateSeed(null);
          }}
          onCreateSplit={handleCreateSquadSplitFromModal}
          onUpdateSplitConfig={handleUpdateSquadSplitConfig}
          onUpsertMyShare={handleUpsertMySquadShare}
          onHostMarkMemberShare={handleHostMarkMemberShare}
        />
      )}
    </div>
  );
}
