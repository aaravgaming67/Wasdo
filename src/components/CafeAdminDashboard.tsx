import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Camera,
  Check,
  Copy,
  ExternalLink,
  Gamepad2,
  Image as ImageIcon,
  Lock,
  Plus,
  QrCode,
  Search,
  Smartphone,
  Split,
  Star,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import type {
  Booking,
  BookingPaymentStatus,
  BookingStatus,
  Cafe,
  CafePayoutDetails,
  CafeReview,
  ConsoleOption,
  OwnerSession,
  RacingSimOption,
  SnackCategory,
  SnackItem,
  SnackOrderStatus,
  VrRigOption,
  WeeklySettlement,
} from '../types/wasdo';
import {
  QUICK_RACING_SIM_TEMPLATES,
  QUICK_VR_RIG_TEMPLATES,
  SIM_DISPLAY_MOTION_PRESETS,
  SIM_WHEELBASE_PRESETS,
  VR_HEADSET_PRESETS,
  VR_PLAYSPACE_PRESETS,
} from '../lib/presets';
import { readUploadedImage } from '../lib/imageUpload';
import {
  buildSampleCafeUpiId,
  buildUpiDeepLink,
  isValidUpiVpa,
  WASDO_BOOKING_FEE_INR,
  WASDO_CAFE_FREE_TRIAL_DAYS,
  WASDO_CAFE_HOURLY_FEE_INR,
  WASDO_UPI_ID,
} from '../lib/payments';
import {
  computeCafeRatingSummary,
  formatDeadlineTime,
  formatWeekRange,
  getBookingCafeFeeAmount,
  getBookingConvenienceFeeAmount,
  getBookingFeeAmount,
  getBookingNoShowDeadline,
  getBookingRigCount,
  getBookingWeekKey,
  getCafeTrialDaysRemaining,
  getCafeTrialEndDate,
  getMondayKeyFromDate,
  isCafeInFreeTrial,
  NO_SHOW_GRACE_MINUTES,
  wasFeePaidDirectlyOnlineByGamer,
} from '../lib/weeks';
import { AdminSeatMapView } from './AdminSeatMapView';

interface CafeAdminDashboardProps {
  owner: OwnerSession;
  ownerCafes: Cafe[];
  bookings: Booking[];
  reviews?: CafeReview[];
  weeklySettlements?: WeeklySettlement[];
  initialCheckInBookingId?: string | null;
  initialCheckInPassCode?: string | null;
  onClearCheckIn?: () => void;
  onRegisterAnotherCafe: () => void;
  onOpenProfileEditor: () => void;
  onUpdateBookingStatus: (bookingId: string, status: BookingStatus) => Promise<void>;
  onUpdateSnackStatus: (bookingId: string, status: SnackOrderStatus) => Promise<void>;
  onToggleCafeBalanceSettled: (bookingId: string, settled: boolean) => Promise<void>;
  onUpdatePaymentStatus?: (
    bookingId: string,
    status: BookingPaymentStatus
  ) => Promise<void>;
  onUpdateCafe: (cafe: Cafe) => Promise<void>;
  onDeleteCafe: (cafeId: string) => Promise<void>;
  onSubmitWeeklySettlement: (params: {
    cafeId: string;
    cafeOwnerId: string;
    cafeName: string;
    weekKey: string;
    ordersCount: number;
    feeAmount: number;
    utr: string;
  }) => Promise<void>;
  onPreviewCafeInFeed: (cafe: Cafe) => void;
}

