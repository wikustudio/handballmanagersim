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
