import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateKeyMatchWinProb,
  getTacticalDirectiveConfigs,
  calculateClutch7mProbs,
  resolveKeyMatchBaseWinProbPct,
  formatKeyMatchDirectiveWinProbPct,
} from './matchOdds';
import { calculateProbabilisticSeason } from './engine';
import type { Club } from '../types';

function makeClub(overrides: Partial<Club> = {}): Club {
  return {
    id: 'test-club',
    name: 'Test Handball Club',
    country: 'Germany',
    tier: 1,
    baseOvr: 82,
    budget: 2_500_000,
    capacity: 6500,
    arenaName: 'Test Arena',
    primaryColor: '#1e3a8a',
    secondaryColor: '#ffffff',
    fanBase: 40000,
    reputation: 75,
    ...overrides,
  };
}

test('calculateKeyMatchWinProb: Cup Runs, Decision Day, Supercup & World Cup realistic ranges', () => {
  // Even domestic cup QF (same OVR, Standard coach, neutral morale)
  const evenCup = calculateKeyMatchWinProb({
    matchType: 'cup_qf',
    playerOvr: 80,
    opponentOvr: 80,
    headCoachArchetype: 'Standard',
    morale: 75,
  });
  assert.equal(evenCup.baseWinProb, 50);

  // Big underdog in Domestic Cup QF (-12 OVR) stays alive with realistic upset chance (~20%)
  const bigUnderdog = calculateKeyMatchWinProb({
    matchType: 'cup_qf',
    playerOvr: 68,
    opponentOvr: 80,
    headCoachArchetype: 'Standard',
    morale: 75,
  });
  assert.ok(bigUnderdog.baseWinProb >= 15 && bigUnderdog.baseWinProb <= 25, `Expected 15-25%, got ${bigUnderdog.baseWinProb}`);

  // Heavy favorite (+12 OVR) is clearly favored without guaranteeing 100% boredom (~80%)
  const heavyFav = calculateKeyMatchWinProb({
    matchType: 'cup_qf',
    playerOvr: 92,
    opponentOvr: 80,
    headCoachArchetype: 'Standard',
    morale: 75,
  });
  assert.ok(heavyFav.baseWinProb >= 75 && heavyFav.baseWinProb <= 85, `Expected 75-85%, got ${heavyFav.baseWinProb}`);

  // Decision Day championship decider respects real OVR diff (not hardcoded 50%) with slight nerve compression
  const deciderFav = calculateKeyMatchWinProb({
    matchType: 'championship_decider',
    playerOvr: 88,
    opponentOvr: 80,
    headCoachArchetype: 'Standard',
    morale: 75,
  });
  const deciderDog = calculateKeyMatchWinProb({
    matchType: 'championship_decider',
    playerOvr: 80,
    opponentOvr: 88,
    headCoachArchetype: 'Standard',
    morale: 75,
  });
  assert.ok(deciderFav.baseWinProb >= 62 && deciderFav.baseWinProb <= 72, `Expected 62-72%, got ${deciderFav.baseWinProb}`);
  assert.ok(deciderDog.baseWinProb >= 28 && deciderDog.baseWinProb <= 38, `Expected 28-38%, got ${deciderDog.baseWinProb}`);

  // IHF Super Globe (World Cup Final) grants +1.5 OVR reigning European champion momentum
  const worldFinalEven = calculateKeyMatchWinProb({
    matchType: 'ihf_final',
    playerOvr: 90,
    opponentOvr: 90,
    headCoachArchetype: 'Standard',
    morale: 75,
  });
  assert.equal(worldFinalEven.modifiers.competitionMomentum, 1.5);
  assert.ok(worldFinalEven.baseWinProb >= 53 && worldFinalEven.baseWinProb <= 56, `Expected 53-56%, got ${worldFinalEven.baseWinProb}`);

  // Supercup respects OVR and away/neutral venue
  const supercup = calculateKeyMatchWinProb({
    matchType: 'domestic_supercup',
    playerOvr: 86,
    opponentOvr: 82,
    tactic: '7v6 Empty Net',
    headCoachArchetype: 'Standard',
    morale: 75,
  });
  assert.equal(supercup.modifiers.philosophy, 2.0);
  assert.equal(supercup.baseWinProb, 65);
});

