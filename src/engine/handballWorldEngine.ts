import { Club, YouthDepartureRecord } from '../types';
import { getLeagueScaledVal, normalizeCountry } from '../data/gameConstants';

// ============================================================================
// #3: JANUARY INTERNATIONAL TOURNAMENT & NATIONAL TEAM GUEST COACH
// ============================================================================

export interface JanuaryTournamentInfo {
  year: number;
  kind: 'world_championship' | 'ehf_euro';
  name: string;
  shortName: string;
  hostRegion: string;
  isOlympicYear: boolean;
  subtitle: string;
}

export interface InternationalWindowChoice {
  id:
    | 'controlled_recovery'
    | 'push_title_pace'
    | 'showcase_breakout_star'
    | 'ambush_tired_giants'
    | 'tactical_boot_camp'
    | 'tournament_scouting';
  label: string;
  tagline: string;
  description: string;
  ovrDelta: number;
  moraleDelta: number;
  budgetDelta: number;
  repDelta: number;
  secondHalfOvrMod: number;
  impactLabel: string;
}

export interface InternationalWindowContext {
  tournament: JanuaryTournamentInfo;
  callUpCount: number;
  mode: 'hangover' | 'winter_camp';
  headline: string;
  summary: string;
  choices: InternationalWindowChoice[];
  nationalTeamInvite: {
    eligible: boolean;
    countryCode: string;
    countryLabel: string;
    roleTitle: string;
    reason: string;
  };
}

export type NationalTeamApproach = 'fast_break_tempo' | 'fortress_defense' | 'tactical_7v6';

export interface NationalTeamCampaignResult {
  year: number;
  tournament: string;
  country: string;
  approach: NationalTeamApproach;
  finish: 'Gold' | 'Silver' | 'Bronze' | 'QF' | 'Group';
  medal: boolean;
  headline: string;
  summary: string;
  repDelta: number;
  impactDelta: number;
  fanDelta: number;
}

const WORLD_CUP_HOSTS = [
  'Scandinavia (Denmark / Norway / Croatia)',
  'Germany & Austria',
  'France & Spain',
  'Poland & Sweden',
];

const EURO_HOSTS = [
  'Denmark, Sweden & Norway',
  'Germany (LANXESS Arena Finals)',
  'Spain, Portugal & Switzerland',
  'Hungary & Slovakia',
];

const COUNTRY_LABELS: Record<string, string> = {
  GER: 'Germany',
  ESP: 'Spain',
  FRA: 'France',
  DEN: 'Denmark',
  SWE: 'Sweden',
  NOR: 'Norway',
  CRO: 'Croatia',
  POR: 'Portugal',
  POL: 'Poland',
  HUN: 'Hungary',
  ISL: 'Iceland',
  AUT: 'Austria',
  SUI: 'Switzerland',
  SLO: 'Slovenia',
  SRB: 'Serbia',
  NED: 'Netherlands',
  CZE: 'Czechia',
  ROU: 'Romania',
  MKD: 'North Macedonia',
};

const stableHash = (input: string): number => {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
};

export const getCountryDisplayName = (country?: string): string => {
  const norm = normalizeCountry(country || 'GER');
  return COUNTRY_LABELS[norm] || norm;
};

/**
 * Real-world handball international calendar:
 * - Odd years: IHF World Men's Handball Championship (January)
 * - Even years: EHF EURO Championship (January)
 * - Years divisible by 4: Also Olympic Year (Olympic qualification & prestige)
 */
export const getJanuaryTournamentInfo = (year: number): JanuaryTournamentInfo => {
  const safeYear = Math.max(2020, Math.floor(year || 2026));
  const isOdd = safeYear % 2 === 1;
  const isOlympicYear = safeYear % 4 === 0;

  if (isOdd) {
    const hostIdx = Math.floor(safeYear / 2) % WORLD_CUP_HOSTS.length;
    return {
      year: safeYear,
      kind: 'world_championship',
      name: `${safeYear} IHF World Handball Championship`,
      shortName: `${safeYear} IHF World Cup`,
      hostRegion: WORLD_CUP_HOSTS[hostIdx],
      isOlympicYear: false,
      subtitle: `Biennial January World Championship hosted in ${WORLD_CUP_HOSTS[hostIdx]}`,
    };
  }

  const hostIdx = Math.floor(safeYear / 2) % EURO_HOSTS.length;
  return {
    year: safeYear,
    kind: 'ehf_euro',
    name: `${safeYear} EHF EURO Championship`,
    shortName: `${safeYear} EHF EURO`,
    hostRegion: EURO_HOSTS[hostIdx],
    isOlympicYear,
    subtitle: isOlympicYear
      ? `Olympic-Year EHF EURO in ${EURO_HOSTS[hostIdx]} — heightened tournament intensity & Olympic berths`
      : `Continental January EHF EURO showcase in ${EURO_HOSTS[hostIdx]}`,
  };
};

