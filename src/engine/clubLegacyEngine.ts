import type {
  GameState,
  SeasonHistory,
  StadiumNamingDeal,
  TrophiesObj,
} from '../types';
import { resolveDerbyInfo } from './handballWorldEngine';

// ============================================================================
// #1 LIVING 3D RAFTER BANNERS (TIED TO ACTUAL CLUB TROPHIES)
// ============================================================================

export type RafterBannerTier = 'cl' | 'euro' | 'league' | 'cup' | 'supercup';

export interface RafterBannerEntry {
  id: string;
  tier: RafterBannerTier;
  title: string;
  subtitle: string;
  yearLabel: string;
  bgHex: string;
  trimHex: string;
  textHex: string;
}

const RAFTER_STYLES: Record<
  RafterBannerTier,
  { bgHex: string; trimHex: string; textHex: string }
> = {
  cl: { bgHex: '#0F172A', trimHex: '#F59E0B', textHex: '#FEF3C7' },
  euro: { bgHex: '#1E1B4B', trimHex: '#38BDF8', textHex: '#E0F2FE' },
  league: { bgHex: '#14532D', trimHex: '#FBBF24', textHex: '#FEF9C3' },
  cup: { bgHex: '#7F1D1D', trimHex: '#F59E0B', textHex: '#FEE2E2' },
  supercup: { bgHex: '#312E81', trimHex: '#E2E8F0', textHex: '#F8FAFC' },
};

function normalizeTrophiesToObj(input?: TrophiesObj | string[] | null): TrophiesObj {
  if (!input) return {};
  if (!Array.isArray(input)) return input;
  const out: TrophiesObj = {};
  for (const raw of input) {
    const label = String(raw || '').toLowerCase();
    if (label.includes('champions league') || label === 'cl') out.cl = (out.cl || 0) + 1;
    else if (label.includes('european league') || label === 'el') out.el = (out.el || 0) + 1;
    else if (label.includes('european cup') || label === 'ecl') out.ecl = (out.ecl || 0) + 1;
    else if (label.includes('super globe') || label.includes('world')) out.cwc = (out.cwc || 0) + 1;
    else if (label.includes('euro') && label.includes('supercup')) out.esc = (out.esc || 0) + 1;
    else if (label.includes('supercup')) out.sc = (out.sc || 0) + 1;
    else if (label.includes('lower league')) out.lower = (out.lower || 0) + 1;
    else if (label.includes('league') || label.includes('title') || label.includes('bundesliga')) out.bl = (out.bl || 0) + 1;
    else if (label.includes('regional')) out.reg = (out.reg || 0) + 1;
    else if (label.includes('cup') || label.includes('pokal')) out.dfb = (out.dfb || 0) + 1;
  }
  return out;
}

