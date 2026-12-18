import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildShapedMatchdaySnapshots,
  generateScenarioPointCurve,
  resolveSeasonStandingsProfile,
} from './standingsScenarios';

test('across 25 seasons the scenario engine generates breakaways, tight title races, Euro gridlocks, and relegation dogfights', () => {
  const titleTypes = new Set<string>();
  const euroTypes = new Set<string>();
  const relTypes = new Set<string>();

  let maxLeaderBreakaway = 0;
  let minTitleGap = 99;
  let minBottomFiveSpread = 99;
  let maxBottomAnchorGap = 0;

  for (let year = 2026; year < 2051; year++) {
    const { profile, slots } = generateScenarioPointCurve({
      simYear: year,
      currentTier: 1,
      currentCountry: 'GER',
      targetTotalClubs: 18,
      totalMatches: 34,
    });

    titleTypes.add(profile.titleRace);
    euroTypes.add(profile.euroRace);
    relTypes.add(profile.relegationRace);

    assert.equal(slots.length, 18);

    // Every slot obeys exact 2-point handball math and monotonic ordering
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      assert.equal(s.w + s.d + s.l, 34, `Year ${year} rank ${s.rank} must play 34 games`);
      assert.equal(s.w * 2 + s.d, s.pts, `Year ${year} rank ${s.rank} pts must equal W*2+D`);
      assert.equal(s.gf - s.ga, s.gd, `Year ${year} rank ${s.rank} GD must equal GF-GA`);
      if (i > 0) {
        assert.ok(s.pts <= slots[i - 1].pts, `Year ${year} points must be non-increasing`);
        if (s.pts === slots[i - 1].pts) {
          assert.ok(s.gd < slots[i - 1].gd, `Year ${year} tied points must break strictly on GD`);
        }
      }
    }

    const gap12 = slots[0].pts - slots[1].pts;
    maxLeaderBreakaway = Math.max(maxLeaderBreakaway, gap12);
    minTitleGap = Math.min(minTitleGap, gap12);

    const bottomFiveSpread = slots[13].pts - slots[17].pts;
    minBottomFiveSpread = Math.min(minBottomFiveSpread, bottomFiveSpread);

    const anchorGap = slots[16].pts - slots[17].pts;
    maxBottomAnchorGap = Math.max(maxBottomAnchorGap, anchorGap);
  }

  assert.equal(titleTypes.size, 4, 'All 4 title race archetypes should appear across a 25-year career');
  assert.equal(euroTypes.size, 3, 'All 3 European race archetypes should appear across a 25-year career');
  assert.equal(relTypes.size, 3, 'All 3 relegation archetypes should appear across a 25-year career');
  assert.ok(maxLeaderBreakaway >= 5, `Expected runaway leader breakaway >= 5 pts, got ${maxLeaderBreakaway}`);
  assert.ok(minTitleGap <= 2, `Expected tight title race gap <= 2 pts, got ${minTitleGap}`);
  assert.ok(minBottomFiveSpread <= 7, `Expected tight relegation dogfight bottom-5 spread <= 7 pts, got ${minBottomFiveSpread}`);
  assert.ok(maxBottomAnchorGap >= 4, `Expected cut-adrift cellar club gap >= 4 pts, got ${maxBottomAnchorGap}`);
});

test('shaped matchday snapshots track exact matchday counts and converge 1:1 on the final matchday', () => {
  const snaps = buildShapedMatchdaySnapshots({
    fullW: 22,
    fullD: 4,
    fullL: 8,
    fullGf: 1018,
    fullGa: 912,
    totalMatches: 34,
    clubSeed: 123456,
  });

  assert.equal(snaps.length, 34);
  for (let m = 1; m <= 34; m++) {
    const s = snaps[m - 1];
    assert.equal(s.w + s.d + s.l, m, `Matchday ${m} must sum to exactly ${m} played matches`);
    assert.equal(s.pts, s.w * 2 + s.d, `Matchday ${m} pts must strictly equal 2W + D`);
    assert.equal(s.gd, s.gf - s.ga, `Matchday ${m} GD must strictly equal GF - GA`);
    if (m > 1) {
      const prev = snaps[m - 2];
      const deltaPts = s.pts - prev.pts;
      assert.ok(deltaPts === 0 || deltaPts === 1 || deltaPts === 2, `Single matchday gain must be 0, 1, or 2 pts (got ${deltaPts})`);
    }
  }

  const finalSnap = snaps[33];
  assert.equal(finalSnap.w, 22);
  assert.equal(finalSnap.d, 4);
  assert.equal(finalSnap.l, 8);
  assert.equal(finalSnap.pts, 48);
  assert.equal(finalSnap.gf, 1018);
  assert.equal(finalSnap.ga, 912);
  assert.equal(finalSnap.gd, 106);
});

test('smaller 12-team and 14-team leagues scale scenario curves without invalid records', () => {
  for (const numTeams of [12, 14, 16, 18]) {
    const totalMatches = (numTeams - 1) * 2;
    const { slots } = generateScenarioPointCurve({
      simYear: 2028,
      currentTier: 1,
      currentCountry: numTeams === 12 ? 'AUT' : numTeams === 14 ? 'DEN' : 'FRA',
      targetTotalClubs: numTeams,
      totalMatches,
    });
    assert.equal(slots.length, numTeams);
    for (const s of slots) {
      assert.equal(s.w + s.d + s.l, totalMatches);
      assert.equal(s.pts, s.w * 2 + s.d);
      assert.ok(s.pts >= 0 && s.pts <= totalMatches * 2);
    }
  }
  const p1 = resolveSeasonStandingsProfile(2026, 1, 'GER');
  const p2 = resolveSeasonStandingsProfile(2026, 1, 'ESP');
  assert.ok(p1.summaryLabel.length > 0 && p2.summaryLabel.length > 0);
});

