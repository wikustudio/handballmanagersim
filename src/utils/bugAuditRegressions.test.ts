import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateProbabilisticSeason } from '../engine/engine';
import { calculateKeyMatchWinProb } from '../engine/matchOdds';
import { generateBoardRoadmap, evaluateRoadmapProgress } from './roadmapManager';
import { useGameStore } from '../store/useGameStore';
import { ALL_CLUBS } from '../data/clubsData';
import { getPinnacleArenaCapacity, calculateClubFinancials, isReserveClub } from '../data/gameConstants';
import { buildCourtsideAnalytics, resolveMidSeasonStanding } from './courtsideStats';
import type { Club } from '../types';

function makeClub(overrides: Partial<Club> = {}): Club {
  return {
    id: 9991,
    name: 'SC Testenburg',
    country: 'GER',
    tier: 1,
    baseOvr: 82,
    rep: 75,
    budget: 2500000,
    currentBudget: 2500000,
    stadium: 10000,
    fanBase: 12000,
    morale: 80,
    squadSize: 18,
    academyLevel: 3,
    medicalLevel: 3,
    ...overrides,
  } as Club;
}

test('Tier-1 clubs and Tier-2 reserve clubs never trigger promotion_playoff Decision Day', () => {
  const tier1Club = makeClub({ name: 'THW Test', tier: 1, baseOvr: 80 });
  const tier2Reserve = makeClub({ name: 'THW Kiel II', tier: 2, baseOvr: 76 });

  for (let i = 0; i < 120; i++) {
    const res1 = calculateProbabilisticSeason(tier1Club, 76, 1, 'Balanced', 18, 80, true);
    assert.notEqual(
      res1.decisionDay?.type,
      'promotion_playoff',
      'Tier-1 club must never receive promotion_playoff Decision Day'
    );

    const res2 = calculateProbabilisticSeason(tier2Reserve, 72, 2, 'Balanced', 18, 80, true);
    assert.notEqual(
      res2.decisionDay?.type,
      'promotion_playoff',
      'Tier-2 reserve club barred from Tier 1 must never receive promotion_playoff Decision Day'
    );
  }
});

test('Giant roadmap never generates an already-completed day-1 goal when stadium is 15,000 or fully maxed', () => {
  const german15kGiant = makeClub({
    country: 'GER',
    tier: 1,
    baseOvr: 88,
    rep: 92,
    stadium: 15000,
    academyLevel: 5,
    medicalLevel: 5,
  });

  const roadmap15k = generateBoardRoadmap(german15kGiant, 2026);
  const arenaGoal = roadmap15k.goals.find((g) => g.targetType === 'arena_expansion');
  assert.ok(arenaGoal, '15k German giant below 20k cap should receive arena_expansion goal');
  assert.equal(arenaGoal.targetValue, 17000);
  assert.equal(arenaGoal.completed, false, 'Arena goal must not start already completed');

  const maxGerCap = getPinnacleArenaCapacity('GER');
  const fullyMaxedGiant = makeClub({
    country: 'GER',
    tier: 1,
    baseOvr: 90,
    rep: 95,
    stadium: maxGerCap,
    academyLevel: 5,
    medicalLevel: 5,
  });

  const maxedRoadmap = generateBoardRoadmap(fullyMaxedGiant, 2026);
  for (const goal of maxedRoadmap.goals) {
    assert.equal(
      goal.completed,
      false,
      `Goal "${goal.titleEn}" must not start already completed on day 1`
    );
  }
  const cupGoal = maxedRoadmap.goals.find((g) => g.targetType === 'domestic_cup_glory');
  assert.ok(cupGoal, 'Fully maxed giant should receive domestic_cup_glory fallback goal');

  // Evaluating a season without winning National Cup must not complete the cup goal
  const evalNoCup = evaluateRoadmapProgress(
    maxedRoadmap,
    fullyMaxedGiant,
    2026,
    { pos: 2, pts: 54 },
    [{ year: 2026, clubName: fullyMaxedGiant.name, tier: 1, pos: 2, trophiesThisYear: {} }],
    {}
  );
  const cupGoalAfterMiss = evalNoCup.updatedRoadmap.goals.find((g) => g.targetType === 'domestic_cup_glory');
  assert.equal(cupGoalAfterMiss?.completed, false);

  // Evaluating a season with a National Cup win completes it and awards MP/cash
  const evalWithCup = evaluateRoadmapProgress(
    evalNoCup.updatedRoadmap,
    fullyMaxedGiant,
    2027,
    { pos: 1, pts: 60 },
    [
      { year: 2026, clubName: fullyMaxedGiant.name, tier: 1, pos: 2, trophiesThisYear: {} },
      { year: 2027, clubName: fullyMaxedGiant.name, tier: 1, pos: 1, trophiesThisYear: { dfb: 1 } },
    ],
    { dfb: 1 }
  );
  const cupGoalAfterWin = evalWithCup.updatedRoadmap.goals.find((g) => g.targetType === 'domestic_cup_glory');
  assert.equal(cupGoalAfterWin?.completed, true);
  assert.ok(evalWithCup.earnedMp >= 3, 'Completing domestic_cup_glory must grant MP');
});

