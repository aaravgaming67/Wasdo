import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Lock,
  Share2,
  Smartphone,
  Users,
  X,
} from 'lucide-react';
import type {
  BookingPaymentStatus,
  PaymentMethodType,
  SquadSplit,
  SquadSplitTargetMode,
} from '../types/wasdo';
import type { PendingBookingDraft } from './CafeDetailBooking';
import {
  buildSampleCafeUpiId,
  buildSquadShareUrl,
  buildUpiDeepLink,
  calculatePerPersonSplitAmount,
  generateUniqueBookingRef,
  isValidUpiOrMobile,
  normalizeUpiVpa,
} from '../lib/payments';

export interface CompletedPaymentResult {
  paymentId: string;
  paymentMode: 'direct_upi' | 'pay_at_cafe';
  paymentMethod: PaymentMethodType;
  paymentStatus: BookingPaymentStatus;
  paymentDetail: string;
  amountPaidNow: number;
  balanceDueAtCafe: number;
  cafePaymentUtr?: string;
  squadSplitId?: string;
}

interface UpiCheckoutModalProps {
  draft: PendingBookingDraft;
  currentUserName?: string;
  onClose: () => void;
  onPaymentSuccess: (result: CompletedPaymentResult) => Promise<void> | void;
  onCreateSquadSplit?: (params: {
    draft: PendingBookingDraft;
    squadSize: number;
    splitTargetMode: SquadSplitTargetMode;
    targetUpiId: string;
    targetPayeeName: string;
    creatorPaid: boolean;
  }) => Promise<SquadSplit>;
  onOpenLiveSquadSplit?: (split: SquadSplit) => void;
}

