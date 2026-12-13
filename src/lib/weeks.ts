import type { Booking } from '../types/wasdo';
import { WASDO_BOOKING_FEE_INR } from './payments';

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

export function getBookingFeeAmount(booking: Booking): number {
  return booking.platformFee ?? WASDO_BOOKING_FEE_INR;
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

