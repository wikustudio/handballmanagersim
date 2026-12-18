import assert from 'node:assert';
import {
  getDomesticSupercupInfo,
  getEuropeanSupercupInfo,
  getQualifiedSupercupMatches,
  COUNTRY_LEAGUES,
} from '../data/gameConstants';
import { getBroadcastingPackage } from '../data/broadcastingPackages';
import { ALL_CLUBS } from '../data/clubsData';
import { buildCourtsideAnalytics } from '../utils/courtsideStats';

const ALL_20_COUNTRIES = [
  'GER', 'FRA', 'ESP', 'POL', 'DEN', 'HUN', 'CRO', 'SWE', 'POR', 'NOR',
  'ISL', 'AUT', 'SUI', 'ROU', 'MKD', 'SLO', 'ITA', 'ENG', 'USA', 'ECU',
];

console.log('--- RUNNING DOMESTIC & EUROPEAN SUPERCUP OPENER AUDIT ---');

// Test 1: All 20 countries customized in Mod ON and Mod OFF
console.log('Test 1: Verifying Domestic Supercup customization across all 20 countries...');
assert.ok(Object.keys(COUNTRY_LEAGUES).length >= 20, 'Should support all 20 countries');
for (const code of ALL_20_COUNTRIES) {
  const modOn = getDomesticSupercupInfo(code, true);
  const modOff = getDomesticSupercupInfo(code, false);

  assert.strictEqual(modOn.country, code);
  assert.strictEqual(modOff.country, code);
  assert.ok(modOn.name.length > 3, `Mod ON name missing for ${code}`);
  assert.ok(modOff.name.length > 3, `Mod OFF name missing for ${code}`);
  assert.ok(modOn.arena.length > 3, `Mod ON arena missing for ${code}`);
  assert.ok(modOff.arena.length > 3, `Mod OFF arena missing for ${code}`);
  assert.ok(modOn.capacity >= 2000, `Capacity should be realistic for ${code}`);
  assert.ok(modOn.prizeMoney > modOn.runnerUpMoney, `Winner prize should exceed runner-up for ${code}`);

  if (code === 'GER') {
    assert.strictEqual(modOn.name, 'HBL Supercup');
    assert.ok(modOn.arena.includes('PSD Bank Dome, Düsseldorf'));
    assert.strictEqual(modOff.name, 'German Supercup');
  }
  if (code === 'FRA') {
    assert.strictEqual(modOn.name, 'Trophée des Champions');
    assert.ok(modOn.arena.includes('Poitiers'));
    assert.strictEqual(modOff.name, 'French Supercup');
  }
  if (code === 'ESP') {
    assert.strictEqual(modOn.name, 'Supercopa Ibérica');
    assert.strictEqual(modOff.name, 'Spanish Supercup');
  }
  if (code === 'DEN') {
    assert.strictEqual(modOn.name, 'Bambusa Super Cup');
    assert.strictEqual(modOff.name, 'Danish Supercup');
  }
  if (code === 'POL') {
    assert.strictEqual(modOn.name, 'Superpuchar Polski');
    assert.strictEqual(modOff.name, 'Polish Supercup');
  }
}
console.log('✓ Test 1 Passed: All 20 countries verified for Mod ON and Mod OFF.');

// Test 2: European Supercup & Broadcasters
console.log('Test 2: Verifying European Supercup info and broadcasting...');
const euroModOn = getEuropeanSupercupInfo(true);
const euroModOff = getEuropeanSupercupInfo(false);

assert.strictEqual(euroModOn.name, 'EHF European Supercup');
assert.strictEqual(euroModOn.arena, 'Lanxess Arena, Cologne');
assert.strictEqual(euroModOff.name, 'Continental Supercup');
assert.strictEqual(euroModOff.arena, 'Continental Supercup Arena, Cologne');

const pkgModOnEven = getBroadcastingPackage('GER', true, {
  type: 'euro_supercup',
  title: euroModOn.name,
  year: 2026,
  isModActive: true,
});
const pkgModOnOdd = getBroadcastingPackage('GER', true, {
  type: 'euro_supercup',
  title: euroModOn.name,
  year: 2027,
  isModActive: true,
});
assert.ok(['DAZN', 'EHF TV'].includes(pkgModOnEven.networkName), 'Euro Supercup Mod ON should use DAZN or EHF TV');
assert.ok(['DAZN', 'EHF TV'].includes(pkgModOnOdd.networkName), 'Euro Supercup Mod ON should use DAZN or EHF TV');

