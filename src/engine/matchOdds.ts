import {
  evaluateTacticalMatchup,
  HandballPlaystyleId,
  HandballPlaystyleProfile,
  KeyMatchDirectiveId,
} from './handballWorldEngine';

export type KeyMatchType =
  | 'cup_qf'
  | 'cup_sf'
  | 'cup_final'
  | 'euro_cup_qf'
  | 'cl_qf'
  | 'cl_sf'
  | 'cl_final'
  | 'euro_cup_sf'
  | 'euro_cup_final'
  | 'ihf_final'
  | 'championship_decider'
  | 'playoff'
  | 'relegation_playoff'
  | 'domestic_supercup'
  | 'euro_supercup'
  | string;

export interface KeyMatchOddsInput {
  matchType: KeyMatchType;
  playerOvr: number;
  opponentOvr: number;
  tactic?: string;
  headCoachArchetype?: string;
  managerSkills?: string[];
  morale?: number;
  fanStrategy?: string;
  /** Optional pre-computed combined Fan × Philosophy synergy + Fan Sentiment OVR delta */
  atmosphereOvrDelta?: number;
  /** Optional Final4 Sunday fatigue OVR delta (negative or 0, mitigated by Medical Center) */
  final4FatigueOvrDelta?: number;
  /** Optional 1st-leg goal margin carried into a decisive 2nd-leg European QF */
  firstLegMargin?: number;
  isHome?: boolean;
  isDirect?: boolean;
}

export interface KeyMatchOddsResult {
  baseWinProb: number; // integer percentage 15..85
  effectiveOvrDiff: number;
  modifiers: {
    rawOvrDiff: number;
    tacticalMastermind: number;
    philosophy: number;
    coachArchetype: number;
    morale: number;
    fanAtmosphere: number;
    fanSynergyAndSentiment: number;
    competitionMomentum: number;
    final4Fatigue?: number;
    firstLegCarryover?: number;
  };
}

const EURO_MATCH_TYPES = new Set([
  'euro_cup_qf',
  'cl_qf',
  'cl_sf',
  'cl_final',
  'euro_cup_sf',
  'euro_cup_final',
  'euro_supercup',
]);

const CUP_MATCH_TYPES = new Set([
  'cup_qf',
  'cup_sf',
  'cup_final',
  'euro_cup_qf',
  'cl_qf',
  'cl_sf',
  'cl_final',
  'euro_cup_sf',
  'euro_cup_final',
  'ihf_final',
  'domestic_supercup',
  'euro_supercup',
]);

const HIGH_PRESSURE_TYPES = new Set([
  'championship_decider',
  'playoff',
  'relegation_playoff',
  'cup_final',
  'cl_final',
  'euro_cup_final',
  'ihf_final',
]);

const AWAY_OR_NEUTRAL_TYPES = new Set([
  'cup_sf',
  'cup_final',
  'cl_sf',
  'cl_final',
  'euro_cup_sf',
  'euro_cup_final',
  'ihf_final',
  'domestic_supercup',
  'euro_supercup',
]);

/**
 * Computes calibrated pre-tactic baseWinProb (%) for Cup Runs, Decision Day,
 * Supercups, and the IHF Super Globe (Club World Championship).
 *
 * Ensures that Squad OVR, Tactical Philosophy, Head Coach Archetype,
 * Manager Skills (Tactical Genius), and Locker Room Morale all meaningfully
 * and realistically shape single-leg handball match odds.
 */
