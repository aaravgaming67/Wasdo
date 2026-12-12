import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AppTab,
  Booking,
  BookingStatus,
  Cafe,
  SeatLock,
  SnackOrderStatus,
  UserRole,
  UserSession,
} from './types/wasdo';
import {
  createBooking,
  createCafeInCloud,
  signOutUserAccount,
  subscribeAdminAllBookings,
  subscribeAuthState,
  subscribeCafeSeatLocks,
  subscribeListedCafes,
  subscribeUserBookings,
  updateBookingStatus,
  updateCafeBalanceSettled,
  updateCafeInCloud,
  updateSnackStatus,
  updateUserProfile,
} from './services/wasdoStore';
import { AuthGate } from './components/AuthGate';
import { Navbar } from './components/Navbar';
import { ExploreCafes } from './components/ExploreCafes';
import {
  CafeDetailBooking,
  type PendingBookingDraft,
} from './components/CafeDetailBooking';
import {
  RazorpayModal,
  type CompletedPaymentResult,
} from './components/RazorpayModal';
import { BookingPassModal } from './components/BookingPassModal';
import { MyPassesView } from './components/MyPassesView';
import { ProfileView } from './components/ProfileView';
import { CafeOnboardingWizard } from './components/CafeOnboardingWizard';
import { CafeAdminDashboard } from './components/CafeAdminDashboard';
import { PlatformLedgerView } from './components/PlatformLedgerView';
import { Toast } from './components/Toast';
import { getAllCafeLoyaltyCards } from './lib/loyalty';
import { isPlatformAdminEmail } from './lib/payments';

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
  const [seatLocks, setSeatLocks] = useState<SeatLock[]>([]);

  const [selectedCafeId, setSelectedCafeId] = useState<string | null>(null);
  const [pendingDraft, setPendingDraft] = useState<PendingBookingDraft | null>(
    null
  );
  const [activePassModal, setActivePassModal] = useState<Booking | null>(null);
  const [showOnboardingWizard, setShowOnboardingWizard] = useState(false);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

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

    const unsubAdminBookings = isPlatformAdmin
      ? subscribeAdminAllBookings((allBookings) => {
          setAdminBookings(allBookings);
        })
      : undefined;

    return () => {
      unsubCafes();
      unsubBookings();
      unsubAdminBookings?.();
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

  const handlePaymentSuccess = async (payment: CompletedPaymentResult) => {
    if (!pendingDraft || !currentUser) return;

    const newBooking: Booking = {
      id: `bkg-${Date.now()}`,
      passCode: generatePassCode(),
      cafeId: pendingDraft.cafe.id,
      cafeOwnerId: pendingDraft.cafe.ownerId,
      cafeName: pendingDraft.cafe.name,
      cafeLocation: `${pendingDraft.cafe.area}, ${pendingDraft.cafe.city}`,
      gamerId: currentUser.uid,
      gamerName: pendingDraft.gamerName,
      gamerPhone: pendingDraft.gamerPhone,
      stationType: pendingDraft.stationType,
      stationLabel: pendingDraft.stationLabel,
      seatAssigned: pendingDraft.selectedSeats.join(', '),
      selectedSeats: pendingDraft.selectedSeats,
      quantity: pendingDraft.quantity,
      hourlyRate: pendingDraft.hourlyRate,
      date: pendingDraft.date,
      timeSlot: pendingDraft.timeSlot,
      durationHours: pendingDraft.durationHours,
      stationSubtotal: pendingDraft.stationSubtotal,
      snacks: pendingDraft.snacks,
      snacksSubtotal: pendingDraft.snacksSubtotal,
      loyaltyRewardSnackId: pendingDraft.loyaltyRewardSnackId,
      loyaltyRewardSnackName: pendingDraft.loyaltyRewardSnackName,
      loyaltyDiscountAmount: pendingDraft.loyaltyDiscountAmount,
      platformFee: pendingDraft.platformFee,
      cafePayoutAmount: pendingDraft.cafePayoutAmount,
      totalAmount: Math.max(5, pendingDraft.cafePayoutAmount),
      amountPaidNow: payment.amountPaidNow,
      balanceDueAtCafe: payment.balanceDueAtCafe,
      cafeBalanceSettled: payment.balanceDueAtCafe === 0,
      paymentId: payment.paymentId,
      paymentMode: payment.paymentMode,
      cafePaymentUtr: payment.cafePaymentUtr,
      platformFeeUtr: payment.platformFeeUtr,
      paymentMethod: payment.paymentMethod,
      paymentDetail: payment.paymentDetail,
      bookingStatus: 'confirmed',
      snackStatus: pendingDraft.snacks.length > 0 ? 'pending' : 'none',
      createdAt: new Date().toISOString(),
    };

    try {
      const saved = await createBooking(newBooking, pendingDraft.cafe.ownerId);
      setPendingDraft(null);
      setActivePassModal(saved);
      showToast(`Booking confirmed! Pass ${saved.passCode} ready.`);
    } catch {
      showToast('Could not save booking to cloud. Please try again.');
    }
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
          />
        ) : activeTab === 'partner' && currentUser.role === 'owner' ? (
          <CafeAdminDashboard
            owner={currentUser}
            ownerCafes={ownerCafes}
            bookings={bookings}
            onRegisterAnotherCafe={() => setShowOnboardingWizard(true)}
            onOpenProfileEditor={() => handleSelectTab('profile')}
            onUpdateBookingStatus={handleUpdateBookingStatus}
            onUpdateSnackStatus={handleUpdateSnackStatus}
            onToggleCafeBalanceSettled={handleToggleCafeBalanceSettled}
            onUpdateCafe={handleCafeUpdated}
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
            adminEmail={currentUser.email}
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
            onOpenPass={(booking) => setActivePassModal(booking)}
            onExploreCafes={() => handleSelectTab('explore')}
          />
        ) : selectedCafe ? (
          <CafeDetailBooking
            cafe={selectedCafe}
            bookings={bookings}
            seatLocks={seatLocks}
            currentUser={currentUser}
            onBack={() => setSelectedCafeId(null)}
            onProceedToCheckout={(draft) => setPendingDraft(draft)}
          />
        ) : (
          <ExploreCafes
            cafes={cafes}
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

      {/* Checkout Modal */}
      {pendingDraft && (
        <RazorpayModal
          draft={pendingDraft}
          onClose={() => setPendingDraft(null)}
          onPaymentSuccess={handlePaymentSuccess}
        />
      )}

      {/* Confirmed Booking Pass Modal */}
      {livePassModal && (
        <BookingPassModal
          booking={livePassModal}
          onClose={() => setActivePassModal(null)}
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
    </div>
  );
}