const pkgModOff = getBroadcastingPackage('GER', true, {
  type: 'euro_supercup',
  title: euroModOff.name,
  year: 2026,
  isModActive: false,
});
assert.strictEqual(pkgModOff.isFictional, true);
assert.strictEqual(pkgModOff.networkName, 'CourtVision Euro');
console.log('✓ Test 2 Passed: European Supercup info and broadcasting verified.');

// Test 3: Season 1 Qualification
console.log('Test 3: Verifying Season 1 Supercup Curtain-Raiser qualification...');
const gerTier1 = ALL_CLUBS
  .filter(c => (c.country || 'GER') === 'GER' && c.tier === 1 && !(c as any).isReserve)
  .sort((a, b) => (b.baseOvr || 0) - (a.baseOvr || 0) || (b.rep || 0) - (a.rep || 0) || String(a.id).localeCompare(String(b.id)));

const topClub = gerTier1[0];
const secondClub = gerTier1[1];
const midTableClub = gerTier1[6];

const matchesTop = getQualifiedSupercupMatches({ year: 2024, club: topClub, history: [] }, ALL_CLUBS, true);
assert.strictEqual(matchesTop.length, 1);
assert.strictEqual(matchesTop[0].type, 'domestic_supercup');
assert.strictEqual(matchesTop[0].title, 'HBL Supercup');
assert.strictEqual(matchesTop[0].opponent, secondClub.name);
assert.strictEqual(matchesTop[0].hostArena, 'PSD Bank Dome, Düsseldorf');

const matchesMid = getQualifiedSupercupMatches({ year: 2024, club: midTableClub, history: [] }, ALL_CLUBS, true);
assert.strictEqual(matchesMid.length, 0);
console.log('✓ Test 3 Passed: Season 1 top-2 clubs qualify for the inaugural Supercup Opener.');

// Test 4: Subsequent Season Domestic Double + Champions League Winner
console.log('Test 4: Verifying Domestic Double + Champions League winner qualification...');
const stateDoubleAndCl = {
  year: 2025,
  club: topClub,
  history: [
    {
      year: 2024,
      clubId: topClub.id,
      clubName: topClub.name,
      tier: 1,
      pos: 1,
      rivalName: secondClub.name,
      trophiesThisYear: { bl: 1, dfb: 1, cl: 1 },
      finalTable: [
        { pos: 1, name: topClub.name },
        { pos: 2, name: secondClub.name },
      ],
      resolvedMatchContext: {
        cupFinals: {
          nat_cup: {
            cupId: 'nat_cup',
            cupName: 'DHB-Pokal',
            year: 2024,
            winnerName: topClub.name,
            runnerUpName: secondClub.name,
            userWon: true,
          },
          cl: {
            cupId: 'cl',
            cupName: 'EHF Champions League',
            year: 2024,
            winnerName: topClub.name,
            runnerUpName: 'FC Barcelona',
            userWon: true,
          },
        },
      },
    },
  ],
};

const matchesDouble = getQualifiedSupercupMatches(stateDoubleAndCl, ALL_CLUBS, true);
assert.strictEqual(matchesDouble.length, 1);
assert.strictEqual(matchesDouble[0].type, 'domestic_supercup');
assert.strictEqual(matchesDouble[0].title, 'HBL Supercup');
assert.strictEqual(matchesDouble[0].userQualificationRole, 'Domestic Double Winner');
assert.strictEqual(matchesDouble[0].opponentQualificationRole, 'League Runner-Up');
assert.strictEqual(matchesDouble[0].opponent, secondClub.name);

const matchesAfterPlayed = getQualifiedSupercupMatches({ ...stateDoubleAndCl, supercupPlayedYear: 2025 }, ALL_CLUBS, true);
assert.strictEqual(matchesAfterPlayed.length, 0);
console.log('✓ Test 4 Passed: Double + CL winners qualify strictly for the Domestic Supercup and lock after completion.');

// Test 5: Cross-country club switch (VfL Gummersbach -> FC Barcelona) never pairs with old country's cup winner
console.log('Test 5: Verifying cross-country club switch (Gummersbach -> FC Barcelona) strictly pairs with a Spanish opponent...');
const gummersbach = ALL_CLUBS.find(c => c.name.includes('Gummersbach') && (c.country || 'GER') === 'GER') || gerTier1[4];
const flensburg = ALL_CLUBS.find(c => c.name.includes('Flensburg') && (c.country || 'GER') === 'GER') || gerTier1[1];
const barcelona = ALL_CLUBS.find(c => c.name === 'FC Barcelona' && c.country === 'ESP')!;
assert.ok(barcelona, 'FC Barcelona should exist in ALL_CLUBS');