export function UpiCheckoutModal({
  draft,
  currentUserName = 'Host',
  onClose,
  onPaymentSuccess,
  onCreateSquadSplit,
  onOpenLiveSquadSplit,
}: UpiCheckoutModalProps) {
  const payout = draft.cafe.payoutDetails;
  const cafeUpiId = useMemo(
    () =>
      normalizeUpiVpa(
        payout?.upiId?.trim() || buildSampleCafeUpiId(draft.cafe.name)
      ),
    [payout?.upiId, draft.cafe.name]
  );
  const payeeName = payout?.accountHolderName?.trim() || draft.cafe.name;
  const bookingRef = useMemo(() => generateUniqueBookingRef('WSD'), []);
  const seatSummary = draft.selectedSeats.join(', ');

  const exactAmountStr = useMemo(
    () => Math.max(1, Number(draft.totalAmount)).toFixed(2),
    [draft.totalAmount]
  );

  const upiDeepLink = useMemo(
    () =>
      buildUpiDeepLink({
        upiTarget: cafeUpiId,
        payeeName,
        amountInr: draft.totalAmount,
        transactionRef: bookingRef,
        note: `Wasdo ${draft.cafe.name} ${seatSummary} ${draft.date}`,
      }),
    [cafeUpiId, payeeName, draft.totalAmount, bookingRef, draft.cafe.name, seatSummary, draft.date]
  );

  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrError, setQrError] = useState(false);
  const [utrInput, setUtrInput] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [desktopUpiHint, setDesktopUpiHint] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Squad UPI Split state
  const suggestedSquad = Math.max(
    2,
    Math.min(12, Math.round(draft.suggestedSquadSize || 2))
  );
  const [splitExpanded, setSplitExpanded] = useState(
    (draft.suggestedSquadSize || 1) >= 2
  );
  const [squadSize, setSquadSize] = useState(suggestedSquad);
  const [splitTargetMode, setSplitTargetMode] =
    useState<SquadSplitTargetMode>('cafe');
  const [hostUpiInput, setHostUpiInput] = useState('');
  const [splitQrDataUrl, setSplitQrDataUrl] = useState('');
  const [copiedSplitLink, setCopiedSplitLink] = useState(false);
  const [createdSquadSplit, setCreatedSquadSplit] =
    useState<SquadSplit | null>(null);
  const [creatingSquad, setCreatingSquad] = useState(false);
  const [squadError, setSquadError] = useState('');

  const perPersonAmount = useMemo(
    () => calculatePerPersonSplitAmount(draft.totalAmount, squadSize),
    [draft.totalAmount, squadSize]
  );

  const splitTargetUpi = useMemo(() => {
    if (splitTargetMode === 'host') {
      const cleaned = hostUpiInput.trim();
      return isValidUpiOrMobile(cleaned) ? normalizeUpiVpa(cleaned) : '';
    }
    return cafeUpiId;
  }, [splitTargetMode, hostUpiInput, cafeUpiId]);

  const splitUpiDeepLink = useMemo(() => {
    if (!splitTargetUpi) return '';
    return buildUpiDeepLink({
      upiTarget: splitTargetUpi,
      payeeName: splitTargetMode === 'host' ? currentUserName : payeeName,
      amountInr: perPersonAmount,
      transactionRef: `${bookingRef}S`,
      note: `Wasdo Split ${draft.cafe.name} (${squadSize}P)`,
    });
  }, [
    splitTargetUpi,
    splitTargetMode,
    currentUserName,
    payeeName,
    perPersonAmount,
    bookingRef,
    draft.cafe.name,
    squadSize,
  ]);

  useEffect(() => {
    let active = true;
    setQrError(false);
    QRCode.toDataURL(upiDeepLink, {
      width: 240,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#111827',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrError(true);
      });

    return () => {
      active = false;
    };
  }, [upiDeepLink]);

  useEffect(() => {
    if (!splitExpanded || !splitUpiDeepLink) {
      setSplitQrDataUrl('');
      return;
    }
    let active = true;
    QRCode.toDataURL(splitUpiDeepLink, {
      width: 180,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#111827', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setSplitQrDataUrl(url);
      })
      .catch(() => {
        if (active) setSplitQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [splitExpanded, splitUpiDeepLink]);

  const handleCopyPaymentLink = async () => {
    try {
      await navigator.clipboard.writeText(upiDeepLink);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setError('Clipboard permission blocked. Scan the QR code or use the UPI button above.');
    }
  };

  const handleCopySplitUpiLink = async () => {
    if (!splitUpiDeepLink) {
      setSquadError('Enter your valid UPI ID or 10-digit mobile number first.');
      return;
    }
    try {
      await navigator.clipboard.writeText(splitUpiDeepLink);
      setCopiedSplitLink(true);
      window.setTimeout(() => setCopiedSplitLink(false), 2000);
    } catch {
      setSquadError('Clipboard permission blocked.');
    }
  };

  const handleCreateLiveSquad = async () => {
    if (!onCreateSquadSplit) return;
    setSquadError('');

    if (splitTargetMode === 'host' && !isValidUpiOrMobile(hostUpiInput)) {
      setSquadError('Enter your valid UPI ID or 10-digit mobile number for friends to pay you.');
      return;
    }

    const finalTargetUpi = splitTargetMode === 'host' ? normalizeUpiVpa(hostUpiInput) : cafeUpiId;
    const finalPayee = splitTargetMode === 'host' ? currentUserName : payeeName;

    setCreatingSquad(true);
    try {
      const created = await onCreateSquadSplit({
        draft,
        squadSize,
        splitTargetMode,
        targetUpiId: finalTargetUpi,
        targetPayeeName: finalPayee,
        creatorPaid: splitTargetMode === 'host' || Boolean(utrInput.trim()),
      });
      setCreatedSquadSplit(created);
      try {
        await navigator.clipboard.writeText(buildSquadShareUrl(created.id));
        setCopiedSplitLink(true);
        window.setTimeout(() => setCopiedSplitLink(false), 2500);
      } catch {
        // Clipboard optional
      }
    } catch (err) {
      setSquadError(
        err instanceof Error ? err.message : 'Could not create live squad split link.'
      );
    } finally {
      setCreatingSquad(false);
    }
  };

  const handleUpiLinkClick = () => {
    const isMobile =
      typeof navigator !== 'undefined' &&
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    if (!isMobile) {
      setDesktopUpiHint(
        'On a laptop or desktop, scan the QR code below using GPay, PhonePe, Paytm, or BHIM on your phone.'
      );
    } else {
      setDesktopUpiHint(null);
    }
  };

  const handleConfirmPaid = async () => {
    const cleanedUtr = utrInput.trim();
    if (cleanedUtr && !/^[A-Za-z0-9]{6,32}$/.test(cleanedUtr)) {
      setError('Enter a valid UTR / UPI Reference ID (6–32 alphanumeric characters) or leave it blank.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      await onPaymentSuccess({
        paymentId: bookingRef,
        paymentMode: 'direct_upi',
        paymentMethod: 'upi',
        paymentStatus: 'pending_verification',
        paymentDetail: `Direct Fixed-Amount UPI to ${draft.cafe.name} (${cafeUpiId})`,
        amountPaidNow: draft.totalAmount,
        balanceDueAtCafe: 0,
        cafePaymentUtr: cleanedUtr || undefined,
        squadSplitId: createdSquadSplit?.id,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="wasdo-upi-checkout-title"
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-lg bg-white border border-[#E5E7EB] rounded-t-3xl sm:rounded-2xl overflow-hidden max-h-[94vh] flex flex-col">
        {/* Top White Minimalist Header */}
        <div className="px-5 py-4 bg-white border-b border-[#E5E7EB] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs text-[#6B7280] truncate">
              Direct Fixed-Amount UPI Checkout
            </p>
            <h2
              id="wasdo-upi-checkout-title"
              className="text-base sm:text-lg font-bold tracking-tight text-[#111827] truncate"
            >
              {draft.cafe.name}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close UPI checkout"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#6B7280] hover:text-[#111827] hover:bg-[#F8F9FA] transition-colors cursor-pointer shrink-0 disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Checkout Body */}
        <div className="p-5 space-y-5 overflow-y-auto bg-white">
          {/* Locked Amount Read-Only Badge + Cafe, UPI ID & Ref Summary */}
          <div className="p-4 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E5E7EB]">
              <div>
                <p className="text-xs text-[#6B7280]">Total Payable</p>
                <p className="text-xs text-[#374151] mt-0.5 tabular-nums">
                  ₹{draft.cafePayoutAmount} stations/snacks + ₹{draft.platformFee} Wasdo convenience fee
                </p>
              </div>
              <div
                aria-label={`Locked payment amount ₹${exactAmountStr}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#111827] text-[#111827] font-mono text-base font-bold tabular-nums select-none shrink-0"
              >
                <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>₹{exactAmountStr} Locked</span>
              </div>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
              <div>
                <dt className="text-[#6B7280]">Cafe / Payee Name</dt>
                <dd className="mt-0.5 font-semibold text-[#111827] truncate">
                  {draft.cafe.name}
                  {payeeName !== draft.cafe.name ? ` (${payeeName})` : ''}
                </dd>
              </div>
              <div>
                <dt className="text-[#6B7280]">Cafe UPI ID (VPA)</dt>
                <dd className="mt-0.5 font-mono font-semibold text-[#111827] truncate">
                  {cafeUpiId}
                </dd>
              </div>
              <div>
                <dt className="text-[#6B7280]">Booking Reference (tr)</dt>
                <dd className="mt-0.5 font-mono font-semibold text-[#111827] tabular-nums">
                  {bookingRef}
                </dd>
              </div>
              <div>
                <dt className="text-[#6B7280]">Stations &amp; Slot</dt>
                <dd className="mt-0.5 font-mono text-[#111827] truncate tabular-nums">
                  {seatSummary} · {draft.durationHours}h ({draft.timeSlot})
                </dd>
              </div>
            </dl>
          </div>

          {/* Primary Mobile Deep-Link CTA + Copy Link */}
          <div className="space-y-2.5">
            <a
              href={upiDeepLink}
              target="_top"
              onClick={handleUpiLinkClick}
              className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#111827] text-white text-sm font-semibold hover:bg-[#1F2937] active:scale-[0.99] transition-all inline-flex items-center justify-center gap-2 tabular-nums"
            >
              <ExternalLink className="w-4 h-4 shrink-0" />
              <span>Pay ₹{exactAmountStr} via UPI App</span>
            </a>

            <button
              type="button"
              onClick={handleCopyPaymentLink}
              className="w-full min-h-[42px] px-4 py-2 rounded-xl border border-[#E5E7EB] bg-white text-xs sm:text-sm font-medium text-[#111827] hover:border-[#111827] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {copiedLink ? (
                <>
                  <Check className="w-4 h-4 shrink-0" />
                  <span>Payment Link Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 shrink-0" />
                  <span>Copy Payment Link</span>
                </>
              )}
            </button>

            {desktopUpiHint && (
              <p className="text-xs text-[#374151] bg-[#F8F9FA] border border-[#E5E7EB] rounded-xl p-3 leading-relaxed">
                {desktopUpiHint}
              </p>
            )}
          </div>

          {/* Scannable Dynamic UPI QR Code */}
          <div className="p-4 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl flex flex-col sm:flex-row items-center gap-4">
            <div className="p-2.5 bg-white border border-[#E5E7EB] rounded-xl shrink-0">
              {qrDataUrl && !qrError ? (
                <img
                  src={qrDataUrl}
                  alt={`UPI QR code to pay ₹${exactAmountStr} to ${draft.cafe.name}`}
                  className="w-36 h-36 block"
                />
              ) : (
                <div className="w-36 h-36 flex items-center justify-center text-xs text-[#6B7280] text-center px-2">
                  {qrError ? 'QR unavailable — use Copy Payment Link' : 'Generating QR...'}
                </div>
              )}
            </div>

            <div className="space-y-1.5 text-center sm:text-left">
              <p className="text-sm font-semibold text-[#111827] inline-flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-[#4B5563]" aria-hidden="true" />
                <span>Scan with any UPI App</span>
              </p>
              <p className="text-xs text-[#4B5563] leading-relaxed">
                On desktop or laptop, scan with Google Pay, PhonePe, Paytm, or
                BHIM. Amount is locked to{' '}
                <strong className="font-mono text-[#111827] tabular-nums">
                  ₹{exactAmountStr}
                </strong>{' '}
                automatically.
              </p>
              <p className="text-[11px] font-mono text-[#6B7280] break-all">
                Ref: {bookingRef}
              </p>
            </div>
          </div>

          {/* Optional UTR Input */}
          <div>
            <label
              htmlFor="upi-utr-input"
              className="block text-xs font-medium text-[#374151] mb-1"
            >
              UPI Transaction / UTR ID (Optional)
            </label>
            <input
              id="upi-utr-input"
              type="text"
              value={utrInput}
              onChange={(e) => {
                setUtrInput(e.target.value);
                if (error) setError('');
              }}
              placeholder="Optional: 12-digit UTR for instant counter check"
              className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl font-mono text-sm text-[#111827] focus:border-[#111827]"
            />
          </div>

          {/* Squad Sharing — Split UPI Bill */}
          <div className="bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setSplitExpanded((v) => !v)}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/60 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Users className="w-4 h-4 text-[#111827] shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-semibold text-[#111827]">
                    Split UPI with Squad
                  </p>
                  <p className="text-[11px] text-[#6B7280] font-mono tabular-nums truncate">
                    ₹{draft.totalAmount} ÷ {squadSize} = ₹{perPersonAmount.toFixed(2)} each
                  </p>
                </div>
              </div>
              {splitExpanded ? (
                <ChevronUp className="w-4 h-4 text-[#6B7280] shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#6B7280] shrink-0" />
              )}
            </button>

            {splitExpanded && (
              <div className="px-4 pb-4 pt-3 border-t border-[#E5E7EB] space-y-3 bg-white">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#374151]">
                    Squad Size
                  </span>
                  <div className="flex items-center gap-1.5">
                    {[2, 3, 4, 5, 6].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setSquadSize(n)}
                        className={`h-8 px-2.5 rounded-lg border font-mono text-xs font-semibold cursor-pointer ${
                          squadSize === n
                            ? 'bg-[#111827] text-white border-[#111827]'
                            : 'bg-white text-[#111827] border-[#E5E7EB] hover:border-[#111827]'
                        }`}
                      >
                        {n}P
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setSquadSize((n) => Math.min(12, n + 1))}
                      disabled={squadSize >= 12}
                      className="h-8 px-2.5 rounded-lg border border-[#E5E7EB] bg-white font-mono text-xs text-[#111827] hover:border-[#111827] disabled:opacity-40 cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSplitTargetMode('cafe');
                      setSquadError('');
                    }}
                    className={`p-2.5 rounded-xl border text-left cursor-pointer ${
                      splitTargetMode === 'cafe'
                        ? 'bg-[#F8F9FA] border-[#111827]'
                        : 'bg-white border-[#E5E7EB]'
                    }`}
                  >
                    <p className="text-xs font-semibold text-[#111827]">
                      Friends Pay Cafe UPI
                    </p>
                    <p className="text-[11px] font-mono text-[#6B7280] truncate">
                      {cafeUpiId}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSplitTargetMode('host');
                      setSquadError('');
                    }}
                    className={`p-2.5 rounded-xl border text-left cursor-pointer ${
                      splitTargetMode === 'host'
                        ? 'bg-[#F8F9FA] border-[#111827]'
                        : 'bg-white border-[#E5E7EB]'
                    }`}
                  >
                    <p className="text-xs font-semibold text-[#111827]">
                      Friends Pay My UPI
                    </p>
                    <p className="text-[11px] text-[#6B7280] truncate">
                      You collect shares
                    </p>
                  </button>
                </div>

                {splitTargetMode === 'host' && (
                  <div>
                    <input
                      type="text"
                      value={hostUpiInput}
                      onChange={(e) => {
                        setHostUpiInput(e.target.value);
                        if (squadError) setSquadError('');
                      }}
                      placeholder="Your UPI ID (e.g. name@okicici) or 10-digit mobile"
                      className="w-full h-10 px-3 bg-white border border-[#E5E7EB] rounded-xl font-mono text-xs text-[#111827] focus:border-[#111827]"
                    />
                  </div>
                )}

                {splitQrDataUrl && (
                  <div className="p-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-xl flex items-center gap-3">
                    <img
                      src={splitQrDataUrl}
                      alt={`Split QR ₹${perPersonAmount.toFixed(2)}`}
                      className="w-20 h-20 bg-white p-1 border border-[#E5E7EB] rounded-lg shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="text-xs font-semibold text-[#111827] tabular-nums">
                        ₹{perPersonAmount.toFixed(2)} per friend
                      </p>
                      <button
                        type="button"
                        onClick={() => void handleCopySplitUpiLink()}
                        className="h-8 px-3 rounded-lg border border-[#E5E7EB] bg-white text-[11px] font-medium text-[#111827] hover:border-[#111827] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>
                          {copiedSplitLink ? 'Copied!' : 'Copy Split UPI Link'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {onCreateSquadSplit && (
                  <div className="flex flex-wrap items-center gap-2">
                    {!createdSquadSplit ? (
                      <button
                        type="button"
                        disabled={creatingSquad}
                        onClick={() => void handleCreateLiveSquad()}
                        className="w-full h-10 px-3 rounded-xl border border-[#111827] bg-white text-xs font-semibold text-[#111827] hover:bg-[#F8F9FA] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>
                          {creatingSquad
                            ? 'Creating Live Squad Link...'
                            : 'Create Live Squad Invite & Payment Tracker'}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenLiveSquadSplit?.(createdSquadSplit)}
                        className="w-full h-10 px-3 rounded-xl bg-[#111827] text-white text-xs font-semibold hover:bg-[#1F2937] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>
                          Squad Link Copied — Open Live Split Tracker
                        </span>
                      </button>
                    )}
                  </div>
                )}

                {squadError && (
                  <p className="text-xs font-medium text-[#B91C1C]">
                    {squadError}
                  </p>
                )}
              </div>
            )}
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C]">
              {error}
            </p>
          )}
        </div>

        {/* Footer Confirm Action */}
        <div className="p-5 border-t border-[#E5E7EB] bg-[#F8F9FA] space-y-2">
          <button
            type="button"
            onClick={handleConfirmPaid}
            disabled={submitting}
            className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#111827] text-white text-sm font-semibold hover:bg-[#1F2937] active:scale-[0.99] transition-all cursor-pointer disabled:opacity-60 tabular-nums"
          >
            {submitting
              ? 'Locking Seats & Issuing Pass...'
              : 'I Have Paid — Confirm Booking'}
          </button>

          <p className="text-[11px] text-[#6B7280] text-center tabular-nums">
            Marks booking Pending Verification, locks seats ({seatSummary}) on
            the floor map, and issues your Wasdo pass.
          </p>
        </div>
      </div>
    </div>
  );
}
