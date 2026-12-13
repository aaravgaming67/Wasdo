import { ArrowRight, QrCode } from 'lucide-react';
import type { Booking } from '../types/wasdo';
import type { CafeLoyaltyCardEntry } from '../lib/loyalty';
import { formatDeadlineTime, getBookingNoShowDeadline } from '../lib/weeks';
import { LoyaltyCardList } from './LoyaltyCard';

interface MyPassesViewProps {
  bookings: Booking[];
  loyaltyCards?: CafeLoyaltyCardEntry[];
  onOpenPass: (booking: Booking) => void;
  onExploreCafes: () => void;
}

const STATUS_TEXT: Record<Booking['bookingStatus'], string> = {
  confirmed: 'Confirmed',
  'checked-in': 'Checked In',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

const SNACK_TEXT: Record<Booking['snackStatus'], string> = {
  none: '',
  pending: 'Snacks queued',
  preparing: 'Snacks preparing',
  delivered: 'Snacks delivered',
};

export function MyPassesView({
  bookings,
  loyaltyCards,
  onOpenPass,
  onExploreCafes,
}: MyPassesViewProps) {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-6 sm:pt-10 pb-28 md:pb-16">
      <div className="pb-6 border-b border-[#E5E7EB] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111827]">
            My Station Passes
          </h1>
          <p className="mt-1.5 text-sm text-[#4B5563]">
            Show your QR pass at the cafe counter to check in and receive your
            in-seat snack orders.
          </p>
        </div>
        <button
          type="button"
          onClick={onExploreCafes}
          className="px-4 py-2.5 min-h-[44px] rounded-xl bg-[#111827] text-white text-sm font-medium hover:bg-[#1F2937] transition-colors whitespace-nowrap self-start sm:self-auto cursor-pointer"
        >
          Book Another Station
        </button>
      </div>

      {loyaltyCards && (
        <div className="mt-6">
          <LoyaltyCardList cards={loyaltyCards} />
        </div>
      )}

      {bookings.length === 0 ? (
        <div className="mt-8 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl p-10 text-center">
          <h2 className="text-base font-semibold text-[#111827]">
            No station passes yet
          </h2>
          <p className="mt-1.5 text-sm text-[#6B7280] max-w-sm mx-auto">
            Browse verified gaming cafes on Wasdo, pick your PC or console slot,
            and your pass will appear right here.
          </p>
          <button
            type="button"
            onClick={onExploreCafes}
            className="mt-5 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#111827] text-white text-sm font-medium hover:bg-[#1F2937] cursor-pointer"
          >
            Explore Cafes
          </button>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {bookings.map((booking) => (
            <article
              key={booking.id}
              onClick={() => onOpenPass(booking)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onOpenPass(booking);
                }
              }}
              className="group bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl p-5 hover:border-[#111827] transition-colors cursor-pointer"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs text-[#6B7280] tabular-nums">
                    <span className="font-mono font-semibold text-[#111827]">
                      {booking.passCode}
                    </span>
                    <span aria-hidden="true"> · </span>
                    {STATUS_TEXT[booking.bookingStatus]}
                    {booking.paymentMode === 'pay_at_cafe' && (
                      <>
                        <span aria-hidden="true"> · </span>
                        {booking.cafeBalanceSettled
                          ? 'Counter Paid'
                          : 'Pay at Cafe'}
                      </>
                    )}
                    {booking.snackStatus !== 'none' && (
                      <>
                        <span aria-hidden="true"> · </span>
                        {SNACK_TEXT[booking.snackStatus]}
                      </>
                    )}
                  </p>
                  <h2 className="mt-1 text-lg font-semibold text-[#111827] truncate">
                    {booking.cafeName}
                  </h2>
                  <p className="text-xs sm:text-sm text-[#4B5563] mt-0.5">
                    {booking.stationLabel} · Seat {booking.seatAssigned} ·{' '}
                    <span className="font-mono tabular-nums">
                      {booking.date} at {booking.timeSlot} ({booking.durationHours}h)
                    </span>
                  </p>
                  {booking.snacks.length > 0 && (
                    <p className="mt-1.5 text-xs text-[#6B7280] truncate">
                      Snacks:{' '}
                      {booking.snacks
                        .map((s) => `${s.quantity}× ${s.name}`)
                        .join(', ')}
                    </p>
                  )}
                  {booking.bookingStatus === 'confirmed' && (() => {
                    const dl = getBookingNoShowDeadline(booking);
                    if (!dl) return null;
                    return (
                      <p className="mt-1 text-[11px] text-[#4B5563] font-mono tabular-nums">
                        Check in by {formatDeadlineTime(dl)} (15m auto-cancel window)
                      </p>
                    );
                  })()}
                </div>

                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 pt-3 sm:pt-0 border-t sm:border-t-0 border-[#E5E7EB] shrink-0">
                  <div className="sm:text-right">
                    <span className="font-mono text-base font-bold text-[#111827] tabular-nums">
                      ₹{booking.totalAmount}
                    </span>
                    {booking.paymentMode === 'pay_at_cafe' &&
                      (booking.balanceDueAtCafe ?? 0) > 0 && (
                        <p className="text-[11px] text-[#6B7280] font-mono tabular-nums">
                          {booking.platformFeeUtr
                            ? booking.cafeBalanceSettled
                              ? `₹${booking.amountPaidNow ?? 5} fee · Counter paid`
                              : `₹${booking.amountPaidNow ?? 5} fee paid · ₹${booking.balanceDueAtCafe} at cafe`
                            : booking.cafeBalanceSettled
                              ? 'Paid at cafe counter'
                              : `Pay ₹${booking.balanceDueAtCafe} at cafe`}
                        </p>
                      )}
                    {booking.paymentMode !== 'pay_at_cafe' && (
                      <p className="text-[11px] text-[#6B7280] font-mono tabular-nums">
                        {booking.paymentStatus === 'paid'
                          ? 'Direct UPI · Paid'
                          : 'Direct UPI · Pending verification'}
                      </p>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#111827]">
                    <QrCode className="w-3.5 h-3.5" />
                    <span>Open Pass</span>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
