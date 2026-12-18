import { getMaxTier, isReserveClub, normalizeCountry } from '../data/gameConstants';

export type StandingZoneType =
  | 'champion'
  | 'champions_league'
  | 'european_league'
  | 'european_cup'
  | 'promotion'
  | 'promotion_playoff'
  | 'relegation_playoff'
  | 'relegation'
  | 'none';

export interface StandingZoneMeta {
  zone: StandingZoneType;
  code: string;
  label: string;
  shortLabel: string;
  /** Light Courtside UI badge classes (non-user row) */
  badgeLightClass: string;
  /** Dark surface / highlighted user row badge classes */
  badgeDarkClass: string;
  /** Subtle row wash on Courtside light table */
  rowTintLightClass: string;
  /** Crisp indicator dot/swatch color */
  swatchClass: string;
}

const EXCLUDED_ECL_COUNTRIES = new Set(['GER', 'ESP', 'HUN', 'POR']);
const PROMOTION_PLAYOFF_COUNTRIES = new Set(['ENG', 'USA', 'SCO']);

export const STANDING_ZONE_STYLES: Record<StandingZoneType, StandingZoneMeta> = {
  champion: {
    zone: 'champion',
    code: 'C',
    label: 'Champion',
    shortLabel: 'Title',
    badgeLightClass: 'bg-[#FEF3C7] text-[#B45309] ring-1 ring-inset ring-[#F59E0B]/35',
    badgeDarkClass: 'bg-[#F59E0B] text-[#14161D]',
    rowTintLightClass: 'bg-[#FFFDF5]',
    swatchClass: 'bg-[#D97706]',
  },
  champions_league: {
    zone: 'champions_league',
    code: 'CL',
    label: 'EHF Champions League',
    shortLabel: 'EHF CL',
    badgeLightClass: 'bg-[#E0F2FE] text-[#0369A1] ring-1 ring-inset ring-[#0284C7]/30',
    badgeDarkClass: 'bg-[#38BDF8] text-[#0C1220]',
    rowTintLightClass: 'bg-[#F5FAFF]',
    swatchClass: 'bg-[#0284C7]',
  },
  european_league: {
    zone: 'european_league',
    code: 'EL',
    label: 'EHF European League',
    shortLabel: 'EHF EL',
    badgeLightClass: 'bg-[#EEF2FF] text-[#4338CA] ring-1 ring-inset ring-[#6366F1]/28',
    badgeDarkClass: 'bg-[#818CF8] text-[#0C1220]',
    rowTintLightClass: 'bg-[#F8F9FF]',
    swatchClass: 'bg-[#4F46E5]',
  },
  european_cup: {
    zone: 'european_cup',
    code: 'EC',
    label: 'EHF European Cup',
    shortLabel: 'EHF Cup',
    badgeLightClass: 'bg-[#CCFBF1] text-[#0F766E] ring-1 ring-inset ring-[#14B8A6]/30',
    badgeDarkClass: 'bg-[#2DD4BF] text-[#0B1717]',
    rowTintLightClass: 'bg-[#F4FDFB]',
    swatchClass: 'bg-[#0D9488]',
  },
  promotion: {
    zone: 'promotion',
    code: 'P',
    label: 'Direct Promotion',
    shortLabel: 'Promo',
    badgeLightClass: 'bg-[#DCFCE7] text-[#15803D] ring-1 ring-inset ring-[#22C55E]/30',
    badgeDarkClass: 'bg-[#34D399] text-[#0A1A13]',
    rowTintLightClass: 'bg-[#F5FDF7]',
    swatchClass: 'bg-[#16A34A]',
  },
  promotion_playoff: {
    zone: 'promotion_playoff',
    code: 'PO',
    label: 'Promotion Playoff',
    shortLabel: 'Promo PO',
    badgeLightClass: 'bg-[#E0F2FE] text-[#0369A1] ring-1 ring-inset ring-[#0284C7]/28',
    badgeDarkClass: 'bg-[#38BDF8] text-[#0C1220]',
    rowTintLightClass: 'bg-[#F5FAFF]',
    swatchClass: 'bg-[#0284C7]',
  },
  relegation_playoff: {
    zone: 'relegation_playoff',
    code: 'RPO',
    label: 'Relegation Playoff',
    shortLabel: 'Rel. PO',
    badgeLightClass: 'bg-[#FFEDD5] text-[#C2410C] ring-1 ring-inset ring-[#F97316]/30',
    badgeDarkClass: 'bg-[#FB923C] text-[#1C1008]',
    rowTintLightClass: 'bg-[#FFF9F4]',
    swatchClass: 'bg-[#EA580C]',
  },
  relegation: {
    zone: 'relegation',
    code: 'R',
    label: 'Relegation Zone',
    shortLabel: 'Releg.',
    badgeLightClass: 'bg-[#FEE2E2] text-[#BE123C] ring-1 ring-inset ring-[#F43F5E]/30',
    badgeDarkClass: 'bg-[#FB7185] text-[#1C0B0F]',
    rowTintLightClass: 'bg-[#FFF6F6]',
    swatchClass: 'bg-[#DC2626]',
  },
  none: {
    zone: 'none',
    code: '',
    label: 'Mid-Table',
    shortLabel: '',
    badgeLightClass: 'text-[#686D7B]',
    badgeDarkClass: 'text-white',
    rowTintLightClass: '',
    swatchClass: 'bg-transparent',
  },
};

