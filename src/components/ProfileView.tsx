import { useEffect, useState } from 'react';
import {
  Camera,
  Check,
  ImagePlus,
  LogOut,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import type { Cafe, UserSession } from '../types/wasdo';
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
  RAM_PRESETS,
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
    setCafeGpu(normalizeLegacyGpu(activeCafe.pcSpecs?.gpu));
    setCafeCpu(normalizeLegacyCpu(activeCafe.pcSpecs?.cpu));
    setCafeRam(normalizeLegacyRam(activeCafe.pcSpecs?.ram));
    setCafeMonitorHz(String(normalizeLegacyMonitorHz(activeCafe.pcSpecs?.monitorHz)));
    setCafeMonitorDetails(activeCafe.pcSpecs?.monitorDetails || '');
    setCafePcCount(String(activeCafe.pcSpecs?.pcCount || 10));
    setCafeSpecsProofUrl(activeCafe.specsProofImageUrl || '');
    setCafePayeeName(
      activeCafe.payoutDetails?.accountHolderName || activeCafe.name
    );
    setCafeUpiId(
      activeCafe.payoutDetails?.upiId || buildSampleCafeUpiId(activeCafe.name)
    );
    setCafeCoverUrl(activeCafe.imageUrl || '');
    setCafeGallery((activeCafe.galleryImages || []).slice(0, MAX_GALLERY_PHOTOS));
    setCafeSavedMsg('');
  }, [activeCafe?.id]);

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
    if (!cafeSpecsProofUrl) {
      setUploadError(
        'Specs Verification Photo / Screenshot is required before saving verified PC specs.'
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
    const parsedPcCount = Math.max(1, Math.min(500, Math.round(Number(cafePcCount) || 1)));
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
        pcSpecs: {
          gpu: cafeGpu,
          cpu: cafeCpu,
          ram: cafeRam,
          monitorHz: Number(cafeMonitorHz) || 240,
          monitorDetails: cafeMonitorDetails.trim() || undefined,
          pcCount: parsedPcCount,
        },
        payoutDetails: {
          payoutMethod: 'upi',
          accountHolderName: cafePayeeName.trim(),
          upiId: cafeUpiId.trim(),
        },
        imageUrl: cafeCoverUrl,
        galleryImages: cafeGallery.slice(0, MAX_GALLERY_PHOTOS),
        specsProofImageUrl: cafeSpecsProofUrl,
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
                Add extra photos of your PC rigs, console pods, or snack counter.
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

          {/* Anti-Clickbait Standardized PC Hardware Specs + Proof Photo */}
          <div className="pt-4 border-t border-[#E5E7EB] space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-[#111827]">
                Verified PC Rig Specifications
              </h3>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Standardized tiers prevent clickbait specs. Upload a setup or Task Manager / DxDiag proof photo to display the Specs Verified badge.
              </p>
            </div>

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

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
                  Monitor Refresh Rate *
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