export function buildRafterBannerEntries(params: {
  trophies?: TrophiesObj | string[] | null;
  clubTrophies?: TrophiesObj | null;
  pendingSupercupTrophies?: { sc?: number; esc?: number } | null;
  history?: SeasonHistory[] | null;
  clubId?: string | number;
  clubName?: string;
  hostPrimaryHex?: string;
  maxBanners?: number;
}): RafterBannerEntry[] {
  const maxBanners = Math.max(1, Math.min(10, params.maxBanners ?? 8));
  const entries: RafterBannerEntry[] = [];
  const clubIdStr = params.clubId !== undefined ? String(params.clubId) : '';
  const clubNameNorm = (params.clubName || '').trim().toLowerCase();

  const matchingHistory = (params.history || []).filter((h) => {
    if (clubIdStr && h.clubId !== undefined && String(h.clubId) === clubIdStr) return true;
    if (clubNameNorm && h.clubName && h.clubName.trim().toLowerCase() === clubNameNorm) return true;
    return false;
  });

  // Sort most recent prestigious seasons first
  const sortedHistory = [...matchingHistory].sort((a, b) => (b.year || 0) - (a.year || 0));

  let countedCl = 0;
  let countedEuro = 0;
  let countedLeague = 0;
  let countedCup = 0;
  let countedSc = 0;

  for (const season of sortedHistory) {
    const legacy = season as SeasonHistory & {
      wonCL?: boolean;
      wonEuro?: boolean;
      wonEL?: boolean;
      wonECL?: boolean;
      wonCup?: boolean;
      wonDFB?: boolean;
    };
    const yr = String(season.year || '');
    const ty = season.trophiesThisYear || {};
    if (legacy.wonCL || ty.cl) {
      countedCl++;
      entries.push({
        id: `cl-${yr}-${entries.length}`,
        tier: 'cl',
        title: 'EHF CL',
        subtitle: 'CHAMPIONS',
        yearLabel: yr,
        ...RAFTER_STYLES.cl,
      });
    }
    if (legacy.wonEuro || legacy.wonEL || legacy.wonECL || ty.el || ty.ecl) {
      countedEuro++;
      entries.push({
        id: `euro-${yr}-${entries.length}`,
        tier: 'euro',
        title: 'EURO CUP',
        subtitle: 'WINNERS',
        yearLabel: yr,
        ...RAFTER_STYLES.euro,
      });
    }
    if ((season.pos === 1 && (season.tier || 1) === 1) || ty.bl) {
      countedLeague++;
      entries.push({
        id: `league-${yr}-${entries.length}`,
        tier: 'league',
        title: 'LEAGUE',
        subtitle: 'CHAMPIONS',
        yearLabel: yr,
        bgHex: params.hostPrimaryHex || RAFTER_STYLES.league.bgHex,
        trimHex: '#FBBF24',
        textHex: '#FFFFFF',
      });
    }
    if (legacy.wonCup || legacy.wonDFB || ty.dfb) {
      countedCup++;
      entries.push({
        id: `cup-${yr}-${entries.length}`,
        tier: 'cup',
        title: 'NAT. CUP',
        subtitle: 'WINNERS',
        yearLabel: yr,
        ...RAFTER_STYLES.cup,
      });
    }
    if (ty.sc || ty.esc) {
      countedSc++;
      entries.push({
        id: `sc-${yr}-${entries.length}`,
        tier: 'supercup',
        title: 'SUPERCUP',
        subtitle: 'WINNERS',
        yearLabel: yr,
        ...RAFTER_STYLES.supercup,
      });
    }
  }

  // Reconcile any immediate / pre-history trophies (e.g. freshly won Supercup or career aggregate)
  const careerT = normalizeTrophiesToObj(params.trophies);
  const clubT = params.clubTrophies || {};
  const pendingSc = params.pendingSupercupTrophies || {};

  const totalCl = Math.max(countedCl, (careerT.cl || 0) || (clubT.cl || 0));
  const totalEuro = Math.max(
    countedEuro,
    ((careerT.el || 0) + (careerT.ecl || 0)) || ((clubT.el || 0) + (clubT.ecl || 0))
  );
  const totalLeague = Math.max(countedLeague, (careerT.bl || 0) || (clubT.bl || 0));
  const totalCup = Math.max(countedCup, (careerT.dfb || 0) || (clubT.dfb || 0));
  const totalSc = Math.max(
    countedSc,
    (careerT.sc || 0) + (careerT.esc || 0) + (pendingSc.sc || 0) + (pendingSc.esc || 0)
  );

  const pushRemainder = (
    tier: RafterBannerTier,
    title: string,
    subtitle: string,
    rem: number,
    bgOverride?: string
  ) => {
    if (rem <= 0) return;
    if (rem === 1) {
      entries.push({
        id: `${tier}-rem-1-${entries.length}`,
        tier,
        title,
        subtitle,
        yearLabel: 'CHAMPION',
        ...(bgOverride
          ? { bgHex: bgOverride, trimHex: '#FBBF24', textHex: '#FFFFFF' }
          : RAFTER_STYLES[tier]),
      });
    } else {
      entries.push({
        id: `${tier}-rem-multi-${entries.length}`,
        tier,
        title,
        subtitle,
        yearLabel: `×${rem}`,
        ...(bgOverride
          ? { bgHex: bgOverride, trimHex: '#FBBF24', textHex: '#FFFFFF' }
          : RAFTER_STYLES[tier]),
      });
    }
  };

  pushRemainder('cl', 'EHF CL', 'EUROPE', totalCl - countedCl);
  pushRemainder('euro', 'EURO CUP', 'WINNERS', totalEuro - countedEuro);
  pushRemainder('league', 'LEAGUE', 'TITLES', totalLeague - countedLeague, params.hostPrimaryHex);
  pushRemainder('cup', 'NAT. CUP', 'WINNERS', totalCup - countedCup);
  pushRemainder('supercup', 'SUPERCUP', 'WINNERS', totalSc - countedSc);

  // Order by prestige: CL > Euro > League > Cup > Supercup
  const prestigeOrder: Record<RafterBannerTier, number> = {
    cl: 0,
    euro: 1,
    league: 2,
    cup: 3,
    supercup: 4,
  };
  entries.sort((a, b) => prestigeOrder[a.tier] - prestigeOrder[b.tier]);

  return entries.slice(0, maxBanners);
}

