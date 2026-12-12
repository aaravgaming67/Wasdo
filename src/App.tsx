import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AppTab,
  Booking,
  BookingStatus,
  Cafe,
  SnackOrderStatus,
  UserSession,
} from './types/wasdo';
import {
  createBooking,
  getSavedUserSession,
  loadBookings,
  loadCafes,
  saveCafe,
  signOutUserAccount,
  updateBookingStatus,
  updateCafeBalanceSettled,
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
import { Toast } from './components/Toast';
import { getAllCafeLoyaltyCards } from './lib/loyalty';

function generatePassCode(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `WSD-${num}`;
}

export default function App() {
  const [currentUser, setCurrentUser] = useState<UserSession | null>(() =>
    getSavedUserSession()
  );

  const [activeTab, setActiveTab] = useState<AppTab>(() => {
    const saved = getSavedUserSession();
    return saved?.role === 'owner' ? 'partner' : 'explore';
  });

  const [cafes, setCafes] = useState<Cafe[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);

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
    }, 3000);
  }, []);

  const refreshSharedData = useCallback(async () => {
    const [loadedCafes, loadedBookings] = await Promise.all([
      loadCafes(),
      loadBookings(),
    ]);
    setCafes(loadedCafes);
    setBookings(loadedBookings);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([loadCafes(), loadBookings()])
      .then(([loadedCafes, loadedBookings]) => {
        if (!active) return;
        setCafes(loadedCafes);
        setBookings(loadedBookings);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void refreshSharedData();
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      active = false;
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [refreshSharedData]);

  const ownerCafes = useMemo(() => {
    if (!currentUser || currentUser.role !== 'owner') return [];
    const userEmail = currentUser.email.toLowerCase();
    return cafes.filter(
      (c) =>
        c.ownerId === currentUser.uid ||
        (c.ownerEmail || '').toLowerCase() === userEmail
    );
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

  // Mandatory onboarding if signed in as Cafe Owner and either freshly signed up or has 0 cafes
  const mustCompleteOnboarding =
    !loading &&
    currentUser?.role === 'owner' &&
    (showOnboardingWizard || ownerCafes.length === 0);

  const handleAuthenticated = (session: UserSession, isNewSignUp: boolean) => {
    setCurrentUser(session);
    setSelectedCafeId(null);
    void refreshSharedData();
    if (session.role === 'owner') {
      setActiveTab('partner');
      if (isNewSignUp) {
        setShowOnboardingWizard(true);
        showToast('Account created! Complete your cafe setup.');
      } else {
        setShowOnboardingWizard(false);
        showToast(`Signed in as ${session.name}`);
      }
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
    void refreshSharedData();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveProfile = async (
    updates: Partial<Pick<UserSession, 'name' | 'phone' | 'bio' | 'avatarUrl'>>
  ) => {
    if (!currentUser) return;
    // Update React state immediately so new avatar & details appear live right away
    const optimistic: UserSession = { ...currentUser, ...updates };
    setCurrentUser(optimistic);
    const saved = await updateUserProfile(currentUser, updates);
    setCurrentUser(saved);
    showToast('Published! Profile updated.');
  };

  const handlePaymentSuccess = async (payment: CompletedPaymentResult) => {
    if (!pendingDraft || !currentUser) return;

    const newBooking: Booking = {
      id: `bkg-${Date.now()}`,
      passCode: generatePassCode(),
      cafeId: pendingDraft.cafe.id,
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
      totalAmount: pendingDraft.totalAmount,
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

    // Immediate state update + non-blocking persistence
    setBookings((prev) => [newBooking, ...prev]);
    setPendingDraft(null);
    setActivePassModal(newBooking);
    await createBooking(newBooking);
    showToast(`Booking confirmed! Pass ${newBooking.passCode} ready.`);
  };

  const handleCafeCreated = async (newCafe: Cafe) => {
    // Immediate state update so cafe appears live without waiting on network
    setCafes((prev) => [newCafe, ...prev.filter((c) => c.id !== newCafe.id)]);
    setShowOnboardingWizard(false);
    setActiveTab('partner');
    await saveCafe(newCafe);
    showToast(`Published! ${newCafe.name} is now live on Wasdo.`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCafeUpdated = async (updatedCafe: Cafe) => {
    setCafes((prev) =>
      prev.map((c) => (c.id === updatedCafe.id ? updatedCafe : c))
    );
    await saveCafe(updatedCafe);
    showToast('Published! Cafe listing updated live.');
  };

  const handleUpdateBookingStatus = async (
    bookingId: string,
    status: BookingStatus
  ) => {
    setBookings((prev) =>
      prev.map((b) => (b.id === bookingId ? { ...b, bookingStatus: status } : b))
    );
    await updateBookingStatus(bookingId, status);
  };

  const handleUpdateSnackStatus = async (
    bookingId: string,
    status: SnackOrderStatus
  ) => {
    setBookings((prev) =>
      prev.map((b) => (b.id === bookingId ? { ...b, snackStatus: status } : b))
    );
    await updateSnackStatus(bookingId, status);
  };

  const handleToggleCafeBalanceSettled = async (
    bookingId: string,
    settled: boolean
  ) => {
    setBookings((prev) =>
      prev.map((b) =>
        b.id === bookingId ? { ...b, cafeBalanceSettled: settled } : b
      )
    );
    await updateCafeBalanceSettled(bookingId, settled);
    showToast(
      settled
        ? 'Counter balance marked as paid.'
        : 'Counter balance marked as due.'
    );
  };

  // Mandatory first-page Sign In / Sign Up Auth Gate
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
        ) : activeTab === 'profile' ? (
          <ProfileView
            user={currentUser}
            ownerCafes={ownerCafes}
            loyaltyCards={
              currentUser.role === 'gamer' ? gamerLoyaltyCards : undefined
            }
            onSaveProfile={handleSaveProfile}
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
                handleLogout();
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

      {/* Razorpay Checkout Modal */}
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