const stateSwitchedToBarca = {
  year: 2025,
  club: barcelona,
  history: [
    {
      year: 2024,
      clubId: gummersbach.id,
      clubName: gummersbach.name,
      tier: 1,
      pos: 5,
      rivalName: flensburg.name,
      trophiesThisYear: { bl: 0, dfb: 0 },
      finalTable: [
        { pos: 1, name: topClub.name },
        { pos: 2, name: flensburg.name },
      ],
      universeMovements: [
        {
          id: `${barcelona.id}-2024-champ`,
          year: 2024,
          clubId: String(barcelona.id),
          clubName: barcelona.name,
          country: 'ESP',
          type: 'champion',
          fromTier: 1,
          toTier: 1,
        },
      ],
      resolvedMatchContext: {
        cupFinals: {
          nat_cup: {
            cupId: 'nat_cup',
            cupName: 'DHB-Pokal',
            year: 2024,
            winnerName: flensburg.name,
            runnerUpName: gummersbach.name,
            userWon: false,
          },
        },
      },
    },
  ],
};

const barcaSupercup = getQualifiedSupercupMatches(stateSwitchedToBarca, ALL_CLUBS, true);
assert.strictEqual(barcaSupercup.length, 1);
assert.strictEqual(barcaSupercup[0].title, 'Supercopa Ibérica');
assert.notStrictEqual(barcaSupercup[0].opponent, flensburg.name, 'Supercopa Ibérica must never pit FC Barcelona against SG Flensburg');
const oppInDb = ALL_CLUBS.find(c => c.name === barcaSupercup[0].opponent);
assert.ok(oppInDb, `Opponent ${barcaSupercup[0].opponent} should exist in ALL_CLUBS`);
assert.strictEqual(oppInDb.country, 'ESP', `Supercopa Ibérica opponent (${oppInDb.name}) must be from ESP`);
console.log(`✓ Test 5 Passed: FC Barcelona in Supercopa Ibérica faces Spanish domestic rival (${barcaSupercup[0].opponent}), never ${flensburg.name}.`);

// Test 6: Portugal Tier 2 Cup Winner must NEVER face Tier 2 rival (e.g. Académico de Viseu) as League Champion
console.log('Test 6: Verifying Portugal Tier 2 Cup Winner faces Tier 1 League Champion (e.g. SL Benfica), never Tier 2 rival Académico de Viseu...');
const porClubs = ALL_CLUBS.filter(c => c.country === 'POR' && !(c as any).isReserve);
const viseu = porClubs.find(c => c.name.includes('Viseu'))!;
const benfica = porClubs.find(c => c.name.includes('Benfica'))!;
const porTier2User = porClubs.find(c => c.tier === 2 && c.id !== viseu?.id)!;
assert.ok(viseu && benfica && porTier2User, 'Expected Portuguese Tier 1 & Tier 2 clubs in ALL_CLUBS');

const statePorTier2CupWinner = {
  year: 2027,
  club: { ...porTier2User, tier: 2 },
  history: [
    {
      year: 2026,
      clubId: porTier2User.id,
      clubName: porTier2User.name,
      tier: 2,
      pos: 3,
      rivalName: viseu.name,
      trophiesThisYear: { bl: 0, dfb: 1 },
      finalTable: [
        { pos: 1, name: viseu.name },
        { pos: 2, name: 'Boavista FC' },
        { pos: 3, name: porTier2User.name },
      ],
      universeMovements: [
        {
          id: `${benfica.id}-2026-champ`,
          year: 2026,
          clubId: String(benfica.id),
          clubName: benfica.name,
          country: 'POR',
          type: 'champion',
          fromTier: 1,
          toTier: 1,
        },
      ],
      resolvedMatchContext: {
        cupFinals: {
          nat_cup: {
            cupId: 'nat_cup',
            cupName: 'Taça de Portugal',
            year: 2026,
            winnerName: porTier2User.name,
            runnerUpName: benfica.name,
            userWon: true,
          },
        },
      },
    },
  ],
};

const porSupercup = getQualifiedSupercupMatches(statePorTier2CupWinner, ALL_CLUBS, true);
assert.strictEqual(porSupercup.length, 1);
assert.strictEqual(porSupercup[0].opponent, benfica.name, `Expected Tier 1 champion ${benfica.name}, got ${porSupercup[0].opponent}`);
assert.notStrictEqual(porSupercup[0].opponent, viseu.name, 'Tier 2 rival Académico de Viseu must NEVER appear as Tier 1 League Champion');
assert.strictEqual(porSupercup[0].opponentName, benfica.name, 'opponentName must mirror opponent for modal/card parity');

