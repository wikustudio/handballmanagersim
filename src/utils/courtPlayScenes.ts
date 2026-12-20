export type CourtSceneType =
  | 'set_play'
  | 'goal_celebration'
  | 'counter_transition'
  | 'fast_break';

export type HandballPlayType =
  | 'backcourt_rocket'
  | 'wing_dive'
  | 'arena_hype_huddle'
  | 'kempa_trick'
  | 'pivot_screen_spin'
  | 'fast_break'
  | 'seven_meter_penalty'
  | 'seven_on_six_overload'
  | 'team_timeout';

export interface CourtPlayerPose {
  u: number;
  v: number;
  z: number; // jump elevation (0..1)
  armRaise: number; // 0..1 right/shooting arm intensity
  leftArmRaise?: number; // 0..1 left/celebrating/blocking arm intensity
  yaw?: number; // explicit facing override in radians (optional)
  bodyPitch?: number; // forward lean / wing dive pitch in radians
  bodyRoll?: number; // airborne wing twist / GK sprawl roll in radians
  legStride?: number; // -1..1 running stride phase
  isCelebrating?: boolean;
  isEmptyNetAttacker?: boolean;
}

export type CourtRefereeSignal =
  | 'none'
  | 'passive_play'
  | 'two_min_suspension'
  | 'seven_meter'
  | 'timeout'
  | 'goal_confirmed';

export interface CourtRefereePose {
  role: 'court' | 'goal_line';
  u: number;
  v: number;
  yaw: number;
  signal: CourtRefereeSignal;
  armRaise: number;
  leftArmRaise: number;
  legStride: number;
}

export interface CourtMopperPose {
  u: number;
  v: number;
  yaw: number;
  active: boolean;
  sweepPhase: number;
}

export interface TwoMinSuspensionState {
  active: boolean;
  side: -1 | 0 | 1; // -1 home suspended, +1 away suspended, 0 none
  secondsLeft: number; // 0..120
}

export interface CourtPlayFrame {
  scene: CourtSceneType;
  playType: HandballPlayType;
  sceneLabel: string;
  home: CourtPlayerPose[]; // [GK, LW, LB, CB, RB, RW, Pivot]
  away: CourtPlayerPose[]; // [GK, L1, L2, C1, C2, R2, R1]
  ballPos: [number, number];
  ballZ: number;
  ballSpeed: number; // 0..1 visual velocity intensity for motion trail
  celebrationIntensity: number; // 0..1
  goalImpactIntensity: number; // 0..1 net ripple + goal-frame shake + LED flash impulse
  goalImpactSide: -1 | 0 | 1; // -1 left goal, +1 right goal, 0 none
  crowdExcitement: number; // 0..1.5 drives bouncing, flags, clappers, LEDs, camera flashes
  isTimeout: boolean;
  coachGesturePhase: number; // 0..1 animated clipboard gesturing during timeouts / live play
  showSpotlightIntensity?: number; // 0..1 sweeping arena show spotlights during goals & huddles
  referees?: [CourtRefereePose, CourtRefereePose];
  moppers?: [CourtMopperPose, CourtMopperPose];
  twoMinSuspension?: TwoMinSuspensionState;
  sprintingKeeper?: CourtPlayerPose | null;
}

export type LiveArenaEventCue =
  | 'seven_meter'
  | 'timeout'
  | 'fast_break'
  | 'kempa'
  | 'goal_home'
  | 'goal_away'
  | 'trophy_win';