export function calculateKeyMatchWinProb(input: KeyMatchOddsInput): KeyMatchOddsResult {
  const playerOvr = Number.isFinite(input.playerOvr) ? input.playerOvr : 75;
  const opponentOvr = Number.isFinite(input.opponentOvr) ? input.opponentOvr : 75;
  const rawOvrDiff = playerOvr - opponentOvr;
  const type = input.matchType || 'cup_qf';
  const tactic = input.tactic || '';
  const coach = input.headCoachArchetype || 'Standard';
  const skills = input.managerSkills || [];
  const rawMorale = typeof input.morale === 'number' && Number.isFinite(input.morale) ? input.morale : 75;

  const isEuro = EURO_MATCH_TYPES.has(type);
  const isIhf = type === 'ihf_final';
  const isCup = CUP_MATCH_TYPES.has(type);
  const isDecisionDay =
    type === 'championship_decider' || type === 'playoff' || type === 'relegation_playoff';
  const isHighPressure = HIGH_PRESSURE_TYPES.has(type);
  const isHome =
    input.isHome !== undefined
      ? input.isHome
      : type === 'cup_qf' ||
        type === 'euro_cup_qf' ||
        type === 'cl_qf' ||
        (type === 'championship_decider' && input.isDirect !== false);
  const isAwayOrNeutral = !isHome || AWAY_OR_NEUTRAL_TYPES.has(type);

  // 1. Manager Skill: Tactical Genius (+2.0 OVR)
  const tacticalMastermind = skills.includes('tactical_mastermind') ? 2.0 : 0;

  // 2. Tactical Philosophy matchday bonus (1:1 with PHILOSOPHIES perks)
  let philosophy = 0;
  if (tactic === 'Offensive 3-2-1' || tactic === '5:1 Defense') {
    if (rawOvrDiff < 0) {
      // +3 OVR Giant-Killer boost vs stronger teams
      philosophy += 3.0;
    } else if (isCup) {
      // Disruptive knockout intensity in cups
      philosophy += 1.25;
    }
  } else if (tactic === 'Playmaker Focus' || tactic === 'Total Handball') {
    if (playerOvr >= 60 && rawOvrDiff > 0) {
      // +2 OVR dominance vs weaker opponents
      philosophy += 2.0;
    } else {
      philosophy += 0.5;
    }
  } else if (tactic === 'Fast Break') {
    if (isHome) {
      philosophy += 1.25; // +1 Home OVR Boost + crowd transition tempo
    } else {
      philosophy += 0.4;
    }
  } else if (tactic === '7v6 Empty Net' || tactic === '7v6 Offense') {
    if (isAwayOrNeutral) {
      philosophy += 2.0; // +2 Away / Neutral Master perk
    } else {
      philosophy += 0.5;
    }
  } else if (tactic === 'Aggressive 6-0' || tactic === '6:0 Defense') {
    if (type === 'relegation_playoff' || isHighPressure || Math.abs(rawOvrDiff) <= 4) {
      philosophy += 1.5; // Defensive grit in tight deciders & finals
    } else {
      philosophy += 0.75;
    }
  }

  // 3. Head Coach Archetype
  let coachArchetype = 0;
  if (coach === 'Tactician') {
    coachArchetype += 1.5; // Defensive positioning & counter solidity
  } else if (coach === 'Continental Legend') {
    if (isEuro || isIhf) {
      coachArchetype += 2.5; // European & World knockout specialist
    } else if (isCup) {
      coachArchetype += 0.75;
    }
  } else if (coach === 'Motivator') {
    if (isHighPressure) {
      coachArchetype += 1.5; // Clutch big-game mentality
    } else {
      coachArchetype += 0.5;
    }
  }

  // 4. Locker Room Morale (Motivator protects morale floor at >= 65)
  const effectiveMorale = coach === 'Motivator' ? Math.max(65, rawMorale) : rawMorale;
  let morale = 0;
  if (effectiveMorale >= 90) morale = 1.0;
  else if (effectiveMorale <= 35) morale = -2.0;
  else if (effectiveMorale <= 55) morale = -1.0;

  // 4b. Fan Strategy home cauldron atmosphere (+2 Home OVR for Ultras, -1 Home OVR for Corporate VIP)
  const fanStrategy = input.fanStrategy || 'balanced';
  let fanAtmosphere = 0;
  if (isHome) {
    if (fanStrategy === 'ultras') fanAtmosphere = 2.0;
    else if (fanStrategy === 'corporate') fanAtmosphere = -1.0;
  }

  // 4c. Fan Strategy × Philosophy synergy + Fan Sentiment momentum/backlash
  const fanSynergyAndSentiment =
    typeof input.atmosphereOvrDelta === 'number' && Number.isFinite(input.atmosphereOvrDelta)
      ? Math.max(-3.0, Math.min(2.5, input.atmosphereOvrDelta))
      : 0;

  // 5. Competition-specific momentum
  // IHF Super Globe: User qualified by just winning the EHF Champions League —
  // reigning champions of Europe carry +1.5 OVR continental momentum into the World Final.
  let competitionMomentum = 0;
  if (isIhf) {
    competitionMomentum = 1.5;
  }

  // 5b. Final4 Weekend Sunday fatigue (2 matches in 24h, mitigated by Medical Center)
  const final4Fatigue =
    typeof input.final4FatigueOvrDelta === 'number' && Number.isFinite(input.final4FatigueOvrDelta)
      ? Math.max(-4.0, Math.min(0, input.final4FatigueOvrDelta))
      : 0;

  // 5c. Two-legged European QF 1st-leg aggregate cushion/deficit carryover (~0.9 OVR per 1st-leg goal)
  const firstLegCarryover =
    typeof input.firstLegMargin === 'number' && Number.isFinite(input.firstLegMargin)
      ? Math.max(-4.5, Math.min(4.5, input.firstLegMargin * 0.9))
      : 0;

  // In Decision Day title deciders, high-stakes tension slightly compresses raw OVR gaps (0.85x)
  // so favorites stay clearly favored (~60-76%) while underdogs keep a fighting chance.
  const scaledRawDiff = type === 'championship_decider' ? rawOvrDiff * 0.85 : rawOvrDiff;
  const effectiveOvrDiff =
    scaledRawDiff +
    tacticalMastermind +
    philosophy +
    coachArchetype +
    morale +
    fanAtmosphere +
    fanSynergyAndSentiment +
    competitionMomentum +
    final4Fatigue +
    firstLegCarryover;

  // Handball single-leg slope: 2.5% per effective OVR point (realistic for ~58-goal sport)
  const slope = isDecisionDay ? 0.024 : 0.025;
  const rawProb = 0.5 + effectiveOvrDiff * slope;

  const minProb = isDecisionDay ? 0.20 : isIhf ? 0.18 : 0.15;
  const maxProb = isDecisionDay ? 0.82 : 0.85;
  const clampedProb = Math.max(minProb, Math.min(maxProb, rawProb));

  return {
    baseWinProb: Math.round(clampedProb * 100),
    effectiveOvrDiff: Number(effectiveOvrDiff.toFixed(2)),
    modifiers: {
      rawOvrDiff,
      tacticalMastermind,
      philosophy,
      coachArchetype,
      morale,
      fanAtmosphere,
      fanSynergyAndSentiment,
      competitionMomentum,
      ...(final4Fatigue !== 0 ? { final4Fatigue } : {}),
      ...(firstLegCarryover !== 0 ? { firstLegCarryover } : {}),
    },
  };
}

