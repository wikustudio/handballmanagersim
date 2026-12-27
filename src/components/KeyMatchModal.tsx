import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion } from 'motion/react';
import { useGameStore } from '../store/useGameStore';
import { ClubLogo } from './ClubLogo';
import { TrophyGraphic } from './TrophyGraphic';
import { getBroadcastingPackage, BroadcastingPackage, cleanBroadcastBadge } from '../data/broadcastingPackages';
import { getActiveClubs, isAnyModActive, mergeClubWithWorldState } from '../utils/modManager';
import { getOvrColor, getClubHomeArena, isReserveClub } from '../data/gameConstants';
import { getLeagueSize } from '../engine/engine';
import {
  calculateKeyMatchWinProb,
  getTacticalDirectiveConfigs,
  calculateClutch7mProbs,
  resolveKeyMatchBaseWinProbPct,
  formatKeyMatchDirectiveWinProbPct,
} from '../engine/matchOdds';
import { applyMatchdayCallModifiers } from '../utils/matchdayEngagement';
import { useModalScrollLock, useSuppressToasts } from '../utils/modalUtils';
import { BroadcastLogo } from './BroadcastLogo';
import { CompetitionLogo } from './CompetitionLogo';
import type { ArenaCameraMode } from './Arena3DViewport';

const Arena3DViewport = React.lazy(() =>
  import('./Arena3DViewport').then((m) => ({ default: m.Arena3DViewport }))
);
import { buildArenaArchitectureModel } from '../utils/arenaArchitecture';
import { resolveArenaColorScheme } from '../utils/courtsideStats';
import { resolveKeyMatchArenaContext } from '../utils/keyMatchVenue';
import { resolveActiveSponsorBrands } from '../utils/sponsorBranding';
import { evaluateClubAtmosphereOvr } from '../utils/clubAtmosphereOvr';
import { hexToRgba, resolveMatchBroadcastTheme } from '../utils/broadcastBranding';
import { classifyCupMatchupTone, resolveMultiSeasonFeud } from '../utils/rivalryNarrative';
import {
  computeFinal4SundayFatigue,
  findAlumniReunion,
  generateEuroFirstLegContext,
  getClubPlaystyle,
  resolveDerbyInfo,
  resolveTwoLeggedAggregate,
  Final4FatigueReport,
  TwoLeggedTieContext,
} from '../engine/handballWorldEngine';
import { buildRafterBannerEntries } from '../engine/clubLegacyEngine';
import { LiveArenaEventCue } from '../utils/courtPlayScenes';
import {
  playGoalHorn,
  playRefereeWhistle,
  playTimeoutBuzzer,
  playTrophyFanfare,
} from '../utils/handballAudio';
import {
  evaluateHandballLabsEffect,
  resolveFinal4WeekendContext,
  resolveMatchdayRituals,
} from '../utils/handballCulture';

interface KeyMatchModalProps {
  matchData: any;
  onResolve: (
    won: boolean,
    matchScore?: [number, number],
    matchMeta?: { archetype?: string; margin?: number }
  ) => void;
  hasTacticalGenius?: boolean;
}

