import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateClubFinancials,
  formatSharePrice,
  getBrandCampaignCost,
  getHomeMatchCount,
  getCountryMult,
} from '../data/gameConstants';
import {
  calculateEarlyPayoffQuote,
  calculateConsolidatedArenaLoan,
  createClubLoan,
} from '../utils/loanManager';
import { buildOfficeArchitectureModel } from '../utils/officeArchitecture';
import {
  evaluateFanPhilosophySynergy,
  evaluateClubAtmosphereOvr,
} from '../utils/clubAtmosphereOvr';
import { calculateProbabilisticSeason } from '../engine/engine';
import { calculateKeyMatchWinProb } from '../engine/matchOdds';
import { ALL_CLUBS } from '../data/clubsData';
import { useGameStore } from '../store/useGameStore';

// ============================================================================
// 1. FINANCIAL AUDIT FIXES (PURE LOGIC)
// ============================================================================

test('formatSharePrice converts EUR-denominated share prices to local currencies', () => {
  assert.equal(formatSharePrice(10, 'GER'), '€10.00');
  const den = formatSharePrice(10, 'DEN');
  assert.ok(den.includes('kr') && !den.includes('€'), `Expected DKK kr formatting, got ${den}`);
  // 10 EUR * 7.5 DKK/EUR = kr. 75.00
  assert.ok(den.includes('75.00'), `Expected kr. 75.00 for €10, got ${den}`);

  const pol = formatSharePrice(10, 'POL');
  assert.ok(pol.includes('zł') && !pol.includes('€'), `Expected PLN zł formatting, got ${pol}`);

  const hun = formatSharePrice(10, 'HUN');
  assert.ok(hun.includes('Ft') && !hun.includes('€'), `Expected HUF Ft formatting, got ${hun}`);
});

test('IPO trueValuation in buildOfficeArchitectureModel does not double-scale cashValuation', () => {
  const country = 'POL';
  const cMult = getCountryMult(country);
  assert.ok(cMult < 1, 'Expected POL country multiplier < 1');

  const budget = 4_000_000;
  const fanBase = 10_000;
  const baseOvr = 80;
  const model = buildOfficeArchitectureModel({
    country,
    tier: 1,
    budget,
    fanBase,
    baseOvr,
  });

  const expectedValuation = Math.round(budget + (fanBase * 60 + baseOvr * 150_000) * cMult);
  assert.equal(
    model.trueValuation,
    expectedValuation,
    'Cash treasury must not be multiplied by cMult a second time'
  );
});

test('Day-1 calculateClubFinancials uses baseline sponsor count without duplicate Arena Naming driver', () => {
  const club = ALL_CLUBS.find((c) => c.name.includes('Magdeburg')) || ALL_CLUBS[0];
  const baseState: any = {
    club: { ...club, stadium: 12000, customArenaName: 'GETEC Arena' },
    year: 2026,
    budget: 2_000_000,
    euroStatus: 'CL',
    managerSkills: [],
    history: [],
    namingRightsDeal: { sponsorName: 'GETEC', annualPayout: 250_000, yearsRemaining: 3 },
  };

  const fin = calculateClubFinancials(baseState);
  const finDiffYear = calculateClubFinancials({ ...baseState, year: 2029 });
  assert.equal(
    fin.sponsorInc,
    finDiffYear.sponsorInc,
    'Day-1 sponsor income (completedClubSeasons === 0) must be deterministic baseline independent of year'
  );
  const namingDrivers = fin.sponsorDrivers.filter((d) =>
    d.labelEn.toLowerCase().includes('naming')
  );
  assert.equal(
    namingDrivers.length,
    1,
    `Expected exactly 1 Arena Naming driver, got ${namingDrivers.length}`
  );
  assert.ok(fin.sponsorInc > 0, 'Day-1 sponsor income must be positive');
});