export const computeInternationalWindowContext = (params: {
  year: number;
  club: Club;
  reputation: number;
  trophiesCount: number;
  alreadyCoachedThisYear?: boolean;
}): InternationalWindowContext => {
  const { year, club, reputation, trophiesCount, alreadyCoachedThisYear } = params;
  const tournament = getJanuaryTournamentInfo(year);
  const tier = club.tier || 1;
  const ovr = club.baseOvr || 65;
  const medicalLevel = Math.max(1, club.medicalLevel || 1);
  const country = club.country || 'GER';

  // Realistic club call-up volume: European giants lose 5-9 starters; lower-tier clubs stay home.
  let callUpCount = 0;
  if (tier === 1) {
    if (ovr >= 88) callUpCount = 7 + (stableHash(`${club.name}:${year}`) % 3); // 7-9
    else if (ovr >= 83) callUpCount = 5 + (stableHash(`${club.name}:${year}`) % 3); // 5-7
    else if (ovr >= 78) callUpCount = 3 + (stableHash(`${club.name}:${year}`) % 2); // 3-4
    else if (ovr >= 73) callUpCount = 1 + (stableHash(`${club.name}:${year}`) % 2); // 1-2
    else callUpCount = stableHash(`${club.name}:${year}`) % 2; // 0-1
  } else if (tier === 2 && ovr >= 74) {
    callUpCount = 1 + (stableHash(`${club.name}:${year}`) % 2);
  }

  const mode: 'hangover' | 'winter_camp' = callUpCount >= 3 ? 'hangover' : 'winter_camp';

  const recoveryCost = Math.round(
    getLeagueScaledVal(tier, medicalLevel >= 3 ? 45000 : 85000, country)
  );
  const showcaseWindfall = Math.round(
    getLeagueScaledVal(tier, 140000 + callUpCount * 18000, country)
  );
  const campCost = Math.round(getLeagueScaledVal(tier, 40000, country));
  const scoutingWindfall = Math.round(getLeagueScaledVal(tier, 95000, country));

  const choices: InternationalWindowChoice[] =
    mode === 'hangover'
      ? [
          {
            id: 'controlled_recovery',
            label: 'Controlled Recovery & Rotation',
            tagline: 'Beat the February Hangover',
            description:
              medicalLevel >= 3
                ? `Your Level ${medicalLevel} Medical Center fast-tracks returning internationals with load-managed minutes and cryotherapy.`
                : 'Invest in specialist sports-science recovery so returning internationals avoid a February fitness crash.',
            ovrDelta: 0,
            moraleDelta: medicalLevel >= 3 ? 9 : 6,
            budgetDelta: -recoveryCost,
            repDelta: 0,
            secondHalfOvrMod: medicalLevel >= 3 ? 1.0 : 0.6,
            impactLabel: `+${medicalLevel >= 3 ? 9 : 6} Morale · +${medicalLevel >= 3 ? '1.0' : '0.6'} 2nd-Half Edge`,
          },
          {
            id: 'push_title_pace',
            label: 'Push Full-Throttle for Title Pace',
            tagline: 'High Risk · Immediate Tempo',
            description:
              'Keep your internationals straight in the starting rotation for February fixtures. Maximizes 2nd-half points pace, but risks squad burnout.',
            ovrDelta: medicalLevel >= 4 ? 0 : -1,
            moraleDelta: -6,
            budgetDelta: 0,
            repDelta: 1,
            secondHalfOvrMod: 1.4,
            impactLabel: `+1.4 2nd-Half Pace · ${medicalLevel >= 4 ? '0' : '-1'} OVR Fatigue · -6 Morale`,
          },
          {
            id: 'showcase_breakout_star',
            label: 'Monetize Tournament Spotlight',
            tagline: 'Commercial & Global Exposure',
            description: `Turn your ${callUpCount} internationals' ${tournament.shortName} TV appearances into sponsor bonuses and merchandising revenue while accepting a mild February dip.`,
            ovrDelta: 0,
            moraleDelta: 3,
            budgetDelta: showcaseWindfall,
            repDelta: 2,
            secondHalfOvrMod: -0.6,
            impactLabel: `+Commercial Windfall · +2 Rep · Mild Feb Hangover`,
          },
        ]
      : [
          {
            id: 'ambush_tired_giants',
            label: 'Ambush Tired Giants',
            tagline: 'Uninterrupted Fitness Advantage',
            description:
              'While top rivals lose half their roster to January internationals, run a sharp conditioning block to strike hard in February and March.',
            ovrDelta: 0,
            moraleDelta: 5,
            budgetDelta: 0,
            repDelta: 0,
            secondHalfOvrMod: 1.5,
            impactLabel: '+1.5 2nd-Half OVR Edge · +5 Morale · Free',
          },
          {
            id: 'tactical_boot_camp',
            label: 'Intensive Tactical Winter Camp',
            tagline: 'Permanent Club Cohesion Lift',
            description:
              'Host a closed-door 3-week tactical camp to sharpen set plays, defensive switches, and goalkeeper partnerships.',
            ovrDelta: 1,
            moraleDelta: 6,
            budgetDelta: -campCost,
            repDelta: 0,
            secondHalfOvrMod: 0.6,
            impactLabel: '+1 Permanent OVR · +6 Morale · +0.6 2nd-Half',
          },
          {
            id: 'tournament_scouting',
            label: 'January Tournament Scouting Hub',
            tagline: 'Commercial & Network Leverage',
            description: `Send club directors to the ${tournament.shortName} venues to build federation ties, scout undervalued markets, and close mid-season partner deals.`,
            ovrDelta: 0,
            moraleDelta: 2,
            budgetDelta: scoutingWindfall,
            repDelta: 2,
            secondHalfOvrMod: 0.2,
            impactLabel: '+Sponsor/Scouting Cash · +2 Reputation',
          },
        ];

  const ntEligible =
    !alreadyCoachedThisYear &&
    (reputation >= 78 || trophiesCount >= 2 || (tier === 1 && ovr >= 84));
  const countryCode = normalizeCountry(country);
  const countryLabel = getCountryDisplayName(countryCode);

  return {
    tournament,
    callUpCount,
    mode,
    headline:
      mode === 'hangover'
        ? `${callUpCount} Internationals Called Up — Manage the February Hangover`
        : callUpCount === 0
        ? 'Full Squad Retained — Uninterrupted January Winter Camp'
        : `Only ${callUpCount} Away — Leverage Your Fresh January Camp`,
    summary:
      mode === 'hangover'
        ? `Heavy ${tournament.shortName} duty drains returning starters entering February. Decide how your club handles recovery, title tempo, or commercial exposure.`
        : `While league heavyweights battle January tournament fatigue, your squad has three uninterrupted weeks to sharpen tactics and ambush tired rivals.`,
    choices,
    nationalTeamInvite: {
      eligible: ntEligible,
      countryCode,
      countryLabel,
      roleTitle: `${countryLabel} National Team Guest Head Coach`,
      reason: ntEligible
        ? `The ${countryLabel} Handball Federation has invited you to lead the national side during the ${tournament.shortName}.`
        : 'Reach 78+ Reputation, win 2+ career trophies, or lead an 84+ OVR top-flight club to earn National Team tournament invitations.',
    },
  };
};