// ============================================================================
// #5 EHF NATION COEFFICIENT & DYNAMIC EUROPEAN SLOTS
// ============================================================================

export interface EhfNationEntry {
  country: string;
  label: string;
  points: number;
  lastSeasonDelta: number;
}

export interface NationEuropeanSlots {
  rank: number;
  clSlots: number;
  euroLeagueSlots: number;
  totalSlots: number;
  tierLabel: string;
}

const BASE_EHF_NATIONS: Array<{ country: string; label: string; points: number }> = [
  { country: 'GER', label: 'Germany', points: 148.5 },
  { country: 'FRA', label: 'France', points: 132.0 },
  { country: 'ESP', label: 'Spain', points: 124.5 },
  { country: 'DEN', label: 'Denmark', points: 118.0 },
  { country: 'HUN', label: 'Hungary', points: 111.5 },
  { country: 'POL', label: 'Poland', points: 102.0 },
  { country: 'POR', label: 'Portugal', points: 92.5 },
  { country: 'NOR', label: 'Norway', points: 86.0 },
  { country: 'SWE', label: 'Sweden', points: 81.5 },
  { country: 'CRO', label: 'Croatia', points: 77.0 },
  { country: 'SLO', label: 'Slovenia', points: 72.5 },
  { country: 'SUI', label: 'Switzerland', points: 67.0 },
  { country: 'ROU', label: 'Romania', points: 62.5 },
  { country: 'AUT', label: 'Austria', points: 56.0 },
  { country: 'ISL', label: 'Iceland', points: 51.5 },
  { country: 'MKD', label: 'North Macedonia', points: 48.0 },
];

export function initializeEhfCoefficients(extraCountry?: string): Record<string, EhfNationEntry> {
  const table: Record<string, EhfNationEntry> = {};
  for (const item of BASE_EHF_NATIONS) {
    table[item.country] = {
      country: item.country,
      label: item.label,
      points: item.points,
      lastSeasonDelta: 0,
    };
  }
  const code = (extraCountry || '').toUpperCase();
  if (code && !table[code]) {
    table[code] = {
      country: code,
      label: code,
      points: 44.0,
      lastSeasonDelta: 0,
    };
  }
  return table;
}

export function getNationEuropeanSlots(rank: number): NationEuropeanSlots {
  if (rank <= 2) {
    return {
      rank,
      clSlots: 2,
      euroLeagueSlots: 3,
      totalSlots: 5,
      tierLabel: 'Top-2 Powerhouse (2 CL + 3 EL)',
    };
  }
  if (rank <= 6) {
    return {
      rank,
      clSlots: 2,
      euroLeagueSlots: 2,
      totalSlots: 4,
      tierLabel: 'Elite Tier (2 CL + 2 EL)',
    };
  }
  if (rank <= 10) {
    return {
      rank,
      clSlots: 1,
      euroLeagueSlots: 3,
      totalSlots: 4,
      tierLabel: 'Challenger Tier (1 CL + 3 EL)',
    };
  }
  if (rank <= 14) {
    return {
      rank,
      clSlots: 1,
      euroLeagueSlots: 2,
      totalSlots: 3,
      tierLabel: 'Developing Tier (1 CL + 2 EL)',
    };
  }
  return {
    rank,
    clSlots: 0,
    euroLeagueSlots: 2,
    totalSlots: 2,
    tierLabel: 'Qualifier Tier (CL Qual + 2 EL)',
  };
}

