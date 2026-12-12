import {
  Club,
  ClubKitDesign,
  ClubKitsConfig,
  GameState,
  KitCollarStyle,
  KitMakerDeal,
  KitPatternId,
} from '../types';
import { getCountryMult, getLeagueScaledVal } from '../data/gameConstants';
import { resolveActiveSponsorBrands } from './sponsorBranding';

export type KitMakerMarkStyle =
  | 'chevrons'
  | 'wings'
  | 'diamond'
  | 'star_arc'
  | 'prism'
  | 'stripes'
  | 'hex'
  | 'crest';

export interface KitMakerSpec {
  id: string;
  fictionalName: string;
  realName: string;
  origin: string;
  tagline: string;
  markStyle: KitMakerMarkStyle;
  accentHex: string;
  payoutMultiplier: number;
  merchBoostPct: number;
  minReputation: number;
  signaturePattern: KitPatternId;
}

export interface KitMakerOffer {
  maker: KitMakerSpec;
  displayName: string;
  annualPayout: number;
  merchBoostPct: number;
  eligible: boolean;
  lockedReason?: string;
}

export const KIT_PATTERN_LIST: { id: KitPatternId; label: string; subtitle: string }[] = [
  { id: 'classic_solid', label: 'Classic Solid', subtitle: 'Clean club front with contrast trim' },
  { id: 'side_panels', label: 'Side Panels', subtitle: 'Sculpted athletic torso side panels' },
  { id: 'vertical_stripes', label: 'Heritage Stripes', subtitle: 'Traditional vertical club bars' },
  { id: 'diagonal_sash', label: 'Continental Sash', subtitle: 'Bold diagonal chest band' },
  { id: 'nordic_chevrons', label: 'Nordic Chevrons', subtitle: 'Layered handball V-chevrons' },
  { id: 'hoops', label: 'Arena Hoops', subtitle: 'Horizontal championship bands' },
  { id: 'split_halves', label: 'Club Halves', subtitle: 'Two-tone split heritage torso' },
];

export const KIT_COLLAR_LIST: { id: KitCollarStyle; label: string }[] = [
  { id: 'v_neck', label: 'V-Neck' },
  { id: 'crew', label: 'Crew Neck' },
  { id: 'polo', label: 'Retro Collar' },
];

export const KIT_MAKER_CATALOG: KitMakerSpec[] = [
  {
    id: 'nordic_chevron',
    fictionalName: 'KRONVIK',
    realName: 'hummel',
    origin: 'DEN',
    tagline: 'Heritage handball knitwear & iconic shoulder chevrons',
    markStyle: 'chevrons',
    accentHex: '#FACC15',
    payoutMultiplier: 1.05,
    merchBoostPct: 12,
    minReputation: 0,
    signaturePattern: 'nordic_chevrons',
  },
  {
    id: 'handball_wing',
    fictionalName: 'KREISWERK',
    realName: 'Kempa',
    origin: 'GER',
    tagline: 'Pure handball engineering built for high-tempo 6m battles',
    markStyle: 'wings',
    accentHex: '#38BDF8',
    payoutMultiplier: 1.08,
    merchBoostPct: 14,
    minReputation: 0,
    signaturePattern: 'diagonal_sash',
  },
  {
    id: 'alpine_diamond',
    fictionalName: 'VALKYR SPORT',
    realName: 'Erima',
    origin: 'GER',
    tagline: 'Durable teamwear craft with bold club contrast panels',
    markStyle: 'diamond',
    accentHex: '#EF4444',
    payoutMultiplier: 0.96,
    merchBoostPct: 9,
    minReputation: 0,
    signaturePattern: 'classic_solid',
  },
  {
    id: 'baltic_star',
    fictionalName: 'NORDIC FORCE',
    realName: 'SELECT',
    origin: 'DEN',
    tagline: 'Scandinavian court precision & lightweight pro mesh',
    markStyle: 'star_arc',
    accentHex: '#22C55E',
    payoutMultiplier: 1.0,
    merchBoostPct: 10,
    minReputation: 0,
    signaturePattern: 'hoops',
  },
  {
    id: 'swedish_hex',
    fictionalName: 'SOLARIS ATHLETICA',
    realName: 'Craft',
    origin: 'SWE',
    tagline: 'Minimalist Nordic performance fabric & ergonomic seams',
    markStyle: 'hex',
    accentHex: '#F97316',
    payoutMultiplier: 1.12,
    merchBoostPct: 15,
    minReputation: 38,
    signaturePattern: 'split_halves',
  },
  {
    id: 'continental_crest',
    fictionalName: 'VELOCE PRO',
    realName: 'Macron',
    origin: 'ITA',
    tagline: 'Bespoke European tailored collars & jacquard patterns',
    markStyle: 'crest',
    accentHex: '#A855F7',
    payoutMultiplier: 1.16,
    merchBoostPct: 16,
    minReputation: 48,
    signaturePattern: 'vertical_stripes',
  },
  {
    id: 'cat_prism',
    fictionalName: 'AEROPEAK',
    realName: 'PUMA',
    origin: 'GER',
    tagline: 'Global athletic showcase with elite matchday merch reach',
    markStyle: 'prism',
    accentHex: '#EAB308',
    payoutMultiplier: 1.28,
    merchBoostPct: 22,
    minReputation: 64,
    signaturePattern: 'diagonal_sash',
  },
  {
    id: 'three_bars',
    fictionalName: 'APEX THREE',
    realName: 'adidas',
    origin: 'GER',
    tagline: 'Tier-1 global flagship kit partnership for title contenders',
    markStyle: 'stripes',
    accentHex: '#FFFFFF',
    payoutMultiplier: 1.38,
    merchBoostPct: 26,
    minReputation: 74,
    signaturePattern: 'vertical_stripes',
  },
];

