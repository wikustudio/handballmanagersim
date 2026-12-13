import type { FanStrategy } from '../types';
import type { RankableArenaSeat, RankedSeatAssignment } from './attendanceEngine';

export type RegionalUltraCultureTier =
  | 'iberian_mini_ultra'
  | 'balkan_central_mini_ultra'
  | 'polish_modest_ultra'
  | 'french_light_ultra'
  | 'classic_seated';

export interface RegionalUltraProfile {
  /** Normalized 3-letter country code (e.g. 'ESP', 'POR', 'POL', 'GER', 'DEN') */
  countryCode: string;
  tier: RegionalUltraCultureTier;
  /** True when this handball nation authentically features a compact mini-ultra section behind the goal */
  hasMiniUltraSection: boolean;
  /** Target fan count for the home mini-ultra section at full attendance (strictly <= 40) */
  targetMaxFans: number;
  /** Absolute hard ceiling for the mini-ultra section regardless of arena capacity */
  hardMaxFans: number;
  /** Fraction of mini-ultra fans waving a club flag on a pole (0..1) */
  flagShareInUltra: number;
  /** Fraction of mini-ultra fans holding a two-tone club scarf overhead (0..1) */
  scarfShareInUltra: number;
  /** Maximum flags allowed inside the compact away supporter pocket when this nation travels */
  awayPocketMaxFlags: number;
  /** Maximum scarves allowed inside the compact away supporter pocket when this nation travels */
  awayPocketMaxScarves: number;
  /** Width (meters) of the compact behind-goal ultra banner in front of the pocket (0 when none) */
  bannerWidthMeters: number;
  /** Jump/chant energy multiplier for the mini-ultra pocket */
  chantEnergyMultiplier: number;
}

const COUNTRY_ALIASES: Record<string, string> = {
  ES: 'ESP',
  ESP: 'ESP',
  SPAIN: 'ESP',
  ESPAÑA: 'ESP',
  PT: 'POR',
  POR: 'POR',
  PRT: 'POR',
  PORTUGAL: 'POR',
  PL: 'POL',
  POL: 'POL',
  POLAND: 'POL',
  POLSKA: 'POL',
  DE: 'GER',
  DEU: 'GER',
  GER: 'GER',
  GERMANY: 'GER',
  DEUTSCHLAND: 'GER',
  DK: 'DEN',
  DEN: 'DEN',
  DNK: 'DEN',
  DENMARK: 'DEN',
  SE: 'SWE',
  SWE: 'SWE',
  SWEDEN: 'SWE',
  NO: 'NOR',
  NOR: 'NOR',
  NORWAY: 'NOR',
  IS: 'ISL',
  ISL: 'ISL',
  ICELAND: 'ISL',
  FI: 'FIN',
  FIN: 'FIN',
  FINLAND: 'FIN',
  AT: 'AUT',
  AUT: 'AUT',
  AUSTRIA: 'AUT',
  CH: 'SUI',
  SUI: 'SUI',
  CHE: 'SUI',
  SWITZERLAND: 'SUI',
  NL: 'NED',
  NED: 'NED',
  NLD: 'NED',
  NETHERLANDS: 'NED',
  FR: 'FRA',
  FRA: 'FRA',
  FRANCE: 'FRA',
  IT: 'ITA',
  ITA: 'ITA',
  ITALY: 'ITA',
  HU: 'HUN',
  HUN: 'HUN',
  HUNGARY: 'HUN',
  HR: 'CRO',
  CRO: 'CRO',
  HRV: 'CRO',
  CROATIA: 'CRO',
  SI: 'SLO',
  SLO: 'SLO',
  SVN: 'SLO',
  SLOVENIA: 'SLO',
  MK: 'MKD',
  MKD: 'MKD',
  RS: 'SRB',
  SRB: 'SRB',
  SERBIA: 'SRB',
  RO: 'ROU',
  ROU: 'ROU',
  ROMANIA: 'ROU',
};

