import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCourtPlayFrame,
  computeRichHandballFrame,
  CourtSceneType,
  HANDBALL_PLAY_ROTATION,
  HandballPlayType,
} from './courtPlayScenes';

test('cycles through all 4 distinct handball cut scenes across a full loop', () => {
  const seen = new Set<CourtSceneType>();
  for (let i = 0; i < 40; i++) {
    const phase = i / 40;
    const frame = computeCourtPlayFrame('Balanced 6-0', phase);
    seen.add(frame.scene);

    assert.equal(frame.home.length, 7, 'home must always render 7 players');
    assert.equal(frame.away.length, 7, 'away must always render 7 players');
    assert.ok(Number.isFinite(frame.ballPos[0]) && Number.isFinite(frame.ballPos[1]), 'ball coordinates must be finite');
    assert.ok(Number.isFinite(frame.ballZ) && frame.ballZ >= 0, 'ball height must be finite and non-negative');

    for (const p of [...frame.home, ...frame.away]) {
      assert.ok(p.u >= -1 && p.u <= 1, `player u=${p.u} out of bounds`);
      assert.ok(p.v >= -1 && p.v <= 1, `player v=${p.v} out of bounds`);
      assert.ok(p.z >= 0 && p.z <= 1, `player z=${p.z} out of bounds`);
      assert.ok(p.armRaise >= 0 && p.armRaise <= 1, `armRaise=${p.armRaise} out of bounds`);
    }
  }

  assert.deepEqual(
    Array.from(seen).sort(),
    ['counter_transition', 'fast_break', 'goal_celebration', 'set_play']
  );
});

test('goal celebration scene elevates teammates with raised arms and celebration intensity', () => {
  const frame = computeCourtPlayFrame('Fast Break', 0.34);
  assert.equal(frame.scene, 'goal_celebration');
  assert.ok(frame.celebrationIntensity > 0.3, 'celebrationIntensity must be elevated during goal celebration');

  const raisedCount = frame.home.filter((p) => p.armRaise >= 0.75).length;
  assert.ok(raisedCount >= 5, `expected celebrating teammates with raised arms, got ${raisedCount}`);
  assert.ok(frame.ballPos[0] > 0.9, `ball should start inside right goal net, got u=${frame.ballPos[0]}`);
});

test('fast break scene launches full-court sprint from defense into attacking goal zone', () => {
  const start = computeCourtPlayFrame('Balanced 6-0', 0.73);
  const end = computeCourtPlayFrame('Balanced 6-0', 0.99);

  assert.equal(start.scene, 'fast_break');
  assert.equal(end.scene, 'fast_break');
  assert.ok(start.home[5].u < -0.3, `wing should start sprint in own half, got u=${start.home[5].u}`);
  assert.ok(end.home[5].u > 0.55, `wing should finish breakaway near 6m crease, got u=${end.home[5].u}`);
  assert.ok(end.ballPos[0] > 0.9, `breakaway shot should reach goal mouth, got u=${end.ballPos[0]}`);
});

test('counter transition pushes play into left defensive half', () => {
  const midCounter = computeCourtPlayFrame('3-2-1', 0.65);
  assert.equal(midCounter.scene, 'counter_transition');
  assert.ok(midCounter.ballPos[0] < -0.25, `counter attack must drive ball toward left goal, got u=${midCounter.ballPos[0]}`);
});

test('computeRichHandballFrame cycles cleanly through all 8 procedural handball possessions and timeouts', () => {
  const seenPlays = new Set<HandballPlayType>();
  for (let sec = 0; sec < 68; sec += 0.9) {
    const frame = computeRichHandballFrame('Balanced 6-0', sec, {
      attendanceRatio: 0.85,
      stakesBoost: 0.2,
    });
    seenPlays.add(frame.playType);
    assert.equal(frame.home.length, 7);
    assert.equal(frame.away.length, 7);
    assert.ok(frame.crowdExcitement >= 0.1 && frame.crowdExcitement <= 1.5);
    assert.ok(frame.goalImpactIntensity >= 0 && frame.goalImpactIntensity <= 1);
  }
  assert.equal(seenPlays.size, HANDBALL_PLAY_ROTATION.length, 'all 8 signature handball plays must appear');
});

test('Kempa Trick elevates airborne cutter, triggers goalImpactIntensity, and spikes crowdExcitement', () => {
  const playIdx = HANDBALL_PLAY_ROTATION.indexOf('kempa_trick');
  const midFlight = computeRichHandballFrame('Fast Break', 3.7, {
    forcedPlayIndex: playIdx,
    attendanceRatio: 0.95,
    stakesBoost: 0.25,
  });
  assert.equal(midFlight.playType, 'kempa_trick');
  assert.ok(midFlight.home[5].z > 0.45, `Kempa cutter must soar airborne, got z=${midFlight.home[5].z}`);
  assert.ok((midFlight.home[5].bodyPitch ?? 0) > 0.25, 'Kempa cutter should pitch forward mid-air');

  const impactFrame = computeRichHandballFrame('Fast Break', 5.0, {
    forcedPlayIndex: playIdx,
    attendanceRatio: 0.95,
    stakesBoost: 0.25,
  });
  assert.equal(impactFrame.goalImpactSide, 1);
  assert.ok(impactFrame.goalImpactIntensity > 0.5, `Kempa goal should trigger strong net impact, got ${impactFrame.goalImpactIntensity}`);
  assert.ok(impactFrame.crowdExcitement >= 1.25, `Kempa goal should erupt crowdExcitement, got ${impactFrame.crowdExcitement}`);
});

