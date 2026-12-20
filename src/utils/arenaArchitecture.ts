import type {
  ArenaBoardStyleId,
  ArenaLightingPresetId,
  ArenaRoofOverrideId,
  ArenaVenueCustomConfig,
  Club,
  ClubKitDesign,
  FanStrategy,
} from '../types';
import { normalizeKitHex, resolveClubKits, resolveMatchupKits } from './kitSystem';
import { getClubStartingAttendance } from '../data/realLifeAttendance';
import { calculateMatchdayAttendance } from './attendanceEngine';
import { getOriginalClubArenaProfile } from '../data/tier12OriginalArenas';

export type {
  ArenaBoardStyleId,
  ArenaLightingPresetId,
  ArenaRoofOverrideId,
  ArenaVenueCustomConfig,
  FanStrategy,
};

export interface ArenaColorScheme {
  courtPaintColor: string;
  courtApronColor: string;
  ledRibbonColor: string;
  homeJerseyColor: string;
  homeShortsColor: string;
  awayJerseyColor: string;
  awayShortsColor: string;
  accentHex: string;
}

export type ArenaDesignId =
  | 'chevron_parquet'
  | 'terracotta_courtside'
  | 'club_heritage'
  | 'nordic_birch'
  | 'championship_taraflex'
  | 'bundesliga_navy'
  | 'scandi_mint'
  | 'obsidian_pro'
  | 'championship_gold'
  | 'classic_walnut';

export type ArenaBowlGeometryStyle =
  | 'multi_purpose_bowl'
  | 'collegiate_pavilion'
  | 'civic_coliseum'
  | 'historic_fieldhouse'
  | 'euro_cauldron'
  | 'halo_dome';

export type ArenaInteriorId =
  | 'hexenkessel_cauldron'
  | 'nordic_timber_hall'
  | 'cyber_obsidian_arena'
  | 'mediterranean_palau'
  | 'alpine_glass_pavilion'
  | 'continental_brutalist';

export type ArenaInteriorRoofStyle =
  | 'steel_truss'
  | 'timber_arches'
  | 'led_halo'
  | 'coliseum_vault'
  | 'skylight_grid'
  | 'concrete_ribs';

export type ArenaInteriorWallStyle =
  | 'vomitories'
  | 'timber_slats'
  | 'glass_led_crown'
  | 'colonnade_arches'
  | 'panoramic_glazing'
  | 'monolith_buttress';

export type ArenaInteriorSeatStyle =
  | 'molded'
  | 'timber_frame'
  | 'sleek_bucket'
  | 'classic_shell'
  | 'alpine_ergo'
  | 'terrace_bench';

export interface ArenaInteriorFeatures {
  filledCorners: boolean;
  vipSuites: boolean;
  pressSeats: boolean;
  centerJumbotron: boolean;
  standingTerrace: boolean;
}

export interface ArenaInteriorPreset {
  id: ArenaInteriorId;
  name: string;
  shortLabel: string;
  subtitle: string;
  architecturalTag: string;
  defaultFeatures: ArenaInteriorFeatures;
  bowlBgStops: [string, string, string];
  riserBaseHex: string;
  riserUpperHex: string;
  riserEdgeStroke: string;
  aisleStepHex: string;
  emptySeatHex: string;
  emptySeatBackHex: string;
  seatStyle: ArenaInteriorSeatStyle;
  spotlightRgba: string;
  spotlightOuterRgba: string;
  roofStyle: ArenaInteriorRoofStyle;
  perimeterWallStyle: ArenaInteriorWallStyle;
  wallPrimaryHex: string;
  wallSecondaryHex: string;
  wallAccentHex: string;
  vipWallHex: string;
  vipGlassHex: string;
  vipTrimHex: string;
  fasciaHex: string;
  fasciaAccentMode: 'club_led' | 'warm_timber' | 'dual_neon' | 'brass_stone' | 'alpine_frost' | 'brutalist_amber';
  rakeMultiplier: number;
  bowlGeometry: ArenaBowlGeometryStyle;
  previewSwatches: [string, string, string];
}

export type ArenaScaleTierId =
  | 'sportshalle'
  | 'municipal_bowl'
  | 'bundesliga_cauldron'
  | 'champions_palace'
  | 'pinnacle_dome';

export interface ArenaDesignPreset {
  id: ArenaDesignId;
  name: string;
  shortLabel: string;
  subtitle: string;
  floorStops: [string, string, string];
  plankStroke: string;
  creasePaintOverride: string | null; // null = use club identity courtPaintColor
  centerCircleOverride: string | null;
  apronOverride: string | null;
  lineColor: string;
  wordmarkColor: string;
  bowlBgStops: [string, string, string];
  riserBaseHex: string;
  riserUpperHex: string;
  emptySeatHex: string;
  emptySeatBackHex: string;
}

export const ARENA_DESIGN_PRESETS: Record<ArenaDesignId, ArenaDesignPreset> = {
  chevron_parquet: {
    id: 'chevron_parquet',
    name: 'Herringbone Parquet',
    shortLabel: 'Herringbone',
    subtitle: 'Signature herringbone maple parquet with club-colored 6m goal areas & crisp apron',
    floorStops: ['#E9C794', '#DDB57B', '#CE9F62'],
    plankStroke: 'rgba(116, 74, 28, 0.22)',
    creasePaintOverride: null,
    centerCircleOverride: null,
    apronOverride: null,
    lineColor: 'rgba(255, 255, 255, 0.96)',
    wordmarkColor: 'rgba(20, 24, 34, 0.84)',
    bowlBgStops: ['#090C14', '#101624', '#070A12'],
    riserBaseHex: '#1F293B',
    riserUpperHex: '#141B29',
    emptySeatHex: '#2F3E5A',
    emptySeatBackHex: '#475A7E',
  },
  terracotta_courtside: {
    id: 'terracotta_courtside',
    name: 'Traditional Parquet',
    shortLabel: 'Parquet',
    subtitle: 'Classic woven basketweave parquet tiles with terracotta 6m creases',
    floorStops: ['#DDA369', '#D09255', '#C28245'],
    plankStroke: 'rgba(110, 62, 20, 0.18)',
    creasePaintOverride: '#D9632B',
    centerCircleOverride: '#D9632B',
    apronOverride: null,
    lineColor: 'rgba(255, 255, 255, 0.95)',
    wordmarkColor: 'rgba(24, 28, 42, 0.80)',
    bowlBgStops: ['#192032', '#222B42', '#161C2C'],
    riserBaseHex: '#25304A',
    riserUpperHex: '#1C2438',
    emptySeatHex: '#364362',
    emptySeatBackHex: '#46567A',
  },
  club_heritage: {
    id: 'club_heritage',
    name: 'Classic Maple',
    shortLabel: 'Maple',
    subtitle: 'Longitudinal blonde honey-maple strips with full club-colored 6m creases & apron',
    floorStops: ['#E4BA82', '#D7A86C', '#C99658'],
    plankStroke: 'rgba(110, 62, 20, 0.16)',
    creasePaintOverride: null,
    centerCircleOverride: null,
    apronOverride: null,
    lineColor: 'rgba(255, 255, 255, 0.95)',
    wordmarkColor: 'rgba(24, 28, 42, 0.78)',
    bowlBgStops: ['#1B2234', '#232C43', '#181E2E'],
    riserBaseHex: '#27324C',
    riserUpperHex: '#1D263B',
    emptySeatHex: '#384666',
    emptySeatBackHex: '#495A80',
  },
  nordic_birch: {
    id: 'nordic_birch',
    name: 'Nordic Birch',
    shortLabel: 'Nordic Birch',
    subtitle: 'Pale Scandinavian birch timber court with terracotta 6m creases & slate apron',
    floorStops: ['#EFE0C2', '#E5D0AB', '#D8BF92'],
    plankStroke: 'rgba(120, 88, 46, 0.14)',
    creasePaintOverride: '#D45A24',
    centerCircleOverride: '#D45A24',
    apronOverride: '#252D3D',
    lineColor: 'rgba(255, 255, 255, 0.97)',
    wordmarkColor: 'rgba(24, 28, 38, 0.82)',
    bowlBgStops: ['#1D212B', '#262B38', '#181B24'],
    riserBaseHex: '#2B303E',
    riserUpperHex: '#202430',
    emptySeatHex: '#3D4457',
    emptySeatBackHex: '#50586E',
  },
  championship_taraflex: {
    id: 'championship_taraflex',
    name: 'Continental Blue',
    shortLabel: 'Final4 Blue',
    subtitle: 'EHF championship azure Taraflex floor with terracotta 6m creases',
    floorStops: ['#2F72C4', '#2660AA', '#1E5192'],
    plankStroke: 'rgba(255, 255, 255, 0.08)',
    creasePaintOverride: '#DF642A',
    centerCircleOverride: '#DF642A',
    apronOverride: '#162444',
    lineColor: 'rgba(255, 255, 255, 0.97)',
    wordmarkColor: 'rgba(255, 255, 255, 0.88)',
    bowlBgStops: ['#131B2E', '#1B2640', '#101728'],
    riserBaseHex: '#212D48',
    riserUpperHex: '#172035',
    emptySeatHex: '#314163',
    emptySeatBackHex: '#425680',
  },
  bundesliga_navy: {
    id: 'bundesliga_navy',
    name: 'Bundesliga Taraflex',
    shortLabel: 'HBL Navy',
    subtitle: 'Pro German Bundesliga deep navy Taraflex court with amber-gold 6m goal areas',
    floorStops: ['#1B3A6B', '#152E57', '#102446'],
    plankStroke: 'rgba(255, 255, 255, 0.08)',
    creasePaintOverride: '#E09F1F',
    centerCircleOverride: '#E09F1F',
    apronOverride: '#0D1B33',
    lineColor: 'rgba(255, 255, 255, 0.98)',
    wordmarkColor: 'rgba(255, 255, 255, 0.90)',
    bowlBgStops: ['#0D1426', '#15203B', '#090F1E'],
    riserBaseHex: '#1C2947',
    riserUpperHex: '#131D33',
    emptySeatHex: '#2A3C63',
    emptySeatBackHex: '#3B5182',
  },
  scandi_mint: {
    id: 'scandi_mint',
    name: 'Nordic Taraflex',
    shortLabel: 'Scandi Mint',
    subtitle: 'Scandinavian sky-blue & seafoam-mint matte Taraflex floor with crisp white lines',
    floorStops: ['#3FA3C7', '#3593B8', '#2A82A6'],
    plankStroke: 'rgba(255, 255, 255, 0.09)',
    creasePaintOverride: '#2EB89B',
    centerCircleOverride: '#2EB89B',
    apronOverride: '#163547',
    lineColor: 'rgba(255, 255, 255, 0.98)',
    wordmarkColor: 'rgba(255, 255, 255, 0.92)',
    bowlBgStops: ['#10212D', '#183040', '#0C1922'],
    riserBaseHex: '#1D384A',
    riserUpperHex: '#142734',
    emptySeatHex: '#2B4E66',
    emptySeatBackHex: '#3A6785',
  },
  obsidian_pro: {
    id: 'obsidian_pro',
    name: 'City Dark',
    shortLabel: 'City Dark',
    subtitle: 'Matte slate-obsidian hardwood court with high-contrast club 6m creases & stark lines',
    floorStops: ['#283042', '#1F2636', '#181E2B'],
    plankStroke: 'rgba(255, 255, 255, 0.07)',
    creasePaintOverride: null,
    centerCircleOverride: null,
    apronOverride: '#0E131F',
    lineColor: 'rgba(255, 255, 255, 0.97)',
    wordmarkColor: 'rgba(241, 245, 249, 0.9)',
    bowlBgStops: ['#0C101A', '#141B2B', '#090D16'],
    riserBaseHex: '#1C2233',
    riserUpperHex: '#131826',
    emptySeatHex: '#2D374E',
    emptySeatBackHex: '#435274',
  },
  championship_gold: {
    id: 'championship_gold',
    name: 'Championship Gold',
    shortLabel: 'Champ Gold',
    subtitle: 'Gilded championship oak parquet with imperial gold 6m creases & obsidian apron',
    floorStops: ['#F2D68B', '#E5C169', '#D6AC4F'],
    plankStroke: 'rgba(130, 88, 18, 0.22)',
    creasePaintOverride: '#B47B12',
    centerCircleOverride: '#B47B12',
    apronOverride: '#161822',
    lineColor: 'rgba(255, 255, 255, 0.98)',
    wordmarkColor: 'rgba(20, 22, 29, 0.86)',
    bowlBgStops: ['#12100B', '#1C1810', '#0C0A07'],
    riserBaseHex: '#2B261E',
    riserUpperHex: '#1E1A14',
    emptySeatHex: '#4A3F2B',
    emptySeatBackHex: '#6E5B3A',
  },
  classic_walnut: {
    id: 'classic_walnut',
    name: 'Heritage Walnut',
    shortLabel: 'Walnut',
    subtitle: 'Deep smoked European walnut planks with crisp ivory lines & warm brass trim',
    floorStops: ['#8C603B', '#7A5130', '#694426'],
    plankStroke: 'rgba(34, 18, 8, 0.24)',
    creasePaintOverride: null,
    centerCircleOverride: null,
    apronOverride: '#231912',
    lineColor: 'rgba(255, 250, 240, 0.96)',
    wordmarkColor: 'rgba(255, 248, 232, 0.88)',
    bowlBgStops: ['#17110D', '#221A14', '#100C09'],
    riserBaseHex: '#332820',
    riserUpperHex: '#241C16',
    emptySeatHex: '#4C3C30',
    emptySeatBackHex: '#6B5544',
  },
};

