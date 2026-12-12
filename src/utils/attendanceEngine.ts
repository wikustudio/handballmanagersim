import type { FanStrategy } from '../types';

export type SeatZone =
  | 'courtside'
  | 'sideline_center'
  | 'sideline_wing'
  | 'baseline'
  | 'corner'
  | 'club_vip';

export type SeatTier = 'courtside' | 'lower' | 'club' | 'upper';

export type SeatOccupantRole =
  | 'empty'
  | 'home_primary'
  | 'home_secondary'
  | 'away_fan'
  | 'vip_executive'
  | 'ultras_supporter';

export interface AttendanceCalculationInput {
  tier: number;
  capacity: number;
  fanBase: number;
  /** Optional real-life / financial baseline attendance for this club in its current arena */
  baselineAttendance?: number;
  winPct?: number; // 0..100
  rankPos?: number;
  leagueSize?: number;
  recentForm?: ('W' | 'D' | 'L' | '—')[];
  opponentOvr?: number;
  avgLeagueOvr?: number;
  clubTrophies?: number;
  consecutiveLosingSeasons?: number;
  isNewlyPromoted?: boolean;
  fanStrategy?: FanStrategy | string;
  morale?: number; // 0..100
  isDerby?: boolean;
  isHighStakes?: boolean;
  matchday?: number;
  opponentSeed?: number;
  seed?: number;
}

export interface AttendanceCalculationResult {
  attendance: number;
  utilizationPct: number;
  occupancyRatio: number;
  tierBand: [number, number];
  modifiers: {
    marketCapacityDelta: number;
    heritageMomentumDelta: number;
    livePerformanceDelta: number;
    opponentPrestigeDelta: number;
    strategyDelta: number;
  };
}

export interface RankableArenaSeat {
  id: number;
  zone: SeatZone;
  tier: SeatTier;
  /** 0 = front-most row of its tier, 1 = back-most row of its tier */
  rowFrac: number;
  /** 0 = center of its stand, 1 = far edge/corner of its stand */
  edgeFrac: number;
  /** True for lower sideline seats positioned directly behind the visiting team bench */
  isAwayBenchPocket?: boolean;
  /** True for lower behind-goal home supporter standing/ultras wall */
  isHomeUltrasEnd?: boolean;
  /** True when the seat sits on the visitor/east half of the bowl (x >= 0), used for 50/50 neutral finals */
  isVisitorHalf?: boolean;
  /** Section index for subtle natural per-section variation */
  sectionIndex: number;
  /** Seat column index along the row for deterministic 2-4 person pair-clustering */
  colIndex: number;
  /** Row index within the tier */
  rowIndex: number;
}

export interface RankedSeatAssignment {
  id: number;
  occupied: boolean;
  role: SeatOccupantRole;
  desirability: number;
}

function deterministicHash(a: number, b: number, c: number, seed: number): number {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647 + seed * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967295;
}

/**
 * Stage A: Calculates realistic matchday attendance percentage and count using:
 * - Authentic club baseline attendance (when supplied) or League Tier Reference Bands (T1: 75-100%, T2: 40-90%, T3+: 10-50%)
 * - Market & Capacity Balance (expanding capacity faster than active fanbase visibly lowers fill %, and regional fanbases are normalized)
 * - Club Heritage & Momentum (trophies, promotion buzz, or rebuild fatigue)
 * - Live Season Performance & Opponent Prestige
 * - Fan / Seating Strategy policy modifier
 */