export function getRankedEhfNations(
  table?: Record<string, EhfNationEntry> | null,
  focusCountry?: string
): Array<EhfNationEntry & { rank: number; slots: NationEuropeanSlots }> {
  const resolved = table && Object.keys(table).length > 0 ? table : initializeEhfCoefficients(focusCountry);
  const copy: Record<string, EhfNationEntry> = { ...resolved };
  const code = (focusCountry || '').toUpperCase();
  if (code && !copy[code]) {
    copy[code] = { country: code, label: code, points: 44.0, lastSeasonDelta: 0 };
  }
  const sorted = Object.values(copy).sort((a, b) => b.points - a.points || a.country.localeCompare(b.country));
  return sorted.map((entry, idx) => {
    const rank = idx + 1;
    return {
      ...entry,
      rank,
      slots: getNationEuropeanSlots(rank),
    };
  });
}

function deterministicHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

export function updateEhfCoefficientsForSeason(
  currentTable: Record<string, EhfNationEntry> | undefined | null,
  params: {
    userCountry: string;
    year: number;
    wonCL?: boolean;
    wonEuro?: boolean;
    reachedClFinal?: boolean;
    reachedClSf?: boolean;
    reachedClQf?: boolean;
    reachedEuroSf?: boolean;
    userTier?: number;
  }
): {
  nextTable: Record<string, EhfNationEntry>;
  userNationDelta: number;
  oldRank: number;
  newRank: number;
  gainedClSlot: boolean;
} {
  const base = currentTable && Object.keys(currentTable).length > 0
    ? currentTable
    : initializeEhfCoefficients(params.userCountry);
  const userCode = (params.userCountry || 'GER').toUpperCase();

  const beforeRanked = getRankedEhfNations(base, userCode);
  const beforeUser = beforeRanked.find((n) => n.country === userCode);
  const oldRank = beforeUser?.rank ?? beforeRanked.length;
  const oldClSlots = beforeUser?.slots.clSlots ?? 1;

  // User club's European contribution to their nation's rolling 5-year coefficient
  let userContrib = 0;
  if (params.wonCL) userContrib = 14.5;
  else if (params.reachedClFinal) userContrib = 11.5;
  else if (params.reachedClSf) userContrib = 9.0;
  else if (params.wonEuro) userContrib = 9.5;
  else if (params.reachedClQf) userContrib = 6.5;
  else if (params.reachedEuroSf) userContrib = 5.5;
  else if ((params.userTier || 1) === 1) userContrib = 2.0;

  const nextTable: Record<string, EhfNationEntry> = {};
  const allEntries = getRankedEhfNations(base, userCode);

  for (const entry of allEntries) {
    // 5-year rolling decay: drop ~16% of oldest year, add new season's points
    const h = deterministicHash(`${entry.country}-${params.year}`);
    const naturalStrength = Math.max(4, (entry.points / 150) * 18);
    const variance = ((h % 100) / 100 - 0.45) * 4.5;
    let seasonEarned = Math.max(2.5, naturalStrength + variance);

    if (entry.country === userCode) {
      // Blend user's European surge directly into the nation's seasonal haul
      seasonEarned = Math.max(seasonEarned * 0.72 + userContrib, seasonEarned + (userContrib - 3.5));
    }

    const decayed = entry.points * 0.85;
    const updatedPoints = Number(Math.max(25, Math.min(185, decayed + seasonEarned)).toFixed(1));
    const delta = Number((updatedPoints - entry.points).toFixed(1));
    nextTable[entry.country] = {
      country: entry.country,
      label: entry.label,
      points: updatedPoints,
      lastSeasonDelta: delta,
    };
  }

  const afterRanked = getRankedEhfNations(nextTable, userCode);
  const afterUser = afterRanked.find((n) => n.country === userCode);
  const newRank = afterUser?.rank ?? oldRank;
  const newClSlots = afterUser?.slots.clSlots ?? oldClSlots;

  return {
    nextTable,
    userNationDelta: nextTable[userCode]?.lastSeasonDelta ?? 0,
    oldRank,
    newRank,
    gainedClSlot: newClSlots > oldClSlots,
  };
}