test('Store actions keep club.currentBudget synchronized with state.budget', () => {
  const realClub = ALL_CLUBS.find((c) => c.tier === 1 && c.country === 'GER') || ALL_CLUBS[0];
  useGameStore.getState().initGame(realClub.id, 'Audit Coach', 2026, 'Balanced', 'pro');

  useGameStore.getState().updateState({ budget: 5000000, skillPoints: 10 });
  assert.equal(useGameStore.getState().club.currentBudget, 5000000);

  useGameStore.getState().teamBonding(25000);
  assert.equal(useGameStore.getState().budget, 4975000);
  assert.equal(useGameStore.getState().club.currentBudget, 4975000);

  useGameStore.getState().pitchSponsor(0);
  assert.equal(useGameStore.getState().club.currentBudget, useGameStore.getState().budget);

  useGameStore.getState().upgradeFacility('academy', 200000);
  assert.equal(useGameStore.getState().club.currentBudget, useGameStore.getState().budget);

  useGameStore.getState().setHeadCoachArchetype('Tactician');
  useGameStore.getState().setHeadCoachArchetype('Motivator'); // triggers buyout fee
  assert.equal(useGameStore.getState().club.currentBudget, useGameStore.getState().budget);

  useGameStore.getState().setDirectorArchetype('Financial Mogul');
  useGameStore.getState().updateState({ year: 2027 });
  useGameStore.getState().setDirectorArchetype('Brand Ambassador'); // triggers buyout fee
  assert.equal(useGameStore.getState().club.currentBudget, useGameStore.getState().budget);
});

test('structureArenaFinancing uses 3.8% APR for 15y and 4.5% APR for 25y and caps notification seats', () => {
  const realClub = ALL_CLUBS.find((c) => c.tier === 1 && c.country === 'GER') || ALL_CLUBS[0];
  useGameStore.getState().initGame(realClub.id, 'Arena Coach', 2026, 'Balanced', 'pro');
  useGameStore.getState().updateState({
    budget: 15000000,
    stadiumExpandedThisSeason: 0,
    infraActionsThisSeason: 0,
    facilitiesUpgradedThisSeason: 0,
    activeLoan: null,
  });

  const maxGerCap = getPinnacleArenaCapacity('GER');
  useGameStore.getState().structureArenaFinancing(
    1000000,
    4000000,
    15,
    maxGerCap + 5000, // exceeds GER pinnacle cap
    { label: 'Mega Arena', fanBoost: 1000 },
    350000,
    29167,
    5250000
  );
  let st = useGameStore.getState();
  assert.equal(st.activeLoan?.interestRate, 0.038);
  assert.equal(st.club.stadium, maxGerCap);
  assert.ok(
    st.notifications[0]?.message?.includes(`${maxGerCap.toLocaleString()} seats`),
    `Notification should display capped seats (${maxGerCap.toLocaleString()}), got: ${st.notifications[0]?.message}`
  );

  // Reset and test 25-year term
  useGameStore.getState().updateState({
    budget: 15000000,
    stadiumExpandedThisSeason: 0,
    infraActionsThisSeason: 0,
    facilitiesUpgradedThisSeason: 0,
    activeLoan: null,
    club: { ...st.club, stadium: 8000 },
  });
  useGameStore.getState().structureArenaFinancing(
    1000000,
    4000000,
    25,
    14000,
    { label: 'Grand Arena', fanBoost: 500 },
    260000,
    21667,
    6500000
  );
  st = useGameStore.getState();
  assert.equal(st.activeLoan?.interestRate, 0.045);
});