test('calculateKeyMatchWinProb: Coach Archetypes, Manager Skills, Philosophies & Morale meaningfully shift odds', () => {
  const base = calculateKeyMatchWinProb({
    matchType: 'cl_final',
    playerOvr: 88,
    opponentOvr: 90,
    headCoachArchetype: 'Standard',
    managerSkills: [],
    tactic: '',
    morale: 75,
  });

  // Continental Legend excels in EHF & IHF knockouts (+2.5 OVR)
  const contLegend = calculateKeyMatchWinProb({
    matchType: 'cl_final',
    playerOvr: 88,
    opponentOvr: 90,
    headCoachArchetype: 'Continental Legend',
    morale: 75,
  });
  assert.equal(contLegend.modifiers.coachArchetype, 2.5);
  assert.ok(contLegend.baseWinProb > base.baseWinProb + 4);

  // Tactician adds +1.5 OVR everywhere
  const tactician = calculateKeyMatchWinProb({
    matchType: 'cl_final',
    playerOvr: 88,
    opponentOvr: 90,
    headCoachArchetype: 'Tactician',
    morale: 75,
  });
  assert.equal(tactician.modifiers.coachArchetype, 1.5);
  assert.ok(tactician.baseWinProb > base.baseWinProb);

  // Motivator boosts high-pressure finals (+1.5 OVR) AND shields terrible morale (25 -> 65 floor)
  const lowMoraleStandard = calculateKeyMatchWinProb({
    matchType: 'championship_decider',
    playerOvr: 85,
    opponentOvr: 85,
    headCoachArchetype: 'Standard',
    morale: 25,
  });
  const lowMoraleMotivator = calculateKeyMatchWinProb({
    matchType: 'championship_decider',
    playerOvr: 85,
    opponentOvr: 85,
    headCoachArchetype: 'Motivator',
    morale: 25,
  });
  assert.equal(lowMoraleStandard.modifiers.morale, -2.0);
  assert.equal(lowMoraleMotivator.modifiers.morale, 0);
  assert.equal(lowMoraleMotivator.modifiers.coachArchetype, 1.5);
  assert.ok(lowMoraleMotivator.baseWinProb >= lowMoraleStandard.baseWinProb + 8);

  // Tactical Genius skill adds +2.0 OVR
  const mastermind = calculateKeyMatchWinProb({
    matchType: 'cl_final',
    playerOvr: 88,
    opponentOvr: 90,
    managerSkills: ['tactical_mastermind'],
    morale: 75,
  });
  assert.equal(mastermind.modifiers.tacticalMastermind, 2.0);
  assert.equal(mastermind.baseWinProb, base.baseWinProb + 5);

  // Offensive 3-2-1 Giant-Killer (+3.0 OVR vs stronger foe)
  const giantKiller = calculateKeyMatchWinProb({
    matchType: 'cup_sf',
    playerOvr: 78,
    opponentOvr: 86,
    tactic: 'Offensive 3-2-1',
    morale: 75,
  });
  assert.equal(giantKiller.modifiers.philosophy, 3.0);

  // Playmaker Focus (+2.0 OVR when favorite >= 60 OVR)
  const playmakerFav = calculateKeyMatchWinProb({
    matchType: 'cup_qf',
    playerOvr: 84,
    opponentOvr: 76,
    tactic: 'Playmaker Focus',
    morale: 75,
  });
  assert.equal(playmakerFav.modifiers.philosophy, 2.0);

  // Fast Break home advantage (+1.25 OVR at home vs +0.4 away)
  const fastBreakHome = calculateKeyMatchWinProb({
    matchType: 'cup_qf',
    playerOvr: 80,
    opponentOvr: 80,
    tactic: 'Fast Break',
    isHome: true,
    morale: 75,
  });
  const fastBreakAway = calculateKeyMatchWinProb({
    matchType: 'cup_sf',
    playerOvr: 80,
    opponentOvr: 80,
    tactic: 'Fast Break',
    isHome: false,
    morale: 75,
  });
  assert.ok(fastBreakHome.modifiers.philosophy > fastBreakAway.modifiers.philosophy);
});