export interface RichPlayOptions {
  isSimulatingLive?: boolean;
  isHomeAttackPriority?: boolean;
  attendanceRatio?: number; // 0..1 scales baseline atmosphere
  stakesBoost?: number; // 0..0.35 derby / CL / Final4 boost
  forcedPlayIndex?: number; // deterministic testing hook (0..7)
  matchdayCall?: 'balanced' | 'powerplay_7v6' | 'press_321' | 'rally_crowd';
  isDerby?: boolean;
  opponentPlaystyleId?: string;
  liveEventCue?: LiveArenaEventCue | null;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

function smoothstep(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

function pose(
  u: number,
  v: number,
  z = 0,
  armRaise = 0,
  extras?: {
    leftArmRaise?: number;
    yaw?: number;
    bodyPitch?: number;
    bodyRoll?: number;
    legStride?: number;
    isCelebrating?: boolean;
    isEmptyNetAttacker?: boolean;
  }
): CourtPlayerPose {
  return {
    u: clamp(u, -0.97, 0.97),
    v: clamp(v, -0.95, 0.95),
    z: clamp(z, 0, 1),
    armRaise: clamp(armRaise, 0, 1),
    leftArmRaise: extras?.leftArmRaise !== undefined ? clamp(extras.leftArmRaise, 0, 1) : undefined,
    yaw: extras?.yaw,
    bodyPitch: extras?.bodyPitch ?? 0,
    bodyRoll: extras?.bodyRoll ?? 0,
    legStride: extras?.legStride ?? 0,
    isCelebrating: extras?.isCelebrating ?? false,
    isEmptyNetAttacker: extras?.isEmptyNetAttacker ?? false,
  };
}

function stride(t: number, freq: number, offset: number, amp = 1): number {
  return Math.sin(t * Math.PI * 2 * freq + offset) * amp;
}

/**
 * Helper for standard celebrating squad cluster after a Home goal on the right (+1) net.
 */
function buildGoalCelebrationOverlay(
  baseHome: CourtPlayerPose[],
  baseAway: CourtPlayerPose[],
  celebT: number,
  goalSide: -1 | 1,
  peakExcitement: number
): {
  home: CourtPlayerPose[];
  away: CourtPlayerPose[];
  ballPos: [number, number];
  ballZ: number;
  goalImpactIntensity: number;
  crowdExcitement: number;
} {
  const ct = clamp(celebT, 0, 1);
  const impact = ct < 0.35 ? Math.pow(1 - ct / 0.35, 1.5) : 0;
  const jumpA = Math.abs(Math.sin(ct * Math.PI * 3.5)) * 0.24 * (1 - ct * 0.3);
  const jumpB = Math.abs(Math.sin((ct + 0.14) * Math.PI * 3.5)) * 0.2 * (1 - ct * 0.3);
  const armWave = 0.82 + 0.18 * Math.abs(Math.sin(ct * Math.PI * 4));
  const homeScored = goalSide === 1;

  const home = baseHome.map((p, idx) => {
    if (!homeScored) {
      return pose(lerp(p.u, idx === 0 ? -0.84 : -0.15 + idx * 0.04, ct * 0.45), p.v, 0, 0.08, {
        legStride: stride(ct, 2.2, idx, 0.35),
      });
    }
    // Scoring teammates rush into a tight celebratory huddle ring before resetting
    const huddleMix = ct < 0.7 ? smoothstep(ct / 0.45) : 1 - smoothstep((ct - 0.7) / 0.3) * 0.45;
    const angle = ((idx - 1) / 6) * Math.PI * 2 + ct * 0.6;
    const ringU = 0.44 + Math.cos(angle) * 0.12;
    const ringV = Math.sin(angle) * 0.22;
    const targetU = idx === 0 ? -0.78 : lerp(p.u, ringU, huddleMix * 0.78);
    const targetV = idx === 0 ? 0 : lerp(p.v, ringV, huddleMix * 0.78);
    const playerJump = idx === 0 ? jumpB * 0.6 : Math.abs(Math.sin((ct * 3.4 + idx * 0.21) * Math.PI)) * 0.26 * (1 - ct * 0.25);
    return pose(targetU, targetV, playerJump, armWave, {
      leftArmRaise: armWave,
      legStride: stride(ct, 3, idx, 0.45),
      isCelebrating: true,
    });
  });

  const away = baseAway.map((p, idx) => {
    if (homeScored) {
      const resetU = idx === 0 ? 0.91 : lerp(p.u, 0.08 + idx * 0.04, ct * 0.55);
      const resetV = idx === 0 ? 0 : lerp(p.v, (idx - 3) * 0.18, ct * 0.55);
      return pose(resetU, resetV, 0, 0.05, {
        legStride: stride(ct, 2.5, idx, 0.4),
      });
    }
    const huddleMix = ct < 0.7 ? smoothstep(ct / 0.45) : 1 - smoothstep((ct - 0.7) / 0.3) * 0.45;
    const angle = ((idx - 1) / 6) * Math.PI * 2 + ct * 0.55;
    const ringU = -0.36 + Math.cos(angle) * 0.12;
    const ringV = Math.sin(angle) * 0.22;
    const targetU = idx === 0 ? 0.82 : lerp(p.u, ringU, huddleMix * 0.75);
    const targetV = idx === 0 ? 0 : lerp(p.v, ringV, huddleMix * 0.75);
    const playerJump = idx === 0 ? jumpB * 0.6 : Math.abs(Math.sin((ct * 3.4 + idx * 0.23) * Math.PI)) * 0.26 * (1 - ct * 0.25);
    return pose(targetU, targetV, playerJump, armWave, {
      leftArmRaise: armWave,
      isCelebrating: true,
    });
  });

  // Ball rattles in back of net then is tossed back toward center throw-off
  let ballU = goalSide * 1.03;
  let ballV = goalSide === 1 ? 0.04 : -0.04;
  let ballZ = 0.14 + Math.abs(Math.sin(ct * Math.PI * 5)) * 0.12 * (1 - ct);
  if (ct > 0.52) {
    const passT = smoothstep((ct - 0.52) / 0.48);
    ballU = lerp(goalSide * 0.92, 0.02, passT);
    ballV = lerp(0.03, 0, passT);
    ballZ = 0.28 + Math.sin(passT * Math.PI) * 0.4;
  }

  return {
    home,
    away,
    ballPos: [ballU, ballV],
    ballZ,
    goalImpactIntensity: impact,
    crowdExcitement: clamp(lerp(peakExcitement, 0.72, ct * 0.55), 0.4, 1.5),
  };
}

/**
 * Play 1: Backcourt 9m Jump-Shot Rocket
 * Crossing backcourt players (LB/CB/RB) shift the 6-0 wall before RB/LB rises high above 9m for a top-corner laser.
 */
function evalBackcourtRocket(t: number, tactic: string, stakesBoost: number): CourtPlayFrame {
  const lowerTactic = (tactic || '').toLowerCase();
  const is51 = lowerTactic.includes('5-1') || lowerTactic.includes('5:1');
  const is321 = lowerTactic.includes('3-2-1') || lowerTactic.includes('3:2:1');

  const actionT = clamp(t / 0.72, 0, 1);
  const celebT = t > 0.72 ? (t - 0.72) / 0.28 : 0;

  // Backcourt crossing motion
  const crossP = smoothstep(clamp((actionT - 0.28) / 0.36, 0, 1));
  const jumpP = clamp((actionT - 0.62) / 0.32, 0, 1);
  const rocketJump = Math.sin(jumpP * Math.PI) * 0.62;
  const swing = Math.sin(actionT * Math.PI * 2);

  const gkHome = pose(-0.84, swing * 0.08, 0, 0);
  const atkLW = pose(0.84, -0.84 + Math.sin(actionT * Math.PI) * 0.06, 0, 0, {
    legStride: stride(actionT, 3, 1, 0.3),
  });
  const atkRW = pose(0.84, 0.84 - Math.sin(actionT * Math.PI) * 0.06, 0, 0, {
    legStride: stride(actionT, 3, 2, 0.3),
  });
  const atkP = pose(0.68, lerp(-0.18, 0.22, crossP), 0, 0.15, {
    legStride: stride(actionT, 2.5, 3, 0.35),
  });
  // LB & CB run a crisp crossing scissors weave outside the 9m arc
  const atkLB = pose(
    lerp(0.34, 0.48, crossP),
    lerp(-0.52, -0.08, crossP),
    0,
    actionT < 0.35 ? 0.35 : 0.1,
    { bodyPitch: 0.18, legStride: stride(actionT, 4.5, 0.4, 0.8) }
  );
  const atkCB = pose(
    lerp(0.30, 0.44, crossP),
    lerp(0.04, -0.46, crossP),
    0,
    actionT >= 0.25 && actionT < 0.56 ? 0.4 : 0.1,
    { bodyPitch: 0.2, legStride: stride(actionT, 4.5, 1.8, 0.8) }
  );
  // RB explodes onto the cross pass and launches a towering 9m jump-shot rocket!
  const atkRB = pose(
    lerp(0.32, 0.56, smoothstep(clamp((actionT - 0.44) / 0.42, 0, 1))),
    lerp(0.50, 0.12, smoothstep(clamp((actionT - 0.44) / 0.42, 0, 1))),
    rocketJump,
    jumpP > 0 ? clamp(jumpP * 1.4, 0, 1) : 0.12,
    {
      leftArmRaise: jumpP > 0 ? Math.sin(jumpP * Math.PI) * 0.55 : 0,
      bodyPitch: jumpP > 0 ? -0.18 * Math.sin(jumpP * Math.PI) : 0.22,
      bodyRoll: jumpP > 0 ? 0.24 * Math.sin(jumpP * Math.PI) : 0,
      legStride: jumpP > 0 ? 0.25 : stride(actionT, 5, 2.5, 0.9),
    }
  );

  const defShift = lerp(-0.08, 0.12, crossP);
  const blockJump = Math.sin(clamp((actionT - 0.72) / 0.24, 0, 1) * Math.PI) * 0.36;
  const away: CourtPlayerPose[] = [
    pose(0.92, lerp(-0.06, 0.1, jumpP), Math.sin(jumpP * Math.PI) * 0.28, jumpP * 0.85, {
      leftArmRaise: jumpP * 0.85,
      bodyRoll: -jumpP * 0.42,
    }),
    pose(0.76, -0.68 + defShift * 0.4),
    pose(is321 ? 0.61 : 0.70, -0.34 + defShift),
    pose(is51 ? 0.50 : is321 ? 0.49 : 0.68, -0.06 + defShift, blockJump * 0.6, blockJump * 2.2, {
      leftArmRaise: blockJump * 2.2,
    }),
    pose(0.68, 0.16 + defShift, blockJump, blockJump * 2.5, {
      leftArmRaise: blockJump * 2.5,
    }),
    pose(is321 ? 0.61 : 0.70, 0.42 + defShift),
    pose(0.76, 0.70 + defShift * 0.4),
  ];

  const home = [gkHome, atkLW, atkLB, atkCB, atkRB, atkRW, atkP];

  if (t > 0.72) {
    const celeb = buildGoalCelebrationOverlay(home, away, celebT, 1, 1.32 + stakesBoost);
    return {
      scene: 'goal_celebration',
      playType: 'backcourt_rocket',
      sceneLabel: '9m Jump-Shot Rocket',
      home: celeb.home,
      away: celeb.away,
      ballPos: celeb.ballPos,
      ballZ: celeb.ballZ,
      ballSpeed: celebT < 0.2 ? 0.75 : 0.2,
      celebrationIntensity: clamp(1 - celebT * 0.35, 0.35, 1),
      goalImpactIntensity: celeb.goalImpactIntensity,
      goalImpactSide: 1,
      crowdExcitement: celeb.crowdExcitement,
      isTimeout: false,
      coachGesturePhase: 0.75,
    };
  }

  // Ball trajectory: LB -> CB -> RB -> blistering 9m rocket into top-left corner
  let ballU = atkLB.u;
  let ballV = atkLB.v;
  let ballZ = 0.32;
  let ballSpeed = 0.2;

  if (actionT < 0.28) {
    const p = smoothstep(actionT / 0.28);
    ballU = lerp(atkLB.u, atkCB.u, p);
    ballV = lerp(atkLB.v, atkCB.v, p);
    ballZ = 0.34 + Math.sin(p * Math.PI) * 0.16;
    ballSpeed = 0.35;
  } else if (actionT < 0.56) {
    const p = smoothstep((actionT - 0.28) / 0.28);
    ballU = lerp(atkCB.u, atkRB.u, p);
    ballV = lerp(atkCB.v, atkRB.v, p);
    ballZ = 0.36 + Math.sin(p * Math.PI) * 0.18;
    ballSpeed = 0.45;
  } else if (actionT < 0.74) {
    ballU = atkRB.u + 0.02;
    ballV = atkRB.v;
    ballZ = 0.48 + rocketJump * 0.75;
    ballSpeed = 0.25;
  } else {
    const p = smoothstep((actionT - 0.74) / 0.26);
    ballU = lerp(atkRB.u, 1.03, p);
    ballV = lerp(atkRB.v, -0.09, p);
    ballZ = lerp(0.84, 0.56, p) + Math.sin(p * Math.PI) * 0.14;
    ballSpeed = 1.0;
  }

  return {
    scene: 'set_play',
    playType: 'backcourt_rocket',
    sceneLabel: '9m Jump-Shot Rocket',
    home,
    away,
    ballPos: [ballU, ballV],
    ballZ,
    ballSpeed,
    celebrationIntensity: 0,
    goalImpactIntensity: actionT > 0.96 ? (actionT - 0.96) / 0.04 : 0,
    goalImpactSide: actionT > 0.96 ? 1 : 0,
    crowdExcitement: clamp(0.45 + actionT * 0.42 + stakesBoost, 0.2, 1.5),
    isTimeout: false,
    coachGesturePhase: 0.25 + actionT * 0.3,
  };
}

/**
 * Play 2: Wing Dive-In Finish
 * Rapid perimeter swing to RW/LW who leaps sharply from the corner INTO the 6m crease,
 * twisting mid-air around the encroaching keeper before landing.
 */
function evalWingDive(t: number, stakesBoost: number): CourtPlayFrame {
  const actionT = clamp(t / 0.72, 0, 1);
  const celebT = t > 0.72 ? (t - 0.72) / 0.28 : 0;

  const diveP = clamp((actionT - 0.52) / 0.44, 0, 1);
  const diveArc = Math.sin(diveP * Math.PI);
  const swing = Math.sin(actionT * Math.PI);

  const gkHome = pose(-0.84, 0.02);
  const atkLW = pose(0.84, -0.84, 0, 0);
  const atkLB = pose(0.38, -0.46 + swing * 0.12, 0, 0.15, { legStride: stride(actionT, 3.5, 0, 0.5) });
  const atkCB = pose(0.36 + swing * 0.08, -0.06 + swing * 0.18, 0, 0.25, {
    bodyPitch: 0.14,
    legStride: stride(actionT, 4, 1, 0.65),
  });
  const atkRB = pose(0.46 + swing * 0.06, 0.44 + swing * 0.1, 0, actionT > 0.3 && actionT < 0.56 ? 0.55 : 0.1, {
    bodyPitch: 0.16,
    legStride: stride(actionT, 4, 2, 0.65),
  });
  const atkP = pose(0.68, 0.18 + swing * 0.12, 0, 0.1);

  // RW leaps sharply from corner (0.86, 0.88) deep into the 6m crease (0.88, 0.26) with horizontal body twist!
  const rwU = lerp(0.84, 0.88, smoothstep(diveP));
  const rwV = lerp(0.88, 0.24, smoothstep(diveP));
  const atkRW = pose(rwU, rwV, diveArc * 0.52, diveP > 0 ? clamp(diveP * 1.6, 0, 1) : 0.2, {
    leftArmRaise: diveArc * 0.65,
    bodyPitch: diveArc * 0.64,
    bodyRoll: -diveArc * 0.58,
    legStride: diveP > 0 ? 0.35 : stride(actionT, 5, 1.2, 0.7),
  });

  const away: CourtPlayerPose[] = [
    // Keeper steps out to cut down the wing angle and spreads arms/legs wide!
    pose(lerp(0.92, 0.86, diveP), lerp(0.06, 0.22, diveP), diveArc * 0.22, diveP * 0.95, {
      leftArmRaise: diveP * 0.95,
      bodyRoll: diveArc * 0.48,
    }),
    pose(0.76, -0.64 + swing * 0.1),
    pose(0.70, -0.28 + swing * 0.14),
    pose(0.68, 0.02 + swing * 0.16),
    pose(0.68, 0.28 + swing * 0.16),
    pose(0.71, 0.52 + swing * 0.14),
    pose(0.78, 0.72 + swing * 0.1),
  ];

  const home = [gkHome, atkLW, atkLB, atkCB, atkRB, atkRW, atkP];

  if (t > 0.72) {
    const celeb = buildGoalCelebrationOverlay(home, away, celebT, 1, 1.28 + stakesBoost);
    return {
      scene: 'goal_celebration',
      playType: 'wing_dive',
      sceneLabel: 'Wing Dive-In Finish',
      home: celeb.home,
      away: celeb.away,
      ballPos: celeb.ballPos,
      ballZ: celeb.ballZ,
      ballSpeed: 0.25,
      celebrationIntensity: clamp(1 - celebT * 0.35, 0.35, 1),
      goalImpactIntensity: celeb.goalImpactIntensity,
      goalImpactSide: 1,
      crowdExcitement: celeb.crowdExcitement,
      isTimeout: false,
      coachGesturePhase: 0.7,
    };
  }

  let ballU = atkLB.u;
  let ballV = atkLB.v;
  let ballZ = 0.34;
  let ballSpeed = 0.3;

  if (actionT < 0.24) {
    const p = smoothstep(actionT / 0.24);
    ballU = lerp(atkLB.u, atkCB.u, p);
    ballV = lerp(atkLB.v, atkCB.v, p);
    ballZ = 0.34 + Math.sin(p * Math.PI) * 0.15;
    ballSpeed = 0.45;
  } else if (actionT < 0.42) {
    const p = smoothstep((actionT - 0.24) / 0.18);
    ballU = lerp(atkCB.u, atkRB.u, p);
    ballV = lerp(atkCB.v, atkRB.v, p);
    ballZ = 0.35 + Math.sin(p * Math.PI) * 0.16;
    ballSpeed = 0.55;
  } else if (actionT < 0.56) {
    const p = smoothstep((actionT - 0.42) / 0.14);
    ballU = lerp(atkRB.u, atkRW.u, p);
    ballV = lerp(atkRB.v, atkRW.v, p);
    ballZ = 0.38 + Math.sin(p * Math.PI) * 0.2;
    ballSpeed = 0.65;
  } else if (actionT < 0.76) {
    // Wing holds ball high while twisting past keeper inside 6m!
    ballU = atkRW.u;
    ballV = atkRW.v - 0.04;
    ballZ = 0.54 + diveArc * 0.45;
    ballSpeed = 0.3;
  } else {
    // Twisting wrist flick inside the far corner
    const p = smoothstep((actionT - 0.76) / 0.24);
    ballU = lerp(atkRW.u, 1.03, p);
    ballV = lerp(atkRW.v, -0.08, p);
    ballZ = lerp(0.72, 0.24, p) + Math.sin(p * Math.PI) * 0.18;
    ballSpeed = 0.92;
  }

  return {
    scene: 'set_play',
    playType: 'wing_dive',
    sceneLabel: 'Wing Dive-In Finish',
    home,
    away,
    ballPos: [ballU, ballV],
    ballZ,
    ballSpeed,
    celebrationIntensity: 0,
    goalImpactIntensity: actionT > 0.96 ? (actionT - 0.96) / 0.04 : 0,
    goalImpactSide: actionT > 0.96 ? 1 : 0,
    crowdExcitement: clamp(0.48 + diveP * 0.55 + stakesBoost, 0.25, 1.5),
    isTimeout: false,
    coachGesturePhase: 0.3 + diveP * 0.35,
  };
}

/**
 * Play 3: Kempa Trick (In-Flight Alley-Oop!)
 * Backcourt passer lobs diagonally across the 6m zone while an airborne cutter catches
 * and fires in mid-air before touching the floor — maximum crowd eruption!
 */
function evalKempaTrick(t: number, stakesBoost: number): CourtPlayFrame {
  const actionT = clamp(t / 0.70, 0, 1);
  const celebT = t > 0.70 ? (t - 0.70) / 0.30 : 0;

  const lobStart = 0.36;
  const catchAt = 0.74;
  const cutRunP = smoothstep(clamp((actionT - 0.15) / 0.45, 0, 1));
  const flightP = clamp((actionT - 0.52) / 0.42, 0, 1);
  const flightArc = Math.sin(flightP * Math.PI);

  const gkHome = pose(-0.84, 0);
  const atkLW = pose(0.84, -0.82, 0, 0.15);
  const atkLB = pose(
    lerp(0.36, 0.52, smoothstep(clamp(actionT / 0.42, 0, 1))),
    lerp(-0.52, -0.36, smoothstep(clamp(actionT / 0.42, 0, 1))),
    actionT > 0.28 && actionT < 0.48 ? Math.sin(((actionT - 0.28) / 0.2) * Math.PI) * 0.28 : 0,
    actionT > 0.28 && actionT < 0.52 ? 0.95 : 0.15,
    { bodyPitch: 0.15, legStride: stride(actionT, 4, 0.5, 0.7) }
  );
  const atkCB = pose(0.34, -0.02, 0, 0.2);
  const atkRB = pose(0.42, 0.54, 0, 0.15);
  const atkP = pose(0.68, -0.22, 0, 0.1);

  // RW cuts hard from far corner across 6m and SOARS horizontally in mid-air to catch & bury the Kempa!
  const rwU = lerp(0.76, 0.85, cutRunP);
  const rwV = lerp(0.84, 0.08, smoothstep(clamp((actionT - 0.22) / 0.65, 0, 1)));
  const atkRW = pose(
    rwU,
    rwV,
    flightArc * 0.72,
    flightP > 0 ? clamp(0.45 + flightArc * 0.55, 0, 1) : 0.2,
    {
      leftArmRaise: flightArc * 0.9,
      bodyPitch: flightArc * 0.56,
      bodyRoll: flightArc * 0.44,
      legStride: flightP > 0 ? 0.1 : stride(actionT, 6, 1.1, 0.95),
    }
  );

  const away: CourtPlayerPose[] = [
    pose(0.92, lerp(-0.14, 0.12, clamp((actionT - 0.55) / 0.4, 0, 1)), flightArc * 0.25, flightArc * 0.8, {
      leftArmRaise: flightArc * 0.8,
      bodyRoll: -flightArc * 0.5,
    }),
    pose(0.74, -0.64),
    pose(0.68, -0.36),
    pose(0.66, -0.10),
    pose(0.68, 0.18),
    pose(0.71, 0.44),
    pose(0.76, 0.72),
  ];

  const home = [gkHome, atkLW, atkLB, atkCB, atkRB, atkRW, atkP];

  if (t > 0.70) {
    const celeb = buildGoalCelebrationOverlay(home, away, celebT, 1, 1.5);
    return {
      scene: 'goal_celebration',
      playType: 'kempa_trick',
      sceneLabel: 'Kempa Alley-Oop!',
      home: celeb.home,
      away: celeb.away,
      ballPos: celeb.ballPos,
      ballZ: celeb.ballZ,
      ballSpeed: celebT < 0.2 ? 0.8 : 0.25,
      celebrationIntensity: clamp(1 - celebT * 0.25, 0.45, 1),
      goalImpactIntensity: celeb.goalImpactIntensity,
      goalImpactSide: 1,
      crowdExcitement: clamp(celeb.crowdExcitement + stakesBoost * 0.5, 0.6, 1.5),
      isTimeout: false,
      coachGesturePhase: 0.95,
    };
  }

  let ballU = atkCB.u;
  let ballV = atkCB.v;
  let ballZ = 0.34;
  let ballSpeed = 0.3;

  if (actionT < lobStart) {
    const p = smoothstep(actionT / lobStart);
    ballU = lerp(atkCB.u, atkLB.u, p);
    ballV = lerp(atkCB.v, atkLB.v, p);
    ballZ = 0.34 + Math.sin(p * Math.PI) * 0.15;
    ballSpeed = 0.4;
  } else if (actionT < catchAt) {
    // High dramatic Kempa lob arcing diagonally over the 6m defense!
    const p = smoothstep((actionT - lobStart) / (catchAt - lobStart));
    ballU = lerp(atkLB.u, atkRW.u, p);
    ballV = lerp(atkLB.v, atkRW.v, p);
    ballZ = lerp(0.55, 0.92, p) + Math.sin(p * Math.PI) * 0.48;
    ballSpeed = 0.72;
  } else {
    // Mid-air Kempa catch-and-fire thunderbolt straight into net!
    const p = smoothstep((actionT - catchAt) / (1 - catchAt));
    ballU = lerp(atkRW.u, 1.03, p);
    ballV = lerp(atkRW.v, -0.06, p);
    ballZ = lerp(0.92, 0.46, p);
    ballSpeed = 1.0;
  }

  return {
    scene: 'set_play',
    playType: 'kempa_trick',
    sceneLabel: 'Kempa Alley-Oop!',
    home,
    away,
    ballPos: [ballU, ballV],
    ballZ,
    ballSpeed,
    celebrationIntensity: 0,
    goalImpactIntensity: actionT > 0.96 ? (actionT - 0.96) / 0.04 : 0,
    goalImpactSide: actionT > 0.96 ? 1 : 0,
    crowdExcitement: clamp(0.6 + flightArc * 0.78 + stakesBoost, 0.35, 1.5),
    isTimeout: false,
    coachGesturePhase: 0.4 + flightArc * 0.5,
  };
}

/**
 * Play 4: Pivot Screen & Spin
 * Line player (Pivot) plants a hard screen at 6m, seals the defender, spins into the pocket,
 * takes a crisp BOUNCE pass off the court, and finishes point-blank!
 */
function evalPivotScreenSpin(t: number, stakesBoost: number): CourtPlayFrame {
  const actionT = clamp(t / 0.72, 0, 1);
  const celebT = t > 0.72 ? (t - 0.72) / 0.28 : 0;

  const spinP = smoothstep(clamp((actionT - 0.42) / 0.28, 0, 1));
  const finishP = clamp((actionT - 0.70) / 0.26, 0, 1);
  const pivotJump = Math.sin(finishP * Math.PI) * 0.34;

  const gkHome = pose(-0.84, 0);
  const atkLW = pose(0.82, -0.82);
  const atkRW = pose(0.82, 0.82);
  const atkLB = pose(0.38, -0.46, 0, 0.15);
  const atkCB = pose(
    lerp(0.30, 0.52, smoothstep(clamp(actionT / 0.52, 0, 1))),
    lerp(0.06, -0.18, smoothstep(clamp(actionT / 0.52, 0, 1))),
    0,
    actionT > 0.45 && actionT < 0.65 ? 0.72 : 0.2,
    { bodyPitch: 0.24, legStride: stride(actionT, 4.2, 0.8, 0.75) }
  );
  const atkRB = pose(0.40, 0.48, 0, 0.15);

  // Pivot sets screen at (0.68, -0.14), seals defender, then SPINS 180° into (0.76, 0.06) for point-blank shot!
  const atkP = pose(
    lerp(0.67, 0.78, spinP),
    lerp(-0.14, 0.08, spinP),
    pivotJump,
    finishP > 0 ? clamp(finishP * 1.5, 0, 1) : 0.32,
    {
      yaw: lerp(Math.PI, 0, spinP),
      bodyPitch: finishP > 0 ? 0.48 * Math.sin(finishP * Math.PI) : 0.16,
      bodyRoll: spinP > 0.1 && spinP < 0.9 ? 0.25 : 0,
      legStride: stride(actionT, 3.8, 2.1, 0.55),
    }
  );

  const away: CourtPlayerPose[] = [
    pose(0.92, lerp(-0.04, 0.08, finishP), pivotJump * 0.4, finishP * 0.85, {
      leftArmRaise: finishP * 0.85,
      bodyRoll: finishP * 0.45,
    }),
    pose(0.75, -0.66),
    pose(0.69, -0.34),
    // Center defender gets sealed by Pivot's screen
    pose(lerp(0.66, 0.63, spinP), lerp(-0.12, -0.24, spinP), 0, 0.45),
    pose(0.68, 0.20 + spinP * 0.08),
    pose(0.71, 0.44),
    pose(0.76, 0.70),
  ];

  const home = [gkHome, atkLW, atkLB, atkCB, atkRB, atkRW, atkP];

  if (t > 0.72) {
    const celeb = buildGoalCelebrationOverlay(home, away, celebT, 1, 1.24 + stakesBoost);
    return {
      scene: 'goal_celebration',
      playType: 'pivot_screen_spin',
      sceneLabel: 'Pivot Screen & Spin',
      home: celeb.home,
      away: celeb.away,
      ballPos: celeb.ballPos,
      ballZ: celeb.ballZ,
      ballSpeed: 0.25,
      celebrationIntensity: clamp(1 - celebT * 0.35, 0.35, 1),
      goalImpactIntensity: celeb.goalImpactIntensity,
      goalImpactSide: 1,
      crowdExcitement: celeb.crowdExcitement,
      isTimeout: false,
      coachGesturePhase: 0.65,
    };
  }

  let ballU = atkCB.u;
  let ballV = atkCB.v;
  let ballZ = 0.3;
  let ballSpeed = 0.25;

  if (actionT < 0.46) {
    // CB dribbles hard off the pivot screen
    ballU = atkCB.u + 0.02;
    ballV = atkCB.v;
    ballZ = 0.14 + Math.abs(Math.sin(actionT * Math.PI * 10)) * 0.2;
    ballSpeed = 0.3;
  } else if (actionT < 0.70) {
    // Crisp bounce pass dipping straight onto the floor (ballZ -> 0.03) and popping into Pivot's hands!
    const p = (actionT - 0.46) / 0.24;
    ballU = lerp(atkCB.u, atkP.u, p);
    ballV = lerp(atkCB.v, atkP.v, p);
    ballZ = p < 0.55 ? lerp(0.32, 0.03, p / 0.55) : lerp(0.03, 0.42, (p - 0.55) / 0.45);
    ballSpeed = 0.72;
  } else {
    // Point-blank finish past keeper
    const p = smoothstep((actionT - 0.70) / 0.30);
    ballU = lerp(atkP.u, 1.03, p);
    ballV = lerp(atkP.v, 0.09, p);
    ballZ = lerp(0.46, 0.34, p) + Math.sin(p * Math.PI) * 0.14;
    ballSpeed = 0.92;
  }

  return {
    scene: 'set_play',
    playType: 'pivot_screen_spin',
    sceneLabel: 'Pivot Screen & Spin',
    home,
    away,
    ballPos: [ballU, ballV],
    ballZ,
    ballSpeed,
    celebrationIntensity: 0,
    goalImpactIntensity: actionT > 0.96 ? (actionT - 0.96) / 0.04 : 0,
    goalImpactSide: actionT > 0.96 ? 1 : 0,
    crowdExcitement: clamp(0.42 + spinP * 0.45 + stakesBoost, 0.2, 1.5),
    isTimeout: false,
    coachGesturePhase: 0.35 + spinP * 0.3,
  };
}

/**
 * Play 5: Fast-Break Counterattack
 * Home GK makes a sprawling save on an away shot, then fires a full-court outlet pass
 * to a sprinting wing for a 1-on-1 breakaway finish!
 */
function evalFastBreakCounter(t: number, stakesBoost: number): CourtPlayFrame {
  if (t < 0.26) {
    // Phase A: Away shot & sprawling Home GK kick-save!
    const st = t / 0.26;
    const shotP = smoothstep(clamp((st - 0.25) / 0.55, 0, 1));
    const saveSprawl = Math.sin(clamp((st - 0.52) / 0.45, 0, 1) * Math.PI);

    const home: CourtPlayerPose[] = [
      pose(-0.91, lerp(0, -0.14, shotP), saveSprawl * 0.22, saveSprawl, {
        leftArmRaise: saveSprawl * 0.95,
        bodyRoll: saveSprawl * 0.74,
      }),
      pose(-0.74, -0.72),
      pose(-0.68, -0.34),
      pose(-0.64, -0.06),
      pose(-0.66, 0.22),
      pose(-0.72, 0.70, 0, 0.2, { bodyPitch: 0.25, legStride: stride(st, 4, 0, 0.8) }),
      pose(-0.65, 0.04),
    ];

    const away: CourtPlayerPose[] = [
      pose(0.88, 0),
      pose(-0.78, -0.78),
      pose(-0.46, -0.38, Math.sin(clamp(st / 0.5, 0, 1) * Math.PI) * 0.32, st < 0.5 ? 0.9 : 0.1),
      pose(-0.38, 0.02),
      pose(-0.64, 0.16),
      pose(-0.44, 0.46),
      pose(-0.78, 0.78),
    ];

    const ballU = lerp(-0.46, -0.87, shotP);
    const ballV = lerp(-0.38, -0.11, shotP);
    const ballZ = 0.52 + Math.sin(shotP * Math.PI) * 0.22;

    return {
      scene: 'counter_transition',
      playType: 'fast_break',
      sceneLabel: 'GK Save & Counter!',
      home,
      away,
      ballPos: [ballU, ballV],
      ballZ,
      ballSpeed: shotP > 0.05 && shotP < 0.95 ? 0.9 : 0.25,
      celebrationIntensity: saveSprawl * 0.4,
      goalImpactIntensity: 0,
      goalImpactSide: 0,
      crowdExcitement: clamp(0.65 + saveSprawl * 0.55 + stakesBoost, 0.35, 1.5),
      isTimeout: false,
      coachGesturePhase: 0.55,
    };
  }

  // Phase B: Full-court GK outlet pass + sprinting wing 1-on-1 breakaway!
  const fbT = clamp((t - 0.26) / 0.52, 0, 1);
  const celebT = t > 0.78 ? (t - 0.78) / 0.22 : 0;
  const sprintP = smoothstep(fbT);
  const finishP = clamp((fbT - 0.72) / 0.26, 0, 1);
  const breakJump = Math.sin(finishP * Math.PI) * 0.48;

  const home: CourtPlayerPose[] = [
    pose(lerp(-0.91, -0.76, Math.min(1, fbT * 2.8)), lerp(-0.12, 0, sprintP), 0, fbT < 0.28 ? 0.95 : 0.1),
    pose(lerp(-0.74, 0.74, sprintP), lerp(-0.72, -0.78, sprintP), 0, 0.1, {
      bodyPitch: 0.28,
      legStride: stride(fbT, 6.5, 0.5, 0.95),
    }),
    pose(lerp(-0.68, 0.34, sprintP), lerp(-0.34, -0.44, sprintP), 0, 0, {
      bodyPitch: 0.22,
      legStride: stride(fbT, 5.5, 1.2, 0.8),
    }),
    pose(lerp(-0.64, 0.30, sprintP), lerp(-0.06, 0, sprintP), 0, 0, {
      bodyPitch: 0.22,
      legStride: stride(fbT, 5.5, 2.0, 0.8),
    }),
    pose(lerp(-0.66, 0.40, sprintP), lerp(0.22, 0.42, sprintP), 0, 0, {
      bodyPitch: 0.22,
      legStride: stride(fbT, 5.5, 2.8, 0.8),
    }),
    // Streaking Right Wing breaks free 1-on-1 against the keeper!
    pose(
      lerp(-0.68, 0.81, sprintP),
      lerp(0.68, 0.14, sprintP),
      breakJump,
      finishP > 0 ? clamp(finishP * 1.6, 0, 1) : 0.25,
      {
        bodyPitch: finishP > 0 ? 0.52 * Math.sin(finishP * Math.PI) : 0.34,
        bodyRoll: finishP > 0 ? -0.35 * Math.sin(finishP * Math.PI) : 0,
        legStride: finishP > 0 ? 0.2 : stride(fbT, 7.5, 0, 1.0),
      }
    ),
    pose(lerp(-0.65, 0.64, sprintP), lerp(0.04, -0.06, sprintP), 0, 0, {
      bodyPitch: 0.24,
      legStride: stride(fbT, 5.5, 3.6, 0.8),
    }),
  ];

  const recP = smoothstep(clamp((fbT - 0.12) / 0.88, 0, 1));
  const away: CourtPlayerPose[] = [
    pose(lerp(0.88, 0.84, finishP), lerp(0, 0.1, finishP), breakJump * 0.35, finishP * 0.9, {
      leftArmRaise: finishP * 0.9,
      bodyRoll: finishP * 0.42,
    }),
    pose(lerp(-0.74, 0.58, recP), lerp(-0.76, -0.62, recP), 0, 0, { bodyPitch: 0.26, legStride: stride(fbT, 6.2, 1, 0.9) }),
    pose(lerp(-0.46, 0.54, recP), lerp(-0.38, -0.30, recP), 0, 0, { bodyPitch: 0.26, legStride: stride(fbT, 6.2, 2, 0.9) }),
    pose(lerp(-0.38, 0.52, recP), lerp(0.02, -0.06, recP), 0, 0, { bodyPitch: 0.26, legStride: stride(fbT, 6.2, 3, 0.9) }),
    pose(lerp(-0.64, 0.56, recP), lerp(0.16, 0.18, recP), 0, 0, { bodyPitch: 0.26, legStride: stride(fbT, 6.2, 4, 0.9) }),
    pose(lerp(-0.44, 0.60, recP), lerp(0.46, 0.42, recP), 0, 0, { bodyPitch: 0.26, legStride: stride(fbT, 6.2, 5, 0.9) }),
    pose(lerp(-0.74, 0.64, recP), lerp(0.76, 0.64, recP), 0, 0, { bodyPitch: 0.26, legStride: stride(fbT, 6.2, 6, 0.9) }),
  ];

  if (t > 0.78) {
    const celeb = buildGoalCelebrationOverlay(home, away, celebT, 1, 1.38 + stakesBoost);
    return {
      scene: 'goal_celebration',
      playType: 'fast_break',
      sceneLabel: 'Fast-Break Counterattack',
      home: celeb.home,
      away: celeb.away,
      ballPos: celeb.ballPos,
      ballZ: celeb.ballZ,
      ballSpeed: 0.25,
      celebrationIntensity: clamp(1 - celebT * 0.3, 0.4, 1),
      goalImpactIntensity: celeb.goalImpactIntensity,
      goalImpactSide: 1,
      crowdExcitement: celeb.crowdExcitement,
      isTimeout: false,
      coachGesturePhase: 0.8,
    };
  }

  let ballU = -0.84;
  let ballV = -0.06;
  let ballZ = 0.36;
  let ballSpeed = 0.5;

  if (fbT < 0.36) {
    // High-arcing full-court GK outlet bomb into RW's stride!
    const p = smoothstep(fbT / 0.36);
    ballU = lerp(-0.84, home[5].u, p);
    ballV = lerp(-0.08, home[5].v, p);
    ballZ = 0.44 + Math.sin(p * Math.PI) * 0.72;
    ballSpeed = 0.92;
  } else if (fbT < 0.74) {
    const p = (fbT - 0.36) / 0.38;
    ballU = home[5].u + 0.03;
    ballV = home[5].v;
    ballZ = 0.22 + Math.abs(Math.sin(p * Math.PI * 5)) * 0.2;
    ballSpeed = 0.4;
  } else {
    const p = smoothstep((fbT - 0.74) / 0.26);
    ballU = lerp(home[5].u, 1.03, p);
    ballV = lerp(home[5].v, -0.07, p);
    ballZ = lerp(0.68, 0.28, p) + Math.sin(p * Math.PI) * 0.22;
    ballSpeed = 0.96;
  }

  return {
    scene: 'fast_break',
    playType: 'fast_break',
    sceneLabel: 'Fast-Break Counterattack',
    home,
    away,
    ballPos: [ballU, ballV],
    ballZ,
    ballSpeed,
    celebrationIntensity: 0,
    goalImpactIntensity: fbT > 0.96 ? (fbT - 0.96) / 0.04 : 0,
    goalImpactSide: fbT > 0.96 ? 1 : 0,
    crowdExcitement: clamp(0.7 + fbT * 0.52 + stakesBoost, 0.4, 1.5),
    isTimeout: false,
    coachGesturePhase: 0.5 + fbT * 0.4,
  };
}

/**
 * Play 6: 7-Meter Penalty Duel
 * All 12 other outfielders step cleanly behind the 9m dashed arc while the lone shooter
 * steps to the 7m mark, pump-fakes the keeper once, and rifles it into the corner!
 */
function evalSevenMeterPenalty(t: number, stakesBoost: number): CourtPlayFrame {
  const actionT = clamp(t / 0.72, 0, 1);
  const celebT = t > 0.72 ? (t - 0.72) / 0.28 : 0;

  // Pump-fake at 0.38..0.58, real release at 0.72..0.82
  const fakePulse =
    actionT > 0.35 && actionT < 0.60 ? Math.sin(((actionT - 0.35) / 0.25) * Math.PI) : 0;
  const firePulse = clamp((actionT - 0.64) / 0.22, 0, 1);
  const keeperFlinch = fakePulse * 0.14;

  // All teammates wait tense behind the 9m arc (u <= 0.44)
  const home: CourtPlayerPose[] = [
    pose(-0.84, 0),
    pose(0.42, -0.68),
    pose(0.38, -0.38),
    // Shooter standing squarely on the 7m penalty mark (u = 0.65, v = 0)
    pose(0.65, 0, 0, clamp(fakePulse * 0.88 + firePulse * 1.0, 0, 1), {
      bodyPitch: fakePulse * 0.22 + firePulse * 0.3,
      bodyRoll: fakePulse * 0.18 - firePulse * 0.14,
    }),
    pose(0.38, 0.36),
    pose(0.42, 0.68),
    pose(0.34, 0.12),
  ];

  // Away outfielders line up cleanly outside the 9m arc; GK encroaches to 4m line (u = 0.80)
  const away: CourtPlayerPose[] = [
    pose(
      lerp(0.90, 0.81, clamp(actionT / 0.68, 0, 1)),
      keeperFlinch - firePulse * 0.08,
      firePulse * 0.15,
      clamp(0.45 + fakePulse * 0.5 + firePulse * 0.55, 0, 1),
      {
        leftArmRaise: clamp(0.45 + fakePulse * 0.5 + firePulse * 0.55, 0, 1),
        bodyRoll: fakePulse * 0.38 - firePulse * 0.5,
      }
    ),
    pose(0.48, -0.78),
    pose(0.44, -0.52),
    pose(0.41, -0.22),
    pose(0.41, 0.22),
    pose(0.44, 0.52),
    pose(0.48, 0.78),
  ];

  if (t > 0.72) {
    const celeb = buildGoalCelebrationOverlay(home, away, celebT, 1, 1.38 + stakesBoost);
    return {
      scene: 'goal_celebration',
      playType: 'seven_meter_penalty',
      sceneLabel: '7m Penalty Duel',
      home: celeb.home,
      away: celeb.away,
      ballPos: celeb.ballPos,
      ballZ: celeb.ballZ,
      ballSpeed: 0.25,
      celebrationIntensity: clamp(1 - celebT * 0.3, 0.4, 1),
      goalImpactIntensity: celeb.goalImpactIntensity,
      goalImpactSide: 1,
      crowdExcitement: celeb.crowdExcitement,
      isTimeout: false,
      coachGesturePhase: 0.75,
    };
  }

  let ballU = 0.67;
  let ballV = 0.03;
  let ballZ = 0.46 + fakePulse * 0.24;
  let ballSpeed = 0.05;

  if (actionT < 0.26) {
    // Shooter bounces ball calmly twice on the 7m line
    ballZ = 0.14 + Math.abs(Math.sin((actionT / 0.26) * Math.PI * 2)) * 0.28;
  } else if (actionT > 0.76) {
    // Blistering 7m rifle past keeper's hip into far corner!
    const p = smoothstep((actionT - 0.76) / 0.24);
    ballU = lerp(0.67, 1.03, p);
    ballV = lerp(0.03, -0.10, p);
    ballZ = lerp(0.56, 0.30, p);
    ballSpeed = 1.0;
  }

  return {
    scene: 'set_play',
    playType: 'seven_meter_penalty',
    sceneLabel: '7m Penalty Duel',
    home,
    away,
    ballPos: [ballU, ballV],
    ballZ,
    ballSpeed,
    celebrationIntensity: 0,
    goalImpactIntensity: actionT > 0.96 ? (actionT - 0.96) / 0.04 : 0,
    goalImpactSide: actionT > 0.96 ? 1 : 0,
    // Crowd hushes in tense silence during windup before exploding!
    crowdExcitement: clamp(0.22 + (actionT > 0.76 ? 0.9 : 0) + stakesBoost * 0.3, 0.15, 1.5),
    isTimeout: false,
    coachGesturePhase: 0.2,
  };
}

/**
 * Play 7: 7-on-6 Empty-Net Overload
 * Home goalkeeper sprints off to the substitution bench for a 7th attacker overloading
 * the attack — alternating between wide overload finish and a dramatic full-court empty-net lob!
 */
function evalSevenOnSixOverload(
  t: number,
  emptyNetTurnover: boolean,
  stakesBoost: number
): CourtPlayFrame {
  const actionT = clamp(t / 0.72, 0, 1);
  const celebT = t > 0.72 ? (t - 0.72) / 0.28 : 0;

  // GK sprints to bench (-0.18, -0.94) while 7th attacker floods into the right pocket (0.48, 0.28)
  const subP = smoothstep(clamp(actionT / 0.32, 0, 1));
  const finishP = clamp((actionT - 0.66) / 0.30, 0, 1);
  const jump = Math.sin(finishP * Math.PI) * 0.42;

  const seventhAttacker = pose(
    lerp(-0.18, 0.66, smoothstep(clamp((actionT - 0.12) / 0.55, 0, 1))),
    lerp(-0.88, -0.28, smoothstep(clamp((actionT - 0.12) / 0.55, 0, 1))),
    0,
    0.25,
    {
      bodyPitch: 0.22,
      legStride: stride(actionT, 5, 0.4, 0.8),
      isEmptyNetAttacker: true,
    }
  );

  const atkLW = pose(0.84, -0.82, !emptyNetTurnover ? jump : 0, !emptyNetTurnover ? finishP : 0.1, {
    bodyPitch: !emptyNetTurnover ? jump * 0.9 : 0,
    bodyRoll: !emptyNetTurnover ? jump * 0.7 : 0,
  });
  const atkLB = pose(0.42, -0.56, 0, 0.2);
  const atkCB = pose(0.36, -0.06, 0, 0.3);
  const atkRB = pose(0.42, 0.50, 0, 0.25);
  const atkRW = pose(0.84, 0.84, 0, 0.15);
  const atkP = pose(0.68, 0.24, 0, 0.2);

  const away: CourtPlayerPose[] = [
    pose(0.92, lerp(0.08, -0.14, finishP), jump * 0.35, finishP * 0.7),
    pose(0.74, -0.66),
    pose(0.69, -0.34),
    pose(0.67, -0.08, 0, emptyNetTurnover && actionT > 0.52 ? 0.95 : 0.2),
    pose(0.68, 0.18),
    pose(0.71, 0.44),
    pose(0.75, 0.70),
  ];

  const home = [seventhAttacker, atkLW, atkLB, atkCB, atkRB, atkRW, atkP];

  if (t > 0.72) {
    const goalSide: -1 | 1 = emptyNetTurnover ? -1 : 1;
    const celeb = buildGoalCelebrationOverlay(
      home,
      away,
      celebT,
      goalSide,
      (emptyNetTurnover ? 0.95 : 1.32) + stakesBoost
    );
    return {
      scene: 'goal_celebration',
      playType: 'seven_on_six_overload',
      sceneLabel: emptyNetTurnover ? 'Empty-Net Turnover Lob!' : '7-on-6 Empty-Net Overload',
      home: celeb.home,
      away: celeb.away,
      ballPos: celeb.ballPos,
      ballZ: celeb.ballZ,
      ballSpeed: 0.3,
      celebrationIntensity: emptyNetTurnover ? 0.25 : clamp(1 - celebT * 0.3, 0.35, 1),
      goalImpactIntensity: celeb.goalImpactIntensity,
      goalImpactSide: goalSide,
      crowdExcitement: celeb.crowdExcitement,
      isTimeout: false,
      coachGesturePhase: 0.85,
    };
  }

  let ballU = atkCB.u;
  let ballV = atkCB.v;
  let ballZ = 0.34;
  let ballSpeed = 0.4;

  if (actionT < 0.30) {
    const p = smoothstep(actionT / 0.30);
    ballU = lerp(atkRB.u, atkCB.u, p);
    ballV = lerp(atkRB.v, atkCB.v, p);
    ballZ = 0.36 + Math.sin(p * Math.PI) * 0.14;
  } else if (actionT < 0.56) {
    const p = smoothstep((actionT - 0.30) / 0.26);
    if (emptyNetTurnover) {
      // Away center defender steals the pass!
      ballU = lerp(atkCB.u, away[3].u, p);
      ballV = lerp(atkCB.v, away[3].v, p);
      ballZ = 0.34 + Math.sin(p * Math.PI) * 0.14;
      ballSpeed = 0.65;
    } else {
      ballU = lerp(atkCB.u, atkLB.u, p);
      ballV = lerp(atkCB.v, atkLB.v, p);
      ballZ = 0.35 + Math.sin(p * Math.PI) * 0.15;
    }
  } else if (emptyNetTurnover) {
    // Dramatic full-court empty-net arc lob all the way into the unguarded left goal!
    const p = smoothstep((actionT - 0.56) / 0.44);
    ballU = lerp(away[3].u, -1.03, p);
    ballV = lerp(away[3].v, 0.0, p);
    ballZ = 0.42 + Math.sin(p * Math.PI) * 0.92;
    ballSpeed = 0.95;
  } else if (actionT < 0.74) {
    const p = smoothstep((actionT - 0.56) / 0.18);
    ballU = lerp(atkLB.u, atkLW.u, p);
    ballV = lerp(atkLB.v, atkLW.v, p);
    ballZ = 0.38 + Math.sin(p * Math.PI) * 0.18;
    ballSpeed = 0.65;
  } else {
    const p = smoothstep((actionT - 0.74) / 0.26);
    ballU = lerp(atkLW.u, 1.03, p);
    ballV = lerp(atkLW.v, 0.06, p);
    ballZ = lerp(0.65, 0.30, p) + Math.sin(p * Math.PI) * 0.16;
    ballSpeed = 0.95;
  }

  return {
    scene: emptyNetTurnover ? 'counter_transition' : 'set_play',
    playType: 'seven_on_six_overload',
    sceneLabel: emptyNetTurnover ? 'Empty-Net Turnover Lob!' : '7-on-6 Empty-Net Overload',
    home,
    away,
    ballPos: [ballU, ballV],
    ballZ,
    ballSpeed,
    celebrationIntensity: 0,
    goalImpactIntensity: actionT > 0.96 ? (actionT - 0.96) / 0.04 : 0,
    goalImpactSide: actionT > 0.96 ? (emptyNetTurnover ? -1 : 1) : 0,
    crowdExcitement: clamp(0.58 + subP * 0.35 + stakesBoost, 0.3, 1.5),
    isTimeout: false,
    coachGesturePhase: 0.65,
  };
}

/**
 * Play 8: Team Timeout Huddle
 * Both squads jog to their sideline benches and form tight circular huddles around their
 * gesturing 3D head coaches holding tactics clipboards while arena jumbotron / lights pulse.
 */
function evalTeamTimeout(t: number, stakesBoost: number): CourtPlayFrame {
  const jogIn = smoothstep(clamp(t / 0.26, 0, 1));
  const jogOut = smoothstep(clamp((t - 0.80) / 0.20, 0, 1));
  const huddleWeight = jogIn * (1 - jogOut);
  const moving = t < 0.26 || t > 0.80;

  // Home bench coach stands near (u = -0.17, v = -1.12); players form semi-circle facing coach!
  const homeStart: [number, number][] = [
    [-0.78, 0.0],
    [-0.18, -0.52],
    [-0.32, -0.26],
    [-0.08, -0.05],
    [-0.24, 0.22],
    [-0.10, 0.48],
    [-0.36, 0.04],
  ];
  const homeHuddle: [number, number][] = [
    [-0.34, -0.84],
    [-0.28, -0.74],
    [-0.22, -0.68],
    [-0.16, -0.66],
    [-0.10, -0.69],
    [-0.05, -0.76],
    [-0.18, -0.78],
  ];

  // Away bench coach stands near (u = +0.17, v = -1.12); away players huddle on right bench!
  const awayStart: [number, number][] = [
    [0.82, 0.0],
    [0.24, -0.50],
    [0.36, -0.24],
    [0.12, 0.02],
    [0.28, 0.24],
    [0.16, 0.50],
    [0.42, 0.06],
  ];
  const awayHuddle: [number, number][] = [
    [0.34, -0.84],
    [0.28, -0.74],
    [0.22, -0.68],
    [0.16, -0.66],
    [0.10, -0.69],
    [0.05, -0.76],
    [0.18, -0.78],
  ];

  const home = homeStart.map((start, idx) => {
    const hud = homeHuddle[idx];
    const u = lerp(start[0], hud[0], huddleWeight);
    const v = lerp(start[1], hud[1], huddleWeight);
    const coachU = -0.17;
    const coachV = -1.12;
    const yawToCoach = Math.atan2(coachV - v, coachU - u) + Math.PI / 2;
    return pose(u, v, 0, moving ? 0.05 : 0.14 * Math.abs(Math.sin(t * Math.PI * 4 + idx)), {
      yaw: huddleWeight > 0.5 ? yawToCoach : undefined,
      bodyPitch: huddleWeight > 0.5 ? 0.14 : 0.1,
      legStride: moving ? stride(t, 5, idx * 0.7, 0.65) : 0,
    });
  });

  const away = awayStart.map((start, idx) => {
    const hud = awayHuddle[idx];
    const u = lerp(start[0], hud[0], huddleWeight);
    const v = lerp(start[1], hud[1], huddleWeight);
    const coachU = 0.17;
    const coachV = -1.12;
    const yawToCoach = Math.atan2(coachV - v, coachU - u) + Math.PI / 2;
    return pose(u, v, 0, moving ? 0.05 : 0.12 * Math.abs(Math.sin(t * Math.PI * 4 + idx)), {
      yaw: huddleWeight > 0.5 ? yawToCoach : undefined,
      bodyPitch: huddleWeight > 0.5 ? 0.14 : 0.1,
      legStride: moving ? stride(t, 5, idx * 0.7 + 1, 0.65) : 0,
    });
  });

  // Ball sits neatly on the scorer's table / center circle during timeout
  return {
    scene: 'set_play',
    playType: 'team_timeout',
    sceneLabel: 'Team Timeout Huddle',
    home,
    away,
    ballPos: [0, lerp(-0.08, -0.92, huddleWeight)],
    ballZ: lerp(0.08, 0.28, huddleWeight),
    ballSpeed: 0,
    celebrationIntensity: 0,
    goalImpactIntensity: 0,
    goalImpactSide: 0,
    crowdExcitement: clamp(0.42 + Math.sin(t * Math.PI * 2) * 0.12 + stakesBoost * 0.4, 0.25, 0.95),
    isTimeout: true,
    coachGesturePhase: clamp(huddleWeight * (0.5 + 0.5 * Math.sin(t * Math.PI * 8)), 0, 1),
    showSpotlightIntensity: clamp(huddleWeight * 0.72, 0, 1),
  };
}

/**
 * Play 9: Arena Hype Huddle & Center-Court Light Show
 * Both squads break into center-half motivational huddles with arms raised while arena show spotlights sweep the court.
 */
function evalArenaHypeHuddle(t: number, stakesBoost: number): CourtPlayFrame {
  const gather = t < 0.2 ? smoothstep(t / 0.2) : t > 0.78 ? 1 - smoothstep((t - 0.78) / 0.22) : 1;
  const breakJump = t > 0.62 && t < 0.82 ? Math.sin(((t - 0.62) / 0.2) * Math.PI) : 0;

  const homeCenter: [number, number] = [-0.26, 0.02];
  const awayCenter: [number, number] = [0.26, -0.02];

  const home: CourtPlayerPose[] = Array.from({ length: 7 }, (_, idx) => {
    const ang = (idx / 7) * Math.PI * 2 + 0.2;
    const radU = lerp(0.28, 0.11, gather);
    const radV = lerp(0.46, 0.21, gather);
    const u = homeCenter[0] + Math.cos(ang) * radU;
    const v = homeCenter[1] + Math.sin(ang) * radV;
    const yawInward = Math.atan2(homeCenter[1] - v, homeCenter[0] - u) + Math.PI / 2;
    const arm = clamp(0.35 + breakJump * 0.65 + 0.18 * Math.abs(Math.sin(t * Math.PI * 6 + idx)), 0, 1);
    return pose(u, v, breakJump * 0.26, arm, {
      leftArmRaise: arm,
      yaw: gather > 0.35 ? yawInward : undefined,
      bodyPitch: gather > 0.4 && breakJump < 0.1 ? 0.18 : 0,
      isCelebrating: breakJump > 0.15,
    });
  });

  const away: CourtPlayerPose[] = Array.from({ length: 7 }, (_, idx) => {
    const ang = (idx / 7) * Math.PI * 2 + 0.5;
    const radU = lerp(0.28, 0.11, gather);
    const radV = lerp(0.46, 0.21, gather);
    const u = awayCenter[0] + Math.cos(ang) * radU;
    const v = awayCenter[1] + Math.sin(ang) * radV;
    const yawInward = Math.atan2(awayCenter[1] - v, awayCenter[0] - u) + Math.PI / 2;
    const arm = clamp(0.3 + breakJump * 0.6 + 0.15 * Math.abs(Math.sin(t * Math.PI * 6 + idx + 1)), 0, 1);
    return pose(u, v, breakJump * 0.22, arm, {
      leftArmRaise: arm,
      yaw: gather > 0.35 ? yawInward : undefined,
      bodyPitch: gather > 0.4 && breakJump < 0.1 ? 0.18 : 0,
      isCelebrating: breakJump > 0.15,
    });
  });

  return {
    scene: 'set_play',
    playType: 'arena_hype_huddle',
    sceneLabel: 'Arena Show · Team Huddles',
    home,
    away,
    ballPos: [0, 0],
    ballZ: 0.16,
    ballSpeed: 0,
    celebrationIntensity: clamp(breakJump * 0.7, 0, 1),
    goalImpactIntensity: 0,
    goalImpactSide: 0,
    crowdExcitement: clamp(0.68 + breakJump * 0.42 + stakesBoost * 0.5, 0.45, 1.35),
    isTimeout: true,
    coachGesturePhase: clamp(gather * (0.45 + 0.55 * Math.sin(t * Math.PI * 6)), 0, 1),
    showSpotlightIntensity: clamp(0.65 + gather * 0.35, 0, 1),
  };
}

export const HANDBALL_PLAY_ROTATION: HandballPlayType[] = [
  'backcourt_rocket',
  'wing_dive',
  'arena_hype_huddle',
  'kempa_trick',
  'pivot_screen_spin',
  'fast_break',
  'seven_meter_penalty',
  'seven_on_six_overload',
  'team_timeout',
];

/**
 * Master deterministic, frame-evaluated 3D Handball Play Choreographer.
 * Cycles seamlessly through all 7 signature handball possessions + Arena Hype Huddles & Team Timeouts,
 * scaling tempo for live simulation vs ambient matchday showcase.
 */
export function computeRichHandballFrame(
  tactic: string,
  elapsedSec: number,
  options: RichPlayOptions = {}
): CourtPlayFrame {
  const safeElapsed = Math.max(0, Number.isFinite(elapsedSec) ? elapsedSec : 0);
  const playDuration = options.isSimulatingLive ? 5.0 : 6.9;
  const totalPlayCount = HANDBALL_PLAY_ROTATION.length;
  const rawIndex = Math.floor(safeElapsed / playDuration);
  const cycleNum = Math.floor(rawIndex / totalPlayCount);
  const playIndex =
    options.forcedPlayIndex !== undefined
      ? ((Math.floor(options.forcedPlayIndex) % totalPlayCount) + totalPlayCount) % totalPlayCount
      : rawIndex % totalPlayCount;
  const localT = (safeElapsed % playDuration) / playDuration;

  const derbyBoost = options.isDerby ? 0.16 : 0;
  const rallyBoost = options.matchdayCall === 'rally_crowd' ? 0.15 : 0;
  const stakesBoost = clamp((options.stakesBoost ?? 0.12) + derbyBoost + rallyBoost, 0, 0.55);
  const attendanceScale = clamp(0.55 + (options.attendanceRatio ?? 0.75) * 0.55, 0.45, 1.15);

  let playType: HandballPlayType = HANDBALL_PLAY_ROTATION[playIndex];
  if (options.forcedPlayIndex === undefined) {
    if (options.liveEventCue === 'seven_meter') {
      playType = 'seven_meter_penalty';
    } else if (options.liveEventCue === 'timeout') {
      playType = 'team_timeout';
    } else if (options.liveEventCue === 'fast_break') {
      playType = 'fast_break';
    } else if (options.liveEventCue === 'kempa') {
      playType = 'kempa_trick';
    } else if (options.liveEventCue === 'trophy_win') {
      playType = 'arena_hype_huddle';
    } else if (options.liveEventCue === 'goal_home') {
      playType = rawIndex % 2 === 0 ? 'kempa_trick' : 'backcourt_rocket';
    } else if (options.liveEventCue === 'goal_away') {
      playType = 'fast_break';
    } else if (options.matchdayCall === 'powerplay_7v6' && rawIndex % 2 === 0) {
      playType = 'seven_on_six_overload';
    } else if (options.matchdayCall === 'rally_crowd' && rawIndex % 3 === 0) {
      playType = 'arena_hype_huddle';
    } else if (options.opponentPlaystyleId && rawIndex % 3 === 1) {
      if (options.opponentPlaystyleId === 'backcourt_bombers') playType = 'backcourt_rocket';
      else if (options.opponentPlaystyleId === 'fast_break_wingers') playType = 'wing_dive';
      else if (options.opponentPlaystyleId === 'pivot_dominance') playType = 'pivot_screen_spin';
      else if (options.opponentPlaystyleId === 'seven_on_six_grinders') playType = 'seven_on_six_overload';
    }
  }

  let frame: CourtPlayFrame;
  switch (playType) {
    case 'backcourt_rocket':
      frame = evalBackcourtRocket(localT, tactic, stakesBoost);
      break;
    case 'wing_dive':
      frame = evalWingDive(localT, stakesBoost);
      break;
    case 'arena_hype_huddle':
      frame = evalArenaHypeHuddle(localT, stakesBoost);
      break;
    case 'kempa_trick':
      frame = evalKempaTrick(localT, stakesBoost);
      break;
    case 'pivot_screen_spin':
      frame = evalPivotScreenSpin(localT, stakesBoost);
      break;
    case 'fast_break':
      frame = evalFastBreakCounter(localT, stakesBoost);
      break;
    case 'seven_meter_penalty':
      frame = evalSevenMeterPenalty(localT, stakesBoost);
      break;
    case 'seven_on_six_overload':
      frame = evalSevenOnSixOverload(
        localT,
        options.matchdayCall === 'powerplay_7v6' ? false : cycleNum % 2 === 1,
        stakesBoost
      );
      break;
    case 'team_timeout':
    default:
      frame = evalTeamTimeout(localT, stakesBoost);
      break;
  }

  // Aggressive 3-2-1 Press shifts active outfield defenders higher toward 9m
  let adjustedAway = frame.away;
  if (options.matchdayCall === 'press_321' && !frame.isTimeout && playType !== 'seven_meter_penalty') {
    adjustedAway = frame.away.map((p, idx) => {
      if (idx === 0) return p; // Keep GK in crease
      const pressPush = idx === 3 || idx === 4 ? -0.14 : -0.07;
      return {
        ...p,
        u: clamp(p.u + pressPush, -0.95, 0.95),
        armRaise: clamp(Math.max(p.armRaise, 0.45), 0, 1),
      };
    });
  }

  const isTrophyWin = options.liveEventCue === 'trophy_win';
  const extraCrowd = (options.isDerby ? 0.22 : 0) + (options.matchdayCall === 'rally_crowd' ? 0.25 : 0) + (isTrophyWin ? 0.45 : 0);
  const derivedShowSpotlight = clamp(
    Math.max(
      frame.showSpotlightIntensity ??
        clamp(frame.goalImpactIntensity * 0.95 + frame.celebrationIntensity * 0.65, 0, 1),
      isTrophyWin ? 1.0 : 0,
      options.isDerby ? 0.28 : 0,
      options.matchdayCall === 'rally_crowd' ? 0.34 : 0
    ),
    0,
    1
  );

  // Compute authentic Handball Two-Referee Pair (Court Referee at 9m trail + Goal-Line Referee near corner)
  const ballU = frame.ballPos[0];
  const ballV = frame.ballPos[1];
  const attackDir = ballU >= 0 ? 1 : -1;
  const isGoalConfirm = frame.goalImpactIntensity > 0.1 || frame.scene === 'goal_celebration';
  const isSevenMeter = playType === 'seven_meter_penalty' && !isGoalConfirm;
  const isPassiveWarning =
    (playType === 'backcourt_rocket' || playType === 'pivot_screen_spin') &&
    localT > 0.24 &&
    localT < 0.56 &&
    !frame.isTimeout;
  const isTwoMinPlay =
    (playType === 'seven_meter_penalty' && localT < 0.35) ||
    (playType === 'pivot_screen_spin' && localT > 0.62 && localT < 0.92);

  let refSignal: CourtRefereeSignal = 'none';
  if (frame.isTimeout) refSignal = 'timeout';
  else if (isTwoMinPlay) refSignal = 'two_min_suspension';
  else if (isSevenMeter) refSignal = 'seven_meter';
  else if (isPassiveWarning) refSignal = 'passive_play';
  else if (isGoalConfirm) refSignal = 'goal_confirmed';

  // Court referee trails behind the backcourt near the far/bench opposite side
  const courtRefU = frame.isTimeout
    ? -0.06
    : clamp(ballU - attackDir * 0.42, -0.58, 0.58);
  const courtRefV = frame.isTimeout
    ? -0.78
    : clamp(ballV * 0.28 + 0.68, 0.42, 0.88);
  const courtRefYaw = Math.atan2(ballU - courtRefU, ballV - courtRefV);

  // Goal-line referee glides along the active goal line near the corner crease
  const goalRefU = frame.isTimeout ? 0.14 : attackDir * 0.94;
  const goalRefV = frame.isTimeout ? -0.78 : clamp(ballV * 0.32 - 0.66, -0.88, -0.44);
  const goalRefYaw = Math.atan2(ballU - goalRefU, ballV - goalRefV);

  const signalRightArm =
    refSignal === 'passive_play'
      ? 0.95
      : refSignal === 'two_min_suspension'
        ? 0.92
        : refSignal === 'seven_meter'
          ? 0.82
          : refSignal === 'timeout'
            ? 0.85
            : refSignal === 'goal_confirmed'
              ? 0.78
              : 0.14;
  const signalLeftArm =
    refSignal === 'timeout' ? 0.85 : refSignal === 'goal_confirmed' ? 0.3 : 0.1;

  const referees: [CourtRefereePose, CourtRefereePose] = [
    {
      role: 'court',
      u: courtRefU,
      v: courtRefV,
      yaw: courtRefYaw,
      signal: refSignal,
      armRaise: signalRightArm,
      leftArmRaise: signalLeftArm,
      legStride: frame.isTimeout ? 0 : stride(localT, 3.2, 0.2, 0.45),
    },
    {
      role: 'goal_line',
      u: goalRefU,
      v: goalRefV,
      yaw: goalRefYaw,
      signal: refSignal,
      armRaise: refSignal === 'goal_confirmed' || refSignal === 'two_min_suspension' ? 0.9 : signalRightArm * 0.7,
      leftArmRaise: signalLeftArm,
      legStride: frame.isTimeout ? 0 : stride(localT, 2.4, 1.4, 0.32),
    },
  ];

  // Floor Moppers (Wischer) dart onto the 6m zones during Team Timeouts to wipe sweat & Harz resin!
  const mopActive = frame.isTimeout && playType === 'team_timeout';
  const mopBlend = mopActive ? Math.sin(clamp((localT - 0.12) / 0.76, 0, 1) * Math.PI) : 0;
  const mopSweep = Math.sin(localT * Math.PI * 10);
  const moppers: [CourtMopperPose, CourtMopperPose] = [
    {
      u: lerp(-0.88, -0.68 + mopSweep * 0.08, mopBlend),
      v: lerp(0.98, 0.14 + mopSweep * 0.26, mopBlend),
      yaw: mopActive ? Math.atan2(0.08, mopSweep >= 0 ? 1 : -1) : Math.PI,
      active: mopActive && mopBlend > 0.05,
      sweepPhase: mopSweep,
    },
    {
      u: lerp(0.88, 0.68 - mopSweep * 0.08, mopBlend),
      v: lerp(0.98, -0.14 - mopSweep * 0.26, mopBlend),
      yaw: mopActive ? Math.atan2(-0.08, mopSweep >= 0 ? -1 : 1) : Math.PI,
      active: mopActive && mopBlend > 0.05,
      sweepPhase: -mopSweep,
    },
  ];

  // Live 2-Minute Penalty Countdown State (illuminates scorer's table LEDs & 2-min ref signal)
  const twoMinActive =
    isTwoMinPlay ||
    playType === 'seven_on_six_overload' ||
    (playType === 'seven_meter_penalty' && localT < 0.72);
  const twoMinSuspension: TwoMinSuspensionState = {
    active: twoMinActive,
    side: twoMinActive ? (playType === 'seven_on_six_overload' ? -1 : 1) : 0,
    secondsLeft: twoMinActive ? Math.max(8, Math.round(120 - ((safeElapsed * 4.5) % 108))) : 0,
  };

  // Sprinting Goalkeeper visibly running off to the bench substitution zone during early 7v6 transition
  let sprintingKeeper: CourtPlayerPose | null = null;
  if (playType === 'seven_on_six_overload' && localT < 0.34) {
    const gkSubT = smoothstep(clamp(localT / 0.30, 0, 1));
    sprintingKeeper = pose(
      lerp(-0.88, -0.22, gkSubT),
      lerp(0.0, -0.95, gkSubT),
      0,
      0.32,
      {
        bodyPitch: 0.26,
        legStride: stride(localT, 7, 0.1, 0.95),
        yaw: Math.atan2(0.66, -0.95),
      }
    );
  }

  return {
    ...frame,
    away: adjustedAway,
    celebrationIntensity: isTrophyWin ? Math.max(frame.celebrationIntensity, 0.95) : frame.celebrationIntensity,
    crowdExcitement: clamp(frame.crowdExcitement * attendanceScale + extraCrowd, 0.1, 1.5),
    showSpotlightIntensity: derivedShowSpotlight,
    referees,
    moppers,
    twoMinSuspension,
    sprintingKeeper,
  };
}

/**
 * Legacy 4-scene loop API (retained for backwards compatibility with existing unit tests).
 */
export function computeCourtPlayFrame(tactic: string, rawPhase: number): CourtPlayFrame {
  const phase = ((rawPhase % 1) + 1) % 1;
  const lowerTactic = (tactic || '').toLowerCase();
  const isFastBreakTactic = lowerTactic.includes('fast');
  const is7v6 = lowerTactic.includes('7v6');
  const is51 = lowerTactic.includes('5-1') || lowerTactic.includes('5:1');
  const is321 = lowerTactic.includes('3-2-1') || lowerTactic.includes('3:2:1');

  if (phase < 0.3) {
    const t = phase / 0.3;
    const swing = Math.sin(t * Math.PI * 2);
    const surge = Math.max(0, Math.sin((t - 0.5) * Math.PI * 2));
    const shootT = clamp((t - 0.72) / 0.24, 0, 1);
    const shooterJump = Math.sin(shootT * Math.PI) * 0.22;

    const gkHome = pose(is7v6 ? 0.14 : -0.79, is7v6 ? -0.58 : swing * 0.12, 0, 0);
    const atkLW = pose(0.81, -0.82 + surge * 0.08, 0, 0);
    const atkRW = pose(
      0.82,
      0.82 - surge * 0.08,
      isFastBreakTactic ? shooterJump * 0.6 : 0,
      isFastBreakTactic ? shootT : 0
    );
    const atkP = pose(0.69 + surge * 0.05, swing * 0.24, 0, 0);
    const atkLB = pose(0.36 + (swing > 0 ? 0.09 : 0) + surge * 0.12, -0.46 + swing * 0.08, 0, 0);
    const atkCB = pose(0.32 + surge * 0.12, swing * 0.11, 0, 0);
    const atkRB = pose(
      0.38 + (swing < 0 ? 0.09 : 0) + shootT * 0.26,
      0.44 + swing * 0.07 - shootT * 0.18,
      isFastBreakTactic ? 0 : shooterJump,
      isFastBreakTactic ? 0 : shootT * 0.9
    );

    const defShift = swing * 0.11;
    const away: CourtPlayerPose[] = [
      pose(0.92, lerp(swing * 0.14, 0.06, shootT), shooterJump * 0.35, shootT * 0.5),
      pose(0.76, -0.68 + defShift * 0.5),
      pose(is321 ? 0.62 : 0.71, -0.35 + defShift),
      pose(is51 ? 0.51 : is321 ? 0.48 : 0.68, -0.07 + defShift),
      pose(0.69, 0.17 + defShift),
      pose(is321 ? 0.62 : 0.71, 0.42 + defShift),
      pose(0.76, 0.7 + defShift * 0.5),
    ];

    let ballU = atkCB.u;
    let ballV = atkCB.v;
    let ballZ = 0.34 + Math.abs(Math.sin(t * Math.PI * 6)) * 0.12;

    if (t < 0.26) {
      const p = smoothstep(t / 0.26);
      ballU = lerp(atkCB.u, atkLB.u, p);
      ballV = lerp(atkCB.v, atkLB.v, p);
    } else if (t < 0.5) {
      const p = smoothstep((t - 0.26) / 0.24);
      ballU = lerp(atkLB.u, atkCB.u, p);
      ballV = lerp(atkLB.v, atkCB.v, p);
    } else if (t < 0.74) {
      const p = smoothstep((t - 0.5) / 0.24);
      const target = isFastBreakTactic ? atkRW : atkRB;
      ballU = lerp(atkCB.u, target.u, p);
      ballV = lerp(atkCB.v, target.v, p);
    } else {
      const p = smoothstep((t - 0.74) / 0.26);
      const shooter = isFastBreakTactic ? atkRW : atkRB;
      ballU = lerp(shooter.u, 1.02, p);
      ballV = lerp(shooter.v, 0.06, p);
      ballZ = lerp(0.54, 0.28, p) + Math.sin(p * Math.PI) * 0.36;
    }

    return {
      scene: 'set_play',
      playType: 'backcourt_rocket',
      sceneLabel: 'Set-Play Attack',
      home: [gkHome, atkLW, atkLB, atkCB, atkRB, atkRW, atkP],
      away,
      ballPos: [ballU, ballV],
      ballZ,
      ballSpeed: t >= 0.74 ? 0.95 : 0.35,
      celebrationIntensity: 0,
      goalImpactIntensity: t > 0.95 ? (t - 0.95) / 0.05 : 0,
      goalImpactSide: t > 0.95 ? 1 : 0,
      crowdExcitement: 0.55 + shootT * 0.4,
      isTimeout: false,
      coachGesturePhase: 0.25,
    };
  }

  if (phase < 0.48) {
    const t = (phase - 0.3) / 0.18;
    const huddleEase = smoothstep(Math.min(1, t * 1.6));
    const retreatEase = smoothstep(clamp((t - 0.25) / 0.75, 0, 1));
    const jumpA = Math.abs(Math.sin(t * Math.PI * 4)) * 0.16;
    const jumpB = Math.abs(Math.sin((t + 0.12) * Math.PI * 4)) * 0.15;
    const armWave = 0.8 + 0.2 * Math.abs(Math.sin(t * Math.PI * 4));

    const home: CourtPlayerPose[] = [
      pose(-0.78, 0.0, jumpB * 0.4, 0.85, { leftArmRaise: 0.85, isCelebrating: true }),
      pose(lerp(0.81, 0.44, huddleEase), lerp(-0.82, -0.22, huddleEase), jumpB * 0.5, armWave, {
        leftArmRaise: armWave,
        isCelebrating: true,
      }),
      pose(lerp(0.42, 0.32, huddleEase), lerp(-0.44, -0.14, huddleEase), jumpA * 0.7, armWave, {
        leftArmRaise: armWave,
        isCelebrating: true,
      }),
      pose(lerp(0.38, 0.46, huddleEase), lerp(0.05, 0.02, huddleEase), jumpA, 1, {
        leftArmRaise: 1,
        isCelebrating: true,
      }),
      pose(lerp(0.62, 0.56, huddleEase), lerp(0.24, 0.11, huddleEase), jumpB, 1, {
        leftArmRaise: 1,
        isCelebrating: true,
      }),
      pose(lerp(0.76, 0.52, huddleEase), lerp(0.74, 0.22, huddleEase), jumpA * 0.85, armWave, {
        leftArmRaise: armWave,
        isCelebrating: true,
      }),
      pose(lerp(0.68, 0.48, huddleEase), lerp(0.18, -0.09, huddleEase), jumpB * 0.9, 1, {
        leftArmRaise: 1,
        isCelebrating: true,
      }),
    ];

    const away: CourtPlayerPose[] = [
      pose(0.9, lerp(0.06, 0.0, retreatEase), 0, 0),
      pose(lerp(0.76, 0.26, retreatEase), lerp(-0.66, -0.48, retreatEase)),
      pose(lerp(0.7, 0.18, retreatEase), lerp(-0.34, -0.24, retreatEase)),
      pose(lerp(0.66, 0.04, retreatEase), lerp(-0.08, 0.0, retreatEase)),
      pose(lerp(0.68, 0.14, retreatEase), lerp(0.18, 0.26, retreatEase)),
      pose(lerp(0.7, 0.22, retreatEase), lerp(0.42, 0.52, retreatEase)),
      pose(lerp(0.76, 0.3, retreatEase), lerp(0.7, 0.74, retreatEase)),
    ];

    let ballU = 1.03;
    let ballV = 0.05;
    let ballZ = 0.16 + Math.abs(Math.sin(t * Math.PI * 3)) * 0.06 * (1 - t);
    if (t > 0.42) {
      const passT = smoothstep((t - 0.42) / 0.58);
      ballU = lerp(0.92, 0.04, passT);
      ballV = lerp(0.04, 0.0, passT);
      ballZ = 0.32 + Math.sin(passT * Math.PI) * 0.38;
    }

    return {
      scene: 'goal_celebration',
      playType: 'backcourt_rocket',
      sceneLabel: 'Goal Celebration',
      home,
      away,
      ballPos: [ballU, ballV],
      ballZ,
      ballSpeed: 0.2,
      celebrationIntensity: clamp(1 - t * 0.35, 0.35, 1),
      goalImpactIntensity: t < 0.35 ? 1 - t / 0.35 : 0,
      goalImpactSide: 1,
      crowdExcitement: clamp(1.3 - t * 0.35, 0.7, 1.4),
      isTimeout: false,
      coachGesturePhase: 0.75,
    };
  }

  if (phase < 0.72) {
    const t = (phase - 0.48) / 0.24;
    const push = smoothstep(Math.min(1, t * 1.25));
    const shotT = clamp((t - 0.68) / 0.26, 0, 1);
    const shooterJump = Math.sin(shotT * Math.PI) * 0.2;

    const home: CourtPlayerPose[] = [
      pose(-0.91, lerp(0.0, -0.14, shotT), shooterJump * 0.4, shotT * 0.85),
      pose(lerp(0.42, -0.74, push), lerp(-0.22, -0.68, push)),
      pose(lerp(0.32, -0.68, push), lerp(-0.14, -0.34, push)),
      pose(lerp(0.44, -0.58, push), lerp(0.02, -0.06, push)),
      pose(lerp(0.52, -0.66, push), lerp(0.12, 0.24, push)),
      pose(lerp(0.48, -0.74, push), lerp(0.24, 0.66, push)),
      pose(lerp(0.46, -0.64, push), lerp(-0.08, 0.06, push)),
    ];

    const atkRunnerU = lerp(0.04, -0.44, push);
    const wingRunnerU = lerp(0.22, -0.78, push);
    const away: CourtPlayerPose[] = [
      pose(0.88, 0.0),
      pose(wingRunnerU, lerp(-0.48, -0.76, push)),
      pose(lerp(0.18, -0.42, push), lerp(-0.24, -0.46, push), shooterJump, shotT * 0.85),
      pose(atkRunnerU, lerp(0.0, -0.08, push)),
      pose(lerp(0.14, -0.66, push), lerp(0.26, 0.18, push)),
      pose(lerp(0.22, -0.46, push), lerp(0.52, 0.48, push)),
      pose(lerp(0.3, -0.76, push), lerp(0.74, 0.78, push)),
    ];

    let ballU = away[3].u;
    let ballV = away[3].v;
    let ballZ = 0.34;
    if (t < 0.36) {
      const p = smoothstep(t / 0.36);
      ballU = lerp(0.04, away[3].u, p);
      ballV = lerp(0.0, away[3].v, p);
      ballZ = 0.35 + Math.abs(Math.sin(p * Math.PI * 3)) * 0.14;
    } else if (t < 0.68) {
      const p = smoothstep((t - 0.36) / 0.32);
      ballU = lerp(away[3].u, away[2].u, p);
      ballV = lerp(away[3].v, away[2].v, p);
      ballZ = 0.36 + Math.sin(p * Math.PI) * 0.18;
    } else {
      const p = smoothstep((t - 0.68) / 0.32);
      ballU = lerp(away[2].u, -0.88, p);
      ballV = lerp(away[2].v, -0.08, p);
      ballZ = 0.5 + Math.sin(p * Math.PI) * 0.28;
    }

    return {
      scene: 'counter_transition',
      playType: 'fast_break',
      sceneLabel: 'Defensive Transition',
      home,
      away,
      ballPos: [ballU, ballV],
      ballZ,
      ballSpeed: t >= 0.68 ? 0.85 : 0.4,
      celebrationIntensity: 0,
      goalImpactIntensity: 0,
      goalImpactSide: 0,
      crowdExcitement: 0.5 + shotT * 0.5,
      isTimeout: false,
      coachGesturePhase: 0.45,
    };
  }

  const t = (phase - 0.72) / 0.28;
  const outletT = clamp(t / 0.35, 0, 1);
  const sprintT = smoothstep(t);
  const finishT = clamp((t - 0.74) / 0.24, 0, 1);
  const breakJump = Math.sin(finishT * Math.PI) * 0.24;

  const home: CourtPlayerPose[] = [
    pose(lerp(-0.9, -0.78, Math.min(1, t * 2.5)), lerp(-0.08, 0.0, sprintT), 0, outletT < 0.8 ? 0.6 : 0),
    pose(lerp(-0.74, 0.8, sprintT), lerp(-0.68, -0.8, sprintT)),
    pose(lerp(-0.68, 0.36, sprintT), lerp(-0.34, -0.45, sprintT)),
    pose(lerp(-0.58, 0.32, sprintT), lerp(-0.06, 0.0, sprintT)),
    pose(lerp(-0.66, 0.42, sprintT), lerp(0.24, 0.44, sprintT)),
    pose(
      lerp(-0.7, 0.79, sprintT),
      lerp(0.66, 0.32 + Math.sin(sprintT * Math.PI) * 0.14, sprintT),
      breakJump,
      finishT * 0.9
    ),
    pose(lerp(-0.64, 0.68, sprintT), lerp(0.06, -0.08, sprintT)),
  ];

  const recoverT = smoothstep(clamp((t - 0.08) / 0.92, 0, 1));
  const away: CourtPlayerPose[] = [
    pose(0.91, lerp(0.0, 0.1, finishT), breakJump * 0.35, finishT * 0.55),
    pose(lerp(-0.64, 0.74, recoverT), lerp(-0.6, -0.66, recoverT)),
    pose(lerp(-0.42, 0.68, recoverT), lerp(-0.44, -0.34, recoverT)),
    pose(lerp(-0.44, 0.62, recoverT), lerp(-0.08, -0.06, recoverT)),
    pose(lerp(-0.64, 0.66, recoverT), lerp(0.18, 0.18, recoverT)),
    pose(lerp(-0.46, 0.69, recoverT), lerp(0.48, 0.42, recoverT)),
    pose(lerp(-0.74, 0.75, recoverT), lerp(0.76, 0.68, recoverT)),
  ];

  let ballU = -0.85;
  let ballV = -0.05;
  let ballZ = 0.36;

  if (t < 0.35) {
    const p = smoothstep(t / 0.35);
    ballU = lerp(-0.85, home[5].u, p);
    ballV = lerp(-0.05, home[5].v, p);
    ballZ = 0.45 + Math.sin(p * Math.PI) * 0.58;
  } else if (t < 0.74) {
    const p = (t - 0.35) / 0.39;
    ballU = home[5].u + 0.02;
    ballV = home[5].v;
    ballZ = 0.25 + Math.abs(Math.sin(p * Math.PI * 5)) * 0.18;
  } else {
    const p = smoothstep((t - 0.74) / 0.26);
    ballU = lerp(home[5].u, 0.98, p);
    ballV = lerp(home[5].v, 0.04, p);
    ballZ = lerp(0.56, 0.26, p) + Math.sin(p * Math.PI) * 0.32;
  }

  return {
    scene: 'fast_break',
    playType: 'fast_break',
    sceneLabel: 'Fast-Break Transition',
    home,
    away,
    ballPos: [ballU, ballV],
    ballZ,
    ballSpeed: t < 0.35 || t >= 0.74 ? 0.92 : 0.45,
    celebrationIntensity: 0,
    goalImpactIntensity: t > 0.96 ? (t - 0.96) / 0.04 : 0,
    goalImpactSide: t > 0.96 ? 1 : 0,
    crowdExcitement: 0.7 + t * 0.45,
    isTimeout: false,
    coachGesturePhase: 0.6,
  };
}
