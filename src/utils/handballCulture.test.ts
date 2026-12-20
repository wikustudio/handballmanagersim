import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createNextRetiredLegend,
  evaluateHandballLabsEffect,
  evaluateMatchdayRituals,
  getHandballSpecializationSpecs,
  resolveClubRetiredLegends,
  resolveDerbyMatchdayContext,
  resolveFinal4WeekendContext,
} from './handballCulture';

describe('handballCulture', () => {
  it('evaluates Matchday Rituals with sponsor Klatschpappen revenue vs Club-Crest OVR boost', () => {
    const sponsored = evaluateMatchdayRituals(
      {
        announcerStyle: 'cauldron_roar',
        goalSongStyle: 'brass_horn',
        klatschpappenMode: 'sponsored',
        drumSection: 'ultras_drums',
      },
      13200,
      1,
      'GER'
    );
    const purist = evaluateMatchdayRituals(
      {
        announcerStyle: 'nordic_calm',
        goalSongStyle: 'nordic_chant',
        klatschpappenMode: 'none',
        drumSection: 'none',
      },
      13200,
      1,
      'GER'
    );

    assert.ok(sponsored.annualKlatschRevenue > 100000, 'Sponsored Klatschpappen should generate meaningful annual revenue');
    assert.equal(purist.annualKlatschRevenue, 0, 'Purist mode generates zero clapper sponsor cash');
    assert.equal(purist.clapperIntensity, 0, 'Purist mode disables 3D clappers');
    assert.ok(sponsored.ovrBonus > purist.ovrBonus, 'Cauldron rituals should confer higher home-court OVR');
    assert.ok(sponsored.crowdNoiseBoostPct > purist.crowdNoiseBoostPct);
  });

  it('resolves iconic club retired legends and generates unique new rafter honorees', () => {
    const rnlLegends = resolveClubRetiredLegends('Rhein-Neckar Löwen', 'GER');
    assert.equal(rnlLegends.length, 2);
    assert.equal(rnlLegends[0].name, 'SCHMID');
    assert.equal(rnlLegends[0].number, 2);

    const genericLegends = resolveClubRetiredLegends('TV Großwallstadt', 'GER');
    assert.equal(genericLegends.length, 1);
    assert.ok(genericLegends[0].number >= 1);

    const nextLegend = createNextRetiredLegend('Rhein-Neckar Löwen', 'GER', 2029, rnlLegends);
    assert.ok(!rnlLegends.some((l) => l.number === nextLegend.number), 'New retired legend should pick an unused jersey number');
    assert.ok(!rnlLegends.some((l) => l.name === nextLegend.name), 'New retired legend should pick a unique surname');
  });

  it('computes Handball Specialization Lab upgrade costs and cumulative effects cleanly', () => {
    const specs = getHandballSpecializationSpecs({ goalkeeperLab: 1, resinFreeHall: 2, shoulderPhysio: 0 }, 1, 'GER');
    assert.equal(specs.length, 3);
    assert.equal(specs[0].key, 'goalkeeperLab');
    assert.ok(specs[0].upgradeCost > 0);

    const eff = evaluateHandballLabsEffect({ goalkeeperLab: 2, resinFreeHall: 1, shoulderPhysio: 3 });
    assert.equal(eff.keyMatchSaveBonusPct, 8);
    assert.equal(eff.injuryReductionPct, 54);
    assert.equal(eff.youthQualityBonusPct, 10);
    assert.equal(eff.totalLevels, 6);
    assert.ok(eff.ovrBonus > 1.5);
  });

  it('detects Final4 Weekend Semifinal vs Sunday Final and Regional Derby matchups accurately', () => {
    const sf = resolveFinal4WeekendContext({ simPhase: 'cl_sf', country: 'GER', homeColor: '#FACC15', awayColor: '#EF4444' });
    assert.equal(sf.isFinal4Weekend, true);
    assert.equal(sf.isSundayFinal, false);
    assert.ok(sf.arenaLabel.includes('COLOGNE'));
    assert.equal(sf.fourClubColors.length, 4);

    const final = resolveFinal4WeekendContext({ simPhase: 'cl_final', country: 'GER' });
    assert.equal(final.isFinal4Weekend, true);
    assert.equal(final.isSundayFinal, true);
    assert.ok(final.stageBadge.includes('SUNDAY FINAL'));

    // Regression: Quarterfinals at home/away arenas (e.g., GETEC Arena) must NEVER trigger Final4 4-club quadrants!
    const clQf = resolveFinal4WeekendContext({
      simPhase: 'cl_qf',
      matchType: 'cl_qf',
      matchTitle: 'EHF Champions League Quarterfinal · 2nd Leg',
      country: 'GER',
      homeColor: '#15803D',
      awayColor: '#DC2626',
    });
    assert.equal(clQf.isFinal4Weekend, false);

    const elQf = resolveFinal4WeekendContext({
      simPhase: 'euro_cup_qf',
      matchType: 'euro_cup_qf',
      matchTitle: 'EHF European League Quarter-Final',
      country: 'GER',
    });
    assert.equal(elQf.isFinal4Weekend, false);

    const homeTie = resolveFinal4WeekendContext({
      simPhase: 'cl_final',
      venueMode: 'home',
      country: 'GER',
    });
    assert.equal(homeTie.isFinal4Weekend, false);

    const derby = resolveDerbyMatchdayContext({
      opponentName: 'THW Kiel',
      rivalName: 'THW Kiel',
      derbyName: 'Nord-Süd Classic',
    });
    assert.equal(derby.isDerby, true);
    assert.ok(derby.awayBlockFillRatio > 0.9);
  });
});