export function calculateMatchdayAttendance(
  input: AttendanceCalculationInput
): AttendanceCalculationResult {
  const safeCap = Math.max(200, Math.round(input.capacity || 4500));
  const safeFanBase = Math.max(150, Math.round(input.fanBase || safeCap * 1.05));
  const tier = Math.max(1, Math.round(input.tier || 1));

  // Reference bands per tier
  const tierBand: [number, number] =
    tier === 1 ? [0.75, 1.0] : tier === 2 ? [0.4, 0.9] : [0.1, 0.5];

  const hasBaseline = typeof input.baselineAttendance === 'number' && input.baselineAttendance > 0;
  const isCappedBaseline = hasBaseline && input.baselineAttendance! >= safeCap * 0.995;
  const baseMid = hasBaseline
    ? isCappedBaseline
      ? 1.0
      : Math.max(0.08, Math.min(0.985, input.baselineAttendance! / safeCap))
    : tier === 1
    ? 0.8
    : tier === 2
    ? 0.58
    : tier === 3
    ? 0.3
    : 0.22;

  // 1. Market & Capacity Balance:
  // When anchored to real-life/financial baselineAttendance, capacity vs fanbase is already reflected in baseMid.
  // Otherwise, normalize regional supporter pools (>8x capacity, e.g. 50k-340k club fanBase) into turnstile demand.
  let marketCapacityDelta = 0;
  if (!hasBaseline) {
    const turnstileDemand = safeFanBase > safeCap * 8 ? safeFanBase / 24 : safeFanBase;
    const demandRatio = turnstileDemand / safeCap;
    if (demandRatio < 1.0) {
      marketCapacityDelta = Math.max(-0.36, (demandRatio - 1.0) * 0.44);
    } else {
      marketCapacityDelta = Math.min(0.11, Math.log2(demandRatio) * 0.065);
    }
  }

  // 2. Club Heritage & Momentum (scaled slightly tighter when anchored to real-life baseline)
  const deltaScale = hasBaseline ? 0.72 : 1.0;
  const trophies = Math.max(0, input.clubTrophies ?? 0);
  const trophyLift = Math.min(0.08, trophies * 0.011) * deltaScale;
  const promoLift = (input.isNewlyPromoted ? 0.065 : 0) * deltaScale;
  const fatigueDrag = -Math.min(0.16, Math.max(0, input.consecutiveLosingSeasons ?? 0) * 0.045) * deltaScale;
  const heritageMomentumDelta = trophyLift + promoLift + fatigueDrag;

  // 3. Live Season Performance (win %, rank, recent streak, locker room morale)
  const winPct = input.winPct ?? 50;
  const winDelta = ((winPct - 50) / 50) * 0.13 * deltaScale;
  const leagueSize = Math.max(8, input.leagueSize ?? 18);
  const rankPos = Math.max(1, Math.min(leagueSize, input.rankPos ?? Math.ceil(leagueSize / 2)));
  const rankFrac = 1 - (rankPos - 1) / Math.max(1, leagueSize - 1); // 1 = 1st, 0 = last
  const rankDelta = (rankFrac - 0.5) * 0.09 * deltaScale;

  const recentPlayed = (input.recentForm || []).filter((r) => r === 'W' || r === 'D' || r === 'L');
  let streakDelta = 0;
  if (recentPlayed.length > 0) {
    const pts = recentPlayed.reduce((acc, r) => acc + (r === 'W' ? 1 : r === 'D' ? 0.2 : -1), 0);
    streakDelta = (pts / recentPlayed.length) * 0.065 * deltaScale;
  }
  const moraleDelta =
    typeof input.morale === 'number' && Number.isFinite(input.morale)
      ? Math.max(-0.04, Math.min(0.04, ((input.morale - 70) / 30) * 0.038))
      : 0;
  const livePerformanceDelta = winDelta + rankDelta + streakDelta + moraleDelta;

  // 4. Opponent Strength / Prestige, Derbies & High-Stakes Fixtures
  const oppOvr = input.opponentOvr ?? 72;
  const avgOvr = input.avgLeagueOvr ?? 72;
  const derbyLift = input.isDerby ? 0.075 : 0;
  const stakesLift = input.isHighStakes ? 0.045 : 0;
  const opponentPrestigeDelta = Math.max(
    -0.09,
    Math.min(0.14, (oppOvr - avgOvr) * 0.011 + derbyLift + stakesLift)
  );

  // 5. Fan / Seating Strategy
  const strat = (input.fanStrategy || 'balanced') as FanStrategy;
  const strategyDelta =
    (strat === 'ultras'
      ? 0.085
      : strat === 'community'
      ? 0.05
      : strat === 'corporate'
      ? -0.05
      : 0) * (hasBaseline ? 0.8 : 1.0);

  // 6. Organic match-to-match fluctuation (scaled by headroom below 100% so sold-out arenas stay capped
  //    while non-capped arenas visibly fluctuate from fixture to fixture)
  const nonCappedHeadroom = isCappedBaseline
    ? 0
    : Math.min(1, Math.max(0.15, (0.99 - baseMid) / 0.12));
  const matchSalt =
    (input.matchday ?? 0) * 37 +
    (input.opponentSeed ?? 0) * 19 +
    Math.round(winPct * 10);
  const jitterAmplitude = 0.065 * nonCappedHeadroom; // up to +/- 6.5% organic fixture swing
  const jitter =
    (deterministicHash(safeCap, tier, matchSalt, input.seed ?? 17) - 0.5) * (jitterAmplitude * 2);

  const totalDynamicDelta =
    marketCapacityDelta +
    heritageMomentumDelta +
    livePerformanceDelta +
    opponentPrestigeDelta +
    strategyDelta;

  const rawRatio = isCappedBaseline && totalDynamicDelta >= -0.04
    ? 1.0
    : baseMid + totalDynamicDelta + jitter;

  // Dynamic modifiers are explicitly allowed to break above or below the reference band
  const occupancyRatio = Math.max(0.06, Math.min(1.0, rawRatio));
  const attendance = Math.min(safeCap, Math.max(1, Math.round(safeCap * occupancyRatio)));
  const utilizationPct = Math.round((attendance / safeCap) * 100);

  return {
    attendance,
    utilizationPct,
    occupancyRatio: attendance / safeCap,
    tierBand,
    modifiers: {
      marketCapacityDelta: Number(marketCapacityDelta.toFixed(3)),
      heritageMomentumDelta: Number(heritageMomentumDelta.toFixed(3)),
      livePerformanceDelta: Number(livePerformanceDelta.toFixed(3)),
      opponentPrestigeDelta: Number(opponentPrestigeDelta.toFixed(3)),
      strategyDelta: Number(strategyDelta.toFixed(3)),
    },
  };
}