/**
 * Normalizes a raw key-match base win probability (accepting either a 0..1 fraction
 * or a 0..100 percentage) and applies matchday call modifiers in percentage points,
 * returning a clean integer percentage clamped to [8, 92].
 */
export function resolveKeyMatchBaseWinProbPct(params: {
  rawBaseWinProb: number;
  callOvrDelta?: number;
  callMoraleDelta?: number;
}): number {
  const raw = Number.isFinite(params.rawBaseWinProb) ? params.rawBaseWinProb : 50;
  const basePct = raw > 0 && raw <= 1 ? raw * 100 : raw;
  const callProbShiftPct =
    (params.callOvrDelta ?? 0) * 1.5 + (params.callMoraleDelta ?? 0) * 0.2;
  return Math.round(Math.max(8, Math.min(92, basePct + callProbShiftPct)));
}

/**
 * Computes a clean whole-number win probability percentage [8..92] for a
 * KeyMatchModal tactical directive pill.
 */
export function formatKeyMatchDirectiveWinProbPct(
  baseWinProbPct: number,
  bonusPct: number
): number {
  const safeBase = Number.isFinite(baseWinProbPct) ? baseWinProbPct : 50;
  const safeBonus = Number.isFinite(bonusPct) ? bonusPct : 0;
  return Math.round(Math.max(8, Math.min(92, safeBase + safeBonus)));
}

