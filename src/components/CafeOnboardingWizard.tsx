import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ImagePlus,
  Plus,
  ShieldCheck,
  Smartphone,
  Split,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  Cafe,
  CafePayoutDetails,
  ConsoleOption,
  OwnerSession,
  RacingSimOption,
  SnackCategory,
  SnackItem,
  VrRigOption,
} from '../types/wasdo';
import { readUploadedImage } from '../lib/imageUpload';
import {
  buildSampleCafeUpiId,
  isValidUpiVpa,
  WASDO_BOOKING_FEE_INR,
  WASDO_CAFE_FREE_TRIAL_DAYS,
  WASDO_CAFE_HOURLY_FEE_INR,
  WASDO_UPI_ID,
} from '../lib/payments';
import {
  CITY_OTHER_VALUE,
  CPU_PRESETS,
  GPU_PRESETS,
  INDIAN_CITIES,
  MAX_GALLERY_PHOTOS,
  MONITOR_HZ_PRESETS,
  QUICK_RACING_SIM_TEMPLATES,
  QUICK_VR_RIG_TEMPLATES,
  RAM_PRESETS,
  SIM_DISPLAY_MOTION_PRESETS,
  SIM_WHEELBASE_PRESETS,
  VR_HEADSET_PRESETS,
  VR_PLAYSPACE_PRESETS,
} from '../lib/presets';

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
  extraPlayerPricePerHour: string;
  maxPlayersPerConsole: string;
  count: string;
}

interface RacingSimDraft {
  id: string;
  name: string;
  wheelbaseSpec: string;
  motionAndDisplay: string;
  pricePerHour: string;
  count: string;
}

interface VrRigDraft {
  id: string;
  name: string;
  headsetSpec: string;
  playSpace: string;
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
  'PC Zone',
  'Consoles, Sims & VR',
  'Cafe UPI',
  'Snacks',
];

