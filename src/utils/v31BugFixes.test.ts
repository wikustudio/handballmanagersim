import test from 'node:test';
import assert from 'node:assert/strict';
import { useGameStore } from '../store/useGameStore';
import { ALL_CLUBS } from '../data/clubsData';
import { calculateClubFinancials } from '../data/gameConstants';
import { computeEliteDynastyDecay } from './difficultyBalance';
import { applyMatchdayCallModifiers } from './matchdayEngagement';

test('matchdayCall resets to balanced after simulateSeason and resetGame', () => {
  const store = useGameStore.getState();
  store.resetGame();
  const magdeburg = ALL_CLUBS.find((c) => c.name === 'SC Magdeburg') || ALL_CLUBS[0];
  store.initGame('Coach Test', magdeburg, 2026, 'Fast Break', 'real');

  useGameStore.getState().setMatchdayCall('powerplay_7v6');
  assert.equal(useGameStore.getState().matchdayCall, 'powerplay_7v6');

  useGameStore.getState().simulateSeason();
  assert.equal(
    useGameStore.getState().matchdayCall,
    'balanced',
    'matchdayCall must reset to balanced at season rollover so risky stances do not leak'
  );

  useGameStore.getState().setMatchdayCall('rally_crowd');
  useGameStore.getState().resetGame();
  assert.equal(
    useGameStore.getState().matchdayCall,
    'balanced',
    'matchdayCall must reset to balanced on resetGame()'
  );
});

test('kitMakerDeal.merchBoostPct adds real merchandising income and ledger driver in calculateClubFinancials', () => {
  const club = {
    ...(ALL_CLUBS.find((c) => c.name === 'SC Magdeburg') || ALL_CLUBS[0]),
    tier: 1,
    country: 'GER',
    baseOvr: 89,
    fanBase: 40000,
    stadium: 6600,
  };

  const withoutKit = calculateClubFinancials({
    club,
    budget: 2000000,
    kitMakerDeal: null,
  } as any);

  const withKit = calculateClubFinancials({
    club,
    budget: 2000000,
    kitMakerDeal: {
      makerId: 'hummel',
      brandName: 'Hummel',
      annualPayout: 300000,
      merchBoostPct: 20,
      yearsRemaining: 3,
      totalYears: 3,
      signedYear: 2026,
    },
  } as any);

  // Sponsor income and estRevenue must rise via kitBaseMerchStream (merchBoostPct), while annualPayout is credited separately via recurringSponsorPayout
  assert.ok(
    withKit.sponsorInc > withoutKit.sponsorInc,
    `Expected kit merchBoostPct to increase sponsorInc (withKit=${withKit.sponsorInc}, withoutKit=${withoutKit.sponsorInc})`
  );
  assert.ok(
    withKit.estRevenue - withoutKit.estRevenue === withKit.sponsorInc - withoutKit.sponsorInc,
    `Expected estRevenue delta to equal kit merchandising stream (estDelta=${withKit.estRevenue - withoutKit.estRevenue}, sponsorDelta=${withKit.sponsorInc - withoutKit.sponsorInc})`
  );
  assert.ok(
    (withKit.sponsorDrivers || []).some(
      (d) => d.labelEn.includes('Hummel Kit Merch') && d.pct === '+20%'
    ),
    'Expected transparent Kit Merch driver in financial breakdown'
  );
});

test('multi-Supercup pendingSupercupTrophies credits exact domestic trophy count without double counting', () => {
  const store = useGameStore.getState();
  store.resetGame();
  const club = ALL_CLUBS.find((c) => c.name === 'SC Magdeburg') || ALL_CLUBS[0];
  store.initGame('Coach Cup', club, 2026, 'Total Handball', 'real');

  // Simulate winning 2 Supercups pre-season (e.g. domestic + regional)
  useGameStore.setState({
    domTrophies: 2,
    totals: { ...(useGameStore.getState().totals || { wins: 0, draws: 0, losses: 0, gf: 0, ga: 0, trophies: 0 }), trophies: 2 },
    pendingSupercupTrophies: { year: 2026, sc: 2, trophies: ['HBL Supercup', 'Regional Supercup'] },
  });

  const beforeDom = useGameStore.getState().domTrophies;
  const beforeTotals = useGameStore.getState().totals.trophies;
  assert.equal(beforeDom, 2);
  assert.equal(beforeTotals, 2);

  // Run season with no other domestic trophies won directly in simulateSeason (mock low OVR so 1st place isn't won)
  useGameStore.setState({
    club: { ...useGameStore.getState().club, baseOvr: 70 },
  });
  useGameStore.getState().simulateSeason();
  const after = useGameStore.getState();

  assert.equal(
    after.domTrophies,
    2,
    `Already-credited 2 Supercups must not be double-counted or under-counted (got domTrophies=${after.domTrophies})`
  );
  assert.equal(
    after.totals.trophies,
    2,
    `totals.trophies must match exact trophies won without double-counting (got ${after.totals.trophies})`
  );
});

test('Year-1 91-93 OVR contenders avoid a harsh OVR cliff while 95+ OVR dynasties still face fierce gravity', () => {
  const year1Contender = computeEliteDynastyDecay({
    currentOvr: 93,
    medicalLevel: 5,
    hasTeamBonding: false,
    consecutiveTitles: 0,
    tier: 1,
    randRoll: 0.6,
  });
  assert.equal(
    year1Contender.extraEliteDecay,
    0,
    'Fresh Year-1 93 OVR contender with Medical Lvl 5 should not suffer harsh extra decay'
  );

  const fourTimeDynasty = computeEliteDynastyDecay({
    currentOvr: 96,
    medicalLevel: 5,
    hasTeamBonding: true,
    consecutiveTitles: 4,
    tier: 1,
    randRoll: 0.2,
  });
  assert.ok(
    fourTimeDynasty.extraEliteDecay >= 2,
    `96 OVR 4x dynasty must still face strong late-game gravity (got ${fourTimeDynasty.extraEliteDecay})`
  );
});

test('applyMatchdayCallModifiers differentiates home/derby calls and GF/GA tempo', () => {
  const sevenV6 = applyMatchdayCallModifiers({ callId: 'powerplay_7v6', isHome: true, isDerby: false });
  assert.ok(sevenV6.gfMultiplier > 1.05 && sevenV6.gaMultiplier > 1.05);

  const press321 = applyMatchdayCallModifiers({ callId: 'press_321', isHome: false, isDerby: false });
  assert.ok(press321.gaMultiplier < 0.95);

  const derbyRally = applyMatchdayCallModifiers({ callId: 'rally_crowd', isHome: true, isDerby: true });
  const regularRally = applyMatchdayCallModifiers({ callId: 'rally_crowd', isHome: true, isDerby: false });
  assert.ok(derbyRally.ovrDelta > regularRally.ovrDelta, 'Home derby rally should amplify OVR boost');
});