export const resolveNationalTeamCampaign = (params: {
  year: number;
  country: string;
  approach: NationalTeamApproach;
  reputation: number;
  clubOvr: number;
  hasTacticalMastermind?: boolean;
}): NationalTeamCampaignResult => {
  const { year, country, approach, reputation, clubOvr, hasTacticalMastermind } = params;
  const tournament = getJanuaryTournamentInfo(year);
  const countryCode = normalizeCountry(country);
  const countryLabel = getCountryDisplayName(countryCode);

  const traditionalPowers = new Set(['DEN', 'FRA', 'GER', 'ESP', 'SWE', 'NOR', 'CRO', 'HUN', 'ISL']);
  const powerBonus = traditionalPowers.has(countryCode) ? 10 : 3;
  const repBonus = Math.min(18, Math.max(0, (reputation - 60) * 0.45));
  const ovrBonus = Math.min(10, Math.max(0, (clubOvr - 75) * 0.5));
  const skillBonus = hasTacticalMastermind ? 5 : 0;

  // Deterministic tournament variance seeded by year + country + approach so tests and runs are realistic & varied
  const seed = stableHash(`${year}:${countryCode}:${approach}:nt`);
  const variance = (seed % 34) - 10; // -10 .. +23
  const approachVariance =
    approach === 'fast_break_tempo'
      ? ((seed >> 4) % 15) - 5 // high ceiling / volatile
      : approach === 'fortress_defense'
      ? 4 + ((seed >> 4) % 7) // consistent floor
      : 2 + ((seed >> 4) % 11); // balanced tactical upside

  const score = 42 + powerBonus + repBonus + ovrBonus + skillBonus + variance + approachVariance;

  let finish: NationalTeamCampaignResult['finish'] = 'Group';
  if (score >= 92) finish = 'Gold';
  else if (score >= 82) finish = 'Silver';
  else if (score >= 73) finish = 'Bronze';
  else if (score >= 61) finish = 'QF';

  const medal = finish === 'Gold' || finish === 'Silver' || finish === 'Bronze';
  const repDelta =
    finish === 'Gold' ? 8 : finish === 'Silver' ? 5 : finish === 'Bronze' ? 4 : finish === 'QF' ? 1 : -1;
  const impactDelta =
    finish === 'Gold' ? 8 : finish === 'Silver' ? 5 : finish === 'Bronze' ? 3 : finish === 'QF' ? 1 : 0;
  const fanDelta =
    finish === 'Gold' ? 3200 : finish === 'Silver' ? 1800 : finish === 'Bronze' ? 1200 : finish === 'QF' ? 400 : 0;

  const approachLabel =
    approach === 'fast_break_tempo'
      ? 'relentless transition tempo'
      : approach === 'fortress_defense'
      ? 'suffocating 6–0 fortress defense'
      : 'bold 7-on-6 tactical precision';

  const headline =
    finish === 'Gold'
      ? `GOLD MEDAL! ${countryLabel} Conquer the ${tournament.shortName}`
      : finish === 'Silver'
      ? `SILVER MEDAL! ${countryLabel} Reach the ${tournament.shortName} Final`
      : finish === 'Bronze'
      ? `BRONZE MEDAL! ${countryLabel} Claim the Podium`
      : finish === 'QF'
      ? `Quarter-Final Finish for ${countryLabel}`
      : `Early Main-Round Exit for ${countryLabel}`;

  const summary =
    finish === 'Gold'
      ? `Using ${approachLabel}, you guided ${countryLabel} to the ${tournament.name} title. International prestige surges across Europe (+${repDelta} Rep, +${fanDelta.toLocaleString()} Club Fans).`
      : finish === 'Silver'
      ? `Your ${approachLabel} powered ${countryLabel} all the way to the gold-medal match before falling in a tense final (+${repDelta} Rep, +${fanDelta.toLocaleString()} Club Fans).`
      : finish === 'Bronze'
      ? `${countryLabel} edged the third-place playoff with ${approachLabel}, sealing a coveted January podium (+${repDelta} Rep, +${fanDelta.toLocaleString()} Club Fans).`
      : finish === 'QF'
      ? `${countryLabel} delivered a respectable knockout run with ${approachLabel} before bowing out in the quarter-finals (+${repDelta} Rep).`
      : `${countryLabel} struggled to convert key group fixtures with ${approachLabel}, returning home early (${repDelta} Rep).`;

  return {
    year,
    tournament: tournament.shortName,
    country: countryLabel,
    approach,
    finish,
    medal,
    headline,
    summary,
    repDelta,
    impactDelta,
    fanDelta,
  };
};

