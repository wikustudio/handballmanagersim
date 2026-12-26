import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyCupMatchupTone,
  resolveMultiSeasonFeud,
  buildSeasonMacroDrivers,
} from './rivalryNarrative';

test('classifyCupMatchupTone avoids labeling close top-flight clashes as Cinderella', () => {
  assert.equal(
    classifyCupMatchupTone({
      isCupMatch: true,
      playerOvr: 89,
      opponentOvr: 93,
      playerTier: 1,
      opponentTier: 1,
    }),
    'tight_clash'
  );
  assert.equal(
    classifyCupMatchupTone({
      isCupMatch: true,
      playerOvr: 78,
      opponentOvr: 89,
      playerTier: 2,
      opponentTier: 1,
    }),
    'cinderella'
  );
  assert.equal(
    classifyCupMatchupTone({
      isCupMatch: true,
      playerOvr: 85,
      opponentOvr: 74,
      playerTier: 1,
      opponentTier: 2,
    }),
    'favorite'
  );
  assert.equal(
    classifyCupMatchupTone({
      isCupMatch: false,
      playerOvr: 70,
      opponentOvr: 92,
    }),
    'standard'
  );
});

test('resolveMultiSeasonFeud escalates across recurring cup and title seasons', () => {
  const feud = resolveMultiSeasonFeud({
    clubName: 'MT Melsungen',
    opponentName: 'SC Magdeburg',
    rivalClubName: 'SC Magdeburg',
    currentYear: 2029,
    history: [
      {
        year: 2026,
        clubName: 'MT Melsungen',
        tier: 1,
        pos: 2,
        universeMovements: [{ id: '1', year: 2026, type: 'intl_cup', clubName: 'SC Magdeburg', country: 'GER', cupTitle: 'DHB-Pokal Final', reason: 'MT Melsungen fell to SC Magdeburg' }],
      } as any,
      {
        year: 2027,
        clubName: 'MT Melsungen',
        tier: 1,
        pos: 1,
        universeMovements: [{ id: '2', year: 2027, type: 'intl_cup', clubName: 'SC Magdeburg', country: 'GER', cupTitle: 'Cup Semi-Final', reason: 'SC Magdeburg knocked out Melsungen' }],
      } as any,
      {
        year: 2028,
        clubName: 'MT Melsungen',
        tier: 1,
        pos: 2,
        universeMovements: [{ id: '3', year: 2028, type: 'champion', clubName: 'SC Magdeburg', country: 'GER', reason: 'SC Magdeburg clinched title ahead of Melsungen' }],
      } as any,
    ],
  });
  assert.ok(feud);
  assert.equal(feud.heat, 'blood_feud');
  assert.match(feud.badgeLabel, /FEUD/);
  assert.ok(feud.clashCount >= 4);
});

test('buildSeasonMacroDrivers explains gate fill, sponsor value, and OVR changes cleanly', () => {
  const drivers = buildSeasonMacroDrivers({
    tier: 1,
    prevTier: 2,
    pos: 4,
    fillPct: 96,
    prevFillPct: 84,
    fanStrategy: 'home_fortress',
    reputationDelta: 6,
    wonTrophy: true,
    inEurope: true,
    hasNamingRights: true,
    transferDeltaOvr: 2,
    graduatedYouthsCount: 1,
    retirementPenalty: 1,
    naturalDecay: 1,
  });

  assert.equal(drivers.gateFillDrivers[0].label, '+12% vs last yr');
  assert.ok(drivers.gateFillDrivers.some((d) => d.label === 'Promotion surge'));
  assert.ok(drivers.sponsorDrivers.some((d) => d.label === 'Silverware lift'));
  assert.ok(drivers.ovrDrivers.some((d) => d.label === 'Market +2'));
  assert.ok(drivers.ovrDrivers.some((d) => d.label === 'Retirements -1'));
});