export interface SeasonArchiveAttendanceInput {
  expectedAtt: number;
  capacity: number;
  pos: number;
  leagueSize: number;
  winPct: number; // 0..100
  trophiesWon: number;
  year: number;
  clubSeed: number;
  morale?: number;
}

/**
 * Computes recorded season-average attendance for Campaign Archive.
 * Capped-out sellout clubs (>= 99% fill) remain faithfully capped at capacity,
 * while non-capped clubs fluctuate authentically with actual season finish,
 * silverware buzz, locker room energy, and organic seasonal variance.
 */
export function computeSeasonArchiveAttendance(
  input: SeasonArchiveAttendanceInput
): number {
  const safeCap = Math.max(100, Math.round(input.capacity || 2000));
  const baseAtt = Math.min(safeCap, Math.max(20, Math.round(input.expectedAtt || 500)));
  if (baseAtt >= safeCap * 0.99) {
    return safeCap;
  }

  const leagueSize = Math.max(8, input.leagueSize || 18);
  const clampedPos = Math.max(1, Math.min(leagueSize, input.pos || Math.ceil(leagueSize / 2)));
  const rankFrac = 1 - (clampedPos - 1) / Math.max(1, leagueSize - 1);
  const posSwing = (rankFrac - 0.5) * 0.12; // -6% bottom .. +6% title run
  const winSwing = ((Math.max(0, Math.min(100, input.winPct)) - 50) / 50) * 0.06;
  const trophyBuzz = Math.min(0.08, Math.max(0, input.trophiesWon) * 0.04);
  const moraleSwing =
    typeof input.morale === 'number' && Number.isFinite(input.morale)
      ? Math.max(-0.03, Math.min(0.03, ((input.morale - 70) / 30) * 0.03))
      : 0;
  const organicSwing =
    (deterministicHash(safeCap, input.year, input.clubSeed, 73) - 0.5) * 0.10; // +/- 5%

  const mult = Math.max(
    0.76,
    Math.min(1.24, 1 + posSwing + winSwing + trophyBuzz + moraleSwing + organicSwing)
  );
  const minFloor = Math.min(safeCap, 40);
  return Math.max(minFloor, Math.min(safeCap, Math.round(baseAtt * mult)));
}

