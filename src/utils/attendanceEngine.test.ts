import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateMatchdayAttendance,
  computeSeasonArchiveAttendance,
  populateArenaSeatsRanked,
  RankableArenaSeat,
} from './attendanceEngine';

function buildSyntheticBowlSeats(): RankableArenaSeat[] {
  const seats: RankableArenaSeat[] = [];
  let id = 1;

  // Courtside seats
  for (let c = 0; c < 12; c++) {
    seats.push({
      id: id++,
      zone: 'courtside',
      tier: 'courtside',
      rowFrac: 0,
      edgeFrac: Math.abs(c / 11 - 0.5) * 2,
      sectionIndex: 90,
      colIndex: c,
      rowIndex: 0,
    });
  }

  // Lower bowl sidelines (center + wings + away bench pocket)
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 24; c++) {
      const edgeFrac = Math.abs(c / 23 - 0.5) * 2;
      const isAwayBenchPocket = r <= 2 && c >= 14 && c <= 19;
      seats.push({
        id: id++,
        zone: edgeFrac < 0.45 ? 'sideline_center' : 'sideline_wing',
        tier: 'lower',
        rowFrac: r / 5,
        edgeFrac,
        isAwayBenchPocket,
        sectionIndex: c < 8 ? 0 : c < 16 ? 1 : 2,
        colIndex: c,
        rowIndex: r,
      });
    }
  }

  // Lower bowl home ultras baseline
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 14; c++) {
      seats.push({
        id: id++,
        zone: 'baseline',
        tier: 'lower',
        rowFrac: r / 4,
        edgeFrac: Math.abs(c / 13 - 0.5) * 2,
        isHomeUltrasEnd: true,
        sectionIndex: 10,
        colIndex: c,
        rowIndex: r,
      });
    }
  }

  // Club VIP suites
  for (let c = 0; c < 16; c++) {
    seats.push({
      id: id++,
      zone: 'club_vip',
      tier: 'club',
      rowFrac: 0.2,
      edgeFrac: Math.abs(c / 15 - 0.5) * 2,
      sectionIndex: 40,
      colIndex: c,
      rowIndex: 0,
    });
  }

  // Upper deck (front rows & back rafters across center, wings, and corners)
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 24; c++) {
      const edgeFrac = Math.abs(c / 23 - 0.5) * 2;
      const zone =
        edgeFrac < 0.35 ? 'sideline_center' : edgeFrac < 0.72 ? 'sideline_wing' : 'corner';
      seats.push({
        id: id++,
        zone,
        tier: 'upper',
        rowFrac: r / 5,
        edgeFrac,
        sectionIndex: 20 + (c < 8 ? 0 : c < 16 ? 1 : 2),
        colIndex: c,
        rowIndex: r,
      });
    }
  }

  return seats;
}

test('Stage A attendance respects Tier 1 / Tier 2 / Tier 3 reference bands and responds to capacity vs fanbase balance', () => {
  const tier1 = calculateMatchdayAttendance({
    tier: 1,
    capacity: 6000,
    fanBase: 7200,
    winPct: 62,
    rankPos: 4,
    leagueSize: 18,
    opponentOvr: 82,
    avgLeagueOvr: 78,
  });
  const tier2 = calculateMatchdayAttendance({
    tier: 2,
    capacity: 3500,
    fanBase: 3600,
    winPct: 50,
    rankPos: 9,
    leagueSize: 18,
    opponentOvr: 68,
    avgLeagueOvr: 68,
  });
  const tier3 = calculateMatchdayAttendance({
    tier: 3,
    capacity: 2000,
    fanBase: 1900,
    winPct: 45,
    rankPos: 10,
    leagueSize: 16,
    opponentOvr: 56,
    avgLeagueOvr: 56,
  });

  assert.ok(tier1.utilizationPct >= 75 && tier1.utilizationPct <= 100);
  assert.ok(tier2.utilizationPct >= 40 && tier2.utilizationPct <= 90);
  assert.ok(tier3.utilizationPct >= 10 && tier3.utilizationPct <= 55);
  assert.ok(tier1.utilizationPct > tier2.utilizationPct);
  assert.ok(tier2.utilizationPct > tier3.utilizationPct);

  // Expanding stadium far beyond active fanbase noticeably lowers fill percentage
  const rightSized = calculateMatchdayAttendance({
    tier: 2,
    capacity: 3000,
    fanBase: 3800,
    winPct: 52,
    rankPos: 8,
    leagueSize: 18,
  });
  const overbuilt = calculateMatchdayAttendance({
    tier: 2,
    capacity: 11000,
    fanBase: 3800,
    winPct: 52,
    rankPos: 8,
    leagueSize: 18,
  });
  assert.ok(
    overbuilt.utilizationPct < rightSized.utilizationPct - 15,
    `Overbuilt arena (${overbuilt.utilizationPct}%) must have noticeably lower fill % than right-sized (${rightSized.utilizationPct}%)`
  );
});

