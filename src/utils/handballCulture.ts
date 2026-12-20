import type {
  AnnouncerStyleId,
  Club,
  DrumSectionModeId,
  GoalSongStyleId,
  HandballSpecializationKey,
  HandballSpecializations,
  KlatschpappenModeId,
  MatchdayRitualsConfig,
  RetiredJerseyLegend,
} from '../types';
import { getCountryMult } from '../data/gameConstants';

export const DEFAULT_MATCHDAY_RITUALS: MatchdayRitualsConfig = {
  announcerStyle: 'cauldron_roar',
  goalSongStyle: 'brass_horn',
  klatschpappenMode: 'sponsored',
  drumSection: 'brass_drums',
};

export const DEFAULT_HANDBALL_LABS: HandballSpecializations = {
  goalkeeperLab: 0,
  resinFreeHall: 0,
  shoulderPhysio: 0,
};

export interface RitualOptionMeta<T extends string> {
  id: T;
  label: string;
  shortLabel: string;
  detail: string;
}

export const ANNOUNCER_STYLES: RitualOptionMeta<AnnouncerStyleId>[] = [
  {
    id: 'cauldron_roar',
    label: 'Hallensprecher Call-Out',
    shortLabel: 'Call-Out',
    detail: 'First name on mic, 10,000 roar the surname (+0.4 Home OVR)',
  },
  {
    id: 'classic_host',
    label: 'Classic Club Host',
    shortLabel: 'Classic',
    detail: 'Balanced heritage announcements & family matchday polish (+0.2 OVR)',
  },
  {
    id: 'nordic_calm',
    label: 'Nordic Sportshalle',
    shortLabel: 'Nordic',
    detail: 'Clean, focused presentation favoring tactical rhythm (+0.25 Composure)',
  },
];

export const GOAL_SONG_STYLES: RitualOptionMeta<GoalSongStyleId>[] = [
  {
    id: 'brass_horn',
    label: 'Arena Brass Horn',
    shortLabel: 'Brass Horn',
    detail: 'Deep German HBL brass blast & instant crowd roar',
  },
  {
    id: 'euro_anthem',
    label: 'Euro Anthem Hook',
    shortLabel: 'Euro Hook',
    detail: 'Upbeat Champions League synth-brass hook for sing-along stands',
  },
  {
    id: 'rock_riff',
    label: 'Cauldron Guitar Riff',
    shortLabel: 'Rock Riff',
    detail: 'Driving arena rock stab that spikes decibels after fast breaks',
  },
  {
    id: 'nordic_chant',
    label: 'Thunder Clap Chant',
    shortLabel: 'Thunder Clap',
    detail: 'Rhythmic Viking-style bass stomp & synchronized clapper swell',
  },
];

export const KLATSCHPAPPEN_MODES: RitualOptionMeta<KlatschpappenModeId>[] = [
  {
    id: 'sponsored',
    label: 'Sponsor Klatschpappen',
    shortLabel: 'Sponsored',
    detail: 'Folding clappers on every seat — earns sponsor cash & +6% noise',
  },
  {
    id: 'club_colors',
    label: 'Club-Crest Clappers',
    shortLabel: 'Club Crest',
    detail: 'Pure club-colored clapper choreo (+0.3 Home OVR, +10% atmosphere)',
  },
  {
    id: 'none',
    label: 'Bare Hands & Voices',
    shortLabel: 'Purist',
    detail: 'Traditional organic chanting with zero paper clappers',
  },
];

export const DRUM_SECTION_MODES: RitualOptionMeta<DrumSectionModeId>[] = [
  {
    id: 'brass_drums',
    label: 'Fanfare & Bass Drums',
    shortLabel: 'Brass & Drums',
    detail: 'Pulsing defense rhythm behind the goal (+0.3 Home OVR)',
  },
  {
    id: 'ultras_drums',
    label: 'Ultras Capo & Snare',
    shortLabel: 'Ultras Capo',
    detail: 'Relentless 60-minute percussion wall (+0.45 Home OVR, high intensity)',
  },
  {
    id: 'none',
    label: 'Acoustic Hall',
    shortLabel: 'No Drums',
    detail: 'Squeaking sneakers & referee whistles cut cleanly through the hall',
  },
];

