import { useEffect, useState } from 'react';
import {
  Camera,
  Check,
  Gamepad2,
  ImagePlus,
  LogOut,
  Plus,
  ShieldCheck,
  Split,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  Cafe,
  ConsoleOption,
  RacingSimOption,
  UserSession,
  VrRigOption,
} from '../types/wasdo';
import { readUploadedImage } from '../lib/imageUpload';
import { buildSampleCafeUpiId, isValidUpiVpa } from '../lib/payments';
import type { CafeLoyaltyCardEntry } from '../lib/loyalty';
import { LoyaltyCardList } from './LoyaltyCard';
import {
  CITY_OTHER_VALUE,
  CPU_PRESETS,
  GPU_PRESETS,
  INDIAN_CITIES,
  matchStandardIndianCity,
  MAX_GALLERY_PHOTOS,
  MONITOR_HZ_PRESETS,
  normalizeLegacyCpu,
  normalizeLegacyGpu,
  normalizeLegacyMonitorHz,
  normalizeLegacyRam,
  QUICK_RACING_SIM_TEMPLATES,
  QUICK_VR_RIG_TEMPLATES,
  RAM_PRESETS,
  SIM_DISPLAY_MOTION_PRESETS,
  SIM_WHEELBASE_PRESETS,
  VR_HEADSET_PRESETS,
  VR_PLAYSPACE_PRESETS,
} from '../lib/presets';

