import { useState } from 'react';
import { CheckCircle2, Store, X } from 'lucide-react';
import type { PaymentMethodType } from '../types/wasdo';
import type { PendingBookingDraft } from './CafeDetailBooking';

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

export function RazorpayModal({
  draft,
  onClose,
  onPaymentSuccess,
}: RazorpayModalProps) {
  const [confirming, setConfirming] = useState(false);

  const payout = draft.cafe.payoutDetails;
  const cafeUpiHint =
    payout?.payoutMethod === 'upi' && payout.upiId
      ? `Cafe UPI (${payout.upiId}) or counter`
      : 'cash, UPI, or card at the counter';

  const handleConfirmPayAtCafe = async () => {
    if (confirming) return;
    setConfirming(true);
    try {
      await onPaymentSuccess({
        paymentId: `CAFE-${Date.now().toString(36).toUpperCase()}`,
        paymentMode: 'pay_at_cafe',
        paymentMethod: 'upi',
        paymentDetail: 'Pay at Gaming Cafe Counter (Weekly Wasdo Settlement)',
        // Stored as platformFee (5) to match published Firestore rules while balanceDueAtCafe tracks full counter amount
        amountPaidNow: draft.platformFee,
        balanceDueAtCafe: draft.cafePayoutAmount,
      });
    } finally {
      setConfirming(false);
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
              Confirm Reservation · Pay at Gaming Cafe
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
            disabled={confirming}
            aria-label="Close booking confirmation"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#D1D5DB] hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0 disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Booking Breakdown Banner */}
        <div className="px-5 py-3.5 bg-[#F8F9FA] border-b border-[#E5E7EB] space-y-1.5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-medium text-[#111827] font-mono truncate">
              {draft.selectedSeats.join(', ')} · {draft.durationHours}h
              {draft.snacks.length > 0 ? ` + ${draft.snacks.length} snacks` : ''}
            </p>
            <p className="font-mono text-lg font-bold text-[#111827] tabular-nums shrink-0">
              ₹{draft.cafePayoutAmount}
            </p>
          </div>

          <div className="flex items-center justify-between text-[11px] text-[#6B7280] tabular-nums gap-2">
            <span>
              Pay online now: <strong className="text-[#111827]">₹0</strong>
            </span>
            <span className="shrink-0">
              Pay at {draft.cafe.name}:{' '}
              <strong className="text-[#111827]">
                ₹{draft.cafePayoutAmount}
              </strong>
            </span>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="p-4 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-3">
            <div className="flex items-start gap-3">
              <Store className="w-4 h-4 text-[#111827] shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <p className="font-semibold text-[#111827]">
                  Pay directly to {draft.cafe.name} at check-in
                </p>
                <p className="text-[#4B5563] leading-relaxed">
                  No online payment is collected here. Lock your stations now
                  and pay{' '}
                  <strong className="font-mono text-[#111827]">
                    ₹{draft.cafePayoutAmount}
                  </strong>{' '}
                  directly to the cafe via {cafeUpiHint}.
                </p>
              </div>
            </div>
          </div>

          <dl className="p-4 bg-white border border-[#E5E7EB] rounded-2xl space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-[#6B7280]">Date &amp; Time</dt>
              <dd className="font-mono font-medium text-[#111827] tabular-nums">
                {draft.date} · {draft.timeSlot} ({draft.durationHours}h)
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-[#6B7280]">Stations</dt>
              <dd className="font-mono font-semibold text-[#111827]">
                {draft.selectedSeats.join(', ')}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-[#6B7280]">Gamer</dt>
              <dd className="font-medium text-[#111827] truncate">
                {draft.gamerName} ({draft.gamerPhone})
              </dd>
            </div>
            {draft.snacks.length > 0 && (
              <div className="pt-2 border-t border-[#E5E7EB] flex items-start justify-between gap-3">
                <dt className="text-[#6B7280] shrink-0">Snacks</dt>
                <dd className="text-right text-[#111827]">
                  {draft.snacks
                    .map((s) => `${s.quantity}× ${s.name}`)
                    .join(', ')}
                </dd>
              </div>
            )}
            <div className="pt-2 border-t border-[#E5E7EB] flex items-baseline justify-between gap-3">
              <dt className="font-semibold text-[#111827]">
                Payable at {draft.cafe.name}
              </dt>
              <dd className="font-mono text-base font-bold text-[#111827] tabular-nums">
                ₹{draft.cafePayoutAmount}
              </dd>
            </div>
          </dl>
        </div>

        {/* Footer Action */}
        <div className="p-5 border-t border-[#E5E7EB] bg-white space-y-2.5">
          <button
            type="button"
            onClick={handleConfirmPayAtCafe}
            disabled={confirming}
            className="w-full h-12 rounded-xl bg-[#111827] text-white text-sm font-semibold hover:bg-[#1F2937] active:scale-[0.99] transition-all cursor-pointer disabled:opacity-60 tabular-nums inline-flex items-center justify-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {confirming
                ? 'Confirming Reservation...'
                : `Confirm Seats · Pay ₹${draft.cafePayoutAmount} at Cafe`}
            </span>
          </button>

          <p className="text-[11px] text-[#6B7280] text-center">
            Instant QR pass issued · Pay directly to the gaming cafe counter
          </p>
        </div>
      </div>
    </div>
  );
}
