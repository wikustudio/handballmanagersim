import { ArenaBowlGeometryStyle, ArenaScaleTierId } from './arenaArchitecture';
import { computeEllipseSectionBoundaryAngles } from './arenaSeatLayout';
import { ActiveSponsorBrand, formatSponsorBoardText } from './sponsorBranding';

export interface ArenaSponsorPanel {
  label: string;
  subtitle: string;
  accentHex: string;
  bgHex: string;
}

export interface ArenaStairFlight {
  id: string;
  startX: number;
  startY: number;
  startZ: number;
  endX: number;
  endY: number;
  endZ: number;
  yaw: number;
  treadCount: number;
  tier?: 'lower' | 'upper';
}

export type ConcessionKind = 'snacks' | 'drinks' | 'merch' | 'grill';

export interface ArenaConcessionBooth {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  width: number;
  depth: number;
  kind: ConcessionKind;
  title: string;
  accentHex: string;
  placement: 'exterior_concourse';
  deckWidth: number;
  deckDepth: number;
  bistroCount: number;
}

export interface ArenaEntranceGate {
  id: string;
  label: string;
  gateCode: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  width: number;
  height: number;
  depth: number;
  turnstileCount: number;
  isGrand: boolean;
  isPrimary: boolean;
}

export interface ArenaConcourseBanner {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  width: number;
  height: number;
  panelIndex: number;
}

export type ArenaLifeAgentRole =
  | 'stair_walker'
  | 'concourse_stroller'
  | 'concession_walker'
  | 'concession_patron'
  | 'gate_walker';

export interface ArenaLifeAgent {
  id: number;
  role: ArenaLifeAgentRole;
  // Primary path endpoints (for stair_walker, concession_walker, and straight concourse_stroller)
  startX: number;
  startY: number;
  startZ: number;
  endX: number;
  endY: number;
  endZ: number;
  // Optional mid-waypoint so concession walkers curve smoothly around kiosks from under-stand archways
  midX?: number;
  midY?: number;
  midZ?: number;
  // Curved concourse arc parameters (optional, used by bowl/octagon strollers & outer promenade walkers)
  arcCenterRx?: number;
  arcCenterRz?: number;
  arcStartAng?: number;
  arcEndAng?: number;
  // Patron anchor
  baseYaw: number;
  speed: number;
  phase: number;
  holdingCup: boolean;
  isAwayFan: boolean;
  jerseyVariant: number;
  skinVariant: number;
  heightScale: number;
}

export interface ArenaLifeAgentPose {
  x: number;
  y: number;
  z: number;
  rotY: number;
  bobY: number;
  stridePhase: number;
}

export interface ArenaLifeTrafficCounts {
  stairWalkersPerFlight: number;
  indoorStrollers: number;
  concessionWalkersPerBooth: number;
  exteriorPromenadeWalkers: number;
  concessionPatronsPerBooth: number;
  gateWalkersPerGate: number;
}

/**
 * Scales indoor aisle walkers, concourse strollers, entrance gate streams, and concession foot traffic
 * smoothly in proportion to both occupancyRatio (attendance fill %) and arena capacity.
 */
export function resolveArenaLifeTrafficCounts(params: {
  occupancyRatio: number;
  capacity?: number;
  stairFlightCount: number;
  boothCount: number;
  gateCount?: number;
}): ArenaLifeTrafficCounts {
  const occ = Math.max(0, Math.min(1, params.occupancyRatio));
  if (occ <= 0.02) {
    return {
      stairWalkersPerFlight: 0,
      indoorStrollers: 0,
      concessionWalkersPerBooth: 0,
      exteriorPromenadeWalkers: 0,
      concessionPatronsPerBooth: 0,
      gateWalkersPerGate: 0,
    };
  }

  const safeCap = Math.max(800, params.capacity ?? 6500);
  // 0.65 for 2k halls -> 1.0 for 6.5k Bundesliga bowls -> 1.65 for 20k super-domes
  const capFactor = Math.max(0.62, Math.min(1.7, 0.55 + Math.sqrt(safeCap / 6500) * 0.55));
  const intensity = occ * capFactor;

  const stairWalkersPerFlight =
    params.stairFlightCount > 0
      ? Math.max(1, Math.min(5, Math.round(0.6 + intensity * 2.6)))
      : 0;
  const indoorStrollers = Math.max(4, Math.min(40, Math.round(3 + intensity * 20)));
  const concessionWalkersPerBooth =
    params.boothCount > 0
      ? Math.max(1, Math.min(4, Math.round(0.65 + intensity * 2.1)))
      : 0;
  const exteriorPromenadeWalkers =
    params.boothCount > 0
      ? Math.max(2, Math.min(28, Math.round(1.5 + intensity * 13)))
      : 0;
  const concessionPatronsPerBooth =
    params.boothCount > 0
      ? Math.max(1, Math.min(5, Math.round(0.75 + intensity * 2.7)))
      : 0;
  const gateWalkersPerGate =
    (params.gateCount ?? 0) > 0
      ? Math.max(1, Math.min(5, Math.round(0.8 + intensity * 2.6)))
      : 0;

  return {
    stairWalkersPerFlight,
    indoorStrollers,
    concessionWalkersPerBooth,
    exteriorPromenadeWalkers,
    concessionPatronsPerBooth,
    gateWalkersPerGate,
  };
}

export interface ArenaLifeLayoutParams {
  bowlGeometry: ArenaBowlGeometryStyle;
  capacity?: number;
  scaleTierId?: ArenaScaleTierId;
  lowerRows: number;
  upperRows?: number;
  endLowerRows: number;
  rowStepH: number;
  upperRowStepH?: number;
  rowStepD: number;
  pitElevOffset?: number;
  baseRx?: number;
  baseRz?: number;
  stepDr?: number;
  concRx?: number;
  concRz?: number;
  upperStartRx?: number;
  upperStartRz?: number;
  upperStartY?: number;
  concourseDepth?: number;
  concourseRise?: number;
  crownRx?: number;
  crownRz?: number;
  crownY?: number;
  rimTopY?: number;
  innerZ?: number;
  innerX?: number;
  sidelineSpan?: number;
  endzoneSpan?: number;
  filledCorners?: boolean;
  northCrownDist?: number;
  northWallTopY?: number;
  southCrownDist?: number;
  southWallTopY?: number;
  westCrownDist?: number;
  westWallTopY?: number;
  eastCrownDist?: number;
  eastWallTopY?: number;
  occupancyRatio: number;
  seed: number;
}

export interface ArenaLifeLayout {
  stairFlights: ArenaStairFlight[];
  concessionBooths: ArenaConcessionBooth[];
  entranceGates: ArenaEntranceGate[];
  concourseBanners: ArenaConcourseBanner[];
  agents: ArenaLifeAgent[];
}

function seededUnit(seed: number, idx: number): number {
  const h = (((seed * 374761393 + idx * 668265263) ^ 0x5bd1e995) >>> 0) % 10000;
  return h / 10000;
}

/**
 * Resolves unified, high-contrast sponsor + kit-maker panels for both the 3D Arena
 * (courtside LED ribbons, concourse fascia boards, apron decals) and the 3D Training Gym.
 */
export function resolveArenaSponsorSignage(params: {
  sponsors: ActiveSponsorBrand[];
  kitMakerLabel?: string | null;
  hostClubName: string;
  accentHex?: string;
  isHomeGame?: boolean;
  venueMode?: 'home' | 'away' | 'neutral';
}): ArenaSponsorPanel[] {
  const {
    sponsors,
    kitMakerLabel,
    hostClubName,
    accentHex = '#38BDF8',
    isHomeGame = true,
    venueMode,
  } = params;

  const effectiveMode: 'home' | 'away' | 'neutral' =
    venueMode ?? (isHomeGame ? 'home' : 'away');

  const panels: ArenaSponsorPanel[] = [];
  const seen = new Set<string>();

  const pushUnique = (panel: ArenaSponsorPanel) => {
    const key = panel.label.trim().toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    panels.push(panel);
  };

  if (effectiveMode === 'home') {
    for (const sp of sponsors) {
      const label = formatSponsorBoardText(sp.name, 20);
      if (!label) continue;
      const tierStyle =
        sp.tierTag === 'Megadeal'
          ? { accentHex: '#F59E0B', bgHex: '#1A1625', subtitle: 'PRINCIPAL PARTNER' }
          : sp.tierTag === 'Naming Rights'
          ? { accentHex: '#38BDF8', bgHex: '#101B2D', subtitle: 'ARENA PARTNER' }
          : sp.tierTag === 'Performance'
          ? { accentHex: '#10B981', bgHex: '#0F1F1D', subtitle: 'PERFORMANCE' }
          : { accentHex: '#60A5FA', bgHex: '#131C30', subtitle: 'OFFICIAL PARTNER' };
      pushUnique({
        label,
        subtitle: tierStyle.subtitle,
        accentHex: tierStyle.accentHex,
        bgHex: tierStyle.bgHex,
      });
    }

    const cleanKitMaker = (kitMakerLabel || '').trim();
    if (cleanKitMaker && cleanKitMaker.toLowerCase() !== 'unbranded') {
      pushUnique({
        label: formatSponsorBoardText(cleanKitMaker, 18),
        subtitle: 'OFFICIAL KIT MAKER',
        accentHex: '#F8FAFC',
        bgHex: '#111827',
      });
    }
  }

  if (effectiveMode === 'neutral') {
    pushUnique({
      label: 'CHAMPIONSHIP FINAL',
      subtitle: 'OFFICIAL SHOWCASE',
      accentHex: '#F59E0B',
      bgHex: '#121829',
    });
    pushUnique({
      label: 'EUROPEAN HANDBALL',
      subtitle: 'MATCHDAY LIVE',
      accentHex: '#38BDF8',
      bgHex: '#151E32',
    });
    pushUnique({
      label: 'FINALS SERIES',
      subtitle: 'NEUTRAL VENUE',
      accentHex: '#F8FAFC',
      bgHex: '#111827',
    });
    return panels;
  }

  const clubUpper = formatSponsorBoardText(hostClubName || 'HANDBALL CLUB', 20);
  if (panels.length < 3) {
    pushUnique({
      label: clubUpper,
      subtitle: effectiveMode === 'home' ? 'HOME OF HANDBALL' : 'MATCHDAY HOST',
      accentHex,
      bgHex: '#151E32',
    });
  }
  if (panels.length < 4) {
    pushUnique({
      label: 'EUROPEAN HANDBALL',
      subtitle: 'MATCHDAY LIVE',
      accentHex: '#F59E0B',
      bgHex: '#111827',
    });
  }

  return panels;
}