// ============================================================================
// #4: EUROPEAN KNOCKOUT IDENTITY (TWO-LEGGED QFs & FINAL4 WEEKEND FATIGUE)
// ============================================================================

export interface TwoLeggedTieContext {
  firstLegPlayerGoals: number;
  firstLegOpponentGoals: number;
  firstLegMargin: number; // positive = player leads entering 2nd leg
  firstLegVenue: 'Home' | 'Away';
  secondLegVenue: 'Home' | 'Away';
  competitionLabel: string;
  summaryLine: string;
  targetHint: string;
}

export const generateEuroFirstLegContext = (params: {
  playerOvr: number;
  opponentOvr: number;
  isSecondLegHome: boolean;
  year: number;
  clubId: string | number;
  opponentName: string;
  competitionLabel?: string;
}): TwoLeggedTieContext => {
  const {
    playerOvr,
    opponentOvr,
    isSecondLegHome,
    year,
    clubId,
    opponentName,
    competitionLabel = 'European Quarter-Final',
  } = params;

  const seed = stableHash(`${year}:${clubId}:${opponentName}:leg1`);
  const firstLegVenue: 'Home' | 'Away' = isSecondLegHome ? 'Away' : 'Home';
  const secondLegVenue: 'Home' | 'Away' = isSecondLegHome ? 'Home' : 'Away';

  // Realistic 1st-leg scoreline kept tight (-5 to +5 margin) so the 2nd leg always feels dramatic & live
  const ovrEdge = (playerOvr - opponentOvr) * 0.22;
  const venueEdge = firstLegVenue === 'Home' ? 1.2 : -1.2;
  const noise = ((seed % 9) - 4) * 0.85; // -3.4 .. +3.4
  const rawMargin = Math.round(ovrEdge + venueEdge + noise);
  const firstLegMargin = Math.max(-5, Math.min(5, rawMargin));

  const baseGoals = 27 + (seed % 5); // 27..31
  const firstLegPlayerGoals = Math.max(
    22,
    Math.min(36, baseGoals + Math.ceil(firstLegMargin / 2))
  );
  const firstLegOpponentGoals = Math.max(22, firstLegPlayerGoals - firstLegMargin);
  const exactMargin = firstLegPlayerGoals - firstLegOpponentGoals;

  let summaryLine: string;
  let targetHint: string;
  if (exactMargin > 0) {
    summaryLine = `1st Leg (${firstLegVenue}): Leading ${firstLegPlayerGoals}–${firstLegOpponentGoals} (+${exactMargin} agg)`;
    targetHint = `Protect your +${exactMargin} aggregate cushion in the decisive 2nd Leg (${secondLegVenue}).`;
  } else if (exactMargin < 0) {
    const deficit = Math.abs(exactMargin);
    summaryLine = `1st Leg (${firstLegVenue}): Trailing ${firstLegPlayerGoals}–${firstLegOpponentGoals} (${exactMargin} agg)`;
    targetHint = `Overturn a ${deficit}-goal deficit in the decisive 2nd Leg (${secondLegVenue}) to reach the Final4!`;
  } else {
    summaryLine = `1st Leg (${firstLegVenue}): Level at ${firstLegPlayerGoals}–${firstLegOpponentGoals} (0 agg)`;
    targetHint = `All square entering the decisive 2nd Leg (${secondLegVenue}) — winner books a Final4 ticket.`;
  }

  return {
    firstLegPlayerGoals,
    firstLegOpponentGoals,
    firstLegMargin: exactMargin,
    firstLegVenue,
    secondLegVenue,
    competitionLabel,
    summaryLine,
    targetHint,
  };
};

export interface AggregateResolution {
  playerAggregate: number;
  opponentAggregate: number;
  aggregateMargin: number;
  winner: 'player' | 'opponent' | 'tied';
}

export const resolveTwoLeggedAggregate = (params: {
  firstLegPlayerGoals: number;
  firstLegOpponentGoals: number;
  secondLegPlayerGoals: number;
  secondLegOpponentGoals: number;
}): AggregateResolution => {
  const playerAggregate = params.firstLegPlayerGoals + params.secondLegPlayerGoals;
  const opponentAggregate = params.firstLegOpponentGoals + params.secondLegOpponentGoals;
  const aggregateMargin = playerAggregate - opponentAggregate;
  return {
    playerAggregate,
    opponentAggregate,
    aggregateMargin,
    winner: aggregateMargin > 0 ? 'player' : aggregateMargin < 0 ? 'opponent' : 'tied',
  };
};