export const ARENA_DESIGN_LIST: ArenaDesignPreset[] = [
  ARENA_DESIGN_PRESETS.championship_taraflex,
  ARENA_DESIGN_PRESETS.bundesliga_navy,
  ARENA_DESIGN_PRESETS.scandi_mint,
  ARENA_DESIGN_PRESETS.chevron_parquet,
  ARENA_DESIGN_PRESETS.terracotta_courtside,
  ARENA_DESIGN_PRESETS.club_heritage,
  ARENA_DESIGN_PRESETS.nordic_birch,
  ARENA_DESIGN_PRESETS.obsidian_pro,
  ARENA_DESIGN_PRESETS.championship_gold,
  ARENA_DESIGN_PRESETS.classic_walnut,
];

export const ARENA_ROOF_OPTIONS: { id: ArenaRoofOverrideId; label: string; shortLabel: string; subtitle: string }[] = [
  { id: 'auto', label: 'Auto', shortLabel: 'Auto', subtitle: 'Match selected bowl architecture' },
  { id: 'led_halo', label: 'Halo Ring', shortLabel: 'Halo Ring', subtitle: 'Floating dual-color LED light halo' },
  { id: 'steel_truss', label: 'Steel Truss', shortLabel: 'Steel Truss', subtitle: 'Industrial European handball steel rafters' },
  { id: 'timber_arches', label: 'Timber Beams', shortLabel: 'Timber', subtitle: 'Warm Nordic glulam oak roof beams' },
  { id: 'coliseum_vault', label: 'Stone Crown', shortLabel: 'Stone Crown', subtitle: 'Grand curved coliseum stone cornice' },
  { id: 'skylight_grid', label: 'Skylight Grid', shortLabel: 'Skylight', subtitle: 'Frosted panoramic glass skylight canopy' },
  { id: 'concrete_ribs', label: 'Concrete Ribs', shortLabel: 'Brutalist', subtitle: 'Monolithic brutalist overhang with amber bars' },
];

export const ARENA_LIGHTING_OPTIONS: {
  id: ArenaLightingPresetId;
  label: string;
  shortLabel: string;
  subtitle: string;
  swatch: string;
  keyHex: string;
  keyIntensity: number;
  hemiSkyHex: string;
  hemiGroundHex: string;
  spotHex: string;
  spotIntensity: number;
}[] = [
  {
    id: 'auto',
    label: 'Auto',
    shortLabel: 'Auto',
    subtitle: 'Balanced broadcast arena daylight',
    swatch: '#FDE9C9',
    keyHex: '#FFF5E4',
    keyIntensity: 1.75,
    hemiSkyHex: '#DCEBFF',
    hemiGroundHex: '#1C2230',
    spotHex: '#FFF8EC',
    spotIntensity: 1.25,
  },
  {
    id: 'broadcast_white',
    label: 'Broadcast TV',
    shortLabel: 'Broadcast',
    subtitle: 'Crisp high-definition 5600K court floodlights',
    swatch: '#F8FAFC',
    keyHex: '#FFFFFF',
    keyIntensity: 1.95,
    hemiSkyHex: '#E0F2FE',
    hemiGroundHex: '#1E293B',
    spotHex: '#F8FAFC',
    spotIntensity: 1.45,
  },
  {
    id: 'warm_amber',
    label: 'Golden Gala',
    shortLabel: 'Golden',
    subtitle: 'Warm championship amber spotlights',
    swatch: '#FCD34D',
    keyHex: '#FDE68A',
    keyIntensity: 1.85,
    hemiSkyHex: '#FEF3C7',
    hemiGroundHex: '#271E17',
    spotHex: '#FCD34D',
    spotIntensity: 1.35,
  },
  {
    id: 'club_spotlight',
    label: 'Showtime Dark',
    shortLabel: 'Showtime',
    subtitle: 'Dramatic darkened bowl with bright center spotlight',
    swatch: '#475569',
    keyHex: '#FFF7ED',
    keyIntensity: 1.45,
    hemiSkyHex: '#64748B',
    hemiGroundHex: '#0B0F1A',
    spotHex: '#FFFFFF',
    spotIntensity: 2.1,
  },
  {
    id: 'cyber_ice',
    label: 'Nordic Ice',
    shortLabel: 'Nordic Ice',
    subtitle: 'Cool glacial cyan rim lighting & crisp floor contrast',
    swatch: '#7DD3FC',
    keyHex: '#E0F2FE',
    keyIntensity: 1.8,
    hemiSkyHex: '#BAE6FD',
    hemiGroundHex: '#0F172A',
    spotHex: '#F0F9FF',
    spotIntensity: 1.35,
  },
];

export const ARENA_BOARD_OPTIONS: { id: ArenaBoardStyleId; label: string; shortLabel: string; subtitle: string }[] = [
  { id: 'auto', label: 'Auto', shortLabel: 'Auto', subtitle: 'Use bowl default scoreboard setup' },
  { id: 'jumbotron_cube', label: 'Center Cube', shortLabel: 'Cube', subtitle: 'Suspended 4-sided 3D center jumbotron' },
  { id: 'halo_ring', label: 'Halo Board', shortLabel: 'Halo Ring', subtitle: '360° circular suspended LED halo display' },
  { id: 'endzone_wall', label: 'Endzone Wall', shortLabel: 'End Wall', subtitle: 'Wide panoramic HD scoreboard above endzone' },
  { id: 'classic_board', label: 'Minimal Fascia', shortLabel: 'Minimal', subtitle: 'Clean perimeter LED ribbon without overhead rig' },
];

