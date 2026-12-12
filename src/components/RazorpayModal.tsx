import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Lock,
  X,
} from 'lucide-react';
import type { PaymentMethodType } from '../types/wasdo';
import type { PendingBookingDraft } from './CafeDetailBooking';
import { buildUpiDeepLink, normalizeUpiVpa } from '../lib/payments';

export interface CompletedPaymentResult {
  paymentId: string;
  paymentMode: 'razorpay_split' | 'direct_upi' | 'pay_at_cafe';
  paymentMethod: PaymentMethodType;
  paymentDetail: string;
  amountPaidNow: number;
  balanceDueAtCafe: number;
  cafePaymentUtr?: string;
  platformFeeUtr?: string;
}

interface RazorpayModalProps {
  draft: PendingBookingDraft;
  onClose: () => void;
  onPaymentSuccess: (result: CompletedPaymentResult) => Promise<void> | void;
}

const UTR_REGEX = /^[A-Za-z0-9]{8,24}$/;

export function RazorpayModal({
  draft,
  onClose,
  onPaymentSuccess,
}: RazorpayModalProps) {
  const payout = draft.cafe.payoutDetails;
  const hasCafeUpi = payout?.payoutMethod === 'upi' && Boolean(payout.upiId);
  const hasCafeBank =
    payout?.payoutMethod === 'bank' && Boolean(payout.bankAccountNumber);
  const canPayCafeDirectly = hasCafeUpi || hasCafeBank;
  const cafeUpiTarget = hasCafeUpi ? payout.upiId || '' : '';

  const isPayAtCafe =
    draft.initialPayOption === 'pay_at_cafe' || !canPayCafeDirectly;

  const [cafeUtr, setCafeUtr] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [desktopUpiHint, setDesktopUpiHint] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const seatSummary = draft.selectedSeats.join(',');

  // Single-step online payment link directly to the gaming cafe for booking + ₹5 Wasdo fee
  const cafeUpiLink = useMemo(() => {
    if (!hasCafeUpi || !cafeUpiTarget) return '';
    return buildUpiDeepLink({
      upiTarget: cafeUpiTarget,
      payeeName: payout.accountHolderName || draft.cafe.name,
      amountInr: draft.totalAmount,
      note: `Wasdo ${draft.cafe.name} ${seatSummary}`,
    });
  }, [
    hasCafeUpi,
    cafeUpiTarget,
    payout?.accountHolderName,
    draft.cafe.name,
    draft.totalAmount,
    seatSummary,
  ]);

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 1800);
    } catch {
      // Clipboard blocked in iframe; value remains visible & selectable.
    }
  };

  const handleUpiLinkClick = (targetUpiId: string, amountInr: number) => {
    const isMobile =
      typeof navigator !== 'undefined' &&
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    if (!isMobile) {
      setDesktopUpiHint(
        `UPI app links only open on mobile phones (Android/iPhone). On a laptop, send ₹${amountInr}.00 to ${targetUpiId} from your phone's UPI app and enter the UTR below.`
      );
    } else {
      setDesktopUpiHint(null);
    }
  };

  const handleConfirmDirectOnline = async () => {
    const cleanedCafeUtr = cafeUtr.trim();
    if (!UTR_REGEX.test(cleanedCafeUtr)) {
      setError(
        `Pay ₹${draft.totalAmount}.00 to ${draft.cafe.name}, then enter your 12-digit UTR / UPI Reference ID.`
      );
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      await onPaymentSuccess({
        paymentId: `UPI-${cleanedCafeUtr}`,
        paymentMode: 'direct_upi',
        paymentMethod: 'upi',
        paymentDetail: hasCafeUpi
          ? `Direct UPI to ${draft.cafe.name} (${normalizeUpiVpa(cafeUpiTarget)})`
          : `Bank Transfer to ${draft.cafe.name}`,
        amountPaidNow: draft.totalAmount,
        balanceDueAtCafe: 0,
        cafePaymentUtr: cleanedCafeUtr,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmPayAtCafe = async () => {
    setError('');
    setSubmitting(true);
    try {
      await onPaymentSuccess({
        paymentId: `CAFE-${Date.now().toString().slice(-8)}`,
        paymentMode: 'pay_at_cafe',
        paymentMethod: 'upi',
        paymentDetail: `Pay ₹${draft.totalAmount} at ${draft.cafe.name} Counter`,
        amountPaidNow: draft.platformFee,
        balanceDueAtCafe: draft.totalAmount,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="wasdo-checkout-title"
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-md bg-white border border-[#E5E7EB] rounded-t-3xl sm:rounded-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 bg-[#111827] text-white flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[11px] text-[#9CA3AF] truncate">
              {isPayAtCafe
                ? 'Pay at Cafe Counter'
                : `Single Payment Directly to ${draft.cafe.name}`}
            </p>
            <h2
              id="wasdo-checkout-title"
              className="text-base font-semibold tracking-tight truncate mt-0.5"
            >
              {draft.cafe.name}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close checkout modal"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#D1D5DB] hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0 disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Dynamic Breakdown Banner */}
        <div className="px-5 py-3.5 bg-[#F8F9FA] border-b border-[#E5E7EB] space-y-1.5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-medium text-[#111827] font-mono truncate">
              {draft.selectedSeats.join(', ')} · {draft.durationHours}h
              {draft.snacks.length > 0 ? ` + ${draft.snacks.length} snacks` : ''}
            </p>
            <p className="font-mono text-lg font-bold text-[#111827] tabular-nums shrink-0">
              {isPayAtCafe ? '₹0 now' : `₹${draft.totalAmount}`}
            </p>
          </div>

          <div className="flex items-center justify-between text-[11px] text-[#6B7280] tabular-nums gap-2">
            <span>
              Stations &amp; Snacks:{' '}
              <strong className="text-[#111827]">
                ₹{draft.cafePayoutAmount}
              </strong>
            </span>
            <span className="shrink-0">
              Wasdo Fee:{' '}
              <strong className="text-[#111827]">₹{draft.platformFee}</strong>
            </span>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* MODE 1: SINGLE-STEP ONLINE PAYMENT TO CAFE (Booking + ₹5 Fee) */}
          {!isPayAtCafe && canPayCafeDirectly ? (
            <div className="space-y-4">
              {hasCafeUpi ? (
                <div className="p-4 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs text-[#6B7280]">
                        Pay directly to {draft.cafe.name}
                      </p>
                      <p className="text-sm font-semibold text-[#111827] mt-0.5 truncate">
                        {payout.accountHolderName || draft.cafe.name}
                      </p>
                    </div>
                    <span className="font-mono text-xl font-bold text-[#111827] tabular-nums shrink-0">
                      ₹{draft.totalAmount}.00
                    </span>
                  </div>

                  <a
                    href={cafeUpiLink}
                    target="_top"
                    onClick={() =>
                      handleUpiLinkClick(
                        normalizeUpiVpa(cafeUpiTarget),
                        draft.totalAmount
                      )
                    }
                    className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#111827] text-white text-xs sm:text-sm font-semibold hover:bg-[#1F2937] active:scale-[0.99] transition-all inline-flex items-center justify-center gap-2 tabular-nums"
                  >
                    <ExternalLink className="w-4 h-4 shrink-0" />
                    <span>Pay ₹{draft.totalAmount}.00 via UPI App</span>
                  </a>

                  {desktopUpiHint && (
                    <p className="text-[11px] text-[#374151] bg-white border border-[#E5E7EB] rounded-xl p-2.5 leading-relaxed">
                      {desktopUpiHint}
                    </p>
                  )}

                  <div className="w-full flex items-center justify-between gap-2 px-3 py-2 bg-white border border-[#E5E7EB] rounded-xl text-xs">
                    <span className="text-[#6B7280] truncate">
                      Cafe UPI:{' '}
                      <strong className="font-mono text-[#111827]">
                        {normalizeUpiVpa(cafeUpiTarget)}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy('cafe-upi', cafeUpiTarget)}
                      className="inline-flex items-center gap-1 font-medium text-[#111827] hover:text-[#4B5563] shrink-0 cursor-pointer"
                    >
                      {copiedKey === 'cafe-upi' ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>

                  <p className="text-[11px] text-[#6B7280] tabular-nums">
                    Includes ₹{draft.cafePayoutAmount} booking + ₹
                    {draft.platformFee} Wasdo fee in a single transfer.
                  </p>
                </div>
              ) : hasCafeBank && payout?.bankAccountNumber ? (
                <div className="p-4 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-2.5 text-xs">
                  <p className="text-sm font-semibold text-[#111827] tabular-nums">
                    Transfer ₹{draft.totalAmount} to {draft.cafe.name}
                  </p>
                  <div className="space-y-1.5 bg-white border border-[#E5E7EB] rounded-xl p-3">
                    <div className="flex justify-between gap-2">
                      <span className="text-[#6B7280]">Account Holder</span>
                      <span className="font-medium text-[#111827]">
                        {payout.accountHolderName}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2 items-center">
                      <span className="text-[#6B7280]">Account No.</span>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(
                            'bank-acct',
                            payout.bankAccountNumber || ''
                          )
                        }
                        className="font-mono font-semibold text-[#111827] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>{payout.bankAccountNumber}</span>
                        {copiedKey === 'bank-acct' ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Copy className="w-3 h-3 text-[#6B7280]" />
                        )}
                      </button>
                    </div>
                    <div className="flex justify-between gap-2 items-center">
                      <span className="text-[#6B7280]">IFSC Code</span>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy('bank-ifsc', payout.ifscCode || '')
                        }
                        className="font-mono font-semibold text-[#111827] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>{payout.ifscCode}</span>
                        {copiedKey === 'bank-ifsc' ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Copy className="w-3 h-3 text-[#6B7280]" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}

              <div>
                <label
                  htmlFor="cafe-utr-input"
                  className="block text-xs font-medium text-[#374151] mb-1"
                >
                  UTR / UPI Reference ID *
                </label>
                <input
                  id="cafe-utr-input"
                  type="text"
                  value={cafeUtr}
                  onChange={(e) => {
                    setCafeUtr(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder={`Enter 12-digit UTR after paying ₹${draft.totalAmount}`}
                  className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl font-mono text-sm text-[#111827] focus:border-[#111827]"
                />
              </div>
            </div>
          ) : (
            /* MODE 2: PAY AT CAFE COUNTER (₹0 online, ₹totalAmount at counter) */
            <div className="p-4 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <p className="text-xs text-[#6B7280]">Pay at Counter</p>
                  <p className="text-sm font-semibold text-[#111827] mt-0.5">
                    Reserve seats with ₹0 online
                  </p>
                </div>
                <span className="font-mono text-xl font-bold text-[#111827] tabular-nums">
                  ₹{draft.totalAmount}
                </span>
              </div>
              <p className="text-xs text-[#4B5563] leading-relaxed tabular-nums">
                Pay the full{' '}
                <strong className="text-[#111827]">
                  ₹{draft.totalAmount}
                </strong>{' '}
                (₹{draft.cafePayoutAmount} stations/snacks + ₹{draft.platformFee}{' '}
                Wasdo fee) directly at {draft.cafe.name} when you arrive.
              </p>
            </div>
          )}

          {error && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C]">
              {error}
            </p>
          )}
        </div>

        {/* Footer Action */}
        <div className="p-5 border-t border-[#E5E7EB] bg-white space-y-2.5">
          {isPayAtCafe ? (
            <button
              type="button"
              onClick={handleConfirmPayAtCafe}
              disabled={submitting}
              className="w-full h-12 rounded-xl bg-[#111827] text-white text-sm font-semibold hover:bg-[#1F2937] active:scale-[0.99] transition-all cursor-pointer disabled:opacity-60 tabular-nums"
            >
              {submitting
                ? 'Confirming Reservation...'
                : `Confirm & Lock Seats (Pay ₹${draft.totalAmount} at Cafe)`}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleConfirmDirectOnline}
              disabled={submitting || !canPayCafeDirectly}
              className="w-full h-12 rounded-xl bg-[#111827] text-white text-sm font-semibold hover:bg-[#1F2937] active:scale-[0.99] transition-all cursor-pointer disabled:opacity-60 tabular-nums"
            >
              {submitting
                ? 'Issuing Pass...'
                : `Confirm ₹${draft.totalAmount} Paid & Issue Pass`}
            </button>
          )}

          <p className="text-[11px] text-[#6B7280] flex items-center justify-center gap-1.5">
            <Lock className="w-3 h-3" aria-hidden="true" />
            <span>
              {isPayAtCafe
                ? `Seats reserved instantly · Pay ₹${draft.totalAmount} at ${draft.cafe.name}`
                : `1-step payment directly to ${draft.cafe.name} · Includes ₹${draft.platformFee} Wasdo fee`}
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