export interface Final4FatigueReport {
  venueName: string;
  weekendTitle: string;
  saturdayIntensity: 'controlled' | 'battle' | 'exhausting';
  rawOvrPenalty: number;
  medicalMitigation: number;
  netOvrPenalty: number; // negative or 0, fed into Sunday's Final match odds
  fatigueLabel: string;
  headline: string;
  detail: string;
}

export const computeFinal4SundayFatigue = (params: {
  sfArchetype?: string;
  sfMargin?: number;
  medicalLevel?: number;
  competition?: 'CL' | 'EL';
}): Final4FatigueReport => {
  const {
    sfArchetype = 'tactical_grind',
    sfMargin = 2,
    medicalLevel = 1,
    competition = 'CL',
  } = params;

  const safeMed = Math.max(1, Math.min(5, Math.round(medicalLevel || 1)));
  const absMargin = Math.abs(sfMargin);

  let saturdayIntensity: Final4FatigueReport['saturdayIntensity'] = 'battle';
  let rawOvrPenalty = -2.0;

  if (
    absMargin <= 1 ||
    sfArchetype === 'last_second_thriller' ||
    sfArchetype === 'comeback_miracle'
  ) {
    saturdayIntensity = 'exhausting';
    rawOvrPenalty = -3.0;
  } else if (absMargin >= 4 || sfArchetype === 'dominant_victory') {
    saturdayIntensity = 'controlled';
    rawOvrPenalty = -1.0;
  }

  // Medical Center levels 2-5 directly recover overnight legs between Saturday SF and Sunday Final
  const medicalMitigation = Number(
    Math.min(Math.abs(rawOvrPenalty), (safeMed - 1) * 0.65).toFixed(1)
  );
  const netOvrPenalty = Number(Math.min(0, rawOvrPenalty + medicalMitigation).toFixed(1));

  const venueName =
    competition === 'CL' ? 'LANXESS Arena, Cologne' : 'Barclays Arena, Hamburg';
  const weekendTitle =
    competition === 'CL' ? 'EHF FINAL4 Weekend — Day 2 (Sunday Final)' : 'EHF Finals Weekend — Day 2 (Sunday Final)';

  const fatigueLabel =
    netOvrPenalty >= -0.4
      ? 'Fresh Legs'
      : netOvrPenalty >= -1.4
      ? 'Manageable Fatigue'
      : 'Heavy Legs';

  const intensityDesc =
    saturdayIntensity === 'exhausting'
      ? "Saturday's draining thriller pushed starters to the brink"
      : saturdayIntensity === 'controlled'
      ? "Saturday's controlled Semi-Final win let you rotate late"
      : "Saturday's physical Semi-Final left tired legs after 24 hours";

  return {
    venueName,
    weekendTitle,
    saturdayIntensity,
    rawOvrPenalty,
    medicalMitigation,
    netOvrPenalty,
    fatigueLabel,
    headline: `2 Matches in 24 Hours · ${fatigueLabel} (${netOvrPenalty === 0 ? '0.0' : netOvrPenalty.toFixed(1)} OVR)`,
    detail:
      medicalMitigation > 0
        ? `${intensityDesc} (${rawOvrPenalty.toFixed(1)} OVR), partially recovered by your Level ${safeMed} Medical Center (+${medicalMitigation.toFixed(1)} OVR).`
        : `${intensityDesc} (${rawOvrPenalty.toFixed(1)} OVR). Upgrade your Medical Center to improve Final4 overnight recovery.`,
  };
};

// ============================================================================
// #5: DERBY HEAT, ALUMNI REUNIONS & PRE-AGREED NEXT-SEASON TRANSFERS
// ============================================================================

export interface DerbyInfo {
  isDerby: boolean;
  derbyName: string;
  heatLevel: 'iconic' | 'high';
  subtitle: string;
  atmosphereBoost: number;
}

interface CuratedDerbyRule {
  name: string;
  subtitle: string;
  pair: [string[], string[]];
}

