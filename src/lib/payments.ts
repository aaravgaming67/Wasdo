export const WASDO_BOOKING_FEE_INR = 5;
export const WASDO_UPI_NUMBER = '8248014569';
export const WASDO_UPI_ID = '8248014569@ptyes';
export const WASDO_ADMIN_EMAIL = 'aarav.kudva67@gmail.com';

export function isPlatformAdminEmail(email?: string): boolean {
  return Boolean(email && email.trim().toLowerCase() === WASDO_ADMIN_EMAIL);
}

export interface PaymentGatewayConfig {
  razorpayEnabled: boolean;
  keyId: string | null;
  bookingFeeInr: number;
  wasdoUpiNumber: string;
  wasdoUpiId: string;
}

export interface CreatedRazorpayOrder {
  orderId: string;
  amountPaise: number;
  currency: string;
  cafeAmountInr: number;
  bookingFeeInr: number;
  totalInr: number;
  routeSplitApplied: boolean;
  keyId: string;
}

const UPI_VPA_REGEX = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$/;
const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

function extractIndianMobile(input: string): string | null {
  const digits = input.replace(/\D/g, '');
  if (digits.length === 10 && INDIAN_MOBILE_REGEX.test(digits)) return digits;
  if (digits.length === 11 && digits.startsWith('0') && INDIAN_MOBILE_REGEX.test(digits.slice(1))) {
    return digits.slice(1);
  }
  if (digits.length === 12 && digits.startsWith('91') && INDIAN_MOBILE_REGEX.test(digits.slice(2))) {
    return digits.slice(2);
  }
  return null;
}

export function isValidUpiOrMobile(input: string): boolean {
  const cleaned = input.trim();
  if (UPI_VPA_REGEX.test(cleaned)) return true;
  if (extractIndianMobile(cleaned)) return true;
  return false;
}

export function isValidIfsc(input: string): boolean {
  return IFSC_REGEX.test(input.trim().toUpperCase());
}

/** Converts a 10-digit mobile number to NPCI mobile-number UPI VPA, or keeps valid VPA as-is */
export function normalizeUpiVpa(input: string): string {
  const cleaned = input.trim();
  if (UPI_VPA_REGEX.test(cleaned)) return cleaned;
  const mobile = extractIndianMobile(cleaned);
  if (mobile) return `${mobile}@upi`;
  return cleaned;
}

export function maskBankAccount(accountNumber?: string): string {
  if (!accountNumber) return 'Linked Bank Account';
  const clean = accountNumber.replace(/\s+/g, '');
  if (clean.length <= 4) return clean;
  return `•••• ${clean.slice(-4)}`;
}

/**
 * Builds a spec-compliant NPCI UPI intent URI (upi://pay?...) with a fixed set amount.
 * Uses both `am` and `mam` so UPI apps pre-fill and lock the exact payable amount.
 */
export function buildUpiDeepLink(params: {
  upiTarget: string;
  payeeName: string;
  amountInr: number;
  note: string;
}): string {
  const vpa = normalizeUpiVpa(params.upiTarget);
  const safeAmount = Math.max(1, Number(params.amountInr)).toFixed(2);
  const query = new URLSearchParams({
    pa: vpa,
    pn: params.payeeName.trim().slice(0, 50),
    am: safeAmount,
    mam: safeAmount,
    cu: 'INR',
    tn: params.note.trim().slice(0, 60),
  });
  return `upi://pay?${query.toString().replace(/\+/g, '%20')}`;
}

export async function fetchPaymentConfig(): Promise<PaymentGatewayConfig> {
  try {
    const res = await fetch('/api/payments/config');
    if (res.ok) {
      return (await res.json()) as PaymentGatewayConfig;
    }
  } catch {
    // Fallback if preview hasn't restarted server yet
  }
  return {
    razorpayEnabled: false,
    keyId: null,
    bookingFeeInr: WASDO_BOOKING_FEE_INR,
    wasdoUpiNumber: WASDO_UPI_NUMBER,
    wasdoUpiId: WASDO_UPI_ID,
  };
}

export async function createRazorpayOrder(payload: {
  cafeAmountInr: number;
  cafeId: string;
  cafeName: string;
  seats: string;
  paymentOption?: 'pay_at_cafe';
  cafeRazorpayAccountId?: string;
}): Promise<CreatedRazorpayOrder> {
  const res = await fetch('/api/payments/create-order', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as CreatedRazorpayOrder & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Could not initiate Razorpay order.');
  }
  return data;
}

export async function verifyRazorpayPayment(payload: {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}): Promise<{ verified: boolean; paymentId: string }> {
  const res = await fetch('/api/payments/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as {
    verified?: boolean;
    paymentId?: string;
    error?: string;
  };
  if (!res.ok || !data.verified || !data.paymentId) {
    throw new Error(data.error || 'Payment signature verification failed.');
  }
  return { verified: true, paymentId: data.paymentId };
}

export function loadRazorpayCheckoutScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') {
      resolve(false);
      return;
    }
    if ((window as unknown as { Razorpay?: unknown }).Razorpay) {
      resolve(true);
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(true), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}
