import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArenaVenueCustomConfig, GameState, Language } from '../types';
import {
  CourtsideAnalytics,
  LiveSeasonProgress,
  getClubTriCode,
  resolveArenaColorScheme,
  resolveMatchdayCtaState,
} from '../utils/courtsideStats';
import {
  ArenaArchitectureModel,
  ArenaDesignId,
  ArenaInteriorFeatures,
  ArenaInteriorId,
  buildArenaArchitectureModel,
  resolveDefaultArenaDesign,
  resolveDefaultArenaInterior,
  resolveMatchdayVenueContext,
} from '../utils/arenaArchitecture';
import { getClubHomeArena } from '../data/gameConstants';
import { resolveKeyMatchArenaContext } from '../utils/keyMatchVenue';
import { resolveActiveKitMaker } from '../utils/kitSystem';
import { isAnyModActive } from '../utils/modManager';
import { ClubLogo } from './ClubLogo';
import { SimulatingOverlay, SimulatedFixture } from './SimulatingOverlay';
import { ActiveSponsorBrand, resolveActiveSponsorBrands } from '../utils/sponsorBranding';
import type { ArenaCameraMode } from './Arena3DViewport';

const Arena3DViewport = React.lazy(() =>
  import('./Arena3DViewport').then((m) => ({ default: m.Arena3DViewport }))
);
import {
  MATCHDAY_CALL_LIST,
  MatchdayCallId,
  applyMatchdayCallModifiers,
  resolveMatchdayCallSpec,
  resolveMatchdayStakesContext,
} from '../utils/matchdayEngagement';
import { getClubPlaystyle, resolveDerbyInfo } from '../engine/handballWorldEngine';
import { readTouchOrbitLockedDefault } from '../utils/mobilePerfProfile';
import { buildRafterBannerEntries } from '../engine/clubLegacyEngine';
import { playCrowdClap } from '../utils/handballAudio';

export type CourtCameraMode = ArenaCameraMode;

interface CourtSimulationCardProps {
  analytics: CourtsideAnalytics;
  club?: any;
  simState?: GameState;
  tactic: string;
  isFirstHalf: boolean;
  hasSupercup: boolean;
  supercupTitle?: string;
  supercupMatch?: any;
  isRelegationFight?: boolean;
  mediaPressureScore: number;
  disabled?: boolean;
  lang?: Language;
  variant?: 'matchday' | 'infrastructure';
  overrideCapacity?: number;
  overrideAttendance?: number;
  overrideDesignId?: ArenaDesignId;
  overrideInteriorId?: ArenaInteriorId;
  overrideInteriorFeatures?: Partial<ArenaInteriorFeatures>;
  overrideCustomConfig?: ArenaVenueCustomConfig;
  overrideArenaName?: string;
  onRenameArena?: (name: string) => void;
  showCrowdPreview?: boolean;
  onToggleCrowdPreview?: () => void;
  sponsors?: ActiveSponsorBrand[];
  isSimulatingLive?: boolean;
  simulationPhase?: 'first_half' | 'second_half' | 'full' | 'idle';
  totalMatchdays?: number;
  onSimulationComplete?: () => void;
  onLiveProgressChange?: (progress: LiveSeasonProgress | null) => void;
  onOpenTeamModal?: (clubObj?: any) => void;
  onSimulate: () => void;
  onOpenTactics: () => void;
  onOpenPressRoom: () => void;
  onOpenArena: () => void;
  onSelectMatchdayCall?: (callId: MatchdayCallId) => void;
  paused?: boolean;
}