export function resolveMatchdayRituals(
  rituals?: Partial<MatchdayRitualsConfig> | null
): MatchdayRitualsConfig {
  return {
    announcerStyle: rituals?.announcerStyle ?? DEFAULT_MATCHDAY_RITUALS.announcerStyle,
    goalSongStyle: rituals?.goalSongStyle ?? DEFAULT_MATCHDAY_RITUALS.goalSongStyle,
    klatschpappenMode: rituals?.klatschpappenMode ?? DEFAULT_MATCHDAY_RITUALS.klatschpappenMode,
    drumSection: rituals?.drumSection ?? DEFAULT_MATCHDAY_RITUALS.drumSection,
  };
}

export interface MatchdayRitualsImpact {
  ovrBonus: number;
  crowdNoiseBoostPct: number;
  annualKlatschRevenue: number;
  clapperIntensity: number; // 0..1.35 passed into 3D clapper animation
  drumPulseIntensity: number; // 0..1
  summaryTag: string;
}

export function evaluateMatchdayRituals(
  ritualsInput: Partial<MatchdayRitualsConfig> | null | undefined,
  capacity: number,
  tier: number,
  country = 'GER'
): MatchdayRitualsImpact {
  const r = resolveMatchdayRituals(ritualsInput);
  let ovrBonus = 0;
  let crowdNoiseBoostPct = 0;
  let clapperIntensity = 0.8;
  let drumPulseIntensity = 0;

  if (r.announcerStyle === 'cauldron_roar') {
    ovrBonus += 0.35;
    crowdNoiseBoostPct += 8;
  } else if (r.announcerStyle === 'classic_host') {
    ovrBonus += 0.2;
    crowdNoiseBoostPct += 4;
  } else {
    ovrBonus += 0.25;
    crowdNoiseBoostPct += 2;
  }

  if (r.klatschpappenMode === 'sponsored') {
    ovrBonus += 0.15;
    crowdNoiseBoostPct += 6;
    clapperIntensity = 1.05;
  } else if (r.klatschpappenMode === 'club_colors') {
    ovrBonus += 0.3;
    crowdNoiseBoostPct += 10;
    clapperIntensity = 1.3;
  } else {
    clapperIntensity = 0;
  }

  if (r.drumSection === 'brass_drums') {
    ovrBonus += 0.25;
    crowdNoiseBoostPct += 7;
    drumPulseIntensity = 0.75;
  } else if (r.drumSection === 'ultras_drums') {
    ovrBonus += 0.4;
    crowdNoiseBoostPct += 12;
    drumPulseIntensity = 1.0;
  }

  const tierFactor = tier <= 1 ? 1.0 : tier === 2 ? 0.52 : 0.22;
  const cMult = getCountryMult(country);
  const safeCap = Math.max(800, capacity || 3000);
  const annualKlatschRevenue =
    r.klatschpappenMode === 'sponsored'
      ? Math.round(safeCap * 14 * tierFactor * cMult / 1000) * 1000
      : 0;

  const summaryTag =
    crowdNoiseBoostPct >= 24
      ? 'Deafening Cauldron'
      : crowdNoiseBoostPct >= 14
        ? 'Electric Home Hall'
        : 'Purist Handball Hall';

  return {
    ovrBonus: Math.round(ovrBonus * 100) / 100,
    crowdNoiseBoostPct,
    annualKlatschRevenue,
    clapperIntensity,
    drumPulseIntensity,
    summaryTag,
  };
}

// ---------------------------------------------------------------------------
// #6 Retired Club Legend Jerseys (Hung in 3D Arena Rafters)
// ---------------------------------------------------------------------------

