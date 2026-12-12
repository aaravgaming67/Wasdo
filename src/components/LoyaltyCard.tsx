import { Check, Gift } from 'lucide-react';
import {
  LOYALTY_VISITS_PER_REWARD,
  type CafeLoyaltyCardEntry,
  type LoyaltySummary,
} from '../lib/loyalty';

interface LoyaltyCardProps {
  summary: LoyaltySummary;
  cafeName?: string;
  cafeLocation?: string;
  compact?: boolean;
  onActionClick?: () => void;
  actionLabel?: string;
}

export function LoyaltyCard({
  summary,
  cafeName,
  cafeLocation,
  compact = false,
  onActionClick,
  actionLabel,
}: LoyaltyCardProps) {
  const hasReward = summary.availableRewards > 0;
  const venueLabel = cafeName || 'This Cafe';

  return (
    <div
      className={`bg-[#F8F9FA] border rounded-2xl ${
        hasReward ? 'border-[#111827]' : 'border-[#E5E7EB]'
      } ${compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <Gift className="w-4 h-4 text-[#111827] shrink-0" />
            <p className="text-xs font-semibold text-[#111827] uppercase tracking-wider truncate">
              {cafeName ? `${cafeName} Loyalty Card` : 'Cafe Loyalty Card'}
            </p>
            <span className="text-xs text-[#6B7280] font-mono tabular-nums">
              · {summary.totalVisits}{' '}
              {summary.totalVisits === 1 ? 'visit' : 'visits'}
            </span>
          </div>

          {cafeLocation && (
            <p className="text-[11px] text-[#6B7280] mt-0.5 truncate">
              {cafeLocation}
            </p>
          )}

          {hasReward ? (
            <p className="mt-1.5 text-sm font-semibold text-[#111827]">
              {summary.availableRewards === 1
                ? `1 Free Snack Unlocked at ${venueLabel}`
                : `${summary.availableRewards} Free Snacks Unlocked at ${venueLabel}`}
            </p>
          ) : (
            <p className="mt-1.5 text-sm font-medium text-[#111827] tabular-nums">
              {summary.visitsToNext} more{' '}
              {summary.visitsToNext === 1 ? 'visit' : 'visits'} at {venueLabel}{' '}
              for a free snack of your choice
            </p>
          )}

          <p className="mt-0.5 text-xs text-[#6B7280]">
            {hasReward
              ? `Redeem any in-stock snack free at checkout when booking ${venueLabel}.`
              : `Valid exclusively at ${venueLabel} · Every 5 visits unlocks 1 free snack.`}
          </p>
        </div>

        {/* 5-Stamp Punch Grid */}
        <div className="flex items-center gap-2 shrink-0">
          {Array.from({ length: LOYALTY_VISITS_PER_REWARD }, (_, idx) => {
            const stampNum = idx + 1;
            const filled = stampNum <= summary.stampsOnCard;
            const isRewardSlot = stampNum === LOYALTY_VISITS_PER_REWARD;

            return (
              <div
                key={stampNum}
                aria-label={
                  filled
                    ? `Visit stamp ${stampNum} completed`
                    : `Visit stamp ${stampNum} remaining`
                }
                className={`w-10 h-10 rounded-xl border flex flex-col items-center justify-center font-mono text-xs transition-colors ${
                  filled
                    ? 'bg-[#111827] text-white border-[#111827]'
                    : isRewardSlot
                      ? 'bg-white text-[#111827] border-dashed border-[#111827]'
                      : 'bg-white text-[#6B7280] border-[#E5E7EB]'
                }`}
              >
                {filled ? (
                  <Check className="w-4 h-4" />
                ) : isRewardSlot ? (
                  <Gift className="w-4 h-4" />
                ) : (
                  <span className="tabular-nums">{stampNum}</span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {onActionClick && actionLabel && (
        <div className="mt-4 pt-3.5 border-t border-[#E5E7EB] flex items-center justify-between gap-3">
          <span className="text-xs text-[#6B7280] font-mono tabular-nums">
            Card progress: {summary.stampsOnCard}/{LOYALTY_VISITS_PER_REWARD}{' '}
            stamps
            {summary.redeemedRewards > 0
              ? ` · ${summary.redeemedRewards} redeemed`
              : ''}
          </span>
          <button
            type="button"
            onClick={onActionClick}
            className="text-xs font-semibold text-[#111827] hover:underline cursor-pointer"
          >
            {actionLabel}
          </button>
        </div>
      )}
    </div>
  );
}

interface LoyaltyCardListProps {
  cards: CafeLoyaltyCardEntry[];
  compact?: boolean;
  onSelectCafeId?: (cafeId: string) => void;
}

export function LoyaltyCardList({
  cards,
  compact = false,
  onSelectCafeId,
}: LoyaltyCardListProps) {
  if (cards.length === 0) {
    return (
      <div
        className={`bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
          compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'
        }`}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Gift className="w-4 h-4 text-[#111827] shrink-0" />
            <p className="text-xs font-semibold text-[#111827] uppercase tracking-wider">
              Cafe Loyalty Cards
            </p>
          </div>
          <p className="mt-1.5 text-sm font-medium text-[#111827]">
            Every 5 visits at a gaming cafe unlocks 1 free snack of your choice
            there
          </p>
          <p className="mt-0.5 text-xs text-[#6B7280]">
            Each gaming cafe tracks its own 5-visit loyalty card automatically
            when you book on Wasdo.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {Array.from({ length: LOYALTY_VISITS_PER_REWARD }, (_, idx) => {
            const stampNum = idx + 1;
            const isRewardSlot = stampNum === LOYALTY_VISITS_PER_REWARD;
            return (
              <div
                key={stampNum}
                className={`w-9 h-9 rounded-xl border flex items-center justify-center font-mono text-xs ${
                  isRewardSlot
                    ? 'bg-white text-[#111827] border-dashed border-[#111827]'
                    : 'bg-white text-[#6B7280] border-[#E5E7EB]'
                }`}
              >
                {isRewardSlot ? (
                  <Gift className="w-3.5 h-3.5" />
                ) : (
                  <span className="tabular-nums">{stampNum}</span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {cards.map((entry) => (
        <LoyaltyCard
          key={entry.cafeId}
          summary={entry.summary}
          cafeName={entry.cafeName}
          cafeLocation={entry.cafeLocation}
          compact={compact}
          onActionClick={
            onSelectCafeId ? () => onSelectCafeId(entry.cafeId) : undefined
          }
          actionLabel={
            onSelectCafeId
              ? entry.summary.availableRewards > 0
                ? `Redeem at ${entry.cafeName} →`
                : `Book ${entry.cafeName} →`
              : undefined
          }
        />
      ))}
    </div>
  );
}
