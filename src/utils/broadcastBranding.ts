import type { BroadcastingPackage } from '../data/broadcastingPackages';
import type { CompetitionLogoKind } from '../data/competitionLogos';

export type BroadcastMatchCategory =
  | 'ehf_cl'
  | 'ehf_el'
  | 'ehf_ec'
  | 'ehf_supercup'
  | 'ihf_super_globe'
  | 'domestic_supercup'
  | 'domestic_cup'
  | 'regional_cup'
  | 'decision_day'
  | 'promotion_playoff'
  | 'relegation_playoff'
  | 'league_sim';

export interface MatchBroadcastThemeInput {
  matchType?: string;
  country?: string;
  tier?: number;
  cupName?: string;
  title?: string;
  subtitle?: string;
  isEuroMatch?: boolean;
  isIhfMatch?: boolean;
  isRelegationBattle?: boolean;
  isDecisionDay?: boolean;
  isAmateurCup?: boolean;
  broadcastPackage?: Pick<
    BroadcastingPackage,
    'primaryColor' | 'accentColor' | 'networkName' | 'nationalCupName' | 'regionalCupName' | 'logoKey'
  > | null;
}

export interface MatchBroadcastTheme {
  category: BroadcastMatchCategory;
  competitionLogoKind: CompetitionLogoKind;
  competitionLabel: string;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  badgeBg: string;
  badgeBorder: string;
  badgeTextHex: string;
  cardBorder: string;
  cardGlow: string;
  headerWash: string;
  topHairlineGradient: string;
  progressGradient: string;
  ctaGradient: string;
  ctaTextHex: string;
  arenaJumbotronAccentHex: string;
}

const HEX_PATTERN = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

export function parseHexRgb(hex?: string | null): [number, number, number] | null {
  if (!hex || typeof hex !== 'string') return null;
  const trimmed = hex.trim();
  if (!HEX_PATTERN.test(trimmed)) return null;
  const raw = trimmed.slice(1);
  if (raw.length === 3) {
    return [
      parseInt(raw[0] + raw[0], 16),
      parseInt(raw[1] + raw[1], 16),
      parseInt(raw[2] + raw[2], 16),
    ];
  }
  return [
    parseInt(raw.slice(0, 2), 16),
    parseInt(raw.slice(2, 4), 16),
    parseInt(raw.slice(4, 6), 16),
  ];
}