export interface TacticalDirectiveConfig {
  id: 'SquadStrengths' | 'Aggressive51' | 'AllOutAttack' | 'Defense60';
  bonus: number;
  synergyLabel?: string;
  matchupVerdict?: 'counter' | 'mismatch' | 'neutral';
  matchupLabel?: string;
  gambleHigh?: number;
  gambleLow?: number;
}

const DIRECTIVE_TO_RPS: Record<TacticalDirectiveConfig['id'], KeyMatchDirectiveId> = {
  SquadStrengths: 'Balanced',
  AllOutAttack: 'FastBreak',
  Aggressive51: 'Powerplay7v6',
  Defense60: 'Defense60',
};

/**
 * Computes balanced, synergy-aware tactical directive bonuses for KeyMatchModal
 * including Rock-Paper-Scissors opponent playstyle counters when scouted.
 */
export function getTacticalDirectiveConfigs(params: {
  userTactic?: string;
  headCoachArchetype?: string;
  hasTacticalMastermind?: boolean;
  ovrDiff: number;
  opponentPlaystyle?: HandballPlaystyleProfile | HandballPlaystyleId;
}): Record<'SquadStrengths' | 'Aggressive51' | 'AllOutAttack' | 'Defense60', TacticalDirectiveConfig> {
  const tactic = params.userTactic || 'Total Handball';
  const coach = params.headCoachArchetype || 'Standard';
  const hasMastermind = Boolean(params.hasTacticalMastermind);
  const ovrDiff = params.ovrDiff;
  const oppStyle = params.opponentPlaystyle;

  const rps = (id: TacticalDirectiveConfig['id']) =>
    evaluateTacticalMatchup(DIRECTIVE_TO_RPS[id], oppStyle, hasMastermind);

  const sqRps = rps('SquadStrengths');
  const atkRps = rps('AllOutAttack');
  const defRps = rps('Defense60');
  const aggRps = rps('Aggressive51');

  const toPctDelta = (winProbBonus: number) => Math.round(winProbBonus * 100);

  // 1. Execute Club Identity: reliable core option (+4%, or +5% with Tactician/Mastermind)
  const identityBonus = (coach === 'Tactician' || hasMastermind ? 5 : 4) + toPctDelta(sqRps.winProbBonus);

  // 2. All Out Attack: shines with Fast Break / 7v6 or when overwhelming a weaker opponent
  const attackSynergy =
    tactic === 'Fast Break' || tactic === '7v6 Empty Net' || tactic === '7v6 Offense' || ovrDiff >= 4;
  const attackBonus = (attackSynergy ? 5 : 3) + toPctDelta(atkRps.winProbBonus);

  // 3. 6:0 Defensive Wall: shines with Aggressive 6-0 / Playmaker or when stifling a stronger foe
  const defenseSynergy =
    tactic === 'Aggressive 6-0' || tactic === '6:0 Defense' || tactic === 'Playmaker Focus' || ovrDiff <= -2;
  const defenseBonus = (defenseSynergy ? 5 : 3) + toPctDelta(defRps.winProbBonus);

  // 4. High Press Gamble: high-variance underdog weapon (boosted by Offensive 3-2-1 & RPS counter)
  const pressSynergy = tactic === 'Offensive 3-2-1' || tactic === '5:1 Defense';
  const aggDelta = toPctDelta(aggRps.winProbBonus);
  const gambleHigh = (pressSynergy ? 12 : 10) + Math.max(0, aggDelta);
  const gambleLow = (pressSynergy ? -4 : -5) + Math.min(0, aggDelta) + (aggDelta > 0 ? 1 : 0);

  return {
    SquadStrengths: {
      id: 'SquadStrengths',
      bonus: identityBonus,
      synergyLabel: coach === 'Tactician' || hasMastermind ? 'System Mastery' : undefined,
      matchupVerdict: sqRps.verdict,
      matchupLabel: sqRps.verdict !== 'neutral' ? sqRps.label : undefined,
    },
    AllOutAttack: {
      id: 'AllOutAttack',
      bonus: attackBonus,
      synergyLabel: attackSynergy ? 'Tempo Synergy' : undefined,
      matchupVerdict: atkRps.verdict,
      matchupLabel: atkRps.verdict !== 'neutral' ? atkRps.label : undefined,
    },
    Defense60: {
      id: 'Defense60',
      bonus: defenseBonus,
      synergyLabel: defenseSynergy ? 'Matchup Edge' : undefined,
      matchupVerdict: defRps.verdict,
      matchupLabel: defRps.verdict !== 'neutral' ? defRps.label : undefined,
    },
    Aggressive51: {
      id: 'Aggressive51',
      bonus: aggDelta,
      synergyLabel: pressSynergy ? '3-2-1 Press Synergy' : undefined,
      matchupVerdict: aggRps.verdict,
      matchupLabel: aggRps.verdict !== 'neutral' ? aggRps.label : undefined,
      gambleHigh,
      gambleLow,
    },
  };
}