test('getTacticalDirectiveConfigs: synergy-aware choices prevent a single strictly dominant button', () => {
  // Fast Break + neutral matchup -> All Out Attack (+5%) beats Defense60 (+3%)
  const fastBreak = getTacticalDirectiveConfigs({
    userTactic: 'Fast Break',
    headCoachArchetype: 'Standard',
    hasTacticalMastermind: false,
    ovrDiff: 0,
  });
  assert.equal(fastBreak.AllOutAttack.bonus, 5);
  assert.equal(fastBreak.Defense60.bonus, 3);
  assert.equal(fastBreak.SquadStrengths.bonus, 4);

  // Aggressive 6-0 + neutral matchup -> Defense60 (+5%) beats AllOutAttack (+3%)
  const def60 = getTacticalDirectiveConfigs({
    userTactic: 'Aggressive 6-0',
    headCoachArchetype: 'Standard',
    hasTacticalMastermind: false,
    ovrDiff: 0,
  });
  assert.equal(def60.Defense60.bonus, 5);
  assert.equal(def60.AllOutAttack.bonus, 3);

  // Tactician coach unlocks +5% System Mastery on SquadStrengths
  const tactician = getTacticalDirectiveConfigs({
    userTactic: 'Offensive 3-2-1',
    headCoachArchetype: 'Tactician',
    hasTacticalMastermind: false,
    ovrDiff: 0,
  });
  assert.equal(tactician.SquadStrengths.bonus, 5);
  assert.equal(tactician.Aggressive51.gambleHigh, 12);
  assert.equal(tactician.Aggressive51.gambleLow, -4);
});

test('calculateClutch7mProbs: reading the GK scouting dossier beats blindly picking Specialist', () => {
  // 1. Slow-reflex keeper (72 reflexes, 1.92m) -> Power Blast should be best
  const slowGk = calculateClutch7mProbs({ reflexes: 72, height: 1.92 });
  assert.ok(slowGk.power > slowGk.specialist, `Expected power (${slowGk.power}) > specialist (${slowGk.specialist})`);

  // 2. Towering tall keeper (2.02m, 84 reflexes) -> Bounce Shot should be best
  const tallGk = calculateClutch7mProbs({ reflexes: 84, height: 2.02 });
  assert.ok(tallGk.bounce > tallGk.specialist, `Expected bounce (${tallGk.bounce}) > specialist (${tallGk.specialist})`);
  assert.ok(tallGk.bounce > tallGk.lob, `Expected bounce (${tallGk.bounce}) > lob (${tallGk.lob})`);

  // 3. Shorter keeper (1.89m, 84 reflexes) -> Panenka Lob should be best
  const shortGk = calculateClutch7mProbs({ reflexes: 84, height: 1.89 });
  assert.ok(shortGk.lob > shortGk.specialist, `Expected lob (${shortGk.lob}) > specialist (${shortGk.specialist})`);
  assert.ok(shortGk.lob > shortGk.power, `Expected lob (${shortGk.lob}) > power (${shortGk.power})`);

  // 4. Elite all-around keeper (92 reflexes, 1.97m) -> Specialist holds steady as reliable option
  const eliteGk = calculateClutch7mProbs({ reflexes: 92, height: 1.97 }, { headCoachArchetype: 'Motivator' });
  assert.ok(eliteGk.specialist >= 0.68 && eliteGk.specialist <= 0.75);
});