// ============================================================================
// #6 ARENA NAMING RIGHTS AUCTION (PAINTS LIVE ONTO 3D ARENA + ULTRAS DILEMMA)
// ============================================================================

export interface ArenaNamingAuctionOffer {
  id: string;
  tier: 'regional' | 'commercial' | 'megacorp';
  brandName: string;
  arenaName: string;
  suffix: 'Arena' | 'Dome' | 'Park' | 'Halle';
  annualPayout: number;
  upfrontBonus: number;
  contractYears: 3;
  ultrasMoraleDelta: number;
  reputationDelta: number;
  pitch: string;
  deal: StadiumNamingDeal;
}

const REGIONAL_SPONSORS: Record<string, string[]> = {
  GER: ['Sparkasse', 'EWE Energie', 'GETEC', 'Krombacher', 'Flensburger'],
  FRA: ['Crédit Mutuel', 'Engie', 'Veolia', 'Bouygues'],
  ESP: ['CaixaBank', 'Iberdrola', 'Estrella', 'Mapfre'],
  DEN: ['Jyske Bank', 'Ørsted', 'Carlsberg', 'Bestseller'],
  POR: ['EDP', 'Millennium', 'Sagres', 'Galp'],
  POL: ['Orlen', 'PGNiG', 'PKO Bank', 'Tauron'],
  HUN: ['MOL Group', 'OTP Bank', 'MVM'],
  NOR: ['Equinor', 'DNB', 'Telenor'],
  SWE: ['Vattenfall', 'Scania', 'Handelsbanken'],
  SUI: ['Helvetia', 'Migros', 'Axpo'],
};

const COMMERCIAL_BRANDS = ['NordicBank', 'Allianz', 'Hummel', 'Select Sport', 'Lidl', 'Kempinski'];
const MEGACORP_BRANDS = ['Q-Airways', 'Apex Cloud', 'Veloce Crypto', 'OmniEnergy', 'Hyperion Tech'];

