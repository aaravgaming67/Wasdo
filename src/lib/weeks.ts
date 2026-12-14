import type { Booking, Cafe } from '../types/wasdo';
import {
  WASDO_BOOKING_FEE_INR,
  WASDO_CAFE_FREE_TRIAL_DAYS,
  WASDO_CAFE_HOURLY_FEE_INR,
} from './payments';

export function toLocalIsoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(date.getDate()).padStart(2, '0')}`;
}

export function getMondayKeyFromDate(date: Date): string {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = copy.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diffToMonday);
  return toLocalIsoDate(copy);
}

export function getBookingWeekKey(booking: Booking): string {
  const created = booking.createdAt ? new Date(booking.createdAt) : null;
  if (created && !Number.isNaN(created.getTime())) {
    return getMondayKeyFromDate(created);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(booking.date)) {
    const [y, m, d] = booking.date.split('-').map(Number);
    return getMondayKeyFromDate(new Date(y, m - 1, d));
  }
  return getMondayKeyFromDate(new Date());
}

export function formatWeekRange(weekStartIso: string): string {
  const [y, m, d] = weekStartIso.split('-').map(Number);
  const start = new Date(y, m - 1, d);
  const end = new Date(y, m - 1, d + 6);
  const startStr = start.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
  });
  const endStr = end.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  return `${startStr} – ${endStr}`;
}

/** True only for legacy bookings where the gamer paid ₹5 directly to Wasdo during checkout */
export function wasFeePaidDirectlyOnlineByGamer(booking: Booking): boolean {
  return Boolean(booking.platformFeeUtr);
}

export interface CafeRatingSummary {
  average: number;
  count: number;
}

export function computeCafeRatingSummary(
  reviews: Array<{ cafeId: string; rating: number }>,
  cafeId: string
): CafeRatingSummary {
  let total = 0;
  let count = 0;
  for (const r of reviews) {
    if (r.cafeId === cafeId && r.rating >= 1 && r.rating <= 5) {
      total += r.rating;
      count += 1;
    }
  }
  if (count === 0) return { average: 0, count: 0 };
  return {
    average: Math.round((total / count) * 10) / 10,
    count,
  };
}

/** Resolves total customers in a booking (stored customerCount, or inferred for legacy bookings) */
export function getBookingCustomerCount(booking: Booking): number {
  if (
    typeof booking.customerCount === 'number' &&
    Number.isFinite(booking.customerCount) &&
    booking.customerCount >= 1
  ) {
    return Math.min(100, Math.round(booking.customerCount));
  }
  const stationCount = Math.max(
    1,
    booking.quantity || booking.selectedSeats?.length || 1
  );
  if (
    (booking.stationType === 'console' || booking.stationType === 'mixed') &&
    booking.stationLabel
  ) {
    const perConsoleMatches = Array.from(
      booking.stationLabel.matchAll(/\((\d+)P\)/g)
    ).map((m) => Number(m[1]));
    if (perConsoleMatches.length > 0) {
      const summed = perConsoleMatches.reduce((a, b) => a + b, 0);
      return Math.max(stationCount, Math.min(100, summed));
    }
    const singleMatch = booking.stationLabel.match(/\((\d+)\s+players?(?:\/console)?\)/i);
    if (singleMatch) {
      const p = Number(singleMatch[1]);
      if (Number.isFinite(p) && p >= 1) {
        return Math.max(
          stationCount,
          Math.min(100, booking.stationType === 'console' ? p * stationCount : p)
        );
      }
    }
  }
  return Math.min(100, stationCount);
}

/** Resolves number of rigs/stations booked (PCs, Console pods, Racing Sims, VR rigs) */
export function getBookingRigCount(booking: Booking): number {
  return Math.max(
    1,
    Math.min(20, Math.round(booking.quantity || booking.selectedSeats?.length || 1))
  );
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Returns the exact Date when a cafe's 15-day free trial ends (15 days after signup) */
export function getCafeTrialEndDate(
  cafe?: Pick<Cafe, 'createdAt'> | null
): Date | null {
  if (!cafe?.createdAt) return null;
  const createdMs = new Date(cafe.createdAt).getTime();
  if (!Number.isFinite(createdMs)) return null;
  return new Date(createdMs + WASDO_CAFE_FREE_TRIAL_DAYS * DAY_MS);
}

/** True when the cafe (at `atIsoOrMs`, defaulting to now) is still within its 15-day free trial */
export function isCafeInFreeTrial(
  cafe?: Pick<Cafe, 'createdAt'> | null,
  atIsoOrMs: string | number = Date.now()
): boolean {
  const trialEnd = getCafeTrialEndDate(cafe);
  if (!trialEnd) return false;
  const checkMs =
    typeof atIsoOrMs === 'number'
      ? atIsoOrMs
      : new Date(atIsoOrMs).getTime();
  const effectiveMs = Number.isFinite(checkMs) ? checkMs : Date.now();
  return effectiveMs < trialEnd.getTime();
}

/** Whole days left in the cafe's 15-day free trial (0 once expired) */
export function getCafeTrialDaysRemaining(
  cafe?: Pick<Cafe, 'createdAt'> | null,
  nowMs = Date.now()
): number {
  const trialEnd = getCafeTrialEndDate(cafe);
  if (!trialEnd) return 0;
  const diff = trialEnd.getTime() - nowMs;
  if (diff <= 0) return 0;
  return Math.ceil(diff / DAY_MS);
}

/** Cafe platform fee: ₹0 during the cafe's 15-day free trial, then ₹5 per rig/station per hour per booking */
export function getBookingCafeFeeAmount(
  booking: Booking,
  cafe?: Pick<Cafe, 'createdAt'> | null
): number {
  if (
    typeof booking.cafePlatformFee === 'number' &&
    Number.isFinite(booking.cafePlatformFee) &&
    booking.cafePlatformFee >= 0
  ) {
    return Math.round(booking.cafePlatformFee);
  }
  if (cafe && isCafeInFreeTrial(cafe, booking.createdAt || Date.now())) {
    return 0;
  }
  const rigs = getBookingRigCount(booking);
  const hours = Math.max(1, Math.round(booking.durationHours || 1));
  return WASDO_CAFE_HOURLY_FEE_INR * rigs * hours;
}

/** Gamer convenience fee: ₹5 per booking (always charged, even during cafe free trial) */
export function getBookingConvenienceFeeAmount(booking: Booking): number {
  return Math.round(booking.platformFee ?? WASDO_BOOKING_FEE_INR);
}

/** Total Wasdo weekly settlement owed by the cafe for this booking (cafe fee + gamer convenience fee collected) */
export function getBookingFeeAmount(
  booking: Booking,
  cafe?: Pick<Cafe, 'createdAt'> | null
): number {
  const cafeFee = getBookingCafeFeeAmount(booking, cafe);
  const convenienceFee = wasFeePaidDirectlyOnlineByGamer(booking)
    ? 0
    : getBookingConvenienceFeeAmount(booking);
  return cafeFee + convenienceFee;
}

export const NO_SHOW_GRACE_MINUTES = 15;

/** Parses date "YYYY-MM-DD" and timeSlot "06:00 PM" into a local Date */
export function getBookingSlotStartDate(
  dateIso: string,
  timeSlot: string
): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) return null;
  const match = timeSlot
    .trim()
    .match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return null;

  const [y, m, d] = dateIso.split('-').map(Number);
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const period = match[3].toUpperCase();

  if (period === 'PM' && hours !== 12) hours += 12;
  if (period === 'AM' && hours === 12) hours = 0;

  const parsed = new Date(y, m - 1, d, hours, minutes, 0, 0);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Returns the check-in deadline (15 mins after slot start, or 15 mins after creation
 * if booked mid-slot/late so same-moment bookings aren't cancelled immediately).
 */
export function getBookingNoShowDeadline(
  booking: Pick<Booking, 'date' | 'timeSlot' | 'createdAt'>
): Date | null {
  const slotStart = getBookingSlotStartDate(booking.date, booking.timeSlot);
  if (!slotStart) return null;

  const slotStartMs = slotStart.getTime();
  const createdMs = booking.createdAt ? new Date(booking.createdAt).getTime() : NaN;
  const effectiveStartMs =
    Number.isFinite(createdMs) && createdMs > slotStartMs
      ? createdMs
      : slotStartMs;

  return new Date(effectiveStartMs + NO_SHOW_GRACE_MINUTES * 60 * 1000);
}

export function isBookingNoShowExpired(
  booking: Pick<Booking, 'bookingStatus' | 'date' | 'timeSlot' | 'createdAt'>,
  nowMs = Date.now()
): boolean {
  if (booking.bookingStatus !== 'confirmed') return false;
  const deadline = getBookingNoShowDeadline(booking);
  if (!deadline) return false;
  return nowMs >= deadline.getTime();
}

export function formatDeadlineTime(date: Date): string {
  return date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function buildPassCheckInUrl(
  booking: Pick<Booking, 'id' | 'passCode'>
): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://wasdo.vercel.app';
  return `${origin}/?checkin=${encodeURIComponent(
    booking.id
  )}&pass=${encodeURIComponent(booking.passCode)}`;
}