/**
 * Resolves the orbit lock state cleanly: orbit is enabled only when requested AND not simulating live.
 */
export function resolveOrbitInteractiveState(
  orbitEnabled: boolean,
  isSimulatingLive?: boolean
): boolean {
  return Boolean(orbitEnabled) && !Boolean(isSimulatingLive);
}

export interface CameraTargetSyncInput {
  cameraModeChanged: boolean;
  azimuthOffsetChanged: boolean;
  isSimulatingLive: boolean;
  wasSimulatingLive?: boolean;
  hasUserCustomOrbit: boolean;
}

/**
 * Decides whether a React prop update should reposition the 3D camera.
 *
 * - Explicit user camera preset changes (`Iso`, `TV`, `Court`, `Goal`, `Sky`, `Top`)
 *   always apply so the user's chosen view is immediately respected.
 * - Automatic home/away azimuth flips (`0 <-> Math.PI`) never hijack or bounce the
 *   camera during live simulation, on simulation finish, or after a user manually orbits.
 */
export function shouldApplyCameraTargetUpdate(input: CameraTargetSyncInput): boolean {
  if (input.cameraModeChanged) return true;
  if (input.isSimulatingLive || input.wasSimulatingLive) return false;
  if (input.hasUserCustomOrbit) return false;
  return input.azimuthOffsetChanged;
}

/**
 * Keeps the orthographic frustum height locked during live simulation so opponent
 * arena capacity changes across matchdays never pump or bounce the ISO zoom.
 */
export function resolveStableOrthoFrustumHeight(params: {
  computedFrustumH: number;
  lockedFrustumH: number | null;
  isSimulatingLive: boolean;
  cameraModeChanged: boolean;
}): number {
  if (params.isSimulatingLive && !params.cameraModeChanged && params.lockedFrustumH !== null) {
    return params.lockedFrustumH;
  }
  return params.computedFrustumH;
}

const CONCESSION_CATALOG: readonly {
  kind: ConcessionKind;
  title: string;
  accentHex: string;
}[] = [
  { kind: 'grill', title: 'PRETZEL & GRILL', accentHex: '#F59E0B' },
  { kind: 'drinks', title: 'ARENA DRINKS', accentHex: '#38BDF8' },
  { kind: 'merch', title: 'CLUB FAN SHOP', accentHex: '#EF4444' },
  { kind: 'grill', title: 'BRATWURST HUT', accentHex: '#FB923C' },
  { kind: 'drinks', title: 'BIERGARTEN', accentHex: '#F97316' },
  { kind: 'snacks', title: 'SNACK BAR', accentHex: '#10B981' },
  { kind: 'merch', title: 'JERSEY STORE', accentHex: '#8B5CF6' },
  { kind: 'snacks', title: 'COFFEE & BAKERY', accentHex: '#D97706' },
  { kind: 'drinks', title: 'CRAFT TAPROOM', accentHex: '#06B6D4' },
  { kind: 'merch', title: 'FAN PLAZA', accentHex: '#EC4899' },
];

export interface ConcessionScaleProfile {
  tierId: ArenaScaleTierId;
  count: number;
  width: number;
  depth: number;
  deckWidth: number;
  deckDepth: number;
  bistroCount: number;
}

export interface ArenaEntranceScaleProfile {
  tierId: ArenaScaleTierId;
  count: number;
  width: number;
  height: number;
  depth: number;
  turnstileCount: number;
  isGrand: boolean;
}

function resolveEffectiveExteriorTier(
  capacity?: number,
  scaleTierId?: ArenaScaleTierId
): ArenaScaleTierId {
  return (
    scaleTierId ??
    (typeof capacity === 'number'
      ? capacity < 3000
        ? 'sportshalle'
        : capacity < 6500
        ? 'municipal_bowl'
        : capacity < 11500
        ? 'bundesliga_cauldron'
        : capacity < 16000
        ? 'champions_palace'
        : 'pinnacle_dome'
      : 'bundesliga_cauldron')
  );
}

/**
 * Scales exterior under-stand concession count, pavilion size, and patio seating
 * smoothly from small regional Sportshallen (2 kiosks) up to 16k+ Super-Domes (10–12 pavilions).
 */
export function resolveConcessionScaleProfile(
  capacity?: number,
  scaleTierId?: ArenaScaleTierId
): ConcessionScaleProfile {
  const effectiveTier = resolveEffectiveExteriorTier(capacity, scaleTierId);
  const isMegaCathedral = typeof capacity === 'number' && capacity >= 22000;

  switch (effectiveTier) {
    case 'sportshalle':
      return {
        tierId: 'sportshalle',
        count: 2,
        width: 4.1,
        depth: 1.7,
        deckWidth: 5.8,
        deckDepth: 3.6,
        bistroCount: 1,
      };
    case 'municipal_bowl':
      return {
        tierId: 'municipal_bowl',
        count: 4,
        width: 4.6,
        depth: 1.8,
        deckWidth: 6.4,
        deckDepth: 3.8,
        bistroCount: 1,
      };
    case 'bundesliga_cauldron':
      return {
        tierId: 'bundesliga_cauldron',
        count: 6,
        width: 5.0,
        depth: 1.9,
        deckWidth: 7.0,
        deckDepth: 4.0,
        bistroCount: 2,
      };
    case 'champions_palace':
      return {
        tierId: 'champions_palace',
        count: 8,
        width: 5.4,
        depth: 2.0,
        deckWidth: 7.5,
        deckDepth: 4.2,
        bistroCount: 2,
      };
    case 'pinnacle_dome':
    default:
      return {
        tierId: 'pinnacle_dome',
        count: isMegaCathedral ? 12 : 10,
        width: 5.8,
        depth: 2.05,
        deckWidth: 8.0,
        deckDepth: 4.4,
        bistroCount: 3,
      };
  }
}

/**
 * Scales architectural exterior arena entrance gates, canopy scale, and turnstile lanes
 * smoothly from 1 cozy Main Gate (Sportshalle) up to 4–6 Grand Plaza Entrances (Super-Dome).
 */
export function resolveEntranceScaleProfile(
  capacity?: number,
  scaleTierId?: ArenaScaleTierId
): ArenaEntranceScaleProfile {
  const effectiveTier = resolveEffectiveExteriorTier(capacity, scaleTierId);
  const isMegaCathedral = typeof capacity === 'number' && capacity >= 22000;

  switch (effectiveTier) {
    case 'sportshalle':
      return {
        tierId: 'sportshalle',
        count: 1,
        width: 5.8,
        height: 3.25,
        depth: 2.2,
        turnstileCount: 2,
        isGrand: false,
      };
    case 'municipal_bowl':
      return {
        tierId: 'municipal_bowl',
        count: 2,
        width: 6.4,
        height: 3.5,
        depth: 2.35,
        turnstileCount: 3,
        isGrand: false,
      };
    case 'bundesliga_cauldron':
      return {
        tierId: 'bundesliga_cauldron',
        count: 3,
        width: 7.2,
        height: 3.8,
        depth: 2.55,
        turnstileCount: 4,
        isGrand: false,
      };
    case 'champions_palace':
      return {
        tierId: 'champions_palace',
        count: 4,
        width: 8.0,
        height: 4.1,
        depth: 2.75,
        turnstileCount: 5,
        isGrand: true,
      };
    case 'pinnacle_dome':
    default:
      return {
        tierId: 'pinnacle_dome',
        count: isMegaCathedral ? 6 : 4,
        width: 8.8,
        height: 4.4,
        depth: 2.95,
        turnstileCount: 6,
        isGrand: true,
      };
  }
}