export const KeyMatchModal: React.FC<KeyMatchModalProps> = ({
  matchData,
  onResolve,
  hasTacticalGenius = false,
}) => {
  useModalScrollLock(true);
  useSuppressToasts(true);
  const [selectedTactic, setSelectedTactic] = useState<string | null>(null);
  const [result, setResult] = useState<boolean | null>(null);
  const [stage, setStage] = useState<'intro' | 'match' | 'clutch_7m' | 'result'>('intro');
  const stageContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    stageContainerRef.current?.scrollTo({ top: 0, behavior: 'instant' });
  }, [stage]);

  const [matchTime, setMatchTime] = useState(0);
  const [score, setScore] = useState([0, 0]);
  const [gkStats, setGkStats] = useState<any>(null);
  const [clutchDesc, setClutchDesc] = useState<string | null>(null);
  const [matchArchetype, setMatchArchetype] = useState<
    'nailbiter' | 'overtime' | 'shootout' | 'blowout' | 'cup_upset' | 'defensive_duel' | 'standard'
  >('standard');
  const [matchEvents, setMatchEvents] = useState<Array<{
    minute: number;
    text: string;
    icon: string;
    team: 'player' | 'opp' | 'neutral';
    isTurningPoint?: boolean;
  }>>([]);
  const [isCupMagic, setIsCupMagic] = useState<boolean>(false);
  const [finishSuffix, setFinishSuffix] = useState<string>('');
  const intervalRef = useRef<any>(null);
  const resultTimeoutRef = useRef<any>(null);
  const clutchExecutedRef = useRef<boolean>(false);
  const hasResolvedRef = useRef<boolean>(false);
  const matchContextRef = useRef<{
    t: number;
    s: [number, number];
    targetPlayerFinal: number;
    targetOppFinal: number;
    playerWins: boolean;
    chosenArchetype: string;
    opponentOvr: number;
  }>({
    t: 0,
    s: [0, 0],
    targetPlayerFinal: 0,
    targetOppFinal: 0,
    playerWins: false,
    chosenArchetype: 'standard',
    opponentOvr: 75
  });

  const clubState = useGameStore((s) => s.club);
  const worldClubs = useGameStore((s) => s.worldClubs);
  const rivalClubName = useGameStore((s) => s.rivalClubName);
  const userTactic = useGameStore((s) => s.tactic) || 'Fast Break';
  const matchdayCall = useGameStore((s) => s.matchdayCall) || 'balanced';
  const headCoachArchetype = useGameStore((s) => s.headCoachArchetype) || 'Standard';
  const managerSkills = useGameStore((s) => s.managerSkills) || [];
  const [simSpeed, setSimSpeed] = useState<1 | 2>(1);
  const simSpeedRef = useRef<1 | 2>(1);
  const [arenaCamera, setArenaCamera] = useState<ArenaCameraMode>('isometric');
  const gameYear = useGameStore((s) => s.year);
  const seasonSponsorDeals = useGameStore((s) => s.seasonSponsorDeals);
  const seasonSponsorDealsYear = useGameStore((s) => s.seasonSponsorDealsYear);
  const namingRightsDeal = useGameStore((s) => s.namingRightsDeal);
  const kitMakerDeal = useGameStore((s) => s.kitMakerDeal);
  const youthDepartureLog = useGameStore((s) => s.youthDepartureLog);
  const trophies = useGameStore((s) => s.trophies);
  const pendingSupercupTrophies = useGameStore((s) => s.pendingSupercupTrophies);
  const seasonHistory = useGameStore((s) => s.history);

  const [liveEventCue, setLiveEventCue] = useState<LiveArenaEventCue | null>(null);
  const lastAudioCueSigRef = useRef<string>('');

  const keyMatchRafterBanners = useMemo(
    () =>
      buildRafterBannerEntries({
        trophies,
        pendingSupercupTrophies,
        history: seasonHistory,
        clubId: clubState?.id,
        clubName: clubState?.name,
        hostPrimaryHex: clubState?.color,
        maxBanners: 8,
      }),
    [trophies, pendingSupercupTrophies, seasonHistory, clubState?.id, clubState?.name, clubState?.color]
  );

  // Sync KeyMatch live events & stage transitions to 3D choreography + procedural arena audio
  useEffect(() => {
    if (stage === 'intro') {
      setLiveEventCue(null);
      lastAudioCueSigRef.current = '';
      return;
    }

    if (stage === 'clutch_7m') {
      setLiveEventCue('seven_meter');
      const sig = 'clutch_7m';
      if (lastAudioCueSigRef.current !== sig) {
        lastAudioCueSigRef.current = sig;
        playRefereeWhistle();
      }
      return;
    }

    if (stage === 'result') {
      const won = result === true;
      setLiveEventCue(won ? 'trophy_win' : null);
      const sig = `result-${won ? 'win' : 'loss'}`;
      if (lastAudioCueSigRef.current !== sig) {
        lastAudioCueSigRef.current = sig;
        if (won) {
          playTrophyFanfare();
        } else {
          playTimeoutBuzzer(true);
        }
      }
      return;
    }

    if (stage === 'match') {
      const latestEvent = matchEvents.filter((e) => e.minute <= matchTime).slice(-1)[0];
      if (!latestEvent) {
        if (matchTime <= 2 && lastAudioCueSigRef.current !== 'throwoff') {
          lastAudioCueSigRef.current = 'throwoff';
          playRefereeWhistle();
        }
        return;
      }

      const txt = (latestEvent.text || '').toLowerCase();
      let nextCue: LiveArenaEventCue =
        latestEvent.team === 'player'
          ? 'goal_home'
          : latestEvent.team === 'opp'
          ? 'goal_away'
          : 'fast_break';

      if (txt.includes('timeout') || txt.includes('time-out') || txt.includes('tactical huddle')) {
        nextCue = 'timeout';
      } else if (txt.includes('7m') || txt.includes('7-m') || txt.includes('penalty')) {
        nextCue = 'seven_meter';
      } else if (txt.includes('kempa') || txt.includes('alley-oop') || txt.includes('in-flight')) {
        nextCue = 'kempa';
      } else if (txt.includes('fast break') || txt.includes('counter') || txt.includes('breakaway')) {
        nextCue = 'fast_break';
      }

      setLiveEventCue(nextCue);

      const sig = `evt-${latestEvent.minute}-${nextCue}`;
      if (lastAudioCueSigRef.current !== sig) {
        lastAudioCueSigRef.current = sig;
        if (nextCue === 'timeout') {
          playTimeoutBuzzer(false);
        } else if (nextCue === 'seven_meter') {
          playRefereeWhistle();
        } else if (nextCue === 'kempa') {
          playGoalHorn(1.0, resolveMatchdayRituals(clubState?.matchdayRituals).goalSongStyle);
        } else if (nextCue === 'goal_home' || (nextCue === 'fast_break' && latestEvent.team === 'player')) {
          playGoalHorn(0.75, resolveMatchdayRituals(clubState?.matchdayRituals).goalSongStyle);
        }
      }
    }
  }, [stage, matchTime, matchEvents, result]);

  const clubCountry = clubState?.country || 'GER';
  const isIhfMatch =
    matchData.type === 'ihf_final' ||
    Boolean(matchData.subtitle?.toUpperCase().includes('IHF')) ||
    Boolean(matchData.subtitle?.toUpperCase().includes('SUPER GLOBE')) ||
    Boolean(matchData.cupName?.toUpperCase().includes('IHF')) ||
    Boolean(matchData.cupName?.toUpperCase().includes('SUPER GLOBE'));

  const isSupercupMatch =
    matchData.type === 'domestic_supercup' ||
    matchData.type === 'euro_supercup';

  // #6 Opponent Playstyle Scouting
  const opponentPlaystyle = useMemo(
    () => getClubPlaystyle(matchData.opponentName || '', clubCountry),
    [matchData.opponentName, clubCountry]
  );

  // #5 Curated Regional Derby Heat & Youth Alumni Reunion
  const derbyInfo = useMemo(
    () =>
      resolveDerbyInfo({
        clubName: matchData.playerClubName || clubState?.name || '',
        opponentName: matchData.opponentName || '',
        rivalClubName,
      }),
    [matchData.playerClubName, clubState?.name, matchData.opponentName, rivalClubName]
  );

  const alumniReunion = useMemo(
    () => findAlumniReunion(youthDepartureLog, matchData.opponentName || ''),
    [youthDepartureLog, matchData.opponentName]
  );

  // #4 Two-Legged European Quarter-Final Context
  const twoLeggedTie: TwoLeggedTieContext | null = useMemo(() => {
    if (matchData.twoLeggedTie) return matchData.twoLeggedTie as TwoLeggedTieContext;
    if (matchData.type === 'euro_cup_qf' || matchData.type === 'cl_qf') {
      const pOvr = typeof matchData.playerOvr === 'number' ? matchData.playerOvr : (clubState?.baseOvr || 80);
      const oOvr = typeof matchData.opponentOvr === 'number' ? matchData.opponentOvr : 80;
      const isSecondLegHome = matchData.isAway === undefined ? true : !matchData.isAway;
      return generateEuroFirstLegContext({
        playerOvr: pOvr,
        opponentOvr: oOvr,
        isSecondLegHome,
        year: matchData.year || gameYear || 2026,
        clubId: clubState?.id || 'club',
        opponentName: matchData.opponentName || 'European Opponent',
        competitionLabel: matchData.cupName || 'European Quarter-Final',
      });
    }
    return null;
  }, [matchData, clubState?.baseOvr, clubState?.id, gameYear]);

  // #4 Final4 Weekend Day 2 (Saturday SF -> Sunday Final) Fatigue & Medical Mitigation
  const final4Fatigue: Final4FatigueReport | null = useMemo(() => {
    if (matchData.final4Fatigue) return matchData.final4Fatigue as Final4FatigueReport;
    if (matchData.type === 'cl_final' || matchData.type === 'euro_cup_final') {
      return computeFinal4SundayFatigue({
        sfArchetype: matchData.saturdaySfArchetype,
        sfMargin: matchData.saturdaySfMargin,
        medicalLevel: clubState?.medicalLevel || 1,
        competition: matchData.type === 'cl_final' ? 'CL' : 'EL',
      });
    }
    return null;
  }, [matchData, clubState?.medicalLevel]);

  const final4Weekend = useMemo(
    () =>
      resolveFinal4WeekendContext({
        simPhase: matchData.type,
        matchTitle: `${matchData.title || ''} ${matchData.subtitle || ''} ${matchData.cupName || ''}`,
        matchType: matchData.type,
        country: clubCountry,
        homeColor: clubState?.color,
        awayColor: matchData.opponentColor,
      }),
    [matchData, clubCountry, clubState?.color]
  );

  const handballLabsEffect = useMemo(
    () => evaluateHandballLabsEffect(clubState?.handballLabs),
    [clubState?.handballLabs]
  );

  const safeBaseWinProb = useMemo(() => {
    const isHomeVenue = matchData.isAway === undefined ? true : !matchData.isAway;
    const isDerbyOpponent = Boolean(
      derbyInfo?.isDerby ||
      (rivalClubName &&
        matchData.opponentName &&
        matchData.opponentName.toLowerCase().includes(rivalClubName.toLowerCase()))
    );
    const callMod = applyMatchdayCallModifiers({
      callId: matchdayCall,
      isHome: isHomeVenue,
      isDerby: isDerbyOpponent,
    });
    const extraOvrDelta =
      (final4Fatigue?.netOvrPenalty || 0) +
      (twoLeggedTie ? Math.max(-4.5, Math.min(4.5, twoLeggedTie.firstLegMargin * 0.9)) : 0);

    if (typeof matchData.baseWinProb === 'number' && !Number.isNaN(matchData.baseWinProb)) {
      return resolveKeyMatchBaseWinProbPct({
        rawBaseWinProb: matchData.baseWinProb,
        callOvrDelta: callMod.ovrDelta + extraOvrDelta,
        callMoraleDelta: callMod.moraleDelta,
      });
    }
    const basePOvr = typeof matchData.playerOvr === 'number' && !Number.isNaN(matchData.playerOvr) ? matchData.playerOvr : (clubState?.baseOvr || 78);
    const pOvr = Math.max(30, Math.min(100, basePOvr + callMod.ovrDelta));
    const oOvr = typeof matchData.opponentOvr === 'number' && !Number.isNaN(matchData.opponentOvr) ? matchData.opponentOvr : 78;
    const effectiveMorale = Math.max(0, Math.min(100, (clubState?.morale ?? 75) + callMod.moraleDelta));
    const liveStoreState = useGameStore.getState();
    const atmosphereDelta = evaluateClubAtmosphereOvr(liveStoreState).totalOvrDelta;
    return calculateKeyMatchWinProb({
      matchType: matchData.type || 'cup_qf',
      playerOvr: pOvr,
      opponentOvr: oOvr,
      tactic: userTactic,
      headCoachArchetype,
      managerSkills,
      morale: effectiveMorale,
      fanStrategy: clubState?.fanStrategy,
      atmosphereOvrDelta: atmosphereDelta,
      final4FatigueOvrDelta: final4Fatigue?.netOvrPenalty,
      firstLegMargin: twoLeggedTie?.firstLegMargin,
      isHome: matchData.isAway === undefined ? undefined : !matchData.isAway,
    }).baseWinProb;
  }, [matchData.baseWinProb, matchData.type, matchData.playerOvr, matchData.opponentOvr, matchData.opponentName, matchData.isAway, clubState?.baseOvr, clubState?.morale, clubState?.fanStrategy, userTactic, matchdayCall, rivalClubName, derbyInfo, final4Fatigue, twoLeggedTie, headCoachArchetype, managerSkills]);

  const directiveConfigs = useMemo(() => {
    const pOvr = typeof matchData.playerOvr === 'number' ? matchData.playerOvr : (clubState?.baseOvr || 75);
    const oOvr = typeof matchData.opponentOvr === 'number' ? matchData.opponentOvr : 75;
    return getTacticalDirectiveConfigs({
      userTactic,
      headCoachArchetype,
      hasTacticalMastermind: hasTacticalGenius || managerSkills.includes('tactical_mastermind'),
      ovrDiff: pOvr - oOvr,
      opponentPlaystyle,
    });
  }, [userTactic, headCoachArchetype, hasTacticalGenius, managerSkills, matchData.playerOvr, matchData.opponentOvr, clubState?.baseOvr, opponentPlaystyle]);

  const isEuroMatch =
    !isIhfMatch && (
      matchData.type === 'cl_sf' ||
      matchData.type === 'euro_cup_sf' ||
      matchData.type === 'cl_qf' ||
      matchData.type === 'euro_cup_qf' ||
      matchData.type === 'cl_final' ||
      matchData.type === 'euro_cup_final' ||
      matchData.type === 'euro_supercup' ||
      Boolean(matchData.isEuroCup)
    );

  const [modTick, setModTick] = useState(0);
  useEffect(() => {
    const onModChange = () => setModTick(t => t + 1);
    window.addEventListener('mod-state-change', onModChange);
    return () => window.removeEventListener('mod-state-change', onModChange);
  }, []);

  const isModActive = useMemo(() => isAnyModActive(), [modTick]);

  // Determine official broadcast package
  const broadcastPackage: BroadcastingPackage = useMemo(() => {
    if (isIhfMatch) {
      return getBroadcastingPackage(clubCountry, true, {
        type: 'ihf_final',
        title: matchData.title,
        subtitle: matchData.subtitle,
        year: matchData.year || 2024,
        clubName: matchData.playerClubName || clubState?.name,
        isModActive,
      });
    }
    if (matchData.broadcastPackage) {
      return matchData.broadcastPackage;
    }
    return getBroadcastingPackage(clubCountry, isEuroMatch, {
      type: matchData.type,
      title: matchData.title,
      subtitle: matchData.subtitle,
      tier: matchData.tier || clubState?.tier || 1,
      year: matchData.year || 2024,
      clubName: matchData.playerClubName || clubState?.name,
      isModActive,
    });
  }, [matchData, clubCountry, isIhfMatch, isEuroMatch, isModActive, clubState]);

  // Find club metadata for genuine logos & crests
  const clubs = useMemo(() => {
    const base = getActiveClubs(clubCountry);
    return base.map(c => mergeClubWithWorldState(c, worldClubs?.[c.id]));
  }, [clubCountry, worldClubs, modTick]);
  const playerClub = useMemo(() => {
    const fromDb = clubs.find((c) => c.name === matchData.playerClubName);
    return {
      ...(fromDb || {}),
      ...(clubState || {}),
      logo: isModActive ? (clubState?.logo ?? fromDb?.logo) : undefined,
      fallbackLogo: isModActive ? (clubState?.fallbackLogo ?? fromDb?.fallbackLogo) : undefined,
      name: matchData.playerClubName || clubState?.name || fromDb?.name,
      tier: matchData.tier || clubState?.tier || fromDb?.tier || 1
    };
  }, [clubs, matchData.playerClubName, matchData.tier, clubState, isModActive]);
  const oppClub = useMemo(
    () => clubs.find((c) => c.name === matchData.opponentName),
    [clubs, matchData.opponentName]
  );

  const multiSeasonFeud = useMemo(() => {
    const store = useGameStore.getState();
    return resolveMultiSeasonFeud({
      clubName: playerClub?.name || matchData.playerClubName,
      opponentName: matchData.opponentName,
      history: store.history,
      universeMovements: store.universeMovements,
      rivalClubName,
      isDerby: Boolean(matchData.isRivalClash || derbyInfo?.isDerby),
      currentYear: store.year,
    });
  }, [playerClub?.name, matchData.playerClubName, matchData.opponentName, matchData.isRivalClash, derbyInfo?.isDerby, rivalClubName]);

  const oppNarrativeTag = useMemo(() => {
    const oppName = matchData.opponentName;
    const worldClub = worldClubs && oppName ? Object.values(worldClubs).find((c: any) => c.name === oppName) : null;
    const isNemesis = Boolean((worldClub as any)?.isNemesisActive || (oppClub as any)?.isNemesisActive);
    const isCinderella = Boolean((worldClub as any)?.isCinderellaActive || (oppClub as any)?.isCinderellaActive);
    const isDerby = Boolean(matchData.isRivalClash || (rivalClubName && (oppName === rivalClubName || oppClub?.name === rivalClubName)));

    if (isNemesis) {
      return { text: '🚨 INVESTOR-BACKED NEMESIS', className: 'bg-rose-500/20 text-rose-300 border-rose-500/40 shadow-[0_0_12px_rgba(244,63,94,0.3)]' };
    }
    if (multiSeasonFeud && multiSeasonFeud.heat === 'blood_feud') {
      return { text: `⚔️ ${multiSeasonFeud.badgeLabel}`, className: 'bg-rose-500/20 text-rose-200 border-rose-500/40' };
    }
    if (isCinderella) {
      return { text: '✨ CINDERELLA GIANT-KILLERS', className: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 shadow-[0_0_12px_rgba(16,185,129,0.3)]' };
    }
    if (derbyInfo?.isDerby) {
      return { text: `🔥 ${derbyInfo.derbyName.toUpperCase()}`, className: 'bg-orange-500/20 text-orange-300 border-orange-500/40 shadow-[0_0_12px_rgba(249,115,22,0.3)]' };
    }
    if (multiSeasonFeud && multiSeasonFeud.heat === 'heated') {
      return { text: `⚔️ ${multiSeasonFeud.badgeLabel}`, className: 'bg-amber-500/20 text-amber-200 border-amber-500/40' };
    }
    if (isDerby) {
      return { text: '🔥 FIERCE DERBY', className: 'bg-orange-500/20 text-orange-300 border-orange-500/40 shadow-[0_0_12px_rgba(249,115,22,0.3)]' };
    }
    return null;
  }, [matchData.opponentName, matchData.isRivalClash, worldClubs, oppClub, rivalClubName, derbyInfo, multiSeasonFeud]);

  // Check if this match is Decision Day
  const isDecisionDay = useMemo(() => {
    return (
      matchData.type === 'championship_decider' ||
      matchData.type === 'playoff' ||
      matchData.type === 'relegation_playoff' ||
      Boolean(matchData.title && matchData.title.toUpperCase().includes('DECISION DAY')) ||
      Boolean(
        matchData.subtitle &&
          (matchData.subtitle.toUpperCase().includes('DECISION DAY') ||
            matchData.subtitle.toUpperCase().includes('ENTSCHEIDUNGSTAG') ||
            matchData.subtitle.toUpperCase().includes('AFGØRELSESDAGEN') ||
            matchData.subtitle.toUpperCase().includes('DÉCISIF') ||
            matchData.subtitle.toUpperCase().includes('DAN ODLUKE'))
      )
    );
  }, [matchData]);

  const isRelegationBattle = useMemo(() => {
    return (
      matchData.type === 'relegation_playoff' ||
      Boolean(matchData.subtitle && (matchData.subtitle.toUpperCase().includes('RELEGATION') || matchData.subtitle.toUpperCase().includes('SURVIVAL'))) ||
      Boolean(matchData.title && (matchData.title.toUpperCase().includes('RELEGATION') || matchData.title.toUpperCase().includes('SURVIVAL'))) ||
      Boolean(matchData.standings && matchData.standings.some((t: any) => t.stake?.includes('DROP') || t.status === 'RELEGATED'))
    );
  }, [matchData]);

  // Determine host arena:
  // "The decision day should not be in the lanxess arena unless this is the other teams arena."
  const hostArena = useMemo(() => {
    const getClubHomeArena = (club: any): string => {
      if (!club) return 'Home Arena';
      if (club.arena) return club.arena;
      if (club.stadiumName) return club.stadiumName;

      const KNOWN_ARENAS: Record<string, string> = {
        'SC Magdeburg Youngsters': 'Wolfgang-Lakenmacher-Halle, Magdeburg',
        'SC Magdeburg II': 'Wolfgang-Lakenmacher-Halle, Magdeburg',
        'SC Magdeburg': 'GETEC Arena, Magdeburg',
        'Füchse Berlin': 'Max-Schmeling-Halle, Berlin',
        'THW Kiel': 'Wunderino Arena, Kiel',
        'SG Flensburg-Handewitt': 'GP JOULE Arena, Flensburg',
        'Rhein-Neckar Löwen': 'SAP Arena, Mannheim',
        'MT Melsungen': 'Rothenbach-Halle, Kassel',
        'TSV Hannover-Burgdorf': 'ZAG Arena, Hannover',
        'VfL Gummersbach': 'SCHWALBE arena, Gummersbach',
        'SC DHfK Leipzig': 'QUARTERBACK Immobilien ARENA, Leipzig',
        'TBV Lemgo Lippe': 'Phoenix Contact Arena, Lemgo',
        'Frisch Auf Göppingen': 'EWS Arena, Göppingen',
        'HC Erlangen': 'Arena Nürnberger Versicherung, Nürnberg',
        'HSG Wetzlar': 'Buderus Arena Wetzlar',
        'HSV Hamburg': 'Sporthalle Hamburg',
        'TVB Stuttgart': 'Porsche-Arena, Stuttgart',
        'ThSV Eisenach': 'Werner-Aßmann-Halle, Eisenach',
        '1. VfL Potsdam': 'MBS Arena Potsdam',
        'SG BBM Bietigheim': 'EgeTrans Arena, Bietigheim',
        'Bergischer HC': 'Uni-Halle, Wuppertal',
        'HBW Balingen-Weilstetten': 'Sparkassen-Arena, Balingen',
        'TuS N-Lübbecke': 'MERKUR Arena, Lübbecke',
        'HSG Nordhorn-Lingen': 'Euregium, Nordhorn',
        'GWD Minden': 'Kampa-Halle, Minden',
        'HC Elbflorenz Dresden': 'Joynext Arena, Dresden',
        'ASV Hamm-Westfalen': 'Westpress Arena, Hamm',
        'HSC 2000 Coburg': 'HUK-COBURG arena, Coburg',
        'Dessau-Roßlauer HV': 'Anhalt-Arena, Dessau',
        'VfL Eintracht Hagen': 'Krollmann Arena, Hagen',
        'Die Eulen Ludwigshafen': 'Friedrich-Ebert-Halle, Ludwigshafen',
        'TV Großwallstadt': 'Untermainhalle, Elsenfeld',
        'Aalborg Håndbold': 'Sparekassen Danmark Isarena, Aalborg',
        'GOG Håndbold': 'Phønix Tag Arena, Gudme',
        'Bjerringbro-Silkeborg': 'Jysk Arena, Silkeborg',
        'Skjern Håndbold': 'Skjern Bank Arena, Skjern',
        'Paris Saint-Germain': 'Stade Pierre de Coubertin, Paris',
        'Montpellier Handball': 'FDI Stadium, Montpellier',
        'HBC Nantes': 'H Arena, Nantes',
        'Barça': 'Palau Blaugrana, Barcelona',
        'Telekom Veszprém': 'Veszprém Aréna, Veszprém',
        'Pick Szeged': 'Pick Aréna, Szeged',
        'Industria Kielce': 'Hala Legionów, Kielce',
        'Orlen Wisła Płock': 'Orlen Arena, Płock',
        'Górnik Zabrze': 'Hala Pogoń, Zabrze',
        'Alpla HC Hard': 'Sporthalle am See, Hard',
        'Bregenz Handball': 'Handball Arena Rieden-Vorkloster, Bregenz',
        'Handball Tirol': 'Osthalle Schwaz, Schwaz',
        'Fivers Margareten': 'Sporthalle Margareten, Vienna',
        'Kadetten Schaffhausen': 'BBC Arena, Schaffhausen',
        'HC Kriens-Luzern': 'Krauerhalle, Kriens',
        'Pfadi Winterthur': 'AXA Arena, Winterthur',
        'BSV Bern': 'Mobiliar Arena, Gümligen',
        'Wacker Thun': 'Lachenhalle, Thun',
      };

      if (KNOWN_ARENAS[club.name]) {
        return KNOWN_ARENAS[club.name];
      }

      const ctx = club.context || club.historicContext || '';
      if (ctx) {
        const match = ctx.match(
          /(?:inside|in|defending|turning|rocking|igniting|packing|operating out of|at|whose|into an?)\s+(?:the\s+)?([A-Z0-9À-ÿ][A-Za-z0-9À-ÿ\s\-'’\.\/]+?\b(?:Arena|Halle[n]?|Centret|Center|Idrætscenter|Idrætspark|Idrætshaller|Sportsby|Park|Spektrum|Parnasse|Phare|Beaublanc|Flandres|Colisée|Sélestat|Boisramé|Dome|Sporthalle|Palais des Sports[A-Za-z0-9À-ÿ\s\-'’]*|Sport- og Fritidscenter))\b/i
        );
        if (match) {
          const cleaned = match[1]
            .replace(
              /^(ear-shattering|fervent|state-of-the-art|iconic|modern|cauldron of|roaring|impenetrable|thunderous|beloved|legendary)\s+/i,
              ''
            )
            .trim();
          if (cleaned.length > 3) {
            return cleaned;
          }
        }
      }

      return `${club.name} Arena`;
    };

    if (isDecisionDay) {
      const oppArena = getClubHomeArena(oppClub);
      const isOtherTeamLanxess =
        oppArena.toLowerCase().includes('lanxess') ||
        Boolean(oppClub?.name && oppClub.name.toLowerCase().includes('köln'));

      // If this is the other team's arena, it CAN be Lanxess Arena!
      if (isOtherTeamLanxess) {
        return oppArena;
      }

      // Otherwise, Decision Day MUST NOT be in Lanxess Arena!
      const playerArena = getClubHomeArena(playerClub);
      const chosenArena = matchData.isAway ? oppArena : playerArena;
      if (chosenArena.toLowerCase().includes('lanxess')) {
        return `${playerClub?.name || 'Home'} Arena`;
      }
      return chosenArena;
    }

    const isAmateurCup =
      matchData.isAmateurCup === false
        ? false
        : Boolean(
            matchData.isAmateurCup ||
              matchData.cupName?.toLowerCase().includes('amateur') ||
              matchData.subtitle?.toLowerCase().includes('amateur') ||
              matchData.title?.toLowerCase().includes('amateur') ||
              matchData.cupName?.toLowerCase().includes('regional') ||
              matchData.subtitle?.toLowerCase().includes('regional') ||
              (matchData.isAmateurCup === undefined &&
                !isIhfMatch &&
                !isSupercupMatch &&
                !matchData.type?.includes('cl_') &&
                !matchData.type?.includes('euro_') &&
                playerClub &&
                playerClub.tier > 2)
          );

    const isQuarterFinal = matchData.type === 'cup_qf' || 
      Boolean(matchData.title?.toLowerCase().includes('quarter')) || 
      Boolean(matchData.subtitle?.toLowerCase().includes('quarter'));

    if (isAmateurCup || isQuarterFinal) {
      // Amateurpokal and Quarter-Finals are NEVER hosted in Lanxess Arena; played at [team name] arena
      const playerArena = getClubHomeArena(playerClub);
      const oppArena = getClubHomeArena(oppClub);
      const chosen = matchData.isAway ? oppArena : playerArena;
      if (chosen.toLowerCase().includes('lanxess')) {
        return `${matchData.isAway && oppClub ? oppClub.name : (playerClub?.name || 'Home')} Arena`;
      }
      return chosen;
    }

    if (matchData.hostArena) {
      return matchData.hostArena;
    }

    if (matchData.arena) {
      if (isAmateurCup && matchData.arena.toLowerCase().includes('lanxess')) {
        return `${playerClub?.name || 'Home'} Arena`;
      }
      return matchData.arena;
    }

    if (isAmateurCup) {
      return getClubHomeArena(playerClub);
    }

    return broadcastPackage.mainArena;
  }, [isDecisionDay, matchData, oppClub, playerClub, broadcastPackage]);

  const hostCapacity = useMemo(() => {
    if (matchData.hostCapacity) return matchData.hostCapacity;
    if (matchData.capacity) return matchData.capacity;
    const lower = hostArena.toLowerCase();
    if (lower.includes('lanxess')) return 19750;
    if (lower.includes('ews arena') || lower.includes('göppingen')) return 4750;
    if (lower.includes('sap arena')) return 13200;
    if (lower.includes('wunderino')) return 10285;
    if (lower.includes('max-schmeling')) return 9000;
    if (lower.includes('quarterback')) return 12250;
    if (lower.includes('zag arena')) return 9900;
    if (lower.includes('jyske bank boxen')) return 15000;
    if (lower.includes('accor arena')) return 15600;
    if (lower.includes('wizink')) return 17453;
    if (lower.includes('mvm dome')) return 20022;
    if (lower.includes('tauron arena')) return 15030;
    if (lower.includes('wiener stadthalle')) return 16000;
    if (lower.includes('st. jakobshalle')) return 12400;
    if (lower.includes('arena zagreb')) return 15200;

    const playerArena = getClubHomeArena(playerClub);
    if (hostArena === playerArena && playerClub?.stadium) return playerClub.stadium;

    const oppArena = getClubHomeArena(oppClub);
    if (hostArena === oppArena && oppClub?.stadium) return oppClub.stadium;

    if (matchData.isAway && oppClub?.stadium) return oppClub.stadium;
    if (!matchData.isAway && playerClub?.stadium) return playerClub.stadium;
    return playerClub?.stadium || oppClub?.stadium || 4750;
  }, [matchData, hostArena, playerClub, oppClub]);

  const keyMatchVenue = useMemo(() => {
    return resolveKeyMatchArenaContext({
      matchData,
      playerClub,
      oppClub,
      hostArena,
      hostCapacity,
      isDecisionDay,
      isAmateurCup: Boolean(matchData.isAmateurCup),
      userClubCustomConfig: clubState?.arenaCustom,
      userInteriorFeatures: clubState?.arenaInteriorFeatures,
      userInteriorId: clubState?.arenaInterior,
      userDesignId: clubState?.arenaDesign,
    });
  }, [
    matchData,
    playerClub,
    oppClub,
    hostArena,
    hostCapacity,
    isDecisionDay,
    clubState?.arenaCustom,
    clubState?.arenaInteriorFeatures,
    clubState?.arenaInterior,
    clubState?.arenaDesign,
  ]);

  const keyMatchArenaModel = useMemo(() => {
    const clubColors = resolveArenaColorScheme(
      keyMatchVenue.venueContext.hostPrimaryHex,
      keyMatchVenue.venueContext.hostSecondaryHex,
      keyMatchVenue.venueContext.visitorPrimaryHex,
      keyMatchVenue.venueContext.visitorSecondaryHex
    );
    return buildArenaArchitectureModel({
      capacity: keyMatchVenue.venueContext.capacity,
      attendance: keyMatchVenue.venueContext.attendance,
      interiorId: keyMatchVenue.venueContext.interiorId,
      designId: keyMatchVenue.venueContext.designId,
      interiorFeatures: keyMatchVenue.venueContext.features,
      clubColors,
      customConfig: keyMatchVenue.venueContext.customConfig,
      vipEnabled: keyMatchVenue.venueMode === 'home' && clubState?.fanStrategy === 'corporate',
      fanStrategy: keyMatchVenue.venueMode === 'home' ? clubState?.fanStrategy : 'balanced',
    });
  }, [keyMatchVenue, clubState?.fanStrategy]);

  const keyMatchSponsors = useMemo(() => {
    return resolveActiveSponsorBrands({
      year: gameYear,
      seasonSponsorDeals,
      seasonSponsorDealsYear,
      namingRightsDeal,
    });
  }, [gameYear, seasonSponsorDeals, seasonSponsorDealsYear, namingRightsDeal]);

  const emptySponsors = useMemo(() => [], []);

  const brandTheme = useMemo(
    () =>
      resolveMatchBroadcastTheme({
        matchType: matchData.type,
        country: clubCountry,
        tier: matchData.tier || clubState?.tier || 1,
        cupName: matchData.cupName,
        title: matchData.title,
        subtitle: matchData.subtitle,
        isEuroMatch,
        isIhfMatch,
        isRelegationBattle,
        isDecisionDay,
        isAmateurCup: Boolean(matchData.isAmateurCup),
        broadcastPackage,
      }),
    [
      matchData.type,
      clubCountry,
      matchData.tier,
      clubState?.tier,
      matchData.cupName,
      matchData.title,
      matchData.subtitle,
      isEuroMatch,
      isIhfMatch,
      isRelegationBattle,
      isDecisionDay,
      matchData.isAmateurCup,
      broadcastPackage,
    ]
  );

  const decisionDayStandings = useMemo(() => {
    if (!isDecisionDay) return [];
    const activeTier = matchData.tier || playerClub?.tier || clubState?.tier || 1;
    const activeCountry = matchData.broadcastPackage?.country || playerClub?.country || clubState?.country || 'GER';
    const numTeams = matchData.numTeams || getLeagueSize(activeTier, activeCountry);
    const totalMatches = (numTeams - 1) * 2;
    const maxPts = totalMatches * 2;

    const safePos = Math.max(1, numTeams - 3);
    const poPos = Math.max(1, numTeams - 2);
    const dropPos1 = Math.max(1, numTeams - 1);
    const dropPos2 = numTeams;

    const safePts = Math.max(10, Math.round(maxPts * 0.32));
    const poPts = Math.max(8, safePts - 3);
    const drop1Pts = Math.max(6, poPts - 1);
    const drop2Pts = Math.max(4, drop1Pts - 4);

    const tierClubs = clubs
      .filter(c => (c.country || 'GER') === activeCountry && c.tier === activeTier && c.name !== matchData.playerClubName && c.name !== matchData.opponentName)
      .sort((a, b) => b.baseOvr - a.baseOvr);
    const authenticTierOpp = tierClubs[0]?.name;

    const defaultTierThird = activeTier === 2
      ? (activeCountry === 'FRA' ? 'Billère Handball' : activeCountry === 'ESP' ? 'BM Guadalajara' : 'TuS N-Lübbecke')
      : activeTier >= 3
      ? 'HC Empor Rostock'
      : (activeCountry === 'FRA' ? 'Montpellier Handball' : activeCountry === 'ESP' ? 'Fraikin BM Granollers' : activeCountry === 'POL' ? 'Orlen Wisła Płock' : 'Füchse Berlin');

    const fallbackThird = authenticTierOpp || defaultTierThird;
    const titleRival = matchData.rivalName || (matchData.isDirect ? matchData.opponentName : (fallbackThird || 'Title Contenders'));

    let fallbackTable = [
      { pos: 1, name: matchData.playerClubName, pts: Math.round(maxPts * 0.85), diff: '+124', stake: '🏆 TITLE' },
      { pos: 2, name: titleRival, pts: Math.round(maxPts * 0.83), diff: '+118', stake: '🥈 2ND' },
      { pos: 3, name: fallbackThird, pts: Math.round(maxPts * 0.74), diff: '+72', stake: '🥉 3RD' }
    ];

    if (isRelegationBattle) {
      fallbackTable = [
        { pos: safePos, name: 'Safe Contender', pts: safePts, diff: '-32', stake: '🛡️ SAFE' },
        { pos: poPos, name: matchData.playerClubName, pts: poPts, diff: '-75', stake: '⚠️ PLAYOFF' },
        { pos: dropPos1, name: matchData.opponentName, pts: drop1Pts, diff: '-88', stake: '⬇️ DROP' },
        { pos: dropPos2, name: fallbackThird, pts: drop2Pts, diff: '-120', stake: '⬇️ DROP' }
      ];
    } else if (matchData.type === 'playoff') {
      fallbackTable = [
        { pos: 1, name: 'Title Winners', pts: Math.round(maxPts * 0.85), diff: '+112', stake: '🏆 TITLE' },
        { pos: 2, name: fallbackThird || 'Runner-Up', pts: Math.round(maxPts * 0.76), diff: '+88', stake: '🥈 2ND' },
        { pos: 3, name: matchData.playerClubName, pts: Math.round(maxPts * 0.70), diff: '+65', stake: '⚠️ PLAYOFF' }
      ];
    }

    let rawRows = [...(matchData.standings || fallbackTable)];
    if (result !== null) {
      if (isRelegationBattle) {
        if (result === true) {
          rawRows = rawRows.map(t => {
            if (t.name === matchData.playerClubName) {
              return { ...t, pts: t.pts + 2, status: 'SAFE', stake: '🛡️ SURVIVED' };
            }
            if (t.name === matchData.opponentName) {
              return { ...t, status: 'RELEGATED', stake: '⬇️ DROP' };
            }
            return t;
          });
        } else {
          rawRows = rawRows.map(t => {
            if (t.name === matchData.playerClubName) {
              return { ...t, status: 'RELEGATED', stake: '⬇️ RELEGATED' };
            }
            if (t.name === matchData.opponentName) {
              return { ...t, pts: t.pts + 2, status: 'SAFE', stake: '🛡️ SAFE' };
            }
            return t;
          });
        }
      } else if (matchData.type === 'championship_decider') {
        if (result === true) {
          rawRows = rawRows.map(t => {
            if (t.name === matchData.playerClubName) {
              return { ...t, pos: 1, pts: t.pts + 2, status: '🏆 CHAMPIONS', stake: '🏆 CHAMPIONS' };
            }
            if (t.name === titleRival) {
              return { ...t, pos: 2, status: '🥈 RUNNER-UP', stake: '🥈 2ND' };
            }
            return t;
          });
        } else {
          rawRows = rawRows.map(t => {
            if (t.name === matchData.playerClubName) {
              return { ...t, pos: 2, status: '🥈 RUNNER-UP', stake: '🥈 2ND' };
            }
            if (t.name === titleRival) {
              return { ...t, pos: 1, pts: t.pts + 2, status: '🏆 CHAMPIONS', stake: '🏆 CHAMPIONS' };
            }
            return t;
          });
        }
      } else if (matchData.type === 'playoff') {
        if (result === true) {
          rawRows = rawRows.map(t => {
            if (t.name === matchData.playerClubName) {
              return { ...t, pos: t.pos || 3, pts: t.pts + 2, status: '🏆 PROMOTED', stake: '🏆 PROMOTED' };
            }
            return t;
          });
        } else {
          rawRows = rawRows.map(t => {
            if (t.name === matchData.playerClubName) {
              return { ...t, pos: t.pos || 3, status: 'ELIMINATED', stake: 'STAYS IN TIER' };
            }
            return t;
          });
        }
      }
    }

    rawRows.sort((a: any, b: any) => (a.pos || 1) - (b.pos || 1));
    return rawRows;
  }, [isDecisionDay, matchData, playerClub?.tier, playerClub?.country, clubState?.tier, clubState?.country, clubs, isRelegationBattle, result]);

  const arenaScoreHome = keyMatchVenue.venueMode === 'away' ? score[1] : score[0];
  const arenaScoreVisitor = keyMatchVenue.venueMode === 'away' ? score[0] : score[1];

  useEffect(() => {
    setSelectedTactic(null);
    setResult(null);
    setStage('intro');
    setMatchTime(0);
    setScore([0, 0]);
    setClutchDesc(null);
    setGkStats(null);
    setMatchArchetype('standard');
    setMatchEvents([]);
    setIsCupMagic(false);
    setFinishSuffix('');
    clutchExecutedRef.current = false;
    hasResolvedRef.current = false;
    return () => {
      if (intervalRef.current) {
        clearTimeout(intervalRef.current);
        clearInterval(intervalRef.current);
      }
      if (resultTimeoutRef.current) {
        clearTimeout(resultTimeoutRef.current);
      }
    };
  }, [matchData]);

  const isCupMatch = useMemo(() => {
    return (
      matchData.type?.includes('cup') ||
      matchData.type?.includes('cl_') ||
      matchData.type?.includes('euro_') ||
      Boolean(matchData.cupName) ||
      Boolean(
        matchData.title &&
          (matchData.title.toUpperCase().includes('CUP') ||
            matchData.title.toUpperCase().includes('POKAL') ||
            matchData.title.toUpperCase().includes('COPA'))
      )
    );
  }, [matchData]);

  const getTickInterval = (minute: number, s0: number, s1: number) => {
    const isFast = simSpeedRef.current === 2;
    const diff = Math.abs(s0 - s1);
    if (minute >= 50 && diff <= 2) {
      // Heartbeat slowdown: tension spikes dramatically in clutch finishes (50', 55', 60')
      return isFast ? 160 : 400;
    }
    if (diff >= 6) {
      // Blowout speedup: skip waiting through runaway margins
      return isFast ? 25 : 50;
    }
    return isFast ? 40 : 110;
  };

  const runMatchInterval = (ctx: typeof matchContextRef.current) => {
    if (intervalRef.current) {
      clearTimeout(intervalRef.current);
      clearInterval(intervalRef.current);
    }

    const scheduleNext = () => {
      const delay = getTickInterval(ctx.t, ctx.s[0], ctx.s[1]);
      intervalRef.current = setTimeout(step, delay);
    };

    const step = () => {
      ctx.t += 5;
      const t = ctx.t;
      const s = ctx.s;

      // Standard 60 minutes reached
      if (t === 60) {
        s[0] = ctx.targetPlayerFinal;
        s[1] = ctx.targetOppFinal;
        setScore([...s]);
        setMatchTime(60);

        const aggCheck = twoLeggedTie
          ? resolveTwoLeggedAggregate({
              firstLegPlayerGoals: twoLeggedTie.firstLegPlayerGoals,
              firstLegOpponentGoals: twoLeggedTie.firstLegOpponentGoals,
              secondLegPlayerGoals: s[0],
              secondLegOpponentGoals: s[1],
            })
          : null;
        const isLevelAt60 = aggCheck ? aggCheck.winner === 'tied' : s[0] === s[1];

        if (isLevelAt60) {
          // Let both overtime and shootout archetypes tick to 65' and 70'
          if (ctx.chosenArchetype === 'overtime' || ctx.chosenArchetype === 'shootout') {
            scheduleNext();
            return;
          }
          // Direct 7-meter shootout
          setFinishSuffix(' (p)');
          const GK_FIRST_NAMES = ['Lukas', 'Niklas', 'Andreas', 'Kasper', 'Thierry', 'Gonzalo', 'Ivan', 'Mikkel', 'Torbjørn', 'Dejan'];
          const GK_LAST_NAMES = ['Landin', 'Wolff', 'Perez', 'Omeyer', 'Palicka', 'Hansen', 'Vargas', 'Sterbik', 'Bergerud', 'Milosavljev'];
          const reflexes = Math.min(99, Math.max(70, ctx.opponentOvr + (Math.floor(Math.random() * 8) - 4)));
          const height = 1.9 + Math.random() * 0.15;
          const name = `${GK_FIRST_NAMES[Math.floor(Math.random() * GK_FIRST_NAMES.length)]} ${
            GK_LAST_NAMES[Math.floor(Math.random() * GK_LAST_NAMES.length)]
          }`;
          setGkStats({ reflexes, height, name });
          setStage('clutch_7m');
          return;
        }

        const won = aggCheck ? aggCheck.winner === 'player' : s[0] > s[1];
        setResult(won);
        setFinishSuffix(aggCheck ? ` (AGG ${aggCheck.playerAggregate}–${aggCheck.opponentAggregate})` : '');
        resultTimeoutRef.current = setTimeout(() => setStage('result'), simSpeedRef.current === 2 ? 350 : 850);
        return;
      }

      // Overtime period 1 (65')
      if (t === 65) {
        setMatchTime(65);
        if (ctx.chosenArchetype === 'shootout') {
          // Shootout: scores stay naturally tied during extra time
          const otG1 = Math.random() < 0.6 ? 1 : 0;
          s[0] += otG1;
          s[1] += otG1;
        } else {
          // Overtime: narrative pacing for extra time half 1
          const pGoal = ctx.playerWins ? (Math.random() < 0.65 ? 1 : 0) : (Math.random() < 0.35 ? 1 : 0);
          const oppGoal = ctx.playerWins ? (Math.random() < 0.35 ? 1 : 0) : (Math.random() < 0.65 ? 1 : 0);
          s[0] += pGoal;
          s[1] += oppGoal;
        }
        setScore([...s]);
        scheduleNext();
        return;
      }

      // Overtime period 2 (70') - End of Extra Time
      if (t >= 70) {
        setMatchTime(70);

        if (ctx.chosenArchetype === 'shootout') {
          // Both teams score identical goals to keep scoreline tied going into 7m shootout
          const otG2 = Math.random() < 0.6 ? 1 : 0;
          s[0] += otG2;
          s[1] += otG2;
          setScore([...s]);

          setFinishSuffix(' (p)');
          const GK_FIRST_NAMES = ['Lukas', 'Niklas', 'Andreas', 'Kasper', 'Thierry', 'Gonzalo', 'Ivan', 'Mikkel', 'Torbjørn', 'Dejan'];
          const GK_LAST_NAMES = ['Landin', 'Wolff', 'Perez', 'Omeyer', 'Palicka', 'Hansen', 'Vargas', 'Sterbik', 'Bergerud', 'Milosavljev'];
          const reflexes = Math.min(99, Math.max(70, ctx.opponentOvr + (Math.floor(Math.random() * 8) - 4)));
          const height = 1.9 + Math.random() * 0.15;
          const name = `${GK_FIRST_NAMES[Math.floor(Math.random() * GK_FIRST_NAMES.length)]} ${
            GK_LAST_NAMES[Math.floor(Math.random() * GK_LAST_NAMES.length)]
          }`;
          setGkStats({ reflexes, height, name });
          setStage('clutch_7m');
          return;
        }

        // Overtime: Authoritative victory matching timeline narrative
        if (ctx.playerWins) {
          if (s[0] <= s[1]) {
            s[0] = s[1] + (Math.random() < 0.6 ? 1 : 2);
          } else {
            s[0] += Math.random() < 0.5 ? 1 : 0;
          }
        } else {
          if (s[1] <= s[0]) {
            s[1] = s[0] + (Math.random() < 0.6 ? 1 : 2);
          } else {
            s[1] += Math.random() < 0.5 ? 1 : 0;
          }
        }
        setScore([...s]);
        setFinishSuffix(' (AET)');
        setResult(ctx.playerWins);
        resultTimeoutRef.current = setTimeout(() => setStage('result'), simSpeedRef.current === 2 ? 350 : 850);
        return;
      }

      // Regulation progression (5' to 55')
      setMatchTime(t);
      const period = t / 5; // 1 to 11
      const p1Expected = (ctx.targetPlayerFinal * period) / 12;
      const p2Expected = (ctx.targetOppFinal * period) / 12;
      const flutter1 = Math.floor(Math.random() * 3) - 1;
      const flutter2 = Math.floor(Math.random() * 3) - 1;

      const nextP1 = Math.max(s[0], Math.min(ctx.targetPlayerFinal, Math.round(p1Expected + flutter1)));
      const nextP2 = Math.max(s[1], Math.min(ctx.targetOppFinal, Math.round(p2Expected + flutter2)));

      s[0] = nextP1;
      s[1] = nextP2;
      setScore([...s]);

      scheduleNext();
    };

    scheduleNext();
  };

  const toggleSimSpeed = () => {
    const next = simSpeedRef.current === 1 ? 2 : 1;
    simSpeedRef.current = next;
    setSimSpeed(next);
    if (intervalRef.current && matchContextRef.current && stage === 'match') {
      runMatchInterval(matchContextRef.current);
    }
  };

  const handleInstantResult = () => {
    const ctx = matchContextRef.current;
    if (!ctx) return;
    if (intervalRef.current) {
      clearTimeout(intervalRef.current);
      clearInterval(intervalRef.current);
    }

    const s = ctx.s;
    s[0] = ctx.targetPlayerFinal;
    s[1] = ctx.targetOppFinal;
    setScore([...s]);
    setMatchTime(60);

    const instantAgg = twoLeggedTie
      ? resolveTwoLeggedAggregate({
          firstLegPlayerGoals: twoLeggedTie.firstLegPlayerGoals,
          firstLegOpponentGoals: twoLeggedTie.firstLegOpponentGoals,
          secondLegPlayerGoals: s[0],
          secondLegOpponentGoals: s[1],
        })
      : null;
    const isInstantLevel = instantAgg ? instantAgg.winner === 'tied' : s[0] === s[1];

    if (isInstantLevel) {
      if (ctx.chosenArchetype === 'overtime') {
        const extraGoalP = ctx.playerWins ? 2 : 1;
        const extraGoalOpp = ctx.playerWins ? 1 : 2;
        s[0] += extraGoalP;
        s[1] += extraGoalOpp;
        setScore([...s]);
        setMatchTime(70);
        setFinishSuffix(' (AET)');
        setResult(ctx.playerWins);
        setStage('result');
        return;
      }

      // Shootout
      setFinishSuffix(' (p)');
      const GK_FIRST_NAMES = ['Lukas', 'Niklas', 'Andreas', 'Kasper', 'Thierry', 'Gonzalo', 'Ivan', 'Mikkel', 'Torbjørn', 'Dejan'];
      const GK_LAST_NAMES = ['Landin', 'Wolff', 'Perez', 'Omeyer', 'Palicka', 'Hansen', 'Vargas', 'Sterbik', 'Bergerud', 'Milosavljev'];
      const reflexes = Math.min(99, Math.max(70, ctx.opponentOvr + (Math.floor(Math.random() * 8) - 4)));
      const height = 1.9 + Math.random() * 0.15;
      const name = `${GK_FIRST_NAMES[Math.floor(Math.random() * GK_FIRST_NAMES.length)]} ${
        GK_LAST_NAMES[Math.floor(Math.random() * GK_LAST_NAMES.length)]
      }`;
      setGkStats({ reflexes, height, name });
      setStage('clutch_7m');
      return;
    }

    const won = instantAgg ? instantAgg.winner === 'player' : s[0] > s[1];
    setResult(won);
    setFinishSuffix(instantAgg ? ` (AGG ${instantAgg.playerAggregate}–${instantAgg.opponentAggregate})` : '');
    setStage('result');
  };


  const handlePlay = (tactic: string, bonus: number) => {
    setSelectedTactic(tactic);
    setStage('match');

    const playerOvr = matchData.playerOvr || 75;
    const opponentOvr = matchData.opponentOvr || 75;
    const ovrDiff = playerOvr - opponentOvr;

    // 1. Realistic Cup Magic & Cinderella Underdog Momentum
    let effectiveBonus = bonus;
    if (tactic === 'Aggressive51') {
      const isOverwhelm = Math.random() < 0.5;
      effectiveBonus = isOverwhelm
        ? (directiveConfigs.Aggressive51.gambleHigh ?? 10)
        : (directiveConfigs.Aggressive51.gambleLow ?? -5);
    }
    let cupMagicActive = false;

    if (isCupMatch && ovrDiff <= -4 && Math.random() < 0.16) {
      // Player underdog surge: +12% win probability boost & inspirational momentum
      cupMagicActive = true;
      effectiveBonus += 12;
      setIsCupMagic(true);
    } else if (isCupMatch && ovrDiff >= 6 && Math.random() < 0.10) {
      // Opponent underdog cup magic: -8% player win probability
      cupMagicActive = true;
      effectiveBonus -= 8;
      setIsCupMagic(true);
    } else {
      setIsCupMagic(false);
    }

    const pWin = Math.min(0.92, Math.max(0.08, safeBaseWinProb / 100 + effectiveBonus / 100));
    let t = 0;
    let s = [0, 0];

    // 2. Match Archetype Determination
    let chosenArchetype: 'nailbiter' | 'overtime' | 'shootout' | 'blowout' | 'cup_upset' | 'defensive_duel' | 'standard' = 'standard';
    const typeRoll = Math.random();

    if (cupMagicActive) {
      chosenArchetype = 'cup_upset';
    } else if (tactic === 'Defense60' && typeRoll < 0.40) {
      chosenArchetype = 'defensive_duel';
    } else if ((tactic === 'AllOutAttack' || tactic === 'FastBreak' || tactic === 'PowerPlay7v6') && typeRoll < 0.35) {
      chosenArchetype = 'blowout';
    } else if (Math.abs(ovrDiff) <= 3) {
      if (typeRoll < 0.20) chosenArchetype = 'overtime';
      else if (typeRoll < 0.35) chosenArchetype = 'shootout';
      else if (typeRoll < 0.70) chosenArchetype = 'nailbiter';
      else if (typeRoll < 0.85) chosenArchetype = 'defensive_duel';
      else chosenArchetype = 'standard';
    } else if (Math.abs(ovrDiff) <= 7) {
      if (typeRoll < 0.15) chosenArchetype = 'overtime';
      else if (typeRoll < 0.25) chosenArchetype = 'shootout';
      else if (typeRoll < 0.55) chosenArchetype = 'nailbiter';
      else if (typeRoll < 0.80) chosenArchetype = 'standard';
      else chosenArchetype = 'blowout';
    } else {
      if (typeRoll < 0.10) chosenArchetype = 'nailbiter';
      else if (typeRoll < 0.45) chosenArchetype = 'standard';
      else chosenArchetype = 'blowout';
    }
    setMatchArchetype(chosenArchetype);

    // 3. Establish Authentic Scoring Pace (Goals per side)
    const paceRoll = Math.random();
    let baseGoals = 27; // Authentic European average

    if (chosenArchetype === 'defensive_duel') {
      baseGoals = 19 + Math.floor(Math.random() * 4); // 19 - 22 (Defensive grind)
    } else if (chosenArchetype === 'blowout') {
      baseGoals = 28 + Math.floor(Math.random() * 5); // 28 - 32 (Runaway tempo)
    } else if (paceRoll < 0.15) {
      baseGoals = 22 + Math.floor(Math.random() * 3); // 22 - 24 (Low scoring)
    } else if (paceRoll < 0.75) {
      baseGoals = 25 + Math.floor(Math.random() * 5); // 25 - 29 (Standard Bell Curve Peak)
    } else if (paceRoll < 0.95) {
      baseGoals = 30 + Math.floor(Math.random() * 4); // 30 - 33 (High tempo)
    } else {
      baseGoals = 34 + Math.floor(Math.random() * 5); // 34 - 38 (Rare Shootout)
    }

    // Tactical Pace Modifiers (Toned down to prevent ceiling hugging)
    if (tactic === 'SquadStrengths') {
      const activeTactic = userTactic || 'Fast Break';
      if (activeTactic === 'Aggressive 6-0') {
        baseGoals -= 2;
      } else if (activeTactic === 'Fast Break') {
        baseGoals += 2;
      } else if (activeTactic === 'Playmaker Focus') {
        baseGoals -= 1;
      } else if (activeTactic === 'Offensive 3-2-1') {
        baseGoals += 1;
      } else if (activeTactic === '7v6 Empty Net') {
        baseGoals += 2;
      }
    } else if (tactic === 'AllOutAttack' || tactic === 'FastBreak') {
      baseGoals += 1 + Math.floor(Math.random() * 3);
    } else if (tactic === 'Defense60') {
      baseGoals -= 1 + Math.floor(Math.random() * 2);
    } else if (tactic === 'PowerPlay7v6') {
      baseGoals += 1 + Math.floor(Math.random() * 2);
    }

    if (!matchData.isAway && clubState?.fanStrategy === 'ultras') {
      baseGoals += 1;
    }

    // 4. Spread Determination
    let targetSpread = 1;
    if (chosenArchetype === 'overtime' || chosenArchetype === 'shootout') {
      targetSpread = 0; // Tied at 60'
    } else if (tactic === 'SquadStrengths' && userTactic === 'Aggressive 6-0') {
      targetSpread = 1 + (Math.random() < 0.50 ? 1 : 0); // 1-2 goals max
    } else if (tactic === 'SquadStrengths' && userTactic === 'Playmaker Focus') {
      targetSpread = 2 + Math.floor(Math.random() * 2);
    } else if (chosenArchetype === 'nailbiter' || chosenArchetype === 'cup_upset') {
      targetSpread = 1 + (Math.random() < 0.40 ? 1 : 0); // 1 or 2 goals
    } else if (chosenArchetype === 'defensive_duel') {
      targetSpread = 1 + Math.floor(Math.random() * 4); // 1 to 4 goals
    } else if (chosenArchetype === 'blowout') {
      // 7 to 13 goal difference (Authentic blowout margin)
      targetSpread = 7 + Math.floor(Math.random() * 7); 
    } else {
      targetSpread = 3 + Math.floor(Math.random() * 4); // 3 to 6 goals
    }

    // Determine winner based on pWin
    const playerWins = Math.random() < pWin;
    let targetPlayerFinal = baseGoals;
    let targetOppFinal = baseGoals;

    if (targetSpread === 0) {
      targetPlayerFinal = baseGoals;
      targetOppFinal = baseGoals;
    } else {
      let winnerScore = Math.round(baseGoals + targetSpread / 2);
      let loserScore = winnerScore - targetSpread;

      // Absolute limits
      if (loserScore < 15) {
        const adjustment = 15 - loserScore;
        loserScore = 15;
        winnerScore += adjustment;
      }

      if (winnerScore > 46) {
        const excess = winnerScore - 46;
        winnerScore = 46;
        loserScore = Math.max(15, loserScore - excess);
      }

      targetPlayerFinal = playerWins ? winnerScore : loserScore;
      targetOppFinal = playerWins ? loserScore : winnerScore;
    }

    targetPlayerFinal = Math.min(46, Math.max(15, targetPlayerFinal));
    targetOppFinal = Math.min(46, Math.max(15, targetOppFinal));

    // Align 2nd-leg goals with Two-Legged Aggregate outcome when playing a European QF 2nd Leg
    if (twoLeggedTie) {
      const m1 = twoLeggedTie.firstLegMargin; // positive = player leads entering 2nd leg
      if (targetSpread === 0) {
        // Level on aggregate at 60'
        const p2 = Math.max(18, Math.min(40, baseGoals - Math.floor(m1 / 2)));
        const o2 = Math.max(18, Math.min(40, p2 + m1));
        targetPlayerFinal = p2;
        targetOppFinal = o2;
      } else {
        const desiredAggMargin = playerWins ? Math.max(1, targetSpread) : -Math.max(1, targetSpread);
        const neededLeg2Margin = desiredAggMargin - m1;
        const p2 = Math.max(18, Math.min(42, Math.round(baseGoals + neededLeg2Margin / 2)));
        const o2 = Math.max(18, Math.min(42, p2 - neededLeg2Margin));
        targetPlayerFinal = p2;
        targetOppFinal = o2;
      }
    }

    // 5. Generate Match Highlight Events with Rich Handball Realism Variety
    const winnerName = playerWins ? (playerClub?.name || matchData.playerClubName) : matchData.opponentName;
    const loserName = playerWins ? matchData.opponentName : (playerClub?.name || matchData.playerClubName);
    const activeCupLabel = isCupMatch ? (matchData.cupName || 'Cup Clash') : 'Decider';

    const events: Array<{ minute: number; text: string; icon: string; team: 'player' | 'opp' | 'neutral'; isTurningPoint?: boolean }> = [];

    // Slot 1: Minutes 10'–18' (Storyline Opener: Derby / Alumni / Two-Legged / Final4 / Standard)
    const slot1Roll = Math.random();
    if (alumniReunion) {
      events.push({
        minute: 14,
        text: alumniReunion.commentaryLine,
        icon: 'fas fa-user-graduate',
        team: 'neutral',
        isTurningPoint: true,
      });
    } else if (derbyInfo?.isDerby) {
      events.push({
        minute: 12,
        text: `🔥 ${derbyInfo.derbyName} Intensity! Thunderous tackles on the 9m line as both fan sections turn the arena into a cauldron.`,
        icon: 'fas fa-fire',
        team: 'neutral',
        isTurningPoint: true,
      });
    } else if (twoLeggedTie) {
      events.push({
        minute: 13,
        text: `⚔️ Two-Legged European Tie: ${twoLeggedTie.firstLegMargin >= 0 ? `${playerClub?.name || matchData.playerClubName} manage their 1st-leg lead` : `${playerClub?.name || matchData.playerClubName} press early to erase the 1st-leg deficit`}!`,
        icon: 'fas fa-scale-balanced',
        team: playerWins ? 'player' : 'opp',
      });
    } else if (final4Fatigue && final4Fatigue.netOvrPenalty < -0.5) {
      events.push({
        minute: 15,
        text: `⏱️ Final4 Weekend Legs: Playing 2 matches in 24 hours tests both rotations early inside ${final4Fatigue.venueName}.`,
        icon: 'fas fa-heart-pulse',
        team: 'neutral',
      });
    } else if (slot1Roll < 0.35) {
      events.push({
        minute: 10 + Math.floor(Math.random() * 6),
        text: `🧤 Miraculous point-blank 6m kick save by the goalkeeper denies ${loserName} a clear breakthrough!`,
        icon: 'fas fa-hand-holding-hand',
        team: playerWins ? 'player' : 'opp'
      });
    } else if (slot1Roll < 0.65) {
      events.push({
        minute: 12 + Math.floor(Math.random() * 6),
        text: `⚡ First-wave lightning fast-break wing rush lasers into the top corner at full sprint!`,
        icon: 'fas fa-bolt',
        team: playerWins ? 'player' : 'opp'
      });
    } else {
      events.push({
        minute: 11 + Math.floor(Math.random() * 6),
        text: `📢 Deafening acoustic cauldron roar ignites the ${activeCupLabel} arena as ${loserName} mounts aggressive opening duels.`,
        icon: 'fas fa-bullhorn',
        team: 'neutral'
      });
    }

    // Slot 2: Minutes 22'–34' (Mid-Game Tactical & Physical Battle)
    const slot2Roll = Math.random();
    if (slot2Roll < 0.28) {
      events.push({
        minute: 24 + Math.floor(Math.random() * 6),
        text: `🤾‍♂️ Spectacular Kempa-Trick! Backcourt lob met in mid-air above the crease and hammered home!`,
        icon: 'fas fa-hands-clapping',
        team: playerWins ? 'player' : 'opp',
        isTurningPoint: true
      });
    } else if (slot2Roll < 0.54) {
      events.push({
        minute: 26 + Math.floor(Math.random() * 5),
        text: `⚡ 2-Minute Suspension: Bone-jarring body check on the 9m line stops a charging backcourt shooter.`,
        icon: 'fas fa-stopwatch',
        team: 'neutral'
      });
    } else if (slot2Roll < 0.78) {
      events.push({
        minute: 28 + Math.floor(Math.random() * 6),
        text: `🧤 7-Meter Penalty Denial: Goalkeeper reads the wrist angle and deflects the penalty with a high leg save!`,
        icon: 'fas fa-hand-holding-hand',
        team: playerWins ? 'player' : 'opp',
        isTurningPoint: true
      });
    } else {
      events.push({
        minute: 25 + Math.floor(Math.random() * 6),
        text: `🔥 Furious 4-0 Unanswered Run: Underdog momentum tilts the tie as ${winnerName} takes charge!`,
        icon: 'fas fa-fire',
        team: playerWins ? 'player' : 'opp',
        isTurningPoint: true
      });
    }

    // Slot 3: Minutes 36'–48' (Second-Half Tactical Gambles & Ref Drama)
    const slot3Roll = Math.random();
    if (slot3Roll < 0.30) {
      events.push({
        minute: 38 + Math.floor(Math.random() * 6),
        text: `🥅 7v6 Empty Net Tactical Gamble: Overload attack pulls the goalkeeper to punch through for a line pivot goal.`,
        icon: 'fas fa-users-gear',
        team: playerWins ? 'player' : 'opp'
      });
    } else if (slot3Roll < 0.55) {
      events.push({
        minute: 40 + Math.floor(Math.random() * 6),
        text: `🎯 35-Meter Empty-Net Goal: Interception on the 9m line! Defender lofts a full-court strike into the vacant net!`,
        icon: 'fas fa-bullseye',
        team: playerWins ? 'player' : 'opp',
        isTurningPoint: true
      });
    } else if (slot3Roll < 0.80) {
      events.push({
        minute: 44 + Math.floor(Math.random() * 5),
        text: `⚠️ Passive Play Warning: Referees raise hands with 4 passes left! Playmaker fires a desperate 10m laser that beats the block!`,
        icon: 'fas fa-triangle-exclamation',
        team: 'neutral'
      });
    } else {
      events.push({
        minute: 46 + Math.floor(Math.random() * 4),
        text: `🟥 Red Card Disqualification! Third 2-minute penalty forces an emotional defensive ejection from the match!`,
        icon: 'fas fa-square',
        team: 'neutral',
        isTurningPoint: true
      });
    }

    // Slot 4: Minutes 54'–60' (Crunch Time & Decisive Climax)
    if (chosenArchetype === 'overtime' || chosenArchetype === 'shootout') {
      events.push({
        minute: 59,
        text: `🔥 59' Buzzer-Beater Equalizer! Desperation 10-meter missile hits the underside of the bar with 2 seconds left to force overtime!`,
        icon: 'fas fa-fire',
        team: 'neutral',
        isTurningPoint: true
      });
    } else if (chosenArchetype === 'cup_upset' || chosenArchetype === 'nailbiter') {
      events.push({
        minute: 58 + Math.floor(Math.random() * 2),
        text: Math.random() < 0.5
          ? `🚀 Clutch Final-Minute Breakthrough: ${winnerName} slices through the 6:0 block to bury the cup-winning goal!`
          : `🧤 Heroic Buzzer Stop: Goalkeeper denies a 1-on-1 breakthrough with 3 seconds remaining to seal victory!`,
        icon: 'fas fa-trophy',
        team: playerWins ? 'player' : 'opp',
        isTurningPoint: true
      });
    } else if (chosenArchetype === 'defensive_duel') {
      events.push({
        minute: 59,
        text: `🛡️ Steel Curtain 6:0 Defense: Backcourt wall blocks two final shots as the buzzer sounds in a defensive masterclass!`,
        icon: 'fas fa-shield-halved',
        team: playerWins ? 'player' : 'opp',
        isTurningPoint: true
      });
    } else {
      events.push({
        minute: 58,
        text: `⚡ Decisive Fast Break: Rapid transition conversion seals an unassailable advantage for ${winnerName}!`,
        icon: 'fas fa-bolt',
        team: playerWins ? 'player' : 'opp',
        isTurningPoint: true
      });
    }

    // Slot 5: Overtime Drama (68' - 70') if applicable
    if (chosenArchetype === 'overtime') {
      events.push({
        minute: 68,
        text: `⚡ Overtime Drama: Thunderous 9m missile breaks the deadlock in extra time to send ${winnerName} through!`,
        icon: 'fas fa-bolt',
        team: playerWins ? 'player' : 'opp',
        isTurningPoint: true
      });
    } else if (chosenArchetype === 'shootout') {
      events.push({
        minute: 70,
        text: `🎯 70' Sudden-Death Penalty Shootout: Deadlocked after extra time! Match winner decided from the 7-meter line!`,
        icon: 'fas fa-crosshairs',
        team: 'neutral',
        isTurningPoint: true
      });
    }

    setMatchEvents(events);

    // 6. Interactive Match Initialization & Interval
    const ctx = {
      t: 0,
      s: [0, 0] as [number, number],
      targetPlayerFinal,
      targetOppFinal,
      playerWins,
      chosenArchetype,
      opponentOvr
    };
    matchContextRef.current = ctx;
    runMatchInterval(ctx);
  };

  const getClutchProbs = () => {
    if (!gkStats) return { power: 0, bounce: 0, lob: 0, specialist: 0 };
    return calculateClutch7mProbs(gkStats, {
      playerOvr: matchData.playerOvr ?? clubState?.baseOvr,
      opponentOvr: matchData.opponentOvr,
      headCoachArchetype,
    });
  };

  const handleSafeResolve = (won: boolean, finalScore: [number, number]) => {
    if (hasResolvedRef.current) return;
    hasResolvedRef.current = true;
    onResolve(won, finalScore, {
      archetype: matchContextRef.current?.chosenArchetype,
      margin: Math.abs((finalScore?.[0] ?? 0) - (finalScore?.[1] ?? 0)),
    });
  };

  const executeClutch = (type: 'power' | 'bounce' | 'lob' | 'specialist') => {
    if (clutchExecutedRef.current || clutchDesc !== null) return;
    clutchExecutedRef.current = true;
    const probs = getClutchProbs();
    const isWin = Math.random() < probs[type];

    let msg = '';
    if (type === 'power') msg = isWin ? 'A thunderous strike rockets into the top corner!' : 'Saved! The goalkeeper read the sheer power.';
    if (type === 'bounce') msg = isWin ? 'Sneaky bounce shot skips beneath the keeper!' : 'Kick save! The tall frame deflected it.';
    if (type === 'lob') msg = isWin ? 'Audacious panenka lob leaves the arena roaring!' : 'Caught cleanly. Arrogance punished on the buzzer.';
    if (type === 'specialist') msg = isWin ? 'Ice in the veins. Specialist buries it with surgical precision.' : 'Unbelievable stop. The specialist is denied.';

    setResult(isWin);
    if (isWin) {
      setScore((prev) => [prev[0] + 1, prev[1]]);
    } else {
      setScore((prev) => [prev[0], prev[1] + 1]);
    }
    setFinishSuffix(' (p)');
    setClutchDesc(msg);
    if (resultTimeoutRef.current) clearTimeout(resultTimeoutRef.current);
    resultTimeoutRef.current = setTimeout(() => {
      setStage('result');
    }, simSpeedRef.current === 2 ? 750 : 1300);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || (activeEl as HTMLElement).isContentEditable)) {
        return;
      }
      if (stage === 'match' && (e.key === ' ' || e.code === 'Space')) {
        e.preventDefault();
        e.stopPropagation();
        handleInstantResult();
      } else if (stage === 'result' && (e.key === ' ' || e.code === 'Space' || e.key === 'Enter')) {
        e.preventDefault();
        e.stopPropagation();
        handleSafeResolve(result || false, score as [number, number]);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [stage, result, score, onResolve]);

  const getResultWording = () => {
    const tier = matchData.tier || useGameStore.getState().club.tier || 1;
    const isTier2Reserve = tier === 2 && isReserveClub(playerClub?.name || matchData.playerClubName || '');
    if (matchData.type === 'championship_decider') {
      const lossText = matchData.isDirect
        ? `${matchData.opponentName} wins and steals the championship trophy!`
        : `${matchData.rivalName} wins their fixture and clinches the league title!`;
      return result
        ? `Victory confirmed! You are officially crowned Champions!`
        : tier > 1 && !isTier2Reserve
        ? `${lossText} However, promotion as league runner-up remains secured!`
        : lossText;
    } else if (matchData.type === 'relegation_playoff') {
      return result
        ? `You held firm against ${matchData.opponentName} and retained your ${tier === 1 ? 'top-flight' : 'division'} status!`
        : `${matchData.opponentName} wins the decider and relegates your club.`;
    } else if (matchData.type === 'playoff') {
      return result
        ? `You conquered ${matchData.opponentName} to win promotion!`
        : `${matchData.opponentName} shuts down your promotion bid.`;
    } else if (matchData.type === 'rival_cup_clash') {
      return result
        ? `You ousted bitter rival ${matchData.opponentName} in spectacular fashion!`
        : `${matchData.opponentName} claims bragging rights and knocks you out.`;
    } else if (matchData.type === 'euro_supercup') {
      return result
        ? `You defeated ${matchData.opponentName} in ${hostArena} to lift the ${matchData.title || 'European Supercup'} curtain-raiser!`
        : `${matchData.opponentName} claims the ${matchData.title || 'European Supercup'} trophy.`;
    } else if (matchData.type === 'domestic_supercup') {
      return result
        ? `You defeated ${matchData.opponentName} in ${hostArena} to hoist the ${matchData.title || 'Supercup'} and open the new campaign with silverware!`
        : `${matchData.opponentName} wins the ${matchData.title || 'Supercup'} season curtain-raiser.`;
    } else if (isIhfMatch) {
      return result
        ? `You defeated ${matchData.opponentName} to lift the IHF Super Globe · Club World Championship trophy!`
        : `${matchData.opponentName} claims the Club World Championship title.`;
    } else if (matchData.type === 'cl_final') {
      return result
        ? `You defeated ${matchData.opponentName} to conquer Europe and lift the EHF Champions League!`
        : `${matchData.opponentName} takes the Champions League crown.`;
    } else if (
      matchData.type.includes('final') &&
      matchData.type !== 'cup_sf' &&
      matchData.type !== 'euro_cup_sf' &&
      matchData.type !== 'cl_sf'
    ) {
      return result
        ? `You defeated ${matchData.opponentName} to hoist the silverware!`
        : `${matchData.opponentName} wins the final.`;
    } else {
      return result
        ? `You defeated ${matchData.opponentName} and advance to the next round!`
        : `${matchData.opponentName} brings your cup run to a close.`;
    }
  };

  const getResultTitle = () => {
    if (matchData.type === 'relegation_playoff') {
      return result ? 'SURVIVAL SECURED!' : 'RELEGATED';
    }
    if (matchData.type === 'rival_cup_clash') {
      return result ? 'DERBY TRIUMPH!' : 'DERBY HEARTBREAK';
    }
    if (matchData.type === 'playoff') {
      return result ? 'PROMOTION WON!' : 'PLAYOFF DEFEAT';
    }
    if (matchData.type === 'championship_decider') {
      return result ? 'CHAMPIONS OF THE REALM!' : 'TITLE LOSS';
    }
    if (matchData.type === 'euro_supercup') {
      return result ? 'EUROPEAN SUPERCUP WINNERS!' : 'SUPERCUP DEFEAT';
    }
    if (matchData.type === 'domestic_supercup') {
      return result ? 'SUPERCUP CHAMPIONS!' : 'SUPERCUP DEFEAT';
    }
    if (isIhfMatch) {
      return result ? 'CLUB WORLD CHAMPIONS!' : 'WORLD FINAL DEFEAT';
    }
    if (matchData.type === 'cl_final') {
      return result ? 'CHAMPIONS OF EUROPE!' : 'FINAL DEFEAT';
    }
    return result ? 'VICTORY!' : 'DEFEAT';
  };

  return (
    <div role="dialog" aria-modal="true" data-broadcast-dark="true" className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-5 bg-black/90 backdrop-blur-xl animate-fade-in">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        data-broadcast-category={brandTheme.category}
        className="relative w-full max-w-2xl mx-auto rounded-[28px] bg-gradient-to-b from-[#13141c] via-[#0e0f15] to-[#0a0b10] overflow-hidden flex flex-col max-h-[min(92dvh,92vh)]"
        style={{
          border: `1px solid ${brandTheme.cardBorder}`,
          boxShadow: `${brandTheme.cardGlow}, 0 25px 60px rgba(0,0,0,0.92)`,
        }}
      >
        {/* Ambient Halo & Top Broadcast Color Bar */}
        <div
          className="absolute -top-24 left-1/2 -translate-x-1/2 w-88 h-48 rounded-full blur-[64px] opacity-25 pointer-events-none"
          style={{
            backgroundColor: matchData.isRivalClash
              ? '#f43f5e'
              : brandTheme.primaryHex,
          }}
        />
        <div
          className="absolute inset-x-0 top-0 h-[3px] pointer-events-none z-30"
          style={{ background: brandTheme.topHairlineGradient }}
        />

        {/* ========================================================================= */}
        {/* OFFICIAL BROADCASTING SUITE HEADER BAR                                    */}
        {/* ========================================================================= */}
        <div
          className="w-full px-3.5 sm:px-5 py-2.5 sm:py-3 border-b border-white/[0.08] flex items-center justify-between text-xs gap-2 relative z-20"
          style={{ background: brandTheme.headerWash }}
        >
          {/* Left: Clean LIVE Indicator & Host Arena */}
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-red-950/40 border border-red-500/35 shadow-[0_0_12px_rgba(239,68,68,0.22)] text-[10px] font-mono font-bold text-red-100 shrink-0">
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500 shadow-[0_0_8px_#ef4444]" />
              </span>
              <span>{cleanBroadcastBadge(broadcastPackage.networkBadge, isModActive)}</span>
            </div>

            <span className="text-zinc-600 shrink-0">·</span>

            {/* Host Arena + Home / Away / Neutral indicator */}
            <div className="text-[10px] sm:text-[11px] text-zinc-200 font-mono flex items-center gap-1.5 min-w-0">
              <span
                data-testid="keymatch-venue-badge"
                className={`px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider shrink-0 border ${
                  keyMatchVenue.venueMode === 'home'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                    : keyMatchVenue.venueMode === 'away'
                    ? 'bg-amber-500/20 text-amber-300 border-amber-400/40'
                    : 'bg-sky-500/20 text-sky-200 border-sky-400/40'
                }`}
              >
                {keyMatchVenue.venueLabel}
              </span>
              <span className="hidden sm:inline-flex items-center gap-1.5 min-w-0">
                <i
                  className="fas fa-location-dot text-[10px] shrink-0"
                  style={{ color: brandTheme.badgeTextHex }}
                />
                <span className="truncate">{keyMatchVenue.arenaName}</span>
              </span>
            </div>
          </div>

          {/* Right: Broadcaster Logo */}
          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden md:inline text-[10px] font-mono text-zinc-300/80 uppercase tracking-wider truncate max-w-[260px] lg:max-w-none">
              {broadcastPackage.networkTag}
            </span>
            <BroadcastLogo packageOrKey={broadcastPackage} size="sm" isModActive={isModActive} />
          </div>
        </div>

        {/* ========================================================================= */}
        {/* STAGE 1: INTRO / PRE-MATCH BROADCAST BUILDUP                              */}
        {/* ========================================================================= */}
        {stage === 'intro' && (
          <div ref={stageContainerRef} className="p-4 sm:p-6 flex flex-col gap-4 relative overflow-y-auto custom-scrollbar z-10 flex-1 min-h-0">
            {/* Top Match Card Plaque */}
            <div
              className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 sm:p-5 rounded-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
              style={{
                background: `linear-gradient(135deg, ${hexToRgba(brandTheme.primaryHex, 0.1)} 0%, rgba(255,255,255,0.02) 60%, rgba(0,0,0,0.22) 100%)`,
                border: `1px solid ${hexToRgba(brandTheme.primaryHex, 0.3)}`,
              }}
            >
              {/* Left Competition Emblem / Trophy & Match Identity */}
              <div className="flex items-center gap-3.5 sm:gap-4 w-full sm:w-auto min-w-0">
                {isRelegationBattle ? (
                  <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/35 flex items-center justify-center text-rose-400 text-2xl shadow-lg shrink-0">
                    <i className="fas fa-shield-halved animate-pulse" />
                  </div>
                ) : (
                  <div className="relative shrink-0 flex items-center justify-center">
                    <div
                      className="w-14 h-14 rounded-2xl flex items-center justify-center p-2 shadow-lg"
                      style={{
                        backgroundColor: hexToRgba(brandTheme.primaryHex, 0.14),
                        border: `1px solid ${hexToRgba(brandTheme.primaryHex, 0.38)}`,
                      }}
                    >
                      <CompetitionLogo
                        kind={brandTheme.competitionLogoKind}
                        country={clubCountry}
                        tier={matchData.tier || clubState?.tier || 1}
                        className="w-10 h-10 object-contain drop-shadow"
                      />
                    </div>
                    <div className="hidden sm:block absolute -bottom-1.5 -right-1.5 scale-[0.58] origin-bottom-right">
                      <TrophyGraphic
                        size="sm"
                        showStars={false}
                        type={isIhfMatch ? 'globe' : isEuroMatch ? 'euro' : matchData.type === 'championship_decider' ? 'league' : 'cup'}
                      />
                    </div>
                  </div>
                )}

                <div className="flex flex-col min-w-0 flex-1">
                  {/* Pills Row */}
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span
                      className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full"
                      style={{
                        backgroundColor: brandTheme.badgeBg,
                        border: `1px solid ${brandTheme.badgeBorder}`,
                        color: brandTheme.badgeTextHex,
                      }}
                    >
                      {isRelegationBattle
                        ? 'RELEGATION FIGHT'
                        : isIhfMatch
                        ? 'WORLD CHAMPIONSHIP'
                        : matchData.type === 'euro_supercup'
                        ? 'EUROPEAN SUPERCUP'
                        : matchData.type === 'domestic_supercup'
                        ? 'SUPERCUP OPENER'
                        : isEuroMatch
                        ? 'EUROPEAN CROWN'
                        : matchData.type === 'championship_decider'
                        ? 'TITLE RACE'
                        : matchData.type === 'playoff'
                        ? 'PROMOTION PLAYOFF'
                        : 'NATIONAL CUP'}
                    </span>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/[0.06] border border-white/10 text-zinc-200">
                      {isRelegationBattle
                        ? 'SURVIVAL PLAYOFF'
                        : isSupercupMatch
                        ? 'FINAL'
                        : matchData.type?.includes('qf')
                        ? 'QUARTER-FINAL'
                        : matchData.type?.includes('sf')
                        ? 'SEMI-FINAL'
                        : matchData.type?.includes('final')
                        ? 'FINAL'
                        : isDecisionDay
                        ? 'DECISION DAY'
                        : 'KEY MATCH'}
                    </span>
                  </div>

                  {/* Cup / Competition Title */}
                  <h2 className="text-base sm:text-2xl font-black text-white tracking-tight leading-tight uppercase break-words">
                    {isRelegationBattle 
                      ? 'RELEGATION DECIDER · SURVIVAL BATTLE' 
                      : isSupercupMatch
                      ? matchData.title
                      : (matchData.cupName || (isIhfMatch ? 'IHF Super Globe · Club World Championship' : (matchData.type === 'cl_sf' || matchData.type === 'cl_final' ? 'EHF Champions League' : (isEuroMatch ? (matchData.subtitle?.toUpperCase().includes('EUROPEAN CUP') ? 'EHF European Cup' : 'EHF European League') : matchData.title))))}
                  </h2>

                  {/* Stadium & Capacity Subtitle */}
                  <div className="flex items-center gap-1.5 text-xs text-zinc-400 mt-0.5 flex-wrap">
                    <span
                      className={`text-[9px] font-mono font-black uppercase tracking-wider px-1.5 py-0.5 rounded border ${
                        keyMatchVenue.venueMode === 'home'
                          ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                          : keyMatchVenue.venueMode === 'away'
                          ? 'bg-amber-500/15 border-amber-400/35 text-amber-300'
                          : 'bg-indigo-500/15 border-indigo-400/35 text-indigo-300'
                      }`}
                    >
                      {keyMatchVenue.venueMode === 'home'
                        ? 'HOME'
                        : keyMatchVenue.venueMode === 'away'
                        ? 'AWAY'
                        : 'NEUTRAL'}
                    </span>
                    <i
                      className="fas fa-location-dot text-[11px] shrink-0"
                      style={{ color: brandTheme.badgeTextHex }}
                    />
                    <span className="truncate max-w-[180px] sm:max-w-none">{keyMatchVenue.arenaName}</span>
                    <span className="hidden sm:inline" aria-hidden="true">·</span>
                    <span className="tabular-nums shrink-0">
                      {keyMatchVenue.capacity.toLocaleString()} capacity
                    </span>
                  </div>
                </div>
              </div>

              {/* Right Head Coach Plaque */}
              <div className="w-full sm:w-auto shrink-0 bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 sm:px-4 sm:py-2.5 flex flex-row sm:flex-col items-center sm:items-end justify-between sm:justify-start gap-1">
                <span className="text-[10px] uppercase tracking-widest text-zinc-400 font-extrabold font-mono">
                  HEAD COACH
                </span>
                <span className="text-xs sm:text-sm font-bold text-white tracking-tight truncate">
                  {useGameStore.getState().managerName || 'Head Coach'}
                </span>
                <span className="text-[10px] sm:text-[11px] text-zinc-400 truncate">
                  {useGameStore.getState().tactic || 'Staff Lead'}
                </span>
              </div>
            </div>

            {/* Matchday Head-to-Head Card */}
            <div className="rounded-2xl bg-white/[0.02] border border-white/[0.08] p-4 sm:p-5 flex flex-col gap-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]">
              {/* Header row */}
              <div className="flex items-center justify-between text-xs border-b border-white/[0.06] pb-2.5">
                <div className="flex items-center gap-2 text-zinc-300 font-bold uppercase tracking-wider text-[11px] flex-wrap">
                  <div className="flex items-center gap-1.5">
                    <i
                      className="fas fa-hand-fist text-xs shrink-0"
                      style={{ color: brandTheme.badgeTextHex }}
                    />
                    <span>HEAD TO HEAD MATCHUP</span>
                  </div>
                  {oppNarrativeTag && (
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border tracking-wider animate-pulse ${oppNarrativeTag.className}`}>
                      {oppNarrativeTag.text}
                    </span>
                  )}
                </div>
                <div className="shrink-0 flex items-center">
                  <BroadcastLogo packageOrKey={broadcastPackage} size="xs" isModActive={isModActive} />
                </div>
              </div>

              {/* VS Head to Head Row */}
              <div className="grid grid-cols-5 items-center py-2 text-center">
                {/* Home Club */}
                <div className="col-span-2 flex flex-col items-center">
                  <ClubLogo
                    name={playerClub?.name || matchData.playerClubName}
                    color={playerClub?.color}
                    logo={playerClub?.logo}
                    className="w-14 h-14 sm:w-16 sm:h-16 object-contain drop-shadow-lg mb-1.5"
                    fallbackClassName="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-center font-black text-xl text-white mb-1.5"
                  />
                  <div className="flex flex-col items-center leading-none">
                    <div className={`text-3xl sm:text-4xl font-black tabular-nums tracking-tight ${getOvrColor(Math.min(100, matchData.playerOvr), 70)}`}>
                      {Math.min(100, matchData.playerOvr)}
                    </div>
                    <span className="text-[9px] font-mono font-bold uppercase tracking-[0.16em] text-zinc-400 mt-1">
                      OVR
                    </span>
                  </div>
                  <div className="text-white font-bold text-xs sm:text-sm tracking-tight truncate max-w-full mt-1">
                    {matchData.playerClubName}
                  </div>
                  <div className="text-[10px] text-zinc-400 uppercase font-mono tracking-wider">
                    {useGameStore.getState().tactic?.toUpperCase() || 'TOTAL HANDBALL'}
                  </div>
                </div>

                {/* VS Center */}
                <div className="col-span-1 flex flex-col items-center justify-center">
                  <span className="text-sm font-mono font-extrabold text-zinc-500">VS</span>
                  <span className="text-[10px] font-mono text-zinc-500 mt-0.5">60' K.O.</span>
                </div>

                {/* Away Club */}
                <div className="col-span-2 flex flex-col items-center">
                  <ClubLogo
                    name={oppClub?.name || matchData.opponentName}
                    color={oppClub?.color}
                    logo={oppClub?.logo}
                    className="w-14 h-14 sm:w-16 sm:h-16 object-contain drop-shadow-lg mb-1.5"
                    fallbackClassName="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-center font-black text-xl text-white mb-1.5"
                  />
                  <div className="flex flex-col items-center leading-none">
                    <div className={`text-3xl sm:text-4xl font-black tabular-nums tracking-tight ${getOvrColor(Math.min(100, matchData.opponentOvr), 70)}`}>
                      {Math.min(100, matchData.opponentOvr)}
                    </div>
                    <span className="text-[9px] font-mono font-bold uppercase tracking-[0.16em] text-zinc-400 mt-1">
                      OVR
                    </span>
                  </div>
                  <div className="text-white font-bold text-xs sm:text-sm tracking-tight truncate max-w-full mt-1">
                    {matchData.opponentName}
                  </div>
                  <div className="text-[10px] text-zinc-400 uppercase font-mono tracking-wider">
                    {hasTacticalGenius
                      ? matchData.opponentTactic || opponentPlaystyle.shortName
                      : opponentPlaystyle.shortName}
                  </div>
                </div>
              </div>
            </div>

            {/* Standings Table on Decision Day */}
            {isDecisionDay && (
              <div
                className="w-full bg-white/[0.02] rounded-2xl p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] text-left"
                style={{ border: `1px solid ${hexToRgba(brandTheme.primaryHex, 0.3)}` }}
              >
                <div
                  className="text-[10px] font-extrabold uppercase tracking-wider flex items-center justify-between pb-2 mb-2 border-b border-white/[0.08]"
                  style={{ color: brandTheme.badgeTextHex }}
                >
                  <span className="flex items-center gap-1.5">
                    <i
                      className={`fas ${isRelegationBattle ? 'fa-triangle-exclamation' : 'fa-table-list'} text-xs`}
                      style={{ color: brandTheme.badgeTextHex }}
                    />
                    <span>{isRelegationBattle ? 'RELEGATION BATTLE · LIVE DROP ZONE' : (broadcastPackage.decisionDayShow || 'OFFICIAL LIVE STANDINGS')}</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const el = document.getElementById('tactical-directives-section');
                        el?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="sm:hidden px-2 py-0.5 rounded-lg font-sans font-bold text-[10px] flex items-center gap-1 active:scale-95 cursor-pointer"
                      style={{
                        backgroundColor: brandTheme.badgeBg,
                        border: `1px solid ${brandTheme.badgeBorder}`,
                        color: brandTheme.badgeTextHex,
                      }}
                    >
                      <i className="fas fa-bolt text-[10px]" />
                      <span>Tactics</span>
                    </button>
                    <span className="font-mono text-zinc-400 text-[10px]">
                      {isRelegationBattle ? 'SURVIVAL DECIDER' : 'FINAL MATCHDAY'}
                    </span>
                  </div>
                </div>

                {/* Table Column Headers */}
                <div className="flex items-center justify-between text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400 px-2.5 py-1 mb-1 border-b border-white/[0.04]">
                  <div className="flex-1 min-w-0 flex items-center gap-2">
                    <span className="w-5 text-center shrink-0">#</span>
                    <span>Club</span>
                  </div>
                  <div className="flex items-center shrink-0 font-mono">
                    <span className="hidden sm:inline-block w-14 text-right pr-2">GD</span>
                    <span className="w-14 sm:w-20 text-right pr-1.5 sm:pr-2">PTS</span>
                    <span className="w-20 sm:w-24 text-right">Stake</span>
                  </div>
                </div>

                {/* Table Rows */}
                <div className="flex flex-col gap-1.5 text-xs">
                  {decisionDayStandings.map((team: any, idx: number) => {
                    const isPlayer = team.name === matchData.playerClubName;
                    const isDrop = team.stake?.includes('DROP') || team.stake?.includes('RELEGATED') || team.status === 'RELEGATED';
                    const isPlayoff = team.stake?.includes('PLAYOFF') || team.status === 'PLAYOFF';
                    const isSafe = team.stake?.includes('SAFE') || team.stake?.includes('SURVIVED');

                    return (
                      <div
                        key={`${team.name}-${idx}`}
                        className={`flex items-center justify-between py-2 px-2.5 rounded-xl border transition ${
                          isPlayer
                            ? isRelegationBattle
                              ? (result === true 
                                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200 font-bold shadow-sm' 
                                  : 'bg-rose-500/15 border-rose-500/40 text-rose-200 font-bold shadow-sm')
                              : 'bg-amber-400/10 border-amber-400/35 text-amber-200 font-bold shadow-sm'
                            : 'bg-black/30 border-white/5 text-zinc-300'
                        }`}
                      >
                        <div className="flex-1 min-w-0 flex items-center gap-2">
                          <span className={`w-5 text-center font-mono font-bold shrink-0 ${
                            isPlayer 
                              ? (isRelegationBattle 
                                  ? (result === true ? 'text-emerald-300 font-black' : 'text-rose-300 font-black') 
                                  : 'text-amber-300 font-black') 
                              : isDrop ? 'text-rose-500/70' : 'text-zinc-500'
                          }`}>
                            {team.pos}.
                          </span>
                          <span className={`truncate font-semibold ${isPlayer ? 'text-white' : 'text-zinc-200'}`}>
                            {team.name}
                          </span>
                        </div>
                        <div className="flex items-center shrink-0 font-mono">
                          <span className="hidden sm:inline-block w-14 text-right pr-2 text-zinc-400 tabular-nums text-xs font-semibold">
                            {team.diff || '+0'}
                          </span>
                          <span className={`w-14 sm:w-20 text-right pr-1.5 sm:pr-2 tabular-nums text-xs font-black ${
                            isPlayer 
                              ? (isRelegationBattle ? (result === true ? 'text-emerald-300' : 'text-rose-300') : 'text-amber-300') 
                              : 'text-white'
                          }`}>
                            {team.pts} <span className="hidden sm:inline text-[10px] font-bold text-zinc-400">PTS</span>
                          </span>
                          <div className="w-20 sm:w-24 flex justify-end">
                            {team.stake && (
                              <span className={`text-[10px] px-1.5 sm:px-2 py-0.5 rounded-md border font-bold tracking-tight shrink-0 ${
                                isDrop ? 'bg-rose-500/15 border-rose-500/30 text-rose-300' :
                                isPlayoff ? 'bg-amber-500/15 border-amber-500/30 text-amber-300' :
                                isSafe ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300' :
                                team.stake?.includes('TITLE') || team.stake?.includes('CHAMPIONS') ? 'bg-amber-400/20 border-amber-400/40 text-amber-200' :
                                team.stake?.includes('PROMOTED') ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300' :
                                'bg-white/5 border-white/10 text-zinc-300'
                              }`}>
                                {team.stake}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Director Recommendation & Tactical Choices Header */}
            <div className="flex items-center justify-between gap-1 flex-wrap text-xs pt-1">
              <div className="flex items-center gap-2 text-white font-bold tracking-tight">
                <i className="fas fa-clipboard-list text-sky-400" />
                <span>Head Coach Matchday Directives</span>
              </div>
              <span className="text-zinc-400 text-[11px] font-medium">Gameplan Approach</span>
            </div>

            {/* Calibrated Cup Matchup Factor Banner */}
            {(() => {
              const cupTone = classifyCupMatchupTone({
                isCupMatch,
                playerOvr: matchData.playerOvr || 75,
                opponentOvr: matchData.opponentOvr || 75,
                playerTier: playerClub?.tier,
                opponentTier: oppClub?.tier,
              });
              if (cupTone === 'cinderella') {
                return (
                  <div className="p-2.5 rounded-xl bg-purple-950/40 border border-purple-500/35 flex items-center gap-2.5 text-xs text-purple-200">
                    <i className="fas fa-sparkles text-purple-400 text-xs shrink-0" />
                    <span className="text-[11px] leading-tight">
                      <strong className="text-white">Cinderella Cup Momentum:</strong> A major rating gap gives this single-leg tie true giant-killer knockout tension.
                    </span>
                  </div>
                );
              }
              if (cupTone === 'tight_clash') {
                return (
                  <div className="p-2.5 rounded-xl bg-sky-950/35 border border-sky-500/30 flex items-center gap-2.5 text-xs text-sky-100">
                    <i className="fas fa-scale-balanced text-sky-400 text-xs shrink-0" />
                    <span className="text-[11px] leading-tight">
                      <strong className="text-white">Tight Knockout Clash:</strong> Evenly matched contenders—margins come down to tactical edge and 7m composure.
                    </span>
                  </div>
                );
              }
              return null;
            })()}

            {/* Multi-Season Club Feud Context */}
            {multiSeasonFeud && multiSeasonFeud.heat !== 'simmering' && (
              <div className="p-2.5 rounded-xl bg-rose-950/30 border border-rose-500/30 flex items-center gap-2.5 text-xs text-rose-100">
                <i className="fas fa-shield-halved text-rose-400 text-xs shrink-0" />
                <span className="text-[11px] leading-tight">
                  <strong className="text-white">{multiSeasonFeud.badgeLabel}:</strong> {multiSeasonFeud.storyline}
                </span>
              </div>
            )}

            {/* #4 Two-Legged European Quarter-Final Aggregate Banner */}
            {twoLeggedTie && (
              <div
                data-testid="keymatch-two-legged-banner"
                className="p-3 rounded-xl bg-sky-950/45 border border-sky-400/35 flex flex-col gap-1 text-left"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-sky-300">
                    TWO-LEGGED QUARTER-FINAL · DECISIVE 2ND LEG ({twoLeggedTie.secondLegVenue.toUpperCase()})
                  </span>
                  <span className="text-xs font-mono font-black text-white tabular-nums">
                    {twoLeggedTie.summaryLine}
                  </span>
                </div>
                <p className="text-[11px] text-sky-100/90 leading-snug">{twoLeggedTie.targetHint}</p>
              </div>
            )}

            {/* #4 Final4 Weekend Day 2 (2 Matches in 24 Hours) Fatigue Banner */}
            {final4Fatigue && (
              <div
                data-testid="keymatch-final4-fatigue-banner"
                className="p-3 rounded-xl bg-amber-950/35 border border-amber-400/35 flex flex-col gap-1 text-left"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-300">
                    {final4Fatigue.weekendTitle} · {final4Fatigue.venueName}
                  </span>
                  <span className="text-xs font-mono font-bold text-amber-200 tabular-nums">
                    {final4Fatigue.headline}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-200 leading-snug">{final4Fatigue.detail}</p>
              </div>
            )}

            {/* #5 Derby Heat & Youth Alumni Reunion ("The One Who Got Away") Callouts */}
            {derbyInfo?.isDerby && (
              <div
                data-testid="keymatch-derby-banner"
                className="p-2.5 rounded-xl bg-orange-950/35 border border-orange-400/35 flex items-center justify-between gap-2.5 text-xs text-left"
              >
                <div className="min-w-0">
                  <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-orange-300">
                    DERBY HEAT · {derbyInfo.derbyName}
                  </div>
                  <div className="text-[11px] text-zinc-200 leading-snug">{derbyInfo.subtitle}</div>
                </div>
              </div>
            )}

            {alumniReunion && (
              <div
                data-testid="keymatch-alumni-reunion-banner"
                className="p-2.5 rounded-xl bg-violet-950/35 border border-violet-400/35 flex items-center justify-between gap-2.5 text-xs text-left"
              >
                <div className="min-w-0">
                  <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-violet-300">
                    ALUMNI REUNION · {alumniReunion.headline}
                  </div>
                  <div className="text-[11px] text-zinc-200 leading-snug">{alumniReunion.subline}</div>
                </div>
              </div>
            )}

            {/* #6 Opponent Playstyle Scouting & Rock-Paper-Scissors Tactical Matchup Report */}
            <div
              data-testid="keymatch-scouting-report"
              className="p-3 rounded-xl bg-black/45 border border-white/[0.1] flex flex-col gap-1 text-left"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 text-[11px]">
                  <i className="fas fa-chess-knight text-sky-400 text-xs shrink-0" />
                  <span className="text-zinc-400 font-semibold uppercase tracking-wider text-[10px] font-mono">
                    Opponent Playstyle:
                  </span>
                  <span className="text-white font-bold">{opponentPlaystyle.name}</span>
                </div>
                <span className="text-[10px] font-mono font-semibold text-emerald-300">
                  Best Counter: {opponentPlaystyle.bestCounterLabel}
                </span>
              </div>
              <p className="text-[11px] text-zinc-300 leading-snug">
                {opponentPlaystyle.scoutingHint}
                {hasTacticalGenius ? ' · Tactical Mastermind boosts your counter edge (+1%).' : ''}
              </p>
            </div>

            {/* 4 Tactical Directives — Philosophy-Synergy & Playstyle Counter Aware */}
            <div id="tactical-directives-section" className="flex flex-col gap-2 w-full">
              {/* Option 1: Play to Squad Strengths (Executing Active Club Philosophy) */}
              {(() => {
                const cfg = directiveConfigs.SquadStrengths;
                const getIdentitySubtitle = () => {
                  switch (userTactic) {
                    case 'Aggressive 6-0':
                      return `Defensive 6:0 wall & physicality · Grinds tempo & forces tight 1–2 goal spreads (${cfg.bonus >= 0 ? '+' : ''}${cfg.bonus}%)`;
                    case 'Fast Break':
                      return `High-paced transition & counter · Accelerates scoring tempo & rapid breaks (${cfg.bonus >= 0 ? '+' : ''}${cfg.bonus}%)`;
                    case 'Playmaker Focus':
                      return `Structured set-plays & control · Minimizes turnovers and dictates match rhythm (${cfg.bonus >= 0 ? '+' : ''}${cfg.bonus}%)`;
                    case 'Offensive 3-2-1':
                      return `Offensive defense & turnovers · Active pressure on opposing passing lanes (${cfg.bonus >= 0 ? '+' : ''}${cfg.bonus}%)`;
                    case '7v6 Empty Net':
                      return `7v6 extra attacker overload · Creates numerical advantage in front of goal (${cfg.bonus >= 0 ? '+' : ''}${cfg.bonus}%)`;
                    default:
                      return `Disciplined execution of standard club identity · Baseline control (${cfg.bonus >= 0 ? '+' : ''}${cfg.bonus}%)`;
                  }
                };

                return (
                  <button
                    onClick={() => handlePlay('SquadStrengths', cfg.bonus)}
                    className={`group w-full p-3.5 sm:p-4 rounded-2xl bg-white/[0.025] hover:bg-white/[0.06] border transition duration-150 flex items-center justify-between gap-3 text-left cursor-pointer active:scale-[0.99] shadow-sm touch-manipulation ${
                      cfg.matchupVerdict === 'counter'
                        ? 'border-emerald-400/45 hover:border-emerald-400/70'
                        : 'border-white/[0.08] hover:border-sky-400/40'
                    }`}
                  >
                    <div className="flex flex-col min-w-0 flex-1">
                      <span className="text-white font-bold text-xs sm:text-sm tracking-tight group-hover:text-sky-300 transition-colors">
                        Execute {userTactic || 'Squad'} Identity{cfg.synergyLabel ? ` · ${cfg.synergyLabel}` : ''}
                        {cfg.matchupLabel && (
                          <span className={`ml-2 text-[10px] font-mono uppercase ${cfg.matchupVerdict === 'counter' ? 'text-emerald-300' : 'text-rose-300'}`}>
                            [{cfg.matchupLabel}]
                          </span>
                        )}
                      </span>
                      <span className="text-zinc-400 text-[11px] sm:text-xs">
                        {getIdentitySubtitle()}
                      </span>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-mono font-bold text-xs whitespace-nowrap shrink-0">
                      {formatKeyMatchDirectiveWinProbPct(safeBaseWinProb, cfg.bonus)}% Win Prob
                    </span>
                  </button>
                );
              })()}

              {/* Option 2: High Press Gamble / 7v6 Disruption */}
              <button
                onClick={() => handlePlay('Aggressive51', 0)}
                className={`group w-full p-3.5 sm:p-4 rounded-2xl bg-white/[0.025] hover:bg-white/[0.06] border transition duration-150 flex items-center justify-between gap-3 text-left cursor-pointer active:scale-[0.99] shadow-sm touch-manipulation ${
                  directiveConfigs.Aggressive51.matchupVerdict === 'counter'
                    ? 'border-emerald-400/45 hover:border-emerald-400/70'
                    : 'border-white/[0.08] hover:border-amber-400/40'
                }`}
              >
                <div className="flex flex-col min-w-0 flex-1">
                  <span className="text-white font-bold text-xs sm:text-sm tracking-tight group-hover:text-amber-300 transition-colors">
                    7-on-6 Powerplay / High Press Gamble{directiveConfigs.Aggressive51.synergyLabel ? ` · ${directiveConfigs.Aggressive51.synergyLabel}` : ''}
                    {directiveConfigs.Aggressive51.matchupLabel && (
                      <span className={`ml-2 text-[10px] font-mono uppercase ${directiveConfigs.Aggressive51.matchupVerdict === 'counter' ? 'text-emerald-300' : 'text-rose-300'}`}>
                        [{directiveConfigs.Aggressive51.matchupLabel}]
                      </span>
                    )}
                  </span>
                  <span className="text-zinc-400 text-[11px] sm:text-xs">
                    50% chance: +{directiveConfigs.Aggressive51.gambleHigh}% shock surge / 50% risk: {directiveConfigs.Aggressive51.gambleLow}% late burnout
                  </span>
                </div>
                <span className="px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 font-mono font-bold text-xs whitespace-nowrap shrink-0">
                  +{directiveConfigs.Aggressive51.gambleHigh}% / {directiveConfigs.Aggressive51.gambleLow}%
                </span>
              </button>

              {/* Option 3: All Out Attack / Blitz Fast-Break */}
              <button
                onClick={() => handlePlay('AllOutAttack', directiveConfigs.AllOutAttack.bonus)}
                className={`group w-full p-3.5 sm:p-4 rounded-2xl bg-white/[0.025] hover:bg-white/[0.06] border transition duration-150 flex items-center justify-between gap-3 text-left cursor-pointer active:scale-[0.99] shadow-sm touch-manipulation ${
                  directiveConfigs.AllOutAttack.matchupVerdict === 'counter'
                    ? 'border-emerald-400/45 hover:border-emerald-400/70'
                    : 'border-white/[0.08] hover:border-emerald-400/40'
                }`}
              >
                <div className="flex flex-col min-w-0 flex-1">
                  <span className="text-white font-bold text-xs sm:text-sm tracking-tight group-hover:text-emerald-300 transition-colors">
                    Blitz Fast-Break (All-Out Attack){directiveConfigs.AllOutAttack.synergyLabel ? ` · ${directiveConfigs.AllOutAttack.synergyLabel}` : ''}
                    {directiveConfigs.AllOutAttack.matchupLabel && (
                      <span className={`ml-2 text-[10px] font-mono uppercase ${directiveConfigs.AllOutAttack.matchupVerdict === 'counter' ? 'text-emerald-300' : 'text-rose-300'}`}>
                        [{directiveConfigs.AllOutAttack.matchupLabel}]
                      </span>
                    )}
                  </span>
                  <span className="text-zinc-400 text-[11px] sm:text-xs">
                    Offensive overload ({directiveConfigs.AllOutAttack.bonus >= 0 ? '+' : ''}{directiveConfigs.AllOutAttack.bonus}% Win Prob) · Higher tempo & transition pace (+3)
                  </span>
                </div>
                <span className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-mono font-bold text-xs whitespace-nowrap shrink-0">
                  {formatKeyMatchDirectiveWinProbPct(safeBaseWinProb, directiveConfigs.AllOutAttack.bonus)}% Win Prob
                </span>
              </button>

              {/* Option 4: 6:0 Defensive Wall */}
              <button
                onClick={() => handlePlay('Defense60', directiveConfigs.Defense60.bonus)}
                className={`group w-full p-3.5 sm:p-4 rounded-2xl bg-white/[0.025] hover:bg-white/[0.06] border transition duration-150 flex items-center justify-between gap-3 text-left cursor-pointer active:scale-[0.99] shadow-sm touch-manipulation ${
                  directiveConfigs.Defense60.matchupVerdict === 'counter'
                    ? 'border-emerald-400/45 hover:border-emerald-400/70'
                    : 'border-white/[0.08] hover:border-indigo-400/40'
                }`}
              >
                <div className="flex flex-col min-w-0 flex-1">
                  <span className="text-white font-bold text-xs sm:text-sm tracking-tight group-hover:text-indigo-300 transition-colors">
                    6:0 Fortress Defensive Wall{directiveConfigs.Defense60.synergyLabel ? ` · ${directiveConfigs.Defense60.synergyLabel}` : ''}
                    {directiveConfigs.Defense60.matchupLabel && (
                      <span className={`ml-2 text-[10px] font-mono uppercase ${directiveConfigs.Defense60.matchupVerdict === 'counter' ? 'text-emerald-300' : 'text-rose-300'}`}>
                        [{directiveConfigs.Defense60.matchupLabel}]
                      </span>
                    )}
                  </span>
                  <span className="text-zinc-400 text-[11px] sm:text-xs">
                    Compact barrier ({directiveConfigs.Defense60.bonus >= 0 ? '+' : ''}{directiveConfigs.Defense60.bonus}% Win Prob) · Low scoring, lane shutdown (-3)
                  </span>
                </div>
                <span className="px-3 py-1 rounded-full bg-sky-500/10 border border-sky-500/30 text-sky-300 font-mono font-bold text-xs whitespace-nowrap shrink-0">
                  {formatKeyMatchDirectiveWinProbPct(safeBaseWinProb, directiveConfigs.Defense60.bonus)}% Win Prob
                </span>
              </button>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* STAGE 2 & 3: SHARED 3D ARENA + LIVE BROADCAST SCOREBUG / 7M DECIDER       */}
        {/* ========================================================================= */}
        {(stage === 'match' || stage === 'clutch_7m') && (
          <div ref={stageContainerRef} className="p-4 sm:p-6 flex flex-col items-center text-center relative z-10 overflow-y-auto custom-scrollbar flex-1 min-h-0">
            {/* Competition Stage Label + 2x Speed / Instant Result Controls */}
            {stage === 'match' && (
              <div className="w-full flex items-center justify-between gap-2 mb-3 flex-wrap">
                <div className="flex items-center gap-2 min-w-0">
                  <CompetitionLogo
                    kind={brandTheme.competitionLogoKind}
                    country={clubCountry}
                    tier={matchData.tier || clubState?.tier || 1}
                    className="w-5 h-5 object-contain shrink-0"
                  />
                  <span
                    className="text-[11px] font-mono font-bold uppercase tracking-wider truncate"
                    style={{ color: brandTheme.badgeTextHex }}
                  >
                    {matchData.cupName || matchData.title || brandTheme.competitionLabel}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 ml-auto">
                  <button
                    type="button"
                    onClick={toggleSimSpeed}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border transition cursor-pointer active:scale-95 ${
                      simSpeed === 2
                        ? 'text-white'
                        : 'bg-white/[0.05] text-zinc-300 border-white/10 hover:bg-white/[0.1]'
                    }`}
                    style={
                      simSpeed === 2
                        ? {
                            backgroundColor: brandTheme.badgeBg,
                            borderColor: brandTheme.badgeBorder,
                            color: brandTheme.badgeTextHex,
                          }
                        : undefined
                    }
                    title="Toggle 2x Match Playback Speed"
                  >
                    ⚡ {simSpeed === 2 ? '2x SPEED' : '1x SPEED'}
                  </button>
                  <button
                    type="button"
                    onClick={handleInstantResult}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 hover:text-white border border-white/10 transition cursor-pointer active:scale-95"
                    title="Skip immediately to final match result"
                  >
                    ⏩ Instant Result
                  </button>
                </div>
              </div>
            )}

            {/* Single Shared Live 3D Matchday Arena Stage (never unmounts when entering 7M Decider!) */}
            <div
              data-testid="keymatch-arena-3d-stage"
              data-venue-mode={keyMatchVenue.venueMode}
              className={`relative w-full rounded-2xl overflow-hidden bg-[#0b101d] mb-3.5 shadow-2xl shrink-0 transition-[height] duration-200 ${
                stage === 'clutch_7m' ? 'h-[170px] sm:h-[195px]' : 'h-[215px] sm:h-[255px]'
              }`}
              style={{
                border:
                  stage === 'clutch_7m'
                    ? '1px solid rgba(239,68,68,0.45)'
                    : `1px solid ${hexToRgba(brandTheme.primaryHex, 0.35)}`,
              }}
            >
              <React.Suspense fallback={<div className="w-full h-full bg-[#090C14]" />}>
              <Arena3DViewport
                arenaModel={keyMatchArenaModel}
                venueName={keyMatchVenue.arenaName}
                hostClubName={keyMatchVenue.venueContext.hostClubName}
                hostClubCode={keyMatchVenue.venueContext.hostClubCode}
                visitorClubName={keyMatchVenue.venueContext.visitorClubName}
                visitorClubCode={keyMatchVenue.venueContext.visitorClubCode}
                hostCountry={keyMatchVenue.venueContext.hostCountry}
                visitorCountry={keyMatchVenue.venueContext.visitorCountry}
                hostKit={keyMatchVenue.venueContext.hostKit}
                visitorKit={keyMatchVenue.venueContext.visitorKit}
                hostPrimaryHex={keyMatchVenue.venueContext.hostPrimaryHex}
                hostSecondaryHex={keyMatchVenue.venueContext.hostSecondaryHex}
                visitorPrimaryHex={keyMatchVenue.venueContext.visitorPrimaryHex}
                visitorSecondaryHex={keyMatchVenue.venueContext.visitorSecondaryHex}
                isHomeGame={keyMatchVenue.venueMode === 'home'}
                venueMode={keyMatchVenue.venueMode}
                cameraAzimuthOffsetRad={keyMatchVenue.venueContext.cameraAzimuthOffsetRad}
                cameraMode={stage === 'clutch_7m' ? 'endzone' : arenaCamera}
                orbitEnabled={false}
                autoOrbit={false}
                tactic={selectedTactic || userTactic}
                isEmptyInfrastructure={false}
                showCrowd={true}
                isSimulatingLive={true}
                sponsors={keyMatchVenue.venueMode === 'home' ? keyMatchSponsors : emptySponsors}
                kitMakerLabel={keyMatchVenue.venueMode === 'home' ? kitMakerDeal?.brandName : undefined}
                scoreHome={arenaScoreHome}
                scoreVisitor={arenaScoreVisitor}
                broadcastAccentHex={brandTheme.arenaJumbotronAccentHex}
                clubLogoUrl={
                  keyMatchVenue.venueMode === 'home'
                    ? playerClub?.logo
                    : keyMatchVenue.venueMode === 'away'
                    ? oppClub?.logo || matchData.opponentLogo
                    : undefined
                }
                rafterBanners={keyMatchVenue.venueMode === 'home' ? keyMatchRafterBanners : undefined}
                retiredLegends={keyMatchVenue.venueMode === 'home' ? playerClub?.retiredLegends : undefined}
                matchdayRituals={keyMatchVenue.venueMode === 'home' ? playerClub?.matchdayRituals : undefined}
                isFinal4Weekend={final4Weekend.isFinal4Weekend && keyMatchVenue.venueMode === 'neutral'}
                final4ClubColors={final4Weekend.fourClubColors}
                matchdayCall={matchdayCall}
                isDerby={Boolean(derbyInfo?.isDerby)}
                opponentPlaystyleId={opponentPlaystyle.id}
                liveEventCue={liveEventCue}
                confettiActive={stage === 'clutch_7m' && result === true && Boolean(clutchDesc)}
                stakesBoost={stage === 'clutch_7m' ? 1.6 : 1.35}
              />
              </React.Suspense>

              {stage === 'clutch_7m' ? (
                <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1.5 rounded-full bg-white/95 border border-red-300 px-2.5 py-1 text-[10px] font-bold text-[#B91C1C] shadow-md">
                  <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                  <span>
                    7M DECIDER · {keyMatchVenue.venueLabel}
                    {handballLabsEffect.keyMatchSaveBonusPct > 0 ? ` · GK Lab +${handballLabsEffect.keyMatchSaveBonusPct}%` : ''}
                  </span>
                </div>
              ) : (
                <>
                  {/* Top-left Venue / Final4 Pill */}
                  {final4Weekend.isFinal4Weekend && keyMatchVenue.venueMode === 'neutral' ? (
                    <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1.5 rounded-full bg-amber-400/95 border border-amber-300 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-[#14161D] shadow-md">
                      <span>{final4Weekend.stageBadge} · {final4Weekend.arenaLabel}</span>
                    </div>
                  ) : (
                    <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1.5 rounded-full bg-white/95 border border-black/[0.08] px-2.5 py-1 text-[10px] font-bold text-[#14161D] shadow-md">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: brandTheme.primaryHex }}
                      />
                      <span className="uppercase tracking-wider text-[#14161D]">{keyMatchVenue.venueLabel}</span>
                      <span className="text-[#8A8F9D]">·</span>
                      <span className="truncate max-w-[140px] sm:max-w-[210px] text-[#525866] font-semibold">
                        {keyMatchVenue.arenaName}
                      </span>
                    </div>
                  )}

                  {/* Bottom-left Compact Camera Switcher */}
                  <div className="absolute bottom-2.5 left-2.5 flex items-center gap-1 rounded-full bg-white/95 border border-black/[0.08] p-1 shadow-md">
                    {(
                      [
                        { id: 'isometric', label: 'Iso' },
                        { id: 'broadcast', label: 'TV' },
                        { id: 'court', label: 'Court' },
                        { id: 'endzone', label: 'Goal' },
                      ] as const
                    ).map((cam) => (
                      <button
                        key={cam.id}
                        type="button"
                        onClick={() => setArenaCamera(cam.id)}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold transition cursor-pointer ${
                          arenaCamera === cam.id
                            ? 'bg-[#18191F] text-white'
                            : 'text-[#374151] hover:bg-[#F3F1EC] hover:text-[#14161D]'
                        }`}
                      >
                        {cam.label}
                      </button>
                    ))}
                    <span
                      data-testid="keymatch-orbit-locked"
                      title="Orbit camera locked during live match simulation"
                      className="ml-0.5 px-1.5 py-0.5 rounded-full bg-[#ECEAE4] text-[#525866] text-[9px] font-bold inline-flex items-center gap-1"
                    >
                      <i className="fas fa-lock text-[8px]" />
                      <span className="hidden sm:inline">Orbit Locked</span>
                    </span>
                  </div>

                  {/* Bottom-right Attendance Pill */}
                  <div className="pointer-events-none absolute bottom-2.5 right-2.5 hidden sm:flex items-center gap-1.5 rounded-full bg-white/95 border border-black/[0.08] px-2.5 py-1 text-[10px] font-mono text-[#525866] shadow-md">
                    <span className="text-[#15803D] font-bold tabular-nums">
                      {keyMatchVenue.attendance.toLocaleString()}
                    </span>
                    <span className="text-[#8A8F9D]">/ {keyMatchVenue.capacity.toLocaleString()}</span>
                  </div>
                </>
              )}
            </div>

            {stage === 'match' && (
              <>
                {/* Broadcast TV-Grade Scorebug HUD */}
                <div
                  className="mb-3.5 bg-[#10121b] rounded-2xl w-full shadow-2xl overflow-hidden"
                  style={{ border: `1px solid ${hexToRgba(brandTheme.primaryHex, 0.35)}` }}
                >
                  {/* Competition & Network Broadcast Strip */}
                  <div
                    className="px-3.5 py-1.5 flex items-center justify-between gap-2 text-[10px] font-mono font-bold uppercase tracking-wider border-b border-white/[0.06]"
                    style={{ background: brandTheme.headerWash }}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <CompetitionLogo
                        kind={brandTheme.competitionLogoKind}
                        country={clubCountry}
                        tier={matchData.tier || clubState?.tier || 1}
                        className="w-4 h-4 object-contain shrink-0"
                      />
                      <span className="truncate text-zinc-200">{brandTheme.competitionLabel}</span>
                    </div>
                    <BroadcastLogo packageOrKey={broadcastPackage} size="xs" isModActive={isModActive} />
                  </div>

                  {/* Score Row with Club Crests & Color Bars */}
                  <div className="grid grid-cols-3 items-center gap-2 sm:gap-5 px-3.5 py-3 sm:px-5 sm:py-3.5">
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-1.5 h-9 rounded-full shrink-0"
                          style={{ backgroundColor: playerClub?.color || brandTheme.primaryHex }}
                        />
                        <ClubLogo
                          name={playerClub?.name || matchData.playerClubName}
                          color={playerClub?.color}
                          logo={playerClub?.logo}
                          className="w-7 h-7 sm:w-8 sm:h-8 object-contain shrink-0"
                          fallbackClassName="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-white/10 flex items-center justify-center text-[10px] font-black text-white shrink-0"
                        />
                        <span className="text-xs font-bold text-white truncate text-left">
                          {matchData.playerClubName}
                        </span>
                      </div>
                      <div className="text-3xl sm:text-5xl font-black tabular-nums text-white tracking-tight leading-none shrink-0">
                        {score[0]}
                      </div>
                    </div>

                    <div className="flex flex-col items-center shrink-0">
                      <div
                        className="px-3 py-1 rounded-full text-sm sm:text-base font-black tabular-nums font-mono leading-none"
                        style={{
                          backgroundColor: brandTheme.badgeBg,
                          border: `1px solid ${brandTheme.badgeBorder}`,
                          color: brandTheme.badgeTextHex,
                        }}
                      >
                        {matchTime}'
                      </div>
                      <span
                        className={`text-[9px] uppercase font-bold tracking-widest mt-1 ${
                          matchTime > 60 ? 'text-purple-300 animate-pulse' : 'text-zinc-400'
                        }`}
                      >
                        {matchTime > 60 ? 'EXTRA TIME' : 'LIVE CLOCK'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <div className="text-3xl sm:text-5xl font-black tabular-nums text-white tracking-tight leading-none shrink-0">
                        {score[1]}
                      </div>
                      <div className="flex items-center gap-2 min-w-0 justify-end">
                        <span className="text-xs font-bold text-zinc-200 truncate text-right">
                          {matchData.opponentName}
                        </span>
                        <ClubLogo
                          name={oppClub?.name || matchData.opponentName}
                          color={oppClub?.color}
                          logo={oppClub?.logo}
                          className="w-7 h-7 sm:w-8 sm:h-8 object-contain shrink-0"
                          fallbackClassName="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-white/10 flex items-center justify-center text-[10px] font-black text-white shrink-0"
                        />
                        <span
                          className="w-1.5 h-9 rounded-full shrink-0"
                          style={{ backgroundColor: oppClub?.color || '#94a3b8' }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Live Two-Legged Aggregate Strip inside Scorebug */}
                  {twoLeggedTie && (
                    <div className="px-4 py-1.5 bg-sky-950/50 border-t border-white/[0.08] flex items-center justify-between text-[11px] font-mono">
                      <span className="text-sky-300 uppercase tracking-wider font-semibold">
                        1st Leg: {twoLeggedTie.firstLegPlayerGoals}–{twoLeggedTie.firstLegOpponentGoals}
                      </span>
                      <span className="text-white font-black tabular-nums">
                        LIVE AGG: {twoLeggedTie.firstLegPlayerGoals + score[0]} – {twoLeggedTie.firstLegOpponentGoals + score[1]}
                      </span>
                    </div>
                  )}
                </div>

                {/* Clutch Buzzer-Beater Alert */}
                {matchTime >= 55 && Math.abs(score[0] - score[1]) <= 1 && (
                  <div className="mb-3 px-3.5 py-1.5 rounded-xl bg-red-950/60 border border-red-500/50 text-red-200 text-xs font-black tracking-wide flex items-center justify-center gap-2 animate-pulse shadow-[0_0_15px_rgba(239,68,68,0.3)] w-full max-w-md">
                    <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                    <span>🚨 FINAL MINUTES BUZZER-BEATER: ONE-GOAL MARGIN</span>
                  </div>
                )}

                {/* Goalkeeper In The Zone / The Wall Highlight */}
                {matchTime >= 35 && (score[0] + score[1] <= 42 || matchArchetype === 'defensive_duel') && (
                  <div className="mb-3 px-3.5 py-1.5 rounded-xl bg-cyan-950/60 border border-cyan-500/40 text-cyan-200 text-xs font-bold tracking-wide flex items-center justify-center gap-2 w-full max-w-md">
                    <span>🧤</span>
                    <span>GOALKEEPER "THE WALL" — 44% CLUTCH SAVE EFFICIENCY</span>
                  </div>
                )}

                {/* Live Match Highlights Feed */}
                {(() => {
                  const activeEvent = matchEvents.filter((e) => e.minute <= matchTime).slice(-1)[0];
                  if (!activeEvent) return null;
                  return (
                    <div
                      key={activeEvent.minute}
                      className="mb-4 px-3.5 py-2 rounded-xl border text-xs max-w-md w-full flex items-center gap-2.5 shadow-md animate-fade-in"
                      style={
                        activeEvent.isTurningPoint
                          ? {
                              backgroundColor: hexToRgba(brandTheme.primaryHex, 0.16),
                              borderColor: hexToRgba(brandTheme.primaryHex, 0.45),
                              color: '#f8fafc',
                            }
                          : {
                              backgroundColor: 'rgba(0,0,0,0.48)',
                              borderColor: 'rgba(255,255,255,0.1)',
                              color: '#d4d4d8',
                            }
                      }
                    >
                      <span
                        className="font-mono font-bold shrink-0 tabular-nums"
                        style={{ color: brandTheme.badgeTextHex }}
                      >
                        {activeEvent.minute}'
                      </span>
                      <i
                        className={`${activeEvent.icon} shrink-0 text-xs`}
                        style={{ color: brandTheme.badgeTextHex }}
                      />
                      <span className="text-[11px] leading-snug flex-1 text-left break-words">{activeEvent.text}</span>
                    </div>
                  );
                })()}

                {/* Progress Bar with high-contrast competition/broadcast gradient (GPU transform) */}
                <div className="w-full max-w-md bg-white/[0.06] h-2 rounded-full overflow-hidden border border-white/10 mb-3.5">
                  <div
                    className="h-full w-full origin-left transition-transform duration-150 ease-linear rounded-full will-change-transform"
                    style={{
                      background: brandTheme.progressGradient,
                      transform: `scaleX(${Math.min(1, Math.max(0.02, matchTime / 60))})`,
                    }}
                  />
                </div>

                {/* Lower-third broadcast ticker bug */}
                <div className="text-[10px] font-mono uppercase tracking-widest text-zinc-400 flex items-center gap-1.5">
                  <i
                    className="fas fa-satellite-dish text-[10px]"
                    style={{ color: brandTheme.badgeTextHex }}
                  />
                  <span>{broadcastPackage.lowerThirdBug}</span>
                </div>
              </>
            )}

            {stage === 'clutch_7m' && gkStats && (
              <>
                <div className="text-center mb-4">
                  <div className="flex items-center justify-center gap-1.5 mb-1">
                    <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                    <span className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-red-400">
                      FINAL BUZZER 7-METER THROW
                    </span>
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-white">
                    CLUTCH PENALTY SPOT
                  </h2>
                  <p className="text-zinc-300 text-xs max-w-md mx-auto mt-1 leading-relaxed">
                    Tied at {score[0]}-{score[1]} as the buzzer sounds. One throw remaining. Score to win, miss to lose.
                  </p>
                </div>

                {/* Goalkeeper Scouting Card */}
                <div className="w-full max-w-md rounded-2xl bg-white/[0.03] border border-white/10 p-4 mb-5 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
                  <div className="text-[10px] font-extrabold uppercase tracking-widest text-zinc-500 mb-1">
                    Opposing Goalkeeper Dossier
                  </div>
                  <div className="text-lg font-black text-white uppercase tracking-tight">{gkStats.name}</div>
                  <div className="flex items-center justify-center gap-5 mt-2 text-xs font-mono">
                    <span className="bg-black/40 border border-white/10 rounded-lg px-2.5 py-1 text-zinc-300">
                      Reflexes: <strong className="text-amber-400">{gkStats.reflexes}</strong>
                    </span>
                    <span className="bg-black/40 border border-white/10 rounded-lg px-2.5 py-1 text-zinc-300">
                      Frame: <strong className="text-sky-400">{gkStats.height.toFixed(2)}m</strong>
                    </span>
                  </div>
                </div>

                {/* Execution / Result Feedback */}
                {clutchDesc ? (
                  <div className="w-full max-w-md p-6 rounded-2xl bg-black/60 border border-white/10 text-center animate-fade-in">
                    <div className="text-4xl mb-3">{result ? '🎯' : '❌'}</div>
                    <div className={`text-base font-black ${result ? 'text-emerald-400' : 'text-red-400'}`}>
                      {clutchDesc}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5 w-full max-w-md">
                    <button
                      onClick={() => executeClutch('power')}
                      className="p-3.5 rounded-2xl bg-white/[0.02] hover:bg-red-950/30 border border-white/10 hover:border-red-500/40 transition flex flex-col items-center gap-1 text-center cursor-pointer active:scale-95 touch-manipulation"
                    >
                      <i className="fas fa-bolt text-red-400 text-base" />
                      <span className="font-extrabold text-white text-xs uppercase">Power Blast</span>
                      <span className="text-[10px] font-mono text-zinc-400">
                        {(getClutchProbs().power * 100).toFixed(0)}% Success
                      </span>
                    </button>
                    <button
                      onClick={() => executeClutch('bounce')}
                      className="p-3.5 rounded-2xl bg-white/[0.02] hover:bg-amber-950/30 border border-white/10 hover:border-amber-500/40 transition flex flex-col items-center gap-1 text-center cursor-pointer active:scale-95 touch-manipulation"
                    >
                      <i className="fas fa-angles-down text-amber-400 text-base" />
                      <span className="font-extrabold text-white text-xs uppercase">Bounce Shot</span>
                      <span className="text-[10px] font-mono text-zinc-400">
                        {(getClutchProbs().bounce * 100).toFixed(0)}% Success
                      </span>
                    </button>
                    <button
                      onClick={() => executeClutch('lob')}
                      className="p-3.5 rounded-2xl bg-white/[0.02] hover:bg-sky-950/30 border border-white/10 hover:border-sky-500/40 transition flex flex-col items-center gap-1 text-center cursor-pointer active:scale-95 touch-manipulation"
                    >
                      <i className="fas fa-arrow-up-right-dots text-sky-400 text-base" />
                      <span className="font-extrabold text-white text-xs uppercase">Panenka Lob</span>
                      <span className="text-[10px] font-mono text-zinc-400">
                        {(getClutchProbs().lob * 100).toFixed(0)}% Success
                      </span>
                    </button>
                    <button
                      onClick={() => executeClutch('specialist')}
                      className="p-3.5 rounded-2xl bg-white/[0.02] hover:bg-purple-950/30 border border-white/10 hover:border-purple-500/40 transition flex flex-col items-center gap-1 text-center cursor-pointer active:scale-95 touch-manipulation"
                    >
                      <i className="fas fa-star text-purple-400 text-base" />
                      <span className="font-extrabold text-white text-xs uppercase">7M Specialist</span>
                      <span className="text-[10px] font-mono text-emerald-400">
                        {(getClutchProbs().specialist * 100).toFixed(0)}% Success
                      </span>
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* STAGE 4: OFFICIAL BROADCAST POST-MATCH WRAP & RESULT                      */}
        {/* ========================================================================= */}
        {stage === 'result' && (
          <div ref={stageContainerRef} className="p-4 sm:p-6 flex flex-col items-center text-center relative z-10 overflow-y-auto custom-scrollbar flex-1 min-h-0">
            {/* Competition / Trophy Emblem */}
            <div
              className="w-14 h-14 rounded-2xl mx-auto flex items-center justify-center mb-2.5 bg-black/40"
              style={{
                border: `1px solid ${result ? brandTheme.badgeBorder : 'rgba(239,68,68,0.45)'}`,
                boxShadow: result ? brandTheme.cardGlow : '0 0 30px rgba(239,68,68,0.22)',
              }}
            >
              {matchData.type === 'relegation_playoff' && !result ? (
                <i className="fas fa-triangle-exclamation text-red-500 text-2xl animate-pulse" />
              ) : result ? (
                <CompetitionLogo
                  kind={brandTheme.competitionLogoKind}
                  country={clubCountry}
                  tier={matchData.tier || clubState?.tier || 1}
                  className="w-10 h-10 object-contain drop-shadow"
                />
              ) : (
                <i className="fas fa-times text-red-500 text-2xl" />
              )}
            </div>

            {result === true && (
              <div
                data-testid="keymatch-victory-confetti-stage"
                className="relative w-full h-[135px] sm:h-[155px] rounded-2xl overflow-hidden bg-[#0b101d] mb-3 shadow-xl shrink-0"
                style={{ border: `1px solid ${hexToRgba(brandTheme.primaryHex, 0.4)}` }}
              >
                <React.Suspense fallback={<div className="w-full h-full bg-[#0b101d]" />}>
                <Arena3DViewport
                  arenaModel={keyMatchArenaModel}
                  venueName={keyMatchVenue.arenaName}
                  hostClubName={keyMatchVenue.venueContext.hostClubName}
                  hostClubCode={keyMatchVenue.venueContext.hostClubCode}
                  visitorClubName={keyMatchVenue.venueContext.visitorClubName}
                  visitorClubCode={keyMatchVenue.venueContext.visitorClubCode}
                  hostCountry={keyMatchVenue.venueContext.hostCountry}
                  visitorCountry={keyMatchVenue.venueContext.visitorCountry}
                  hostKit={keyMatchVenue.venueContext.hostKit}
                  visitorKit={keyMatchVenue.venueContext.visitorKit}
                  hostPrimaryHex={keyMatchVenue.venueContext.hostPrimaryHex}
                  hostSecondaryHex={keyMatchVenue.venueContext.hostSecondaryHex}
                  visitorPrimaryHex={keyMatchVenue.venueContext.visitorPrimaryHex}
                  visitorSecondaryHex={keyMatchVenue.venueContext.visitorSecondaryHex}
                  isHomeGame={keyMatchVenue.venueMode === 'home'}
                  venueMode={keyMatchVenue.venueMode}
                  cameraAzimuthOffsetRad={keyMatchVenue.venueContext.cameraAzimuthOffsetRad}
                  cameraMode="isometric"
                  orbitEnabled={false}
                  autoOrbit={true}
                  tactic={selectedTactic || userTactic}
                  isEmptyInfrastructure={false}
                  showCrowd={true}
                  isSimulatingLive={true}
                  sponsors={keyMatchVenue.venueMode === 'home' ? keyMatchSponsors : emptySponsors}
                  kitMakerLabel={keyMatchVenue.venueMode === 'home' ? kitMakerDeal?.brandName : undefined}
                  scoreHome={arenaScoreHome}
                  scoreVisitor={arenaScoreVisitor}
                  broadcastAccentHex={brandTheme.arenaJumbotronAccentHex}
                  clubLogoUrl={keyMatchVenue.venueMode === 'home' ? playerClub?.logo : undefined}
                  rafterBanners={keyMatchVenue.venueMode === 'home' ? keyMatchRafterBanners : undefined}
                  retiredLegends={keyMatchVenue.venueMode === 'home' ? playerClub?.retiredLegends : undefined}
                  matchdayRituals={keyMatchVenue.venueMode === 'home' ? playerClub?.matchdayRituals : undefined}
                  isFinal4Weekend={final4Weekend.isFinal4Weekend && keyMatchVenue.venueMode === 'neutral'}
                  final4ClubColors={final4Weekend.fourClubColors}
                  matchdayCall={matchdayCall}
                  isDerby={Boolean(derbyInfo?.isDerby)}
                  opponentPlaystyleId={opponentPlaystyle.id}
                  liveEventCue="trophy_win"
                  confettiActive={true}
                  stakesBoost={1.65}
                />
                </React.Suspense>
                <div className="pointer-events-none absolute top-2 left-2.5 px-2.5 py-0.5 rounded-full bg-amber-400/95 text-[#14161D] text-[10px] font-black uppercase tracking-wider shadow">
                  Victory Celebration
                </div>
              </div>
            )}

            {/* Eyebrow */}
            <div className="flex items-center justify-center gap-2 mb-1.5 flex-wrap">
              <BroadcastLogo packageOrKey={broadcastPackage} size="sm" isModActive={isModActive} />
              <span className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-zinc-400">
                {broadcastPackage.networkName} · POST-MATCH OFFICIAL WRAP
              </span>
            </div>

            {/* Title */}
            <h2
              className={`text-2xl sm:text-3xl font-black uppercase tracking-tight mb-1.5 ${
                result ? 'text-white' : 'text-red-400'
              }`}
            >
              {getResultTitle()}
            </h2>

            {/* Match Drama Badge */}
            <div className="flex items-center justify-center gap-2 mb-1.5">
              <span className={`px-3 py-0.5 rounded-full text-[10px] font-mono font-black tracking-wider uppercase border shadow-sm ${
                matchArchetype === 'overtime' ? 'bg-purple-500/20 text-purple-300 border-purple-500/40' :
                matchArchetype === 'shootout' ? 'bg-amber-500/20 text-amber-300 border-amber-500/40' :
                matchArchetype === 'cup_upset' ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' :
                matchArchetype === 'blowout' ? 'bg-rose-500/20 text-rose-300 border-rose-500/40' :
                matchArchetype === 'nailbiter' ? 'bg-sky-500/20 text-sky-300 border-sky-500/40' :
                matchArchetype === 'defensive_duel' ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40' :
                'bg-white/10 text-zinc-300 border-white/15'
              }`}>
                {matchArchetype === 'overtime' ? '⚡ OVERTIME THRILLER (AET)' :
                 matchArchetype === 'shootout' ? '🎯 7-METER SHOOTOUT (p)' :
                 matchArchetype === 'cup_upset' ? '🏆 CINDERELLA CUP MAGIC' :
                 matchArchetype === 'blowout' ? '🔥 RUNAWAY ROUT' :
                 matchArchetype === 'nailbiter' ? '⏱️ NAIL-BITER FINISH' :
                 matchArchetype === 'defensive_duel' ? '🛡️ DEFENSIVE GRIND' :
                 'DECISIVE CLASH'}
              </span>
            </div>

            {/* Final Score Bug */}
            <div
              className="flex items-center justify-center gap-5 my-2 bg-black/50 px-6 sm:px-8 py-2.5 rounded-2xl font-mono"
              style={{ border: `1px solid ${hexToRgba(brandTheme.primaryHex, 0.3)}` }}
            >
              <ClubLogo
                name={playerClub?.name || matchData.playerClubName}
                color={playerClub?.color}
                logo={playerClub?.logo}
                className="w-8 h-8 object-contain shrink-0"
                fallbackClassName="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center text-xs font-black text-white shrink-0"
              />
              <span className={`text-3xl sm:text-4xl font-black tracking-tight leading-none tabular-nums ${result ? 'text-emerald-400' : 'text-zinc-400'}`}>
                {score[0]}
              </span>
              <span className="text-zinc-600 font-bold text-xl leading-none">-</span>
              <span className={`text-3xl sm:text-4xl font-black tracking-tight leading-none tabular-nums ${!result ? 'text-rose-400' : 'text-zinc-400'}`}>
                {score[1]}
              </span>
              <ClubLogo
                name={oppClub?.name || matchData.opponentName}
                color={oppClub?.color}
                logo={oppClub?.logo}
                className="w-8 h-8 object-contain shrink-0"
                fallbackClassName="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center text-xs font-black text-white shrink-0"
              />
              {finishSuffix && (
                <span className="text-xs font-mono font-bold leading-none" style={{ color: brandTheme.badgeTextHex }}>
                  {finishSuffix}
                </span>
              )}
            </div>

            {/* Narrative Summary */}
            <p className="text-zinc-300 text-xs sm:text-sm font-normal max-w-md mx-auto leading-relaxed mb-3">
              {getResultWording()}
            </p>

            {/* Decisive Match Highlights Timeline */}
            {matchEvents.length > 0 && (
              <div className="w-full max-w-md bg-black/35 border border-white/[0.08] rounded-2xl p-3 sm:p-3.5 mb-4 text-left shadow-lg">
                <div className="text-[10px] font-mono uppercase font-bold text-zinc-400 tracking-wider mb-2 flex items-center justify-between border-b border-white/[0.06] pb-1.5">
                  <div className="flex items-center gap-1.5">
                    <i className="fas fa-list-check text-xs" style={{ color: brandTheme.badgeTextHex }} />
                    <span>Match Highlights Timeline</span>
                  </div>
                  <span className="text-[10px] text-zinc-400 font-mono uppercase tracking-wider">
                    {isIhfMatch ? 'IHF SUPER GLOBE' : isCupMatch ? (matchData.cupName || 'CUP CLASH') : 'DECISIVE MATCH'}
                  </span>
                </div>
                <div className="flex flex-col gap-2">
                  {matchEvents.map((ev, idx) => (
                    <div key={idx} className="flex items-start gap-2.5 text-xs py-1 border-b border-white/[0.03] last:border-0">
                      <span
                        className="font-mono text-[10px] font-extrabold w-7 shrink-0 pt-0.5 tabular-nums"
                        style={{ color: brandTheme.badgeTextHex }}
                      >
                        {ev.minute}'
                      </span>
                      <div className="w-5 h-5 rounded-full bg-white/[0.04] border border-white/[0.08] flex items-center justify-center shrink-0 mt-0.5">
                        <i
                          className={`${ev.icon} text-[10px]`}
                          style={{ color: ev.isTurningPoint ? brandTheme.badgeTextHex : '#a1a1aa' }}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className={`text-[11px] sm:text-xs leading-relaxed block ${ev.isTurningPoint ? 'text-white font-semibold' : 'text-zinc-300'}`}>
                          {ev.text}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* CTA Continue */}
            <button
              onClick={() => handleSafeResolve(result || false, score as [number, number])}
              className="w-full sm:w-auto min-w-[200px] font-black text-sm uppercase tracking-wider py-3.5 px-8 sm:px-10 rounded-xl transition duration-150 active:scale-[0.98] cursor-pointer shadow-lg touch-manipulation"
              style={{
                background: brandTheme.ctaGradient,
                color: brandTheme.ctaTextHex,
                border: `1px solid ${hexToRgba(brandTheme.accentHex, 0.45)}`,
              }}
            >
              Continue Career
            </button>
          </div>
        )}
      </motion.div>
    </div>
  );
};