test('calculateEarlyPayoffQuote scales rebate proportionally with unearned interest and prevents full-vs-partial arbitrage', () => {
  const shortLoan = { remainingBalance: 1_000_000, yearsRemaining: 1, interestRate: 0.035 };
  const longLoan = { remainingBalance: 1_000_000, yearsRemaining: 15, interestRate: 0.045 };

  const shortQuote = calculateEarlyPayoffQuote(shortLoan);
  const longQuote = calculateEarlyPayoffQuote(longLoan);

  assert.ok(
    longQuote.rebateRate > shortQuote.rebateRate,
    `15-year loan rebate (${longQuote.rebateRate}) must exceed 1-year loan rebate (${shortQuote.rebateRate})`
  );
  assert.ok(longQuote.rebateRate <= 0.08, 'Rebate rate must be capped at 8%');
  assert.ok(shortQuote.rebateRate < 0.03, '1-year loan should have a small proportional rebate');

  // Verify full vs partial parity (two 50% payments clear ~same total debt as one 100% payment)
  const halfCash = Math.round(longQuote.fullPayoffCost / 2);
  const partial1 = longQuote.calcDebtCleared(halfCash);
  const partial2 = longQuote.calcDebtCleared(longQuote.fullPayoffCost - halfCash);
  const combinedCleared = partial1.effectiveDebtCleared + partial2.effectiveDebtCleared;
  assert.ok(
    Math.abs(combinedCleared - longLoan.remainingBalance) <= 5,
    `Partial payments (${combinedCleared}) must match full payoff debt cleared (${longLoan.remainingBalance})`
  );
});

test('calculateConsolidatedArenaLoan charges fair refinancing fee when extending existing loan term', () => {
  const existing = createClubLoan(2_000_000, 10, 2026);
  existing.yearsRemaining = 5;
  existing.remainingBalance = 1_200_000;

  const consolidated = calculateConsolidatedArenaLoan(existing, 5_000_000, 8_375_000, 15, 0.045);
  assert.ok(consolidated.refinanceFee > 0, 'Extending an existing 5y loan to 15y must incur a refinance fee');
  assert.equal(
    consolidated.combinedTotalRepayment,
    8_375_000 + 1_200_000 + consolidated.refinanceFee
  );

  // If new term does not extend remaining years, refinanceFee is 0
  const sameOrShorter = calculateConsolidatedArenaLoan(
    { ...existing, yearsRemaining: 15 },
    5_000_000,
    8_375_000,
    15,
    0.045
  );
  assert.equal(sameOrShorter.refinanceFee, 0);
});

test('getBrandCampaignCost scales meaningfully across tiers and countries', () => {
  const gerT1 = getBrandCampaignCost(3, 1, 'GER');
  const gerT5 = getBrandCampaignCost(3, 5, 'GER');
  const polT1 = getBrandCampaignCost(3, 1, 'POL');

  assert.ok(gerT1 > gerT5 * 3, `Tier 1 mega campaign (${gerT1}) must cost much more than Tier 5 (${gerT5})`);
  assert.ok(gerT1 > polT1, `GER Tier 1 campaign (${gerT1}) must exceed POL Tier 1 (${polT1})`);
  assert.ok(gerT5 >= 5000, `Lower tier campaign (${gerT5}) must stay above sensible floor`);
});

test('getHomeMatchCount dynamically reflects league size', () => {
  const gerT1 = getHomeMatchCount(1, 'GER');
  const espT1 = getHomeMatchCount(1, 'ESP');
  const denT1 = getHomeMatchCount(1, 'DEN');
  assert.equal(gerT1, 17, '18-team HBL should have 17 home matches');
  assert.equal(espT1, 15, '16-team ASOBAL should have 15 home matches');
  assert.ok(denT1 >= 10 && denT1 <= 20, `Expected reasonable DEN home matches, got ${denT1}`);
});

test('Financial Prudence +15% net profit bonus is reflected in calculateClubFinancials', () => {
  const club = ALL_CLUBS.find((c) => c.tier === 1 && c.country === 'GER') || ALL_CLUBS[0];
  const baseState: any = {
    club: { ...club },
    year: 2028,
    budget: 2_000_000,
    euroStatus: 'CL',
    managerSkills: [],
    history: [{ year: 2026, pos: 1, tier: 1, clubName: club.name }],
    activeSponsors: [],
    activeLoan: null,
    seasonsInDebt: 0,
  };

  const standard = calculateClubFinancials({ ...baseState, clubVision: 'Domestic Dominance' });
  const prudent = calculateClubFinancials({ ...baseState, clubVision: 'Financial Prudence' });

  assert.equal(standard.prudenceBonus, 0);
  if (standard.net > 0) {
    assert.ok(
      prudent.prudenceBonus > 0,
      `Expected positive prudenceBonus when baseNet (${standard.net}) > 0`
    );
    assert.equal(
      prudent.net,
      standard.net + prudent.prudenceBonus,
      'Prudent net profit must include the 15% Financial Prudence bonus'
    );
  }
});