const IBERIAN_COUNTRIES = new Set(['ESP', 'POR']);
const POLISH_COUNTRIES = new Set(['POL']);
const BALKAN_CENTRAL_COUNTRIES = new Set(['HUN', 'CRO', 'SLO', 'MKD', 'SRB', 'ROU']);
const LIGHT_ULTRA_COUNTRIES = new Set(['FRA', 'ITA']);
const CLASSIC_SEATED_COUNTRIES = new Set(['GER', 'DEN', 'SWE', 'NOR', 'ISL', 'FIN', 'AUT', 'SUI', 'NED']);

export function normalizeUltraCountryCode(country?: string | null): string {
  if (!country || typeof country !== 'string') return 'GER';
  const cleaned = country.trim().toUpperCase();
  if (!cleaned) return 'GER';
  return COUNTRY_ALIASES[cleaned] || cleaned;
}

/**
 * Resolves the authentic regional handball supporter culture for a given country.
 *
 * - Spain (ESP) & Portugal (POR): compact mini-ultra section (~30-40 fans max)
 *   behind the goal with waving flags and overhead club scarves.
 * - Poland (POL): modestly smaller ultra pocket (~15-22 fans max) — noticeably a tiny bit
 *   more than Germany/Nordic, clearly smaller than Spain/Portugal.
 * - Germany (GER) & Nordic countries (DEN, SWE, NOR, ISL, FIN): classic seated arena
 *   culture where behind-the-goal ultra flag/scarf sections are not common (0 by default).
 */
export function resolveRegionalUltraProfile(params: {
  country?: string | null;
  fanStrategy?: FanStrategy | string;
  stakesBoost?: number;
}): RegionalUltraProfile {
  const countryCode = normalizeUltraCountryCode(params.country);
  const strat = (params.fanStrategy || 'balanced') as FanStrategy;
  const bigMatchLift = (params.stakesBoost ?? 0) >= 0.45 ? 2 : 0;
  const strategyDelta = strat === 'ultras' ? 4 : strat === 'corporate' ? -4 : 0;

  if (IBERIAN_COUNTRIES.has(countryCode)) {
    const hardMaxFans = 40;
    const targetMaxFans = Math.max(28, Math.min(hardMaxFans, 34 + strategyDelta + bigMatchLift));
    return {
      countryCode,
      tier: 'iberian_mini_ultra',
      hasMiniUltraSection: true,
      targetMaxFans,
      hardMaxFans,
      flagShareInUltra: 0.27,
      scarfShareInUltra: 0.52,
      awayPocketMaxFlags: 4,
      awayPocketMaxScarves: 6,
      bannerWidthMeters: 6.8,
      chantEnergyMultiplier: 1.24,
    };
  }

  if (BALKAN_CENTRAL_COUNTRIES.has(countryCode)) {
    const hardMaxFans = 36;
    const targetMaxFans = Math.max(24, Math.min(hardMaxFans, 28 + strategyDelta + bigMatchLift));
    return {
      countryCode,
      tier: 'balkan_central_mini_ultra',
      hasMiniUltraSection: true,
      targetMaxFans,
      hardMaxFans,
      flagShareInUltra: 0.24,
      scarfShareInUltra: 0.45,
      awayPocketMaxFlags: 3,
      awayPocketMaxScarves: 5,
      bannerWidthMeters: 6.0,
      chantEnergyMultiplier: 1.2,
    };
  }

  if (POLISH_COUNTRIES.has(countryCode)) {
    const hardMaxFans = 22;
    const targetMaxFans = Math.max(12, Math.min(hardMaxFans, 16 + Math.round(strategyDelta * 0.75) + (bigMatchLift > 0 ? 1 : 0)));
    return {
      countryCode,
      tier: 'polish_modest_ultra',
      hasMiniUltraSection: true,
      targetMaxFans,
      hardMaxFans,
      flagShareInUltra: 0.22,
      scarfShareInUltra: 0.42,
      awayPocketMaxFlags: 2,
      awayPocketMaxScarves: 3,
      bannerWidthMeters: 4.2,
      chantEnergyMultiplier: 1.12,
    };
  }

  if (LIGHT_ULTRA_COUNTRIES.has(countryCode)) {
    const hardMaxFans = 20;
    const targetMaxFans = Math.max(10, Math.min(hardMaxFans, 14 + Math.round(strategyDelta * 0.5)));
    return {
      countryCode,
      tier: 'french_light_ultra',
      hasMiniUltraSection: true,
      targetMaxFans,
      hardMaxFans,
      flagShareInUltra: 0.18,
      scarfShareInUltra: 0.34,
      awayPocketMaxFlags: 2,
      awayPocketMaxScarves: 3,
      bannerWidthMeters: 3.8,
      chantEnergyMultiplier: 1.08,
    };
  }

  // Germany, Nordic countries (DEN, SWE, NOR, ISL, FIN), AUT, SUI, NED & fallback:
  // Classic seated European handball crowd without a behind-the-goal ultra flag/scarf bloc.
  const normalizedClassic = CLASSIC_SEATED_COUNTRIES.has(countryCode) ? countryCode : countryCode;
  return {
    countryCode: normalizedClassic,
    tier: 'classic_seated',
    hasMiniUltraSection: false,
    targetMaxFans: 0,
    hardMaxFans: 0,
    flagShareInUltra: 0,
    scarfShareInUltra: 0,
    awayPocketMaxFlags: 0,
    awayPocketMaxScarves: 0,
    bannerWidthMeters: 0,
    chantEnergyMultiplier: 1.0,
  };
}

