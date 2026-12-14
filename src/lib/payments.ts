/** ₹5 convenience fee charged to gamers per booking */
export const WASDO_BOOKING_FEE_INR = 5;
/** ₹5 platform fee charged to cafes per rig/station per hour per booking (after 15-day free trial) */
export const WASDO_CAFE_HOURLY_FEE_INR = 5;
/** New cafes get 15 days free of the ₹5/rig/hr cafe fee upon signup */
export const WASDO_CAFE_FREE_TRIAL_DAYS = 15;
export const WASDO_UPI_NUMBER = '8248014569';
export const WASDO_UPI_ID = '8248014569@ptyes';
export const WASDO_ADMIN_EMAIL = 'aarav.kudva67@gmail.com';

export function isPlatformAdminEmail(email?: string): boolean {
  return Boolean(email && email.trim().toLowerCase() === WASDO_ADMIN_EMAIL);
}

const UPI_VPA_REGEX = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$/;
const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;

function extractIndianMobile(input: string): string | null {
  const digits = input.replace(/\D/g, '');
  if (digits.length === 10 && INDIAN_MOBILE_REGEX.test(digits)) return digits;
  if (
    digits.length === 11 &&
    digits.startsWith('0') &&
    INDIAN_MOBILE_REGEX.test(digits.slice(1))
  ) {
    return digits.slice(1);
  }
  if (
    digits.length === 12 &&
    digits.startsWith('91') &&
    INDIAN_MOBILE_REGEX.test(digits.slice(2))
  ) {
    return digits.slice(2);
  }
  return null;
}

export function isValidUpiVpa(input: string): boolean {
  return UPI_VPA_REGEX.test(input.trim());
}

export function isValidUpiOrMobile(input: string): boolean {
  const cleaned = input.trim();
  if (UPI_VPA_REGEX.test(cleaned)) return true;
  if (extractIndianMobile(cleaned)) return true;
  return false;
}

/** Converts a 10-digit mobile number to NPCI mobile-number UPI VPA, or keeps valid VPA as-is */
export function normalizeUpiVpa(input: string): string {
  const cleaned = input.trim();
  if (UPI_VPA_REGEX.test(cleaned)) return cleaned;
  const mobile = extractIndianMobile(cleaned);
  if (mobile) return `${mobile}@upi`;
  return cleaned;
}

/** Generates a realistic sample UPI ID (VPA) for existing demo cafes that lack one */
export function buildSampleCafeUpiId(cafeName: string): string {
  const slug = cafeName
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 24);
  const handle = slug.length >= 2 ? slug : 'wasdocafe';
  return `${handle}@okicici`;
}

/** Generates an alphanumeric unique transaction reference (`tr`) for NPCI UPI deep links */
export function generateUniqueBookingRef(prefix = 'WSD'): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${prefix}${ts}${rand}`;
}

/**
 * Builds an official NPCI UPI intent URI (`upi://pay?...`) with a fixed, locked amount.
 * Strictly omits `mam` and formats `am` to 2 decimal places so UPI apps lock the payable amount.
 */
export function buildUpiDeepLink(params: {
  upiTarget: string;
  payeeName: string;
  amountInr: number;
  transactionRef?: string;
  note: string;
}): string {
  const pa = normalizeUpiVpa(params.upiTarget);
  const pn = params.payeeName.trim().slice(0, 50) || 'Gaming Cafe';
  const am = Math.max(1, Number(params.amountInr)).toFixed(2);
  const tr = (params.transactionRef || generateUniqueBookingRef())
    .replace(/[^A-Za-z0-9]/g, '')
    .slice(0, 35);
  const tn = params.note.trim().slice(0, 80);

  return [
    'upi://pay?pa=' + encodeURIComponent(pa),
    'pn=' + encodeURIComponent(pn),
    'am=' + am,
    'cu=INR',
    'tr=' + encodeURIComponent(tr),
    'tn=' + encodeURIComponent(tn),
  ].join('&');
}

export function calculatePerPersonSplitAmount(
  totalAmount: number,
  squadSize: number
): number {
  const safeSize = Math.max(2, Math.min(12, Math.round(Number(squadSize) || 2)));
  const safeTotal = Math.max(5, Number(totalAmount) || 5);
  return Math.max(1, Math.ceil((safeTotal / safeSize) * 100) / 100);
}

export function buildSquadShareUrl(squadId: string): string {
  if (typeof window === 'undefined') {
    return `/?squad=${encodeURIComponent(squadId)}`;
  }
  return `${window.location.origin}/?squad=${encodeURIComponent(squadId)}`;
}
