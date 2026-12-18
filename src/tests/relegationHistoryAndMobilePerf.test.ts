import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveSeasonHistoryOutcome,
  scopeMovementsToYear,
} from '../utils/seasonHistoryOutcome';
import {
  computeResponsiveOrthoFrustumHeight,
  resolveDioramaViewportProfile,
} from '../utils/mobilePerfProfile';
import type { UniverseMovement } from '../types';

test('scopeMovementsToYear strips prior-season movements so old promotions never bleed into a relegated year', () => {
  const movements: UniverseMovement[] = [
    { year: 2027, country: 'GER', clubId: 42, clubName: 'TuS N-Lübbecke', type: 'promotion', fromTier: 2, toTier: 1 },
    { year: 2028, country: 'GER', clubId: 42, clubName: 'TuS N-Lübbecke', type: 'relegation', fromTier: 1, toTier: 2 },
  ];

  const scoped2028 = scopeMovementsToYear(movements, 2028);
  assert.equal(scoped2028.length, 1);
  assert.equal(scoped2028[0].type, 'relegation');
  assert.equal(scoped2028[0].year, 2028);
});

test('relegation playoff loss after an earlier-season promotion resolves strictly as RELEGATED, never PROMOTED', () => {
  const outcome = resolveSeasonHistoryOutcome({
    year: 2028,
    country: 'GER',
    clubId: 42,
    clubName: 'TuS N-Lübbecke',
    tier: 2,
    pos: 16,
    relegated: true,
    promoted: false,
    nextTier: 3,
    // Simulate legacy multi-year universeMovements leak containing a prior year promotion
    universeMovements: [
      { year: 2026, country: 'GER', clubId: 42, clubName: 'TuS N-Lübbecke', type: 'promotion', fromTier: 3, toTier: 2 },
      { year: 2028, country: 'GER', clubId: 42, clubName: 'TuS N-Lübbecke', type: 'relegation', fromTier: 2, toTier: 3 },
    ],
  });

  assert.equal(outcome.relegated, true);
  assert.equal(outcome.promoted, false);
  assert.equal(outcome.nextTier, 3);
  assert.equal(outcome.survived, false);
});

test('direct relegation from Tier 1 resolves as RELEGATED with nextTier 2', () => {
  const outcome = resolveSeasonHistoryOutcome({
    year: 2027,
    country: 'GER',
    clubId: 18,
    clubName: 'HBW Balingen',
    tier: 1,
    pos: 18,
    relegated: true,
    promoted: false,
    nextTier: 2,
  });

  assert.equal(outcome.relegated, true);
  assert.equal(outcome.promoted, false);
  assert.equal(outcome.nextTier, 2);
});

test('financial insolvency relegation forces relegated=true and promoted=false even from mid-table', () => {
  const outcome = resolveSeasonHistoryOutcome({
    year: 2029,
    country: 'GER',
    clubId: 7,
    clubName: 'VfL Gummersbach',
    tier: 1,
    pos: 8,
    bankrupt: true,
    promoted: true, // Stale conflicting flag must be overruled
  });

  assert.equal(outcome.relegated, true);
  assert.equal(outcome.isFinancialRelegation, true);
  assert.equal(outcome.promoted, false);
  assert.equal(outcome.nextTier, 2);
});

test('conflicting stale promoted=true and relegated=true flags enforce strict mutual exclusivity in favor of relegation', () => {
  const outcome = resolveSeasonHistoryOutcome({
    year: 2030,
    country: 'GER',
    clubId: 19,
    clubName: 'Eulen Ludwigshafen',
    tier: 2,
    pos: 17,
    relegated: true,
    promoted: true,
    nextTier: 3,
  });

  assert.equal(outcome.relegated, true);
  assert.equal(outcome.promoted, false);
  assert.equal(outcome.nextTier, 3);
});