const CLUB_FAMOUS_LEGENDS: Record<string, RetiredJerseyLegend[]> = {
  'thw kiel': [
    { id: 'thw-1', number: 1, name: 'OMEYER', role: 'GK', era: '2006–2013', accolade: '3× EHF CL Legend' },
    { id: 'thw-2', number: 2, name: 'WISLANDER', role: 'LP', era: '1990–2002', accolade: 'Player of the Century' },
  ],
  'rhein-neckar löwen': [
    { id: 'rnl-2', number: 2, name: 'SCHMID', role: 'CB', era: '2010–2022', accolade: '5× HBL MVP · #2' },
    { id: 'rnl-3', number: 3, name: 'GENSHEIMER', role: 'LW', era: '2003–2024', accolade: 'Club All-Time Scorer' },
  ],
  'sg flensburg-handewitt': [
    { id: 'sgf-9', number: 9, name: 'CHRISTIANSEN', role: 'LW', era: '1996–2012', accolade: 'Campushalle Icon' },
    { id: 'sgf-10', number: 10, name: 'MOGENSEN', role: 'CB', era: '2007–2018', accolade: '2014 CL Champion' },
  ],
  'sc magdeburg': [
    { id: 'scm-7', number: 7, name: 'KRETZSCHMAR', role: 'LW', era: '1996–2007', accolade: 'GETEC Icon' },
    { id: 'scm-12', number: 12, name: 'FRITZ', role: 'GK', era: '1996–2001', accolade: 'World Handball GK' },
  ],
  'füchse berlin': [
    { id: 'fuc-7', number: 7, name: 'LINDBERG', role: 'RW', era: '2016–2024', accolade: 'HBL Record Scorer' },
  ],
  'barça': [
    { id: 'fcb-16', number: 16, name: 'BARRUFET', role: 'GK', era: '1988–2010', accolade: '7× European Champion' },
    { id: 'fcb-8', number: 8, name: 'TOMÁS', role: 'RW', era: '2002–2020', accolade: 'Palau Captain' },
  ],
  'paris saint-germain': [
    { id: 'psg-44', number: 44, name: 'KARABATIĆ', role: 'CB', era: '2015–2024', accolade: '3× World Player' },
    { id: 'psg-24', number: 24, name: 'HANSEN', role: 'LB', era: '2012–2022', accolade: 'Backcourt Maestro' },
  ],
  'veszprém hc': [
    { id: 'ves-19', number: 19, name: 'NAGY', role: 'RB', era: '2012–2019', accolade: 'Veszprém Colossus' },
  ],
  'aalborg håndbold': [
    { id: 'aal-24', number: 24, name: 'HANSEN', role: 'LB', era: '2022–2024', accolade: 'Danish Icon' },
  ],
  'kielce': [
    { id: 'kie-18', number: 18, name: 'BIELECKI', role: 'LB', era: '2012–2018', accolade: '2016 CL Rocket' },
  ],
};

const HERITAGE_SURNAMES_BY_COUNTRY: Record<string, string[]> = {
  GER: ['BRAND', 'ZERBE', 'BAUR', 'STEPHAN', 'HENS', 'KLEIN', 'LICHTLEIN', 'WUNDERLICH'],
  DEN: ['LANDIN', 'CHRISTIANSEN', 'KNUDSEN', 'JØRGENSEN', 'SVAN', 'TOFT', 'MØLLER'],
  FRA: ['RICHARDSON', 'FERNANDEZ', 'DINART', 'ABALO', 'GUIGOU', 'NARCISSE', 'SORHAINDO'],
  ESP: ['ENTRERRÍOS', 'DUJSHEBAEV', 'STERBIK', 'AGUINAGALDE', 'CAÑELLAS', 'GARABAYA'],
  SWE: ['LÖVGREN', 'OLSSON', 'SVENSSON', 'ANDERSSON', 'EKBERG', 'KÄLLMAN'],
  NOR: ['SAGOSEN', 'MYRHOL', 'BERGERUD', 'BJØRNSEN', 'TØNNESEN', 'JØNDAL'],
  HUN: ['NAGY', 'PÉREZ', 'CSÁSZÁR', 'FAZEKAS', 'LÉKAI', 'BÁNHIDI'],
  POL: ['SZMAL', 'TKACZYK', 'JURECKI', 'LIJEWSKI', 'BIELECKI', 'JURASIK'],
  CRO: ['BALIĆ', 'DUVNJAK', 'METLIČIĆ', 'DŽOMBA', 'VORI', 'ALILOVIĆ'],
};

const LEGEND_ROLES: RetiredJerseyLegend['role'][] = ['GK', 'CB', 'LB', 'LW', 'LP', 'RB', 'RW'];
const LEGEND_NUMBERS = [1, 4, 7, 9, 10, 11, 13, 14, 17, 19, 21, 24];

function hashStr(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  }
  return h >>> 0;
}

/**
 * Resolves a club's retired legend jerseys hung in the 3D arena rafters.
 * Iconic clubs receive authentic historical icons; any club can also retire new legends over a dynasty.
 */
