import type { SeasonHistory, UniverseMovement } from '../types';

export type CupMatchupTone = 'cinderella' | 'tight_clash' | 'favorite' | 'standard';

export interface CupMatchupToneInput {
  isCupMatch: boolean;
  playerOvr: number;
  opponentOvr: number;
  playerTier?: number;
  opponentTier?: number;
}

/**
 * Calibrates knockout match framing so genuine underdogs receive Cinderella
 * billing while closely matched top-flight clashes are labeled as tight ties.
 */
export function classifyCupMatchupTone(input: CupMatchupToneInput): CupMatchupTone {
  if (!input.isCupMatch) return 'standard';
  const gap = (input.opponentOvr || 75) - (input.playerOvr || 75);
  const lowerTierGap =
    typeof input.playerTier === 'number' &&
    typeof input.opponentTier === 'number' &&
    input.playerTier > input.opponentTier;

  if (gap >= 8 || (lowerTierGap && gap >= 4)) {
    return 'cinderella';
  }
  if (Math.abs(gap) <= 4) {
    return 'tight_clash';
  }
  if (gap <= -8) {
    return 'favorite';
  }
  return 'standard';
}

export interface MultiSeasonFeud {
  opponentName: string;
  clashCount: number;
  yearsSpanned: number;
  heat: 'none' | 'simmering' | 'heated' | 'blood_feud';
  badgeLabel: string;
  storyline: string;
}

export interface ResolveFeudInput {
  clubName?: string;
  opponentName?: string;
  history?: SeasonHistory[];
  universeMovements?: UniverseMovement[];
  rivalClubName?: string;
  isDerby?: boolean;
  currentYear?: number;
}

/**
 * Derives a multi-season club feud storyline from prior campaign records,
 * cup/title clashes, and rival mentions so recurring opponents feel alive.
 */