test('repayClubLoanEarly updates monthlyPayment on reduce_installment and reports accurate yearsSaved', () => {
  const realClub = ALL_CLUBS.find((c) => c.tier === 1 && c.country === 'GER') || ALL_CLUBS[0];
  useGameStore.getState().initGame(realClub.id, 'Finance Coach', 2026, 'Balanced', 'pro');
  useGameStore.getState().updateState({
    budget: 5000000,
    activeLoan: {
      id: 'loan_test_1',
      principal: 1000000,
      remainingBalance: 1200000,
      termYears: 10,
      yearsRemaining: 10,
      interestRate: 0.045,
      annualPayment: 120000,
      monthlyPayment: 10000,
      totalRepayment: 1200000,
      takenInYear: 2026,
    } as any,
  });

  // Small partial payment in shorten_term mode (does not reduce term by a full year)
  const smallRes = useGameStore.getState().repayClubLoanEarly(20000, 'shorten_term');
  assert.equal(smallRes.success, true);
  assert.ok(
    !smallRes.message.includes('shaved off'),
    `Should not claim years shaved off when term stayed 10 years, got: ${smallRes.message}`
  );
  assert.equal(useGameStore.getState().club.currentBudget, useGameStore.getState().budget);

  // Reduce installment mode must keep monthlyPayment synced with annualPayment
  const redRes = useGameStore.getState().repayClubLoanEarly(300000, 'reduce_installment');
  assert.equal(redRes.success, true);
  const loanAfter = useGameStore.getState().activeLoan!;
  assert.equal(loanAfter.monthlyPayment, Math.round(loanAfter.annualPayment / 12));
  assert.equal(useGameStore.getState().club.currentBudget, useGameStore.getState().budget);
});

test('expandArena reports actual seats added and setClubVision error references MP', () => {
  const realClub = ALL_CLUBS.find((c) => c.tier === 1 && c.country === 'GER') || ALL_CLUBS[0];
  useGameStore.getState().initGame(realClub.id, 'Builder Coach', 2026, 'Balanced', 'pro');
  useGameStore.getState().updateState({
    budget: 10000000,
    skillPoints: 0,
    stadiumExpandedThisSeason: 0,
    infraActionsThisSeason: 0,
    facilitiesUpgradedThisSeason: 0,
    club: { ...useGameStore.getState().club, stadium: 6000 },
    notifications: [],
  });

  useGameStore.getState().expandArena(2000000, 500, 10000, true);
  const arenaNotif = useGameStore.getState().notifications.at(-1);
  assert.ok(
    arenaNotif?.message?.includes('10,000 seats') && arenaNotif?.message?.includes('+4,000 capacity'),
    `New build notification should report 10,000 seats and +4,000 capacity, got: ${arenaNotif?.message}`
  );

  useGameStore.getState().setClubVision('Youth Factory');
  const visionNotif = useGameStore.getState().notifications.at(-1);
  assert.ok(
    visionNotif?.message?.includes('Requires 2 MP'),
    `Club vision error should reference MP, got: ${visionNotif?.message}`
  );
});

test('Supercup win odds incorporate tactic, head coach, manager skills, and morale', () => {
  const baseline = calculateKeyMatchWinProb({
    matchType: 'domestic_supercup',
    playerOvr: 80,
    opponentOvr: 84,
    tactic: 'Balanced',
    headCoachArchetype: 'Standard',
    managerSkills: [],
    morale: 75,
    isHome: false,
  });

  const boosted = calculateKeyMatchWinProb({
    matchType: 'domestic_supercup',
    playerOvr: 80,
    opponentOvr: 84,
    tactic: 'Offensive 3-2-1',
    headCoachArchetype: 'Tactician',
    managerSkills: ['tactical_mastermind'],
    morale: 95,
    isHome: false,
  });

  assert.ok(
    boosted.baseWinProb > baseline.baseWinProb + 5,
    `Expected tactic/coach/skills/morale to raise Supercup win odds significantly (baseline=${baseline.baseWinProb}, boosted=${boosted.baseWinProb})`
  );
});

