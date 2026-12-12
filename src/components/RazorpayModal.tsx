import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Lock,
  Smartphone,
  Store,
  X,
} from 'lucide-react';
import type { PaymentMethodType } from '../types/wasdo';
import type { PendingBookingDraft } from './CafeDetailBooking';
import {
  buildUpiDeepLink,
  fetchPaymentConfig,
  normalizeUpiVpa,
  WASDO_BOOKING_FEE_INR,
  WASDO_UPI_ID,
  WASDO_UPI_NUMBER,
  type PaymentGatewayConfig,
} from '../lib/payments';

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

  const [gatewayConfig, setGatewayConfig] = useState<PaymentGatewayConfig>({
    razorpayEnabled: false,
    keyId: null,
    bookingFeeInr: WASDO_BOOKING_FEE_INR,
    wasdoUpiNumber: WASDO_UPI_NUMBER,
    wasdoUpiId: WASDO_UPI_ID,
  });

  // Never pay everything into one account: either pay ₹5 Wasdo fee now + pay cafe at counter, OR pay cafe UPI + ₹5 Wasdo UPI separately
  const [payOption, setPayOption] = useState<'pay_at_cafe' | 'split_direct'>(
    draft.initialPayOption === 'split_direct' && canPayCafeDirectly
      ? 'split_direct'
      : 'pay_at_cafe'
  );
  const [splitStep, setSplitStep] = useState<1 | 2>(1);

  const [cafeUtr, setCafeUtr] = useState('');
  const [wasdoUtr, setWasdoUtr] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const seatSummary = draft.selectedSeats.join(',');

  const cafeUpiLink = useMemo(() => {
    if (!hasCafeUpi || !cafeUpiTarget) return '';
    return buildUpiDeepLink({
      upiTarget: cafeUpiTarget,
      payeeName: payout.accountHolderName || draft.cafe.name,
      amountInr: draft.cafePayoutAmount,
      note: `Wasdo ${draft.cafe.name} ${seatSummary}`,
    });
  }, [
    hasCafeUpi,
    cafeUpiTarget,
    payout?.accountHolderName,
    draft.cafe.name,
    draft.cafePayoutAmount,
    seatSummary,
  ]);

  const wasdoUpiLink = useMemo(() => {
    return buildUpiDeepLink({
      upiTarget: gatewayConfig.wasdoUpiId || WASDO_UPI_ID,
      payeeName: 'Wasdo Booking Fee',
      amountInr: draft.platformFee,
      note: `Wasdo Booking Fee ${seatSummary}`,
    });
  }, [gatewayConfig.wasdoUpiId, draft.platformFee, seatSummary]);

  useEffect(() => {
    let active = true;
    fetchPaymentConfig().then((cfg) => {
      if (active) setGatewayConfig(cfg);
    });
    return () => {
      active = false;
    };
  }, []);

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

  const handleConfirmPayAtCafe = async () => {
    const cleanedWasdoUtr = wasdoUtr.trim();
    if (!UTR_REGEX.test(cleanedWasdoUtr)) {
      setError(
        `Tap the UPI link to pay ₹${draft.platformFee} to ${gatewayConfig.wasdoUpiId}, then enter the 12-digit UTR / Reference ID.`
      );
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      await onPaymentSuccess({
        paymentId: `FEE-${cleanedWasdoUtr}`,
        paymentMode: 'pay_at_cafe',
        paymentMethod: 'upi',
        paymentDetail: `Pay at Cafe (₹${draft.platformFee} Booking Fee via UPI Link)`,
        amountPaidNow: draft.platformFee,
        balanceDueAtCafe: draft.cafePayoutAmount,
        platformFeeUtr: cleanedWasdoUtr,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleNextSplitStep = () => {
    const cleaned = cafeUtr.trim();
    if (!UTR_REGEX.test(cleaned)) {
      setError(
        `Tap the UPI link to pay ₹${draft.cafePayoutAmount} to ${draft.cafe.name}, then enter the UTR / Reference ID.`
      );
      return;
    }
    setError('');
    setSplitStep(2);
  };

  const handleConfirmSplitDirect = async () => {
    const cleanedCafeUtr = cafeUtr.trim();
    const cleanedWasdoUtr = wasdoUtr.trim();
    if (!UTR_REGEX.test(cleanedCafeUtr)) {
      setError('Cafe payment UTR is missing. Please complete Step 1.');
      setSplitStep(1);
      return;
    }
    if (!UTR_REGEX.test(cleanedWasdoUtr)) {
      setError(
        `Tap the UPI link to pay ₹${draft.platformFee} to ${gatewayConfig.wasdoUpiId}, then enter the UTR / Reference ID.`
      );
      return;
    }
    if (cleanedCafeUtr.toLowerCase() === cleanedWasdoUtr.toLowerCase()) {
      setError(
        `The ₹${draft.platformFee} Wasdo booking fee must be a separate UPI transfer to ${gatewayConfig.wasdoUpiId}.`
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
          ? `Separate UPI Links (${normalizeUpiVpa(cafeUpiTarget)} + Wasdo ${gatewayConfig.wasdoUpiId})`
          : `Cafe Bank Transfer + Wasdo UPI (${gatewayConfig.wasdoUpiId})`,
        amountPaidNow: draft.totalAmount,
        balanceDueAtCafe: 0,
        cafePaymentUtr: cleanedCafeUtr,
        platformFeeUtr: cleanedWasdoUtr,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const isPayAtCafe = payOption === 'pay_at_cafe';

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
                ? `₹${draft.platformFee} Wasdo Booking Fee · Pay Cafe Later`
                : 'Separate UPI Links (Cafe + ₹5 Wasdo Fee)'}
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
              {isPayAtCafe
                ? `₹${draft.platformFee} now`
                : `₹${draft.totalAmount}`}
            </p>
          </div>

          {isPayAtCafe ? (
            <div className="flex items-center justify-between text-[11px] text-[#6B7280] tabular-nums gap-2">
              <span className="truncate">
                Wasdo online fee:{' '}
                <strong className="text-[#111827]">₹{draft.platformFee}</strong>
              </span>
              <span className="shrink-0">
                Pay at {draft.cafe.name}:{' '}
                <strong className="text-[#111827]">
                  ₹{draft.cafePayoutAmount}
                </strong>
              </span>
            </div>
          ) : (
            <div className="flex items-center justify-between text-[11px] text-[#6B7280] tabular-nums gap-2">
              <span>
                To {draft.cafe.name}:{' '}
                <strong className="text-[#111827]">
                  ₹{draft.cafePayoutAmount}
                </strong>
              </span>
              <span className="shrink-0">
                To Wasdo:{' '}
                <strong className="text-[#111827]">₹{draft.platformFee}</strong>
              </span>
            </div>
          )}
        </div>

        {/* Scrollable Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Payment Mode Selector (Never collects everything into a single account) */}
          {canPayCafeDirectly && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setPayOption('pay_at_cafe');
                  setError('');
                }}
                disabled={submitting}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-50 ${
                  isPayAtCafe
                    ? 'bg-[#111827] text-white border-[#111827]'
                    : 'bg-[#F8F9FA] text-[#111827] border-[#E5E7EB] hover:border-[#111827]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <Store className="w-3.5 h-3.5 shrink-0" />
                  <span>Pay at Cafe</span>
                </div>
                <p
                  className={`text-[11px] mt-1 font-mono tabular-nums ${
                    isPayAtCafe ? 'text-[#D1D5DB]' : 'text-[#6B7280]'
                  }`}
                >
                  ₹{draft.platformFee} now · ₹{draft.cafePayoutAmount} at cafe
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPayOption('split_direct');
                  setSplitStep(1);
                  setError('');
                }}
                disabled={submitting}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-50 ${
                  !isPayAtCafe
                    ? 'bg-[#111827] text-white border-[#111827]'
                    : 'bg-[#F8F9FA] text-[#111827] border-[#E5E7EB] hover:border-[#111827]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <Smartphone className="w-3.5 h-3.5 shrink-0" />
                  <span>2 Separate UPIs</span>
                </div>
                <p
                  className={`text-[11px] mt-1 font-mono tabular-nums ${
                    !isPayAtCafe ? 'text-[#D1D5DB]' : 'text-[#6B7280]'
                  }`}
                >
                  ₹{draft.cafePayoutAmount} cafe + ₹{draft.platformFee} Wasdo
                </p>
              </button>
            </div>
          )}

          {/* MODE 1: PAY AT CAFE (₹5 Wasdo Fee via Direct UPI Link + Cafe Amount at Counter) */}
          {isPayAtCafe ? (
            <div className="space-y-4">
              <div className="p-4 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <p className="text-xs text-[#6B7280]">
                      Step 1 · Wasdo Online Booking Fee
                    </p>
                    <p className="text-sm font-semibold text-[#111827] mt-0.5">
                      Fixed set amount · Pay via UPI Link
                    </p>
                  </div>
                  <span className="font-mono text-xl font-bold text-[#111827] tabular-nums">
                    ₹{draft.platformFee}.00
                  </span>
                </div>

                <a
                  href={wasdoUpiLink}
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#111827] text-white text-xs sm:text-sm font-semibold hover:bg-[#1F2937] active:scale-[0.99] transition-all inline-flex items-center justify-center gap-2 tabular-nums"
                >
                  <ExternalLink className="w-4 h-4 shrink-0" />
                  <span>Pay ₹{draft.platformFee}.00 via UPI App</span>
                </a>

                <div className="w-full flex items-center justify-between gap-2 px-3 py-2 bg-white border border-[#E5E7EB] rounded-xl text-xs">
                  <span className="text-[#6B7280] truncate">
                    Wasdo UPI:{' '}
                    <strong className="font-mono text-[#111827]">
                      {gatewayConfig.wasdoUpiId}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy('wasdo-upi', gatewayConfig.wasdoUpiId)
                    }
                    className="inline-flex items-center gap-1 font-medium text-[#111827] hover:text-[#4B5563] shrink-0 cursor-pointer"
                  >
                    {copiedKey === 'wasdo-upi' ? (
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
                  Pay the remaining{' '}
                  <strong className="text-[#111827]">
                    ₹{draft.cafePayoutAmount}
                  </strong>{' '}
                  directly at {draft.cafe.name} when you check in.
                </p>
              </div>

              <div>
                <label
                  htmlFor="wasdo-fee-utr"
                  className="block text-xs font-medium text-[#374151] mb-1"
                >
                  ₹{draft.platformFee} Booking Fee UTR / UPI Reference *
                </label>
                <input
                  id="wasdo-fee-utr"
                  type="text"
                  value={wasdoUtr}
                  onChange={(e) => {
                    setWasdoUtr(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder={`Enter 12-digit UTR after paying ₹${draft.platformFee}`}
                  className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl font-mono text-sm text-[#111827] focus:border-[#111827]"
                />
              </div>
            </div>
          ) : (
            /* MODE 2: TWO SEPARATE UPI LINKS (Step 1: Cafe Account, Step 2: ₹5 Wasdo Account) */
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSplitStep(1);
                    setError('');
                  }}
                  className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    splitStep === 1
                      ? 'bg-[#111827] text-white border-[#111827]'
                      : 'bg-[#F8F9FA] text-[#111827] border-[#E5E7EB]'
                  }`}
                >
                  <p className="text-[11px] opacity-80">Step 1 of 2</p>
                  <p className="text-xs font-semibold mt-0.5 tabular-nums">
                    Cafe · ₹{draft.cafePayoutAmount}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (UTR_REGEX.test(cafeUtr.trim())) {
                      setSplitStep(2);
                      setError('');
                    }
                  }}
                  className={`p-2.5 rounded-xl border text-left transition-colors ${
                    splitStep === 2
                      ? 'bg-[#111827] text-white border-[#111827] cursor-pointer'
                      : 'bg-[#F8F9FA] text-[#6B7280] border-[#E5E7EB] cursor-default'
                  }`}
                >
                  <p className="text-[11px] opacity-80">Step 2 of 2</p>
                  <p className="text-xs font-semibold mt-0.5 tabular-nums">
                    Wasdo Fee · ₹{draft.platformFee}
                  </p>
                </button>
              </div>

              {splitStep === 1 ? (
                <div className="space-y-4">
                  {hasCafeUpi ? (
                    <div className="p-4 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-3">
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs text-[#6B7280]">
                            Direct to {draft.cafe.name}
                          </p>
                          <p className="text-sm font-semibold text-[#111827] mt-0.5 truncate">
                            {payout.accountHolderName || draft.cafe.name}
                          </p>
                        </div>
                        <span className="font-mono text-xl font-bold text-[#111827] tabular-nums shrink-0">
                          ₹{draft.cafePayoutAmount}.00
                        </span>
                      </div>

                      <a
                        href={cafeUpiLink}
                        className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#111827] text-white text-xs sm:text-sm font-semibold hover:bg-[#1F2937] active:scale-[0.99] transition-all inline-flex items-center justify-center gap-2 tabular-nums"
                      >
                        <ExternalLink className="w-4 h-4 shrink-0" />
                        <span>
                          Pay ₹{draft.cafePayoutAmount}.00 to Cafe via UPI
                        </span>
                      </a>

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
                    </div>
                  ) : hasCafeBank && payout?.bankAccountNumber ? (
                    <div className="p-4 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-2.5 text-xs">
                      <p className="text-sm font-semibold text-[#111827] tabular-nums">
                        Transfer ₹{draft.cafePayoutAmount} to Cafe Bank Account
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
                      Cafe Payment UTR / UPI Reference *
                    </label>
                    <input
                      id="cafe-utr-input"
                      type="text"
                      value={cafeUtr}
                      onChange={(e) => {
                        setCafeUtr(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder={`Enter 12-digit UTR after paying ₹${draft.cafePayoutAmount} to cafe`}
                      className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl font-mono text-sm text-[#111827] focus:border-[#111827]"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="p-4 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <div>
                        <p className="text-xs text-[#6B7280]">
                          Step 2 · Wasdo Online Booking Fee
                        </p>
                        <p className="text-sm font-semibold text-[#111827] mt-0.5">
                          Fixed set amount · Pay via UPI Link
                        </p>
                      </div>
                      <span className="font-mono text-xl font-bold text-[#111827] tabular-nums">
                        ₹{draft.platformFee}.00
                      </span>
                    </div>

                    <a
                      href={wasdoUpiLink}
                      className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#111827] text-white text-xs sm:text-sm font-semibold hover:bg-[#1F2937] active:scale-[0.99] transition-all inline-flex items-center justify-center gap-2 tabular-nums"
                    >
                      <ExternalLink className="w-4 h-4 shrink-0" />
                      <span>Pay ₹{draft.platformFee}.00 Wasdo Fee via UPI</span>
                    </a>

                    <div className="w-full flex items-center justify-between gap-2 px-3 py-2 bg-white border border-[#E5E7EB] rounded-xl text-xs">
                      <span className="text-[#6B7280] truncate">
                        Wasdo UPI:{' '}
                        <strong className="font-mono text-[#111827]">
                          {gatewayConfig.wasdoUpiId}
                        </strong>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy('wasdo-upi', gatewayConfig.wasdoUpiId)
                        }
                        className="inline-flex items-center gap-1 font-medium text-[#111827] hover:text-[#4B5563] shrink-0 cursor-pointer"
                      >
                        {copiedKey === 'wasdo-upi' ? (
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
                  </div>

                  <div>
                    <label
                      htmlFor="wasdo-utr-input"
                      className="block text-xs font-medium text-[#374151] mb-1"
                    >
                      ₹{draft.platformFee} Wasdo Fee UTR / UPI Reference *
                    </label>
                    <input
                      id="wasdo-utr-input"
                      type="text"
                      value={wasdoUtr}
                      onChange={(e) => {
                        setWasdoUtr(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder={`Enter 12-digit UTR after paying ₹${draft.platformFee}`}
                      className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl font-mono text-sm text-[#111827] focus:border-[#111827]"
                    />
                  </div>
                </div>
              )}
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
                : `Confirm ₹${draft.platformFee} Fee & Lock Seats`}
            </button>
          ) : splitStep === 1 ? (
            <button
              type="button"
              onClick={handleNextSplitStep}
              disabled={!canPayCafeDirectly}
              className="w-full h-12 rounded-xl bg-[#111827] text-white text-sm font-semibold hover:bg-[#1F2937] active:scale-[0.99] transition-all cursor-pointer disabled:opacity-50 tabular-nums"
            >
              I&apos;ve Paid ₹{draft.cafePayoutAmount} to Cafe → Pay ₹
              {draft.platformFee} Wasdo Fee
            </button>
          ) : (
            <button
              type="button"
              onClick={handleConfirmSplitDirect}
              disabled={submitting}
              className="w-full h-12 rounded-xl bg-[#111827] text-white text-sm font-semibold hover:bg-[#1F2937] active:scale-[0.99] transition-all cursor-pointer disabled:opacity-60 tabular-nums"
            >
              {submitting
                ? 'Issuing Pass...'
                : `Confirm ₹${draft.platformFee} Fee & Issue Pass`}
            </button>
          )}

          <p className="text-[11px] text-[#6B7280] flex items-center justify-center gap-1.5">
            <Lock className="w-3 h-3" aria-hidden="true" />
            <span>
              {isPayAtCafe
                ? `Set ₹${draft.platformFee} UPI link locks seats · Pay ₹${draft.cafePayoutAmount} at cafe`
                : 'Separate UPI links · Cafe & Wasdo receive their own share directly'}
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
