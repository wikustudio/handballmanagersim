import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCourtsideAnalytics,
  computeCareerWinRatePct,
  resolveBoardCareerStanding,
  resolveMidSeasonStanding,
} from './courtsideStats';
import { evaluateMidSeasonPressure } from '../engine/pressureEngine';
import { resolveKeyMatchArenaContext } from './keyMatchVenue';
import { ALL_CLUBS } from '../data/clubs';
import type { GameState } from '../types';

function makeMockState(overrides: Partial<GameState> = {}): GameState {
  const magdeburg = ALL_CLUBS.find((c) => c.name === 'SC Magdeburg') || ALL_CLUBS[0];
  return {
    club: { ...magdeburg, morale: 95 },
    budget: 800000,
    year: 2026,
    history: [],
    tactic: 'Fast Break',
    managerName: 'Lukas Weber',
    directorArchetype: 'Standard',
    tenureYears: 0,
    clubImpactScore: 50,
    reputation: 95,
    mediaPressure: 15,
    immunityShields: 1,
    skillPoints: 0,
    totals: { matches: 0, wins: 0, draws: 0, losses: 0, trophies: 0 },
    ...overrides,
  } as GameState;
}

test('computeCareerWinRatePct combines mid-season league games with key matches so Win % never drops to cups only', () => {
  // Lost Supercup (0/1), won DHB-Pokal QF (1/2), lost UCL QF (1/3), while 14-2-1 (17 matches) in Bundesliga
  const midSeasonPct = computeCareerWinRatePct({
    totalCareerMatches: 3,
    totalCareerWins: 1,
    currentSeasonGames: 17,
    currentSeasonWins: 14,
    isCurrentActiveSeason: true,
    isSeasonArchived: false,
  });
  assert.equal(midSeasonPct, 75);

  // Viewing archived historical season does not double-count currentSeasonGames
  const archivedPct = computeCareerWinRatePct({
    totalCareerMatches: 37,
    totalCareerWins: 31,
    currentSeasonGames: 34,
    currentSeasonWins: 30,
    isCurrentActiveSeason: false,
    isSeasonArchived: true,
  });
  assert.equal(archivedPct, 84);
});

test('resolveBoardCareerStanding marks freshly appointed managers with high Board Confidence as In Good Standing', () => {
  assert.equal(resolveBoardCareerStanding(85, 50), 'In Good Standing');
  assert.equal(resolveBoardCareerStanding(70, 50), 'In Good Standing');
  assert.equal(resolveBoardCareerStanding(50, 50), 'Under Review');
  assert.equal(resolveBoardCareerStanding(32, 30), 'Hot Seat');
});

test('buildCourtsideAnalytics retains simulated 1st-half standings & shots even while isFirstHalf is still true behind mid-season cup/event modals', () => {
  const outcomes = [
    'W', 'W', 'W', 'W', 'W', 'W', 'W', 'D', 'W', 'W',
    'W', 'L', 'W', 'W', 'D', 'W', 'W',
  ] as const;
  const state = makeMockState({
    totals: { matches: 3, wins: 1, draws: 0, losses: 2, trophies: 0 },
    pendingSeasonState: {
      pos: 1,
      pts: 62,
      gf: 1080,
      ga: 940,
      _meta: {
        firstHalfOutcomes: [...outcomes],
        initialRawGf: 1080,
        initialRawGa: 940,
      },
    } as any,
  });

  // isFirstHalf=true simulates the window after MD 17 finishes while DHB-Pokal/UCL/Event modals are open
  const analytics = buildCourtsideAnalytics(state, ALL_CLUBS, 2026, true, undefined, null);
  assert.equal(analytics.gamesPlayed, 17);
  assert.equal(analytics.recordLabel, '14–2–1');
  assert.ok(analytics.shotChart.shotsLogged > 0, 'Shot chart must not flash back to 0 shots');
  assert.equal(analytics.coachSummary.careerWinRate, 75, 'Coach Win % must combine 14 league wins + 1 cup win over 20 matches');
  assert.equal(analytics.coachSummary.tenureYears, 1, 'Inaugural season is Yr 1');
  assert.equal(analytics.coachSummary.completedSeasonsAtClub, 0, '0 completed seasons on Day 1');
});

test('coachSummary.tenureYears advances from Yr 1 in Season 1 to Yr 2 in Season 2 after 1 completed season', () => {
  const season1 = buildCourtsideAnalytics(makeMockState({ tenureYears: 0 }), ALL_CLUBS, 2026, true);
  const season2 = buildCourtsideAnalytics(makeMockState({ tenureYears: 1, year: 2027 }), ALL_CLUBS, 2027, true);

  assert.equal(season1.coachSummary.tenureYears, 1);
  assert.equal(season1.coachSummary.completedSeasonsAtClub, 0);
  assert.equal(season2.coachSummary.tenureYears, 2);
  assert.equal(season2.coachSummary.completedSeasonsAtClub, 1);
});

test('evaluateMidSeasonPressure headline matches resolveMidSeasonStanding when midSeasonPosOverride is supplied', () => {
  const outcomes = [
    'W', 'W', 'W', 'W', 'W', 'W', 'W', 'D', 'W', 'W',
    'W', 'L', 'W', 'W', 'D', 'W', 'W',
  ] as const;
  const state = makeMockState({
    pendingSeasonState: {
      pos: 1,
      pts: 62,
      gf: 1080,
      ga: 940,
      _meta: {
        firstHalfOutcomes: [...outcomes],
        initialRawGf: 1080,
        initialRawGa: 940,
      },
    } as any,
  });

  const liveStanding = resolveMidSeasonStanding(state, ALL_CLUBS);
  assert.ok(liveStanding && liveStanding.fromSimulation);

  const evalRes = evaluateMidSeasonPressure({
    clubId: state.club.id,
    clubName: state.club.name,
    country: 'GER',
    year: 2026,
    tier: 1,
    maxTier: 5,
    numTeams: liveStanding.numTeams,
    baseOvr: state.club.baseOvr,
    leagueAvgOvr: 84,
    morale: 100,
    targetPos: 1,
    boardExpectsSuccess: true,
    pendingSeasonState: state.pendingSeasonState,
    midSeasonPosOverride: liveStanding.pos,
  });

  assert.equal(evalRes.standing.midSeasonPos, liveStanding.pos);
  assert.ok(
    evalRes.headline.includes(`#${liveStanding.pos}`),
    `Headline "${evalRes.headline}" should match actual standing #${liveStanding.pos}`
  );
});

test('Supercup preview neutral arena context resolves neutral mode and neutral showcase arena capacity', () => {
  const magdeburg = ALL_CLUBS.find((c) => c.name === 'SC Magdeburg') || ALL_CLUBS[0];
  const berlin = ALL_CLUBS.find((c) => c.name === 'Füchse Berlin') || ALL_CLUBS[1];

  const resolved = resolveKeyMatchArenaContext({
    matchData: { type: 'domestic_supercup', title: 'HBL Supercup' },
    playerClub: magdeburg,
    oppClub: berlin,
    hostArena: 'PSD Bank Dome, Düsseldorf',
    hostCapacity: 13200,
    isDecisionDay: false,
    isAmateurCup: false,
  });

  assert.equal(resolved.venueMode, 'neutral');
  assert.equal(resolved.arenaName, 'PSD Bank Dome, Düsseldorf');
  assert.equal(resolved.capacity, 13200);
});
