export type MatchdayCallId = 'balanced' | 'powerplay_7v6' | 'press_321' | 'rally_crowd';

export interface MatchdayCallSpec {
  id: MatchdayCallId;
  label: string;
  shortLabel: string;
  icon: string;
  tagline: string;
  tradeoffHint: string;
  ovrDeltaHome: number;
  ovrDeltaAway: number;
  gfMultiplier: number;
  gaMultiplier: number;
  moraleDelta: number;
  attendanceBoostPct: number;
  atmosphereBoost: number;
}

export const MATCHDAY_CALL_LIST: MatchdayCallSpec[] = [
  {
    id: 'balanced',
    label: 'Balanced Plan',
    shortLabel: 'Balanced',
    icon: 'fa-scale-balanced',
    tagline: 'Steady tactical structure with zero conditioning risk.',
    tradeoffHint: 'Steady tempo · Zero fatigue',
    ovrDeltaHome: 0,
    ovrDeltaAway: 0,
    gfMultiplier: 1.0,
    gaMultiplier: 1.0,
    moraleDelta: 0,
    attendanceBoostPct: 0,
    atmosphereBoost: 0,
  },
  {
    id: 'powerplay_7v6',
    label: '7v6 Power Play',
    shortLabel: '7v6 Attack',
    icon: 'fa-bolt',
    tagline: 'Pull the keeper in possession for an extra court attacker.',
    tradeoffHint: '+2 OVR Attack · +8% GF / Risk +7% GA',
    ovrDeltaHome: 1.5,
    ovrDeltaAway: 1.5,
    gfMultiplier: 1.08,
    gaMultiplier: 1.07,
    moraleDelta: -2,
    attendanceBoostPct: 4,
    atmosphereBoost: 0.14,
  },
  {
    id: 'press_321',
    label: '3-2-1 High Press',
    shortLabel: '3-2-1 Press',
    icon: 'fa-shield-halved',
    tagline: 'Disrupt passing lanes with an aggressive high defensive wall.',
    tradeoffHint: '-8% Goals Against · Risk -4% GF & fatigue',
    ovrDeltaHome: 1.0,
    ovrDeltaAway: 1.2,
    gfMultiplier: 0.96,
    gaMultiplier: 0.92,
    moraleDelta: -4,
    attendanceBoostPct: 2,
    atmosphereBoost: 0.12,
  },
  {
    id: 'rally_crowd',
    label: 'Rally the Arena',
    shortLabel: 'Rally Fans',
    icon: 'fa-fire',
    tagline: 'Unleash the home cauldron and spark locker-room fire.',
    tradeoffHint: '+1.8 Home OVR · +6 Morale · +10% Buzz',
    ovrDeltaHome: 1.8,
    ovrDeltaAway: 0.4,
    gfMultiplier: 1.03,
    gaMultiplier: 1.02,
    moraleDelta: 6,
    attendanceBoostPct: 10,
    atmosphereBoost: 0.24,
  },
];

export const MATCHDAY_CALL_MAP: Record<MatchdayCallId, MatchdayCallSpec> = {
  balanced: MATCHDAY_CALL_LIST[0],
  powerplay_7v6: MATCHDAY_CALL_LIST[1],
  press_321: MATCHDAY_CALL_LIST[2],
  rally_crowd: MATCHDAY_CALL_LIST[3],
};

export function resolveMatchdayCallSpec(callId?: string | null): MatchdayCallSpec {
  if (callId && callId in MATCHDAY_CALL_MAP) {
    return MATCHDAY_CALL_MAP[callId as MatchdayCallId];
  }
  return MATCHDAY_CALL_MAP.balanced;
}

export interface AppliedMatchdayCallModifiers {
  ovrDelta: number;
  moraleDelta: number;
  gfMultiplier: number;
  gaMultiplier: number;
  attendanceMultiplier: number;
  atmosphereBoost: number;
  summaryTag: string | null;
}