// Even without a recorded champion movement in universeMovements, Tier 2 rival must STILL never leak as League Champion
const statePorTier2NoMovements = {
  ...statePorTier2CupWinner,
  history: [
    {
      ...statePorTier2CupWinner.history[0],
      universeMovements: [],
    },
  ],
};
const porSupercupFallback = getQualifiedSupercupMatches(statePorTier2NoMovements, ALL_CLUBS, true);
assert.strictEqual(porSupercupFallback.length, 1);
assert.notStrictEqual(porSupercupFallback[0].opponent, viseu.name, 'Fallback must never pick Tier 2 rival Viseu');
const fallbackOppClub = porClubs.find(c => c.name === porSupercupFallback[0].opponent);
assert.ok(fallbackOppClub && fallbackOppClub.tier === 1, `Fallback League Champion (${porSupercupFallback[0].opponent}) must be Tier 1`);
console.log(`✓ Test 6 Passed: Portugal Tier 2 Cup Winner faces Tier 1 League Champion (${porSupercup[0].opponent}), never ${viseu.name}.`);

// Test 7: Locked Supercup opponent persists across mid-preseason OVR/worldClubs shifts and resets on year/club change
console.log('Test 7: Verifying lockedSupercupMatch stability across preseason changes...');
const lockedState = {
  ...statePorTier2CupWinner,
  club: { ...porTier2User, tier: 2, baseOvr: 84, morale: 92 },
  lockedSupercupMatch: {
    year: 2027,
    clubId: porTier2User.id,
    country: 'POR',
    match: porSupercup[0],
  },
  // Simulate mid-preseason worldClubs OVR jump for another club
  worldClubs: {
    [benfica.id]: { ...benfica, baseOvr: 70 },
    [viseu.id]: { ...viseu, tier: 1, baseOvr: 99 },
  },
};
const lockedResolved = getQualifiedSupercupMatches(lockedState, ALL_CLUBS, true);
assert.strictEqual(lockedResolved.length, 1);
assert.strictEqual(lockedResolved[0].opponent, benfica.name, 'Locked Supercup opponent must stay Benfica despite preseason shifts');
assert.strictEqual(lockedResolved[0].opponentOvr, 70, 'Dynamic opponentOvr should refresh from worldClubs while opponent identity stays locked');
assert.ok(
  lockedResolved[0].baseWinProb > porSupercup[0].baseWinProb,
  'Dynamic baseWinProb should refresh when user OVR rises from 72 to 84'
);

// Switching clubs must invalidate the previous club's lock
const sporting = porClubs.find(c => c.name.includes('Sporting'))!;
assert.ok(sporting, 'Sporting CP should exist in POR clubs');
const switchedClubState = { ...lockedState, club: sporting, history: [] };
const switchedClubResolved = getQualifiedSupercupMatches(switchedClubState, ALL_CLUBS, true);
assert.strictEqual(switchedClubResolved.length, 1);
assert.notStrictEqual(switchedClubResolved[0].opponent, sporting.name, 'Switched club must never face itself');
console.log('✓ Test 7 Passed: Locked Supercup matchup stays immutable all preseason and refreshes dynamic win probability.');

// Test 8: Courtside preview & Supercup modal opponent parity (active year vs historical archive year)
console.log('Test 8: Verifying Courtside Dashboard preview always matches Supercup opponent on active season...');
const activeAnalytics = buildCourtsideAnalytics(
  lockedState as any,
  ALL_CLUBS,
  2027,
  true,
  lockedResolved[0]
);
assert.strictEqual(
  activeAnalytics.featuredMatch.opponentName,
  lockedResolved[0].opponent,
  'Active season Courtside featuredMatch must exactly match Supercup opponent'
);
assert.strictEqual(activeAnalytics.featuredMatch.phaseBadge, 'Supercup Final');
assert.strictEqual(activeAnalytics.nextFixtures[0]?.competition, lockedResolved[0].title);

const archiveAnalytics = buildCourtsideAnalytics(
  lockedState as any,
  ALL_CLUBS,
  2026,
  true,
  lockedResolved[0]
);
assert.strictEqual(archiveAnalytics.selectedYear, 2026);
assert.notStrictEqual(
  archiveAnalytics.featuredMatch.phaseBadge,
  'Supercup Final',
  'Archive year view must not mix active Supercup competition metadata into a past season'
);
console.log('✓ Test 8 Passed: Courtside preview matches Supercup modal 1:1 on active season and isolates archive snapshots.');

console.log('========================================================================');
console.log('ALL SUPERCUP OPENER AUDIT TESTS PASSED SUCCESSFULLY (8/8)');
console.log('========================================================================');