interface ProfileViewProps {
  user: UserSession;
  ownerCafes: Cafe[];
  loyaltyCards?: CafeLoyaltyCardEntry[];
  onSaveProfile: (
    updates: Partial<Pick<UserSession, 'name' | 'phone' | 'bio' | 'avatarUrl'>>
  ) => Promise<void>;
  onSwitchRole: (nextRole: UserSession['role']) => Promise<void>;
  onUpdateCafe: (cafe: Cafe) => Promise<void>;
  onLogout: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'W';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function ProfileView({
  user,
  ownerCafes,
  loyaltyCards,
  onSaveProfile,
  onSwitchRole,
  onUpdateCafe,
  onLogout,
}: ProfileViewProps) {
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone || '');
  const [bio, setBio] = useState(user.bio || '');
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSavedMsg, setProfileSavedMsg] = useState('');
  const [uploadError, setUploadError] = useState('');

  // Cafe owner photo & details editor state
  const [selectedCafeId, setSelectedCafeId] = useState<string>(
    ownerCafes[0]?.id || ''
  );
  const activeCafe =
    ownerCafes.find((c) => c.id === selectedCafeId) || ownerCafes[0] || null;

  const initialMatchedCity = activeCafe
    ? matchStandardIndianCity(activeCafe.city)
    : INDIAN_CITIES[0];

  const [cafeName, setCafeName] = useState(activeCafe?.name || '');
  const [cafeCityOption, setCafeCityOption] = useState<string>(
    initialMatchedCity || CITY_OTHER_VALUE
  );
  const [cafeCustomCity, setCafeCustomCity] = useState<string>(
    initialMatchedCity ? '' : activeCafe?.city || ''
  );
  const [cafeArea, setCafeArea] = useState(activeCafe?.area || '');
  const [cafeAddress, setCafeAddress] = useState(activeCafe?.address || '');
  const [cafeHours, setCafeHours] = useState(activeCafe?.openHours || '');
  const [cafeDesc, setCafeDesc] = useState(activeCafe?.description || '');
  const [cafeGpu, setCafeGpu] = useState<string>(
    normalizeLegacyGpu(activeCafe?.pcSpecs?.gpu)
  );
  const [cafeCpu, setCafeCpu] = useState<string>(
    normalizeLegacyCpu(activeCafe?.pcSpecs?.cpu)
  );
  const [cafeRam, setCafeRam] = useState<string>(
    normalizeLegacyRam(activeCafe?.pcSpecs?.ram)
  );
  const [cafeMonitorHz, setCafeMonitorHz] = useState<string>(
    String(normalizeLegacyMonitorHz(activeCafe?.pcSpecs?.monitorHz))
  );
  const [cafeMonitorDetails, setCafeMonitorDetails] = useState<string>(
    activeCafe?.pcSpecs?.monitorDetails || ''
  );
  const [cafePcCount, setCafePcCount] = useState<string>(
    String(activeCafe?.pcSpecs?.pcCount || 10)
  );
  const [cafeSpecsProofUrl, setCafeSpecsProofUrl] = useState<string>(
    activeCafe?.specsProofImageUrl || ''
  );
  const [cafePayeeName, setCafePayeeName] = useState(
    activeCafe?.payoutDetails?.accountHolderName || activeCafe?.name || ''
  );
  const [cafeUpiId, setCafeUpiId] = useState(
    activeCafe?.payoutDetails?.upiId ||
      (activeCafe ? buildSampleCafeUpiId(activeCafe.name) : '')
  );
  const [cafeCoverUrl, setCafeCoverUrl] = useState(activeCafe?.imageUrl || '');
  const [cafeGallery, setCafeGallery] = useState<string[]>(
    (activeCafe?.galleryImages || []).slice(0, MAX_GALLERY_PHOTOS)
  );
  const [cafeHasPcs, setCafeHasPcs] = useState<boolean>(
    activeCafe?.hasPcs !== false
  );
  const [cafeHourlyPcPrice, setCafeHourlyPcPrice] = useState<string>(
    String(activeCafe?.hourlyPcPrice || 120)
  );
  const [cafeHasConsoles, setCafeHasConsoles] = useState<boolean>(
    Boolean(activeCafe?.hasConsoles && (activeCafe?.consoles?.length || 0) > 0)
  );
  const [cafeConsoles, setCafeConsoles] = useState<
    Array<{
      id: string;
      name: string;
      pricePerHour: string;
      extraPlayerPricePerHour: string;
      maxPlayersPerConsole: string;
      count: string;
    }>
  >(() =>
    (activeCafe?.consoles || []).map((c) => ({
      id: c.id,
      name: c.name,
      pricePerHour: String(c.pricePerHour),
      extraPlayerPricePerHour: String(c.extraPlayerPricePerHour ?? 0),
      maxPlayersPerConsole: String(c.maxPlayersPerConsole ?? 4),
      count: String(c.count),
    }))
  );
  const [cafeHasRacingSims, setCafeHasRacingSims] = useState<boolean>(
    Boolean(activeCafe?.hasRacingSims && (activeCafe?.racingSims?.length || 0) > 0)
  );
  const [cafeRacingSims, setCafeRacingSims] = useState<
    Array<{
      id: string;
      name: string;
      wheelbaseSpec: string;
      motionAndDisplay: string;
      pricePerHour: string;
      count: string;
    }>
  >(() =>
    (activeCafe?.racingSims || []).map((s) => ({
      id: s.id,
      name: s.name,
      wheelbaseSpec: s.wheelbaseSpec,
      motionAndDisplay: s.motionAndDisplay,
      pricePerHour: String(s.pricePerHour),
      count: String(s.count),
    }))
  );
  const [cafeHasVrRigs, setCafeHasVrRigs] = useState<boolean>(
    Boolean(activeCafe?.hasVrRigs && (activeCafe?.vrRigs?.length || 0) > 0)
  );
  const [cafeVrRigs, setCafeVrRigs] = useState<
    Array<{
      id: string;
      name: string;
      headsetSpec: string;
      playSpace: string;
      pricePerHour: string;
      count: string;
    }>
  >(() =>
    (activeCafe?.vrRigs || []).map((v) => ({
      id: v.id,
      name: v.name,
      headsetSpec: v.headsetSpec,
      playSpace: v.playSpace,
      pricePerHour: String(v.pricePerHour),
      count: String(v.count),
    }))
  );
  const [uploadingCafeImages, setUploadingCafeImages] = useState(false);
  const [savingCafe, setSavingCafe] = useState(false);
  const [cafeSavedMsg, setCafeSavedMsg] = useState('');

  useEffect(() => {
    if (!activeCafe) return;
    const matched = matchStandardIndianCity(activeCafe.city);
    setCafeName(activeCafe.name);
    setCafeCityOption(matched || CITY_OTHER_VALUE);
    setCafeCustomCity(matched ? '' : activeCafe.city || '');
    setCafeArea(activeCafe.area || '');
    setCafeAddress(activeCafe.address);
    setCafeHours(activeCafe.openHours);
    setCafeDesc(activeCafe.description || '');
    setCafeHasPcs(activeCafe.hasPcs !== false);
    setCafeGpu(normalizeLegacyGpu(activeCafe.pcSpecs?.gpu));
    setCafeCpu(normalizeLegacyCpu(activeCafe.pcSpecs?.cpu));
    setCafeRam(normalizeLegacyRam(activeCafe.pcSpecs?.ram));
    setCafeMonitorHz(String(normalizeLegacyMonitorHz(activeCafe.pcSpecs?.monitorHz)));
    setCafeMonitorDetails(activeCafe.pcSpecs?.monitorDetails || '');
    setCafePcCount(String(Math.max(1, activeCafe.pcSpecs?.pcCount || 10)));
    setCafeSpecsProofUrl(activeCafe.specsProofImageUrl || '');
    setCafePayeeName(
      activeCafe.payoutDetails?.accountHolderName || activeCafe.name
    );
    setCafeUpiId(
      activeCafe.payoutDetails?.upiId || buildSampleCafeUpiId(activeCafe.name)
    );
    setCafeCoverUrl(activeCafe.imageUrl || '');
    setCafeGallery((activeCafe.galleryImages || []).slice(0, MAX_GALLERY_PHOTOS));
    setCafeHourlyPcPrice(String(activeCafe.hourlyPcPrice || 120));
    setCafeHasConsoles(
      Boolean(activeCafe.hasConsoles && (activeCafe.consoles?.length || 0) > 0)
    );
    setCafeConsoles(
      (activeCafe.consoles || []).map((c) => ({
        id: c.id,
        name: c.name,
        pricePerHour: String(c.pricePerHour),
        extraPlayerPricePerHour: String(c.extraPlayerPricePerHour ?? 0),
        maxPlayersPerConsole: String(c.maxPlayersPerConsole ?? 4),
        count: String(c.count),
      }))
    );
    setCafeHasRacingSims(
      Boolean(activeCafe.hasRacingSims && (activeCafe.racingSims?.length || 0) > 0)
    );
    setCafeRacingSims(
      (activeCafe.racingSims || []).map((s) => ({
        id: s.id,
        name: s.name,
        wheelbaseSpec: s.wheelbaseSpec,
        motionAndDisplay: s.motionAndDisplay,
        pricePerHour: String(s.pricePerHour),
        count: String(s.count),
      }))
    );
    setCafeHasVrRigs(
      Boolean(activeCafe.hasVrRigs && (activeCafe.vrRigs?.length || 0) > 0)
    );
    setCafeVrRigs(
      (activeCafe.vrRigs || []).map((v) => ({
        id: v.id,
        name: v.name,
        headsetSpec: v.headsetSpec,
        playSpace: v.playSpace,
        pricePerHour: String(v.pricePerHour),
        count: String(v.count),
      }))
    );
    setCafeSavedMsg('');
  }, [
    activeCafe?.id,
    activeCafe?.hasPcs,
    activeCafe?.consoles,
    activeCafe?.hasConsoles,
    activeCafe?.racingSims,
    activeCafe?.hasRacingSims,
    activeCafe?.vrRigs,
    activeCafe?.hasVrRigs,
    activeCafe?.hourlyPcPrice,
  ]);

  const resolvedCafeCity =
    cafeCityOption === CITY_OTHER_VALUE ? cafeCustomCity.trim() : cafeCityOption;

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    try {
      const dataUrl = await readUploadedImage(file, 800, 0.7, 95_000);
      setAvatarUrl(dataUrl);
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Failed to load image.');
    } finally {
      e.target.value = '';
    }
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    setUploadingCafeImages(true);
    try {
      const dataUrl = await readUploadedImage(file, 800, 0.7, 95_000);
      setCafeCoverUrl(dataUrl);
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Failed to load cover image.');
    } finally {
      setUploadingCafeImages(false);
      e.target.value = '';
    }
  };

  const handleSpecsProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    setUploadingCafeImages(true);
    try {
      const dataUrl = await readUploadedImage(file, 800, 0.7, 95_000);
      setCafeSpecsProofUrl(dataUrl);
    } catch (err: unknown) {
      setUploadError(
        err instanceof Error ? err.message : 'Failed to load specs verification photo.'
      );
    } finally {
      setUploadingCafeImages(false);
      e.target.value = '';
    }
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const remainingSlots = Math.max(0, MAX_GALLERY_PHOTOS - cafeGallery.length);
    if (remainingSlots === 0) {
      setUploadError(`Maximum ${MAX_GALLERY_PHOTOS} gallery photos allowed.`);
      e.target.value = '';
      return;
    }
    setUploadError('');
    setUploadingCafeImages(true);
    try {
      const uploaded = await Promise.all(
        files
          .slice(0, remainingSlots)
          .map((f) => readUploadedImage(f, 800, 0.7, 95_000))
      );
      setCafeGallery((prev) => [...prev, ...uploaded].slice(0, MAX_GALLERY_PHOTOS));
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Failed to load gallery image.');
    } finally {
      setUploadingCafeImages(false);
      e.target.value = '';
    }
  };

  const handleSubmitProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSavingProfile(true);
    setProfileSavedMsg('');
    setUploadError('');
    try {
      await onSaveProfile({
        name: name.trim(),
        phone: phone.trim(),
        bio: bio.trim(),
        avatarUrl,
      });
      setProfileSavedMsg('Published!');
      window.setTimeout(() => setProfileSavedMsg(''), 3000);
    } catch (err: unknown) {
      setUploadError(
        err instanceof Error ? err.message : 'Could not save profile.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSubmitCafeDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCafe || !cafeName.trim()) {
      setUploadError('Please enter your cafe name.');
      return;
    }
    if (!cafeCoverUrl) {
      setUploadError('Main Cover Photo is required before saving cafe details.');
      return;
    }
    if (!resolvedCafeCity || !cafeArea.trim()) {
      setUploadError('Please select a city and enter your area/locality.');
      return;
    }
    if (cafeHasPcs && !cafeSpecsProofUrl) {
      setUploadError(
        'Specs Verification Photo / Screenshot is required when Gaming PCs are enabled.'
      );
      return;
    }
    if (!cafePayeeName.trim()) {
      setUploadError('Enter the Payee Name for cafe UPI payments.');
      return;
    }
    if (!isValidUpiVpa(cafeUpiId)) {
      setUploadError(
        'Enter a valid Cafe UPI ID (VPA), e.g. cafename@okicici or cafename@ybl.'
      );
      return;
    }

    let parsedHourlyPcPrice = Math.max(
      1,
      Math.min(50000, Math.round(Number(cafeHourlyPcPrice) || 120))
    );
    if (cafeHasPcs) {
      if (!Number.isFinite(Number(cafeHourlyPcPrice)) || Number(cafeHourlyPcPrice) <= 0) {
        setUploadError('Enter a valid hourly PC rate in ₹.');
        return;
      }
      parsedHourlyPcPrice = Math.max(
        1,
        Math.min(50000, Math.round(Number(cafeHourlyPcPrice)))
      );
    }

    if (!cafeHasPcs && !cafeHasConsoles && !cafeHasRacingSims && !cafeHasVrRigs) {
      setUploadError(
        'Enable at least one station zone (Gaming PCs, Consoles, Racing Sims, or VR Rigs).'
      );
      return;
    }

    let normalizedConsoles: ConsoleOption[] = [];
    if (cafeHasConsoles) {
      if (cafeConsoles.length === 0) {
        setUploadError('Add at least 1 console type or switch Consoles off.');
        return;
      }
      for (const c of cafeConsoles) {
        if (!c.name.trim()) {
          setUploadError('Every console must have a name (e.g. PlayStation 5).');
          return;
        }
        const base = Number(c.pricePerHour);
        if (!Number.isFinite(base) || base <= 0) {
          setUploadError(`Enter a valid 1-player hourly rate for ${c.name.trim()}.`);
          return;
        }
        const extra = Number(c.extraPlayerPricePerHour || '0');
        if (!Number.isFinite(extra) || extra < 0) {
          setUploadError(`Extra player / controller rate for ${c.name.trim()} must be ₹0 or more.`);
          return;
        }
        const pods = Number(c.count);
        if (!Number.isFinite(pods) || pods < 1) {
          setUploadError(`Enter at least 1 console unit for ${c.name.trim()}.`);
          return;
        }
      }
      normalizedConsoles = cafeConsoles.map((c, idx) => ({
        id: c.id || `con-${Date.now()}-${idx}`,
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
        count: Math.max(1, Math.round(Number(c.count))),
      }));
    }

    let normalizedSims: RacingSimOption[] = [];
    if (cafeHasRacingSims) {
      if (cafeRacingSims.length === 0) {
        setUploadError('Add at least 1 Racing Sim rig or switch Racing Sims off.');
        return;
      }
      for (const sim of cafeRacingSims) {
        if (!sim.name.trim()) {
          setUploadError('Every Racing Sim rig must have an independent name.');
          return;
        }
        if (!sim.wheelbaseSpec.trim() || !sim.motionAndDisplay.trim()) {
          setUploadError(`Enter wheelbase and motion/display specs for ${sim.name.trim()}.`);
          return;
        }
        const rate = Number(sim.pricePerHour);
        if (!Number.isFinite(rate) || rate <= 0) {
          setUploadError(`Enter a valid hourly rate for ${sim.name.trim()}.`);
          return;
        }
        const cnt = Number(sim.count);
        if (!Number.isFinite(cnt) || cnt < 1) {
          setUploadError(`Enter at least 1 unit for ${sim.name.trim()}.`);
          return;
        }
      }
      normalizedSims = cafeRacingSims.map((s, idx) => ({
        id: s.id || `sim-${Date.now()}-${idx}`,
        name: s.name.trim(),
        wheelbaseSpec: s.wheelbaseSpec.trim(),
        motionAndDisplay: s.motionAndDisplay.trim(),
        pricePerHour: Math.round(Number(s.pricePerHour)),
        count: Math.max(1, Math.round(Number(s.count))),
      }));
    }

    let normalizedVr: VrRigOption[] = [];
    if (cafeHasVrRigs) {
      if (cafeVrRigs.length === 0) {
        setUploadError('Add at least 1 VR Rig or switch VR Rigs off.');
        return;
      }
      for (const vr of cafeVrRigs) {
        if (!vr.name.trim()) {
          setUploadError('Every VR Rig must have an independent name.');
          return;
        }
        if (!vr.headsetSpec.trim() || !vr.playSpace.trim()) {
          setUploadError(`Enter headset and play space specs for ${vr.name.trim()}.`);
          return;
        }
        const rate = Number(vr.pricePerHour);
        if (!Number.isFinite(rate) || rate <= 0) {
          setUploadError(`Enter a valid hourly rate for ${vr.name.trim()}.`);
          return;
        }
        const cnt = Number(vr.count);
        if (!Number.isFinite(cnt) || cnt < 1) {
          setUploadError(`Enter at least 1 unit for ${vr.name.trim()}.`);
          return;
        }
      }
      normalizedVr = cafeVrRigs.map((v, idx) => ({
        id: v.id || `vr-${Date.now()}-${idx}`,
        name: v.name.trim(),
        headsetSpec: v.headsetSpec.trim(),
        playSpace: v.playSpace.trim(),
        pricePerHour: Math.round(Number(v.pricePerHour)),
        count: Math.max(1, Math.round(Number(v.count))),
      }));
    }

    const parsedPcCount = cafeHasPcs
      ? Math.max(1, Math.min(500, Math.round(Number(cafePcCount) || 1)))
      : 0;
    setSavingCafe(true);
    setCafeSavedMsg('');
    setUploadError('');
    try {
      await onUpdateCafe({
        ...activeCafe,
        name: cafeName.trim(),
        city: resolvedCafeCity,
        area: cafeArea.trim(),
        address: cafeAddress.trim() || `${cafeArea.trim()}, ${resolvedCafeCity}`,
        openHours: cafeHours.trim() || activeCafe.openHours,
        description: cafeDesc.trim(),
        hasPcs: cafeHasPcs,
        hourlyPcPrice: parsedHourlyPcPrice,
        pcSpecs: {
          gpu: cafeHasPcs ? cafeGpu : 'N/A (No PC Zone)',
          cpu: cafeHasPcs ? cafeCpu : 'N/A (No PC Zone)',
          ram: cafeHasPcs ? cafeRam : 'N/A',
          monitorHz: cafeHasPcs ? Number(cafeMonitorHz) || 240 : 144,
          monitorDetails: cafeHasPcs ? cafeMonitorDetails.trim() || undefined : undefined,
          pcCount: parsedPcCount,
        },
        hasConsoles: cafeHasConsoles && normalizedConsoles.length > 0,
        consoles: normalizedConsoles,
        hasRacingSims: cafeHasRacingSims && normalizedSims.length > 0,
        racingSims: normalizedSims,
        hasVrRigs: cafeHasVrRigs && normalizedVr.length > 0,
        vrRigs: normalizedVr,
        payoutDetails: {
          payoutMethod: 'upi',
          accountHolderName: cafePayeeName.trim(),
          upiId: cafeUpiId.trim(),
        },
        imageUrl: cafeCoverUrl,
        galleryImages: cafeGallery.slice(0, MAX_GALLERY_PHOTOS),
        specsProofImageUrl: cafeSpecsProofUrl || undefined,
        specsVerified: Boolean(cafeSpecsProofUrl),
      });
      setCafeSavedMsg('Published!');
      window.setTimeout(() => setCafeSavedMsg(''), 3000);
    } catch (err: unknown) {
      setUploadError(
        err instanceof Error ? err.message : 'Could not update cafe details.'
      );
    } finally {
      setSavingCafe(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-6 sm:pt-10 pb-28 md:pb-16 space-y-8">
      {/* Page Header */}
      <div className="pb-6 border-b border-[#E5E7EB] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#6B7280]">
            {user.role === 'owner' ? 'Cafe Owner Account' : 'Gamer Account'} ·{' '}
            {user.email}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-[#111827]">
            Edit Profile
          </h1>
          <p className="mt-1 text-sm text-[#4B5563]">
            {user.role === 'owner'
              ? 'Update your profile, cafe details, cover photo, and public listing gallery.'
              : 'Keep your contact details and photo ready for faster seat check-ins.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() =>
              void onSwitchRole(user.role === 'owner' ? 'gamer' : 'owner')
            }
            className="min-h-[42px] px-4 py-2 rounded-xl border border-[#111827] bg-white text-xs sm:text-sm font-medium text-[#111827] hover:bg-[#F8F9FA] inline-flex items-center gap-2 cursor-pointer"
          >
            <span>
              {user.role === 'owner'
                ? 'Switch to Gamer View'
                : 'Switch to Cafe Owner'}
            </span>
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] text-xs sm:text-sm font-medium text-[#111827] hover:border-[#111827] inline-flex items-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Log Out</span>
          </button>
        </div>
      </div>

      {uploadError && (
        <p role="alert" className="text-xs font-medium text-[#B91C1C]">
          {uploadError}
        </p>
      )}

      {user.role === 'gamer' && loyaltyCards && (
        <LoyaltyCardList cards={loyaltyCards} />
      )}

      {/* Personal Profile Card */}
      <form
        onSubmit={handleSubmitProfile}
        className="p-5 sm:p-6 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-5 border-b border-[#E5E7EB]">
          {/* Avatar Preview */}
          <div className="relative w-20 h-20 rounded-2xl overflow-hidden border border-[#E5E7EB] bg-white flex items-center justify-center shrink-0">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={`${name} profile`}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="font-display text-xl font-bold text-[#111827]">
                {getInitials(name || user.email)}
              </span>
            )}
          </div>

          <div className="space-y-2">
            <h2 className="text-base font-semibold text-[#111827]">
              Profile Picture
            </h2>
            <p className="text-xs text-[#6B7280]">
              Upload a JPG, PNG, or WebP photo. Previews update immediately.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <label className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-[#E5E7EB] text-xs font-medium text-[#111827] hover:border-[#111827] inline-flex items-center gap-1.5 cursor-pointer transition-colors">
                <Camera className="w-3.5 h-3.5" />
                <span>{avatarUrl ? 'Change Photo' : 'Upload Photo'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  className="sr-only"
                />
              </label>
              {avatarUrl && (
                <button
                  type="button"
                  onClick={() => setAvatarUrl('')}
                  className="min-h-[40px] px-3 py-2 rounded-xl text-xs font-medium text-[#6B7280] hover:text-[#B91C1C] cursor-pointer"
                >
                  Remove
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="profile-name"
              className="block text-xs font-medium text-[#374151] mb-1"
            >
              Full Name
            </label>
            <input
              id="profile-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
            />
          </div>

          <div>
            <label
              htmlFor="profile-phone"
              className="block text-xs font-medium text-[#374151] mb-1"
            >
              Phone Number
            </label>
            <input
              id="profile-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827] tabular-nums"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="profile-bio"
            className="block text-xs font-medium text-[#374151] mb-1"
          >
            {user.role === 'owner' ? 'Owner Bio' : 'Gamer Bio & Favorite Games'}
          </label>
          <textarea
            id="profile-bio"
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder={
              user.role === 'owner'
                ? 'Tell gamers about your venue and community events...'
                : 'e.g. Valorant Immortal, CS2 regular, prefers 240Hz+ rigs'
            }
            className="w-full p-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827] resize-none"
          />
        </div>

        <div className="flex items-center justify-between gap-4 pt-2">
          <div className="text-xs font-medium text-[#111827]">
            {profileSavedMsg && (
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-4 h-4" />
                {profileSavedMsg}
              </span>
            )}
          </div>
          <button
            type="submit"
            disabled={savingProfile}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#111827] text-white text-sm font-medium hover:bg-[#1F2937] transition-colors cursor-pointer disabled:opacity-60"
          >
            {savingProfile ? 'Saving...' : 'Save Profile'}
          </button>
        </div>
      </form>

      {/* Cafe Owner Cover & Gallery Photos + Details Section */}
      {user.role === 'owner' && activeCafe && (
        <form
          onSubmit={handleSubmitCafeDetails}
          className="p-5 sm:p-6 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E5E7EB]">
            <div>
              <h2 className="text-base font-semibold text-[#111827]">
                Cafe Details, Cover &amp; Gallery Photos
              </h2>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Uploaded photos appear live on your public Wasdo gamer listing.
              </p>
            </div>

            {ownerCafes.length > 1 && (
              <select
                value={activeCafe.id}
                onChange={(e) => setSelectedCafeId(e.target.value)}
                aria-label="Select cafe to edit"
                className="h-10 px-3 bg-white border border-[#E5E7EB] rounded-xl text-xs font-medium text-[#111827]"
              >
                {ownerCafes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.area})
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Mandatory Main Cover Photo Upload */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-[#374151]">
                Main Cover Photo *
              </p>
              <label className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white border border-[#E5E7EB] text-xs font-medium text-[#111827] hover:border-[#111827] inline-flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{cafeCoverUrl ? 'Change Cover' : 'Upload Cover *'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleCoverUpload}
                  className="sr-only"
                />
              </label>
            </div>
            <div className="relative rounded-xl overflow-hidden border border-[#E5E7EB] bg-white aspect-[16/9] max-h-60 flex items-center justify-center">
              {cafeCoverUrl ? (
                <>
                  <img
                    src={cafeCoverUrl}
                    alt={`${cafeName} cover`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setCafeCoverUrl('')}
                    aria-label="Remove main cover photo"
                    className="absolute top-2 right-2 w-8 h-8 rounded-lg bg-white/95 border border-[#E5E7EB] text-[#111827] hover:text-[#B91C1C] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </>
              ) : (
                <p className="text-xs text-[#B91C1C] px-4 text-center">
                  Main Cover Photo is required — upload one before saving your cafe.
                </p>
              )}
            </div>
          </div>

          {/* Multi-Photo Gallery (up to 6 photos) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-[#374151]">
                  Gallery Photos ({cafeGallery.length}/{MAX_GALLERY_PHOTOS})
                </p>
                <p className="text-[11px] text-[#6B7280]">
                  Upload up to 6 setup/interior photos (auto-compressed to 800px).
                </p>
              </div>
              <label
                className={`min-h-[38px] px-3 py-1.5 rounded-lg bg-white border border-[#E5E7EB] text-xs font-medium text-[#111827] inline-flex items-center gap-1.5 ${
                  cafeGallery.length >= MAX_GALLERY_PHOTOS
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
                  disabled={cafeGallery.length >= MAX_GALLERY_PHOTOS}
                  onChange={handleGalleryUpload}
                  className="sr-only"
                />
              </label>
            </div>

            {cafeGallery.length === 0 ? (
              <p className="text-xs text-[#6B7280] p-4 bg-white border border-[#E5E7EB] rounded-xl">
                Add extra photos of your PC rigs, console setups, or snack counter.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {cafeGallery.map((imgUrl, idx) => (
                  <div
                    key={`${idx}-${imgUrl.slice(0, 24)}`}
                    className="relative group rounded-xl overflow-hidden border border-[#E5E7EB] aspect-[4/3] bg-white"
                  >
                    <img
                      src={imgUrl}
                      alt={`${cafeName} gallery ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setCafeGallery((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label={`Remove gallery photo ${idx + 1}`}
                      className="absolute top-1.5 right-1.5 w-7 h-7 rounded-lg bg-white/95 border border-[#E5E7EB] text-[#111827] hover:text-[#B91C1C] flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Cafe Identity, Standardized City Dropdown & Location */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="edit-cafe-name"
                className="block text-xs font-medium text-[#374151] mb-1"
              >
                Cafe Name *
              </label>
              <input
                id="edit-cafe-name"
                type="text"
                value={cafeName}
                onChange={(e) => setCafeName(e.target.value)}
                className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
              />
            </div>

            <div>
              <label
                htmlFor="edit-cafe-hours"
                className="block text-xs font-medium text-[#374151] mb-1"
              >
                Opening Hours
              </label>
              <input
                id="edit-cafe-hours"
                type="text"
                value={cafeHours}
                onChange={(e) => setCafeHours(e.target.value)}
                className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="edit-cafe-city"
                className="block text-xs font-medium text-[#374151] mb-1"
              >
                City *
              </label>
              <select
                id="edit-cafe-city"
                value={cafeCityOption}
                onChange={(e) => setCafeCityOption(e.target.value)}
                className="w-full h-11 px-3 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
              >
                {INDIAN_CITIES.map((cityItem) => (
                  <option key={cityItem} value={cityItem}>
                    {cityItem}
                  </option>
                ))}
                <option value={CITY_OTHER_VALUE}>Other</option>
              </select>

              {cafeCityOption === CITY_OTHER_VALUE && (
                <input
                  id="edit-cafe-custom-city"
                  type="text"
                  value={cafeCustomCity}
                  onChange={(e) => setCafeCustomCity(e.target.value)}
                  placeholder="Enter your city name"
                  aria-label="Custom city name"
                  className="mt-2 w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
                />
              )}
            </div>

            <div>
              <label
                htmlFor="edit-cafe-area"
                className="block text-xs font-medium text-[#374151] mb-1"
              >
                Area / Neighbourhood *
              </label>
              <input
                id="edit-cafe-area"
                type="text"
                value={cafeArea}
                onChange={(e) => setCafeArea(e.target.value)}
                className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="edit-cafe-address"
              className="block text-xs font-medium text-[#374151] mb-1"
            >
              Street Address
            </label>
            <input
              id="edit-cafe-address"
              type="text"
              value={cafeAddress}
              onChange={(e) => setCafeAddress(e.target.value)}
              className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
            />
          </div>

          <div>
            <label
              htmlFor="edit-cafe-desc"
              className="block text-xs font-medium text-[#374151] mb-1"
            >
              Cafe Bio / Highlights
            </label>
            <textarea
              id="edit-cafe-desc"
              rows={2}
              value={cafeDesc}
              onChange={(e) => setCafeDesc(e.target.value)}
              placeholder="e.g. Gigabit fiber, acoustic booths, specialty pour-over bar"
              className="w-full p-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827] resize-none"
            />
          </div>

          {/* Anti-Clickbait Standardized PC Hardware Specs + Independent PC Toggle */}
          <div className="pt-4 border-t border-[#E5E7EB] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#111827]">
                  Gaming PC Zone &amp; Verified Rig Specifications
                </h3>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Toggle off if your venue only offers Consoles, Racing Sims, or VR Rigs.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={cafeHasPcs}
                onClick={() => setCafeHasPcs((prev) => !prev)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto ${
                  cafeHasPcs
                    ? 'bg-[#111827] text-white border-[#111827]'
                    : 'bg-white text-[#6B7280] border-[#E5E7EB]'
                }`}
              >
                {cafeHasPcs ? 'Gaming PCs Enabled' : 'Gaming PCs Off'}
              </button>
            </div>

            {cafeHasPcs && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="edit-cafe-gpu"
                      className="block text-xs font-medium text-[#374151] mb-1"
                    >
                      Graphics Card (GPU) *
                    </label>
                    <select
                      id="edit-cafe-gpu"
                      value={cafeGpu}
                      onChange={(e) => setCafeGpu(e.target.value)}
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
                      htmlFor="edit-cafe-cpu"
                      className="block text-xs font-medium text-[#374151] mb-1"
                    >
                      Processor (CPU) *
                    </label>
                    <select
                      id="edit-cafe-cpu"
                      value={cafeCpu}
                      onChange={(e) => setCafeCpu(e.target.value)}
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

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <div>
                    <label
                      htmlFor="edit-cafe-pcprice"
                      className="block text-xs font-medium text-[#374151] mb-1"
                    >
                      PC Rate (₹/hr) *
                    </label>
                    <input
                      id="edit-cafe-pcprice"
                      type="number"
                      min={10}
                      value={cafeHourlyPcPrice}
                      onChange={(e) => setCafeHourlyPcPrice(e.target.value)}
                      className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl font-mono text-sm text-[#111827] focus:border-[#111827] tabular-nums"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="edit-cafe-ram"
                      className="block text-xs font-medium text-[#374151] mb-1"
                    >
                      RAM *
                    </label>
                    <select
                      id="edit-cafe-ram"
                      value={cafeRam}
                      onChange={(e) => setCafeRam(e.target.value)}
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
                      htmlFor="edit-cafe-hz"
                      className="block text-xs font-medium text-[#374151] mb-1"
                    >
                      Refresh Rate *
                    </label>
                    <select
                      id="edit-cafe-hz"
                      value={cafeMonitorHz}
                      onChange={(e) => setCafeMonitorHz(e.target.value)}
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
                      htmlFor="edit-cafe-pccount"
                      className="block text-xs font-medium text-[#374151] mb-1"
                    >
                      Total PCs *
                    </label>
                    <input
                      id="edit-cafe-pccount"
                      type="number"
                      min={1}
                      max={500}
                      value={cafePcCount}
                      onChange={(e) => setCafePcCount(e.target.value)}
                      className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl font-mono text-sm text-[#111827] focus:border-[#111827] tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="edit-cafe-monitordetails"
                    className="block text-xs font-medium text-[#374151] mb-1"
                  >
                    Monitor Size / Panel (optional)
                  </label>
                  <input
                    id="edit-cafe-monitordetails"
                    type="text"
                    value={cafeMonitorDetails}
                    onChange={(e) => setCafeMonitorDetails(e.target.value)}
                    placeholder='e.g. 27" QHD IPS'
                    className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
                  />
                </div>

                {/* Specs Verification Photo / Screenshot */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-medium text-[#374151] inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#111827]" />
                      <span>Specs Verification Photo / Screenshot *</span>
                    </p>
                    <label className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white border border-[#E5E7EB] text-xs font-medium text-[#111827] hover:border-[#111827] inline-flex items-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{cafeSpecsProofUrl ? 'Replace Proof' : 'Upload Proof *'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleSpecsProofUpload}
                        className="sr-only"
                      />
                    </label>
                  </div>
                  {cafeSpecsProofUrl ? (
                    <div className="relative rounded-xl overflow-hidden border border-[#E5E7EB] bg-white aspect-[16/9] max-h-48">
                      <img
                        src={cafeSpecsProofUrl}
                        alt={`${cafeName} specs verification`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute bottom-2 left-2 px-2.5 py-1 rounded-md bg-white/95 border border-[#E5E7EB] text-[11px] font-semibold text-[#111827] inline-flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Specs Verified</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setCafeSpecsProofUrl('')}
                        aria-label="Remove specs verification photo"
                        className="absolute top-2 right-2 w-8 h-8 rounded-lg bg-white/95 border border-[#E5E7EB] text-[#111827] hover:text-[#B91C1C] flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs text-[#6B7280] p-4 bg-white border border-dashed border-[#D1D5DB] rounded-xl">
                      Required — upload a photo of your gaming rig or Task Manager / DxDiag screen to display the Specs Verified badge.
                    </p>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Consoles & Extra-Player Pricing */}
          <div className="pt-4 border-t border-[#E5E7EB] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#111827] inline-flex items-center gap-1.5">
                  <Gamepad2 className="w-4 h-4" />
                  <span>Console Stations &amp; Extra-Player Pricing</span>
                </h3>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Configure consoles independently or split multi-unit entries to price each console separately.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={cafeHasConsoles}
                onClick={() => {
                  const next = !cafeHasConsoles;
                  setCafeHasConsoles(next);
                  if (next && cafeConsoles.length === 0) {
                    setCafeConsoles([
                      {
                        id: `con-${Date.now()}`,
                        name: 'PlayStation 5',
                        pricePerHour: '200',
                        extraPlayerPricePerHour: '50',
                        maxPlayersPerConsole: '4',
                        count: '2',
                      },
                    ]);
                  }
                }}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto ${
                  cafeHasConsoles
                    ? 'bg-[#111827] text-white border-[#111827]'
                    : 'bg-white text-[#6B7280] border-[#E5E7EB]'
                }`}
              >
                {cafeHasConsoles ? 'Consoles Enabled' : 'Consoles Off'}
              </button>
            </div>

            {cafeHasConsoles && (
              <div className="space-y-3">
                {cafeConsoles.map((row, idx) => {
                  const baseRate = Math.max(0, Math.round(Number(row.pricePerHour) || 0));
                  const extraRate = Math.max(
                    0,
                    Math.round(Number(row.extraPlayerPricePerHour || '0') || 0)
                  );
                  const maxP = Math.max(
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
                              onClick={() =>
                                setCafeConsoles((prev) =>
                                  prev.flatMap((r) => {
                                    if (r.id !== row.id) return [r];
                                    const base = r.name.trim() || 'Console';
                                    return Array.from({ length: Math.min(20, unitCount) }, (_, i) => ({
                                      ...r,
                                      id: `${r.id}-u-${i + 1}-${Date.now()}`,
                                      name: `${base} #${i + 1}`,
                                      count: '1',
                                    }));
                                  })
                                )
                              }
                              className="text-xs font-medium text-[#111827] hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Split className="w-3.5 h-3.5" />
                              <span>Split into {unitCount} Independent</span>
                            </button>
                          )}
                          {cafeConsoles.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setCafeConsoles((prev) =>
                                  prev.filter((r) => r.id !== row.id)
                                )
                              }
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
                              setCafeConsoles((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, name: e.target.value } : r
                                )
                              )
                            }
                            placeholder="e.g. PlayStation 5"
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
                              setCafeConsoles((prev) =>
                                prev.map((r) =>
                                  r.id === row.id
                                    ? { ...r, pricePerHour: e.target.value }
                                    : r
                                )
                              )
                            }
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
                              setCafeConsoles((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, count: e.target.value } : r
                                )
                              )
                            }
                            className="w-full h-10 px-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg font-mono text-sm text-[#111827] focus:bg-white focus:border-[#111827] tabular-nums"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs text-[#6B7280] mb-1">
                            Extra Player / Controller (₹/hr)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={row.extraPlayerPricePerHour}
                            onChange={(e) =>
                              setCafeConsoles((prev) =>
                                prev.map((r) =>
                                  r.id === row.id
                                    ? { ...r, extraPlayerPricePerHour: e.target.value }
                                    : r
                                )
                              )
                            }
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
                              setCafeConsoles((prev) =>
                                prev.map((r) =>
                                  r.id === row.id
                                    ? { ...r, maxPlayersPerConsole: e.target.value }
                                    : r
                                )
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
                          {maxP >= 2 ? ` · 2P ₹${baseRate + extraRate}/hr` : ''}
                          {maxP > 2
                            ? ` · ${maxP}P ₹${baseRate + extraRate * (maxP - 1)}/hr`
                            : ''}
                        </p>
                      )}
                    </div>
                  );
                })}

                <button
                  type="button"
                  onClick={() =>
                    setCafeConsoles((prev) => [
                      ...prev,
                      {
                        id: `con-${Date.now()}`,
                        name: 'Xbox Series X',
                        pricePerHour: '180',
                        extraPlayerPricePerHour: '50',
                        maxPlayersPerConsole: '4',
                        count: '2',
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-xl border border-[#E5E7EB] bg-white text-xs font-medium text-[#111827] hover:border-[#111827] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Console</span>
                </button>
              </div>
            )}
          </div>

          {/* Racing Simulators (Independent Rigs) */}
          <div className="pt-4 border-t border-[#E5E7EB] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#111827]">
                  Racing Simulators (Independent Rigs)
                </h3>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Add every sim cockpit independently with its own wheelbase, motion/display, and hourly price.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={cafeHasRacingSims}
                onClick={() => {
                  const next = !cafeHasRacingSims;
                  setCafeHasRacingSims(next);
                  if (next && cafeRacingSims.length === 0) {
                    const tpl = QUICK_RACING_SIM_TEMPLATES[1];
                    setCafeRacingSims([
                      {
                        id: `sim-${Date.now()}`,
                        name: tpl.name,
                        wheelbaseSpec: tpl.wheelbaseSpec,
                        motionAndDisplay: tpl.motionAndDisplay,
                        pricePerHour: tpl.pricePerHour,
                        count: '1',
                      },
                    ]);
                  }
                }}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto ${
                  cafeHasRacingSims
                    ? 'bg-[#111827] text-white border-[#111827]'
                    : 'bg-white text-[#6B7280] border-[#E5E7EB]'
                }`}
              >
                {cafeHasRacingSims ? 'Racing Sims Enabled' : 'Racing Sims Off'}
              </button>
            </div>

            {cafeHasRacingSims && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-[#6B7280]">Quick add:</span>
                  {QUICK_RACING_SIM_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.name}
                      type="button"
                      onClick={() =>
                        setCafeRacingSims((prev) => [
                          ...prev,
                          {
                            id: `sim-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                            name: tpl.name,
                            wheelbaseSpec: tpl.wheelbaseSpec,
                            motionAndDisplay: tpl.motionAndDisplay,
                            pricePerHour: tpl.pricePerHour,
                            count: '1',
                          },
                        ])
                      }
                      className="min-h-[34px] px-3 py-1 rounded-lg bg-white border border-[#E5E7EB] text-xs font-medium text-[#111827] hover:border-[#111827] cursor-pointer"
                    >
                      + {tpl.name}
                    </button>
                  ))}
                </div>

                {cafeRacingSims.map((sim, idx) => {
                  const unitCount = Math.max(1, Math.round(Number(sim.count) || 1));
                  return (
                    <div
                      key={sim.id}
                      className="p-4 bg-white border border-[#E5E7EB] rounded-xl space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#111827]">
                          {unitCount === 1
                            ? `Independent Racing Sim #${idx + 1}`
                            : `Racing Sim Group #${idx + 1} (${unitCount} rigs)`}
                        </span>
                        <div className="flex items-center gap-3">
                          {unitCount > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setCafeRacingSims((prev) =>
                                  prev.flatMap((r) => {
                                    if (r.id !== sim.id) return [r];
                                    const base = r.name.trim() || 'Racing Sim';
                                    return Array.from({ length: Math.min(20, unitCount) }, (_, i) => ({
                                      ...r,
                                      id: `${r.id}-u-${i + 1}-${Date.now()}`,
                                      name: `${base} #${i + 1}`,
                                      count: '1',
                                    }));
                                  })
                                )
                              }
                              className="text-xs font-medium text-[#111827] hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Split className="w-3.5 h-3.5" />
                              <span>Split into {unitCount} Independent Sims</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setCafeRacingSims((prev) =>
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
                              setCafeRacingSims((prev) =>
                                prev.map((r) =>
                                  r.id === sim.id ? { ...r, name: e.target.value } : r
                                )
                              )
                            }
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
                              setCafeRacingSims((prev) =>
                                prev.map((r) =>
                                  r.id === sim.id
                                    ? { ...r, pricePerHour: e.target.value }
                                    : r
                                )
                              )
                            }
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
                            value={sim.count}
                            onChange={(e) =>
                              setCafeRacingSims((prev) =>
                                prev.map((r) =>
                                  r.id === sim.id ? { ...r, count: e.target.value } : r
                                )
                              )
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
                              aria-label="Wheelbase preset"
                              value=""
                              onChange={(e) => {
                                if (!e.target.value) return;
                                setCafeRacingSims((prev) =>
                                  prev.map((r) =>
                                    r.id === sim.id
                                      ? { ...r, wheelbaseSpec: e.target.value }
                                      : r
                                  )
                                );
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
                              setCafeRacingSims((prev) =>
                                prev.map((r) =>
                                  r.id === sim.id
                                    ? { ...r, wheelbaseSpec: e.target.value }
                                    : r
                                )
                              )
                            }
                            className="w-full h-10 px-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg text-xs text-[#111827] focus:bg-white focus:border-[#111827]"
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <label className="block text-xs text-[#6B7280]">
                              Motion &amp; Display *
                            </label>
                            <select
                              aria-label="Motion and display preset"
                              value=""
                              onChange={(e) => {
                                if (!e.target.value) return;
                                setCafeRacingSims((prev) =>
                                  prev.map((r) =>
                                    r.id === sim.id
                                      ? { ...r, motionAndDisplay: e.target.value }
                                      : r
                                  )
                                );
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
                              setCafeRacingSims((prev) =>
                                prev.map((r) =>
                                  r.id === sim.id
                                    ? { ...r, motionAndDisplay: e.target.value }
                                    : r
                                )
                              )
                            }
                            className="w-full h-10 px-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg text-xs text-[#111827] focus:bg-white focus:border-[#111827]"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}

                <button
                  type="button"
                  onClick={() =>
                    setCafeRacingSims((prev) => [
                      ...prev,
                      {
                        id: `sim-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                        name: `Racing Sim #${prev.length + 1}`,
                        wheelbaseSpec: SIM_WHEELBASE_PRESETS[3],
                        motionAndDisplay: SIM_DISPLAY_MOTION_PRESETS[3],
                        pricePerHour: '300',
                        count: '1',
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-xl border border-[#E5E7EB] bg-white text-xs font-medium text-[#111827] hover:border-[#111827] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Independent Racing Sim</span>
                </button>
              </div>
            )}
          </div>

          {/* VR Rigs (Independent Rigs) */}
          <div className="pt-4 border-t border-[#E5E7EB] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#111827]">
                  VR Rigs (Independent Rigs)
                </h3>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Configure each VR headset bay independently with its own headset, play space, and ₹/hr rate.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={cafeHasVrRigs}
                onClick={() => {
                  const next = !cafeHasVrRigs;
                  setCafeHasVrRigs(next);
                  if (next && cafeVrRigs.length === 0) {
                    const tpl = QUICK_VR_RIG_TEMPLATES[0];
                    setCafeVrRigs([
                      {
                        id: `vr-${Date.now()}`,
                        name: tpl.name,
                        headsetSpec: tpl.headsetSpec,
                        playSpace: tpl.playSpace,
                        pricePerHour: tpl.pricePerHour,
                        count: '1',
                      },
                    ]);
                  }
                }}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto ${
                  cafeHasVrRigs
                    ? 'bg-[#111827] text-white border-[#111827]'
                    : 'bg-white text-[#6B7280] border-[#E5E7EB]'
                }`}
              >
                {cafeHasVrRigs ? 'VR Rigs Enabled' : 'VR Rigs Off'}
              </button>
            </div>

            {cafeHasVrRigs && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-[#6B7280]">Quick add:</span>
                  {QUICK_VR_RIG_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.name}
                      type="button"
                      onClick={() =>
                        setCafeVrRigs((prev) => [
                          ...prev,
                          {
                            id: `vr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                            name: tpl.name,
                            headsetSpec: tpl.headsetSpec,
                            playSpace: tpl.playSpace,
                            pricePerHour: tpl.pricePerHour,
                            count: '1',
                          },
                        ])
                      }
                      className="min-h-[34px] px-3 py-1 rounded-lg bg-white border border-[#E5E7EB] text-xs font-medium text-[#111827] hover:border-[#111827] cursor-pointer"
                    >
                      + {tpl.name}
                    </button>
                  ))}
                </div>

                {cafeVrRigs.map((vr, idx) => {
                  const unitCount = Math.max(1, Math.round(Number(vr.count) || 1));
                  return (
                    <div
                      key={vr.id}
                      className="p-4 bg-white border border-[#E5E7EB] rounded-xl space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#111827]">
                          {unitCount === 1
                            ? `Independent VR Rig #${idx + 1}`
                            : `VR Rig Group #${idx + 1} (${unitCount} bays)`}
                        </span>
                        <div className="flex items-center gap-3">
                          {unitCount > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setCafeVrRigs((prev) =>
                                  prev.flatMap((r) => {
                                    if (r.id !== vr.id) return [r];
                                    const base = r.name.trim() || 'VR Rig';
                                    return Array.from({ length: Math.min(20, unitCount) }, (_, i) => ({
                                      ...r,
                                      id: `${r.id}-u-${i + 1}-${Date.now()}`,
                                      name: `${base} #${i + 1}`,
                                      count: '1',
                                    }));
                                  })
                                )
                              }
                              className="text-xs font-medium text-[#111827] hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Split className="w-3.5 h-3.5" />
                              <span>Split into {unitCount} Independent Rigs</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setCafeVrRigs((prev) =>
                                prev.filter((r) => r.id !== vr.id)
                              )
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
                              setCafeVrRigs((prev) =>
                                prev.map((r) =>
                                  r.id === vr.id ? { ...r, name: e.target.value } : r
                                )
                              )
                            }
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
                              setCafeVrRigs((prev) =>
                                prev.map((r) =>
                                  r.id === vr.id
                                    ? { ...r, pricePerHour: e.target.value }
                                    : r
                                )
                              )
                            }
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
                            value={vr.count}
                            onChange={(e) =>
                              setCafeVrRigs((prev) =>
                                prev.map((r) =>
                                  r.id === vr.id ? { ...r, count: e.target.value } : r
                                )
                              )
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
                              aria-label="VR headset preset"
                              value=""
                              onChange={(e) => {
                                if (!e.target.value) return;
                                setCafeVrRigs((prev) =>
                                  prev.map((r) =>
                                    r.id === vr.id
                                      ? { ...r, headsetSpec: e.target.value }
                                      : r
                                  )
                                );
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
                              setCafeVrRigs((prev) =>
                                prev.map((r) =>
                                  r.id === vr.id
                                    ? { ...r, headsetSpec: e.target.value }
                                    : r
                                )
                              )
                            }
                            className="w-full h-10 px-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg text-xs text-[#111827] focus:bg-white focus:border-[#111827]"
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <label className="block text-xs text-[#6B7280]">
                              Play Space &amp; Tracking *
                            </label>
                            <select
                              aria-label="VR play space preset"
                              value=""
                              onChange={(e) => {
                                if (!e.target.value) return;
                                setCafeVrRigs((prev) =>
                                  prev.map((r) =>
                                    r.id === vr.id
                                      ? { ...r, playSpace: e.target.value }
                                      : r
                                  )
                                );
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
                              setCafeVrRigs((prev) =>
                                prev.map((r) =>
                                  r.id === vr.id
                                    ? { ...r, playSpace: e.target.value }
                                    : r
                                )
                              )
                            }
                            className="w-full h-10 px-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg text-xs text-[#111827] focus:bg-white focus:border-[#111827]"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}

                <button
                  type="button"
                  onClick={() =>
                    setCafeVrRigs((prev) => [
                      ...prev,
                      {
                        id: `vr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                        name: `VR Rig #${prev.length + 1}`,
                        headsetSpec: VR_HEADSET_PRESETS[0],
                        playSpace: VR_PLAYSPACE_PRESETS[0],
                        pricePerHour: '350',
                        count: '1',
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-xl border border-[#E5E7EB] bg-white text-xs font-medium text-[#111827] hover:border-[#111827] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Independent VR Rig</span>
                </button>
              </div>
            )}
          </div>

          {/* Cafe UPI Payout Setup */}
          <div className="pt-4 border-t border-[#E5E7EB] space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-[#111827]">
                Cafe UPI Setup (Direct Payments) *
              </h3>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Used to generate locked-amount UPI deep links and QR codes for
                gamers at checkout.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="edit-cafe-payee"
                  className="block text-xs font-medium text-[#374151] mb-1"
                >
                  Payee Name *
                </label>
                <input
                  id="edit-cafe-payee"
                  type="text"
                  required
                  value={cafePayeeName}
                  onChange={(e) => setCafePayeeName(e.target.value)}
                  placeholder="e.g. Yuri's Yard Gaming"
                  className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:border-[#111827]"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-cafe-upi"
                  className="block text-xs font-medium text-[#374151] mb-1"
                >
                  Cafe UPI ID (VPA) *
                </label>
                <input
                  id="edit-cafe-upi"
                  type="text"
                  required
                  value={cafeUpiId}
                  onChange={(e) => setCafeUpiId(e.target.value)}
                  placeholder="e.g. cafename@okicici or cafename@ybl"
                  className="w-full h-11 px-3.5 bg-white border border-[#E5E7EB] rounded-xl font-mono text-sm text-[#111827] focus:border-[#111827]"
                />
              </div>
            </div>
          </div>

          {!cafeCoverUrl && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C]">
              Upload a Main Cover Photo before saving your cafe.
            </p>
          )}

          <div className="flex items-center justify-between gap-4 pt-2">
            <div className="text-xs font-medium text-[#111827]">
              {cafeSavedMsg && (
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-4 h-4" />
                  {cafeSavedMsg}
                </span>
              )}
            </div>
            <button
              type="submit"
              disabled={savingCafe || uploadingCafeImages || !cafeCoverUrl}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#111827] text-white text-sm font-medium hover:bg-[#1F2937] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {savingCafe
                ? 'Updating...'
                : uploadingCafeImages
                  ? 'Compressing Photos...'
                  : 'Save Cafe Details & Photos'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
