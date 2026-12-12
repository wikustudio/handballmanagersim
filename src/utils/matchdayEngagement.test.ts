import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MATCHDAY_CALL_LIST,
  applyMatchdayCallModifiers,
  detectHandballDerbyName,
  resolveMatchdayCallSpec,
  resolveMatchdayStakesContext,
} from './matchdayEngagement';

describe('matchdayEngagement', () => {
  it('exposes 4 distinct coaching calls with meaningful risk/reward tradeoffs', () => {
    assert.equal(MATCHDAY_CALL_LIST.length, 4);
    const powerplay = resolveMatchdayCallSpec('powerplay_7v6');
    const press = resolveMatchdayCallSpec('press_321');
    const rally = resolveMatchdayCallSpec('rally_crowd');

    assert.ok(powerplay.gfMultiplier > 1 && powerplay.gaMultiplier > 1);
    assert.ok(press.gaMultiplier < 1 && press.moraleDelta < 0);
    assert.ok(rally.ovrDeltaHome > rally.ovrDeltaAway && rally.moraleDelta > 0);
    assert.equal(resolveMatchdayCallSpec('unknown_id').id, 'balanced');
  });

  it('amplifies Rally the Arena call at home and in derby fixtures', () => {
    const normalHome = applyMatchdayCallModifiers({
      callId: 'rally_crowd',
      isHome: true,
      isDerby: false,
    });
    const derbyHome = applyMatchdayCallModifiers({
      callId: 'rally_crowd',
      isHome: true,
      isDerby: true,
    });
    const away = applyMatchdayCallModifiers({
      callId: 'rally_crowd',
      isHome: false,
      isDerby: false,
    });

    assert.ok(normalHome.ovrDelta > away.ovrDelta);
    assert.ok(derbyHome.ovrDelta > normalHome.ovrDelta);
    assert.ok(derbyHome.atmosphereBoost > normalHome.atmosphereBoost);
    assert.ok(normalHome.attendanceMultiplier > 1);
  });

  it('detects authentic European handball derbies and declared club rivalries', () => {
    assert.equal(detectHandballDerbyName('THW Kiel', 'SG Flensburg-Handewitt'), 'Nordderby');
    assert.equal(detectHandballDerbyName('SC Magdeburg', 'SC DHfK Leipzig'), 'Ostderby');
    assert.equal(detectHandballDerbyName('Barça', 'BM Granollers'), 'El Clásico Handball');
    assert.equal(detectHandballDerbyName('Paris Saint-Germain', 'HBC Nantes'), 'Le Classique');
    assert.equal(
      detectHandballDerbyName('Custom Club A', 'Custom Club B', 'Custom Club B'),
      'Fierce Rivalry Derby'
    );
    assert.equal(detectHandballDerbyName('SC Magdeburg', 'TBV Lemgo Lippe'), null);
  });

  it('computes high-stakes context for derbies, title six-pointers, relegation clashes, and dynasties', () => {
    const derby = resolveMatchdayStakesContext({
      clubName: 'SC Magdeburg',
      opponentName: 'Füchse Berlin',
      isFirstHalf: true,
    });
    assert.equal(derby.isDerby, true);
    assert.equal(derby.headline, 'Ostderby');
    assert.ok(derby.stakesIntensity >= 0.4);

    const titleSixPointer = resolveMatchdayStakesContext({
      clubName: 'THW Kiel',
      opponentName: 'MT Melsungen',
      userRank: 1,
      opponentRank: 2,
      tier: 1,
      isFirstHalf: false,
    });
    assert.equal(titleSixPointer.headline, 'Title Six-Pointer');
    assert.equal(titleSixPointer.tone, 'title');

    const survival = resolveMatchdayStakesContext({
      clubName: 'HC Erlangen',
      opponentName: 'TVB Stuttgart',
      userRank: 16,
      opponentRank: 15,
      leagueSize: 18,
      tier: 1,
      isFirstHalf: false,
    });
    assert.equal(survival.headline, 'Survival Battle');
    assert.equal(survival.tone, 'relegation');

    const dynasty = resolveMatchdayStakesContext({
      clubName: 'SC Magdeburg',
      opponentName: 'HSV Hamburg',
      userRank: 5,
      opponentRank: 9,
      tier: 1,
      consecutiveTitles: 3,
      isFirstHalf: true,
    });
    assert.equal(dynasty.headline, '3x Defending Dynasty');
    assert.equal(dynasty.tone, 'dynasty');
  });
});
