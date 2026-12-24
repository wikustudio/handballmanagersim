import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildArenaGeometryCacheKey,
  computeVisibleCrowdCounts,
  orderFansForDynamicFill,
  type ArenaCacheKeyInput,
} from './celDioramaHelpers';

const baseInput: ArenaCacheKeyInput = {
  designId: 'nordic_birch',
  interiorId: 'pro_oval',
  filledCorners: true,
  vipSuites: true,
  pressSeats: true,
  centerJumbotron: true,
  standingTerrace: false,
  showBroadcastCrew: true,
  showRafterBanners: true,
  showCrowdFlags: true,
  showTierRibbons: true,
  effectiveRoofStyle: 'led_halo',
  effectiveLightingPreset: 'arena_show',
  effectiveBoardStyle: 'jumbotron_cube',
  capacity: 6600,
  tierId: 'tier_pro',
  lowerRows: 8,
  upperRows: 5,
  fanStrategy: 'ultras',
  isEmptyInfrastructure: false,
  showCrowd: true,
  isFinal4Weekend: false,
  final4ColorsSig: '',
  effectiveVenueMode: 'home',
  venueName: 'GETEC Arena',
  hostClubName: 'SC Magdeburg',
  sponsorSig: 'SponsorA',
  rafterBannerSig: 'cl:2023',
  retiredLegendSig: '10:Legend',
  hasZeroCrowd: false,
};

describe('arena cache key and dynamic crowd helpers', () => {
  it('separates distinct real arena architectures into distinct cache keys', () => {
    const k1 = buildArenaGeometryCacheKey(baseInput);
    const kRoof = buildArenaGeometryCacheKey({ ...baseInput, effectiveRoofStyle: 'timber_arches' });
    const kBoard = buildArenaGeometryCacheKey({ ...baseInput, effectiveBoardStyle: 'halo_ring' });
    const kCap = buildArenaGeometryCacheKey({ ...baseInput, capacity: 10250 });
    const kClub = buildArenaGeometryCacheKey({ ...baseInput, venueName: 'Wunderino Arena', hostClubName: 'THW Kiel' });

    assert.notEqual(k1, kRoof);
    assert.notEqual(k1, kBoard);
    assert.notEqual(k1, kCap);
    assert.notEqual(k1, kClub);
    assert.equal(k1, buildArenaGeometryCacheKey({ ...baseInput }));
  });

  it('scales crowd counts accurately while keeping ultras lively at mid turnout', () => {
    const full = computeVisibleCrowdCounts({
      maxRegular: 1000,
      maxUltras: 40,
      builtOccupancyRatio: 0.96,
      targetOccupancyRatio: 0.96,
      showCrowd: true,
    });
    assert.deepEqual(full, { regularCount: 1000, ultrasCount: 40 });

    const mid = computeVisibleCrowdCounts({
      maxRegular: 1000,
      maxUltras: 40,
      builtOccupancyRatio: 0.96,
      targetOccupancyRatio: 0.72,
      showCrowd: true,
    });
    assert.equal(mid.regularCount, 750);
    assert.equal(mid.ultrasCount, 40);

    const low = computeVisibleCrowdCounts({
      maxRegular: 1000,
      maxUltras: 40,
      builtOccupancyRatio: 0.96,
      targetOccupancyRatio: 0.36,
      showCrowd: true,
    });
    assert.equal(low.regularCount, 375);
    assert.ok(low.ultrasCount > 15 && low.ultrasCount < 35);

    const empty = computeVisibleCrowdCounts({
      maxRegular: 1000,
      maxUltras: 40,
      builtOccupancyRatio: 0.96,
      targetOccupancyRatio: 0,
      showCrowd: true,
    });
    assert.deepEqual(empty, { regularCount: 0, ultrasCount: 0 });
  });

  it('orders fans deterministically across heights while preserving away fans in early slices', () => {
    const sample = Array.from({ length: 400 }, (_, i) => ({
      isAway: i >= 360,
      phase: (i * 0.17) % (Math.PI * 2),
      burstSeed: (i * 0.31) % (Math.PI * 2),
      y: (i % 8) + 1,
    }));
    const orderedA = orderFansForDynamicFill(sample, 8);
    const orderedB = orderFansForDynamicFill(sample, 8);
    assert.equal(orderedA.length, sample.length);
    assert.deepEqual(orderedA, orderedB);

    const topHalf = orderedA.slice(0, 200);
    const awayInTopHalf = topHalf.filter((f) => f.isAway).length;
    assert.ok(awayInTopHalf >= 25, `Expected most away fans in first half, got ${awayInTopHalf}`);
    const avgLowHalfY = topHalf.reduce((s, f) => s + f.y, 0) / topHalf.length;
    const avgAllY = sample.reduce((s, f) => s + f.y, 0) / sample.length;
    assert.ok(avgLowHalfY < avgAllY, 'Lower bowl seats should fill slightly ahead of upper deck');
  });
});
