import { useMemo, useState } from 'react';
import {
  ArrowRight,
  MapPin,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-react';
import type { Cafe, CafeReview } from '../types/wasdo';
import { CafeImage } from './CafeImage';
import { LoyaltyCardList } from './LoyaltyCard';
import type { CafeLoyaltyCardEntry } from '../lib/loyalty';
import { computeCafeRatingSummary } from '../lib/weeks';
import { INDIAN_CITIES, matchStandardIndianCity } from '../lib/presets';
import {
  cafeHasConsoles,
  cafeHasPcs,
  cafeHasRacingSims,
  cafeHasVrRigs,
  getCafeStartingRate,
} from '../lib/stations';

interface ExploreCafesProps {
  cafes: Cafe[];
  reviews?: CafeReview[];
  loyaltyCards?: CafeLoyaltyCardEntry[];
  onSelectCafe: (cafe: Cafe) => void;
  onListCafeClick: () => void;
}

type SpecFilter = 'all' | 'rtx4080plus' | '240hz' | '360hz';
type StationFilter = 'all' | 'pc' | 'consoles' | 'racing_sim' | 'vr';

export function ExploreCafes({
  cafes,
  reviews = [],
  loyaltyCards,
  onSelectCafe,
  onListCafeClick,
}: ExploreCafesProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCity, setSelectedCity] = useState<string>('All');
  const [specFilter, setSpecFilter] = useState<SpecFilter>('all');
  const [stationFilter, setStationFilter] = useState<StationFilter>('all');
  const [showFiltersMobile, setShowFiltersMobile] = useState(false);

  const cities = useMemo(() => {
    const standardSet = new Set<string>(INDIAN_CITIES);
    const customCities: string[] = [];
    for (const cafe of cafes) {
      const trimmed = (cafe.city || '').trim();
      if (!trimmed) continue;
      if (matchStandardIndianCity(trimmed)) continue;
      if (!customCities.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
        customCities.push(trimmed);
      }
    }
    customCities.sort((a, b) => a.localeCompare(b));
    return [...Array.from(standardSet), ...customCities];
  }, [cafes]);

  const filteredCafes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cafes.filter((cafe) => {
      if (
        selectedCity !== 'All' &&
        (cafe.city || '').trim().toLowerCase() !== selectedCity.toLowerCase()
      ) {
        return false;
      }

      if (q) {
        const hasPcs = cafeHasPcs(cafe);
        const haystack = [
          cafe.name,
          cafe.city,
          cafe.area,
          hasPcs ? cafe.pcSpecs.gpu : '',
          hasPcs ? cafe.pcSpecs.cpu : '',
          ...(cafeHasConsoles(cafe) ? cafe.consoles.map((c) => c.name) : []),
          ...(cafeHasRacingSims(cafe)
            ? (cafe.racingSims || []).flatMap((s) => [
                s.name,
                s.wheelbaseSpec,
                s.motionAndDisplay,
              ])
            : []),
          ...(cafeHasVrRigs(cafe)
            ? (cafe.vrRigs || []).flatMap((v) => [
                v.name,
                v.headsetSpec,
                v.playSpace,
              ])
            : []),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      if (specFilter !== 'all') {
        if (!cafeHasPcs(cafe)) return false;
        if (specFilter === 'rtx4080plus') {
          const gpu = cafe.pcSpecs.gpu.toLowerCase();
          if (
            !gpu.includes('4080') &&
            !gpu.includes('4090') &&
            !gpu.includes('5080') &&
            !gpu.includes('5090')
          ) {
            return false;
          }
        } else if (specFilter === '240hz') {
          if (cafe.pcSpecs.monitorHz < 240) return false;
        } else if (specFilter === '360hz') {
          if (cafe.pcSpecs.monitorHz < 360) return false;
        }
      }

      if (stationFilter === 'pc' && !cafeHasPcs(cafe)) return false;
      if (stationFilter === 'consoles' && !cafeHasConsoles(cafe)) return false;
      if (stationFilter === 'racing_sim' && !cafeHasRacingSims(cafe)) return false;
      if (stationFilter === 'vr' && !cafeHasVrRigs(cafe)) return false;

      return true;
    });
  }, [cafes, searchQuery, selectedCity, specFilter, stationFilter]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    selectedCity !== 'All' ||
    specFilter !== 'all' ||
    stationFilter !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedCity('All');
    setSpecFilter('all');
    setStationFilter('all');
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 sm:pt-10 pb-28 md:pb-16">
      {/* Minimalist Hero Header */}
      <section className="pb-6 sm:pb-8 border-b border-[#E5E7EB]">
        <div className="max-w-2xl">
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-[#111827] leading-[1.15]">
            Book high-refresh stations and order snacks to your seat
          </h1>
          <p className="mt-3 text-sm sm:text-base text-[#4B5563] leading-relaxed">
            Verified hardware specs, transparent hourly rates in ₹, and instant
            booking passes across the Wasdo gaming cafe network.
          </p>
        </div>

        {/* Per-Cafe Loyalty Cards for Gamers */}
        {loyaltyCards && (
          <div className="mt-6">
            <LoyaltyCardList
              cards={loyaltyCards}
              compact
              onSelectCafeId={(cafeId) => {
                const match = cafes.find((c) => c.id === cafeId);
                if (match) onSelectCafe(match);
              }}
            />
          </div>
        )}

        {/* Search & Filter Row */}
        <div className="mt-6 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search area, city, RTX 4090, PS5, Direct Drive, Quest 3, or cafe..."
                aria-label="Search gaming cafes"
                className="w-full h-11 pl-10 pr-9 bg-[#F8F9FA] border border-[#E5E7EB] rounded-xl text-sm text-[#111827] placeholder:text-[#6B7280] focus:bg-white focus:border-[#111827] transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-[#6B7280] hover:text-[#111827] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowFiltersMobile((prev) => !prev)}
              className="md:hidden h-11 px-3.5 rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] text-sm font-medium text-[#111827] flex items-center gap-2 shrink-0 cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Filters</span>
            </button>
          </div>

          {/* Filter Bar: always visible on md+, toggleable on mobile */}
          <div
            className={`${
              showFiltersMobile ? 'flex' : 'hidden md:flex'
            } flex-col md:flex-row md:items-center md:justify-between gap-3 pt-1`}
          >
            {/* Standardized City Filter Dropdown */}
            <div className="flex items-center gap-2 shrink-0">
              <div className="relative flex items-center">
                <MapPin
                  className="w-3.5 h-3.5 text-[#6B7280] absolute left-3 pointer-events-none"
                  aria-hidden="true"
                />
                <select
                  value={selectedCity}
                  onChange={(e) => setSelectedCity(e.target.value)}
                  aria-label="Filter cafes by city"
                  className="h-10 pl-8 pr-8 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg text-xs font-medium text-[#111827] focus:bg-white focus:border-[#111827] cursor-pointer"
                >
                  <option value="All">All Cities</option>
                  {cities.map((city) => (
                    <option key={city} value={city}>
                      {city}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* PC Specs & Console Segmented Controls */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center p-1 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg">
                {(
                  [
                    { id: 'all', label: 'All Specs' },
                    { id: 'rtx4080plus', label: 'RTX 4080+' },
                    { id: '240hz', label: '240Hz+' },
                    { id: '360hz', label: '360Hz' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSpecFilter(item.id)}
                    className={`px-2.5 py-1.5 min-h-[32px] text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      specFilter === item.id
                        ? 'bg-white text-[#111827] border border-[#E5E7EB]'
                        : 'text-[#6B7280] hover:text-[#111827] border border-transparent'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="inline-flex flex-wrap items-center p-1 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg">
                {(
                  [
                    { id: 'all', label: 'Any Station' },
                    { id: 'pc', label: 'Gaming PCs' },
                    { id: 'consoles', label: 'Consoles' },
                    { id: 'racing_sim', label: 'Racing Sims' },
                    { id: 'vr', label: 'VR Rigs' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setStationFilter(item.id)}
                    className={`px-2.5 py-1.5 min-h-[32px] text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      stationFilter === item.id
                        ? 'bg-white text-[#111827] border border-[#E5E7EB]'
                        : 'text-[#6B7280] hover:text-[#111827] border border-transparent'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Results Count + Clear */}
      <div className="flex items-center justify-between py-4 text-xs text-[#6B7280]">
        <p className="tabular-nums">
          Showing {filteredCafes.length} {filteredCafes.length === 1 ? 'cafe' : 'cafes'} on the Wasdo network
        </p>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="text-xs font-medium text-[#111827] underline underline-offset-4 hover:text-[#4B5563] cursor-pointer"
          >
            Reset filters
          </button>
        )}
      </div>

      {/* Cafe Grid */}
      {cafes.length === 0 ? (
        <div className="bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl p-10 text-center">
          <h2 className="text-base font-semibold text-[#111827]">
            No gaming cafes listed yet
          </h2>
          <p className="mt-1.5 text-sm text-[#6B7280] max-w-md mx-auto">
            Your Wasdo network is starting fresh. Register a Cafe Owner account
            to publish your first gaming cafe live here.
          </p>
          <div className="mt-5 flex items-center justify-center">
            <button
              type="button"
              onClick={onListCafeClick}
              className="px-5 py-2.5 min-h-[44px] rounded-xl bg-[#111827] text-white text-sm font-medium hover:bg-[#1F2937] cursor-pointer"
            >
              Register a Gaming Cafe
            </button>
          </div>
        </div>
      ) : filteredCafes.length === 0 ? (
        <div className="bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl p-10 text-center">
          <h2 className="text-base font-semibold text-[#111827]">
            No cafes match these filters
          </h2>
          <p className="mt-1.5 text-sm text-[#6B7280] max-w-md mx-auto">
            Try clearing your hardware or city filters to view all listed venues.
          </p>
          <div className="mt-5 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={resetFilters}
              className="px-4 py-2.5 min-h-[44px] rounded-xl bg-[#111827] text-white text-sm font-medium hover:bg-[#1F2937] cursor-pointer"
            >
              Show all cafes
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-6">
          {filteredCafes.map((cafe) => (
            <article
              key={cafe.id}
              onClick={() => onSelectCafe(cafe)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectCafe(cafe);
                }
              }}
              className="group bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl overflow-hidden flex flex-col hover:border-[#111827] transition-colors cursor-pointer text-left"
            >
              <CafeImage
                src={cafe.imageUrl}
                alt={`${cafe.name} interior in ${cafe.area}, ${cafe.city}`}
                cafeName={cafe.name}
                location={`${cafe.area}, ${cafe.city}`}
                className="w-full aspect-[16/10]"
              />

              <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-5">
                <div>
                  {/* Quiet location & rating line (zero-pill metadata) */}
                  {(() => {
                    const rating = computeCafeRatingSummary(reviews, cafe.id);
                    return (
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-xs text-[#6B7280] truncate">
                          {cafe.area}, {cafe.city}
                          <span aria-hidden="true"> · </span>
                          {cafe.openHours}
                        </p>
                        {rating.count > 0 && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#111827] tabular-nums shrink-0">
                            <Star className="w-3.5 h-3.5 fill-[#111827] text-[#111827]" />
                            <span>{rating.average.toFixed(1)}</span>
                            <span className="font-normal text-[#6B7280]">
                              ({rating.count})
                            </span>
                          </span>
                        )}
                      </div>
                    );
                  })()}

                  {/* Primary Title & Hourly Rate */}
                  {(() => {
                    const starting = getCafeStartingRate(cafe);
                    return (
                      <div className="mt-1.5 flex items-baseline justify-between gap-4">
                        <h2 className="text-lg sm:text-xl font-semibold text-[#111827] tracking-tight">
                          {cafe.name}
                        </h2>
                        <p className="font-mono text-sm sm:text-base font-semibold text-[#111827] tabular-nums whitespace-nowrap shrink-0">
                          {starting.isStartingRate && (
                            <span className="text-xs font-normal text-[#6B7280] mr-1">
                              from
                            </span>
                          )}
                          ₹{starting.rate}
                          <span className="text-xs font-normal text-[#6B7280]">/hr</span>
                        </p>
                      </div>
                    );
                  })()}

                  {(cafe.specsProofImageUrl || cafe.specsVerified) && (
                    <div className="mt-2">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-[#E5E7EB] text-[11px] font-semibold text-[#111827]">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#111827]" />
                        <span>Specs Verified</span>
                      </span>
                    </div>
                  )}

                  {/* Unboxed Hardware Spec Strip */}
                  <div className="mt-4 pt-4 border-t border-[#E5E7EB] space-y-1.5 text-xs sm:text-sm">
                    {cafeHasPcs(cafe) && (
                      <>
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-[#6B7280]">
                            PC Rig (₹{cafe.hourlyPcPrice}/hr)
                          </span>
                          <span className="font-medium text-[#111827] text-right truncate">
                            {cafe.pcSpecs.gpu} · {cafe.pcSpecs.cpu}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-[#6B7280]">Display &amp; Memory</span>
                          <span className="font-mono text-xs text-[#111827] tabular-nums text-right">
                            {cafe.pcSpecs.monitorHz}Hz · {cafe.pcSpecs.ram} · {cafe.pcSpecs.pcCount} PCs
                          </span>
                        </div>
                      </>
                    )}

                    {/* Consoles row ONLY shown if the cafe actually has consoles */}
                    {cafeHasConsoles(cafe) && (
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[#6B7280]">Consoles</span>
                        <span className="font-medium text-[#111827] text-right truncate">
                          {cafe.consoles
                            .map(
                              (con) =>
                                `${con.name} (₹${con.pricePerHour}/hr${
                                  (con.extraPlayerPricePerHour ?? 0) > 0
                                    ? ` +₹${con.extraPlayerPricePerHour}/player`
                                    : ''
                                })`
                            )
                            .join(' · ')}
                        </span>
                      </div>
                    )}

                    {/* Racing Simulators row ONLY shown if configured */}
                    {cafeHasRacingSims(cafe) && (
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[#6B7280]">Racing Sims</span>
                        <span className="font-medium text-[#111827] text-right truncate">
                          {(cafe.racingSims || [])
                            .map(
                              (sim) =>
                                `${sim.count > 1 ? `${sim.count}× ` : ''}${sim.name} (₹${sim.pricePerHour}/hr)`
                            )
                            .join(' · ')}
                        </span>
                      </div>
                    )}

                    {/* VR Rigs row ONLY shown if configured */}
                    {cafeHasVrRigs(cafe) && (
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[#6B7280]">VR Rigs</span>
                        <span className="font-medium text-[#111827] text-right truncate">
                          {(cafe.vrRigs || [])
                            .map(
                              (vr) =>
                                `${vr.count > 1 ? `${vr.count}× ` : ''}${vr.name} (₹${vr.pricePerHour}/hr)`
                            )
                            .join(' · ')}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Footer Action Row */}
                <div className="pt-3 border-t border-[#E5E7EB] flex items-center justify-between gap-4">
                  <span className="text-xs text-[#6B7280]">
                    {cafe.snacks.length > 0
                      ? `${cafe.snacks.length} in-seat snacks & drinks`
                      : 'Station booking available'}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#111827] group-hover:translate-x-0.5 transition-transform whitespace-nowrap shrink-0">
                    Book Station
                    <ArrowRight className="w-4 h-4" />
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
