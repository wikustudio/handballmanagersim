import { getClubHomeArena } from '../data/gameConstants';
import {
  ArenaDesignId,
  ArenaInteriorFeatures,
  ArenaInteriorId,
  MatchdayVenueContext,
  resolveDefaultArenaDesign,
  resolveDefaultArenaInterior,
  resolveMatchdayVenueContext,
} from './arenaArchitecture';
import { getClubTriCode } from './courtsideStats';
import type { ArenaVenueCustomConfig } from '../types';

export type KeyMatchVenueMode = 'home' | 'away' | 'neutral';

export interface ResolvedKeyMatchVenue {
  venueMode: KeyMatchVenueMode;
  venueLabel: string;
  arenaName: string;
  capacity: number;
  attendance: number;
  venueContext: MatchdayVenueContext;
}

const NEUTRAL_SHOWCASE_TYPES = new Set([
  'cup_sf',
  'cup_final',
  'cl_sf',
  'cl_final',
  'euro_cup_sf',
  'euro_cup_final',
  'domestic_supercup',
  'euro_supercup',
  'ihf_final',
]);

export function determineKeyMatchVenueMode(params: {
  matchType?: string;
  isAway?: boolean;
  isAmateurCup?: boolean;
  isDecisionDay?: boolean;
  hostArena?: string;
  playerArena?: string;
  opponentArena?: string;
}): KeyMatchVenueMode {
  const type = (params.matchType || '').toLowerCase();

  // Decision Day, Promotion/Relegation Playoffs, Amateur Cup & Quarter-Finals are ALWAYS played at either Home or Away arena
  if (
    params.isDecisionDay ||
    params.isAmateurCup ||
    type === 'championship_decider' ||
    type === 'playoff' ||
    type === 'relegation_playoff' ||
    type === 'cup_qf' ||
    type === 'euro_cup_qf'
  ) {
    return params.isAway ? 'away' : 'home';
  }

  // If the resolved hostArena explicitly matches either club's home arena, treat as home or away accordingly
  const norm = (s?: string) => (s || '').trim().toLowerCase();
  const h = norm(params.hostArena);
  const p = norm(params.playerArena);
  const o = norm(params.opponentArena);

  if (h && o && h === o && h !== p) {
    return 'away';
  }
  if (h && p && h === p && !NEUTRAL_SHOWCASE_TYPES.has(type)) {
    return 'home';
  }

  if (NEUTRAL_SHOWCASE_TYPES.has(type)) {
    return 'neutral';
  }

  return params.isAway ? 'away' : 'home';
}