test('Stage A dynamic modifiers swing turnout for losing rebuild fatigue vs winning streak + marquee rival', () => {
  const struggling = calculateMatchdayAttendance({
    tier: 1,
    capacity: 7500,
    fanBase: 6500,
    winPct: 22,
    rankPos: 17,
    leagueSize: 18,
    recentForm: ['L', 'L', 'L', 'L', 'L'],
    opponentOvr: 70,
    avgLeagueOvr: 80,
    consecutiveLosingSeasons: 3,
    fanStrategy: 'balanced',
  });
  const surging = calculateMatchdayAttendance({
    tier: 1,
    capacity: 7500,
    fanBase: 6500,
    winPct: 86,
    rankPos: 1,
    leagueSize: 18,
    recentForm: ['W', 'W', 'W', 'W', 'W'],
    opponentOvr: 92,
    avgLeagueOvr: 80,
    clubTrophies: 6,
    fanStrategy: 'ultras',
  });

  assert.ok(
    struggling.utilizationPct < 70,
    `Severe losing rebuild in T1 should break below baseline band (got ${struggling.utilizationPct}%)`
  );
  assert.ok(
    surging.utilizationPct >= 95,
    `Title contender hosting marquee rival on ultras policy should pack the building (got ${surging.utilizationPct}%)`
  );
});

test('Stage B ranked seat population empties upper rafters & corners first while keeping lower midcourt and away bench pocket populated', () => {
  const seats = buildSyntheticBowlSeats();

  // 0% blueprint mode leaves every seat empty
  const emptyMap = populateArenaSeatsRanked(seats, { occupancyRatio: 0, fanStrategy: 'balanced' });
  const emptyOccupied = Array.from(emptyMap.values()).filter((a) => a.occupied).length;
  assert.equal(emptyOccupied, 0);

  // 100% sellout fills every seat
  const fullMap = populateArenaSeatsRanked(seats, { occupancyRatio: 1, fanStrategy: 'balanced' });
  const fullOccupied = Array.from(fullMap.values()).filter((a) => a.occupied).length;
  assert.equal(fullOccupied, seats.length);

  // 40% sparse crowd
  const sparseMap = populateArenaSeatsRanked(seats, {
    occupancyRatio: 0.4,
    fanStrategy: 'balanced',
    seed: 42,
  });

  const fillRateOf = (pred: (s: RankableArenaSeat) => boolean) => {
    const subset = seats.filter(pred);
    const occ = subset.filter((s) => sparseMap.get(s.id)?.occupied).length;
    return subset.length > 0 ? occ / subset.length : 0;
  };

  const lowerMidcourtFill = fillRateOf((s) => s.tier === 'lower' && s.zone === 'sideline_center');
  const upperFrontFill = fillRateOf((s) => s.tier === 'upper' && s.rowFrac <= 0.35);
  const upperRaftersFill = fillRateOf((s) => s.tier === 'upper' && s.rowFrac >= 0.75);
  const upperCornersFill = fillRateOf((s) => s.tier === 'upper' && s.zone === 'corner');
  const awayPocketFill = fillRateOf((s) => Boolean(s.isAwayBenchPocket));

  assert.ok(
    lowerMidcourtFill > 0.75,
    `Lower midcourt (${(lowerMidcourtFill * 100).toFixed(0)}%) must fill first at 40% occupancy`
  );
  assert.ok(
    upperFrontFill > upperRaftersFill,
    `Front upper rows (${(upperFrontFill * 100).toFixed(0)}%) should outdraw back upper rafters (${(upperRaftersFill * 100).toFixed(0)}%)`
  );
  assert.ok(
    lowerMidcourtFill > upperCornersFill + 0.5,
    `Upper corners (${(upperCornersFill * 100).toFixed(0)}%) must empty early compared to lower midcourt`
  );
  assert.ok(
    awayPocketFill > 0.75,
    `Away bench pocket (${(awayPocketFill * 100).toFixed(0)}%) should remain populated even in a 40% arena`
  );

  // Away bench pocket fans wear visiting colors
  const awayPocketRoles = seats
    .filter((s) => s.isAwayBenchPocket && sparseMap.get(s.id)?.occupied)
    .map((s) => sparseMap.get(s.id)!.role);
  const awayRatio = awayPocketRoles.filter((r) => r === 'away_fan').length / Math.max(1, awayPocketRoles.length);
  assert.ok(awayRatio >= 0.55, `Expected majority away_fan roles behind visiting bench (got ${(awayRatio * 100).toFixed(0)}%)`);
});