const CURATED_DERBIES: CuratedDerbyRule[] = [
  {
    name: 'Nordderby',
    subtitle: 'Schleswig-Holstein supremacy — the fiercest clash in German handball',
    pair: [['kiel'], ['flensburg']],
  },
  {
    name: 'Ost-Klassiker',
    subtitle: 'Eastern German heavyweights collide in a sold-out cauldron',
    pair: [['magdeburg'], ['berlin', 'füchse', 'fuchse']],
  },
  {
    name: 'Bundesliga Klassiker',
    subtitle: 'Historic German title rivals battling for domestic dominance',
    pair: [['kiel'], ['magdeburg', 'rhein-neckar', 'löwen', 'lowen']],
  },
  {
    name: 'O Clássico do Andebol',
    subtitle: 'Portuguese big-three pride on the line — fierce arena atmosphere',
    pair: [['sporting'], ['porto', 'benfica']],
  },
  {
    name: 'O Clássico do Andebol',
    subtitle: 'Porto vs Benfica — relentless Portuguese derby intensity',
    pair: [['porto'], ['benfica']],
  },
  {
    name: 'Derbi Català',
    subtitle: 'Catalan handball pride — Barça vs Granollers intensity',
    pair: [['barç', 'barcelon'], ['granollers']],
  },
  {
    name: 'Święta Wojna (The Holy War)',
    subtitle: 'Kielce vs Wisła Płock — Poland’s most electric handball rivalry',
    pair: [['kielce'], ['plock', 'płock', 'wisla', 'wisła']],
  },
  {
    name: 'Magyar Klasszikus',
    subtitle: 'Veszprém vs Pick Szeged — Hungarian championship fire',
    pair: [['veszpr'], ['szeged']],
  },
  {
    name: 'Danish Championship Derby',
    subtitle: 'Aalborg vs GOG — Nordic speed and Danish title supremacy',
    pair: [['aalborg'], ['gog']],
  },
  {
    name: 'Le Choc Français',
    subtitle: 'French Starligue titans fighting for domestic bragging rights',
    pair: [['paris', 'psg'], ['nantes', 'montpellier']],
  },
  {
    name: 'Le Choc du Sud',
    subtitle: 'Montpellier vs Nantes — French tactical rivalry',
    pair: [['montpellier'], ['nantes']],
  },
  {
    name: 'Croatian Eternal Derby',
    subtitle: 'Zagreb vs Nexe — Balkan intensity on every 6-meter duel',
    pair: [['zagreb'], ['nexe']],
  },
  {
    name: 'Norwegian Rivalry',
    subtitle: 'Elverum vs Kolstad — battle for Norwegian handball supremacy',
    pair: [['elverum'], ['kolstad']],
  },
  {
    name: 'Skåne Derby',
    subtitle: 'Swedish handball passion at maximum volume',
    pair: [['kristianstad'], ['ystad']],
  },
];

const matchesAnyKeyword = (name: string, keywords: string[]): boolean => {
  const lower = (name || '').toLowerCase();
  return keywords.some((kw) => lower.includes(kw));
};

export const resolveDerbyInfo = (params: {
  clubName: string;
  opponentName: string;
  rivalClubName?: string;
}): DerbyInfo | null => {
  const { clubName, opponentName, rivalClubName } = params;
  if (!clubName || !opponentName) return null;
  const a = clubName.trim().toLowerCase();
  const b = opponentName.trim().toLowerCase();
  if (a === b) return null;

  for (const rule of CURATED_DERBIES) {
    const [left, right] = rule.pair;
    const forward = matchesAnyKeyword(a, left) && matchesAnyKeyword(b, right);
    const reverse = matchesAnyKeyword(a, right) && matchesAnyKeyword(b, left);
    if (forward || reverse) {
      return {
        isDerby: true,
        derbyName: rule.name,
        heatLevel: 'iconic',
        subtitle: rule.subtitle,
        atmosphereBoost: 1.4,
      };
    }
  }

  if (
    rivalClubName &&
    rivalClubName.trim().length > 0 &&
    b === rivalClubName.trim().toLowerCase()
  ) {
    return {
      isDerby: true,
      derbyName: 'Club Rivalry Derby',
      heatLevel: 'high',
      subtitle: `Fierce league rivalry against ${opponentName} — fans demand bragging rights`,
      atmosphereBoost: 1.2,
    };
  }

  return null;
};

export interface AlumniReunionStory {
  record: YouthDepartureRecord;
  headline: string;
  subline: string;
  commentaryLine: string;
}

export const findAlumniReunion = (
  departureLog: YouthDepartureRecord[] | undefined,
  opponentName: string
): AlumniReunionStory | null => {
  if (!Array.isArray(departureLog) || departureLog.length === 0 || !opponentName) {
    return null;
  }
  const oppLower = opponentName.trim().toLowerCase();
  const match = departureLog.find((rec) => {
    if (!rec || rec.reason === 'promoted') return false;
    const dest = (rec?.destinationClub || '').trim().toLowerCase();
    return dest.length > 0 && (dest === oppLower || dest.includes(oppLower) || oppLower.includes(dest));
  });
  if (!match) return null;

  const reasonVerb =
    match.reason === 'poached' || match.reason === 'bid_accepted'
      ? 'poached from your academy'
      : match.reason === 'walked_impatient' || match.reason === 'aged_out'
      ? 'departed your academy'
      : 'sold from your academy';

  return {
    record: match,
    headline: `The One Who Got Away: ${match.prospectName} (${match.position})`,
    subline: `Former academy graduate (${match.season}) ${reasonVerb} by ${match.destinationClub} — now lining up against you.`,
    commentaryLine: `Former academy product ${match.prospectName} fires a fierce reminder against his old club — the home crowd erupts!`,
  };
};

export interface HomecomingAlumniOffer {
  record: YouthDepartureRecord;
  cost: number;
  normalCost: number;
  discountPct: number;
  ovrGain: number;
  moraleBoost: number;
  fanBoost: number;
  pitch: string;
}

