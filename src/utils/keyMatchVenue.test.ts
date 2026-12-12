import test from 'node:test';
import assert from 'node:assert/strict';
import {
  determineKeyMatchVenueMode,
  resolveKeyMatchArenaContext,
} from './keyMatchVenue';

const magdeburg = {
  id: 101,
  name: 'SC Magdeburg',
  color: '#009036',
  color2: '#DF2935',
  country: 'GER',
  stadium: 6600,
  tier: 1,
  baseOvr: 93,
};

const kiel = {
  id: 102,
  name: 'THW Kiel',
  color: '#111827',
  color2: '#FFFFFF',
  country: 'GER',
  stadium: 10285,
  tier: 1,
  baseOvr: 90,
};

test('Decision Day away match resolves to opponent home arena rotated 180 degrees', () => {
  const resolved = resolveKeyMatchArenaContext({
    matchData: {
      type: 'championship_decider',
      isAway: true,
      playerClubName: magdeburg.name,
      opponentName: kiel.name,
      opponentOvr: kiel.baseOvr,
    },
    playerClub: magdeburg,
    oppClub: kiel,
    hostArena: 'Wunderino Arena, Kiel',
    hostCapacity: 10285,
    isDecisionDay: true,
    isAmateurCup: false,
  });

  assert.equal(resolved.venueMode, 'away');
  assert.equal(resolved.venueLabel, 'AWAY ARENA');
  assert.equal(resolved.venueContext.isHomeGame, false);
  assert.equal(resolved.venueContext.hostClubName, 'THW Kiel');
  assert.equal(resolved.venueContext.cameraAzimuthOffsetRad, Math.PI);
  assert.ok(resolved.arenaName.includes('Wunderino'));
});

test('Cup Quarter-Final home match resolves to user home arena', () => {
  const resolved = resolveKeyMatchArenaContext({
    matchData: {
      type: 'cup_qf',
      isAway: false,
      playerClubName: magdeburg.name,
      opponentName: kiel.name,
      opponentOvr: kiel.baseOvr,
    },
    playerClub: magdeburg,
    oppClub: kiel,
    hostArena: 'GETEC Arena, Magdeburg',
    hostCapacity: 6600,
    isDecisionDay: false,
    isAmateurCup: false,
  });

  assert.equal(resolved.venueMode, 'home');
  assert.equal(resolved.venueLabel, 'HOME ARENA');
  assert.equal(resolved.venueContext.isHomeGame, true);
  assert.equal(resolved.venueContext.hostClubName, 'SC Magdeburg');
  assert.equal(resolved.venueContext.cameraAzimuthOffsetRad, 0);
});

test('Cup Quarter-Final away match resolves to away arena even in European QFs', () => {
  const mode = determineKeyMatchVenueMode({
    matchType: 'euro_cup_qf',
    isAway: true,
    isDecisionDay: false,
    isAmateurCup: false,
  });
  assert.equal(mode, 'away');
});

test('Champions League Final4 resolves to neutral showcase venue with high capacity', () => {
  const resolved = resolveKeyMatchArenaContext({
    matchData: {
      type: 'cl_final',
      isAway: false,
      playerClubName: magdeburg.name,
      opponentName: kiel.name,
      opponentOvr: kiel.baseOvr,
    },
    playerClub: magdeburg,
    oppClub: kiel,
    hostArena: 'LANXESS arena, Cologne',
    hostCapacity: 19750,
    isDecisionDay: false,
    isAmateurCup: false,
  });

  assert.equal(resolved.venueMode, 'neutral');
  assert.equal(resolved.venueLabel, 'NEUTRAL VENUE');
  assert.equal(resolved.arenaName, 'LANXESS arena, Cologne');
  assert.equal(resolved.capacity, 19750);
  assert.equal(resolved.venueContext.interiorId, 'cyber_obsidian_arena');
});

test('Key Match venue isolates neutral features, preserves home custom features, handles umlaut tri-codes, and avoids forced white color2', () => {
  const fuechse = {
    id: 103,
    name: 'Füchse Berlin',
    color: '009944',
    color2: 'ffffff',
    country: 'GER',
    stadium: 9000,
    tier: 1,
    baseOvr: 92,
  };
  const whitePrimaryClub = {
    id: 104,
    name: 'THW Kiel',
    color: 'ffffff',
    color2: undefined,
    country: 'GER',
    stadium: 10285,
    tier: 1,
    baseOvr: 91,
  };

  // Neutral Supercup must NOT inherit user's open-corners/no-jumbotron home toggles, and Füchse Berlin must not turn into 'FCH'
  const neutralRes = resolveKeyMatchArenaContext({
    matchData: {
      type: 'domestic_supercup',
      isAway: false,
      playerClubName: whitePrimaryClub.name,
      opponentName: fuechse.name,
      opponentOvr: fuechse.baseOvr,
    },
    playerClub: whitePrimaryClub,
    oppClub: fuechse,
    hostArena: 'SAP Arena, Mannheim',
    hostCapacity: 13200,
    isDecisionDay: false,
    isAmateurCup: false,
    userInteriorFeatures: {
      filledCorners: false,
      centerJumbotron: false,
      vipSuites: false,
      standingTerrace: true,
    },
  });

  assert.equal(neutralRes.venueMode, 'neutral');
  assert.equal(neutralRes.venueContext.features.filledCorners, true);
  assert.equal(neutralRes.venueContext.features.centerJumbotron, true);
  assert.equal(neutralRes.venueContext.features.standingTerrace, false);
  assert.notEqual(neutralRes.venueContext.visitorClubCode, 'FCH');
  assert.equal(neutralRes.venueContext.visitorClubCode, 'FBE');
  // White-primary club without color2 gets dark contrast secondary rather than forced #FFFFFF on #FFFFFF
  assert.notEqual(neutralRes.venueContext.hostSecondaryHex.toUpperCase(), '#FFFFFF');

  // Home Cup QF MUST preserve the user's custom interior features on venueContext.features
  const homeRes = resolveKeyMatchArenaContext({
    matchData: {
      type: 'cup_qf',
      isAway: false,
      playerClubName: magdeburg.name,
      opponentName: fuechse.name,
      opponentOvr: fuechse.baseOvr,
    },
    playerClub: magdeburg,
    oppClub: fuechse,
    hostArena: 'GETEC Arena, Magdeburg',
    hostCapacity: 6600,
    isDecisionDay: false,
    isAmateurCup: false,
    userInteriorFeatures: {
      filledCorners: true,
      standingTerrace: true,
      centerJumbotron: false,
    },
  });

  assert.equal(homeRes.venueMode, 'home');
  assert.equal(homeRes.venueContext.features.filledCorners, true);
  assert.equal(homeRes.venueContext.features.standingTerrace, true);
  assert.equal(homeRes.venueContext.features.centerJumbotron, false);
});