export const ARENA_INTERIOR_PRESETS: Record<ArenaInteriorId, ArenaInteriorPreset> = {
  alpine_glass_pavilion: {
    id: 'alpine_glass_pavilion',
    name: 'Multi-Purpose Bowl',
    shortLabel: 'Multi Bowl',
    subtitle: 'Classic pro 360° oval arena with lower, club & upper tiers plus center jumbotron',
    architecturalTag: '3-Tier Oval · Center Cube',
    defaultFeatures: {
      filledCorners: true,
      vipSuites: true,
      pressSeats: true,
      centerJumbotron: true,
      standingTerrace: false,
    },
    bowlBgStops: ['#121826', '#1B253A', '#0D121E'],
    riserBaseHex: '#56637A',
    riserUpperHex: '#434E63',
    riserEdgeStroke: 'rgba(226, 242, 255, 0.28)',
    aisleStepHex: '#6F7E99',
    emptySeatHex: '#2B3A54',
    emptySeatBackHex: '#60A5FA',
    seatStyle: 'alpine_ergo',
    spotlightRgba: 'rgba(224, 245, 255, 0.30)',
    spotlightOuterRgba: 'rgba(22, 34, 48, 0)',
    roofStyle: 'skylight_grid',
    perimeterWallStyle: 'panoramic_glazing',
    wallPrimaryHex: '#6A7A94',
    wallSecondaryHex: '#46546B',
    wallAccentHex: '#93C5FD',
    vipWallHex: 'rgba(24, 36, 52, 0.94)',
    vipGlassHex: 'rgba(224, 242, 254, 0.45)',
    vipTrimHex: '#93C5FD',
    fasciaHex: '#33415C',
    fasciaAccentMode: 'alpine_frost',
    rakeMultiplier: 0.98,
    bowlGeometry: 'multi_purpose_bowl',
    previewSwatches: ['#56637A', '#93C5FD', '#33415C'],
  },
  continental_brutalist: {
    id: 'continental_brutalist',
    name: 'Collegiate Pavilion',
    shortLabel: 'Pavilion',
    subtitle: 'Exposed steel-truss roof, mid-stand VIP boxes & twin end-wall scoreboards',
    architecturalTag: 'Steel Truss · End Walls',
    defaultFeatures: {
      filledCorners: false,
      vipSuites: true,
      pressSeats: true,
      centerJumbotron: false,
      standingTerrace: true,
    },
    bowlBgStops: ['#131824', '#1E2738', '#0E121B'],
    riserBaseHex: '#5D6678',
    riserUpperHex: '#495163',
    riserEdgeStroke: 'rgba(255, 214, 153, 0.20)',
    aisleStepHex: '#7A859C',
    emptySeatHex: '#364359',
    emptySeatBackHex: '#F59E0B',
    seatStyle: 'terrace_bench',
    spotlightRgba: 'rgba(255, 224, 168, 0.25)',
    spotlightOuterRgba: 'rgba(18, 19, 22, 0)',
    roofStyle: 'steel_truss',
    perimeterWallStyle: 'monolith_buttress',
    wallPrimaryHex: '#737E94',
    wallSecondaryHex: '#4A5366',
    wallAccentHex: '#F59E0B',
    vipWallHex: 'rgba(34, 38, 48, 0.96)',
    vipGlassHex: 'rgba(253, 230, 138, 0.40)',
    vipTrimHex: '#F59E0B',
    fasciaHex: '#3F485C',
    fasciaAccentMode: 'brutalist_amber',
    rakeMultiplier: 1.04,
    bowlGeometry: 'collegiate_pavilion',
    previewSwatches: ['#737E94', '#F59E0B', '#3F485C'],
  },
  mediterranean_palau: {
    id: 'mediterranean_palau',
    name: 'Civic Coliseum',
    shortLabel: 'Coliseum',
    subtitle: 'Continuous 360° travertine concrete bowl with recessed court pit & stone arcade',
    architecturalTag: '360° Concrete · Court Pit',
    defaultFeatures: {
      filledCorners: true,
      vipSuites: true,
      pressSeats: false,
      centerJumbotron: false,
      standingTerrace: false,
    },
    bowlBgStops: ['#1E1B18', '#2E2924', '#141210'],
    riserBaseHex: '#9C9082',
    riserUpperHex: '#7E7468',
    riserEdgeStroke: 'rgba(255, 236, 210, 0.22)',
    aisleStepHex: '#B8AB9B',
    emptySeatHex: '#7A3B32',
    emptySeatBackHex: '#C2594B',
    seatStyle: 'classic_shell',
    spotlightRgba: 'rgba(255, 228, 180, 0.26)',
    spotlightOuterRgba: 'rgba(32, 24, 20, 0)',
    roofStyle: 'coliseum_vault',
    perimeterWallStyle: 'colonnade_arches',
    wallPrimaryHex: '#C9BBA8',
    wallSecondaryHex: '#8E8273',
    wallAccentHex: '#F2DCBA',
    vipWallHex: 'rgba(66, 56, 46, 0.95)',
    vipGlassHex: 'rgba(255, 224, 160, 0.44)',
    vipTrimHex: '#E0B05C',
    fasciaHex: '#9B8C7A',
    fasciaAccentMode: 'brass_stone',
    rakeMultiplier: 0.92,
    bowlGeometry: 'civic_coliseum',
    previewSwatches: ['#C9BBA8', '#E0B05C', '#7A3B32'],
  },
  nordic_timber_hall: {
    id: 'nordic_timber_hall',
    name: 'Historic Fieldhouse',
    shortLabel: 'Fieldhouse',
    subtitle: 'Warm red-brick walls, arched clerestory windows & sweeping timber barrel-vault ribs',
    architecturalTag: 'Brick · Barrel Vault',
    defaultFeatures: {
      filledCorners: true,
      vipSuites: false,
      pressSeats: true,
      centerJumbotron: false,
      standingTerrace: false,
    },
    bowlBgStops: ['#1F1714', '#2F221D', '#140F0D'],
    riserBaseHex: '#7C6555',
    riserUpperHex: '#635043',
    riserEdgeStroke: 'rgba(245, 222, 188, 0.22)',
    aisleStepHex: '#967D6B',
    emptySeatHex: '#2F574D',
    emptySeatBackHex: '#DFB67E',
    seatStyle: 'timber_frame',
    spotlightRgba: 'rgba(255, 238, 208, 0.28)',
    spotlightOuterRgba: 'rgba(34, 28, 22, 0)',
    roofStyle: 'timber_arches',
    perimeterWallStyle: 'timber_slats',
    wallPrimaryHex: '#AD5340',
    wallSecondaryHex: '#7C392B',
    wallAccentHex: '#FBE2B4',
    vipWallHex: 'rgba(62, 42, 32, 0.95)',
    vipGlassHex: 'rgba(255, 226, 174, 0.45)',
    vipTrimHex: '#DFAC6E',
    fasciaHex: '#8C5941',
    fasciaAccentMode: 'warm_timber',
    rakeMultiplier: 0.94,
    bowlGeometry: 'historic_fieldhouse',
    previewSwatches: ['#AD5340', '#FBE2B4', '#2F574D'],
  },
  hexenkessel_cauldron: {
    id: 'hexenkessel_cauldron',
    name: 'Euro Cauldron',
    shortLabel: 'Cauldron',
    subtitle: 'Ultra-steep orthogonal stands, dark acoustic steel, corner floodlights & tifo walls',
    architecturalTag: 'Steep · Floodlights · Tifo',
    defaultFeatures: {
      filledCorners: false,
      vipSuites: false,
      pressSeats: true,
      centerJumbotron: true,
      standingTerrace: true,
    },
    bowlBgStops: ['#101522', '#192236', '#0B0F1A'],
    riserBaseHex: '#4B556B',
    riserUpperHex: '#394256',
    riserEdgeStroke: 'rgba(255, 255, 255, 0.18)',
    aisleStepHex: '#64718C',
    emptySeatHex: '#2D3A54',
    emptySeatBackHex: '#64748B',
    seatStyle: 'molded',
    spotlightRgba: 'rgba(255, 232, 196, 0.24)',
    spotlightOuterRgba: 'rgba(16, 22, 36, 0)',
    roofStyle: 'concrete_ribs',
    perimeterWallStyle: 'vomitories',
    wallPrimaryHex: '#3B465E',
    wallSecondaryHex: '#252E42',
    wallAccentHex: '#94A3B8',
    vipWallHex: 'rgba(26, 34, 52, 0.94)',
    vipGlassHex: 'rgba(251, 206, 118, 0.40)',
    vipTrimHex: '#F59E0B',
    fasciaHex: '#2C364D',
    fasciaAccentMode: 'club_led',
    rakeMultiplier: 1.1,
    bowlGeometry: 'euro_cauldron',
    previewSwatches: ['#4B556B', '#F59E0B', '#252E42'],
  },
  cyber_obsidian_arena: {
    id: 'cyber_obsidian_arena',
    name: 'Halo Dome',
    shortLabel: 'Halo Dome',
    subtitle: 'Sleek metallic octagonal shell, glass atrium light-blades & 360° LED halo crown',
    architecturalTag: 'Light Blades · 360° Halo',
    defaultFeatures: {
      filledCorners: true,
      vipSuites: true,
      pressSeats: false,
      centerJumbotron: true,
      standingTerrace: false,
    },
    bowlBgStops: ['#0D1322', '#172238', '#090E1A'],
    riserBaseHex: '#3F4B66',
    riserUpperHex: '#2F394F',
    riserEdgeStroke: 'rgba(148, 163, 184, 0.24)',
    aisleStepHex: '#57678A',
    emptySeatHex: '#27344E',
    emptySeatBackHex: '#38BDF8',
    seatStyle: 'sleek_bucket',
    spotlightRgba: 'rgba(218, 236, 255, 0.28)',
    spotlightOuterRgba: 'rgba(8, 12, 22, 0)',
    roofStyle: 'led_halo',
    perimeterWallStyle: 'glass_led_crown',
    wallPrimaryHex: '#35435E',
    wallSecondaryHex: '#242F45',
    wallAccentHex: '#38BDF8',
    vipWallHex: 'rgba(18, 26, 44, 0.96)',
    vipGlassHex: 'rgba(186, 230, 253, 0.44)',
    vipTrimHex: '#38BDF8',
    fasciaHex: '#253149',
    fasciaAccentMode: 'dual_neon',
    rakeMultiplier: 1.0,
    bowlGeometry: 'halo_dome',
    previewSwatches: ['#3F4B66', '#38BDF8', '#242F45'],
  },
};

export const ARENA_INTERIOR_LIST: ArenaInteriorPreset[] = [
  ARENA_INTERIOR_PRESETS.alpine_glass_pavilion,
  ARENA_INTERIOR_PRESETS.continental_brutalist,
  ARENA_INTERIOR_PRESETS.mediterranean_palau,
  ARENA_INTERIOR_PRESETS.nordic_timber_hall,
  ARENA_INTERIOR_PRESETS.hexenkessel_cauldron,
  ARENA_INTERIOR_PRESETS.cyber_obsidian_arena,
];

/**
 * Curated signature architecture & court pairings for iconic European handball clubs
 * so flagship arenas immediately look authentic and distinct out of the box.
 */
const ICONIC_CLUB_ARENA_SIGNATURES: Array<{
  pattern: RegExp;
  interiorId: ArenaInteriorId;
  designId: ArenaDesignId;
}> = [
  { pattern: /magdeburg/i, interiorId: 'hexenkessel_cauldron', designId: 'club_heritage' },
  { pattern: /kiel(?!ce)/i, interiorId: 'alpine_glass_pavilion', designId: 'championship_taraflex' },
  { pattern: /berlin|füchse|fuchse/i, interiorId: 'cyber_obsidian_arena', designId: 'obsidian_pro' },
  { pattern: /flensburg/i, interiorId: 'nordic_timber_hall', designId: 'nordic_birch' },
  { pattern: /barça|barca|barcelona/i, interiorId: 'mediterranean_palau', designId: 'championship_taraflex' },
  { pattern: /paris|psg/i, interiorId: 'cyber_obsidian_arena', designId: 'chevron_parquet' },
  { pattern: /veszpr/i, interiorId: 'hexenkessel_cauldron', designId: 'terracotta_courtside' },
  { pattern: /szeged/i, interiorId: 'alpine_glass_pavilion', designId: 'championship_taraflex' },
  { pattern: /kielce/i, interiorId: 'alpine_glass_pavilion', designId: 'championship_gold' },
  { pattern: /aalborg/i, interiorId: 'nordic_timber_hall', designId: 'nordic_birch' },
  { pattern: /gog|gudme/i, interiorId: 'nordic_timber_hall', designId: 'classic_walnut' },
  { pattern: /nantes|montpellier/i, interiorId: 'mediterranean_palau', designId: 'chevron_parquet' },
  { pattern: /löwen|lowen|mannheim/i, interiorId: 'cyber_obsidian_arena', designId: 'championship_gold' },
  { pattern: /melsungen|hannover|hamburg/i, interiorId: 'alpine_glass_pavilion', designId: 'terracotta_courtside' },
  { pattern: /gummersbach|lemgo|göppingen|goppingen|eisenach/i, interiorId: 'nordic_timber_hall', designId: 'classic_walnut' },
  { pattern: /zagreb|celje|plock|płock|wisla|wisła/i, interiorId: 'continental_brutalist', designId: 'championship_taraflex' },
  { pattern: /porto|sporting|benfica|bidasoa|granollers|irun/i, interiorId: 'mediterranean_palau', designId: 'terracotta_courtside' },
  { pattern: /kolstad|elverum|kristianstad|savehof|sävehof/i, interiorId: 'nordic_timber_hall', designId: 'nordic_birch' },
];

/**
 * Deterministically maps any handball club to one of the 6 arena archetypes
 * based on iconic club identity, country, and capacity when no user override is saved.
 */
export function resolveDefaultArenaInterior(club?: {
  id?: number | string;
  name?: string;
  country?: string;
  stadium?: number;
  tier?: number;
  arenaInterior?: ArenaInteriorId;
} | null): ArenaInteriorId {
  if (club?.arenaInterior && club.arenaInterior in ARENA_INTERIOR_PRESETS) {
    return club.arenaInterior;
  }
  const name = club?.name || '';
  if (name) {
    const original = getOriginalClubArenaProfile(name);
    if (original) return original.interiorId;
    const matched = ICONIC_CLUB_ARENA_SIGNATURES.find((sig) => sig.pattern.test(name));
    if (matched) return matched.interiorId;
  }

  const cap = club?.stadium ?? 4500;
  const country = (club?.country || 'GER').toUpperCase();
  const seed = hashVenueSeed(`${club?.id ?? ''}:${name || 'club'}`);

  if (cap >= 12000) {
    const megaPool: ArenaInteriorId[] = ['cyber_obsidian_arena', 'alpine_glass_pavilion', 'mediterranean_palau'];
    return megaPool[seed % megaPool.length];
  }
  if (cap <= 2600) {
    const smallPool: ArenaInteriorId[] = ['nordic_timber_hall', 'continental_brutalist', 'hexenkessel_cauldron'];
    return smallPool[seed % smallPool.length];
  }
  if (country === 'ESP' || country === 'POR' || country === 'ITA' || country === 'FRA') {
    const pool: ArenaInteriorId[] = ['mediterranean_palau', 'alpine_glass_pavilion', 'cyber_obsidian_arena', 'continental_brutalist'];
    return pool[seed % pool.length];
  }
  if (country === 'DEN' || country === 'SWE' || country === 'NOR' || country === 'ISL') {
    const pool: ArenaInteriorId[] = ['nordic_timber_hall', 'alpine_glass_pavilion', 'continental_brutalist', 'hexenkessel_cauldron'];
    return pool[seed % pool.length];
  }
  const pool: ArenaInteriorId[] = [
    'alpine_glass_pavilion',
    'continental_brutalist',
    'mediterranean_palau',
    'nordic_timber_hall',
    'hexenkessel_cauldron',
    'cyber_obsidian_arena',
  ];
  return pool[seed % pool.length];
}

/**
 * Deterministically assigns a distinctive court surface style across all 10 presets
 * so clubs do not all share the same default hardwood court.
 */