export function resolveClubRetiredLegends(
  clubName: string,
  country = 'GER',
  customLegends?: RetiredJerseyLegend[] | null
): RetiredJerseyLegend[] {
  const saved = Array.isArray(customLegends) && customLegends.length > 0 ? customLegends : null;
  if (saved) return saved.slice(0, 4);

  const normalized = (clubName || '').trim().toLowerCase();
  for (const [key, list] of Object.entries(CLUB_FAMOUS_LEGENDS)) {
    if (normalized.includes(key) || key.includes(normalized)) {
      return list;
    }
  }

  // Deterministic authentic heritage legend for every other club so rafters immediately tell a story
  const seed = hashStr(`${normalized}-${country}`);
  const pool = HERITAGE_SURNAMES_BY_COUNTRY[country] || HERITAGE_SURNAMES_BY_COUNTRY.GER;
  const surname = pool[seed % pool.length];
  const number = LEGEND_NUMBERS[(seed >>> 4) % LEGEND_NUMBERS.length];
  const role = LEGEND_ROLES[(seed >>> 8) % LEGEND_ROLES.length];
  return [
    {
      id: `heritage-${seed}`,
      number,
      name: surname,
      role,
      era: '1998–2011',
      accolade: 'Club Hall of Fame',
    },
  ];
}

export function createNextRetiredLegend(
  clubName: string,
  country: string,
  year: number,
  existing: RetiredJerseyLegend[]
): RetiredJerseyLegend {
  const usedNums = new Set(existing.map((l) => l.number));
  const usedNames = new Set(existing.map((l) => l.name.toUpperCase()));
  const pool = HERITAGE_SURNAMES_BY_COUNTRY[country] || HERITAGE_SURNAMES_BY_COUNTRY.GER;
  const seed = hashStr(`${clubName}-${year}-${existing.length}`);
  let name = pool[seed % pool.length];
  for (let i = 0; i < pool.length; i++) {
    const candidate = pool[(seed + i) % pool.length];
    if (!usedNames.has(candidate)) {
      name = candidate;
      break;
    }
  }
  let number = LEGEND_NUMBERS[(seed >>> 3) % LEGEND_NUMBERS.length];
  for (let i = 0; i < LEGEND_NUMBERS.length; i++) {
    const candidate = LEGEND_NUMBERS[(seed + i) % LEGEND_NUMBERS.length];
    if (!usedNums.has(candidate)) {
      number = candidate;
      break;
    }
  }
  const role = LEGEND_ROLES[(seed >>> 6) % LEGEND_ROLES.length];
  return {
    id: `legend-${year}-${number}`,
    number,
    name,
    role,
    era: `${Math.max(1995, year - 11)}–${year}`,
    accolade: `${year} Rafter Honoree`,
  };
}

// ---------------------------------------------------------------------------
// #10 Handball-Specific Club Specializations (Labs)
// ---------------------------------------------------------------------------

export interface HandballSpecializationSpec {
  key: HandballSpecializationKey;
  title: string;
  shortTitle: string;
  subtitle: string;
  maxLevel: number;
  currentLevel: number;
  upgradeCost: number;
  effectSummary: string;
  nextMilestone: string;
}

export function resolveHandballLabs(
  labs?: Partial<HandballSpecializations> | null
): HandballSpecializations {
  return {
    goalkeeperLab: Math.max(0, Math.min(3, labs?.goalkeeperLab ?? 0)),
    resinFreeHall: Math.max(0, Math.min(3, labs?.resinFreeHall ?? 0)),
    shoulderPhysio: Math.max(0, Math.min(3, labs?.shoulderPhysio ?? 0)),
  };
}