test('buildLiveLeagueStandings stays 100% synced on every matchday 1..34 and converges 1:1 with generateLeagueTable', async () => {
  const { ALL_CLUBS } = await import('../data/clubs');
  const { buildLiveLeagueStandings, generateLeagueTable, reconcileSeasonStatsWithLeagueTable } = await import('./leagueTableGenerator');
  const { buildCourtsideAnalytics } = await import('./courtsideStats');

  const berlin = ALL_CLUBS.find((c) => c.name === 'Füchse Berlin') || ALL_CLUBS[0];
  const baseState: any = {
    year: 2028,
    club: { ...berlin, tier: 1, country: 'GER', baseOvr: 86, morale: 80 },
    history: [],
    worldClubs: {},
    tactic: 'Balanced 6-0',
    budget: 2000000,
    totals: { wins: 0, draws: 0, losses: 0, gf: 0, ga: 0 },
  };

  // Walk every single matchday 1..34 and verify exact W+D+L === matchday and strict 2-pt math for all 18 teams
  let uW = 0;
  let uD = 0;
  let uL = 0;
  let uGf = 0;
  let uGa = 0;
  const fhOutcomes: ('W' | 'D' | 'L')[] = [];
  let md17Table: any[] = [];
  let md17Gf = 0;
  let md17Ga = 0;

  const t0 = performance.now();
  for (let md = 1; md <= 34; md++) {
    const out: 'W' | 'D' | 'L' = md % 5 === 0 ? 'L' : md % 7 === 0 ? 'D' : 'W';
    if (out === 'W') { uW++; uGf += 32; uGa += 27; }
    else if (out === 'D') { uD++; uGf += 28; uGa += 28; }
    else { uL++; uGf += 25; uGa += 30; }
    if (md <= 17) {
      fhOutcomes.push(out);
      md17Gf = uGf;
      md17Ga = uGa;
    }

    const tbl = buildLiveLeagueStandings(
      baseState,
      ALL_CLUBS,
      1,
      md,
      { wins: uW, draws: uD, losses: uL, gf: uGf, ga: uGa },
      2028
    );

    assert.equal(tbl.length, 18, `MD ${md} must have all 18 clubs`);
    for (const row of tbl) {
      assert.equal(row.w + row.d + row.l, md, `MD ${md}: ${row.name} must have played exactly ${md} matches`);
      assert.equal(row.pts, row.w * 2 + row.d, `MD ${md}: ${row.name} points must equal 2W + D`);
    }

    if (md === 17) md17Table = tbl;
  }
  const elapsedMs = performance.now() - t0;
  assert.ok(elapsedMs < 250, `34 matchday table evaluations should be fast with caching (took ${elapsedMs.toFixed(1)}ms)`);

  // Verify Winter Break analytics (after live sim closes) matches MD 17 1:1 with zero GD jump
  const winterState: any = {
    ...baseState,
    winterBreakSeenYear: 2028,
    pendingSeasonState: {
      wins: uW,
      draws: uD,
      losses: uL,
      pts: uW * 2 + uD,
      gf: uGf,
      ga: uGa,
      pos: 1,
      _meta: {
        firstHalfOutcomes: fhOutcomes,
        firstHalfGf: md17Gf,
        firstHalfGa: md17Ga,
        firstHalfPlayed: 17,
        initialRawGf: uGf,
        initialRawGa: uGa,
      },
    },
  };
  const winterAnalytics = buildCourtsideAnalytics(winterState, ALL_CLUBS, 2028, false, undefined, null);
  assert.equal(winterAnalytics.gamesPlayed, 17);
  assert.equal(winterAnalytics.totalGames, 34);
  assert.equal(winterAnalytics.fullStandings.length, 18);
  for (let i = 0; i < 18; i++) {
    assert.equal(winterAnalytics.fullStandings[i].name, md17Table[i].name, `Winter Break row ${i + 1} must match MD 17`);
    assert.equal(winterAnalytics.fullStandings[i].pts, md17Table[i].pts, `Winter Break pts row ${i + 1} must match MD 17`);
    assert.equal(winterAnalytics.fullStandings[i].gd, md17Table[i].gd, `Winter Break GD row ${i + 1} must match MD 17 with zero jump`);
    assert.equal(winterAnalytics.fullStandings[i].played, 17, `Winter Break played count must be 17`);
  }

  // Verify MD 34 converges 1:1 with completed generateLeagueTable
  const reconciled = reconcileSeasonStatsWithLeagueTable(
    baseState,
    ALL_CLUBS,
    1,
    { wins: uW, draws: uD, losses: uL, pts: uW * 2 + uD, gf: uGf, ga: uGa, pos: 1 },
    2028
  );
  const liveMd34 = buildLiveLeagueStandings(
    baseState,
    ALL_CLUBS,
    1,
    34,
    { wins: uW, draws: uD, losses: uL, gf: uGf, ga: uGa },
    2028
  );
  const completedTable = generateLeagueTable(baseState, ALL_CLUBS, 1, {
    year: 2028,
    clubName: berlin.name,
    country: 'GER',
    tier: 1,
    wins: reconciled.wins,
    draws: reconciled.draws,
    losses: reconciled.losses,
    pts: reconciled.pts,
    pos: reconciled.pos,
    gf: reconciled.gf,
    ga: reconciled.ga,
  });

  for (let i = 0; i < 18; i++) {
    assert.equal(liveMd34[i].name, completedTable[i].name);
    assert.equal(liveMd34[i].pts, completedTable[i].pts);
    assert.equal(liveMd34[i].gd, completedTable[i].gd);
  }
});