export function resolveMultiSeasonFeud(input: ResolveFeudInput): MultiSeasonFeud | null {
  const opp = (input.opponentName || '').trim();
  const mine = (input.clubName || '').trim();
  if (!opp) return null;

  const oppLower = opp.toLowerCase();
  const mineLower = mine.toLowerCase();
  const history = Array.isArray(input.history) ? input.history : [];
  const movements = Array.isArray(input.universeMovements) ? input.universeMovements : [];

  const matchedYears = new Set<number>();
  let cupFinalClashes = 0;
  let titleRaces = 0;

  for (const h of history) {
    const yr = Number(h.year || 0);
    if (!yr) continue;
    const isMyClubSeason = !mineLower || (h.clubName || '').toLowerCase() === mineLower;
    if (!isMyClubSeason) continue;

    // Check runner-up / opponent references in season movements
    const movs = Array.isArray(h.universeMovements) ? h.universeMovements : [];
    for (const m of movs) {
      const text = `${m.type || ''} ${m.cupTitle || ''} ${m.reason || ''} ${m.toLeagueName || ''} ${m.clubName || ''}`.toLowerCase();
      if (text.includes(oppLower)) {
        matchedYears.add(yr);
        if (m.type === 'intl_cup' || text.includes('cup') || text.includes('pokal') || text.includes('final')) {
          cupFinalClashes += 1;
        }
        if (m.type === 'champion' || text.includes('title') || text.includes('champion') || text.includes('leader')) {
          titleRaces += 1;
        }
      }
    }

    // Check if the opponent finished immediately next to us in the league table (top-4 title race)
    const table = (h as unknown as { finalTable?: Array<{ name?: string; pos?: number }> }).finalTable;
    if (Array.isArray(table)) {
      const myRow = table.find((r) => (r.name || '').toLowerCase() === mineLower);
      const oppRow = table.find((r) => (r.name || '').toLowerCase() === oppLower);
      if (myRow && oppRow && (myRow.pos || 99) <= 4 && (oppRow.pos || 99) <= 4) {
        matchedYears.add(yr);
        titleRaces += 1;
      }
    }
  }

  for (const m of movements) {
    const text = `${m.type || ''} ${m.cupTitle || ''} ${m.reason || ''} ${m.toLeagueName || ''} ${m.clubName || ''}`.toLowerCase();
    if (text.includes(oppLower) && (!mineLower || text.includes(mineLower))) {
      const yr = Number(m.year || 0);
      if (yr) matchedYears.add(yr);
    }
  }

  const isNamedRival =
    Boolean(input.rivalClubName && input.rivalClubName.toLowerCase() === oppLower) ||
    Boolean(input.isDerby);

  const clashCount = matchedYears.size + (isNamedRival ? 1 : 0);
  if (clashCount <= 0) return null;

  const yearsList = Array.from(matchedYears).sort((a, b) => a - b);
  const currentYr = input.currentYear || (yearsList.length ? yearsList[yearsList.length - 1] + 1 : 2026);
  const yearsSpanned = yearsList.length > 0 ? Math.max(1, currentYr - yearsList[0] + 1) : 1;

  if (clashCount >= 4 || cupFinalClashes >= 2) {
    return {
      opponentName: opp,
      clashCount,
      yearsSpanned,
      heat: 'blood_feud',
      badgeLabel: `FEUD · YR ${yearsSpanned}`,
      storyline: `Multi-season feud with ${opp} spanning ${yearsSpanned} campaigns${cupFinalClashes > 0 ? ` (${cupFinalClashes} knockout flashpoint${cupFinalClashes > 1 ? 's' : ''})` : ''}.`,
    };
  }
  if (clashCount >= 2 || titleRaces >= 2) {
    return {
      opponentName: opp,
      clashCount,
      yearsSpanned,
      heat: 'heated',
      badgeLabel: `RIVALRY · ${clashCount}×`,
      storyline: `Growing rivalry with ${opp} — ${titleRaces > 0 ? 'repeated top-table title friction' : 'recurring marquee battles'} across recent seasons.`,
    };
  }
  return {
    opponentName: opp,
    clashCount,
    yearsSpanned,
    heat: 'simmering',
    badgeLabel: 'LOCAL RIVAL',
    storyline: `Regional pride is on the line against ${opp}; supporters expect a statement showing.`,
  };
}

export interface MacroDriverItem {
  label: string;
  tone: 'pos' | 'neg' | 'neutral';
}

export interface SeasonMacroDrivers {
  gateFillDrivers: MacroDriverItem[];
  sponsorDrivers: MacroDriverItem[];
  ovrDrivers: MacroDriverItem[];
}

export interface SeasonMacroDriverInput {
  tier: number;
  prevTier?: number;
  pos: number;
  prevPos?: number;
  fillPct: number;
  prevFillPct?: number;
  fanStrategy?: string;
  reputationDelta?: number;
  stadiumChanged?: boolean;
  wonTrophy?: boolean;
  inEurope?: boolean;
  hasNamingRights?: boolean;
  hasKitDeal?: boolean;
  transferDeltaOvr: number;
  graduatedYouthsCount: number;
  retirementPenalty: number;
  naturalDecay: number;
  staleTacticDrag?: number;
  dynastyTax?: number;
}

/**
 * Produces concise, honest causal driver tags explaining why gate fill,
 * sponsor value, and squad OVR shifted season over season.
 */
