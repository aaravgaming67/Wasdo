import { useEffect, useMemo, useState } from 'react';
import { Gamepad2, Gauge, Glasses, Monitor } from 'lucide-react';
import type { Booking, BookingStatus, Cafe } from '../types/wasdo';
import { buildCafeFloorPlan } from '../lib/stations';

interface AdminSeatMapViewProps {
  cafe: Cafe;
  cafeBookings: Booking[];
  onUpdateBookingStatus: (bookingId: string, status: BookingStatus) => Promise<void>;
  onToggleCafeBalanceSettled: (bookingId: string, settled: boolean) => Promise<void>;
  onEditConsoleRates?: () => void;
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

const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  confirmed: 'Confirmed',
  'checked-in': 'Checked In',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

function getUpcomingDays(count = 7) {
  const days: {
    iso: string;
    dayShort: string;
    dateNum: string;
    monthShort: string;
  }[] = [];
  const base = new Date();
  for (let i = 0; i < count; i++) {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(d.getDate()).padStart(2, '0')}`;
    const dayShort =
      i === 0 ? 'Today' : d.toLocaleDateString('en-IN', { weekday: 'short' });
    const dateNum = String(d.getDate());
    const monthShort = d.toLocaleDateString('en-IN', { month: 'short' });
    days.push({ iso, dayShort, dateNum, monthShort });
  }
  return days;
}

function extractBookingSeats(b: Booking): string[] {
  if (b.selectedSeats && b.selectedSeats.length > 0) return b.selectedSeats;
  if (b.seatAssigned) {
    return b.seatAssigned
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

export function AdminSeatMapView({
  cafe,
  cafeBookings,
  onUpdateBookingStatus,
  onToggleCafeBalanceSettled,
  onEditConsoleRates,
}: AdminSeatMapViewProps) {
  const upcomingDays = useMemo(() => getUpcomingDays(7), []);

  const [selectedDate, setSelectedDate] = useState<string>(upcomingDays[0].iso);
  const [selectedTimeSlot, setSelectedTimeSlot] = useState<string>('06:00 PM');
  const [inspectedSeatCode, setInspectedSeatCode] = useState<string | null>(
    null
  );

  // Reset inspected seat when switching cafe, date, or time slot
  useEffect(() => {
    setInspectedSeatCode(null);
  }, [cafe.id, selectedDate, selectedTimeSlot]);

  const activeBookings = useMemo(
    () => cafeBookings.filter((b) => b.bookingStatus !== 'cancelled'),
    [cafeBookings]
  );

  // Count booked seats per day (for quick glance on date selector)
  const bookedSeatsByDate = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of activeBookings) {
      const seatCount = extractBookingSeats(b).length || b.quantity || 1;
      counts.set(b.date, (counts.get(b.date) || 0) + seatCount);
    }
    return counts;
  }, [activeBookings]);

  // Count booked seats per time slot on selected date
  const bookedSeatsBySlot = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of activeBookings) {
      if (b.date !== selectedDate) continue;
      const seatCount = extractBookingSeats(b).length || b.quantity || 1;
      counts.set(b.timeSlot, (counts.get(b.timeSlot) || 0) + seatCount);
    }
    return counts;
  }, [activeBookings, selectedDate]);

  // Map seat code -> Booking for the selected date & time slot
  const seatBookingMap = useMemo(() => {
    const map = new Map<string, Booking>();
    for (const b of activeBookings) {
      if (b.date === selectedDate && b.timeSlot === selectedTimeSlot) {
        for (const code of extractBookingSeats(b)) {
          map.set(code, b);
        }
      }
    }
    return map;
  }, [activeBookings, selectedDate, selectedTimeSlot]);

  const {
    hasPcs,
    hasRacingSims,
    hasVrRigs,
    pcStations,
    consoleGroups,
    racingSimStations,
    vrRigStations,
    allStations,
  } = useMemo(() => buildCafeFloorPlan(cafe), [cafe]);

  const totalStations = allStations.length;
  const bookedCount = seatBookingMap.size;
  const availableCount = Math.max(0, totalStations - bookedCount);

  const inspectedBooking = inspectedSeatCode
    ? seatBookingMap.get(inspectedSeatCode) || null
    : null;

  const inspectedStationMeta = useMemo(() => {
    if (!inspectedSeatCode) return null;
    return allStations.find((s) => s.code === inspectedSeatCode) || null;
  }, [inspectedSeatCode, allStations]);

  return (
    <section className="space-y-5">
      {/* Date & Time Slot Controls */}
      <div className="p-5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#111827]">
              Live Station Occupancy
            </h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              Pick a date and time slot to inspect PCs, consoles, racing sims,
              and VR rigs. Tap any booked seat to manage check-in or counter
              payment.
            </p>
          </div>
          <p className="text-xs font-mono text-[#111827] tabular-nums shrink-0">
            <strong>{bookedCount}</strong> Booked ·{' '}
            <strong>{availableCount}</strong> Available · {totalStations} Total
          </p>
        </div>

        {/* Date Selector */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {upcomingDays.map((d) => {
            const active = selectedDate === d.iso;
            const dayBooked = bookedSeatsByDate.get(d.iso) || 0;
            return (
              <button
                key={d.iso}
                type="button"
                onClick={() => setSelectedDate(d.iso)}
                className={`min-w-[74px] px-3 py-2 rounded-xl border text-center shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#111827] text-white border-[#111827]'
                    : 'bg-white text-[#111827] border-[#E5E7EB] hover:border-[#111827]'
                }`}
              >
                <p
                  className={`text-[11px] ${
                    active ? 'text-[#D1D5DB]' : 'text-[#6B7280]'
                  }`}
                >
                  {d.dayShort}
                </p>
                <p className="font-mono text-sm font-bold tabular-nums mt-0.5">
                  {d.dateNum} {d.monthShort}
                </p>
                {dayBooked > 0 && (
                  <p
                    className={`text-[10px] font-mono tabular-nums mt-0.5 ${
                      active ? 'text-[#D1D5DB]' : 'text-[#111827]'
                    }`}
                  >
                    {dayBooked} booked
                  </p>
                )}
              </button>
            );
          })}
        </div>

        {/* Time Slot Grid */}
        <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-7 gap-2">
          {TIME_SLOTS.map((slot) => {
            const active = selectedTimeSlot === slot;
            const slotCount = bookedSeatsBySlot.get(slot) || 0;
            return (
              <button
                key={slot}
                type="button"
                onClick={() => setSelectedTimeSlot(slot)}
                className={`min-h-[40px] px-2.5 py-1.5 rounded-xl border text-xs font-mono transition-colors cursor-pointer tabular-nums flex items-center justify-center gap-1 ${
                  active
                    ? 'bg-[#111827] text-white border-[#111827] font-semibold'
                    : slotCount > 0
                      ? 'bg-white text-[#111827] border-[#111827] font-medium'
                      : 'bg-white text-[#374151] border-[#E5E7EB] hover:border-[#111827]'
                }`}
              >
                <span>{slot}</span>
                {slotCount > 0 && (
                  <span
                    className={
                      active ? 'text-[#D1D5DB]' : 'text-[#6B7280]'
                    }
                  >
                    ({slotCount})
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Floor Map Legend & Stations Grid */}
      <div className="p-5 sm:p-6 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-6">
        {/* Clean Legend */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E5E7EB]">
          <p className="text-xs font-mono text-[#374151] tabular-nums">
            Floor Map · {selectedDate} · {selectedTimeSlot}
          </p>
          <div className="flex items-center gap-4 text-xs text-[#4B5563]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded bg-white border border-[#111827]" />
              Available ({availableCount})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded bg-[#111827] border border-[#111827]" />
              Booked ({bookedCount})
            </span>
          </div>
        </div>

        {/* PC Zone */}
        {hasPcs && pcStations.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#111827] inline-flex items-center gap-2">
                <Monitor className="w-4 h-4" />
                <span>PC Zone ({pcStations.length} Rigs)</span>
              </h3>
              <span className="text-xs text-[#6B7280] font-mono tabular-nums">
                {cafe.pcSpecs.gpu} · {cafe.pcSpecs.monitorHz}Hz · ₹
                {cafe.hourlyPcPrice}/hr
              </span>
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2.5">
              {pcStations.map((st) => {
                const booking = seatBookingMap.get(st.code);
                const isBooked = Boolean(booking);
                const isInspected = inspectedSeatCode === st.code;
                const firstName = booking?.gamerName.split(' ')[0] || '';

                return (
                  <button
                    key={st.code}
                    type="button"
                    onClick={() =>
                      setInspectedSeatCode((curr) =>
                        curr === st.code ? null : st.code
                      )
                    }
                    className={`min-h-[60px] px-2 py-2 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center ${
                      isBooked
                        ? isInspected
                          ? 'bg-[#111827] text-white border-[#111827] ring-2 ring-[#111827] ring-offset-2'
                          : 'bg-[#111827] text-white border-[#111827] hover:bg-[#1F2937]'
                        : isInspected
                          ? 'bg-white text-[#111827] border-[#111827] ring-2 ring-[#111827] ring-offset-2'
                          : 'bg-white text-[#111827] border-[#E5E7EB] hover:border-[#111827]'
                    }`}
                  >
                    <span className="font-mono text-xs font-semibold tabular-nums">
                      {st.code}
                    </span>
                    <span
                      className={`text-[10px] mt-0.5 truncate max-w-full ${
                        isBooked ? 'text-[#D1D5DB]' : 'text-[#6B7280]'
                      }`}
                    >
                      {isBooked ? firstName || 'Booked' : 'Free'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Console Pods (only if cafe offers consoles) */}
        {consoleGroups.length > 0 ? (
          <div className={`${hasPcs ? 'pt-5 border-t border-[#E5E7EB]' : ''} space-y-5`}>
            {onEditConsoleRates && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-[#6B7280]">
                  Console Stations &amp; Extra Controller Pricing
                </p>
                <button
                  type="button"
                  onClick={onEditConsoleRates}
                  className="text-xs font-semibold text-[#111827] underline underline-offset-4 hover:text-[#4B5563] cursor-pointer"
                >
                  Edit Console &amp; Extra Player Rates
                </button>
              </div>
            )}
            {consoleGroups.map((group) => (
              <div key={group.console.id} className="space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#111827] inline-flex items-center gap-2">
                    <Gamepad2 className="w-4 h-4" />
                    <span>
                      {group.console.name} ({group.pods.length}{' '}
                      {group.pods.length === 1 ? 'Console' : 'Consoles'})
                    </span>
                  </h3>
                  <span className="text-xs text-[#6B7280] font-mono tabular-nums">
                    ₹{group.console.pricePerHour}/hr
                    {(group.console.extraPlayerPricePerHour ?? 0) > 0
                      ? ` · +₹${group.console.extraPlayerPricePerHour}/extra player (max ${group.console.maxPlayersPerConsole ?? 4}P)`
                      : ` (max ${group.console.maxPlayersPerConsole ?? 4}P)`}
                  </span>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2.5">
                  {group.pods.map((pod) => {
                    const booking = seatBookingMap.get(pod.code);
                    const isBooked = Boolean(booking);
                    const isInspected = inspectedSeatCode === pod.code;
                    const firstName = booking?.gamerName.split(' ')[0] || '';

                    return (
                      <button
                        key={pod.code}
                        type="button"
                        onClick={() =>
                          setInspectedSeatCode((curr) =>
                            curr === pod.code ? null : pod.code
                          )
                        }
                        className={`min-h-[60px] px-2.5 py-2 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center ${
                          isBooked
                            ? isInspected
                              ? 'bg-[#111827] text-white border-[#111827] ring-2 ring-[#111827] ring-offset-2'
                              : 'bg-[#111827] text-white border-[#111827] hover:bg-[#1F2937]'
                            : isInspected
                              ? 'bg-white text-[#111827] border-[#111827] ring-2 ring-[#111827] ring-offset-2'
                              : 'bg-white text-[#111827] border-[#E5E7EB] hover:border-[#111827]'
                        }`}
                      >
                        <span className="font-mono text-xs font-semibold tabular-nums">
                          {pod.code}
                        </span>
                        <span
                          className={`text-[10px] mt-0.5 truncate max-w-full ${
                            isBooked ? 'text-[#D1D5DB]' : 'text-[#6B7280]'
                          }`}
                        >
                          {isBooked ? firstName || 'Booked' : 'Free'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : (
          onEditConsoleRates && (
            <div className={`${hasPcs ? 'pt-4 border-t border-[#E5E7EB]' : ''} flex flex-wrap items-center justify-between gap-2`}>
              <p className="text-xs text-[#6B7280]">
                No console setups configured yet.
              </p>
              <button
                type="button"
                onClick={onEditConsoleRates}
                className="text-xs font-semibold text-[#111827] underline underline-offset-4 hover:text-[#4B5563] cursor-pointer"
              >
                + Add Consoles &amp; Controller Rates
              </button>
            </div>
          )
        )}

        {/* Racing Simulators (independent per bay) */}
        {hasRacingSims && racingSimStations.length > 0 && (
          <div className="pt-5 border-t border-[#E5E7EB] space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#111827] inline-flex items-center gap-2">
                <Gauge className="w-4 h-4" />
                <span>
                  Racing Simulators ({racingSimStations.length}{' '}
                  {racingSimStations.length === 1 ? 'Bay' : 'Bays'})
                </span>
              </h3>
              <span className="text-xs text-[#6B7280]">
                Independent rig specs &amp; hourly rates
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
              {racingSimStations.map((sim) => {
                const booking = seatBookingMap.get(sim.code);
                const isBooked = Boolean(booking);
                const isInspected = inspectedSeatCode === sim.code;
                const firstName = booking?.gamerName.split(' ')[0] || '';

                return (
                  <button
                    key={sim.code}
                    type="button"
                    onClick={() =>
                      setInspectedSeatCode((curr) =>
                        curr === sim.code ? null : sim.code
                      )
                    }
                    className={`min-h-[74px] px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1 ${
                      isBooked
                        ? isInspected
                          ? 'bg-[#111827] text-white border-[#111827] ring-2 ring-[#111827] ring-offset-2'
                          : 'bg-[#111827] text-white border-[#111827] hover:bg-[#1F2937]'
                        : isInspected
                          ? 'bg-white text-[#111827] border-[#111827] ring-2 ring-[#111827] ring-offset-2'
                          : 'bg-white text-[#111827] border-[#E5E7EB] hover:border-[#111827]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 w-full">
                      <span className="font-mono text-xs font-semibold tabular-nums">
                        {sim.code}
                      </span>
                      <span
                        className={`text-[10px] font-mono tabular-nums ${
                          isBooked ? 'text-[#D1D5DB]' : 'text-[#6B7280]'
                        }`}
                      >
                        {isBooked ? firstName || 'Booked' : `Free · ₹${sim.pricePerHour}/hr`}
                      </span>
                    </div>
                    <p className="text-xs font-semibold truncate w-full">
                      {sim.label}
                    </p>
                    <p
                      className={`text-[10px] truncate w-full ${
                        isBooked ? 'text-[#D1D5DB]' : 'text-[#6B7280]'
                      }`}
                    >
                      {sim.specPrimary}
                      {sim.specSecondary ? ` · ${sim.specSecondary}` : ''}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* VR Rigs (independent per rig) */}
        {hasVrRigs && vrRigStations.length > 0 && (
          <div className="pt-5 border-t border-[#E5E7EB] space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#111827] inline-flex items-center gap-2">
                <Glasses className="w-4 h-4" />
                <span>
                  VR Rigs ({vrRigStations.length}{' '}
                  {vrRigStations.length === 1 ? 'Rig' : 'Rigs'})
                </span>
              </h3>
              <span className="text-xs text-[#6B7280]">
                Independent headset, play space &amp; hourly rates
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
              {vrRigStations.map((vr) => {
                const booking = seatBookingMap.get(vr.code);
                const isBooked = Boolean(booking);
                const isInspected = inspectedSeatCode === vr.code;
                const firstName = booking?.gamerName.split(' ')[0] || '';

                return (
                  <button
                    key={vr.code}
                    type="button"
                    onClick={() =>
                      setInspectedSeatCode((curr) =>
                        curr === vr.code ? null : vr.code
                      )
                    }
                    className={`min-h-[74px] px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1 ${
                      isBooked
                        ? isInspected
                          ? 'bg-[#111827] text-white border-[#111827] ring-2 ring-[#111827] ring-offset-2'
                          : 'bg-[#111827] text-white border-[#111827] hover:bg-[#1F2937]'
                        : isInspected
                          ? 'bg-white text-[#111827] border-[#111827] ring-2 ring-[#111827] ring-offset-2'
                          : 'bg-white text-[#111827] border-[#E5E7EB] hover:border-[#111827]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 w-full">
                      <span className="font-mono text-xs font-semibold tabular-nums">
                        {vr.code}
                      </span>
                      <span
                        className={`text-[10px] font-mono tabular-nums ${
                          isBooked ? 'text-[#D1D5DB]' : 'text-[#6B7280]'
                        }`}
                      >
                        {isBooked ? firstName || 'Booked' : `Free · ₹${vr.pricePerHour}/hr`}
                      </span>
                    </div>
                    <p className="text-xs font-semibold truncate w-full">
                      {vr.label}
                    </p>
                    <p
                      className={`text-[10px] truncate w-full ${
                        isBooked ? 'text-[#D1D5DB]' : 'text-[#6B7280]'
                      }`}
                    >
                      {vr.specPrimary}
                      {vr.specSecondary ? ` · ${vr.specSecondary}` : ''}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Selected Seat Detail Inspector */}
      {inspectedSeatCode && (
        <div className="p-5 bg-white border border-[#111827] rounded-2xl">
          {inspectedBooking ? (
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <p className="text-xs text-[#6B7280] tabular-nums">
                  Seat{' '}
                  <span className="font-mono font-semibold text-[#111827]">
                    {inspectedSeatCode}
                  </span>
                  <span aria-hidden="true"> · </span>
                  Pass{' '}
                  <span className="font-mono font-semibold text-[#111827]">
                    {inspectedBooking.passCode}
                  </span>
                  <span aria-hidden="true"> · </span>
                  {BOOKING_STATUS_LABEL[inspectedBooking.bookingStatus]}
                </p>
                <h3 className="text-base font-semibold text-[#111827]">
                  {inspectedBooking.gamerName}{' '}
                  <span className="font-normal text-xs text-[#6B7280] tabular-nums">
                    ({inspectedBooking.gamerPhone})
                  </span>
                </h3>
                <p className="text-xs text-[#374151] font-mono tabular-nums">
                  {inspectedBooking.stationLabel} · Seats: {inspectedBooking.seatAssigned} ·{' '}
                  {inspectedBooking.timeSlot} ({inspectedBooking.durationHours}h)
                </p>
                {inspectedBooking.snacks.length > 0 && (
                  <p className="text-xs text-[#6B7280]">
                    Snacks:{' '}
                    {inspectedBooking.snacks
                      .map((s) => `${s.quantity}× ${s.name}`)
                      .join(', ')}
                    {inspectedBooking.loyaltyRewardSnackName
                      ? ` · 1 Free (${inspectedBooking.loyaltyRewardSnackName} · Loyalty)`
                      : ''}
                  </p>
                )}
                {inspectedBooking.paymentMode === 'pay_at_cafe' &&
                  (inspectedBooking.balanceDueAtCafe ?? 0) > 0 && (
                    <p className="text-xs font-mono text-[#111827] tabular-nums pt-0.5">
                      Pay at Cafe ·{' '}
                      {inspectedBooking.cafeBalanceSettled
                        ? `₹${inspectedBooking.balanceDueAtCafe} Collected at Counter`
                        : `₹${inspectedBooking.balanceDueAtCafe} Due at Counter`}
                    </p>
                  )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0 pt-3 lg:pt-0 border-t lg:border-t-0 border-[#E5E7EB]">
                {inspectedBooking.paymentMode === 'pay_at_cafe' &&
                  (inspectedBooking.balanceDueAtCafe ?? 0) > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        onToggleCafeBalanceSettled(
                          inspectedBooking.id,
                          !inspectedBooking.cafeBalanceSettled
                        )
                      }
                      className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer tabular-nums ${
                        inspectedBooking.cafeBalanceSettled
                          ? 'bg-white text-[#111827] border-[#111827]'
                          : 'bg-[#111827] text-white border-[#111827] hover:bg-[#1F2937]'
                      }`}
                    >
                      {inspectedBooking.cafeBalanceSettled
                        ? 'Counter Paid ✓'
                        : `Mark ₹${inspectedBooking.balanceDueAtCafe} Paid`}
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
                  const active = inspectedBooking.bookingStatus === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() =>
                        onUpdateBookingStatus(inspectedBooking.id, st.id)
                      }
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
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-[#111827] font-mono">
                  {inspectedSeatCode} — Available
                </p>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  {inspectedStationMeta?.label || 'Station'}
                  {inspectedStationMeta?.specPrimary
                    ? ` · ${inspectedStationMeta.specPrimary}`
                    : ''}
                  {inspectedStationMeta?.specSecondary
                    ? ` · ${inspectedStationMeta.specSecondary}`
                    : ''}{' '}
                  · Open for {selectedDate} at {selectedTimeSlot}
                </p>
              </div>
              {inspectedStationMeta && (
                <p className="font-mono text-sm font-semibold text-[#111827] tabular-nums">
                  ₹{inspectedStationMeta.pricePerHour}/hr
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