test('Stage B Fan Strategy overrides reshape sparse 3D crowd zones (ultras baseline wall, corporate VIP, community upper wings)', () => {
  const seats = buildSyntheticBowlSeats();

  const ultrasMap = populateArenaSeatsRanked(seats, {
    occupancyRatio: 0.42,
    fanStrategy: 'ultras',
    seed: 19,
  });
  const corpMap = populateArenaSeatsRanked(seats, {
    occupancyRatio: 0.42,
    fanStrategy: 'corporate',
    seed: 19,
  });
  const commMap = populateArenaSeatsRanked(seats, {
    occupancyRatio: 0.42,
    fanStrategy: 'community',
    seed: 19,
  });

  const countOccupied = (
    map: ReturnType<typeof populateArenaSeatsRanked>,
    pred: (s: RankableArenaSeat) => boolean
  ) => seats.filter((s) => pred(s) && map.get(s.id)?.occupied).length;

  const ultrasBaseline = countOccupied(ultrasMap, (s) => s.zone === 'baseline' && s.tier === 'lower');
  const corpBaseline = countOccupied(corpMap, (s) => s.zone === 'baseline' && s.tier === 'lower');
  assert.ok(
    ultrasBaseline > corpBaseline,
    `Ultras strategy (${ultrasBaseline}) must pack behind-goal baseline denser than VIP strategy (${corpBaseline})`
  );

  const corpVip = countOccupied(corpMap, (s) => s.tier === 'club' || s.tier === 'courtside');
  const commVip = countOccupied(commMap, (s) => s.tier === 'club' || s.tier === 'courtside');
  assert.ok(
    corpVip >= commVip,
    `Corporate VIP strategy (${corpVip}) must concentrate more fans in courtside & club seats than Community (${commVip})`
  );

  const commUpperWingsCorners = countOccupied(
    commMap,
    (s) => s.tier === 'upper' && (s.zone === 'sideline_wing' || s.zone === 'corner')
  );
  const corpUpperWingsCorners = countOccupied(
    corpMap,
    (s) => s.tier === 'upper' && (s.zone === 'sideline_wing' || s.zone === 'corner')
  );
  assert.ok(
    commUpperWingsCorners > corpUpperWingsCorners,
    `Community strategy (${commUpperWingsCorners}) must shift more fans into affordable upper wings/corners than Corporate (${corpUpperWingsCorners})`
  );
});

test('Stage A attendance avoids artificial 100% sellouts for large-arena clubs and normalizes regional fanBase pools', () => {
  // Real-life baseline anchored large arena (e.g., SC DHfK Leipzig: ~4,800 real fans in 12,250 arena)
  const leipzig = calculateMatchdayAttendance({
    tier: 1,
    capacity: 12250,
    fanBase: 173333,
    baselineAttendance: 4850,
    winPct: 48,
    rankPos: 11,
    leagueSize: 18,
    opponentOvr: 80,
    avgLeagueOvr: 82,
    seed: 2026,
  });
  assert.ok(
    leipzig.utilizationPct >= 28 && leipzig.utilizationPct <= 55,
    `Expected realistic ~40% partial attendance for large-arena mid-table club (got ${leipzig.utilizationPct}%)`
  );

  // Unanchored regional fanBase (116,667 regional fans in 8,308 arena) must normalize rather than maxing +14% to 100%
  const erlangenRegional = calculateMatchdayAttendance({
    tier: 1,
    capacity: 8308,
    fanBase: 116667,
    winPct: 45,
    rankPos: 13,
    leagueSize: 18,
    opponentOvr: 80,
    avgLeagueOvr: 82,
    seed: 2026,
  });
  assert.ok(
    erlangenRegional.utilizationPct >= 45 && erlangenRegional.utilizationPct <= 75,
    `Regional fanBase pool should normalize to realistic mid-table fill % (got ${erlangenRegional.utilizationPct}%)`
  );
});