test('treasuryReserveYield uses actual cash while treasuryLuxuryTax accounts for otherCapexSpend', () => {
  const club = ALL_CLUBS.find((c) => c.tier === 1 && c.country === 'GER') || ALL_CLUBS[0];
  const fin = calculateClubFinancials({
    club: { ...club },
    year: 2028,
    budget: 2_000_000,
    otherCapexSpend: 23_000_000,
    transferNetSpend: 0,
    euroStatus: null,
    managerSkills: [],
    history: [{ year: 2027, pos: 3, tier: 1, clubName: club.name }],
  } as any);

  assert.equal(fin.treasuryReserveYield, 0, 'Reserve yield must be computed on actual remaining cash, not pre-spend cash');
  assert.ok(fin.treasuryLuxuryTax > 0, 'Luxury tax anti-exploit must account for otherCapexSpend');
});

// ============================================================================
// 2. FAN STRATEGY × PHILOSOPHY SYNERGY & FAN SENTIMENT OVR SYSTEM
// ============================================================================

test('evaluateFanPhilosophySynergy rewards matching styles and penalizes culture clashes', () => {
  const ultrasFast = evaluateFanPhilosophySynergy('ultras', 'Fast Break');
  assert.equal(ultrasFast.synergyOvr, 1.5);
  assert.equal(ultrasFast.synergyStatus, 'strong');

  const ultrasPress = evaluateFanPhilosophySynergy('ultras', 'Offensive 3-2-1');
  assert.equal(ultrasPress.synergyOvr, 1.5);

  const ultras7v6 = evaluateFanPhilosophySynergy('ultras', '7v6 Empty Net');
  assert.equal(ultras7v6.synergyOvr, -1.0);
  assert.equal(ultras7v6.synergyStatus, 'clash');

  const corpPlaymaker = evaluateFanPhilosophySynergy('corporate', 'Playmaker Focus');
  assert.equal(corpPlaymaker.synergyOvr, 1.5);

  const corp60 = evaluateFanPhilosophySynergy('corporate', 'Aggressive 6-0');
  assert.equal(corp60.synergyOvr, -0.75);
  assert.equal(corp60.synergyStatus, 'clash');

  // Legacy alias normalization
  assert.equal(
    evaluateFanPhilosophySynergy('corporate', 'Total Handball').synergyOvr,
    1.5
  );
  assert.equal(
    evaluateFanPhilosophySynergy('ultras', '7v6 Offense').synergyOvr,
    -1.0
  );
});

test('evaluateClubAtmosphereOvr gives boost for euphoria and penalizes when fans turn on the club', () => {
  const happy = evaluateClubAtmosphereOvr({
    fanStrategy: 'ultras',
    tactic: 'Fast Break',
    club: { name: 'SC Test', tier: 1, baseOvr: 82 },
    history: [{ year: 2026, pos: 1, tier: 1, clubName: 'SC Test', trophiesThisYear: { bl: 1 } } as any],
    morale: 92,
    trophyDrought: 0,
    seasonsInDebt: 0,
    boardTargetPos: 3,
  });

  assert.equal(happy.synergyOvr, 1.5);
  assert.ok(happy.sentimentOvr >= 1.25, `Expected strong positive sentiment, got ${happy.sentimentOvr}`);
  assert.equal(happy.sentimentState, 'euphoric');
  assert.equal(happy.totalOvrDelta, 2.5, 'Combined OVR boost should cap cleanly at +2.5');

  const backlash = evaluateClubAtmosphereOvr({
    fanStrategy: 'ultras',
    tactic: '7v6 Empty Net',
    club: { name: 'SC Test', tier: 1, baseOvr: 82 },
    history: [
      { year: 2026, pos: 10, tier: 1, clubName: 'SC Test' } as any,
      { year: 2027, pos: 12, tier: 1, clubName: 'SC Test', relegated: true } as any,
    ],
    morale: 40,
    trophyDrought: 5,
    seasonsInDebt: 2,
    boardTargetPos: 3,
  });

  assert.equal(backlash.synergyOvr, -1.0);
  assert.equal(backlash.sentimentOvr, -2.5, 'Hostile sentiment should clamp at -2.5');
  assert.equal(backlash.sentimentState, 'hostile');
  assert.equal(backlash.totalOvrDelta, -3.0, 'Combined backlash + clash penalty should clamp at -3.0');
  assert.ok(backlash.reasons.length >= 3, 'Should provide clear diagnostic reasons for fan unrest');
});