export function applyMatchdayCallModifiers(params: {
  callId?: string | null;
  isHome: boolean;
  isDerby?: boolean;
}): AppliedMatchdayCallModifiers {
  const spec = resolveMatchdayCallSpec(params.callId);
  const derbyBonus = params.isDerby && spec.id === 'rally_crowd' ? 0.6 : 0;
  const ovrDelta = Number(
    ((params.isHome ? spec.ovrDeltaHome : spec.ovrDeltaAway) + derbyBonus).toFixed(2)
  );
  return {
    ovrDelta,
    moraleDelta: spec.moraleDelta,
    gfMultiplier: spec.gfMultiplier,
    gaMultiplier: spec.gaMultiplier,
    attendanceMultiplier: Number((1 + spec.attendanceBoostPct / 100).toFixed(3)),
    atmosphereBoost: Number((spec.atmosphereBoost + (params.isDerby ? 0.14 : 0)).toFixed(3)),
    summaryTag: spec.id === 'balanced' ? null : spec.label,
  };
}

interface HistoricDerbyEntry {
  name: string;
  clubA: string[];
  clubB: string[];
}

const HISTORIC_HANDBALL_DERBIES: HistoricDerbyEntry[] = [
  { name: 'Nordderby', clubA: ['kiel', 'thw'], clubB: ['flensburg', 'sg flensburg'] },
  { name: 'Ostderby', clubA: ['magdeburg'], clubB: ['leipzig', 'dhfk', 'berlin', 'fuchse', 'füchse', 'eisenach'] },
  { name: 'Rhein-Main Derby', clubA: ['rhein-neckar', 'lowen', 'löwen'], clubB: ['melsungen', 'wetzlar', 'goppingen', 'göppingen'] },
  { name: 'El Clásico Handball', clubA: ['barca', 'barça', 'barcelona'], clubB: ['granollers', 'bidasoa', 'ademar'] },
  { name: 'Le Classique', clubA: ['paris', 'psg'], clubB: ['nantes', 'montpellier'] },
  { name: 'Hungarian Super Derby', clubA: ['veszprem', 'veszprém'], clubB: ['szeged', 'pick szeged'] },
  { name: 'Holy War (Święta Wojna)', clubA: ['kielce', 'industria'], clubB: ['plock', 'płock', 'wisla', 'wisła'] },
  { name: 'Danish Title Derby', clubA: ['aalborg'], clubB: ['gog', 'skjern', 'bjerringbro'] },
  { name: 'Oslo-Elverum Clash', clubA: ['kolstad'], clubB: ['elverum'] },
  { name: 'Swedish Classic', clubA: ['kristianstad'], clubB: ['ystads', 'savehof', 'sävehof'] },
  { name: 'Balkan Derby', clubA: ['zagreb'], clubB: ['nexe'] },
  { name: 'Portuguese Classic', clubA: ['sporting'], clubB: ['porto', 'benfica'] },
];

