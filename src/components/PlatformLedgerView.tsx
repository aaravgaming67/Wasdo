import { useMemo, useState } from 'react';
import { Check, Search, Store } from 'lucide-react';
import type {
  Booking,
  BookingStatus,
  Cafe,
  WeeklySettlement,
} from '../types/wasdo';
import {
  WASDO_BOOKING_FEE_INR,
  WASDO_CAFE_FREE_TRIAL_DAYS,
  WASDO_CAFE_HOURLY_FEE_INR,
} from '../lib/payments';
import {
  formatWeekRange,
  getBookingCafeFeeAmount,
  getBookingConvenienceFeeAmount,
  getBookingFeeAmount,
  getBookingRigCount,
  getBookingWeekKey,
  getMondayKeyFromDate,
  isCafeInFreeTrial,
  wasFeePaidDirectlyOnlineByGamer,
} from '../lib/weeks';

interface PlatformLedgerViewProps {
  bookings: Booking[];
  cafes: Cafe[];
  weeklySettlements?: WeeklySettlement[];
  adminEmail: string;
  onVerifyWeeklySettlement?: (params: {
    cafeId: string;
    cafeOwnerId: string;
    cafeName: string;
    weekKey: string;
    ordersCount: number;
    feeAmount: number;
    utr: string;
  }) => Promise<void>;
}

const COLLECTIONS_STORAGE_KEY = 'wasdo_weekly_collections_v1';