export function resolveDefaultArenaDesign(club?: {
  id?: number | string;
  name?: string;
  country?: string;
  arenaDesign?: ArenaDesignId;
} | null): ArenaDesignId {
  if (club?.arenaDesign && club.arenaDesign in ARENA_DESIGN_PRESETS) {
    return club.arenaDesign;
  }
  const name = club?.name || '';
  if (name) {
    const original = getOriginalClubArenaProfile(name);
    if (original) return original.designId;
    const matched = ICONIC_CLUB_ARENA_SIGNATURES.find((sig) => sig.pattern.test(name));
    if (matched) return matched.designId;
  }
  const seed = hashVenueSeed(`court:${club?.id ?? ''}:${name || 'club'}`);
  const pool: ArenaDesignId[] = [
    'chevron_parquet',
    'terracotta_courtside',
    'club_heritage',
    'nordic_birch',
    'championship_taraflex',
    'bundesliga_navy',
    'scandi_mint',
    'obsidian_pro',
    'championship_gold',
    'classic_walnut',
  ];
  return pool[seed % pool.length];
}

/**
 * Resolves any authentic club-specific roof, lighting, or scoreboard custom signature
 * for Tier 1 & Tier 2 clubs when no user customization overrides it.
 */
export function resolveDefaultArenaCustomConfig(club?: {
  name?: string;
  arenaCustom?: ArenaVenueCustomConfig;
} | null): ArenaVenueCustomConfig {
  const original = getOriginalClubArenaProfile(club?.name);
  const base: ArenaVenueCustomConfig = {};
  if (original?.roofOverride) base.roofOverride = original.roofOverride;
  if (original?.lightingPreset) base.lightingPreset = original.lightingPreset;
  if (original?.boardStyle) base.boardStyle = original.boardStyle;
  if (original?.seatColorOverride) base.seatColorOverride = original.seatColorOverride;
  if (original?.apronColorOverride) base.apronColorOverride = original.apronColorOverride;
  if (original?.creaseColorOverride) base.creaseColorOverride = original.creaseColorOverride;
  const merged: ArenaVenueCustomConfig = {
    ...base,
    ...(club?.arenaCustom || {}),
  };
  return merged;
}

export function resolveDefaultArenaFeatures(club?: {
  name?: string;
  arenaInteriorFeatures?: Partial<ArenaInteriorFeatures>;
} | null): Partial<ArenaInteriorFeatures> {
  const original = getOriginalClubArenaProfile(club?.name);
  return {
    ...(original?.features || {}),
    ...(club?.arenaInteriorFeatures || {}),
  };
}

export interface ArenaTierOptions {
  vipEnabled?: boolean;
}

export interface ArenaTierSpec {
  id: ArenaScaleTierId;
  label: string;
  minCapacity: number;
  lowerRows: number;
  upperRows: number;
  endzoneRows: number;
  nearCutawayRows: number;
  sidelineCols: number;
  endzoneCols: number;
  aisleCount: number;
  hasVipBoxes: boolean;
  vipSuiteCount: number;
  isVipStrategyActive: boolean;
  hasLuxuryFinish: boolean;
  hasRoofRig: boolean;
  hasCornerTowers: boolean;
  standElevationScale: number;
}

/**
 * Resolves continuous 3D arena geometry from seat capacity and VIP hospitality mode.
 * Every +500 to +1,000 seat expansion visibly adds rows, columns, and stand elevation,
 * and switching to VIP Fan Strategy immediately activates illuminated VIP skyboxes & gold lounge rails.
 */
export function resolveArenaScaleTier(
  capacityInput: number,
  options?: ArenaTierOptions
): ArenaTierSpec {
  const cap = Math.max(500, Math.round(capacityInput || 2500));
  const vipActive = Boolean(options?.vipEnabled);
  const hasLuxuryFinish = cap >= 14000;

  if (cap < 3000) {
    const t = (cap - 500) / 2500; // 0..1 across 500..3000
    // Intimate single-tier local Sportshalle: 2 rows under 1,400 seats, 3 compact rows up to 2,999 seats
    const lowerRows = cap < 1400 ? 2 : 3;
    const endzoneRows = cap < 1400 ? 2 : 3;
    const sidelineCols = 24 + Math.round(t * 7); // 24 -> 31
    const endzoneCols = 12 + Math.round(t * 4); // 12 -> 16
    return {
      id: 'sportshalle',
      label: vipActive ? 'VIP Club Sportshalle' : 'Regional Sportshalle',
      minCapacity: 500,
      lowerRows,
      upperRows: 0,
      endzoneRows,
      nearCutawayRows: 1,
      sidelineCols,
      endzoneCols,
      aisleCount: 2,
      hasVipBoxes: vipActive,
      vipSuiteCount: vipActive ? Math.max(3, 3 + Math.floor(t * 2)) : 0,
      isVipStrategyActive: vipActive,
      hasLuxuryFinish,
      hasRoofRig: cap >= 2800,
      hasCornerTowers: cap >= 2600 || vipActive,
      standElevationScale: Number((0.62 + t * 0.14 + (vipActive ? 0.04 : 0)).toFixed(3)),
    };
  }

  if (cap < 6500) {
    const t = (cap - 3000) / 3500; // 0..1 across 3000..6500
    const lowerRows = 4 + Math.floor(t * 2.1); // 4 -> 6
    // Single deeper bowl under 5,200 seats; modest 1-2 row upper balcony from 5,200..6,499
    const upperRows =
      cap >= 5200 ? 1 + Math.floor(((cap - 5200) / 1300) * 1.1) : 0;
    const endzoneRows = 4 + Math.floor(t * 2.2); // 4 -> 6
    const sidelineCols = 33 + Math.round(t * 8); // 33 -> 41
    const endzoneCols = 17 + Math.round(t * 4); // 17 -> 21
    return {
      id: 'municipal_bowl',
      label: vipActive ? 'VIP Municipal Arena' : 'Municipal Bowl',
      minCapacity: 3000,
      lowerRows,
      upperRows,
      endzoneRows,
      nearCutawayRows: 2,
      sidelineCols,
      endzoneCols,
      aisleCount: 3,
      hasVipBoxes: vipActive || cap >= 5800,
      vipSuiteCount: vipActive ? 5 + Math.floor(t * 3) : cap >= 5800 ? 4 : 0,
      isVipStrategyActive: vipActive,
      hasLuxuryFinish,
      hasRoofRig: cap >= 4500 || vipActive,
      hasCornerTowers: true,
      standElevationScale: Number((0.78 + t * 0.16 + (vipActive ? 0.04 : 0)).toFixed(3)),
    };
  }

  if (cap < 11500) {
    const t = (cap - 6500) / 5000; // 0..1 across 6500..11500
    const lowerRows = 6 + Math.floor(t * 2.1); // 6 -> 8
    const upperRows = 3 + Math.floor(t * 2.6); // 3 -> 5
    const endzoneRows = 6 + Math.floor(t * 2.8); // 6 -> 8
    const sidelineCols = 43 + Math.round(t * 8); // 43 -> 51
    const endzoneCols = 22 + Math.round(t * 4); // 22 -> 26
    return {
      id: 'bundesliga_cauldron',
      label: vipActive ? 'VIP Hospitality Cauldron' : 'Twin-Tier Cauldron',
      minCapacity: 6500,
      lowerRows,
      upperRows,
      endzoneRows,
      nearCutawayRows: cap >= 9000 ? 3 : 2,
      sidelineCols,
      endzoneCols,
      aisleCount: 4,
      hasVipBoxes: vipActive || cap >= 8000,
      vipSuiteCount: vipActive ? 7 + Math.floor(t * 3) : cap >= 8000 ? 5 : 0,
      isVipStrategyActive: vipActive,
      hasLuxuryFinish,
      hasRoofRig: true,
      hasCornerTowers: true,
      standElevationScale: Number((0.96 + t * 0.18 + (vipActive ? 0.04 : 0)).toFixed(3)),
    };
  }

  if (cap < 16000) {
    const t = (cap - 11500) / 4500; // 0..1 across 11500..16000
    const lowerRows = 8 + Math.floor(t * 1.8); // 8 -> 9
    const upperRows = 6 + Math.floor(t * 2.0); // 6 -> 7
    const endzoneRows = 9 + Math.floor(t * 2.5); // 9 -> 11
    const sidelineCols = 53 + Math.round(t * 6); // 53 -> 59
    const endzoneCols = 27 + Math.round(t * 3); // 27 -> 30
    return {
      id: 'champions_palace',
      label: hasLuxuryFinish || vipActive ? 'Grand Luxury Arena' : 'Championship Arena',
      minCapacity: 11500,
      lowerRows,
      upperRows,
      endzoneRows,
      nearCutawayRows: 3,
      sidelineCols,
      endzoneCols,
      aisleCount: 5,
      hasVipBoxes: true,
      vipSuiteCount: (vipActive ? 10 : 7) + Math.floor(t * 2),
      isVipStrategyActive: vipActive,
      hasLuxuryFinish,
      hasRoofRig: true,
      hasCornerTowers: true,
      standElevationScale: Number((1.15 + t * 0.15 + (vipActive ? 0.04 : 0)).toFixed(3)),
    };
  }

  if (cap < 23500) {
    const t = (cap - 16000) / 7500; // 0..1 across 16000..23500
    const lowerRows = 10 + Math.floor(t * 2.1); // 10 -> 12 (11 at 20,000)
    const upperRows = 8 + Math.floor(t * 2.4); // 8 -> 10 (9 at 20,000)
    const endzoneRows = 12 + Math.floor(t * 2.6); // 12 -> 14
    const sidelineCols = 60 + Math.round(t * 6); // 60 -> 66
    const endzoneCols = 31 + Math.round(t * 3); // 31 -> 34
    return {
      id: 'pinnacle_dome',
      label: vipActive ? 'Executive Super-Dome' : 'Continental Super-Dome',
      minCapacity: 16000,
      lowerRows,
      upperRows,
      endzoneRows,
      nearCutawayRows: 3 + (cap >= 20000 ? 1 : 0),
      sidelineCols,
      endzoneCols,
      aisleCount: 6,
      hasVipBoxes: true,
      vipSuiteCount: (vipActive ? 12 : 9) + Math.floor(t * 2),
      isVipStrategyActive: vipActive,
      hasLuxuryFinish: true,
      hasRoofRig: true,
      hasCornerTowers: true,
      standElevationScale: Number((1.31 + t * 0.17 + (vipActive ? 0.04 : 0)).toFixed(3)),
    };
  }

  const tTop = Math.min(1, (cap - 23500) / 6500);
  return {
    id: 'pinnacle_dome',
    label: vipActive ? '30K Royal Hospitality Cathedral' : '30K World Cathedral',
    minCapacity: 23500,
    lowerRows: 12 + Math.round(tTop), // 12 -> 13
    upperRows: 10 + Math.round(tTop * 2), // 10 -> 12
    endzoneRows: 15 + Math.round(tTop * 2),
    nearCutawayRows: 4,
    sidelineCols: 68 + Math.round(tTop * 6),
    endzoneCols: 35 + Math.round(tTop * 3),
    aisleCount: 7,
    hasVipBoxes: true,
    vipSuiteCount: vipActive ? 14 : 11,
    isVipStrategyActive: vipActive,
    hasLuxuryFinish: true,
    hasRoofRig: true,
    hasCornerTowers: true,
    standElevationScale: Number((1.49 + tTop * 0.14 + (vipActive ? 0.04 : 0)).toFixed(3)),
  };
}

export interface SymmetricalArenaDimensions {
  lowerRows: number;
  upperRows: number;
  northLowerRows: number;
  southLowerRows: number;
  westLowerRows: number;
  eastLowerRows: number;
  northUpperRows: number;
  southUpperRows: number;
  westUpperRows: number;
  eastUpperRows: number;
  cornerLowerRows: number;
  cornerUpperRows: number;
  rowStepD: number;
  rowStepH: number;
  upperRowStepH: number;
  concourseDepth: number;
  concourseRise: number;
  radialStandDepth: number;
  crownHeight: number;
  perimeterWallHeight: number;
  octApronClearanceX: number;
  octApronClearanceZ: number;
}

