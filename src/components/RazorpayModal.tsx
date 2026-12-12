import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  Lock,
  Smartphone,
  Store,
  Wallet,
  X,
} from 'lucide-react';
import type { PaymentMethodType } from '../types/wasdo';
import type { PendingBookingDraft } from './CafeDetailBooking';
import {
  buildUpiDeepLink,
  createRazorpayOrder,
  fetchPaymentConfig,
  loadRazorpayCheckoutScript,
  normalizeUpiVpa,
  verifyRazorpayPayment,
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
  onPaymentSuccess: (result: CompletedPaymentResult) => void;
}

interface RazorpayWindowInstance {
  open: () => void;
  on: (
    event: string,
    handler: (resp: { error?: { description?: string } }) => void
  ) => void;
}

interface RazorpayConstructor {
  new (options: Record<string, unknown>): RazorpayWindowInstance;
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
  const cafeUpiTarget = hasCafeUpi ? payout.upiId || '' : '';

  const [gatewayConfig, setGatewayConfig] = useState<PaymentGatewayConfig>({
    razorpayEnabled: false,
    keyId: null,
    bookingFeeInr: WASDO_BOOKING_FEE_INR,
    wasdoUpiNumber: WASDO_UPI_NUMBER,
    wasdoUpiId: WASDO_UPI_ID,
  });

  // Initialize from chosen checkout button (Pay Full Now or Pay at Gaming Cafe with ₹5 booking fee)
  const [payOption, setPayOption] = useState<'pay_now' | 'pay_at_cafe'>(
    draft.initialPayOption || 'pay_now'
  );
  const [paymentMode, setPaymentMode] = useState<'direct_upi' | 'razorpay'>(
    'direct_upi'
  );
  // Inside Pay Full Now (Direct UPI): default to 1-tap Single Full UPI payment; optional 2-step split directly to cafe
  const [upiPayStyle, setUpiPayStyle] = useState<'single_full' | 'split_direct'>(
    'single_full'
  );
  const [upiStep, setUpiStep] = useState<1 | 2>(1);

  const [fullQrDataUrl, setFullQrDataUrl] = useState<string>('');
  const [cafeQrDataUrl, setCafeQrDataUrl] = useState<string>('');
  const [wasdoQrDataUrl, setWasdoQrDataUrl] = useState<string>('');

  const [fullUtr, setFullUtr] = useState('');
  const [cafeUtr, setCafeUtr] = useState('');
  const [wasdoUtr, setWasdoUtr] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  const seatSummary = draft.selectedSeats.join(',');