export function getRelativeLuminance(hex?: string | null): number {
  const rgb = parseHexRgb(hex);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function hexToRgba(hex: string, alpha: number): string {
  const rgb = parseHexRgb(hex) ?? [56, 189, 248];
  const clamped = Math.max(0, Math.min(1, alpha));
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${clamped})`;
}

function liftHexLuminance(hex: string, mixRatio: number): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return '#38bdf8';
  const [r, g, b] = rgb.map((v) => Math.round(v + (255 - v) * mixRatio));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

/**
 * Ensures any broadcaster or competition color stays clearly visible against dark
 * broadcast UI surfaces (#07080d - #12151f). Dark primaries such as Sport TV (#0a0a0c),
 * ARD navy (#002d62), or ZDF charcoal (#1f2937) are promoted to their luminous accent
 * or lifted cleanly while preserving hue identity.
 */
export function ensureReadableBroadcastAccent(
  candidateHex?: string | null,
  fallbackHex = '#38bdf8',
  minLuminance = 0.14
): string {
  const validCandidate = parseHexRgb(candidateHex) ? candidateHex!.trim() : null;
  const validFallback = parseHexRgb(fallbackHex) ? fallbackHex.trim() : '#38bdf8';

  if (validCandidate) {
    const lum = getRelativeLuminance(validCandidate);
    if (lum >= minLuminance) return validCandidate;
    // Near-black / charcoal (e.g. Sport TV #0a0a0c or #1f2937): switch directly to luminous fallback
    if (lum < 0.035 && getRelativeLuminance(validFallback) >= minLuminance) {
      return validFallback;
    }
    // Deep saturated navy/maroon (e.g. ARD #002d62, France TV #001b69): lift brightness preserving hue
    const lifted = liftHexLuminance(validCandidate, 0.36);
    if (getRelativeLuminance(lifted) >= minLuminance) return lifted;
  }

  if (getRelativeLuminance(validFallback) >= minLuminance) {
    return validFallback;
  }
  return liftHexLuminance(validFallback, 0.4);
}

export function pickReadableButtonTextHex(bgHex: string): string {
  return getRelativeLuminance(bgHex) > 0.42 ? '#090d16' : '#ffffff';
}

function detectCategory(input: MatchBroadcastThemeInput): BroadcastMatchCategory {
  const type = (input.matchType || '').toLowerCase();
  const text = `${input.cupName || ''} ${input.title || ''} ${input.subtitle || ''}`.toLowerCase();

  if (
    input.isIhfMatch ||
    type === 'ihf_super_globe' ||
    type === 'super_globe' ||
    text.includes('super globe') ||
    text.includes('club world') ||
    text.includes('ihf')
  ) {
    return 'ihf_super_globe';
  }

  if (
    type === 'ehf_supercup' ||
    type === 'euro_supercup' ||
    (text.includes('european') && text.includes('supercup')) ||
    (text.includes('ehf') && text.includes('supercup'))
  ) {
    return 'ehf_supercup';
  }

  if (
    type === 'cl' ||
    type === 'ehf_cl' ||
    type === 'champions_league' ||
    text.includes('champions league') ||
    text.includes('ehf final4') ||
    text.includes('final4 cologne') ||
    text.includes('liga mistrzów') ||
    text.includes('bajnokok ligája')
  ) {
    return 'ehf_cl';
  }

  if (
    type === 'el' ||
    type === 'ehf_el' ||
    type === 'european_league' ||
    text.includes('european league') ||
    text.includes('európa-liga') ||
    text.includes('liga europejska')
  ) {
    return 'ehf_el';
  }

  if (
    type === 'ecl' ||
    type === 'ehf_ec' ||
    type === 'european_cup' ||
    text.includes('european cup') ||
    (input.isEuroMatch && !text.includes('champions'))
  ) {
    return 'ehf_ec';
  }

  if (input.isEuroMatch) {
    return 'ehf_cl';
  }

  if (
    type === 'domestic_supercup' ||
    type === 'supercup' ||
    text.includes('supercup') ||
    text.includes('super cup') ||
    text.includes('supercopa') ||
    text.includes('trophée des champions')
  ) {
    return 'domestic_supercup';
  }

  if (input.isRelegationBattle || type === 'relegation' || text.includes('relegation')) {
    return 'relegation_playoff';
  }

  if (type === 'promotion' || text.includes('promotion playoff') || text.includes('promotion decider')) {
    return 'promotion_playoff';
  }

  if (
    input.isDecisionDay ||
    type === 'title_decider' ||
    type === 'decision_day' ||
    text.includes('decision day') ||
    text.includes('title decider') ||
    text.includes('championship decider')
  ) {
    return 'decision_day';
  }

  if (
    input.isAmateurCup ||
    type === 'regional_cup' ||
    type === 'amateur_cup' ||
    text.includes('regional cup') ||
    text.includes('amateur cup') ||
    text.includes('amateur')
  ) {
    return 'regional_cup';
  }

  if (
    type.includes('cup') ||
    type === 'dfb' ||
    text.includes('pokal') ||
    text.includes('coupe') ||
    text.includes('copa') ||
    text.includes('taça') ||
    text.includes('kupa') ||
    text.includes('bikar') ||
    text.includes('puchar') ||
    text.includes('cup')
  ) {
    return 'domestic_cup';
  }

  return 'league_sim';
}

function buildTheme(
  category: BroadcastMatchCategory,
  competitionLogoKind: CompetitionLogoKind,
  competitionLabel: string,
  primaryRaw: string,
  secondaryRaw: string,
  accentRaw: string
): MatchBroadcastTheme {
  const primaryHex = ensureReadableBroadcastAccent(primaryRaw, accentRaw, 0.14);
  const accentHex = ensureReadableBroadcastAccent(accentRaw, primaryHex, 0.22);
  const secondaryHex = ensureReadableBroadcastAccent(secondaryRaw, primaryHex, 0.12);
  const ctaTextHex = pickReadableButtonTextHex(primaryHex);

  return {
    category,
    competitionLogoKind,
    competitionLabel,
    primaryHex,
    secondaryHex,
    accentHex,
    badgeBg: hexToRgba(primaryHex, 0.18),
    badgeBorder: hexToRgba(primaryHex, 0.45),
    badgeTextHex: getRelativeLuminance(primaryHex) > 0.32 ? primaryHex : liftHexLuminance(primaryHex, 0.35),
    cardBorder: hexToRgba(primaryHex, 0.42),
    cardGlow: `0 0 72px ${hexToRgba(primaryHex, 0.24)}`,
    headerWash: `linear-gradient(90deg, ${hexToRgba(primaryHex, 0.22)} 0%, ${hexToRgba(secondaryHex, 0.1)} 55%, rgba(12, 13, 18, 0.94) 100%)`,
    topHairlineGradient: `linear-gradient(90deg, transparent 0%, ${primaryHex} 30%, ${accentHex} 70%, transparent 100%)`,
    progressGradient: `linear-gradient(90deg, ${primaryHex} 0%, ${accentHex} 100%)`,
    ctaGradient: `linear-gradient(90deg, ${primaryHex} 0%, ${accentHex} 100%)`,
    ctaTextHex,
    arenaJumbotronAccentHex: primaryHex,
  };
}

export function resolveMatchBroadcastTheme(input: MatchBroadcastThemeInput): MatchBroadcastTheme {
  const category = detectCategory(input);
  const pkg = input.broadcastPackage;
  const pkgPrimary = pkg?.primaryColor || '#2563eb';
  const pkgAccent = pkg?.accentColor || '#38bdf8';

  switch (category) {
    case 'ehf_cl':
      // Official EHF Champions League palette: royal electric blue + ice sky + champions gold
      return buildTheme(
        'ehf_cl',
        'cl',
        input.cupName || 'EHF Champions League',
        '#2563eb',
        '#1d4ed8',
        '#38bdf8'
      );

    case 'ehf_el':
      // Official EHF European League palette: vibrant flame orange + amber glow
      return buildTheme(
        'ehf_el',
        'el',
        input.cupName || 'EHF European League',
        '#f97316',
        '#ea580c',
        '#fbbf24'
      );

    case 'ehf_ec':
      // Official EHF European Cup palette: emerald teal + bright aqua
      return buildTheme(
        'ehf_ec',
        'ecl',
        input.cupName || 'EHF European Cup',
        '#0d9488',
        '#0f766e',
        '#2dd4bf'
      );

    case 'ehf_supercup':
      // EHF European Supercup: royal indigo + imperial gold
      return buildTheme(
        'ehf_supercup',
        'euro_supercup',
        input.cupName || 'EHF European Supercup',
        '#6366f1',
        '#4338ca',
        '#fbbf24'
      );

    case 'ihf_super_globe':
      // IHF Super Globe World Championship: imperial gold + oceanic cyan
      return buildTheme(
        'ihf_super_globe',
        'cwc',
        input.cupName || 'IHF Super Globe',
        '#eab308',
        '#ca8a04',
        '#38bdf8'
      );

    case 'domestic_supercup': {
      const basePrimary = ensureReadableBroadcastAccent(pkgPrimary, pkgAccent, 0.14);
      return buildTheme(
        'domestic_supercup',
        'supercup',
        input.cupName || 'Domestic Supercup',
        basePrimary,
        '#b45309',
        '#fbbf24'
      );
    }

    case 'domestic_cup': {
      const basePrimary = ensureReadableBroadcastAccent(pkgPrimary, pkgAccent, 0.14);
      const baseAccent = ensureReadableBroadcastAccent(pkgAccent, '#fbbf24', 0.24);
      return buildTheme(
        'domestic_cup',
        'dfb',
        input.cupName || pkg?.nationalCupName || 'National Cup',
        basePrimary,
        pkgAccent,
        baseAccent
      );
    }

    case 'regional_cup': {
      const basePrimary = ensureReadableBroadcastAccent(pkgPrimary, '#0ea5e9', 0.14);
      const baseAccent = ensureReadableBroadcastAccent(pkgAccent, '#38bdf8', 0.24);
      return buildTheme(
        'regional_cup',
        'reg_cup',
        input.cupName || pkg?.regionalCupName || 'Regional Cup',
        basePrimary,
        '#0284c7',
        baseAccent
      );
    }

    case 'relegation_playoff':
      // Relegation danger broadcast palette: high-alert crimson + warning amber
      return buildTheme(
        'relegation_playoff',
        (input.tier ?? 1) > 1 ? 'lower' : 'league',
        input.cupName || 'Relegation Playoff',
        '#ef4444',
        '#b91c1c',
        '#f59e0b'
      );

    case 'promotion_playoff':
      // Promotion chase palette: championship emerald + bright mint
      return buildTheme(
        'promotion_playoff',
        (input.tier ?? 2) > 1 ? 'lower' : 'league',
        input.cupName || 'Promotion Playoff',
        '#10b981',
        '#059669',
        '#34d399'
      );

    case 'decision_day': {
      // Decision Day matches the country's prime broadcaster primary + championship gold
      const basePrimary = ensureReadableBroadcastAccent(pkgPrimary, '#f59e0b', 0.14);
      return buildTheme(
        'decision_day',
        (input.tier ?? 1) > 1 ? 'lower' : 'league',
        input.cupName || 'Championship Decision Day',
        basePrimary,
        '#d97706',
        '#fbbf24'
      );
    }

    case 'league_sim':
    default: {
      const basePrimary = ensureReadableBroadcastAccent(pkgPrimary, pkgAccent, 0.14);
      const baseAccent = ensureReadableBroadcastAccent(pkgAccent, '#38bdf8', 0.22);
      return buildTheme(
        'league_sim',
        (input.tier ?? 1) > 1 ? 'lower' : 'league',
        input.cupName || 'League Matchday',
        basePrimary,
        pkgAccent,
        baseAccent
      );
    }
  }
}