export interface StandingZoneInput {
  pos: number;
  leagueSize: number;
  tier: number;
  country: string;
  clubName?: string;
  statusMarker?: string;
}

/**
 * Resolves the exact competitive zone (Championship, EHF CL/EL/Cup, Promotion,
 * Promotion Playoff, Relegation Playoff, or Direct Relegation) for a league table row.
 * Matches the simulation rules in useGameStore.ts and leagueTableGenerator.ts.
 */
export function resolveStandingZone(input: StandingZoneInput): StandingZoneType {
  const { pos, leagueSize, tier, country, clubName, statusMarker } = input;
  if (!pos || pos < 1 || !leagueSize || leagueSize < 2) return 'none';

  const normCountry = normalizeCountry(country || 'GER');
  const maxTier = getMaxTier(normCountry);
  const isTier1 = tier === 1;
  const isMaxTier = tier >= maxTier;
  const isReserve = Boolean(clubName && isReserveClub(clubName));
  const isReservePromoBarred = isReserve && tier === 2;

  const relegationThreshold = Math.max(2, leagueSize - 1);
  const relegationPlayoffPos = !isMaxTier && leagueSize >= 6 ? relegationThreshold - 1 : -1;

  // Explicit status markers from finalized/decided tables take precedence for playoffs/relegation
  if (statusMarker === 'C' || pos === 1) {
    return 'champion';
  }

  if (!isMaxTier && (statusMarker === 'R' || pos >= relegationThreshold)) {
    return 'relegation';
  }

  if (!isMaxTier && relegationPlayoffPos > 0 && pos === relegationPlayoffPos) {
    return 'relegation_playoff';
  }

  if (isTier1) {
    if (isReserve) return 'none';
    if (pos === 2) return 'champions_league';
    if (pos >= 3 && pos <= 5) return 'european_league';
    if (pos === 6 && !EXCLUDED_ECL_COUNTRIES.has(normCountry)) {
      return 'european_cup';
    }
    if (statusMarker === 'Q') return 'european_league';
    return 'none';
  }

  // Lower divisions (Tier 2+)
  if (isReservePromoBarred) return 'none';
  if (statusMarker === 'P' || pos === 2) {
    return 'promotion';
  }
  const hasExtendedPlayoffs = PROMOTION_PLAYOFF_COUNTRIES.has(normCountry);
  if (statusMarker === 'PO' || pos === 3 || (hasExtendedPlayoffs && pos >= 3 && pos <= 6)) {
    return 'promotion_playoff';
  }

  return 'none';
}

export interface StandingLegendItem {
  zone: StandingZoneType;
  label: string;
  shortLabel: string;
  swatchClass: string;
  badgeLightClass: string;
}

/**
 * Returns the compact ordered legend entries relevant to a specific tier, country, and league size.
 */
export function getStandingZoneLegend(
  tier: number,
  country: string,
  leagueSize: number
): StandingLegendItem[] {
  const normCountry = normalizeCountry(country || 'GER');
  const maxTier = getMaxTier(normCountry);
  const isTier1 = tier === 1;
  const isMaxTier = tier >= maxTier;

  const zones: StandingZoneType[] = ['champion'];

  if (isTier1) {
    zones.push('champions_league', 'european_league');
    if (!EXCLUDED_ECL_COUNTRIES.has(normCountry) && leagueSize >= 6) {
      zones.push('european_cup');
    }
  } else {
    zones.push('promotion', 'promotion_playoff');
  }

  if (!isMaxTier && leagueSize >= 6) {
    zones.push('relegation_playoff');
  }
  if (!isMaxTier) {
    zones.push('relegation');
  }

  return zones.map((z) => {
    const meta = STANDING_ZONE_STYLES[z];
    return {
      zone: z,
      label: z === 'champion' && isTier1 ? 'Title & EHF CL' : z === 'champion' ? 'Title & Promo' : meta.label,
      shortLabel: meta.shortLabel,
      swatchClass: meta.swatchClass,
      badgeLightClass: meta.badgeLightClass,
    };
  });
}
