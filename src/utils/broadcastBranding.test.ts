import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ensureReadableBroadcastAccent,
  getRelativeLuminance,
  pickReadableButtonTextHex,
  resolveMatchBroadcastTheme,
} from './broadcastBranding';
import {
  BROADCASTING_PACKAGES,
  DAZN_EUROPEAN_BROADCAST,
  GER_ARD_BROADCAST,
  GER_BR_BROADCAST,
  GER_MDR_BROADCAST,
  GER_SPORT1_BROADCAST,
  GER_SPORTTOTAL_BROADCAST,
  GER_SWR_BROADCAST,
  GER_WDR_BROADCAST,
  GER_ZDF_BROADCAST,
} from '../data/broadcastingPackages';

test('ensureReadableBroadcastAccent lifts dark primaries like Sport TV (#0a0a0c) and ARD (#002d62)', () => {
  const sportTv = ensureReadableBroadcastAccent(
    BROADCASTING_PACKAGES.POR.primaryColor,
    BROADCASTING_PACKAGES.POR.accentColor
  );
  assert.equal(sportTv, '#fdea00', 'Sport TV near-black primary should promote to luminous volt yellow accent');
  assert.ok(getRelativeLuminance(sportTv) > 0.5);

  const ard = ensureReadableBroadcastAccent(GER_ARD_BROADCAST.primaryColor, GER_ARD_BROADCAST.accentColor);
  assert.ok(getRelativeLuminance(ard) >= 0.14, `ARD lifted accent (${ard}) must be readable on dark UI`);
});

test('EHF competitions resolve distinct authentic color palettes and competition logo kinds', () => {
  const cl = resolveMatchBroadcastTheme({
    matchType: 'ehf_cl',
    cupName: 'EHF Champions League',
    isEuroMatch: true,
    broadcastPackage: DAZN_EUROPEAN_BROADCAST,
  });
  assert.equal(cl.category, 'ehf_cl');
  assert.equal(cl.competitionLogoKind, 'cl');
  assert.equal(cl.primaryHex, '#2563eb');
  assert.equal(cl.accentHex, '#38bdf8');

  const el = resolveMatchBroadcastTheme({
    matchType: 'ehf_el',
    cupName: 'EHF European League',
    isEuroMatch: true,
    broadcastPackage: DAZN_EUROPEAN_BROADCAST,
  });
  assert.equal(el.category, 'ehf_el');
  assert.equal(el.competitionLogoKind, 'el');
  assert.equal(el.primaryHex, '#f97316');

  const ec = resolveMatchBroadcastTheme({
    matchType: 'ehf_ec',
    cupName: 'EHF European Cup',
    isEuroMatch: true,
    broadcastPackage: DAZN_EUROPEAN_BROADCAST,
  });
  assert.equal(ec.category, 'ehf_ec');
  assert.equal(ec.competitionLogoKind, 'ecl');
  assert.equal(ec.primaryHex, '#0d9488');

  const ihf = resolveMatchBroadcastTheme({
    matchType: 'ihf_super_globe',
    cupName: 'IHF Super Globe',
    isIhfMatch: true,
    broadcastPackage: DAZN_EUROPEAN_BROADCAST,
  });
  assert.equal(ihf.category, 'ihf_super_globe');
  assert.equal(ihf.competitionLogoKind, 'cwc');
  assert.equal(ihf.primaryHex, '#eab308');
  assert.equal(pickReadableButtonTextHex(ihf.primaryHex), '#090d16');
});

test('Decision Day, Promotion, and Relegation resolve distinct high-contrast themes', () => {
  const decision = resolveMatchBroadcastTheme({
    isDecisionDay: true,
    country: 'GER',
    tier: 1,
    broadcastPackage: GER_ZDF_BROADCAST,
  });
  assert.equal(decision.category, 'decision_day');
  assert.equal(decision.competitionLogoKind, 'league');
  assert.equal(decision.primaryHex, '#fa7d00');
  assert.ok(getRelativeLuminance(decision.accentHex) >= 0.22);

  const rel = resolveMatchBroadcastTheme({
    isRelegationBattle: true,
    country: 'POR',
    tier: 1,
    broadcastPackage: BROADCASTING_PACKAGES.POR,
  });
  assert.equal(rel.category, 'relegation_playoff');
  assert.equal(rel.primaryHex, '#ef4444');

  const promo = resolveMatchBroadcastTheme({
    matchType: 'promotion',
    country: 'GER',
    tier: 2,
    broadcastPackage: BROADCASTING_PACKAGES.GER,
  });
  assert.equal(promo.category, 'promotion_playoff');
  assert.equal(promo.competitionLogoKind, 'lower');
  assert.equal(promo.primaryHex, '#10b981');
});

test('Domestic cup and German regional broadcasters have distinct non-clashing colors', () => {
  const regionalPrimaries = new Set([
    GER_MDR_BROADCAST.primaryColor,
    GER_WDR_BROADCAST.primaryColor,
    GER_BR_BROADCAST.primaryColor,
    GER_SWR_BROADCAST.primaryColor,
    GER_SPORT1_BROADCAST.primaryColor,
    GER_SPORTTOTAL_BROADCAST.primaryColor,
  ]);
  assert.ok(regionalPrimaries.size >= 5, 'Regional broadcasters should not all inherit Dyn orange');
  assert.ok(!regionalPrimaries.has(BROADCASTING_PACKAGES.GER.primaryColor), 'Regional broadcasters should not share Dyn #ff5500');

  assert.ok(
    getRelativeLuminance(GER_ZDF_BROADCAST.accentColor) > 0.3,
    'ZDF accentColor must remain bright on dark broadcast chrome'
  );

  const porCup = resolveMatchBroadcastTheme({
    matchType: 'cup_final',
    country: 'POR',
    cupName: 'Taça de Portugal',
    broadcastPackage: BROADCASTING_PACKAGES.POR,
  });
  assert.equal(porCup.category, 'domestic_cup');
  assert.equal(porCup.competitionLogoKind, 'dfb');
  assert.ok(getRelativeLuminance(porCup.primaryHex) >= 0.14);
});
