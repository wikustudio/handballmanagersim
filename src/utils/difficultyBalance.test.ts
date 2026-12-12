import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAiArmsRaceTargetCap,
  computeEliteDynastyDecay,
  computeLateGameTransferPriceMultiplier,
  computeTransferOvrGain,
  computeYouthPromotionOvrGain,
  getTotalYouthPromotionsLimit,
} from './difficultyBalance';

test('computeYouthPromotionOvrGain gives full boost below 86 OVR and diminishes sharply at 90+ OVR', () => {
  const midClub = computeYouthPromotionOvrGain(2, 78, true);
  assert.equal(midClub.effectiveGain, 2);
  assert.equal(midClub.diminished, false);

  // At 91 OVR, local (+1) adds depth only (0 OVR), top prospect (+2) adds +1, generational (+3) adds +2
  assert.equal(computeYouthPromotionOvrGain(1, 91, true).effectiveGain, 0);
  assert.equal(computeYouthPromotionOvrGain(2, 91, true).effectiveGain, 1);
  assert.equal(computeYouthPromotionOvrGain(3, 91, true).effectiveGain, 2);

  // At 95 OVR, only matured generational wonderkids move the needle (+1); regular & top prospects add 0
  assert.equal(computeYouthPromotionOvrGain(1, 95, true).effectiveGain, 0);
  assert.equal(computeYouthPromotionOvrGain(2, 95, true).effectiveGain, 0);
  assert.equal(computeYouthPromotionOvrGain(3, 95, true).effectiveGain, 1);
  assert.equal(computeYouthPromotionOvrGain(3, 95, false).effectiveGain, 0);

  // At 98+ OVR, academy call-ups cannot push a team to 100 OVR for free
  assert.equal(computeYouthPromotionOvrGain(3, 98, true).effectiveGain, 0);
});

test('getTotalYouthPromotionsLimit caps total mature + early promotions per season', () => {
  assert.equal(getTotalYouthPromotionsLimit(1, 1), 1);
  assert.equal(getTotalYouthPromotionsLimit(1, 3), 2);
  assert.equal(getTotalYouthPromotionsLimit(1, 5), 3);
  assert.equal(getTotalYouthPromotionsLimit(3, 2), 2);
  assert.equal(getTotalYouthPromotionsLimit(3, 4), 3);
});

test('computeEliteDynastyDecay creates meaningful late-game OVR gravity even with Medical Level 5', () => {
  const midClub = computeEliteDynastyDecay({
    currentOvr: 82,
    medicalLevel: 5,
    hasTeamBonding: true,
    consecutiveTitles: 0,
    tier: 1,
  });
  assert.equal(midClub.extraEliteDecay, 0);

  const peakDynasty = computeEliteDynastyDecay({
    currentOvr: 98,
    medicalLevel: 5,
    hasTeamBonding: true,
    consecutiveTitles: 4,
    tier: 1,
    randRoll: 0.3,
  });
  // Even with Lvl 5 Medical and Team Bonding, a 98 OVR 4x champion faces serious gravity
  assert.ok(peakDynasty.extraEliteDecay >= 3);
  assert.ok(peakDynasty.minimumNaturalDecay >= 2);
  assert.ok(peakDynasty.minimumRetirementPenalty >= 2);
  assert.ok(peakDynasty.narrativeTag && peakDynasty.narrativeTag.includes('Dynasty Tax'));

  // Without Medical Lvl 5 and without team bonding, decay is even steeper
  const neglectedPeak = computeEliteDynastyDecay({
    currentOvr: 96,
    medicalLevel: 2,
    hasTeamBonding: false,
    consecutiveTitles: 2,
    tier: 1,
    randRoll: 0.2,
  });
  assert.ok(neglectedPeak.extraEliteDecay >= 4);
});

test('computeAiArmsRaceTargetCap scales rival OVR ceiling up to 96 against dominant user dynasties', () => {
  assert.equal(computeAiArmsRaceTargetCap(85, 0), 93);
  assert.equal(computeAiArmsRaceTargetCap(91, 2), 95);
  assert.equal(computeAiArmsRaceTargetCap(95, 3), 96);
});

test('computeTransferOvrGain preserves early/mid-game transfers while compressing 90+ superclub spam', () => {
  // Below 88 OVR: full impact
  assert.equal(computeTransferOvrGain(2, 75, 'reg').effectiveGain, 2);
  assert.equal(computeTransferOvrGain(3, 84, 'key').effectiveGain, 3);
  assert.equal(computeTransferOvrGain(3, 84, 'superstar').effectiveGain, 3);

  // 92..95 OVR superclub: regular/loan signings add depth only (+0), key adds +1/+2, superstar adds +2
  assert.equal(computeTransferOvrGain(2, 93, 'reg').effectiveGain, 0);
  assert.equal(computeTransferOvrGain(2, 93, 'loan').effectiveGain, 0);
  assert.equal(computeTransferOvrGain(3, 93, 'key').effectiveGain, 1);
  assert.equal(computeTransferOvrGain(4, 93, 'key').effectiveGain, 2);
  assert.equal(computeTransferOvrGain(3, 93, 'superstar').effectiveGain, 2);

  // 96..98 OVR historic dynasty: only superstar or rare +4 key moves the needle (+1)
  assert.equal(computeTransferOvrGain(2, 97, 'reg').effectiveGain, 0);
  assert.equal(computeTransferOvrGain(3, 97, 'key').effectiveGain, 0);
  assert.equal(computeTransferOvrGain(4, 97, 'key').effectiveGain, 1);
  assert.equal(computeTransferOvrGain(3, 97, 'superstar').effectiveGain, 1);

  // Flops and sales always apply full negative delta
  assert.equal(computeTransferOvrGain(-1, 95, 'reg').effectiveGain, -1);
  assert.equal(computeTransferOvrGain(-3, 95, 'sell').effectiveGain, -3);
});

test('computeLateGameTransferPriceMultiplier imposes progressive Superclub Tax at 88+ OVR and multi-title streaks', () => {
  assert.equal(computeLateGameTransferPriceMultiplier(82, 0, 1), 1.0);
  assert.ok(computeLateGameTransferPriceMultiplier(90, 0, 1) > 1.2);
  assert.ok(computeLateGameTransferPriceMultiplier(94, 0, 1) > 1.7);
  assert.ok(
    computeLateGameTransferPriceMultiplier(96, 4, 1) >
      computeLateGameTransferPriceMultiplier(96, 0, 1) * 1.25
  );
});

