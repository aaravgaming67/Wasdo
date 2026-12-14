import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Gamepad2,
  Gauge,
  Gift,
  Glasses,
  Minus,
  Monitor,
  Plus,
  ShieldCheck,
  Star,
  UtensilsCrossed,
} from 'lucide-react';
import type {
  Booking,
  Cafe,
  CafeReview,
  CartSnackItem,
  SeatLock,
  UserSession,
} from '../types/wasdo';
import { CafeImage } from './CafeImage';
import { WASDO_BOOKING_FEE_INR } from '../lib/payments';
import { computeCafeRatingSummary } from '../lib/weeks';
import { getCafeLoyaltySummary, LOYALTY_VISITS_PER_REWARD } from '../lib/loyalty';
import {
  buildCafeFloorPlan,
  getCafeStartingRate,
  type FloorStation,
} from '../lib/stations';
import { LoyaltyCard } from './LoyaltyCard';

export interface PendingBookingDraft {
  cafe: Cafe;
  stationType: 'pc' | 'console' | 'racing_sim' | 'vr' | 'mixed';
  stationLabel: string;
  selectedSeats: string[];
  hourlyRate: number;
  quantity: number;
  customerCount: number;
  date: string;
  timeSlot: string;
  durationHours: number;
  gamerName: string;
  gamerPhone: string;
  snacks: CartSnackItem[];
  stationSubtotal: number;
  snacksSubtotal: number;
  loyaltyRewardSnackId?: string;
  loyaltyRewardSnackName?: string;
  loyaltyDiscountAmount?: number;
  cafePayoutAmount: number;
  platformFee: number;
  totalAmount: number;
  suggestedSquadSize?: number;
  initialPayOption?: 'pay_at_cafe' | 'direct_upi';
}

interface CafeDetailBookingProps {
  cafe: Cafe;
  bookings: Booking[];
  reviews: CafeReview[];
  seatLocks?: SeatLock[];
  currentUser: UserSession;
  onBack: () => void;
  onProceedToCheckout: (draft: PendingBookingDraft) => void;
  onConfirmPayAtCafe: (draft: PendingBookingDraft) => Promise<void>;
  onSubmitReview: (params: {
    cafeId: string;
    rating: number;
    comment?: string;
  }) => Promise<void>;
}

const TIME_SLOTS = [
  '10:00 AM',
  '11:00 AM',
  '12:00 PM',
  '01:00 PM',
  '02:00 PM',
  '03:00 PM',
  '04:00 PM',
  '05:00 PM',
  '06:00 PM',
  '07:00 PM',
  '08:00 PM',
  '09:00 PM',
  '10:00 PM',
];

const DURATIONS = [1, 2, 3, 4, 5];

function getUpcomingDays(count = 7) {
  const days: { iso: string; dayShort: string; dateNum: string; monthShort: string }[] = [];
  const base = new Date();
  for (let i = 0; i < count; i++) {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
    const dayShort = i === 0 ? 'Today' : d.toLocaleDateString('en-IN', { weekday: 'short' });
    const dateNum = String(d.getDate());
    const monthShort = d.toLocaleDateString('en-IN', { month: 'short' });
    days.push({ iso, dayShort, dateNum, monthShort });
  }
  return days;
}