export const getEligibleHomecomingAlumni = (params: {
  departureLog: YouthDepartureRecord[] | undefined;
  currentYear: number;
  claimedIds: string[] | undefined;
  baseKeyCost: number;
}): HomecomingAlumniOffer[] => {
  const { departureLog, currentYear, claimedIds = [], baseKeyCost } = params;
  if (!Array.isArray(departureLog) || departureLog.length === 0) return [];
  const claimedSet = new Set(claimedIds);

  return departureLog
    .filter((rec) => {
      if (!rec || rec.reason === 'promoted' || claimedSet.has(rec.id)) return false;
      const seasonsAway = currentYear - (rec.season || currentYear);
      return seasonsAway >= 2 || (seasonsAway >= 1 && (rec.boost || 1) >= 3);
    })
    .slice(0, 2)
    .map((rec) => {
      const ovrGain = Math.min(3, Math.max(2, Math.round(rec.boost || 2)));
      const discountPct = 25;
      const normalCost = Math.max(50000, Math.round(baseKeyCost));
      const cost = Math.round(normalCost * (1 - discountPct / 100));
      return {
        record: rec,
        cost,
        normalCost,
        discountPct,
        ovrGain,
        moraleBoost: 10,
        fanBoost: 1200,
        pitch: `Developed at ${rec.destinationClub} since ${rec.season}. Eager to return home at a 25% loyalty discount.`,
      };
    });
};

export interface PreAgreedSigningOffer {
  id: string;
  arrivalYear: number;
  label: string;
  profileTag: string;
  normalCost: number;
  discountedCost: number;
  discountPct: number;
  ovrGain: number;
  description: string;
}

const PRE_AGREED_PROFILES = [
  { label: 'Nordic Backcourt Star', profileTag: 'Left / Right Back · Prime Peak' },
  { label: 'Balkan Center Playmaker', profileTag: 'Center Back · Tempo Architect' },
  { label: 'Iberian Line Pivot', profileTag: 'Pivot · 6m Physical Anchor' },
  { label: 'International Shot-Stopper', profileTag: 'Goalkeeper · Big-Game Wall' },
  { label: 'Explosive Fast-Break Winger', profileTag: 'Wing · Counter-Attack Finisher' },
];

export const computePreAgreedSigningOffer = (params: {
  baseKeyCost: number;
  clubOvr: number;
  clubId: string | number;
  currentYear: number;
}): PreAgreedSigningOffer => {
  const { baseKeyCost, clubOvr, clubId, currentYear } = params;
  const arrivalYear = currentYear + 1;
  const seed = stableHash(`${clubId}:${arrivalYear}:preagreed`);
  const profile = PRE_AGREED_PROFILES[seed % PRE_AGREED_PROFILES.length];
  const discountPct = 22;
  const normalCost = Math.max(60000, Math.round(baseKeyCost));
  const discountedCost = Math.round(normalCost * (1 - discountPct / 100));
  const ovrGain = clubOvr >= 88 ? 2 : clubOvr >= 76 ? 3 : 3;

  return {
    id: `preagreed-${clubId}-${arrivalYear}`,
    arrivalYear,
    label: profile.label,
    profileTag: profile.profileTag,
    normalCost,
    discountedCost,
    discountPct,
    ovrGain,
    description: `Lock in next summer's marquee transfer 12 months early — real handball style. Pay a 22% discounted fee now with zero wage hit this season; arrives automatically for ${arrivalYear}.`,
  };
};

// ============================================================================
// #6: TANGIBLE TACTICAL MATCHUPS (OPPONENT PLAYSTYLE & ROCK-PAPER-SCISSORS)
// ============================================================================

export type HandballPlaystyleId =
  | 'backcourt_bombers'
  | 'fortress_60'
  | 'fastbreak_wingers'
  | 'tactical_7v6'
  | 'pivot_power';

export type KeyMatchDirectiveId = 'Balanced' | 'FastBreak' | 'Powerplay7v6' | 'Defense60';

export interface HandballPlaystyleProfile {
  id: HandballPlaystyleId;
  name: string;
  shortName: string;
  description: string;
  bestCounter: KeyMatchDirectiveId;
  bestCounterLabel: string;
  weakAgainstDirective: KeyMatchDirectiveId;
  scoutingHint: string;
}

