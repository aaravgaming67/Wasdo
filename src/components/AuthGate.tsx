import { useState } from 'react';
import { Camera, Check } from 'lucide-react';
import type { UserSession } from '../types/wasdo';
import {
  DEMO_GAMER_CREDENTIALS,
  DEMO_OWNER_CREDENTIALS,
  registerUserAccount,
  signInUserAccount,
} from '../services/wasdoStore';
import { readUploadedImage } from '../lib/imageUpload';

interface AuthGateProps {
  onAuthenticated: (session: UserSession, isNewSignUp: boolean) => void;
}

export function AuthGate({ onAuthenticated }: AuthGateProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isCafeOwner, setIsCafeOwner] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const handleQuickFill = (target: 'gamer' | 'owner') => {
    setMode('signin');
    setError('');
    if (target === 'owner') {
      setEmail(DEMO_OWNER_CREDENTIALS.email);
      setPassword(DEMO_OWNER_CREDENTIALS.password);
      setIsCafeOwner(true);
    } else {
      setEmail(DEMO_GAMER_CREDENTIALS.email);
      setPassword(DEMO_GAMER_CREDENTIALS.password);
      setIsCafeOwner(false);
    }
  };

  const handleSignUpAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploadingPhoto(true);
    try {
      const compressed = await readUploadedImage(file, 800, 0.7);
      setAvatarUrl(compressed);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not load photo.');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password.trim()) {
      setError('Please enter your email and password.');
      return;
    }
    if (mode === 'signup') {
      if (!name.trim()) {
        setError('Please enter your full name.');
        return;
      }
      if (phone.trim() && phone.replace(/\D/g, '').length < 10) {
        setError('Please enter a valid 10-digit mobile number.');
        return;
      }
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    const role = isCafeOwner ? 'owner' : 'gamer';
    setLoading(true);
    try {
      const session =
        mode === 'signup'
          ? await registerUserAccount({
              name,
              email: trimmedEmail,
              password,
              role,
              phone,
              bio,
              avatarUrl,
            })
          : await signInUserAccount(trimmedEmail, password, role);
      onAuthenticated(session, mode === 'signup');
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Authentication failed. Please check your details.'
      );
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
              Verified RTX rigs, live seat maps across top gaming cafes, instant
              Razorpay checkout in ₹, and a dedicated dashboard for cafe owners.
            </p>
          </div>

          <div className="rounded-2xl overflow-hidden border border-[#E5E7EB] bg-[#F8F9FA]">
            <img
              src="/src/assets/images/cafe_kuro_arena_1797040921529.jpg"
              alt="Kuro Arena gaming stations on the Wasdo network"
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
              <p className="text-[#6B7280] mt-0.5">PC zones &amp; console pods</p>
            </div>
            <div>
              <p className="font-mono text-sm font-semibold text-[#111827] tabular-nums">
                In-Seat Menu
              </p>
              <p className="text-[#6B7280] mt-0.5">Delivered to your rig</p>
            </div>
          </div>
        </div>

        {/* Auth Form Column */}
        <div className="lg:col-span-6 w-full max-w-md mx-auto">
          <div className="mb-6 lg:hidden">
            <h1 className="text-2xl font-bold tracking-tight text-[#111827]">
              Welcome to Wasdo
            </h1>
            <p className="mt-1 text-sm text-[#4B5563]">
              Sign in or create an account to book gaming stations or manage your
              cafe.
            </p>
          </div>

          {/* Sign In / Sign Up Segmented Switch */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="grid grid-cols-2 p-1 bg-[#F8F9FA] border border-[#E5E7EB] rounded-xl"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              onClick={() => {
                setMode('signin');
                setError('');
              }}
              className={`min-h-[42px] rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                mode === 'signin'
                  ? 'bg-white text-[#111827] border border-[#E5E7EB]'
                  : 'text-[#6B7280] hover:text-[#111827] border border-transparent'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              onClick={() => {
                setMode('signup');
                setError('');
              }}
              className={`min-h-[42px] rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                mode === 'signup'
                  ? 'bg-white text-[#111827] border border-[#E5E7EB]'
                  : 'text-[#6B7280] hover:text-[#111827] border border-transparent'
              }`}
            >
              Sign Up
            </button>
          </div>

          {/* Auth Card */}
          <form
            onSubmit={handleSubmit}
            className="mt-4 p-5 sm:p-6 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-4"
          >
            <div>
              <h2 className="text-lg font-semibold text-[#111827]">
                {mode === 'signin'
                  ? 'Sign in to your account'
                  : 'Create your Wasdo account'}
              </h2>
              <p className="text-xs text-[#6B7280] mt-0.5">
                {mode === 'signin'
                  ? 'Choose Gamer or Admin / Cafe Owner below.'
                  : isCafeOwner
                    ? 'Enter your owner details — cafe registration opens immediately after.'
                    : 'Add your gamer details for faster station check-ins.'}
              </p>
            </div>

            {mode === 'signup' && (
              <>
                {/* Profile Photo Picker */}
                <div className="flex items-center gap-3.5">
                  <div className="w-14 h-14 rounded-xl overflow-hidden border border-[#E5E7EB] bg-white flex items-center justify-center shrink-0">
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt="Profile preview"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Camera className="w-5 h-5 text-[#9CA3AF]" />
                    )}
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <label className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white border border-[#E5E7EB] text-xs font-medium text-[#111827] hover:border-[#111827] inline-flex items-center gap-1.5 cursor-pointer">
                        <span>
                          {uploadingPhoto
                            ? 'Processing...'
                            : avatarUrl
                              ? 'Change Photo'
                              : 'Upload Profile Photo'}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleSignUpAvatar}
                          className="sr-only"
                        />
                      </label>
                      {avatarUrl && (
                        <button
                          type="button"
                          onClick={() => setAvatarUrl('')}
                          className="text-xs text-[#6B7280] hover:text-[#B91C1C] cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-[#6B7280]">
                      Optional · Auto-resized for fast saving
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="auth-name"
                      className="block text-xs font-medium text-[#374151] mb-1"
                    >
                      Full Name *
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      autoComplete="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Aarav Kudva"
                      className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#111827]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="auth-phone"
                      className="block text-xs font-medium text-[#374151] mb-1"
                    >
                      Mobile Number
                    </label>
                    <input
                      id="auth-phone"
                      type="tel"
                      autoComplete="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#111827] tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="auth-bio"
                    className="block text-xs font-medium text-[#374151] mb-1"
                  >
                    {isCafeOwner
                      ? 'Owner Bio / Role (optional)'
                      : 'Favorite Games / Gamer Tag (optional)'}
                  </label>
                  <input
                    id="auth-bio"
                    type="text"
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder={
                      isCafeOwner
                        ? 'e.g. Founder at Pulse Esports, Bengaluru'
                        : 'e.g. Valorant, CS2 · Prefers 240Hz+'
                    }
                    className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#111827]"
                  />
                </div>
              </>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-medium text-[#374151] mb-1"
              >
                Email Address *
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#111827]"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-medium text-[#374151] mb-1"
              >
                Password *
              </label>
              <input
                id="auth-password"
                type="password"
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#111827]"
              />
            </div>

            {/* Admin / Cafe Owner Checkbox */}
            <label
              htmlFor="auth-owner-checkbox"
              className="flex items-start gap-3 p-3.5 bg-white border border-[#E5E7EB] rounded-xl cursor-pointer select-none hover:border-[#111827] transition-colors"
            >
              <span className="relative flex items-center justify-center mt-0.5">
                <input
                  id="auth-owner-checkbox"
                  type="checkbox"
                  checked={isCafeOwner}
                  onChange={(e) => setIsCafeOwner(e.target.checked)}
                  className="peer sr-only"
                />
                <span
                  className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${
                    isCafeOwner
                      ? 'bg-[#111827] border-[#111827] text-white'
                      : 'bg-white border-[#9CA3AF] text-transparent'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                </span>
              </span>
              <span className="text-left">
                <span className="block text-sm font-medium text-[#111827]">
                  Admin / Cafe Owner
                </span>
                <span className="block text-xs text-[#6B7280] mt-0.5">
                  {mode === 'signup'
                    ? 'Register your gaming cafe and open the onboarding wizard'
                    : 'Sign in directly to your Cafe Admin Dashboard'}
                </span>
              </span>
            </label>

            {error && (
              <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading || uploadingPhoto}
              className="w-full h-12 rounded-xl bg-[#111827] text-white text-sm font-semibold hover:bg-[#1F2937] active:scale-[0.99] transition-all cursor-pointer disabled:opacity-60"
            >
              {loading
                ? 'Please wait...'
                : mode === 'signup'
                  ? isCafeOwner
                    ? 'Sign Up & Register Cafe'
                    : 'Create Gamer Account'
                  : isCafeOwner
                    ? 'Sign In to Admin Dashboard'
                    : 'Sign In to Wasdo'}
            </button>
          </form>

          {/* Quick-Fill Demo Buttons */}
          <div className="mt-4 p-4 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-2.5">
            <p className="text-xs font-medium text-[#374151]">
              Quick-fill demo accounts for testing
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleQuickFill('gamer')}
                className="min-h-[42px] px-3 py-2 rounded-xl bg-white border border-[#E5E7EB] text-xs font-medium text-[#111827] hover:border-[#111827] transition-colors cursor-pointer text-left"
              >
                <span className="block font-semibold">Demo Gamer</span>
                <span className="block text-[11px] text-[#6B7280] truncate">
                  gamer@wasdo.in
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleQuickFill('owner')}
                className="min-h-[42px] px-3 py-2 rounded-xl bg-white border border-[#E5E7EB] text-xs font-medium text-[#111827] hover:border-[#111827] transition-colors cursor-pointer text-left"
              >
                <span className="block font-semibold">Demo Admin</span>
                <span className="block text-[11px] text-[#6B7280] truncate">
                  owner@kuroarena.in
                </span>
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