/**
 * Computes a deterministic desirability score for an individual 3D seat.
 * Higher score = fills earlier in sparse/half-full arenas.
 *
 * Authentic handball crowd gravity:
 * 1. Center-line lower sidelines AND directly behind both goals fill FIRST with smooth bell-curve falloff.
 * 2. Far wings, corners, and back upper rafters empty out FIRST.
 * 3. Natural 2-4 person clustering feathers cluster boundaries without throwing confetti into empty corners.
 */
export function scoreArenaSeatDesirability(
  seat: RankableArenaSeat,
  options: {
    fanStrategy?: FanStrategy | string;
    isEuropeanCulture?: boolean;
    seed?: number;
  } = {}
): number {
  const strat = (options.fanStrategy || 'balanced') as FanStrategy;
  const seed = options.seed ?? 41;

  // Smooth continuous distance-from-center-line & distance-from-behind-goal bell curves
  const centerLineGravity = Math.exp(-Math.pow(seat.edgeFrac * 1.55, 2));
  const behindGoalGravity = Math.exp(-Math.pow(seat.edgeFrac * 1.65, 2));

  let base = 0.45;
  if (seat.tier === 'courtside') {
    // Courtside fills from center line outward
    base = 0.54 + 0.46 * Math.exp(-Math.pow(seat.edgeFrac * 1.45, 2));
  } else if (seat.tier === 'lower') {
    if (seat.zone === 'sideline_center' || seat.zone === 'sideline_wing') {
      // Continuous sideline curve peaking squarely on the halfway center line (rows 1-4 sweet spot)
      const rowSweetSpot = 1 - Math.abs(seat.rowFrac - 0.22) * 0.42;
      base = 0.34 + 0.58 * centerLineGravity + rowSweetSpot * 0.09 - seat.rowFrac * 0.14;
    } else if (seat.zone === 'baseline') {
      // Directly behind both 3x2m goals fills right alongside center line, tapering steeply toward corners
      const rowSweetSpot = 1 - Math.abs(seat.rowFrac - 0.18) * 0.38;
      base = 0.32 + 0.58 * behindGoalGravity + rowSweetSpot * 0.08 - seat.rowFrac * 0.14;
    } else {
      // Lower corners: fill naturally behind center/goal anchors so 60-85% crowds flow smoothly around the bend
      // instead of stopping at an artificial razor-sharp empty seam
      const rowSweetSpot = 1 - Math.abs(seat.rowFrac - 0.16) * 0.45;
      base = 0.39 + rowSweetSpot * 0.14 - seat.rowFrac * 0.15 - seat.edgeFrac * 0.06;
    }
  } else if (seat.tier === 'club') {
    // Mid-bowl VIP suites peak at center line; lower than prime center-line/behind-goal unless VIP strategy is active
    const clubGravity = Math.exp(-Math.pow(seat.edgeFrac * 1.35, 2));
    base = 0.44 + 0.34 * clubGravity - seat.rowFrac * 0.06;
  } else {
    // Upper deck: front rows on center line & directly behind goals attract value-seekers;
    // back upper rafters and upper corners drop off steeply and empty out FIRST.
    const rafterDrop =
      seat.rowFrac > 0.48
        ? -0.18 - Math.pow((seat.rowFrac - 0.48) / 0.52, 1.4) * 0.28
        : -seat.rowFrac * 0.14;
    if (seat.zone === 'sideline_center' || seat.zone === 'sideline_wing') {
      base = 0.21 + 0.38 * Math.exp(-Math.pow(seat.edgeFrac * 1.65, 2)) + rafterDrop;
    } else if (seat.zone === 'baseline') {
      base = 0.20 + 0.36 * Math.exp(-Math.pow(seat.edgeFrac * 1.75, 2)) + rafterDrop;
    } else {
      // Upper corners empty out earliest in sparse games, then smoothly feather in front rows first above ~65%
      base = 0.14 + (1 - seat.rowFrac) * 0.08 + rafterDrop - seat.edgeFrac * 0.06;
    }
  }

  // Away corner supporters block: priority boost so visiting fans form a recognizable pocket even in partial arenas
  if (seat.isAwayBenchPocket) {
    base += 0.36;
  }

  // Culture & Fan Strategy policy overrides
  if (strat === 'ultras') {
    // Home Fortress / Ultras Wall: supercharges behind-goal lower baseline into a dense vertical wall
    if (seat.zone === 'baseline' && seat.tier === 'lower') {
      base += seat.isHomeUltrasEnd ? 0.24 : 0.12;
    } else if (seat.tier === 'upper' && seat.zone === 'corner') {
      base -= 0.06;
    }
  } else if (strat === 'corporate') {
    // Courtside & VIP Suites: concentrates crowd in courtside & club boxes while upper/baseline thin out
    if (seat.tier === 'courtside' || seat.tier === 'club' || seat.zone === 'club_vip') {
      base += 0.28;
    } else if (seat.tier === 'upper' || seat.zone === 'baseline') {
      base -= 0.15;
    }
  } else if (strat === 'community') {
    // Community & Family: lifts affordable upper wings & corners slightly while preserving center/goal anchors
    if (
      (seat.tier === 'upper' && (seat.zone === 'sideline_wing' || seat.zone === 'corner')) ||
      (seat.tier === 'lower' && seat.zone === 'corner')
    ) {
      base += 0.19;
    } else if (seat.tier === 'club') {
      base -= 0.06;
    }
  } else if (
    options.isEuropeanCulture &&
    seat.zone === 'baseline' &&
    seat.tier === 'lower' &&
    seat.isHomeUltrasEnd
  ) {
    // Subtle authentic European handball supporter-wall gravity on the home end even on balanced policy
    base += 0.06;
  }

  // Natural 2-4 person small-group clustering & breathing room (inspired by real broadcast crowd pockets):
  // Feathers cluster edges realistically without scattering isolated confetti into empty corners.
  const groupCol = Math.floor(seat.colIndex / 3);
  const clusterWave = (deterministicHash(seat.sectionIndex * 11, seat.rowIndex * 7, groupCol, seed) - 0.5) * 0.125;
  const sectionBias = (deterministicHash(seat.sectionIndex, 91, seat.tier === 'upper' ? 2 : 1, seed) - 0.5) * 0.04;
  const microGap = (deterministicHash(seat.id, seat.colIndex, seat.rowIndex, seed + 13) - 0.5) * 0.052;

  return base + clusterWave + sectionBias + microGap;
}