export function getHandballSpecializationSpecs(
  labsInput: Partial<HandballSpecializations> | null | undefined,
  tier: number,
  country = 'GER'
): HandballSpecializationSpec[] {
  const labs = resolveHandballLabs(labsInput);
  const tierBase = tier <= 1 ? 1_200_000 : tier === 2 ? 480_000 : 140_000;
  const cMult = getCountryMult(country);
  const costFor = (lvl: number, weight: number) =>
    Math.round((tierBase * weight * (lvl + 1) * cMult) / 10_000) * 10_000;

  return [
    {
      key: 'goalkeeperLab',
      title: 'Goalkeeper Lab',
      shortTitle: 'GK Lab',
      subtitle: 'High-speed shooter video & 7m reaction wall',
      maxLevel: 3,
      currentLevel: labs.goalkeeperLab,
      upgradeCost: costFor(labs.goalkeeperLab, 1.0),
      effectSummary:
        labs.goalkeeperLab > 0
          ? `+${(labs.goalkeeperLab * 0.45).toFixed(2)} OVR · +${labs.goalkeeperLab * 4}% Key Match saves`
          : 'Unlocks 7m shooter scouting & shot-stopping edge',
      nextMilestone:
        labs.goalkeeperLab === 0
          ? 'Lv 1: +0.45 OVR & +4% 7m Save Edge'
          : labs.goalkeeperLab === 1
            ? 'Lv 2: +0.90 OVR & +8% Shot-Stopper Wall'
            : 'Lv 3: +1.35 OVR & Elite Clutch Keeper Aura',
    },
    {
      key: 'resinFreeHall',
      title: 'Resin-Free Youth Hall',
      shortTitle: 'Youth Hall',
      subtitle: 'Dedicated Harz-free technical court for U15–U19 grip & feints',
      maxLevel: 3,
      currentLevel: labs.resinFreeHall,
      upgradeCost: costFor(labs.resinFreeHall, 0.85),
      effectSummary:
        labs.resinFreeHall > 0
          ? `+${labs.resinFreeHall * 10}% Homegrown intake & +${labs.resinFreeHall * 5}% Fan Base pull`
          : 'Develops silky wrist-shot homegrown academy prospects',
      nextMilestone:
        labs.resinFreeHall === 0
          ? 'Lv 1: +10% Youth Quality & Local Buzz'
          : labs.resinFreeHall === 1
            ? 'Lv 2: +20% Youth Quality & +1 Academy Bonus'
            : 'Lv 3: +30% Youth Quality & Homegrown Pipeline',
    },
    {
      key: 'shoulderPhysio',
      title: 'Shoulder & Knee Physio',
      shortTitle: 'Physio Wing',
      subtitle: 'Rotator-cuff torque & ACL landing-load recovery suite',
      maxLevel: 3,
      currentLevel: labs.shoulderPhysio,
      upgradeCost: costFor(labs.shoulderPhysio, 0.9),
      effectSummary:
        labs.shoulderPhysio > 0
          ? `-${labs.shoulderPhysio * 18}% Throw/ACL injury risk · +${(labs.shoulderPhysio * 0.3).toFixed(1)} OVR`
          : 'Protects throwing shoulders & knees through 50-match seasons',
      nextMilestone:
        labs.shoulderPhysio === 0
          ? 'Lv 1: -18% Injury Risk & +0.3 OVR'
          : labs.shoulderPhysio === 1
            ? 'Lv 2: -36% Injury Risk & Final4 Stamina Shield'
            : 'Lv 3: -54% Injury Risk & Ironman Squad',
    },
  ];
}

export interface HandballLabsEffect {
  ovrBonus: number;
  keyMatchSaveBonusPct: number;
  injuryReductionPct: number;
  youthQualityBonusPct: number;
  totalLevels: number;
}

export function evaluateHandballLabsEffect(
  labsInput?: Partial<HandballSpecializations> | null
): HandballLabsEffect {
  const labs = resolveHandballLabs(labsInput);
  return {
    ovrBonus: Math.round((labs.goalkeeperLab * 0.45 + labs.shoulderPhysio * 0.3 + labs.resinFreeHall * 0.15) * 100) / 100,
    keyMatchSaveBonusPct: labs.goalkeeperLab * 4,
    injuryReductionPct: labs.shoulderPhysio * 18,
    youthQualityBonusPct: labs.resinFreeHall * 10,
    totalLevels: labs.goalkeeperLab + labs.resinFreeHall + labs.shoulderPhysio,
  };
}

// ---------------------------------------------------------------------------
// #8 Final4 Weekend Atmosphere & #9 True Derby Matchday Context
// ---------------------------------------------------------------------------

export interface Final4WeekendContext {
  isFinal4Weekend: boolean;
  isSundayFinal: boolean;
  stageBadge: string;
  arenaLabel: string;
  fatigueNote: string;
  fourClubColors: [string, string, string, string];
}