test('Ultras amplify supporter backlash more severely than Balanced crowd when results collapse', () => {
  const common = {
    tactic: 'Playmaker Focus',
    club: { name: 'HC Sample', tier: 1, baseOvr: 75 },
    history: [{ year: 2026, pos: 13, tier: 1, clubName: 'HC Sample' } as any],
    morale: 65,
    trophyDrought: 0,
    seasonsInDebt: 0,
    boardTargetPos: 7,
  };

  const balanced = evaluateClubAtmosphereOvr({ ...common, fanStrategy: 'balanced' });
  const ultras = evaluateClubAtmosphereOvr({ ...common, fanStrategy: 'ultras' });

  assert.ok(
    ultras.sentimentOvr < balanced.sentimentOvr,
    `Ultras backlash (${ultras.sentimentOvr}) must be harsher than Balanced (${balanced.sentimentOvr})`
  );
});

test('calculateKeyMatchWinProb and calculateProbabilisticSeason apply atmosphereOvrDelta cleanly', () => {
  const baseMatch = calculateKeyMatchWinProb({
    matchType: 'cup_qf',
    playerOvr: 80,
    opponentOvr: 80,
    isHome: true,
    morale: 75,
    atmosphereOvrDelta: 0,
  });
  const boostedMatch = calculateKeyMatchWinProb({
    matchType: 'cup_qf',
    playerOvr: 80,
    opponentOvr: 80,
    isHome: true,
    morale: 75,
    atmosphereOvrDelta: 2.0,
  });
  const hostileMatch = calculateKeyMatchWinProb({
    matchType: 'cup_qf',
    playerOvr: 80,
    opponentOvr: 80,
    isHome: true,
    morale: 75,
    atmosphereOvrDelta: -2.5,
  });

  assert.equal(boostedMatch.modifiers.fanSynergyAndSentiment, 2.0);
  assert.equal(hostileMatch.modifiers.fanSynergyAndSentiment, -2.5);
  assert.ok(boostedMatch.baseWinProb > baseMatch.baseWinProb, 'Positive fan synergy/sentiment must boost win probability');
  assert.ok(hostileMatch.baseWinProb < baseMatch.baseWinProb, 'Fan backlash must lower win probability');

  // Verify calculateProbabilisticSeason responds across Monte Carlo runs
  const gerTier1 = ALL_CLUBS.filter((c) => c.country === 'GER' && c.tier === 1).slice(0, 18);
  const myClub = { ...gerTier1[8], baseOvr: 78 };
  const sim = (delta: number) => {
    let pts = 0;
    const runs = 60;
    for (let i = 0; i < runs; i++) {
      const stats = calculateProbabilisticSeason(myClub, 78, 1, 'Playmaker Focus', 18, 75, {
        isUserClub: true,
        atmosphereOvrDelta: delta,
      });
      pts += stats.pts;
    }
    return pts / runs;
  };

  const avgBoosted = sim(2.5);
  const avgHostile = sim(-3.0);
  assert.ok(
    avgBoosted > avgHostile + 3,
    `Expected boosted season pts (${avgBoosted.toFixed(1)}) to clearly exceed hostile pts (${avgHostile.toFixed(1)})`
  );
});

// ============================================================================
// 3. STORE ACTIONS (LOAN REPAYMENT, IPO, BANKRUPTCY, DEBT STRIKES)
// ============================================================================

