import test from 'node:test';
import assert from 'node:assert/strict';

import { useGameStore } from '../store/useGameStore';
import { getRealDataClubs } from '../utils/modManager';
import { generateMidSeasonCrisis, resolveDynamicEvent } from '../data/randomEvents';
import { evaluateMidSeasonPressure, generatePressureMoment, resolvePressureResponse } from '../engine/pressureEngine';
import { resolveMidSeasonStanding } from '../utils/courtsideStats';
import { calculateLiveScore } from '../utils/leaderboard';
import { FOLLOW_UP_DILEMMAS, createPendingFollowUp, buildFollowUpDilemma, isPendingFollowUpDue } from '../utils/dilemmaStorylines';

function assertCoreInvariants(label: string) {
  const st = useGameStore.getState();
  assert.ok(st.club, `${label}: club must exist`);
  assert.ok(Number.isFinite(st.budget), `${label}: budget must be finite, got ${st.budget}`);
  assert.ok(Number.isFinite(st.reputation), `${label}: reputation must be finite, got ${st.reputation}`);
  assert.ok(Number.isFinite(st.club.baseOvr), `${label}: baseOvr must be finite, got ${st.club.baseOvr}`);
  assert.ok(st.club.baseOvr >= 30 && st.club.baseOvr <= 100, `${label}: baseOvr out of bounds (${st.club.baseOvr})`);
  assert.ok(Number.isFinite(st.club.morale ?? 75), `${label}: morale must be finite`);
  assert.ok(Number.isFinite(st.club.fanBase ?? 0), `${label}: fanBase must be finite`);
  assert.ok(Number.isFinite(st.year), `${label}: year must be finite`);
  const score = calculateLiveScore(st);
  assert.ok(Number.isFinite(score), `${label}: career score must be finite, got ${score}`);
}