function normalizeClubToken(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function detectHandballDerbyName(
  clubName: string,
  opponentName: string,
  declaredRivalName?: string | null
): string | null {
  const a = normalizeClubToken(clubName || '');
  const b = normalizeClubToken(opponentName || '');
  if (!a || !b || a === b) return null;

  for (const derby of HISTORIC_HANDBALL_DERBIES) {
    const aInFirst = derby.clubA.some((tok) => a.includes(normalizeClubToken(tok)));
    const bInSecond = derby.clubB.some((tok) => b.includes(normalizeClubToken(tok)));
    const bInFirst = derby.clubA.some((tok) => b.includes(normalizeClubToken(tok)));
    const aInSecond = derby.clubB.some((tok) => a.includes(normalizeClubToken(tok)));
    if ((aInFirst && bInSecond) || (bInFirst && aInSecond)) {
      return derby.name;
    }
  }

  if (declaredRivalName) {
    const r = normalizeClubToken(declaredRivalName);
    if (r && (b.includes(r) || r.includes(b))) {
      return 'Fierce Rivalry Derby';
    }
  }

  return null;
}

export interface MatchdayStakesContext {
  headline: string;
  subline: string;
  isDerby: boolean;
  stakesIntensity: number; // 0.05..0.55 fed directly into 3D Arena atmosphere!
  tone: 'neutral' | 'derby' | 'title' | 'relegation' | 'dynasty';
}

export function resolveMatchdayStakesContext(input: {
  clubName: string;
  opponentName: string;
  declaredRivalName?: string | null;
  userRank?: number;
  opponentRank?: number;
  leagueSize?: number;
  tier?: number;
  isFirstHalf: boolean;
  hasSupercup?: boolean;
  consecutiveTitles?: number;
  trophyDrought?: number;
  boardTargetPos?: number;
}): MatchdayStakesContext {
  const derbyName = detectHandballDerbyName(
    input.clubName,
    input.opponentName,
    input.declaredRivalName
  );
  const rank = input.userRank ?? 0;
  const oppRank = input.opponentRank ?? 0;
  const leagueSize = Math.max(8, input.leagueSize ?? 18);
  const tier = input.tier ?? 1;

  if (input.hasSupercup) {
    return {
      headline: 'Silverware Opener',
      subline: 'Supercup trophy on the line before league play',
      isDerby: Boolean(derbyName),
      stakesIntensity: 0.42,
      tone: 'title',
    };
  }

  if (derbyName) {
    return {
      headline: derbyName,
      subline: input.isFirstHalf
        ? 'High-voltage rivalry clash · Crowd fire amplified'
        : '2nd-half derby decider · Double bragging rights',
      isDerby: true,
      stakesIntensity: 0.44,
      tone: 'derby',
    };
  }

  if (rank > 0 && rank <= 2 && oppRank > 0 && oppRank <= 4) {
    return {
      headline: tier === 1 ? 'Title Six-Pointer' : 'Promotion Six-Pointer',
      subline: `#${rank} vs #${oppRank} · Direct summit battle`,
      isDerby: false,
      stakesIntensity: 0.38,
      tone: 'title',
    };
  }

  if (!input.isFirstHalf && rank >= leagueSize - 3) {
    return {
      headline: 'Survival Battle',
      subline: `Sitting #${rank} · Every 2nd-half point counts`,
      isDerby: false,
      stakesIntensity: 0.34,
      tone: 'relegation',
    };
  }

  if ((input.consecutiveTitles || 0) >= 2 && tier === 1) {
    return {
      headline: `${input.consecutiveTitles}x Defending Dynasty`,
      subline: 'Every challenger is hunting your crown',
      isDerby: false,
      stakesIntensity: 0.30,
      tone: 'dynasty',
    };
  }

  if (!input.isFirstHalf && input.boardTargetPos && rank > input.boardTargetPos) {
    return {
      headline: '2nd-Half Turnaround',
      subline: `Currently #${rank} · Board demands Top ${input.boardTargetPos}`,
      isDerby: false,
      stakesIntensity: 0.28,
      tone: 'derby',
    };
  }

  if (rank > 0 && rank <= 4) {
    return {
      headline: tier === 1 ? 'European Qualification Pace' : 'Promotion Push',
      subline: `Holding #${rank} · Keep the pressure on`,
      isDerby: false,
      stakesIntensity: 0.22,
      tone: 'title',
    };
  }

  return {
    headline: input.isFirstHalf ? 'Opening Half Campaign' : '2nd-Half Sprint',
    subline: input.isFirstHalf
      ? 'Set your coaching call before tip-off'
      : 'Make your halftime pivot for the run-in',
    isDerby: false,
    stakesIntensity: tier === 1 ? 0.16 : 0.08,
    tone: 'neutral',
  };
}