test('Monte Carlo win-share curve: Coach Archetype, Tactical Mastermind, Morale & all 5 Philosophies', () => {
  const RUNS = 400;
  const leagueAvg = 80;
  const numTeams = 18; // 34 matches

  const runSim = (
    club: Club,
    tactic: string,
    morale: number,
    options: { headCoachArchetype?: string; hasTacticalMastermind?: boolean } = {}
  ) => {
    let totalPts = 0;
    let totalWins = 0;
    let totalGf = 0;
    let totalGa = 0;
    let totalPos = 0;
    for (let i = 0; i < RUNS; i++) {
      const res = calculateProbabilisticSeason(club, leagueAvg, 1, tactic, numTeams, morale, {
        isUserClub: true,
        ...options,
      });
      totalPts += res.pts;
      totalWins += res.wins;
      totalGf += res.gf;
      totalGa += res.ga;
      totalPos += res.pos;
    }
    return {
      avgPts: totalPts / RUNS,
      avgWins: totalWins / RUNS,
      avgGfPerMatch: totalGf / (RUNS * 34),
      avgGaPerMatch: totalGa / (RUNS * 34),
      avgPos: totalPos / RUNS,
    };
  };

  const midClub = makeClub({ baseOvr: 80 });

  // 1. Tactician vs Standard coach: higher points & lower GA
  const standardRes = runSim(midClub, 'Aggressive 6-0', 75, { headCoachArchetype: 'Standard' });
  const tacticianRes = runSim(midClub, 'Aggressive 6-0', 75, { headCoachArchetype: 'Tactician' });
  assert.ok(
    tacticianRes.avgPts > standardRes.avgPts + 2.0,
    `Expected Tactician (${tacticianRes.avgPts.toFixed(1)} pts) > Standard (${standardRes.avgPts.toFixed(1)} pts) by > 2 pts`
  );
  assert.ok(
    tacticianRes.avgGaPerMatch < standardRes.avgGaPerMatch,
    `Expected Tactician GA/m (${tacticianRes.avgGaPerMatch.toFixed(2)}) < Standard (${standardRes.avgGaPerMatch.toFixed(2)})`
  );

  // 2. Motivator protects low-morale squad (morale 30) significantly vs Standard
  const crisisStd = runSim(midClub, 'Aggressive 6-0', 30, { headCoachArchetype: 'Standard' });
  const crisisMot = runSim(midClub, 'Aggressive 6-0', 30, { headCoachArchetype: 'Motivator' });
  assert.ok(
    crisisMot.avgPts > crisisStd.avgPts + 6.0,
    `Expected Motivator crisis pts (${crisisMot.avgPts.toFixed(1)}) > Standard (${crisisStd.avgPts.toFixed(1)}) by > 6 pts`
  );

  // 3. Tactical Mastermind lifts win-share curve on title contenders (+3+ pts) and even dominant favorites (+0.5+ pts)
  const contenderClub = makeClub({ baseOvr: 83 });
  const contenderBase = runSim(contenderClub, 'Playmaker Focus', 80, { hasTacticalMastermind: false });
  const contenderGenius = runSim(contenderClub, 'Playmaker Focus', 80, { hasTacticalMastermind: true });
  assert.ok(
    contenderGenius.avgPts > contenderBase.avgPts + 2.5,
    `Expected Tactical Genius contender (${contenderGenius.avgPts.toFixed(1)} pts) > Base (${contenderBase.avgPts.toFixed(1)} pts) by > 2.5 pts`
  );

  const topClub = makeClub({ baseOvr: 86 });
  const topNoSkill = runSim(topClub, 'Playmaker Focus', 80, { hasTacticalMastermind: false });
  const topMastermind = runSim(topClub, 'Playmaker Focus', 80, { hasTacticalMastermind: true });
  assert.ok(
    topMastermind.avgPts > topNoSkill.avgPts + 0.4,
    `Expected Tactical Genius giant (${topMastermind.avgPts.toFixed(1)} pts) > Base (${topNoSkill.avgPts.toFixed(1)} pts)`
  );

  // 4. All 5 philosophies yield realistic handball scoring (25-35 goals/match) and balanced viability (no 7v6 trap)
  const philosophies = [
    'Fast Break',
    'Aggressive 6-0',
    'Playmaker Focus',
    'Offensive 3-2-1',
    '7v6 Empty Net',
  ];
  const resultsByPhil: Record<string, ReturnType<typeof runSim>> = {};
  for (const phil of philosophies) {
    const r = runSim(midClub, phil, 75, { headCoachArchetype: 'Standard' });
    resultsByPhil[phil] = r;
    assert.ok(
      r.avgGfPerMatch >= 24 && r.avgGfPerMatch <= 36,
      `${phil} GF/match out of handball range: ${r.avgGfPerMatch.toFixed(2)}`
    );
    assert.ok(
      r.avgGaPerMatch >= 24 && r.avgGaPerMatch <= 36,
      `${phil} GA/match out of handball range: ${r.avgGaPerMatch.toFixed(2)}`
    );
  }
  // 7v6 Empty Net should now be genuinely competitive (within ~2.5 pts of Fast Break / Aggressive 6-0, not a -6 pt trap)
  assert.ok(
    resultsByPhil['7v6 Empty Net'].avgPts >= resultsByPhil['Aggressive 6-0'].avgPts - 2.5,
    `Expected 7v6 (${resultsByPhil['7v6 Empty Net'].avgPts.toFixed(1)}) to be competitive with Aggressive 6-0 (${resultsByPhil['Aggressive 6-0'].avgPts.toFixed(1)})`
  );
  // Offensive 3-2-1 should outperform as an underdog (-4 OVR)
  const dogClub = makeClub({ baseOvr: 76 });
  const dog321 = runSim(dogClub, 'Offensive 3-2-1', 75);
  const dogPlaymaker = runSim(dogClub, 'Playmaker Focus', 75);
  assert.ok(
    dog321.avgPts > dogPlaymaker.avgPts + 2.5,
    `Expected Offensive 3-2-1 underdog (${dog321.avgPts.toFixed(1)}) > Playmaker underdog (${dogPlaymaker.avgPts.toFixed(1)})`
  );

  console.log('[Monte Carlo Win-Share Summary (34-match Tier 1, avg OVR 80)]');
  console.log(`  Standard (80 OVR):       ${standardRes.avgPts.toFixed(1)} pts | pos ${standardRes.avgPos.toFixed(1)} | GF ${standardRes.avgGfPerMatch.toFixed(1)} / GA ${standardRes.avgGaPerMatch.toFixed(1)}`);
  console.log(`  Tactician (80 OVR):      ${tacticianRes.avgPts.toFixed(1)} pts | pos ${tacticianRes.avgPos.toFixed(1)} | GF ${tacticianRes.avgGfPerMatch.toFixed(1)} / GA ${tacticianRes.avgGaPerMatch.toFixed(1)}`);
  console.log(`  Morale 30 Std vs Mot:    ${crisisStd.avgPts.toFixed(1)} pts vs ${crisisMot.avgPts.toFixed(1)} pts`);
  console.log(`  Top 86 Base vs Genius:   ${topNoSkill.avgPts.toFixed(1)} pts vs ${topMastermind.avgPts.toFixed(1)} pts`);
  for (const phil of philosophies) {
    const r = resultsByPhil[phil];
    console.log(`  Philosophy ${phil.padEnd(16)}: ${r.avgPts.toFixed(1)} pts | pos ${r.avgPos.toFixed(1)} | GF ${r.avgGfPerMatch.toFixed(1)} / GA ${r.avgGaPerMatch.toFixed(1)}`);
  }
  console.log(`  Underdog 76 (3-2-1 vs Playmaker): ${dog321.avgPts.toFixed(1)} pts vs ${dogPlaymaker.avgPts.toFixed(1)} pts`);
});