type AdminSection = 'seats' | 'bookings' | 'snacks' | 'menu' | 'wasdo_fee' | 'payouts';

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
  reviews = [],
  weeklySettlements = [],
  initialCheckInBookingId = null,
  initialCheckInPassCode = null,
  onClearCheckIn,
  onRegisterAnotherCafe,
  onOpenProfileEditor,
  onUpdateBookingStatus,
  onUpdateSnackStatus,
  onToggleCafeBalanceSettled,
  onUpdatePaymentStatus,
  onUpdateCafe,
  onDeleteCafe,
  onSubmitWeeklySettlement,
  onPreviewCafeInFeed,
}: CafeAdminDashboardProps) {
  const [selectedCafeId, setSelectedCafeId] = useState<string>(
    ownerCafes[0]?.id || ''
  );
  const [activeSection, setActiveSection] = useState<AdminSection>('seats');
  const [passSearchQuery, setPassSearchQuery] = useState<string>('');
  const [focusedCheckInId, setFocusedCheckInId] = useState<string | null>(null);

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

  // Cafe UPI Settings state
  const [payoutHolder, setPayoutHolder] = useState('');
  const [payoutUpi, setPayoutUpi] = useState('');
  const [payoutError, setPayoutError] = useState('');
  const [savingPayout, setSavingPayout] = useState(false);
  const [payoutSaved, setPayoutSaved] = useState(false);

  // Weekly Wasdo ₹5/sale settlement state
  const [weeklyUtrDrafts, setWeeklyUtrDrafts] = useState<Record<string, string>>({});
  const [submittingWeekKey, setSubmittingWeekKey] = useState<string | null>(null);
  const [weeklyFeeError, setWeeklyFeeError] = useState('');
  const [weeklyFeeSuccess, setWeeklyFeeSuccess] = useState('');
  const [copiedWasdoUpi, setCopiedWasdoUpi] = useState(false);
  const [copiedTotalUpiLink, setCopiedTotalUpiLink] = useState(false);
  const [copiedWeekUpiKey, setCopiedWeekUpiKey] = useState<string | null>(null);
  const [totalDueQrUrl, setTotalDueQrUrl] = useState<string>('');
  const [weeklyQrMap, setWeeklyQrMap] = useState<Record<string, string>>({});
  const [desktopUpiHint, setDesktopUpiHint] = useState<string | null>(null);

  // Cafe shutdown / delete confirmation modal
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingCafe, setDeletingCafe] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // Inline Console Pods & Extra Controller Pricing editor
  const [editingConsoles, setEditingConsoles] = useState(false);
  const [consoleDrafts, setConsoleDrafts] = useState<
    Array<{
      id: string;
      name: string;
      pricePerHour: string;
      extraPlayerPricePerHour: string;
      maxPlayersPerConsole: string;
      count: string;
    }>
  >([]);
  const [savingConsoles, setSavingConsoles] = useState(false);
  const [consoleEditError, setConsoleEditError] = useState('');
  const [consoleEditSaved, setConsoleEditSaved] = useState(false);

  // Inline Independent Racing Sims & VR Rigs editors
  const [editingSims, setEditingSims] = useState(false);
  const [simDrafts, setSimDrafts] = useState<
    Array<{
      id: string;
      name: string;
      wheelbaseSpec: string;
      motionAndDisplay: string;
      pricePerHour: string;
      count: string;
    }>
  >([]);
  const [savingSims, setSavingSims] = useState(false);
  const [simEditError, setSimEditError] = useState('');
  const [simEditSaved, setSimEditSaved] = useState(false);

  const [editingVrRigs, setEditingVrRigs] = useState(false);
  const [vrDrafts, setVrDrafts] = useState<
    Array<{
      id: string;
      name: string;
      headsetSpec: string;
      playSpace: string;
      pricePerHour: string;
      count: string;
    }>
  >([]);
  const [savingVrRigs, setSavingVrRigs] = useState(false);
  const [vrEditError, setVrEditError] = useState('');
  const [vrEditSaved, setVrEditSaved] = useState(false);

  const activeCafe = useMemo(
    () => ownerCafes.find((c) => c.id === selectedCafeId) || ownerCafes[0],
    [ownerCafes, selectedCafeId]
  );

  const ratingSummary = useMemo(
    () =>
      activeCafe
        ? computeCafeRatingSummary(reviews, activeCafe.id)
        : { average: 0, count: 0 },
    [reviews, activeCafe]
  );

  // Auto-focus scanned QR pass when opened from ?checkin=...&pass=...
  useEffect(() => {
    if (!initialCheckInBookingId && !initialCheckInPassCode) return;
    const matched = bookings.find(
      (b) =>
        (initialCheckInBookingId && b.id === initialCheckInBookingId) ||
        (initialCheckInPassCode &&
          b.passCode.toUpperCase() === initialCheckInPassCode.toUpperCase())
    );
    if (matched) {
      if (ownerCafes.some((c) => c.id === matched.cafeId)) {
        setSelectedCafeId(matched.cafeId);
      }
      setFocusedCheckInId(matched.id);
      setPassSearchQuery(matched.passCode);
      setActiveSection('bookings');
    } else if (initialCheckInPassCode) {
      setPassSearchQuery(initialCheckInPassCode);
    }
  }, [initialCheckInBookingId, initialCheckInPassCode, bookings, ownerCafes]);

  // Sync price drafts & UPI settings when cafe changes
  useEffect(() => {
    if (!activeCafe) return;
    const next: Record<string, string> = {};
    for (const s of activeCafe.snacks) {
      next[s.id] = String(s.price);
    }
    setPriceDrafts(next);

    const p = activeCafe.payoutDetails;
    setPayoutHolder(p?.accountHolderName || activeCafe.name || owner.name || '');
    setPayoutUpi(p?.upiId || buildSampleCafeUpiId(activeCafe.name));
    setPayoutError('');
    setPayoutSaved(false);
    setEditingConsoles(false);
    setConsoleEditError('');
    setConsoleEditSaved(false);
    setConsoleDrafts(
      (activeCafe.consoles || []).map((c) => ({
        id: c.id,
        name: c.name,
        pricePerHour: String(c.pricePerHour),
        extraPlayerPricePerHour: String(c.extraPlayerPricePerHour ?? 0),
        maxPlayersPerConsole: String(c.maxPlayersPerConsole ?? 4),
        count: String(c.count),
      }))
    );
    setEditingSims(false);
    setSimEditError('');
    setSimEditSaved(false);
    setSimDrafts(
      (activeCafe.racingSims || []).map((s) => ({
        id: s.id,
        name: s.name,
        wheelbaseSpec: s.wheelbaseSpec,
        motionAndDisplay: s.motionAndDisplay,
        pricePerHour: String(s.pricePerHour),
        count: String(s.count),
      }))
    );
    setEditingVrRigs(false);
    setVrEditError('');
    setVrEditSaved(false);
    setVrDrafts(
      (activeCafe.vrRigs || []).map((v) => ({
        id: v.id,
        name: v.name,
        headsetSpec: v.headsetSpec,
        playSpace: v.playSpace,
        pricePerHour: String(v.pricePerHour),
        count: String(v.count),
      }))
    );
  }, [
    activeCafe?.id,
    activeCafe?.name,
    activeCafe?.snacks,
    activeCafe?.consoles,
    activeCafe?.racingSims,
    activeCafe?.vrRigs,
    activeCafe?.payoutDetails,
    owner.name,
  ]);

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
      const grossForCafe = wasFeePaidDirectlyOnlineByGamer(b)
        ? cafeShare
        : b.totalAmount ?? cafeShare + getBookingFeeAmount(b, activeCafe);
      if (b.paymentMode === 'pay_at_cafe' && !b.cafeBalanceSettled) {
        pending += b.balanceDueAtCafe ?? grossForCafe;
      } else {
        collected += grossForCafe;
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

  const thisWeekKey = useMemo(() => getMondayKeyFromDate(new Date()), []);

  const weeklyFeeRows = useMemo(() => {
    if (!activeCafe) return [];
    const byWeek = new Map<
      string,
      {
        weekKey: string;
        activeSales: number;
        onlineSalesCount: number;
        payAtCafeSalesCount: number;
        weeklyFeeOrders: number;
        rigHoursCount: number;
        cafeFeeInr: number;
        convenienceFeeInr: number;
        totalFeeInr: number;
        cafeSalesInr: number;
        grossCollectedInr: number;
        orders: Booking[];
      }
    >();

    byWeek.set(thisWeekKey, {
      weekKey: thisWeekKey,
      activeSales: 0,
      onlineSalesCount: 0,
      payAtCafeSalesCount: 0,
      weeklyFeeOrders: 0,
      rigHoursCount: 0,
      cafeFeeInr: 0,
      convenienceFeeInr: 0,
      totalFeeInr: 0,
      cafeSalesInr: 0,
      grossCollectedInr: 0,
      orders: [],
    });

    for (const b of cafeBookings) {
      if (b.bookingStatus === 'cancelled') continue;
      const wk = getBookingWeekKey(b);
      let row = byWeek.get(wk);
      if (!row) {
        row = {
          weekKey: wk,
          activeSales: 0,
          onlineSalesCount: 0,
          payAtCafeSalesCount: 0,
          weeklyFeeOrders: 0,
          rigHoursCount: 0,
          cafeFeeInr: 0,
          convenienceFeeInr: 0,
          totalFeeInr: 0,
          cafeSalesInr: 0,
          grossCollectedInr: 0,
          orders: [],
        };
        byWeek.set(wk, row);
      }
      row.activeSales += 1;
      if (b.paymentMode === 'pay_at_cafe') {
        row.payAtCafeSalesCount += 1;
      } else {
        row.onlineSalesCount += 1;
      }
      const cafeShare = b.cafePayoutAmount ?? b.stationSubtotal + b.snacksSubtotal;
      row.cafeSalesInr += cafeShare;
      row.grossCollectedInr += b.totalAmount ?? cafeShare + getBookingConvenienceFeeAmount(b);

      const rigs = getBookingRigCount(b);
      const hours = Math.max(1, Math.round(b.durationHours || 1));
      const cafeFee = getBookingCafeFeeAmount(b, activeCafe);
      const convenienceFee = wasFeePaidDirectlyOnlineByGamer(b)
        ? 0
        : getBookingConvenienceFeeAmount(b);

      row.weeklyFeeOrders += 1;
      row.rigHoursCount += rigs * hours;
      row.cafeFeeInr += cafeFee;
      row.convenienceFeeInr += convenienceFee;
      row.totalFeeInr += cafeFee + convenienceFee;
      row.orders.push(b);
    }

    return Array.from(byWeek.values())
      .filter((r) => r.weekKey === thisWeekKey || r.weeklyFeeOrders > 0)
      .sort((a, b) => b.weekKey.localeCompare(a.weekKey))
      .map((r) => {
        const settlement = weeklySettlements.find(
          (s) => s.cafeId === activeCafe.id && s.weekKey === r.weekKey
        );
        const alreadySettledFee = settlement ? settlement.feeAmount : 0;
        const unpaidFeeInr = Math.max(0, r.totalFeeInr - alreadySettledFee);
        return {
          ...r,
          settlement,
          unpaidFeeInr,
        };
      });
  }, [activeCafe, cafeBookings, thisWeekKey, weeklySettlements]);

  const inFreeTrial = isCafeInFreeTrial(activeCafe);
  const trialDaysLeft = getCafeTrialDaysRemaining(activeCafe);
  const trialEndDate = getCafeTrialEndDate(activeCafe);
  const trialEndLabel = trialEndDate
    ? trialEndDate.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '';

  const totalUnpaidWasdoFee = useMemo(
    () => weeklyFeeRows.reduce((sum, r) => sum + r.unpaidFeeInr, 0),
    [weeklyFeeRows]
  );

  const totalDueUpiLink = useMemo(() => {
    if (!activeCafe || totalUnpaidWasdoFee <= 0) return '';
    const safeCafeRef = activeCafe.id.replace(/[^A-Za-z0-9]/g, '').slice(-8) || 'CAFE';
    const safeWeekRef = thisWeekKey.replace(/-/g, '');
    return buildUpiDeepLink({
      upiTarget: WASDO_UPI_ID,
      payeeName: 'Wasdo',
      amountInr: totalUnpaidWasdoFee,
      transactionRef: `WSD${safeCafeRef}${safeWeekRef}`,
      note: `Wasdo Fee ${activeCafe.name}`.slice(0, 80),
    });
  }, [activeCafe, totalUnpaidWasdoFee, thisWeekKey]);

  useEffect(() => {
    if (activeSection !== 'wasdo_fee' || !totalDueUpiLink) {
      setTotalDueQrUrl('');
      return;
    }
    let active = true;
    QRCode.toDataURL(totalDueUpiLink, {
      width: 176,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#111827', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setTotalDueQrUrl(url);
      })
      .catch(() => {
        if (active) setTotalDueQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [activeSection, totalDueUpiLink]);

  useEffect(() => {
    if (activeSection !== 'wasdo_fee' || !activeCafe) {
      setWeeklyQrMap({});
      return;
    }
    let active = true;
    const safeCafeRef = activeCafe.id.replace(/[^A-Za-z0-9]/g, '').slice(-6) || 'CAFE';
    const unpaidRows = weeklyFeeRows.filter(
      (r) =>
        r.totalFeeInr > 0 &&
        !(r.settlement?.status === 'verified' && r.unpaidFeeInr === 0)
    );
    if (unpaidRows.length === 0) {
      setWeeklyQrMap({});
      return;
    }

    Promise.all(
      unpaidRows.map(async (row) => {
        const payable = row.unpaidFeeInr > 0 ? row.unpaidFeeInr : row.totalFeeInr;
        const link = buildUpiDeepLink({
          upiTarget: WASDO_UPI_ID,
          payeeName: 'Wasdo',
          amountInr: payable,
          transactionRef: `WSD${safeCafeRef}${row.weekKey.replace(/-/g, '')}`,
          note: `Wasdo ${activeCafe.name} ${row.weekKey}`.slice(0, 80),
        });
        const qr = await QRCode.toDataURL(link, {
          width: 128,
          margin: 1,
          errorCorrectionLevel: 'M',
          color: { dark: '#111827', light: '#FFFFFF' },
        });
        return [row.weekKey, qr] as const;
      })
    )
      .then((entries) => {
        if (active) {
          setWeeklyQrMap(Object.fromEntries(entries));
        }
      })
      .catch(() => {
        if (active) setWeeklyQrMap({});
      });

    return () => {
      active = false;
    };
  }, [activeSection, activeCafe, weeklyFeeRows]);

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

  const handleSaveConsoles = async () => {
    setConsoleEditError('');
    for (const c of consoleDrafts) {
      if (!c.name.trim()) {
        setConsoleEditError('Every console must have a name (e.g. PlayStation 5).');
        return;
      }
      const base = Number(c.pricePerHour);
      if (!Number.isFinite(base) || base <= 0) {
        setConsoleEditError(`Enter a valid 1-player hourly rate in ₹ for ${c.name.trim()}.`);
        return;
      }
      const extra = Number(c.extraPlayerPricePerHour || '0');
      if (!Number.isFinite(extra) || extra < 0) {
        setConsoleEditError(`Extra player / controller rate for ${c.name.trim()} must be ₹0 or more.`);
        return;
      }
      const maxP = Number(c.maxPlayersPerConsole || '4');
      if (!Number.isFinite(maxP) || maxP < 1 || maxP > 8) {
        setConsoleEditError(`Max players per console for ${c.name.trim()} must be 1–8.`);
        return;
      }
      const pods = Number(c.count);
      if (!Number.isFinite(pods) || pods < 1) {
        setConsoleEditError(`Enter at least 1 console unit for ${c.name.trim()}.`);
        return;
      }
    }

    const normalized: ConsoleOption[] = consoleDrafts.map((c, idx) => ({
      id: c.id || `con-${Date.now()}-${idx}`,
      name: c.name.trim(),
      pricePerHour: Math.round(Number(c.pricePerHour)),
      extraPlayerPricePerHour: Math.max(
        0,
        Math.round(Number(c.extraPlayerPricePerHour || '0'))
      ),
      maxPlayersPerConsole: Math.max(
        1,
        Math.min(8, Math.round(Number(c.maxPlayersPerConsole || '4')))
      ),
      count: Math.max(1, Math.round(Number(c.count))),
    }));

    setSavingConsoles(true);
    try {
      await onUpdateCafe({
        ...activeCafe,
        hasConsoles: normalized.length > 0,
        consoles: normalized,
      });
      setEditingConsoles(false);
      setConsoleEditSaved(true);
      window.setTimeout(() => setConsoleEditSaved(false), 2500);
    } catch (err: unknown) {
      setConsoleEditError(
        err instanceof Error ? err.message : 'Could not update console pricing.'
      );
    } finally {
      setSavingConsoles(false);
    }
  };

  const handleSaveRacingSims = async () => {
    setSimEditError('');
    for (const s of simDrafts) {
      if (!s.name.trim()) {
        setSimEditError('Every Racing Sim must have an independent rig name.');
        return;
      }
      if (!s.wheelbaseSpec.trim() || !s.motionAndDisplay.trim()) {
        setSimEditError(`Enter wheelbase & motion/display specs for ${s.name.trim()}.`);
        return;
      }
      const rate = Number(s.pricePerHour);
      if (!Number.isFinite(rate) || rate <= 0) {
        setSimEditError(`Enter a valid ₹/hr rate for ${s.name.trim()}.`);
        return;
      }
      const qty = Number(s.count);
      if (!Number.isFinite(qty) || qty < 1) {
        setSimEditError(`Enter at least 1 unit for ${s.name.trim()}.`);
        return;
      }
    }

    const normalized: RacingSimOption[] = simDrafts.map((s, idx) => ({
      id: s.id || `sim-${Date.now()}-${idx}`,
      name: s.name.trim(),
      wheelbaseSpec: s.wheelbaseSpec.trim(),
      motionAndDisplay: s.motionAndDisplay.trim(),
      pricePerHour: Math.round(Number(s.pricePerHour)),
      count: Math.max(1, Math.round(Number(s.count))),
    }));

    const hasOtherZone =
      activeCafe.hasPcs !== false ||
      (activeCafe.hasConsoles && activeCafe.consoles.length > 0) ||
      (Boolean(activeCafe.hasVrRigs) && (activeCafe.vrRigs?.length || 0) > 0);
    if (normalized.length === 0 && !hasOtherZone) {
      setSimEditError('At least one active station zone is required.');
      return;
    }

    setSavingSims(true);
    try {
      await onUpdateCafe({
        ...activeCafe,
        hasRacingSims: normalized.length > 0,
        racingSims: normalized,
      });
      setEditingSims(false);
      setSimEditSaved(true);
      window.setTimeout(() => setSimEditSaved(false), 2500);
    } catch (err: unknown) {
      setSimEditError(
        err instanceof Error ? err.message : 'Could not update Racing Sims.'
      );
    } finally {
      setSavingSims(false);
    }
  };

  const handleSaveVrRigs = async () => {
    setVrEditError('');
    for (const v of vrDrafts) {
      if (!v.name.trim()) {
        setVrEditError('Every VR Rig must have an independent rig name.');
        return;
      }
      if (!v.headsetSpec.trim() || !v.playSpace.trim()) {
        setVrEditError(`Enter headset & play space specs for ${v.name.trim()}.`);
        return;
      }
      const rate = Number(v.pricePerHour);
      if (!Number.isFinite(rate) || rate <= 0) {
        setVrEditError(`Enter a valid ₹/hr rate for ${v.name.trim()}.`);
        return;
      }
      const qty = Number(v.count);
      if (!Number.isFinite(qty) || qty < 1) {
        setVrEditError(`Enter at least 1 unit for ${v.name.trim()}.`);
        return;
      }
    }

    const normalized: VrRigOption[] = vrDrafts.map((v, idx) => ({
      id: v.id || `vr-${Date.now()}-${idx}`,
      name: v.name.trim(),
      headsetSpec: v.headsetSpec.trim(),
      playSpace: v.playSpace.trim(),
      pricePerHour: Math.round(Number(v.pricePerHour)),
      count: Math.max(1, Math.round(Number(v.count))),
    }));

    const hasOtherZone =
      activeCafe.hasPcs !== false ||
      (activeCafe.hasConsoles && activeCafe.consoles.length > 0) ||
      (Boolean(activeCafe.hasRacingSims) && (activeCafe.racingSims?.length || 0) > 0);
    if (normalized.length === 0 && !hasOtherZone) {
      setVrEditError('At least one active station zone is required.');
      return;
    }

    setSavingVrRigs(true);
    try {
      await onUpdateCafe({
        ...activeCafe,
        hasVrRigs: normalized.length > 0,
        vrRigs: normalized,
      });
      setEditingVrRigs(false);
      setVrEditSaved(true);
      window.setTimeout(() => setVrEditSaved(false), 2500);
    } catch (err: unknown) {
      setVrEditError(
        err instanceof Error ? err.message : 'Could not update VR Rigs.'
      );
    } finally {
      setSavingVrRigs(false);
    }
  };

  const handleSavePayoutDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setPayoutError('');
    if (!payoutHolder.trim()) {
      setPayoutError('Enter the Payee Name shown inside UPI apps.');
      return;
    }
    if (!isValidUpiVpa(payoutUpi)) {
      setPayoutError('Enter a valid Cafe UPI ID (VPA), e.g. cafename@okicici or cafename@ybl.');
      return;
    }

    setSavingPayout(true);
    try {
      const nextPayout: CafePayoutDetails = {
        payoutMethod: 'upi',
        accountHolderName: payoutHolder.trim(),
        upiId: payoutUpi.trim(),
      };
      await onUpdateCafe({ ...activeCafe, payoutDetails: nextPayout });
      setPayoutSaved(true);
      window.setTimeout(() => setPayoutSaved(false), 2500);
    } catch (err: unknown) {
      setPayoutError(
        err instanceof Error ? err.message : 'Could not save Cafe UPI settings.'
      );
    } finally {
      setSavingPayout(false);
    }
  };

  const handleSubmitWeekFee = async (
    weekKey: string,
    ordersCount: number,
    feeInr: number
  ) => {
    const utr = (weeklyUtrDrafts[weekKey] || '').trim();
    if (!/^[A-Za-z0-9]{8,24}$/.test(utr)) {
      setWeeklyFeeError(
        `Pay ₹${feeInr}.00 to ${WASDO_UPI_ID}, then enter the 12-digit UTR / Reference ID.`
      );
      return;
    }
    setWeeklyFeeError('');
    setWeeklyFeeSuccess('');
    setSubmittingWeekKey(weekKey);
    try {
      await onSubmitWeeklySettlement({
        cafeId: activeCafe.id,
        cafeOwnerId: activeCafe.ownerId,
        cafeName: activeCafe.name,
        weekKey,
        ordersCount,
        feeAmount: feeInr,
        utr,
      });
      setWeeklyFeeSuccess(
        `Submitted UTR ${utr} for ${formatWeekRange(weekKey)}.`
      );
      setWeeklyUtrDrafts((prev) => ({ ...prev, [weekKey]: '' }));
    } catch (err: unknown) {
      setWeeklyFeeError(
        err instanceof Error ? err.message : 'Could not submit settlement UTR.'
      );
    } finally {
      setSubmittingWeekKey(null);
    }
  };

  const handleConfirmDeleteCafe = async () => {
    setDeleteError('');
    setDeletingCafe(true);
    try {
      await onDeleteCafe(activeCafe.id);
      setConfirmDeleteOpen(false);
    } catch (err: unknown) {
      setDeleteError(
        err instanceof Error ? err.message : 'Could not delete cafe.'
      );
    } finally {
      setDeletingCafe(false);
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
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111827]">
              {activeCafe.name}
            </h1>
            {ratingSummary.count > 0 && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#111827] tabular-nums">
                <Star className="w-3.5 h-3.5 fill-[#111827] text-[#111827]" />
                <span>{ratingSummary.average.toFixed(1)}</span>
                <span className="font-normal text-[#6B7280]">
                  ({ratingSummary.count})
                </span>
              </span>
            )}
          </div>
          <p className="mt-0.5 text-sm text-[#4B5563]">
            {activeCafe.area}, {activeCafe.city}
            {activeCafe.hasPcs !== false
              ? ` · ₹${activeCafe.hourlyPcPrice}/hr PC · ${activeCafe.pcSpecs.pcCount} PCs`
              : ''}
            {activeCafe.hasConsoles && activeCafe.consoles.length > 0
              ? ` · ${activeCafe.consoles.reduce((s, c) => s + c.count, 0)} consoles`
              : ''}
            {activeCafe.hasRacingSims && (activeCafe.racingSims?.length || 0) > 0
              ? ` · ${(activeCafe.racingSims || []).reduce((s, c) => s + c.count, 0)} racing sims`
              : ''}
            {activeCafe.hasVrRigs && (activeCafe.vrRigs?.length || 0) > 0
              ? ` · ${(activeCafe.vrRigs || []).reduce((s, c) => s + c.count, 0)} VR rigs`
              : ''}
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
            onClick={() => {
              const existing = (activeCafe.consoles || []).map((c) => ({
                id: c.id,
                name: c.name,
                pricePerHour: String(c.pricePerHour),
                extraPlayerPricePerHour: String(c.extraPlayerPricePerHour ?? 0),
                maxPlayersPerConsole: String(c.maxPlayersPerConsole ?? 4),
                count: String(c.count),
              }));
              setConsoleDrafts(
                existing.length > 0
                  ? existing
                  : [
                      {
                        id: `con-${Date.now()}`,
                        name: 'PlayStation 5',
                        pricePerHour: '200',
                        extraPlayerPricePerHour: '50',
                        maxPlayersPerConsole: '4',
                        count: '2',
                      },
                    ]
              );
              setConsoleEditError('');
              setEditingConsoles(true);
              setActiveSection('menu');
            }}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E5E7EB] bg-white text-xs font-medium text-[#111827] hover:border-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Gamepad2 className="w-3.5 h-3.5" />
            <span>Rigs &amp; Rates</span>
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

          <button
            type="button"
            onClick={() => {
              setDeleteError('');
              setConfirmDeleteOpen(true);
            }}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E5E7EB] bg-white text-xs font-medium text-[#B91C1C] hover:border-[#B91C1C] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Shut Down Cafe</span>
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
        <div className="p-4 sm:p-5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl flex flex-col justify-between gap-2.5">
          <button
            type="button"
            onClick={() => setActiveSection('wasdo_fee')}
            className="text-left cursor-pointer group"
          >
            <p className="text-xs text-[#6B7280] group-hover:text-[#111827] transition-colors">
              Wasdo Fee Owed ({WASDO_UPI_ID})
            </p>
            <p className="mt-1.5 font-mono text-2xl font-bold text-[#111827] tabular-nums">
              ₹{totalUnpaidWasdoFee.toLocaleString('en-IN')}
            </p>
            <p className="mt-0.5 text-[11px] text-[#6B7280] tabular-nums">
              {inFreeTrial
                ? `${WASDO_CAFE_FREE_TRIAL_DAYS}d Free Trial (${trialDaysLeft}d left · ₹0 cafe fee, ₹${WASDO_BOOKING_FEE_INR} gamer fee)`
                : `₹${WASDO_CAFE_HOURLY_FEE_INR}/rig/hr + ₹${WASDO_BOOKING_FEE_INR} gamer convenience fee`}
            </p>
          </button>

          {totalUnpaidWasdoFee > 0 && totalDueUpiLink ? (
            <div className="pt-2 border-t border-[#E5E7EB] flex flex-wrap items-center gap-1.5">
              <a
                href={totalDueUpiLink}
                target="_top"
                onClick={() => {
                  const isMobile =
                    typeof navigator !== 'undefined' &&
                    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
                  if (!isMobile) {
                    setActiveSection('wasdo_fee');
                    setDesktopUpiHint(
                      `Scan the locked QR below or open the UPI link on a phone to pay exactly ₹${totalUnpaidWasdoFee}.00 (non-editable) to ${WASDO_UPI_ID}.`
                    );
                  }
                }}
                className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#111827] text-white text-[11px] font-semibold hover:bg-[#1F2937] inline-flex items-center gap-1 cursor-pointer tabular-nums"
              >
                <Lock className="w-3 h-3 shrink-0" />
                <span>Pay ₹{totalUnpaidWasdoFee}.00 UPI</span>
              </a>
              <button
                type="button"
                onClick={() => setActiveSection('wasdo_fee')}
                className="min-h-[32px] px-2 py-1 rounded-lg border border-[#E5E7EB] bg-white text-[11px] font-medium text-[#111827] hover:border-[#111827] cursor-pointer"
              >
                QR &amp; UTR
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setActiveSection('wasdo_fee')}
              className="text-left text-[11px] font-medium text-[#111827] underline underline-offset-4 hover:text-[#4B5563] cursor-pointer"
            >
              View weekly ledger →
            </button>
          )}
        </div>
      </div>

      {/* Quick Desk Pass QR / Code Verification Bar */}
      {(() => {
        const trimmedQ = passSearchQuery.trim().toLowerCase();
        const checkInMatch = focusedCheckInId
          ? cafeBookings.find((b) => b.id === focusedCheckInId) || null
          : trimmedQ
            ? cafeBookings.find(
                (b) =>
                  b.passCode.toLowerCase() === trimmedQ ||
                  b.passCode.toLowerCase().includes(trimmedQ) ||
                  b.gamerName.toLowerCase().includes(trimmedQ) ||
                  b.paymentId.toLowerCase() === trimmedQ
              ) || null
            : null;
        const checkInDeadline = checkInMatch
          ? getBookingNoShowDeadline(checkInMatch)
          : null;

        return (
          <div className="space-y-3">
            <div className="p-4 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <QrCode className="w-4 h-4 text-[#111827] shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-[#111827]">
                    Front Desk Pass Scanner &amp; Check-In
                  </p>
                  <p className="text-[11px] text-[#6B7280]">
                    Scan gamer&apos;s QR code or enter pass code (e.g. WSD-4821)
                    to verify seats, snacks &amp; payment
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 sm:w-80">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={passSearchQuery}
                    onChange={(e) => {
                      setPassSearchQuery(e.target.value);
                      if (focusedCheckInId) setFocusedCheckInId(null);
                    }}
                    placeholder="Enter pass code or gamer name..."
                    className="w-full h-10 pl-8 pr-8 bg-white border border-[#E5E7EB] rounded-xl font-mono text-xs text-[#111827] focus:border-[#111827]"
                  />
                  {(passSearchQuery || focusedCheckInId) && (
                    <button
                      type="button"
                      onClick={() => {
                        setPassSearchQuery('');
                        setFocusedCheckInId(null);
                        onClearCheckIn?.();
                      }}
                      aria-label="Clear pass lookup"
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md flex items-center justify-center text-[#6B7280] hover:text-[#111827] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {checkInMatch && (
              <div className="p-5 bg-white border border-[#111827] rounded-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <p className="text-xs text-[#6B7280] tabular-nums">
                    <span className="font-mono font-bold text-[#111827]">
                      {checkInMatch.passCode}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-semibold text-[#111827]">
                      {BOOKING_STATUS_LABEL[checkInMatch.bookingStatus]}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono">{checkInMatch.paymentId}</span>
                  </p>
                  <h3 className="text-base font-semibold text-[#111827]">
                    {checkInMatch.gamerName}{' '}
                    <span className="font-normal text-xs text-[#6B7280] tabular-nums">
                      ({checkInMatch.gamerPhone})
                    </span>
                  </h3>
                  <p className="text-xs text-[#374151] font-mono tabular-nums">
                    Seats: {checkInMatch.seatAssigned} · {checkInMatch.date} at{' '}
                    {checkInMatch.timeSlot} ({checkInMatch.durationHours}h)
                  </p>
                  {checkInMatch.snacks.length > 0 && (
                    <p className="text-xs text-[#6B7280]">
                      Snacks:{' '}
                      {checkInMatch.snacks
                        .map((s) => `${s.quantity}× ${s.name}`)
                        .join(', ')}
                    </p>
                  )}
                  <p className="text-xs font-mono text-[#111827] tabular-nums">
                    {checkInMatch.paymentMode === 'pay_at_cafe'
                      ? checkInMatch.cafeBalanceSettled
                        ? `Pay at Cafe: ₹${checkInMatch.balanceDueAtCafe ?? checkInMatch.totalAmount} Paid at Counter`
                        : `Pay at Cafe: ₹${checkInMatch.balanceDueAtCafe ?? checkInMatch.totalAmount} Due at Counter`
                      : `Direct UPI ₹${checkInMatch.totalAmount} · ${
                          checkInMatch.paymentStatus === 'paid'
                            ? 'Paid (Verified)'
                            : 'Pending Verification'
                        }${
                          checkInMatch.cafePaymentUtr
                            ? ` · UTR ${checkInMatch.cafePaymentUtr}`
                            : ''
                        }`}
                  </p>
                  {checkInMatch.bookingStatus === 'confirmed' && checkInDeadline && (
                    <p className="text-[11px] text-[#6B7280] font-mono tabular-nums">
                      Check-in deadline: {formatDeadlineTime(checkInDeadline)} (
                      {NO_SHOW_GRACE_MINUTES}-min auto-cancel rule)
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {checkInMatch.paymentMode === 'direct_upi' &&
                    onUpdatePaymentStatus &&
                    checkInMatch.paymentStatus !== 'paid' && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdatePaymentStatus(checkInMatch.id, 'paid')
                        }
                        className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#111827] bg-white text-xs font-semibold text-[#111827] hover:bg-[#F8F9FA] cursor-pointer"
                      >
                        Verify UPI Paid
                      </button>
                    )}

                  {checkInMatch.paymentMode === 'pay_at_cafe' &&
                    !checkInMatch.cafeBalanceSettled && (
                      <button
                        type="button"
                        onClick={() =>
                          onToggleCafeBalanceSettled(checkInMatch.id, true)
                        }
                        className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#111827] bg-white text-xs font-semibold text-[#111827] hover:bg-[#F8F9FA] cursor-pointer tabular-nums"
                      >
                        Mark ₹{checkInMatch.balanceDueAtCafe ?? checkInMatch.totalAmount} Paid
                      </button>
                    )}

                  {checkInMatch.bookingStatus === 'confirmed' && (
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          checkInMatch.paymentMode === 'direct_upi' &&
                          onUpdatePaymentStatus &&
                          checkInMatch.paymentStatus !== 'paid'
                        ) {
                          void onUpdatePaymentStatus(checkInMatch.id, 'paid');
                        }
                        void onUpdateBookingStatus(checkInMatch.id, 'checked-in');
                      }}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-[#111827] text-white text-xs font-semibold hover:bg-[#1F2937] cursor-pointer"
                    >
                      Verify &amp; Check In Gamer
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setPassSearchQuery('');
                      setFocusedCheckInId(null);
                      onClearCheckIn?.();
                    }}
                    className="min-h-[40px] px-3 py-2 rounded-xl border border-[#E5E7EB] bg-white text-xs font-medium text-[#6B7280] hover:text-[#111827] cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })()}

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
              {
                id: 'wasdo_fee',
                label:
                  totalUnpaidWasdoFee > 0
                    ? `Sales & Wasdo Fee (₹${totalUnpaidWasdoFee})`
                    : 'Sales & Wasdo Fee',
              },
              { id: 'payouts', label: 'UPI Settings' },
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
          onEditConsoleRates={() => {
            const existing = (activeCafe.consoles || []).map((c) => ({
              id: c.id,
              name: c.name,
              pricePerHour: String(c.pricePerHour),
              extraPlayerPricePerHour: String(c.extraPlayerPricePerHour ?? 0),
              maxPlayersPerConsole: String(c.maxPlayersPerConsole ?? 4),
              count: String(c.count),
            }));
            setConsoleDrafts(
              existing.length > 0
                ? existing
                : [
                    {
                      id: `con-${Date.now()}`,
                      name: 'PlayStation 5',
                      pricePerHour: '200',
                      extraPlayerPricePerHour: '50',
                      maxPlayersPerConsole: '4',
                      count: '2',
                    },
                  ]
            );
            setConsoleEditError('');
            setEditingConsoles(true);
            setActiveSection('menu');
          }}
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
            cafeBookings.map((booking) => {
              const deadline =
                booking.bookingStatus === 'confirmed'
                  ? getBookingNoShowDeadline(booking)
                  : null;
              return (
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

                  {deadline && (
                    <p className="text-[11px] font-mono text-[#6B7280] tabular-nums">
                      Check in by {formatDeadlineTime(deadline)} (auto-cancels
                      after {NO_SHOW_GRACE_MINUTES}m no-show)
                    </p>
                  )}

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

                  {booking.paymentMode !== 'pay_at_cafe' && (
                    <p className="text-xs text-[#374151] font-mono tabular-nums pt-0.5">
                      Direct UPI ·{' '}
                      <span className="font-semibold text-[#111827]">
                        {booking.paymentStatus === 'paid'
                          ? 'Paid (Verified)'
                          : 'Pending Verification'}
                      </span>
                      {booking.cafePaymentUtr
                        ? ` · UTR ${booking.cafePaymentUtr}`
                        : ''}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 lg:justify-end shrink-0 pt-3 lg:pt-0 border-t lg:border-t-0 border-[#E5E7EB]">
                  <div className="lg:text-right mr-2">
                    <span className="font-mono text-base font-bold text-[#111827] tabular-nums">
                      ₹{booking.totalAmount ?? booking.cafePayoutAmount}
                    </span>
                    {booking.bookingStatus !== 'cancelled' && (
                      <p className="text-[11px] font-mono text-[#6B7280] tabular-nums">
                        {booking.paymentMode === 'pay_at_cafe'
                          ? 'Pay at Cafe'
                          : 'Direct UPI'}{' '}
                        · {getBookingRigCount(booking)}{' '}
                        {getBookingRigCount(booking) === 1 ? 'rig' : 'rigs'} ×{' '}
                        {booking.durationHours}h · ₹
                        {getBookingFeeAmount(booking, activeCafe)} Wasdo fee
                        {getBookingCafeFeeAmount(booking, activeCafe) === 0
                          ? ' (Free Trial)'
                          : ''}
                      </p>
                    )}
                  </div>

                  {booking.paymentMode !== 'pay_at_cafe' &&
                    onUpdatePaymentStatus &&
                    booking.bookingStatus !== 'cancelled' && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdatePaymentStatus(
                            booking.id,
                            booking.paymentStatus === 'paid'
                              ? 'pending_verification'
                              : 'paid'
                          )
                        }
                        className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                          booking.paymentStatus === 'paid'
                            ? 'bg-white text-[#111827] border-[#111827]'
                            : 'bg-[#111827] text-white border-[#111827] hover:bg-[#1F2937]'
                        }`}
                      >
                        {booking.paymentStatus === 'paid'
                          ? 'UPI Verified ✓'
                          : 'Verify UPI Paid'}
                      </button>
                    )}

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
            );
            })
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
              {activeCafe.hasPcs !== false ? (
                <>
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
                </>
              ) : (
                <div className="flex justify-between gap-4">
                  <dt className="text-[#6B7280]">Gaming PC Zone</dt>
                  <dd className="text-xs font-medium text-[#6B7280]">
                    Off (Sim / Console / VR venue)
                  </dd>
                </div>
              )}
              <div className="pt-3 border-t border-[#E5E7EB] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#6B7280]">Consoles &amp; Extra Players</dt>
                  <button
                    type="button"
                    onClick={() => {
                      if (!editingConsoles) {
                        setConsoleDrafts(
                          (activeCafe.consoles || []).map((c) => ({
                            id: c.id,
                            name: c.name,
                            pricePerHour: String(c.pricePerHour),
                            extraPlayerPricePerHour: String(c.extraPlayerPricePerHour ?? 0),
                            maxPlayersPerConsole: String(c.maxPlayersPerConsole ?? 4),
                            count: String(c.count),
                          }))
                        );
                      }
                      setConsoleEditError('');
                      setEditingConsoles((prev) => !prev);
                    }}
                    className="text-xs font-medium text-[#111827] underline underline-offset-4 hover:text-[#4B5563] cursor-pointer"
                  >
                    {editingConsoles ? 'Cancel' : 'Edit Consoles'}
                  </button>
                </div>

                {consoleEditSaved && (
                  <p className="text-xs font-medium text-[#111827] inline-flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" />
                    <span>Console pricing saved live.</span>
                  </p>
                )}

                {editingConsoles ? (
                  <div className="space-y-3">
                    {consoleDrafts.map((row) => (
                      <div
                        key={row.id}
                        className="p-3 bg-white border border-[#E5E7EB] rounded-xl space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <input
                            type="text"
                            value={row.name}
                            onChange={(e) =>
                              setConsoleDrafts((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, name: e.target.value } : r
                                )
                              )
                            }
                            placeholder="Console Name"
                            className="flex-1 h-9 px-2.5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg text-xs font-medium text-[#111827]"
                          />
                          {Number(row.count) > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setConsoleDrafts((prev) =>
                                  prev.flatMap((r) => {
                                    if (r.id !== row.id) return [r];
                                    const qty = Math.max(1, Math.min(20, Math.round(Number(r.count) || 1)));
                                    const base = r.name.trim() || 'Console';
                                    return Array.from({ length: qty }, (_, i) => ({
                                      ...r,
                                      id: `${r.id}-u-${i + 1}-${Date.now()}`,
                                      name: `${base} #${i + 1}`,
                                      count: '1',
                                    }));
                                  })
                                )
                              }
                              title="Split into independent consoles"
                              className="h-8 px-2 rounded-lg border border-[#E5E7EB] text-[11px] font-medium text-[#111827] hover:border-[#111827] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Split className="w-3 h-3" />
                              <span>Split</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setConsoleDrafts((prev) =>
                                prev.filter((r) => r.id !== row.id)
                              )
                            }
                            aria-label="Remove console"
                            className="w-8 h-8 rounded-lg border border-[#E5E7EB] flex items-center justify-center text-[#6B7280] hover:text-[#B91C1C] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] text-[#6B7280] mb-0.5">
                              1P Base (₹/hr)
                            </label>
                            <input
                              type="number"
                              min={10}
                              value={row.pricePerHour}
                              onChange={(e) =>
                                setConsoleDrafts((prev) =>
                                  prev.map((r) =>
                                    r.id === row.id
                                      ? { ...r, pricePerHour: e.target.value }
                                      : r
                                  )
                                )
                              }
                              className="w-full h-9 px-2.5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg font-mono text-xs text-[#111827] tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-[#6B7280] mb-0.5">
                              +Extra Player (₹/hr)
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={row.extraPlayerPricePerHour}
                              onChange={(e) =>
                                setConsoleDrafts((prev) =>
                                  prev.map((r) =>
                                    r.id === row.id
                                      ? { ...r, extraPlayerPricePerHour: e.target.value }
                                      : r
                                  )
                                )
                              }
                              className="w-full h-9 px-2.5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg font-mono text-xs text-[#111827] tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-[#6B7280] mb-0.5">
                              Max Players
                            </label>
                            <select
                              value={row.maxPlayersPerConsole}
                              onChange={(e) =>
                                setConsoleDrafts((prev) =>
                                  prev.map((r) =>
                                    r.id === row.id
                                      ? { ...r, maxPlayersPerConsole: e.target.value }
                                      : r
                                  )
                                )
                              }
                              className="w-full h-9 px-2 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg font-mono text-xs text-[#111827] tabular-nums"
                            >
                              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                                <option key={n} value={String(n)}>
                                  Max {n}P
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] text-[#6B7280] mb-0.5">
                              Units
                            </label>
                            <input
                              type="number"
                              min={1}
                              value={row.count}
                              onChange={(e) =>
                                setConsoleDrafts((prev) =>
                                  prev.map((r) =>
                                    r.id === row.id ? { ...r, count: e.target.value } : r
                                  )
                                )
                              }
                              className="w-full h-9 px-2.5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg font-mono text-xs text-[#111827] tabular-nums"
                            />
                          </div>
                        </div>

                        {Number(row.pricePerHour) > 0 && (
                          <p className="text-[11px] font-mono text-[#6B7280] tabular-nums">
                            1P ₹{Math.round(Number(row.pricePerHour) || 0)}/hr
                            {Number(row.maxPlayersPerConsole) >= 2
                              ? ` · 2P ₹${Math.round(Number(row.pricePerHour) || 0) + Math.max(0, Math.round(Number(row.extraPlayerPricePerHour || '0') || 0))}/hr`
                              : ''}
                            {Number(row.maxPlayersPerConsole) > 2
                              ? ` · ${Number(row.maxPlayersPerConsole)}P ₹${Math.round(Number(row.pricePerHour) || 0) + Math.max(0, Math.round(Number(row.extraPlayerPricePerHour || '0') || 0)) * (Number(row.maxPlayersPerConsole) - 1)}/hr`
                              : ''}
                          </p>
                        )}
                      </div>
                    ))}

                    <button
                      type="button"
                      onClick={() =>
                        setConsoleDrafts((prev) => [
                          ...prev,
                          {
                            id: `con-${Date.now()}`,
                            name: 'PlayStation 5',
                            pricePerHour: '200',
                            extraPlayerPricePerHour: '50',
                            maxPlayersPerConsole: '4',
                            count: '1',
                          },
                        ])
                      }
                      className="w-full h-9 rounded-lg border border-[#E5E7EB] bg-white text-xs font-medium text-[#111827] hover:border-[#111827] inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Console</span>
                    </button>

                    {consoleEditError && (
                      <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                        {consoleEditError}
                      </p>
                    )}

                    <button
                      type="button"
                      disabled={savingConsoles}
                      onClick={() => void handleSaveConsoles()}
                      className="w-full h-10 rounded-xl bg-[#111827] text-white text-xs font-semibold hover:bg-[#1F2937] cursor-pointer disabled:opacity-60"
                    >
                      {savingConsoles ? 'Saving Consoles...' : 'Save Console Rates'}
                    </button>
                  </div>
                ) : activeCafe.hasConsoles && activeCafe.consoles.length > 0 ? (
                  <ul className="space-y-2">
                    {activeCafe.consoles.map((c) => (
                      <li
                        key={c.id}
                        className="flex items-start justify-between gap-2 text-xs sm:text-sm"
                      >
                        <div>
                          <span className="font-medium text-[#111827]">
                            {c.name} ({c.count} {c.count === 1 ? 'unit' : 'units'})
                          </span>
                          <p className="text-[11px] font-mono text-[#6B7280] tabular-nums">
                            {(c.extraPlayerPricePerHour ?? 0) > 0
                              ? `+₹${c.extraPlayerPricePerHour}/hr per extra controller · Max ${c.maxPlayersPerConsole ?? 4}P`
                              : `Up to ${c.maxPlayersPerConsole ?? 4} players/console`}
                          </p>
                        </div>
                        <span className="font-mono font-semibold tabular-nums shrink-0">
                          ₹{c.pricePerHour}/hr
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[#6B7280]">No console stations enabled</p>
                )}
              </div>

              {/* Independent Racing Simulators Inline Editor */}
              <div className="pt-3 border-t border-[#E5E7EB] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#6B7280]">Racing Simulators</dt>
                  <button
                    type="button"
                    onClick={() => {
                      if (!editingSims) {
                        setSimDrafts(
                          (activeCafe.racingSims || []).map((s) => ({
                            id: s.id,
                            name: s.name,
                            wheelbaseSpec: s.wheelbaseSpec,
                            motionAndDisplay: s.motionAndDisplay,
                            pricePerHour: String(s.pricePerHour),
                            count: String(s.count),
                          }))
                        );
                      }
                      setSimEditError('');
                      setEditingSims((prev) => !prev);
                    }}
                    className="text-xs font-medium text-[#111827] underline underline-offset-4 hover:text-[#4B5563] cursor-pointer"
                  >
                    {editingSims ? 'Cancel' : 'Edit Sims'}
                  </button>
                </div>

                {simEditSaved && (
                  <p className="text-xs font-medium text-[#111827] inline-flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" />
                    <span>Racing Sims saved live.</span>
                  </p>
                )}

                {editingSims ? (
                  <div className="space-y-3">
                    {simDrafts.map((row) => (
                      <div
                        key={row.id}
                        className="p-3 bg-white border border-[#E5E7EB] rounded-xl space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <input
                            type="text"
                            value={row.name}
                            onChange={(e) =>
                              setSimDrafts((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, name: e.target.value } : r
                                )
                              )
                            }
                            placeholder="Sim Name"
                            className="flex-1 h-9 px-2.5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg text-xs font-medium text-[#111827]"
                          />
                          {Number(row.count) > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setSimDrafts((prev) =>
                                  prev.flatMap((r) => {
                                    if (r.id !== row.id) return [r];
                                    const qty = Math.max(1, Math.min(20, Math.round(Number(r.count) || 1)));
                                    const base = r.name.trim() || 'Racing Sim';
                                    return Array.from({ length: qty }, (_, i) => ({
                                      ...r,
                                      id: `${r.id}-u-${i + 1}-${Date.now()}`,
                                      name: `${base} #${i + 1}`,
                                      count: '1',
                                    }));
                                  })
                                )
                              }
                              title="Split into independent sims"
                              className="h-8 px-2 rounded-lg border border-[#E5E7EB] text-[11px] font-medium text-[#111827] hover:border-[#111827] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Split className="w-3 h-3" />
                              <span>Split</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setSimDrafts((prev) =>
                                prev.filter((r) => r.id !== row.id)
                              )
                            }
                            aria-label="Remove racing sim"
                            className="w-8 h-8 rounded-lg border border-[#E5E7EB] flex items-center justify-center text-[#6B7280] hover:text-[#B91C1C] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] text-[#6B7280] mb-0.5">
                              Rate (₹/hr)
                            </label>
                            <input
                              type="number"
                              min={10}
                              value={row.pricePerHour}
                              onChange={(e) =>
                                setSimDrafts((prev) =>
                                  prev.map((r) =>
                                    r.id === row.id
                                      ? { ...r, pricePerHour: e.target.value }
                                      : r
                                  )
                                )
                              }
                              className="w-full h-9 px-2.5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg font-mono text-xs text-[#111827] tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-[#6B7280] mb-0.5">
                              Units (1 = independent)
                            </label>
                            <input
                              type="number"
                              min={1}
                              value={row.count}
                              onChange={(e) =>
                                setSimDrafts((prev) =>
                                  prev.map((r) =>
                                    r.id === row.id ? { ...r, count: e.target.value } : r
                                  )
                                )
                              }
                              className="w-full h-9 px-2.5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg font-mono text-xs text-[#111827] tabular-nums"
                            />
                          </div>
                        </div>

                        <input
                          type="text"
                          value={row.wheelbaseSpec}
                          onChange={(e) =>
                            setSimDrafts((prev) =>
                              prev.map((r) =>
                                r.id === row.id ? { ...r, wheelbaseSpec: e.target.value } : r
                              )
                            )
                          }
                          placeholder="Wheelbase & Pedals"
                          className="w-full h-8 px-2.5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg text-[11px] text-[#111827]"
                        />
                        <input
                          type="text"
                          value={row.motionAndDisplay}
                          onChange={(e) =>
                            setSimDrafts((prev) =>
                              prev.map((r) =>
                                r.id === row.id
                                  ? { ...r, motionAndDisplay: e.target.value }
                                  : r
                              )
                            )
                          }
                          placeholder="Motion & Display"
                          className="w-full h-8 px-2.5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg text-[11px] text-[#111827]"
                        />
                      </div>
                    ))}

                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_RACING_SIM_TEMPLATES.map((tpl) => (
                        <button
                          key={tpl.name}
                          type="button"
                          onClick={() =>
                            setSimDrafts((prev) => [
                              ...prev,
                              {
                                id: `sim-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                                name: tpl.name,
                                wheelbaseSpec: tpl.wheelbaseSpec,
                                motionAndDisplay: tpl.motionAndDisplay,
                                pricePerHour: tpl.pricePerHour,
                                count: '1',
                              },
                            ])
                          }
                          className="px-2 py-1 rounded-md border border-[#E5E7EB] bg-white text-[11px] font-medium text-[#111827] hover:border-[#111827] cursor-pointer"
                        >
                          + {tpl.name}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setSimDrafts((prev) => [
                          ...prev,
                          {
                            id: `sim-${Date.now()}`,
                            name: `Racing Sim #${prev.length + 1}`,
                            wheelbaseSpec: SIM_WHEELBASE_PRESETS[3],
                            motionAndDisplay: SIM_DISPLAY_MOTION_PRESETS[3],
                            pricePerHour: '300',
                            count: '1',
                          },
                        ])
                      }
                      className="w-full h-9 rounded-lg border border-[#E5E7EB] bg-white text-xs font-medium text-[#111827] hover:border-[#111827] inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Independent Sim</span>
                    </button>

                    {simEditError && (
                      <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                        {simEditError}
                      </p>
                    )}

                    <button
                      type="button"
                      disabled={savingSims}
                      onClick={() => void handleSaveRacingSims()}
                      className="w-full h-10 rounded-xl bg-[#111827] text-white text-xs font-semibold hover:bg-[#1F2937] cursor-pointer disabled:opacity-60"
                    >
                      {savingSims ? 'Saving Racing Sims...' : 'Save Racing Sims'}
                    </button>
                  </div>
                ) : activeCafe.hasRacingSims && (activeCafe.racingSims?.length || 0) > 0 ? (
                  <ul className="space-y-2">
                    {(activeCafe.racingSims || []).map((s) => (
                      <li
                        key={s.id}
                        className="flex items-start justify-between gap-2 text-xs sm:text-sm"
                      >
                        <div className="min-w-0">
                          <span className="font-medium text-[#111827]">
                            {s.name} ({s.count} {s.count === 1 ? 'rig' : 'rigs'})
                          </span>
                          <p className="text-[11px] text-[#6B7280] truncate">
                            {s.wheelbaseSpec} · {s.motionAndDisplay}
                          </p>
                        </div>
                        <span className="font-mono font-semibold tabular-nums shrink-0">
                          ₹{s.pricePerHour}/hr
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[#6B7280]">No racing sims enabled</p>
                )}
              </div>

              {/* Independent VR Rigs Inline Editor */}
              <div className="pt-3 border-t border-[#E5E7EB] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#6B7280]">VR Rigs</dt>
                  <button
                    type="button"
                    onClick={() => {
                      if (!editingVrRigs) {
                        setVrDrafts(
                          (activeCafe.vrRigs || []).map((v) => ({
                            id: v.id,
                            name: v.name,
                            headsetSpec: v.headsetSpec,
                            playSpace: v.playSpace,
                            pricePerHour: String(v.pricePerHour),
                            count: String(v.count),
                          }))
                        );
                      }
                      setVrEditError('');
                      setEditingVrRigs((prev) => !prev);
                    }}
                    className="text-xs font-medium text-[#111827] underline underline-offset-4 hover:text-[#4B5563] cursor-pointer"
                  >
                    {editingVrRigs ? 'Cancel' : 'Edit VR Rigs'}
                  </button>
                </div>

                {vrEditSaved && (
                  <p className="text-xs font-medium text-[#111827] inline-flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" />
                    <span>VR Rigs saved live.</span>
                  </p>
                )}

                {editingVrRigs ? (
                  <div className="space-y-3">
                    {vrDrafts.map((row) => (
                      <div
                        key={row.id}
                        className="p-3 bg-white border border-[#E5E7EB] rounded-xl space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <input
                            type="text"
                            value={row.name}
                            onChange={(e) =>
                              setVrDrafts((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, name: e.target.value } : r
                                )
                              )
                            }
                            placeholder="VR Rig Name"
                            className="flex-1 h-9 px-2.5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg text-xs font-medium text-[#111827]"
                          />
                          {Number(row.count) > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setVrDrafts((prev) =>
                                  prev.flatMap((r) => {
                                    if (r.id !== row.id) return [r];
                                    const qty = Math.max(1, Math.min(20, Math.round(Number(r.count) || 1)));
                                    const base = r.name.trim() || 'VR Rig';
                                    return Array.from({ length: qty }, (_, i) => ({
                                      ...r,
                                      id: `${r.id}-u-${i + 1}-${Date.now()}`,
                                      name: `${base} #${i + 1}`,
                                      count: '1',
                                    }));
                                  })
                                )
                              }
                              title="Split into independent VR rigs"
                              className="h-8 px-2 rounded-lg border border-[#E5E7EB] text-[11px] font-medium text-[#111827] hover:border-[#111827] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Split className="w-3 h-3" />
                              <span>Split</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setVrDrafts((prev) =>
                                prev.filter((r) => r.id !== row.id)
                              )
                            }
                            aria-label="Remove VR rig"
                            className="w-8 h-8 rounded-lg border border-[#E5E7EB] flex items-center justify-center text-[#6B7280] hover:text-[#B91C1C] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] text-[#6B7280] mb-0.5">
                              Rate (₹/hr)
                            </label>
                            <input
                              type="number"
                              min={10}
                              value={row.pricePerHour}
                              onChange={(e) =>
                                setVrDrafts((prev) =>
                                  prev.map((r) =>
                                    r.id === row.id
                                      ? { ...r, pricePerHour: e.target.value }
                                      : r
                                  )
                                )
                              }
                              className="w-full h-9 px-2.5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg font-mono text-xs text-[#111827] tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-[#6B7280] mb-0.5">
                              Units (1 = independent)
                            </label>
                            <input
                              type="number"
                              min={1}
                              value={row.count}
                              onChange={(e) =>
                                setVrDrafts((prev) =>
                                  prev.map((r) =>
                                    r.id === row.id ? { ...r, count: e.target.value } : r
                                  )
                                )
                              }
                              className="w-full h-9 px-2.5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg font-mono text-xs text-[#111827] tabular-nums"
                            />
                          </div>
                        </div>

                        <input
                          type="text"
                          value={row.headsetSpec}
                          onChange={(e) =>
                            setVrDrafts((prev) =>
                              prev.map((r) =>
                                r.id === row.id ? { ...r, headsetSpec: e.target.value } : r
                              )
                            )
                          }
                          placeholder="VR Headset"
                          className="w-full h-8 px-2.5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg text-[11px] text-[#111827]"
                        />
                        <input
                          type="text"
                          value={row.playSpace}
                          onChange={(e) =>
                            setVrDrafts((prev) =>
                              prev.map((r) =>
                                r.id === row.id ? { ...r, playSpace: e.target.value } : r
                              )
                            )
                          }
                          placeholder="Play Space & Tracking"
                          className="w-full h-8 px-2.5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg text-[11px] text-[#111827]"
                        />
                      </div>
                    ))}

                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_VR_RIG_TEMPLATES.map((tpl) => (
                        <button
                          key={tpl.name}
                          type="button"
                          onClick={() =>
                            setVrDrafts((prev) => [
                              ...prev,
                              {
                                id: `vr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                                name: tpl.name,
                                headsetSpec: tpl.headsetSpec,
                                playSpace: tpl.playSpace,
                                pricePerHour: tpl.pricePerHour,
                                count: '1',
                              },
                            ])
                          }
                          className="px-2 py-1 rounded-md border border-[#E5E7EB] bg-white text-[11px] font-medium text-[#111827] hover:border-[#111827] cursor-pointer"
                        >
                          + {tpl.name}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setVrDrafts((prev) => [
                          ...prev,
                          {
                            id: `vr-${Date.now()}`,
                            name: `VR Rig #${prev.length + 1}`,
                            headsetSpec: VR_HEADSET_PRESETS[0],
                            playSpace: VR_PLAYSPACE_PRESETS[0],
                            pricePerHour: '350',
                            count: '1',
                          },
                        ])
                      }
                      className="w-full h-9 rounded-lg border border-[#E5E7EB] bg-white text-xs font-medium text-[#111827] hover:border-[#111827] inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Independent VR Rig</span>
                    </button>

                    {vrEditError && (
                      <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                        {vrEditError}
                      </p>
                    )}

                    <button
                      type="button"
                      disabled={savingVrRigs}
                      onClick={() => void handleSaveVrRigs()}
                      className="w-full h-10 rounded-xl bg-[#111827] text-white text-xs font-semibold hover:bg-[#1F2937] cursor-pointer disabled:opacity-60"
                    >
                      {savingVrRigs ? 'Saving VR Rigs...' : 'Save VR Rigs'}
                    </button>
                  </div>
                ) : activeCafe.hasVrRigs && (activeCafe.vrRigs?.length || 0) > 0 ? (
                  <ul className="space-y-2">
                    {(activeCafe.vrRigs || []).map((v) => (
                      <li
                        key={v.id}
                        className="flex items-start justify-between gap-2 text-xs sm:text-sm"
                      >
                        <div className="min-w-0">
                          <span className="font-medium text-[#111827]">
                            {v.name} ({v.count} {v.count === 1 ? 'rig' : 'rigs'})
                          </span>
                          <p className="text-[11px] text-[#6B7280] truncate">
                            {v.headsetSpec} · {v.playSpace}
                          </p>
                        </div>
                        <span className="font-mono font-semibold tabular-nums shrink-0">
                          ₹{v.pricePerHour}/hr
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[#6B7280]">No VR rigs enabled</p>
                )}
              </div>
            </dl>
          </section>
        </div>
      )}

      {/* SECTION 4: Wasdo Weekly Fee Settlement (₹5/sale at week end) */}
      {activeSection === 'wasdo_fee' && (
        <section className="space-y-4">
          <div className="p-5 sm:p-6 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-[#111827]">
                  Weekly Wasdo Fee Settlement ({inFreeTrial ? `${WASDO_CAFE_FREE_TRIAL_DAYS}-Day Free Trial` : `₹${WASDO_CAFE_HOURLY_FEE_INR}/rig/hr + ₹${WASDO_BOOKING_FEE_INR} gamer convenience fee`})
                </h2>
                <p className="text-xs text-[#6B7280] mt-0.5 max-w-2xl leading-relaxed">
                  {inFreeTrial ? (
                    <>
                      Your cafe is on its{' '}
                      <span className="font-semibold text-[#111827]">
                        {WASDO_CAFE_FREE_TRIAL_DAYS}-day free trial
                      </span>{' '}
                      ({trialDaysLeft}{' '}
                      {trialDaysLeft === 1 ? 'day' : 'days'} left, ends{' '}
                      <span className="font-mono text-[#111827]">
                        {trialEndLabel}
                      </span>
                      ): <span className="font-semibold text-[#111827]">₹0 cafe fee</span>. Gamers still pay the ₹{WASDO_BOOKING_FEE_INR} Wasdo convenience fee at checkout, which you transfer weekly to{' '}
                      <span className="font-mono font-semibold text-[#111827]">
                        {WASDO_UPI_ID}
                      </span>
                      . After your trial ends, the standard ₹{WASDO_CAFE_HOURLY_FEE_INR}/rig/hr cafe fee applies.
                    </>
                  ) : (
                    <>
                      Gamers pay the booking total + ₹{WASDO_BOOKING_FEE_INR} Wasdo convenience fee directly to your cafe. At the end of each week (Sunday night), transfer ₹{WASDO_CAFE_HOURLY_FEE_INR} per rig/station per hour per booking + the ₹{WASDO_BOOKING_FEE_INR} convenience fees collected to{' '}
                      <span className="font-mono font-semibold text-[#111827]">
                        {WASDO_UPI_ID}
                      </span>
                      . Extra players on a console pod do not add extra Wasdo fees.
                    </>
                  )}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(WASDO_UPI_ID);
                      setCopiedWasdoUpi(true);
                      window.setTimeout(() => setCopiedWasdoUpi(false), 1800);
                    } catch {
                      // Clipboard unavailable
                    }
                  }}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E5E7EB] bg-white text-xs font-medium text-[#111827] hover:border-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedWasdoUpi ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Copied {WASDO_UPI_ID}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy {WASDO_UPI_ID}</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {totalUnpaidWasdoFee > 0 && totalDueUpiLink && (
              <div className="p-4 sm:p-5 bg-white border border-[#111827] rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-4">
                  {totalDueQrUrl && (
                    <div className="p-2 bg-white border border-[#E5E7EB] rounded-xl shrink-0">
                      <img
                        src={totalDueQrUrl}
                        alt={`Locked UPI QR for ₹${totalUnpaidWasdoFee}.00 to ${WASDO_UPI_ID}`}
                        className="w-28 h-28 sm:w-32 sm:h-32 block"
                      />
                    </div>
                  )}
                  <div className="space-y-1.5 min-w-0">
                    <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111827]">
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span>Fixed-Amount Wasdo Settlement Link (Amount Locked)</span>
                    </p>
                    <p className="font-mono text-xl sm:text-2xl font-bold text-[#111827] tabular-nums">
                      ₹{totalUnpaidWasdoFee}.00{' '}
                      <span className="text-xs font-normal text-[#6B7280]">
                        → {WASDO_UPI_ID}
                      </span>
                    </p>
                    <p className="text-xs text-[#6B7280] leading-relaxed">
                      Amount is locked to ₹{totalUnpaidWasdoFee}.00 and cannot be edited inside GPay, PhonePe, or Paytm. Scan the QR or open the UPI link on mobile.
                    </p>
                    <p className="text-[11px] font-mono text-[#6B7280] break-all">
                      {totalDueUpiLink}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row md:flex-col gap-2 shrink-0">
                  <a
                    href={totalDueUpiLink}
                    target="_top"
                    onClick={() => {
                      const isMobile =
                        typeof navigator !== 'undefined' &&
                        /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
                      if (!isMobile) {
                        setDesktopUpiHint(
                          `On desktop, scan the locked QR code above from GPay/PhonePe/Paytm on your phone to pay exactly ₹${totalUnpaidWasdoFee}.00 to ${WASDO_UPI_ID}, then enter the UTR below.`
                        );
                      } else {
                        setDesktopUpiHint(null);
                      }
                    }}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[#111827] text-white text-xs font-semibold hover:bg-[#1F2937] inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer tabular-nums"
                  >
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    <span>Pay ₹{totalUnpaidWasdoFee}.00 via UPI</span>
                  </a>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(totalDueUpiLink);
                        setCopiedTotalUpiLink(true);
                        window.setTimeout(() => setCopiedTotalUpiLink(false), 2000);
                      } catch {
                        // Clipboard unavailable
                      }
                    }}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] text-xs font-medium text-[#111827] hover:border-[#111827] inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    {copiedTotalUpiLink ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Copied Locked Link</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Locked UPI Link</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>

          {desktopUpiHint && (
            <p className="text-xs text-[#374151] bg-[#F8F9FA] border border-[#E5E7EB] rounded-xl p-3 leading-relaxed">
              {desktopUpiHint}
            </p>
          )}
          {weeklyFeeError && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C]">
              {weeklyFeeError}
            </p>
          )}
          {weeklyFeeSuccess && (
            <p className="text-xs font-medium text-[#111827]">
              {weeklyFeeSuccess}
            </p>
          )}

          <div className="space-y-3">
            {weeklyFeeRows.map((row) => {
              const payableAmount =
                row.unpaidFeeInr > 0 ? row.unpaidFeeInr : row.totalFeeInr;
              const safeCafeRef =
                activeCafe.id.replace(/[^A-Za-z0-9]/g, '').slice(-6) || 'CAFE';
              const upiLink =
                row.totalFeeInr > 0
                  ? buildUpiDeepLink({
                      upiTarget: WASDO_UPI_ID,
                      payeeName: 'Wasdo',
                      amountInr: payableAmount,
                      transactionRef: `WSD${safeCafeRef}${row.weekKey.replace(/-/g, '')}`,
                      note: `Wasdo ${activeCafe.name} ${row.weekKey}`,
                    })
                  : '';
              const weekQrUrl = weeklyQrMap[row.weekKey] || '';
              const isFullyVerified =
                row.settlement?.status === 'verified' &&
                row.unpaidFeeInr === 0;
              const isSubmittedAndCurrent =
                Boolean(row.settlement) && row.unpaidFeeInr === 0;

              return (
                <div
                  key={row.weekKey}
                  className="p-5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-mono text-[#6B7280] tabular-nums">
                        {formatWeekRange(row.weekKey)}
                        {row.weekKey === thisWeekKey ? ' · Current Week' : ''}
                      </p>
                      <h3 className="text-base font-semibold text-[#111827] mt-0.5 tabular-nums">
                        ₹{row.totalFeeInr}.00 owed to Wasdo ({row.weeklyFeeOrders}{' '}
                        {row.weeklyFeeOrders === 1 ? 'booking' : 'bookings'})
                      </h3>
                      <p className="text-xs text-[#374151] font-mono tabular-nums mt-0.5">
                        Cafe fee: {row.rigHoursCount} rig-hrs × ₹
                        {WASDO_CAFE_HOURLY_FEE_INR} = ₹{row.cafeFeeInr} · Gamer
                        convenience fees: ₹{row.convenienceFeeInr}
                      </p>
                      <p className="text-xs text-[#6B7280] tabular-nums mt-0.5">
                        Total collected by cafe: ₹
                        {row.grossCollectedInr.toLocaleString('en-IN')} (
                        {row.onlineSalesCount} online · {row.payAtCafeSalesCount}{' '}
                        at counter)
                      </p>
                    </div>

                    <div className="sm:text-right">
                      <p className="font-mono text-lg font-bold text-[#111827] tabular-nums">
                        {row.totalFeeInr === 0
                          ? '₹0 due'
                          : isFullyVerified
                            ? `Verified ✓ (₹${row.settlement?.feeAmount})`
                            : isSubmittedAndCurrent
                              ? `Submitted (₹${row.settlement?.feeAmount})`
                              : `Due: ₹${row.unpaidFeeInr}.00`}
                      </p>
                      {row.settlement && (
                        <p className="text-[11px] font-mono text-[#6B7280] mt-0.5">
                          UTR: {row.settlement.utr} ·{' '}
                          {row.settlement.status === 'verified'
                            ? 'Verified by Wasdo'
                            : 'Awaiting Wasdo verification'}
                        </p>
                      )}
                    </div>
                  </div>

                  {row.orders.length > 0 && (
                    <div className="pt-3 border-t border-[#E5E7EB] space-y-1.5">
                      <p className="text-[11px] font-semibold text-[#6B7280] uppercase tracking-wide">
                        Sales Included This Week ({row.orders.length})
                      </p>
                      <div className="bg-white border border-[#E5E7EB] rounded-xl divide-y divide-[#E5E7EB]">
                        {row.orders.map((ord) => {
                          const rigs = getBookingRigCount(ord);
                          const hours = Math.max(1, Math.round(ord.durationHours || 1));
                          const cafeFee = getBookingCafeFeeAmount(ord, activeCafe);
                          const convFee = wasFeePaidDirectlyOnlineByGamer(ord)
                            ? 0
                            : getBookingConvenienceFeeAmount(ord);
                          return (
                            <div
                              key={ord.id}
                              className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                            >
                              <div className="min-w-0 truncate">
                                <span className="font-mono font-semibold text-[#111827]">
                                  {ord.passCode}
                                </span>
                                <span className="text-[#6B7280]"> · </span>
                                <span className="text-[#111827] font-medium">
                                  {ord.gamerName}
                                </span>
                                <span className="text-[#6B7280]">
                                  {' '}
                                  · {rigs} {rigs === 1 ? 'rig' : 'rigs'} × {hours}h ·{' '}
                                  {ord.date} {ord.timeSlot} ·{' '}
                                  {ord.paymentMode === 'pay_at_cafe'
                                    ? 'Pay at Cafe'
                                    : 'Online UPI'}
                                </span>
                              </div>
                              <div className="font-mono text-[#111827] tabular-nums shrink-0">
                                ₹{ord.totalAmount ?? ord.cafePayoutAmount} total ·{' '}
                                <span className="font-semibold">
                                  ₹{cafeFee + convFee} Wasdo fee
                                </span>{' '}
                                <span className="text-[#6B7280]">
                                  ({cafeFee === 0 ? 'Free trial ₹0 cafe' : `₹${cafeFee} cafe`} + ₹{convFee} gamer)
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {row.totalFeeInr > 0 && !isFullyVerified && (
                    <div className="pt-3 border-t border-[#E5E7EB] space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-white border border-[#E5E7EB] rounded-xl">
                        <div className="flex items-center gap-3 min-w-0">
                          {weekQrUrl && (
                            <img
                              src={weekQrUrl}
                              alt={`Locked UPI QR ₹${payableAmount}.00`}
                              className="w-16 h-16 rounded-lg border border-[#E5E7EB] shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#111827] inline-flex items-center gap-1 tabular-nums">
                              <Lock className="w-3 h-3 shrink-0" />
                              <span>
                                Amount Locked: ₹{payableAmount}.00 → {WASDO_UPI_ID}
                              </span>
                            </p>
                            <p className="text-[11px] font-mono text-[#6B7280] truncate mt-0.5">
                              {upiLink}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <a
                            href={upiLink}
                            target="_top"
                            onClick={() => {
                              const isMobile =
                                typeof navigator !== 'undefined' &&
                                /Android|iPhone|iPad|iPod/i.test(
                                  navigator.userAgent
                                );
                              if (!isMobile) {
                                setDesktopUpiHint(
                                  `UPI app links open on Android/iPhone. On a laptop, scan the ₹${payableAmount}.00 locked QR code on this week's row in GPay/PhonePe/Paytm (to ${WASDO_UPI_ID}) and enter the UTR below.`
                                );
                              } else {
                                setDesktopUpiHint(null);
                              }
                            }}
                            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#111827] text-white text-xs font-semibold hover:bg-[#1F2937] inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer tabular-nums"
                          >
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                            <span>Pay ₹{payableAmount}.00 via UPI</span>
                          </a>

                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(upiLink);
                                setCopiedWeekUpiKey(row.weekKey);
                                window.setTimeout(
                                  () => setCopiedWeekUpiKey(null),
                                  1800
                                );
                              } catch {
                                // Clipboard unavailable
                              }
                            }}
                            className="min-h-[40px] px-3 py-2 rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] text-xs font-medium text-[#111827] hover:border-[#111827] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                          >
                            {copiedWeekUpiKey === row.weekKey ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>Copied Link</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy Link</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      <div className="flex-1 flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={weeklyUtrDrafts[row.weekKey] || ''}
                          onChange={(e) => {
                            setWeeklyUtrDrafts((prev) => ({
                              ...prev,
                              [row.weekKey]: e.target.value,
                            }));
                            if (weeklyFeeError) setWeeklyFeeError('');
                          }}
                          placeholder="Enter 12-digit UTR after paying Wasdo"
                          className="flex-1 h-[42px] px-3.5 bg-white border border-[#E5E7EB] rounded-xl font-mono text-xs sm:text-sm text-[#111827] focus:border-[#111827]"
                        />
                        <button
                          type="button"
                          disabled={submittingWeekKey === row.weekKey}
                          onClick={() =>
                            handleSubmitWeekFee(
                              row.weekKey,
                              row.weeklyFeeOrders,
                              row.totalFeeInr
                            )
                          }
                          className="min-h-[42px] px-4 py-2 rounded-xl border border-[#111827] bg-white text-[#111827] text-xs font-semibold hover:bg-[#111827] hover:text-white transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
                        >
                          {submittingWeekKey === row.weekKey
                            ? 'Submitting...'
                            : row.settlement
                              ? 'Update UTR'
                              : 'Submit Weekly UTR'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* SECTION 5: Cafe UPI Settings */}
      {activeSection === 'payouts' && (
        <form
          onSubmit={handleSavePayoutDetails}
          className="max-w-2xl p-5 sm:p-6 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-5"
        >
          <div className="pb-4 border-b border-[#E5E7EB] flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#111827] inline-flex items-center gap-2">
                <Smartphone className="w-4 h-4" />
                <span>Direct Fixed-Amount UPI Settings</span>
              </h2>
              <p className="text-xs text-[#6B7280] mt-1 leading-relaxed">
                Gamers pay the locked booking total + ₹{WASDO_BOOKING_FEE_INR} convenience fee directly
                to this UPI ID via <span className="font-mono">upi://pay</span> deep link or dynamic QR code.
                New cafes get a {WASDO_CAFE_FREE_TRIAL_DAYS}-day free trial (₹0 cafe fee); after that, you settle ₹{WASDO_CAFE_HOURLY_FEE_INR} per rig/station per hour per booking + collected ₹{WASDO_BOOKING_FEE_INR} convenience fees to Wasdo at the end of the week.
              </p>
              {activeCafe.payoutDetails?.upiId && (
                <p className="mt-2 text-xs text-[#111827] font-mono">
                  Active VPA: {activeCafe.payoutDetails.upiId} ({activeCafe.payoutDetails.accountHolderName})
                </p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#374151] mb-1">
              Payee Name (shown in GPay / PhonePe / Paytm) *
            </label>
            <input
              type="text"
              value={payoutHolder}
              onChange={(e) => {
                setPayoutHolder(e.target.value);
                if (payoutError) setPayoutError('');
              }}
              placeholder="e.g. Yuri's Yard Esports"
              className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-xs font-medium text-[#374151]">
                Cafe UPI ID (VPA) *
              </label>
              <button
                type="button"
                onClick={() => {
                  setPayoutUpi(buildSampleCafeUpiId(activeCafe.name));
                  if (payoutError) setPayoutError('');
                }}
                className="text-[11px] font-medium text-[#111827] underline hover:no-underline cursor-pointer"
              >
                Fill sample VPA
              </button>
            </div>
            <input
              type="text"
              value={payoutUpi}
              onChange={(e) => {
                setPayoutUpi(e.target.value);
                if (payoutError) setPayoutError('');
              }}
              placeholder="e.g. cafename@okicici or cafename@ybl"
              className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl font-mono text-sm text-[#111827] focus:border-[#111827]"
            />
          </div>

          {isValidUpiVpa(payoutUpi) && (
            <div className="p-3.5 bg-white border border-[#E5E7EB] rounded-xl space-y-1">
              <p className="text-[11px] font-medium text-[#6B7280]">
                Sample NPCI Locked-Amount Link (₹250.00 preview, omits mam):
              </p>
              <p className="font-mono text-[11px] text-[#111827] break-all">
                {buildUpiDeepLink({
                  upiTarget: payoutUpi,
                  payeeName: payoutHolder || activeCafe.name,
                  amountInr: 250,
                  transactionRef: 'WSDTEST01',
                  note: `${activeCafe.name} Sample Booking`,
                })}
              </p>
            </div>
          )}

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
              {savingPayout ? 'Saving...' : 'Save UPI Settings'}
            </button>
          </div>
        </form>
      )}

      {/* Shut Down / Delete Cafe Confirmation Modal */}
      {confirmDeleteOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-cafe-title"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white border border-[#E5E7EB] rounded-2xl p-6 space-y-4">
            <div>
              <h2
                id="delete-cafe-title"
                className="text-lg font-bold text-[#111827]"
              >
                Shut down &amp; delete {activeCafe.name}?
              </h2>
              <p className="mt-1.5 text-sm text-[#4B5563] leading-relaxed">
                This permanently removes {activeCafe.name} from the Wasdo cafe
                directory so gamers can no longer book stations here.
              </p>
            </div>

            {deleteError && (
              <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                {deleteError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={deletingCafe}
                onClick={() => setConfirmDeleteOpen(false)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-[#E5E7EB] bg-white text-sm font-medium text-[#111827] hover:border-[#111827] cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingCafe}
                onClick={handleConfirmDeleteCafe}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#B91C1C] text-white text-sm font-semibold hover:bg-[#991B1B] cursor-pointer disabled:opacity-60"
              >
                {deletingCafe ? 'Deleting...' : 'Yes, Delete Cafe'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