/**
 * Computes equal, symmetrical 3D bowl stand dimensions for all 4 sides (North, South, East, West)
 * and all 4 corners so capacity growth scales identically in every direction when orbiting 360°,
 * keeping realistic, sweeping pro-arena sightline rakes (~18°-26°) from 2,000-seat halls to 20,000+ super-domes.
 */
export function resolveSymmetricalArenaDimensions(params: {
  tier: Pick<ArenaTierSpec, 'lowerRows' | 'upperRows'>;
  rakeMultiplier: number;
  hasVipBand: boolean;
  isFieldhouse?: boolean;
  rowStepD?: number;
}): SymmetricalArenaDimensions {
  const lowerRows = Math.min(13, Math.max(2, params.tier.lowerRows));
  const upperRows = Math.min(12, Math.max(0, params.tier.upperRows));
  const totalRows = lowerRows + upperRows;
  const scaleFactor = Math.max(0, Math.min(1, (totalRows - 3) / 17)); // 0 at 2k (3 rows) -> 1 at 20k (20 rows)
  const hasUpperDeck = upperRows > 0;

  // Sweeping pro-arena proportions: wider horizontal tread and gentler vertical rise (~19°-25° bowl rake)
  const rowStepD = params.rowStepD ?? Number((0.94 + scaleFactor * 0.24).toFixed(3));
  const rowStepH = Number(((0.30 + scaleFactor * 0.15) * params.rakeMultiplier).toFixed(3));
  const upperRowStepH = Number((rowStepH * 1.14).toFixed(3));
  const concourseDepth = hasUpperDeck
    ? params.hasVipBand
      ? 2.55
      : 1.15
    : params.hasVipBand
    ? 1.55
    : 0;
  const concourseRise = hasUpperDeck
    ? params.hasVipBand
      ? 1.65
      : 0.72
    : params.hasVipBand
    ? 1.05
    : 0;
  const rearWallOffset = hasUpperDeck ? 0.85 : 0.45;
  const radialStandDepth = Number(
    (lowerRows * rowStepD + concourseDepth + upperRows * rowStepD + rearWallOffset).toFixed(3)
  );
  const crownHeight = Number(
    (lowerRows * rowStepH + concourseRise + upperRows * upperRowStepH).toFixed(3)
  );
  const perimeterWallHeight = Number(
    (
      (params.isFieldhouse ? 1.5 : 0.95) +
      scaleFactor * (params.isFieldhouse ? 1.45 : 1.05)
    ).toFixed(3)
  );
  const octClearance = Number((1.65 + scaleFactor * 1.15).toFixed(3));

  return {
    lowerRows,
    upperRows,
    northLowerRows: lowerRows,
    southLowerRows: lowerRows,
    westLowerRows: lowerRows,
    eastLowerRows: lowerRows,
    northUpperRows: upperRows,
    southUpperRows: upperRows,
    westUpperRows: upperRows,
    eastUpperRows: upperRows,
    cornerLowerRows: lowerRows,
    cornerUpperRows: upperRows,
    rowStepD,
    rowStepH,
    upperRowStepH,
    concourseDepth,
    concourseRise,
    radialStandDepth,
    crownHeight,
    perimeterWallHeight,
    octApronClearanceX: octClearance,
    octApronClearanceZ: octClearance,
  };
}

export type SeatOccupantKind = 'empty' | 'home_primary' | 'home_secondary' | 'away_fan';

export interface SeatEvaluationInput {
  standIndex: number; // 0=far sideline, 1=left endzone, 2=right endzone, 3=near riser
  tierIndex: 0 | 1; // 0=lower bowl, 1=upper deck
  rowIndex: number;
  totalRowsInTier: number;
  colIndex: number;
  totalCols: number;
  occupancyRatio: number; // 0..1
  seed?: number;
}

function deterministicUnitNoise(a: number, b: number, c: number, seed = 17): number {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647 + seed * 1597334677) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

/**
 * Evaluates whether a specific stadium seat is occupied or empty based on
 * live attendance/capacity ratio. Fill radiates strictly from center line (sidelines)
 * and directly behind the goal (endzones), filling lower rows first and leaving corners last.
 */
export function evaluateArenaSeat(input: SeatEvaluationInput): SeatOccupantKind {
  const occ = Math.max(0, Math.min(1, input.occupancyRatio));
  if (occ <= 0.002) return 'empty';

  const normCol = input.totalCols > 1 ? input.colIndex / (input.totalCols - 1) : 0.5; // 0..1
  const centerDist = Math.abs(normCol - 0.5) * 2;
  const normRow =
    input.totalRowsInTier > 1 ? input.rowIndex / (input.totalRowsInTier - 1) : 0;

  const microNoise = deterministicUnitNoise(
    input.standIndex * 31 + input.tierIndex * 7 + input.rowIndex,
    input.colIndex,
    101,
    input.seed ?? 41
  );

  const fillPriority =
    centerDist * 0.64 +
    (input.tierIndex === 1 ? 0.19 : 0) +
    normRow * 0.13 +
    microNoise * 0.04;

  const normalizedRank = Math.max(0, Math.min(1, (fillPriority - 0.02) / 0.94));
  if (occ < 0.995 && normalizedRank > occ) {
    return 'empty';
  }

  // Dedicated away-supporter section behind the right goal (visible in Isometric cutaway, Top-Down & Endzone)
  const isAwayBlock =
    (input.standIndex === 2 && normCol >= 0.44) ||
    (input.standIndex === 0 && normCol > 0.86 && input.tierIndex === 1);
  if (isAwayBlock) {
    return 'away_fan';
  }

  const shirtRoll = deterministicUnitNoise(
    input.colIndex + 13,
    input.rowIndex + 29,
    input.standIndex + input.tierIndex * 5,
    (input.seed ?? 41) + 99
  );
  return shirtRoll < 0.68 ? 'home_primary' : 'home_secondary';
}

export interface ArenaArchitectureModel {
  design: ArenaDesignPreset;
  interior: ArenaInteriorPreset;
  features: ArenaInteriorFeatures;
  tier: ArenaTierSpec;
  capacity: number;
  attendance: number;
  emptySeats: number;
  occupancyRatio: number;
  utilizationPct: number;
  fanStrategy: FanStrategy;
  resolvedCreaseHex: string;
  resolvedCenterCircleHex: string;
  resolvedApronHex: string;
  resolvedSeatHex: string | null;
  showBroadcastCrew: boolean;
  showRafterBanners: boolean;
  showCrowdFlags: boolean;
  showTierRibbons: boolean;
  effectiveRoofStyle: ArenaInteriorRoofStyle;
  effectiveLightingPreset: ArenaLightingPresetId;
  effectiveBoardStyle: Exclude<ArenaBoardStyleId, 'auto'>;
  totalVisualSeats: number;
  occupiedVisualSeats: number;
}

export function buildArenaArchitectureModel(params: {
  capacity: number;
  attendance: number;
  designId?: ArenaDesignId | string | null;
  interiorId?: ArenaInteriorId | string | null;
  interiorFeatures?: Partial<ArenaInteriorFeatures> | null;
  customConfig?: ArenaVenueCustomConfig | null;
  clubColors: ArenaColorScheme;
  vipEnabled?: boolean;
  fanStrategy?: FanStrategy | string;
  seed?: number;
}): ArenaArchitectureModel {
  const safeCap = Math.max(500, Math.round(params.capacity || 4500));
  const safeAtt = Math.max(0, Math.min(safeCap, Math.round(params.attendance ?? safeCap * 0.85)));
  const occupancyRatio = safeCap > 0 ? Math.max(0, Math.min(1, safeAtt / safeCap)) : 0;
  const utilizationPct = Math.round(occupancyRatio * 100);
  const fanStrategy: FanStrategy =
    params.fanStrategy === 'ultras' ||
    params.fanStrategy === 'community' ||
    params.fanStrategy === 'corporate' ||
    params.fanStrategy === 'balanced'
      ? params.fanStrategy
      : params.vipEnabled
      ? 'corporate'
      : 'balanced';

  const designKey: ArenaDesignId =
    params.designId && params.designId in ARENA_DESIGN_PRESETS
      ? (params.designId as ArenaDesignId)
      : 'chevron_parquet';
  const design = ARENA_DESIGN_PRESETS[designKey];

  const interiorKey: ArenaInteriorId =
    params.interiorId && params.interiorId in ARENA_INTERIOR_PRESETS
      ? (params.interiorId as ArenaInteriorId)
      : 'hexenkessel_cauldron';
  const interior = ARENA_INTERIOR_PRESETS[interiorKey];

  const tier = resolveArenaScaleTier(safeCap, { vipEnabled: params.vipEnabled || fanStrategy === 'corporate' });

  const is360Bowl =
    interior.bowlGeometry === 'multi_purpose_bowl' ||
    interior.bowlGeometry === 'civic_coliseum' ||
    interior.bowlGeometry === 'halo_dome';

  const features: ArenaInteriorFeatures = {
    filledCorners: is360Bowl
      ? true
      : params.interiorFeatures?.filledCorners !== undefined
      ? Boolean(params.interiorFeatures.filledCorners)
      : interior.defaultFeatures.filledCorners,
    vipSuites:
      params.interiorFeatures?.vipSuites !== undefined
        ? Boolean(params.interiorFeatures.vipSuites)
        : Boolean(
            (interior.defaultFeatures.vipSuites && safeCap >= 5000) ||
              tier.hasVipBoxes ||
              params.vipEnabled ||
              fanStrategy === 'corporate'
          ),
    pressSeats:
      params.interiorFeatures?.pressSeats !== undefined
        ? Boolean(params.interiorFeatures.pressSeats)
        : interior.defaultFeatures.pressSeats,
    centerJumbotron:
      params.interiorFeatures?.centerJumbotron !== undefined
        ? Boolean(params.interiorFeatures.centerJumbotron)
        : Boolean(interior.defaultFeatures.centerJumbotron && safeCap >= 4500),
    standingTerrace:
      params.interiorFeatures?.standingTerrace !== undefined
        ? Boolean(params.interiorFeatures.standingTerrace)
        : interior.defaultFeatures.standingTerrace,
  };

  const custom = params.customConfig || {};
  const resolvedCreaseHex =
    custom.creaseColorOverride ||
    custom.apronColorOverride ||
    design.creasePaintOverride ||
    params.clubColors.courtPaintColor;
  const resolvedCenterCircleHex =
    custom.creaseColorOverride ||
    custom.apronColorOverride ||
    design.centerCircleOverride ||
    params.clubColors.courtPaintColor;
  const resolvedApronHex =
    custom.apronColorOverride || design.apronOverride || params.clubColors.courtApronColor;
  const resolvedSeatHex = custom.seatColorOverride || null;
  const showBroadcastCrew = custom.showBroadcastCrew !== false;
  const showRafterBanners = custom.showRafterBanners !== false;
  const showCrowdFlags = custom.showCrowdFlags !== false;
  const showTierRibbons = custom.showTierRibbons !== false;
  const effectiveRoofStyle: ArenaInteriorRoofStyle =
    custom.roofOverride && custom.roofOverride !== 'auto'
      ? custom.roofOverride
      : interior.roofStyle;
  const effectiveLightingPreset: ArenaLightingPresetId = custom.lightingPreset || 'auto';
  const effectiveBoardStyle: Exclude<ArenaBoardStyleId, 'auto'> =
    custom.boardStyle && custom.boardStyle !== 'auto'
      ? custom.boardStyle
      : interior.bowlGeometry === 'collegiate_pavilion'
      ? 'endzone_wall'
      : features.centerJumbotron
      ? interior.bowlGeometry === 'halo_dome'
        ? 'halo_ring'
        : 'jumbotron_cube'
      : 'classic_board';

  let totalVisualSeats = 0;
  let occupiedVisualSeats = 0;
  const stands: { standIdx: number; rows0: number; rows1: number; cols: number }[] = [
    { standIdx: 0, rows0: tier.lowerRows, rows1: tier.upperRows, cols: tier.sidelineCols },
    { standIdx: 1, rows0: Math.max(2, Math.ceil(tier.endzoneRows * 0.6)), rows1: Math.floor(tier.endzoneRows * 0.4), cols: tier.endzoneCols },
    { standIdx: 2, rows0: Math.max(2, Math.ceil(tier.endzoneRows * 0.6)), rows1: Math.floor(tier.endzoneRows * 0.4), cols: tier.endzoneCols },
  ];

  for (const st of stands) {
    for (let r = 0; r < st.rows0; r++) {
      for (let c = 0; c < st.cols; c++) {
        totalVisualSeats++;
        const kind = evaluateArenaSeat({
          standIndex: st.standIdx,
          tierIndex: 0,
          rowIndex: r,
          totalRowsInTier: st.rows0,
          colIndex: c,
          totalCols: st.cols,
          occupancyRatio,
          seed: params.seed,
        });
        if (kind !== 'empty') occupiedVisualSeats++;
      }
    }
    for (let r = 0; r < st.rows1; r++) {
      for (let c = 0; c < st.cols; c++) {
        totalVisualSeats++;
        const kind = evaluateArenaSeat({
          standIndex: st.standIdx,
          tierIndex: 1,
          rowIndex: r,
          totalRowsInTier: st.rows1,
          colIndex: c,
          totalCols: st.cols,
          occupancyRatio,
          seed: params.seed,
        });
        if (kind !== 'empty') occupiedVisualSeats++;
      }
    }
  }

  // Filled curved bowl corners add real visual seating wedges connecting sidelines & endzones
  if (features.filledCorners) {
    const cornerRows = Math.max(3, tier.lowerRows + Math.min(3, tier.upperRows));
    for (let r = 0; r < cornerRows; r++) {
      const arcCols = 4 + Math.floor(r * 0.9);
      for (let c = 0; c < arcCols; c++) {
        totalVisualSeats++;
        const kind = evaluateArenaSeat({
          standIndex: 0,
          tierIndex: r >= tier.lowerRows ? 1 : 0,
          rowIndex: r % Math.max(1, tier.lowerRows),
          totalRowsInTier: Math.max(1, tier.lowerRows),
          colIndex: c,
          totalCols: Math.max(4, arcCols),
          occupancyRatio,
          seed: (params.seed ?? 41) + 7,
        });
        if (kind !== 'empty') occupiedVisualSeats++;
      }
    }
  }

  return {
    design,
    interior,
    features,
    tier,
    capacity: safeCap,
    attendance: safeAtt,
    emptySeats: Math.max(0, safeCap - safeAtt),
    occupancyRatio,
    utilizationPct,
    fanStrategy,
    resolvedCreaseHex,
    resolvedCenterCircleHex,
    resolvedApronHex,
    resolvedSeatHex,
    showBroadcastCrew,
    showRafterBanners,
    showCrowdFlags,
    showTierRibbons,
    effectiveRoofStyle,
    effectiveLightingPreset,
    effectiveBoardStyle,
    totalVisualSeats,
    occupiedVisualSeats,
  };
}

