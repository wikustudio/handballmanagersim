import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveStandingZone, getStandingZoneLegend } from '../utils/standingZones';
import { useGameStore } from '../store/useGameStore';

describe('Standing Zone Classification & Legends', () => {
  it('classifies German Tier 1 (18 clubs) Championship, EHF CL, EHF EL, Relegation Playoff, and Direct Relegation accurately', () => {
    const check = (pos: number) =>
      resolveStandingZone({ pos, leagueSize: 18, tier: 1, country: 'GER', clubName: 'SC Magdeburg' });

    assert.equal(check(1), 'champion');
    assert.equal(check(2), 'champions_league');
    assert.equal(check(3), 'european_league');
    assert.equal(check(4), 'european_league');
    assert.equal(check(5), 'european_league');
    // Germany is excluded from 6th-place EHF European Cup
    assert.equal(check(6), 'none');
    assert.equal(check(10), 'none');
    assert.equal(check(16), 'relegation_playoff');
    assert.equal(check(17), 'relegation');
    assert.equal(check(18), 'relegation');
  });

  it('includes 6th-place EHF European Cup in Tier 1 leagues like France and Denmark', () => {
    assert.equal(
      resolveStandingZone({ pos: 6, leagueSize: 16, tier: 1, country: 'FRA', clubName: 'HBC Nantes' }),
      'european_cup'
    );
    assert.equal(
      resolveStandingZone({ pos: 6, leagueSize: 14, tier: 1, country: 'DEN', clubName: 'GOG' }),
      'european_cup'
    );
  });

  it('classifies Tier 2 promotion, promotion playoff, reserve exclusion, and relegation zones', () => {
    const check = (pos: number, name = 'VfL Potsdam') =>
      resolveStandingZone({ pos, leagueSize: 18, tier: 2, country: 'GER', clubName: name });

    assert.equal(check(1), 'champion');
    assert.equal(check(2), 'promotion');
    assert.equal(check(3), 'promotion_playoff');
    assert.equal(check(8), 'none');
    assert.equal(check(16), 'relegation_playoff');
    assert.equal(check(17), 'relegation');
    assert.equal(check(18), 'relegation');
    // Reserve club cannot earn Tier 2 promotion
    assert.equal(check(2, 'Füchse Berlin II'), 'none');
  });

  it('omits relegation zones in bottom-tier divisions', () => {
    assert.equal(
      resolveStandingZone({ pos: 16, leagueSize: 16, tier: 6, country: 'GER', clubName: 'Local Club' }),
      'none'
    );
    assert.equal(
      resolveStandingZone({ pos: 12, leagueSize: 12, tier: 2, country: 'ENG', clubName: 'London Handball' }),
      'none'
    );
    const legend = getStandingZoneLegend(6, 'GER', 16);
    assert.equal(legend.some((l) => l.zone === 'relegation' || l.zone === 'relegation_playoff'), false);
    assert.equal(legend.some((l) => l.zone === 'promotion'), true);
  });

  it('returns country-accurate legends for Tier 1 GER vs Tier 1 FRA', () => {
    const gerLegend = getStandingZoneLegend(1, 'GER', 18).map((i) => i.zone);
    assert.deepEqual(gerLegend, [
      'champion',
      'champions_league',
      'european_league',
      'relegation_playoff',
      'relegation',
    ]);

    const fraLegend = getStandingZoneLegend(1, 'FRA', 16).map((i) => i.zone);
    assert.deepEqual(fraLegend, [
      'champion',
      'champions_league',
      'european_league',
      'european_cup',
      'relegation_playoff',
      'relegation',
    ]);
  });
});

describe('Relegated Strong-OVR Board Expectation Reliability', () => {
  it('consistently assigns Immediate Promotion Bounce-Back across 25 relegation simulations', () => {
    for (let i = 0; i < 25; i++) {
      const store = useGameStore.getState();
      store.updateState({
        club: {
          ...store.club,
          name: 'VfL Gummersbach',
          baseOvr: 80,
          tier: 1,
          country: 'GER',
          squadSize: 18,
        },
        pendingSeasonState: {
          pos: 18,
          pts: 12,
          wins: 4,
          draws: 4,
          losses: 26,
          gf: 750,
          ga: 920,
        },
      });
      store.simulateSeason();
      const updated = useGameStore.getState();
      assert.equal(updated.club.tier, 2);
      assert.equal(
        updated.boardExpectation,
        'Immediate Promotion Bounce-Back',
        `Run #${i + 1} dropped OVR to ${updated.club.baseOvr} and gave ${updated.boardExpectation}`
      );
      assert.equal(updated.boardTargetPos, 2);
    }
  });
});
