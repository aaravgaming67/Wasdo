import { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Camera,
  Check,
  ExternalLink,
  Image as ImageIcon,
  Plus,
  Smartphone,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import type {
  Booking,
  BookingStatus,
  Cafe,
  CafePayoutDetails,
  CafePayoutMethod,
  OwnerSession,
  SnackCategory,
  SnackItem,
  SnackOrderStatus,
} from '../types/wasdo';
import { readUploadedImage } from '../lib/imageUpload';
import {
  isValidIfsc,
  isValidUpiOrMobile,
  maskBankAccount,
  WASDO_BOOKING_FEE_INR,
} from '../lib/payments';
import { AdminSeatMapView } from './AdminSeatMapView';

interface CafeAdminDashboardProps {
  owner: OwnerSession;
  ownerCafes: Cafe[];
  bookings: Booking[];
  onRegisterAnotherCafe: () => void;
  onOpenProfileEditor: () => void;
  onUpdateBookingStatus: (bookingId: string, status: BookingStatus) => Promise<void>;
  onUpdateSnackStatus: (bookingId: string, status: SnackOrderStatus) => Promise<void>;
  onToggleCafeBalanceSettled: (bookingId: string, settled: boolean) => Promise<void>;
  onUpdateCafe: (cafe: Cafe) => Promise<void>;
  onPreviewCafeInFeed: (cafe: Cafe) => void;
}

type AdminSection = 'seats' | 'bookings' | 'snacks' | 'menu' | 'payouts';

const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  confirmed: 'Confirmed',
  'checked-in': 'Checked In',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

const SNACK_STATUS_LABEL: Record<SnackOrderStatus, string> = {
  none: 'No Snacks',
  pending: 'Pending',
  preparing: 'Preparing',
  delivered: 'Delivered to Seat',
};

export function CafeAdminDashboard({
  owner,
  ownerCafes,
  bookings,
  onRegisterAnotherCafe,
  onOpenProfileEditor,
  onUpdateBookingStatus,
  onUpdateSnackStatus,
  onToggleCafeBalanceSettled,
  onUpdateCafe,
  onPreviewCafeInFeed,
}: CafeAdminDashboardProps) {
  const [selectedCafeId, setSelectedCafeId] = useState<string>(
    ownerCafes[0]?.id || ''
  );
  const [activeSection, setActiveSection] = useState<AdminSection>('seats');

  // Inline price drafts for existing snacks
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [savedSnackId, setSavedSnackId] = useState<string | null>(null);

  // Add new snack form state
  const [newSnackName, setNewSnackName] = useState('');
  const [newSnackCategory, setNewSnackCategory] = useState<SnackCategory>('Drink');
  const [newSnackPrice, setNewSnackPrice] = useState('');
  const [newSnackDesc, setNewSnackDesc] = useState('');
  const [newSnackInStock, setNewSnackInStock] = useState(true);
  const [newSnackImage, setNewSnackImage] = useState('');
  const [addingSnack, setAddingSnack] = useState(false);
  const [menuError, setMenuError] = useState('');

  // Payout editor state
  const [payoutMethod, setPayoutMethod] = useState<CafePayoutMethod>('upi');
  const [payoutHolder, setPayoutHolder] = useState('');
  const [payoutUpi, setPayoutUpi] = useState('');
  const [payoutBankAcct, setPayoutBankAcct] = useState('');
  const [payoutIfsc, setPayoutIfsc] = useState('');
  const [payoutBankName, setPayoutBankName] = useState('');
  const [payoutRzpAcc, setPayoutRzpAcc] = useState('');
  const [payoutError, setPayoutError] = useState('');
  const [savingPayout, setSavingPayout] = useState(false);
  const [payoutSaved, setPayoutSaved] = useState(false);

  const activeCafe = useMemo(
    () => ownerCafes.find((c) => c.id === selectedCafeId) || ownerCafes[0],
    [ownerCafes, selectedCafeId]
  );

  // Sync price drafts & payout details when cafe changes
  useEffect(() => {
    if (!activeCafe) return;
    const next: Record<string, string> = {};
    for (const s of activeCafe.snacks) {
      next[s.id] = String(s.price);
    }
    setPriceDrafts(next);

    const p = activeCafe.payoutDetails;
    setPayoutMethod(p?.payoutMethod || 'upi');
    setPayoutHolder(p?.accountHolderName || owner.name || '');
    setPayoutUpi(p?.upiId || '');
    setPayoutBankAcct(p?.bankAccountNumber || '');
    setPayoutIfsc(p?.ifscCode || '');
    setPayoutBankName(p?.bankName || '');
    setPayoutRzpAcc(p?.razorpayAccountId || '');
    setPayoutError('');
    setPayoutSaved(false);
  }, [activeCafe?.id, activeCafe?.snacks, activeCafe?.payoutDetails, owner.name]);

  const cafeBookings = useMemo(() => {
    if (!activeCafe) return [];
    return bookings.filter((b) => b.cafeId === activeCafe.id);
  }, [bookings, activeCafe]);

  const snackBookings = useMemo(
    () =>
      cafeBookings.filter(
        (b) => b.snacks.length > 0 && b.bookingStatus !== 'cancelled'
      ),
    [cafeBookings]
  );

  const { collectedRevenue, pendingCounterRevenue } = useMemo(() => {
    let collected = 0;
    let pending = 0;
    for (const b of cafeBookings) {
      if (b.bookingStatus === 'cancelled') continue;
      const cafeShare =
        b.cafePayoutAmount ?? b.stationSubtotal + b.snacksSubtotal;
      if (b.paymentMode === 'pay_at_cafe' && !b.cafeBalanceSettled) {
        pending += b.balanceDueAtCafe ?? cafeShare;
      } else {
        collected += cafeShare;
      }
    }
    return { collectedRevenue: collected, pendingCounterRevenue: pending };
  }, [cafeBookings]);

  const pendingSnackCount = useMemo(
    () =>
      snackBookings.filter(
        (b) => b.snackStatus === 'pending' || b.snackStatus === 'preparing'
      ).length,
    [snackBookings]
  );

  if (!activeCafe) return null;

  const handleSaveInlinePrice = async (snack: SnackItem) => {
    const raw = priceDrafts[snack.id];
    const parsed = Math.round(Number(raw));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setMenuError(`Enter a valid price in ₹ for ${snack.name}.`);
      return;
    }
    setMenuError('');
    const updatedCafe: Cafe = {
      ...activeCafe,
      snacks: activeCafe.snacks.map((s) =>
        s.id === snack.id ? { ...s, price: parsed } : s
      ),
    };
    await onUpdateCafe(updatedCafe);
    setSavedSnackId(snack.id);
    window.setTimeout(() => {
      setSavedSnackId((curr) => (curr === snack.id ? null : curr));
    }, 1800);
  };

  const handleToggleStock = async (snack: SnackItem) => {
    const nextStock = snack.inStock === false ? true : false;
    const updatedCafe: Cafe = {
      ...activeCafe,
      snacks: activeCafe.snacks.map((s) =>
        s.id === snack.id ? { ...s, inStock: nextStock } : s
      ),
    };
    await onUpdateCafe(updatedCafe);
  };

  const handleSnackThumbUpload = async (
    snackId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMenuError('');
    try {
      const dataUrl = await readUploadedImage(file, 800, 0.7);
      const updatedCafe: Cafe = {
        ...activeCafe,
        snacks: activeCafe.snacks.map((s) =>
          s.id === snackId ? { ...s, imageUrl: dataUrl } : s
        ),
      };
      await onUpdateCafe(updatedCafe);
    } catch (err: unknown) {
      setMenuError(err instanceof Error ? err.message : 'Failed to upload photo.');
    } finally {
      e.target.value = '';
    }
  };

  const handleNewSnackPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMenuError('');
    try {
      const dataUrl = await readUploadedImage(file, 800, 0.7);
      setNewSnackImage(dataUrl);
    } catch (err: unknown) {
      setMenuError(err instanceof Error ? err.message : 'Failed to upload photo.');
    } finally {
      e.target.value = '';
    }
  };

  const handleAddLiveSnack = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newSnackName.trim();
    const price = Math.round(Number(newSnackPrice));
    if (!trimmed) {
      setMenuError('Enter a snack or drink name.');
      return;
    }
    if (!Number.isFinite(price) || price <= 0) {
      setMenuError('Enter a valid price in ₹.');
      return;
    }
    setMenuError('');
    setAddingSnack(true);

    try {
      const newItem: SnackItem = {
        id: `snk-${Date.now()}`,
        name: trimmed,
        category: newSnackCategory,
        price,
        description: newSnackDesc.trim() || undefined,
        imageUrl: newSnackImage || undefined,
        inStock: newSnackInStock,
      };

      const updatedCafe: Cafe = {
        ...activeCafe,
        snacks: [...activeCafe.snacks, newItem],
      };
      await onUpdateCafe(updatedCafe);
      setNewSnackName('');
      setNewSnackPrice('');
      setNewSnackDesc('');
      setNewSnackImage('');
      setNewSnackInStock(true);
    } catch (err: unknown) {
      setMenuError(err instanceof Error ? err.message : 'Could not add snack.');
    } finally {
      setAddingSnack(false);
    }
  };

  const handleRemoveLiveSnack = async (snackId: string) => {
    const updatedCafe: Cafe = {
      ...activeCafe,
      snacks: activeCafe.snacks.filter((s) => s.id !== snackId),
    };
    await onUpdateCafe(updatedCafe);
  };

  const handleSavePayoutDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setPayoutError('');
    if (!payoutHolder.trim()) {
      setPayoutError('Enter the account holder or business name.');
      return;
    }
    if (payoutMethod === 'upi') {
      if (!isValidUpiOrMobile(payoutUpi)) {
        setPayoutError(
          'Enter a valid UPI ID (e.g. cafe@okaxis) or 10-digit UPI mobile number.'
        );
        return;
      }
    } else {
      const digits = payoutBankAcct.replace(/\D/g, '');
      if (digits.length < 9 || digits.length > 18) {
        setPayoutError('Enter a valid bank account number (9 to 18 digits).');
        return;
      }
      if (!isValidIfsc(payoutIfsc)) {
        setPayoutError('Enter a valid 11-character IFSC code.');
        return;
      }
    }
    if (
      payoutRzpAcc.trim() &&
      !/^acc_[A-Za-z0-9]{10,24}$/.test(payoutRzpAcc.trim())
    ) {
      setPayoutError('Razorpay Linked Account ID must start with acc_.');
      return;
    }

    setSavingPayout(true);
    try {
      const nextPayout: CafePayoutDetails = {
        payoutMethod,
        accountHolderName: payoutHolder.trim(),
        upiId: payoutMethod === 'upi' ? payoutUpi.trim() : undefined,
        bankAccountNumber:
          payoutMethod === 'bank' ? payoutBankAcct.replace(/\D/g, '') : undefined,
        ifscCode:
          payoutMethod === 'bank' ? payoutIfsc.trim().toUpperCase() : undefined,
        bankName:
          payoutMethod === 'bank' && payoutBankName.trim()
            ? payoutBankName.trim()
            : undefined,
        razorpayAccountId: payoutRzpAcc.trim() || undefined,
      };
      await onUpdateCafe({ ...activeCafe, payoutDetails: nextPayout });
      setPayoutSaved(true);
      window.setTimeout(() => setPayoutSaved(false), 2500);
    } catch (err: unknown) {
      setPayoutError(
        err instanceof Error ? err.message : 'Could not save payout details.'
      );
    } finally {
      setSavingPayout(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 sm:pt-10 pb-28 md:pb-16 space-y-6">
      {/* Top Owner Header */}
      <div className="pb-6 border-b border-[#E5E7EB] flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#6B7280]">
            Cafe Partner Admin · {owner.name} ({owner.email})
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-[#111827]">
            {activeCafe.name}
          </h1>
          <p className="mt-0.5 text-sm text-[#4B5563]">
            {activeCafe.area}, {activeCafe.city} · ₹{activeCafe.hourlyPcPrice}/hr PC ·{' '}
            {activeCafe.pcSpecs.pcCount} PCs
            {activeCafe.hasConsoles && activeCafe.consoles.length > 0
              ? ` · ${activeCafe.consoles.length} console types`
              : ' · PC-only'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onPreviewCafeInFeed(activeCafe)}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] text-xs font-medium text-[#111827] hover:border-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Preview Booking Page</span>
          </button>

          <button
            type="button"
            onClick={onOpenProfileEditor}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E5E7EB] bg-white text-xs font-medium text-[#111827] hover:border-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Cafe Photos</span>
          </button>

          <button
            type="button"
            onClick={onRegisterAnotherCafe}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#111827] text-white text-xs font-medium hover:bg-[#1F2937] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Cafe</span>
          </button>
        </div>
      </div>

      {/* Multi-Cafe Selector (if owner manages >1 cafe) */}
      {ownerCafes.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {ownerCafes.map((c) => {
            const active = c.id === activeCafe.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCafeId(c.id)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#111827] text-white border-[#111827]'
                    : 'bg-[#F8F9FA] text-[#374151] border-[#E5E7EB] hover:border-[#111827]'
                }`}
              >
                {c.name} ({c.area})
              </button>
            );
          })}
        </div>
      )}

      {/* 4-Column Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 sm:p-5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl">
          <p className="text-xs text-[#6B7280]">Total Bookings</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[#111827] tabular-nums">
            {cafeBookings.length}
          </p>
        </div>
        <div className="p-4 sm:p-5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl">
          <p className="text-xs text-[#6B7280]">Cafe Revenue Collected</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[#111827] tabular-nums">
            ₹{collectedRevenue.toLocaleString('en-IN')}
          </p>
          {pendingCounterRevenue > 0 && (
            <p className="mt-0.5 text-[11px] font-mono text-[#6B7280] tabular-nums">
              + ₹{pendingCounterRevenue.toLocaleString('en-IN')} due at counter
            </p>
          )}
        </div>
        <div className="p-4 sm:p-5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl">
          <p className="text-xs text-[#6B7280]">Active Snack Orders</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[#111827] tabular-nums">
            {pendingSnackCount}
          </p>
        </div>
        <div className="p-4 sm:p-5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl">
          <p className="text-xs text-[#6B7280]">Stations Live</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[#111827] tabular-nums">
            {activeCafe.pcSpecs.pcCount +
              activeCafe.consoles.reduce((sum, c) => sum + c.count, 0)}
          </p>
        </div>
      </div>

      {/* Section Segmented Navigation */}
      <div className="flex items-center overflow-x-auto no-scrollbar">
        <div className="inline-flex items-center p-1 bg-[#F8F9FA] border border-[#E5E7EB] rounded-xl">
          {(
            [
              { id: 'seats', label: 'Live Seat Map' },
              { id: 'bookings', label: `Bookings (${cafeBookings.length})` },
              { id: 'snacks', label: `Snack Orders (${snackBookings.length})` },
              {
                id: 'menu',
                label: `Snacks & Menu (${activeCafe.snacks.length})`,
              },
              { id: 'payouts', label: 'Payouts (UPI / Bank)' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeSection === tab.id
                  ? 'bg-white text-[#111827] border border-[#E5E7EB]'
                  : 'text-[#6B7280] hover:text-[#111827] border border-transparent'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* SECTION 0: Live Seat Map (Booked vs Available per Date & Time Slot) */}
      {activeSection === 'seats' && (
        <AdminSeatMapView
          cafe={activeCafe}
          cafeBookings={cafeBookings}
          onUpdateBookingStatus={onUpdateBookingStatus}
          onToggleCafeBalanceSettled={onToggleCafeBalanceSettled}
        />
      )}

      {/* SECTION 1: Station Bookings */}
      {activeSection === 'bookings' && (
        <section className="space-y-3">
          {cafeBookings.length === 0 ? (
            <div className="p-8 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl text-center">
              <h2 className="text-base font-semibold text-[#111827]">
                No station bookings yet
              </h2>
              <p className="mt-1 text-sm text-[#6B7280]">
                Your cafe is live on Wasdo. Open your booking page to test the
                visual seat selector and see bookings appear here immediately.
              </p>
              <button
                type="button"
                onClick={() => onPreviewCafeInFeed(activeCafe)}
                className="mt-4 min-h-[42px] px-4 py-2 rounded-xl bg-[#111827] text-white text-xs font-medium hover:bg-[#1F2937] cursor-pointer"
              >
                Test Booking Flow
              </button>
            </div>
          ) : (
            cafeBookings.map((booking) => (
              <div
                key={booking.id}
                className="p-5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <p className="text-xs text-[#6B7280] tabular-nums">
                    <span className="font-mono font-semibold text-[#111827]">
                      {booking.passCode}
                    </span>
                    <span aria-hidden="true"> · </span>
                    Status:{' '}
                    <span className="font-medium text-[#111827]">
                      {BOOKING_STATUS_LABEL[booking.bookingStatus]}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono">{booking.paymentId}</span>
                  </p>

                  <h3 className="text-base font-semibold text-[#111827]">
                    {booking.gamerName}{' '}
                    <span className="font-normal text-xs text-[#6B7280] tabular-nums">
                      ({booking.gamerPhone})
                    </span>
                  </h3>

                  <p className="text-xs sm:text-sm text-[#374151]">
                    {booking.stationLabel} · Seat{' '}
                    <span className="font-mono font-semibold">
                      {booking.seatAssigned}
                    </span>{' '}
                    ·{' '}
                    <span className="font-mono tabular-nums">
                      {booking.date} at {booking.timeSlot} ({booking.durationHours}h)
                    </span>
                  </p>

                  {booking.snacks.length > 0 && (
                    <p className="text-xs text-[#6B7280]">
                      In-seat snacks:{' '}
                      {booking.snacks
                        .map((s) => `${s.quantity}× ${s.name}`)
                        .join(', ')}
                      {booking.loyaltyRewardSnackName
                        ? ` · 1 Free (${booking.loyaltyRewardSnackName} · Loyalty)`
                        : ''}
                    </p>
                  )}

                  {booking.paymentMode === 'pay_at_cafe' &&
                    (booking.balanceDueAtCafe ?? 0) > 0 && (
                      <p className="text-xs text-[#374151] font-mono tabular-nums pt-0.5">
                        Pay at Cafe ·{' '}
                        {booking.platformFeeUtr
                          ? `₹${booking.amountPaidNow ?? 5} Wasdo fee paid · `
                          : ''}
                        <span className="font-semibold text-[#111827]">
                          {booking.cafeBalanceSettled
                            ? `₹${booking.balanceDueAtCafe} Collected at Counter`
                            : `₹${booking.balanceDueAtCafe} Due at Counter`}
                        </span>
                      </p>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-2 lg:justify-end shrink-0 pt-3 lg:pt-0 border-t lg:border-t-0 border-[#E5E7EB]">
                  <span className="font-mono text-base font-bold text-[#111827] tabular-nums mr-2">
                    ₹{booking.cafePayoutAmount ?? booking.totalAmount}
                  </span>

                  {booking.paymentMode === 'pay_at_cafe' &&
                    (booking.balanceDueAtCafe ?? 0) > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          onToggleCafeBalanceSettled(
                            booking.id,
                            !booking.cafeBalanceSettled
                          )
                        }
                        className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer tabular-nums ${
                          booking.cafeBalanceSettled
                            ? 'bg-white text-[#111827] border-[#111827]'
                            : 'bg-[#111827] text-white border-[#111827] hover:bg-[#1F2937]'
                        }`}
                      >
                        {booking.cafeBalanceSettled
                          ? 'Counter Paid ✓'
                          : `Mark ₹${booking.balanceDueAtCafe} Paid`}
                      </button>
                    )}

                  {(
                    [
                      { id: 'confirmed', label: 'Confirmed' },
                      { id: 'checked-in', label: 'Check In' },
                      { id: 'completed', label: 'Complete' },
                      { id: 'cancelled', label: 'Cancel' },
                    ] as const
                  ).map((st) => {
                    const active = booking.bookingStatus === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => onUpdateBookingStatus(booking.id, st.id)}
                        className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#111827] text-white border-[#111827]'
                            : 'bg-white text-[#374151] border-[#E5E7EB] hover:border-[#111827]'
                        }`}
                      >
                        {st.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </section>
      )}

      {/* SECTION 2: In-Seat Snack Orders Queue */}
      {activeSection === 'snacks' && (
        <section className="space-y-3">
          {snackBookings.length === 0 ? (
            <div className="p-8 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl text-center">
              <h2 className="text-base font-semibold text-[#111827]">
                No active in-seat snack orders
              </h2>
              <p className="mt-1 text-sm text-[#6B7280]">
                When gamers add snacks or drinks to a booking, their seat number
                and items will queue here for delivery.
              </p>
            </div>
          ) : (
            snackBookings.map((booking) => (
              <div
                key={booking.id}
                className="p-5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <p className="text-xs text-[#6B7280]">
                    Deliver to Seat{' '}
                    <span className="font-mono font-semibold text-[#111827]">
                      {booking.seatAssigned}
                    </span>
                    <span aria-hidden="true"> · </span>
                    {booking.gamerName}
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono">{booking.timeSlot}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-medium text-[#111827]">
                      {SNACK_STATUS_LABEL[booking.snackStatus]}
                    </span>
                  </p>

                  <ul className="text-sm text-[#111827] font-medium space-y-0.5">
                    {booking.snacks.map((item) => (
                      <li key={item.snackId} className="tabular-nums">
                        {item.quantity} × {item.name}{' '}
                        <span className="font-mono text-xs text-[#6B7280]">
                          (₹{item.price * item.quantity})
                        </span>
                      </li>
                    ))}
                  </ul>
                  {booking.loyaltyRewardSnackName && (
                    <p className="text-xs font-medium text-[#111827]">
                      {activeCafe.name} Loyalty Reward: 1 ×{' '}
                      {booking.loyaltyRewardSnackName} (Free)
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3 lg:pt-0 border-t lg:border-t-0 border-[#E5E7EB]">
                  {(
                    [
                      { id: 'pending', label: 'Pending' },
                      { id: 'preparing', label: 'Preparing' },
                      { id: 'delivered', label: 'Delivered to Seat' },
                    ] as const
                  ).map((st) => {
                    const active = booking.snackStatus === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => onUpdateSnackStatus(booking.id, st.id)}
                        className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#111827] text-white border-[#111827]'
                            : 'bg-white text-[#374151] border-[#E5E7EB] hover:border-[#111827]'
                        }`}
                      >
                        {st.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </section>
      )}

      {/* SECTION 3: Manage Snacks & Menu + Hardware Overview */}
      {activeSection === 'menu' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 8 cols: Full Snack Price & Menu Editor */}
          <section className="lg:col-span-8 space-y-5">
            {/* Add New Snack Card */}
            <form
              onSubmit={handleAddLiveSnack}
              className="p-5 sm:p-6 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-4"
            >
              <div>
                <h2 className="text-base font-semibold text-[#111827]">
                  Add New Snack or Drink
                </h2>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  New items and price edits update immediately on the gamer
                  booking menu.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-5">
                  <label className="block text-xs text-[#374151] mb-1">
                    Item Name *
                  </label>
                  <input
                    type="text"
                    value={newSnackName}
                    onChange={(e) => setNewSnackName(e.target.value)}
                    placeholder="e.g. Iced Latte, Chicken Tenders"
                    className="w-full h-10 px-3 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-xs text-[#374151] mb-1">
                    Category
                  </label>
                  <select
                    value={newSnackCategory}
                    onChange={(e) =>
                      setNewSnackCategory(e.target.value as SnackCategory)
                    }
                    className="w-full h-10 px-2.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
                  >
                    <option value="Drink">Drink</option>
                    <option value="Snack">Snack</option>
                    <option value="Meal">Meal</option>
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-xs text-[#374151] mb-1">
                    Price (₹) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={newSnackPrice}
                    onChange={(e) => setNewSnackPrice(e.target.value)}
                    placeholder="150"
                    className="w-full h-10 px-3 bg-white border border-[#E5E7EB] rounded-xl font-mono text-sm text-[#111827] focus:border-[#111827] tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                <div className="sm:col-span-7">
                  <input
                    type="text"
                    value={newSnackDesc}
                    onChange={(e) => setNewSnackDesc(e.target.value)}
                    placeholder="Short description (optional)"
                    className="w-full h-10 px-3 bg-white border border-[#E5E7EB] rounded-xl text-xs sm:text-sm text-[#111827] focus:border-[#111827]"
                  />
                </div>

                <div className="sm:col-span-5 flex items-center justify-between gap-2">
                  <label className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white border border-[#E5E7EB] text-xs font-medium text-[#111827] hover:border-[#111827] inline-flex items-center gap-1.5 cursor-pointer">
                    <Camera className="w-3.5 h-3.5" />
                    <span>{newSnackImage ? 'Photo Ready' : 'Thumbnail'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleNewSnackPhoto}
                      className="sr-only"
                    />
                  </label>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={newSnackInStock}
                    onClick={() => setNewSnackInStock((prev) => !prev)}
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      newSnackInStock
                        ? 'bg-[#111827] text-white border-[#111827]'
                        : 'bg-white text-[#6B7280] border-[#E5E7EB]'
                    }`}
                  >
                    {newSnackInStock ? 'In Stock' : 'Out of Stock'}
                  </button>
                </div>
              </div>

              {newSnackImage && (
                <div className="flex items-center gap-3">
                  <img
                    src={newSnackImage}
                    alt="New snack preview"
                    className="w-12 h-12 rounded-lg object-cover border border-[#E5E7EB]"
                  />
                  <button
                    type="button"
                    onClick={() => setNewSnackImage('')}
                    className="text-xs text-[#6B7280] hover:text-[#B91C1C] cursor-pointer"
                  >
                    Remove thumbnail
                  </button>
                </div>
              )}

              {menuError && (
                <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                  {menuError}
                </p>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={addingSnack}
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-[#111827] text-white text-xs sm:text-sm font-medium hover:bg-[#1F2937] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Plus className="w-4 h-4" />
                  <span>{addingSnack ? 'Saving...' : 'Add to Live Menu'}</span>
                </button>
              </div>
            </form>

            {/* Existing Menu Items with Inline Price Editing & Stock Toggle */}
            <div className="p-5 sm:p-6 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-4">
              <div className="flex items-baseline justify-between">
                <h2 className="text-base font-semibold text-[#111827]">
                  Live Snack Menu ({activeCafe.snacks.length})
                </h2>
                <span className="text-xs text-[#6B7280]">
                  Edit price inline &amp; tap Save
                </span>
              </div>

              {activeCafe.snacks.length === 0 ? (
                <p className="text-sm text-[#6B7280] py-4">
                  No menu items added yet. Use the form above to add snacks or
                  drinks.
                </p>
              ) : (
                <div className="space-y-3">
                  {activeCafe.snacks.map((snack) => {
                    const inStock = snack.inStock !== false;
                    const draftVal = priceDrafts[snack.id] ?? String(snack.price);
                    const isDirty = Number(draftVal) !== snack.price;
                    const justSaved = savedSnackId === snack.id;

                    return (
                      <div
                        key={snack.id}
                        className="p-4 bg-white border border-[#E5E7EB] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        {/* Thumbnail + Name */}
                        <div className="flex items-center gap-3.5 min-w-0">
                          <label
                            title="Upload or change snack photo"
                            className="relative w-12 h-12 rounded-xl overflow-hidden border border-[#E5E7EB] bg-[#F8F9FA] flex items-center justify-center shrink-0 cursor-pointer hover:border-[#111827] transition-colors"
                          >
                            {snack.imageUrl ? (
                              <img
                                src={snack.imageUrl}
                                alt={snack.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <UtensilsCrossed className="w-4 h-4 text-[#6B7280]" />
                            )}
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => handleSnackThumbUpload(snack.id, e)}
                              className="sr-only"
                            />
                          </label>

                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#111827] truncate">
                              {snack.name}
                            </p>
                            <p className="text-xs text-[#6B7280] truncate">
                              {snack.category}
                              {snack.description ? ` · ${snack.description}` : ''}
                            </p>
                          </div>
                        </div>

                        {/* Inline Price Input + Save + In-Stock Toggle + Delete */}
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <div className="flex items-center border border-[#E5E7EB] rounded-lg bg-[#F8F9FA] overflow-hidden focus-within:border-[#111827]">
                            <span className="pl-2.5 text-xs font-mono text-[#6B7280]">
                              ₹
                            </span>
                            <input
                              type="number"
                              min={1}
                              aria-label={`Price for ${snack.name}`}
                              value={draftVal}
                              onChange={(e) =>
                                setPriceDrafts((prev) => ({
                                  ...prev,
                                  [snack.id]: e.target.value,
                                }))
                              }
                              className="w-20 h-9 px-1.5 bg-transparent font-mono text-sm font-semibold text-[#111827] focus:outline-none tabular-nums"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveInlinePrice(snack)}
                              className={`h-9 px-2.5 text-xs font-medium border-l border-[#E5E7EB] transition-colors cursor-pointer ${
                                justSaved
                                  ? 'bg-[#111827] text-white'
                                  : isDirty
                                    ? 'bg-[#111827] text-white hover:bg-[#1F2937]'
                                    : 'bg-white text-[#374151] hover:text-[#111827]'
                              }`}
                            >
                              {justSaved ? (
                                <Check className="w-3.5 h-3.5" />
                              ) : (
                                'Save'
                              )}
                            </button>
                          </div>

                          <button
                            type="button"
                            role="switch"
                            aria-checked={inStock}
                            onClick={() => handleToggleStock(snack)}
                            className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                              inStock
                                ? 'bg-white text-[#111827] border-[#111827]'
                                : 'bg-[#F3F4F6] text-[#6B7280] border-[#E5E7EB]'
                            }`}
                          >
                            {inStock ? 'In Stock' : 'Out of Stock'}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleRemoveLiveSnack(snack.id)}
                            aria-label={`Delete ${snack.name}`}
                            className="w-9 h-9 rounded-lg border border-[#E5E7EB] bg-white flex items-center justify-center text-[#6B7280] hover:text-[#B91C1C] hover:border-[#B91C1C] cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Right 4 cols: Published Hardware Summary */}
          <section className="lg:col-span-4 p-5 sm:p-6 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-4">
            <h2 className="text-base font-semibold text-[#111827]">
              Published Hardware
            </h2>
            <dl className="space-y-2.5 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-[#6B7280]">PC Rate</dt>
                <dd className="font-mono font-semibold text-[#111827] tabular-nums">
                  ₹{activeCafe.hourlyPcPrice}/hr
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#6B7280]">GPU</dt>
                <dd className="font-medium text-[#111827] text-right">
                  {activeCafe.pcSpecs.gpu}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#6B7280]">CPU</dt>
                <dd className="font-medium text-[#111827] text-right">
                  {activeCafe.pcSpecs.cpu}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#6B7280]">RAM &amp; Display</dt>
                <dd className="font-mono text-xs font-medium text-[#111827] text-right tabular-nums">
                  {activeCafe.pcSpecs.ram} · {activeCafe.pcSpecs.monitorHz}Hz
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#6B7280]">PC Stations</dt>
                <dd className="font-mono font-medium text-[#111827] tabular-nums">
                  {activeCafe.pcSpecs.pcCount}
                </dd>
              </div>
              <div className="pt-3 border-t border-[#E5E7EB]">
                <dt className="text-[#6B7280] mb-1.5">Consoles</dt>
                {activeCafe.hasConsoles && activeCafe.consoles.length > 0 ? (
                  <ul className="space-y-1">
                    {activeCafe.consoles.map((c) => (
                      <li
                        key={c.id}
                        className="flex justify-between text-xs sm:text-sm"
                      >
                        <span className="font-medium text-[#111827]">
                          {c.name} ({c.count} pods)
                        </span>
                        <span className="font-mono tabular-nums">
                          ₹{c.pricePerHour}/hr
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[#6B7280]">
                    Opted out — listed as PC-only venue
                  </p>
                )}
              </div>
            </dl>
          </section>
        </div>
      )}

      {/* SECTION 4: Cafe Payouts (UPI / Bank Account) */}
      {activeSection === 'payouts' && (
        <form
          onSubmit={handleSavePayoutDetails}
          className="max-w-2xl p-5 sm:p-6 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-5"
        >
          <div className="pb-4 border-b border-[#E5E7EB]">
            <h2 className="text-base font-semibold text-[#111827]">
              Cafe Payout Account (UPI or Bank)
            </h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              Gamers pay your station &amp; snack total directly to this account
              or at your cafe counter. Wasdo collects a separate ₹
              {WASDO_BOOKING_FEE_INR} online booking fee.
            </p>
            {activeCafe.payoutDetails && (
              <p className="mt-2 text-xs text-[#111827] font-mono">
                Active destination:{' '}
                {activeCafe.payoutDetails.payoutMethod === 'upi'
                  ? `UPI ${activeCafe.payoutDetails.upiId}`
                  : `Bank ${maskBankAccount(
                      activeCafe.payoutDetails.bankAccountNumber
                    )} · ${activeCafe.payoutDetails.ifscCode}`}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setPayoutMethod('upi');
                setPayoutError('');
              }}
              className={`min-h-[48px] px-4 py-2.5 rounded-xl border text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                payoutMethod === 'upi'
                  ? 'bg-[#111827] text-white border-[#111827]'
                  : 'bg-white text-[#111827] border-[#E5E7EB] hover:border-[#111827]'
              }`}
            >
              <Smartphone className="w-4 h-4" />
              <span>Cafe UPI</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPayoutMethod('bank');
                setPayoutError('');
              }}
              className={`min-h-[48px] px-4 py-2.5 rounded-xl border text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                payoutMethod === 'bank'
                  ? 'bg-[#111827] text-white border-[#111827]'
                  : 'bg-white text-[#111827] border-[#E5E7EB] hover:border-[#111827]'
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>Bank Account</span>
            </button>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#374151] mb-1">
              Account Holder / Cafe Legal Name *
            </label>
            <input
              type="text"
              value={payoutHolder}
              onChange={(e) => setPayoutHolder(e.target.value)}
              className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
            />
          </div>

          {payoutMethod === 'upi' ? (
            <div>
              <label className="block text-xs font-medium text-[#374151] mb-1">
                Cafe UPI ID or 10-Digit UPI Mobile Number *
              </label>
              <input
                type="text"
                value={payoutUpi}
                onChange={(e) => setPayoutUpi(e.target.value)}
                placeholder="e.g. yourcafe@okaxis or 9876543210"
                className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl font-mono text-sm text-[#111827] focus:border-[#111827]"
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#374151] mb-1">
                  Bank Account Number *
                </label>
                <input
                  type="text"
                  value={payoutBankAcct}
                  onChange={(e) => setPayoutBankAcct(e.target.value)}
                  className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl font-mono text-sm text-[#111827] focus:border-[#111827] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#374151] mb-1">
                  IFSC Code *
                </label>
                <input
                  type="text"
                  value={payoutIfsc}
                  onChange={(e) => setPayoutIfsc(e.target.value.toUpperCase())}
                  className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl font-mono text-sm text-[#111827] focus:border-[#111827] uppercase"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#374151] mb-1">
                  Bank Name (optional)
                </label>
                <input
                  type="text"
                  value={payoutBankName}
                  onChange={(e) => setPayoutBankName(e.target.value)}
                  className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#374151] mb-1">
              Razorpay Route Linked Account ID (optional)
            </label>
            <input
              type="text"
              value={payoutRzpAcc}
              onChange={(e) => setPayoutRzpAcc(e.target.value)}
              placeholder="acc_... (enables automatic split transfers when Razorpay is active)"
              className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl font-mono text-xs sm:text-sm text-[#111827] focus:border-[#111827]"
            />
          </div>

          {payoutError && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C]">
              {payoutError}
            </p>
          )}

          <div className="flex items-center justify-between pt-2">
            <span className="text-xs font-medium text-[#111827]">
              {payoutSaved && (
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-4 h-4" />
                  Published!
                </span>
              )}
            </span>
            <button
              type="submit"
              disabled={savingPayout}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#111827] text-white text-sm font-medium hover:bg-[#1F2937] cursor-pointer disabled:opacity-60"
            >
              {savingPayout ? 'Saving...' : 'Save Payout Details'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