export interface OpponentArenaProfile {
  arenaName: string;
  capacity: number;
  interiorId: ArenaInteriorId;
  designId: ArenaDesignId;
  features: ArenaInteriorFeatures;
  customConfig?: ArenaVenueCustomConfig;
}

function hashVenueSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Deterministically assigns a distinctive architectural profile to any rival opponent's home venue
 * so Away games in the 3D viewport rotate into an authentic, recognizable opponent arena.
 */
export function deriveOpponentArenaProfile(opponent: {
  id?: number | string;
  name: string;
  country?: string;
  stadium?: number;
  arenaDesign?: ArenaDesignId;
  arenaInterior?: ArenaInteriorId;
  arenaInteriorFeatures?: Partial<ArenaInteriorFeatures>;
  customArenaName?: string;
}): OpponentArenaProfile {
  const seed = hashVenueSeed(`${opponent.id ?? ''}:${opponent.name}`);
  const country = (opponent.country || 'GER').toUpperCase();

  const interiorId: ArenaInteriorId = resolveDefaultArenaInterior({
    id: opponent.id,
    name: opponent.name,
    country,
    stadium: opponent.stadium,
    arenaInterior: opponent.arenaInterior,
  });
  const designId: ArenaDesignId = resolveDefaultArenaDesign({
    id: opponent.id,
    name: opponent.name,
    country,
    arenaDesign: opponent.arenaDesign,
  });

  const original = getOriginalClubArenaProfile(opponent.name);
  const preset = ARENA_INTERIOR_PRESETS[interiorId];
  const capacity = Math.max(1800, Math.round(opponent.stadium || 3500 + ((seed % 11) * 850)));
  const features: ArenaInteriorFeatures = {
    filledCorners:
      opponent.arenaInteriorFeatures?.filledCorners ??
      original?.features?.filledCorners ??
      preset.defaultFeatures.filledCorners,
    vipSuites:
      opponent.arenaInteriorFeatures?.vipSuites ??
      original?.features?.vipSuites ??
      ((preset.defaultFeatures.vipSuites && capacity >= 5000) || capacity >= 8000),
    pressSeats:
      opponent.arenaInteriorFeatures?.pressSeats ??
      original?.features?.pressSeats ??
      preset.defaultFeatures.pressSeats,
    centerJumbotron:
      opponent.arenaInteriorFeatures?.centerJumbotron ??
      original?.features?.centerJumbotron ??
      ((preset.defaultFeatures.centerJumbotron && capacity >= 4500) || capacity >= 7500),
    standingTerrace:
      opponent.arenaInteriorFeatures?.standingTerrace ??
      original?.features?.standingTerrace ??
      preset.defaultFeatures.standingTerrace,
  };
  const customConfig: ArenaVenueCustomConfig | undefined =
    original?.roofOverride ||
    original?.lightingPreset ||
    original?.boardStyle ||
    original?.seatColorOverride ||
    original?.apronColorOverride ||
    original?.creaseColorOverride
      ? {
          roofOverride: original.roofOverride,
          lightingPreset: original.lightingPreset,
          boardStyle: original.boardStyle,
          seatColorOverride: original.seatColorOverride,
          apronColorOverride: original.apronColorOverride,
          creaseColorOverride: original.creaseColorOverride,
        }
      : undefined;

  const cleanCity = opponent.name
    .replace(/^(THW|SG|SC|HC|HSV|MT|TVB|TBV|TSV|Füchse|VfL|Rhein-Neckar|HSG|HBW|GWD|RK|BM|FC|PSG|IK|IFK|HBC|USAM|MOL-Pick|OTP Bank-Pick|Telekom)\s+/i, '')
    .trim();
  const suffixList =
    country === 'ESP' || country === 'POR'
      ? ['Palau', 'Pabellón', 'Arena']
      : country === 'FRA'
      ? ['Palais des Sports', 'Aréna', 'Hall']
      : country === 'DEN' || country === 'SWE' || country === 'NOR'
      ? ['Hallen', 'Arena', 'Forum']
      : ['Arena', 'Halle', 'Sportpark'];
  const arenaName =
    opponent.customArenaName ||
    original?.arenaName ||
    `${cleanCity || opponent.name} ${suffixList[seed % suffixList.length]}`;

  return {
    arenaName,
    capacity,
    interiorId,
    designId,
    features,
    customConfig,
  };
}

export interface MatchdayVenueContext {
  isHomeGame: boolean;
  venueName: string;
  hostClubName: string;
  visitorClubName: string;
  hostClubCode: string;
  visitorClubCode: string;
  hostCountry: string;
  visitorCountry: string;
  hostPrimaryHex: string;
  hostSecondaryHex: string;
  visitorPrimaryHex: string;
  visitorSecondaryHex: string;
  interiorId: ArenaInteriorId;
  designId: ArenaDesignId;
  features: Partial<ArenaInteriorFeatures>;
  customConfig?: ArenaVenueCustomConfig;
  capacity: number;
  attendance: number;
  /** Kit worn by the team on the left / home side of the 3D court (the user's squad when Home, opponent when Away) */
  hostKit: ClubKitDesign;
  /** Kit worn by the visiting team */
  visitorKit: ClubKitDesign;
  /** User squad's active kit (Home kit at home, Away kit on the road) */
  userKit: ClubKitDesign;
  /** Opponent squad's active kit */
  opponentKit: ClubKitDesign;
  /** Camera azimuth offset in radians: 0 for Home, Math.PI for Away so the 3D arena physically rotates 180° */
  cameraAzimuthOffsetRad: number;
}

export interface AwayFanPalette {
  /** Primary jersey color worn by the majority of away fans */
  primaryHex: string;
  /** Rich tonal companion (lifted for very dark primaries, club secondary for white-primary clubs) */
  deepHex: string;
  /** Authentic club secondary color worn by a share of away fans & scarves */
  secondaryHex: string;
  /** Primary color for waving flags in the away block */
  flagPrimaryHex: string;
  /** Secondary color for waving flags in the away block */
  flagSecondaryHex: string;
}