const STATUS_LABELS: Record<BookingStatus, string> = {
  confirmed: 'Confirmed',
  'checked-in': 'Checked In',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

function loadWeeklyCollections(): Record<string, string> {
  try {
    const raw = localStorage.getItem(COLLECTIONS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, string>;
    }
    return {};
  } catch {
    return {};
  }
}

export function PlatformLedgerView({
  bookings,
  cafes,
  weeklySettlements = [],
  adminEmail,
  onVerifyWeeklySettlement,
}: PlatformLedgerViewProps) {
  const thisWeekKey = useMemo(() => getMondayKeyFromDate(new Date()), []);
  const lastWeekKey = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return getMondayKeyFromDate(d);
  }, []);

  const [periodMode, setPeriodMode] = useState<'this_week' | 'last_week' | 'all' | string>(
    'this_week'
  );
  const [selectedCafeId, setSelectedCafeId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'active' | 'all'>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [verifyingKey, setVerifyingKey] = useState<string | null>(null);
  const [collectedMap, setCollectedMap] = useState<Record<string, string>>(() =>
    loadWeeklyCollections()
  );

  const cafeLookup = useMemo(() => {
    const map = new Map<string, Cafe>();
    for (const c of cafes) {
      map.set(c.id, c);
    }
    return map;
  }, [cafes]);

  const settlementLookup = useMemo(() => {
    const map = new Map<string, WeeklySettlement>();
    for (const s of weeklySettlements) {
      map.set(`${s.weekKey}::${s.cafeId}`, s);
    }
    return map;
  }, [weeklySettlements]);

  const availableWeekKeys = useMemo(() => {
    const keys = new Set<string>([thisWeekKey, lastWeekKey]);
    for (const b of bookings) {
      keys.add(getBookingWeekKey(b));
    }
    return Array.from(keys).sort((a, b) => b.localeCompare(a));
  }, [bookings, thisWeekKey, lastWeekKey]);

  const olderWeekKeys = useMemo(
    () =>
      availableWeekKeys.filter((k) => k !== thisWeekKey && k !== lastWeekKey),
    [availableWeekKeys, thisWeekKey, lastWeekKey]
  );

  const toggleWeekCafeCollectedLocal = (weekKey: string, cafeId: string) => {
    const key = `${weekKey}::${cafeId}`;
    setCollectedMap((prev) => {
      const next = { ...prev };
      if (next[key]) {
        delete next[key];
      } else {
        next[key] = new Date().toISOString();
      }
      try {
        localStorage.setItem(COLLECTIONS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  };

  // Bookings matching selected time period (week or all)
  const periodBookings = useMemo(() => {
    if (periodMode === 'all') return bookings;
    const targetWeek =
      periodMode === 'this_week'
        ? thisWeekKey
        : periodMode === 'last_week'
          ? lastWeekKey
          : periodMode;
    return bookings.filter((b) => getBookingWeekKey(b) === targetWeek);
  }, [bookings, periodMode, thisWeekKey, lastWeekKey]);

  // Group into (weekKey, cafeId) settlements for clear weekly collection tracking
  const weeklySettlementRows = useMemo(() => {
    interface SettlementRow {
      key: string;
      weekKey: string;
      cafeId: string;
      cafeOwnerId: string;
      cafeName: string;
      cafeLocation: string;
      activeOrders: number;
      cancelledOrders: number;
      cafeVolume: number;
      rigHours: number;
      cafeFeeToCollect: number;
      convenienceFeeToCollect: number;
      weeklyCollectOrders: number;
      weeklyFeeToCollect: number;
      paidOnlineFee: number;
      settlement?: WeeklySettlement;
      isCollected: boolean;
    }

    const map = new Map<string, SettlementRow>();

    for (const b of periodBookings) {
      if (selectedCafeId !== 'all' && b.cafeId !== selectedCafeId) continue;

      const weekKey = getBookingWeekKey(b);
      const rowKey = `${weekKey}::${b.cafeId}`;
      const cafeMeta = cafeLookup.get(b.cafeId);
      const cloudSettlement = settlementLookup.get(rowKey);

      let row = map.get(rowKey);
      if (!row) {
        row = {
          key: rowKey,
          weekKey,
          cafeId: b.cafeId,
          cafeOwnerId: cafeMeta?.ownerId || b.cafeOwnerId || '',
          cafeName: cafeMeta?.name || b.cafeName || 'Gaming Cafe',
          cafeLocation:
            cafeMeta ? `${cafeMeta.area}, ${cafeMeta.city}` : b.cafeLocation,
          activeOrders: 0,
          cancelledOrders: 0,
          cafeVolume: 0,
          rigHours: 0,
          cafeFeeToCollect: 0,
          convenienceFeeToCollect: 0,
          weeklyCollectOrders: 0,
          weeklyFeeToCollect: 0,
          paidOnlineFee: 0,
          settlement: cloudSettlement,
          isCollected:
            cloudSettlement?.status === 'verified' || Boolean(collectedMap[rowKey]),
        };
        map.set(rowKey, row);
      }

      if (b.bookingStatus === 'cancelled') {
        row.cancelledOrders += 1;
        continue;
      }

      row.activeOrders += 1;
      const cafeShare =
        b.cafePayoutAmount ?? b.stationSubtotal + b.snacksSubtotal;
      row.cafeVolume += cafeShare;

      const rigs = getBookingRigCount(b);
      const hours = Math.max(1, Math.round(b.durationHours || 1));
      const cafeFee = getBookingCafeFeeAmount(b, cafeMeta);
      const convenienceFee = getBookingConvenienceFeeAmount(b);

      row.rigHours += rigs * hours;
      row.weeklyCollectOrders += 1;
      row.cafeFeeToCollect += cafeFee;

      if (wasFeePaidDirectlyOnlineByGamer(b)) {
        row.paidOnlineFee += convenienceFee;
        row.weeklyFeeToCollect += cafeFee;
      } else {
        row.convenienceFeeToCollect += convenienceFee;
        row.weeklyFeeToCollect += cafeFee + convenienceFee;
      }
    }

    return Array.from(map.values())
      .filter((r) => r.activeOrders > 0 || r.cancelledOrders > 0)
      .sort((a, b) => {
        const weekCmp = b.weekKey.localeCompare(a.weekKey);
        if (weekCmp !== 0) return weekCmp;
        return b.weeklyFeeToCollect - a.weeklyFeeToCollect;
      });
  }, [periodBookings, selectedCafeId, cafeLookup, settlementLookup, collectedMap]);

  const summaryStats = useMemo(() => {
    let activeOrders = 0;
    let cancelledOrders = 0;
    let totalCafeVolume = 0;
    let feeDueFromCafes = 0;
    let feeMarkedCollected = 0;
    let feePaidOnline = 0;
    const activeCafeIds = new Set<string>();

    for (const row of weeklySettlementRows) {
      activeOrders += row.activeOrders;
      cancelledOrders += row.cancelledOrders;
      totalCafeVolume += row.cafeVolume;
      feePaidOnline += row.paidOnlineFee;
      if (row.activeOrders > 0) {
        activeCafeIds.add(row.cafeId);
      }
      if (row.isCollected) {
        feeMarkedCollected += row.weeklyFeeToCollect;
      } else {
        feeDueFromCafes += row.weeklyFeeToCollect;
      }
    }

    return {
      activeOrders,
      cancelledOrders,
      totalCafeVolume,
      feeDueFromCafes,
      feeMarkedCollected,
      feePaidOnline,
      activeCafesCount: activeCafeIds.size,
    };
  }, [weeklySettlementRows]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return periodBookings.filter((b) => {
      if (selectedCafeId !== 'all' && b.cafeId !== selectedCafeId) return false;
      if (statusFilter === 'active' && b.bookingStatus === 'cancelled') {
        return false;
      }
      if (!q) return true;
      return (
        b.passCode.toLowerCase().includes(q) ||
        b.cafeName.toLowerCase().includes(q) ||
        b.gamerName.toLowerCase().includes(q) ||
        b.gamerPhone.toLowerCase().includes(q) ||
        b.seatAssigned.toLowerCase().includes(q)
      );
    });
  }, [periodBookings, selectedCafeId, statusFilter, searchQuery]);

  const cafeOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of cafes) {
      map.set(c.id, c.name);
    }
    for (const b of bookings) {
      if (!map.has(b.cafeId)) {
        map.set(b.cafeId, b.cafeName);
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [cafes, bookings]);

  const activePeriodLabel =
    periodMode === 'all'
      ? 'All Weeks'
      : formatWeekRange(
          periodMode === 'this_week'
            ? thisWeekKey
            : periodMode === 'last_week'
              ? lastWeekKey
              : periodMode
        );

  const handleMarkVerified = async (row: (typeof weeklySettlementRows)[number]) => {
    if (onVerifyWeeklySettlement && row.cafeOwnerId && row.weeklyCollectOrders > 0) {
      setVerifyingKey(row.key);
      try {
        await onVerifyWeeklySettlement({
          cafeId: row.cafeId,
          cafeOwnerId: row.cafeOwnerId,
          cafeName: row.cafeName,
          weekKey: row.weekKey,
          ordersCount: row.weeklyCollectOrders,
          feeAmount: row.weeklyFeeToCollect,
          utr: row.settlement?.utr || 'ADMIN_VERIFIED',
        });
      } catch {
        toggleWeekCafeCollectedLocal(row.weekKey, row.cafeId);
      } finally {
        setVerifyingKey(null);
      }
    } else {
      toggleWeekCafeCollectedLocal(row.weekKey, row.cafeId);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 sm:pt-10 pb-28 md:pb-16 space-y-6">
      {/* Header */}
      <div className="pb-6 border-b border-[#E5E7EB] flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#6B7280]">
            Wasdo Weekly Settlements · {adminEmail}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-[#111827]">
            Weekly Orders &amp; Collections
          </h1>
          <p className="mt-1 text-sm text-[#4B5563]">
            Track every order across cafes and verify weekly settlements (
            {WASDO_CAFE_FREE_TRIAL_DAYS}-day cafe free trial, then ₹
            {WASDO_CAFE_HOURLY_FEE_INR}/rig/hr cafe fee + ₹
            {WASDO_BOOKING_FEE_INR} gamer convenience fee always).
          </p>
        </div>

        <p className="text-xs font-mono text-[#111827] tabular-nums shrink-0">
          Period: {activePeriodLabel}
        </p>
      </div>

      {/* Period & Cafe Filter Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 bg-[#F8F9FA] border border-[#E5E7EB] rounded-xl">
            {(
              [
                { id: 'this_week', label: 'This Week' },
                { id: 'last_week', label: 'Last Week' },
                { id: 'all', label: 'All Weeks' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriodMode(opt.id)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  periodMode === opt.id
                    ? 'bg-white text-[#111827] border border-[#E5E7EB]'
                    : 'text-[#6B7280] hover:text-[#111827] border border-transparent'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {olderWeekKeys.length > 0 && (
            <select
              aria-label="Select earlier week"
              value={
                periodMode !== 'this_week' &&
                periodMode !== 'last_week' &&
                periodMode !== 'all'
                  ? periodMode
                  : ''
              }
              onChange={(e) => {
                if (e.target.value) setPeriodMode(e.target.value);
              }}
              className="h-[46px] px-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-xl text-xs sm:text-sm text-[#111827] focus:border-[#111827]"
            >
              <option value="">Earlier weeks...</option>
              {olderWeekKeys.map((wk) => (
                <option key={wk} value={wk}>
                  {formatWeekRange(wk)}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Filter by gaming cafe"
            value={selectedCafeId}
            onChange={(e) => setSelectedCafeId(e.target.value)}
            className="h-[44px] px-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-xl text-xs sm:text-sm text-[#111827] focus:border-[#111827]"
          >
            <option value="all">All Cafes ({cafeOptions.length})</option>
            {cafeOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 sm:p-5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl">
          <p className="text-xs text-[#6B7280]">Active Orders</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[#111827] tabular-nums">
            {summaryStats.activeOrders}
          </p>
          {summaryStats.cancelledOrders > 0 && (
            <p className="mt-0.5 text-[11px] font-mono text-[#6B7280] tabular-nums">
              {summaryStats.cancelledOrders} cancelled excluded
            </p>
          )}
        </div>

        <div className="p-4 sm:p-5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl">
          <p className="text-xs text-[#6B7280]">
            Wasdo Platform Fees
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[#111827] tabular-nums">
            ₹
            {(
              summaryStats.feePaidOnline +
              summaryStats.feeDueFromCafes +
              summaryStats.feeMarkedCollected
            ).toLocaleString('en-IN')}
          </p>
          <p className="mt-0.5 text-[11px] font-mono text-[#6B7280] tabular-nums">
            ₹{summaryStats.feeMarkedCollected + summaryStats.feePaidOnline} collected
            {summaryStats.feeDueFromCafes > 0
              ? ` · ₹${summaryStats.feeDueFromCafes} due from cafes`
              : ''}
          </p>
        </div>

        <div className="p-4 sm:p-5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl">
          <p className="text-xs text-[#6B7280]">Cafe Sales Volume</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[#111827] tabular-nums">
            ₹{summaryStats.totalCafeVolume.toLocaleString('en-IN')}
          </p>
          <p className="mt-0.5 text-[11px] text-[#6B7280]">
            Paid directly to cafes
          </p>
        </div>

        <div className="p-4 sm:p-5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl">
          <p className="text-xs text-[#6B7280]">Active Cafes</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[#111827] tabular-nums">
            {summaryStats.activeCafesCount}
          </p>
        </div>
      </div>

      {/* Per-Cafe Weekly Collection Breakdown */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold text-[#111827]">
            Weekly Cafe Settlements
          </h2>
          <span className="text-xs text-[#6B7280]">
            ₹{WASDO_CAFE_HOURLY_FEE_INR}/rig/hr + ₹{WASDO_BOOKING_FEE_INR} gamer convenience fee
          </span>
        </div>

        {weeklySettlementRows.length === 0 ? (
          <div className="p-8 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl text-center">
            <p className="text-sm font-medium text-[#111827]">
              No bookings recorded for {activePeriodLabel}
            </p>
            <p className="mt-1 text-xs text-[#6B7280]">
              New reservations from gamers will appear here immediately with
              weekly collection totals per cafe.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {weeklySettlementRows.map((row) => {
              const cafeMeta = cafeLookup.get(row.cafeId);
              const payoutHint =
                cafeMeta?.payoutDetails?.payoutMethod === 'upi' &&
                cafeMeta.payoutDetails.upiId
                  ? `Cafe UPI: ${cafeMeta.payoutDetails.upiId}`
                  : cafeMeta?.payoutDetails?.accountHolderName
                    ? `Account: ${cafeMeta.payoutDetails.accountHolderName}`
                    : '';

              return (
                <div
                  key={row.key}
                  className="p-5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <p className="text-xs text-[#6B7280] font-mono tabular-nums">
                      Week: {formatWeekRange(row.weekKey)}
                      {row.cafeLocation ? ` · ${row.cafeLocation}` : ''}
                    </p>
                    <h3 className="text-base font-semibold text-[#111827] inline-flex items-center gap-2">
                      <Store className="w-4 h-4 text-[#4B5563] shrink-0" />
                      <span className="truncate">{row.cafeName}</span>
                    </h3>
                    <p className="text-xs sm:text-sm text-[#374151] font-mono tabular-nums">
                      {row.activeOrders}{' '}
                      {row.activeOrders === 1 ? 'order' : 'orders'} · Cafe
                      sales ₹{row.cafeVolume.toLocaleString('en-IN')}
                    </p>
                    {payoutHint && (
                      <p className="text-xs text-[#6B7280] font-mono">
                        {payoutHint}
                      </p>
                    )}
                    {row.settlement && (
                      <p className="text-xs text-[#111827] font-mono tabular-nums">
                        Cafe submitted ₹{row.settlement.feeAmount} · UTR{' '}
                        {row.settlement.utr} ({row.settlement.status})
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-3 lg:pt-0 border-t lg:border-t-0 border-[#E5E7EB] shrink-0">
                    <div className="lg:text-right mr-2">
                      <p className="text-[11px] text-[#6B7280] font-mono tabular-nums">
                        {cafeMeta && isCafeInFreeTrial(cafeMeta) && row.cafeFeeToCollect === 0
                          ? `Free trial (₹0 cafe) + ₹${row.convenienceFeeToCollect} conv.`
                          : `${row.rigHours} rig-h × ₹${WASDO_CAFE_HOURLY_FEE_INR} (₹${row.cafeFeeToCollect}) + ₹${row.convenienceFeeToCollect} conv.`}
                      </p>
                      <p className="font-mono text-lg font-bold text-[#111827] tabular-nums">
                        ₹{row.weeklyFeeToCollect.toLocaleString('en-IN')}
                      </p>
                    </div>

                    {row.weeklyFeeToCollect > 0 && (
                      <button
                        type="button"
                        disabled={verifyingKey === row.key}
                        onClick={() => handleMarkVerified(row)}
                        className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer inline-flex items-center gap-1.5 tabular-nums whitespace-nowrap disabled:opacity-60 ${
                          row.isCollected
                            ? 'bg-white text-[#111827] border-[#111827]'
                            : 'bg-[#111827] text-white border-[#111827] hover:bg-[#1F2937]'
                        }`}
                      >
                        {row.isCollected && <Check className="w-3.5 h-3.5" />}
                        <span>
                          {verifyingKey === row.key
                            ? 'Saving...'
                            : row.isCollected
                              ? `Collected ₹${row.weeklyFeeToCollect}`
                              : row.settlement
                                ? `Verify ₹${row.settlement.feeAmount} UTR`
                                : `Mark ₹${row.weeklyFeeToCollect} Collected`}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* All Orders Audit Trail */}
      <section className="space-y-4 pt-2 border-t border-[#E5E7EB]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#111827]">
              All Orders ({filteredOrders.length})
            </h2>
            <p className="text-xs text-[#6B7280]">
              Every booking across all cafes for transparent weekly
              reconciliation
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search pass, cafe, gamer..."
                className="h-[40px] pl-9 pr-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-xl text-xs sm:text-sm text-[#111827] focus:border-[#111827] w-52 sm:w-60"
              />
            </div>

            <div className="inline-flex items-center p-1 bg-[#F8F9FA] border border-[#E5E7EB] rounded-xl">
              <button
                type="button"
                onClick={() => setStatusFilter('active')}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                  statusFilter === 'active'
                    ? 'bg-white text-[#111827] border border-[#E5E7EB]'
                    : 'text-[#6B7280] hover:text-[#111827] border border-transparent'
                }`}
              >
                Active
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                  statusFilter === 'all'
                    ? 'bg-white text-[#111827] border border-[#E5E7EB]'
                    : 'text-[#6B7280] hover:text-[#111827] border border-transparent'
                }`}
              >
                All
              </button>
            </div>
          </div>
        </div>

        {filteredOrders.length === 0 ? (
          <div className="p-8 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl text-center text-sm text-[#6B7280]">
            No orders match the current filters.
          </div>
        ) : (
          <div className="bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl divide-y divide-[#E5E7EB]">
            {filteredOrders.map((b) => {
              const cafeShare =
                b.cafePayoutAmount ?? b.stationSubtotal + b.snacksSubtotal;
              const cafeMeta = cafeLookup.get(b.cafeId);
              const cafeFee = getBookingCafeFeeAmount(b, cafeMeta);
              const fee = getBookingFeeAmount(b, cafeMeta);
              const paidOnline = wasFeePaidDirectlyOnlineByGamer(b);
              const weekKey = getBookingWeekKey(b);
              const cloudSettlement = settlementLookup.get(`${weekKey}::${b.cafeId}`);
              const weekCollected =
                cloudSettlement?.status === 'verified' ||
                Boolean(collectedMap[`${weekKey}::${b.cafeId}`]);

              return (
                <div
                  key={b.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <p className="text-xs text-[#6B7280] tabular-nums">
                      <span className="font-mono font-semibold text-[#111827]">
                        {b.passCode}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-medium text-[#111827]">
                        {b.cafeName}
                      </span>
                      <span aria-hidden="true"> · </span>
                      {STATUS_LABELS[b.bookingStatus]}
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono">
                        {new Date(b.createdAt).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                        })}
                      </span>
                    </p>

                    <p className="text-sm font-medium text-[#111827]">
                      {b.gamerName}{' '}
                      <span className="text-xs font-normal text-[#6B7280] tabular-nums">
                        ({b.gamerPhone})
                      </span>
                    </p>

                    <p className="text-xs text-[#4B5563] font-mono tabular-nums">
                      Seat {b.seatAssigned} · {getBookingRigCount(b)}{' '}
                      {getBookingRigCount(b) === 1 ? 'rig' : 'rigs'} ×{' '}
                      {b.durationHours}h · {b.date} at {b.timeSlot}
                      {b.snacks.length > 0
                        ? ` · Snacks: ${b.snacks
                            .map((s) => `${s.quantity}× ${s.name}`)
                            .join(', ')}`
                        : ''}
                    </p>
                  </div>

                  <div className="sm:text-right shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#E5E7EB]">
                    <p className="font-mono text-base font-bold text-[#111827] tabular-nums">
                      ₹{b.totalAmount ?? cafeShare + getBookingConvenienceFeeAmount(b)}{' '}
                      <span className="text-xs font-normal text-[#6B7280]">
                        {b.paymentMode === 'pay_at_cafe' && !b.cafeBalanceSettled
                          ? 'at cafe'
                          : 'to cafe'}
                      </span>
                    </p>
                    <p className="text-xs font-mono text-[#374151] tabular-nums mt-0.5">
                      {b.bookingStatus === 'cancelled'
                        ? 'Cancelled · ₹0 fee'
                        : paidOnline
                          ? `₹${fee} cafe fee (${b.platformFeeUtr} conv. paid)`
                          : weekCollected
                            ? `₹${fee} fee collected`
                            : cloudSettlement
                              ? `₹${fee} UTR submitted`
                              : `₹${fee} Wasdo fee (${cafeFee === 0 ? 'Free trial ₹0 cafe' : `₹${cafeFee} cafe`} + ₹${getBookingConvenienceFeeAmount(b)} gamer)`}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