export interface SpatialSeatRecord {
  x: number;
  y: number;
  z: number;
  rotY: number;
  seat: RankableArenaSeat;
}

export interface MiniUltraClusterSelection {
  seatIds: Set<number>;
  targetCount: number;
  /** Bounds of the selected pocket for placing a tightly fitted behind-goal banner/rail */
  bounds: {
    frontX: number;
    frontY: number;
    centerZ: number;
    widthZ: number;
  } | null;
}

/**
 * Selects a tight, cohesive behind-the-goal pocket of occupied lower-tier home seats
 * centered squarely behind the goalposts (z ≈ 0, rows 0..4), strictly capped at
 * `profile.hardMaxFans` (<= 40 for Spain/Portugal, <= 22 for Poland, 0 for Germany/Nordic).
 */
export function selectMiniUltraSeatIds(params: {
  seats: SpatialSeatRecord[];
  assignments: Map<number, RankedSeatAssignment>;
  profile: RegionalUltraProfile;
  occupancyRatio: number;
  /** When true, only considers seats on the West (-X) home end; set false to select on East (+X) visitor end */
  homeSide?: boolean;
}): MiniUltraClusterSelection {
  const { seats, assignments, profile, occupancyRatio, homeSide = true } = params;
  const emptyResult: MiniUltraClusterSelection = { seatIds: new Set<number>(), targetCount: 0, bounds: null };

  if (!profile.hasMiniUltraSection || profile.targetMaxFans <= 0 || occupancyRatio <= 0.001) {
    return emptyResult;
  }

  // Scale gracefully with arena occupancy so sparse crowds have a smaller pocket while full crowds stay capped at 30-40 max
  const attendanceScale = Math.max(0.25, Math.min(1, 0.28 + occupancyRatio * 0.78));
  const desiredCount = Math.min(
    profile.hardMaxFans,
    Math.max(6, Math.round(profile.targetMaxFans * attendanceScale))
  );

  // Collect occupied lower-tier baseline seats behind the target goal
  const candidates: SpatialSeatRecord[] = [];
  for (let i = 0; i < seats.length; i++) {
    const sp = seats[i];
    const assigned = assignments.get(sp.seat.id);
    if (!assigned || !assigned.occupied) continue;
    if (sp.seat.tier !== 'lower' || sp.seat.zone !== 'baseline') continue;
    if (homeSide) {
      if (!sp.seat.isHomeUltrasEnd && sp.x >= 0) continue;
      if (assigned.role === 'away_fan' || assigned.role === 'vip_executive') continue;
    } else {
      if (sp.x <= 0) continue;
      if (assigned.role !== 'away_fan') continue;
    }
    candidates.push(sp);
  }

  if (candidates.length === 0) return emptyResult;

  // Compute ideal compact rectangular pocket proportions (e.g. ~9 wide x 4 deep for 36 fans, ~6 wide x 3 deep for 18 fans)
  const targetRows = desiredCount >= 28 ? 4 : desiredCount >= 14 ? 3 : 2;
  const idealSeatsWide = Math.max(4, desiredCount / targetRows);
  const idealHalfZ = Math.max(1.75, idealSeatsWide * 0.37);

  // Rank candidates by Chebyshev-like distance from the behind-goal pocket center (z = 0, front rows 0..targetRows-1)
  const ranked = candidates
    .map((sp) => {
      const absZ = Math.abs(sp.z);
      const zNorm = absZ / idealHalfZ;
      const rowNorm = (sp.seat.rowIndex + 0.45) / targetRows;
      // Strongly prefer staying inside the compact targetRows x idealHalfZ pocket
      const boxDist = Math.max(zNorm, rowNorm);
      const tieBreak = absZ * 0.025 + sp.seat.rowIndex * 0.04;
      return { sp, score: boxDist + tieBreak };
    })
    .sort((a, b) => (a.score !== b.score ? a.score - b.score : a.sp.seat.id - b.sp.seat.id));

  const pickCount = Math.min(desiredCount, ranked.length);
  const seatIds = new Set<number>();
  let minZ = Infinity;
  let maxZ = -Infinity;
  let frontX = homeSide ? -Infinity : Infinity;
  let frontY = Infinity;

  for (let i = 0; i < pickCount; i++) {
    const sp = ranked[i].sp;
    seatIds.add(sp.seat.id);
    if (sp.z < minZ) minZ = sp.z;
    if (sp.z > maxZ) maxZ = sp.z;
    // Front-most seat is closest to court (highest x on West -X end, lowest x on East +X end)
    if (homeSide ? sp.x > frontX : sp.x < frontX) {
      frontX = sp.x;
    }
    if (sp.y < frontY) frontY = sp.y;
  }

  return {
    seatIds,
    targetCount: pickCount,
    bounds:
      pickCount > 0
        ? {
            frontX,
            frontY,
            centerZ: (minZ + maxZ) * 0.5,
            widthZ: Math.max(2.4, Math.min(profile.bannerWidthMeters, maxZ - minZ + 0.9)),
          }
        : null,
  };
}

export interface MiniUltraPropAssignment {
  hasFlag: boolean;
  hasScarf: boolean;
}

/**
 * Deterministically assigns either a waving pole flag OR an overhead club scarf (never both!)
 * to a supporter inside the mini-ultra pocket, matching the regional profile's exact ratios.
 */
export function assignMiniUltraFanProp(
  seatId: number,
  profile: RegionalUltraProfile,
  showCrowdFlags: boolean
): MiniUltraPropAssignment {
  if (!profile.hasMiniUltraSection) {
    return { hasFlag: false, hasScarf: false };
  }
  const h = (((seatId * 2654435761) ^ 0x9e3779b9) >>> 0) % 1000;
  const roll = h / 1000;
  if (showCrowdFlags && roll < profile.flagShareInUltra) {
    return { hasFlag: true, hasScarf: false };
  }
  if (roll < profile.flagShareInUltra + profile.scarfShareInUltra) {
    return { hasFlag: false, hasScarf: true };
  }
  return { hasFlag: false, hasScarf: false };
}