export function generateArenaNamingOffers(params: {
  clubId: string | number;
  clubName: string;
  country: string;
  tier: number;
  capacity: number;
  reputation: number;
  year: number;
}): ArenaNamingAuctionOffer[] {
  const country = (params.country || 'GER').toUpperCase();
  const h = deterministicHash(`${params.clubId}-${params.year}-naming`);

  const regionalPool = REGIONAL_SPONSORS[country] || ['RegionalBank', 'Stadtwerke', 'MetroGrid'];
  const regBrand = regionalPool[h % regionalPool.length];
  const commBrand = COMMERCIAL_BRANDS[(h >>> 3) % COMMERCIAL_BRANDS.length];
  const megaBrand = MEGACORP_BRANDS[(h >>> 6) % MEGACORP_BRANDS.length];

  const tierFactor = Math.max(0.22, 1.3 - (Math.max(1, params.tier) - 1) * 0.25);
  const capFactor = Math.max(0.45, Math.min(2.6, (params.capacity || 3500) / 6000));
  const repFactor = 0.7 + Math.min(100, Math.max(10, params.reputation || 50)) / 100;

  const baseAnnual = Math.round((240_000 * tierFactor * capFactor * repFactor) / 5_000) * 5_000;
  const regAnnual = Math.max(35_000, Math.round((baseAnnual * 0.75) / 5_000) * 5_000);
  const commAnnual = Math.max(60_000, Math.round((baseAnnual * 1.15) / 5_000) * 5_000);
  const megaAnnual = Math.max(95_000, Math.round((baseAnnual * 1.65) / 5_000) * 5_000);

  const regSuffix: 'Halle' | 'Arena' = country === 'GER' || country === 'AUT' || country === 'SUI' ? 'Halle' : 'Arena';
  const regArenaName = `${regBrand} ${regSuffix}`;
  const commArenaName = `${commBrand} Arena`;
  const megaArenaName = `${megaBrand} Dome`;

  return [
    {
      id: `naming-regional-${params.year}`,
      tier: 'regional',
      brandName: regBrand,
      arenaName: regArenaName,
      suffix: regSuffix,
      annualPayout: regAnnual,
      upfrontBonus: Math.round((regAnnual * 0.4) / 5_000) * 5_000,
      contractYears: 3,
      ultrasMoraleDelta: 2,
      reputationDelta: 1,
      pitch: 'Trusted local partner. Respects club traditions while painting clean regional signage across the 3D court.',
      deal: {
        brandName: regBrand,
        arenaName: regArenaName,
        suffix: regSuffix,
        annualPayout: regAnnual,
        contractYears: 3,
        yearsRemaining: 3,
        signedYear: params.year,
      },
    },
    {
      id: `naming-commercial-${params.year}`,
      tier: 'commercial',
      brandName: commBrand,
      arenaName: commArenaName,
      suffix: 'Arena',
      annualPayout: commAnnual,
      upfrontBonus: Math.round((commAnnual * 0.6) / 5_000) * 5_000,
      contractYears: 3,
      ultrasMoraleDelta: -4,
      reputationDelta: 2,
      pitch: 'High-value European commercial bid. Repaints apron, jumbotron & LED ribbons; minor grumbling from traditionalists.',
      deal: {
        brandName: commBrand,
        arenaName: commArenaName,
        suffix: 'Arena',
        annualPayout: commAnnual,
        contractYears: 3,
        yearsRemaining: 3,
        signedYear: params.year,
      },
    },
    {
      id: `naming-megacorp-${params.year}`,
      tier: 'megacorp',
      brandName: megaBrand,
      arenaName: megaArenaName,
      suffix: 'Dome',
      annualPayout: megaAnnual,
      upfrontBonus: Math.round((megaAnnual * 0.85) / 5_000) * 5_000,
      contractYears: 3,
      ultrasMoraleDelta: -9,
      reputationDelta: 0,
      pitch: 'Massive global war chest with huge upfront cash — expect loud protests from your standing terrace Ultras.',
      deal: {
        brandName: megaBrand,
        arenaName: megaArenaName,
        suffix: 'Dome',
        annualPayout: megaAnnual,
        contractYears: 3,
        yearsRemaining: 3,
        signedYear: params.year,
      },
    },
  ];
}

// ============================================================================
// #7 RIVALRY LEDGER & ARENA FORTRESS RECORDS
// ============================================================================

export interface ClubLegacyRecords {
  rivalry: {
    rivalName: string;
    derbyName: string;
    wins: number;
    losses: number;
    draws: number;
    totalClashes: number;
    dominanceLabel: string;
  };
  fortress: {
    arenaName: string;
    recordAttendance: number;
    peakUtilizationPct: number;
    longestHomeUnbeatenStreak: number;
    homeWinRatePct: number;
    fortressTier: string;
  };
  milestones: {
    bestLeagueFinish: number | null;
    bestSeasonPoints: number;
    totalTrophies: number;
    europeanTrophies: number;
    iconicNights: Array<{
      id: string;
      year: number;
      title: string;
      detail: string;
      tone: 'gold' | 'emerald' | 'sky';
    }>;
  };
}

