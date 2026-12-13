import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Plus,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  Cafe,
  CafePayoutDetails,
  ConsoleOption,
  OwnerSession,
  SnackCategory,
  SnackItem,
} from '../types/wasdo';
import { readUploadedImage } from '../lib/imageUpload';
import {
  buildSampleCafeUpiId,
  isValidUpiVpa,
  WASDO_BOOKING_FEE_INR,
} from '../lib/payments';

interface CafeOnboardingWizardProps {
  owner: OwnerSession;
  onComplete: (newCafe: Cafe) => Promise<void>;
  onCancel?: () => void;
  onSwitchToGamer?: () => void;
}

interface ConsoleDraft {
  id: string;
  name: string;
  pricePerHour: string;
  count: string;
}

interface SnackDraft {
  id: string;
  name: string;
  category: SnackCategory;
  price: string;
}

const STEPS = [
  'Basics',
  'PC Specs',
  'Consoles',
  'Cafe UPI',
  'Snacks',
];

const QUICK_CONSOLES = [
  { name: 'PlayStation 5', pricePerHour: '200', count: '2' },
  { name: 'Xbox Series X', pricePerHour: '180', count: '2' },
  { name: 'Nintendo Switch OLED', pricePerHour: '140', count: '2' },
];

export function CafeOnboardingWizard({
  owner,
  onComplete,
  onCancel,
  onSwitchToGamer,
}: CafeOnboardingWizardProps) {
  const [step, setStep] = useState(0);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Step 1: Basics
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [area, setArea] = useState('');
  const [address, setAddress] = useState('');
  const [openHours, setOpenHours] = useState('10:00 AM – 11:30 PM');
  const [hourlyPcPrice, setHourlyPcPrice] = useState('140');
  const [coverImageUrl, setCoverImageUrl] = useState('');

  // Step 2: PC Specs
  const [gpu, setGpu] = useState('');
  const [cpu, setCpu] = useState('');
  const [ram, setRam] = useState('32GB DDR5');
  const [monitorHz, setMonitorHz] = useState('240');
  const [monitorDetails, setMonitorDetails] = useState('27" Fast IPS');
  const [pcCount, setPcCount] = useState('16');

  // Step 3: Consoles with explicit Opt-Out toggle
  const [optOutConsoles, setOptOutConsoles] = useState(false);
  const [consoles, setConsoles] = useState<ConsoleDraft[]>([
    { id: 'con-draft-1', name: '', pricePerHour: '', count: '2' },
  ]);

  // Step 4: Mandatory Cafe UPI Setup (VPA + Payee Name)
  const [accountHolderName, setAccountHolderName] = useState(owner.name || '');
  const [cafeUpiId, setCafeUpiId] = useState('');

  // Step 5: Optional Snacks
  const [snacks, setSnacks] = useState<SnackDraft[]>([]);
  const [snackName, setSnackName] = useState('');
  const [snackCategory, setSnackCategory] = useState<SnackCategory>('Drink');
  const [snackPrice, setSnackPrice] = useState('');

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const dataUrl = await readUploadedImage(file, 800, 0.7);
      setCoverImageUrl(dataUrl);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to upload image.');
    } finally {
      e.target.value = '';
    }
  };

  const addConsoleRow = (preset?: {
    name: string;
    pricePerHour: string;
    count: string;
  }) => {
    setConsoles((prev) => {
      if (
        preset &&
        prev.length === 1 &&
        !prev[0].name.trim() &&
        !prev[0].pricePerHour.trim()
      ) {
        return [{ id: prev[0].id, ...preset }];
      }
      return [
        ...prev,
        {
          id: `con-draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: preset?.name || '',
          pricePerHour: preset?.pricePerHour || '',
          count: preset?.count || '2',
        },
      ];
    });
    setError('');
  };

  const updateConsoleRow = (
    id: string,
    field: keyof ConsoleDraft,
    value: string
  ) => {
    setConsoles((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: value } : row))
    );
    if (error) setError('');
  };

  const removeConsoleRow = (id: string) => {
    setConsoles((prev) => prev.filter((row) => row.id !== id));
  };

  const handleAddSnack = () => {
    const trimmed = snackName.trim();
    const numericPrice = Number(snackPrice);
    if (!trimmed) {
      setError('Enter a snack or drink name to add it to your menu.');
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      setError('Enter a valid snack price in ₹.');
      return;
    }
    setSnacks((prev) => [
      ...prev,
      {
        id: `snk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: trimmed,
        category: snackCategory,
        price: String(Math.round(numericPrice)),
      },
    ]);
    setSnackName('');
    setSnackPrice('');
    setError('');
  };

  const removeSnack = (id: string) => {
    setSnacks((prev) => prev.filter((s) => s.id !== id));
  };

  const validateCurrentStep = (): boolean => {
    setError('');

    if (step === 0) {
      if (!name.trim()) {
        setError('Please enter your cafe name.');
        return false;
      }
      if (!city.trim() || !area.trim()) {
        setError('Please enter both city and area/locality.');
        return false;
      }
      const price = Number(hourlyPcPrice);
      if (!Number.isFinite(price) || price <= 0) {
        setError('Please enter a valid hourly PC price in ₹.');
        return false;
      }
      return true;
    }

    if (step === 1) {
      if (!gpu.trim() || !cpu.trim() || !ram.trim()) {
        setError('Please fill in GPU, CPU, and RAM specifications.');
        return false;
      }
      const hz = Number(monitorHz);
      if (!Number.isFinite(hz) || hz < 60) {
        setError('Please enter a valid monitor refresh rate (e.g. 144, 240, or 360 Hz).');
        return false;
      }
      const count = Number(pcCount);
      if (!Number.isFinite(count) || count < 1) {
        setError('Please enter how many gaming PCs your cafe has.');
        return false;
      }
      return true;
    }

    if (step === 2) {
      if (optOutConsoles) return true;
      if (consoles.length === 0) {
        setError('Add at least one console, or toggle "No consoles (Opt out)" to skip.');
        return false;
      }
      for (const row of consoles) {
        if (!row.name.trim()) {
          setError('Every console must have a name (e.g. PS5, Xbox Series X), or opt out above.');
          return false;
        }
        const price = Number(row.pricePerHour);
        if (!Number.isFinite(price) || price <= 0) {
          setError(`Enter a valid hourly price in ₹ for ${row.name.trim()}.`);
          return false;
        }
        const count = Number(row.count);
        if (!Number.isFinite(count) || count < 1) {
          setError(`Enter the number of units for ${row.name.trim()}.`);
          return false;
        }
      }
      return true;
    }

    if (step === 3) {
      if (!accountHolderName.trim()) {
        setError('Enter the Payee Name shown to gamers in their UPI app.');
        return false;
      }
      if (!isValidUpiVpa(cafeUpiId)) {
        setError(
          'Enter a valid Cafe UPI ID (VPA), e.g. cafename@okicici or cafename@ybl.'
        );
        return false;
      }
      return true;
    }

    return true;
  };

  const handleNext = () => {
    if (!validateCurrentStep()) return;
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const handleBack = () => {
    setError('');
    setStep((s) => Math.max(0, s - 1));
  };

  const handleSubmit = async () => {
    if (!validateCurrentStep()) return;
    setSubmitting(true);
    try {
      const normalizedConsoles: ConsoleOption[] = optOutConsoles
        ? []
        : consoles.map((c, idx) => ({
            id: `con-${Date.now()}-${idx}`,
            name: c.name.trim(),
            pricePerHour: Math.round(Number(c.pricePerHour)),
            count: Math.round(Number(c.count)),
          }));

      const normalizedSnacks: SnackItem[] = snacks.map((s) => ({
        id: s.id,
        name: s.name,
        category: s.category,
        price: Math.round(Number(s.price)),
        inStock: true,
      }));

      // If owner typed a snack and clicked Publish without hitting "Add" first, include it cleanly
      const pendingSnackName = snackName.trim();
      const pendingSnackPrice = Number(snackPrice);
      if (
        pendingSnackName &&
        Number.isFinite(pendingSnackPrice) &&
        pendingSnackPrice > 0
      ) {
        normalizedSnacks.push({
          id: `snk-${Date.now()}-pending`,
          name: pendingSnackName,
          category: snackCategory,
          price: Math.round(pendingSnackPrice),
          inStock: true,
        });
      }

      const payoutDetails: CafePayoutDetails = {
        payoutMethod: 'upi',
        accountHolderName: accountHolderName.trim(),
        upiId: cafeUpiId.trim(),
      };

      const newCafe: Cafe = {
        id: `cafe-${Date.now()}`,
        name: name.trim(),
        city: city.trim(),
        area: area.trim(),
        address: address.trim() || `${area.trim()}, ${city.trim()}`,
        openHours: openHours.trim() || '10:00 AM – 11:00 PM',
        hourlyPcPrice: Math.round(Number(hourlyPcPrice)),
        pcSpecs: {
          gpu: gpu.trim(),
          cpu: cpu.trim(),
          ram: ram.trim(),
          monitorHz: Math.round(Number(monitorHz)),
          monitorDetails: monitorDetails.trim() || undefined,
          pcCount: Math.round(Number(pcCount)),
        },
        hasConsoles: !optOutConsoles && normalizedConsoles.length > 0,
        consoles: normalizedConsoles,
        snacks: normalizedSnacks,
        payoutDetails,
        imageUrl: coverImageUrl || undefined,
        ownerId: owner.uid,
        ownerEmail: owner.email,
        createdAt: new Date().toISOString(),
      };

      await onComplete(newCafe);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not publish cafe. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-6 sm:pt-10 pb-28 md:pb-16">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 pb-6 border-b border-[#E5E7EB]">
        <div>
          <p className="text-xs text-[#6B7280] tabular-nums">
            Step {step + 1} of {STEPS.length} · {STEPS[step]}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#111827]">
            Register your gaming cafe
          </h1>
          <p className="mt-1 text-sm text-[#4B5563]">
            Complete specs and link your Cafe UPI ID (VPA) to receive booking
            payments directly.
          </p>
        </div>

        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="text-xs font-medium text-[#6B7280] hover:text-[#111827] min-h-[40px] px-2 cursor-pointer whitespace-nowrap"
          >
            Cancel
          </button>
        ) : onSwitchToGamer ? (
          <button
            type="button"
            onClick={onSwitchToGamer}
            className="text-xs font-medium text-[#6B7280] hover:text-[#111827] min-h-[40px] px-2 cursor-pointer whitespace-nowrap"
          >
            Switch to Gamer
          </button>
        ) : null}
      </div>

      {/* Step Progress Indicator */}
      <div className="mt-6 grid grid-cols-5 gap-2" aria-label="Onboarding progress">
        {STEPS.map((label, idx) => {
          const isCompleted = idx < step;
          const isCurrent = idx === step;
          return (
            <div key={label} className="space-y-1.5">
              <div
                className={`h-1.5 rounded-full transition-colors ${
                  isCompleted || isCurrent ? 'bg-[#111827]' : 'bg-[#E5E7EB]'
                }`}
              />
              <p
                className={`text-[11px] truncate ${
                  isCurrent ? 'font-semibold text-[#111827]' : 'text-[#6B7280]'
                }`}
              >
                {idx + 1}. {label}
              </p>
            </div>
          );
        })}
      </div>

      {/* Step Card */}
      <div className="mt-6 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl p-5 sm:p-6 space-y-5">
        {/* STEP 1: Cafe Basics */}
        {step === 0 && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[#111827]">
                Cafe identity &amp; hourly PC rate
              </h2>
              <p className="text-xs text-[#6B7280] mt-0.5">
                These details appear directly on the gamer discovery feed.
              </p>
            </div>

            <div>
              <label
                htmlFor="onb-cafe-name"
                className="block text-xs font-medium text-[#374151] mb-1"
              >
                Cafe Name *
              </label>
              <input
                id="onb-cafe-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Pulse Esports Lounge"
                className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="onb-city"
                  className="block text-xs font-medium text-[#374151] mb-1"
                >
                  City *
                </label>
                <input
                  id="onb-city"
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Bengaluru"
                  className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
                />
              </div>

              <div>
                <label
                  htmlFor="onb-area"
                  className="block text-xs font-medium text-[#374151] mb-1"
                >
                  Area / Neighbourhood *
                </label>
                <input
                  id="onb-area"
                  type="text"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  placeholder="e.g. HSR Layout"
                  className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="onb-address"
                className="block text-xs font-medium text-[#374151] mb-1"
              >
                Street Address
              </label>
              <input
                id="onb-address"
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Building, Road, Landmark"
                className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="onb-pc-price"
                  className="block text-xs font-medium text-[#374151] mb-1"
                >
                  Hourly PC Price (₹/hr) *
                </label>
                <input
                  id="onb-pc-price"
                  type="number"
                  min={10}
                  value={hourlyPcPrice}
                  onChange={(e) => setHourlyPcPrice(e.target.value)}
                  placeholder="140"
                  className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl font-mono text-sm text-[#111827] focus:border-[#111827] tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="onb-hours"
                  className="block text-xs font-medium text-[#374151] mb-1"
                >
                  Opening Hours
                </label>
                <input
                  id="onb-hours"
                  type="text"
                  value={openHours}
                  onChange={(e) => setOpenHours(e.target.value)}
                  placeholder="10:00 AM – 11:30 PM"
                  className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
                />
              </div>
            </div>

            {/* Optional Cover Photo Upload */}
            <div className="pt-2">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-medium text-[#374151]">
                  Cafe Cover Photo (optional)
                </span>
                <label className="min-h-[34px] px-3 py-1 rounded-lg bg-white border border-[#E5E7EB] text-xs font-medium text-[#111827] hover:border-[#111827] inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{coverImageUrl ? 'Change Photo' : 'Upload Photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleCoverUpload}
                    className="sr-only"
                  />
                </label>
              </div>
              {coverImageUrl && (
                <div className="rounded-xl overflow-hidden border border-[#E5E7EB] bg-white aspect-[16/9] max-h-44">
                  <img
                    src={coverImageUrl}
                    alt="Cafe cover preview"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* STEP 2: PC Hardware Specs */}
        {step === 1 && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[#111827]">
                PC hardware specifications
              </h2>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Gamers filter by GPU and refresh rate — enter your exact station
                hardware.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="onb-gpu"
                  className="block text-xs font-medium text-[#374151] mb-1"
                >
                  Graphics Card (GPU) *
                </label>
                <input
                  id="onb-gpu"
                  type="text"
                  value={gpu}
                  onChange={(e) => setGpu(e.target.value)}
                  placeholder="e.g. NVIDIA RTX 4080"
                  className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
                />
              </div>

              <div>
                <label
                  htmlFor="onb-cpu"
                  className="block text-xs font-medium text-[#374151] mb-1"
                >
                  Processor (CPU) *
                </label>
                <input
                  id="onb-cpu"
                  type="text"
                  value={cpu}
                  onChange={(e) => setCpu(e.target.value)}
                  placeholder="e.g. Intel Core i7-14700K"
                  className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="onb-ram"
                  className="block text-xs font-medium text-[#374151] mb-1"
                >
                  RAM *
                </label>
                <input
                  id="onb-ram"
                  type="text"
                  value={ram}
                  onChange={(e) => setRam(e.target.value)}
                  placeholder="32GB DDR5"
                  className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
                />
              </div>

              <div>
                <label
                  htmlFor="onb-hz"
                  className="block text-xs font-medium text-[#374151] mb-1"
                >
                  Monitor Refresh (Hz) *
                </label>
                <input
                  id="onb-hz"
                  type="number"
                  min={60}
                  max={540}
                  value={monitorHz}
                  onChange={(e) => setMonitorHz(e.target.value)}
                  placeholder="240"
                  className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl font-mono text-sm text-[#111827] focus:border-[#111827] tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="onb-pc-count"
                  className="block text-xs font-medium text-[#374151] mb-1"
                >
                  Total PC Count *
                </label>
                <input
                  id="onb-pc-count"
                  type="number"
                  min={1}
                  value={pcCount}
                  onChange={(e) => setPcCount(e.target.value)}
                  placeholder="20"
                  className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl font-mono text-sm text-[#111827] focus:border-[#111827] tabular-nums"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="onb-monitor-details"
                className="block text-xs font-medium text-[#374151] mb-1"
              >
                Monitor Size / Panel (optional)
              </label>
              <input
                id="onb-monitor-details"
                type="text"
                value={monitorDetails}
                onChange={(e) => setMonitorDetails(e.target.value)}
                placeholder='e.g. 27" QHD OLED or 24.5" Fast IPS'
                className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
              />
            </div>
          </div>
        )}

        {/* STEP 3: Consoles with Opt-Out Toggle */}
        {step === 2 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-base font-semibold text-[#111827]">
                Console stations
              </h2>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Add your consoles and hourly rates, or opt out if your cafe is
                PC-only.
              </p>
            </div>

            <label className="flex items-center justify-between gap-4 p-4 bg-white border border-[#E5E7EB] rounded-xl cursor-pointer select-none">
              <div>
                <p className="text-sm font-medium text-[#111827]">
                  No consoles (Opt out)
                </p>
                <p className="text-xs text-[#6B7280]">
                  Skip console fields — list this cafe as a PC-only venue
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={optOutConsoles}
                onClick={() => {
                  setOptOutConsoles((prev) => !prev);
                  setError('');
                }}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                  optOutConsoles ? 'bg-[#111827]' : 'bg-[#D1D5DB]'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-white transition-transform ${
                    optOutConsoles ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </label>

            {optOutConsoles ? (
              <div className="p-4 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#4B5563]">
                Console section opted out. Gamers browsing {name || 'your cafe'}{' '}
                will only see your PC hardware specs and hourly PC pricing.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-[#6B7280]">Quick fill:</span>
                  {QUICK_CONSOLES.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => addConsoleRow(preset)}
                      className="min-h-[34px] px-3 py-1 rounded-lg bg-white border border-[#E5E7EB] text-xs font-medium text-[#111827] hover:border-[#111827] transition-colors cursor-pointer"
                    >
                      + {preset.name}
                    </button>
                  ))}
                </div>

                <div className="space-y-3">
                  {consoles.map((row, idx) => (
                    <div
                      key={row.id}
                      className="p-4 bg-white border border-[#E5E7EB] rounded-xl space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-[#6B7280]">
                          Console #{idx + 1}
                        </span>
                        {consoles.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeConsoleRow(row.id)}
                            aria-label="Remove console"
                            className="text-xs text-[#6B7280] hover:text-[#B91C1C] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remove</span>
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                        <div className="sm:col-span-6">
                          <label className="block text-xs text-[#6B7280] mb-1">
                            Console Name *
                          </label>
                          <input
                            type="text"
                            value={row.name}
                            onChange={(e) =>
                              updateConsoleRow(row.id, 'name', e.target.value)
                            }
                            placeholder="e.g. PS5, Xbox Series X"
                            className="w-full h-10 px-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg text-sm text-[#111827] focus:bg-white focus:border-[#111827]"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="block text-xs text-[#6B7280] mb-1">
                            Price (₹/hr) *
                          </label>
                          <input
                            type="number"
                            min={10}
                            value={row.pricePerHour}
                            onChange={(e) =>
                              updateConsoleRow(row.id, 'pricePerHour', e.target.value)
                            }
                            placeholder="200"
                            className="w-full h-10 px-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg font-mono text-sm text-[#111827] focus:bg-white focus:border-[#111827] tabular-nums"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="block text-xs text-[#6B7280] mb-1">
                            Pods *
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={row.count}
                            onChange={(e) =>
                              updateConsoleRow(row.id, 'count', e.target.value)
                            }
                            placeholder="2"
                            className="w-full h-10 px-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg font-mono text-sm text-[#111827] focus:bg-white focus:border-[#111827] tabular-nums"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => addConsoleRow()}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E5E7EB] bg-white text-xs font-medium text-[#111827] hover:border-[#111827] transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add another console</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* STEP 4: Mandatory Cafe UPI Setup (VPA + Payee Name) */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 pb-3 border-b border-[#E5E7EB]">
              <div className="w-9 h-9 rounded-lg bg-[#111827] text-white flex items-center justify-center shrink-0">
                <Smartphone className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-[#111827]">
                  Cafe UPI ID &amp; Payee Name *
                </h2>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Gamers pay the exact locked total (booking + ₹
                  {WASDO_BOOKING_FEE_INR} Wasdo fee) directly to this UPI ID via
                  UPI app or QR code.
                </p>
              </div>
            </div>

            <div>
              <label
                htmlFor="onb-holder-name"
                className="block text-xs font-medium text-[#374151] mb-1"
              >
                Payee Name *
              </label>
              <input
                id="onb-holder-name"
                type="text"
                value={accountHolderName}
                onChange={(e) => setAccountHolderName(e.target.value)}
                placeholder="e.g. Yuri's Yard Gaming"
                className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label
                  htmlFor="onb-upi-id"
                  className="block text-xs font-medium text-[#374151]"
                >
                  Cafe UPI ID (VPA) *
                </label>
                {name.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      setCafeUpiId(buildSampleCafeUpiId(name));
                      if (!accountHolderName.trim()) {
                        setAccountHolderName(name.trim());
                      }
                      setError('');
                    }}
                    className="text-xs font-medium text-[#111827] underline underline-offset-4 hover:text-[#4B5563] cursor-pointer"
                  >
                    Use sample ({buildSampleCafeUpiId(name)})
                  </button>
                )}
              </div>
              <input
                id="onb-upi-id"
                type="text"
                value={cafeUpiId}
                onChange={(e) => setCafeUpiId(e.target.value)}
                placeholder="e.g. cafename@okicici or cafename@ybl"
                className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl font-mono text-sm text-[#111827] focus:border-[#111827]"
              />
              <p className="mt-1.5 text-[11px] text-[#6B7280]">
                Supports any valid UPI VPA (@okicici, @ybl, @okhdfcbank, @ptyes,
                etc.).
              </p>
            </div>
          </div>
        )}

        {/* STEP 5: Optional Snack Menu & Final Review */}
        {step === 4 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-base font-semibold text-[#111827]">
                In-seat snack &amp; drink menu (Optional)
              </h2>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Add snacks gamers can pre-order with their seat, or skip and add
                items later in your Admin dashboard.
              </p>
            </div>

            <div className="p-4 bg-white border border-[#E5E7EB] rounded-xl space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-5">
                  <label className="block text-xs text-[#6B7280] mb-1">
                    Item Name
                  </label>
                  <input
                    type="text"
                    value={snackName}
                    onChange={(e) => setSnackName(e.target.value)}
                    placeholder="e.g. Cold Coffee, Fries"
                    className="w-full h-10 px-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg text-sm text-[#111827] focus:bg-white focus:border-[#111827]"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs text-[#6B7280] mb-1">
                    Category
                  </label>
                  <select
                    value={snackCategory}
                    onChange={(e) => setSnackCategory(e.target.value as SnackCategory)}
                    className="w-full h-10 px-2.5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg text-sm text-[#111827] focus:bg-white focus:border-[#111827]"
                  >
                    <option value="Drink">Drink</option>
                    <option value="Snack">Snack</option>
                    <option value="Meal">Meal</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs text-[#6B7280] mb-1">
                    Price (₹)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={snackPrice}
                    onChange={(e) => setSnackPrice(e.target.value)}
                    placeholder="120"
                    className="w-full h-10 px-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg font-mono text-sm text-[#111827] focus:bg-white focus:border-[#111827] tabular-nums"
                  />
                </div>
                <div className="sm:col-span-2 flex items-end">
                  <button
                    type="button"
                    onClick={handleAddSnack}
                    className="w-full h-10 rounded-lg bg-[#111827] text-white text-xs font-medium hover:bg-[#1F2937] transition-colors cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              </div>
            </div>

            {snacks.length > 0 && (
              <div className="bg-white border border-[#E5E7EB] rounded-xl divide-y divide-[#E5E7EB]">
                {snacks.map((s) => (
                  <div
                    key={s.id}
                    className="px-4 py-3 flex items-center justify-between gap-3 text-sm"
                  >
                    <div>
                      <span className="font-medium text-[#111827]">{s.name}</span>
                      <span className="text-xs text-[#6B7280]"> · {s.category}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs font-semibold text-[#111827] tabular-nums">
                        ₹{s.price}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeSnack(s.id)}
                        aria-label={`Remove ${s.name}`}
                        className="text-[#6B7280] hover:text-[#B91C1C] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Quick Live Listing Preview */}
            <div className="pt-4 border-t border-[#E5E7EB] space-y-1.5 text-xs">
              <p className="font-semibold text-[#111827]">Ready to publish</p>
              <p className="text-[#4B5563]">
                <span className="font-medium text-[#111827]">{name}</span> · {area},{' '}
                {city} · ₹{hourlyPcPrice}/hr PC ({pcCount} PCs · {gpu} · {monitorHz}Hz)
              </p>
              <p className="text-[#4B5563]">
                {optOutConsoles
                  ? 'Consoles: Opted out (PC-only cafe)'
                  : `Consoles: ${consoles
                      .map((c) => `${c.name} (₹${c.pricePerHour}/hr)`)
                      .join(', ')}`}
              </p>
              <p className="text-[#4B5563]">
                Direct UPI:{' '}
                <span className="font-mono text-[#111827]">
                  {cafeUpiId} ({accountHolderName})
                </span>
              </p>
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="text-xs font-medium text-[#B91C1C]">
            {error}
          </p>
        )}

        {/* Navigation Footer */}
        <div className="pt-4 border-t border-[#E5E7EB] flex items-center justify-between gap-3">
          {step > 0 ? (
            <button
              type="button"
              onClick={handleBack}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E5E7EB] bg-white text-sm font-medium text-[#111827] hover:border-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
          ) : (
            <div />
          )}

          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={handleNext}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-[#111827] text-white text-sm font-medium hover:bg-[#1F2937] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Continue</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-[#111827] text-white text-sm font-semibold hover:bg-[#1F2937] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Check className="w-4 h-4" />
              <span>{submitting ? 'Publishing...' : 'Publish Cafe Live'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