export function resolveFinal4WeekendContext(params: {
  simPhase?: string;
  matchTitle?: string;
  matchType?: string;
  venueMode?: 'home' | 'away' | 'neutral';
  country?: string;
  homeColor?: string;
  awayColor?: string;
}): Final4WeekendContext {
  const phase = (params.simPhase || '').toLowerCase().trim();
  const title = (params.matchTitle || '').toLowerCase();
  const type = (params.matchType || '').toLowerCase().trim();

  // Quarterfinals, Round of 16, Group Stage, Playoffs, and Home/Away legs are NEVER Final4 Weekend!
  const isEarlierRound =
    phase.endsWith('_qf') ||
    type.endsWith('_qf') ||
    phase.includes('quarter') ||
    type.includes('quarter') ||
    phase.includes('playoff') ||
    type.includes('playoff') ||
    phase.includes('decider') ||
    type.includes('decider') ||
    /\b(quarter[\s-]?final|eighth[\s-]?final|round of|last 16|group stage|play[\s-]?off|relegation)\b/.test(title) ||
    params.venueMode === 'home' ||
    params.venueMode === 'away';

  const isEuroF4 =
    phase === 'cl_sf' ||
    phase === 'cl_final' ||
    phase === 'euro_cup_sf' ||
    phase === 'euro_cup_final' ||
    type === 'cl_sf' ||
    type === 'cl_final' ||
    type === 'euro_cup_sf' ||
    type === 'euro_cup_final' ||
    title.includes('champions league') ||
    title.includes('european league') ||
    title.includes('final4') ||
    type === 'championsleague';
  const isCupF4 =
    phase === 'cup_sf' ||
    phase === 'cup_final' ||
    type === 'cup_sf' ||
    type === 'cup_final' ||
    title.includes('cup') ||
    title.includes('pokal') ||
    type === 'cup';

  const isSf =
    phase === 'cl_sf' ||
    phase === 'euro_cup_sf' ||
    phase === 'cup_sf' ||
    type === 'cl_sf' ||
    type === 'euro_cup_sf' ||
    type === 'cup_sf' ||
    /\bsemi[\s-]?final\b/.test(title);
  const isFinal =
    !isEarlierRound &&
    !isSf &&
    (phase === 'cl_final' ||
      phase === 'euro_cup_final' ||
      phase === 'cup_final' ||
      type === 'cl_final' ||
      type === 'euro_cup_final' ||
      type === 'cup_final' ||
      /\bfinal\b/.test(title));
  const isFinal4Weekend = !isEarlierRound && (isEuroF4 || isCupF4) && (isSf || isFinal);

  const arenaLabel = isEuroF4
    ? 'LANXESS ARENA · COLOGNE FINAL4'
    : params.country === 'GER'
      ? 'REWE FINAL4 · COLOGNE'
      : 'NATIONAL CUP FINAL4 ARENA';

  const homeHex = params.homeColor || '#FACC15';
  const awayHex = params.awayColor || '#2563EB';

  return {
    isFinal4Weekend,
    isSundayFinal: isFinal4Weekend && isFinal,
    stageBadge: isFinal4Weekend
      ? isFinal
        ? 'FINAL4 · SUNDAY FINAL'
        : 'FINAL4 · SATURDAY SEMIFINAL'
      : '',
    arenaLabel,
    fatigueNote: isFinal
      ? 'Back-to-back Sunday Final · Heavy legs from Saturday semifinal — smart rotation & timeouts decide the trophy.'
      : 'Saturday Semifinal · 20,000-seat neutral cathedral split into 4 roaring club blocks.',
    fourClubColors: [homeHex, awayHex, '#E11D48', '#10B981'],
  };
}

export interface DerbyMatchdayContext {
  isDerby: boolean;
  rivalName: string;
  derbyTitle: string;
  awayBlockFillRatio: number;
  stakesLabel: string;
}

export function resolveDerbyMatchdayContext(params: {
  club?: Partial<Club> | null;
  opponentName?: string;
  rivalName?: string;
  derbyName?: string;
}): DerbyMatchdayContext {
  const rival = (params.rivalName || '').trim();
  const opp = (params.opponentName || '').trim();
  const isDerby =
    Boolean(rival && opp) &&
    (opp.toLowerCase().includes(rival.toLowerCase()) ||
      rival.toLowerCase().includes(opp.toLowerCase()));

  return {
    isDerby,
    rivalName: rival || 'Regional Rival',
    derbyTitle: params.derbyName || 'Regional Derby',
    awayBlockFillRatio: isDerby ? 0.98 : 0.42,
    stakesLabel: isDerby ? 'Packed Away Block · Bragging Rights & +Board Stakes' : '',
  };
}
