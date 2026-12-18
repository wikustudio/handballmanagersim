import { SeasonHistory, UniverseMovement } from '../types';
import { getMaxTier, isReserveClub, normalizeCountry } from '../data/gameConstants';
import { getLeagueSize } from '../engine/engine';

export interface SeasonOutcomeResolutionOptions {
  /** Fallback country code when history entry omits country */
  fallbackCountry?: string;
  /** Observed tier of the same club in the immediately following season (next history row or live club.tier) */
  sameClubNextSeasonTier?: number;
  /** Whether a division table override corrected a legacy tier mismatch */
  ignoreLegacyPromotedFlag?: boolean;
}

export interface ResolvedSeasonOutcome {
  tier: number;
  nextTier: number;
  promoted: boolean;
  relegated: boolean;
  survived: boolean;
  isFinancialRelegation: boolean;
  leagueSize: number;
}

/**
 * Filter universe movements strictly to a single season year so prior-season promotions
 * or relegations never bleed into a later season's history record.
 */
export function scopeMovementsToYear(
  movements: UniverseMovement[] | undefined | null,
  year: number | undefined
): UniverseMovement[] {
  if (!Array.isArray(movements) || movements.length === 0) return [];
  if (typeof year !== 'number' || !Number.isFinite(year)) return [...movements];
  return movements.filter((m) => Boolean(m) && (m.year === undefined || m.year === year));
}

function matchesHistoryClub(
  movement: UniverseMovement,
  clubName: string,
  clubId?: string | number,
  country?: string
): boolean {
  if (!movement) return false;
  const mCountry = movement.country ? normalizeCountry(movement.country) : undefined;
  const hCountry = country ? normalizeCountry(country) : undefined;
  if (mCountry && hCountry && mCountry !== hCountry) {
    return false;
  }

  const normMoveName = (movement.clubName || '').trim().toLowerCase();
  const normClubName = (clubName || '').trim().toLowerCase();
  if (normMoveName && normClubName) {
    if (normMoveName === normClubName) return true;
    // Different explicit club names must never collide on numeric IDs
    return false;
  }

  if (
    clubId !== undefined &&
    clubId !== null &&
    movement.clubId !== undefined &&
    movement.clubId !== null
  ) {
    return String(movement.clubId) === String(clubId);
  }
  return false;
}

/**
 * Single source of truth for determining whether a completed SeasonHistory row ended in
 * relegation, promotion, or staying in division.
 *
 * Guarantees:
 * - Strictly year-scoped movement matching (prior-season promotions can never flip a relegated season).
 * - Actual saved table size (`finalTable` / `divisionTables`) takes precedence over generic `getLeagueSize`.
 * - Strict mutual exclusivity: a relegated season NEVER reports `promoted: true`.
 */
