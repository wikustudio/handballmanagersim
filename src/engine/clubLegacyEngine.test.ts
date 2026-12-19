import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRafterBannerEntries,
  initializeEhfCoefficients,
  getRankedEhfNations,
  updateEhfCoefficientsForSeason,
  getNationEuropeanSlots,
  generateArenaNamingOffers,
  computeClubLegacyRecords,
} from './clubLegacyEngine';

test('buildRafterBannerEntries returns empty list when club has 0 trophies and populates gilded banners on titles', () => {
  const empty = buildRafterBannerEntries({
    trophies: {},
    clubTrophies: {},
    history: [],
    clubId: 'test-1',
    clubName: 'SC Magdeburg',
  });
  assert.equal(empty.length, 0);

  const loaded = buildRafterBannerEntries({
    trophies: { cl: 1, bl: 2, sc: 1 },
    history: [
      {
        year: 2027,
        clubId: 'test-1',
        clubName: 'SC Magdeburg',
        tier: 1,
        pos: 1,
        w: 30,
        d: 2,
        l: 2,
        gf: 1050,
        ga: 880,
        wonCL: true,
        wonCup: true,
      } as any,
    ],
    clubId: 'test-1',
    clubName: 'SC Magdeburg',
    hostPrimaryHex: '#15803D',
  });

  assert.ok(loaded.length >= 4);
  assert.equal(loaded[0].tier, 'cl', 'Champions League banner must lead prestige order');
  assert.equal(loaded[0].yearLabel, '2027');
  assert.ok(loaded.some((b) => b.tier === 'supercup'));
});

test('EHF Nation Coefficient climbs on deep Champions League runs and unlocks extra CL slot', () => {
  const init = initializeEhfCoefficients('POR');
  const before = getRankedEhfNations(init, 'POR').find((n) => n.country === 'POR')!;
  assert.equal(before.slots.clSlots, 1, 'Portugal starts at 1 CL slot outside Top 6');

  let table = init;
  let gainedSlot = false;
  for (let yr = 2026; yr <= 2030; yr++) {
    const res = updateEhfCoefficientsForSeason(table, {
      userCountry: 'POR',
      year: yr,
      wonCL: true,
      userTier: 1,
    });
    table = res.nextTable;
    if (res.gainedClSlot) gainedSlot = true;
  }

  const after = getRankedEhfNations(table, 'POR').find((n) => n.country === 'POR')!;
  assert.ok(after.rank < before.rank, `Portugal should climb rank (${before.rank} -> ${after.rank})`);
  assert.ok(after.slots.clSlots >= 2 || gainedSlot, 'Multiple CL wins should unlock a 2nd CL slot for Portugal');
  assert.equal(getNationEuropeanSlots(1).clSlots, 2);
  assert.equal(getNationEuropeanSlots(16).clSlots, 0);
});

test('generateArenaNamingOffers produces 3 tiered bids with realistic cash vs Ultras morale trade-off', () => {
  const offers = generateArenaNamingOffers({
    clubId: 'scm',
    clubName: 'SC Magdeburg',
    country: 'GER',
    tier: 1,
    capacity: 13200,
    reputation: 95,
    year: 2026,
  });

  assert.equal(offers.length, 3);
  const [reg, comm, mega] = offers;
  assert.equal(reg.tier, 'regional');
  assert.equal(comm.tier, 'commercial');
  assert.equal(mega.tier, 'megacorp');
  assert.ok(mega.annualPayout > comm.annualPayout && comm.annualPayout > reg.annualPayout);
  assert.ok(reg.ultrasMoraleDelta >= 0, 'Regional heritage partner should not anger Ultras');
  assert.ok(mega.ultrasMoraleDelta < comm.ultrasMoraleDelta, 'Megacorp takeover should cause bigger Ultras backlash');
  assert.equal(mega.deal.contractYears, 3);
});