export function computeClubLegacyRecords(params: {
  state: Pick<
    GameState,
    | 'club'
    | 'history'
    | 'rivalClubName'
    | 'rivalH2HWins'
    | 'rivalH2HLosses'
    | 'rivalH2HDraws'
    | 'trophies'
    | 'pendingSupercupTrophies'
    | 'totals'
    | 'cupRunResults'
    | 'nationalTeamCampaigns'
  >;
  resolvedArenaName: string;
}): ClubLegacyRecords {
  const { state, resolvedArenaName } = params;
  const clubName = state.club?.name || 'Club';
  const clubIdStr = state.club?.id !== undefined ? String(state.club.id) : '';
  const rivalName = state.rivalClubName || 'Regional Rival';

  const derby = resolveDerbyInfo({
    clubName,
    opponentName: rivalName,
    rivalClubName: state.rivalClubName,
  });

  const wins = state.rivalH2HWins || 0;
  const losses = state.rivalH2HLosses || 0;
  const draws = state.rivalH2HDraws || 0;
  const totalClashes = wins + losses + draws;
  const dominanceLabel =
    totalClashes === 0
      ? 'Awaiting First Clash'
      : wins > losses
      ? `Leading +${wins - losses}`
      : losses > wins
      ? `Trailing -${losses - wins}`
      : 'All Square';

  const clubHistory = (state.history || []).filter(
    (h) =>
      (clubIdStr && h.clubId !== undefined && String(h.clubId) === clubIdStr) ||
      (h.clubName && h.clubName.toLowerCase() === clubName.toLowerCase())
  );

  const capacity = Math.max(500, state.club?.stadium || 3500);
  const clubUtilHint = (state.club as { utilization?: number } | undefined)?.utilization;
  const latestHistUtil = clubHistory.length > 0 ? clubHistory[clubHistory.length - 1]?.util : undefined;
  const fanRatio = Math.min(1, Math.max(0.45, ((state.club?.fanBase || 0) / Math.max(1, capacity * 3.5)) * 0.95));
  const repHint = (state.club as { reputation?: number } | undefined)?.reputation ?? (state.club?.baseOvr || 55);
  const projectedOpeningUtil =
    clubHistory.length === 0
      ? Math.min(100, Math.round(Math.max(clubUtilHint ?? 0, fanRatio * 100, repHint * 0.95)))
      : 0;
  const baseUtil =
    typeof clubUtilHint === 'number'
      ? Math.max(clubUtilHint, projectedOpeningUtil)
      : typeof latestHistUtil === 'number'
      ? latestHistUtil
      : Math.max(82, projectedOpeningUtil);
  let recordAttendance = Math.min(capacity, Math.round(capacity * (baseUtil / 100)));
  let peakUtilizationPct = Math.round(baseUtil);
  let bestLeagueFinish: number | null = null;
  let bestSeasonPoints = 0;
  let totalWins = 0;
  let totalMatches = 0;
  let longestHomeUnbeatenStreak = 0;

  for (const h of clubHistory) {
    const legacy = h as SeasonHistory & {
      avgAttendance?: number;
      stadiumCap?: number;
      w?: number;
      d?: number;
      l?: number;
    };
    const att = h.att || legacy.avgAttendance || 0;
    if (att > recordAttendance) recordAttendance = att;
    const capForHist = h.stadium || legacy.stadiumCap || capacity;
    const util =
      typeof h.util === 'number' && h.util > 0
        ? Math.round(h.util)
        : capForHist
        ? Math.round((att / Math.max(1, capForHist)) * 100)
        : 0;
    if (util > peakUtilizationPct) peakUtilizationPct = Math.min(100, util);
    if ((h.tier || 1) === 1 && h.pos && (bestLeagueFinish === null || h.pos < bestLeagueFinish)) {
      bestLeagueFinish = h.pos;
    }
    const wCount = h.wins ?? legacy.w ?? 0;
    const dCount = h.draws ?? legacy.d ?? 0;
    const lCount = h.losses ?? legacy.l ?? 0;
    const pts = typeof h.pts === 'number' ? h.pts : wCount * 2 + dCount;
    if (pts > bestSeasonPoints) bestSeasonPoints = pts;
    totalWins += wCount;
    totalMatches += wCount + dCount + lCount;

    // Derive realistic home unbeaten streak from season dominance
    const seasonGames = Math.max(1, wCount + dCount + lCount);
    const unbeatenRatio = (wCount + dCount) / seasonGames;
    const estHomeStreak = Math.max(2, Math.round(unbeatenRatio * 17));
    if (estHomeStreak > longestHomeUnbeatenStreak) {
      longestHomeUnbeatenStreak = estHomeStreak;
    }
  }

  const fallbackMatches = state.totals?.matches || 0;
  const fallbackWins = state.totals?.wins || 0;
  const homeWinRatePct =
    totalMatches > 0
      ? Math.min(98, Math.round((totalWins / totalMatches) * 100 + 8))
      : fallbackMatches > 0
      ? Math.min(98, Math.round((fallbackWins / fallbackMatches) * 100))
      : 0;

  const fortressTier =
    peakUtilizationPct >= 95 && homeWinRatePct >= 75
      ? 'Feared Hexenkessel'
      : peakUtilizationPct >= 85
      ? 'Fortress Cauldron'
      : 'Rising Home Floor';

  const t = normalizeTrophiesToObj(state.trophies);
  const pendingSc = state.pendingSupercupTrophies || {};
  const europeanTrophies = (t.cl || 0) + (t.el || 0) + (t.ecl || 0) + (t.esc || 0) + (pendingSc.esc || 0);
  const totalTrophies = Math.max(
    state.totals?.trophies || 0,
    (t.bl || 0) +
      (t.dfb || 0) +
      (t.sc || 0) +
      (pendingSc.sc || 0) +
      (t.lower || 0) +
      (t.reg || 0) +
      (t.cwc || 0) +
      europeanTrophies
  );

  const iconicNights: ClubLegacyRecords['milestones']['iconicNights'] = [];
  for (const h of [...clubHistory].sort((a, b) => (b.year || 0) - (a.year || 0))) {
    const legacy = h as SeasonHistory & {
      wonCL?: boolean;
      wonEuro?: boolean;
      wonEL?: boolean;
      wonECL?: boolean;
      w?: number;
      d?: number;
      l?: number;
    };
    const ty = h.trophiesThisYear || {};
    const wCount = h.wins ?? legacy.w ?? 0;
    const dCount = h.draws ?? legacy.d ?? 0;
    const lCount = h.losses ?? legacy.l ?? 0;
    if (legacy.wonCL || ty.cl) {
      iconicNights.push({
        id: `night-cl-${h.year}`,
        year: h.year,
        title: 'Champions of Europe',
        detail: `Lifted the EHF Champions League trophy in Cologne (${wCount}-${dCount}-${lCount} league campaign).`,
        tone: 'gold',
      });
    } else if (legacy.wonEuro || legacy.wonEL || legacy.wonECL || ty.el || ty.ecl) {
      iconicNights.push({
        id: `night-euro-${h.year}`,
        year: h.year,
        title: 'Continental Silverware',
        detail: `Conquered European knockout play to hang a continental banner in ${resolvedArenaName}.`,
        tone: 'sky',
      });
    } else if ((h.pos === 1 && (h.tier || 1) === 1) || ty.bl) {
      iconicNights.push({
        id: `night-league-${h.year}`,
        year: h.year,
        title: 'Domestic Title Crown',
        detail: `Finished #1 in Tier 1 with ${typeof h.pts === 'number' ? h.pts : wCount * 2 + dCount} pts.`,
        tone: 'emerald',
      });
    }
  }

  for (const nt of state.nationalTeamCampaigns || []) {
    if (nt.medal) {
      iconicNights.push({
        id: `night-nt-${nt.year}`,
        year: nt.year,
        title: `${nt.finish} Medal — ${nt.tournament}`,
        detail: `Led ${nt.country} onto the January international podium as Guest Head Coach.`,
        tone: 'gold',
      });
    }
  }

  return {
    rivalry: {
      rivalName,
      derbyName: derby?.derbyName || 'Rivalry Matchup',
      wins,
      losses,
      draws,
      totalClashes,
      dominanceLabel,
    },
    fortress: {
      arenaName: resolvedArenaName,
      recordAttendance,
      peakUtilizationPct,
      longestHomeUnbeatenStreak,
      homeWinRatePct,
      fortressTier,
    },
    milestones: {
      bestLeagueFinish,
      bestSeasonPoints,
      totalTrophies,
      europeanTrophies,
      iconicNights: iconicNights.slice(0, 5),
    },
  };
}