test('fanStrategy (ultras / corporate) applies Home OVR modifiers in both key matches and season win-share', async () => {
  const { evaluateArenaSeat } = await import('../utils/arenaArchitecture');
  const { computeFanAnimationPose } = await import('../utils/arenaCrowdAnimation');

  // Key match home atmosphere: Ultras (+2 OVR) > Balanced > Corporate (-1 OVR)
  const homeBalanced = calculateKeyMatchWinProb({
    matchType: 'cup_qf',
    playerOvr: 82,
    opponentOvr: 82,
    fanStrategy: 'balanced',
    isHome: true,
  });
  const homeUltras = calculateKeyMatchWinProb({
    matchType: 'cup_qf',
    playerOvr: 82,
    opponentOvr: 82,
    fanStrategy: 'ultras',
    isHome: true,
  });
  const homeCorporate = calculateKeyMatchWinProb({
    matchType: 'cup_qf',
    playerOvr: 82,
    opponentOvr: 82,
    fanStrategy: 'corporate',
    isHome: true,
  });
  assert.equal(homeUltras.modifiers.fanAtmosphere, 2.0);
  assert.equal(homeCorporate.modifiers.fanAtmosphere, -1.0);
  assert.ok(homeUltras.baseWinProb > homeBalanced.baseWinProb);
  assert.ok(homeBalanced.baseWinProb > homeCorporate.baseWinProb);

  // Away/neutral match should NOT apply home cauldron modifier
  const neutralUltras = calculateKeyMatchWinProb({
    matchType: 'cup_final',
    playerOvr: 82,
    opponentOvr: 82,
    fanStrategy: 'ultras',
    isHome: false,
  });
  assert.equal(neutralUltras.modifiers.fanAtmosphere, 0);

  // Away fans are visible in right endzone even on 1-row isometric cutaway (standIndex === 2, rowIndex === 0)
  const awayCutawaySeat = evaluateArenaSeat({
    standIndex: 2,
    tierIndex: 0,
    rowIndex: 0,
    totalRowsInTier: 1,
    colIndex: 14,
    totalCols: 20,
    occupancyRatio: 0.9,
  });
  assert.equal(awayCutawaySeat, 'away_fan');

  // Ultras strategy increases flag-bearer density behind the left goal, and away fans can wave flags too
  let homeStdFlags = 0;
  let homeUltrasFlags = 0;
  let awayFlags = 0;
  for (let c = 0; c < 40; c++) {
    for (let r = 0; r < 5; r++) {
      const pStd = computeFanAnimationPose({
        occupant: 'home_primary',
        standIndex: 1,
        tierIndex: 0,
        rowIndex: r,
        colIndex: c,
        totalCols: 40,
        timestampMs: 2000,
        scene: 'goal_celebration',
        cyclePhase: 0.38,
        celebrationIntensity: 0.9,
        isSimulatingLive: false,
        prefersReducedMotion: false,
        isUltrasActive: false,
      });
      const pUlt = computeFanAnimationPose({
        occupant: 'home_primary',
        standIndex: 1,
        tierIndex: 0,
        rowIndex: r,
        colIndex: c,
        totalCols: 40,
        timestampMs: 2000,
        scene: 'goal_celebration',
        cyclePhase: 0.38,
        celebrationIntensity: 0.9,
        isSimulatingLive: false,
        prefersReducedMotion: false,
        isUltrasActive: true,
      });
      const pAway = computeFanAnimationPose({
        occupant: 'away_fan',
        standIndex: 2,
        tierIndex: 0,
        rowIndex: r,
        colIndex: c,
        totalCols: 40,
        timestampMs: 2000,
        scene: 'set_play',
        cyclePhase: 0.15,
        celebrationIntensity: 0,
        isSimulatingLive: false,
        prefersReducedMotion: false,
      });
      if (pStd.wavingFlag) homeStdFlags++;
      if (pUlt.wavingFlag) homeUltrasFlags++;
      if (pAway.wavingFlag) awayFlags++;
    }
  }
  assert.ok(homeUltrasFlags > homeStdFlags, `Expected Ultras flags (${homeUltrasFlags}) > Standard (${homeStdFlags})`);
  assert.ok(awayFlags > 0, `Expected away fans to wave flags, got ${awayFlags}`);
});