test('7-Meter Penalty Duel keeps outfielders outside 9m arc, hushes crowd on windup, and scores from 7m mark', () => {
  const playIdx = HANDBALL_PLAY_ROTATION.indexOf('seven_meter_penalty');
  const windup = computeRichHandballFrame('Balanced 6-0', 2.4, {
    forcedPlayIndex: playIdx,
    attendanceRatio: 0.9,
  });
  assert.equal(windup.playType, 'seven_meter_penalty');
  assert.ok(Math.abs(windup.home[3].u - 0.65) < 0.03, 'penalty shooter must stand on 7m mark');
  assert.ok(windup.crowdExcitement < 0.45, `crowd should hush during 7m windup, got ${windup.crowdExcitement}`);
  for (const idx of [1, 2, 4, 5, 6]) {
    assert.ok(windup.home[idx].u <= 0.5, `teammate ${idx} must stay outside 9m arc`);
    assert.ok(windup.away[idx].u <= 0.5, `defender ${idx} must stay outside 9m arc`);
  }
});

test('Team Timeout gathers both squads into sideline bench huddles with active coach gesturing', () => {
  const playIdx = HANDBALL_PLAY_ROTATION.indexOf('team_timeout');
  const huddle = computeRichHandballFrame('Balanced 6-0', 3.5, {
    forcedPlayIndex: playIdx,
    attendanceRatio: 0.8,
  });
  assert.equal(huddle.playType, 'team_timeout');
  assert.equal(huddle.isTimeout, true);
  assert.ok(huddle.coachGesturePhase > 0.2, 'coaches should actively gesture with clipboards during timeout');
  assert.ok((huddle.showSpotlightIntensity ?? 0) > 0.3, 'timeout should illuminate arena show spotlights');
  for (const p of [...huddle.home, ...huddle.away]) {
    assert.ok(p.v < -0.55, `players should gather near bench sideline (v < -0.55), got v=${p.v}`);
  }
});

test('Arena Hype Huddle brings both teams into center-half motivational huddles with show spotlights', () => {
  const playIdx = HANDBALL_PLAY_ROTATION.indexOf('arena_hype_huddle');
  const showFrame = computeRichHandballFrame('Balanced 6-0', 3.4, {
    forcedPlayIndex: playIdx,
    attendanceRatio: 0.9,
  });
  assert.equal(showFrame.playType, 'arena_hype_huddle');
  assert.equal(showFrame.isTimeout, true);
  assert.ok((showFrame.showSpotlightIntensity ?? 0) > 0.75, 'hype huddle must trigger sweeping show spotlights');
  for (const p of showFrame.home) {
    assert.ok(p.u < 0 && p.u > -0.5, `home huddle player should cluster in home half, got u=${p.u}`);
  }
  for (const p of showFrame.away) {
    assert.ok(p.u > 0 && p.u < 0.5, `away huddle player should cluster in away half, got u=${p.u}`);
  }
});

test('two-referee pair tracks play with handball signals and floor moppers work during timeouts', () => {
  const timeoutIdx = HANDBALL_PLAY_ROTATION.indexOf('team_timeout');
  const timeoutFrame = computeRichHandballFrame('Balanced 6-0', 3.2, {
    forcedPlayIndex: timeoutIdx,
    attendanceRatio: 0.85,
  });
  assert.equal(timeoutFrame.referees?.length, 2, 'must spawn both court and goal-line referees');
  assert.equal(timeoutFrame.referees?.[0].role, 'court');
  assert.equal(timeoutFrame.referees?.[1].role, 'goal_line');
  assert.equal(timeoutFrame.referees?.[0].signal, 'timeout', 'court referee signals timeout');
  assert.equal(timeoutFrame.moppers?.length, 2, 'must spawn two floor moppers');
  assert.ok(timeoutFrame.moppers?.every((m) => m.active), 'both floor moppers must be active on court during timeout');

  const sevenMeterIdx = HANDBALL_PLAY_ROTATION.indexOf('seven_meter_penalty');
  const suspensionFrame = computeRichHandballFrame('Balanced 6-0', 1.8, {
    forcedPlayIndex: sevenMeterIdx,
    attendanceRatio: 0.9,
  });
  assert.equal(suspensionFrame.referees?.[0].signal, 'two_min_suspension', 'early 7m foul triggers 2-minute suspension signal');
  assert.equal(suspensionFrame.twoMinSuspension?.active, true, '2-minute penalty clock activates on suspension');
  assert.equal(suspensionFrame.moppers?.every((m) => !m.active), true, 'floor moppers stay off court during live play');

  const penaltyFrame = computeRichHandballFrame('Balanced 6-0', 3.6, {
    forcedPlayIndex: sevenMeterIdx,
    attendanceRatio: 0.9,
  });
  assert.equal(penaltyFrame.referees?.[0].signal, 'seven_meter', 'court referee points to 7-meter line during windup');
});

test('7v6 empty-net overload animates sprinting goalkeeper to bench and marks 7th attacker with neon bib', () => {
  const idx = HANDBALL_PLAY_ROTATION.indexOf('seven_on_six_overload');
  const earlySub = computeRichHandballFrame('Balanced 6-0', 0.8, {
    forcedPlayIndex: idx,
    attendanceRatio: 0.9,
  });
  assert.equal(earlySub.playType, 'seven_on_six_overload');
  assert.equal(earlySub.home[0].isEmptyNetAttacker, true, 'home[0] must wear 7v6 attacker bib');
  assert.ok(earlySub.sprintingKeeper, 'sprinting goalkeeper pose should be present during early 7v6 sub');
  assert.ok(earlySub.sprintingKeeper.v < -0.1, 'sprinting goalkeeper heads toward substitution bench sideline');
});