test('Stage B dispersion packs BOTH center-line sidelines AND directly behind goal first before wings, baseline corners, and upper rafters', () => {
  const seats = buildSyntheticBowlSeats();
  const sparse35 = populateArenaSeatsRanked(seats, {
    occupancyRatio: 0.35,
    fanStrategy: 'balanced',
    seed: 77,
  });

  const fillRateOf = (pred: (s: RankableArenaSeat) => boolean) => {
    const subset = seats.filter(pred);
    const occ = subset.filter((s) => sparse35.get(s.id)?.occupied).length;
    return subset.length > 0 ? occ / subset.length : 0;
  };

  const lowerCenterLine = fillRateOf(
    (s) => s.tier === 'lower' && (s.zone === 'sideline_center' || s.zone === 'sideline_wing') && s.edgeFrac <= 0.32
  );
  const lowerSidelineCorners = fillRateOf(
    (s) => s.tier === 'lower' && (s.zone === 'sideline_center' || s.zone === 'sideline_wing') && s.edgeFrac >= 0.72
  );
  const directlyBehindGoal = fillRateOf(
    (s) => s.tier === 'lower' && s.zone === 'baseline' && s.edgeFrac <= 0.36
  );
  const baselineFarEdges = fillRateOf(
    (s) => s.tier === 'lower' && s.zone === 'baseline' && s.edgeFrac >= 0.72
  );
  const upperRafters = fillRateOf((s) => s.tier === 'upper' && s.rowFrac >= 0.75);

  assert.ok(
    lowerCenterLine >= 0.75,
    `Center-line lower sideline (${(lowerCenterLine * 100).toFixed(0)}%) must fill first at 35% attendance`
  );
  assert.ok(
    directlyBehindGoal >= 0.65,
    `Directly behind goal (${(directlyBehindGoal * 100).toFixed(0)}%) must fill right alongside center line at 35% attendance`
  );
  assert.ok(
    lowerCenterLine > lowerSidelineCorners + 0.4,
    `Center line (${(lowerCenterLine * 100).toFixed(0)}%) must strongly outdraw sideline corners (${(lowerSidelineCorners * 100).toFixed(0)}%)`
  );
  assert.ok(
    directlyBehindGoal > baselineFarEdges + 0.35,
    `Directly behind goal (${(directlyBehindGoal * 100).toFixed(0)}%) must strongly outdraw baseline outer edges (${(baselineFarEdges * 100).toFixed(0)}%)`
  );
  assert.ok(
    upperRafters < 0.1,
    `Back upper rafters (${(upperRafters * 100).toFixed(0)}%) must remain nearly empty at 35% attendance`
  );
});

test('Stage B lower corners smoothly fill alongside adjacent wings at 68% attendance without an abrupt empty corner seam', () => {
  const seats = buildSyntheticBowlSeats();
  // Add realistic lower corner seats matching 3D filled corner geometry
  let nextId = seats.length + 1;
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 12; c++) {
      seats.push({
        id: nextId++,
        zone: 'corner',
        tier: 'lower',
        rowFrac: r / 5,
        edgeFrac: 0.78 + (c % 3) * 0.06,
        sectionIndex: 80 + (c < 6 ? 0 : 1),
        colIndex: c,
        rowIndex: r,
      });
    }
  }

  const map68 = populateArenaSeatsRanked(seats, {
    occupancyRatio: 0.68,
    fanStrategy: 'balanced',
    seed: 108,
  });

  const lowerCorners = seats.filter((s) => s.tier === 'lower' && s.zone === 'corner');
  const filledLowerCorners = lowerCorners.filter((s) => map68.get(s.id)?.occupied).length;
  const cornerFillRate = filledLowerCorners / lowerCorners.length;

  assert.ok(
    cornerFillRate >= 0.4,
    `Lower corners should smoothly spill over with >=40% occupancy at 68% attendance (got ${(cornerFillRate * 100).toFixed(0)}%)`
  );
});