export function resolveKeyMatchArenaContext(params: {
  matchData: any;
  playerClub: any;
  oppClub: any;
  hostArena: string;
  hostCapacity: number;
  isDecisionDay: boolean;
  isAmateurCup: boolean;
  userClubCustomConfig?: ArenaVenueCustomConfig;
  userInteriorFeatures?: Partial<ArenaInteriorFeatures>;
  userInteriorId?: ArenaInteriorId;
  userDesignId?: ArenaDesignId;
}): ResolvedKeyMatchVenue {
  const {
    matchData,
    playerClub,
    oppClub,
    hostArena,
    hostCapacity,
    isDecisionDay,
    isAmateurCup,
    userClubCustomConfig,
    userInteriorFeatures,
    userInteriorId,
    userDesignId,
  } = params;

  const playerArena = getClubHomeArena(playerClub);
  const oppArena = getClubHomeArena(oppClub);

  const venueMode = determineKeyMatchVenueMode({
    matchType: matchData?.type,
    isAway: Boolean(matchData?.isAway),
    isAmateurCup,
    isDecisionDay,
    hostArena,
    playerArena,
    opponentArena: oppArena,
  });

  const userCapacity = Math.max(
    600,
    Math.round(playerClub?.stadium || hostCapacity || 5000)
  );
  const oppCapacity = Math.max(
    600,
    Math.round(oppClub?.stadium || hostCapacity || 5000)
  );

  // High-stakes knockout & Decision Day games are packed near capacity
  const resolvedCapacity =
    venueMode === 'neutral'
      ? Math.max(8500, hostCapacity || 15000)
      : venueMode === 'away'
      ? oppCapacity
      : userCapacity;
  const resolvedAttendance = Math.round(
    resolvedCapacity * (venueMode === 'neutral' ? 0.99 : isDecisionDay ? 0.98 : 0.95)
  );

  const resolveCleanCode = (shortName: unknown, fullName: string, fallback: string): string => {
    const rawShort = typeof shortName === 'string' ? shortName.trim() : '';
    if (/^[A-Za-zÄÖÜäöüß0-9]{2,4}$/.test(rawShort)) {
      return rawShort.slice(0, 3).toUpperCase();
    }
    return getClubTriCode(fullName || fallback);
  };

  const userName = playerClub?.name || matchData?.playerClubName || 'Your Club';
  const oppName = oppClub?.name || matchData?.opponentName || 'Opponent';
  const userCode = resolveCleanCode(playerClub?.shortName, userName, 'HOM');
  const oppCode = resolveCleanCode(oppClub?.shortName, oppName, 'AWY');

  const neutralShowcaseFeatures: Partial<ArenaInteriorFeatures> = {
    filledCorners: true,
    vipSuites: true,
    pressSeats: true,
    centerJumbotron: true,
    standingTerrace: false,
  };

  const baseCtx = resolveMatchdayVenueContext({
    isHomeGame: venueMode !== 'away',
    userClub: {
      id: playerClub?.id ?? 'user',
      name: userName,
      color: playerClub?.color || '#009036',
      color2: playerClub?.color2 || undefined,
      country: playerClub?.country || 'GER',
      kits: playerClub?.kits,
    },
    userArenaName:
      venueMode === 'neutral' ? hostArena : playerArena || hostArena,
    userCapacity: resolvedCapacity,
    userAttendance: resolvedAttendance,
    userInteriorId:
      venueMode === 'neutral'
        ? 'hexenkessel_cauldron'
        : userInteriorId || resolveDefaultArenaInterior(playerClub),
    userDesignId:
      venueMode === 'neutral'
        ? 'championship_taraflex'
        : userDesignId || resolveDefaultArenaDesign(playerClub),
    userFeatures: venueMode === 'neutral' ? neutralShowcaseFeatures : userInteriorFeatures,
    userCustomConfig: venueMode === 'neutral' ? undefined : userClubCustomConfig,
    opponent: {
      id: oppClub?.id ?? 'opp',
      name: oppName,
      code: oppCode,
      color: oppClub?.color || '#C83232',
      color2: oppClub?.color2 || undefined,
      country: oppClub?.country || playerClub?.country || 'GER',
      stadium: oppCapacity,
      arenaName: oppArena || hostArena,
      tier: oppClub?.tier ?? playerClub?.tier ?? 1,
      baseOvr: oppClub?.baseOvr ?? matchData?.opponentOvr ?? 78,
    },
    userCode,
  });

  // For neutral Final4 / Supercup venues, dress the arena in tournament colors & exact neutral venue name
  const venueContext: MatchdayVenueContext =
    venueMode === 'neutral'
      ? {
          ...baseCtx,
          venueName: hostArena,
          capacity: resolvedCapacity,
          attendance: resolvedAttendance,
          interiorId: resolvedCapacity >= 15000 ? 'cyber_obsidian_arena' : 'hexenkessel_cauldron',
          designId: 'championship_taraflex',
          cameraAzimuthOffsetRad: 0,
        }
      : {
          ...baseCtx,
          venueName: venueMode === 'away' ? oppArena || hostArena : playerArena || hostArena,
          capacity: resolvedCapacity,
          attendance: resolvedAttendance,
        };

  const venueLabel =
    venueMode === 'home'
      ? 'HOME ARENA'
      : venueMode === 'away'
      ? 'AWAY ARENA'
      : 'NEUTRAL VENUE';

  return {
    venueMode,
    venueLabel,
    arenaName: venueContext.venueName,
    capacity: resolvedCapacity,
    attendance: resolvedAttendance,
    venueContext,
  };
}
