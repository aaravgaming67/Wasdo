import { CheckCircle2, X } from 'lucide-react';
import type { Booking } from '../types/wasdo';

interface BookingPassModalProps {
  booking: Booking;
  onClose: () => void;
  onViewAllPasses?: () => void;
}

/** Deterministic minimalist QR pattern derived from passCode for check-in scanning */
function PassQrSvg({ code }: { code: string }) {
  const size = 11;
  const cells: boolean[][] = Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (_, c) => {
      // Three finder corners
      const inTopLeft = r < 3 && c < 3;
      const inTopRight = r < 3 && c >= size - 3;
      const inBottomLeft = r >= size - 3 && c < 3;
      if (inTopLeft || inTopRight || inBottomLeft) {
        const lr = r >= size - 3 ? r - (size - 3) : r;
        const lc = c >= size - 3 ? c - (size - 3) : c;
        return lr === 0 || lr === 2 || lc === 0 || lc === 2 || (lr === 1 && lc === 1);
      }
      const charCode = code.charCodeAt((r * size + c) % code.length);
      return ((charCode + r * 7 + c * 13) % 3) !== 0;
    })
  );

  return (
    <svg
      viewBox={`0 0 ${size * 10} ${size * 10}`}
      className="w-24 h-24 shrink-0"
      role="img"
      aria-label={`Check-in QR code for pass ${code}`}
    >
      <rect width={size * 10} height={size * 10} fill="#FFFFFF" />
      {cells.map((row, r) =>
        row.map((filled, c) =>
          filled ? (
            <rect
              key={`${r}-${c}`}
              x={c * 10 + 1}
              y={r * 10 + 1}
              width={8}
              height={8}
              rx={1.5}
              fill="#111827"
            />
          ) : null
        )
      )}
    </svg>
  );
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
}: BookingPassModalProps) {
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
            <CheckCircle2 className="w-5 h-5 text-[#111827] shrink-0" />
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
          <div className="p-4 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs text-[#6B7280]">Show at front desk</p>
              <p className="mt-1 font-mono text-2xl font-bold tracking-tight text-[#111827] tabular-nums">
                {booking.passCode}
              </p>
              <p className="mt-1.5 text-sm font-semibold text-[#111827] truncate">
                {booking.cafeName}
              </p>
              <p className="text-xs text-[#6B7280] truncate">{booking.cafeLocation}</p>
            </div>
            <div className="p-2 bg-white border border-[#E5E7EB] rounded-xl">
              <PassQrSvg code={booking.passCode} />
            </div>
          </div>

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
              Boolean(booking.platformFeeUtr) ||
              booking.paymentMethod === 'razorpay' ||
              !isPayAtCafe;
            const paidNow = hasOnlinePrepayment
              ? booking.amountPaidNow ?? (isPayAtCafe ? fee : booking.totalAmount)
              : 0;
            const dueAtCafe =
              booking.balanceDueAtCafe ?? (isPayAtCafe ? cafeShare : 0);

            return (
              <div className="pt-4 border-t border-[#E5E7EB] space-y-1.5 text-xs">
                <div className="flex items-center justify-between text-[#6B7280]">
                  <span>
                    {isPayAtCafe
                      ? `Stations & Snacks (${booking.cafeName})`
                      : `Paid to ${booking.cafeName}`}
                  </span>
                  <span className="font-mono text-[#111827] tabular-nums">
                    ₹{cafeShare}
                  </span>
                </div>
                {hasOnlinePrepayment ? (
                  <>
                    <div className="flex items-center justify-between text-[#6B7280]">
                      <span>Wasdo Booking Fee (8248014569@ptyes)</span>
                      <span className="font-mono text-[#111827] tabular-nums">
                        ₹{fee}
                      </span>
                    </div>
                    {isPayAtCafe && (
                      <div className="flex items-center justify-between text-[#6B7280]">
                        <span>Paid Online Now</span>
                        <span className="font-mono font-semibold text-[#111827] tabular-nums">
                          ₹{paidNow}
                        </span>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="flex items-center justify-between text-[#6B7280]">
                    <span>Paid Online Now</span>
                    <span className="font-mono font-semibold text-[#111827] tabular-nums">
                      ₹0
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between text-[#6B7280]">
                  <span>Booking Ref</span>
                  <span className="font-mono text-[#111827]">
                    {booking.paymentId}
                  </span>
                </div>
                {booking.cafePaymentUtr && (
                  <div className="flex items-center justify-between text-[#6B7280]">
                    <span>Cafe Payment UTR</span>
                    <span className="font-mono text-[#111827]">
                      {booking.cafePaymentUtr}
                    </span>
                  </div>
                )}
                {booking.platformFeeUtr && (
                  <div className="flex items-center justify-between text-[#6B7280]">
                    <span>Wasdo ₹{fee} Fee UTR</span>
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
        <div className="p-5 border-t border-[#E5E7EB] bg-[#F8F9FA] flex items-center gap-3">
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
  );
}