test('Store actions: repayClubLoanEarly, launchIPO, resolveBankruptcy, and Aggressive 6-0 4-strike grace', () => {
  const club = ALL_CLUBS.find((c) => c.country === 'GER' && c.tier === 1)!;
  useGameStore.getState().initGame(club, 'GER');

  // 1) Launch IPO records ipoYear and stockPrice
  useGameStore.setState({ budget: 5_000_000, year: 2027 });
  useGameStore.getState().launchIPO(18.5);
  assert.equal(useGameStore.getState().club?.ipoYear, 2027, 'launchIPO must persist club.ipoYear');
  assert.equal(useGameStore.getState().club?.isPublic, true);

  // 2) Early loan repayment (partial reduce vs full payoff)
  const loan = createClubLoan(2_000_000, 15, 2027);
  useGameStore.setState({ activeLoan: loan, budget: 5_000_000 });
  const quote = calculateEarlyPayoffQuote(loan);
  const partialRes = useGameStore.getState().repayClubLoanEarly(500_000, 'reduce');
  assert.equal(partialRes.success, true);
  const afterPartial = useGameStore.getState().activeLoan!;
  assert.ok(afterPartial.remainingBalance < loan.remainingBalance - 500_000, 'Rebate must clear extra debt beyond cash paid');
  assert.equal(afterPartial.yearsRemaining, loan.yearsRemaining, 'reduce mode keeps yearsRemaining constant');

  // Full payoff
  const fullRes = useGameStore.getState().repayClubLoanEarly();
  assert.equal(fullRes.success, true);
  assert.equal(useGameStore.getState().activeLoan, null, 'Full payoff must clear activeLoan');
  assert.ok(quote.rebateRate > 0);

  // 3) Bankruptcy firesale clears commercial deals and restructures arena mortgage by 50%
  const arenaLoan = { ...createClubLoan(4_000_000, 15, 2027), loanType: 'arena_syndicate' as const };
  useGameStore.setState({
    budget: -2_500_000,
    bankruptcyPending: true,
    seasonsInDebt: 3,
    activeLoan: arenaLoan,
    namingRightsDeal: { sponsorName: 'OldCorp', annualPayout: 300_000, yearsRemaining: 4 } as any,
    kitMakerDeal: { brandName: 'OldKit', annualPayout: 150_000, yearsRemaining: 2, merchBoostPct: 10 } as any,
    seasonSponsorDeals: {
      main: { id: 'sp1', name: 'Partner A', annualValue: 200_000, yearsLeft: 2 } as any,
    } as any,
  });

  useGameStore.getState().resolveBankruptcy('firesale');
  const postBankruptcy = useGameStore.getState();
  assert.equal(postBankruptcy.bankruptcyPending, false);
  assert.equal(postBankruptcy.seasonsInDebt, 0);
  assert.equal(Object.keys(postBankruptcy.seasonSponsorDeals || {}).length, 0, 'Bankruptcy firesale must void active sponsor contracts');
  assert.equal(postBankruptcy.namingRightsDeal, null, 'Bankruptcy firesale must void naming rights deal');
  assert.equal(postBankruptcy.kitMakerDeal, null, 'Bankruptcy firesale must void kit maker deal');
  assert.ok(
    postBankruptcy.activeLoan &&
      postBankruptcy.activeLoan.remainingBalance <= Math.round(arenaLoan.remainingBalance * 0.51),
    'Bankruptcy firesale must restructure arena mortgage down by 50%'
  );

  // 4) Aggressive 6-0 4-strike debt grace vs normal 3-strike limit
  useGameStore.getState().initGame(club, 'GER');
  useGameStore.setState({
    tactic: 'Aggressive 6-0',
    budget: -100_000,
    seasonsInDebt: 2,
    activeSponsors: [],
  });
  const simRes = useGameStore.getState().simulateSeason({
    userFinishPos: 8,
    userWonLeague: false,
    userRelegated: false,
    userPromoted: false,
    leagueTable: [],
  } as any);
  const afterSim = useGameStore.getState();
  if ((simRes?.financials?.closingSeasonBudget ?? 0) < 0) {
    assert.equal(afterSim.seasonsInDebt, 3);
    assert.equal(
      afterSim.bankruptcyPending,
      false,
      'Aggressive 6-0 grants 4-strike debt grace so 3 consecutive seasons in debt must not trigger bankruptcy yet'
    );
  }
});