export function normalizeKitHex(raw?: string, fallback = '#1D4ED8'): string {
  if (!raw || typeof raw !== 'string') return fallback;
  const clean = raw.trim().replace(/^#/, '');
  if (/^[0-9A-Fa-f]{6}$/.test(clean)) return `#${clean.toUpperCase()}`;
  if (/^[0-9A-Fa-f]{3}$/.test(clean)) {
    return `#${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`.toUpperCase();
  }
  return fallback;
}

export function hexLuminance(hex: string): number {
  const clean = normalizeKitHex(hex, '#1D4ED8').replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

export function colorDistance(hexA: string, hexB: string): number {
  const a = normalizeKitHex(hexA, '#1D4ED8').replace('#', '');
  const b = normalizeKitHex(hexB, '#FFFFFF').replace('#', '');
  const dr = parseInt(a.slice(0, 2), 16) - parseInt(b.slice(0, 2), 16);
  const dg = parseInt(a.slice(2, 4), 16) - parseInt(b.slice(2, 4), 16);
  const db = parseInt(a.slice(4, 6), 16) - parseInt(b.slice(4, 6), 16);
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function hashSeed(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function getKitMakerDisplayName(makerId: string, isModActive: boolean): string {
  const found = KIT_MAKER_CATALOG.find((m) => m.id === makerId);
  if (!found) return isModActive ? 'hummel' : 'KRONVIK';
  return isModActive ? found.realName : found.fictionalName;
}

export function getKitMakerById(makerId?: string | null): KitMakerSpec {
  return (
    KIT_MAKER_CATALOG.find((m) => m.id === makerId) || KIT_MAKER_CATALOG[0]
  );
}

/**
 * Resolves a club's authentic original Home & Away handball kit designs.
 * If the club has saved custom kit designs (`club.kits`), those are respected;
 * otherwise deterministic club-heritage kits are generated from club colors & identity.
 */
export function resolveClubKits(
  club?: Partial<Pick<Club, 'id' | 'name' | 'color' | 'color2' | 'kits'>> | null
): ClubKitsConfig {
  const seed = hashSeed(`${club?.id ?? 0}-${club?.name ?? 'club'}`);
  const rawPrimary = normalizeKitHex(club?.color, '#1D4ED8');
  const rawSecondary = normalizeKitHex(
    club?.color2,
    hexLuminance(rawPrimary) > 0.65 ? '#18191F' : '#FFFFFF'
  );

  const safeSecondary =
    colorDistance(rawPrimary, rawSecondary) < 65
      ? hexLuminance(rawPrimary) > 0.55
        ? '#14161D'
        : '#F8FAFC'
      : rawSecondary;

  const patterns: KitPatternId[] = [
    'classic_solid',
    'vertical_stripes',
    'diagonal_sash',
    'nordic_chevrons',
    'hoops',
    'split_halves',
  ];
  const collars: KitCollarStyle[] = ['v_neck', 'crew', 'polo'];

  const homePrimary = rawPrimary;
  const homeSecondary = safeSecondary;
  const homeLum = hexLuminance(homePrimary);
  const homeAccent = homeLum > 0.62 ? '#14161D' : '#F8FAFC';
  const homeShorts =
    homeLum > 0.72 ? '#181B24' : colorDistance(homePrimary, homeSecondary) > 120 && hexLuminance(homeSecondary) < 0.45 ? homeSecondary : '#141824';

  // Ensure Away Kit always contrasts sharply with Home Kit
  const awayPrimary =
    homeLum < 0.52
      ? '#F7F7F5'
      : '#161C2E';
  const awaySecondary = homePrimary;
  const awayAccent = hexLuminance(awayPrimary) > 0.6 ? '#14161D' : '#F8FAFC';
  const awayShorts = hexLuminance(awayPrimary) > 0.6 ? homePrimary : '#0F1320';

  const defaultHome: ClubKitDesign = {
    pattern: patterns[seed % patterns.length],
    primary: homePrimary,
    secondary: homeSecondary,
    accent: homeAccent,
    shorts: homeShorts,
    collar: collars[seed % collars.length],
  };

  const defaultAway: ClubKitDesign = {
    pattern: patterns[(seed + 2) % patterns.length],
    primary: awayPrimary,
    secondary: awaySecondary,
    accent: awayAccent,
    shorts: awayShorts,
    collar: collars[(seed + 1) % collars.length],
  };

  const savedHome = club?.kits?.home;
  const savedAway = club?.kits?.away;

  return {
    home: savedHome
      ? {
          pattern: savedHome.pattern || defaultHome.pattern,
          primary: normalizeKitHex(savedHome.primary, defaultHome.primary),
          secondary: normalizeKitHex(savedHome.secondary, defaultHome.secondary),
          accent: normalizeKitHex(savedHome.accent, defaultHome.accent),
          shorts: normalizeKitHex(savedHome.shorts, defaultHome.shorts),
          collar: savedHome.collar || defaultHome.collar,
        }
      : defaultHome,
    away: savedAway
      ? {
          pattern: savedAway.pattern || defaultAway.pattern,
          primary: normalizeKitHex(savedAway.primary, defaultAway.primary),
          secondary: normalizeKitHex(savedAway.secondary, defaultAway.secondary),
          accent: normalizeKitHex(savedAway.accent, defaultAway.accent),
          shorts: normalizeKitHex(savedAway.shorts, defaultAway.shorts),
          collar: savedAway.collar || defaultAway.collar,
        }
      : defaultAway,
  };
}

/**
 * Resolves clash-free kits for a live or previewed Home/Away match.
 * The host club always wears its Home Kit; the visiting club wears its Away Kit
 * (or switches to a clean high-contrast alternate if the Away Kit clashes with the host).
 */
export function resolveMatchupKits(params: {
  userClub?: Partial<Pick<Club, 'id' | 'name' | 'color' | 'color2' | 'kits'>> | null;
  opponentClub?: Partial<Pick<Club, 'id' | 'name' | 'color' | 'color2' | 'kits'>> | null;
  isUserHome: boolean;
}): {
  hostKit: ClubKitDesign;
  visitorKit: ClubKitDesign;
  userKit: ClubKitDesign;
  opponentKit: ClubKitDesign;
} {
  const userKits = resolveClubKits(params.userClub);
  const oppKits = resolveClubKits(params.opponentClub);

  const hostKit = params.isUserHome ? userKits.home : oppKits.home;
  let visitorKit = params.isUserHome ? oppKits.away : userKits.away;

  // If visitor away kit is too close to host home kit, try visitor home kit or high-contrast fallback
  if (colorDistance(hostKit.primary, visitorKit.primary) < 105) {
    const altCandidate = params.isUserHome ? oppKits.home : userKits.home;
    if (colorDistance(hostKit.primary, altCandidate.primary) >= 115) {
      visitorKit = altCandidate;
    } else {
      const hostLum = hexLuminance(hostKit.primary);
      visitorKit = {
        ...visitorKit,
        primary: hostLum > 0.5 ? '#151B2E' : '#F8FAFC',
        secondary: hostLum > 0.5 ? '#F59E0B' : hostKit.primary,
        accent: hostLum > 0.5 ? '#FFFFFF' : '#14161D',
        shorts: hostLum > 0.5 ? '#0F1422' : '#1E293B',
      };
    }
  }

  return {
    hostKit,
    visitorKit,
    userKit: params.isUserHome ? hostKit : visitorKit,
    opponentKit: params.isUserHome ? visitorKit : hostKit,
  };
}

/**
 * Generates dynamic technical Kit Maker contract offers scaled by tier, country, and reputation.
 */
export function getKitMakerOffers(
  state: Pick<GameState, 'club' | 'reputation'> | null | undefined,
  isModActive: boolean
): KitMakerOffer[] {
  const tier = state?.club?.tier || 1;
  const country = state?.club?.country || 'GER';
  const rep = Math.round(state?.reputation ?? 50);
  const fanBase = state?.club?.fanBase || 2000;

  const baseScale = getLeagueScaledVal(tier, 95000, country);
  const countryMult = Math.max(0.55, getCountryMult(country));
  const repMult = 0.78 + Math.min(100, Math.max(0, rep)) * 0.0065;
  const fanMult = 0.9 + Math.min(0.65, Math.log10(Math.max(100, fanBase) / 500) * 0.22);
  const roundStep = tier <= 2 ? 2500 : tier === 3 ? 1000 : 250;

  return KIT_MAKER_CATALOG.map((maker) => {
    const rawAnnual = baseScale * maker.payoutMultiplier * repMult * fanMult * Math.sqrt(countryMult);
    const annualPayout = Math.max(roundStep, Math.round(rawAnnual / roundStep) * roundStep);
    const eligible = rep >= maker.minReputation;
    return {
      maker,
      displayName: isModActive ? maker.realName : maker.fictionalName,
      annualPayout,
      merchBoostPct: maker.merchBoostPct,
      eligible,
      lockedReason: eligible ? undefined : `Requires ${maker.minReputation}+ Reputation`,
    };
  });
}

export function calculateKitMakerContractAnnualPayout(
  baseAnnualPayout: number,
  contractYears: 2 | 3 | 4,
  tier: number
): number {
  const termMult = contractYears === 4 ? 1.12 : contractYears === 2 ? 0.93 : 1.0;
  const roundStep = tier <= 2 ? 2500 : tier === 3 ? 1000 : 250;
  return Math.max(roundStep, Math.round((baseAnnualPayout * termMult) / roundStep) * roundStep);
}

export function resolveActiveKitMaker(
  state: Pick<GameState, 'kitMakerDeal' | 'club'> | null | undefined,
  isModActive: boolean
): {
  deal: KitMakerDeal | null;
  maker: KitMakerSpec;
  displayName: string;
  isSigned: boolean;
} {
  if (state?.kitMakerDeal && state.kitMakerDeal.yearsRemaining > 0) {
    const maker = getKitMakerById(state.kitMakerDeal.makerId);
    return {
      deal: state.kitMakerDeal,
      maker,
      displayName: isModActive ? maker.realName : maker.fictionalName,
      isSigned: true,
    };
  }
  const seed = hashSeed(`${state?.club?.id ?? 0}-${state?.club?.name ?? 'club'}`);
  const fallbackMaker = KIT_MAKER_CATALOG[seed % 4];
  return {
    deal: null,
    maker: fallbackMaker,
    displayName: isModActive ? fallbackMaker.realName : fallbackMaker.fictionalName,
    isSigned: false,
  };
}

/**
 * Returns the primary shirt sponsor brand name to print on the club's match jerseys.
 */
export function resolveActiveShirtSponsor(
  state?: Pick<GameState, 'year' | 'seasonSponsorDeals' | 'seasonSponsorDealsYear' | 'namingRightsDeal'> | null
): { brandName: string; tierTag: string } | null {
  const brands = resolveActiveSponsorBrands(state);
  if (brands.length === 0) return null;
  return {
    brandName: brands[0].name,
    tierTag: brands[0].tierTag,
  };
}

const RANDOM_KIT_PALETTES: Array<{ primary: string; secondary: string; accent: string }> = [
  { primary: '#D92B2B', secondary: '#FFFFFF', accent: '#111827' },
  { primary: '#1D4ED8', secondary: '#F8FAFC', accent: '#F59E0B' },
  { primary: '#0F766E', secondary: '#F0FDFA', accent: '#FACC15' },
  { primary: '#111827', secondary: '#F59E0B', accent: '#FFFFFF' },
  { primary: '#7C3AED', secondary: '#F5F3FF', accent: '#22D3EE' },
  { primary: '#EA580C', secondary: '#FFF7ED', accent: '#1E293B' },
  { primary: '#15803D', secondary: '#F0FDF4', accent: '#FDE047' },
  { primary: '#991B1B', secondary: '#FEF2F2', accent: '#D4AF37' },
  { primary: '#0F172A', secondary: '#38BDF8', accent: '#F8FAFC' },
  { primary: '#F8FAFC', secondary: '#1E3A8A', accent: '#DC2626' },
];

/**
 * Generates a fresh, high-contrast handball kit design for the Kit Designer Randomize action.
 */
export function randomizeClubKit(
  variant: 'home' | 'away',
  seedInput?: number
): ClubKitDesign {
  const seed = Math.abs(Math.floor(seedInput ?? Math.random() * 100000));
  const palette = RANDOM_KIT_PALETTES[seed % RANDOM_KIT_PALETTES.length];
  const pattern = KIT_PATTERN_LIST[(seed >> 2) % KIT_PATTERN_LIST.length].id;
  const collarStyles: ClubKitDesign['collar'][] = ['crew', 'v_neck', 'polo'];
  const collar = collarStyles[(seed >> 5) % collarStyles.length];

  if (variant === 'away') {
    return {
      primary: '#F8FAFC',
      secondary: palette.primary,
      accent: palette.accent,
      shorts: palette.primary,
      pattern,
      collar,
    };
  }
  return {
    primary: palette.primary,
    secondary: palette.secondary,
    accent: palette.accent,
    shorts: palette.primary === '#F8FAFC' ? palette.secondary : '#111827',
    pattern,
    collar,
  };
}