test('Non-capped attendance fluctuates across matchdays, opponents, derbies & seasons while capped-out arenas stay at capacity', () => {
  // 1. Non-capped arena (6,200 baseline in 12,250 arena) fluctuates meaningfully across matchdays & opponents
  const matchdayTurnouts: number[] = [];
  for (let md = 1; md <= 10; md++) {
    const res = calculateMatchdayAttendance({
      tier: 1,
      capacity: 12250,
      fanBase: 6500,
      baselineAttendance: 6200,
      winPct: 50,
      rankPos: 9,
      leagueSize: 18,
      opponentOvr: md % 3 === 0 ? 89 : md % 2 === 0 ? 76 : 82,
      avgLeagueOvr: 82,
      morale: 75,
      matchday: md,
      opponentSeed: md * 53,
      seed: 2026 * 37 + md * 17,
    });
    matchdayTurnouts.push(res.attendance);
  }
  const minTurnout = Math.min(...matchdayTurnouts);
  const maxTurnout = Math.max(...matchdayTurnouts);
  const uniqueTurnouts = new Set(matchdayTurnouts).size;
  assert.ok(
    uniqueTurnouts >= 6,
    `Expected diverse matchday attendance values when not capped out (got ${uniqueTurnouts} unique values)`
  );
  assert.ok(
    maxTurnout - minTurnout >= 700,
    `Expected noticeable match-to-match fluctuation >= 700 seats in 12,250 arena (spread was ${maxTurnout - minTurnout})`
  );

  // 2. Derby & high-stakes fixtures draw visibly more fans than routine mid-table matchups
  const routine = calculateMatchdayAttendance({
    tier: 1,
    capacity: 12250,
    fanBase: 6500,
    baselineAttendance: 6200,
    winPct: 52,
    rankPos: 9,
    leagueSize: 18,
    opponentOvr: 80,
    avgLeagueOvr: 82,
    isDerby: false,
    isHighStakes: false,
    matchday: 12,
    opponentSeed: 400,
    seed: 901,
  });
  const derby = calculateMatchdayAttendance({
    tier: 1,
    capacity: 12250,
    fanBase: 6500,
    baselineAttendance: 6200,
    winPct: 52,
    rankPos: 9,
    leagueSize: 18,
    opponentOvr: 80,
    avgLeagueOvr: 82,
    isDerby: true,
    isHighStakes: true,
    matchday: 12,
    opponentSeed: 400,
    seed: 901,
  });
  assert.ok(
    derby.attendance > routine.attendance + 800,
    `Derby + high-stakes (${derby.attendance}) should noticeably outdraw routine match (${routine.attendance})`
  );

  // 3. Capped-out sellout arena remains capped at 100% capacity
  const capped = calculateMatchdayAttendance({
    tier: 1,
    capacity: 10285,
    fanBase: 14000,
    baselineAttendance: 10285,
    winPct: 68,
    rankPos: 2,
    leagueSize: 18,
    opponentOvr: 78,
    avgLeagueOvr: 82,
    matchday: 7,
    opponentSeed: 199,
    seed: 3333,
  });
  assert.equal(capped.attendance, 10285);
  assert.equal(capped.utilizationPct, 100);

  // 4. Season archive attendance fluctuates for non-capped clubs across seasons & finishes, while capped stays capped
  const strongSeason = computeSeasonArchiveAttendance({
    expectedAtt: 6400,
    capacity: 12250,
    pos: 2,
    leagueSize: 18,
    winPct: 76,
    trophiesWon: 1,
    year: 2027,
    clubSeed: 412,
    morale: 88,
  });
  const toughSeason = computeSeasonArchiveAttendance({
    expectedAtt: 6400,
    capacity: 12250,
    pos: 15,
    leagueSize: 18,
    winPct: 29,
    trophiesWon: 0,
    year: 2028,
    clubSeed: 412,
    morale: 48,
  });
  assert.ok(
    strongSeason > toughSeason + 600,
    `Strong season archive attendance (${strongSeason}) should clearly exceed tough season (${toughSeason})`
  );

  const soldOutArchive = computeSeasonArchiveAttendance({
    expectedAtt: 10285,
    capacity: 10285,
    pos: 4,
    leagueSize: 18,
    winPct: 62,
    trophiesWon: 0,
    year: 2027,
    clubSeed: 104,
    morale: 75,
  });
  assert.equal(soldOutArchive, 10285);
});

test('populateArenaSeatsRanked splits neutral final venues 50/50 across host and visitor halves', () => {
  const baseSeats = buildSyntheticBowlSeats();
  const splitSeats: RankableArenaSeat[] = baseSeats.map((s, idx) => ({
    ...s,
    isVisitorHalf: idx % 2 === 1,
  }));

  const neutralMap = populateArenaSeatsRanked(splitSeats, {
    occupancyRatio: 0.99,
    fanStrategy: 'ultras',
    isEuropeanCulture: true,
    isNeutralVenue: true,
    seed: 2026,
  });

  let hostSideCount = 0;
  let awaySideCount = 0;
  for (const a of neutralMap.values()) {
    if (!a.occupied || a.role === 'vip_executive') continue;
    if (a.role === 'away_fan') awaySideCount++;
    else hostSideCount++;
  }

  const totalNonVip = hostSideCount + awaySideCount;
  const awayShare = awaySideCount / Math.max(1, totalNonVip);
  assert.ok(
    awayShare >= 0.42 && awayShare <= 0.58,
    `Expected balanced ~50/50 neutral crowd split, got away share ${(awayShare * 100).toFixed(1)}%`
  );
});
