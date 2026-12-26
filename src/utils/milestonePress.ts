import type { SeasonHistory, UniverseMovement } from '../types';
import { resolveMultiSeasonFeud } from './rivalryNarrative';

export type PressNarrativeCategory =
  | 'arena_era'
  | 'slump_watch'
  | 'dynasty'
  | 'promotion_rise'
  | 'european_nights'
  | 'feud_watch';

export interface MilestonePressNarrative {
  id: string;
  category: PressNarrativeCategory;
  tag: string;
  headline: string;
  subline: string;
  tone: 'pos' | 'neg' | 'neutral';
  priority: number;
}

export interface BuildMilestonePressInput {
  clubName?: string;
  arenaName?: string;
  stadiumCap?: number;
  tier?: number;
  currentYear?: number;
  consecutiveTitles?: number;
  history?: SeasonHistory[];
  universeMovements?: UniverseMovement[];
  rivalClubName?: string;
  latestPos?: number;
  latestTier?: number;
  latestPromoted?: boolean;
  latestRelegated?: boolean;
  latestInEurope?: boolean;
  latestWonTrophy?: boolean;
  boardTargetPos?: number;
}

function formatCap(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

function tierDisplay(tier: number): string {
  if (tier === 1) return 'top flight';
  if (tier === 2) return 'second tier';
  return `Tier ${tier}`;
}

/**
 * Generates recurring director-level press narratives from actual club milestones
 * (arena inaugurations, prolonged slumps, title streaks, promotion climbs,
 * European runs, and multi-season feuds) so seasons feel connected over time.
 */
export function buildMilestonePressNarratives(
  input: BuildMilestonePressInput
): MilestonePressNarrative[] {
  const club = (input.clubName || 'The club').trim();
  const arena = (input.arenaName || `${club} Arena`).trim();
  const currentYear = input.currentYear || 2026;
  const allHistory = Array.isArray(input.history) ? input.history : [];
  const clubHistory = allHistory.filter(
    (h) => !h.clubName || h.clubName.toLowerCase() === club.toLowerCase()
  );

  const items: MilestonePressNarrative[] = [];

  // 1. Arena Inauguration / Expansion Era callbacks
  if (clubHistory.length >= 1) {
    const prev = clubHistory[clubHistory.length - 1];
    const prevBefore = clubHistory.length >= 2 ? clubHistory[clubHistory.length - 2] : null;
    const currentCap = Number(input.stadiumCap || 0);
    const prevCap = Number((prev as any)?.stadium || (prev as any)?.stadiumCap || 0);
    const prevBeforeCap = Number((prevBefore as any)?.stadium || (prevBefore as any)?.stadiumCap || 0);

    if (prevCap > 0 && currentCap >= prevCap + 800) {
      items.push({
        id: `arena-inaug-${currentYear}`,
        category: 'arena_era',
        tag: 'NEW ARENA ERA',
        headline: `Opening chapter at the expanded ${arena} (${formatCap(currentCap)} seats)`,
        subline: `Local press expect bigger matchday revenues—and sharper scrutiny—after the +${formatCap(currentCap - prevCap)}-seat jump.`,
        tone: 'pos',
        priority: 95,
      });
    } else if (prevBeforeCap > 0 && prevCap >= prevBeforeCap + 800 && currentCap >= prevCap) {
      items.push({
        id: `arena-year2-${currentYear}`,
        category: 'arena_era',
        tag: 'ARENA CALLBACK',
        headline: `Year two inside the ${formatCap(currentCap)}-seat ${arena}`,
        subline: `Journalists are tracking whether gate demand keeps pace now that the inauguration honeymoon has passed.`,
        tone: 'neutral',
        priority: 72,
      });
    }
  }

  // 2. Dynasty / Consecutive Title Streak
  const titlesStreak = Number(input.consecutiveTitles || 0);
  if (titlesStreak >= 2) {
    items.push({
      id: `dynasty-${titlesStreak}`,
      category: 'dynasty',
      tag: 'DYNASTY WATCH',
      headline: `${titlesStreak}x defending champions: Target firmly on ${club}'s back`,
      subline: `National columns ask whether rivals can finally disrupt ${club}'s sustained grip on domestic silverware.`,
      tone: 'pos',
      priority: 90,
    });
  }

  // 3. Prolonged Slump / Rough Patch
  const recentTail = clubHistory.slice(-2);
  const consecutiveStruggles =
    recentTail.length >= 2 &&
    recentTail.every(
      (h) =>
        Boolean(h.relegated) ||
        (Number(h.pos || 0) >= 11 && Number(h.tier || input.tier || 1) === 1) ||
        (typeof (h as any).boardTargetPos === 'number' && Number(h.pos || 0) > Number((h as any).boardTargetPos) + 3)
    );
  const currentRelegated = Boolean(input.latestRelegated);
  const targetPos = Number(input.boardTargetPos || 0);
  const missedBig =
    typeof input.latestPos === 'number' &&
    targetPos > 0 &&
    input.latestPos > targetPos + 3;

  if (currentRelegated) {
    items.push({
      id: `relegation-press-${currentYear}`,
      category: 'slump_watch',
      tag: 'CRISIS DESK',
      headline: `Relegation fallout tests the ${club} front office`,
      subline: `Supporters and sponsors are waiting for a clear rebuild roadmap ahead of life in the ${tierDisplay(Number(input.latestTier || input.tier || 2))}.`,
      tone: 'neg',
      priority: 94,
    });
  } else if (consecutiveStruggles || (missedBig && recentTail.length >= 1 && Number(recentTail[recentTail.length - 1].pos || 0) >= 10)) {
    items.push({
      id: `slump-watch-${currentYear}`,
      category: 'slump_watch',
      tag: 'PRESSURE WATCH',
      headline: `Multi-season slump raises questions around ${club}'s direction`,
      subline: `Beat reporters point to consecutive underwhelming finishes as patience narrows in the stands and boardroom.`,
      tone: 'neg',
      priority: 86,
    });
  }

  // 4. Promotion Climb / Back-to-Back Momentum
  const recentPromos = clubHistory.filter((h) => Boolean(h.promoted)).length;
  if (input.latestPromoted || (clubHistory.length >= 1 && clubHistory[clubHistory.length - 1].promoted)) {
    const targetTier = Number(input.latestTier || input.tier || 1);
    const isBackToBack = recentPromos >= 2 || (Boolean(input.latestPromoted) && clubHistory.length >= 1 && clubHistory[clubHistory.length - 1].promoted);
    items.push({
      id: `promo-${currentYear}`,
      category: 'promotion_rise',
      tag: isBackToBack ? 'FAIRY-TALE CLIMB' : 'PROMOTION BUZZ',
      headline: isBackToBack
        ? `Back-to-back climb puts ${club} in the ${tierDisplay(targetTier)}`
        : `${club} earns ${tierDisplay(targetTier)} spotlight`,
      subline: `Analysts highlight the jump in ticket demand and sponsor exposure that follows upward momentum.`,
      tone: 'pos',
      priority: isBackToBack ? 88 : 80,
    });
  }

  // 5. Continental Breakthrough / European Nights
  const recentEuroSeasons = clubHistory.filter(
    (h) => Boolean((h as any).inEurope || (h as any).clTier || (h as any).euroResult)
  ).length;
  if (input.latestInEurope) {
    items.push({
      id: `euro-${currentYear}`,
      category: 'european_nights',
      tag: recentEuroSeasons <= 1 ? 'EUROPEAN DEBUT' : 'CONTINENTAL RUN',
      headline:
        recentEuroSeasons <= 1
          ? `First European campaign elevates ${club}'s commercial pull`
          : `Sustained European nights keep ${club} in the broadcast spotlight`,
      subline: `Midweek continental fixtures bring richer sponsor leverage alongside tighter recovery windows.`,
      tone: 'pos',
      priority: 76,
    });
  }

  // 6. Recurring Multi-Season Feud Watch
  const rivalName = (input.rivalClubName || '').trim();
  if (rivalName) {
    const feud = resolveMultiSeasonFeud({
      clubName: club,
      opponentName: rivalName,
      history: clubHistory,
      universeMovements: input.universeMovements,
      rivalClubName: rivalName,
      currentYear,
    });
    if (feud && (feud.heat === 'blood_feud' || feud.heat === 'heated')) {
      items.push({
        id: `feud-${feud.opponentName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        category: 'feud_watch',
        tag: feud.badgeLabel,
        headline:
          feud.heat === 'blood_feud'
            ? `Long-running feud with ${feud.opponentName} dominates pre-season talk`
            : `Rivalry with ${feud.opponentName} carries over into ${currentYear}`,
        subline: feud.storyline,
        tone: 'neutral',
        priority: feud.heat === 'blood_feud' ? 84 : 74,
      });
    }
  }

  return items.sort((a, b) => b.priority - a.priority).slice(0, 3);
}
