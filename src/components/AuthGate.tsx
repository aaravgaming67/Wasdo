import { useState } from 'react';
import { Check, Gamepad2, Store } from 'lucide-react';
import type { UserRole, UserSession } from '../types/wasdo';
import { signInWithGoogleAccount } from '../services/wasdoStore';

interface AuthGateProps {
  onAuthenticated: (session: UserSession, isNewSignUp: boolean) => void;
}

export function AuthGate({ onAuthenticated }: AuthGateProps) {
  const [role, setRole] = useState<UserRole>('gamer');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      const { session, isNewUser } = await signInWithGoogleAccount(role);
      onAuthenticated(session, isNewUser);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setError('Sign-in popup was closed. Tap Continue with Google to try again.');
      } else if (code === 'auth/popup-blocked') {
        setError('Popup was blocked by your browser. Please allow popups and try again.');
      } else if (code === 'auth/unauthorized-domain') {
        const host =
          typeof window !== 'undefined' ? window.location.hostname : 'this domain';
        setError(
          `Sign-in is not authorized for "${host}". Open the AI Studio Shared App link, or add "${host}" under Firebase Console → Authentication → Settings → Authorized domains.`
        );
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Could not sign in with Google. Please try again.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-white text-[#111827] flex flex-col">
      {/* Minimal Top Brand Bar */}
      <header className="border-b border-[#E5E7EB] bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between">
          <span className="text-lg md:text-xl font-bold tracking-tight text-[#111827]">
            Wasdo
          </span>
          <span className="text-xs text-[#6B7280] hidden sm:inline">
            Gaming station bookings &amp; in-seat snacks
          </span>
        </div>
      </header>

      {/* Main Responsive Split Layout */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 lg:py-12 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        {/* Desktop Editorial Context Column */}
        <div className="hidden lg:flex lg:col-span-6 flex-col justify-between space-y-6">
          <div className="space-y-3 max-w-lg">
            <h1 className="text-4xl font-bold tracking-tight text-[#111827] leading-[1.12]">
              Pick your exact gaming seat and order snacks without leaving play
            </h1>
            <p className="text-base text-[#4B5563] leading-relaxed">
              Verified RTX rigs, live seat maps across gaming cafes, instant UPI
              or pay-at-cafe booking, per-cafe loyalty cards, and a live admin
              dashboard for cafe owners.
            </p>
          </div>

          <div className="rounded-2xl overflow-hidden border border-[#E5E7EB] bg-[#F8F9FA]">
            <img
              src="/src/assets/images/cafe_kuro_arena_1797040921529.jpg"
              alt="High-refresh gaming stations on the Wasdo network"
              referrerPolicy="no-referrer"
              className="w-full aspect-[16/10] object-cover"
            />
          </div>

          <div className="grid grid-cols-3 gap-6 pt-2 border-t border-[#E5E7EB] text-xs">
            <div>
              <p className="font-mono text-sm font-semibold text-[#111827] tabular-nums">
                180Hz – 360Hz
              </p>
              <p className="text-[#6B7280] mt-0.5">Verified station specs</p>
            </div>
            <div>
              <p className="font-mono text-sm font-semibold text-[#111827] tabular-nums">
                Live Seat Map
              </p>
              <p className="text-[#6B7280] mt-0.5">PC zones &amp; console setups</p>
            </div>
            <div>
              <p className="font-mono text-sm font-semibold text-[#111827] tabular-nums">
                5-Visit Reward
              </p>
              <p className="text-[#6B7280] mt-0.5">Free snack at your cafe</p>
            </div>
          </div>
        </div>

        {/* Auth Card Column */}
        <div className="lg:col-span-6 w-full max-w-md mx-auto">
          <div className="mb-6 lg:hidden">
            <h1 className="text-2xl font-bold tracking-tight text-[#111827]">
              Welcome to Wasdo
            </h1>
            <p className="mt-1 text-sm text-[#4B5563]">
              Sign in with Google to book gaming seats or manage your gaming
              cafe live across all devices.
            </p>
          </div>

          <div className="p-5 sm:p-6 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-5">
            <div>
              <h2 className="text-lg font-semibold text-[#111827]">
                Choose how you&apos;re using Wasdo
              </h2>
              <p className="text-xs text-[#6B7280] mt-0.5">
                All registered cafes, live seat availability, and passes sync in
                real time across every phone and account.
              </p>
            </div>

            {/* Role Selector */}
            <div className="space-y-2.5" role="radiogroup" aria-label="Account role">
              <button
                type="button"
                role="radio"
                aria-checked={role === 'gamer'}
                onClick={() => {
                  setRole('gamer');
                  setError('');
                }}
                className={`w-full p-4 rounded-xl border text-left flex items-start justify-between gap-3 transition-colors cursor-pointer ${
                  role === 'gamer'
                    ? 'bg-white border-[#111827]'
                    : 'bg-white border-[#E5E7EB] hover:border-[#9CA3AF]'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      role === 'gamer'
                        ? 'bg-[#111827] text-white'
                        : 'bg-[#F3F4F6] text-[#4B5563]'
                    }`}
                  >
                    <Gamepad2 className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#111827]">Gamer</p>
                    <p className="text-xs text-[#6B7280] mt-0.5">
                      Browse gaming cafes, pick exact PCs or consoles, earn free
                      snacks
                    </p>
                  </div>
                </div>
                <span
                  className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                    role === 'gamer'
                      ? 'bg-[#111827] border-[#111827] text-white'
                      : 'border-[#D1D5DB] text-transparent'
                  }`}
                >
                  <Check className="w-3 h-3" strokeWidth={2.5} />
                </span>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={role === 'owner'}
                onClick={() => {
                  setRole('owner');
                  setError('');
                }}
                className={`w-full p-4 rounded-xl border text-left flex items-start justify-between gap-3 transition-colors cursor-pointer ${
                  role === 'owner'
                    ? 'bg-white border-[#111827]'
                    : 'bg-white border-[#E5E7EB] hover:border-[#9CA3AF]'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      role === 'owner'
                        ? 'bg-[#111827] text-white'
                        : 'bg-[#F3F4F6] text-[#4B5563]'
                    }`}
                  >
                    <Store className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#111827]">
                      Admin / Cafe Owner
                    </p>
                    <p className="text-xs text-[#6B7280] mt-0.5">
                      Register your gaming cafe, track live booked seats, manage
                      UPI payments &amp; sales
                    </p>
                  </div>
                </div>
                <span
                  className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                    role === 'owner'
                      ? 'bg-[#111827] border-[#111827] text-white'
                      : 'border-[#D1D5DB] text-transparent'
                  }`}
                >
                  <Check className="w-3 h-3" strokeWidth={2.5} />
                </span>
              </button>
            </div>

            {error && (
              <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                {error}
              </p>
            )}

            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleSignIn}
              className="w-full h-12 px-4 rounded-xl bg-[#111827] text-white text-sm font-semibold hover:bg-[#1F2937] active:scale-[0.99] transition-all cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2.5"
            >
              <svg
                className="w-4 h-4 shrink-0"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  fill="#FFFFFF"
                  d="M21.35 11.1H12v2.98h5.35c-.23 1.4-1.64 4.1-5.35 4.1-3.22 0-5.85-2.67-5.85-5.96S8.78 6.26 12 6.26c1.83 0 3.06.78 3.76 1.45l2.56-2.48C16.68 3.7 14.55 2.75 12 2.75 6.89 2.75 2.75 6.89 2.75 12S6.89 21.25 12 21.25c6.93 0 9.6-4.86 9.6-7.38 0-.5-.05-.88-.12-1.27z"
                />
              </svg>
              <span>
                {loading
                  ? 'Signing in...'
                  : role === 'owner'
                    ? 'Continue with Google as Cafe Owner'
                    : 'Continue with Google as Gamer'}
              </span>
            </button>

            <p className="text-[11px] text-[#6B7280] text-center">
              You can switch between Gamer and Cafe Owner mode anytime in your
              Profile.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