function parseHexRgbTuple(hex: string, fallback: [number, number, number]): [number, number, number] {
  const clean = normalizeKitHex(hex, '').replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function tupleToHex([r, g, b]: [number, number, number]): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${clamp(r).toString(16).padStart(2, '0')}${clamp(g).toString(16).padStart(2, '0')}${clamp(b)
    .toString(16)
    .padStart(2, '0')}`.toUpperCase();
}

function rgbTupleDistance(a: [number, number, number], b: [number, number, number]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function rgbTupleLuminance([r, g, b]: [number, number, number]): number {
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/**
 * Resolves the authentic 3D crowd palette for visiting supporters using the
 * visiting club's real primary & secondary club colors (never inventing arbitrary
 * fallback colors like yellow). In same-primary derbies (e.g. Leipzig green vs
 * Magdeburg green/red), promotes the visitor's real distinct secondary color so
 * the away block stays unmistakably true to the visiting club.
 */
export function resolveAwayFanPalette(params: {
  hostPrimaryHex?: string;
  visitorPrimaryHex?: string;
  visitorSecondaryHex?: string;
}): AwayFanPalette {
  const hostRgb = parseHexRgbTuple(params.hostPrimaryHex || '#DF642A', [223, 100, 42]);
  const rawVisPri = normalizeKitHex(params.visitorPrimaryHex, '#2563EB');
  const rawVisPriRgb = parseHexRgbTuple(rawVisPri, [37, 99, 235]);
  const rawVisPriLum = rgbTupleLuminance(rawVisPriRgb);

  const defaultSecHex = rawVisPriLum > 0.72 ? '#181C26' : '#F8FAFC';
  let rawVisSec = normalizeKitHex(params.visitorSecondaryHex, defaultSecHex);
  let rawVisSecRgb = parseHexRgbTuple(rawVisSec, parseHexRgbTuple(defaultSecHex, [248, 250, 252]));
  if (rgbTupleDistance(rawVisPriRgb, rawVisSecRgb) < 55) {
    rawVisSec = defaultSecHex;
    rawVisSecRgb = parseHexRgbTuple(rawVisSec, [248, 250, 252]);
  }

  let primaryHex = rawVisPri;
  let primaryRgb = rawVisPriRgb;
  let secondaryHex = rawVisSec;
  let secondaryRgb = rawVisSecRgb;

  // Same-color derby: if visitor's primary matches the host's primary AND visitor has a
  // vivid, non-white real club secondary (e.g. Magdeburg #E30613 red in Leipzig), co-lead with it.
  const isSamePrimaryDerby = rgbTupleDistance(rawVisPriRgb, hostRgb) < 62;
  const secLum = rgbTupleLuminance(rawVisSecRgb);
  if (
    isSamePrimaryDerby &&
    rgbTupleDistance(rawVisSecRgb, hostRgb) >= 85 &&
    secLum < 0.85
  ) {
    primaryHex = rawVisSec;
    primaryRgb = rawVisSecRgb;
    secondaryHex = rawVisPri;
    secondaryRgb = rawVisPriRgb;
  }

  const priLum = rgbTupleLuminance(primaryRgb);
  let deepHex: string;
  if (priLum > 0.84) {
    // White-primary clubs (e.g. THW Kiel white/black) pair with their dark club secondary instead of muddy grey
    deepHex =
      rgbTupleLuminance(secondaryRgb) < 0.08
        ? '#1C2230'
        : secondaryHex;
  } else if (priLum < 0.2) {
    // Very dark club primaries (e.g. Flensburg navy #002855, pure black) get a lifted tonal companion so
    // the club hue stays vivid and legible under cel-shading in a dark arena bowl
    deepHex = tupleToHex([
      primaryRgb[0] + (255 - primaryRgb[0]) * 0.18 + 14,
      primaryRgb[1] + (255 - primaryRgb[1]) * 0.18 + 14,
      primaryRgb[2] + (255 - primaryRgb[2]) * 0.22 + 18,
    ]);
  } else {
    deepHex = tupleToHex([
      primaryRgb[0] * 0.72,
      primaryRgb[1] * 0.72,
      primaryRgb[2] * 0.72,
    ]);
  }

  const flagPrimaryHex = priLum < 0.09 ? deepHex : primaryHex;
  const flagSecondaryHex =
    rgbTupleDistance(primaryRgb, secondaryRgb) >= 55
      ? rgbTupleLuminance(secondaryRgb) < 0.08
        ? '#1C2230'
        : secondaryHex
      : priLum > 0.65
      ? '#1C2230'
      : '#F8FAFC';

  return {
    primaryHex,
    deepHex,
    secondaryHex,
    flagPrimaryHex,
    flagSecondaryHex,
  };
}

export interface HostFanPalette {
  /** Primary jersey color worn by home fans */
  primaryHex: string;
  /** Companion shade (bold dark secondary for white-primary clubs, lifted shade for dark clubs, deeper shade for vivid clubs) */
  deepHex: string;
  /** Soft highlight jersey shade */
  lightHex: string;
  /** Authentic club secondary color */
  secondaryHex: string;
  /** Primary flag color */
  flagPrimaryHex: string;
  /** Secondary flag color */
  flagSecondaryHex: string;
  /** True when the club's primary color is near-white (e.g. THW Kiel) so crowds co-lead with secondary dark shirts */
  isLightPrimary: boolean;
}

/**
 * Resolves the authentic 3D home crowd palette so white-primary clubs (e.g. THW Kiel
 * #FFFFFF / #000000) pair crisp white with prominent dark club secondary shirts & flags
 * instead of muddy grey, and very dark primaries (e.g. Flensburg #002855) keep vivid legibility.
 */
export function resolveHostFanPalette(params: {
  hostPrimaryHex?: string;
  hostSecondaryHex?: string;
}): HostFanPalette {
  const primaryHex = normalizeKitHex(params.hostPrimaryHex, '#DF642A');
  const priRgb = parseHexRgbTuple(primaryHex, [223, 100, 42]);
  const priLum = rgbTupleLuminance(priRgb);

  const defaultSecHex = priLum > 0.72 ? '#181C26' : '#F8FAFC';
  let secondaryHex = normalizeKitHex(params.hostSecondaryHex, defaultSecHex);
  let secRgb = parseHexRgbTuple(secondaryHex, parseHexRgbTuple(defaultSecHex, [248, 250, 252]));
  if (rgbTupleDistance(priRgb, secRgb) < 55) {
    secondaryHex = defaultSecHex;
    secRgb = parseHexRgbTuple(secondaryHex, [248, 250, 252]);
  }

  const isLightPrimary = priLum > 0.84;
  const legibleSecHex =
    rgbTupleLuminance(secRgb) < 0.08 ? '#1C2230' : secondaryHex;

  let deepHex: string;
  let lightHex: string;
  if (isLightPrimary) {
    deepHex = legibleSecHex;
    lightHex = '#E2E8F0';
  } else if (priLum < 0.2) {
    deepHex = tupleToHex([
      priRgb[0] + (255 - priRgb[0]) * 0.18 + 14,
      priRgb[1] + (255 - priRgb[1]) * 0.18 + 14,
      priRgb[2] + (255 - priRgb[2]) * 0.22 + 18,
    ]);
    lightHex = tupleToHex([
      priRgb[0] + (255 - priRgb[0]) * 0.38,
      priRgb[1] + (255 - priRgb[1]) * 0.38,
      priRgb[2] + (255 - priRgb[2]) * 0.38,
    ]);
  } else {
    deepHex = tupleToHex([priRgb[0] * 0.68, priRgb[1] * 0.68, priRgb[2] * 0.68]);
    lightHex = tupleToHex([
      priRgb[0] + (255 - priRgb[0]) * 0.42,
      priRgb[1] + (255 - priRgb[1]) * 0.42,
      priRgb[2] + (255 - priRgb[2]) * 0.42,
    ]);
  }

  const flagPrimaryHex = priLum < 0.09 ? deepHex : primaryHex;
  const flagSecondaryHex = isLightPrimary ? legibleSecHex : legibleSecHex;

  return {
    primaryHex,
    deepHex,
    lightHex,
    secondaryHex: legibleSecHex,
    flagPrimaryHex,
    flagSecondaryHex,
    isLightPrimary,
  };
}

export function resolveMatchdayVenueContext(params: {
  isHomeGame: boolean;
  userClub: Partial<Club> & { name: string };
  userArenaName: string;
  userCapacity: number;
  userAttendance: number;
  userInteriorId: ArenaInteriorId;
  userDesignId: ArenaDesignId;
  userFeatures?: Partial<ArenaInteriorFeatures>;
  userCustomConfig?: ArenaVenueCustomConfig;
  opponent: {
    id?: number | string;
    name: string;
    code: string;
    color: string;
    color2?: string;
    country?: string;
    stadium?: number;
    arenaName?: string;
    tier?: number;
    baseOvr?: number;
  };
  userCode: string;
}): MatchdayVenueContext {
  const oppClubStub: Partial<Club> & { name: string } = {
    id: params.opponent.id ?? 999,
    name: params.opponent.name,
    color: params.opponent.color || '#1E293B',
    color2: params.opponent.color2,
    country: params.opponent.country || params.userClub.country || 'GER',
  };

  // Resolve each club's true home identity colors (for fans, flags, venue accents)
  // separately from clash-free on-court match kits (which often turn the visitor's away kit white/navy).
  const userClubKits = resolveClubKits(params.userClub);
  const oppClubKits = resolveClubKits(oppClubStub);

  const kits = resolveMatchupKits({
    userClub: params.userClub,
    opponentClub: oppClubStub,
    isUserHome: params.isHomeGame,
  });

  if (params.isHomeGame) {
    const mergedHomeFeatures = {
      ...resolveDefaultArenaFeatures(params.userClub),
      ...(params.userFeatures || {}),
    };
    const mergedHomeCustom = {
      ...resolveDefaultArenaCustomConfig(params.userClub),
      ...(params.userCustomConfig || {}),
    };
    return {
      isHomeGame: true,
      venueName: params.userArenaName,
      hostClubName: params.userClub.name,
      visitorClubName: params.opponent.name,
      hostClubCode: params.userCode,
      visitorClubCode: params.opponent.code,
      hostCountry: params.userClub.country || 'GER',
      visitorCountry: params.opponent.country || params.userClub.country || 'GER',
      hostPrimaryHex: userClubKits.home.primary,
      hostSecondaryHex: userClubKits.home.secondary,
      visitorPrimaryHex: oppClubKits.home.primary,
      visitorSecondaryHex: oppClubKits.home.secondary,
      interiorId: params.userInteriorId,
      designId: params.userDesignId,
      features: mergedHomeFeatures,
      customConfig: Object.keys(mergedHomeCustom).length > 0 ? mergedHomeCustom : undefined,
      capacity: params.userCapacity,
      attendance: params.userAttendance,
      hostKit: kits.hostKit,
      visitorKit: kits.visitorKit,
      userKit: kits.userKit,
      opponentKit: kits.opponentKit,
      cameraAzimuthOffsetRad: 0,
    };
  }

  const oppProfile = deriveOpponentArenaProfile({
    id: params.opponent.id,
    name: params.opponent.name,
    country: params.opponent.country || params.userClub.country,
    stadium: params.opponent.stadium,
    customArenaName: params.opponent.arenaName,
  });
  const oppTier = params.opponent.tier ?? params.userClub.tier ?? 1;
  const oppBaselineAtt = getClubStartingAttendance({
    id: params.opponent.id,
    name: params.opponent.name,
    tier: oppTier,
    stadium: oppProfile.capacity,
    baseOvr: params.opponent.baseOvr,
    country: params.opponent.country || params.userClub.country,
  });
  const oppStageA = calculateMatchdayAttendance({
    tier: oppTier,
    capacity: oppProfile.capacity,
    fanBase: Math.round(oppBaselineAtt * 1.05),
    baselineAttendance: oppBaselineAtt,
    opponentOvr: params.userClub.baseOvr ?? 76,
    avgLeagueOvr: params.opponent.baseOvr ?? 76,
    seed: hashVenueSeed(`${params.opponent.name}:${params.userClub.name}`) % 9973,
  });
  const oppAttendance = oppStageA.attendance;

  return {
    isHomeGame: false,
    venueName: oppProfile.arenaName,
    hostClubName: params.opponent.name,
    visitorClubName: params.userClub.name,
    hostClubCode: params.opponent.code,
    visitorClubCode: params.userCode,
    hostCountry: params.opponent.country || params.userClub.country || 'GER',
    visitorCountry: params.userClub.country || 'GER',
    hostPrimaryHex: oppClubKits.home.primary,
    hostSecondaryHex: oppClubKits.home.secondary,
    visitorPrimaryHex: userClubKits.home.primary,
    visitorSecondaryHex: userClubKits.home.secondary,
    interiorId: oppProfile.interiorId,
    designId: oppProfile.designId,
    features: oppProfile.features,
    customConfig: oppProfile.customConfig,
    capacity: oppProfile.capacity,
    attendance: oppAttendance,
    hostKit: kits.hostKit,
    visitorKit: kits.visitorKit,
    userKit: kits.userKit,
    opponentKit: kits.opponentKit,
    cameraAzimuthOffsetRad: Math.PI,
  };
}

export interface ArenaSizePreviewPreset {
  capacity: number;
  shortLabel: string;
  label: string;
  tierLabel: string;
}

export const ARENA_SIZE_PREVIEW_PRESETS: ArenaSizePreviewPreset[] = [
  { capacity: 1800, shortLabel: '1.8K', label: '1,800 seats', tierLabel: 'Regional Sportshalle' },
  { capacity: 4500, shortLabel: '4.5K', label: '4,500 seats', tierLabel: 'Municipal Bowl' },
  { capacity: 8500, shortLabel: '8.5K', label: '8,500 seats', tierLabel: 'Twin-Tier Cauldron' },
  { capacity: 13500, shortLabel: '13.5K', label: '13,500 seats', tierLabel: 'Championship Arena' },
  { capacity: 18500, shortLabel: '18.5K', label: '18,500 seats', tierLabel: 'Continental Super-Dome' },
  { capacity: 28000, shortLabel: '28K', label: '28,000 seats', tierLabel: 'World Cathedral' },
];

export interface BowlCustomizationCompatibility {
  interiorId: ArenaInteriorId;
  bowlGeometry: ArenaBowlGeometryStyle;
  is360Bowl: boolean;
  filledCornersLocked: boolean;
  hasOvalCourtsideSeating: boolean;
  supportsVipSuites: boolean;
  supportsPressSeats: boolean;
  supportsStandingTerrace: boolean;
  defaultBoardStyle: Exclude<ArenaBoardStyleId, 'auto'>;
  defaultRoofStyle: ArenaInteriorRoofStyle;
}

export function getBowlCustomizationCompatibility(
  interiorId: ArenaInteriorId
): BowlCustomizationCompatibility {
  const preset = ARENA_INTERIOR_PRESETS[interiorId] || ARENA_INTERIOR_PRESETS.hexenkessel_cauldron;
  const geom = preset.bowlGeometry;
  const is360Bowl =
    geom === 'multi_purpose_bowl' || geom === 'civic_coliseum' || geom === 'halo_dome';
  const defaultBoardStyle: Exclude<ArenaBoardStyleId, 'auto'> =
    geom === 'collegiate_pavilion'
      ? 'endzone_wall'
      : preset.defaultFeatures.centerJumbotron
      ? geom === 'halo_dome'
        ? 'halo_ring'
        : 'jumbotron_cube'
      : 'classic_board';

  return {
    interiorId: preset.id,
    bowlGeometry: geom,
    is360Bowl,
    filledCornersLocked: is360Bowl,
    hasOvalCourtsideSeating: geom === 'multi_purpose_bowl' || geom === 'civic_coliseum',
    supportsVipSuites: true,
    supportsPressSeats: true,
    supportsStandingTerrace: true,
    defaultBoardStyle,
    defaultRoofStyle: preset.roofStyle,
  };
}

export interface VenueCustomizationDraftState {
  interiorId: ArenaInteriorId;
  features: ArenaInteriorFeatures;
  custom: ArenaVenueCustomConfig;
}

export type VenueCustomizationAction =
  | { type: 'select_bowl'; interiorId: ArenaInteriorId }
  | { type: 'toggle_feature'; key: keyof ArenaInteriorFeatures }
  | { type: 'patch_custom'; patch: Partial<ArenaVenueCustomConfig> };

/**
 * Pure compatibility reconciler ensuring Bowl silhouettes, Roofs, Boards, and
 * Interior Feature toggles never enter contradictory or inert states.
 */
export function reconcileVenueCustomization(
  current: VenueCustomizationDraftState,
  action: VenueCustomizationAction
): VenueCustomizationDraftState {
  if (action.type === 'select_bowl') {
    const nextCompat = getBowlCustomizationCompatibility(action.interiorId);
    const prevCompat = getBowlCustomizationCompatibility(current.interiorId);
    const nextPreset =
      ARENA_INTERIOR_PRESETS[action.interiorId] || ARENA_INTERIOR_PRESETS.hexenkessel_cauldron;

    const boardStyle = current.custom.boardStyle || 'auto';
    const nextCenterJumbotron =
      boardStyle === 'jumbotron_cube' || boardStyle === 'halo_ring'
        ? true
        : boardStyle === 'endzone_wall' || boardStyle === 'classic_board'
        ? false
        : nextPreset.defaultFeatures.centerJumbotron;

    const nextFilledCorners = nextCompat.filledCornersLocked
      ? true
      : prevCompat.filledCornersLocked
      ? nextPreset.defaultFeatures.filledCorners
      : current.features.filledCorners;

    return {
      interiorId: nextPreset.id,
      features: {
        ...current.features,
        filledCorners: nextFilledCorners,
        centerJumbotron: nextCenterJumbotron,
      },
      custom: { ...current.custom },
    };
  }

  if (action.type === 'toggle_feature') {
    const compat = getBowlCustomizationCompatibility(current.interiorId);
    if (action.key === 'filledCorners' && compat.filledCornersLocked) {
      return {
        ...current,
        features: { ...current.features, filledCorners: true },
      };
    }

    const nextVal = !current.features[action.key];
    const nextFeatures: ArenaInteriorFeatures = {
      ...current.features,
      [action.key]: nextVal,
    };
    const nextCustom: ArenaVenueCustomConfig = { ...current.custom };

    if (action.key === 'centerJumbotron') {
      const currentBoard = nextCustom.boardStyle || 'auto';
      if (nextVal) {
        if (
          currentBoard === 'endzone_wall' ||
          currentBoard === 'classic_board' ||
          (currentBoard === 'auto' &&
            (compat.defaultBoardStyle === 'endzone_wall' ||
              compat.defaultBoardStyle === 'classic_board'))
        ) {
          nextCustom.boardStyle =
            compat.bowlGeometry === 'halo_dome' ? 'halo_ring' : 'jumbotron_cube';
        }
      } else {
        if (
          currentBoard === 'jumbotron_cube' ||
          currentBoard === 'halo_ring' ||
          (currentBoard === 'auto' &&
            (compat.defaultBoardStyle === 'jumbotron_cube' ||
              compat.defaultBoardStyle === 'halo_ring'))
        ) {
          nextCustom.boardStyle = 'classic_board';
        }
      }
    }

    return {
      interiorId: current.interiorId,
      features: nextFeatures,
      custom: nextCustom,
    };
  }

  const nextCustom: ArenaVenueCustomConfig = {
    ...current.custom,
    ...action.patch,
  };
  const nextFeatures: ArenaInteriorFeatures = { ...current.features };

  if (action.patch.boardStyle !== undefined) {
    const nextBoard = action.patch.boardStyle;
    if (nextBoard === 'jumbotron_cube' || nextBoard === 'halo_ring') {
      nextFeatures.centerJumbotron = true;
    } else if (nextBoard === 'endzone_wall' || nextBoard === 'classic_board') {
      nextFeatures.centerJumbotron = false;
    } else if (nextBoard === 'auto') {
      const preset =
        ARENA_INTERIOR_PRESETS[current.interiorId] || ARENA_INTERIOR_PRESETS.hexenkessel_cauldron;
      nextFeatures.centerJumbotron = preset.defaultFeatures.centerJumbotron;
    }
  }

  return {
    interiorId: current.interiorId,
    features: nextFeatures,
    custom: nextCustom,
  };
}

export interface OvalCourtsideDeck {
  side: 'north' | 'south' | 'west' | 'east';
  rowIndex: number;
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  depth: number;
}

export interface OvalCourtsideSeat {
  side: 'north' | 'south' | 'west' | 'east';
  rowIndex: number;
  colIndex: number;
  x: number;
  y: number;
  z: number;
  rotY: number;
  edgeFrac: number;
  sectionIndex: number;
  isHomeUltrasEnd: boolean;
}

export interface OvalCourtsideSeatingLayout {
  decks: OvalCourtsideDeck[];
  seats: OvalCourtsideSeat[];
  rowCount: number;
}

/**
 * Generates stepped 4-sided courtside seating inside the elliptical floor pit
 * of Multi-Purpose Bowl (Oval) and Civic Coliseum arenas. All decks and seats
 * are guaranteed to stay strictly clear of the court apron, LED boards,
 * broadcast desk, and inner elliptical retaining wall.
 */
export function buildOvalCourtsideSeatingLayout(params: {
  apronLength: number;
  apronWidth: number;
  innerPitRx: number;
  innerPitRz: number;
  capacity: number;
  isColiseum?: boolean;
}): OvalCourtsideSeatingLayout {
  const halfLen = params.apronLength * 0.5;
  const halfWid = params.apronWidth * 0.5;
  const safeRx = Math.max(halfLen + 3.2, params.innerPitRx - 0.55);
  const safeRz = Math.max(halfWid + 3.2, params.innerPitRz - 0.55);

  // 2 sleek VIP courtside rows for compact arenas, 3 gentle stepped rows for 4,500+ venues
  const rowCount = params.capacity >= 4500 ? 3 : 2;
  const stepD = 1.22;
  const stepH = 0.26;
  const baseStartOffset = 0.92; // starts cleanly outside the apron edge & 0.92m LED boards
  const seatPitch = 0.88;

  const decks: OvalCourtsideDeck[] = [];
  const seats: OvalCourtsideSeat[] = [];

  // North (-Z) and South (+Z) Sideline Courtside Risers
  for (const side of ['north', 'south'] as const) {
    const dir = side === 'north' ? -1 : 1;
    const sectionIndex = side === 'north' ? 91 : 92;
    const rotY = side === 'north' ? 0 : Math.PI;

    for (let r = 0; r < rowCount; r++) {
      const centerDist = halfWid + baseStartOffset + r * stepD;
      const outerEdgeDist = centerDist + stepD * 0.52;
      if (outerEdgeDist >= safeRz - 0.35) break;

      const ellipseMaxHalfX = safeRx * Math.sqrt(Math.max(0, 1 - (outerEdgeDist / safeRz) ** 2));
      const spanHalfX = Math.min(halfLen - 4.8, Math.max(0, ellipseMaxHalfX - 1.15));
      const spanLen = spanHalfX * 2;
      if (spanLen < 6.0) continue;

      const deckTopY = (r + 1) * stepH;
      const deckHeight = deckTopY + 0.24; // grounded solidly into the pit floor at y = -0.24
      decks.push({
        side,
        rowIndex: r,
        x: 0,
        y: deckTopY - deckHeight * 0.5,
        z: dir * centerDist,
        width: spanLen,
        height: deckHeight,
        depth: stepD + 0.06,
      });

      const usableSpan = spanLen - 1.2;
      const colCount = Math.max(6, Math.floor(usableSpan / seatPitch));
      const actualPitch = usableSpan / colCount;
      for (let c = 0; c < colCount; c++) {
        // Leave a crisp central courtside aisle on row 2+ for realistic VIP ingress
        if (r >= 1 && Math.abs(c - (colCount - 1) * 0.5) < 0.65) continue;
        const frac = (c + 0.5) / colCount;
        const sx = -usableSpan * 0.5 + (c + 0.5) * actualPitch;
        seats.push({
          side,
          rowIndex: r,
          colIndex: c,
          x: sx,
          y: deckTopY + 0.22,
          z: dir * centerDist,
          rotY,
          edgeFrac: Math.abs(frac - 0.5) * 2,
          sectionIndex,
          isHomeUltrasEnd: false,
        });
      }
    }
  }

  // West (-X) and East (+X) Baseline Courtside Risers behind both goals
  for (const side of ['west', 'east'] as const) {
    const dir = side === 'west' ? -1 : 1;
    const sectionIndex = side === 'west' ? 93 : 94;
    const rotY = side === 'west' ? Math.PI / 2 : -Math.PI / 2;

    for (let r = 0; r < rowCount; r++) {
      const centerDist = halfLen + baseStartOffset + r * stepD;
      const outerEdgeDist = centerDist + stepD * 0.52;
      if (outerEdgeDist >= safeRx - 0.35) break;

      const ellipseMaxHalfZ = safeRz * Math.sqrt(Math.max(0, 1 - (outerEdgeDist / safeRx) ** 2));
      const spanHalfZ = Math.min(halfWid - 3.6, Math.max(0, ellipseMaxHalfZ - 1.1));
      const spanLen = spanHalfZ * 2;
      if (spanLen < 5.0) continue;

      const deckTopY = (r + 1) * stepH;
      const deckHeight = deckTopY + 0.24;
      decks.push({
        side,
        rowIndex: r,
        x: dir * centerDist,
        y: deckTopY - deckHeight * 0.5,
        z: 0,
        width: stepD + 0.06,
        height: deckHeight,
        depth: spanLen,
      });

      const usableSpan = spanLen - 1.0;
      const colCount = Math.max(5, Math.floor(usableSpan / seatPitch));
      const actualPitch = usableSpan / colCount;
      for (let c = 0; c < colCount; c++) {
        const frac = (c + 0.5) / colCount;
        const sz = -usableSpan * 0.5 + (c + 0.5) * actualPitch;
        seats.push({
          side,
          rowIndex: r,
          colIndex: c,
          x: dir * centerDist,
          y: deckTopY + 0.22,
          z: sz,
          rotY,
          edgeFrac: Math.abs(frac - 0.5) * 2,
          sectionIndex,
          isHomeUltrasEnd: side === 'west',
        });
      }
    }
  }

  return {
    decks,
    seats,
    rowCount,
  };
}