export const CourtSimulationCard: React.FC<CourtSimulationCardProps> = ({
  analytics,
  club,
  simState,
  tactic,
  isFirstHalf,
  hasSupercup,
  supercupTitle,
  supercupMatch,
  isRelegationFight = false,
  disabled = false,
  lang = 'en',
  variant = 'matchday',
  overrideCapacity,
  overrideAttendance,
  overrideDesignId,
  overrideInteriorId,
  overrideInteriorFeatures,
  overrideCustomConfig,
  overrideArenaName,
  onRenameArena,
  showCrowdPreview,
  onToggleCrowdPreview,
  sponsors,
  isSimulatingLive = false,
  simulationPhase = 'full',
  totalMatchdays = 34,
  onSimulationComplete,
  onLiveProgressChange,
  onOpenTeamModal,
  onSimulate,
  onOpenTactics,
  onOpenArena,
  onSelectMatchdayCall,
  paused = false,
}) => {
  const activeSponsors = useMemo(
    () => sponsors ?? resolveActiveSponsorBrands(simState),
    [sponsors, simState]
  );

  const [camera, setCamera] = useState<CourtCameraMode>('isometric');
  const [autoOrbit, setAutoOrbit] = useState(false);
  const [isTouchViewport, setIsTouchViewport] = useState<boolean>(() => readTouchOrbitLockedDefault());
  const [mobileOrbitUnlocked, setMobileOrbitUnlocked] = useState(false);
  const [localShowCrowd, setLocalShowCrowd] = useState(false);
  const [infraCrowdRatio, setInfraCrowdRatio] = useState<number>(1.0);
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncTouchMode = () => setIsTouchViewport(readTouchOrbitLockedDefault());
    syncTouchMode();
    window.addEventListener('resize', syncTouchMode);
    return () => window.removeEventListener('resize', syncTouchMode);
  }, []);

  const effectiveOrbitEnabled = !isSimulatingLive && (!isTouchViewport || mobileOrbitUnlocked);
  const effectiveVenueOrbitEnabled = !isTouchViewport || mobileOrbitUnlocked;

  const effectiveShowCrowd =
    variant === 'infrastructure'
      ? showCrowdPreview ?? localShowCrowd
      : true;
  const handleToggleCrowd = () => {
    if (onToggleCrowdPreview) {
      onToggleCrowdPreview();
    } else {
      setLocalShowCrowd((prev) => !prev);
    }
  };
  const handleCycleInfraCrowd = () => {
    if (!effectiveShowCrowd) {
      setInfraCrowdRatio(0.45);
      handleToggleCrowd();
    } else if (infraCrowdRatio < 0.65) {
      setInfraCrowdRatio(0.8);
    } else if (infraCrowdRatio < 0.95) {
      setInfraCrowdRatio(1.0);
    } else {
      handleToggleCrowd();
    }
  };

  const [liveScoreSnapshot, setLiveScoreSnapshot] = useState<{
    userGoals: number;
    oppGoals: number;
    opponentCode: string;
  } | null>(null);

  const onLiveProgressChangeRef = React.useRef(onLiveProgressChange);
  useEffect(() => {
    onLiveProgressChangeRef.current = onLiveProgressChange;
  }, [onLiveProgressChange]);

  const lastProgressEmitSigRef = React.useRef<string>('');

  useEffect(() => {
    if (!isSimulatingLive) {
      setLiveScoreSnapshot(null);
      lastProgressEmitSigRef.current = '';
      onLiveProgressChangeRef.current?.(null);
    }
  }, [isSimulatingLive]);

  const handleLiveFixtureChange = useCallback(
    (
      fixture: SimulatedFixture,
      matchday: number,
      targetEnd: number,
      liveProgress: LiveSeasonProgress
    ) => {
      const sig = `${matchday}|${targetEnd}|${liveProgress.wins}|${liveProgress.draws}|${liveProgress.losses}|${liveProgress.gf}|${liveProgress.ga}`;
      if (sig === lastProgressEmitSigRef.current) return;
      lastProgressEmitSigRef.current = sig;

      // Only repaint the lightweight 2D jumbotron score texture; never tear down/rebuild the 3D arena mid-sim
      setLiveScoreSnapshot({
        userGoals: fixture.userGoals,
        oppGoals: fixture.oppGoals,
        opponentCode: getClubTriCode(fixture.opponent.name),
      });
      // Sync standings and season snapshot atomically on every single matchday
      onLiveProgressChangeRef.current?.(liveProgress);
    },
    []
  );

  const isEmptyInfrastructure = variant === 'infrastructure';

  // Keep the 3D arena bowl locked to the pre-sim venue during live simulation to avoid 17x stadium rebuild stalls
  const effectiveIsHomeGame = useMemo(() => {
    if (isEmptyInfrastructure) return true;
    return analytics.featuredMatch.isHome ?? true;
  }, [isEmptyInfrastructure, analytics.featuredMatch.isHome]);

  const activeCallSpec = useMemo(
    () => resolveMatchdayCallSpec(simState?.matchdayCall),
    [simState?.matchdayCall]
  );

  const userRank = useMemo(() => {
    const row = analytics.standingsPreview?.find((r) => r.isUser);
    return row?.pos;
  }, [analytics.standingsPreview]);

  const oppRank = useMemo(() => {
    const oppName = (analytics.featuredMatch.opponentName ?? '').toLowerCase();
    const row = analytics.standingsPreview?.find((r) => r.name.toLowerCase() === oppName);
    return row?.pos;
  }, [analytics.standingsPreview, analytics.featuredMatch.opponentName]);

  const stakesContext = useMemo(
    () =>
      resolveMatchdayStakesContext({
        clubName: analytics.clubFullName,
        opponentName: analytics.featuredMatch.opponentName,
        declaredRivalName: simState?.rivalClubName,
        userRank,
        opponentRank: oppRank,
        leagueSize: Math.max(12, analytics.standingsPreview?.length || 18),
        tier: club?.tier ?? 1,
        isFirstHalf,
        hasSupercup,
        consecutiveTitles: simState?.consecutiveTitles || 0,
        trophyDrought: simState?.trophyDrought || 0,
        boardTargetPos: simState?.boardTargetPos,
      }),
    [
      analytics.clubFullName,
      analytics.featuredMatch.opponentName,
      analytics.standingsPreview?.length,
      simState?.rivalClubName,
      simState?.consecutiveTitles,
      simState?.trophyDrought,
      simState?.boardTargetPos,
      userRank,
      oppRank,
      club?.tier,
      isFirstHalf,
      hasSupercup,
    ]
  );

  const callModifiers = useMemo(
    () =>
      applyMatchdayCallModifiers({
        callId: activeCallSpec.id,
        isHome: effectiveIsHomeGame,
        isDerby: stakesContext.isDerby,
      }),
    [activeCallSpec.id, effectiveIsHomeGame, stakesContext.isDerby]
  );

  const userCapacity = overrideCapacity ?? club?.stadium ?? analytics.stadiumCapacity ?? 4500;
  const rawMatchdayAttendance =
    overrideAttendance ?? analytics.featuredMatch.attendanceNumeric ?? Math.round(userCapacity * 0.85);
  const userAttendance = isEmptyInfrastructure
    ? effectiveShowCrowd
      ? Math.round(userCapacity * infraCrowdRatio)
      : 0
    : Math.min(
        userCapacity,
        Math.round(rawMatchdayAttendance * callModifiers.attendanceMultiplier)
      );
  const userDesignId: ArenaDesignId =
    overrideDesignId ?? club?.arenaDesign ?? analytics.arenaDesign ?? resolveDefaultArenaDesign(club);
  const userInteriorId: ArenaInteriorId =
    overrideInteriorId ?? club?.arenaInterior ?? analytics.arenaInterior ?? resolveDefaultArenaInterior(club);
  const userInteriorFeatures: Partial<ArenaInteriorFeatures> | undefined =
    overrideInteriorFeatures ?? club?.arenaInteriorFeatures ?? analytics.arenaInteriorFeatures;
  const userCustomConfig: ArenaVenueCustomConfig | undefined =
    overrideCustomConfig ?? club?.arenaCustom ?? analytics.arenaCustom;
  const effectiveUserArenaName =
    (overrideArenaName && overrideArenaName.trim()) || analytics.arenaName;

  const activeFanStrategy = club?.fanStrategy || simState?.fanStrategy || 'balanced';
  const isVipStrategyActive = activeFanStrategy === 'corporate';

  const oppNameResolved = analytics.featuredMatch.opponentName;
  const oppCountryResolved = club?.country || 'GER';
  const oppRealArenaName = getClubHomeArena({
    id: analytics.featuredMatch.opponentId,
    name: oppNameResolved,
    country: oppCountryResolved,
  });

  const isNeutralSupercupPreview = Boolean(
    !isEmptyInfrastructure && hasSupercup && isFirstHalf && !isSimulatingLive && supercupMatch
  );

  const venueContext = useMemo(() => {
    if (isNeutralSupercupPreview) {
      const oppClubObj = {
        id: analytics.featuredMatch.opponentId,
        name: supercupMatch?.opponent || supercupMatch?.opponentName || analytics.featuredMatch.opponentName,
        shortName: analytics.featuredMatch.opponentCode,
        color: analytics.featuredMatch.opponentColor,
        color2: analytics.featuredMatch.opponentColor2,
        country: club?.country || 'GER',
        stadium: analytics.featuredMatch.opponentStadium || 6000,
        baseOvr: supercupMatch?.opponentOvr || analytics.featuredMatch.opponentOvr,
      };
      const resolvedNeutral = resolveKeyMatchArenaContext({
        matchData: {
          ...supercupMatch,
          type: supercupMatch?.type || 'domestic_supercup',
        },
        playerClub: {
          ...club,
          id: club?.id ?? analytics.clubId,
          name: analytics.clubFullName,
          shortName: analytics.clubCode,
          color: club?.color || analytics.clubColor,
          color2: club?.color2 || analytics.clubColor2,
          country: club?.country || 'GER',
          stadium: userCapacity,
          kits: club?.kits,
        },
        oppClub: oppClubObj,
        hostArena: supercupMatch?.hostArena || supercupMatch?.arena || 'National Supercup Arena',
        hostCapacity: supercupMatch?.hostCapacity || supercupMatch?.capacity || 13200,
        isDecisionDay: false,
        isAmateurCup: false,
        userClubCustomConfig: userCustomConfig,
        userInteriorFeatures,
        userInteriorId,
        userDesignId,
      });
      return resolvedNeutral.venueContext;
    }

    return resolveMatchdayVenueContext({
      isHomeGame: effectiveIsHomeGame,
      userClub: {
        id: club?.id ?? analytics.clubId,
        name: analytics.clubFullName,
        color: club?.color || analytics.clubColor,
        color2: club?.color2 || analytics.clubColor2,
        country: club?.country || 'GER',
        kits: club?.kits,
      },
      userArenaName: effectiveUserArenaName,
      userCapacity,
      userAttendance,
      userInteriorId,
      userDesignId,
      userFeatures: userInteriorFeatures,
      userCustomConfig,
      opponent: {
        id: analytics.featuredMatch.opponentId,
        name: oppNameResolved,
        code: analytics.featuredMatch.opponentCode,
        color: analytics.featuredMatch.opponentColor,
        color2: analytics.featuredMatch.opponentColor2,
        country: oppCountryResolved,
        stadium: analytics.featuredMatch.opponentStadium,
        arenaName: oppRealArenaName,
        tier: club?.tier ?? 1,
        baseOvr: analytics.featuredMatch.opponentOvr,
      },
      userCode: analytics.clubCode,
    });
  }, [
    isNeutralSupercupPreview,
    supercupMatch,
    effectiveIsHomeGame,
    club,
    analytics.clubId,
    analytics.clubFullName,
    analytics.clubColor,
    analytics.clubColor2,
    effectiveUserArenaName,
    analytics.clubCode,
    analytics.featuredMatch.opponentId,
    analytics.featuredMatch.opponentName,
    analytics.featuredMatch.opponentOvr,
    oppNameResolved,
    oppCountryResolved,
    oppRealArenaName,
    analytics.featuredMatch.opponentCode,
    analytics.featuredMatch.opponentColor,
    analytics.featuredMatch.opponentColor2,
    analytics.featuredMatch.opponentStadium,
    userCapacity,
    userAttendance,
    userInteriorId,
    userDesignId,
    userInteriorFeatures,
    userCustomConfig,
  ]);

  const effectiveVenueMode: 'home' | 'away' | 'neutral' = isNeutralSupercupPreview
    ? 'neutral'
    : effectiveIsHomeGame
    ? 'home'
    : 'away';

  const activeColors = useMemo(
    () =>
      resolveArenaColorScheme(
        venueContext.hostPrimaryHex,
        venueContext.hostSecondaryHex,
        venueContext.visitorPrimaryHex,
        venueContext.visitorSecondaryHex
      ),
    [
      venueContext.hostPrimaryHex,
      venueContext.hostSecondaryHex,
      venueContext.visitorPrimaryHex,
      venueContext.visitorSecondaryHex,
    ]
  );

  const arenaModel: ArenaArchitectureModel = useMemo(
    () =>
      buildArenaArchitectureModel({
        capacity: venueContext.capacity,
        attendance: isEmptyInfrastructure
          ? effectiveShowCrowd
            ? Math.round(venueContext.capacity * infraCrowdRatio)
            : 0
          : venueContext.attendance,
        designId: venueContext.designId,
        interiorId: venueContext.interiorId,
        interiorFeatures: venueContext.features,
        customConfig: venueContext.customConfig,
        clubColors: activeColors,
        vipEnabled: effectiveIsHomeGame && isVipStrategyActive,
        fanStrategy: effectiveIsHomeGame ? activeFanStrategy : 'balanced',
        seed: (analytics.selectedYear || 2026) + venueContext.hostClubName.length * 13,
      }),
    [
      venueContext.capacity,
      venueContext.attendance,
      venueContext.designId,
      venueContext.interiorId,
      venueContext.features,
      venueContext.customConfig,
      venueContext.hostClubName,
      isEmptyInfrastructure,
      effectiveShowCrowd,
      infraCrowdRatio,
      activeColors,
      effectiveIsHomeGame,
      isVipStrategyActive,
      activeFanStrategy,
      analytics.selectedYear,
    ]
  );

  const activeKitMaker = useMemo(
    () => resolveActiveKitMaker(simState, isAnyModActive()),
    [simState]
  );

  const ctaState = resolveMatchdayCtaState({
    hasSupercup,
    hasPendingRelegationPlayoff: false,
    isFirstHalf,
    lang,
  });
  const primaryLabel = ctaState.label;

  const opponentClubObj = useMemo(
    () => ({
      id: analytics.featuredMatch.opponentId,
      name: analytics.featuredMatch.opponentName,
      color: analytics.featuredMatch.opponentColor,
      color2: analytics.featuredMatch.opponentColor2,
      logo: analytics.featuredMatch.opponentLogo,
      fallbackLogo: analytics.featuredMatch.opponentFallbackLogo,
    }),
    [analytics.featuredMatch]
  );

  const emptySponsors = useMemo<ActiveSponsorBrand[]>(() => [], []);
  const liveUserScore = isSimulatingLive && liveScoreSnapshot ? liveScoreSnapshot.userGoals : analytics.featuredMatch.userScore;
  const liveOppScore = isSimulatingLive && liveScoreSnapshot ? liveScoreSnapshot.oppGoals : analytics.featuredMatch.opponentScore;

  const scoreHomeBase = effectiveIsHomeGame ? liveUserScore : liveOppScore;
  const scoreVisitorBase = effectiveIsHomeGame ? liveOppScore : liveUserScore;

  const rafterBanners = useMemo(
    () =>
      buildRafterBannerEntries({
        trophies: simState?.trophies,
        pendingSupercupTrophies: simState?.pendingSupercupTrophies,
        history: simState?.history,
        clubId: club?.id ?? analytics.clubId,
        clubName: club?.name || analytics.clubFullName,
        hostPrimaryHex: venueContext.hostPrimaryHex,
        maxBanners: 8,
      }),
    [
      simState?.trophies,
      simState?.pendingSupercupTrophies,
      simState?.history,
      club?.id,
      club?.name,
      analytics.clubId,
      analytics.clubFullName,
      venueContext.hostPrimaryHex,
    ]
  );

  const featuredOppPlaystyle = useMemo(
    () => getClubPlaystyle(analytics.featuredMatch.opponentName || '', club?.country || 'GER'),
    [analytics.featuredMatch.opponentName, club?.country]
  );

  const featuredDerby = useMemo(
    () =>
      resolveDerbyInfo({
        clubName: analytics.clubFullName,
        opponentName: analytics.featuredMatch.opponentName || '',
        rivalClubName: simState?.rivalClubName,
      }),
    [analytics.clubFullName, analytics.featuredMatch.opponentName, simState?.rivalClubName]
  );

  const handleSelectMatchdayCall = useCallback(
    (callId: MatchdayCallId) => {
      onSelectMatchdayCall?.(callId);
      if (callId === 'rally_crowd') {
        playCrowdClap(0.55);
      }
    },
    [onSelectMatchdayCall]
  );

  const liveClubLogoUrl =
    effectiveVenueMode === 'home'
      ? club?.logo || analytics.clubLogo
      : effectiveVenueMode === 'away'
      ? analytics.featuredMatch.opponentLogo
      : undefined;
  const liveSponsors = effectiveVenueMode === 'home' ? activeSponsors : emptySponsors;
  const liveKitMakerLabel = effectiveVenueMode === 'home' ? activeKitMaker.displayName : undefined;
  const liveRafterBanners = effectiveVenueMode === 'home' ? rafterBanners : undefined;
  const liveRetiredLegends = effectiveVenueMode === 'home' ? club?.retiredLegends : undefined;
  const liveMatchdayRituals = effectiveVenueMode === 'home' ? club?.matchdayRituals : undefined;
  const liveIsDerby = Boolean(featuredDerby?.isDerby || stakesContext.isDerby);
  const liveStakesBoost = Math.min(
    0.65,
    stakesContext.stakesIntensity + callModifiers.atmosphereBoost + (isRelegationFight ? 0.14 : 0)
  );

  const vp = {
    arenaModel,
    venueContext,
    effectiveVenueMode,
    clubLogoUrl: liveClubLogoUrl,
    sponsors: liveSponsors,
    kitMakerLabel: liveKitMakerLabel,
    rafterBanners: liveRafterBanners,
    retiredLegends: liveRetiredLegends,
    matchdayRituals: liveMatchdayRituals,
    isDerby: liveIsDerby,
    opponentPlaystyleId: featuredOppPlaystyle.id,
    stakesBoost: liveStakesBoost,
  };
  const scoreHome = scoreHomeBase;
  const scoreVisitor = scoreVisitorBase;

  if (variant === 'infrastructure') {
    const venueCameras: { id: CourtCameraMode; label: string }[] = [
      { id: 'isometric', label: 'Iso' },
      { id: 'broadcast', label: 'TV' },
      { id: 'court', label: 'Court' },
      { id: 'sky', label: 'Sky' },
      { id: 'topdown', label: 'Top' },
    ];

    return (
      <section
        aria-label="Live 3D 40x20m Handball Arena Architecture Preview"
        data-testid="infrastructure-arena-stage"
        data-arena-design={arenaModel.design.id}
        data-arena-interior={arenaModel.interior.id}
        data-arena-corners={arenaModel.features.filledCorners ? 'filled' : 'open'}
        data-arena-vip={arenaModel.features.vipSuites ? 'true' : 'false'}
        data-arena-press={arenaModel.features.pressSeats ? 'true' : 'false'}
        data-arena-jumbotron={arenaModel.features.centerJumbotron ? 'true' : 'false'}
        data-arena-terrace={arenaModel.features.standingTerrace ? 'true' : 'false'}
        data-arena-bowl={arenaModel.interior.bowlGeometry}
        data-arena-roof={arenaModel.effectiveRoofStyle}
        data-arena-lights={arenaModel.effectiveLightingPreset}
        data-arena-board={arenaModel.effectiveBoardStyle}
        data-arena-tier={arenaModel.tier.id}
        data-arena-name={venueContext.venueName}
        data-arena-country={venueContext.hostCountry}
        data-arena-venue-side="home"
        data-arena-capacity={String(arenaModel.capacity)}
        data-arena-utilization={String(arenaModel.utilizationPct)}
        data-arena-fan-strategy={arenaModel.fanStrategy}
        data-sponsor-count={String(activeSponsors.length)}
        data-sponsors={activeSponsors.map((s) => s.name).join('|')}
        data-simulating="false"
        className="courtside-card p-3 sm:p-4 flex flex-col gap-3 select-none"
      >
        {/* Clean Unobstructed 3D Arena Viewport (Orbit Always Active) */}
        <div className="relative w-full h-[270px] sm:h-[350px] xl:h-[385px] rounded-[20px] bg-[#090C14] border border-black/[0.08] overflow-hidden">
          <React.Suspense fallback={<div className="w-full h-full bg-[#090C14]" />}>
          <Arena3DViewport
            arenaModel={arenaModel}
            venueName={venueContext.venueName}
            hostClubName={venueContext.hostClubName}
            hostClubCode={venueContext.hostClubCode}
            visitorClubName={venueContext.visitorClubName}
            visitorClubCode={venueContext.visitorClubCode}
            hostCountry={venueContext.hostCountry}
            visitorCountry={venueContext.visitorCountry}
            hostKit={venueContext.hostKit}
            visitorKit={venueContext.visitorKit}
            hostPrimaryHex={venueContext.hostPrimaryHex}
            hostSecondaryHex={venueContext.hostSecondaryHex}
            visitorPrimaryHex={venueContext.visitorPrimaryHex}
            visitorSecondaryHex={venueContext.visitorSecondaryHex}
            isHomeGame={true}
            cameraAzimuthOffsetRad={venueContext.cameraAzimuthOffsetRad}
            cameraMode={camera}
            orbitEnabled={effectiveVenueOrbitEnabled}
            autoOrbit={autoOrbit && effectiveVenueOrbitEnabled}
            tactic={tactic}
            isEmptyInfrastructure={true}
            showCrowd={effectiveShowCrowd}
            isSimulatingLive={false}
            sponsors={activeSponsors}
            kitMakerLabel={activeKitMaker.displayName}
            scoreHome={0}
            scoreVisitor={0}
            clubLogoUrl={club?.logo || analytics.clubLogo}
            rafterBanners={rafterBanners}
            retiredLegends={club?.retiredLegends}
            matchdayRituals={club?.matchdayRituals}
            stakesBoost={0.12}
            paused={paused}
          />
          </React.Suspense>
          <button
            type="button"
            onClick={() => setMobileOrbitUnlocked((prev) => !prev)}
            aria-pressed={mobileOrbitUnlocked}
            aria-label={mobileOrbitUnlocked ? 'Lock 3D orbit to scroll page' : 'Unlock 3D orbit drag'}
            className={`sm:hidden absolute bottom-2.5 right-2.5 z-20 min-h-[34px] px-3 rounded-full text-[11px] font-semibold shadow-[0_6px_18px_rgba(0,0,0,0.28)] border inline-flex items-center gap-1.5 cursor-pointer touch-manipulation transition ${
              mobileOrbitUnlocked
                ? 'bg-[#18191F] text-white border-white/25'
                : 'bg-white text-[#14161D] border-black/10'
            }`}
          >
            <i
              aria-hidden="true"
              className={`fas ${mobileOrbitUnlocked ? 'fa-lock' : 'fa-hand-pointer'} text-[10px]`}
            />
            <span>{mobileOrbitUnlocked ? 'Done' : 'Orbit 3D'}</span>
          </button>
        </div>

        {/* Clean Venue Name + Seat Count + Show Crowd Toggle */}
        <div className="flex items-center justify-between gap-3 px-1">
          <div className="min-w-0 flex-1">
            {isEditingName && onRenameArena ? (
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  autoFocus
                  maxLength={36}
                  data-testid="venue-name-input"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onBlur={() => {
                    onRenameArena(nameDraft);
                    setIsEditingName(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      onRenameArena(nameDraft);
                      setIsEditingName(false);
                    } else if (e.key === 'Escape') {
                      setIsEditingName(false);
                    }
                  }}
                  placeholder={analytics.arenaName}
                  className="w-full max-w-[260px] text-[12px] font-bold uppercase tracking-wider text-[#14161D] bg-[#F5F4F0] rounded-lg px-2 py-1 border border-black/15 focus:outline-none"
                />
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onRenameArena(nameDraft);
                    setIsEditingName(false);
                  }}
                  className="text-[11px] font-semibold text-[#14161D] px-2 py-1 rounded-lg bg-[#EAE8E1] cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (onRenameArena) {
                    setNameDraft(overrideArenaName !== undefined ? overrideArenaName : venueContext.venueName);
                    setIsEditingName(true);
                  }
                }}
                className={`group flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-[#686D7B] max-w-full ${
                  onRenameArena ? 'hover:text-[#14161D] cursor-pointer' : 'cursor-default'
                }`}
                title={onRenameArena ? 'Click to rename arena' : undefined}
              >
                <span className="truncate">{venueContext.venueName}</span>
                {onRenameArena && (
                  <i
                    aria-hidden="true"
                    className="fas fa-pen text-[9px] opacity-45 group-hover:opacity-100 shrink-0"
                  />
                )}
              </button>
            )}
            <div className="text-[15px] sm:text-[16px] font-bold text-[#14161D] tracking-tight tabular-nums mt-0.5 truncate">
              {arenaModel.capacity.toLocaleString()} seats
              {overrideCapacity && club?.stadium && overrideCapacity !== club.stadium && (
                <span className="font-semibold text-[#525866] text-[12.5px]"> (Preview)</span>
              )}{' '}
              ·{' '}
              <span className="font-semibold text-[#374151]">
                {effectiveShowCrowd ? 'Full Crowd' : 'Empty Bowl'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setInfraCrowdRatio(1.0);
              handleToggleCrowd();
            }}
            data-testid="toggle-crowd-status"
            aria-pressed={effectiveShowCrowd}
            className={`shrink-0 min-h-[38px] px-4 py-2 rounded-full text-xs font-semibold transition cursor-pointer touch-manipulation whitespace-nowrap border ${
              effectiveShowCrowd
                ? 'bg-[#18191F] hover:bg-[#2A2D37] text-white border-[#18191F]'
                : 'bg-[#F5F4F0] hover:bg-[#EAE8E1] text-[#14161D] border-black/[0.06]'
            }`}
          >
            {effectiveShowCrowd ? 'Hide Crowd' : 'Show Crowd'}
          </button>
        </div>

        {/* Clean Full-Width 5-Camera Segmented Bar */}
        <div
          role="group"
          aria-label="3D Court Camera Angle"
          className="grid grid-cols-5 gap-1 p-1 rounded-full bg-[#F5F4F0] border border-black/[0.04]"
        >
          {venueCameras.map((camBtn) => (
            <button
              key={camBtn.id}
              type="button"
              onClick={() => setCamera(camBtn.id)}
              aria-label={`${camBtn.label} camera`}
              aria-pressed={camera === camBtn.id}
              data-testid={`cam-${camBtn.id}`}
              className={`min-h-[36px] py-1.5 px-2 rounded-full text-xs font-semibold transition cursor-pointer touch-manipulation whitespace-nowrap ${
                camera === camBtn.id
                  ? 'bg-[#18191F] text-white shadow-xs'
                  : 'text-[#374151] hover:bg-white/70'
              }`}
            >
              {camBtn.label}
            </button>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Live 3D Handball Arena Simulation"
      data-testid="court-simulation-stage"
      data-arena-design={arenaModel.design.id}
      data-arena-interior={arenaModel.interior.id}
      data-arena-corners={arenaModel.features.filledCorners ? 'filled' : 'open'}
      data-arena-vip={arenaModel.features.vipSuites ? 'true' : 'false'}
      data-arena-press={arenaModel.features.pressSeats ? 'true' : 'false'}
      data-arena-jumbotron={arenaModel.features.centerJumbotron ? 'true' : 'false'}
      data-arena-terrace={arenaModel.features.standingTerrace ? 'true' : 'false'}
      data-arena-bowl={arenaModel.interior.bowlGeometry}
      data-arena-roof={arenaModel.effectiveRoofStyle}
      data-arena-lights={arenaModel.effectiveLightingPreset}
      data-arena-board={arenaModel.effectiveBoardStyle}
      data-arena-tier={arenaModel.tier.id}
      data-arena-name={venueContext.venueName}
      data-arena-country={venueContext.hostCountry}
      data-arena-venue-side={effectiveVenueMode}
      data-arena-capacity={String(arenaModel.capacity)}
      data-arena-utilization={String(arenaModel.utilizationPct)}
      data-arena-fan-strategy={arenaModel.fanStrategy}
      data-sponsor-count={String(activeSponsors.length)}
      data-sponsors={activeSponsors.map((s) => s.name).join('|')}
      data-simulating={isSimulatingLive ? 'true' : 'false'}
      data-matchday-call={activeCallSpec.id}
      data-matchday-stakes={stakesContext.headline}
      className="relative w-full rounded-[20px] sm:rounded-[24px] bg-white sm:bg-[#090C14] border border-black/[0.06] sm:border-black/[0.08] shadow-[0_8px_26px_rgba(15,23,42,0.06)] sm:shadow-[0_14px_36px_rgba(9,12,20,0.18)] overflow-hidden select-none flex flex-col sm:block sm:min-h-[472px] xl:min-h-[496px]"
    >
      {/* MOBILE (< 640px) DOCKED MATCHDAY HEADER + CTA + COACHING CALLS (keeps 3D arena 100% unobstructed) */}
      {variant === 'matchday' && !isSimulatingLive && (
        <div className="sm:hidden bg-white px-3 py-2.5 border-b border-black/[0.06]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => onOpenTeamModal?.(club)}
                className="shrink-0 cursor-pointer hover:opacity-80 transition"
                aria-label={`Inspect ${analytics.clubFullName}`}
              >
                <ClubLogo
                  club={club}
                  name={analytics.clubFullName}
                  clubId={analytics.clubId}
                  color={analytics.clubColor}
                  color2={analytics.clubColor2}
                  logo={analytics.clubLogo}
                  fallbackLogo={analytics.clubFallbackLogo}
                  className="w-6 h-6 rounded-md object-contain shrink-0"
                />
              </button>
              <div className="min-w-0 leading-tight">
                <h2 className="text-[13px] font-bold text-[#14161D] truncate flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onOpenTeamModal?.(club)}
                    className="hover:underline cursor-pointer truncate"
                  >
                    {analytics.clubShortName}
                  </button>
                  <span className="text-[#5C6270] font-medium">
                    {effectiveIsHomeGame ? 'vs' : '@'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenTeamModal?.(opponentClubObj)}
                    className="hover:underline cursor-pointer truncate"
                  >
                    {analytics.featuredMatch.opponentShort}
                  </button>
                </h2>
                <button
                  type="button"
                  onClick={onOpenArena}
                  className="text-[10px] text-[#525866] truncate block text-left max-w-full cursor-pointer"
                >
                  {effectiveVenueMode === 'neutral'
                    ? 'NEUTRAL'
                    : effectiveIsHomeGame
                    ? 'HOME'
                    : 'AWAY'}{' '}
                  · {venueContext.venueName}
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
              <span className="text-[17px] font-extrabold text-[#14161D]">
                {analytics.featuredMatch.userScore}
              </span>
              <span className="text-xs font-bold text-[#5C6270]">–</span>
              <span className="text-[17px] font-bold text-[#525866]">
                {analytics.featuredMatch.opponentScore}
              </span>
              <button
                type="button"
                onClick={() => onOpenTeamModal?.(opponentClubObj)}
                className="shrink-0 cursor-pointer hover:opacity-80 transition"
                aria-label={`Inspect ${analytics.featuredMatch.opponentName}`}
              >
                <ClubLogo
                  club={opponentClubObj}
                  name={analytics.featuredMatch.opponentName}
                  clubId={analytics.featuredMatch.opponentId}
                  color={analytics.featuredMatch.opponentColor}
                  color2={analytics.featuredMatch.opponentColor2}
                  logo={analytics.featuredMatch.opponentLogo}
                  fallbackLogo={analytics.featuredMatch.opponentFallbackLogo}
                  className="w-6 h-6 rounded-md object-contain shrink-0"
                />
              </button>
            </div>
          </div>

          <div className="mt-2.5 pt-2 border-t border-black/[0.06] flex items-center gap-2">
            <button
              type="button"
              onClick={onSimulate}
              disabled={disabled}
              className={`flex-1 min-h-[44px] px-3.5 rounded-full text-[13px] font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-[0.98] touch-manipulation shadow-xs min-w-0 ${
                ctaState.tone === 'supercup'
                  ? 'bg-amber-500 hover:bg-amber-600 text-zinc-950'
                  : ctaState.tone === 'relegation'
                  ? 'bg-rose-600 hover:bg-rose-700 text-white'
                  : 'bg-[#18191F] hover:bg-[#2A2D37] text-white'
              } disabled:opacity-50 disabled:cursor-not-allowed`}
              title={supercupTitle || primaryLabel}
            >
              <i className={`fas ${hasSupercup ? 'fa-trophy' : 'fa-play'} text-[11px] shrink-0`} />
              <span className="truncate whitespace-nowrap">{primaryLabel}</span>
            </button>

            <button
              type="button"
              onClick={onOpenTactics}
              className="min-h-[44px] px-3.5 rounded-full bg-[#F3F1EC] hover:bg-[#E7E4DC] text-[#14161D] border border-black/[0.06] text-[12px] font-semibold transition cursor-pointer truncate max-w-[126px] shrink-0 whitespace-nowrap"
              title="Change Tactical System"
            >
              {tactic}
            </button>
          </div>

          {/* Mobile Opponent Scouting & Derby Heat Strip (matches desktop tactical intel) */}
          <div
            data-testid="overview-scouting-line-mobile"
            className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] leading-snug text-[#525866]"
          >
            <span className="truncate">
              <strong className="text-[#14161D]">Scout:</strong> {featuredOppPlaystyle.shortName} ·{' '}
              Counter: <strong className="text-[#0F766E]">{featuredOppPlaystyle.bestCounterLabel}</strong>
            </span>
            {featuredDerby?.isDerby && (
              <span
                data-testid="overview-derby-tag-mobile"
                className="font-bold text-[#C2410C] shrink-0 uppercase tracking-wide whitespace-nowrap text-[10.5px]"
              >
                {featuredDerby.derbyName}
              </span>
            )}
          </div>

          {onSelectMatchdayCall && (
            <div className="mt-2 pt-2 border-t border-black/[0.06] flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px] leading-tight">
                <span
                  className={`font-bold truncate ${
                    stakesContext.tone === 'derby' || stakesContext.tone === 'relegation'
                      ? 'text-[#DF642A]'
                      : stakesContext.tone === 'title' || stakesContext.tone === 'dynasty'
                      ? 'text-[#B45309]'
                      : 'text-[#525866]'
                  }`}
                >
                  {stakesContext.headline}
                </span>
                <span className="text-[#525866] font-medium truncate">
                  {activeCallSpec.tradeoffHint}
                </span>
              </div>
              <div
                role="group"
                aria-label="Matchday Coaching Call"
                className="grid grid-cols-4 gap-1.5"
              >
                {MATCHDAY_CALL_LIST.map((callOpt) => {
                  const active = activeCallSpec.id === callOpt.id;
                  return (
                    <button
                      key={`mob-call-${callOpt.id}`}
                      type="button"
                      onClick={() => handleSelectMatchdayCall(callOpt.id)}
                      aria-pressed={active}
                      data-testid={`matchday-call-mobile-${callOpt.id}`}
                      className={`min-h-[38px] px-1.5 rounded-full text-[11px] font-semibold transition cursor-pointer touch-manipulation truncate ${
                        active
                          ? 'bg-[#18191F] text-white'
                          : 'bg-[#F3F1EC] text-[#374151] hover:bg-[#E7E4DC]'
                      }`}
                    >
                      {callOpt.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SINGLE 3D ARENA VIEWPORT STAGE (Unobstructed landscape window on mobile, full canvas on desktop) */}
      <div
        className={`relative w-full bg-[#090C14] overflow-hidden ${
          isSimulatingLive
            ? 'h-[360px] sm:h-auto sm:min-h-[472px] xl:min-h-[496px]'
            : 'h-[240px] sm:h-auto sm:min-h-[472px] xl:min-h-[496px]'
        }`}
      >
        {/* True 3D Three.js Orbitable Handball Arena Viewport */}
        <React.Suspense fallback={<div className="w-full h-full bg-[#090C14]" />}>
        <Arena3DViewport
          arenaModel={vp.arenaModel}
          venueName={vp.venueContext.venueName}
          hostClubName={vp.venueContext.hostClubName}
          hostClubCode={vp.venueContext.hostClubCode}
          visitorClubName={vp.venueContext.visitorClubName}
          visitorClubCode={vp.venueContext.visitorClubCode}
          hostCountry={vp.venueContext.hostCountry}
          visitorCountry={vp.venueContext.visitorCountry}
          hostKit={vp.venueContext.hostKit}
          visitorKit={vp.venueContext.visitorKit}
          hostPrimaryHex={vp.venueContext.hostPrimaryHex}
          hostSecondaryHex={vp.venueContext.hostSecondaryHex}
          visitorPrimaryHex={vp.venueContext.visitorPrimaryHex}
          visitorSecondaryHex={vp.venueContext.visitorSecondaryHex}
          isHomeGame={vp.effectiveVenueMode === 'home'}
          venueMode={vp.effectiveVenueMode}
          cameraAzimuthOffsetRad={vp.venueContext.cameraAzimuthOffsetRad}
          cameraMode={camera}
          orbitEnabled={effectiveOrbitEnabled}
          autoOrbit={autoOrbit && effectiveOrbitEnabled}
          tactic={tactic}
          isEmptyInfrastructure={isEmptyInfrastructure}
          showCrowd={effectiveShowCrowd}
          isSimulatingLive={isSimulatingLive}
          sponsors={vp.sponsors}
          kitMakerLabel={vp.kitMakerLabel}
          scoreHome={scoreHome}
          scoreVisitor={scoreVisitor}
          clubLogoUrl={vp.clubLogoUrl}
          rafterBanners={vp.rafterBanners}
          retiredLegends={vp.retiredLegends}
          matchdayRituals={vp.matchdayRituals}
          matchdayCall={activeCallSpec.id}
          isDerby={vp.isDerby}
          opponentPlaystyleId={vp.opponentPlaystyleId}
          stakesBoost={vp.stakesBoost}
          paused={paused}
        />
        </React.Suspense>

        {/* Mobile Touch-Scroll Guard Toggle (keeps vertical page scroll fluid until tapped) */}
        {!isSimulatingLive && (
          <button
            type="button"
            onClick={() => setMobileOrbitUnlocked((prev) => !prev)}
            aria-pressed={mobileOrbitUnlocked}
            aria-label={mobileOrbitUnlocked ? 'Lock 3D orbit to scroll page' : 'Unlock 3D orbit drag'}
            className={`sm:hidden absolute bottom-2.5 right-2.5 z-20 min-h-[34px] px-3 rounded-full text-[11px] font-semibold shadow-[0_6px_18px_rgba(0,0,0,0.28)] border inline-flex items-center gap-1.5 cursor-pointer touch-manipulation transition ${
              mobileOrbitUnlocked
                ? 'bg-[#18191F] text-white border-white/25'
                : 'bg-white text-[#14161D] border-black/10'
            }`}
          >
            <i
              aria-hidden="true"
              className={`fas ${mobileOrbitUnlocked ? 'fa-lock' : 'fa-hand-pointer'} text-[10px]`}
            />
            <span>{mobileOrbitUnlocked ? 'Done' : 'Orbit 3D'}</span>
          </button>
        )}

        {/* INLINE CENTER-COURT LIVE SEASON SIMULATION */}
        {variant === 'matchday' && isSimulatingLive && onSimulationComplete && (
          <SimulatingOverlay
            inlineOverCourt
            lang={lang}
            phase={simulationPhase === 'idle' ? 'full' : simulationPhase}
            totalMatchdays={totalMatchdays}
            onComplete={onSimulationComplete}
            state={simState}
            onLiveFixtureChange={handleLiveFixtureChange}
          />
        )}

        {/* TABLET & DESKTOP (>= 640px) TWO FLOATING APPLE COURTSIDE CARDS */}
        {variant === 'matchday' && !isSimulatingLive && (
          <div className="relative z-10 p-3.5 hidden sm:flex items-start justify-between gap-2.5 pointer-events-none">
            {/* Top-Left Floating Matchup & Simulate Card */}
            <div className="pointer-events-auto bg-white/95 rounded-[22px] px-3.5 py-3 shadow-[0_10px_28px_rgba(15,23,42,0.14)] border border-black/[0.05] min-w-0 sm:max-w-[300px] xl:max-w-[365px]">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => onOpenTeamModal?.(club)}
                  className="shrink-0 cursor-pointer hover:opacity-80 transition"
                  aria-label={`Inspect ${analytics.clubFullName}`}
                >
                  <ClubLogo
                    club={club}
                    name={analytics.clubFullName}
                    clubId={analytics.clubId}
                    color={analytics.clubColor}
                    color2={analytics.clubColor2}
                    logo={analytics.clubLogo}
                    fallbackLogo={analytics.clubFallbackLogo}
                    className="w-6 h-6 rounded-md object-contain shrink-0"
                  />
                </button>
                <h2 className="text-[15px] xl:text-[17px] font-bold tracking-tight text-[#14161D] leading-tight truncate flex items-center gap-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => onOpenTeamModal?.(club)}
                    className="hover:underline cursor-pointer truncate"
                    title={`Inspect ${analytics.clubFullName}`}
                  >
                    {analytics.clubShortName}
                  </button>
                  <span className="text-[#5C6270] font-semibold shrink-0">
                    {effectiveIsHomeGame ? 'vs' : '@'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenTeamModal?.(opponentClubObj)}
                    className="hover:underline cursor-pointer truncate"
                    title={`Inspect ${analytics.featuredMatch.opponentName}`}
                  >
                    {analytics.featuredMatch.opponentShort}
                  </button>
                </h2>
                <button
                  type="button"
                  onClick={() => onOpenTeamModal?.(opponentClubObj)}
                  className="shrink-0 cursor-pointer hover:opacity-80 transition"
                  aria-label={`Inspect ${analytics.featuredMatch.opponentName}`}
                >
                  <ClubLogo
                    club={opponentClubObj}
                    name={analytics.featuredMatch.opponentName}
                    clubId={analytics.featuredMatch.opponentId}
                    color={analytics.featuredMatch.opponentColor}
                    color2={analytics.featuredMatch.opponentColor2}
                    logo={analytics.featuredMatch.opponentLogo}
                    fallbackLogo={analytics.featuredMatch.opponentFallbackLogo}
                    className="w-6 h-6 rounded-md object-contain shrink-0"
                  />
                </button>
              </div>

              <div className="mt-2 flex items-center flex-wrap gap-1.5">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wide text-white ${
                    hasSupercup
                      ? 'bg-amber-500 text-zinc-950'
                      : effectiveIsHomeGame
                      ? 'bg-[#18191F]'
                      : 'bg-[#374151]'
                  }`}
                >
                  <span>{hasSupercup ? 'FINAL' : effectiveIsHomeGame ? 'HOME' : 'AWAY'}</span>
                </span>

                <button
                  type="button"
                  onClick={onOpenArena}
                  className="px-2 py-0.5 rounded-md bg-[#ECEAE4] hover:bg-[#E2DFD7] text-[#374151] text-[10px] xl:text-[11px] font-medium transition cursor-pointer truncate max-w-[140px] xl:max-w-[165px]"
                  title="Inspect Arena & Attendance"
                >
                  {venueContext.venueName}
                </button>

                <span className="text-[10px] xl:text-[11px] font-medium text-[#525866] tabular-nums">
                  {analytics.featuredMatch.phaseBadge}
                </span>
              </div>

              {/* #5 & #6 Opponent Playstyle Scouting + Regional Derby Heat 1-Line Strip */}
              {(() => {
                const oppStyle = getClubPlaystyle(
                  analytics.featuredMatch.opponentName || '',
                  club?.country || simState?.club?.country || 'GER'
                );
                const derby = resolveDerbyInfo({
                  clubName: club?.name || simState?.club?.name || '',
                  opponentName: analytics.featuredMatch.opponentName || '',
                  rivalClubName: simState?.rivalClubName,
                });
                return (
                  <div
                    data-testid="overview-scouting-line"
                    className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[10px] leading-tight text-[#525866]"
                  >
                    <span className="whitespace-nowrap">
                      <strong className="text-[#14161D]">Scout:</strong> {oppStyle.shortName} · Counter:{' '}
                      <strong className="text-[#0F766E]">{oppStyle.bestCounterLabel}</strong>
                    </span>
                    {derby?.isDerby && (
                      <span
                        data-testid="overview-derby-tag"
                        className="font-bold text-[#C2410C] shrink-0 uppercase tracking-wide whitespace-nowrap"
                      >
                        {derby.derbyName}
                      </span>
                    )}
                  </div>
                );
              })()}

              {/* Primary Campaign Simulation CTA + Tactical System Button */}
              <div className="mt-2.5 pt-2 border-t border-black/[0.06] flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onSimulate}
                  disabled={disabled}
                  className={`flex-1 py-1.5 px-3 rounded-full text-[11px] xl:text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-[0.98] touch-manipulation shadow-sm min-w-0 ${
                    ctaState.tone === 'supercup'
                      ? 'bg-amber-500 hover:bg-amber-600 text-zinc-950'
                      : ctaState.tone === 'relegation'
                      ? 'bg-rose-600 hover:bg-rose-700 text-white'
                      : 'bg-[#18191F] hover:bg-[#2A2D37] text-white'
                  } disabled:opacity-50 disabled:cursor-not-allowed`}
                  title={supercupTitle || primaryLabel}
                >
                  <i className={`fas ${hasSupercup ? 'fa-trophy' : 'fa-play'} text-[10px] shrink-0`} />
                  <span className="truncate whitespace-nowrap">{primaryLabel}</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenTactics}
                  className="py-1.5 px-2.5 rounded-full bg-[#F3F1EC] hover:bg-[#E7E4DC] text-[#14161D] border border-black/[0.06] text-[10px] xl:text-[11px] font-semibold transition cursor-pointer truncate max-w-[100px] xl:max-w-none whitespace-nowrap"
                  title="Change Tactical System"
                >
                  {tactic}
                </button>
              </div>

              {/* Pre-Match / Halftime Coaching Call & Matchday Stakes */}
              {onSelectMatchdayCall && (
                <div className="mt-2 pt-2 border-t border-black/[0.06] flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2 text-[10px] leading-tight">
                    <span
                      className={`font-bold truncate ${
                        stakesContext.tone === 'derby' || stakesContext.tone === 'relegation'
                          ? 'text-[#DF642A]'
                          : stakesContext.tone === 'title' || stakesContext.tone === 'dynasty'
                          ? 'text-[#B45309]'
                          : 'text-[#525866]'
                      }`}
                    >
                      {stakesContext.headline}
                    </span>
                    <span className="text-[#525866] font-medium truncate">
                      {activeCallSpec.tradeoffHint}
                    </span>
                  </div>
                  <div
                    role="group"
                    aria-label="Matchday Coaching Call"
                    className="grid grid-cols-4 gap-1"
                  >
                    {MATCHDAY_CALL_LIST.map((callOpt) => {
                      const active = activeCallSpec.id === callOpt.id;
                      return (
                        <button
                          key={`desk-call-${callOpt.id}`}
                          type="button"
                          onClick={() => handleSelectMatchdayCall(callOpt.id)}
                          aria-pressed={active}
                          data-testid={`matchday-call-${callOpt.id}`}
                          title={`${callOpt.label}: ${callOpt.tagline}`}
                          className={`py-1 px-1.5 rounded-full text-[10px] font-semibold transition cursor-pointer truncate ${
                            active
                              ? 'bg-[#18191F] text-white shadow-xs'
                              : 'bg-[#F3F1EC] text-[#374151] hover:bg-[#E7E4DC]'
                          }`}
                        >
                          {callOpt.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Top-Right Floating Scoreboard Card with Active Kit Swatches */}
            <div className="pointer-events-auto bg-white/95 rounded-[22px] px-3.5 py-3 shadow-[0_10px_28px_rgba(15,23,42,0.14)] border border-black/[0.05] sm:min-w-[198px] xl:min-w-[228px] shrink-0">
              <div className="flex items-center justify-between gap-3 text-[11px] font-medium text-[#525866] mb-2">
                <span>
                  {effectiveVenueMode === 'neutral'
                    ? 'Neutral Venue'
                    : effectiveIsHomeGame
                    ? 'Home Match'
                    : 'Away Venue'}
                </span>
                <span>{analytics.featuredMatch.halfLabel}</span>
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenTeamModal?.(club)}
                    className="flex items-center gap-2 min-w-0 text-left hover:opacity-80 transition cursor-pointer"
                    title={`Inspect ${analytics.clubFullName}`}
                  >
                    <span
                      className="w-2.5 h-6 rounded-full border border-black/15 shrink-0"
                      style={{
                        background: `linear-gradient(180deg, ${venueContext.userKit.primary} 55%, ${venueContext.userKit.secondary} 55%)`,
                      }}
                      title={effectiveIsHomeGame ? 'Home Kit' : 'Away Kit'}
                    />
                    <ClubLogo
                      club={club}
                      name={analytics.clubFullName}
                      clubId={analytics.clubId}
                      color={analytics.clubColor}
                      color2={analytics.clubColor2}
                      logo={analytics.clubLogo}
                      fallbackLogo={analytics.clubFallbackLogo}
                      className="w-6 h-6 xl:w-7 xl:h-7 rounded-[8px] object-contain shrink-0"
                    />
                    <div className="flex flex-col min-w-0 leading-tight">
                      <span className="text-[12px] xl:text-[13px] font-semibold text-[#14161D] hover:underline truncate max-w-[88px] xl:max-w-[110px]">
                        {analytics.clubShortName}
                      </span>
                      <span className="text-[10px] text-[#525866] tabular-nums">
                        {analytics.recordLabel}
                      </span>
                    </div>
                  </button>
                  <span className="text-[20px] xl:text-[22px] font-bold text-[#14161D] tracking-tight tabular-nums leading-none shrink-0">
                    {analytics.featuredMatch.userScore}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenTeamModal?.(opponentClubObj)}
                    className="flex items-center gap-2 min-w-0 text-left hover:opacity-80 transition cursor-pointer"
                    title={`Inspect ${analytics.featuredMatch.opponentName}`}
                  >
                    <span
                      className="w-2.5 h-6 rounded-full border border-black/15 shrink-0"
                      style={{
                        background: `linear-gradient(180deg, ${venueContext.opponentKit.primary} 55%, ${venueContext.opponentKit.secondary} 55%)`,
                      }}
                      title={effectiveIsHomeGame ? 'Away Kit' : 'Home Kit'}
                    />
                    <ClubLogo
                      club={opponentClubObj}
                      name={analytics.featuredMatch.opponentName}
                      clubId={analytics.featuredMatch.opponentId}
                      color={analytics.featuredMatch.opponentColor}
                      color2={analytics.featuredMatch.opponentColor2}
                      logo={analytics.featuredMatch.opponentLogo}
                      fallbackLogo={analytics.featuredMatch.opponentFallbackLogo}
                      className="w-6 h-6 xl:w-7 xl:h-7 rounded-[8px] object-contain shrink-0"
                    />
                    <div className="flex flex-col min-w-0 leading-tight">
                      <span className="text-[12px] xl:text-[13px] font-semibold text-[#14161D] hover:underline truncate max-w-[88px] xl:max-w-[110px]">
                        {analytics.featuredMatch.opponentShort}
                      </span>
                      <span className="text-[10px] text-[#525866] tabular-nums">
                        {analytics.featuredMatch.opponentRecord}
                      </span>
                    </div>
                  </button>
                  <span className="text-[20px] xl:text-[22px] font-bold text-[#525866] tracking-tight tabular-nums leading-none shrink-0">
                    {analytics.featuredMatch.opponentScore}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TABLET & DESKTOP (>= 640px) BOTTOM FLOATING 3D CAMERA BAR & STATUS / ARENA SIZE PILL */}
        <div className="hidden sm:flex absolute inset-x-0 bottom-0 z-30 p-4 items-end justify-between gap-2 pointer-events-none">
          {/* Bottom-Left Camera Controls Pill */}
          <div
            role="group"
            aria-label="3D Court Camera Angle"
            className="pointer-events-auto bg-white/96 rounded-full px-1 py-1 shadow-[0_10px_26px_rgba(15,23,42,0.22)] border border-black/[0.06] flex items-center gap-0.5 min-w-0 max-w-full overflow-x-auto hide-scrollbar"
          >
            <span className="hidden xl:inline-block text-[10.5px] font-medium text-[#525866] pl-2 pr-0.5 select-none shrink-0">
              Cam
            </span>
            {(
              [
                { id: 'isometric', label: 'Iso' },
                { id: 'broadcast', label: 'TV' },
                { id: 'court', label: 'Court' },
                { id: 'endzone', label: 'Goal' },
                { id: 'sky', label: 'Sky' },
                { id: 'topdown', label: 'Top' },
              ] as { id: CourtCameraMode; label: string }[]
            ).map((camBtn) => (
              <button
                key={camBtn.id}
                type="button"
                onClick={() => setCamera(camBtn.id)}
                aria-label={`${camBtn.label} camera`}
                aria-pressed={camera === camBtn.id}
                data-testid={`cam-${camBtn.id}`}
                className={`px-2 py-1.5 min-h-[30px] rounded-full text-[11px] font-semibold transition cursor-pointer touch-manipulation whitespace-nowrap shrink-0 inline-flex items-center justify-center ${
                  camera === camBtn.id
                    ? 'bg-[#18191F] text-white shadow-xs'
                    : 'text-[#374151] hover:bg-[#ECEAE4]'
                }`}
              >
                {camBtn.label}
              </button>
            ))}

            <button
              type="button"
              disabled={isSimulatingLive}
              onClick={() => {
                if (!isSimulatingLive) setAutoOrbit((prev) => !prev);
              }}
              data-testid="orbit-lock-toggle"
              data-orbit-locked={isSimulatingLive ? 'true' : 'false'}
              aria-label={isSimulatingLive ? '3D Orbit Locked During Simulation' : 'Toggle 3D Auto-Orbit'}
              aria-pressed={!isSimulatingLive && autoOrbit}
              title={isSimulatingLive ? 'Orbit camera locked while simulating' : 'Toggle 360° Auto-Spin'}
              className={`px-2 py-1.5 min-h-[30px] rounded-full text-[11px] font-semibold transition touch-manipulation whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1 ${
                isSimulatingLive
                  ? 'bg-[#ECEAE4] text-[#686D7B] cursor-not-allowed'
                  : autoOrbit
                  ? 'bg-[#18191F] text-white cursor-pointer'
                  : 'text-[#525866] hover:bg-[#ECEAE4] cursor-pointer'
              }`}
            >
              <i className={`fas ${isSimulatingLive ? 'fa-lock' : 'fa-sync-alt'} text-[10px]`} />
              {isSimulatingLive && <span>Locked</span>}
            </button>
          </div>

          {/* Bottom-Right Floating Status / Arena Size Card */}
          {!isSimulatingLive && (
            <div className="pointer-events-auto shrink-0">
              {isEmptyInfrastructure ? (
                <button
                  type="button"
                  onClick={handleCycleInfraCrowd}
                  data-testid="toggle-crowd-status"
                  aria-label={`Cycle venue crowd status (${effectiveShowCrowd ? `${Math.round(infraCrowdRatio * 100)}% Crowd` : 'Empty'}, ${arenaModel.capacity.toLocaleString()} seats)`}
                  className="bg-white/96 hover:bg-white rounded-full px-4 py-2 shadow-[0_10px_26px_rgba(15,23,42,0.22)] border border-black/[0.06] flex items-center gap-3 text-left transition cursor-pointer touch-manipulation"
                  title="Click to preview Empty / 45% / 80% / 100% Crowd in 3D"
                >
                  <div className="flex flex-col min-w-0 leading-tight">
                    <span className="text-[10px] font-medium text-[#525866] whitespace-nowrap">
                      Status
                    </span>
                    <span className="text-[13px] font-bold text-[#14161D] tabular-nums whitespace-nowrap">
                      {effectiveShowCrowd ? `${Math.round(infraCrowdRatio * 100)}% Full` : 'Empty'}
                    </span>
                  </div>
                  <div className="h-6 w-px bg-black/[0.08] shrink-0" aria-hidden="true" />
                  <div className="flex flex-col shrink-0 leading-tight">
                    <span className="text-[10px] font-medium text-[#525866] whitespace-nowrap">
                      {overrideCapacity && club?.stadium && overrideCapacity !== club.stadium
                        ? 'Preview size'
                        : 'Arena size'}
                    </span>
                    <span className="text-[13px] font-bold text-[#14161D] tabular-nums whitespace-nowrap">
                      {arenaModel.capacity.toLocaleString()}{' '}
                      <span className="font-medium text-[#525866] text-[11px]">seats</span>
                    </span>
                  </div>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenArena}
                  aria-label={`Open Arena Overview (${arenaModel.attendance.toLocaleString()} attendance, ${arenaModel.capacity.toLocaleString()} arena size)`}
                  className="hidden md:flex bg-white/96 hover:bg-white rounded-full px-4 py-2 shadow-[0_10px_26px_rgba(15,23,42,0.2)] border border-black/[0.06] items-center gap-3 min-w-0 text-left transition cursor-pointer touch-manipulation"
                  title={`${venueContext.venueName} · ${arenaModel.interior.name} · ${arenaModel.capacity.toLocaleString()} seats`}
                >
                  <div className="flex flex-col min-w-0 leading-tight">
                    <span className="text-[10px] font-medium text-[#525866] whitespace-nowrap">
                      Attendance · {arenaModel.utilizationPct}%
                    </span>
                    <span className="text-[13px] font-bold text-[#14161D] tabular-nums whitespace-nowrap">
                      {arenaModel.attendance.toLocaleString()}
                    </span>
                  </div>
                  <div className="h-6 w-px bg-black/[0.08] shrink-0" aria-hidden="true" />
                  <div className="flex flex-col shrink-0 leading-tight">
                    <span className="text-[10px] font-medium text-[#525866] whitespace-nowrap">
                      Arena size
                    </span>
                    <span className="text-[13px] font-bold text-[#14161D] tabular-nums whitespace-nowrap">
                      {arenaModel.capacity.toLocaleString()} <span className="font-medium text-[#525866] text-[11px]">seats</span>
                    </span>
                  </div>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* MOBILE (< 640px) DOCKED 3D CAMERA BAR & ATTENDANCE SUMMARY */}
      <div className="sm:hidden bg-white px-2.5 py-2 border-t border-black/[0.06] flex items-center justify-between gap-2">
        <div
          role="group"
          aria-label="3D Court Camera Angle"
          className="bg-[#F3F1EC] rounded-full p-0.5 flex items-center gap-0.5 min-w-0 flex-1 overflow-x-auto hide-scrollbar"
        >
          {(
            [
              { id: 'isometric', label: 'Iso' },
              { id: 'broadcast', label: 'TV' },
              { id: 'court', label: 'Court' },
              { id: 'endzone', label: 'Goal' },
              { id: 'sky', label: 'Sky' },
              { id: 'topdown', label: 'Top' },
            ] as { id: CourtCameraMode; label: string }[]
          ).map((camBtn) => (
            <button
              key={`mob-cam-${camBtn.id}`}
              type="button"
              onClick={() => setCamera(camBtn.id)}
              aria-label={`${camBtn.label} camera`}
              aria-pressed={camera === camBtn.id}
              className={`px-2 py-1.5 min-h-[38px] rounded-full text-[11px] font-semibold transition cursor-pointer touch-manipulation whitespace-nowrap shrink-0 inline-flex items-center justify-center ${
                camera === camBtn.id ? 'bg-[#18191F] text-white' : 'text-[#374151]'
              }`}
            >
              {camBtn.label}
            </button>
          ))}
          <button
            type="button"
            disabled={isSimulatingLive}
            onClick={() => {
              if (!isSimulatingLive) {
                setAutoOrbit((prev) => {
                  const next = !prev;
                  if (next && isTouchViewport) setMobileOrbitUnlocked(true);
                  return next;
                });
              }
            }}
            aria-label={isSimulatingLive ? '3D Orbit Locked During Simulation' : 'Toggle 3D Auto-Orbit'}
            aria-pressed={!isSimulatingLive && autoOrbit}
            className={`px-2 py-1.5 min-h-[38px] min-w-[30px] rounded-full text-[11px] font-semibold transition touch-manipulation whitespace-nowrap shrink-0 inline-flex items-center justify-center ${
              isSimulatingLive
                ? 'text-[#8A8F9D] cursor-not-allowed'
                : autoOrbit
                ? 'bg-[#18191F] text-white cursor-pointer'
                : 'text-[#525866] cursor-pointer'
            }`}
          >
            <i className={`fas ${isSimulatingLive ? 'fa-lock' : 'fa-sync-alt'} text-[10.5px]`} />
          </button>
        </div>

        {!isSimulatingLive && (
          <button
            type="button"
            onClick={isEmptyInfrastructure ? handleCycleInfraCrowd : onOpenArena}
            className="shrink-0 min-h-[38px] text-right leading-tight cursor-pointer touch-manipulation pl-0.5 inline-flex flex-col justify-center"
            aria-label={
              isEmptyInfrastructure
                ? `Cycle venue crowd status`
                : `Attendance ${arenaModel.attendance.toLocaleString()} (${arenaModel.utilizationPct}%)`
            }
          >
            <span className="text-[10px] font-medium text-[#525866] block whitespace-nowrap">
              {isEmptyInfrastructure ? 'Crowd' : `${arenaModel.utilizationPct}% Full`}
            </span>
            <span className="text-[11px] font-bold text-[#14161D] tabular-nums whitespace-nowrap">
              {isEmptyInfrastructure
                ? effectiveShowCrowd
                  ? `${Math.round(infraCrowdRatio * 100)}%`
                  : 'Empty'
                : arenaModel.attendance.toLocaleString()}
            </span>
          </button>
        )}
      </div>
    </section>
  );
};