export function buildSeasonMacroDrivers(input: SeasonMacroDriverInput): SeasonMacroDrivers {
  const gateFillDrivers: MacroDriverItem[] = [];
  if (typeof input.prevFillPct === 'number') {
    const delta = Math.round(input.fillPct - input.prevFillPct);
    if (delta !== 0) {
      gateFillDrivers.push({
        label: `${delta > 0 ? '+' : ''}${delta}% vs last yr`,
        tone: delta > 0 ? 'pos' : 'neg',
      });
    }
  }
  if (typeof input.prevTier === 'number' && input.tier < input.prevTier) {
    gateFillDrivers.push({ label: 'Promotion surge', tone: 'pos' });
  } else if (typeof input.prevTier === 'number' && input.tier > input.prevTier) {
    gateFillDrivers.push({ label: 'Relegation dip', tone: 'neg' });
  }
  if (input.stadiumChanged) {
    gateFillDrivers.push({ label: 'New seat capacity', tone: 'neutral' });
  }
  if (input.fanStrategy === 'home_fortress' || input.fanStrategy === 'fortress') {
    gateFillDrivers.push({ label: 'Fortress demand', tone: 'pos' });
  } else if (input.fanStrategy === 'community' || input.fanStrategy === 'community_family') {
    gateFillDrivers.push({ label: 'Family pricing', tone: 'pos' });
  } else if (input.fanStrategy === 'vip' || input.fanStrategy === 'courtside_vip') {
    gateFillDrivers.push({ label: 'VIP ticket shift', tone: 'neg' });
  }
  if (gateFillDrivers.length === 0) {
    gateFillDrivers.push({
      label: input.fillPct >= 90 ? 'Strong core demand' : 'Steady local demand',
      tone: 'neutral',
    });
  }

  const sponsorDrivers: MacroDriverItem[] = [];
  if (input.wonTrophy) {
    sponsorDrivers.push({ label: 'Silverware lift', tone: 'pos' });
  }
  if (input.inEurope) {
    sponsorDrivers.push({ label: 'European TV reach', tone: 'pos' });
  }
  if ((input.reputationDelta || 0) > 0) {
    sponsorDrivers.push({ label: `+${Math.round(input.reputationDelta || 0)} rep`, tone: 'pos' });
  } else if ((input.reputationDelta || 0) < 0) {
    sponsorDrivers.push({ label: `${Math.round(input.reputationDelta || 0)} rep`, tone: 'neg' });
  }
  if (input.hasNamingRights) {
    sponsorDrivers.push({ label: 'Naming deal active', tone: 'pos' });
  }
  if (input.hasKitDeal) {
    sponsorDrivers.push({ label: 'Kit royalties', tone: 'pos' });
  }
  if (sponsorDrivers.length === 0) {
    sponsorDrivers.push({ label: 'Base market tier', tone: 'neutral' });
  }

  const ovrDrivers: MacroDriverItem[] = [];
  if (input.transferDeltaOvr !== 0) {
    ovrDrivers.push({
      label: `Market ${input.transferDeltaOvr > 0 ? '+' : ''}${input.transferDeltaOvr}`,
      tone: input.transferDeltaOvr > 0 ? 'pos' : 'neg',
    });
  }
  if (input.graduatedYouthsCount > 0) {
    ovrDrivers.push({
      label: `${input.graduatedYouthsCount} U19 promoted`,
      tone: 'pos',
    });
  }
  if (input.retirementPenalty > 0) {
    ovrDrivers.push({ label: `Retirements -${input.retirementPenalty}`, tone: 'neg' });
  }
  if (input.naturalDecay > 0) {
    ovrDrivers.push({ label: `Aging -${input.naturalDecay}`, tone: 'neg' });
  }
  if ((input.staleTacticDrag || 0) > 0) {
    ovrDrivers.push({ label: `Stale tactic -${input.staleTacticDrag}`, tone: 'neg' });
  }
  if ((input.dynastyTax || 0) > 0) {
    ovrDrivers.push({ label: `Dynasty tax -${input.dynastyTax}`, tone: 'neg' });
  }
  if (ovrDrivers.length === 0) {
    ovrDrivers.push({ label: 'Stable core', tone: 'neutral' });
  }

  return {
    gateFillDrivers: gateFillDrivers.slice(0, 3),
    sponsorDrivers: sponsorDrivers.slice(0, 3),
    ovrDrivers: ovrDrivers.slice(0, 3),
  };
}
