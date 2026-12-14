import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, Clock, Users, X, XCircle } from 'lucide-react';
import type { Booking } from '../types/wasdo';
import {
  buildPassCheckInUrl,
  formatDeadlineTime,
  getBookingNoShowDeadline,
  NO_SHOW_GRACE_MINUTES,
} from '../lib/weeks';

interface BookingPassModalProps {
  booking: Booking;
  onClose: () => void;
  onViewAllPasses?: () => void;
  onOpenSquadSplit?: (booking: Booking) => void;
}

const SNACK_STATUS_LABELS: Record<Booking['snackStatus'], string> = {
  none: 'No snacks ordered',
  pending: 'Queued for seat delivery',
  preparing: 'Preparing in cafe kitchen',
  delivered: 'Delivered to seat',
};

const BOOKING_STATUS_LABELS: Record<Booking['bookingStatus'], string> = {
  confirmed: 'Confirmed',
  'checked-in': 'Checked In',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export function BookingPassModal({
  booking,
  onClose,
  onViewAllPasses,
  onOpenSquadSplit,
}: BookingPassModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const checkInUrl = buildPassCheckInUrl(booking);
  const noShowDeadline = getBookingNoShowDeadline(booking);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(checkInUrl, {
      width: 240,
      margin: 1,
      color: { dark: '#111827', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [checkInUrl]);

  const isCancelled = booking.bookingStatus === 'cancelled';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-pass-title"
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-md bg-white border border-[#E5E7EB] rounded-t-3xl sm:rounded-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            {isCancelled ? (
              <XCircle className="w-5 h-5 text-[#B91C1C] shrink-0" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-[#111827] shrink-0" />
            )}
            <div>
              <h2
                id="booking-pass-title"
                className="text-base font-semibold text-[#111827]"
              >
                Wasdo Booking Pass
              </h2>
              <p className="text-xs text-[#6B7280]">
                Status: {BOOKING_STATUS_LABELS[booking.bookingStatus]}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking pass"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#6B7280] hover:text-[#111827] hover:bg-[#F8F9FA] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Pass Body */}
        <div className="p-5 overflow-y-auto space-y-5">
          {/* QR & Pass Code Block */}
          <div className="p-4 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs text-[#6B7280]">Scan at front desk</p>
                <p className="mt-1 font-mono text-2xl font-bold tracking-tight text-[#111827] tabular-nums">
                  {booking.passCode}
                </p>
                <p className="mt-1.5 text-sm font-semibold text-[#111827] truncate">
                  {booking.cafeName}
                </p>
                <p className="text-xs text-[#6B7280] truncate">
                  {booking.cafeLocation}
                </p>
              </div>
              <div className="p-2 bg-white border border-[#E5E7EB] rounded-xl shrink-0">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`Check-in QR code for pass ${booking.passCode}`}
                    className="w-24 h-24 block"
                  />
                ) : (
                  <div className="w-24 h-24 bg-[#F8F9FA] flex items-center justify-center text-[10px] font-mono text-[#6B7280]">
                    {booking.passCode}
                  </div>
                )}
              </div>
            </div>

            <p className="text-[11px] text-[#6B7280] leading-relaxed border-t border-[#E5E7EB] pt-2.5">
              When {booking.cafeName} scans this QR code (or enters{' '}
              <span className="font-mono font-semibold text-[#111827]">
                {booking.passCode}
              </span>
              ), it opens your Wasdo Check-In card to confirm your seats, snack
              order, and payment before marking you Checked In.
            </p>
          </div>

          {/* 15-Minute Check-In Deadline Notice */}
          {booking.bookingStatus === 'confirmed' && noShowDeadline && (
            <div className="px-4 py-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-xl flex items-start gap-2.5">
              <Clock className="w-4 h-4 text-[#111827] shrink-0 mt-0.5" />
              <p className="text-xs text-[#374151] leading-relaxed">
                Arrive &amp; check in by{' '}
                <span className="font-mono font-semibold text-[#111827] tabular-nums">
                  {formatDeadlineTime(noShowDeadline)}
                </span>{' '}
                ({NO_SHOW_GRACE_MINUTES}-minute grace window). Bookings with no
                check-in within {NO_SHOW_GRACE_MINUTES} minutes are{' '}
                <span className="font-semibold text-[#111827]">
                  automatically cancelled
                </span>{' '}
                and seats are released.
              </p>
            </div>
          )}

          {isCancelled && (
            <div className="px-4 py-3 bg-[#FEF2F2] border border-[#FECACA] rounded-xl">
              <p className="text-xs font-medium text-[#B91C1C]">
                This booking was cancelled and the reserved stations ({booking.seatAssigned}) have been released.
              </p>
            </div>
          )}

          {/* Station & Schedule Details */}
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3.5 text-sm">
            <div>
              <dt className="text-xs text-[#6B7280]">Assigned Seat</dt>
              <dd className="mt-0.5 font-mono font-semibold text-[#111827]">
                {booking.seatAssigned}
                {booking.quantity > 1 ? ` (×${booking.quantity})` : ''}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#6B7280]">Gamer</dt>
              <dd className="mt-0.5 font-medium text-[#111827] truncate">
                {booking.gamerName}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-xs text-[#6B7280]">Station</dt>
              <dd className="mt-0.5 font-medium text-[#111827]">
                {booking.stationLabel}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#6B7280]">Date &amp; Slot</dt>
              <dd className="mt-0.5 font-mono text-xs font-medium text-[#111827] tabular-nums">
                {booking.date} · {booking.timeSlot}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#6B7280]">Duration</dt>
              <dd className="mt-0.5 font-mono text-xs font-medium text-[#111827] tabular-nums">
                {booking.durationHours}{' '}
                {booking.durationHours === 1 ? 'hour' : 'hours'}
              </dd>
            </div>
          </dl>

          {/* In-Seat Snacks Breakdown */}
          {booking.snacks.length > 0 && (
            <div className="pt-4 border-t border-[#E5E7EB] space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-xs font-semibold text-[#111827]">
                  In-Seat Snacks
                </h3>
                <span className="text-xs text-[#6B7280]">
                  {SNACK_STATUS_LABELS[booking.snackStatus]}
                </span>
              </div>
              {booking.snacks.map((item) => (
                <div
                  key={item.snackId}
                  className="flex items-center justify-between text-xs sm:text-sm"
                >
                  <span className="text-[#374151]">
                    {item.quantity} × {item.name}
                  </span>
                  <span className="font-mono text-[#111827] tabular-nums">
                    ₹{item.price * item.quantity}
                  </span>
                </div>
              ))}
              {booking.loyaltyRewardSnackName &&
                (booking.loyaltyDiscountAmount ?? 0) > 0 && (
                  <div className="flex items-center justify-between text-xs sm:text-sm font-medium text-[#111827] pt-1">
                    <span>
                      Loyalty Free Snack ({booking.loyaltyRewardSnackName})
                    </span>
                    <span className="font-mono tabular-nums">
                      −₹{booking.loyaltyDiscountAmount}
                    </span>
                  </div>
                )}
            </div>
          )}

          {/* Payment Receipt */}
          {(() => {
            const cafeShare =
              booking.cafePayoutAmount ??
              booking.stationSubtotal + booking.snacksSubtotal;
            const fee = booking.platformFee ?? 5;
            const isPayAtCafe =
              booking.paymentMode === 'pay_at_cafe' &&
              (booking.balanceDueAtCafe ?? cafeShare) > 0;
            const hasOnlinePrepayment =
              Boolean(booking.platformFeeUtr) || !isPayAtCafe;
            const paidNow = hasOnlinePrepayment
              ? booking.amountPaidNow ?? (isPayAtCafe ? fee : booking.totalAmount)
              : 0;
            const dueAtCafe =
              booking.balanceDueAtCafe ?? (isPayAtCafe ? cafeShare : 0);
            const paymentStatusLabel = isPayAtCafe
              ? booking.cafeBalanceSettled
                ? 'Paid at Counter'
                : 'Pay at Cafe'
              : booking.paymentStatus === 'paid'
                ? 'Paid (Verified)'
                : 'Pending Verification';

            return (
              <div className="pt-4 border-t border-[#E5E7EB] space-y-1.5 text-xs">
                <div className="flex items-center justify-between text-[#6B7280]">
                  <span>Stations &amp; Snacks ({booking.cafeName})</span>
                  <span className="font-mono text-[#111827] tabular-nums">
                    ₹{cafeShare}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[#6B7280]">
                  <span>
                    {booking.platformFeeUtr
                      ? 'Wasdo Convenience Fee (8248014569@ptyes)'
                      : `Wasdo Convenience Fee (paid to ${booking.cafeName})`}
                  </span>
                  <span className="font-mono text-[#111827] tabular-nums">
                    ₹{fee}
                  </span>
                </div>
                {isPayAtCafe ? (
                  <div className="flex items-center justify-between text-[#6B7280]">
                    <span>Paid Online Now</span>
                    <span className="font-mono font-semibold text-[#111827] tabular-nums">
                      ₹{booking.platformFeeUtr ? paidNow : 0}
                    </span>
                  </div>
                ) : null}
                <div className="flex items-center justify-between text-[#6B7280]">
                  <span>Booking Ref (tr)</span>
                  <span className="font-mono text-[#111827]">
                    {booking.paymentId}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[#6B7280]">
                  <span>Payment Status</span>
                  <span className="font-medium text-[#111827]">
                    {paymentStatusLabel}
                  </span>
                </div>
                {booking.cafePaymentUtr && (
                  <div className="flex items-center justify-between text-[#6B7280]">
                    <span>UPI Transaction / UTR ID</span>
                    <span className="font-mono text-[#111827]">
                      {booking.cafePaymentUtr}
                    </span>
                  </div>
                )}
                {booking.platformFeeUtr && (
                  <div className="flex items-center justify-between text-[#6B7280]">
                    <span>Wasdo ₹{fee} Convenience Fee UTR</span>
                    <span className="font-mono text-[#111827]">
                      {booking.platformFeeUtr}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between text-[#6B7280]">
                  <span>Payment Mode</span>
                  <span className="text-[#111827] text-right">
                    {isPayAtCafe && !hasOnlinePrepayment
                      ? `Pay directly at ${booking.cafeName}`
                      : booking.paymentDetail}
                  </span>
                </div>

                {isPayAtCafe ? (
                  <div className="pt-2 flex items-baseline justify-between text-sm">
                    <span className="font-semibold text-[#111827]">
                      {booking.cafeBalanceSettled
                        ? 'Cafe Counter Balance'
                        : 'Due at Cafe Counter'}
                    </span>
                    <span className="font-mono text-lg font-bold text-[#111827] tabular-nums">
                      {booking.cafeBalanceSettled
                        ? `Settled (₹${dueAtCafe})`
                        : `₹${dueAtCafe}`}
                    </span>
                  </div>
                ) : (
                  <div className="pt-2 flex items-baseline justify-between text-sm">
                    <span className="font-semibold text-[#111827]">
                      Total Paid
                    </span>
                    <span className="font-mono text-lg font-bold text-[#111827] tabular-nums">
                      ₹{booking.totalAmount}
                    </span>
                  </div>
                )}
              </div>
            );
          })()}
        </div>

        {/* Footer Actions */}
        <div className="p-5 border-t border-[#E5E7EB] bg-[#F8F9FA] space-y-2.5">
          {!isCancelled && onOpenSquadSplit && (
            <button
              type="button"
              onClick={() => onOpenSquadSplit(booking)}
              className="w-full h-11 rounded-xl border border-[#111827] bg-white text-sm font-semibold text-[#111827] hover:bg-[#F8F9FA] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Users className="w-4 h-4" aria-hidden="true" />
              <span>Split Bill &amp; Share UPI with Squad</span>
            </button>
          )}
          <div className="flex items-center gap-3">
            {onViewAllPasses && (
              <button
                type="button"
                onClick={onViewAllPasses}
                className="flex-1 h-11 rounded-xl border border-[#E5E7EB] bg-white text-sm font-medium text-[#111827] hover:border-[#111827] transition-colors cursor-pointer"
              >
                View All Passes
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-11 rounded-xl bg-[#111827] text-white text-sm font-medium hover:bg-[#1F2937] transition-colors cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