export function resolveSeasonHistoryOutcome(
  h: Partial<SeasonHistory> & {
    leagueSize?: number;
    financialRelegation?: boolean;
  },
  opts: SeasonOutcomeResolutionOptions = {}
): ResolvedSeasonOutcome {
  const country = normalizeCountry(h.country || opts.fallbackCountry || 'GER');
  const maxTier = getMaxTier(country);
  const tier = Math.max(1, Math.min(maxTier, typeof h.tier === 'number' && h.tier >= 1 ? h.tier : 1));
  const clubName = h.clubName || '';
  const canPromoteFromTier = tier > 1 && !(tier === 2 && isReserveClub(clubName));
  const canRelegateFromTier = tier < maxTier;

  const divTableForTier = h.divisionTables?.[tier];
  const savedTableLen =
    Array.isArray(h.finalTable) && h.finalTable.length >= 6
      ? h.finalTable.length
      : Array.isArray(divTableForTier) && divTableForTier.length >= 6
      ? divTableForTier.length
      : undefined;
  const leagueSize =
    savedTableLen ||
    (typeof h.leagueSize === 'number' && h.leagueSize >= 6 ? h.leagueSize : getLeagueSize(tier, country));
  const dropCutoff = Math.max(1, leagueSize - 1);

  const yearScopedMoves = scopeMovementsToYear(h.universeMovements, h.year).filter((m) =>
    matchesHistoryClub(m, clubName, h.clubId, country)
  );
  const hasYearRelegMove = yearScopedMoves.some(
    (m) => m.type === 'relegation' || m.type === 'insolvency_relegation'
  );
  const hasYearPromoMove = yearScopedMoves.some((m) => m.type === 'promotion');

  const isFinancialRelegation = Boolean(
    canRelegateFromTier &&
      (h.bankrupt ||
        h.financialRelegation ||
        yearScopedMoves.some((m) => m.type === 'insolvency_relegation'))
  );

  const survivedFlag = Boolean(h.survived);
  const recordedNextTier =
    typeof h.nextTier === 'number' && Number.isFinite(h.nextTier) && h.nextTier >= 1
      ? Math.min(maxTier, h.nextTier)
      : undefined;
  const observedNextTier =
    typeof opts.sameClubNextSeasonTier === 'number' &&
    Number.isFinite(opts.sameClubNextSeasonTier) &&
    opts.sameClubNextSeasonTier >= 1
      ? Math.min(maxTier, opts.sameClubNextSeasonTier)
      : undefined;

  const pos = typeof h.pos === 'number' && Number.isFinite(h.pos) ? h.pos : 0;
  // Sporting relegation is only possible from the relegation / relegation-playoff zone (or unknown pos).
  // Financial/insolvency relegation can still demote any finishing position.
  const canBeSportingRelegated = pos <= 0 || pos >= Math.max(2, dropCutoff - 1);

  const hasExplicitRelegSignal = Boolean(
    canRelegateFromTier &&
      (isFinancialRelegation ||
        (canBeSportingRelegated &&
          (hasYearRelegMove ||
            (h.relegated === true && !survivedFlag) ||
            (!survivedFlag && recordedNextTier !== undefined && recordedNextTier > tier) ||
            (!survivedFlag && observedNextTier !== undefined && observedNextTier > tier))))
  );

  // Direct relegation cutoff fallback ONLY when no explicit survived/relegated/nextTier override says otherwise
  const hasPositionalRelegSignal = Boolean(
    canRelegateFromTier &&
      !survivedFlag &&
      h.relegated !== false &&
      pos >= dropCutoff &&
      recordedNextTier === undefined &&
      observedNextTier === undefined
  );

  const relegated = Boolean(hasExplicitRelegSignal || hasPositionalRelegSignal);

  // Strict mutual exclusivity: a relegated season can NEVER be promoted.
  let promoted = false;
  if (!relegated && canPromoteFromTier) {
    const hasExplicitPromoSignal = Boolean(
      hasYearPromoMove ||
        (!opts.ignoreLegacyPromotedFlag && h.promoted === true) ||
        (recordedNextTier !== undefined && recordedNextTier < tier) ||
        (observedNextTier !== undefined && observedNextTier < tier)
    );
    const hasExplicitStaySignal = Boolean(
      h.promoted === false &&
        !hasYearPromoMove &&
        (recordedNextTier === tier || observedNextTier === tier)
    );
    const hasPositionalPromoSignal = Boolean(
      !hasExplicitStaySignal &&
        pos > 0 &&
        pos <= 2 &&
        recordedNextTier === undefined &&
        observedNextTier === undefined
    );
    promoted = hasExplicitPromoSignal || hasPositionalPromoSignal;
  }

  let nextTier = tier;
  if (relegated) {
    const explicitDropTarget =
      recordedNextTier !== undefined && recordedNextTier > tier
        ? recordedNextTier
        : observedNextTier !== undefined && observedNextTier > tier
        ? observedNextTier
        : Math.min(maxTier, tier + 1);
    nextTier = Math.min(maxTier, Math.max(tier + 1, explicitDropTarget));
  } else if (promoted) {
    const explicitRiseTarget =
      recordedNextTier !== undefined && recordedNextTier < tier
        ? recordedNextTier
        : observedNextTier !== undefined && observedNextTier < tier
        ? observedNextTier
        : Math.max(1, tier - 1);
    nextTier = Math.max(1, Math.min(tier - 1, explicitRiseTarget));
  }

  return {
    tier,
    nextTier,
    promoted,
    relegated,
    survived: !relegated && survivedFlag,
    isFinancialRelegation,
    leagueSize,
  };
}
