import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getJanuaryTournamentInfo,
  computeInternationalWindowContext,
  resolveNationalTeamCampaign,
  generateEuroFirstLegContext,
  resolveTwoLeggedAggregate,
  computeFinal4SundayFatigue,
  resolveDerbyInfo,
  findAlumniReunion,
  getEligibleHomecomingAlumni,
  computePreAgreedSigningOffer,
  getClubPlaystyle,
  evaluateTacticalMatchup,
  HANDBALL_PLAYSTYLES,
  KeyMatchDirectiveId,
} from './handballWorldEngine';
import type { Club, YouthDepartureRecord } from '../types';

const makeClub = (overrides: Partial<Club> = {}): Club => ({
  id: 101,
  name: 'THW Kiel',
  tier: 1,
  baseOvr: 88,
  squadSize: 18,
  morale: 80,
  country: 'GER',
  stadium: 10285,
  fanBase: 45000,
  color: '#000000',
  academyLevel: 3,
  medicalLevel: 3,
  ...overrides,
});

test('January handball calendar alternates IHF World Cup (odd years) and EHF EURO (even years, Olympic flag on %4===0)', () => {
  const wc2027 = getJanuaryTournamentInfo(2027);
  assert.equal(wc2027.kind, 'world_championship');
  assert.match(wc2027.name, /IHF World/i);
  assert.equal(wc2027.isOlympicYear, false);

  const euro2026 = getJanuaryTournamentInfo(2026);
  assert.equal(euro2026.kind, 'ehf_euro');
  assert.match(euro2026.name, /EHF EURO/i);
  assert.equal(euro2026.isOlympicYear, false);

  const euro2028 = getJanuaryTournamentInfo(2028);
  assert.equal(euro2028.kind, 'ehf_euro');
  assert.equal(euro2028.isOlympicYear, true);
  assert.match(euro2028.subtitle, /Olympic/i);
});

test('International window gives February Hangover choices to elite clubs and Winter Camp choices to lower-tier clubs', () => {
  const eliteCtx = computeInternationalWindowContext({
    year: 2027,
    club: makeClub({ baseOvr: 89, tier: 1, medicalLevel: 4 }),
    reputation: 86,
    trophiesCount: 3,
  });
  assert.equal(eliteCtx.mode, 'hangover');
  assert.ok(eliteCtx.callUpCount >= 5);
  assert.equal(eliteCtx.choices.length, 3);
  assert.equal(eliteCtx.choices[0].id, 'controlled_recovery');
  assert.equal(eliteCtx.nationalTeamInvite.eligible, true);

  const lowerCtx = computeInternationalWindowContext({
    year: 2027,
    club: makeClub({ name: 'HSV Solingen', baseOvr: 64, tier: 3, medicalLevel: 1 }),
    reputation: 38,
    trophiesCount: 0,
  });
  assert.equal(lowerCtx.mode, 'winter_camp');
  assert.equal(lowerCtx.callUpCount, 0);
  assert.equal(lowerCtx.choices[0].id, 'ambush_tired_giants');
  assert.equal(lowerCtx.nationalTeamInvite.eligible, false);
});

test('National Team Guest Coach campaign resolves deterministically with medal/reputation rewards', () => {
  const result = resolveNationalTeamCampaign({
    year: 2027,
    country: 'GER',
    approach: 'fortress_defense',
    reputation: 92,
    clubOvr: 90,
    hasTacticalMastermind: true,
  });
  assert.equal(result.year, 2027);
  assert.equal(result.country, 'Germany');
  assert.ok(['Gold', 'Silver', 'Bronze', 'QF', 'Group'].includes(result.finish));
  if (result.medal) {
    assert.ok(result.repDelta >= 4);
    assert.ok(result.fanDelta >= 1200);
  }
});

test('Two-legged European QF generates balanced 1st leg and resolves aggregate correctly', () => {
  const tie = generateEuroFirstLegContext({
    playerOvr: 86,
    opponentOvr: 85,
    isSecondLegHome: true,
    year: 2027,
    clubId: 101,
    opponentName: 'Telekom Veszprém',
  });
  assert.equal(tie.firstLegVenue, 'Away');
  assert.equal(tie.secondLegVenue, 'Home');
  assert.ok(tie.firstLegPlayerGoals >= 22 && tie.firstLegPlayerGoals <= 36);
  assert.ok(Math.abs(tie.firstLegMargin) <= 5);

  const aggWin = resolveTwoLeggedAggregate({
    firstLegPlayerGoals: 28,
    firstLegOpponentGoals: 30,
    secondLegPlayerGoals: 31,
    secondLegOpponentGoals: 27,
  });
  assert.equal(aggWin.playerAggregate, 59);
  assert.equal(aggWin.opponentAggregate, 57);
  assert.equal(aggWin.winner, 'player');

  const aggTie = resolveTwoLeggedAggregate({
    firstLegPlayerGoals: 29,
    firstLegOpponentGoals: 27,
    secondLegPlayerGoals: 26,
    secondLegOpponentGoals: 28,
  });
  assert.equal(aggTie.winner, 'tied');
});