export const HANDBALL_PLAYSTYLES: Record<HandballPlaystyleId, HandballPlaystyleProfile> = {
  backcourt_bombers: {
    id: 'backcourt_bombers',
    name: '9m Backcourt Bombers',
    shortName: '9m Bombers',
    description: 'Heavy-armed backcourt shooters punishing passive defensive blocks from 9–10 meters.',
    bestCounter: 'FastBreak',
    bestCounterLabel: 'Blitz Fast-Break',
    weakAgainstDirective: 'Defense60',
    scoutingHint: 'Push Fast-Break tempo before their heavy backcourt sets; avoid passive 6–0.',
  },
  fortress_60: {
    id: 'fortress_60',
    name: '6–0 Brick-Wall Defense',
    shortName: '6–0 Fortress',
    description: 'Physical, compact 6–0 wall built to suffocate standard 6-on-6 half-court attacks.',
    bestCounter: 'Powerplay7v6',
    bestCounterLabel: '7-on-6 Powerplay',
    weakAgainstDirective: 'Balanced',
    scoutingHint: 'Stretch their flat wall with 7-on-6 Powerplay; standard Balanced pace stalls.',
  },
  fastbreak_wingers: {
    id: 'fastbreak_wingers',
    name: 'Lightning Fast-Break Wingers',
    shortName: 'Fast-Break Wing',
    description: 'Relentless transition side that turns every missed shot or empty net into instant goals.',
    bestCounter: 'Defense60',
    bestCounterLabel: '6–0 Fortress Wall',
    weakAgainstDirective: 'Powerplay7v6',
    scoutingHint: 'Lock in disciplined 6–0 Fortress retreat; never gift empty nets with 7-on-6.',
  },
  tactical_7v6: {
    id: 'tactical_7v6',
    name: '7-on-6 Tactical Grinders',
    shortName: '7v6 Grinders',
    description: 'Methodical extra-attacker system pulling keepers off to overload the 6m line.',
    bestCounter: 'FastBreak',
    bestCounterLabel: 'Blitz Fast-Break',
    weakAgainstDirective: 'Defense60',
    scoutingHint: 'Punish empty-net substitutions with Blitz Fast-Break; passive 6–0 gets picked apart.',
  },
  pivot_power: {
    id: 'pivot_power',
    name: 'Pivot & Line Dominance',
    shortName: 'Pivot Dominance',
    description: 'Two-way screening plays feeding physical line players in the heart of the 6m arc.',
    bestCounter: 'Balanced',
    bestCounterLabel: 'Balanced Control',
    weakAgainstDirective: 'FastBreak',
    scoutingHint: 'Use Balanced Control rotations to seal the line; chaotic Fast-Break opens 6m seams.',
  },
};

const PLAYSTYLE_ORDER: HandballPlaystyleId[] = [
  'backcourt_bombers',
  'fortress_60',
  'fastbreak_wingers',
  'tactical_7v6',
  'pivot_power',
];

const CURATED_CLUB_STYLES: Array<{ keyword: string; style: HandballPlaystyleId }> = [
  { keyword: 'kiel', style: 'backcourt_bombers' },
  { keyword: 'flensburg', style: 'fortress_60' },
  { keyword: 'magdeburg', style: 'tactical_7v6' },
  { keyword: 'füchse', style: 'fastbreak_wingers' },
  { keyword: 'fuchse', style: 'fastbreak_wingers' },
  { keyword: 'barç', style: 'fastbreak_wingers' },
  { keyword: 'barcelona', style: 'fastbreak_wingers' },
  { keyword: 'paris', style: 'backcourt_bombers' },
  { keyword: 'psg', style: 'backcourt_bombers' },
  { keyword: 'veszpr', style: 'pivot_power' },
  { keyword: 'szeged', style: 'fortress_60' },
  { keyword: 'aalborg', style: 'fastbreak_wingers' },
  { keyword: 'gog', style: 'fastbreak_wingers' },
  { keyword: 'kielce', style: 'tactical_7v6' },
  { keyword: 'plock', style: 'fortress_60' },
  { keyword: 'płock', style: 'fortress_60' },
  { keyword: 'sporting', style: 'backcourt_bombers' },
  { keyword: 'porto', style: 'tactical_7v6' },
  { keyword: 'benfica', style: 'pivot_power' },
  { keyword: 'nantes', style: 'pivot_power' },
  { keyword: 'montpellier', style: 'fortress_60' },
  { keyword: 'zagreb', style: 'fortress_60' },
];

export const getClubPlaystyle = (
  clubName: string,
  country?: string
): HandballPlaystyleProfile => {
  const lower = (clubName || '').trim().toLowerCase();
  for (const preset of CURATED_CLUB_STYLES) {
    if (lower.includes(preset.keyword)) {
      return HANDBALL_PLAYSTYLES[preset.style];
    }
  }
  const idx = stableHash(`${lower}:${normalizeCountry(country || 'GER')}`) % PLAYSTYLE_ORDER.length;
  return HANDBALL_PLAYSTYLES[PLAYSTYLE_ORDER[idx]];
};

export interface TacticalMatchupEvaluation {
  verdict: 'counter' | 'mismatch' | 'neutral';
  winProbBonus: number; // e.g. +0.035 for counter, -0.02 for mismatch, 0 neutral
  label: string;
}

export const evaluateTacticalMatchup = (
  directive: KeyMatchDirectiveId,
  opponentStyle: HandballPlaystyleProfile | HandballPlaystyleId | undefined,
  hasTacticalMastermind = false
): TacticalMatchupEvaluation => {
  if (!opponentStyle) {
    return { verdict: 'neutral', winProbBonus: 0, label: 'Neutral' };
  }
  const profile =
    typeof opponentStyle === 'string' ? HANDBALL_PLAYSTYLES[opponentStyle] : opponentStyle;
  if (!profile) {
    return { verdict: 'neutral', winProbBonus: 0, label: 'Neutral' };
  }

  if (directive === profile.bestCounter) {
    const bonus = hasTacticalMastermind ? 0.045 : 0.035;
    return {
      verdict: 'counter',
      winProbBonus: bonus,
      label: hasTacticalMastermind ? 'Mastermind Counter' : 'Tactical Counter',
    };
  }
  if (directive === profile.weakAgainstDirective) {
    return {
      verdict: 'mismatch',
      winProbBonus: -0.022,
      label: 'Style Mismatch',
    };
  }
  return {
    verdict: 'neutral',
    winProbBonus: 0,
    label: 'Even Matchup',
  };
};