/**
 * Stage B: Ranks all seats in the 3D bowl from highest to lowest desirability and
 * populates the exact top `round(seats.length * occupancyRatio)` seats.
 * Blueprint / 0% mode leaves every seat empty; 100% fills every seat.
 */
export function populateArenaSeatsRanked(
  seats: RankableArenaSeat[],
  options: {
    occupancyRatio: number;
    fanStrategy?: FanStrategy | string;
    isEuropeanCulture?: boolean;
    isNeutralVenue?: boolean;
    seed?: number;
  }
): Map<number, RankedSeatAssignment> {
  const result = new Map<number, RankedSeatAssignment>();
  const total = seats.length;
  if (total === 0) return result;

  const clampedOcc = Math.max(0, Math.min(1, options.occupancyRatio));
  const strat = (options.fanStrategy || 'balanced') as FanStrategy;
  const seed = options.seed ?? 41;
  const isNeutral = Boolean(options.isNeutralVenue);
  const targetFilled = clampedOcc <= 0.001 ? 0 : clampedOcc >= 0.999 ? total : Math.round(total * clampedOcc);

  const scored = seats.map((seat) => ({
    seat,
    desirability: scoreArenaSeatDesirability(seat, {
      fanStrategy: strat,
      isEuropeanCulture: options.isEuropeanCulture,
      seed,
    }),
  }));

  // Stable deterministic descending rank
  scored.sort((a, b) => {
    if (b.desirability !== a.desirability) return b.desirability - a.desirability;
    return a.seat.id - b.seat.id;
  });

  for (let i = 0; i < scored.length; i++) {
    const { seat, desirability } = scored[i];
    const occupied = i < targetFilled;
    if (!occupied) {
      result.set(seat.id, { id: seat.id, occupied: false, role: 'empty', desirability });
      continue;
    }

    const r = deterministicHash(seat.id, seat.colIndex * 5, seat.rowIndex * 3, seed + 101);
    let role: SeatOccupantRole = 'home_primary';

    if (isNeutral) {
      // Neutral Finals (Supercup / Cup Final / Final4): balanced 50/50 stadium split
      const onVisitorHalf =
        seat.isVisitorHalf !== undefined
          ? seat.isVisitorHalf
          : Boolean(seat.isAwayBenchPocket || (seat.zone === 'baseline' && !seat.isHomeUltrasEnd));

      if (seat.tier === 'club' || seat.zone === 'club_vip') {
        role =
          r < 0.6
            ? 'vip_executive'
            : onVisitorHalf
            ? 'away_fan'
            : r < 0.82
            ? 'home_primary'
            : 'home_secondary';
      } else if (seat.zone === 'baseline' && seat.tier === 'lower') {
        // Dedicated passionate supporter wall behind each team's goal
        role = onVisitorHalf
          ? 'away_fan'
          : r < 0.86
          ? 'ultras_supporter'
          : 'home_secondary';
      } else if (onVisitorHalf) {
        role = 'away_fan';
      } else {
        role = r < 0.24 ? 'home_secondary' : 'home_primary';
      }
    } else if (seat.isAwayBenchPocket) {
      role = r < 0.92 ? 'away_fan' : 'home_primary';
    } else if (seat.tier === 'club' || seat.zone === 'club_vip' || (strat === 'corporate' && seat.tier === 'courtside')) {
      role = r < 0.68 ? 'vip_executive' : r < 0.88 ? 'home_primary' : 'home_secondary';
    } else if (
      (strat === 'ultras' || options.isEuropeanCulture) &&
      seat.zone === 'baseline' &&
      seat.tier === 'lower' &&
      seat.isHomeUltrasEnd
    ) {
      // Dense color-blocked supporter wall behind the goal
      role = r < 0.86 ? 'ultras_supporter' : 'home_secondary';
    } else if (seat.zone === 'baseline' && !seat.isHomeUltrasEnd && seat.edgeFrac > 0.45 && r < 0.22) {
      // Small away end pocket
      role = 'away_fan';
    } else {
      const secondaryShare = strat === 'community' ? 0.34 : 0.24;
      role = r < secondaryShare ? 'home_secondary' : 'home_primary';
    }

    result.set(seat.id, { id: seat.id, occupied: true, role, desirability });
  }

  return result;
}