/**
 * Calibrated 7-meter sudden-death shootout probabilities that genuinely reward
 * reading the opposing goalkeeper's scouting dossier (Reflexes & Height).
 */
export function calculateClutch7mProbs(
  gkStats: { reflexes: number; height: number },
  options?: { playerOvr?: number; opponentOvr?: number; headCoachArchetype?: string }
): { power: number; bounce: number; lob: number; specialist: number } {
  const ovrEdge =
    options?.playerOvr !== undefined && options?.opponentOvr !== undefined
      ? Math.max(-0.05, Math.min(0.05, (options.playerOvr - options.opponentOvr) * 0.004))
      : 0;
  const motivatorBonus = options?.headCoachArchetype === 'Motivator' ? 0.03 : 0;

  // Power Blast: crushes slower-reflex keepers (< 80), contested by elite reflexes (88+)
  const powerRaw = 0.78 - Math.max(0, gkStats.reflexes - 72) * 0.012 + ovrEdge;

  // Bounce Shot: exploits tall keepers (>= 1.96m) who struggle to drop fast to low bounces
  const heightAdvantage = (gkStats.height - 1.90) * 1.1; // +0.066 at 1.96m, +0.132 at 2.02m
  const bounceRaw = 0.64 + heightAdvantage - Math.max(0, gkStats.reflexes - 86) * 0.006 + ovrEdge;

  // Panenka Lob: punishes shorter keepers (<= 1.93m) & aggressive anticipators, risky vs tall + elite reflexes
  const lobRaw =
    gkStats.height <= 1.93
      ? 0.76 - Math.max(0, gkStats.reflexes - 85) * 0.015 + ovrEdge
      : 0.62 - (gkStats.height - 1.93) * 1.2 - Math.max(0, gkStats.reflexes - 84) * 0.012 + ovrEdge;

  // 7M Specialist: steady, dependable all-rounder — safe default, never strictly better than the optimal GK read
  const specialistRaw = 0.67 + ovrEdge + motivatorBonus;

  const clamp = (v: number) => Math.round(Math.max(0.35, Math.min(0.84, v)) * 100) / 100;
  return {
    power: clamp(powerRaw),
    bounce: clamp(bounceRaw),
    lob: clamp(lobRaw),
    specialist: clamp(specialistRaw),
  };
}