test('computeClubLegacyRecords summarizes Derby H2H, Fortress metrics, and Iconic Nights', () => {
  const records = computeClubLegacyRecords({
    state: {
      club: { id: 'scm', name: 'SC Magdeburg', stadium: 13200, utilization: 98 } as any,
      rivalClubName: 'Füchse Berlin',
      rivalH2HWins: 5,
      rivalH2HLosses: 2,
      rivalH2HDraws: 1,
      trophies: ['EHF Champions League', 'League Champions'],
      pendingSupercupTrophies: { sc: 1 },
      totals: { matches: 34, wins: 28, att: 400000, trophies: 3, domTrophies: 2, intTrophies: 1 },
      history: [
        {
          year: 2027,
          clubId: 'scm',
          clubName: 'SC Magdeburg',
          tier: 1,
          pos: 1,
          w: 29,
          d: 2,
          l: 3,
          avgAttendance: 13100,
          stadiumCap: 13200,
          wonCL: true,
        } as any,
      ],
      nationalTeamCampaigns: [
        { year: 2027, tournament: '2027 IHF World Championship', country: 'Germany', finish: 'Gold', medal: true },
      ],
    },
    resolvedArenaName: 'GETEC Arena',
  });

  assert.equal(records.rivalry.derbyName, 'Ost-Klassiker');
  assert.equal(records.rivalry.dominanceLabel, 'Leading +3');
  assert.equal(records.fortress.recordAttendance, 13100);
  assert.equal(records.fortress.fortressTier, 'Feared Hexenkessel');
  assert.equal(records.milestones.totalTrophies, 3);
  assert.ok(records.milestones.iconicNights.length >= 2);
});

test('buildRafterBannerEntries handles GameState string[] trophies and SeasonHistory.trophiesThisYear', () => {
  const banners = buildRafterBannerEntries({
    trophies: ['EHF Champions League', 'National Supercup'],
    history: [
      {
        year: 2028,
        clubId: 'thw',
        clubName: 'THW Kiel',
        tier: 1,
        pos: 1,
        w: 31,
        d: 1,
        l: 2,
        trophiesThisYear: { bl: 1, dfb: 1 },
      } as any,
    ],
    clubId: 'thw',
    clubName: 'THW Kiel',
  });

  assert.ok(banners.some((b) => b.tier === 'cl'));
  assert.ok(banners.some((b) => b.tier === 'league' && b.yearLabel === '2028'));
  assert.ok(banners.some((b) => b.tier === 'cup' && b.yearLabel === '2028'));
  assert.ok(banners.some((b) => b.tier === 'supercup'));
});

test('computeRichHandballFrame visibly reacts to 7v6, 3-2-1 press, and KeyMatch live event cues', async () => {
  const { computeRichHandballFrame } = await import('../utils/courtPlayScenes');

  const sevenM = computeRichHandballFrame('Balanced 6-0', 2.5, {
    liveEventCue: 'seven_meter',
  });
  assert.equal(sevenM.playType, 'seven_meter_penalty');

  const timeoutFrame = computeRichHandballFrame('Balanced 6-0', 2.5, {
    liveEventCue: 'timeout',
  });
  assert.equal(timeoutFrame.playType, 'team_timeout');

  const trophyFrame = computeRichHandballFrame('Balanced 6-0', 2.5, {
    liveEventCue: 'trophy_win',
  });
  assert.equal(trophyFrame.playType, 'arena_hype_huddle');
  assert.ok(trophyFrame.celebrationIntensity >= 0.9);
  assert.ok(trophyFrame.crowdExcitement >= 1.0);

  const powerplay = computeRichHandballFrame('Balanced 6-0', 1.2, {
    matchdayCall: 'powerplay_7v6',
  });
  assert.equal(powerplay.playType, 'seven_on_six_overload');

  const baseFrame = computeRichHandballFrame('Balanced 6-0', 1.2, {
    matchdayCall: 'balanced',
  });
  const pressFrame = computeRichHandballFrame('Balanced 6-0', 1.2, {
    matchdayCall: 'press_321',
  });
  const baseDefU = baseFrame.away.slice(1).reduce((s, p) => s + p.u, 0);
  const pressDefU = pressFrame.away.slice(1).reduce((s, p) => s + p.u, 0);
  assert.ok(pressDefU < baseDefU, '3-2-1 Press must push defenders further toward 9m/midcourt');
});

