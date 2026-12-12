import { useState } from 'react';
import { CreditCard, Lock, Smartphone, Wallet, X } from 'lucide-react';
import type { PaymentMethodType } from '../types/wasdo';
import type { PendingBookingDraft } from './CafeDetailBooking';

export const RAZORPAY_TEST_KEY =
  (import.meta.env.VITE_RAZORPAY_KEY_ID as string | undefined) ||
  'rzp_test_wasdo9K8x2mPq4L';

interface RazorpayModalProps {
  draft: PendingBookingDraft;
  onClose: () => void;
  onPaymentSuccess: (result: {
    paymentId: string;
    paymentMethod: PaymentMethodType;
    paymentDetail: string;
  }) => void;
}

const UPI_APPS = ['Google Pay', 'PhonePe', 'Paytm UPI', 'BHIM'];
const WALLETS = ['Paytm Wallet', 'Amazon Pay', 'PhonePe Wallet', 'Freecharge'];

function generatePaymentId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let suffix = '';
  for (let i = 0; i < 12; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `pay_test_${suffix}`;
}

export function RazorpayModal({
  draft,
  onClose,
  onPaymentSuccess,
}: RazorpayModalProps) {
  const [method, setMethod] = useState<PaymentMethodType>('upi');
  const [upiId, setUpiId] = useState('gamer@okaxis');
  const [selectedUpiApp, setSelectedUpiApp] = useState('Google Pay');

  const [cardNumber, setCardNumber] = useState('4242 4242 4242 4242');
  const [cardExpiry, setCardExpiry] = useState('09/29');
  const [cardCvv, setCardCvv] = useState('424');
  const [cardName, setCardName] = useState(draft.gamerName);

  const [selectedWallet, setSelectedWallet] = useState(WALLETS[0]);

  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  const handlePay = () => {
    setError('');

    let paymentDetail = '';
    if (method === 'upi') {
      const cleaned = upiId.trim();
      if (!cleaned.includes('@') || cleaned.length < 5) {
        setError('Enter a valid UPI ID (for example, name@okhdfcbank).');
        return;
      }
      paymentDetail = `${selectedUpiApp} (${cleaned})`;
    } else if (method === 'card') {
      const digits = cardNumber.replace(/\D/g, '');
      if (digits.length < 15) {
        setError('Enter a valid 16-digit card number.');
        return;
      }
      if (!/^\d{2}\/\d{2}$/.test(cardExpiry.trim())) {
        setError('Enter expiry as MM/YY.');
        return;
      }
      if (cardCvv.trim().length < 3) {
        setError('Enter a valid 3-digit CVV.');
        return;
      }
      paymentDetail = `Card •••• ${digits.slice(-4)}`;
    } else {
      paymentDetail = selectedWallet;
    }

    setProcessing(true);
    window.setTimeout(() => {
      onPaymentSuccess({
        paymentId: generatePaymentId(),
        paymentMethod: method,
        paymentDetail,
      });
    }, 950);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="razorpay-checkout-title"
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-md bg-white border border-[#E5E7EB] rounded-t-3xl sm:rounded-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Top Merchant Header */}
        <div className="px-5 py-4 bg-[#111827] text-white flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[11px] text-[#9CA3AF] font-mono truncate">
              Razorpay Test Checkout · {RAZORPAY_TEST_KEY}
            </p>
            <h2
              id="razorpay-checkout-title"
              className="text-base font-semibold tracking-tight truncate mt-0.5"
            >
              Wasdo · {draft.cafe.name}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={processing}
            aria-label="Close payment modal"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#D1D5DB] hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0 disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Amount Banner */}
        <div className="px-5 py-3.5 bg-[#F8F9FA] border-b border-[#E5E7EB] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#111827] truncate font-mono">
              {draft.selectedSeats.join(', ')} · {draft.durationHours}h
              {draft.snacks.length > 0 ? ` + ${draft.snacks.length} snacks` : ''}
            </p>
            <p className="text-xs text-[#6B7280] mt-0.5 tabular-nums">
              {draft.date} at {draft.timeSlot}
            </p>
          </div>
          <p className="font-mono text-xl font-bold text-[#111827] tabular-nums shrink-0">
            ₹{draft.totalAmount}
          </p>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 space-y-5 overflow-y-auto">
          {/* Payment Method Segmented Selector */}
          <div className="grid grid-cols-3 gap-2 p-1 bg-[#F8F9FA] border border-[#E5E7EB] rounded-xl">
            {(
              [
                { id: 'upi', label: 'UPI', Icon: Smartphone },
                { id: 'card', label: 'Card', Icon: CreditCard },
                { id: 'wallet', label: 'Wallet', Icon: Wallet },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = method === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setMethod(id);
                    setError('');
                  }}
                  disabled={processing}
                  className={`min-h-[42px] px-2 py-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    active
                      ? 'bg-white text-[#111827] border border-[#E5E7EB]'
                      : 'text-[#6B7280] hover:text-[#111827] border border-transparent'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* Method Details */}
          {method === 'upi' && (
            <div className="space-y-4">
              <div>
                <p className="text-xs font-medium text-[#374151] mb-2">
                  Select UPI app
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {UPI_APPS.map((appName) => {
                    const active = selectedUpiApp === appName;
                    return (
                      <button
                        key={appName}
                        type="button"
                        onClick={() => setSelectedUpiApp(appName)}
                        className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-medium text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#111827] text-white border-[#111827]'
                            : 'bg-[#F8F9FA] text-[#111827] border-[#E5E7EB] hover:border-[#111827]'
                        }`}
                      >
                        {appName}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="rzp-upi-id"
                  className="block text-xs font-medium text-[#374151] mb-1"
                >
                  UPI ID / VPA
                </label>
                <input
                  id="rzp-upi-id"
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="username@okaxis"
                  className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
                />
              </div>
            </div>
          )}

          {method === 'card' && (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="rzp-card-number"
                  className="block text-xs font-medium text-[#374151] mb-1"
                >
                  Card Number (Test Mode)
                </label>
                <input
                  id="rzp-card-number"
                  type="text"
                  value={cardNumber}
                  onChange={(e) => setCardNumber(e.target.value)}
                  placeholder="4242 4242 4242 4242"
                  className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl font-mono text-sm text-[#111827] focus:border-[#111827] tabular-nums"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="rzp-card-expiry"
                    className="block text-xs font-medium text-[#374151] mb-1"
                  >
                    Expiry (MM/YY)
                  </label>
                  <input
                    id="rzp-card-expiry"
                    type="text"
                    value={cardExpiry}
                    onChange={(e) => setCardExpiry(e.target.value)}
                    placeholder="09/29"
                    className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl font-mono text-sm text-[#111827] focus:border-[#111827] tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="rzp-card-cvv"
                    className="block text-xs font-medium text-[#374151] mb-1"
                  >
                    CVV
                  </label>
                  <input
                    id="rzp-card-cvv"
                    type="password"
                    maxLength={4}
                    value={cardCvv}
                    onChange={(e) => setCardCvv(e.target.value)}
                    placeholder="424"
                    className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl font-mono text-sm text-[#111827] focus:border-[#111827] tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label
                  htmlFor="rzp-card-name"
                  className="block text-xs font-medium text-[#374151] mb-1"
                >
                  Cardholder Name
                </label>
                <input
                  id="rzp-card-name"
                  type="text"
                  value={cardName}
                  onChange={(e) => setCardName(e.target.value)}
                  className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
                />
              </div>
            </div>
          )}

          {method === 'wallet' && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#374151] mb-2">
                Choose mobile wallet
              </p>
              {WALLETS.map((wallet) => {
                const active = selectedWallet === wallet;
                return (
                  <button
                    key={wallet}
                    type="button"
                    onClick={() => setSelectedWallet(wallet)}
                    className={`w-full min-h-[46px] px-4 py-2.5 rounded-xl border text-sm font-medium flex items-center justify-between transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#111827] text-white border-[#111827]'
                        : 'bg-[#F8F9FA] text-[#111827] border-[#E5E7EB] hover:border-[#111827]'
                    }`}
                  >
                    <span>{wallet}</span>
                    <span className="text-xs opacity-80">
                      {active ? 'Selected' : 'Select'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {error && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C]">
              {error}
            </p>
          )}
        </div>

        {/* Footer Pay Action */}
        <div className="p-5 border-t border-[#E5E7EB] bg-white space-y-2.5">
          <button
            type="button"
            onClick={handlePay}
            disabled={processing}
            className="w-full h-12 rounded-xl bg-[#111827] text-white text-sm font-semibold hover:bg-[#1F2937] active:scale-[0.99] transition-all cursor-pointer disabled:opacity-60 tabular-nums"
          >
            {processing ? 'Verifying payment...' : `Pay ₹${draft.totalAmount} Now`}
          </button>
          <p className="text-[11px] text-[#6B7280] flex items-center justify-center gap-1.5">
            <Lock className="w-3 h-3" aria-hidden="true" />
            <span>Simulated Razorpay test flow · No real money charged</span>
          </p>
        </div>
      </div>
    </div>
  );
}
