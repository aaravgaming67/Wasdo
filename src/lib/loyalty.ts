import type { Booking, Cafe } from '../types/wasdo';

export const LOYALTY_VISITS_PER_REWARD = 5;

export interface LoyaltySummary {
  totalVisits: number;
  stampsOnCard: number;
  visitsToNext: number;
  earnedRewards: number;
  redeemedRewards: number;
  availableRewards: number;
}

export interface CafeLoyaltyCardEntry {
  cafeId: string;
  cafeName: string;
  cafeLocation?: string;
  summary: LoyaltySummary;
}

/**
 * Computes a gamer's loyalty card status for ONE specific gaming cafe.
 * Every 5 non-cancelled bookings at that cafe unlock 1 free snack of the gamer's choice at that same cafe.
 */
export function getCafeLoyaltySummary(
  bookings: Booking[],
  gamerId: string | undefined,
  cafeId: string
): LoyaltySummary {
  if (!gamerId || !cafeId) {
    return {
      totalVisits: 0,
      stampsOnCard: 0,
      visitsToNext: LOYALTY_VISITS_PER_REWARD,
      earnedRewards: 0,
      redeemedRewards: 0,
      availableRewards: 0,
    };
  }

  let totalVisits = 0;
  let redeemedRewards = 0;

  for (const b of bookings) {
    if (b.gamerId !== gamerId || b.cafeId !== cafeId) continue;
    if (b.bookingStatus === 'cancelled') continue;
    totalVisits += 1;
    if (b.loyaltyRewardSnackId) {
      redeemedRewards += 1;
    }
  }

  const earnedRewards = Math.floor(totalVisits / LOYALTY_VISITS_PER_REWARD);
  const availableRewards = Math.max(0, earnedRewards - redeemedRewards);
  const remainder = totalVisits % LOYALTY_VISITS_PER_REWARD;
  const stampsOnCard =
    availableRewards > 0 && remainder === 0
      ? LOYALTY_VISITS_PER_REWARD
      : remainder;
  const visitsToNext = LOYALTY_VISITS_PER_REWARD - remainder;

  return {
    totalVisits,
    stampsOnCard,
    visitsToNext,
    earnedRewards,
    redeemedRewards,
    availableRewards,
  };
}

/**
 * Returns one loyalty card per cafe that the gamer has visited at least once.
 */
export function getAllCafeLoyaltyCards(
  bookings: Booking[],
  cafes: Cafe[],
  gamerId: string | undefined
): CafeLoyaltyCardEntry[] {
  if (!gamerId) return [];

  const cafeLookup = new Map<string, Cafe>();
  for (const c of cafes) cafeLookup.set(c.id, c);

  const visitedCafeMap = new Map<
    string,
    { cafeName: string; cafeLocation?: string }
  >();

  for (const b of bookings) {
    if (b.gamerId !== gamerId || b.bookingStatus === 'cancelled') continue;
    if (!visitedCafeMap.has(b.cafeId)) {
      const liveCafe = cafeLookup.get(b.cafeId);
      visitedCafeMap.set(b.cafeId, {
        cafeName: liveCafe?.name || b.cafeName,
        cafeLocation: liveCafe
          ? `${liveCafe.area}, ${liveCafe.city}`
          : b.cafeLocation,
      });
    }
  }

  const entries: CafeLoyaltyCardEntry[] = [];
  for (const [cafeId, meta] of visitedCafeMap.entries()) {
    entries.push({
      cafeId,
      cafeName: meta.cafeName,
      cafeLocation: meta.cafeLocation,
      summary: getCafeLoyaltySummary(bookings, gamerId, cafeId),
    });
  }

  return entries.sort((a, b) => {
    if (b.summary.availableRewards !== a.summary.availableRewards) {
      return b.summary.availableRewards - a.summary.availableRewards;
    }
    return b.summary.totalVisits - a.summary.totalVisits;
  });
}