function runCareerStress(clubPredicate: (c: any) => boolean, label: string, seasons: number) {
  const clubs = getRealDataClubs();
  const target = clubs.find(clubPredicate);
  assert.ok(target, `${label}: could not find target club`);

  const store = useGameStore.getState();
  store.resetGame();
  store.initGame(target.id, 'Stress Coach', 2026, 'Fast Break', 'sandbox');
  assertCoreInvariants(`${label} init`);

  for (let s = 1; s <= seasons; s++) {
    const before = useGameStore.getState();
    const expectedYear = before.year;

    // 1. Mid-season crisis resolution (all crisis types via resolveDynamicEvent)
    const crisis = generateMidSeasonCrisis(before);
    if (crisis) {
      const choice = s % 2;
      const res = resolveDynamicEvent(useGameStore.getState(), crisis, choice, before.club.tier || 1);
      assert.ok(res, `${label} S${s}: crisis ${crisis.type} failed to resolve`);
      assert.ok(Number.isFinite(res.updated.budget), `${label} S${s}: crisis produced non-finite budget`);
      const patch: Record<string, any> = {
        club: res.updated.club,
        budget: res.updated.budget,
        reputation: res.updated.reputation,
        ovrHistory: res.updated.ovrHistory,
        worldClubs: res.updated.worldClubs,
      };
      if ((res.updated as any).startOfSeasonOvr !== undefined) patch.startOfSeasonOvr = (res.updated as any).startOfSeasonOvr;
      if ((res.updated as any).lastOvr !== undefined) patch.lastOvr = (res.updated as any).lastOvr;
      useGameStore.getState().updateState(patch);
    }

    // 2. 2-part dilemma storyline progression check
    const mid = useGameStore.getState();
    if (mid.pendingDilemmaFollowUp && isPendingFollowUpDue(mid.pendingDilemmaFollowUp, mid.year, 'first_half')) {
      const fu = buildFollowUpDilemma(mid.pendingDilemmaFollowUp, (amt) => amt, (amt) => `€${amt}`);
      assert.ok(fu && fu.titleEn && fu.optA && fu.optB, `${label} S${s}: follow-up dilemma malformed`);
      useGameStore.getState().updateState({ pendingDilemmaFollowUp: null });
    } else if (!mid.pendingDilemmaFollowUp && s % 3 === 0) {
      const followUpKey = Object.keys(FOLLOW_UP_DILEMMAS)[0];
      const sampleDilemma = {
        id: 'tapping_up',
        titleEn: 'Rival Approach',
        titleDe: 'Abwerbeversuch',
        descriptionEn: 'Test approach',
        descriptionDe: 'Test',
        optA: { textEn: 'Sell', textDe: 'Verkaufen', cost: 0, ovrChange: -1, moraleChange: -2, tagEn: 'Sold', tagDe: 'Verkauft' },
        optB: { textEn: 'Keep', textDe: 'Halten', cost: 20000, ovrChange: 0, moraleChange: 3, tagEn: 'Kept', tagDe: 'Gehalten' },
        followUpFor: { A: followUpKey, B: followUpKey },
      };
      const fu = createPendingFollowUp(sampleDilemma, s % 2 === 0 ? 'A' : 'B', mid.year, 'first_half');
      if (fu) useGameStore.getState().updateState({ pendingDilemmaFollowUp: fu });
    }

    // 3. Pressure moment evaluation + resolution
    const preP = useGameStore.getState();
    const liveMidStanding = resolveMidSeasonStanding(preP, clubs);
    const pEval = evaluateMidSeasonPressure({
      clubId: preP.club.id,
      year: preP.year,
      tier: preP.club.tier || 1,
      numTeams: liveMidStanding?.numTeams || 18,
      baseOvr: preP.club.baseOvr || 60,
      leagueAvgOvr: 65,
      morale: preP.club.morale ?? 75,
      targetPos: 4,
      boardExpectsSuccess: Boolean(preP.boardExpectsSuccess),
      trophyDrought: preP.trophyDrought || 0,
      consecutiveTitles: preP.consecutiveTitles || 0,
      tenureYears: preP.tenureYears || 1,
      isReserve: false,
      currentMediaPressure: preP.mediaPressure,
      currentCoachHeat: preP.coachHeat,
      currentGmHeat: preP.gmHeat,
      pendingSeasonState: preP.pendingSeasonState,
      midSeasonPosOverride: liveMidStanding?.fromSimulation ? liveMidStanding.pos : undefined,
    });
    if (pEval.shouldTriggerMoment) {
      const moment = generatePressureMoment({
        clubName: preP.club.name,
        country: preP.club.country || 'GER',
        year: preP.year,
        tier: preP.club.tier || 1,
        phase: 'midseason',
        context: pEval.context,
        mediaPressure: pEval.mediaPressure,
        coachHeat: pEval.coachHeat,
        gmHeat: pEval.gmHeat,
        targetPos: pEval.standing.targetPos,
        currentPos: pEval.standing.midSeasonPos,
        numTeams: pEval.standing.numTeams,
        coachName: preP.managerName || 'Stress Coach',
        gmName: preP.managerName || 'Stress Coach',
        tactic: preP.tactic || 'Fast Break',
        trophyDrought: preP.trophyDrought || 0,
      });
      assert.ok(moment.choices.length > 0, `${label} S${s}: pressure moment has no choices`);
      const out = resolvePressureResponse(moment, moment.choices[0].id, {
        mediaPressure: preP.mediaPressure,
        coachHeat: preP.coachHeat,
        gmHeat: preP.gmHeat,
        morale: preP.club.morale,
        reputation: preP.reputation,
        clubImpactScore: preP.clubImpactScore,
      }, 'en');
      assert.ok(out, `${label} S${s}: pressure response failed`);
    }

    // 4. Full season simulation
    const simResult = useGameStore.getState().simulateSeason();
    assert.ok(simResult, `${label} S${s}: simulateSeason returned falsy`);
    assert.equal(simResult.year, expectedYear, `${label} S${s}: simulated year mismatch`);
    assert.ok(simResult.seasonStats && Number.isFinite(simResult.seasonStats.pos), `${label} S${s}: invalid seasonStats.pos`);
    assert.ok(simResult.financials && Number.isFinite(simResult.financials.net), `${label} S${s}: invalid financials.net`);

    const after = useGameStore.getState();
    assert.equal(after.year, expectedYear + 1, `${label} S${s}: year did not advance`);
    assert.equal(after.history.length, s, `${label} S${s}: history length mismatch`);

    // 5. Handle bankruptcy or sacking transitions cleanly if triggered
    if (after.bankruptcyPending) {
      after.resolveBankruptcy(s % 2 === 0 ? 'firesale' : 'insolvency');
      assert.equal(useGameStore.getState().bankruptcyPending, false, `${label} S${s}: bankruptcyPending failed to clear`);
    }
    if (useGameStore.getState().isSacked) {
      const replacement = clubs.find((c) => Number(c.id) !== Number(useGameStore.getState().club.id) && (c.tier || 4) >= 3) || target;
      useGameStore.getState().acceptJobOffer(replacement);
      assert.equal(useGameStore.getState().isSacked, false, `${label} S${s}: isSacked failed to clear after acceptJobOffer`);
    }

    // Clear post-season transient flags as Dashboard.handleCloseSeasonFinish does
    useGameStore.getState().updateState({
      postSeasonPending: false,
      activeCupTournament: undefined,
      activeEuroTournament: undefined,
      resolvedMatchContext: undefined,
      playoffVictoryOverride: undefined,
      pendingSupercupTrophies: undefined,
      lockedSupercupMatch: null,
      cupQualifiedForSf: null,
      euroQualifiedForSf: null,
      youthPullsThisSeason: 0,
      youthPullsSeasonYear: useGameStore.getState().year,
    });

    assertCoreInvariants(`${label} S${s}`);
  }
}

test('35-season progression stress test: top-flight club (SC Magdeburg)', () => {
  runCareerStress((c) => c.name === 'SC Magdeburg', 'SCM-Tier1', 35);
});

test('35-season progression stress test: reserve club (SC Magdeburg Youngsters)', () => {
  runCareerStress((c) => Number(c.id) === 10001 || c.name === 'SC Magdeburg Youngsters', 'SCM-Youngsters', 35);
});

test('35-season progression stress test: foreign lower-tier club (Spain/France Tier 3-4)', () => {
  runCareerStress((c) => (c.country === 'ESP' || c.country === 'FRA') && (c.tier === 3 || c.tier === 4), 'Foreign-LowerTier', 35);
});