function sampleOctagonPoint(rx: number, rz: number, t: number): { x: number; z: number } {
  const ch = 0.28;
  const cx = rx * (1 - ch);
  const cz = rz * (1 - ch);
  const verts: [number, number][] = [
    [-cx, -rz],
    [cx, -rz],
    [rx, -cz],
    [rx, cz],
    [cx, rz],
    [-cx, rz],
    [-rx, cz],
    [-rx, -cz],
  ];
  const segFloat = (((t % 1) + 1) % 1) * 8;
  const idx = Math.floor(segFloat);
  const frac = segFloat - idx;
  const a = verts[idx];
  const b = verts[(idx + 1) % 8];
  return {
    x: a[0] + (b[0] - a[0]) * frac,
    z: a[1] + (b[1] - a[1]) * frac,
  };
}

/**
 * Builds consistent staircases, exterior under-stand concourse concession kiosks (scaled by arena & tier),
 * concourse sponsor fascia boards, and animated fan movement paths across all 6 arena archetypes.
 */
export function buildArenaLifeLayout(params: ArenaLifeLayoutParams): ArenaLifeLayout {
  const {
    bowlGeometry,
    capacity,
    scaleTierId,
    lowerRows,
    upperRows = 0,
    endLowerRows,
    rowStepH,
    upperRowStepH = rowStepH * 1.14,
    rowStepD,
    pitElevOffset = 0,
    occupancyRatio,
    seed,
  } = params;

  const stairFlights: ArenaStairFlight[] = [];
  const concessionBooths: ArenaConcessionBooth[] = [];
  const entranceGates: ArenaEntranceGate[] = [];
  const concourseBanners: ArenaConcourseBanner[] = [];
  const concessionScale = resolveConcessionScaleProfile(capacity, scaleTierId);
  const entranceScale = resolveEntranceScaleProfile(capacity, scaleTierId);
  const exteriorGroundY = -0.14;

  const isElliptical =
    bowlGeometry === 'multi_purpose_bowl' || bowlGeometry === 'civic_coliseum';
  const isOctagon = bowlGeometry === 'halo_dome';

  if (isElliptical) {
    const baseRx = params.baseRx ?? 31.2;
    const baseRz = params.baseRz ?? 21.2;
    const stepDr = params.stepDr ?? 1.06;
    const concRx = params.concRx ?? baseRx + lowerRows * stepDr;
    const concRz = params.concRz ?? baseRz + lowerRows * stepDr;
    const lowerTopY = pitElevOffset + lowerRows * rowStepH;

    // 8 radial aisle staircases aligned dead-center with the uniform arc-length bowl seat aisle gaps
    const lowerMidRx = (baseRx + concRx) * 0.5;
    const lowerMidRz = (baseRz + concRz) * 0.5;
    const lowerAisleAngles = computeEllipseSectionBoundaryAngles(lowerMidRx, lowerMidRz, 8);
    for (let i = 0; i < lowerAisleAngles.length; i++) {
      const ang = lowerAisleAngles[i];
      const sx = Math.cos(ang) * (baseRx + 0.45);
      const sz = Math.sin(ang) * (baseRz + 0.45);
      const ex = Math.cos(ang) * (concRx - 0.15);
      const ez = Math.sin(ang) * (concRz - 0.15);
      stairFlights.push({
        id: `oval_stair_${i}`,
        startX: sx,
        startY: pitElevOffset + rowStepH * 0.55,
        startZ: sz,
        endX: ex,
        endY: lowerTopY + 0.12,
        endZ: ez,
        yaw: Math.atan2(-sx, -sz),
        treadCount: Math.max(4, lowerRows),
        tier: 'lower',
      });
    }

    // Matching 8 radial aisle staircases slicing cleanly through the upper bowl
    if (upperRows > 0 && params.upperStartRx && params.upperStartRz && params.upperStartY !== undefined) {
      const uStartRx = params.upperStartRx;
      const uStartRz = params.upperStartRz;
      const uEndRx = uStartRx + upperRows * stepDr;
      const uEndRz = uStartRz + upperRows * stepDr;
      const uStartY = params.upperStartY;
      const uTopY = uStartY + upperRows * upperRowStepH;
      const upperAisleAngles = computeEllipseSectionBoundaryAngles(
        (uStartRx + uEndRx) * 0.5,
        (uStartRz + uEndRz) * 0.5,
        8
      );
      for (let i = 0; i < upperAisleAngles.length; i++) {
        const ang = upperAisleAngles[i];
        const sx = Math.cos(ang) * (uStartRx + 0.35);
        const sz = Math.sin(ang) * (uStartRz + 0.35);
        const ex = Math.cos(ang) * (uEndRx - 0.15);
        const ez = Math.sin(ang) * (uEndRz - 0.15);
        stairFlights.push({
          id: `oval_upper_stair_${i}`,
          startX: sx,
          startY: uStartY + upperRowStepH * 0.55,
          startZ: sz,
          endX: ex,
          endY: uTopY + 0.12,
          endZ: ez,
          yaw: Math.atan2(-sx, -sz),
          treadCount: Math.max(4, upperRows),
          tier: 'upper',
        });
      }
    }

    // Exterior Arena Entrance Gates anchored flush on the primary cardinal axes
    const crownRx = params.crownRx ?? concRx + 5.8;
    const crownRz = params.crownRz ?? concRz + 5.8;
    const gateRx = crownRx + 2.35;
    const gateRz = crownRz + 2.35;
    const ovalGateSpecs: { ang: number; label: string; gateCode: string; isPrimary: boolean }[] = [
      { ang: Math.PI * 0.5, label: 'MAIN ENTRANCE', gateCode: 'GATE A', isPrimary: true },
      { ang: 0, label: 'EAST GATE', gateCode: 'GATE B', isPrimary: false },
      { ang: Math.PI, label: 'WEST GATE', gateCode: 'GATE C', isPrimary: false },
      { ang: -Math.PI * 0.5, label: 'NORTH GATE', gateCode: 'GATE D', isPrimary: false },
      { ang: Math.PI * 0.25, label: 'VIP ENTRANCE', gateCode: 'VIP E', isPrimary: false },
      { ang: -Math.PI * 0.75, label: 'CLUB ENTRANCE', gateCode: 'VIP F', isPrimary: false },
    ];
    ovalGateSpecs.slice(0, entranceScale.count).forEach((gs, idx) => {
      const gx = Math.cos(gs.ang) * gateRx;
      const gz = Math.sin(gs.ang) * gateRz;
      entranceGates.push({
        id: `oval_gate_${idx}`,
        label: gs.label,
        gateCode: gs.gateCode,
        x: gx,
        y: exteriorGroundY,
        z: gz,
        yaw: Math.atan2(gx, gz),
        width: gs.isPrimary ? entranceScale.width + 0.6 : entranceScale.width,
        height: gs.isPrimary ? entranceScale.height + 0.25 : entranceScale.height,
        depth: entranceScale.depth,
        turnstileCount: entranceScale.turnstileCount,
        isGrand: entranceScale.isGrand || gs.isPrimary,
        isPrimary: gs.isPrimary,
      });
    });

    // Exterior Under-Stand Concourse Pavilions sitting cleanly OUTSIDE the bowl wall between entrance gates
    // Ordered so default ISO (+X, +Z) immediately showcases the front promenade concessions!
    const extRx = crownRx + 3.25;
    const extRz = crownRz + 3.25;
    const boothAngles = [
      Math.PI * 0.37,  // 1. South-East front-right (prime ISO)
      Math.PI * 0.13,  // 2. East-South-East right flank (prime ISO)
      Math.PI * 0.63,  // 3. South-West front-left (prime ISO)
      -Math.PI * 0.13, // 4. East-North-East right-rear (visible ISO)
      Math.PI * 0.87,  // 5. West-South-West left flank
      -Math.PI * 0.37, // 6. North-East rear-right
      Math.PI * 0.75,  // 7. South-West corner plaza
      -Math.PI * 0.25, // 8. North-East corner plaza
      -Math.PI * 0.63, // 9. North-West rear-left
      -Math.PI * 0.87, // 10. West-North-West left-rear
      Math.PI * 0.58,  // 11. South-South-West mega promenade (22k+)
      -Math.PI * 0.42, // 12. North-North-East mega promenade (22k+)
    ].slice(0, concessionScale.count);

    boothAngles.forEach((ang, idx) => {
      const bx = Math.cos(ang) * extRx;
      const bz = Math.sin(ang) * extRz;
      const spec = CONCESSION_CATALOG[idx % CONCESSION_CATALOG.length];
      concessionBooths.push({
        id: `oval_booth_${idx}`,
        x: bx,
        y: exteriorGroundY,
        z: bz,
        yaw: Math.atan2(bx, bz),
        width: concessionScale.width,
        depth: concessionScale.depth,
        kind: spec.kind,
        title: spec.title,
        accentHex: spec.accentHex,
        placement: 'exterior_concourse',
        deckWidth: concessionScale.deckWidth,
        deckDepth: concessionScale.deckDepth,
        bistroCount: concessionScale.bistroCount,
      });
    });

    // 6 concourse fascia sponsor boards around the inner rim facing the court
    const bannerAngles = [
      -Math.PI * 0.62,
      -Math.PI * 0.5,
      -Math.PI * 0.38,
      Math.PI * 0.0,
      Math.PI,
      Math.PI * 0.5,
    ];
    bannerAngles.forEach((ang, idx) => {
      const bx = Math.cos(ang) * (concRx - 0.12);
      const bz = Math.sin(ang) * (concRz - 0.12);
      concourseBanners.push({
        id: `oval_banner_${idx}`,
        x: bx,
        y: lowerTopY + 0.44,
        z: bz,
        yaw: Math.atan2(-bx, -bz),
        width: 7.4,
        height: 0.78,
        panelIndex: idx,
      });
    });
  } else if (isOctagon) {
    const baseRx = params.baseRx ?? 26.2;
    const baseRz = params.baseRz ?? 16.6;
    const stepDr = params.stepDr ?? 1.06;
    const concRx = params.concRx ?? baseRx + lowerRows * stepDr;
    const concRz = params.concRz ?? baseRz + lowerRows * stepDr;
    const lowerTopY = lowerRows * rowStepH;

    // 8 aisle staircases along octagonal facets
    for (let i = 0; i < 8; i++) {
      const t = (i + 0.02) / 8;
      const p0 = sampleOctagonPoint(baseRx + 0.45, baseRz + 0.45, t);
      const p1 = sampleOctagonPoint(concRx - 0.15, concRz - 0.15, t);
      stairFlights.push({
        id: `oct_stair_${i}`,
        startX: p0.x,
        startY: rowStepH * 0.55,
        startZ: p0.z,
        endX: p1.x,
        endY: lowerTopY + 0.12,
        endZ: p1.z,
        yaw: Math.atan2(-p0.x, -p0.z),
        treadCount: Math.max(4, lowerRows),
        tier: 'lower',
      });
    }

    // Matching 8 octagonal upper-deck staircases aligned directly above the lower aisles
    if (upperRows > 0 && params.upperStartRx && params.upperStartRz && params.upperStartY !== undefined) {
      const uStartRx = params.upperStartRx;
      const uStartRz = params.upperStartRz;
      const uEndRx = uStartRx + upperRows * stepDr;
      const uEndRz = uStartRz + upperRows * stepDr;
      const uStartY = params.upperStartY;
      const uTopY = uStartY + upperRows * upperRowStepH;
      for (let i = 0; i < 8; i++) {
        const t = (i + 0.02) / 8;
        const p0 = sampleOctagonPoint(uStartRx + 0.35, uStartRz + 0.35, t);
        const p1 = sampleOctagonPoint(uEndRx - 0.15, uEndRz - 0.15, t);
        stairFlights.push({
          id: `oct_upper_stair_${i}`,
          startX: p0.x,
          startY: uStartY + upperRowStepH * 0.52,
          startZ: p0.z,
          endX: p1.x,
          endY: uTopY + 0.08,
          endZ: p1.z,
          yaw: Math.atan2(-p0.x, -p0.z),
          treadCount: Math.max(4, upperRows),
          tier: 'upper',
        });
      }
    }

    // Exterior Arena Entrance Gates anchored flush on octagonal cardinal & VIP chamfer facets
    const crownRx = params.crownRx ?? concRx + 5.6;
    const crownRz = params.crownRz ?? concRz + 5.6;
    const gateRx = crownRx + 2.35;
    const gateRz = crownRz + 2.35;
    const octGateSpecs: { t: number; yaw: number; label: string; gateCode: string; isPrimary: boolean }[] = [
      { t: 0.5625, yaw: 0, label: 'MAIN ENTRANCE', gateCode: 'GATE A', isPrimary: true },
      { t: 0.3125, yaw: Math.PI / 2, label: 'EAST GATE', gateCode: 'GATE B', isPrimary: false },
      { t: 0.8125, yaw: -Math.PI / 2, label: 'WEST GATE', gateCode: 'GATE C', isPrimary: false },
      { t: 0.0625, yaw: Math.PI, label: 'NORTH GATE', gateCode: 'GATE D', isPrimary: false },
      { t: 0.4375, yaw: Math.PI * 0.25, label: 'VIP ENTRANCE', gateCode: 'VIP E', isPrimary: false },
      { t: 0.9375, yaw: -Math.PI * 0.75, label: 'CLUB ENTRANCE', gateCode: 'VIP F', isPrimary: false },
    ];
    octGateSpecs.slice(0, entranceScale.count).forEach((gs, idx) => {
      const pt = sampleOctagonPoint(gateRx, gateRz, gs.t);
      entranceGates.push({
        id: `oct_gate_${idx}`,
        label: gs.label,
        gateCode: gs.gateCode,
        x: pt.x,
        y: exteriorGroundY,
        z: pt.z,
        yaw: gs.yaw,
        width: gs.isPrimary ? entranceScale.width + 0.6 : entranceScale.width,
        height: gs.isPrimary ? entranceScale.height + 0.25 : entranceScale.height,
        depth: entranceScale.depth,
        turnstileCount: entranceScale.turnstileCount,
        isGrand: entranceScale.isGrand || gs.isPrimary,
        isPrimary: gs.isPrimary,
      });
    });

    // Exterior Under-Stand Concourse Pavilions outside the octagonal base walls flanking entrance gates
    const extRx = crownRx + 3.25;
    const extRz = crownRz + 3.25;
    // Prioritize South, East, SW, NE flanks for instant ISO readability, zero gate overlap
    const octBoothSlots: { t: number; yaw?: number }[] = [
      { t: 0.525, yaw: 0 },            // 1. South-East inner flank (prime ISO)
      { t: 0.355, yaw: Math.PI / 2 },  // 2. East-South flank (prime ISO)
      { t: 0.60, yaw: 0 },             // 3. South-West inner flank (prime ISO)
      { t: 0.27, yaw: Math.PI / 2 },   // 4. East-North flank (prime ISO)
      { t: 0.6875 },                   // 5. SW chamfer plaza (visible ISO)
      { t: 0.1875 },                   // 6. NE chamfer plaza (visible ISO)
      { t: 0.77, yaw: -Math.PI / 2 },  // 7. West-South flank
      { t: 0.10, yaw: Math.PI },       // 8. North-East flank
      { t: 0.855, yaw: -Math.PI / 2 }, // 9. West-North flank
      { t: 0.025, yaw: Math.PI },      // 10. North-West flank
      { t: 0.506, yaw: 0 },            // 11. South-East outer flank (22k+)
      { t: 0.619, yaw: 0 },            // 12. South-West outer flank (22k+)
    ];
    octBoothSlots.slice(0, concessionScale.count).forEach((slot, idx) => {
      const pt = sampleOctagonPoint(extRx, extRz, slot.t);
      const spec = CONCESSION_CATALOG[idx % CONCESSION_CATALOG.length];
      concessionBooths.push({
        id: `oct_booth_${idx}`,
        x: pt.x,
        y: exteriorGroundY,
        z: pt.z,
        yaw: slot.yaw ?? Math.atan2(pt.x, pt.z),
        width: concessionScale.width,
        depth: concessionScale.depth,
        kind: spec.kind,
        title: spec.title,
        accentHex: spec.accentHex,
        placement: 'exterior_concourse',
        deckWidth: concessionScale.deckWidth,
        deckDepth: concessionScale.deckDepth,
        bistroCount: concessionScale.bistroCount,
      });
    });

    // 6 concourse fascia sponsor banners facing the court
    const bannerTs = [0.05, 0.11, 0.31, 0.56, 0.62, 0.81];
    bannerTs.forEach((t, idx) => {
      const pt = sampleOctagonPoint(concRx - 0.12, concRz - 0.12, t);
      concourseBanners.push({
        id: `oct_banner_${idx}`,
        x: pt.x,
        y: lowerTopY + 0.48,
        z: pt.z,
        yaw: Math.atan2(-pt.x, -pt.z),
        width: 6.8,
        height: 0.74,
        panelIndex: idx,
      });
    });
  } else {
    // Orthogonal archetypes: collegiate_pavilion, historic_fieldhouse, euro_cauldron
    const innerZ = params.innerZ ?? 13.85;
    const innerX = params.innerX ?? 23.85;
    const sidelineSpan = params.sidelineSpan ?? 46;
    const endzoneSpan = params.endzoneSpan ?? 24;
    const symEndRows = Math.max(lowerRows, endLowerRows);
    const northEndD = innerZ + lowerRows * rowStepD;
    const southRows = lowerRows;
    const southEndD = innerZ + southRows * rowStepD;
    const endDist = innerX + symEndRows * rowStepD;
    const lowerTopY = lowerRows * rowStepH;
    const southTopY = southRows * rowStepH;
    const endTopY = symEndRows * rowStepH;

    // Sideline aisle staircases at the exact 0.33 and 0.66 column aisle breaks
    const sidelineAisleXs = [-sidelineSpan * 0.17, sidelineSpan * 0.17];
    sidelineAisleXs.forEach((ax, idx) => {
      // North sideline stairs
      stairFlights.push({
        id: `ortho_north_stair_${idx}`,
        startX: ax,
        startY: rowStepH * 0.55,
        startZ: -(innerZ + 0.45),
        endX: ax,
        endY: lowerTopY + 0.12,
        endZ: -(northEndD - 0.15),
        yaw: 0,
        treadCount: Math.max(4, lowerRows),
      });
      // South sideline stairs (symmetrical with North)
      stairFlights.push({
        id: `ortho_south_stair_${idx}`,
        startX: ax,
        startY: rowStepH * 0.55,
        startZ: innerZ + 0.45,
        endX: ax,
        endY: southTopY + 0.12,
        endZ: southEndD - 0.15,
        yaw: Math.PI,
        treadCount: Math.max(4, southRows),
      });
    });

    // East & West endzone aisle staircases (symmetrical depth with sidelines)
    const endAisleZs = [-endzoneSpan * 0.17, endzoneSpan * 0.17];
    endAisleZs.forEach((az, idx) => {
      stairFlights.push({
        id: `ortho_east_stair_${idx}`,
        startX: innerX + 0.45,
        startY: rowStepH * 0.55,
        startZ: az,
        endX: endDist - 0.15,
        endY: endTopY + 0.12,
        endZ: az,
        yaw: -Math.PI / 2,
        treadCount: Math.max(4, symEndRows),
      });
      stairFlights.push({
        id: `ortho_west_stair_${idx}`,
        startX: -(innerX + 0.45),
        startY: rowStepH * 0.55,
        startZ: az,
        endX: -(endDist - 0.15),
        endY: endTopY + 0.12,
        endZ: az,
        yaw: Math.PI / 2,
        treadCount: Math.max(4, symEndRows),
        tier: 'lower',
      });
    });

    // Matching upper-deck orthogonal aisle staircases aligned directly above lower aisles
    if (upperRows > 0) {
      const cDepth = params.concourseDepth ?? 1.15;
      const cRise = params.concourseRise ?? 0.72;
      const northUpperStart = northEndD + cDepth;
      const northUpperEnd = northUpperStart + upperRows * rowStepD;
      const southUpperStart = southEndD + cDepth;
      const southUpperEnd = southUpperStart + upperRows * rowStepD;
      const endUpperStart = endDist + cDepth;
      const endUpperEnd = endUpperStart + upperRows * rowStepD;
      const uBaseY = lowerTopY + cRise;
      const uTopY = uBaseY + upperRows * upperRowStepH;

      sidelineAisleXs.forEach((ax, idx) => {
        stairFlights.push({
          id: `ortho_north_upper_stair_${idx}`,
          startX: ax,
          startY: uBaseY + upperRowStepH * 0.52,
          startZ: -(northUpperStart + 0.35),
          endX: ax,
          endY: uTopY + 0.08,
          endZ: -(northUpperEnd - 0.15),
          yaw: 0,
          treadCount: Math.max(4, upperRows),
          tier: 'upper',
        });
        stairFlights.push({
          id: `ortho_south_upper_stair_${idx}`,
          startX: ax,
          startY: uBaseY + upperRowStepH * 0.52,
          startZ: southUpperStart + 0.35,
          endX: ax,
          endY: uTopY + 0.08,
          endZ: southUpperEnd - 0.15,
          yaw: Math.PI,
          treadCount: Math.max(4, upperRows),
          tier: 'upper',
        });
      });

      endAisleZs.forEach((az, idx) => {
        stairFlights.push({
          id: `ortho_east_upper_stair_${idx}`,
          startX: endUpperStart + 0.35,
          startY: uBaseY + upperRowStepH * 0.52,
          startZ: az,
          endX: endUpperEnd - 0.15,
          endY: uTopY + 0.08,
          endZ: az,
          yaw: -Math.PI / 2,
          treadCount: Math.max(4, upperRows),
          tier: 'upper',
        });
        stairFlights.push({
          id: `ortho_west_upper_stair_${idx}`,
          startX: -(endUpperStart + 0.35),
          startY: uBaseY + upperRowStepH * 0.52,
          startZ: az,
          endX: -(endUpperEnd - 0.15),
          endY: uTopY + 0.08,
          endZ: az,
          yaw: Math.PI / 2,
          treadCount: Math.max(4, upperRows),
          tier: 'upper',
        });
      });
    }

    // Exterior Arena Entrance Gates anchored dead-center on each outer stand facade
    const northCrownD = params.northCrownDist ?? northEndD + 2.2;
    const southCrownD = params.southCrownDist ?? northCrownD;
    const westCrownD = params.westCrownDist ?? endDist + 2.2;
    const eastCrownD = params.eastCrownDist ?? westCrownD;

    const orthoGateSpecs: { x: number; z: number; yaw: number; label: string; gateCode: string; isPrimary: boolean }[] = [
      { x: 0, z: southCrownD + 2.2, yaw: 0, label: 'MAIN ENTRANCE', gateCode: 'GATE A', isPrimary: true },
      { x: eastCrownD + 2.2, z: 0, yaw: Math.PI / 2, label: 'EAST GATE', gateCode: 'GATE B', isPrimary: false },
      { x: -(westCrownD + 2.2), z: 0, yaw: -Math.PI / 2, label: 'WEST GATE', gateCode: 'GATE C', isPrimary: false },
      { x: 0, z: -(northCrownD + 2.2), yaw: Math.PI, label: 'NORTH GATE', gateCode: 'GATE D', isPrimary: false },
      { x: eastCrownD + 2.2, z: southCrownD + 1.4, yaw: Math.PI / 4, label: 'VIP ENTRANCE', gateCode: 'VIP E', isPrimary: false },
      { x: -(westCrownD + 2.2), z: -(northCrownD + 1.4), yaw: -Math.PI * 0.75, label: 'CLUB ENTRANCE', gateCode: 'VIP F', isPrimary: false },
    ];
    orthoGateSpecs.slice(0, entranceScale.count).forEach((gs, idx) => {
      entranceGates.push({
        id: `ortho_gate_${idx}`,
        label: gs.label,
        gateCode: gs.gateCode,
        x: gs.x,
        y: exteriorGroundY,
        z: gs.z,
        yaw: gs.yaw,
        width: gs.isPrimary ? entranceScale.width + 0.6 : entranceScale.width,
        height: gs.isPrimary ? entranceScale.height + 0.25 : entranceScale.height,
        depth: entranceScale.depth,
        turnstileCount: entranceScale.turnstileCount,
        isGrand: entranceScale.isGrand || gs.isPrimary,
        isPrimary: gs.isPrimary,
      });
    });

    // Exterior Under-Stand Concourse Pavilions placed strictly OUTSIDE the outer arena walls
    // flanking the cardinal entrance gates with generous walkway clearance on all 4 promenades
    const primaryGateApronHalf = (entranceScale.width + 0.6 + 2.4) * 0.5;
    const flankGateApronHalf = (entranceScale.width + 2.4) * 0.5;
    const boothDeckHalf = concessionScale.deckWidth * 0.5;
    const innerSideX = Math.max(
      sidelineSpan * 0.27,
      primaryGateApronHalf + boothDeckHalf + 2.6
    );
    const maxSafeSideX = Math.max(innerSideX + concessionScale.deckWidth + 2.2, eastCrownD - boothDeckHalf - 2.4);
    const outerSideX = Math.min(
      maxSafeSideX,
      innerSideX + concessionScale.deckWidth + 3.0
    );
    const endFlankZ = Math.max(
      endzoneSpan * 0.44,
      flankGateApronHalf + boothDeckHalf + 2.5
    );
    const allOrthoExteriorSlots: { x: number; z: number; yaw: number }[] = [
      // 1. South-East inner promenade (prime ISO)
      { x: innerSideX, z: southCrownD + 2.65, yaw: 0 },
      // 2. East-South flank (prime ISO)
      { x: eastCrownD + 2.65, z: endFlankZ, yaw: Math.PI / 2 },
      // 3. South-West inner promenade (prime ISO)
      { x: -innerSideX, z: southCrownD + 2.65, yaw: 0 },
      // 4. East-North flank (prime ISO)
      { x: eastCrownD + 2.65, z: -endFlankZ, yaw: Math.PI / 2 },
      // 5. South-East outer promenade (prime ISO)
      { x: outerSideX, z: southCrownD + 2.65, yaw: 0 },
      // 6. South-West outer promenade (visible ISO)
      { x: -outerSideX, z: southCrownD + 2.65, yaw: 0 },
      // 7. West-South flank
      { x: -(westCrownD + 2.65), z: endFlankZ, yaw: -Math.PI / 2 },
      // 8. North-East inner promenade
      { x: innerSideX, z: -(northCrownD + 2.65), yaw: Math.PI },
      // 9. West-North flank
      { x: -(westCrownD + 2.65), z: -endFlankZ, yaw: -Math.PI / 2 },
      // 10. North-West inner promenade
      { x: -innerSideX, z: -(northCrownD + 2.65), yaw: Math.PI },
      // 11. North-East outer promenade (22k+)
      { x: outerSideX, z: -(northCrownD + 2.65), yaw: Math.PI },
      // 12. North-West outer promenade (22k+)
      { x: -outerSideX, z: -(northCrownD + 2.65), yaw: Math.PI },
    ];

    allOrthoExteriorSlots.slice(0, concessionScale.count).forEach((pos, idx) => {
      const spec = CONCESSION_CATALOG[idx % CONCESSION_CATALOG.length];
      concessionBooths.push({
        id: `ortho_booth_${idx}`,
        x: pos.x,
        y: exteriorGroundY,
        z: pos.z,
        yaw: pos.yaw,
        width: concessionScale.width,
        depth: concessionScale.depth,
        kind: spec.kind,
        title: spec.title,
        accentHex: spec.accentHex,
        placement: 'exterior_concourse',
        deckWidth: concessionScale.deckWidth,
        deckDepth: concessionScale.deckDepth,
        bistroCount: concessionScale.bistroCount,
      });
    });

    // 6 concourse fascia sponsor banners along north, east, west, and south fascia faces
    const orthoBanners: { x: number; y: number; z: number; yaw: number; width: number }[] = [
      { x: -13.2, y: lowerTopY + 0.45, z: -(northEndD - 0.02), yaw: 0, width: 9.2 },
      { x: 0, y: lowerTopY + 0.45, z: -(northEndD - 0.02), yaw: 0, width: 9.2 },
      { x: 13.2, y: lowerTopY + 0.45, z: -(northEndD - 0.02), yaw: 0, width: 9.2 },
      { x: endDist - 0.02, y: endTopY + 0.45, z: 0, yaw: -Math.PI / 2, width: 9.0 },
      { x: -(endDist - 0.02), y: endTopY + 0.45, z: 0, yaw: Math.PI / 2, width: 9.0 },
      { x: 0, y: southTopY + 0.45, z: southEndD - 0.02, yaw: Math.PI, width: 10.0 },
    ];
    orthoBanners.forEach((b, idx) => {
      concourseBanners.push({
        id: `ortho_banner_${idx}`,
        x: b.x,
        y: b.y,
        z: b.z,
        yaw: b.yaw,
        width: b.width,
        height: 0.78,
        panelIndex: idx,
      });
    });
  }

  // Generate lively animated fans scaled smoothly to attendance (occupancyRatio) and arena capacity
  const clampedOcc = Math.max(0, Math.min(1, occupancyRatio));
  const agents: ArenaLifeAgent[] = [];
  if (clampedOcc > 0.02) {
    let nextId = 1;
    const traffic = resolveArenaLifeTrafficCounts({
      occupancyRatio: clampedOcc,
      capacity,
      stairFlightCount: stairFlights.length,
      boothCount: concessionBooths.length,
      gateCount: entranceGates.length,
    });

    // 1. Stair walkers briskly climbing & descending every indoor aisle flight
    stairFlights.forEach((flight, fIdx) => {
      const walkersForFlight =
        flight.tier === 'upper'
          ? Math.max(1, Math.floor(traffic.stairWalkersPerFlight * 0.6))
          : traffic.stairWalkersPerFlight;
      for (let w = 0; w < walkersForFlight; w++) {
        const u1 = seededUnit(seed + 11, nextId);
        const u2 = seededUnit(seed + 29, nextId);
        const u3 = seededUnit(seed + 47, nextId);
        // Offset left/right within the staircase aisle so climbers & descenders pass naturally
        const laneOffset = w % 2 === 0 ? -0.26 : 0.26;
        const sideX = Math.cos(flight.yaw) * laneOffset;
        const sideZ = -Math.sin(flight.yaw) * laneOffset;
        agents.push({
          id: nextId++,
          role: 'stair_walker',
          startX: flight.startX + sideX,
          startY: flight.startY,
          startZ: flight.startZ + sideZ,
          endX: flight.endX + sideX,
          endY: flight.endY,
          endZ: flight.endZ + sideZ,
          baseYaw: flight.yaw,
          speed: 0.13 + u1 * 0.085,
          phase: (fIdx * 0.23 + w * 0.37 + u2 * 0.4) % 2,
          holdingCup: u3 > 0.42,
          isAwayFan: fIdx === 1 && u2 > 0.55,
          jerseyVariant: Math.floor(u2 * 5),
          skinVariant: Math.floor(u3 * 6),
          heightScale: 0.94 + u1 * 0.15,
        });
      }
    });

    // 2. Fans walking to & from the exterior concessions via under-stand entry archways,
    //    plus standing/mingling patrons queuing at each counter and bistro table
    concessionBooths.forEach((booth, bIdx) => {
      const fwdX = Math.sin(booth.yaw);
      const fwdZ = Math.cos(booth.yaw);
      const rightX = Math.cos(booth.yaw);
      const rightZ = -Math.sin(booth.yaw);

      // 2a. Archway <-> Concession walkers curving cleanly around the pavilion shell
      for (let w = 0; w < traffic.concessionWalkersPerBooth; w++) {
        const u1 = seededUnit(seed + 53, nextId);
        const u2 = seededUnit(seed + 61, nextId);
        const u3 = seededUnit(seed + 67, nextId);
        const sideSign = w % 2 === 0 ? 1 : -1;

        // Start beside the under-stand entry archway behind the booth
        const archLat = sideSign * (booth.width * 0.5 + 0.68 + u1 * 0.28);
        const archFwd = -1.35;
        const sx = booth.x + fwdX * archFwd + rightX * archLat;
        const sz = booth.z + fwdZ * archFwd + rightZ * archLat;

        // Waypoint around the front corner of the kiosk so walkers never clip the booth shell
        const cornerLat = sideSign * (booth.width * 0.5 + 0.82 + u2 * 0.25);
        const cornerFwd = 1.45 + u1 * 0.65;
        const mx = booth.x + fwdX * cornerFwd + rightX * cornerLat;
        const mz = booth.z + fwdZ * cornerFwd + rightZ * cornerLat;

        // Destination in front of the serving counter / bistro patio
        const destLat = (u2 - 0.5) * booth.width * 0.78;
        const destFwd = 1.4 + u3 * 0.95;
        const ex = booth.x + fwdX * destFwd + rightX * destLat;
        const ez = booth.z + fwdZ * destFwd + rightZ * destLat;

        agents.push({
          id: nextId++,
          role: 'concession_walker',
          startX: sx,
          startY: booth.y + 0.14,
          startZ: sz,
          midX: mx,
          midY: booth.y + 0.14,
          midZ: mz,
          endX: ex,
          endY: booth.y + 0.14,
          endZ: ez,
          baseYaw: booth.yaw,
          speed: 0.14 + u1 * 0.08,
          phase: (bIdx * 0.41 + w * 0.53 + u3 * 0.35) % 2,
          holdingCup: u3 > 0.28,
          isAwayFan: bIdx === 1 && w === 0,
          jerseyVariant: Math.floor(u2 * 5),
          skinVariant: Math.floor(u3 * 6),
          heightScale: 0.94 + u1 * 0.15,
        });
      }

      // 2b. Standing concession patrons queuing & mingling on the patio deck
      const patronsPerBooth = traffic.concessionPatronsPerBooth;
      for (let p = 0; p < patronsPerBooth; p++) {
        const u1 = seededUnit(seed + 71, nextId);
        const u2 = seededUnit(seed + 89, nextId);
        const u3 = seededUnit(seed + 103, nextId);
        const lateral =
          (p / Math.max(1, patronsPerBooth - 1) - 0.5) * (booth.width * 0.78) + (u1 - 0.5) * 0.22;
        const standDist = 1.05 + (p % 2) * 0.52 + u2 * 0.22;
        const px = booth.x + fwdX * standDist + rightX * lateral;
        const pz = booth.z + fwdZ * standDist + rightZ * lateral;
        const faceBoothYaw = booth.yaw + Math.PI + (u3 - 0.5) * 0.55;
        agents.push({
          id: nextId++,
          role: 'concession_patron',
          startX: px,
          startY: booth.y + 0.14,
          startZ: pz,
          endX: px + rightX * ((u1 - 0.5) * 0.38),
          endY: booth.y + 0.14,
          endZ: pz + rightZ * ((u1 - 0.5) * 0.38),
          baseYaw: faceBoothYaw,
          speed: 0.35 + u2 * 0.35,
          phase: (bIdx * 0.31 + p * 0.21 + u1) % 1,
          holdingCup: p % 2 === 0 || u3 > 0.35,
          isAwayFan: bIdx === 1 && p === 0,
          jerseyVariant: Math.floor(u2 * 5),
          skinVariant: Math.floor(u3 * 6),
          heightScale: 0.94 + u1 * 0.14,
        });
      }
    });

    // 2c. Fans streaming in & out through every Arena Entrance Gate turnstile lane
    entranceGates.forEach((gate, gIdx) => {
      const fwdX = Math.sin(gate.yaw);
      const fwdZ = Math.cos(gate.yaw);
      const rightX = Math.cos(gate.yaw);
      const rightZ = -Math.sin(gate.yaw);

      for (let w = 0; w < traffic.gateWalkersPerGate; w++) {
        const u1 = seededUnit(seed + 149, nextId);
        const u2 = seededUnit(seed + 163, nextId);
        const u3 = seededUnit(seed + 179, nextId);
        const laneFrac =
          traffic.gateWalkersPerGate > 1
            ? w / (traffic.gateWalkersPerGate - 1) - 0.5
            : 0;
        const lateral = laneFrac * (gate.width * 0.54) + (u1 - 0.5) * 0.25;
        // Walk smoothly from inside the glass vestibule doors out across the welcome carpet onto the arrival plaza
        const innerFwd = -0.35;
        const outerFwd = 2.85 + u2 * 1.15;
        const sx = gate.x + fwdX * innerFwd + rightX * lateral;
        const sz = gate.z + fwdZ * innerFwd + rightZ * lateral;
        const ex = gate.x + fwdX * outerFwd + rightX * (lateral * 1.15);
        const ez = gate.z + fwdZ * outerFwd + rightZ * (lateral * 1.15);

        agents.push({
          id: nextId++,
          role: 'gate_walker',
          startX: sx,
          startY: gate.y + 0.14,
          startZ: sz,
          endX: ex,
          endY: gate.y + 0.14,
          endZ: ez,
          baseYaw: gate.yaw,
          speed: 0.16 + u1 * 0.08,
          phase: (gIdx * 0.31 + w * 0.43 + u3 * 0.3) % 2,
          holdingCup: u3 > 0.65,
          isAwayFan: gIdx === 1 && w === 0,
          jerseyVariant: Math.floor(u2 * 5),
          skinVariant: Math.floor(u3 * 6),
          heightScale: 0.94 + u1 * 0.15,
        });
      }
    });

    // 3. Exterior promenade walkers strolling between concessions around the outer plaza
    if (traffic.exteriorPromenadeWalkers > 0) {
      if (isElliptical || isOctagon) {
        const baseRx = params.baseRx ?? (isOctagon ? 26.2 : 31.2);
        const baseRz = params.baseRz ?? (isOctagon ? 16.6 : 21.2);
        const stepDr = params.stepDr ?? 1.06;
        const concRx = params.concRx ?? baseRx + lowerRows * stepDr;
        const concRz = params.concRz ?? baseRz + lowerRows * stepDr;
        const crownRx = params.crownRx ?? concRx + 5.6;
        const crownRz = params.crownRz ?? concRz + 5.6;
        const extWalkRx = crownRx + 5.65;
        const extWalkRz = crownRz + 5.65;

        for (let p = 0; p < traffic.exteriorPromenadeWalkers; p++) {
          const u1 = seededUnit(seed + 193, nextId);
          const u2 = seededUnit(seed + 211, nextId);
          const u3 = seededUnit(seed + 227, nextId);
          const laneShift = p % 2 === 0 ? -0.45 : 0.45;
          const rx = extWalkRx + laneShift;
          const rz = extWalkRz + laneShift;
          // Bias early walkers toward the ISO-visible South/East/West front promenade, expanding full ring at high attendance
          const a0 =
            p < 6
              ? -0.25 + (p / 6) * (Math.PI * 1.25)
              : (p / traffic.exteriorPromenadeWalkers) * Math.PI * 2;
          const span = (0.55 + u1 * 0.38) * (p % 2 === 0 ? 1 : -1);
          const a1 = a0 + span;

          agents.push({
            id: nextId++,
            role: 'concession_walker',
            startX: Math.cos(a0) * rx,
            startY: exteriorGroundY + 0.14,
            startZ: Math.sin(a0) * rz,
            endX: Math.cos(a1) * rx,
            endY: exteriorGroundY + 0.14,
            endZ: Math.sin(a1) * rz,
            arcCenterRx: rx,
            arcCenterRz: rz,
            arcStartAng: a0,
            arcEndAng: a1,
            baseYaw: 0,
            speed: 0.11 + u1 * 0.07,
            phase: u2 * 2,
            holdingCup: u3 > 0.32,
            isAwayFan: a0 > -0.8 && a0 < 0.3 && u2 > 0.55,
            jerseyVariant: Math.floor(u2 * 5),
            skinVariant: Math.floor(u3 * 6),
            heightScale: 0.94 + u1 * 0.15,
          });
        }
      } else {
        const innerZ = params.innerZ ?? 13.85;
        const innerX = params.innerX ?? 23.85;
        const symEndRows = Math.max(lowerRows, endLowerRows);
        const northEndD = innerZ + lowerRows * rowStepD;
        const endDist = innerX + symEndRows * rowStepD;
        const northCrownD = params.northCrownDist ?? northEndD + 2.2;
        const southCrownD = params.southCrownDist ?? northCrownD;
        const westCrownD = params.westCrownDist ?? endDist + 2.2;
        const eastCrownD = params.eastCrownDist ?? westCrownD;

        const orthoLanes: { sx: number; sz: number; ex: number; ez: number }[] = [
          // South promenade (front-and-center in default ISO view)
          { sx: -16, sz: southCrownD + 5.15, ex: 18, ez: southCrownD + 5.15 },
          { sx: 16, sz: southCrownD + 5.85, ex: -14, ez: southCrownD + 5.85 },
          // East promenade (right side in default ISO view)
          { sx: eastCrownD + 5.15, sz: -11, ex: eastCrownD + 5.15, ez: 13 },
          { sx: eastCrownD + 5.85, sz: 12, ex: eastCrownD + 5.85, ez: -10 },
          // West promenade
          { sx: -(westCrownD + 5.15), sz: -10, ex: -(westCrownD + 5.15), ez: 11 },
          // North promenade
          { sx: -14, sz: -(northCrownD + 5.15), ex: 14, ez: -(northCrownD + 5.15) },
        ];

        for (let p = 0; p < traffic.exteriorPromenadeWalkers; p++) {
          const u1 = seededUnit(seed + 193, nextId);
          const u2 = seededUnit(seed + 211, nextId);
          const u3 = seededUnit(seed + 227, nextId);
          const lane = orthoLanes[p % orthoLanes.length];
          const t0 = u2 * 0.45;
          const t1 = Math.min(1, t0 + 0.45 + u1 * 0.25);
          const sx = lane.sx + (lane.ex - lane.sx) * t0;
          const sz = lane.sz + (lane.ez - lane.sz) * t0;
          const ex = lane.sx + (lane.ex - lane.sx) * t1;
          const ez = lane.sz + (lane.ez - lane.sz) * t1;

          agents.push({
            id: nextId++,
            role: 'concession_walker',
            startX: sx,
            startY: exteriorGroundY + 0.14,
            startZ: sz,
            endX: ex,
            endY: exteriorGroundY + 0.14,
            endZ: ez,
            baseYaw: Math.atan2(ex - sx, ez - sz),
            speed: 0.12 + u1 * 0.07,
            phase: (p * 0.37 + u3) % 2,
            holdingCup: u3 > 0.32,
            isAwayFan: p % 5 === 2 && u2 > 0.5,
            jerseyVariant: Math.floor(u2 * 5),
            skinVariant: Math.floor(u3 * 6),
            heightScale: 0.94 + u1 * 0.15,
          });
        }
      }
    }

    // 4. Indoor concourse strollers walking briskly around the ENTIRE indoor arena walkway
    const strollerCount = traffic.indoorStrollers;
    for (let s = 0; s < strollerCount; s++) {
      const u1 = seededUnit(seed + 131, nextId);
      const u2 = seededUnit(seed + 157, nextId);
      const u3 = seededUnit(seed + 181, nextId);

      if (isElliptical || isOctagon) {
        const baseRx = params.baseRx ?? (isOctagon ? 26.2 : 31.2);
        const baseRz = params.baseRz ?? (isOctagon ? 16.6 : 21.2);
        const stepDr = params.stepDr ?? 1.06;
        const laneOffset = s % 2 === 0 ? -0.26 : 0.34;
        const concRx = (params.concRx ?? baseRx + lowerRows * stepDr) + 0.15 + laneOffset;
        const concRz = (params.concRz ?? baseRz + lowerRows * stepDr) + 0.15 + laneOffset;
        const lowerTopY = pitElevOffset + lowerRows * rowStepH;
        const a0 = (s / strollerCount) * Math.PI * 2;
        const arcSpan = 0.65 + u1 * 0.4;
        const a1 = a0 + (s % 2 === 0 ? arcSpan : -arcSpan);

        agents.push({
          id: nextId++,
          role: 'concourse_stroller',
          startX: Math.cos(a0) * concRx,
          startY: lowerTopY + 0.12,
          startZ: Math.sin(a0) * concRz,
          endX: Math.cos(a1) * concRx,
          endY: lowerTopY + 0.12,
          endZ: Math.sin(a1) * concRz,
          arcCenterRx: concRx,
          arcCenterRz: concRz,
          arcStartAng: a0,
          arcEndAng: a1,
          baseYaw: 0,
          speed: 0.105 + u1 * 0.065,
          phase: u2 * 2,
          holdingCup: u3 > 0.42,
          isAwayFan: a0 > -1.2 && a0 < -0.2,
          jerseyVariant: Math.floor(u2 * 5),
          skinVariant: Math.floor(u3 * 6),
          heightScale: 0.94 + u1 * 0.15,
        });
      } else {
        const innerZ = params.innerZ ?? 13.85;
        const innerX = params.innerX ?? 23.85;
        const symEndRows = Math.max(lowerRows, endLowerRows);
        const northEndD = innerZ + lowerRows * rowStepD + 0.15;
        const southEndD = innerZ + lowerRows * rowStepD + 0.15;
        const endDist = innerX + symEndRows * rowStepD + 0.15;
        const lowerTopY = lowerRows * rowStepH;
        const endTopY = symEndRows * rowStepH;

        // Distribute indoor walkers across ALL 4 concourse sides (North, South, East, West)
        const sideIdx = s % 4;
        const laneShift = s % 8 < 4 ? -0.24 : 0.28;
        let x0: number;
        let x1: number;
        let z0: number;
        let z1: number;
        let yConc: number;

        if (sideIdx === 0) {
          // North sideline indoor concourse
          x0 = -19 + ((s * 5.7) % 25);
          x1 = Math.min(20, x0 + 9.5 + u1 * 4.5);
          z0 = -(northEndD + laneShift);
          z1 = z0;
          yConc = lowerTopY + 0.12;
        } else if (sideIdx === 1) {
          // South sideline indoor concourse
          x0 = 19 - ((s * 5.7) % 25);
          x1 = Math.max(-20, x0 - (9.5 + u1 * 4.5));
          z0 = southEndD + laneShift;
          z1 = z0;
          yConc = lowerTopY + 0.12;
        } else if (sideIdx === 2) {
          // East endzone indoor concourse
          x0 = endDist + laneShift;
          x1 = x0;
          z0 = -10.5 + ((s * 4.1) % 12);
          z1 = Math.min(11.5, z0 + 7.5 + u1 * 3.5);
          yConc = endTopY + 0.12;
        } else {
          // West endzone indoor concourse
          x0 = -(endDist + laneShift);
          x1 = x0;
          z0 = 10.5 - ((s * 4.1) % 12);
          z1 = Math.max(-11.5, z0 - (7.5 + u1 * 3.5));
          yConc = endTopY + 0.12;
        }

        agents.push({
          id: nextId++,
          role: 'concourse_stroller',
          startX: x0,
          startY: yConc,
          startZ: z0,
          endX: x1,
          endY: yConc,
          endZ: z1,
          baseYaw: Math.atan2(x1 - x0, z1 - z0),
          speed: 0.115 + u1 * 0.065,
          phase: u2 * 2,
          holdingCup: u3 > 0.42,
          isAwayFan: sideIdx === 0 && x0 > 6,
          jerseyVariant: Math.floor(u2 * 5),
          skinVariant: Math.floor(u3 * 6),
          heightScale: 0.94 + u1 * 0.15,
        });
      }
    }
  }

  return {
    stairFlights,
    concessionBooths,
    entranceGates,
    concourseBanners,
    agents,
  };
}

