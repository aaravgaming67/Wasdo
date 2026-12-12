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
  return Boolean(booking.platformFeeUtr) || booking.paymentMethod === 'razorpay';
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