test('Final4 Sunday fatigue penalizes exhausting Saturday SFs and scales recovery with Medical Center level', () => {
  const lowMed = computeFinal4SundayFatigue({
    sfArchetype: 'last_second_thriller',
    sfMargin: 1,
    medicalLevel: 1,
    competition: 'CL',
  });
  const highMed = computeFinal4SundayFatigue({
    sfArchetype: 'last_second_thriller',
    sfMargin: 1,
    medicalLevel: 5,
    competition: 'CL',
  });
  assert.equal(lowMed.rawOvrPenalty, -3.0);
  assert.equal(lowMed.netOvrPenalty, -3.0);
  assert.ok(highMed.netOvrPenalty > lowMed.netOvrPenalty);
  assert.equal(highMed.venueName, 'LANXESS Arena, Cologne');

  const easyEl = computeFinal4SundayFatigue({
    sfArchetype: 'dominant_victory',
    sfMargin: 6,
    medicalLevel: 3,
    competition: 'EL',
  });
  assert.equal(easyEl.netOvrPenalty, 0);
  assert.equal(easyEl.venueName, 'Barclays Arena, Hamburg');
});

test('Curated regional derbies and dynamic club rivals are recognized', () => {
  const nordderby = resolveDerbyInfo({
    clubName: 'THW Kiel',
    opponentName: 'SG Flensburg-Handewitt',
  });
  assert.ok(nordderby);
  assert.equal(nordderby.derbyName, 'Nordderby');
  assert.equal(nordderby.heatLevel, 'iconic');

  const holyWar = resolveDerbyInfo({
    clubName: 'Industria Kielce',
    opponentName: 'Orlen Wisła Płock',
  });
  assert.ok(holyWar);
  assert.match(holyWar.derbyName, /Święta Wojna/);

  const dynamicRival = resolveDerbyInfo({
    clubName: 'VfL Gummersbach',
    opponentName: 'TBV Lemgo',
    rivalClubName: 'TBV Lemgo',
  });
  assert.ok(dynamicRival);
  assert.equal(dynamicRival.heatLevel, 'high');
});

test('Youth Alumni reunions, Homecoming offers, and Pre-Agreed transfers calculate cleanly', () => {
  const log: YouthDepartureRecord[] = [
    {
      id: 'dep-1',
      prospectName: 'Lukas Weber',
      position: 'LB',
      boost: 3,
      season: 2025,
      reason: 'poached',
      destinationClub: 'SC Magdeburg',
      feeReceived: 120000,
    },
  ];
  const reunion = findAlumniReunion(log, 'SC Magdeburg');
  assert.ok(reunion);
  assert.match(reunion.headline, /Lukas Weber/);

  const offers = getEligibleHomecomingAlumni({
    departureLog: log,
    currentYear: 2027,
    claimedIds: [],
    baseKeyCost: 400000,
  });
  assert.equal(offers.length, 1);
  assert.equal(offers[0].cost, 300000);
  assert.equal(offers[0].ovrGain, 3);

  const preAgreed = computePreAgreedSigningOffer({
    baseKeyCost: 500000,
    clubOvr: 82,
    clubId: 101,
    currentYear: 2026,
  });
  assert.equal(preAgreed.arrivalYear, 2027);
  assert.equal(preAgreed.discountedCost, 390000);
  assert.equal(preAgreed.discountPct, 22);
});

test('Every KeyMatch directive counters at least one opponent playstyle and awards counter bonuses', () => {
  const styles = Object.values(HANDBALL_PLAYSTYLES);
  const covered = new Set<KeyMatchDirectiveId>();
  for (const style of styles) {
    covered.add(style.bestCounter);
    const counterEval = evaluateTacticalMatchup(style.bestCounter, style, false);
    const mastermindEval = evaluateTacticalMatchup(style.bestCounter, style, true);
    const mismatchEval = evaluateTacticalMatchup(style.weakAgainstDirective, style, false);
    assert.equal(counterEval.verdict, 'counter');
    assert.ok(counterEval.winProbBonus > 0);
    assert.ok(mastermindEval.winProbBonus > counterEval.winProbBonus);
    assert.equal(mismatchEval.verdict, 'mismatch');
    assert.ok(mismatchEval.winProbBonus < 0);
  }
  assert.equal(covered.size, 4);

  const barcaStyle = getClubPlaystyle('Barça', 'ESP');
  assert.equal(barcaStyle.id, 'fastbreak_wingers');
  const kielStyle = getClubPlaystyle('THW Kiel', 'GER');
  assert.equal(kielStyle.id, 'backcourt_bombers');
});