/**
 * Pure deterministic frame evaluator for an individual arena life agent
 * (stair climbers/descenders, indoor concourse strollers, concession walkers, and concession patrons).
 */
export function evaluateArenaLifeAgent(
  agent: ArenaLifeAgent,
  elapsedSec: number
): ArenaLifeAgentPose {
  const safeT = Number.isFinite(elapsedSec) ? Math.max(0, elapsedSec) : 0;

  if (agent.role === 'concession_patron') {
    const sway = Math.sin(safeT * (1.2 + agent.speed) + agent.phase * Math.PI * 2);
    const shift = (sway + 1) * 0.5;
    const x = agent.startX + (agent.endX - agent.startX) * shift;
    const z = agent.startZ + (agent.endZ - agent.startZ) * shift;
    const bobY = Math.abs(Math.sin(safeT * 2.4 + agent.phase * 11)) * 0.045;
    return {
      x,
      y: agent.startY + bobY,
      z,
      rotY: agent.baseYaw + sway * 0.22,
      bobY,
      stridePhase: safeT * 2.4 + agent.phase * 11,
    };
  }

  // Smooth ping-pong traversal with brief natural pauses at both ends (vomitory / seat aisle / concession counter)
  const rawCycle = (safeT * agent.speed + agent.phase) % 2;
  const goingForward = rawCycle < 1;
  const localT = goingForward ? rawCycle : 2 - rawCycle;
  const pauseFrac = agent.role === 'concession_walker' ? 0.09 : 0.05;
  const activeSpan = 1 - pauseFrac * 2;
  const clamped = Math.max(0, Math.min(1, (localT - pauseFrac) / activeSpan));
  const u = clamped * clamped * (3 - 2 * clamped);
  const moving = localT > pauseFrac && localT < 1 - pauseFrac;
  const stridePhase =
    safeT * (agent.role === 'stair_walker' ? 8.6 : 7.4) + agent.phase * 19;
  const bobY = moving
    ? Math.abs(Math.sin(stridePhase)) * (agent.role === 'stair_walker' ? 0.105 : 0.08)
    : 0;

  // Curved arc traversal (elliptical/octagonal indoor concourses & outer concession promenade)
  if (
    (agent.role === 'concourse_stroller' || agent.role === 'concession_walker') &&
    agent.arcCenterRx !== undefined &&
    agent.arcCenterRz !== undefined &&
    agent.arcStartAng !== undefined &&
    agent.arcEndAng !== undefined
  ) {
    const ang = agent.arcStartAng + (agent.arcEndAng - agent.arcStartAng) * u;
    const dirSign = (agent.arcEndAng >= agent.arcStartAng ? 1 : -1) * (goingForward ? 1 : -1);
    const x = Math.cos(ang) * agent.arcCenterRx;
    const z = Math.sin(ang) * agent.arcCenterRz;
    const tx = -Math.sin(ang) * agent.arcCenterRx * dirSign;
    const tz = Math.cos(ang) * agent.arcCenterRz * dirSign;
    return {
      x,
      y: agent.startY + bobY,
      z,
      rotY: Math.atan2(tx, tz),
      bobY,
      stridePhase,
    };
  }

  // Two-segment polyline traversal via mid-waypoint (under-stand archway -> kiosk corner -> counter)
  if (
    agent.midX !== undefined &&
    agent.midY !== undefined &&
    agent.midZ !== undefined
  ) {
    const d1 = Math.hypot(agent.midX - agent.startX, agent.midZ - agent.startZ);
    const d2 = Math.hypot(agent.endX - agent.midX, agent.endZ - agent.midZ);
    const totalD = Math.max(0.001, d1 + d2);
    const split = d1 / totalD;
    let x: number;
    let y: number;
    let z: number;
    let dx: number;
    let dz: number;

    if (u <= split) {
      const segU = split > 0.0001 ? u / split : 0;
      x = agent.startX + (agent.midX - agent.startX) * segU;
      y = agent.startY + (agent.midY - agent.startY) * segU;
      z = agent.startZ + (agent.midZ - agent.startZ) * segU;
      dx = (agent.midX - agent.startX) * (goingForward ? 1 : -1);
      dz = (agent.midZ - agent.startZ) * (goingForward ? 1 : -1);
    } else {
      const segU = 1 - split > 0.0001 ? (u - split) / (1 - split) : 1;
      x = agent.midX + (agent.endX - agent.midX) * segU;
      y = agent.midY + (agent.endY - agent.midY) * segU;
      z = agent.midZ + (agent.endZ - agent.midZ) * segU;
      dx = (agent.endX - agent.midX) * (goingForward ? 1 : -1);
      dz = (agent.endZ - agent.midZ) * (goingForward ? 1 : -1);
    }
    const rotY = Math.hypot(dx, dz) > 0.001 ? Math.atan2(dx, dz) : agent.baseYaw;
    return {
      x,
      y: y + bobY,
      z,
      rotY,
      bobY,
      stridePhase,
    };
  }

  // Straight path traversal (stair_walker & orthogonal indoor concourse_stroller / promenade)
  const x = agent.startX + (agent.endX - agent.startX) * u;
  const y = agent.startY + (agent.endY - agent.startY) * u;
  const z = agent.startZ + (agent.endZ - agent.startZ) * u;
  const dx = (agent.endX - agent.startX) * (goingForward ? 1 : -1);
  const dz = (agent.endZ - agent.startZ) * (goingForward ? 1 : -1);
  const rotY = Math.hypot(dx, dz) > 0.001 ? Math.atan2(dx, dz) : agent.baseYaw;

  return {
    x,
    y: y + bobY,
    z,
    rotY,
    bobY,
    stridePhase,
  };
}