  // Single 1-shot UPI link for the entire booking amount (cafe share + ₹5 Wasdo fee)
  const fullUpiLink = useMemo(() => {
    return buildUpiDeepLink({
      upiTarget: gatewayConfig.wasdoUpiId || WASDO_UPI_ID,
      payeeName: 'Wasdo',
      amountInr: draft.totalAmount,
      note: `Wasdo ${draft.cafe.name} ${seatSummary}`,
    });
  }, [gatewayConfig.wasdoUpiId, draft.totalAmount, draft.cafe.name, seatSummary]);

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
      note:
        payOption === 'pay_at_cafe'
          ? `Wasdo Convenience Fee ${seatSummary}`
          : `Wasdo Booking Fee ${seatSummary}`,
    });
  }, [gatewayConfig.wasdoUpiId, draft.platformFee, seatSummary, payOption]);

  useEffect(() => {
    let active = true;
    fetchPaymentConfig().then((cfg) => {
      if (!active) return;
      setGatewayConfig(cfg);
      if (cfg.razorpayEnabled) {
        setPaymentMode('razorpay');
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (fullUpiLink) {
      QRCode.toDataURL(fullUpiLink, {
        width: 220,
        margin: 1,
        color: { dark: '#111827', light: '#FFFFFF' },
      })
        .then((url) => {
          if (active) setFullQrDataUrl(url);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [fullUpiLink]);

  useEffect(() => {
    let active = true;
    if (cafeUpiLink) {
      QRCode.toDataURL(cafeUpiLink, {
        width: 220,
        margin: 1,
        color: { dark: '#111827', light: '#FFFFFF' },
      })
        .then((url) => {
          if (active) setCafeQrDataUrl(url);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [cafeUpiLink]);

  useEffect(() => {
    let active = true;
    if (wasdoUpiLink) {
      QRCode.toDataURL(wasdoUpiLink, {
        width: 220,
        margin: 1,
        color: { dark: '#111827', light: '#FFFFFF' },
      })
        .then((url) => {
          if (active) setWasdoQrDataUrl(url);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [wasdoUpiLink]);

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

  const handleConfirmSingleFullUpi = () => {
    const cleanedFullUtr = fullUtr.trim();
    if (!UTR_REGEX.test(cleanedFullUtr)) {
      setError(
        `Pay ₹${draft.totalAmount} to ${gatewayConfig.wasdoUpiId} and enter the 12-digit UTR / UPI Reference ID from your payment app.`
      );
      return;
    }

    setError('');
    onPaymentSuccess({
      paymentId: `UPI-${cleanedFullUtr}`,
      paymentMode: 'direct_upi',
      paymentMethod: 'upi',
      paymentDetail: `Full UPI Payment to Wasdo (${gatewayConfig.wasdoUpiId})`,
      amountPaidNow: draft.totalAmount,
      balanceDueAtCafe: 0,
      cafePaymentUtr: cleanedFullUtr,
      platformFeeUtr: cleanedFullUtr,
    });
  };

  const handleNextUpiStep = () => {
    const cleaned = cafeUtr.trim();
    if (!UTR_REGEX.test(cleaned)) {
      setError(
        'Enter the UPI UTR / Transaction Reference ID (8–24 characters) from your payment app after paying the cafe.'
      );
      return;
    }
    setError('');
    setUpiStep(2);
  };

  const handleConfirmDirectSplitUpi = () => {
    const cleanedCafeUtr = cafeUtr.trim();
    const cleanedWasdoUtr = wasdoUtr.trim();
    if (!UTR_REGEX.test(cleanedCafeUtr)) {
      setError('Cafe payment UTR is missing. Please go back to Step 1.');
      return;
    }
    if (!UTR_REGEX.test(cleanedWasdoUtr)) {
      setError(
        `Enter the ₹${draft.platformFee} UPI UTR / Reference ID after paying Wasdo (${gatewayConfig.wasdoUpiId}).`
      );
      return;
    }
    if (cleanedCafeUtr.toLowerCase() === cleanedWasdoUtr.toLowerCase()) {
      setError(
        `The Wasdo ₹5 booking fee UTR must be from its own separate UPI transfer to ${gatewayConfig.wasdoUpiId}.`
      );
      return;
    }

    setError('');
    onPaymentSuccess({
      paymentId: `UPI-${cleanedCafeUtr}`,
      paymentMode: 'direct_upi',
      paymentMethod: 'upi',
      paymentDetail: hasCafeUpi
        ? `Split UPI (${normalizeUpiVpa(cafeUpiTarget)} + Wasdo ${gatewayConfig.wasdoUpiId})`
        : `Bank Transfer + Wasdo UPI (${gatewayConfig.wasdoUpiId})`,
      amountPaidNow: draft.totalAmount,
      balanceDueAtCafe: 0,
      cafePaymentUtr: cleanedCafeUtr,
      platformFeeUtr: cleanedWasdoUtr,
    });
  };

  const handleConfirmPayAtCafeUpi = () => {
    const cleanedWasdoUtr = wasdoUtr.trim();
    if (!UTR_REGEX.test(cleanedWasdoUtr)) {
      setError(
        `Pay the ₹${draft.platformFee} convenience fee to ${gatewayConfig.wasdoUpiId} and enter the UTR / Reference ID (8–24 characters) to confirm your booking.`
      );
      return;
    }

    setError('');
    onPaymentSuccess({
      paymentId: `FEE-${cleanedWasdoUtr}`,
      paymentMode: 'pay_at_cafe',
      paymentMethod: 'upi',
      paymentDetail: `Pay at Cafe (₹${draft.platformFee} Convenience Fee to ${gatewayConfig.wasdoUpiId})`,
      amountPaidNow: draft.platformFee,
      balanceDueAtCafe: draft.cafePayoutAmount,
      platformFeeUtr: cleanedWasdoUtr,
    });
  };

  const handleRazorpayCheckout = async () => {
    setError('');
    setProcessing(true);
    const isPayAtCafe = payOption === 'pay_at_cafe';
    try {
      const loaded = await loadRazorpayCheckoutScript();
      const RazorpayCtor = (
        window as unknown as { Razorpay?: RazorpayConstructor }
      ).Razorpay;
      if (!loaded || !RazorpayCtor) {
        throw new Error(
          'Could not load Razorpay Checkout SDK. Please use Direct UPI or retry.'
        );
      }

      const order = await createRazorpayOrder({
        cafeAmountInr: draft.cafePayoutAmount,
        cafeId: draft.cafe.id,
        cafeName: draft.cafe.name,
        seats: draft.selectedSeats.join(', '),
        cafeRazorpayAccountId: payout?.razorpayAccountId,
        paymentOption: payOption,
      });

      const rzp = new RazorpayCtor({
        key: order.keyId,
        amount: order.amountPaise,
        currency: order.currency,
        name: 'Wasdo',
        description: isPayAtCafe
          ? `${draft.cafe.name} (${draft.selectedSeats.join(', ')}) · ₹${order.bookingFeeInr} convenience fee (Pay ₹${draft.cafePayoutAmount} at cafe)`
          : `${draft.cafe.name} (${draft.selectedSeats.join(', ')}) + ₹${order.bookingFeeInr} booking fee`,
        order_id: order.orderId,
        prefill: {
          name: draft.gamerName,
          contact: draft.gamerPhone,
        },
        theme: { color: '#111827' },
        modal: {
          ondismiss: () => {
            setProcessing(false);
          },
        },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verified = await verifyRazorpayPayment(response);
            if (isPayAtCafe) {
              onPaymentSuccess({
                paymentId: verified.paymentId,
                paymentMode: 'pay_at_cafe',
                paymentMethod: 'razorpay',
                paymentDetail: `Pay at Cafe (₹${draft.platformFee} Convenience Fee via Razorpay)`,
                amountPaidNow: draft.platformFee,
                balanceDueAtCafe: draft.cafePayoutAmount,
              });
            } else {
              onPaymentSuccess({
                paymentId: verified.paymentId,
                paymentMode: 'razorpay_split',
                paymentMethod: 'razorpay',
                paymentDetail: order.routeSplitApplied
                  ? 'Razorpay Auto-Split (Cafe + ₹5 Wasdo Fee)'
                  : 'Razorpay Checkout (Verified)',
                amountPaidNow: draft.totalAmount,
                balanceDueAtCafe: 0,
              });
            }
          } catch (verifyErr: unknown) {
            setError(
              verifyErr instanceof Error
                ? verifyErr.message
                : 'Could not verify payment signature.'
            );
          } finally {
            setProcessing(false);
          }
        },
      });

      rzp.on('payment.failed', (resp) => {
        setError(resp?.error?.description || 'Payment failed. Please try again.');
        setProcessing(false);
      });

      rzp.open();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to start Razorpay checkout.'
      );
      setProcessing(false);
    }
  };

  const isPayAtCafe = payOption === 'pay_at_cafe';
  const amountDueNow = isPayAtCafe ? draft.platformFee : draft.totalAmount;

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
                ? 'Pay at Cafe · ₹5 Convenience Fee to Lock Seat'
                : 'Wasdo Instant Checkout'}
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
            disabled={processing}
            aria-label="Close checkout modal"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#D1D5DB] hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0 disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Dynamic Payment Breakdown Banner */}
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
                Convenience fee now:{' '}
                <strong className="text-[#111827]">₹{draft.platformFee}</strong>{' '}
                ({gatewayConfig.wasdoUpiId})
              </span>
              <span className="shrink-0">
                At cafe:{' '}
                <strong className="text-[#111827]">
                  ₹{draft.cafePayoutAmount}
                </strong>
              </span>
            </div>
          ) : (
            <div className="flex items-center justify-between text-[11px] text-[#6B7280] tabular-nums gap-2">
              <span>
                Cafe share:{' '}
                <strong className="text-[#111827]">
                  ₹{draft.cafePayoutAmount}
                </strong>
              </span>
              <span className="shrink-0">
                Wasdo fee:{' '}
                <strong className="text-[#111827]">₹{draft.platformFee}</strong>
              </span>
            </div>
          )}
        </div>

        {/* Scrollable Checkout Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Primary Option Selector: Pay Full Now vs Pay at Cafe (₹5 Convenience Fee Now) */}
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[#374151]">
              Choose how you want to pay
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setPayOption('pay_now');
                  setError('');
                }}
                disabled={processing}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-50 ${
                  !isPayAtCafe
                    ? 'bg-[#111827] text-white border-[#111827]'
                    : 'bg-[#F8F9FA] text-[#111827] border-[#E5E7EB] hover:border-[#111827]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <Wallet className="w-3.5 h-3.5 shrink-0" />
                  <span>Pay Full Now</span>
                </div>
                <p
                  className={`text-[11px] mt-1 font-mono tabular-nums ${
                    !isPayAtCafe ? 'text-[#D1D5DB]' : 'text-[#6B7280]'
                  }`}
                >
                  ₹{draft.totalAmount} total online
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPayOption('pay_at_cafe');
                  setError('');
                }}
                disabled={processing}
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
                  ₹{draft.platformFee} now · ₹{draft.cafePayoutAmount} later
                </p>
              </button>
            </div>
          </div>

          {/* Payment Gateway Switcher (shown when server-side Razorpay keys are configured) */}
          {gatewayConfig.razorpayEnabled && (
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F8F9FA] border border-[#E5E7EB] rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setPaymentMode('razorpay');
                  setError('');
                }}
                className={`min-h-[40px] rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  paymentMode === 'razorpay'
                    ? 'bg-white text-[#111827] border border-[#E5E7EB]'
                    : 'text-[#6B7280] hover:text-[#111827] border border-transparent'
                }`}
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>Razorpay</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPaymentMode('direct_upi');
                  setError('');
                }}
                className={`min-h-[40px] rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  paymentMode === 'direct_upi'
                    ? 'bg-white text-[#111827] border border-[#E5E7EB]'
                    : 'text-[#6B7280] hover:text-[#111827] border border-transparent'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Direct UPI QR</span>
              </button>
            </div>
          )}

          {/* FLOW 1: PAY AT CAFE (Mandatory ₹5 Convenience Fee Now, Cafe Share at Counter) */}
          {isPayAtCafe ? (
            paymentMode === 'razorpay' && gatewayConfig.razorpayEnabled ? (
              <div className="p-4 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-2 text-xs text-[#4B5563]">
                <p className="text-sm font-semibold text-[#111827]">
                  Lock your seats for ₹{draft.platformFee}
                </p>
                <p>
                  Pay only the{' '}
                  <strong className="text-[#111827] font-mono">
                    ₹{draft.platformFee}
                  </strong>{' '}
                  Wasdo convenience fee now via Razorpay to confirm your booking.
                </p>
                <p>
                  Pay the remaining{' '}
                  <strong className="text-[#111827] font-mono">
                    ₹{draft.cafePayoutAmount}
                  </strong>{' '}
                  directly at the {draft.cafe.name} counter when you check in.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="p-3.5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-xl text-xs text-[#374151] space-y-1">
                  <p className="font-semibold text-[#111827]">
                    Pay ₹{draft.cafePayoutAmount} later at {draft.cafe.name}{' '}
                    counter
                  </p>
                  <p className="text-[#6B7280]">
                    To confirm &amp; lock your seats now, pay the ₹
                    {draft.platformFee} Wasdo convenience fee to UPI{' '}
                    <span className="font-mono text-[#111827]">
                      {gatewayConfig.wasdoUpiId}
                    </span>
                    .
                  </p>
                </div>

                <div className="p-4 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl flex flex-col items-center text-center space-y-3">
                  <div>
                    <p className="text-xs text-[#6B7280]">
                      Wasdo Booking Convenience Fee
                    </p>
                    <p className="text-sm font-semibold text-[#111827] mt-0.5 tabular-nums">
                      Pay ₹{draft.platformFee} to {gatewayConfig.wasdoUpiId}
                    </p>
                  </div>

                  {wasdoQrDataUrl && (
                    <div className="p-2.5 bg-white border border-[#E5E7EB] rounded-xl">
                      <img
                        src={wasdoQrDataUrl}
                        alt={`UPI QR code to pay ₹${draft.platformFee} Wasdo convenience fee to ${gatewayConfig.wasdoUpiId}`}
                        className="w-40 h-40"
                      />
                    </div>
                  )}

                  <div className="w-full flex items-center justify-between gap-2 px-3 py-2 bg-white border border-[#E5E7EB] rounded-xl text-xs">
                    <span className="text-[#6B7280] truncate">
                      UPI ID:{' '}
                      <strong className="font-mono text-[#111827]">
                        {gatewayConfig.wasdoUpiId}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy('wasdo-num', gatewayConfig.wasdoUpiId)
                      }
                      className="inline-flex items-center gap-1 font-medium text-[#111827] hover:text-[#4B5563] shrink-0 cursor-pointer"
                    >
                      {copiedKey === 'wasdo-num' ? (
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

                  <a
                    href={wasdoUpiLink}
                    className="w-full min-h-[42px] px-4 py-2 rounded-xl border border-[#111827] bg-white text-xs font-semibold text-[#111827] hover:bg-[#111827] hover:text-white transition-colors inline-flex items-center justify-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>
                      Open UPI App to Pay ₹{draft.platformFee} Convenience Fee
                    </span>
                  </a>
                </div>

                <div>
                  <label
                    htmlFor="pay-later-wasdo-utr"
                    className="block text-xs font-medium text-[#374151] mb-1"
                  >
                    ₹{draft.platformFee} Convenience Fee UTR / UPI Reference *
                  </label>
                  <input
                    id="pay-later-wasdo-utr"
                    type="text"
                    value={wasdoUtr}
                    onChange={(e) => {
                      setWasdoUtr(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder={`Enter 12-digit UTR after paying ₹5 to ${gatewayConfig.wasdoUpiId}`}
                    className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl font-mono text-sm text-[#111827] focus:border-[#111827]"
                  />
                </div>
              </div>
            )
          ) : paymentMode === 'razorpay' && gatewayConfig.razorpayEnabled ? (
            /* FLOW 2A: PAY FULL NOW via Server-Side Razorpay Auto-Split */
            <div className="space-y-4">
              <div className="p-4 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-2 text-xs text-[#4B5563]">
                <p className="text-sm font-semibold text-[#111827]">
                  Single-tap Razorpay Checkout
                </p>
                <p>
                  Pay{' '}
                  <strong className="text-[#111827] font-mono">
                    ₹{draft.totalAmount}
                  </strong>{' '}
                  via UPI, Cards, or Wallets. The order is created and
                  cryptographically verified on the Wasdo server.
                </p>
                <p>
                  ₹{draft.cafePayoutAmount} settles to {draft.cafe.name}
                  {payout?.razorpayAccountId
                    ? ` (Linked Account ${payout.razorpayAccountId})`
                    : ''}{' '}
                  and ₹{draft.platformFee} goes to Wasdo.
                </p>
              </div>
            </div>
          ) : (
            /* FLOW 2B: PAY FULL NOW via Direct UPI (Default: 1 Single Payment for Entire Amount; Optional: 2-Step Split) */
            <div className="space-y-4">
              {(hasCafeUpi || hasCafeBank) && (
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F8F9FA] border border-[#E5E7EB] rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setUpiPayStyle('single_full');
                      setError('');
                    }}
                    className={`min-h-[38px] rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                      upiPayStyle === 'single_full'
                        ? 'bg-white text-[#111827] border border-[#E5E7EB]'
                        : 'text-[#6B7280] hover:text-[#111827] border border-transparent'
                    }`}
                  >
                    1-Pay Full (₹{draft.totalAmount})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUpiPayStyle('split_direct');
                      setUpiStep(1);
                      setError('');
                    }}
                    className={`min-h-[38px] rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                      upiPayStyle === 'split_direct'
                        ? 'bg-white text-[#111827] border border-[#E5E7EB]'
                        : 'text-[#6B7280] hover:text-[#111827] border border-transparent'
                    }`}
                  >
                    Split Directly (2 UPIs)
                  </button>
                </div>
              )}

              {/* SUB-FLOW 1 (DEFAULT): Pay Entire Amount Right Now in ONE Single UPI Scan/Tap */}
              {upiPayStyle === 'single_full' ? (
                <div className="space-y-4">
                  <div className="p-4 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl flex flex-col items-center text-center space-y-3">
                    <div>
                      <p className="text-xs text-[#6B7280]">
                        Scan with GPay, PhonePe, Paytm or BHIM
                      </p>
                      <p className="text-sm font-semibold text-[#111827] mt-0.5 tabular-nums">
                        Pay Full ₹{draft.totalAmount} to Wasdo (
                        {gatewayConfig.wasdoUpiId})
                      </p>
                      <p className="text-[11px] text-[#6B7280] mt-1 tabular-nums">
                        Includes ₹{draft.cafePayoutAmount} for {draft.cafe.name} +
                        ₹{draft.platformFee} Wasdo fee
                      </p>
                    </div>

                    {fullQrDataUrl && (
                      <div className="p-2.5 bg-white border border-[#E5E7EB] rounded-xl">
                        <img
                          src={fullQrDataUrl}
                          alt={`UPI QR code to pay full ₹${draft.totalAmount} to ${gatewayConfig.wasdoUpiId}`}
                          className="w-40 h-40"
                        />
                      </div>
                    )}

                    <div className="w-full flex items-center justify-between gap-2 px-3 py-2 bg-white border border-[#E5E7EB] rounded-xl text-xs">
                      <span className="text-[#6B7280] truncate">
                        UPI ID:{' '}
                        <strong className="font-mono text-[#111827]">
                          {gatewayConfig.wasdoUpiId}
                        </strong>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy('full-wasdo-upi', gatewayConfig.wasdoUpiId)
                        }
                        className="inline-flex items-center gap-1 font-medium text-[#111827] hover:text-[#4B5563] shrink-0 cursor-pointer"
                      >
                        {copiedKey === 'full-wasdo-upi' ? (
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

                    <a
                      href={fullUpiLink}
                      className="w-full min-h-[42px] px-4 py-2 rounded-xl border border-[#111827] bg-white text-xs font-semibold text-[#111827] hover:bg-[#111827] hover:text-white transition-colors inline-flex items-center justify-center gap-1.5 tabular-nums"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open UPI App to Pay ₹{draft.totalAmount} Now</span>
                    </a>
                  </div>

                  <div>
                    <label
                      htmlFor="full-upi-utr"
                      className="block text-xs font-medium text-[#374151] mb-1"
                    >
                      Payment UTR / UPI Reference Number *
                    </label>
                    <input
                      id="full-upi-utr"
                      type="text"
                      value={fullUtr}
                      onChange={(e) => {
                        setFullUtr(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder={`Enter 12-digit UTR after paying ₹${draft.totalAmount}`}
                      className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl font-mono text-sm text-[#111827] focus:border-[#111827]"
                    />
                  </div>
                </div>
              ) : (
                /* SUB-FLOW 2: Direct Split (Step 1: Cafe UPI/Bank, Step 2: ₹5 Wasdo Fee) */
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setUpiStep(1);
                        setError('');
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        upiStep === 1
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
                          setUpiStep(2);
                          setError('');
                        }
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-colors ${
                        upiStep === 2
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

                  {/* STEP 1: Pay Gaming Cafe directly via linked UPI or Bank */}
                  {upiStep === 1 && (
                    <div className="space-y-4">
                      {hasCafeUpi ? (
                        <div className="p-4 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl flex flex-col items-center text-center space-y-3">
                          <div>
                            <p className="text-xs text-[#6B7280]">
                              Scan with GPay, PhonePe, Paytm or BHIM
                            </p>
                            <p className="text-sm font-semibold text-[#111827] mt-0.5">
                              Pay ₹{draft.cafePayoutAmount} to{' '}
                              {payout.accountHolderName || draft.cafe.name}
                            </p>
                          </div>

                          {cafeQrDataUrl && (
                            <div className="p-2.5 bg-white border border-[#E5E7EB] rounded-xl">
                              <img
                                src={cafeQrDataUrl}
                                alt={`UPI QR code to pay ₹${draft.cafePayoutAmount} to ${draft.cafe.name}`}
                                className="w-40 h-40"
                              />
                            </div>
                          )}

                          <div className="w-full flex items-center justify-between gap-2 px-3 py-2 bg-white border border-[#E5E7EB] rounded-xl text-xs">
                            <span className="font-mono text-[#111827] truncate">
                              {normalizeUpiVpa(cafeUpiTarget)}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleCopy('cafe-upi', cafeUpiTarget)
                              }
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

                          <a
                            href={cafeUpiLink}
                            className="w-full min-h-[42px] px-4 py-2 rounded-xl border border-[#111827] bg-white text-xs font-semibold text-[#111827] hover:bg-[#111827] hover:text-white transition-colors inline-flex items-center justify-center gap-1.5"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>
                              Open UPI App to Pay ₹{draft.cafePayoutAmount}
                            </span>
                          </a>
                        </div>
                      ) : hasCafeBank && payout?.bankAccountNumber ? (
                        <div className="p-4 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-2.5 text-xs">
                          <p className="text-sm font-semibold text-[#111827]">
                            Transfer ₹{draft.cafePayoutAmount} to Cafe Bank
                            Account (IMPS/UPI)
                          </p>
                          <div className="space-y-1.5 bg-white border border-[#E5E7EB] rounded-xl p-3">
                            <div className="flex justify-between gap-2">
                              <span className="text-[#6B7280]">
                                Account Holder
                              </span>
                              <span className="font-medium text-[#111827]">
                                {payout.accountHolderName}
                              </span>
                            </div>
                            <div className="flex justify-between gap-2 items-center">
                              <span className="text-[#6B7280]">
                                Account No.
                              </span>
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
                            {payout.bankName && (
                              <div className="flex justify-between gap-2">
                                <span className="text-[#6B7280]">Bank</span>
                                <span className="text-[#111827]">
                                  {payout.bankName}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      ) : null}

                      <div>
                        <label
                          htmlFor="cafe-utr-input"
                          className="block text-xs font-medium text-[#374151] mb-1"
                        >
                          Cafe Payment UTR / UPI Reference Number *
                        </label>
                        <input
                          id="cafe-utr-input"
                          type="text"
                          value={cafeUtr}
                          onChange={(e) => {
                            setCafeUtr(e.target.value);
                            if (error) setError('');
                          }}
                          placeholder="e.g. 432819450123 (12-digit UTR from UPI app)"
                          className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl font-mono text-sm text-[#111827] focus:border-[#111827]"
                        />
                      </div>
                    </div>
                  )}

                  {/* STEP 2: Pay ₹5 Wasdo Booking Fee to 8248014569@ptyes */}
                  {upiStep === 2 && (
                    <div className="space-y-4">
                      <div className="p-4 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl flex flex-col items-center text-center space-y-3">
                        <div>
                          <p className="text-xs text-[#6B7280]">
                            Wasdo Platform Booking Fee
                          </p>
                          <p className="text-sm font-semibold text-[#111827] mt-0.5 tabular-nums">
                            Pay ₹{draft.platformFee} to{' '}
                            {gatewayConfig.wasdoUpiId}
                          </p>
                        </div>

                        {wasdoQrDataUrl && (
                          <div className="p-2.5 bg-white border border-[#E5E7EB] rounded-xl">
                            <img
                              src={wasdoQrDataUrl}
                              alt={`UPI QR code to pay ₹${draft.platformFee} Wasdo booking fee to ${gatewayConfig.wasdoUpiId}`}
                              className="w-40 h-40"
                            />
                          </div>
                        )}

                        <div className="w-full grid grid-cols-1 gap-2">
                          <div className="flex items-center justify-between gap-2 px-3 py-2 bg-white border border-[#E5E7EB] rounded-xl text-xs">
                            <span className="text-[#6B7280] truncate">
                              UPI ID:{' '}
                              <strong className="font-mono text-[#111827]">
                                {gatewayConfig.wasdoUpiId}
                              </strong>
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleCopy(
                                  'wasdo-num',
                                  gatewayConfig.wasdoUpiId
                                )
                              }
                              className="inline-flex items-center gap-1 font-medium text-[#111827] hover:text-[#4B5563] shrink-0 cursor-pointer"
                            >
                              {copiedKey === 'wasdo-num' ? (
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

                        <a
                          href={wasdoUpiLink}
                          className="w-full min-h-[42px] px-4 py-2 rounded-xl border border-[#111827] bg-white text-xs font-semibold text-[#111827] hover:bg-[#111827] hover:text-white transition-colors inline-flex items-center justify-center gap-1.5"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>
                            Open UPI App to Pay ₹{draft.platformFee} Fee
                          </span>
                        </a>
                      </div>

                      <div>
                        <label
                          htmlFor="wasdo-utr-input"
                          className="block text-xs font-medium text-[#374151] mb-1"
                        >
                          ₹{draft.platformFee} Wasdo Fee UTR / UPI Reference
                          Number *
                        </label>
                        <input
                          id="wasdo-utr-input"
                          type="text"
                          value={wasdoUtr}
                          onChange={(e) => {
                            setWasdoUtr(e.target.value);
                            if (error) setError('');
                          }}
                          placeholder={`Enter 12-digit UTR after paying ₹5 to ${gatewayConfig.wasdoUpiId}`}
                          className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl font-mono text-sm text-[#111827] focus:border-[#111827]"
                        />
                      </div>
                    </div>
                  )}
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
          {paymentMode === 'razorpay' && gatewayConfig.razorpayEnabled ? (
            <button
              type="button"
              onClick={handleRazorpayCheckout}
              disabled={processing}
              className="w-full h-12 rounded-xl bg-[#111827] text-white text-sm font-semibold hover:bg-[#1F2937] active:scale-[0.99] transition-all cursor-pointer disabled:opacity-60 tabular-nums"
            >
              {processing
                ? 'Opening Razorpay...'
                : isPayAtCafe
                  ? `Pay ₹${draft.platformFee} Convenience Fee & Confirm`
                  : `Pay ₹${amountDueNow} with Razorpay`}
            </button>
          ) : isPayAtCafe ? (
            <button
              type="button"
              onClick={handleConfirmPayAtCafeUpi}
              className="w-full h-12 rounded-xl bg-[#111827] text-white text-sm font-semibold hover:bg-[#1F2937] active:scale-[0.99] transition-all cursor-pointer tabular-nums"
            >
              Confirm ₹{draft.platformFee} Fee &amp; Lock Seats
            </button>
          ) : upiPayStyle === 'single_full' ? (
            <button
              type="button"
              onClick={handleConfirmSingleFullUpi}
              className="w-full h-12 rounded-xl bg-[#111827] text-white text-sm font-semibold hover:bg-[#1F2937] active:scale-[0.99] transition-all cursor-pointer tabular-nums"
            >
              Confirm ₹{draft.totalAmount} Payment &amp; Issue Pass
            </button>
          ) : upiStep === 1 ? (
            <button
              type="button"
              onClick={handleNextUpiStep}
              disabled={!hasCafeUpi && !hasCafeBank}
              className="w-full h-12 rounded-xl bg-[#111827] text-white text-sm font-semibold hover:bg-[#1F2937] active:scale-[0.99] transition-all cursor-pointer disabled:opacity-50"
            >
              I&apos;ve Paid ₹{draft.cafePayoutAmount} to Cafe → Pay ₹
              {draft.platformFee} Fee
            </button>
          ) : (
            <button
              type="button"
              onClick={handleConfirmDirectSplitUpi}
              className="w-full h-12 rounded-xl bg-[#111827] text-white text-sm font-semibold hover:bg-[#1F2937] active:scale-[0.99] transition-all cursor-pointer"
            >
              Confirm ₹{draft.platformFee} Fee &amp; Issue Booking Pass
            </button>
          )}

          <p className="text-[11px] text-[#6B7280] flex items-center justify-center gap-1.5">
            <Lock className="w-3 h-3" aria-hidden="true" />
            <span>
              {paymentMode === 'razorpay' && gatewayConfig.razorpayEnabled
                ? 'Verified via server-side Razorpay Orders API'
                : isPayAtCafe
                  ? `₹${draft.platformFee} locks your seat · Pay ₹${draft.cafePayoutAmount} at cafe counter`
                  : upiPayStyle === 'single_full'
                    ? `1-tap UPI to ${gatewayConfig.wasdoUpiId} · ₹${draft.cafePayoutAmount} settled to cafe`
                    : 'Direct NPCI UPI split · Zero intermediary hold'}
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