test('smaller non-German league uses actual finalTable length for relegation cutoff', () => {
  const mock12TeamTable = Array.from({ length: 12 }, (_, idx) => ({
    id: idx + 1,
    name: `Club ${idx + 1}`,
    pts: 40 - idx * 3,
  })) as any[];

  const outcome = resolveSeasonHistoryOutcome({
    year: 2027,
    country: 'POR',
    clubId: 11,
    clubName: 'Club 11',
    tier: 1,
    pos: 11,
    finalTable: mock12TeamTable,
  });

  assert.equal(outcome.leagueSize, 12);
  assert.equal(outcome.relegated, true);
  assert.equal(outcome.promoted, false);
  assert.equal(outcome.nextTier, 2);
});

test('legitimate Tier 2 title promotion resolves as PROMOTED and reserve clubs remain blocked from Tier 1', () => {
  const promotedClub = resolveSeasonHistoryOutcome({
    year: 2027,
    country: 'GER',
    clubId: 25,
    clubName: 'ASV Hamm-Westfalen',
    tier: 2,
    pos: 1,
    promoted: true,
    relegated: false,
    nextTier: 1,
  });
  assert.equal(promotedClub.promoted, true);
  assert.equal(promotedClub.relegated, false);
  assert.equal(promotedClub.nextTier, 1);

  const reserveClub = resolveSeasonHistoryOutcome({
    year: 2027,
    country: 'GER',
    clubId: 99,
    clubName: 'THW Kiel II',
    tier: 2,
    pos: 1,
    promoted: true,
    relegated: false,
  });
  assert.equal(reserveClub.promoted, false);
  assert.equal(reserveClub.relegated, false);
  assert.equal(reserveClub.nextTier, 2);
});

test('resolveDioramaViewportProfile caps mobile DPR, disables mobile MSAA, and paces mobile frames/crowd updates', () => {
  const mobile = resolveDioramaViewportProfile({
    viewportWidth: 390,
    devicePixelRatio: 3,
    isCoarsePointer: true,
    isSoftwareGl: false,
  });
  assert.equal(mobile.isMobilePerfMode, true);
  assert.ok(mobile.pixelRatio <= 1.25);
  assert.equal(mobile.antialias, false);
  assert.ok(mobile.targetFrameIntervalMs >= 30);
  assert.ok(mobile.crowdUpdateIntervalMs >= 50);

  const desktop = resolveDioramaViewportProfile({
    viewportWidth: 1440,
    devicePixelRatio: 2,
    isCoarsePointer: false,
    isSoftwareGl: false,
  });
  assert.equal(desktop.isMobilePerfMode, false);
  assert.equal(desktop.pixelRatio, 2);
  assert.equal(desktop.antialias, true);
  assert.equal(desktop.targetFrameIntervalMs, 0);
  assert.equal(desktop.crowdUpdateIntervalMs, 0);

  const sw = resolveDioramaViewportProfile({
    viewportWidth: 1440,
    devicePixelRatio: 2,
    isCoarsePointer: false,
    isSoftwareGl: true,
  });
  assert.equal(sw.pixelRatio, 1);
  assert.equal(sw.antialias, false);
});

test('computeResponsiveOrthoFrustumHeight preserves horizontal scene framing on narrow mobile aspect ratios', () => {
  const baseH = 40;
  // Wide desktop aspect stays unchanged
  assert.equal(computeResponsiveOrthoFrustumHeight(baseH, 1.65, 1.38), baseH);

  // Narrow mobile aspect scales frustum height up so horizontal frustum width (H * aspect) stays constant
  const narrowAspect = 0.92;
  const scaledH = computeResponsiveOrthoFrustumHeight(baseH, narrowAspect, 1.38);
  assert.ok(scaledH > baseH);
  const designWidth = baseH * 1.38;
  const scaledWidth = scaledH * narrowAspect;
  assert.ok(Math.abs(scaledWidth - designWidth) < 0.001);
});