test('resolveKeyMatchBaseWinProbPct & formatKeyMatchDirectiveWinProbPct: prevent 0.92% scale bug and enforce clean integer percentages', () => {
  // Integer percentage inputs (15..85) must stay on 0..100 scale, never clamped to 0.92
  assert.equal(resolveKeyMatchBaseWinProbPct({ rawBaseWinProb: 65 }), 65);
  assert.equal(resolveKeyMatchBaseWinProbPct({ rawBaseWinProb: 50 }), 50);
  assert.equal(resolveKeyMatchBaseWinProbPct({ rawBaseWinProb: 18 }), 18);

  // Matchday call deltas shift percentage points and round cleanly to whole numbers
  const withHomeCall = resolveKeyMatchBaseWinProbPct({
    rawBaseWinProb: 54,
    callOvrDelta: 1,
    callMoraleDelta: 2,
  });
  assert.equal(withHomeCall, 56);
  assert.equal(Number.isInteger(withHomeCall), true);

  // Legacy 0..1 decimal inputs still normalize gracefully to whole percentages
  assert.equal(resolveKeyMatchBaseWinProbPct({ rawBaseWinProb: 0.62 }), 62);

  // Bounds clamp cleanly to [8, 92]
  assert.equal(resolveKeyMatchBaseWinProbPct({ rawBaseWinProb: 99, callOvrDelta: 4 }), 92);
  assert.equal(resolveKeyMatchBaseWinProbPct({ rawBaseWinProb: 2, callOvrDelta: -3 }), 8);

  // Tactical directive pill percentages are always whole integers (never 4.92% / 3.92% / 5.92%)
  const basePct = resolveKeyMatchBaseWinProbPct({ rawBaseWinProb: 58, callOvrDelta: 1 });
  assert.equal(formatKeyMatchDirectiveWinProbPct(basePct, 4), 64);
  assert.equal(formatKeyMatchDirectiveWinProbPct(basePct, 3), 63);
  assert.equal(formatKeyMatchDirectiveWinProbPct(basePct, 5), 65);
  assert.equal(Number.isInteger(formatKeyMatchDirectiveWinProbPct(basePct, 4.3)), true);
});