export function CafeDetailBooking({
  cafe,
  bookings,
  reviews,
  seatLocks = [],
  currentUser,
  onBack,
  onProceedToCheckout,
  onConfirmPayAtCafe,
  onSubmitReview,
}: CafeDetailBookingProps) {
  const upcomingDays = useMemo(() => getUpcomingDays(7), []);
  const canPayOnline = true;

  const [step, setStep] = useState<'seats' | 'snacks'>('seats');
  const [activePhotoIndex, setActivePhotoIndex] = useState<number>(0);
  const [showSpecsProof, setShowSpecsProof] = useState(false);
  const galleryStripRef = useRef<HTMLDivElement | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(upcomingDays[0].iso);
  const [selectedTimeSlot, setSelectedTimeSlot] = useState<string>('06:00 PM');
  const [durationHours, setDurationHours] = useState<number>(2);
  const [selectedSeatCodes, setSelectedSeatCodes] = useState<string[]>([]);
  const [consolePlayersBySeat, setConsolePlayersBySeat] = useState<
    Record<string, number>
  >({});
  const [defaultPlayersByConsoleId, setDefaultPlayersByConsoleId] = useState<
    Record<string, number>
  >({});

  const [snackQuantities, setSnackQuantities] = useState<Record<string, number>>({});
  const [claimedLoyaltySnackId, setClaimedLoyaltySnackId] = useState<string | null>(null);
  const [gamerName, setGamerName] = useState<string>(currentUser.name || '');
  const [gamerPhone, setGamerPhone] = useState<string>(currentUser.phone || '');
  const [formError, setFormError] = useState<string>('');
  const [confirmingOffline, setConfirmingOffline] = useState(false);

  const cafeReviews = useMemo(
    () => reviews.filter((r) => r.cafeId === cafe.id),
    [reviews, cafe.id]
  );
  const ratingSummary = useMemo(
    () => computeCafeRatingSummary(reviews, cafe.id),
    [reviews, cafe.id]
  );
  const myExistingReview = useMemo(
    () => cafeReviews.find((r) => r.userId === currentUser.uid) || null,
    [cafeReviews, currentUser.uid]
  );

  const [reviewRating, setReviewRating] = useState<number>(
    myExistingReview?.rating || 5
  );
  const [reviewComment, setReviewComment] = useState<string>(
    myExistingReview?.comment || ''
  );
  const [savingReview, setSavingReview] = useState(false);
  const [reviewMessage, setReviewMessage] = useState<string>('');
  const [reviewError, setReviewError] = useState<string>('');

  useEffect(() => {
    if (myExistingReview) {
      setReviewRating(myExistingReview.rating);
      setReviewComment(myExistingReview.comment || '');
    } else {
      setReviewRating(5);
      setReviewComment('');
    }
  }, [myExistingReview?.id, myExistingReview?.rating, myExistingReview?.comment]);

  const loyalty = useMemo(
    () => getCafeLoyaltySummary(bookings, currentUser.uid, cafe.id),
    [bookings, currentUser.uid, cafe.id]
  );

  const allPhotos = useMemo(() => {
    const list: string[] = [];
    if (cafe.imageUrl) list.push(cafe.imageUrl);
    if (cafe.galleryImages) {
      for (const img of cafe.galleryImages) {
        if (img && !list.includes(img)) list.push(img);
      }
    }
    return list;
  }, [cafe.imageUrl, cafe.galleryImages]);

  useEffect(() => {
    setActivePhotoIndex(0);
    setShowSpecsProof(false);
    setDefaultPlayersByConsoleId({});
  }, [cafe.id]);

  const safePhotoIndex =
    allPhotos.length > 0 ? Math.min(activePhotoIndex, allPhotos.length - 1) : 0;
  const currentMainPhoto = allPhotos[safePhotoIndex] || cafe.imageUrl || '';

  const selectPhotoIndex = (nextIdx: number) => {
    if (allPhotos.length === 0) return;
    const bounded = (nextIdx + allPhotos.length) % allPhotos.length;
    setActivePhotoIndex(bounded);
    const strip = galleryStripRef.current;
    if (strip && strip.children[bounded]) {
      (strip.children[bounded] as HTMLElement).scrollIntoView({
        behavior: 'smooth',
        inline: 'nearest',
        block: 'nearest',
      });
    }
  };

  const {
    hasPcs,
    hasConsoles,
    hasRacingSims,
    hasVrRigs,
    pcStations,
    consoleGroups,
    racingSimStations,
    vrRigStations,
    allStations,
  } = useMemo(() => buildCafeFloorPlan(cafe), [cafe]);

  const startingRate = useMemo(() => getCafeStartingRate(cafe), [cafe]);

  const stationLookup = useMemo(() => {
    const map = new Map<string, FloorStation>();
    for (const s of allStations) map.set(s.code, s);
    return map;
  }, [allStations]);

  // Only seats with real active bookings or cloud seatLocks for this cafe, date, and slot are marked occupied
  const occupiedSeats = useMemo(() => {
    const set = new Set<string>();

    for (const lock of seatLocks) {
      if (
        lock.cafeId === cafe.id &&
        lock.date === selectedDate &&
        lock.timeSlot === selectedTimeSlot &&
        lock.bookingStatus !== 'cancelled'
      ) {
        for (const seat of lock.selectedSeats) {
          set.add(seat);
        }
      }
    }

    for (const b of bookings) {
      if (
        b.cafeId === cafe.id &&
        b.date === selectedDate &&
        b.timeSlot === selectedTimeSlot &&
        b.bookingStatus !== 'cancelled'
      ) {
        if (b.selectedSeats && b.selectedSeats.length > 0) {
          for (const seat of b.selectedSeats) set.add(seat);
        } else if (b.seatAssigned) {
          for (const part of b.seatAssigned.split(',')) {
            set.add(part.trim());
          }
        }
      }
    }

    return set;
  }, [bookings, seatLocks, cafe.id, selectedDate, selectedTimeSlot]);

  const handleDateChange = (iso: string) => {
    setSelectedDate(iso);
    setSelectedSeatCodes([]);
    setConsolePlayersBySeat({});
  };

  const handleSlotChange = (slot: string) => {
    setSelectedTimeSlot(slot);
    setSelectedSeatCodes([]);
    setConsolePlayersBySeat({});
  };

  const toggleSeat = (code: string) => {
    if (occupiedSeats.has(code)) return;
    setSelectedSeatCodes((prev) => {
      const exists = prev.includes(code);
      if (exists) {
        return prev.filter((c) => c !== code);
      }
      if (prev.length >= 8) return prev;
      const st = stationLookup.get(code);
      if (st?.type === 'console') {
        const groupDefault = st.consoleId
          ? (defaultPlayersByConsoleId[st.consoleId] ?? 1)
          : 1;
        setConsolePlayersBySeat((p) => ({
          ...p,
          [code]: Math.max(
            1,
            Math.min(st.maxPlayersPerConsole, p[code] ?? groupDefault)
          ),
        }));
      }
      return [...prev, code];
    });
  };

  const setConsolePlayers = (code: string, maxPlayers: number, nextPlayers: number) => {
    const clamped = Math.max(1, Math.min(maxPlayers, nextPlayers));
    setConsolePlayersBySeat((prev) => ({
      ...prev,
      [code]: clamped,
    }));
  };

  const setGroupConsolePlayers = (
    consoleId: string,
    maxPlayers: number,
    nextPlayers: number
  ) => {
    const clamped = Math.max(1, Math.min(maxPlayers, nextPlayers));
    setDefaultPlayersByConsoleId((prev) => ({
      ...prev,
      [consoleId]: clamped,
    }));
    const matchingPodCodes =
      consoleGroups
        .find((g) => g.console.id === consoleId)
        ?.pods.map((p) => p.code) || [];
    if (matchingPodCodes.length > 0) {
      setConsolePlayersBySeat((prev) => {
        const next = { ...prev };
        for (const podCode of matchingPodCodes) {
          if (selectedSeatCodes.includes(podCode)) {
            next[podCode] = clamped;
          }
        }
        return next;
      });
    }
  };

  const getStationPlayerCount = (st: FloorStation): number => {
    if (st.type !== 'console') return 1;
    const raw = consolePlayersBySeat[st.code] ?? 1;
    return Math.max(1, Math.min(st.maxPlayersPerConsole, raw));
  };

  const getStationEffectiveHourly = (st: FloorStation): number => {
    if (st.type !== 'console') return st.basePricePerHour;
    const players = getStationPlayerCount(st);
    return st.basePricePerHour + (players - 1) * st.extraPlayerPricePerHour;
  };

  const selectedStations: FloorStation[] = useMemo(
    () =>
      selectedSeatCodes
        .map((code) => stationLookup.get(code))
        .filter((s): s is FloorStation => Boolean(s)),
    [selectedSeatCodes, stationLookup]
  );

  const selectedConsoleStations = useMemo(
    () => selectedStations.filter((s) => s.type === 'console'),
    [selectedStations]
  );

  const totalSquadPlayers = selectedStations.reduce(
    (sum, s) => sum + getStationPlayerCount(s),
    0
  );

  const hourlySum = selectedStations.reduce(
    (sum, s) => sum + getStationEffectiveHourly(s),
    0
  );
  const stationSubtotal = hourlySum * durationHours;

  const cartSnacks: CartSnackItem[] = useMemo(() => {
    return cafe.snacks
      .filter((s) => s.inStock !== false && (snackQuantities[s.id] || 0) > 0)
      .map((s) => ({
        snackId: s.id,
        name: s.name,
        price: s.price,
        quantity: snackQuantities[s.id],
      }));
  }, [cafe.snacks, snackQuantities]);

  const claimedLoyaltySnack = useMemo(() => {
    if (!claimedLoyaltySnackId || loyalty.availableRewards <= 0) return null;
    return (
      cafe.snacks.find(
        (s) => s.id === claimedLoyaltySnackId && s.inStock !== false
      ) || null
    );
  }, [cafe.snacks, claimedLoyaltySnackId, loyalty.availableRewards]);

  const rawSnacksSubtotal = cartSnacks.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );
  const loyaltyDiscountAmount =
    claimedLoyaltySnack && (snackQuantities[claimedLoyaltySnack.id] || 0) > 0
      ? claimedLoyaltySnack.price
      : 0;
  const snacksSubtotal = Math.max(0, rawSnacksSubtotal - loyaltyDiscountAmount);
  const cafePayoutAmount = stationSubtotal + snacksSubtotal;
  const platformFee = WASDO_BOOKING_FEE_INR;
  const totalAmount = cafePayoutAmount + platformFee;

  const updateSnackQty = (snackId: string, delta: number) => {
    setSnackQuantities((prev) => {
      const next = Math.max(0, Math.min(10, (prev[snackId] || 0) + delta));
      const copy = { ...prev };
      if (next === 0) {
        delete copy[snackId];
        if (claimedLoyaltySnackId === snackId) {
          setClaimedLoyaltySnackId(null);
        }
      } else {
        copy[snackId] = next;
      }
      return copy;
    });
  };

  const handleToggleLoyaltySnack = (snackId: string) => {
    if (loyalty.availableRewards <= 0) return;
    if (claimedLoyaltySnackId === snackId) {
      setClaimedLoyaltySnackId(null);
      updateSnackQty(snackId, -1);
      return;
    }
    const prevClaimed = claimedLoyaltySnackId;
    setClaimedLoyaltySnackId(snackId);
    setSnackQuantities((prev) => {
      const copy = { ...prev };
      if (prevClaimed && copy[prevClaimed]) {
        const decremented = copy[prevClaimed] - 1;
        if (decremented <= 0) delete copy[prevClaimed];
        else copy[prevClaimed] = decremented;
      }
      copy[snackId] = Math.max(1, copy[snackId] || 0);
      return copy;
    });
  };

  const buildStationSummaryLabel = (): {
    stationType: 'pc' | 'console' | 'racing_sim' | 'vr' | 'mixed';
    stationLabel: string;
  } => {
    const hasSelectedPc = selectedStations.some((s) => s.type === 'pc');
    const hasSelectedCon = selectedStations.some((s) => s.type === 'console');
    const hasSelectedSim = selectedStations.some((s) => s.type === 'racing_sim');
    const hasSelectedVr = selectedStations.some((s) => s.type === 'vr');

    const pcLabels = Array.from(
      new Set(selectedStations.filter((s) => s.type === 'pc').map((s) => s.label))
    );
    const consoleSts = selectedStations.filter((s) => s.type === 'console');

    const consoleLabels: string[] = [];
    if (consoleSts.length === 1) {
      const st = consoleSts[0];
      const pCount = getStationPlayerCount(st);
      consoleLabels.push(
        `${st.label} (${pCount} ${pCount === 1 ? 'player' : 'players'})`
      );
    } else if (consoleSts.length > 1) {
      const sameLabel = consoleSts.every((s) => s.label === consoleSts[0].label);
      const samePlayers = consoleSts.every(
        (s) => getStationPlayerCount(s) === getStationPlayerCount(consoleSts[0])
      );
      if (sameLabel && samePlayers) {
        const pCount = getStationPlayerCount(consoleSts[0]);
        consoleLabels.push(
          `${consoleSts[0].label} (${pCount} ${pCount === 1 ? 'player' : 'players'}/console)`
        );
      } else {
        for (const st of consoleSts) {
          consoleLabels.push(`${st.code} ${st.label} (${getStationPlayerCount(st)}P)`);
        }
      }
    }

    const simSts = selectedStations.filter((s) => s.type === 'racing_sim');
    const simLabels =
      simSts.length === 1
        ? [`Racing Sim · ${simSts[0].label}`]
        : simSts.length > 1
          ? [`${simSts.length}× Racing Sim (${Array.from(new Set(simSts.map((s) => s.label))).join(', ')})`]
          : [];

    const vrSts = selectedStations.filter((s) => s.type === 'vr');
    const vrLabels =
      vrSts.length === 1
        ? [`VR Rig · ${vrSts[0].label}`]
        : vrSts.length > 1
          ? [`${vrSts.length}× VR Rig (${Array.from(new Set(vrSts.map((v) => v.label))).join(', ')})`]
          : [];

    const combined = [...pcLabels, ...consoleLabels, ...simLabels, ...vrLabels]
      .join(' + ')
      .slice(0, 120);

    const activeTypes = [
      hasSelectedPc,
      hasSelectedCon,
      hasSelectedSim,
      hasSelectedVr,
    ].filter(Boolean).length;

    if (activeTypes > 1) {
      return {
        stationType: 'mixed',
        stationLabel: combined,
      };
    }
    if (hasSelectedCon) return { stationType: 'console', stationLabel: combined };
    if (hasSelectedSim) return { stationType: 'racing_sim', stationLabel: combined };
    if (hasSelectedVr) return { stationType: 'vr', stationLabel: combined };
    return {
      stationType: 'pc',
      stationLabel: combined,
    };
  };

  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewError('');
    setReviewMessage('');
    setSavingReview(true);
    try {
      await onSubmitReview({
        cafeId: cafe.id,
        rating: reviewRating,
        comment: reviewComment.trim() || undefined,
      });
      setReviewMessage(
        myExistingReview ? 'Your rating has been updated.' : 'Thanks! Your rating is live.'
      );
    } catch (err: unknown) {
      setReviewError(
        err instanceof Error ? err.message : 'Could not save your rating.'
      );
    } finally {
      setSavingReview(false);
    }
  };

  const handleCheckout = async (
    initialPayOption: 'pay_at_cafe' | 'direct_upi' = 'direct_upi'
  ) => {
    if (selectedStations.length === 0) {
      setStep('seats');
      return;
    }
    const trimmedName = gamerName.trim();
    const trimmedPhone = gamerPhone.trim();
    if (!trimmedName) {
      setFormError('Please enter your name for the station pass.');
      return;
    }
    if (trimmedPhone.replace(/\D/g, '').length < 10) {
      setFormError('Please enter a valid 10-digit mobile number.');
      return;
    }
    setFormError('');
    const { stationType, stationLabel } = buildStationSummaryLabel();

    const draft: PendingBookingDraft = {
      cafe,
      stationType,
      stationLabel,
      selectedSeats: selectedSeatCodes,
      hourlyRate: Math.round(hourlySum / selectedStations.length),
      quantity: selectedStations.length,
      customerCount: Math.max(1, Math.min(100, totalSquadPlayers || selectedStations.length)),
      date: selectedDate,
      timeSlot: selectedTimeSlot,
      durationHours,
      gamerName: trimmedName,
      gamerPhone: trimmedPhone,
      snacks: cartSnacks,
      stationSubtotal,
      snacksSubtotal,
      loyaltyRewardSnackId:
        loyaltyDiscountAmount > 0 && claimedLoyaltySnack
          ? claimedLoyaltySnack.id
          : undefined,
      loyaltyRewardSnackName:
        loyaltyDiscountAmount > 0 && claimedLoyaltySnack
          ? claimedLoyaltySnack.name
          : undefined,
      loyaltyDiscountAmount:
        loyaltyDiscountAmount > 0 ? loyaltyDiscountAmount : undefined,
      cafePayoutAmount,
      platformFee,
      totalAmount,
      suggestedSquadSize: Math.max(2, Math.min(8, totalSquadPlayers || selectedStations.length)),
      initialPayOption,
    };

    if (initialPayOption === 'pay_at_cafe') {
      setConfirmingOffline(true);
      try {
        await onConfirmPayAtCafe(draft);
      } finally {
        setConfirmingOffline(false);
      }
      return;
    }

    onProceedToCheckout(draft);
  };

  const availableCount = stationLookup.size - occupiedSeats.size;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-40 md:pb-28">
      {/* Top Back & Step Switcher Row */}
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={step === 'snacks' ? () => setStep('seats') : onBack}
          className="inline-flex items-center gap-2 min-h-[44px] pr-3 text-sm font-medium text-[#4B5563] hover:text-[#111827] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{step === 'snacks' ? 'Back to seat map' : 'Back to all cafes'}</span>
        </button>

        {/* Clean 2-step indicator */}
        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setStep('seats')}
            className={`px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors ${
              step === 'seats'
                ? 'font-semibold text-[#111827] bg-[#F8F9FA] border border-[#E5E7EB]'
                : 'text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            1. Seats
          </button>
          <span className="text-[#9CA3AF]" aria-hidden="true">
            /
          </span>
          <button
            type="button"
            disabled={selectedSeatCodes.length === 0}
            onClick={() => setStep('snacks')}
            className={`px-2.5 py-1.5 rounded-lg transition-colors ${
              step === 'snacks'
                ? 'font-semibold text-[#111827] bg-[#F8F9FA] border border-[#E5E7EB]'
                : selectedSeatCodes.length === 0
                  ? 'text-[#9CA3AF] cursor-not-allowed'
                  : 'text-[#6B7280] hover:text-[#111827] cursor-pointer'
            }`}
          >
            2. Snacks &amp; Pay
          </button>
        </div>
      </div>

      {/* Cafe Header & Photo Gallery (Compact in step 2, full in step 1) */}
      {step === 'seats' && (
        <section className="mt-3 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start pb-7 border-b border-[#E5E7EB]">
          {/* Cover Photo & Horizontal Swipeable/Clickable Gallery */}
          <div className="lg:col-span-6 space-y-2.5">
            <div className="relative rounded-2xl overflow-hidden border border-[#E5E7EB]">
              <CafeImage
                src={currentMainPhoto}
                alt={`${cafe.name} interior photo ${safePhotoIndex + 1}`}
                cafeName={cafe.name}
                location={`${cafe.area}, ${cafe.city}`}
                className="w-full aspect-[16/10]"
              />

              {allPhotos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => selectPhotoIndex(safePhotoIndex - 1)}
                    aria-label="Previous cafe photo"
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg bg-white/95 border border-[#E5E7EB] text-[#111827] hover:border-[#111827] flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => selectPhotoIndex(safePhotoIndex + 1)}
                    aria-label="Next cafe photo"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg bg-white/95 border border-[#E5E7EB] text-[#111827] hover:border-[#111827] flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <span className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-md bg-white/95 border border-[#E5E7EB] font-mono text-[11px] font-semibold text-[#111827] tabular-nums">
                    {safePhotoIndex + 1} / {allPhotos.length}
                  </span>
                </>
              )}
            </div>

            {allPhotos.length > 1 && (
              <div
                ref={galleryStripRef}
                className="flex items-center gap-2 overflow-x-auto snap-x snap-mandatory pb-1"
              >
                {allPhotos.map((photo, idx) => {
                  const selected = safePhotoIndex === idx;
                  return (
                    <button
                      key={`${idx}-${photo.slice(0, 20)}`}
                      type="button"
                      onClick={() => selectPhotoIndex(idx)}
                      aria-label={`View cafe photo ${idx + 1}`}
                      className={`w-20 h-14 rounded-lg overflow-hidden border shrink-0 snap-start cursor-pointer transition-all ${
                        selected
                          ? 'border-[#111827] ring-1 ring-[#111827]'
                          : 'border-[#E5E7EB] opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={photo}
                        alt={`${cafe.name} photo ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Cafe Details & Hardware Specs */}
          <div className="lg:col-span-6 space-y-4">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[#6B7280]">
                  {cafe.area}, {cafe.city}
                  <span aria-hidden="true"> · </span>
                  {cafe.openHours}
                </p>
                {ratingSummary.count > 0 && (
                  <p className="inline-flex items-center gap-1 text-xs font-semibold text-[#111827] tabular-nums">
                    <Star className="w-3.5 h-3.5 fill-[#111827] text-[#111827]" />
                    <span>{ratingSummary.average.toFixed(1)}</span>
                    <span className="font-normal text-[#6B7280]">
                      ({ratingSummary.count}{' '}
                      {ratingSummary.count === 1 ? 'rating' : 'ratings'})
                    </span>
                  </p>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111827]">
                  {cafe.name}
                </h1>
                {(cafe.specsProofImageUrl || cafe.specsVerified) && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-[#E5E7EB] text-[11px] font-semibold text-[#111827]">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#111827]" />
                    <span>Specs Verified</span>
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-[#4B5563]">{cafe.address}</p>
              {cafe.description && (
                <p className="mt-2 text-sm text-[#4B5563]">{cafe.description}</p>
              )}
            </div>

            {/* Hardware Specs Card */}
            <div className="p-4 sm:p-5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-3">
              <div className="flex items-baseline justify-between pb-3 border-b border-[#E5E7EB]">
                <h2 className="text-sm font-semibold text-[#111827]">
                  Station Hardware Specifications
                </h2>
                <span className="font-mono text-sm font-semibold text-[#111827] tabular-nums">
                  {startingRate.isStartingRate ? 'from ' : ''}₹{startingRate.rate}/hr
                </span>
              </div>

              {hasPcs && (
                <div className="space-y-2.5">
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="font-semibold text-[#111827]">
                      PC Zone ({cafe.pcSpecs.pcCount} {cafe.pcSpecs.pcCount === 1 ? 'PC' : 'PCs'})
                    </span>
                    <span className="font-mono font-semibold text-[#111827] tabular-nums">
                      ₹{cafe.hourlyPcPrice}/hr
                    </span>
                  </div>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs sm:text-sm">
                    <div>
                      <dt className="text-[#6B7280] text-xs">GPU</dt>
                      <dd className="font-medium text-[#111827]">{cafe.pcSpecs.gpu}</dd>
                    </div>
                    <div>
                      <dt className="text-[#6B7280] text-xs">CPU</dt>
                      <dd className="font-medium text-[#111827]">{cafe.pcSpecs.cpu}</dd>
                    </div>
                    <div>
                      <dt className="text-[#6B7280] text-xs">RAM</dt>
                      <dd className="font-medium text-[#111827]">{cafe.pcSpecs.ram}</dd>
                    </div>
                    <div>
                      <dt className="text-[#6B7280] text-xs">Display</dt>
                      <dd className="font-mono font-medium text-[#111827] tabular-nums">
                        {cafe.pcSpecs.monitorHz}Hz
                        {cafe.pcSpecs.monitorDetails
                          ? ` · ${cafe.pcSpecs.monitorDetails}`
                          : ''}
                      </dd>
                    </div>
                  </dl>
                </div>
              )}

              {hasConsoles && cafe.consoles.length > 0 && (
                <div className={`${hasPcs ? 'pt-3 border-t border-[#E5E7EB]' : ''} space-y-1.5`}>
                  <p className="text-xs font-semibold text-[#111827]">
                    Console Stations &amp; Extra Controller Rates
                  </p>
                  <div className="space-y-1">
                    {cafe.consoles.map((con) => {
                      const extra = con.extraPlayerPricePerHour ?? 0;
                      const maxP = con.maxPlayersPerConsole ?? 4;
                      return (
                        <div
                          key={con.id}
                          className="flex flex-wrap items-baseline justify-between gap-2 text-xs"
                        >
                          <span className="font-medium text-[#374151]">
                            {con.name} ({con.count} {con.count === 1 ? 'console' : 'consoles'} · max {maxP}P)
                          </span>
                          <span className="font-mono font-semibold text-[#111827] tabular-nums">
                            ₹{con.pricePerHour}/hr (1P)
                            {extra > 0 ? ` · +₹${extra}/hr extra controller` : ''}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {hasRacingSims && cafe.racingSims && cafe.racingSims.length > 0 && (
                <div
                  className={`${
                    hasPcs || hasConsoles ? 'pt-3 border-t border-[#E5E7EB]' : ''
                  } space-y-1.5`}
                >
                  <p className="text-xs font-semibold text-[#111827]">
                    Racing Simulators ({racingSimStations.length}{' '}
                    {racingSimStations.length === 1 ? 'Bay' : 'Bays'})
                  </p>
                  <div className="space-y-1.5">
                    {cafe.racingSims.map((sim) => (
                      <div
                        key={sim.id}
                        className="flex flex-wrap items-baseline justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-medium text-[#111827]">
                            {sim.name}
                            {sim.count > 1 ? ` (${sim.count} bays)` : ''}
                          </span>
                          <p className="text-[11px] text-[#6B7280]">
                            {sim.wheelbaseSpec} · {sim.motionAndDisplay}
                          </p>
                        </div>
                        <span className="font-mono font-semibold text-[#111827] tabular-nums shrink-0">
                          ₹{sim.pricePerHour}/hr
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {hasVrRigs && cafe.vrRigs && cafe.vrRigs.length > 0 && (
                <div
                  className={`${
                    hasPcs || hasConsoles || hasRacingSims
                      ? 'pt-3 border-t border-[#E5E7EB]'
                      : ''
                  } space-y-1.5`}
                >
                  <p className="text-xs font-semibold text-[#111827]">
                    VR Rigs ({vrRigStations.length}{' '}
                    {vrRigStations.length === 1 ? 'Rig' : 'Rigs'})
                  </p>
                  <div className="space-y-1.5">
                    {cafe.vrRigs.map((vr) => (
                      <div
                        key={vr.id}
                        className="flex flex-wrap items-baseline justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-medium text-[#111827]">
                            {vr.name}
                            {vr.count > 1 ? ` (${vr.count} rigs)` : ''}
                          </span>
                          <p className="text-[11px] text-[#6B7280]">
                            {vr.headsetSpec} · {vr.playSpace}
                          </p>
                        </div>
                        <span className="font-mono font-semibold text-[#111827] tabular-nums shrink-0">
                          ₹{vr.pricePerHour}/hr
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {cafe.specsProofImageUrl && (
                <div className="mt-3 pt-3 border-t border-[#E5E7EB] space-y-2">
                  <button
                    type="button"
                    onClick={() => setShowSpecsProof((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#111827] underline underline-offset-4 hover:text-[#4B5563] cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>
                      {showSpecsProof
                        ? 'Hide hardware verification proof'
                        : 'View hardware verification proof'}
                    </span>
                  </button>
                  {showSpecsProof && (
                    <div className="rounded-xl overflow-hidden border border-[#E5E7EB] bg-white aspect-[16/9] max-h-56">
                      <img
                        src={cafe.specsProofImageUrl}
                        alt={`${cafe.name} verified hardware proof`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain bg-[#F8F9FA]"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* STAGE 1: BookMyShow-Style Date, Slot & Visual Floor-Map Seat Selector */}
      {step === 'seats' && (
        <div className="mt-7 space-y-8">
          <LoyaltyCard summary={loyalty} cafeName={cafe.name} compact />

          {/* Date, Time Slot & Duration Controls */}
          <section className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold text-[#111827]">
                1. Choose Date, Slot &amp; Duration
              </h2>
              <p className="text-xs text-[#6B7280] tabular-nums">
                {availableCount} of {stationLookup.size} stations open for{' '}
                {selectedTimeSlot}
              </p>
            </div>

            {/* Horizontal Scrollable Date Selector */}
            <div>
              <p className="text-xs font-medium text-[#6B7280] mb-2">Date</p>
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                {upcomingDays.map((day) => {
                  const active = selectedDate === day.iso;
                  return (
                    <button
                      key={day.iso}
                      type="button"
                      onClick={() => handleDateChange(day.iso)}
                      className={`min-w-[74px] min-h-[64px] px-3 py-2 rounded-xl border flex flex-col items-center justify-center transition-colors shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[#111827] text-white border-[#111827]'
                          : 'bg-[#F8F9FA] text-[#111827] border-[#E5E7EB] hover:border-[#111827]'
                      }`}
                    >
                      <span
                        className={`text-[11px] ${
                          active ? 'text-[#D1D5DB]' : 'text-[#6B7280]'
                        }`}
                      >
                        {day.dayShort}
                      </span>
                      <span className="font-mono text-sm font-semibold tabular-nums mt-0.5">
                        {day.dateNum} {day.monthShort}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Time Slots & Duration Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-8">
                <p className="text-xs font-medium text-[#6B7280] mb-2">
                  Start Time Slot
                </p>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {TIME_SLOTS.map((slot) => {
                    const active = selectedTimeSlot === slot;
                    return (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => handleSlotChange(slot)}
                        className={`min-h-[42px] px-2 py-2 rounded-lg border font-mono text-xs font-medium transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                          active
                            ? 'bg-[#111827] text-white border-[#111827]'
                            : 'bg-[#F8F9FA] text-[#111827] border-[#E5E7EB] hover:border-[#111827]'
                        }`}
                      >
                        {slot}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-4">
                <p className="text-xs font-medium text-[#6B7280] mb-2">
                  Session Duration
                </p>
                <div className="grid grid-cols-5 lg:grid-cols-3 gap-2">
                  {DURATIONS.map((hr) => {
                    const active = durationHours === hr;
                    return (
                      <button
                        key={hr}
                        type="button"
                        onClick={() => setDurationHours(hr)}
                        className={`min-h-[42px] px-2 py-2 rounded-lg border text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                          active
                            ? 'bg-[#111827] text-white border-[#111827]'
                            : 'bg-[#F8F9FA] text-[#111827] border-[#E5E7EB] hover:border-[#111827]'
                        }`}
                      >
                        {hr} {hr === 1 ? 'hr' : 'hrs'}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          {/* Visual Floor Map / Seat Selector */}
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-[#111827]">
                  2. Select Your Stations on the Floor Map
                </h2>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Tap one or multiple available stations to reserve together
                </p>
              </div>

              {/* Minimalist Seat Legend */}
              <div className="flex flex-wrap items-center gap-4 text-xs text-[#4B5563]">
                <span className="inline-flex items-center gap-2">
                  <span
                    className="w-4 h-4 rounded bg-white border border-[#111827] inline-block"
                    aria-hidden="true"
                  />
                  <span>Available</span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <span
                    className="w-4 h-4 rounded bg-[#111827] border border-[#111827] inline-block"
                    aria-hidden="true"
                  />
                  <span>Selected</span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <span
                    className="w-4 h-4 rounded bg-[#E5E7EB] border border-[#D1D5DB] inline-block"
                    aria-hidden="true"
                  />
                  <span>Booked</span>
                </span>
              </div>
            </div>

            {/* Floor-Map Container */}
            <div className="p-4 sm:p-6 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-7">
              {/* Architectural Entrance / Front Desk Orientation Bar */}
              <div className="flex flex-col items-center">
                <div className="w-full max-w-md h-1.5 rounded-full bg-[#D1D5DB]" />
                <p className="mt-2 text-[11px] font-medium tracking-wider text-[#6B7280]">
                  Front Desk &amp; Main Entrance
                </p>
              </div>

              {/* PC ZONE */}
              {hasPcs && pcStations.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 pb-2.5 border-b border-[#E5E7EB]">
                    <div className="flex items-baseline gap-2">
                      <h3 className="text-sm font-semibold text-[#111827]">
                        PC Zone ({pcStations.length} {pcStations.length === 1 ? 'PC' : 'PCs'})
                      </h3>
                      <span className="text-xs text-[#6B7280]">
                        {cafe.pcSpecs.gpu} · {cafe.pcSpecs.monitorHz}Hz
                      </span>
                    </div>
                    <span className="font-mono text-xs font-semibold text-[#111827] tabular-nums">
                      ₹{cafe.hourlyPcPrice}/hr per PC
                    </span>
                  </div>

                  <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2.5">
                    {pcStations.map((station) => {
                      const isBooked = occupiedSeats.has(station.code);
                      const isSelected = selectedSeatCodes.includes(station.code);

                      return (
                        <button
                          key={station.code}
                          type="button"
                          disabled={isBooked}
                          onClick={() => toggleSeat(station.code)}
                          aria-pressed={isSelected}
                          aria-label={`${station.code} ${
                            isBooked
                              ? 'Booked'
                              : isSelected
                                ? 'Selected'
                                : `Available ₹${station.pricePerHour} per hour`
                          }`}
                          className={`min-h-[58px] p-2 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all ${
                            isBooked
                              ? 'bg-[#E5E7EB] border-[#D1D5DB] text-[#9CA3AF] cursor-not-allowed'
                              : isSelected
                                ? 'bg-[#111827] border-[#111827] text-white cursor-pointer active:scale-[0.97]'
                                : 'bg-white border-[#111827] text-[#111827] hover:bg-[#F3F4F6] cursor-pointer active:scale-[0.97]'
                          }`}
                        >
                          <Monitor className="w-4 h-4" strokeWidth={1.75} />
                          <span
                            className={`font-mono text-[11px] font-semibold tabular-nums leading-none ${
                              isBooked ? 'line-through' : ''
                            }`}
                          >
                            {station.code}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* CONSOLE STATIONS — Strictly only rendered if cafe has consoles */}
              {hasConsoles && consoleGroups.length > 0 && (
                <div className={`space-y-4 ${hasPcs ? 'pt-4 border-t border-[#E5E7EB]' : ''}`}>
                  <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                    <h3 className="text-sm font-semibold text-[#111827]">
                      Console Stations ({consoleGroups.reduce((sum, g) => sum + g.pods.length, 0)} Total)
                    </h3>
                    <p className="text-xs text-[#6B7280]">
                      Choose how many players (controllers) will share one console, then select your console(s)
                    </p>
                  </div>

                  <div className="space-y-4">
                    {consoleGroups.map(({ console: con, pods }) => {
                      const extraRate = Math.max(
                        0,
                        Math.round(con.extraPlayerPricePerHour ?? 0)
                      );
                      const maxP = Math.max(
                        1,
                        Math.min(8, Math.round(con.maxPlayersPerConsole ?? 4))
                      );
                      const groupPlayers = Math.max(
                        1,
                        Math.min(maxP, defaultPlayersByConsoleId[con.id] ?? 1)
                      );
                      const groupHourly =
                        con.pricePerHour + (groupPlayers - 1) * extraRate;
                      const groupChoices = Array.from(
                        { length: maxP },
                        (_, idx) => idx + 1
                      );

                      return (
                        <div key={con.id} className="space-y-2.5">
                          <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                            <span className="font-medium text-[#374151]">
                              {con.name} ({pods.length} {pods.length === 1 ? 'console' : 'consoles'})
                            </span>
                            <span className="font-mono font-semibold text-[#111827] tabular-nums">
                              ₹{con.pricePerHour}/hr (1P)
                              {extraRate > 0
                                ? ` · +₹${extraRate}/hr per extra controller`
                                : ''}
                              {` · Max ${maxP}P`}
                            </span>
                          </div>

                          {maxP > 1 && (
                            <div className="p-3 bg-white border border-[#E5E7EB] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                              <div>
                                <p className="text-xs font-medium text-[#111827]">
                                  Players sharing 1 {con.name} console
                                </p>
                                <p className="text-[11px] font-mono text-[#6B7280] tabular-nums">
                                  Selected: {groupPlayers}P = ₹{groupHourly}/hr per console
                                </p>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {groupChoices.map((cnt) => {
                                  const active = groupPlayers === cnt;
                                  const rateForCount =
                                    con.pricePerHour + (cnt - 1) * extraRate;
                                  return (
                                    <button
                                      key={cnt}
                                      type="button"
                                      onClick={() =>
                                        setGroupConsolePlayers(con.id, maxP, cnt)
                                      }
                                      className={`min-h-[34px] px-2.5 py-1 rounded-lg border font-mono text-xs transition-colors cursor-pointer tabular-nums ${
                                        active
                                          ? 'bg-[#111827] text-white border-[#111827] font-semibold'
                                          : 'bg-[#F8F9FA] text-[#111827] border-[#E5E7EB] hover:border-[#111827]'
                                      }`}
                                    >
                                      {cnt}P · ₹{rateForCount}/hr
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
                            {pods.map((pod) => {
                              const isBooked = occupiedSeats.has(pod.code);
                              const isSelected = selectedSeatCodes.includes(pod.code);
                              const players = isSelected
                                ? getStationPlayerCount(pod)
                                : groupPlayers;
                              const effectiveHourly =
                                pod.basePricePerHour +
                                (players - 1) * pod.extraPlayerPricePerHour;

                              return (
                                <button
                                  key={pod.code}
                                  type="button"
                                  disabled={isBooked}
                                  onClick={() => toggleSeat(pod.code)}
                                  aria-pressed={isSelected}
                                  aria-label={`${pod.code} ${con.name} ${
                                    isBooked
                                      ? 'Booked'
                                      : isSelected
                                        ? `Selected ${players} players ₹${effectiveHourly} per hour`
                                        : `Available ${players} players ₹${effectiveHourly} per hour`
                                  }`}
                                  className={`min-h-[68px] px-3 py-2.5 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all ${
                                    isBooked
                                      ? 'bg-[#E5E7EB] border-[#D1D5DB] text-[#9CA3AF] cursor-not-allowed'
                                      : isSelected
                                        ? 'bg-[#111827] border-[#111827] text-white cursor-pointer active:scale-[0.97]'
                                        : 'bg-white border-[#111827] text-[#111827] hover:bg-[#F3F4F6] cursor-pointer active:scale-[0.97]'
                                  }`}
                                >
                                  <Gamepad2 className="w-4 h-4" strokeWidth={1.75} />
                                  <span
                                    className={`font-mono text-xs font-semibold tabular-nums leading-none ${
                                      isBooked ? 'line-through' : ''
                                    }`}
                                  >
                                    {pod.code}
                                  </span>
                                  {!isBooked && (
                                    <span
                                      className={`font-mono text-[10px] tabular-nums leading-none ${
                                        isSelected ? 'text-[#D1D5DB]' : 'text-[#6B7280]'
                                      }`}
                                    >
                                      {players}P · ₹{effectiveHourly}/hr
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Interactive Player / Controller Selector for Selected Console Pods */}
                  {selectedConsoleStations.length > 0 && (
                    <div className="p-4 bg-white border border-[#111827] rounded-xl space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                        <p className="text-xs sm:text-sm font-semibold text-[#111827]">
                          Players &amp; Controllers on Selected Consoles
                        </p>
                        <p className="text-[11px] text-[#6B7280]">
                          Choose how many people are sharing each selected console
                        </p>
                      </div>

                      <div className="space-y-3">
                        {selectedConsoleStations.map((pod) => {
                          const players = getStationPlayerCount(pod);
                          const effectiveHourly = getStationEffectiveHourly(pod);
                          const playerChoices = Array.from(
                            { length: pod.maxPlayersPerConsole },
                            (_, idx) => idx + 1
                          );

                          return (
                            <div
                              key={pod.code}
                              className="p-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <div>
                                <p className="text-xs sm:text-sm font-semibold text-[#111827]">
                                  <span className="font-mono">{pod.code}</span> · {pod.label}
                                </p>
                                <p className="text-[11px] font-mono text-[#6B7280] tabular-nums mt-0.5">
                                  1P ₹{pod.basePricePerHour}/hr
                                  {pod.extraPlayerPricePerHour > 0
                                    ? ` + ${players - 1} extra × ₹${pod.extraPlayerPricePerHour}/hr`
                                    : ''}{' '}
                                  ={' '}
                                  <strong className="text-[#111827]">
                                    ₹{effectiveHourly}/hr
                                  </strong>
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                {playerChoices.map((count) => {
                                  const active = players === count;
                                  const optionHourly =
                                    pod.basePricePerHour +
                                    (count - 1) * pod.extraPlayerPricePerHour;
                                  return (
                                    <button
                                      key={count}
                                      type="button"
                                      onClick={() =>
                                        setConsolePlayers(
                                          pod.code,
                                          pod.maxPlayersPerConsole,
                                          count
                                        )
                                      }
                                      className={`min-h-[36px] px-2.5 py-1.5 rounded-lg border text-xs font-mono transition-colors cursor-pointer tabular-nums ${
                                        active
                                          ? 'bg-[#111827] text-white border-[#111827] font-semibold'
                                          : 'bg-white text-[#111827] border-[#E5E7EB] hover:border-[#111827]'
                                      }`}
                                    >
                                      {count}P · ₹{optionHourly}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* RACING SIMULATORS — Each bay is independently named, spec'd, and priced */}
              {hasRacingSims && racingSimStations.length > 0 && (
                <div
                  className={`space-y-3.5 ${
                    hasPcs || hasConsoles ? 'pt-4 border-t border-[#E5E7EB]' : ''
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                    <h3 className="text-sm font-semibold text-[#111827]">
                      Racing Simulators ({racingSimStations.length}{' '}
                      {racingSimStations.length === 1 ? 'Bay' : 'Bays'})
                    </h3>
                    <p className="text-xs text-[#6B7280]">
                      Each sim bay has independent wheelbase, display specs, and hourly rate
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {racingSimStations.map((sim) => {
                      const isBooked = occupiedSeats.has(sim.code);
                      const isSelected = selectedSeatCodes.includes(sim.code);

                      return (
                        <button
                          key={sim.code}
                          type="button"
                          disabled={isBooked}
                          onClick={() => toggleSeat(sim.code)}
                          aria-pressed={isSelected}
                          aria-label={`${sim.code} ${sim.label} ${
                            isBooked
                              ? 'Booked'
                              : isSelected
                                ? `Selected ₹${sim.pricePerHour} per hour`
                                : `Available ₹${sim.pricePerHour} per hour`
                          }`}
                          className={`min-h-[84px] p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between gap-2 ${
                            isBooked
                              ? 'bg-[#E5E7EB] border-[#D1D5DB] text-[#9CA3AF] cursor-not-allowed'
                              : isSelected
                                ? 'bg-[#111827] border-[#111827] text-white cursor-pointer active:scale-[0.98]'
                                : 'bg-white border-[#111827] text-[#111827] hover:bg-[#F3F4F6] cursor-pointer active:scale-[0.98]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 w-full">
                            <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold tabular-nums">
                              <Gauge className="w-4 h-4" strokeWidth={1.75} />
                              <span className={isBooked ? 'line-through' : ''}>
                                {sim.code}
                              </span>
                            </span>
                            <span
                              className={`font-mono text-xs font-semibold tabular-nums ${
                                isBooked
                                  ? 'text-[#9CA3AF]'
                                  : isSelected
                                    ? 'text-white'
                                    : 'text-[#111827]'
                              }`}
                            >
                              {isBooked ? 'Booked' : `₹${sim.pricePerHour}/hr`}
                            </span>
                          </div>
                          <div className="min-w-0 w-full">
                            <p className="text-xs sm:text-sm font-semibold truncate">
                              {sim.label}
                            </p>
                            <p
                              className={`text-[11px] truncate mt-0.5 ${
                                isBooked
                                  ? 'text-[#9CA3AF]'
                                  : isSelected
                                    ? 'text-[#D1D5DB]'
                                    : 'text-[#6B7280]'
                              }`}
                            >
                              {sim.specPrimary}
                              {sim.specSecondary ? ` · ${sim.specSecondary}` : ''}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* VR RIGS — Each rig is independently named, spec'd, and priced */}
              {hasVrRigs && vrRigStations.length > 0 && (
                <div
                  className={`space-y-3.5 ${
                    hasPcs || hasConsoles || hasRacingSims
                      ? 'pt-4 border-t border-[#E5E7EB]'
                      : ''
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                    <h3 className="text-sm font-semibold text-[#111827]">
                      VR Rigs ({vrRigStations.length}{' '}
                      {vrRigStations.length === 1 ? 'Rig' : 'Rigs'})
                    </h3>
                    <p className="text-xs text-[#6B7280]">
                      Each VR rig has independent headset, play-space spec, and hourly rate
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {vrRigStations.map((vr) => {
                      const isBooked = occupiedSeats.has(vr.code);
                      const isSelected = selectedSeatCodes.includes(vr.code);

                      return (
                        <button
                          key={vr.code}
                          type="button"
                          disabled={isBooked}
                          onClick={() => toggleSeat(vr.code)}
                          aria-pressed={isSelected}
                          aria-label={`${vr.code} ${vr.label} ${
                            isBooked
                              ? 'Booked'
                              : isSelected
                                ? `Selected ₹${vr.pricePerHour} per hour`
                                : `Available ₹${vr.pricePerHour} per hour`
                          }`}
                          className={`min-h-[84px] p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between gap-2 ${
                            isBooked
                              ? 'bg-[#E5E7EB] border-[#D1D5DB] text-[#9CA3AF] cursor-not-allowed'
                              : isSelected
                                ? 'bg-[#111827] border-[#111827] text-white cursor-pointer active:scale-[0.98]'
                                : 'bg-white border-[#111827] text-[#111827] hover:bg-[#F3F4F6] cursor-pointer active:scale-[0.98]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 w-full">
                            <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold tabular-nums">
                              <Glasses className="w-4 h-4" strokeWidth={1.75} />
                              <span className={isBooked ? 'line-through' : ''}>
                                {vr.code}
                              </span>
                            </span>
                            <span
                              className={`font-mono text-xs font-semibold tabular-nums ${
                                isBooked
                                  ? 'text-[#9CA3AF]'
                                  : isSelected
                                    ? 'text-white'
                                    : 'text-[#111827]'
                              }`}
                            >
                              {isBooked ? 'Booked' : `₹${vr.pricePerHour}/hr`}
                            </span>
                          </div>
                          <div className="min-w-0 w-full">
                            <p className="text-xs sm:text-sm font-semibold truncate">
                              {vr.label}
                            </p>
                            <p
                              className={`text-[11px] truncate mt-0.5 ${
                                isBooked
                                  ? 'text-[#9CA3AF]'
                                  : isSelected
                                    ? 'text-[#D1D5DB]'
                                    : 'text-[#6B7280]'
                              }`}
                            >
                              {vr.specPrimary}
                              {vr.specSecondary ? ` · ${vr.specSecondary}` : ''}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Ratings & Reviews Section */}
          <section className="space-y-4 pt-2 border-t border-[#E5E7EB]">
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-[#111827]">
                  3. Ratings &amp; Reviews
                </h2>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  {ratingSummary.count > 0
                    ? `${ratingSummary.average.toFixed(1)} out of 5 across ${ratingSummary.count} ${ratingSummary.count === 1 ? 'review' : 'reviews'}`
                    : `No ratings yet — be the first to rate ${cafe.name}`}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Rate Cafe Form */}
              <form
                onSubmit={handleSaveReview}
                className="lg:col-span-5 p-4 sm:p-5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-3"
              >
                <div>
                  <p className="text-sm font-semibold text-[#111827]">
                    {myExistingReview ? 'Update your rating' : `Rate ${cafe.name}`}
                  </p>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    Share PC rig quality, vibe, and service feedback
                  </p>
                </div>

                {cafe.ownerId === currentUser.uid ? (
                  <p className="text-xs text-[#6B7280]">
                    Cafe owners cannot rate their own venue.
                  </p>
                ) : (
                  <>
                    <div
                      className="flex items-center gap-1.5"
                      role="radiogroup"
                      aria-label="Star rating"
                    >
                      {[1, 2, 3, 4, 5].map((starValue) => {
                        const active = starValue <= reviewRating;
                        return (
                          <button
                            key={starValue}
                            type="button"
                            onClick={() => setReviewRating(starValue)}
                            aria-label={`Rate ${starValue} out of 5 stars`}
                            className="w-10 h-10 rounded-xl border border-[#E5E7EB] bg-white flex items-center justify-center hover:border-[#111827] transition-colors cursor-pointer"
                          >
                            <Star
                              className={`w-4 h-4 ${
                                active
                                  ? 'fill-[#111827] text-[#111827]'
                                  : 'text-[#9CA3AF]'
                              }`}
                            />
                          </button>
                        );
                      })}
                      <span className="ml-2 font-mono text-xs font-semibold text-[#111827] tabular-nums">
                        {reviewRating}/5
                      </span>
                    </div>

                    <textarea
                      rows={2}
                      maxLength={400}
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder="Optional short review (e.g. Smooth 240Hz monitors and quick snacks)..."
                      className="w-full p-3 bg-white border border-[#E5E7EB] rounded-xl text-xs sm:text-sm text-[#111827] focus:border-[#111827] resize-none"
                    />

                    {reviewError && (
                      <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                        {reviewError}
                      </p>
                    )}
                    {reviewMessage && (
                      <p className="text-xs font-medium text-[#111827]">
                        {reviewMessage}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={savingReview}
                      className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#111827] text-white text-xs sm:text-sm font-medium hover:bg-[#1F2937] transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {savingReview
                        ? 'Saving...'
                        : myExistingReview
                          ? 'Update Rating'
                          : 'Submit Rating'}
                    </button>
                  </>
                )}
              </form>

              {/* Recent Reviews List */}
              <div className="lg:col-span-7 space-y-2.5">
                {cafeReviews.length === 0 ? (
                  <div className="p-6 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl text-xs sm:text-sm text-[#6B7280]">
                    No gamer reviews yet for {cafe.name}.
                  </div>
                ) : (
                  cafeReviews.map((rev) => (
                    <div
                      key={rev.id}
                      className="p-4 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-semibold text-[#111827] truncate">
                          {rev.userName}
                          {rev.userId === currentUser.uid ? ' (You)' : ''}
                        </p>
                        <div className="inline-flex items-center gap-1 shrink-0 font-mono text-xs font-semibold text-[#111827] tabular-nums">
                          <Star className="w-3.5 h-3.5 fill-[#111827] text-[#111827]" />
                          <span>{rev.rating}.0</span>
                        </div>
                      </div>
                      {rev.comment && (
                        <p className="text-xs sm:text-sm text-[#374151] leading-relaxed">
                          {rev.comment}
                        </p>
                      )}
                      <p className="text-[11px] text-[#6B7280] font-mono">
                        {new Date(rev.updatedAt).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* STAGE 2: In-Seat Snack Add-On & Final Summary */}
      {step === 'snacks' && (
        <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left 7 columns: Snack Menu */}
          <div className="lg:col-span-7 space-y-5">
            {/* Selected Seats Banner */}
            <div className="p-4 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs text-[#6B7280]">Selected Stations</p>
                <p className="font-mono text-sm font-semibold text-[#111827] mt-0.5 truncate">
                  {selectedSeatCodes.join(', ')}
                </p>
                <p className="text-xs text-[#4B5563] mt-0.5 tabular-nums">
                  {selectedDate} · {selectedTimeSlot} · {durationHours}{' '}
                  {durationHours === 1 ? 'hr' : 'hrs'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStep('seats')}
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#E5E7EB] bg-white text-xs font-medium text-[#111827] hover:border-[#111827] shrink-0 cursor-pointer"
              >
                Edit Seats
              </button>
            </div>

            <div>
              <h1 className="text-xl font-bold tracking-tight text-[#111827]">
                Add in-seat snacks &amp; drinks
              </h1>
              <p className="text-xs sm:text-sm text-[#6B7280] mt-0.5">
                Optional — delivered right to {selectedSeatCodes.join(', ')} once
                you check in.
              </p>
            </div>

            {/* Per-Cafe Loyalty Card Banner */}
            <div
              className={`p-4 rounded-2xl border flex items-start gap-3 ${
                loyalty.availableRewards > 0
                  ? 'bg-[#111827] text-white border-[#111827]'
                  : 'bg-[#F8F9FA] text-[#111827] border-[#E5E7EB]'
              }`}
            >
              <Gift className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="min-w-0 text-xs">
                {loyalty.availableRewards > 0 ? (
                  <>
                    <p className="font-semibold">
                      {cafe.name} Loyalty Reward — {loyalty.availableRewards}{' '}
                      Free {loyalty.availableRewards === 1 ? 'Snack' : 'Snacks'}{' '}
                      Unlocked
                    </p>
                    <p className="text-[#D1D5DB] mt-0.5">
                      Tap <strong>Claim Free</strong> on any snack of your
                      choice below to get 1 free on this visit at {cafe.name}.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-semibold">
                      {cafe.name} Loyalty Card · {loyalty.stampsOnCard}/
                      {LOYALTY_VISITS_PER_REWARD} visits
                    </p>
                    <p className="text-[#6B7280] mt-0.5">
                      {loyalty.visitsToNext === 1
                        ? `This booking completes your 5th visit at ${cafe.name} and unlocks a free snack of your choice on your next visit here.`
                        : `This booking adds stamp #${loyalty.stampsOnCard + 1} at ${cafe.name}. Every 5 visits at ${cafe.name} unlocks 1 free snack here.`}
                    </p>
                  </>
                )}
              </div>
            </div>

            {cafe.snacks.length === 0 ? (
              <div className="p-6 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl text-sm text-[#6B7280]">
                This cafe does not currently list an online snack menu. You can
                proceed directly to checkout.
              </div>
            ) : (
              <div className="bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl divide-y divide-[#E5E7EB]">
                {cafe.snacks.map((snack) => {
                  const inStock = snack.inStock !== false;
                  const qty = inStock ? snackQuantities[snack.id] || 0 : 0;
                  const isFreeClaimed =
                    claimedLoyaltySnack?.id === snack.id && qty > 0;

                  return (
                    <div
                      key={snack.id}
                      className={`p-4 flex items-center justify-between gap-3 ${
                        !inStock ? 'opacity-55' : ''
                      }`}
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-12 h-12 rounded-xl overflow-hidden border border-[#E5E7EB] bg-white flex items-center justify-center shrink-0">
                          {snack.imageUrl ? (
                            <img
                              src={snack.imageUrl}
                              alt={snack.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <UtensilsCrossed className="w-4 h-4 text-[#6B7280]" />
                          )}
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-baseline gap-2">
                            <p className="text-sm font-medium text-[#111827] truncate">
                              {snack.name}
                            </p>
                            <span className="text-xs text-[#6B7280] shrink-0">
                              · {snack.category}
                            </span>
                          </div>
                          {snack.description && (
                            <p className="text-xs text-[#6B7280] mt-0.5 truncate">
                              {snack.description}
                            </p>
                          )}
                          <p className="mt-1 font-mono text-xs font-semibold text-[#111827] tabular-nums">
                            {isFreeClaimed ? (
                              <>
                                <span className="line-through text-[#9CA3AF] mr-1.5">
                                  ₹{snack.price}
                                </span>
                                <span>1 Free (Loyalty)</span>
                              </>
                            ) : (
                              <>₹{snack.price}</>
                            )}
                            {!inStock && (
                              <span className="font-sans font-normal text-[#6B7280]">
                                {' '}
                                · Out of stock
                              </span>
                            )}
                          </p>
                        </div>
                      </div>

                      {!inStock ? (
                        <span className="text-xs font-medium text-[#6B7280] shrink-0">
                          Unavailable
                        </span>
                      ) : (
                        <div className="flex items-center gap-2 shrink-0">
                          {loyalty.availableRewards > 0 && (
                            <button
                              type="button"
                              onClick={() => handleToggleLoyaltySnack(snack.id)}
                              className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                                isFreeClaimed
                                  ? 'bg-[#111827] text-white border-[#111827]'
                                  : 'bg-white text-[#111827] border-[#111827] hover:bg-[#111827] hover:text-white'
                              }`}
                            >
                              {isFreeClaimed ? 'Free Claimed ✓' : 'Claim Free'}
                            </button>
                          )}

                          {qty === 0 ? (
                            <button
                              type="button"
                              onClick={() => updateSnackQty(snack.id, 1)}
                              className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-[#E5E7EB] bg-white text-xs font-medium text-[#111827] hover:border-[#111827] transition-colors shrink-0 cursor-pointer"
                            >
                              Add
                            </button>
                          ) : (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => updateSnackQty(snack.id, -1)}
                                aria-label={`Remove one ${snack.name}`}
                                className="w-9 h-9 rounded-lg border border-[#E5E7EB] bg-white flex items-center justify-center text-[#111827] cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="font-mono text-sm font-semibold w-5 text-center tabular-nums">
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateSnackQty(snack.id, 1)}
                                aria-label={`Add one ${snack.name}`}
                                className="w-9 h-9 rounded-lg border border-[#111827] bg-[#111827] text-white flex items-center justify-center cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right 5 columns: Gamer Details + Order Summary & Direct UPI CTA */}
          <aside className="lg:col-span-5 lg:sticky lg:top-24">
            <div className="bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl p-5 sm:p-6 space-y-5">
              <div className="pb-4 border-b border-[#E5E7EB]">
                <h2 className="text-base font-semibold text-[#111827]">
                  Booking Summary
                </h2>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  {cafe.name} · {cafe.area}
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="gamer-name"
                    className="block text-xs font-medium text-[#374151] mb-1"
                  >
                    Gamer Name
                  </label>
                  <input
                    id="gamer-name"
                    type="text"
                    value={gamerName}
                    onChange={(e) => {
                      setGamerName(e.target.value);
                      if (formError) setFormError('');
                    }}
                    placeholder="e.g. Aarav Kudva"
                    className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="gamer-phone"
                    className="block text-xs font-medium text-[#374151] mb-1"
                  >
                    Mobile Number
                  </label>
                  <input
                    id="gamer-phone"
                    type="tel"
                    value={gamerPhone}
                    onChange={(e) => {
                      setGamerPhone(e.target.value);
                      if (formError) setFormError('');
                    }}
                    placeholder="+91 98765 43210"
                    className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827] tabular-nums"
                  />
                </div>
              </div>

              {/* Line Items */}
              <div className="pt-4 border-t border-[#E5E7EB] space-y-2.5 text-sm">
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-[#6B7280]">
                    Stations ({durationHours} {durationHours === 1 ? 'hr' : 'hrs'})
                  </p>
                  {selectedStations.map((st) => {
                    const players = getStationPlayerCount(st);
                    const effectiveHourly = getStationEffectiveHourly(st);

                    return (
                      <div key={st.code} className="space-y-0.5">
                        <div className="flex items-center justify-between gap-3 text-xs sm:text-sm">
                          <span className="text-[#111827] truncate">
                            <span className="font-mono font-semibold">{st.code}</span> ·{' '}
                            {st.type === 'pc'
                              ? 'Gaming PC'
                              : st.type === 'console'
                                ? `${st.label} (${players} ${players === 1 ? 'player' : 'players'})`
                                : st.label}
                          </span>
                          <span className="font-mono text-[#111827] tabular-nums shrink-0">
                            ₹{effectiveHourly * durationHours}
                          </span>
                        </div>
                        {(st.type === 'racing_sim' || st.type === 'vr') && st.specPrimary && (
                          <p className="text-[11px] text-[#6B7280] truncate">
                            {st.specPrimary}
                            {st.specSecondary ? ` · ${st.specSecondary}` : ''} · ₹{effectiveHourly}/hr
                          </p>
                        )}
                        {st.type === 'console' && players > 1 && (
                          <p className="text-[11px] font-mono text-[#6B7280] tabular-nums">
                            Base ₹{st.basePricePerHour}/hr + {players - 1} extra × ₹
                            {st.extraPlayerPricePerHour}/hr = ₹{effectiveHourly}/hr
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>

                {cartSnacks.length > 0 && (
                  <div className="pt-2.5 border-t border-[#E5E7EB] space-y-1.5">
                    <p className="text-xs font-medium text-[#6B7280]">
                      In-Seat Snacks
                    </p>
                    {cartSnacks.map((item) => (
                      <div
                        key={item.snackId}
                        className="flex items-center justify-between gap-3 text-xs sm:text-sm"
                      >
                        <span className="text-[#374151] truncate">
                          {item.quantity} × {item.name}
                        </span>
                        <span className="font-mono text-[#111827] tabular-nums shrink-0">
                          ₹{item.price * item.quantity}
                        </span>
                      </div>
                    ))}
                    {loyaltyDiscountAmount > 0 && claimedLoyaltySnack && (
                      <div className="flex items-center justify-between gap-3 text-xs sm:text-sm font-medium text-[#111827]">
                        <span className="truncate">
                          Loyalty Free Snack ({claimedLoyaltySnack.name})
                        </span>
                        <span className="font-mono tabular-nums shrink-0">
                          −₹{loyaltyDiscountAmount}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <div className="pt-2.5 border-t border-[#E5E7EB] space-y-1.5 text-xs sm:text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[#4B5563]">
                      Stations &amp; Snacks
                    </span>
                    <span className="font-mono text-[#111827] tabular-nums">
                      ₹{cafePayoutAmount}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[#4B5563]">
                      Wasdo Convenience Fee
                    </span>
                    <span className="font-mono text-[#111827] tabular-nums">
                      ₹{platformFee}
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E5E7EB] flex items-baseline justify-between">
                  <span className="font-semibold text-[#111827]">
                    Total Payable to {cafe.name}
                  </span>
                  <span className="font-mono text-xl font-bold text-[#111827] tabular-nums">
                    ₹{totalAmount}
                  </span>
                </div>
              </div>

              {formError && (
                <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                  {formError}
                </p>
              )}

              <div className="space-y-2.5">
                {canPayOnline && (
                  <button
                    type="button"
                    disabled={confirmingOffline}
                    onClick={() => void handleCheckout('direct_upi')}
                    className="w-full h-12 rounded-xl bg-[#111827] text-white text-sm font-semibold hover:bg-[#1F2937] active:scale-[0.99] transition-all cursor-pointer tabular-nums disabled:opacity-60"
                  >
                    Proceed to Pay · ₹{totalAmount.toFixed(2)}
                  </button>
                )}

                <button
                  type="button"
                  disabled={confirmingOffline}
                  onClick={() => void handleCheckout('pay_at_cafe')}
                  className={
                    canPayOnline
                      ? 'w-full h-12 rounded-xl border border-[#111827] bg-white text-[#111827] text-sm font-semibold hover:bg-[#F8F9FA] active:scale-[0.99] transition-all cursor-pointer tabular-nums disabled:opacity-60'
                      : 'w-full h-12 rounded-xl bg-[#111827] text-white text-sm font-semibold hover:bg-[#1F2937] active:scale-[0.99] transition-all cursor-pointer tabular-nums disabled:opacity-60'
                  }
                >
                  {confirmingOffline
                    ? 'Confirming Reservation...'
                    : `Pay at Cafe · ₹${totalAmount}`}
                </button>
              </div>

              <p className="text-[11px] text-[#6B7280] text-center tabular-nums leading-relaxed">
                Locked fixed-amount UPI payment directly to {cafe.name} (includes
                ₹{platformFee} Wasdo convenience fee). Check in within 15 mins of
                slot start or your booking auto-cancels.
              </p>
            </div>
          </aside>
        </div>
      )}

      {/* Sticky Bottom Action Bar during Seat Selection */}
      {step === 'seats' && selectedSeatCodes.length > 0 && (
        <div className="fixed bottom-15 md:bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E5E7EB]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="font-mono text-xs sm:text-sm font-semibold text-[#111827] truncate tabular-nums">
                {selectedStations
                  .map((s) =>
                    s.type === 'console'
                      ? `${s.code} (${getStationPlayerCount(s)}P)`
                      : s.code
                  )
                  .join(', ')}
              </p>
              <p className="text-xs text-[#6B7280] tabular-nums">
                {selectedSeatCodes.length}{' '}
                {selectedSeatCodes.length === 1 ? 'station' : 'stations'}
                {selectedConsoleStations.length > 0
                  ? ` · ${totalSquadPlayers} ${totalSquadPlayers === 1 ? 'player' : 'players'}`
                  : ''}{' '}
                · {durationHours} {durationHours === 1 ? 'hr' : 'hrs'} ·{' '}
                <span className="font-mono font-semibold text-[#111827]">
                  ₹{stationSubtotal}
                </span>
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setStep('snacks');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="min-h-[44px] px-4 sm:px-5 py-2.5 rounded-xl bg-[#111827] text-white text-xs sm:text-sm font-semibold hover:bg-[#1F2937] active:scale-[0.98] transition-all inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
            >
              <span>Snacks &amp; Pay · ₹{stationSubtotal}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