test('IPO shareholderDividend enforces 10% baseline floor when stock trades above IPO and caps at 60% when crashing', () => {
  const baseClub = makeClub({
    country: 'GER',
    tier: 1,
    baseOvr: 84,
    stadium: 12000,
    fanBase: 14000,
    isPublic: true,
    ipoPrice: 10.0,
    stockPrice: 10.0,
  });

  const atPar = calculateClubFinancials({
    club: baseClub,
    budget: 2000000,
    sponsorIncome: 1500000,
  });
  const surged = calculateClubFinancials({
    club: { ...baseClub, stockPrice: 25.0 },
    budget: 2000000,
    sponsorIncome: 1500000,
  });
  const crashed = calculateClubFinancials({
    club: { ...baseClub, stockPrice: 1.0 },
    budget: 2000000,
    sponsorIncome: 1500000,
  });

  assert.ok(atPar.shareholderDividend > 0, 'Profitable public club at par must pay baseline 10% dividend');
  assert.equal(
    surged.shareholderDividend,
    atPar.shareholderDividend,
    'Stock trading above IPO must keep the promised 10% baseline dividend (never drop below 10%)'
  );
  assert.ok(
    crashed.shareholderDividend > atPar.shareholderDividend * 4,
    'Crashing stock below IPO must trigger elevated penalty dividend up to 60% cap'
  );
});

test('resolveMidSeasonStanding matches buildCourtsideAnalytics mid-season rank from actual 1st-half outcomes', () => {
  const realClub = ALL_CLUBS.find((c) => c.tier === 1 && c.country === 'GER') || ALL_CLUBS[0];
  useGameStore.getState().initGame(realClub.id, 'MidSeason Coach', 2026, 'Balanced', 'pro');
  const st = useGameStore.getState();

  // Simulate an unbeaten 17-match 1st half (all W) even for a mid-OVR team
  const unbeatenState = {
    ...st,
    club: { ...st.club, baseOvr: 72 },
    pendingSeasonState: {
      gf: 1080,
      ga: 880,
      _meta: {
        firstHalfOutcomes: Array(17).fill('W') as ('W' | 'D' | 'L')[],
        initialRawGf: 1080,
        initialRawGa: 880,
      },
    },
  } as any;

  const midStanding = resolveMidSeasonStanding(unbeatenState, ALL_CLUBS);
  const courtside = buildCourtsideAnalytics(unbeatenState, ALL_CLUBS, 2026, false);

  assert.ok(midStanding && midStanding.fromSimulation, 'resolveMidSeasonStanding must use actual 1st-half simulation outcomes');
  assert.equal(midStanding.pos, 1, 'An unbeaten 17-0-0 1st half must rank #1 in Winter Break');
  assert.equal(
    midStanding.pos,
    courtside.rankPos,
    'WinterBreakModal mid-season rank must match Courtside Standings rank 1:1'
  );
});

test('Non-EUR clubs receive local currency formatting in loan and naming rights store messages', () => {
  const danishClub = ALL_CLUBS.find((c) => c.country === 'DEN' && c.tier === 1);
  assert.ok(danishClub, 'Expected a Danish Tier-1 club in ALL_CLUBS');

  useGameStore.getState().initGame(danishClub.id, 'Nordic Coach', 2026, 'Balanced', 'pro');
  useGameStore.getState().updateState({ budget: 500000, activeLoan: null, namingRightsDeal: null });

  const loanRes = useGameStore.getState().takeClubLoan(15);
  assert.equal(loanRes.success, true);
  assert.ok(
    loanRes.message.includes('kr') && !loanRes.message.includes('€'),
    `Danish loan message should use kr instead of €, got: ${loanRes.message}`
  );

  const namingRes = useGameStore.getState().signNamingRights({
    brandName: 'Nordic Bank',
    brandLogo: '',
    arenaName: 'Nordic Bank Arena',
    suffix: 'Arena',
    annualPayout: 250000,
    contractYears: 3,
  });
  assert.equal(namingRes.success, true);
  assert.ok(
    namingRes.message.includes('kr') && !namingRes.message.includes('€'),
    `Danish naming rights message should use kr instead of €, got: ${namingRes.message}`
  );
});

test('isReserveClub detects both II/B suffixes and Youngsters reserve squads', () => {
  assert.equal(isReserveClub('THW Kiel II'), true);
  assert.equal(isReserveClub('SC Magdeburg Youngsters'), true);
  assert.equal(isReserveClub('SC Magdeburg'), false);
});