const QUICK_CONSOLES = [
  {
    name: 'PlayStation 5',
    pricePerHour: '200',
    extraPlayerPricePerHour: '50',
    maxPlayersPerConsole: '4',
    count: '2',
  },
  {
    name: 'Xbox Series X',
    pricePerHour: '180',
    extraPlayerPricePerHour: '50',
    maxPlayersPerConsole: '4',
    count: '2',
  },
  {
    name: 'Nintendo Switch OLED',
    pricePerHour: '140',
    extraPlayerPricePerHour: '40',
    maxPlayersPerConsole: '4',
    count: '2',
  },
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
  const [cityOption, setCityOption] = useState<string>(INDIAN_CITIES[0]);
  const [customCity, setCustomCity] = useState('');
  const [area, setArea] = useState('');
  const [address, setAddress] = useState('');
  const [openHours, setOpenHours] = useState('10:00 AM – 11:30 PM');
  const [hourlyPcPrice, setHourlyPcPrice] = useState('140');
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [galleryImages, setGalleryImages] = useState<string[]>([]);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);

  // Step 2: Independent PC Zone Toggle + Anti-Clickbait Standardized PC Specs
  const [hasPcs, setHasPcs] = useState(true);
  const [gpu, setGpu] = useState<string>('RTX 4060');
  const [cpu, setCpu] = useState<string>('Intel Core i7 (13th/14th Gen)');
  const [ram, setRam] = useState<string>('32 GB DDR5');
  const [monitorHz, setMonitorHz] = useState<string>('240');
  const [monitorDetails, setMonitorDetails] = useState('27" Fast IPS');
  const [pcCount, setPcCount] = useState('16');
  const [specsProofImageUrl, setSpecsProofImageUrl] = useState('');

  // Step 3: Independent Consoles, Racing Sims & VR Rigs
  const [optOutConsoles, setOptOutConsoles] = useState(false);
  const [consoles, setConsoles] = useState<ConsoleDraft[]>([
    {
      id: 'con-draft-1',
      name: '',
      pricePerHour: '',
      extraPlayerPricePerHour: '50',
      maxPlayersPerConsole: '4',
      count: '2',
    },
  ]);
  const [hasRacingSims, setHasRacingSims] = useState(false);
  const [racingSims, setRacingSims] = useState<RacingSimDraft[]>([]);
  const [hasVrRigs, setHasVrRigs] = useState(false);
  const [vrRigs, setVrRigs] = useState<VrRigDraft[]>([]);

  // Step 4: Mandatory Cafe UPI Setup (VPA + Payee Name)
  const [accountHolderName, setAccountHolderName] = useState(owner.name || '');
  const [cafeUpiId, setCafeUpiId] = useState('');

  // Step 5: Optional Snacks
  const [snacks, setSnacks] = useState<SnackDraft[]>([]);
  const [snackName, setSnackName] = useState('');
  const [snackCategory, setSnackCategory] = useState<SnackCategory>('Drink');
  const [snackPrice, setSnackPrice] = useState('');

  const resolvedCity =
    cityOption === CITY_OTHER_VALUE ? customCity.trim() : cityOption;

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploadingPhotos(true);
    try {
      const dataUrl = await readUploadedImage(file, 800, 0.7, 95_000);
      setCoverImageUrl(dataUrl);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to upload cover photo.');
    } finally {
      setUploadingPhotos(false);
      e.target.value = '';
    }
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const remainingSlots = Math.max(0, MAX_GALLERY_PHOTOS - galleryImages.length);
    if (remainingSlots === 0) {
      setError(`Maximum ${MAX_GALLERY_PHOTOS} gallery photos allowed.`);
      e.target.value = '';
      return;
    }
    setError('');
    setUploadingPhotos(true);
    try {
      const compressed = await Promise.all(
        files
          .slice(0, remainingSlots)
          .map((file) => readUploadedImage(file, 800, 0.7, 95_000))
      );
      setGalleryImages((prev) => [...prev, ...compressed].slice(0, MAX_GALLERY_PHOTOS));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to process gallery photos.');
    } finally {
      setUploadingPhotos(false);
      e.target.value = '';
    }
  };

  const handleSpecsProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploadingPhotos(true);
    try {
      const dataUrl = await readUploadedImage(file, 800, 0.7, 95_000);
      setSpecsProofImageUrl(dataUrl);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Failed to upload specs verification photo.'
      );
    } finally {
      setUploadingPhotos(false);
      e.target.value = '';
    }
  };

  const addConsoleRow = (preset?: {
    name: string;
    pricePerHour: string;
    extraPlayerPricePerHour: string;
    maxPlayersPerConsole: string;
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
          extraPlayerPricePerHour: preset?.extraPlayerPricePerHour || '50',
          maxPlayersPerConsole: preset?.maxPlayersPerConsole || '4',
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

  const splitConsoleRow = (id: string) => {
    setConsoles((prev) =>
      prev.flatMap((row) => {
        if (row.id !== id) return [row];
        const qty = Math.max(1, Math.min(20, Math.round(Number(row.count) || 1)));
        if (qty <= 1) return [row];
        const baseName = row.name.trim() || 'Console';
        return Array.from({ length: qty }, (_, idx) => ({
          ...row,
          id: `${row.id}-unit-${idx + 1}-${Date.now()}`,
          name: `${baseName} #${idx + 1}`,
          count: '1',
        }));
      })
    );
  };

  const addRacingSimRow = (preset?: {
    name: string;
    wheelbaseSpec: string;
    motionAndDisplay: string;
    pricePerHour: string;
  }) => {
    setHasRacingSims(true);
    setRacingSims((prev) => [
      ...prev,
      {
        id: `sim-draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: preset?.name || `Racing Sim #${prev.length + 1}`,
        wheelbaseSpec: preset?.wheelbaseSpec || SIM_WHEELBASE_PRESETS[3],
        motionAndDisplay: preset?.motionAndDisplay || SIM_DISPLAY_MOTION_PRESETS[3],
        pricePerHour: preset?.pricePerHour || '300',
        count: '1',
      },
    ]);
    setError('');
  };

  const updateRacingSimRow = (
    id: string,
    field: keyof RacingSimDraft,
    value: string
  ) => {
    setRacingSims((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: value } : row))
    );
    if (error) setError('');
  };

  const splitRacingSimRow = (id: string) => {
    setRacingSims((prev) =>
      prev.flatMap((row) => {
        if (row.id !== id) return [row];
        const qty = Math.max(1, Math.min(20, Math.round(Number(row.count) || 1)));
        if (qty <= 1) return [row];
        const baseName = row.name.trim() || 'Racing Sim';
        return Array.from({ length: qty }, (_, idx) => ({
          ...row,
          id: `${row.id}-unit-${idx + 1}-${Date.now()}`,
          name: `${baseName} #${idx + 1}`,
          count: '1',
        }));
      })
    );
  };

  const addVrRigRow = (preset?: {
    name: string;
    headsetSpec: string;
    playSpace: string;
    pricePerHour: string;
  }) => {
    setHasVrRigs(true);
    setVrRigs((prev) => [
      ...prev,
      {
        id: `vr-draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: preset?.name || `VR Rig #${prev.length + 1}`,
        headsetSpec: preset?.headsetSpec || VR_HEADSET_PRESETS[0],
        playSpace: preset?.playSpace || VR_PLAYSPACE_PRESETS[0],
        pricePerHour: preset?.pricePerHour || '350',
        count: '1',
      },
    ]);
    setError('');
  };

  const updateVrRigRow = (
    id: string,
    field: keyof VrRigDraft,
    value: string
  ) => {
    setVrRigs((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: value } : row))
    );
    if (error) setError('');
  };

  const splitVrRigRow = (id: string) => {
    setVrRigs((prev) =>
      prev.flatMap((row) => {
        if (row.id !== id) return [row];
        const qty = Math.max(1, Math.min(20, Math.round(Number(row.count) || 1)));
        if (qty <= 1) return [row];
        const baseName = row.name.trim() || 'VR Rig';
        return Array.from({ length: qty }, (_, idx) => ({
          ...row,
          id: `${row.id}-unit-${idx + 1}-${Date.now()}`,
          name: `${baseName} #${idx + 1}`,
          count: '1',
        }));
      })
    );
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
      if (!resolvedCity || !area.trim()) {
        setError('Please select a city (or enter one) and enter your area/locality.');
        return false;
      }
      if (!coverImageUrl) {
        setError('Main Cover Photo is required before continuing.');
        return false;
      }
      return true;
    }

    if (step === 1) {
      if (!hasPcs) return true;
      const price = Number(hourlyPcPrice);
      if (!Number.isFinite(price) || price <= 0) {
        setError('Please enter a valid hourly PC price in ₹.');
        return false;
      }
      if (!gpu.trim() || !cpu.trim() || !ram.trim()) {
        setError('Please select GPU, CPU, and RAM presets.');
        return false;
      }
      const hz = Number(monitorHz);
      if (!Number.isFinite(hz) || hz < 60) {
        setError('Please select a valid monitor refresh rate.');
        return false;
      }
      const count = Number(pcCount);
      if (!Number.isFinite(count) || count < 1) {
        setError('Please enter how many gaming PCs your cafe has.');
        return false;
      }
      if (!specsProofImageUrl) {
        setError(
          'Specs Verification Photo / Screenshot (rig setup or Task Manager / DxDiag) is required when PCs are enabled.'
        );
        return false;
      }
      return true;
    }

    if (step === 2) {
      const activeConsoles = !optOutConsoles;
      const activeSims = hasRacingSims;
      const activeVr = hasVrRigs;

      if (!hasPcs && !activeConsoles && !activeSims && !activeVr) {
        setError(
          'Enable at least one station type (Gaming PCs, Consoles, Racing Sims, or VR Rigs) before continuing.'
        );
        return false;
      }

      if (activeConsoles) {
        if (consoles.length === 0) {
          setError('Add at least one console, or opt out of Consoles above.');
          return false;
        }
        for (const row of consoles) {
          if (!row.name.trim()) {
            setError('Every console must have a name (e.g. PS5, Xbox Series X).');
            return false;
          }
          const price = Number(row.pricePerHour);
          if (!Number.isFinite(price) || price <= 0) {
            setError(`Enter a valid 1-player base hourly price in ₹ for ${row.name.trim()}.`);
            return false;
          }
          const extraPrice = Number(row.extraPlayerPricePerHour || '0');
          if (!Number.isFinite(extraPrice) || extraPrice < 0) {
            setError(`Extra player / controller rate for ${row.name.trim()} must be ₹0 or more.`);
            return false;
          }
          const maxPlayers = Number(row.maxPlayersPerConsole || '4');
          if (!Number.isFinite(maxPlayers) || maxPlayers < 1 || maxPlayers > 8) {
            setError(`Max players per console for ${row.name.trim()} must be between 1 and 8.`);
            return false;
          }
          const count = Number(row.count);
          if (!Number.isFinite(count) || count < 1) {
            setError(`Enter the number of units for ${row.name.trim()}.`);
            return false;
          }
        }
      }

      if (activeSims) {
        if (racingSims.length === 0) {
          setError('Add at least one Racing Sim rig, or turn Racing Sims off.');
          return false;
        }
        for (const sim of racingSims) {
          if (!sim.name.trim()) {
            setError('Every Racing Sim must have an independent rig name.');
            return false;
          }
          if (!sim.wheelbaseSpec.trim() || !sim.motionAndDisplay.trim()) {
            setError(`Specify wheelbase and motion/display specs for ${sim.name.trim()}.`);
            return false;
          }
          const rate = Number(sim.pricePerHour);
          if (!Number.isFinite(rate) || rate <= 0) {
            setError(`Enter a valid hourly rate in ₹ for ${sim.name.trim()}.`);
            return false;
          }
          const cnt = Number(sim.count);
          if (!Number.isFinite(cnt) || cnt < 1) {
            setError(`Enter at least 1 unit for ${sim.name.trim()}.`);
            return false;
          }
        }
      }

      if (activeVr) {
        if (vrRigs.length === 0) {
          setError('Add at least one VR Rig, or turn VR Rigs off.');
          return false;
        }
        for (const vr of vrRigs) {
          if (!vr.name.trim()) {
            setError('Every VR Rig must have an independent rig name.');
            return false;
          }
          if (!vr.headsetSpec.trim() || !vr.playSpace.trim()) {
            setError(`Specify headset and play space details for ${vr.name.trim()}.`);
            return false;
          }
          const rate = Number(vr.pricePerHour);
          if (!Number.isFinite(rate) || rate <= 0) {
            setError(`Enter a valid hourly rate in ₹ for ${vr.name.trim()}.`);
            return false;
          }
          const cnt = Number(vr.count);
          if (!Number.isFinite(cnt) || cnt < 1) {
            setError(`Enter at least 1 unit for ${vr.name.trim()}.`);
            return false;
          }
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
    if (!coverImageUrl) {
      setError('Main Cover Photo is required before publishing your cafe.');
      return;
    }
    if (hasPcs && !specsProofImageUrl) {
      setError('Specs Verification Photo / Screenshot is required when PC Zone is active.');
      return;
    }
    if (!validateCurrentStep()) return;
    setSubmitting(true);
    try {
      const normalizedConsoles: ConsoleOption[] = optOutConsoles
        ? []
        : consoles.map((c, idx) => ({
            id: `con-${Date.now()}-${idx}`,
            name: c.name.trim(),
            pricePerHour: Math.round(Number(c.pricePerHour)),
            extraPlayerPricePerHour: Math.max(
              0,
              Math.round(Number(c.extraPlayerPricePerHour || '0'))
            ),
            maxPlayersPerConsole: Math.max(
              1,
              Math.min(8, Math.round(Number(c.maxPlayersPerConsole || '4')))
            ),
            count: Math.round(Number(c.count)),
          }));

      const normalizedSims: RacingSimOption[] = hasRacingSims
        ? racingSims.map((s, idx) => ({
            id: `sim-${Date.now()}-${idx}`,
            name: s.name.trim(),
            wheelbaseSpec: s.wheelbaseSpec.trim(),
            motionAndDisplay: s.motionAndDisplay.trim(),
            pricePerHour: Math.round(Number(s.pricePerHour)),
            count: Math.max(1, Math.round(Number(s.count) || 1)),
          }))
        : [];

      const normalizedVrRigs: VrRigOption[] = hasVrRigs
        ? vrRigs.map((v, idx) => ({
            id: `vr-${Date.now()}-${idx}`,
            name: v.name.trim(),
            headsetSpec: v.headsetSpec.trim(),
            playSpace: v.playSpace.trim(),
            pricePerHour: Math.round(Number(v.pricePerHour)),
            count: Math.max(1, Math.round(Number(v.count) || 1)),
          }))
        : [];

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

      const safePcPrice = hasPcs
        ? Math.max(1, Math.round(Number(hourlyPcPrice) || 100))
        : 100;

      const newCafe: Cafe = {
        id: `cafe-${Date.now()}`,
        name: name.trim(),
        city: resolvedCity,
        area: area.trim(),
        address: address.trim() || `${area.trim()}, ${resolvedCity}`,
        openHours: openHours.trim() || '10:00 AM – 11:00 PM',
        hasPcs,
        hourlyPcPrice: safePcPrice,
        pcSpecs: {
          gpu: hasPcs ? gpu.trim() : 'N/A (No PC Zone)',
          cpu: hasPcs ? cpu.trim() : 'N/A (No PC Zone)',
          ram: hasPcs ? ram.trim() : 'N/A',
          monitorHz: hasPcs ? Math.round(Number(monitorHz)) : 144,
          monitorDetails: hasPcs ? monitorDetails.trim() || undefined : undefined,
          pcCount: hasPcs ? Math.max(1, Math.round(Number(pcCount) || 1)) : 0,
        },
        hasConsoles: !optOutConsoles && normalizedConsoles.length > 0,
        consoles: normalizedConsoles,
        hasRacingSims: hasRacingSims && normalizedSims.length > 0,
        racingSims: normalizedSims,
        hasVrRigs: hasVrRigs && normalizedVrRigs.length > 0,
        vrRigs: normalizedVrRigs,
        snacks: normalizedSnacks,
        payoutDetails,
        imageUrl: coverImageUrl,
        galleryImages,
        specsProofImageUrl: specsProofImageUrl || undefined,
        specsVerified: Boolean(specsProofImageUrl),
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
                Cafe identity &amp; location
              </h2>
              <p className="text-xs text-[#6B7280] mt-0.5">
                These details appear directly on the gamer discovery feed. Configure PCs, Consoles, Racing Sims, or VR Rigs independently in the next steps.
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
                <select
                  id="onb-city"
                  value={cityOption}
                  onChange={(e) => {
                    setCityOption(e.target.value);
                    if (error) setError('');
                  }}
                  className="w-full h-11 px-3 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
                >
                  {INDIAN_CITIES.map((cityItem) => (
                    <option key={cityItem} value={cityItem}>
                      {cityItem}
                    </option>
                  ))}
                  <option value={CITY_OTHER_VALUE}>Other</option>
                </select>

                {cityOption === CITY_OTHER_VALUE && (
                  <input
                    id="onb-city-other"
                    type="text"
                    value={customCity}
                    onChange={(e) => setCustomCity(e.target.value)}
                    placeholder="Enter your city name"
                    aria-label="Custom city name"
                    className="mt-2 w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
                  />
                )}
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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

            {/* Mandatory Main Cover Photo Upload */}
            <div className="pt-2 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#374151]">
                  Main Cover Photo *
                </span>
                <label className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white border border-[#E5E7EB] text-xs font-medium text-[#111827] hover:border-[#111827] inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{coverImageUrl ? 'Change Cover' : 'Upload Cover *'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleCoverUpload}
                    className="sr-only"
                  />
                </label>
              </div>
              {coverImageUrl ? (
                <div className="relative rounded-xl overflow-hidden border border-[#E5E7EB] bg-white aspect-[16/9] max-h-48">
                  <img
                    src={coverImageUrl}
                    alt="Cafe cover preview"
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setCoverImageUrl('')}
                    aria-label="Remove main cover photo"
                    className="absolute top-2 right-2 w-8 h-8 rounded-lg bg-white/95 border border-[#E5E7EB] text-[#111827] hover:text-[#B91C1C] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="p-4 bg-white border border-dashed border-[#D1D5DB] rounded-xl text-xs text-[#6B7280]">
                  Required — upload a main photo of your cafe before continuing or publishing.
                </div>
              )}
            </div>

            {/* Multi-Photo Gallery Upload (up to 6 photos, compressed to 800px / 0.7) */}
            <div className="pt-2 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-medium text-[#374151]">
                    Gallery Photos ({galleryImages.length}/{MAX_GALLERY_PHOTOS})
                  </span>
                  <p className="text-[11px] text-[#6B7280]">
                    Optional interior &amp; station photos compressed automatically.
                  </p>
                </div>
                <label
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg bg-white border border-[#E5E7EB] text-xs font-medium text-[#111827] inline-flex items-center gap-1.5 ${
                    galleryImages.length >= MAX_GALLERY_PHOTOS
                      ? 'opacity-50 cursor-not-allowed'
                      : 'hover:border-[#111827] cursor-pointer'
                  }`}
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>Add Gallery Photos</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={galleryImages.length >= MAX_GALLERY_PHOTOS}
                    onChange={handleGalleryUpload}
                    className="sr-only"
                  />
                </label>
              </div>

              {galleryImages.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                  {galleryImages.map((imgUrl, idx) => (
                    <div
                      key={`${idx}-${imgUrl.slice(0, 24)}`}
                      className="relative rounded-xl overflow-hidden border border-[#E5E7EB] aspect-square bg-white"
                    >
                      <img
                        src={imgUrl}
                        alt={`Gallery preview ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setGalleryImages((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={`Remove gallery photo ${idx + 1}`}
                        className="absolute top-1 right-1 w-6 h-6 rounded-md bg-white/95 border border-[#E5E7EB] text-[#111827] hover:text-[#B91C1C] flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* STEP 2: Independent PC Zone Toggle + Anti-Clickbait Standardized PC Specs */}
        {step === 1 && (
          <div className="space-y-4">
            <label className="flex items-center justify-between gap-4 p-4 bg-white border border-[#E5E7EB] rounded-xl cursor-pointer select-none">
              <div>
                <p className="text-sm font-medium text-[#111827]">
                  Gaming PC Zone Enabled
                </p>
                <p className="text-xs text-[#6B7280]">
                  Turn off if your venue only offers Consoles, Racing Sims, or VR Rigs
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={hasPcs}
                onClick={() => {
                  setHasPcs((prev) => !prev);
                  setError('');
                }}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                  hasPcs ? 'bg-[#111827]' : 'bg-[#D1D5DB]'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-white transition-transform ${
                    hasPcs ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </label>

            {!hasPcs ? (
              <div className="p-4 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#4B5563]">
                Gaming PC Zone disabled. Enable Consoles, Racing Sims, or VR Rigs independently in the next step.
              </div>
            ) : (
              <>
                <div>
                  <h2 className="text-base font-semibold text-[#111827]">
                    Verified PC rate &amp; hardware specifications
                  </h2>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    Choose standardized hardware tiers and upload a verification photo
                    to earn the Specs Verified badge.
                  </p>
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="onb-gpu"
                      className="block text-xs font-medium text-[#374151] mb-1"
                    >
                      Graphics Card (GPU) *
                    </label>
                    <select
                      id="onb-gpu"
                      value={gpu}
                      onChange={(e) => setGpu(e.target.value)}
                      className="w-full h-11 px-3 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
                    >
                      {GPU_PRESETS.map((preset) => (
                        <option key={preset} value={preset}>
                          {preset}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="onb-cpu"
                      className="block text-xs font-medium text-[#374151] mb-1"
                    >
                      Processor (CPU) *
                    </label>
                    <select
                      id="onb-cpu"
                      value={cpu}
                      onChange={(e) => setCpu(e.target.value)}
                      className="w-full h-11 px-3 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
                    >
                      {CPU_PRESETS.map((preset) => (
                        <option key={preset} value={preset}>
                          {preset}
                        </option>
                      ))}
                    </select>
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
                    <select
                      id="onb-ram"
                      value={ram}
                      onChange={(e) => setRam(e.target.value)}
                      className="w-full h-11 px-3 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
                    >
                      {RAM_PRESETS.map((preset) => (
                        <option key={preset} value={preset}>
                          {preset}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="onb-hz"
                      className="block text-xs font-medium text-[#374151] mb-1"
                    >
                      Monitor Refresh Rate *
                    </label>
                    <select
                      id="onb-hz"
                      value={monitorHz}
                      onChange={(e) => setMonitorHz(e.target.value)}
                      className="w-full h-11 px-3 bg-white border border-[#E5E7EB] rounded-xl font-mono text-sm text-[#111827] focus:border-[#111827] tabular-nums"
                    >
                      {MONITOR_HZ_PRESETS.map((hzPreset) => (
                        <option key={hzPreset} value={String(hzPreset)}>
                          {hzPreset}Hz
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="onb-monitor-details"
                      className="block text-xs font-medium text-[#374151] mb-1"
                    >
                      Monitor Panel (optional)
                    </label>
                    <input
                      id="onb-monitor-details"
                      type="text"
                      value={monitorDetails}
                      onChange={(e) => setMonitorDetails(e.target.value)}
                      placeholder='e.g. 27" QHD OLED'
                      className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
                    />
                  </div>
                </div>

                {/* Required Specs Verification Photo / Screenshot */}
                <div className="pt-2 space-y-2 border-t border-[#E5E7EB]">
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                    <div>
                      <span className="text-xs font-medium text-[#374151] inline-flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#111827]" />
                        <span>Specs Verification Photo / Screenshot *</span>
                      </span>
                      <p className="text-[11px] text-[#6B7280] mt-0.5">
                        Upload a photo of your PC rig or a Task Manager / DxDiag screenshot.
                      </p>
                    </div>
                    <label className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white border border-[#E5E7EB] text-xs font-medium text-[#111827] hover:border-[#111827] inline-flex items-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{specsProofImageUrl ? 'Replace Proof' : 'Upload Proof *'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleSpecsProofUpload}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  {specsProofImageUrl ? (
                    <div className="relative rounded-xl overflow-hidden border border-[#E5E7EB] bg-white aspect-[16/9] max-h-48">
                      <img
                        src={specsProofImageUrl}
                        alt="Specs verification proof"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute bottom-2 left-2 px-2.5 py-1 rounded-md bg-white/95 border border-[#E5E7EB] text-[11px] font-semibold text-[#111827] inline-flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Specs Verified Preview</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSpecsProofImageUrl('')}
                        aria-label="Remove specs verification photo"
                        className="absolute top-2 right-2 w-8 h-8 rounded-lg bg-white/95 border border-[#E5E7EB] text-[#111827] hover:text-[#B91C1C] flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="p-4 bg-white border border-dashed border-[#D1D5DB] rounded-xl text-xs text-[#6B7280]">
                      Required — upload a Task Manager, DxDiag, or rig photo to unlock the public Specs Verified badge.
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* STEP 3: Independent Consoles, Racing Sims & VR Rigs */}
        {step === 2 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-base font-semibold text-[#111827]">
                Consoles, Racing Sims &amp; VR Rigs
              </h2>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Toggle any zone independently. Add individual Racing Sims or VR Rigs with their own hardware specs &amp; hourly rates, or split multi-unit rows into independent rigs.
              </p>
            </div>

            {/* 3A: Consoles */}
            <div className="space-y-3 pb-5 border-b border-[#E5E7EB]">
              <label className="flex items-center justify-between gap-4 p-4 bg-white border border-[#E5E7EB] rounded-xl cursor-pointer select-none">
                <div>
                  <p className="text-sm font-medium text-[#111827]">
                    Console Stations ({optOutConsoles ? 'Off' : 'Enabled'})
                  </p>
                  <p className="text-xs text-[#6B7280]">
                    PS5, Xbox Series X, Switch — with optional extra-controller pricing
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={!optOutConsoles}
                  onClick={() => {
                    setOptOutConsoles((prev) => !prev);
                    setError('');
                  }}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    !optOutConsoles ? 'bg-[#111827]' : 'bg-[#D1D5DB]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-white transition-transform ${
                      !optOutConsoles ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </label>

              {!optOutConsoles && (
                <div className="space-y-3">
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
                    {consoles.map((row, idx) => {
                      const baseRate = Math.max(0, Math.round(Number(row.pricePerHour) || 0));
                      const extraRate = Math.max(
                        0,
                        Math.round(Number(row.extraPlayerPricePerHour || '0') || 0)
                      );
                      const maxPlayers = Math.max(
                        1,
                        Math.min(8, Math.round(Number(row.maxPlayersPerConsole || '4') || 4))
                      );
                      const unitCount = Math.max(1, Math.round(Number(row.count) || 1));

                      return (
                        <div
                          key={row.id}
                          className="p-4 bg-white border border-[#E5E7EB] rounded-xl space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-medium text-[#6B7280]">
                              Console #{idx + 1}
                            </span>
                            <div className="flex items-center gap-3">
                              {unitCount > 1 && (
                                <button
                                  type="button"
                                  onClick={() => splitConsoleRow(row.id)}
                                  className="text-xs font-medium text-[#111827] hover:underline inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Split className="w-3.5 h-3.5" />
                                  <span>Split into {unitCount} Independent Consoles</span>
                                </button>
                              )}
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
                                1P Base (₹/hr) *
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
                                Units *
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

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                            <div>
                              <label className="block text-xs text-[#6B7280] mb-1">
                                Extra Player / Controller (₹/hr)
                              </label>
                              <input
                                type="number"
                                min={0}
                                value={row.extraPlayerPricePerHour}
                                onChange={(e) =>
                                  updateConsoleRow(
                                    row.id,
                                    'extraPlayerPricePerHour',
                                    e.target.value
                                  )
                                }
                                placeholder="50"
                                className="w-full h-10 px-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg font-mono text-sm text-[#111827] focus:bg-white focus:border-[#111827] tabular-nums"
                              />
                            </div>
                            <div>
                              <label className="block text-xs text-[#6B7280] mb-1">
                                Max Players per Console
                              </label>
                              <select
                                value={row.maxPlayersPerConsole}
                                onChange={(e) =>
                                  updateConsoleRow(
                                    row.id,
                                    'maxPlayersPerConsole',
                                    e.target.value
                                  )
                                }
                                className="w-full h-10 px-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg font-mono text-sm text-[#111827] focus:bg-white focus:border-[#111827] tabular-nums"
                              >
                                {[1, 2, 3, 4, 5, 6, 7, 8].map((cnt) => (
                                  <option key={cnt} value={String(cnt)}>
                                    Up to {cnt} {cnt === 1 ? 'player' : 'players'}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          {baseRate > 0 && (
                            <p className="text-[11px] font-mono text-[#6B7280] tabular-nums">
                              Pricing preview: 1P ₹{baseRate}/hr
                              {maxPlayers >= 2
                                ? ` · 2P ₹${baseRate + extraRate}/hr`
                                : ''}
                              {maxPlayers > 2
                                ? ` · ${maxPlayers}P ₹${baseRate + extraRate * (maxPlayers - 1)}/hr`
                                : ''}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => addConsoleRow()}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E5E7EB] bg-white text-xs font-medium text-[#111827] hover:border-[#111827] transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Console</span>
                  </button>
                </div>
              )}
            </div>

            {/* 3B: Racing Simulators (Every Single Rig Independent) */}
            <div className="space-y-3 pb-5 border-b border-[#E5E7EB]">
              <label className="flex items-center justify-between gap-4 p-4 bg-white border border-[#E5E7EB] rounded-xl cursor-pointer select-none">
                <div>
                  <p className="text-sm font-medium text-[#111827]">
                    Racing Simulators ({hasRacingSims ? 'Enabled' : 'Off'})
                  </p>
                  <p className="text-xs text-[#6B7280]">
                    Configure every single racing rig independently with its own wheelbase, motion/display, and ₹/hr rate
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={hasRacingSims}
                  onClick={() => {
                    const next = !hasRacingSims;
                    setHasRacingSims(next);
                    if (next && racingSims.length === 0) {
                      addRacingSimRow(QUICK_RACING_SIM_TEMPLATES[1]);
                    }
                    setError('');
                  }}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    hasRacingSims ? 'bg-[#111827]' : 'bg-[#D1D5DB]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-white transition-transform ${
                      hasRacingSims ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </label>

              {hasRacingSims && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-[#6B7280]">Quick add independent rig:</span>
                    {QUICK_RACING_SIM_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.name}
                        type="button"
                        onClick={() => addRacingSimRow(tpl)}
                        className="min-h-[34px] px-3 py-1 rounded-lg bg-white border border-[#E5E7EB] text-xs font-medium text-[#111827] hover:border-[#111827] transition-colors cursor-pointer"
                      >
                        + {tpl.name}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-3">
                    {racingSims.map((sim, idx) => {
                      const qty = Math.max(1, Math.round(Number(sim.count) || 1));
                      return (
                        <div
                          key={sim.id}
                          className="p-4 bg-white border border-[#E5E7EB] rounded-xl space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#111827]">
                              {qty === 1
                                ? `Independent Racing Sim #${idx + 1}`
                                : `Racing Sim Group #${idx + 1} (${qty} identical rigs)`}
                            </span>
                            <div className="flex items-center gap-3">
                              {qty > 1 && (
                                <button
                                  type="button"
                                  onClick={() => splitRacingSimRow(sim.id)}
                                  className="text-xs font-medium text-[#111827] hover:underline inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Split className="w-3.5 h-3.5" />
                                  <span>Split into {qty} Independent Sims</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setRacingSims((prev) =>
                                    prev.filter((r) => r.id !== sim.id)
                                  )
                                }
                                aria-label="Remove racing sim"
                                className="text-xs text-[#6B7280] hover:text-[#B91C1C] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Remove</span>
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                            <div className="sm:col-span-6">
                              <label className="block text-xs text-[#6B7280] mb-1">
                                Rig Name / Bay Label *
                              </label>
                              <input
                                type="text"
                                value={sim.name}
                                onChange={(e) =>
                                  updateRacingSimRow(sim.id, 'name', e.target.value)
                                }
                                placeholder="e.g. F1 Motion Sim #1"
                                className="w-full h-10 px-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg text-sm text-[#111827] focus:bg-white focus:border-[#111827]"
                              />
                            </div>
                            <div className="sm:col-span-3">
                              <label className="block text-xs text-[#6B7280] mb-1">
                                Rate (₹/hr) *
                              </label>
                              <input
                                type="number"
                                min={10}
                                value={sim.pricePerHour}
                                onChange={(e) =>
                                  updateRacingSimRow(sim.id, 'pricePerHour', e.target.value)
                                }
                                className="w-full h-10 px-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg font-mono text-sm text-[#111827] focus:bg-white focus:border-[#111827] tabular-nums"
                              />
                            </div>
                            <div className="sm:col-span-3">
                              <label className="block text-xs text-[#6B7280] mb-1">
                                Units (1 = single rig) *
                              </label>
                              <input
                                type="number"
                                min={1}
                                value={sim.count}
                                onChange={(e) =>
                                  updateRacingSimRow(sim.id, 'count', e.target.value)
                                }
                                className="w-full h-10 px-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg font-mono text-sm text-[#111827] focus:bg-white focus:border-[#111827] tabular-nums"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <div className="flex items-center justify-between gap-2 mb-1">
                                <label className="block text-xs text-[#6B7280]">
                                  Wheelbase &amp; Pedals *
                                </label>
                                <select
                                  aria-label="Choose wheelbase preset"
                                  value=""
                                  onChange={(e) => {
                                    if (e.target.value) {
                                      updateRacingSimRow(sim.id, 'wheelbaseSpec', e.target.value);
                                    }
                                  }}
                                  className="text-[11px] text-[#111827] bg-transparent underline cursor-pointer max-w-[140px]"
                                >
                                  <option value="">Presets...</option>
                                  {SIM_WHEELBASE_PRESETS.map((p) => (
                                    <option key={p} value={p}>
                                      {p}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <input
                                type="text"
                                value={sim.wheelbaseSpec}
                                onChange={(e) =>
                                  updateRacingSimRow(sim.id, 'wheelbaseSpec', e.target.value)
                                }
                                placeholder="e.g. Moza R9 Direct Drive + Load Cell Pedals"
                                className="w-full h-10 px-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg text-xs text-[#111827] focus:bg-white focus:border-[#111827]"
                              />
                            </div>

                            <div>
                              <div className="flex items-center justify-between gap-2 mb-1">
                                <label className="block text-xs text-[#6B7280]">
                                  Motion &amp; Display *
                                </label>
                                <select
                                  aria-label="Choose motion and display preset"
                                  value=""
                                  onChange={(e) => {
                                    if (e.target.value) {
                                      updateRacingSimRow(sim.id, 'motionAndDisplay', e.target.value);
                                    }
                                  }}
                                  className="text-[11px] text-[#111827] bg-transparent underline cursor-pointer max-w-[140px]"
                                >
                                  <option value="">Presets...</option>
                                  {SIM_DISPLAY_MOTION_PRESETS.map((p) => (
                                    <option key={p} value={p}>
                                      {p}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <input
                                type="text"
                                value={sim.motionAndDisplay}
                                onChange={(e) =>
                                  updateRacingSimRow(sim.id, 'motionAndDisplay', e.target.value)
                                }
                                placeholder='e.g. 3DOF Motion + Triple 144Hz'
                                className="w-full h-10 px-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg text-xs text-[#111827] focus:bg-white focus:border-[#111827]"
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => addRacingSimRow()}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E5E7EB] bg-white text-xs font-medium text-[#111827] hover:border-[#111827] transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Independent Racing Sim</span>
                  </button>
                </div>
              )}
            </div>

            {/* 3C: VR Rigs (Every Single Rig Independent) */}
            <div className="space-y-3">
              <label className="flex items-center justify-between gap-4 p-4 bg-white border border-[#E5E7EB] rounded-xl cursor-pointer select-none">
                <div>
                  <p className="text-sm font-medium text-[#111827]">
                    VR Rigs ({hasVrRigs ? 'Enabled' : 'Off'})
                  </p>
                  <p className="text-xs text-[#6B7280]">
                    Configure every single VR rig independently with its own headset, play space, and ₹/hr rate
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={hasVrRigs}
                  onClick={() => {
                    const next = !hasVrRigs;
                    setHasVrRigs(next);
                    if (next && vrRigs.length === 0) {
                      addVrRigRow(QUICK_VR_RIG_TEMPLATES[0]);
                    }
                    setError('');
                  }}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    hasVrRigs ? 'bg-[#111827]' : 'bg-[#D1D5DB]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-white transition-transform ${
                      hasVrRigs ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </label>

              {hasVrRigs && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-[#6B7280]">Quick add independent VR rig:</span>
                    {QUICK_VR_RIG_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.name}
                        type="button"
                        onClick={() => addVrRigRow(tpl)}
                        className="min-h-[34px] px-3 py-1 rounded-lg bg-white border border-[#E5E7EB] text-xs font-medium text-[#111827] hover:border-[#111827] transition-colors cursor-pointer"
                      >
                        + {tpl.name}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-3">
                    {vrRigs.map((vr, idx) => {
                      const qty = Math.max(1, Math.round(Number(vr.count) || 1));
                      return (
                        <div
                          key={vr.id}
                          className="p-4 bg-white border border-[#E5E7EB] rounded-xl space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#111827]">
                              {qty === 1
                                ? `Independent VR Rig #${idx + 1}`
                                : `VR Rig Group #${idx + 1} (${qty} identical bays)`}
                            </span>
                            <div className="flex items-center gap-3">
                              {qty > 1 && (
                                <button
                                  type="button"
                                  onClick={() => splitVrRigRow(vr.id)}
                                  className="text-xs font-medium text-[#111827] hover:underline inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Split className="w-3.5 h-3.5" />
                                  <span>Split into {qty} Independent Rigs</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setVrRigs((prev) => prev.filter((r) => r.id !== vr.id))
                                }
                                aria-label="Remove VR rig"
                                className="text-xs text-[#6B7280] hover:text-[#B91C1C] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Remove</span>
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                            <div className="sm:col-span-6">
                              <label className="block text-xs text-[#6B7280] mb-1">
                                Rig Name / Bay Label *
                              </label>
                              <input
                                type="text"
                                value={vr.name}
                                onChange={(e) =>
                                  updateVrRigRow(vr.id, 'name', e.target.value)
                                }
                                placeholder="e.g. Quest 3 Arena #1"
                                className="w-full h-10 px-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg text-sm text-[#111827] focus:bg-white focus:border-[#111827]"
                              />
                            </div>
                            <div className="sm:col-span-3">
                              <label className="block text-xs text-[#6B7280] mb-1">
                                Rate (₹/hr) *
                              </label>
                              <input
                                type="number"
                                min={10}
                                value={vr.pricePerHour}
                                onChange={(e) =>
                                  updateVrRigRow(vr.id, 'pricePerHour', e.target.value)
                                }
                                className="w-full h-10 px-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg font-mono text-sm text-[#111827] focus:bg-white focus:border-[#111827] tabular-nums"
                              />
                            </div>
                            <div className="sm:col-span-3">
                              <label className="block text-xs text-[#6B7280] mb-1">
                                Units (1 = single rig) *
                              </label>
                              <input
                                type="number"
                                min={1}
                                value={vr.count}
                                onChange={(e) =>
                                  updateVrRigRow(vr.id, 'count', e.target.value)
                                }
                                className="w-full h-10 px-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg font-mono text-sm text-[#111827] focus:bg-white focus:border-[#111827] tabular-nums"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <div className="flex items-center justify-between gap-2 mb-1">
                                <label className="block text-xs text-[#6B7280]">
                                  VR Headset *
                                </label>
                                <select
                                  aria-label="Choose VR headset preset"
                                  value=""
                                  onChange={(e) => {
                                    if (e.target.value) {
                                      updateVrRigRow(vr.id, 'headsetSpec', e.target.value);
                                    }
                                  }}
                                  className="text-[11px] text-[#111827] bg-transparent underline cursor-pointer max-w-[140px]"
                                >
                                  <option value="">Presets...</option>
                                  {VR_HEADSET_PRESETS.map((p) => (
                                    <option key={p} value={p}>
                                      {p}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <input
                                type="text"
                                value={vr.headsetSpec}
                                onChange={(e) =>
                                  updateVrRigRow(vr.id, 'headsetSpec', e.target.value)
                                }
                                placeholder="e.g. Meta Quest 3 (Wireless PCVR)"
                                className="w-full h-10 px-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg text-xs text-[#111827] focus:bg-white focus:border-[#111827]"
                              />
                            </div>

                            <div>
                              <div className="flex items-center justify-between gap-2 mb-1">
                                <label className="block text-xs text-[#6B7280]">
                                  Play Space &amp; Tracking *
                                </label>
                                <select
                                  aria-label="Choose VR play space preset"
                                  value=""
                                  onChange={(e) => {
                                    if (e.target.value) {
                                      updateVrRigRow(vr.id, 'playSpace', e.target.value);
                                    }
                                  }}
                                  className="text-[11px] text-[#111827] bg-transparent underline cursor-pointer max-w-[140px]"
                                >
                                  <option value="">Presets...</option>
                                  {VR_PLAYSPACE_PRESETS.map((p) => (
                                    <option key={p} value={p}>
                                      {p}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <input
                                type="text"
                                value={vr.playSpace}
                                onChange={(e) =>
                                  updateVrRigRow(vr.id, 'playSpace', e.target.value)
                                }
                                placeholder="e.g. Free-Roam Wireless Arena (4m × 4m)"
                                className="w-full h-10 px-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg text-xs text-[#111827] focus:bg-white focus:border-[#111827]"
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => addVrRigRow()}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E5E7EB] bg-white text-xs font-medium text-[#111827] hover:border-[#111827] transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Independent VR Rig</span>
                  </button>
                </div>
              )}
            </div>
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
                <p className="text-xs text-[#6B7280] mt-0.5 leading-relaxed">
                  Gamers pay the exact locked total (booking + ₹
                  {WASDO_BOOKING_FEE_INR} Wasdo convenience fee) directly to this
                  UPI ID via UPI app or QR code. Your cafe gets a{' '}
                  <span className="font-semibold text-[#111827]">
                    {WASDO_CAFE_FREE_TRIAL_DAYS}-day free trial
                  </span>{' '}
                  (₹0 cafe fee for 15 days), then ₹{WASDO_CAFE_HOURLY_FEE_INR}/rig/hr
                  + collected ₹{WASDO_BOOKING_FEE_INR} convenience fees weekly to{' '}
                  <span className="font-mono font-medium text-[#111827]">
                    {WASDO_UPI_ID}
                  </span>
                  .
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
                {resolvedCity}
                {hasPcs
                  ? ` · ₹${hourlyPcPrice}/hr PC (${pcCount} PCs · ${gpu} · ${monitorHz}Hz)`
                  : ' · No PC Zone'}
              </p>
              <p className="text-[#4B5563]">
                Photos: Cover uploaded · {galleryImages.length} gallery
                {hasPcs ? ' · Specs Verified proof attached' : ''}
              </p>
              {!optOutConsoles && consoles.length > 0 && (
                <p className="text-[#4B5563]">
                  Consoles:{' '}
                  {consoles
                    .map(
                      (c) =>
                        `${c.name} ×${c.count} (₹${c.pricePerHour}/hr${
                          Number(c.extraPlayerPricePerHour || '0') > 0
                            ? ` +₹${c.extraPlayerPricePerHour}/extra player, max ${c.maxPlayersPerConsole || '4'}P`
                            : ''
                        })`
                    )
                    .join(', ')}
                </p>
              )}
              {hasRacingSims && racingSims.length > 0 && (
                <p className="text-[#4B5563]">
                  Racing Sims:{' '}
                  {racingSims
                    .map((s) => `${s.name} ×${s.count} (₹${s.pricePerHour}/hr)`)
                    .join(', ')}
                </p>
              )}
              {hasVrRigs && vrRigs.length > 0 && (
                <p className="text-[#4B5563]">
                  VR Rigs:{' '}
                  {vrRigs
                    .map((v) => `${v.name} ×${v.count} (₹${v.pricePerHour}/hr)`)
                    .join(', ')}
                </p>
              )}
              <p className="text-[#4B5563]">
                Direct UPI:{' '}
                <span className="font-mono text-[#111827]">
                  {cafeUpiId} ({accountHolderName})
                </span>
              </p>
              <p className="text-[#4B5563]">
                Plan:{' '}
                <span className="font-medium text-[#111827]">
                  {WASDO_CAFE_FREE_TRIAL_DAYS}-Day Free Trial
                </span>{' '}
                (₹0 cafe fee for first 15 days, then ₹{WASDO_CAFE_HOURLY_FEE_INR}/rig/hr · gamers pay ₹{WASDO_BOOKING_FEE_INR} convenience fee)
              </p>
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="text-xs font-medium text-[#B91C1C]">
            {error}
          </p>
        )}

        {!coverImageUrl && (
          <p className="text-xs text-[#B91C1C]">
            Main Cover Photo is required before publishing your cafe.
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
              disabled={
                uploadingPhotos ||
                (step === 0 && !coverImageUrl) ||
                (step === 1 && hasPcs && !specsProofImageUrl)
              }
              className="min-h-[44px] px-5 py-2 rounded-xl bg-[#111827] text-white text-sm font-medium hover:bg-[#1F2937] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span>{uploadingPhotos ? 'Compressing...' : 'Continue'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={
                submitting ||
                uploadingPhotos ||
                !coverImageUrl ||
                (hasPcs && !specsProofImageUrl)
              }
              className="min-h-[44px] px-5 py-2 rounded-xl bg-[#111827] text-white text-sm font-semibold hover:bg-[#1F2937] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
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
