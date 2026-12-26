import React, { useMemo, useState } from 'react';
import {
  ArenaVenueCustomConfig,
  GameState,
  Language,
  CourtsideNavTab,
  getAcademySlotLimit,
  calculateCohortRating,
} from '../types';
import {
  formatMoney,
  formatNum,
  formatSharePrice,
  getAcademyUpgradeCost,
  getMedicalUpgradeCost,
  getPinnacleArenaCapacity,
  getDynamicSponsorPitchTerms,
  getCurrencyForCountry,
  getCorporateEntityInfo,
  getLeagueScaledVal,
  MANAGER_SKILLS,
} from '../data/gameConstants';
import { evaluateClubAtmosphereOvr, evaluateFanPhilosophySynergy } from '../utils/clubAtmosphereOvr';
import {
  buildCourtsideAnalytics,
  LiveSeasonProgress,
  resolveBoardCareerStanding,
} from '../utils/courtsideStats';
import { buildMilestonePressNarratives } from '../utils/milestonePress';
import {
  ARENA_BOARD_OPTIONS,
  ARENA_DESIGN_LIST,
  ARENA_DESIGN_PRESETS,
  ARENA_INTERIOR_LIST,
  ARENA_INTERIOR_PRESETS,
  ARENA_LIGHTING_OPTIONS,
  ARENA_ROOF_OPTIONS,
  ARENA_SIZE_PREVIEW_PRESETS,
  ArenaBoardStyleId,
  ArenaDesignId,
  ArenaInteriorFeatures,
  ArenaInteriorId,
  ArenaLightingPresetId,
  ArenaRoofOverrideId,
  getBowlCustomizationCompatibility,
  reconcileVenueCustomization,
  resolveArenaScaleTier,
  resolveDefaultArenaCustomConfig,
  resolveDefaultArenaDesign,
  resolveDefaultArenaFeatures,
  resolveDefaultArenaInterior,
} from '../utils/arenaArchitecture';
import { buildOfficeArchitectureModel } from '../utils/officeArchitecture';
import { getBaseLoanPrincipal, calculateLoanTerms } from '../utils/loanManager';
import { resolveActiveSponsorBrands } from '../utils/sponsorBranding';
import { getOrGenerateRoadmap } from '../utils/roadmapManager';
import { evaluateIPOEligibility } from '../utils/ipoEligibility';
import { useGameStore } from '../store/useGameStore';
import { ClubLogo } from './ClubLogo';
import { CompetitionLogo } from './CompetitionLogo';
import { CourtSimulationCard } from './CourtSimulationCard';
import {
  ArenaNamingAuctionOffer,
  computeClubLegacyRecords,
  generateArenaNamingOffers,
  getRankedEhfNations,
} from '../engine/clubLegacyEngine';
import {
  ANNOUNCER_STYLES,
  DRUM_SECTION_MODES,
  GOAL_SONG_STYLES,
  KLATSCHPAPPEN_MODES,
  evaluateHandballLabsEffect,
  evaluateMatchdayRituals,
  getHandballSpecializationSpecs,
  resolveClubRetiredLegends,
  resolveMatchdayRituals,
} from '../utils/handballCulture';
import { playCrowdClap, playDefenseDrumPulse, playGoalHorn } from '../utils/handballAudio';
import { ClubOfficeExteriorCard } from './ClubOfficeExteriorCard';
import { TrainingGymWarmupCard } from './TrainingGymWarmupCard';
import { BoardroomTableCard } from './BoardroomTableCard';
import { SeasonHistoryTable } from './SeasonHistoryTable';
import { KitJerseySvg, KitMakerEmblem } from './KitJerseySvg';
import {
  KIT_PATTERN_LIST,
  resolveActiveKitMaker,
  resolveActiveShirtSponsor,
  resolveClubKits,
} from '../utils/kitSystem';
import { isAnyModActive } from '../utils/modManager';
import {
  getStandingZoneLegend,
  resolveStandingZone,
  STANDING_ZONE_STYLES,
} from '../utils/standingZones';

export type { CourtsideNavTab };

interface CourtsideWorkspaceProps {
  activeTab: CourtsideNavTab;
  onSelectTab: (tab: CourtsideNavTab) => void;
  state: GameState;
  lang: Language;
  activeClubs: any[];
  financials: any;
  isFirstHalf: boolean;
  supercupMatch?: any;
  isRelegationFight?: boolean;
  simulateDisabled?: boolean;
  isSimulatingLive?: boolean;
  pauseBackground3D?: boolean;
  simulationPhase?: 'first_half' | 'second_half' | 'full' | 'idle';
  totalMatchdays?: number;
  onSimulationComplete?: () => void;
  onSimulate: () => void;
  onShowTable: () => void;
  onShowLedger: () => void;
  onShowTransfers: () => void;
  onShowOvr: () => void;
  onShowYouth: () => void;
  onShowYouthTournament: () => void;
  onTeamBonding: () => void;
  onOpenPhilosophy: () => void;
  onOpenCoachOverview: () => void;
  onOpenRebuild: () => void;
  onOpenTeamModal: (clubObj?: any) => void;
  onOpenClubContext?: () => void;
  onOpenTrophyCabinet?: () => void;
  onShowSponsors: (dealIndex?: 0 | 1 | 2 | 3) => void;
  onOpenKitStudio?: (tab?: 'identity' | 'kits' | 'makers') => void;
  onShowIPO: () => void;
  onShowMarketing: () => void;
  onShowLoan: () => void;
  onShowStadium: () => void;
  onShowArenaOverview: (tab?: 'market' | 'trend' | 'strategy' | 'expansion') => void;
  onShowNewBuild: () => void;
  onUpgradeAcademy: () => void;
  onUpgradeMedical: () => void;
  onShowImpact: () => void;
  onOpenPressRoom: () => void;
  onOpenRoadmap: () => void;
  onOpenSkills: () => void;
  onOpenJobMarket: () => void;
  onOpenProfile: () => void;
  onOpenClubProfile: () => void;
  onOpenCustomization: () => void;
  onOpenBoardExpectations: () => void;
  onRetire: () => void;
}

export const CourtsideWorkspace: React.FC<CourtsideWorkspaceProps> = ({
  activeTab,
  onSelectTab,
  state,
  lang,
  activeClubs,
  financials,
  isFirstHalf,
  supercupMatch,
  isRelegationFight = false,
  simulateDisabled = false,
  isSimulatingLive = false,
  pauseBackground3D = false,
  simulationPhase = 'full',
  totalMatchdays = 34,
  onSimulationComplete,
  onSimulate,
  onShowTable,
  onShowLedger,
  onShowTransfers,
  onShowOvr,
  onShowYouth,
  onShowYouthTournament,
  onTeamBonding,
  onOpenPhilosophy,
  onOpenCoachOverview,
  onOpenRebuild,
  onOpenTeamModal,
  onOpenClubContext,
  onOpenTrophyCabinet,
  onShowSponsors,
  onOpenKitStudio,
  onShowIPO,
  onShowMarketing,
  onShowLoan,
  onShowStadium,
  onShowArenaOverview,
  onShowNewBuild,
  onUpgradeAcademy,
  onUpgradeMedical,
  onShowImpact,
  onOpenPressRoom,
  onOpenRoadmap,
  onOpenSkills,
  onOpenJobMarket,
  onOpenProfile,
  onOpenClubProfile,
  onOpenCustomization,
  onOpenBoardExpectations,
  onRetire,
}) => {
  const [selectedYear, setSelectedYear] = useState<number>(state.year || 2026);
  const [shotUnitFilter, setShotUnitFilter] = useState<string>('All players');
  const [liveSimProgress, setLiveSimProgress] = useState<LiveSeasonProgress | null>(null);
  const [mobileStandingsExpanded, setMobileStandingsExpanded] = useState<boolean>(false);

  React.useEffect(() => {
    setSelectedYear(state.year || 2026);
    setLiveSimProgress(null);
  }, [state.year]);

  React.useEffect(() => {
    if (!isSimulatingLive) {
      setLiveSimProgress(null);
    }
  }, [isSimulatingLive]);

  const activeArenaDesign: ArenaDesignId =
    (state.club as any)?.arenaDesign || resolveDefaultArenaDesign(state.club);
  const activeArenaInterior: ArenaInteriorId =
    (state.club as any)?.arenaInterior || resolveDefaultArenaInterior(state.club);
  const activeArenaCustom: ArenaVenueCustomConfig = useMemo(
    () => resolveDefaultArenaCustomConfig(state.club),
    [state.club]
  );
  const presetFeatureDefaults =
    ARENA_INTERIOR_PRESETS[activeArenaInterior]?.defaultFeatures || {
      filledCorners: false,
      vipSuites: false,
      pressSeats: true,
      centerJumbotron: false,
      standingTerrace: false,
    };
  const savedArenaFeatures = useMemo(
    () => resolveDefaultArenaFeatures(state.club),
    [state.club]
  );
  const currentFanStrategy = (state.club as any)?.fanStrategy || state.fanStrategy || 'balanced';
  const activeInteriorFeatures: ArenaInteriorFeatures = useMemo(
    () => ({
      filledCorners: savedArenaFeatures.filledCorners ?? presetFeatureDefaults.filledCorners,
      vipSuites:
        savedArenaFeatures.vipSuites ??
        (presetFeatureDefaults.vipSuites || currentFanStrategy === 'corporate'),
      pressSeats: savedArenaFeatures.pressSeats ?? presetFeatureDefaults.pressSeats,
      centerJumbotron: savedArenaFeatures.centerJumbotron ?? presetFeatureDefaults.centerJumbotron,
      standingTerrace: savedArenaFeatures.standingTerrace ?? presetFeatureDefaults.standingTerrace,
    }),
    [
      savedArenaFeatures.filledCorners,
      savedArenaFeatures.vipSuites,
      savedArenaFeatures.pressSeats,
      savedArenaFeatures.centerJumbotron,
      savedArenaFeatures.standingTerrace,
      presetFeatureDefaults.filledCorners,
      presetFeatureDefaults.vipSuites,
      presetFeatureDefaults.pressSeats,
      presetFeatureDefaults.centerJumbotron,
      presetFeatureDefaults.standingTerrace,
      currentFanStrategy,
    ]
  );

  // Venue Customization workbench state (all free visual edits apply immediately to club & Overview)
  const [venueCustomTab, setVenueCustomTab] = useState<
    'bowl' | 'size' | 'court' | 'color' | 'roof' | 'lights' | 'board' | 'features'
  >('court');
  const [venueColorTarget, setVenueColorTarget] = useState<'apron' | 'crease' | 'seats'>('apron');
  const [showInfraCrowd, setShowInfraCrowd] = useState(false);
  const [previewArenaCapacity, setPreviewArenaCapacity] = useState<number | null>(null);
  const [venueSavedFlash, setVenueSavedFlash] = useState(false);
  const [venueIdentityTab, setVenueIdentityTab] = useState<'strategy' | 'rituals'>('strategy');
  const [facilitiesSubTab, setFacilitiesSubTab] = useState<'core' | 'labs'>('core');

  // Mobile-only (<768px) section sub-menus to keep vertical scrolling crisp and structured
  const [overviewSubTab, setOverviewSubTab] = useState<'match' | 'table' | 'club'>('match');
  const [financeSubTab, setFinanceSubTab] = useState<'deals' | 'treasury'>('deals');
  const [squadSubTab, setSquadSubTab] = useState<'team' | 'youth' | 'culture'>('team');
  const [venueSubTab, setVenueSubTab] = useState<'arena' | 'design' | 'fans' | 'labs'>('arena');
  const [boardSubTab, setBoardSubTab] = useState<'mandate' | 'manager' | 'heritage'>('mandate');

  const renderMobileSubMenu = <T extends string>(
    label: string,
    items: Array<{ id: T; label: string }>,
    activeId: T,
    onSelect: (id: T) => void,
    testIdPrefix: string
  ) => (
    <div
      role="tablist"
      aria-label={label}
      data-testid={`${testIdPrefix}-mobile-submenu`}
      className="md:hidden col-span-full flex items-center gap-1 p-1 bg-white border border-black/[0.07] rounded-2xl shadow-[0_2px_10px_rgba(15,23,42,0.04)]"
    >
      {items.map((item) => {
        const isActive = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            data-testid={`${testIdPrefix}-subtab-${item.id}`}
            onClick={() => onSelect(item.id)}
            className={`flex-1 min-h-[40px] px-2 py-1.5 rounded-xl text-[12px] font-semibold whitespace-nowrap transition-colors duration-150 cursor-pointer touch-manipulation ${
              isActive
                ? 'bg-[#18191F] text-white shadow-[0_3px_10px_rgba(24,25,31,0.18)]'
                : 'text-[#525866] hover:text-[#14161D] hover:bg-[#F5F4F0]'
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );

  React.useEffect(() => {
    setPreviewArenaCapacity(null);
  }, [state.club?.id, state.club?.stadium]);

  const previewArenaInterior = activeArenaInterior;
  const previewArenaDesign = activeArenaDesign;
  const previewArenaFeatures = activeInteriorFeatures;
  const previewArenaCustom = activeArenaCustom;
  const activeBowlCompat = useMemo(
    () => getBowlCustomizationCompatibility(previewArenaInterior),
    [previewArenaInterior]
  );

  const clubKits = useMemo(() => resolveClubKits(state.club), [state.club]);
  const activeKitMaker = useMemo(
    () => resolveActiveKitMaker(state, isAnyModActive()),
    [state]
  );
  const activeShirtSponsor = useMemo(() => resolveActiveShirtSponsor(state), [state]);

  const commitVenueCustomization = (next: {
    interiorId: ArenaInteriorId;
    designId: ArenaDesignId;
    features: ArenaInteriorFeatures;
    custom: ArenaVenueCustomConfig;
    arenaName?: string;
    clearArenaName?: boolean;
  }) => {
    const latestState = useGameStore.getState();
    const latestClub = latestState.club;
    if (!latestClub) return;
    const nextCustomArenaName = next.clearArenaName
      ? undefined
      : next.arenaName !== undefined
      ? next.arenaName.trim() || undefined
      : (latestClub as any).customArenaName;
    const updatedClub = {
      ...latestClub,
      arenaInterior: next.interiorId,
      arenaDesign: next.designId,
      arenaInteriorFeatures: next.features,
      arenaCustom: next.custom,
      customArenaName: nextCustomArenaName,
    };
    const nextWorldClubs = { ...(latestState.worldClubs || {}) };
    if (latestClub.id !== undefined) {
      const worldPatch = {
        arenaInterior: next.interiorId,
        arenaDesign: next.designId,
        arenaInteriorFeatures: next.features,
        arenaCustom: next.custom,
        customArenaName: nextCustomArenaName,
      };
      nextWorldClubs[latestClub.id] = {
        ...(nextWorldClubs[latestClub.id] || latestClub),
        ...worldPatch,
      };
      nextWorldClubs[String(latestClub.id)] = {
        ...(nextWorldClubs[String(latestClub.id)] || latestClub),
        ...worldPatch,
      };
    }
    latestState.updateState({
      club: updatedClub,
      worldClubs: nextWorldClubs,
    });
    setVenueSavedFlash(true);
  };

  React.useEffect(() => {
    if (!venueSavedFlash) return;
    const t = window.setTimeout(() => setVenueSavedFlash(false), 1800);
    return () => window.clearTimeout(t);
  }, [venueSavedFlash]);

  const handleStageArenaDesign = (designId: ArenaDesignId) => {
    commitVenueCustomization({
      interiorId: activeArenaInterior,
      designId,
      features: { ...activeInteriorFeatures },
      custom: { ...activeArenaCustom },
    });
  };

  const handleStageArenaInterior = (interiorId: ArenaInteriorId) => {
    const reconciled = reconcileVenueCustomization(
      { interiorId: activeArenaInterior, features: { ...activeInteriorFeatures }, custom: { ...activeArenaCustom } },
      { type: 'select_bowl', interiorId }
    );
    commitVenueCustomization({
      interiorId: reconciled.interiorId,
      designId: activeArenaDesign,
      features: reconciled.features,
      custom: reconciled.custom,
    });
  };

  const handleStageArenaFeature = (featureKey: keyof ArenaInteriorFeatures) => {
    const reconciled = reconcileVenueCustomization(
      { interiorId: activeArenaInterior, features: { ...activeInteriorFeatures }, custom: { ...activeArenaCustom } },
      { type: 'toggle_feature', key: featureKey }
    );
    commitVenueCustomization({
      interiorId: reconciled.interiorId,
      designId: activeArenaDesign,
      features: reconciled.features,
      custom: reconciled.custom,
    });
  };

  const handleStageArenaCustom = (patch: Partial<ArenaVenueCustomConfig>) => {
    const reconciled = reconcileVenueCustomization(
      { interiorId: activeArenaInterior, features: { ...activeInteriorFeatures }, custom: { ...activeArenaCustom } },
      { type: 'patch_custom', patch }
    );
    commitVenueCustomization({
      interiorId: reconciled.interiorId,
      designId: activeArenaDesign,
      features: reconciled.features,
      custom: reconciled.custom,
    });
  };

  const handleStageArenaName = (arenaName: string) => {
    commitVenueCustomization({
      interiorId: activeArenaInterior,
      designId: activeArenaDesign,
      features: { ...activeInteriorFeatures },
      custom: { ...activeArenaCustom },
      arenaName,
      clearArenaName: arenaName.trim().length === 0,
    });
  };

  const handleResetVenueDefaults = () => {
    const latestState = useGameStore.getState();
    const latestClub = latestState.club;
    if (!latestClub) return;
    setPreviewArenaCapacity(null);
    const updatedClub = {
      ...latestClub,
      arenaInterior: undefined,
      arenaDesign: undefined,
      arenaInteriorFeatures: undefined,
      arenaCustom: undefined,
      customArenaName: undefined,
    };
    const nextWorldClubs = { ...(latestState.worldClubs || {}) };
    if (latestClub.id !== undefined) {
      const resetPatch = {
        arenaInterior: undefined,
        arenaDesign: undefined,
        arenaInteriorFeatures: undefined,
        arenaCustom: undefined,
        customArenaName: undefined,
      };
      nextWorldClubs[latestClub.id] = {
        ...(nextWorldClubs[latestClub.id] || latestClub),
        ...resetPatch,
      };
      nextWorldClubs[String(latestClub.id)] = {
        ...(nextWorldClubs[String(latestClub.id)] || latestClub),
        ...resetPatch,
      };
    }
    latestState.updateState({
      club: updatedClub,
      worldClubs: nextWorldClubs,
    });
    setVenueSavedFlash(true);
  };

  const analytics = useMemo(
    () =>
      buildCourtsideAnalytics(
        state,
        activeClubs,
        selectedYear,
        isFirstHalf,
        supercupMatch,
        isSimulatingLive ? liveSimProgress : null
      ),
    [state, activeClubs, selectedYear, isFirstHalf, supercupMatch, isSimulatingLive, liveSimProgress]
  );

  const mediaScore = Math.round(state.mediaPressure ?? 22);
  const mediaStatusLabel =
    mediaScore >= 68 ? 'Hot seat' : mediaScore >= 45 ? 'Elevated' : 'Calm';
  const country = state.club?.country || 'GER';
  const corpInfo = useMemo(() => getCorporateEntityInfo(country), [country]);

  const filteredMarkers = useMemo(() => {
    if (shotUnitFilter === 'All players') return analytics.shotChart.markers;
    return analytics.shotChart.markers.filter((m) => m.unit === shotUnitFilter);
  }, [analytics.shotChart.markers, shotUnitFilter]);

  const academyLevel = state.club?.academyLevel || 1;
  const medicalLevel = state.club?.medicalLevel || 1;
  const activeYouthCohort = (state.youthPipeline || []).filter((p) => !p.isLoanedOut);
  const activeYouthCount = activeYouthCohort.length;
  const youthBidsCount = activeYouthCohort.filter((p) => Boolean(p.poachInterest)).length;
  const youthRiskCount = activeYouthCohort.filter(
    (p) =>
      Boolean(p.poachInterest) ||
      (p.age || 16) >= 19 ||
      ((p.timer || 0) <= 0 && (p.seasonsReady || 0) >= 1) ||
      (p.commitment ?? 80) < 60
  ).length;
  const youthSlotLimit = getAcademySlotLimit(academyLevel);
  const isScoutDirector = state.directorArchetype === 'Scout / Youth Developer';
  const academyCost = getAcademyUpgradeCost(academyLevel, state.club?.tier || 1, country, isScoutDirector);
  const medicalCost = getMedicalUpgradeCost(medicalLevel, state.club?.tier || 1, country);
  const pinnacleCap = getPinnacleArenaCapacity(country);
  const sponsorTerms = getDynamicSponsorPitchTerms(state);

  const estRevenue = financials?.estRevenue || 0;
  const projNet = financials?.net || 0;
  const estExpenses = Math.max(0, estRevenue - projNet);

  const paintAccent = analytics.arenaColors.courtPaintColor || '#DF642A';

  const liveClubCapacity = Math.max(500, state.club?.stadium || analytics.stadiumCapacity || 4500);
  const liveClubAttendance = Math.min(
    liveClubCapacity,
    Math.max(0, analytics.featuredMatch.attendanceNumeric || financials?.expectedAtt || 0)
  );
  const liveUtilPct = Math.min(
    100,
    Math.round((liveClubAttendance / Math.max(1, liveClubCapacity)) * 100)
  );
  const u19CohortOvr = calculateCohortRating(
    state.club?.baseOvr || 75,
    academyLevel,
    state.youthPipeline || []
  );
  const hasPlayedYouthCupThisSeason = state.youthChampionshipSimulatedYear === state.year;
  const canEnterYouthCupNow = activeYouthCount >= 6 && !hasPlayedYouthCupThisSeason;
  const retreatCost = Math.round(getLeagueScaledVal(state.club?.tier || 1, 50000, country));
  const signingsCountThisSeason =
    (state.regTransfersThisSeason || 0) +
    (state.keyTransfersThisSeason || 0) +
    (state.galacticosThisSeason || 0) +
    (state.loansThisSeason || 0);
  const activeFanStrategy: 'ultras' | 'community' | 'corporate' | 'balanced' =
    state.club?.fanStrategy || state.fanStrategy || 'balanced';
  const infraUsedThisSeason =
    (state.facilitiesUpgradedThisSeason || 0) + (state.infraActionsThisSeason || 0);

  const activeSponsorBrands = useMemo(
    () => resolveActiveSponsorBrands(state),
    [state.year, state.seasonSponsorDeals, state.seasonSponsorDealsYear]
  );

  const signedSponsorCount = useMemo(() => {
    if (activeSponsorBrands.length > 0) return activeSponsorBrands.length;
    const isSameYear = state.seasonSponsorDealsYear === state.year;
    return isSameYear && (state.sponsorsPitchedThisSeason || 0) > 0 && (state.sponsorIncome || 0) > 0 ? 1 : 0;
  }, [activeSponsorBrands.length, state.seasonSponsorDealsYear, state.year, state.sponsorsPitchedThisSeason, state.sponsorIncome]);

  const boardRoadmapSummary = useMemo(() => {
    if (!state.club) {
      return {
        title: 'Club Strategic Plan',
        completedGoals: 0,
        totalGoals: 3,
        confidence: 65,
        horizonLabel: `${state.year || 2026}–${(state.year || 2026) + 3}`,
        yearProgressLabel: 'Yr 1/3',
        goals: [] as Array<{ id: string; title: string; progressLabel: string; completed: boolean }>,
      };
    }
    const roadmap = getOrGenerateRoadmap(
      state.boardRoadmap,
      { ...state.club, currentBudget: state.budget ?? 0 },
      state.year || 2024,
      state.history || []
    );
    const goals = roadmap.goals || [];
    const completedGoals = goals.filter((g) => g.completed).length;
    const totalSpan = Math.max(1, roadmap.horizonYears || (roadmap.endYear - roadmap.startYear + 1) || 3);
    const currentStep = Math.min(totalSpan, Math.max(1, (state.year || roadmap.startYear) - roadmap.startYear + 1));
    return {
      title: roadmap.titleEn || 'Club Strategic Plan',
      completedGoals,
      totalGoals: goals.length || 3,
      confidence: Math.round(roadmap.boardConfidence ?? 65),
      horizonLabel: `${roadmap.startYear}–${roadmap.endYear}`,
      yearProgressLabel: `Yr ${currentStep}/${totalSpan}`,
      goals: goals.slice(0, 3).map((g) => ({
        id: g.id,
        title: g.titleEn,
        progressLabel: g.completed
          ? 'Completed'
          : `${Math.min(g.currentValue ?? 0, g.targetValue ?? 1)} / ${g.targetValue ?? 1}`,
        completed: Boolean(g.completed),
      })),
    };
  }, [state.boardRoadmap, state.club, state.budget, state.year, state.history]);

  const activeManagerSkills = state.managerSkills || [];
  const totalManagerSkillsCount = Object.keys(MANAGER_SKILLS).length;

  const commercialOfficeModel = useMemo(
    () =>
      buildOfficeArchitectureModel({
        tier: state.club?.tier || 1,
        baseOvr: state.club?.baseOvr || 75,
        reputation: state.reputation ?? 50,
        budget: state.budget || 0,
        fanBase: state.club?.fanBase || 1500,
        country,
        isPublic: Boolean(state.club?.isPublic),
        stockPrice: state.club?.stockPrice,
        ipoPrice: state.club?.ipoPrice,
        signedSponsorCount,
        hasActiveLoan: Boolean(state.activeLoan),
        clubColor: analytics.clubColor,
        clubColor2: analytics.clubColor2,
        academyLevel,
        medicalLevel,
      }),
    [
      state.club?.tier,
      state.club?.baseOvr,
      state.club?.fanBase,
      state.club?.isPublic,
      state.club?.stockPrice,
      state.club?.ipoPrice,
      state.reputation,
      state.budget,
      state.activeLoan,
      country,
      signedSponsorCount,
      analytics.clubColor,
      analytics.clubColor2,
      academyLevel,
      medicalLevel,
    ]
  );

  const standardLoanPrincipal = useMemo(
    () => getBaseLoanPrincipal(state.club?.tier || 1, country),
    [state.club?.tier, country]
  );
  const previewLoanPrincipal = Math.max(
    10000,
    Math.round((state.budget || 0) < 0 ? Math.abs(state.budget || 0) : standardLoanPrincipal)
  );
  const previewLoan15Yr = useMemo(
    () => calculateLoanTerms(previewLoanPrincipal)[15],
    [previewLoanPrincipal]
  );
  const currencySymbol = getCurrencyForCountry(country).symbol;
  const ipoEligibility = useMemo(
    () =>
      evaluateIPOEligibility({
        club: state.club,
        budget: state.budget,
        seasonsInDebt: state.seasonsInDebt,
        bankruptcyPending: state.bankruptcyPending,
      }),
    [state.club, state.budget, state.seasonsInDebt, state.bankruptcyPending]
  );

  const arenaNamingOffers = useMemo(
    () =>
      generateArenaNamingOffers({
        clubId: state.club?.id || 'club',
        clubName: state.club?.name || analytics.clubFullName,
        country,
        tier: state.club?.tier || 1,
        capacity: liveClubCapacity,
        reputation: state.reputation || 50,
        year: state.year || 2026,
      }),
    [state.club?.id, state.club?.name, analytics.clubFullName, country, state.club?.tier, liveClubCapacity, state.reputation, state.year]
  );

  const ehfRankedNations = useMemo(
    () => getRankedEhfNations(state.ehfCoefficients, country),
    [state.ehfCoefficients, country]
  );

  const userEhfNation = useMemo(
    () =>
      ehfRankedNations.find((n) => n.country === country.toUpperCase()) ||
      ehfRankedNations[0],
    [ehfRankedNations, country]
  );

  const clubLegacyRecords = useMemo(
    () =>
      computeClubLegacyRecords({
        state,
        resolvedArenaName: analytics.arenaName,
      }),
    [state, analytics.arenaName]
  );

  const handleSignNamingOffer = (offer: ArenaNamingAuctionOffer) => {
    useGameStore.getState().signArenaNamingRightsOffer(offer);
    if (offer.ultrasMoraleDelta >= 0) {
      playCrowdClap(0.45);
    }
  };

  const handlePreserveArenaName = () => {
    useGameStore.getState().preserveHistoricArenaName();
    playCrowdClap(0.4);
  };

  return (
    <div className="w-full flex flex-col gap-3.5 sm:gap-4">
      {/* Fixed Mobile Bottom Navigation Bar (Desktop uses top Header) */}
      <nav
        aria-label="Mobile Workspace Sections"
        data-testid="mobile-bottom-nav"
        className="fixed bottom-0 inset-x-0 z-40 md:hidden bg-white border-t border-black/[0.08] shadow-[0_-6px_24px_rgba(15,23,42,0.08)] px-3 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))]"
      >
        <div className="grid grid-cols-5 items-center gap-1 max-w-[560px] mx-auto">
          {(
            [
              { id: 'overview', label: 'Overview', icon: 'fa-border-all' },
              { id: 'squad', label: 'Squad', icon: 'fa-user-group' },
              { id: 'commercial', label: 'Finance', icon: 'fa-coins' },
              { id: 'infrastructure', label: 'Venue', icon: 'fa-building-columns' },
              { id: 'board', label: 'Board', icon: 'fa-user-tie' },
            ] as { id: CourtsideNavTab; label: string; icon: string }[]
          ).map((t) => {
            const isActive = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-label={t.label}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onSelectTab(t.id)}
                className={`w-full min-h-[46px] px-1 py-1.5 rounded-[14px] flex flex-col items-center justify-center gap-1 text-[10px] tracking-[-0.01em] font-semibold leading-none whitespace-nowrap text-center transition cursor-pointer touch-manipulation ${
                  isActive
                    ? 'bg-[#18191F] text-white shadow-[0_4px_12px_rgba(20,22,29,0.24)]'
                    : 'text-[#525866] hover:text-[#14161D]'
                }`}
              >
                <i
                  aria-hidden="true"
                  className={`fas ${t.icon} text-[13px] ${
                    isActive ? 'text-white' : 'text-[#525866]'
                  }`}
                />
                <span className="truncate max-w-full">{t.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Trophy Drought Alert Banner if active */}
      {state.club?.tier === 1 && (state.trophyDrought || 0) > 4 && (
        <button
          type="button"
          onClick={onOpenBoardExpectations}
          className="w-full bg-white hover:bg-[#FFF9F6] border border-[#DF642A]/30 rounded-[20px] px-4 py-3 flex items-center justify-between gap-3 shadow-[0_6px_20px_rgba(15,23,42,0.04)] transition cursor-pointer text-left"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-[#DF642A]/12 text-[#DF642A] flex items-center justify-center text-xs shrink-0">
              <i className="fas fa-triangle-exclamation" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#14161D] truncate">
                {state.trophyDrought}-Year Championship Drought Scrutiny
              </p>
              <p className="text-[11px] text-[#6E7381] truncate">
                Board &amp; media demand silverware this campaign. Click to review mandate.
              </p>
            </div>
          </div>
          <span className="px-3 py-1 rounded-full bg-[#DF642A] text-white text-[11px] font-semibold shrink-0">
            Mandate →
          </span>
        </button>
      )}

      {/* ===================================================================== */}
      {/* TAB 1: COURTSIDE 3-COLUMN APPLE BENTO OVERVIEW (EXACT 8 BENTOS)       */}
      {/* ===================================================================== */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4 items-stretch">
          {renderMobileSubMenu(
            'Overview sections',
            [
              { id: 'match', label: 'Match' },
              { id: 'table', label: 'Stats' },
              { id: 'club', label: 'Club' },
            ],
            overviewSubTab,
            setOverviewSubTab,
            'overview'
          )}
          {/* --------------------------------------------------------------- */}
          {/* LEFT COLUMN (Desktop: 1. Season Snapshot · 2. Treasury · 3. Standings) */}
          {/* --------------------------------------------------------------- */}
          <div className="contents lg:flex lg:col-span-3 lg:order-1 lg:flex-col lg:gap-4 lg:h-full">
            {/* BENTO: Season snapshot (Mobile #3) */}
            <section
              aria-label="Season snapshot"
              data-bento="season-snapshot"
              className={`max-lg:order-3 courtside-card p-4 xl:p-[18px] flex flex-col gap-3.5 ${
                overviewSubTab !== 'match' ? 'max-md:hidden' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => onOpenTeamModal(state.club)}
                    className="shrink-0 cursor-pointer hover:opacity-80 transition"
                    title={`Inspect ${analytics.clubFullName}`}
                  >
                    <ClubLogo
                      club={state.club}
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
                    <h2 className="text-[15px] font-bold tracking-tight text-[#14161D] truncate">
                      Season snapshot
                    </h2>
                    <button
                      type="button"
                      onClick={() => onOpenTeamModal(state.club)}
                      className="text-[10px] font-medium text-[#525866] hover:text-[#14161D] hover:underline truncate block text-left cursor-pointer"
                    >
                      {analytics.clubFullName}
                    </button>
                  </div>
                </div>
                <label className="sr-only" htmlFor="season-year-select">
                  Select season year
                </label>
                <select
                  id="season-year-select"
                  value={analytics.selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  className="bg-[#F2F0EB] hover:bg-[#E8E5DE] text-[#374151] text-[11px] font-semibold rounded-full px-3 py-1 border border-black/[0.04] cursor-pointer outline-none tabular-nums shrink-0"
                >
                  {analytics.availableYears.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}–{String((yr + 1) % 100).padStart(2, '0')}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-end justify-between gap-3">
                <div className="flex flex-col">
                  <span
                    className="text-[11px] font-medium text-[#525866] mb-0.5"
                    title="Handball points percentage: (Wins + 0.5 × Draws) ÷ Played"
                  >
                    Points rate
                  </span>
                  <div className="flex items-baseline leading-none tabular-nums">
                    <span className="text-[32px] lg:text-[36px] font-extrabold tracking-tight text-[#14161D]">
                      {analytics.winRatePct}
                    </span>
                    <span className="text-[18px] font-semibold text-[#525866] ml-0.5">%</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onShowTable}
                  className="flex flex-col items-end text-right hover:opacity-75 transition cursor-pointer min-w-0"
                  title="Open League Standings"
                >
                  <span className="text-[11px] font-medium text-[#525866] mb-0.5">Record</span>
                  <span className="text-[20px] lg:text-[22px] font-bold tracking-tight text-[#14161D] leading-none tabular-nums">
                    {analytics.recordLabel}
                  </span>
                  <span className="text-[10.5px] leading-tight text-[#525866] mt-1">
                    {analytics.standingLabel}
                  </span>
                </button>
              </div>

              <div className="pt-1">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-medium text-[#525866]">Last five games</span>
                  <span className="text-[10px] font-medium text-[#525866] tabular-nums">
                    {analytics.gamesPlayed} played
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {analytics.lastFive.map((res, idx) => (
                    <span
                      key={idx}
                      className={`h-7 rounded-[9px] text-[11px] font-bold flex items-center justify-center ${
                        res === 'W'
                          ? 'bg-[#E2F5EA] text-[#15803D]'
                          : res === 'L'
                          ? 'bg-[#FCE8E8] text-[#C83232]'
                          : res === 'D'
                          ? 'bg-[#F1EFEA] text-[#525866]'
                          : 'bg-[#F6F5F1] text-[#5C6270]'
                      }`}
                    >
                      {res}
                    </span>
                  ))}
                </div>
              </div>
            </section>

            {/* BENTO: Treasury (Mobile #6) */}
            <section
              aria-label="Treasury"
              data-bento="treasury"
              className={`max-lg:order-6 courtside-card p-4 xl:p-[18px] flex flex-col gap-3 ${
                overviewSubTab !== 'club' ? 'max-md:hidden' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[15px] font-bold tracking-tight text-[#14161D]">
                  Treasury
                </h2>
                <span className="text-[11px] font-medium text-[#525866]">
                  {state.club?.isPublic
                    ? `Listed ${corpInfo.legalForm}`
                    : state.activeLoan
                    ? 'Credit active'
                    : 'Debt-free'}
                </span>
              </div>

              <div className="flex flex-col">
                <span className="text-[11px] font-medium text-[#525866]">Available balance</span>
                <span
                  className={`text-[28px] xl:text-[31px] font-extrabold tracking-tight tabular-nums leading-tight ${
                    (state.budget || 0) < 0 ? 'text-[#C83232]' : 'text-[#14161D]'
                  }`}
                >
                  {formatMoney(state.budget || 0, country)}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <div className="bg-[#F5F4F0] rounded-[13px] px-2 py-2 flex flex-col gap-0.5 min-w-0">
                  <span className="text-[10px] font-medium text-[#525866] truncate">Revenue</span>
                  <span className="text-[11px] xl:text-[11.5px] font-bold tracking-tight text-[#15803D] tabular-nums whitespace-nowrap">
                    +{formatMoney(estRevenue, country)}
                  </span>
                </div>
                <div className="bg-[#F5F4F0] rounded-[13px] px-2 py-2 flex flex-col gap-0.5 min-w-0">
                  <span className="text-[10px] font-medium text-[#525866] truncate">Expenses</span>
                  <span className="text-[11px] xl:text-[11.5px] font-bold tracking-tight text-[#C83232] tabular-nums whitespace-nowrap">
                    -{formatMoney(estExpenses, country)}
                  </span>
                </div>
                <div className="bg-[#F5F4F0] rounded-[13px] px-2 py-2 flex flex-col gap-0.5 min-w-0">
                  <span className="text-[10px] font-medium text-[#525866] truncate">Net</span>
                  <span
                    className={`text-[11px] xl:text-[11.5px] font-bold tracking-tight tabular-nums whitespace-nowrap ${
                      projNet < 0 ? 'text-[#C83232]' : 'text-[#14161D]'
                    }`}
                  >
                    {projNet >= 0 ? '+' : ''}
                    {formatMoney(projNet, country)}
                  </span>
                </div>
              </div>

              <div className="pt-1 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={onShowLedger}
                  className="min-h-[40px] sm:min-h-0 py-2 px-3 rounded-full bg-[#18191F] hover:bg-[#2A2D37] text-white text-xs sm:text-[11px] font-semibold transition cursor-pointer whitespace-nowrap"
                >
                  Ledger
                </button>
                <button
                  type="button"
                  onClick={() => onShowSponsors(0)}
                  className="min-h-[40px] sm:min-h-0 py-2 px-3 rounded-full bg-[#F2F0EB] hover:bg-[#E6E3DB] text-[#14161D] text-xs sm:text-[11px] font-semibold transition cursor-pointer whitespace-nowrap"
                >
                  Sponsors
                </button>
              </div>
            </section>

            {/* BENTO: Standings — Full League on Desktop + Color-Coded Qualification & Relegation Zones (Mobile #7) */}
            <section
              aria-label="Standings"
              data-bento="standings"
              className={`max-lg:order-7 courtside-card p-4 xl:p-[18px] flex flex-col justify-between gap-2.5 lg:flex-1 ${
                overviewSubTab !== 'table' ? 'max-md:hidden' : ''
              }`}
            >
              {(() => {
                const fullRows = analytics.fullStandings?.length
                  ? analytics.fullStandings
                  : analytics.adjacentStandings;
                const adjacentPosSet = new Set(analytics.adjacentStandings.map((r) => r.pos));
                const canToggleMobile = fullRows.length > analytics.adjacentStandings.length;
                const zoneLegend = getStandingZoneLegend(
                  analytics.leagueTier || state.club?.tier || 1,
                  analytics.leagueCountry || state.club?.country || 'GER',
                  fullRows.length || analytics.leagueSize
                );

                return (
                  <>
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <CompetitionLogo
                            kind="league"
                            country={analytics.leagueCountry || state.club?.country || 'GER'}
                            tier={analytics.leagueTier || state.club?.tier || 1}
                            className="w-7 h-7 object-contain drop-shadow-2xs shrink-0"
                            alt={analytics.leagueName}
                            title={analytics.leagueName}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <h2 className="text-[15px] font-bold tracking-tight text-[#14161D]">
                                Standings
                              </h2>
                              <span
                                data-testid="standings-matchday-badge"
                                className={`text-[10px] font-bold tabular-nums px-1.5 py-[1px] rounded-md ${
                                  isSimulatingLive
                                    ? 'bg-[#FDF1EE] text-[#B9381E]'
                                    : analytics.gamesPlayed > 0
                                    ? 'bg-[#F2F0EB] text-[#374151]'
                                    : 'bg-[#F2F0EB] text-[#686D7B]'
                                }`}
                              >
                                {analytics.gamesPlayed <= 0
                                  ? `0/${analytics.totalGames}`
                                  : analytics.gamesPlayed >= analytics.totalGames
                                  ? `Final`
                                  : `MD ${analytics.gamesPlayed}/${analytics.totalGames}`}
                              </span>
                            </div>
                            <p className="text-[10px] text-[#525866] truncate">
                              {analytics.leagueName}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={onShowTable}
                          className="min-h-[34px] sm:min-h-0 bg-[#F2F0EB] hover:bg-[#E7E4DC] text-[#374151] text-[11px] font-semibold px-3 py-1 rounded-full transition cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center"
                        >
                          Full table →
                        </button>
                      </div>

                      <div className="grid grid-cols-[26px_1fr_36px_30px] items-center gap-1.5 px-1.5 pt-0.5 text-[10px] font-semibold text-[#525866]">
                        <span className="text-center">#</span>
                        <span>Club</span>
                        <span className="text-right">GD</span>
                        <span className="text-right">PTS</span>
                      </div>

                      <div className="flex flex-col gap-0.5">
                        {fullRows.map((row) => {
                          const zoneKey =
                            row.zone ||
                            resolveStandingZone({
                              pos: row.pos,
                              leagueSize: fullRows.length || analytics.leagueSize,
                              tier: analytics.leagueTier || state.club?.tier || 1,
                              country: analytics.leagueCountry || state.club?.country || 'GER',
                              clubName: row.name,
                              statusMarker: row.statusMarker,
                            });
                          const zoneStyle = STANDING_ZONE_STYLES[zoneKey];
                          const hiddenOnCompactMobile =
                            canToggleMobile && !mobileStandingsExpanded && !adjacentPosSet.has(row.pos);

                          return (
                            <button
                              key={`${row.pos}-${row.name}`}
                              type="button"
                              onClick={() => onOpenTeamModal(row.isUser ? state.club : row)}
                              title={
                                zoneKey !== 'none'
                                  ? `${row.pos}. ${row.name} — ${zoneStyle.label}`
                                  : `Inspect ${row.name}`
                              }
                              data-standing-zone={zoneKey}
                              className={`${
                                hiddenOnCompactMobile ? 'hidden lg:grid' : 'grid'
                              } w-full grid-cols-[26px_1fr_36px_30px] items-center gap-1.5 px-1.5 py-[6.5px] sm:py-[4.5px] rounded-[10px] text-left transition cursor-pointer ${
                                row.isUser
                                  ? 'bg-[#18191F] text-white shadow-xs'
                                  : `${zoneStyle.rowTintLightClass} hover:bg-[#EFECE5] text-[#14161D]`
                              }`}
                            >
                              <span
                                className={`w-[22px] h-[20px] rounded-[6px] text-[10.5px] font-bold tabular-nums flex items-center justify-center shrink-0 ${
                                  row.isUser
                                    ? zoneKey !== 'none'
                                      ? zoneStyle.badgeDarkClass
                                      : 'text-white'
                                    : zoneStyle.badgeLightClass
                                }`}
                              >
                                {row.pos}
                              </span>
                              <div className="flex items-center gap-1.5 min-w-0">
                                <ClubLogo
                                  club={row as any}
                                  name={row.name}
                                  clubId={row.id}
                                  color={row.color}
                                  color2={row.color2}
                                  logo={row.logo}
                                  fallbackLogo={row.fallbackLogo}
                                  className="w-[18px] h-[18px] rounded-[5px] object-contain shrink-0"
                                />
                                <span
                                  className={`text-[11.5px] font-semibold truncate hover:underline ${
                                    row.isUser ? 'text-white' : 'text-[#14161D]'
                                  }`}
                                >
                                  {row.shortName}
                                </span>
                              </div>
                              <span
                                className={`text-[10.5px] text-right tabular-nums ${
                                  row.isUser ? 'text-zinc-300' : 'text-[#686D7B]'
                                }`}
                              >
                                {row.gd}
                              </span>
                              <span
                                className={`text-[11.5px] font-bold text-right tabular-nums ${
                                  row.isUser ? 'text-white' : 'text-[#14161D]'
                                }`}
                              >
                                {row.pts}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {canToggleMobile && (
                        <button
                          type="button"
                          onClick={() => setMobileStandingsExpanded((v) => !v)}
                          className="lg:hidden mt-1 w-full min-h-[38px] py-2 px-3 rounded-xl bg-[#F5F4F0] hover:bg-[#ECEAE3] text-[11.5px] font-semibold text-[#374151] transition cursor-pointer"
                        >
                          {mobileStandingsExpanded
                            ? 'Show compact view'
                            : `Show full league (${fullRows.length} clubs)`}
                        </button>
                      )}
                    </div>

                    {/* Compact Qualification & Relegation Color Key */}
                    <div
                      aria-label="Standings zone legend"
                      className="pt-2 border-t border-black/[0.05] flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] font-medium text-[#525866]"
                    >
                      {zoneLegend.map((item) => (
                        <span key={item.zone} className="inline-flex items-center gap-1 whitespace-nowrap">
                          <span
                            aria-hidden="true"
                            className={`w-2 h-2 rounded-[3px] shrink-0 ${item.swatchClass}`}
                          />
                          <span>{item.shortLabel}</span>
                        </span>
                      ))}
                    </div>
                  </>
                );
              })()}
            </section>
          </div>

          {/* --------------------------------------------------------------- */}
          {/* CENTER COLUMN (Desktop: 4. Inline Arena Sim + 5. Season & Club History) */}
          {/* --------------------------------------------------------------- */}
          <div className="contents lg:flex lg:col-span-6 lg:order-2 lg:flex-col lg:gap-4 lg:h-full">
            {/* BENTO: Interactive Center Handball Arena + Inline Simulation (Mobile #1) */}
            <div
              data-bento="arena-overlay"
              className={`max-lg:order-1 md:max-lg:col-span-2 w-full ${
                overviewSubTab !== 'match' ? 'max-md:hidden' : ''
              }`}
            >
              <CourtSimulationCard
                analytics={analytics}
                club={state.club}
                simState={state}
                tactic={state.tactic || 'Balanced 6-0'}
                isFirstHalf={isFirstHalf}
                hasSupercup={Boolean(supercupMatch && isFirstHalf && analytics.selectedYear === state.year)}
                supercupTitle={analytics.selectedYear === state.year ? supercupMatch?.title : undefined}
                supercupMatch={analytics.selectedYear === state.year ? supercupMatch : undefined}
                isRelegationFight={
                  isRelegationFight ||
                  (!isFirstHalf &&
                    analytics.selectedYear === state.year &&
                    (analytics.fullStandings?.length || 0) >= 4 &&
                    analytics.rankPos >=
                      (analytics.fullStandings?.length || 0) -
                        ((analytics.fullStandings?.length || 0) >= 18 ? 3 : 2) +
                        1)
                }
                mediaPressureScore={mediaScore}
                disabled={simulateDisabled}
                lang={lang}
                overrideCapacity={
                  analytics.selectedYear === state.year ? liveClubCapacity : undefined
                }
                overrideAttendance={
                  analytics.selectedYear === state.year ? liveClubAttendance : undefined
                }
                overrideDesignId={activeArenaDesign}
                overrideInteriorId={activeArenaInterior}
                overrideInteriorFeatures={activeInteriorFeatures}
                overrideCustomConfig={activeArenaCustom}
                sponsors={activeSponsorBrands}
                isSimulatingLive={isSimulatingLive}
                simulationPhase={simulationPhase}
                totalMatchdays={totalMatchdays}
                onSimulationComplete={onSimulationComplete}
                onLiveProgressChange={setLiveSimProgress}
                onOpenTeamModal={onOpenTeamModal}
                onSimulate={onSimulate}
                onOpenTactics={onOpenPhilosophy}
                onOpenPressRoom={onOpenPressRoom}
                onOpenArena={() => onShowArenaOverview('market')}
                onSelectMatchdayCall={(callId) => useGameStore.getState().setMatchdayCall(callId)}
                paused={pauseBackground3D}
              />
            </div>

            {/* BENTO: Season & Club History + Club Context + Trophy Collections (Mobile #8 Bottom) */}
            <div
              data-bento="season-history"
              className={`max-lg:order-8 md:max-lg:col-span-2 w-full flex flex-col lg:flex-1 ${
                overviewSubTab !== 'table' ? 'max-md:hidden' : ''
              }`}
            >
              <SeasonHistoryTable
                state={state}
                lang={lang}
                variant="courtside"
                clubContext={analytics.clubContext}
                trophyCollection={analytics.trophyCollection}
                onOpenStandings={onShowTable}
                onOpenTeamModal={onOpenTeamModal}
                onOpenClubContext={onOpenClubContext || (() => onOpenTeamModal(state.club))}
                onOpenTrophyCabinet={onOpenTrophyCabinet || (() => onOpenTeamModal(state.club))}
              />
            </div>
          </div>

          {/* --------------------------------------------------------------- */}
          {/* RIGHT COLUMN (Desktop: 6. Shot Chart · 7. Club Health · 8. Tactics) */}
          {/* --------------------------------------------------------------- */}
          <div className="contents lg:flex lg:col-span-3 lg:order-3 lg:flex-col lg:gap-4 lg:h-full">
            {/* BENTO: Shot chart · Season (Mobile #4) */}
            <section
              aria-label="Shot chart"
              data-bento="shot-chart"
              className={`max-lg:order-4 courtside-card p-4 xl:p-[18px] flex flex-col gap-2.5 ${
                overviewSubTab !== 'table' ? 'max-md:hidden' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <h2 className="text-[15px] font-bold tracking-tight text-[#14161D] whitespace-nowrap">
                  Shot chart
                </h2>
                <div className="flex items-center gap-1.5 shrink-0">
                  <label className="sr-only" htmlFor="shot-unit-filter">
                    Filter shot chart unit
                  </label>
                  <select
                    id="shot-unit-filter"
                    value={shotUnitFilter}
                    onChange={(e) => setShotUnitFilter(e.target.value)}
                    className="bg-[#F2F0EB] hover:bg-[#E7E4DC] text-[#374151] text-[11px] font-semibold rounded-full px-2 py-1 border border-black/[0.04] cursor-pointer outline-none shrink-0"
                  >
                    <option value="All players">All players</option>
                    <option value="Backcourt">Backcourt</option>
                    <option value="Wings & Pivot">Wings &amp; Pivot</option>
                    <option value="Fast Break">Fast Break</option>
                  </select>
                  <button
                    type="button"
                    onClick={onShowTransfers}
                    className="bg-[#18191F] hover:bg-[#2A2D37] text-white text-[11px] font-semibold px-2.5 py-1 rounded-full transition cursor-pointer whitespace-nowrap shrink-0"
                    title="Open Squad Reinforcement & Transfers"
                  >
                    Squad →
                  </button>
                </div>
              </div>

              {/* Authentic Handball Half-Court 6m / 9m SVG Diagram */}
              <div className="relative w-full rounded-[15px] bg-[#EFECE6] p-2">
                <svg
                  viewBox="0 0 220 116"
                  className="w-full h-auto block rounded-[10px]"
                  role="img"
                  aria-label="Handball half court shot chart"
                >
                  <rect x="0" y="0" width="220" height="116" rx="8" fill="#EAE0CE" />
                  <rect
                    x="12"
                    y="8"
                    width="196"
                    height="100"
                    fill="none"
                    stroke="#C5B59D"
                    strokeWidth="1.3"
                  />
                  <rect x="92" y="4" width="36" height="5" fill="#1E2638" rx="1" />
                  <line x1="92" y1="8" x2="128" y2="8" stroke={paintAccent} strokeWidth="2.4" />

                  <path
                    d="M 52 8 A 38 38 0 0 0 92 46 L 128 46 A 38 38 0 0 0 168 8 Z"
                    fill={paintAccent}
                    fillOpacity="0.13"
                    stroke="#B89F82"
                    strokeWidth="1.4"
                  />

                  <line x1="104" y1="56" x2="116" y2="56" stroke="#9C8870" strokeWidth="1.6" />

                  <path
                    d="M 24 8 A 66 66 0 0 0 92 74 L 128 74 A 66 66 0 0 0 196 8"
                    fill="none"
                    stroke="#B89F82"
                    strokeWidth="1.3"
                    strokeDasharray="4 4"
                  />

                  {filteredMarkers.map((m) => {
                    const cx = 14 + (m.x / 100) * 192;
                    const cy = 12 + (m.y / 100) * 92;
                    if (m.made) {
                      return (
                        <circle
                          key={m.id}
                          cx={cx}
                          cy={cy}
                          r="3.6"
                          fill={paintAccent}
                          opacity="0.92"
                        />
                      );
                    }
                    return (
                      <g
                        key={m.id}
                        transform={`translate(${cx}, ${cy})`}
                        stroke="#1E2638"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                      >
                        <line x1="-2.6" y1="-2.6" x2="2.6" y2="2.6" />
                        <line x1="2.6" y1="-2.6" x2="-2.6" y2="2.6" />
                      </g>
                    );
                  })}
                </svg>

                {analytics.shotChart.isPreSeason && (
                  <div className="absolute inset-2 rounded-[10px] bg-[#EAE0CE]/70 flex items-center justify-center pointer-events-none px-3 text-center">
                    <span className="text-[11px] font-semibold text-[#525866]">
                      0 shots logged · Awaiting season kickoff
                    </span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <div className="bg-[#F5F4F0] rounded-[12px] py-1.5 px-2 flex flex-col items-center text-center">
                  <span className="text-[10px] font-medium text-[#525866]">6m Crease</span>
                  <span className="text-[15px] font-bold text-[#14161D] tabular-nums leading-tight">
                    {analytics.shotChart.isPreSeason ? '0%' : `${analytics.shotChart.creasePct}%`}
                  </span>
                </div>
                <div className="bg-[#F5F4F0] rounded-[12px] py-1.5 px-2 flex flex-col items-center text-center">
                  <span className="text-[10px] font-medium text-[#525866]">9m Range</span>
                  <span className="text-[15px] font-bold text-[#14161D] tabular-nums leading-tight">
                    {analytics.shotChart.isPreSeason ? '0%' : `${analytics.shotChart.backcourtPct}%`}
                  </span>
                </div>
                <div className="bg-[#F5F4F0] rounded-[12px] py-1.5 px-2 flex flex-col items-center text-center">
                  <span className="text-[10px] font-medium text-[#525866]">Wings</span>
                  <span className="text-[15px] font-bold text-[#14161D] tabular-nums leading-tight">
                    {analytics.shotChart.isPreSeason ? '0%' : `${analytics.shotChart.wingPct}%`}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px] text-[#686D7B]">
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: paintAccent }}
                    />
                    <span>Made</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="font-bold text-[#1E2638] leading-none">×</span>
                    <span>Missed</span>
                  </span>
                </div>
                <span className="text-[10px] font-medium text-[#525866] tabular-nums">
                  {analytics.shotChart.shotsLogged} shots
                </span>
              </div>
            </section>

            {/* BENTO: Club Health (Mobile #2) */}
            <section
              aria-label="Club Health"
              data-bento="club-health"
              className={`max-lg:order-2 courtside-card p-4 xl:p-[18px] flex flex-col gap-3 ${
                overviewSubTab !== 'match' ? 'max-md:hidden' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => (onOpenClubContext ? onOpenClubContext() : onOpenTeamModal(state.club))}
                  className="flex items-center gap-2 min-w-0 text-left cursor-pointer hover:opacity-80 transition"
                  title={`Inspect ${analytics.clubFullName}`}
                >
                  <ClubLogo
                    club={state.club}
                    name={analytics.clubFullName}
                    clubId={analytics.clubId}
                    color={analytics.clubColor}
                    color2={analytics.clubColor2}
                    logo={analytics.clubLogo}
                    fallbackLogo={analytics.clubFallbackLogo}
                    className="w-6 h-6 rounded-md object-contain shrink-0"
                  />
                  <h2 className="text-[15px] font-bold tracking-tight text-[#14161D] truncate">
                    Club Health
                  </h2>
                </button>
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#525866] tabular-nums shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenTrophyCabinet ? onOpenTrophyCabinet() : onOpenTeamModal(state.club)
                    }
                    className="hover:text-[#14161D] hover:underline transition cursor-pointer"
                    title="Open Club Trophy Cabinet"
                  >
                    {analytics.trophyCollection.clubTotal}{' '}
                    {analytics.trophyCollection.clubTotal === 1 ? 'trophy' : 'trophies'}
                  </button>
                  <span aria-hidden="true">·</span>
                  <span>{formatNum(analytics.executiveRatings.fanBase)} fans</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {/* 1. OVR Tile */}
                <button
                  type="button"
                  onClick={onShowOvr}
                  className="bg-[#F5F4F0] hover:bg-[#ECEAE2] rounded-[13px] p-2.5 flex flex-col items-start text-left transition cursor-pointer"
                  title="Inspect Squad OVR History & Cap"
                >
                  <span className="text-[10px] font-semibold text-[#525866]">OVR</span>
                  <div className="flex items-baseline gap-1 mt-0.5 tabular-nums">
                    <span className="text-[19px] xl:text-[21px] font-extrabold text-[#14161D] leading-none">
                      {analytics.executiveRatings.ovr}
                    </span>
                    {analytics.executiveRatings.seasonOvrDelta !== 0 && (
                      <span
                        className={`text-[10px] font-bold ${
                          analytics.executiveRatings.seasonOvrDelta > 0
                            ? 'text-[#15803D]'
                            : 'text-[#C83232]'
                        }`}
                      >
                        {analytics.executiveRatings.seasonOvrDelta > 0
                          ? `+${analytics.executiveRatings.seasonOvrDelta}`
                          : analytics.executiveRatings.seasonOvrDelta}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-[#525866] mt-0.5 tabular-nums">
                    Cap {analytics.executiveRatings.maxOvrCap}
                  </span>
                </button>

                {/* 2. Impact Tile */}
                <button
                  type="button"
                  onClick={onShowImpact}
                  className="bg-[#F5F4F0] hover:bg-[#ECEAE2] rounded-[13px] p-2.5 flex flex-col items-start text-left transition cursor-pointer"
                  title="Inspect Club Impact & Board Confidence"
                >
                  <span className="text-[10px] font-semibold text-[#525866]">Impact</span>
                  <span className="text-[19px] xl:text-[21px] font-extrabold text-[#14161D] leading-none mt-0.5 tabular-nums">
                    {analytics.executiveRatings.impactScore}
                  </span>
                  <span className="text-[10.5px] sm:text-[10px] text-[#525866] mt-0.5 tabular-nums">
                    {analytics.executiveRatings.immunityShields}{' '}
                    {analytics.executiveRatings.immunityShields === 1 ? 'Shield' : 'Shields'}
                  </span>
                </button>

                {/* 3. Reputation Tile */}
                <button
                  type="button"
                  onClick={onOpenProfile}
                  className="bg-[#F5F4F0] hover:bg-[#ECEAE2] rounded-[13px] p-2.5 flex flex-col items-start text-left transition cursor-pointer"
                  title="Inspect Manager & Club Reputation"
                >
                  <span className="text-[10px] font-semibold text-[#525866]">Reputation</span>
                  <span className="text-[19px] xl:text-[21px] font-extrabold text-[#14161D] leading-none mt-0.5 tabular-nums">
                    {analytics.executiveRatings.reputation}
                  </span>
                  <span className="text-[10px] text-[#525866] mt-0.5 tabular-nums truncate max-w-full">
                    Prestige / 100
                  </span>
                </button>

                {/* 4. Media Heat Tile */}
                <button
                  type="button"
                  onClick={onOpenPressRoom}
                  className="bg-[#F5F4F0] hover:bg-[#ECEAE2] rounded-[13px] p-2.5 flex flex-col items-start text-left transition cursor-pointer"
                  title="Open Media Pressure & Press Conference"
                >
                  <span className="text-[10px] font-semibold text-[#525866]">
                    {mediaScore >= 40 ? 'Press Conference' : 'Media Heat'}
                  </span>
                  <span
                    className={`text-[19px] xl:text-[21px] font-extrabold leading-none mt-0.5 tabular-nums ${
                      mediaScore >= 68
                        ? 'text-[#C83232]'
                        : mediaScore >= 40
                        ? 'text-[#B45309]'
                        : 'text-[#14161D]'
                    }`}
                  >
                    {mediaScore}
                  </span>
                  <span className="text-[10px] text-[#525866] mt-0.5 truncate max-w-full">
                    {mediaScore >= 40 ? `${mediaStatusLabel} · Mics Live` : `${mediaStatusLabel} · /100`}
                  </span>
                </button>
              </div>

              {/* Clean Progress Bar for Board Confidence (synced with Board Roadmap) */}
              <div className="flex flex-col gap-1 pt-0.5">
                <div className="flex items-center justify-between text-[11px] tabular-nums">
                  <span className="text-[#686D7B] font-medium">Board confidence</span>
                  <span className="font-bold text-[#14161D]">
                    {boardRoadmapSummary.confidence}/100
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-[#ECEAE4] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.min(100, boardRoadmapSummary.confidence)}%`,
                      backgroundColor: paintAccent,
                    }}
                  />
                </div>
              </div>
            </section>

            {/* BENTO: Tactics & Squad (Mobile #5) */}
            <section
              aria-label="Tactics & Squad"
              data-bento="coach-tactics"
              className={`max-lg:order-5 courtside-card p-4 xl:p-[18px] flex flex-col justify-between gap-3 lg:flex-1 ${
                overviewSubTab !== 'club' ? 'max-md:hidden' : ''
              }`}
            >
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[15px] font-bold tracking-tight text-[#14161D]">
                    Tactics &amp; Squad
                  </h2>
                  <button
                    type="button"
                    onClick={onOpenSkills}
                    className="text-[11px] font-bold text-[#14161D] hover:opacity-75 transition cursor-pointer tabular-nums"
                    title="Open Manager Skill Tree"
                  >
                    {analytics.coachSummary.skillPoints} MP →
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onOpenProfile}
                  className="flex items-center justify-between gap-2.5 p-2.5 rounded-[14px] bg-[#F5F4F0] hover:bg-[#ECEAE2] transition cursor-pointer text-left"
                  title="Open Head Coach & GM Profile"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-9 h-9 rounded-full text-white font-bold text-xs flex items-center justify-center shrink-0"
                      style={{ backgroundColor: paintAccent }}
                    >
                      {analytics.coachSummary.gmInitials}
                    </div>
                    <div className="flex flex-col min-w-0 leading-tight">
                      <span className="text-[13px] font-bold text-[#14161D] truncate">
                        {analytics.coachSummary.gmName}
                      </span>
                      <span className="text-[11px] text-[#686D7B] truncate">
                        {analytics.coachSummary.gmArchetype} · Yr {analytics.coachSummary.tenureYears}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-col items-end shrink-0 tabular-nums leading-tight">
                    <span className="text-[13px] font-bold text-[#14161D]">
                      {analytics.coachSummary.careerWinRate}%
                    </span>
                    <span className="text-[10px] text-[#525866]" title="Career wins ÷ matches played">Win %</span>
                  </div>
                </button>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={onShowTransfers}
                    className="bg-[#F5F4F0] hover:bg-[#E7E4DC] rounded-[12px] p-2.5 flex flex-col items-start text-left min-w-0 transition cursor-pointer"
                    title="Manage Senior Squad & Transfers"
                  >
                    <span className="text-[10px] font-medium text-[#525866]">Squad Size</span>
                    <span className="text-[13px] font-extrabold text-[#14161D] tabular-nums truncate mt-0.5">
                      {state.club?.squadSize || 18} / 22
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={onShowYouth}
                    className={`rounded-[12px] p-2.5 flex flex-col items-start text-left min-w-0 transition cursor-pointer ${
                      youthBidsCount > 0
                        ? 'bg-[#FDF1EE] hover:bg-[#F9E3DD] ring-1 ring-[#D94E32]/25'
                        : youthRiskCount > 0
                        ? 'bg-[#FBF6EA] hover:bg-[#F5EBD4] ring-1 ring-[#C68A1E]/25'
                        : 'bg-[#F5F4F0] hover:bg-[#E7E4DC]'
                    }`}
                    title={
                      youthBidsCount > 0
                        ? `${youthBidsCount} rival buyout bid(s) waiting in Youth Academy`
                        : youthRiskCount > 0
                        ? `${youthRiskCount} youth prospect(s) at flight risk or final U19 year`
                        : 'Open Youth Academy & U19 Pipeline'
                    }
                  >
                    <div className="flex items-center justify-between w-full gap-1">
                      <span className="text-[10px] font-medium text-[#525866] truncate">Youth Team Size</span>
                      {youthBidsCount > 0 ? (
                        <span className="text-[9px] font-bold text-[#B9381E] shrink-0 tabular-nums">
                          {youthBidsCount} {youthBidsCount === 1 ? 'bid' : 'bids'}
                        </span>
                      ) : youthRiskCount > 0 ? (
                        <span className="text-[9px] font-bold text-[#9A6510] shrink-0 tabular-nums">
                          {youthRiskCount} risk
                        </span>
                      ) : null}
                    </div>
                    <span className="text-[13px] font-extrabold text-[#14161D] tabular-nums truncate mt-0.5">
                      {activeYouthCount} / {youthSlotLimit}
                    </span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <div className="bg-[#F5F4F0] rounded-[12px] p-2.5 flex flex-col min-w-0">
                    <span className="text-[10px] font-medium text-[#525866]">Active tactic</span>
                    <span className="text-[12px] font-bold text-[#14161D] truncate mt-0.5">
                      {analytics.coachSummary.tactic}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenPhilosophy}
                    className="bg-[#F5F4F0] hover:bg-[#E7E4DC] rounded-[12px] p-2.5 flex flex-col items-start text-left min-w-0 transition cursor-pointer"
                    title="Change Active Tactical System"
                  >
                    <span className="text-[10px] font-medium text-[#525866]">System</span>
                    <span className="text-[12px] font-bold text-[#14161D] truncate mt-0.5">
                      Change tactic →
                    </span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={onOpenCoachOverview}
                  className="py-2 px-3 rounded-full bg-[#F2F0EB] hover:bg-[#E6E3DB] text-[#14161D] text-[11px] font-semibold transition cursor-pointer whitespace-nowrap"
                >
                  Coach Overview
                </button>
                <button
                  type="button"
                  onClick={onOpenRebuild}
                  className="py-2 px-3 rounded-full bg-[#18191F] hover:bg-[#2A2D37] text-white text-[11px] font-semibold transition cursor-pointer whitespace-nowrap"
                >
                  Rebuild
                </button>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: COMMERCIAL (3D CLUB OFFICE EXTERIOR + 5 BENTO BOXES)           */}
      {/* ===================================================================== */}
      {activeTab === 'commercial' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4 items-stretch">
          {renderMobileSubMenu(
            'Finance sections',
            [
              { id: 'deals', label: 'Sponsors & PR' },
              { id: 'treasury', label: 'Treasury & Loans' },
            ],
            financeSubTab,
            setFinanceSubTab,
            'finance'
          )}
          {/* LEFT COLUMN ON DESKTOP: 1. Treasury + 4. Loans */}
          <div className="contents lg:col-span-3 lg:flex lg:flex-col lg:gap-4 lg:h-full">
            {/* BOX 1: TREASURY */}
            <section
              aria-label="Treasury"
              className={`max-lg:order-2 courtside-card p-5 flex flex-col gap-3.5 ${
                financeSubTab !== 'treasury' ? 'max-md:hidden' : ''
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-[15px] font-bold text-[#14161D] tracking-tight">Treasury</h3>
                <span className="text-[11px] font-medium text-[#6E7381]">
                  {(state.budget || 0) < 0 ? 'Overdraft' : 'Solvent'}
                </span>
              </div>

              <div className="flex flex-col">
                <span className="text-[11px] font-medium text-[#525866]">Available balance</span>
                <span
                  className={`text-[28px] xl:text-[30px] font-extrabold tracking-tight tabular-nums leading-tight mt-0.5 ${
                    (state.budget || 0) < 0 ? 'text-[#C83232]' : 'text-[#14161D]'
                  }`}
                >
                  {formatMoney(state.budget || 0, country)}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <div className="bg-[#F6F5F1] rounded-2xl px-2 py-2 min-w-0">
                  <span className="text-[10px] font-medium text-[#525866] block truncate">
                    Revenue
                  </span>
                  <span className="text-[11px] font-bold tracking-tight text-[#15803D] tabular-nums block whitespace-nowrap mt-0.5">
                    +{formatMoney(estRevenue, country)}
                  </span>
                </div>
                <div className="bg-[#F6F5F1] rounded-2xl px-2 py-2 min-w-0">
                  <span className="text-[10px] font-medium text-[#525866] block truncate">
                    Expenses
                  </span>
                  <span className="text-[11px] font-bold tracking-tight text-[#C83232] tabular-nums block whitespace-nowrap mt-0.5">
                    -{formatMoney(estExpenses, country)}
                  </span>
                </div>
                <div className="bg-[#F6F5F1] rounded-2xl px-2 py-2 min-w-0">
                  <span className="text-[10px] font-medium text-[#525866] block truncate">
                    Proj. net
                  </span>
                  <span
                    className={`text-[11px] font-bold tracking-tight tabular-nums block whitespace-nowrap mt-0.5 ${
                      projNet < 0 ? 'text-[#C83232]' : 'text-[#14161D]'
                    }`}
                  >
                    {projNet >= 0 ? '+' : ''}
                    {formatMoney(projNet, country)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={onShowLedger}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-full bg-[#18191F] hover:bg-[#2A2D37] text-white text-xs font-semibold flex items-center justify-between gap-2 shadow-[0_6px_16px_rgba(20,22,29,0.18)] transition cursor-pointer touch-manipulation whitespace-nowrap"
              >
                <span>Inspect Financial Ledger</span>
                <span aria-hidden="true">→</span>
              </button>
            </section>

            {/* BOX 4: LOANS */}
            <section
              aria-label="Loans"
              className={`max-lg:order-5 courtside-card p-5 flex flex-col justify-between gap-3.5 lg:flex-1 ${
                financeSubTab !== 'treasury' ? 'max-md:hidden' : ''
              }`}
            >
              <div className="flex flex-col gap-3.5">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-[15px] font-bold text-[#14161D] tracking-tight">Loans</h3>
                  <span className="text-[11px] font-medium text-[#6E7381] tabular-nums">
                    {state.activeLoan
                      ? `${state.activeLoan.yearsRemaining} yrs left`
                      : '10 · 15 · 25 yr'}
                  </span>
                </div>

                {state.activeLoan ? (
                  <>
                    <div className="flex flex-col">
                      <span className="text-[11px] font-medium text-[#525866]">
                        Remaining debt balance
                      </span>
                      <span className="text-[24px] xl:text-[26px] font-extrabold text-[#14161D] tracking-tight tabular-nums leading-tight mt-0.5">
                        {formatMoney(state.activeLoan.remainingBalance, country)}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="bg-[#F6F5F1] rounded-2xl px-3 py-2.5">
                        <span className="text-[10px] font-medium text-[#525866] block">
                          Annual service
                        </span>
                        <span className="text-[12px] font-bold text-[#C83232] tabular-nums block mt-0.5">
                          -{formatMoney(state.activeLoan.annualPayment, country)}/yr
                        </span>
                      </div>
                      <div className="bg-[#F6F5F1] rounded-2xl px-3 py-2.5">
                        <span className="text-[10px] font-medium text-[#525866] block">
                          Interest rate
                        </span>
                        <span className="text-[12px] font-bold text-[#14161D] tabular-nums block mt-0.5">
                          {Math.round(state.activeLoan.interestRate * 1000) / 10}% p.a.
                        </span>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex flex-col">
                      <span className="text-[11px] font-medium text-[#525866]">
                        {(state.budget || 0) < 0 ? 'Debt consolidation line' : 'Available credit line'}
                      </span>
                      <span className="text-[24px] xl:text-[26px] font-extrabold text-[#14161D] tracking-tight tabular-nums leading-tight mt-0.5">
                        +{formatMoney(previewLoanPrincipal, country)}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="bg-[#F6F5F1] rounded-2xl px-3 py-2.5">
                        <span className="text-[10px] font-medium text-[#525866] block">
                          15-yr est. service
                        </span>
                        <span className="text-[12px] font-bold text-[#14161D] tabular-nums block mt-0.5">
                          {formatMoney(previewLoan15Yr.annualPayment, country)}/yr
                        </span>
                      </div>
                      <div className="bg-[#F6F5F1] rounded-2xl px-3 py-2.5">
                        <span className="text-[10px] font-medium text-[#525866] block">
                          Facility status
                        </span>
                        <span className="text-[12px] font-bold text-[#15803D] block mt-0.5">
                          Debt-free
                        </span>
                      </div>
                    </div>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={onShowLoan}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-full bg-[#18191F] hover:bg-[#2A2D37] text-white text-xs font-semibold flex items-center justify-between gap-2 shadow-[0_6px_16px_rgba(20,22,29,0.18)] transition cursor-pointer touch-manipulation whitespace-nowrap"
              >
                <span>{state.activeLoan ? 'Manage Loan & Payoff' : 'Open Credit Facility'}</span>
                <span aria-hidden="true">→</span>
              </button>
            </section>
          </div>

          {/* CENTER COLUMN ON DESKTOP: 3D Club Office Exterior + 2. Sponsorship Deals */}
          <div className="contents lg:col-span-6 lg:flex lg:flex-col lg:gap-4 lg:h-full">
            {/* 3D CLUB OFFICE EXTERIOR */}
            <div
              className={`max-lg:order-1 md:max-lg:col-span-2 w-full ${
                financeSubTab !== 'deals' ? 'max-md:hidden' : ''
              }`}
            >
              <ClubOfficeExteriorCard
                club={state.club}
                clubFullName={analytics.clubFullName}
                clubShortName={analytics.clubShortName}
                clubId={analytics.clubId}
                clubColor={analytics.clubColor}
                clubColor2={analytics.clubColor2}
                clubLogo={analytics.clubLogo}
                clubFallbackLogo={analytics.clubFallbackLogo}
                country={country}
                reputation={state.reputation ?? 50}
                budget={state.budget || 0}
                estRevenue={estRevenue}
                projNet={projNet}
                fanBase={state.club?.fanBase || 1500}
                signedSponsorCount={signedSponsorCount}
                hasActiveLoan={Boolean(state.activeLoan)}
                academyLevel={academyLevel}
                medicalLevel={medicalLevel}
                onOpenLedger={onShowLedger}
                onOpenSponsors={() => onShowSponsors(0)}
                onOpenIPO={onShowIPO}
                onOpenClubProfile={onOpenClubProfile}
              />
            </div>

            {/* BOX 2: SPONSORSHIP DEALS */}
            <section
              aria-label="Sponsorship Deals"
              className={`max-lg:order-3 md:max-lg:col-span-2 courtside-card p-5 flex flex-col justify-between gap-3.5 lg:flex-1 ${
                financeSubTab !== 'deals' ? 'max-md:hidden' : ''
              }`}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h3 className="text-[15px] font-bold text-[#14161D] tracking-tight">
                    Sponsorship Deals
                  </h3>
                  <p className="text-[11px] font-medium text-[#6E7381] mt-0.5">
                    <span>
                      {signedSponsorCount > 0
                        ? `${signedSponsorCount} active partner${signedSponsorCount > 1 ? 's' : ''}`
                        : 'Commercial desk open'}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span className="tabular-nums">
                      Season income +{formatMoney(state.sponsorIncome || 0, country)}
                    </span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onShowSponsors(0)}
                  className="min-h-[42px] py-2 px-4 rounded-full bg-[#18191F] hover:bg-[#2A2D37] text-white text-xs font-semibold inline-flex items-center gap-2 shadow-[0_6px_16px_rgba(20,22,29,0.18)] transition cursor-pointer whitespace-nowrap touch-manipulation"
                >
                  <span>Negotiate Sponsors</span>
                  <span aria-hidden="true">→</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
                <button
                  type="button"
                  onClick={() => onShowSponsors(0)}
                  className="bg-[#F6F5F1] hover:bg-[#ECEAE3] rounded-2xl p-3 text-left transition cursor-pointer"
                >
                  <span className="text-[10px] font-medium text-[#525866] block">
                    Standard Partner
                  </span>
                  <span className="text-sm font-extrabold text-[#14161D] tabular-nums block mt-0.5">
                    +{formatMoney(sponsorTerms.standardPayout, country)}
                  </span>
                  <span className="text-[11px] text-[#6E7381] block truncate mt-0.5">
                    Guaranteed upfront
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onShowSponsors(1)}
                  className="bg-[#F6F5F1] hover:bg-[#ECEAE3] rounded-2xl p-3 text-left transition cursor-pointer"
                >
                  <span className="text-[10px] font-medium text-[#525866] block">
                    Corporate Megadeal
                  </span>
                  <span className="text-sm font-extrabold text-[#15803D] tabular-nums block mt-0.5">
                    +{formatMoney(sponsorTerms.megaPayout, country)}
                  </span>
                  <span className="text-[11px] text-[#6E7381] tabular-nums block truncate mt-0.5">
                    {sponsorTerms.megaSuccessPct}% pitch approval
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onShowSponsors(2)}
                  className="bg-[#F6F5F1] hover:bg-[#ECEAE3] rounded-2xl p-3 text-left transition cursor-pointer"
                >
                  <span className="text-[10px] font-medium text-[#525866] block">
                    Performance Bonus
                  </span>
                  <span className="text-sm font-extrabold text-[#14161D] tabular-nums block mt-0.5">
                    +{formatMoney(sponsorTerms.performanceBonus, country)}
                  </span>
                  <span className="text-[11px] text-[#6E7381] tabular-nums block truncate mt-0.5">
                    Top-{sponsorTerms.performanceTargetPos} target
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="finance-arena-naming-link"
                  onClick={() => {
                    onSelectTab('infrastructure');
                    window.setTimeout(() => {
                      document
                        .querySelector('[data-testid="arena-naming-auction"]')
                        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }, 80);
                  }}
                  className="bg-[#F6F5F1] hover:bg-[#ECEAE3] rounded-2xl p-3 text-left transition cursor-pointer"
                >
                  <span className="text-[10px] font-medium text-[#525866] block">
                    Arena Naming
                  </span>
                  <span className="text-sm font-extrabold text-[#15803D] tabular-nums block mt-0.5 whitespace-nowrap">
                    {state.namingRightsDeal && state.namingRightsDeal.yearsRemaining > 0
                      ? `+${formatMoney(state.namingRightsDeal.annualPayout, country)}/yr`
                      : `+${formatMoney(
                          arenaNamingOffers[arenaNamingOffers.length - 1]?.annualPayout ||
                            sponsorTerms.namingBaseAnnual ||
                            250000,
                          country
                        )}/yr`}
                  </span>
                  <span className="text-[11px] text-[#6E7381] block truncate mt-0.5">
                    {state.namingRightsDeal && state.namingRightsDeal.yearsRemaining > 0
                      ? `${state.namingRightsDeal.arenaName} · ${state.namingRightsDeal.yearsRemaining}y`
                      : 'Venue bids →'}
                  </span>
                </button>
              </div>

              {/* Direct Kit Maker & Apparel Contract Link inside Finances */}
              <button
                type="button"
                onClick={() => onOpenKitStudio?.('makers')}
                data-testid="finance-kit-maker-link"
                className="w-full rounded-2xl bg-[#F6F5F1] hover:bg-[#ECEAE3] border border-black/[0.06] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition cursor-pointer touch-manipulation"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-xs"
                    style={{ backgroundColor: activeKitMaker.maker.accentHex }}
                  >
                    <KitMakerEmblem
                      markStyle={activeKitMaker.maker.markStyle}
                      color="#FFFFFF"
                      className="w-4 h-4"
                    />
                  </span>
                  <div className="min-w-0 leading-tight">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#525866] block">
                      Kit Maker Contract
                    </span>
                    <span className="text-[13px] font-extrabold text-[#14161D] truncate block mt-0.5">
                      {activeKitMaker.displayName}
                      {state.kitMakerDeal && state.kitMakerDeal.yearsRemaining > 0 ? (
                        <span className="text-[11px] font-semibold text-[#15803D] ml-1.5 tabular-nums">
                          {' · '}+{formatMoney(state.kitMakerDeal.annualPayout, country)}/yr · {state.kitMakerDeal.yearsRemaining}y
                        </span>
                      ) : (
                        <span className="text-[11px] font-medium text-[#6E7381] ml-1.5">
                          {' · '}Negotiate apparel deal
                        </span>
                      )}
                    </span>
                  </div>
                </div>
                <span className="text-[11px] font-semibold text-[#14161D] whitespace-nowrap shrink-0 inline-flex items-center gap-1">
                  <span>Kit Makers</span>
                  <span aria-hidden="true">→</span>
                </span>
              </button>
            </section>
          </div>

          {/* RIGHT COLUMN ON DESKTOP: 3. Marketing & PR + 5. Go Public / IPO */}
          <div className="contents lg:col-span-3 lg:flex lg:flex-col lg:gap-4 lg:h-full">
            {/* BOX 3: MARKETING & PR */}
            <section
              aria-label="Marketing & PR"
              className={`max-lg:order-4 courtside-card p-5 flex flex-col gap-3.5 ${
                financeSubTab !== 'deals' ? 'max-md:hidden' : ''
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-[15px] font-bold text-[#14161D] tracking-tight">
                  Marketing &amp; PR
                </h3>
                <span className="text-[11px] font-medium text-[#6E7381]">
                  {mediaStatusLabel} press
                </span>
              </div>

              <div className="flex flex-col">
                <span className="text-[11px] font-medium text-[#525866]">Active supporter base</span>
                <span className="text-[28px] xl:text-[30px] font-extrabold text-[#14161D] tracking-tight tabular-nums leading-tight mt-0.5">
                  {formatNum(state.club?.fanBase || 1500)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="bg-[#F6F5F1] rounded-2xl px-3 py-2.5">
                  <span className="text-[10px] font-medium text-[#525866] block">
                    Brand stature
                  </span>
                  <span className="text-[12px] font-bold text-[#14161D] tabular-nums block mt-0.5">
                    {Math.round(state.reputation ?? 50)} / 100
                  </span>
                </div>
                <div className="bg-[#F6F5F1] rounded-2xl px-3 py-2.5">
                  <span className="text-[10px] font-medium text-[#525866] block">
                    Media heat
                  </span>
                  <span className="text-[12px] font-bold text-[#14161D] tabular-nums block mt-0.5">
                    {mediaScore} / 100
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onShowMarketing}
                  className="flex-1 min-h-[44px] py-2.5 px-4 rounded-full bg-[#18191F] hover:bg-[#2A2D37] text-white text-xs font-semibold flex items-center justify-between gap-2 shadow-[0_6px_16px_rgba(20,22,29,0.18)] transition cursor-pointer whitespace-nowrap touch-manipulation"
                >
                  <span>Campaigns &amp; PR</span>
                  <span aria-hidden="true">→</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenPressRoom}
                  className="min-h-[44px] py-2.5 px-3.5 rounded-full bg-[#F3F1EC] hover:bg-[#E7E4DC] text-[#14161D] text-xs font-semibold transition cursor-pointer whitespace-nowrap touch-manipulation"
                >
                  Press
                </button>
              </div>
            </section>

            {/* BOX 5: GO PUBLIC / IPO */}
            <section
              aria-label="Go Public / IPO"
              className={`max-lg:order-6 courtside-card p-5 flex flex-col justify-between gap-3.5 lg:flex-1 ${
                financeSubTab !== 'treasury' ? 'max-md:hidden' : ''
              }`}
            >
              <div className="flex flex-col gap-3.5">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-[15px] font-bold text-[#14161D] tracking-tight">
                    Go Public / IPO
                  </h3>
                  <span
                    className={`text-[11px] font-semibold ${
                      state.club?.isPublic
                        ? 'text-[#15803D]'
                        : ipoEligibility.eligible
                        ? 'text-[#15803D]'
                        : 'text-[#B45309]'
                    }`}
                  >
                    {state.club?.isPublic
                      ? `Listed ${corpInfo.legalForm}`
                      : ipoEligibility.eligible
                      ? 'IPO Eligible'
                      : ipoEligibility.primaryBlocker || 'IPO Locked'}
                  </span>
                </div>

                <div className="flex flex-col">
                  <span className="text-[11px] font-medium text-[#525866]">
                    Estimated equity valuation
                  </span>
                  <span className="text-[24px] xl:text-[26px] font-extrabold text-[#14161D] tracking-tight tabular-nums leading-tight mt-0.5">
                    {formatMoney(commercialOfficeModel.trueValuation, country)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-[#F6F5F1] rounded-2xl px-3 py-2.5">
                    <span className="text-[10px] font-medium text-[#525866] block">
                      {state.club?.isPublic ? 'Live share price' : 'Indicative IPO'}
                    </span>
                    <span className="text-[12px] font-bold text-[#14161D] tabular-nums block mt-0.5">
                      {formatSharePrice(commercialOfficeModel.effectiveStockPrice, country)}
                    </span>
                  </div>
                  <div className="bg-[#F6F5F1] rounded-2xl px-3 py-2.5">
                    <span className="text-[10px] font-medium text-[#525866] block">
                      {state.club?.isPublic ? 'Since IPO' : 'Listing status'}
                    </span>
                    <span
                      className={`text-[12px] font-bold tabular-nums block mt-0.5 truncate ${
                        state.club?.isPublic
                          ? commercialOfficeModel.stockDeltaPct >= 0
                            ? 'text-[#15803D]'
                            : 'text-[#C83232]'
                          : ipoEligibility.eligible
                          ? 'text-[#15803D]'
                          : 'text-[#525866]'
                      }`}
                    >
                      {state.club?.isPublic
                        ? `${commercialOfficeModel.stockDeltaPct >= 0 ? '+' : ''}${commercialOfficeModel.stockDeltaPct}%`
                        : ipoEligibility.eligible
                        ? '4/4 Ready'
                        : `${ipoEligibility.checks.filter((c) => c.passed).length}/4 Ready`}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onShowIPO}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-full bg-[#18191F] hover:bg-[#2A2D37] text-white text-xs font-semibold flex items-center justify-between gap-2 shadow-[0_6px_16px_rgba(20,22,29,0.18)] transition cursor-pointer touch-manipulation whitespace-nowrap"
              >
                <span>
                  {state.club?.isPublic
                    ? 'Open Stock Exchange'
                    : ipoEligibility.eligible
                    ? 'Go Public / Launch IPO'
                    : 'View IPO Requirements'}
                </span>
                <span aria-hidden="true">→</span>
              </button>
            </section>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: SQUAD (3D TRAINING GYM WARMUP + 5 BENTO BOXES)                 */}
      {/* ===================================================================== */}
      {activeTab === 'squad' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4 items-stretch">
          {renderMobileSubMenu(
            'Squad sections',
            [
              { id: 'team', label: 'First Team' },
              { id: 'youth', label: 'Academy' },
              { id: 'culture', label: 'Culture' },
            ],
            squadSubTab,
            setSquadSubTab,
            'squad'
          )}
          {/* LEFT COLUMN ON DESKTOP: 1. Squad Overview + 4. Youth Tournament */}
          <div className="contents lg:col-span-3 lg:flex lg:flex-col lg:gap-4 lg:h-full">
            {/* BOX 1: SQUAD OVERVIEW */}
            <section
              aria-label="Squad Overview"
              className={`max-lg:order-2 courtside-card p-5 flex flex-col gap-3.5 ${
                squadSubTab !== 'team' ? 'max-md:hidden' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <ClubLogo
                    club={state.club}
                    name={analytics.clubFullName}
                    clubId={analytics.clubId}
                    color={analytics.clubColor}
                    color2={analytics.clubColor2}
                    logo={analytics.clubLogo}
                    fallbackLogo={analytics.clubFallbackLogo}
                    className="w-8 h-8 rounded-lg object-contain shrink-0"
                  />
                  <div className="min-w-0">
                    <h3 className="text-[15px] font-bold text-[#14161D] tracking-tight truncate">
                      Squad Overview
                    </h3>
                    <span className="text-[11px] font-medium text-[#525866] block truncate">
                      {state.club?.name}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onShowOvr}
                  className="px-3 py-1 rounded-full bg-[#F5F4F0] hover:bg-[#EAE8E1] text-[#14161D] text-xs font-extrabold tabular-nums transition cursor-pointer shrink-0"
                >
                  OVR {state.club?.baseOvr || 75}
                </button>
              </div>

              {/* Funds Available Hero Metric */}
              <div className="flex flex-col">
                <span className="text-[11px] font-medium text-[#525866]">Funds available</span>
                <span
                  className={`text-[26px] xl:text-[28px] font-extrabold tracking-tight tabular-nums leading-tight mt-0.5 ${
                    (state.budget ?? 0) < 0 ? 'text-[#C83232]' : 'text-[#14161D]'
                  }`}
                >
                  {formatMoney(state.budget, country)}
                </span>
              </div>

              {/* 2x2 Grid: OVR, Squad Size, Morale, Youth Slots */}
              {(() => {
                const atm = evaluateClubAtmosphereOvr(state);
                const atmDelta = atm.totalOvrDelta;
                return (
              <div className="grid grid-cols-2 gap-2">
                <div
                  className="bg-[#F6F5F1] rounded-2xl px-3 py-2.5"
                  title={`${atm.synergyLabel} (${atm.synergyOvr >= 0 ? '+' : ''}${atm.synergyOvr.toFixed(1)}) · ${atm.sentimentLabel} (${atm.sentimentOvr >= 0 ? '+' : ''}${atm.sentimentOvr.toFixed(1)})`}
                >
                  <span className="text-[10px] font-medium text-[#525866] block">Team OVR</span>
                  <div className="flex items-baseline gap-1.5 mt-0.5 flex-wrap">
                    <span className="text-[13px] font-bold text-[#14161D] tabular-nums">
                      {state.club?.baseOvr || 75} OVR
                    </span>
                    {atmDelta !== 0 && (
                      <span
                        className={`text-[10px] font-bold tabular-nums px-1.5 py-0.5 rounded-full ${
                          atmDelta > 0
                            ? 'bg-[#DCFCE7] text-[#15803D]'
                            : 'bg-[#FEE2E2] text-[#C83232]'
                        }`}
                      >
                        {atmDelta > 0 ? `+${atmDelta.toFixed(1)}` : atmDelta.toFixed(1)} Fans
                      </span>
                    )}
                  </div>
                </div>
                <div className="bg-[#F6F5F1] rounded-2xl px-3 py-2.5">
                  <span className="text-[10px] font-medium text-[#525866] block">Squad size</span>
                  <span className="text-[13px] font-bold text-[#14161D] tabular-nums block mt-0.5">
                    {state.club?.squadSize || 18} / 22
                  </span>
                </div>
                <div className="bg-[#F6F5F1] rounded-2xl px-3 py-2.5">
                  <span className="text-[10px] font-medium text-[#525866] block">Morale</span>
                  <span className="text-[13px] font-bold text-[#14161D] tabular-nums block mt-0.5">
                    {state.club?.morale ?? 75}%
                  </span>
                </div>
                <div className="bg-[#F6F5F1] rounded-2xl px-3 py-2.5">
                  <span className="text-[10px] font-medium text-[#525866] block">Youth slots</span>
                  <span className="text-[13px] font-bold text-[#14161D] tabular-nums block mt-0.5">
                    {activeYouthCount} / {youthSlotLimit}
                  </span>
                </div>
              </div>
                );
              })()}

              <button
                type="button"
                onClick={onShowOvr}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-full bg-[#18191F] hover:bg-[#2A2D37] text-white text-xs font-semibold flex items-center justify-between gap-2 shadow-[0_6px_16px_rgba(20,22,29,0.18)] transition cursor-pointer touch-manipulation whitespace-nowrap"
              >
                <span>OVR &amp; Squad Breakdown</span>
                <span aria-hidden="true">→</span>
              </button>
            </section>

            {/* BOX 4: YOUTH TOURNAMENT */}
            <section
              aria-label="Youth Tournament"
              className={`max-lg:order-5 courtside-card p-5 flex flex-col justify-between gap-3.5 lg:flex-1 ${
                squadSubTab !== 'youth' ? 'max-md:hidden' : ''
              }`}
            >
              <div className="flex flex-col gap-3.5">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-[15px] font-bold text-[#14161D] tracking-tight">
                    Youth Tournament
                  </h3>
                  <span className="text-[11px] font-medium text-[#6E7381] tabular-nums">
                    {hasPlayedYouthCupThisSeason
                      ? `Played ${state.year}`
                      : `${activeYouthCount}/6 U19s`}
                  </span>
                </div>

                <div className="flex flex-col">
                  <span className="text-[11px] font-medium text-[#525866]">
                    U19 National Championship
                  </span>
                  <span className="text-[24px] xl:text-[26px] font-extrabold text-[#14161D] tracking-tight tabular-nums leading-tight mt-0.5">
                    {u19CohortOvr} Cohort OVR
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-[#F6F5F1] rounded-2xl px-3 py-2.5">
                    <span className="text-[10px] font-medium text-[#525866] block">
                      Champion bonus
                    </span>
                    <span className="text-[12px] font-bold text-[#14161D] tabular-nums block mt-0.5">
                      +1 OVR · +15%
                    </span>
                  </div>
                  <div className="bg-[#F6F5F1] rounded-2xl px-3 py-2.5">
                    <span className="text-[10px] font-medium text-[#525866] block">
                      Youth titles
                    </span>
                    <span className="text-[12px] font-bold text-[#14161D] tabular-nums block mt-0.5">
                      {state.youthTitlesWon || 0} won
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onShowYouthTournament}
                className={`w-full min-h-[44px] py-2.5 px-4 rounded-full text-xs font-semibold flex items-center justify-between gap-2 transition cursor-pointer touch-manipulation whitespace-nowrap ${
                  canEnterYouthCupNow
                    ? 'bg-[#18191F] hover:bg-[#2A2D37] text-white shadow-[0_6px_16px_rgba(20,22,29,0.18)]'
                    : 'bg-[#F3F1EC] hover:bg-[#E7E4DC] text-[#14161D]'
                }`}
              >
                <span>
                  {canEnterYouthCupNow
                    ? 'Enter Youth Tournament'
                    : hasPlayedYouthCupThisSeason
                    ? 'Review U19 Cohort'
                    : `Recruit U19s (${activeYouthCount}/6 Ready)`}
                </span>
                <span aria-hidden="true">→</span>
              </button>
            </section>
          </div>

          {/* CENTER COLUMN ON DESKTOP: 3D Handball Training Gym (First on Mobile) + 2. Transfer Market */}
          <div className="contents lg:col-span-6 lg:flex lg:flex-col lg:gap-4 lg:h-full">
            <div
              className={`max-lg:order-1 md:max-lg:col-span-2 w-full ${
                squadSubTab !== 'team' ? 'max-md:hidden' : ''
              }`}
            >
              <TrainingGymWarmupCard
                analytics={analytics}
                club={state.club}
                tactic={state.tactic || 'Balanced 6-0'}
                squadSize={state.club?.squadSize || 18}
                morale={state.club?.morale ?? 75}
                baseOvr={state.club?.baseOvr || 75}
                activeYouthCount={activeYouthCount}
                youthSlotLimit={youthSlotLimit}
                designId={activeArenaDesign}
                sponsors={activeSponsorBrands}
                kitMakerLabel={activeKitMaker.displayName}
                onOpenTactics={onOpenPhilosophy}
                onOpenOvr={onShowOvr}
                onOpenTeamModal={onOpenTeamModal}
              />
            </div>

            {/* BOX 2: TRANSFER MARKET */}
            <section
              aria-label="Transfer Market"
              className={`max-lg:order-3 md:max-lg:col-span-2 courtside-card p-5 flex flex-col justify-between gap-3.5 lg:flex-1 ${
                squadSubTab !== 'team' ? 'max-md:hidden' : ''
              }`}
            >
              <div className="flex flex-col gap-3.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h3 className="text-[15px] font-bold text-[#14161D] tracking-tight">
                      Transfer Market
                    </h3>
                    <p className="text-xs text-[#6E7381] mt-0.5">
                      Sign starters, marquee superstars, short-term loans &amp; negotiate player sales.
                    </p>
                  </div>
                  <span className="text-[11px] font-semibold text-[#14161D] tabular-nums">
                    {signingsCountThisSeason} moves · {state.squadSalesThisSeason || 0} sales
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-2.5">
                  <div className="bg-[#F6F5F1] rounded-2xl p-3 min-w-0">
                    <span className="text-[10px] font-medium text-[#525866] block">
                      Transfer budget
                    </span>
                    <span className="text-sm font-bold text-[#14161D] tabular-nums mt-0.5 block truncate">
                      {formatMoney(state.budget, country)}
                    </span>
                  </div>
                  <div className="bg-[#F6F5F1] rounded-2xl p-3 min-w-0">
                    <span className="text-[10px] font-medium text-[#525866] block">
                      Season spend
                    </span>
                    <span className="text-sm font-bold text-[#14161D] tabular-nums mt-0.5 block truncate">
                      {formatMoney(state.transferSpend || 0, country)}
                    </span>
                  </div>
                  <div className="bg-[#F6F5F1] rounded-2xl p-3 min-w-0 col-span-2 sm:col-span-1">
                    <span className="text-[10px] font-medium text-[#525866] block">
                      Active system
                    </span>
                    <span className="text-sm font-bold text-[#14161D] mt-0.5 block truncate">
                      {state.tactic || 'Balanced'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <button
                  type="button"
                  onClick={onShowTransfers}
                  className="flex-1 min-h-[44px] py-2.5 px-4 rounded-full bg-[#18191F] hover:bg-[#2A2D37] text-white text-xs font-semibold flex items-center justify-between gap-2 shadow-[0_6px_16px_rgba(20,22,29,0.18)] transition cursor-pointer touch-manipulation whitespace-nowrap"
                >
                  <span>Open Transfer Market</span>
                  <span aria-hidden="true">→</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenPhilosophy}
                  className="min-h-[44px] py-2.5 px-4 rounded-full bg-[#F3F1EC] hover:bg-[#E7E4DC] text-[#14161D] text-xs font-semibold transition cursor-pointer touch-manipulation whitespace-nowrap"
                >
                  Tactics &amp; Rebuild
                </button>
              </div>
            </section>
          </div>

          {/* RIGHT COLUMN ON DESKTOP: 3. Youth Academy + 5. Team Retreat */}
          <div className="contents lg:col-span-3 lg:flex lg:flex-col lg:gap-4 lg:h-full">
            {/* BOX 3: YOUTH ACADEMY */}
            <section
              aria-label="Youth Academy"
              className={`max-lg:order-4 courtside-card p-5 flex flex-col gap-3.5 ${
                squadSubTab !== 'youth' ? 'max-md:hidden' : ''
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-[15px] font-bold text-[#14161D] tracking-tight">
                  Youth Academy
                </h3>
                <span className="text-[11px] font-medium text-[#6E7381] tabular-nums">
                  Lvl {academyLevel}/5
                </span>
              </div>

              <div className="flex flex-col">
                <span className="text-[11px] font-medium text-[#525866]">
                  Enrolled U19 prospects
                </span>
                <span className="text-[28px] xl:text-[30px] font-extrabold text-[#14161D] tracking-tight tabular-nums leading-tight mt-0.5">
                  {activeYouthCount} / {youthSlotLimit}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="bg-[#F6F5F1] rounded-2xl px-3 py-2.5">
                  <span className="text-[10px] font-medium text-[#525866] block">
                    Scouts used
                  </span>
                  <span className="text-[12px] font-bold text-[#14161D] tabular-nums block mt-0.5">
                    {state.youthScoutsThisSeason || 0} / {academyLevel}
                  </span>
                </div>
                <div className="bg-[#F6F5F1] rounded-2xl px-3 py-2.5">
                  <span className="text-[10px] font-medium text-[#525866] block">
                    Promotions
                  </span>
                  <span className="text-[12px] font-bold text-[#14161D] tabular-nums block mt-0.5">
                    {state.youthPullsThisSeason || 0} called up
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={onShowYouth}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-full bg-[#18191F] hover:bg-[#2A2D37] text-white text-xs font-semibold flex items-center justify-between gap-2 shadow-[0_6px_16px_rgba(20,22,29,0.18)] transition cursor-pointer touch-manipulation whitespace-nowrap"
              >
                <span>Open Youth Academy</span>
                <span aria-hidden="true">→</span>
              </button>
            </section>

            {/* BOX 5: TEAM RETREAT */}
            <section
              aria-label="Team Retreat"
              className={`max-lg:order-6 courtside-card p-5 flex flex-col justify-between gap-3.5 lg:flex-1 ${
                squadSubTab !== 'culture' ? 'max-md:hidden' : ''
              }`}
            >
              <div className="flex flex-col gap-3.5">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-[15px] font-bold text-[#14161D] tracking-tight">
                    Team Retreat
                  </h3>
                  <span className="text-[11px] font-medium text-[#6E7381] tabular-nums">
                    {state.teamBondingThisSeason || 0}/1 used
                  </span>
                </div>

                <div className="flex flex-col">
                  <span className="text-[11px] font-medium text-[#525866]">
                    Dressing room morale
                  </span>
                  <span className="text-[28px] xl:text-[30px] font-extrabold text-[#14161D] tracking-tight tabular-nums leading-tight mt-0.5">
                    {state.club?.morale ?? 75}%
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-[#F6F5F1] rounded-2xl px-3 py-2.5">
                    <span className="text-[10px] font-medium text-[#525866] block">
                      Harmony effect
                    </span>
                    <span className="text-[12px] font-bold text-[#15803D] tabular-nums block mt-0.5">
                      +30% Morale
                    </span>
                  </div>
                  <div className="bg-[#F6F5F1] rounded-2xl px-3 py-2.5">
                    <span className="text-[10px] font-medium text-[#525866] block">
                      Camp fee
                    </span>
                    <span className="text-[12px] font-bold text-[#14161D] tabular-nums block mt-0.5 truncate">
                      {formatMoney(retreatCost, country)}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onTeamBonding}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-full bg-[#18191F] hover:bg-[#2A2D37] text-white text-xs font-semibold flex items-center justify-between gap-2 shadow-[0_6px_16px_rgba(20,22,29,0.18)] transition cursor-pointer touch-manipulation whitespace-nowrap"
              >
                <span>
                  {(state.teamBondingThisSeason || 0) >= 1
                    ? 'Retreat Completed This Season'
                    : 'Organize Team Retreat'}
                </span>
                <span aria-hidden="true">→</span>
              </button>
            </section>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: VENUE (OVERVIEW + FACILITIES | 3D ARENA + CUSTOMIZER | FANS + NAMING) */}
      {/* ===================================================================== */}
      {activeTab === 'infrastructure' && (() => {
        const venueAtm = evaluateClubAtmosphereOvr(state);
        const totalOvrStr = `${venueAtm.totalOvrDelta > 0 ? '+' : ''}${venueAtm.totalOvrDelta.toFixed(1)} OVR`;
        const hqLevel = Math.min(5, Math.max(1, Math.round((academyLevel + medicalLevel) / 2)));
        const activeNaming =
          state.namingRightsDeal && state.namingRightsDeal.yearsRemaining > 0
            ? state.namingRightsDeal
            : null;
        const standPolicyShort =
          activeFanStrategy === 'ultras'
            ? 'Standing Wall · Flags'
            : activeFanStrategy === 'corporate'
            ? 'VIP Club Boxes'
            : activeFanStrategy === 'community'
            ? 'Family Sections'
            : 'Balanced Bowl';
        const bowlName = ARENA_INTERIOR_PRESETS[previewArenaInterior]?.name || 'Euro Cauldron';

        return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4 items-stretch">
          {renderMobileSubMenu(
            'Venue sections',
            [
              { id: 'arena', label: 'Arena' },
              { id: 'design', label: 'Design' },
              { id: 'fans', label: 'Fans' },
              { id: 'labs', label: 'Facilities' },
            ],
            venueSubTab,
            setVenueSubTab,
            'venue'
          )}
          {/* =============================================================== */}
          {/* LEFT COLUMN (3 cols): Venue Overview + Club Facilities          */}
          {/* =============================================================== */}
          <div className="contents lg:col-span-3 lg:flex lg:flex-col lg:gap-4 lg:h-full">
            {/* BOX L1: VENUE OVERVIEW */}
            <section
              aria-label="Venue Overview"
              data-testid="venue-overview-card"
              className={`max-lg:order-2 courtside-card p-5 flex flex-col justify-between gap-3.5 ${
                venueSubTab !== 'arena' ? 'max-md:hidden' : ''
              }`}
            >
              <div className="flex flex-col gap-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-[15px] font-bold text-[#14161D] tracking-tight">
                    Home Venue
                  </h3>
                  <span className="text-[11px] font-medium text-[#525866] truncate">
                    {bowlName}
                  </span>
                </div>

                <div className="flex flex-col">
                  <span className="text-[11px] font-medium text-[#525866] truncate">
                    {analytics.arenaName}
                    {activeNaming ? ` · ${activeNaming.yearsRemaining}y deal` : ''}
                  </span>
                  <div className="flex items-baseline gap-1.5 tabular-nums leading-tight mt-0.5">
                    <span className="text-[28px] xl:text-[30px] font-extrabold text-[#14161D] tracking-tight">
                      {formatNum(liveClubCapacity)}
                    </span>
                    <span className="text-[12px] font-semibold text-[#525866]">seats</span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5 tabular-nums">
                  <div className="bg-[#F6F5F1] rounded-[13px] px-2.5 py-2 flex flex-col gap-0.5 min-w-0">
                    <span className="text-[10px] font-medium text-[#525866] truncate">Fill</span>
                    <span className="text-[13px] font-extrabold text-[#14161D] truncate">
                      {liveUtilPct}%
                    </span>
                  </div>
                  <div className="bg-[#F6F5F1] rounded-[13px] px-2.5 py-2 flex flex-col gap-0.5 min-w-0">
                    <span className="text-[10px] font-medium text-[#525866] truncate">Crowd</span>
                    <span className="text-[13px] font-extrabold text-[#14161D] truncate">
                      {formatNum(liveClubAttendance)}
                    </span>
                  </div>
                  <div className="bg-[#F6F5F1] rounded-[13px] px-2.5 py-2 flex flex-col gap-0.5 min-w-0">
                    <span className="text-[10px] font-medium text-[#525866] truncate">Home</span>
                    <span
                      className={`text-[13px] font-extrabold truncate ${
                        venueAtm.totalOvrDelta > 0
                          ? 'text-[#15803D]'
                          : venueAtm.totalOvrDelta < 0
                          ? 'text-[#C83232]'
                          : 'text-[#14161D]'
                      }`}
                    >
                      {venueAtm.totalOvrDelta > 0 ? '+' : ''}
                      {venueAtm.totalOvrDelta.toFixed(1)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={onShowStadium}
                  className="w-full min-h-[42px] py-2.5 px-4 rounded-full bg-[#18191F] hover:bg-[#2A2D37] text-white text-xs font-semibold flex items-center justify-between gap-2 shadow-[0_6px_16px_rgba(20,22,29,0.16)] transition cursor-pointer touch-manipulation whitespace-nowrap"
                >
                  <span>Arena &amp; Upgrades</span>
                  <span aria-hidden="true">→</span>
                </button>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={onShowNewBuild}
                    className="min-h-[34px] py-1.5 px-2.5 rounded-full bg-[#F6F5F1] hover:bg-[#EAE8E1] text-[#14161D] text-[11px] font-semibold transition cursor-pointer touch-manipulation whitespace-nowrap truncate"
                  >
                    New Complex
                  </button>
                  <button
                    type="button"
                    onClick={() => onShowArenaOverview('trend')}
                    className="min-h-[34px] py-1.5 px-2.5 rounded-full bg-[#F6F5F1] hover:bg-[#EAE8E1] text-[#14161D] text-[11px] font-semibold transition cursor-pointer touch-manipulation whitespace-nowrap truncate"
                  >
                    5-Yr Trend
                  </button>
                </div>
              </div>
            </section>

            {/* BOX L2: CLUB FACILITIES + HANDBALL LABS */}
            <section
              aria-label="Club Facilities"
              data-testid="venue-facilities-card"
              className={`max-lg:order-5 courtside-card p-5 flex flex-col gap-3 ${
                venueSubTab !== 'labs' ? 'max-md:hidden' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[15px] font-bold text-[#14161D] tracking-tight">
                  Club Facilities
                </h3>
                <div className="flex items-center gap-1 rounded-full bg-[#F3F1EC] p-0.5 text-[10.5px] font-semibold">
                  <button
                    type="button"
                    data-testid="facilities-tab-core"
                    onClick={() => setFacilitiesSubTab('core')}
                    className={`px-2 py-0.5 rounded-full transition cursor-pointer ${
                      facilitiesSubTab === 'core'
                        ? 'bg-[#18191F] text-white'
                        : 'text-[#525866] hover:text-[#14161D]'
                    }`}
                  >
                    HQ {hqLevel}/5
                  </button>
                  <button
                    type="button"
                    data-testid="facilities-tab-labs"
                    onClick={() => setFacilitiesSubTab('labs')}
                    className={`px-2 py-0.5 rounded-full transition cursor-pointer ${
                      facilitiesSubTab === 'labs'
                        ? 'bg-[#18191F] text-white'
                        : 'text-[#525866] hover:text-[#14161D]'
                    }`}
                  >
                    Labs {evaluateHandballLabsEffect(state.club?.handballLabs).totalLevels}/9
                  </button>
                </div>
              </div>

              {facilitiesSubTab === 'core' ? (
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={onUpgradeAcademy}
                    className="p-3 rounded-[15px] bg-[#F6F5F1] hover:bg-[#ECEAE3] text-left transition cursor-pointer flex flex-col gap-1.5 touch-manipulation"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-bold text-[#14161D]">
                        Youth Academy
                      </span>
                      <span className="text-[11.5px] font-extrabold text-[#14161D] tabular-nums">
                        Lv {academyLevel}/5 <span className="text-[#686D7B] font-normal">→</span>
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1" aria-hidden="true">
                      {[1, 2, 3, 4, 5].map((step) => (
                        <span
                          key={step}
                          className={`h-[3px] rounded-full ${
                            step <= academyLevel ? 'bg-[#18191F]' : 'bg-black/[0.1]'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-[11px] text-[#525866] tabular-nums truncate">
                      {youthSlotLimit} slots ·{' '}
                      {academyLevel < 5 ? `Upgrade ${formatMoney(academyCost, country)}` : 'Maxed'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={onUpgradeMedical}
                    className="p-3 rounded-[15px] bg-[#F6F5F1] hover:bg-[#ECEAE3] text-left transition cursor-pointer flex flex-col gap-1.5 touch-manipulation"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-bold text-[#14161D]">
                        Medical Center
                      </span>
                      <span className="text-[11.5px] font-extrabold text-[#14161D] tabular-nums">
                        Lv {medicalLevel}/5 <span className="text-[#686D7B] font-normal">→</span>
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1" aria-hidden="true">
                      {[1, 2, 3, 4, 5].map((step) => (
                        <span
                          key={step}
                          className={`h-[3px] rounded-full ${
                            step <= medicalLevel ? 'bg-[#18191F]' : 'bg-black/[0.1]'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-[11px] text-[#525866] tabular-nums truncate">
                      Injury recovery ·{' '}
                      {medicalLevel < 5 ? `Upgrade ${formatMoney(medicalCost, country)}` : 'Peak Recovery'}
                    </span>
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-2" data-testid="handball-labs-list">
                  {getHandballSpecializationSpecs(
                    state.club?.handballLabs,
                    state.club?.tier || 1,
                    country
                  ).map((lab) => {
                    const isMax = lab.currentLevel >= lab.maxLevel;
                    return (
                      <button
                        key={lab.key}
                        type="button"
                        data-testid={`upgrade-lab-${lab.key}`}
                        disabled={isMax}
                        onClick={() => useGameStore.getState().upgradeHandballLab(lab.key)}
                        className={`p-2.5 rounded-[14px] text-left transition flex flex-col gap-1 touch-manipulation ${
                          isMax
                            ? 'bg-[#F6F5F1] opacity-80 cursor-default'
                            : 'bg-[#F6F5F1] hover:bg-[#ECEAE3] cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12px] font-bold text-[#14161D] truncate">
                            {lab.title}
                          </span>
                          <span className="text-[11px] font-extrabold text-[#14161D] tabular-nums shrink-0">
                            Lv {lab.currentLevel}/{lab.maxLevel}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-1" aria-hidden="true">
                          {[1, 2, 3].map((step) => (
                            <span
                              key={step}
                              className={`h-[3px] rounded-full ${
                                step <= lab.currentLevel ? 'bg-[#18191F]' : 'bg-black/[0.1]'
                              }`}
                            />
                          ))}
                        </div>
                        <span className="text-[10.5px] text-[#525866] tabular-nums truncate">
                          {isMax
                            ? lab.effectSummary
                            : `${formatMoney(lab.upgradeCost, country)} · ${lab.nextMilestone}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* BOX L3: ARENA FORTRESS, DERBY RIVAL & RAFTER LEGENDS */}
            <section
              aria-label="Arena Fortress"
              data-testid="venue-fortress-card"
              className={`max-lg:order-6 courtside-card p-5 flex flex-col justify-between gap-3 lg:flex-1 ${
                venueSubTab !== 'arena' ? 'max-md:hidden' : ''
              }`}
            >
              <div className="flex flex-col gap-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-[15px] font-bold text-[#14161D] tracking-tight">
                    Arena Fortress
                  </h3>
                  <span className="text-[11px] font-semibold text-[#525866] truncate">
                    {clubLegacyRecords.fortress.fortressTier}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1.5 tabular-nums">
                  <div className="bg-[#F6F5F1] rounded-[13px] px-2.5 py-2 flex flex-col gap-0.5 min-w-0">
                    <span className="text-[10px] font-medium text-[#525866] truncate">
                      {(state.history || []).length === 0 ? 'Baseline Gate' : 'Record Gate'}
                    </span>
                    <span className="text-[13px] font-extrabold text-[#14161D] truncate">
                      {formatNum(
                        Math.max(
                          clubLegacyRecords.fortress.recordAttendance,
                          (state.history || []).length === 0 ? (liveClubAttendance || 0) : 0
                        )
                      )}
                    </span>
                  </div>
                  <div className="bg-[#F6F5F1] rounded-[13px] px-2.5 py-2 flex flex-col gap-0.5 min-w-0">
                    <span className="text-[10px] font-medium text-[#525866] truncate">
                      {(state.history || []).length === 0 ? 'Opening Fill' : 'Peak Fill'}
                    </span>
                    <span className="text-[13px] font-extrabold text-[#14161D] truncate">
                      {Math.max(
                        clubLegacyRecords.fortress.peakUtilizationPct,
                        (state.history || []).length === 0 ? (liveUtilPct || 0) : 0
                      )}
                      %
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-1 text-[11.5px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#525866]">Derby Rival</span>
                    <span className="font-semibold text-[#14161D] truncate">
                      {clubLegacyRecords.rivalry.rivalName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#525866]">Matchday Mood</span>
                    <span className="font-semibold text-[#14161D] truncate">
                      {venueAtm.sentimentLabel}
                    </span>
                  </div>
                </div>

                {/* Retired Club Legends Hanging in 3D Rafters */}
                {(() => {
                  const legends = resolveClubRetiredLegends(
                    state.club?.name || '',
                    country,
                    state.club?.retiredLegends
                  );
                  return (
                    <div className="pt-1 border-t border-black/[0.06] flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#525866]">
                          Rafter Legends ({legends.length}/4)
                        </span>
                        {legends.length < 4 && (
                          <button
                            type="button"
                            data-testid="retire-club-legend-btn"
                            onClick={() => useGameStore.getState().retireClubLegend()}
                            className="text-[10.5px] font-bold text-[#14161D] underline underline-offset-2 hover:opacity-75 cursor-pointer"
                          >
                            + Retire #
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1" data-testid="rafter-legends-list">
                        {legends.map((lg) => (
                          <span
                            key={lg.id}
                            className="px-2 py-0.5 rounded-md bg-[#F6F5F1] text-[10.5px] font-bold text-[#14161D] tabular-nums"
                          >
                            #{lg.number} {lg.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>

              <button
                type="button"
                onClick={() =>
                  onOpenKitStudio ? onOpenKitStudio('identity') : onOpenCustomization()
                }
                className="w-full min-h-[38px] py-2 px-4 rounded-full bg-[#F3F1EC] hover:bg-[#E7E4DC] text-[#14161D] text-xs font-semibold flex items-center justify-between gap-2 transition cursor-pointer touch-manipulation whitespace-nowrap"
              >
                <span>Customize Club &amp; Kits</span>
                <span aria-hidden="true">→</span>
              </button>
            </section>
          </div>

          {/* =============================================================== */}
          {/* CENTER COLUMN (6 cols): 3D Arena + Venue Customization Below    */}
          {/* =============================================================== */}
          <div className="contents lg:col-span-6 lg:flex lg:flex-col lg:gap-4 lg:h-full">
            <div
              className={`max-lg:order-1 md:max-lg:col-span-2 w-full ${
                venueSubTab !== 'arena' && venueSubTab !== 'design' ? 'max-md:hidden' : ''
              }`}
            >
              <CourtSimulationCard
                variant="infrastructure"
                analytics={analytics}
                club={state.club}
                simState={state}
                tactic={state.tactic || 'Balanced 6-0'}
                isFirstHalf={isFirstHalf}
                hasSupercup={false}
                mediaPressureScore={mediaScore}
                lang={lang}
                overrideCapacity={previewArenaCapacity ?? liveClubCapacity}
                overrideAttendance={0}
                overrideDesignId={previewArenaDesign}
                overrideInteriorId={previewArenaInterior}
                overrideInteriorFeatures={previewArenaFeatures}
                overrideCustomConfig={previewArenaCustom}
                onRenameArena={handleStageArenaName}
                showCrowdPreview={showInfraCrowd}
                onToggleCrowdPreview={() => setShowInfraCrowd((prev) => !prev)}
                sponsors={activeSponsorBrands}
                onSimulate={onSimulate}
                onOpenTactics={onOpenPhilosophy}
                onOpenPressRoom={onOpenPressRoom}
                onOpenArena={() => onShowArenaOverview('market')}
                paused={pauseBackground3D}
              />
            </div>

            {/* VENUE CUSTOMIZATION WORKBENCH (DIRECTLY UNDERNEATH 3D ARENA) */}
            <section
              aria-label="Venue Customization"
              data-testid="venue-customization-workbench"
              className={`max-lg:order-4 md:max-lg:col-span-2 courtside-card p-4 sm:p-5 flex flex-col gap-3 lg:flex-1 ${
                venueSubTab !== 'design' ? 'max-md:hidden' : ''
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <h2 className="text-[15px] font-bold text-[#14161D] tracking-tight">
                    Venue Customization
                  </h2>
                  {previewArenaCapacity !== null && previewArenaCapacity !== liveClubCapacity && (
                    <button
                      type="button"
                      onClick={() => setPreviewArenaCapacity(null)}
                      data-testid="venue-size-preview-reset-chip"
                      className="text-[11px] font-semibold text-[#14161D] bg-[#F1EFEA] hover:bg-[#E5E2DA] px-2.5 py-0.5 rounded-full transition cursor-pointer whitespace-nowrap tabular-nums"
                      title={`Previewing ${previewArenaCapacity.toLocaleString()} seats (actual arena: ${liveClubCapacity.toLocaleString()}). Click to return to current size.`}
                    >
                      <span className="hidden sm:inline">Size preview: </span>
                      {previewArenaCapacity.toLocaleString()} · Reset
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleResetVenueDefaults}
                  data-testid="venue-reset-defaults"
                  className="text-[11.5px] font-medium text-[#525866] hover:text-[#14161D] underline underline-offset-4 transition cursor-pointer shrink-0 whitespace-nowrap"
                >
                  Reset defaults
                </button>
              </div>

              {/* Clean 2-Row × 4-Col Category Grid (fits col-span-6 cleanly) */}
              {(() => {
                const effectivePreviewCap = previewArenaCapacity ?? liveClubCapacity;
                const enabledAtmosphereCount = [
                  previewArenaCustom.showBroadcastCrew !== false,
                  previewArenaCustom.showRafterBanners !== false,
                  previewArenaCustom.showCrowdFlags !== false,
                  previewArenaCustom.showTierRibbons !== false,
                ].filter(Boolean).length;
                const effectiveFeaturesForCount = {
                  ...previewArenaFeatures,
                  filledCorners: activeBowlCompat.filledCornersLocked
                    ? true
                    : previewArenaFeatures.filledCorners,
                };
                const enabledFeatureCount =
                  Object.values(effectiveFeaturesForCount).filter(Boolean).length +
                  enabledAtmosphereCount;
                const activeBowlShort =
                  ARENA_INTERIOR_PRESETS[previewArenaInterior]?.shortLabel || 'Cauldron';
                const activeSizeShort =
                  effectivePreviewCap >= 1000
                    ? `${(effectivePreviewCap / 1000).toFixed(effectivePreviewCap % 1000 === 0 ? 0 : 1)}K`
                    : `${effectivePreviewCap}`;
                const activeCourtShort =
                  ARENA_DESIGN_PRESETS[previewArenaDesign]?.shortLabel || 'Chevron';
                const activeRoofShort =
                  ARENA_ROOF_OPTIONS.find((r) => r.id === (previewArenaCustom.roofOverride || 'auto'))
                    ?.shortLabel || 'Auto';
                const activeLightsShort =
                  ARENA_LIGHTING_OPTIONS.find((l) => l.id === (previewArenaCustom.lightingPreset || 'auto'))
                    ?.shortLabel || 'Auto';
                const activeBoardShort =
                  ARENA_BOARD_OPTIONS.find((b) => b.id === (previewArenaCustom.boardStyle || 'auto'))
                    ?.shortLabel || 'Auto';
                const rawColorShort = (
                  previewArenaCustom.apronColorOverride ||
                  previewArenaCustom.creaseColorOverride ||
                  analytics.clubColor ||
                  '#18191F'
                ).trim();
                const activeColorShort = rawColorShort.startsWith('#')
                  ? rawColorShort.toUpperCase()
                  : `#${rawColorShort.toUpperCase()}`;

                const tabs: Array<{
                  id: 'bowl' | 'size' | 'court' | 'color' | 'roof' | 'lights' | 'board' | 'features';
                  label: string;
                  value: string;
                }> = [
                  { id: 'bowl', label: 'Bowl', value: activeBowlShort },
                  { id: 'size', label: 'Size', value: activeSizeShort },
                  { id: 'court', label: 'Court', value: activeCourtShort },
                  { id: 'color', label: 'Color', value: activeColorShort },
                  { id: 'roof', label: 'Roof', value: activeRoofShort },
                  { id: 'lights', label: 'Lights', value: activeLightsShort },
                  { id: 'board', label: 'Board', value: activeBoardShort },
                  { id: 'features', label: 'Extras', value: `${enabledFeatureCount} On` },
                ];

                return (
                  <div
                    role="tablist"
                    aria-label="Venue Customization Categories"
                    className="grid grid-cols-4 gap-1.5"
                  >
                    {tabs.map((tab) => {
                      const isActive = venueCustomTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={isActive}
                          data-testid={`venue-tab-${tab.id}`}
                          onClick={() => setVenueCustomTab(tab.id)}
                          className={`px-2.5 py-1.5 rounded-[12px] text-left transition cursor-pointer flex flex-col items-start justify-center min-w-0 touch-manipulation ${
                            isActive
                              ? 'bg-[#F1EFEA] text-[#14161D] ring-1 ring-black/[0.06]'
                              : 'bg-transparent text-[#374151] hover:bg-[#F6F5F1]'
                          }`}
                        >
                          <span className="text-[12px] font-bold leading-tight truncate max-w-full">
                            {tab.label}
                          </span>
                          <span className="text-[10.5px] font-medium leading-tight mt-0.5 text-[#686D7B] truncate max-w-full tabular-nums">
                            {tab.value}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                );
              })()}

              <div className="border-t border-black/[0.06] pt-3">
                {/* BOWL — Clean 2-Column Option Cards */}
                {venueCustomTab === 'bowl' && (
                  <div
                    role="radiogroup"
                    aria-label="Select 3D Arena Bowl Silhouette"
                    className="grid grid-cols-2 gap-2"
                  >
                    {(() => {
                      const defaultInteriorId = resolveDefaultArenaInterior(state.club);
                      const isHeritageSelected = previewArenaInterior === defaultInteriorId;
                      return (
                        <button
                          type="button"
                          role="radio"
                          aria-checked={isHeritageSelected}
                          data-testid="bowl-opt-heritage-auto"
                          onClick={() => handleStageArenaInterior(defaultInteriorId)}
                          className={`p-3 sm:p-3.5 rounded-[16px] border text-left transition cursor-pointer flex flex-col justify-between gap-1.5 min-h-[70px] sm:min-h-[72px] touch-manipulation ${
                            isHeritageSelected
                              ? 'bg-[#18191F] text-white border-[#18191F] shadow-xs'
                              : 'bg-[#F6F5F1] hover:bg-[#ECEAE3] text-[#14161D] border-transparent'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-[12px] sm:text-[13px] font-bold leading-tight truncate">
                              Heritage Auto
                            </span>
                            {isHeritageSelected ? (
                              <i aria-hidden="true" className="fas fa-check text-white text-[10px] shrink-0" />
                            ) : (
                              <i aria-hidden="true" className="far fa-eye text-[#686D7B] text-[11px] shrink-0" />
                            )}
                          </div>
                          <span
                            className={`text-[10.5px] sm:text-[11px] leading-snug truncate ${
                              isHeritageSelected ? 'text-white/75' : 'text-[#525866]'
                            }`}
                          >
                            Original · {ARENA_INTERIOR_PRESETS[defaultInteriorId]?.shortLabel}
                          </span>
                        </button>
                      );
                    })()}
                    {ARENA_INTERIOR_LIST.map((interiorPreset) => {
                      const isSelected = previewArenaInterior === interiorPreset.id;
                      const shapeLabel =
                        interiorPreset.bowlGeometry === 'multi_purpose_bowl'
                          ? '3-Tier Oval'
                          : interiorPreset.bowlGeometry === 'collegiate_pavilion'
                          ? 'Steel Truss'
                          : interiorPreset.bowlGeometry === 'civic_coliseum'
                          ? '360° Pit'
                          : interiorPreset.bowlGeometry === 'historic_fieldhouse'
                          ? 'Brick Vault'
                          : interiorPreset.bowlGeometry === 'halo_dome'
                          ? 'Light Blades'
                          : 'Steep Box';
                      const compactTitle =
                        interiorPreset.bowlGeometry === 'multi_purpose_bowl'
                          ? 'Bowl Arena'
                          : interiorPreset.bowlGeometry === 'historic_fieldhouse'
                          ? 'Fieldhouse'
                          : interiorPreset.bowlGeometry === 'collegiate_pavilion'
                          ? 'Pavilion'
                          : interiorPreset.name;
                      return (
                        <button
                          key={interiorPreset.id}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          data-testid={`bowl-opt-${interiorPreset.id}`}
                          onClick={() => handleStageArenaInterior(interiorPreset.id)}
                          className={`p-3 sm:p-3.5 rounded-[16px] border text-left transition cursor-pointer flex flex-col justify-between gap-1.5 min-h-[70px] sm:min-h-[72px] touch-manipulation ${
                            isSelected
                              ? 'bg-[#18191F] text-white border-[#18191F] shadow-xs'
                              : 'bg-[#F6F5F1] hover:bg-[#ECEAE3] text-[#14161D] border-transparent'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-[12px] sm:text-[13px] font-bold leading-tight truncate">
                              <span className="sm:hidden">{compactTitle}</span>
                              <span className="hidden sm:inline">
                                {interiorPreset.bowlGeometry === 'multi_purpose_bowl'
                                  ? 'Bowl Arena'
                                  : interiorPreset.name}
                              </span>
                            </span>
                            {isSelected ? (
                              <i aria-hidden="true" className="fas fa-check text-white text-[10px] shrink-0" />
                            ) : (
                              <i aria-hidden="true" className="far fa-eye text-[#686D7B] text-[11px] shrink-0" />
                            )}
                          </div>
                          <span
                            className={`text-[10.5px] sm:text-[11px] leading-snug truncate ${
                              isSelected ? 'text-white/75' : 'text-[#525866]'
                            }`}
                          >
                            {isSelected ? `Previewing · ${shapeLabel}` : `${shapeLabel} · Free switch`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* SIZE — Interactive Arena Scale Preview (Does not mutate actual club capacity) */}
                {venueCustomTab === 'size' &&
                  (() => {
                    const effectiveCap = previewArenaCapacity ?? liveClubCapacity;
                    const isPreviewingOther =
                      previewArenaCapacity !== null && previewArenaCapacity !== liveClubCapacity;
                    const previewTier = resolveArenaScaleTier(effectiveCap, {
                      vipEnabled: previewArenaFeatures.vipSuites,
                    });
                    return (
                      <div className="space-y-3" data-testid="venue-size-preview-panel">
                        <div className="rounded-[16px] bg-[#F6F5F1] p-3.5 space-y-2.5">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-[11px] font-medium text-[#525866]">
                                {isPreviewingOther
                                  ? `Scale Preview · Current arena: ${liveClubCapacity.toLocaleString()} seats`
                                  : 'Current Club Arena Scale'}
                              </div>
                              <div className="text-[15px] font-bold text-[#14161D] tabular-nums flex items-baseline gap-2">
                                <span>{effectiveCap.toLocaleString()} seats</span>
                                <span className="text-[11.5px] font-semibold text-[#525866]">
                                  {previewTier.label}
                                </span>
                              </div>
                            </div>
                            <span className="text-[11px] font-medium text-[#525866] tabular-nums shrink-0">
                              {previewTier.lowerRows} lower
                              {previewTier.upperRows > 0
                                ? ` · ${previewTier.upperRows} upper rows`
                                : ' rows'}
                            </span>
                          </div>

                          <div className="flex items-center gap-3">
                            <span className="text-[10.5px] font-semibold text-[#686D7B] tabular-nums shrink-0">
                              1K
                            </span>
                            <input
                              type="range"
                              min={1000}
                              max={30000}
                              step={500}
                              aria-label="Preview arena capacity"
                              data-testid="venue-size-slider"
                              value={Math.max(1000, Math.min(30000, effectiveCap))}
                              onChange={(e) => setPreviewArenaCapacity(Number(e.target.value))}
                              className="w-full h-1.5 rounded-full bg-black/15 accent-[#18191F] cursor-pointer"
                            />
                            <span className="text-[10.5px] font-semibold text-[#686D7B] tabular-nums shrink-0">
                              30K
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <button
                            type="button"
                            data-testid="venue-size-opt-current"
                            onClick={() => setPreviewArenaCapacity(null)}
                            className={`p-2.5 sm:p-3 rounded-[14px] border text-left transition cursor-pointer flex flex-col justify-between gap-0.5 min-h-[60px] touch-manipulation ${
                              !isPreviewingOther
                                ? 'bg-[#18191F] text-white border-[#18191F]'
                                : 'bg-[#F6F5F1] hover:bg-[#ECEAE3] text-[#14161D] border-transparent'
                            }`}
                          >
                            <span className="text-[12px] font-bold truncate">Current</span>
                            <span
                              className={`text-[10.5px] tabular-nums truncate ${
                                !isPreviewingOther ? 'text-white/75' : 'text-[#525866]'
                              }`}
                            >
                              {liveClubCapacity.toLocaleString()} seats
                            </span>
                          </button>

                          {ARENA_SIZE_PREVIEW_PRESETS.map((preset) => {
                            const isSelected =
                              isPreviewingOther && previewArenaCapacity === preset.capacity;
                            return (
                              <button
                                key={preset.capacity}
                                type="button"
                                data-testid={`venue-size-opt-${preset.capacity}`}
                                onClick={() => setPreviewArenaCapacity(preset.capacity)}
                                className={`p-2.5 sm:p-3 rounded-[14px] border text-left transition cursor-pointer flex flex-col justify-between gap-0.5 min-h-[60px] touch-manipulation ${
                                  isSelected
                                    ? 'bg-[#18191F] text-white border-[#18191F]'
                                    : 'bg-[#F6F5F1] hover:bg-[#ECEAE3] text-[#14161D] border-transparent'
                                }`}
                              >
                                <span className="text-[12px] font-bold tabular-nums truncate">
                                  {preset.label}
                                </span>
                                <span
                                  className={`text-[10.5px] truncate ${
                                    isSelected ? 'text-white/75' : 'text-[#525866]'
                                  }`}
                                >
                                  {preset.tierLabel}
                                </span>
                              </button>
                            );
                          })}

                          <button
                            type="button"
                            data-testid="venue-size-expand-cta"
                            onClick={() => onShowArenaOverview('expansion')}
                            className="p-2.5 sm:p-3 rounded-[14px] border border-black/[0.08] bg-white hover:bg-[#F6F5F1] text-[#14161D] text-left transition cursor-pointer flex flex-col justify-between gap-0.5 min-h-[60px] touch-manipulation"
                          >
                            <span className="text-[12px] font-bold truncate">Expand Arena →</span>
                            <span className="text-[10.5px] text-[#525866] truncate">
                              Fund real seats
                            </span>
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                          <span className="text-[11px] text-[#525866]">
                            Visual scale preview only — real capacity changes in Arena Expansion.
                          </span>
                          <button
                            type="button"
                            data-testid="venue-size-crowd-toggle"
                            onClick={() => setShowInfraCrowd((prev) => !prev)}
                            className={`px-3 py-1.5 rounded-full text-[11px] font-semibold transition cursor-pointer touch-manipulation ${
                              showInfraCrowd
                                ? 'bg-[#18191F] text-white'
                                : 'bg-[#F1EFEA] hover:bg-[#E5E2DA] text-[#14161D]'
                            }`}
                          >
                            {showInfraCrowd ? 'Crowd Preview: On' : 'Preview with Crowd'}
                          </button>
                        </div>
                      </div>
                    );
                  })()}

                {/* COURT — Clean 2-Col Compact Swatch Cards */}
                {venueCustomTab === 'court' && (
                  <div
                    role="radiogroup"
                    aria-label="Select 40x20m Handball Court Surface"
                    className="grid grid-cols-2 gap-1.5"
                  >
                    {ARENA_DESIGN_LIST.map((preset) => {
                      const isSelected = previewArenaDesign === preset.id;
                      const dotColor = preset.floorStops[1];
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          data-testid={`court-opt-${preset.id}`}
                          onClick={() => handleStageArenaDesign(preset.id)}
                          title={preset.subtitle}
                          className={`min-h-[42px] sm:min-h-0 px-2.5 sm:px-3 py-2 rounded-[12px] border text-left transition cursor-pointer flex items-center justify-between gap-1.5 sm:gap-2 touch-manipulation ${
                            isSelected
                              ? 'bg-[#18191F] text-white border-[#18191F] shadow-xs'
                              : 'bg-[#F6F5F1] hover:bg-[#ECEAE3] text-[#14161D] border-transparent'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                            <span
                              className={`w-3 h-3 rounded-full shrink-0 border ${
                                isSelected ? 'border-white/50' : 'border-black/15'
                              }`}
                              style={{ backgroundColor: dotColor }}
                            />
                            <span className="text-[11px] sm:text-[12px] font-semibold leading-tight truncate">
                              {preset.name}
                            </span>
                          </div>
                          {isSelected ? (
                            <i aria-hidden="true" className="fas fa-check text-[9px] text-white shrink-0" />
                          ) : (
                            <span className="hidden sm:inline text-[10px] text-[#686D7B] shrink-0">
                              {preset.shortLabel}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* COLOR — Clean Single-Target Swatch Picker */}
                {venueCustomTab === 'color' && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[#F5F4F0] max-w-full overflow-x-auto no-scrollbar">
                        {(
                          [
                            { id: 'apron', label: 'Court Border' },
                            { id: 'crease', label: 'Goal Crease' },
                            { id: 'seats', label: 'Seats' },
                          ] as const
                        ).map((target) => (
                          <button
                            key={target.id}
                            type="button"
                            onClick={() => setVenueColorTarget(target.id)}
                            className={`px-3 py-1.5 min-h-[34px] rounded-full text-[11px] font-semibold transition cursor-pointer whitespace-nowrap touch-manipulation ${
                              venueColorTarget === target.id
                                ? 'bg-[#18191F] text-white'
                                : 'text-[#525866] hover:text-[#14161D]'
                            }`}
                          >
                            {target.label}
                          </button>
                        ))}
                      </div>

                      <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[#525866] cursor-pointer shrink-0 min-h-[36px]">
                        <span>Custom</span>
                        <input
                          type="color"
                          aria-label={`Custom ${venueColorTarget} color`}
                          data-testid={`color-picker-${venueColorTarget}`}
                          value={
                            venueColorTarget === 'apron'
                              ? previewArenaCustom.apronColorOverride || analytics.clubColor
                              : venueColorTarget === 'crease'
                              ? previewArenaCustom.creaseColorOverride ||
                                previewArenaCustom.apronColorOverride ||
                                analytics.arenaColors.courtPaintColor
                              : previewArenaCustom.seatColorOverride ||
                                ARENA_INTERIOR_PRESETS[previewArenaInterior]?.emptySeatHex ||
                                '#2B3A54'
                          }
                          onChange={(e) => {
                            if (venueColorTarget === 'apron') {
                              handleStageArenaCustom({ apronColorOverride: e.target.value });
                            } else if (venueColorTarget === 'crease') {
                              handleStageArenaCustom({ creaseColorOverride: e.target.value });
                            } else {
                              handleStageArenaCustom({ seatColorOverride: e.target.value });
                            }
                          }}
                          className="w-6 h-6 rounded-md border border-black/15 cursor-pointer bg-transparent p-0"
                        />
                      </label>
                    </div>

                    {(() => {
                      const palette =
                        venueColorTarget === 'apron'
                          ? [
                              { hex: '', label: 'Club', preview: analytics.clubColor },
                              { hex: '#D92B2B', label: 'Crimson', preview: '#D92B2B' },
                              { hex: '#1D4ED8', label: 'Royal', preview: '#1D4ED8' },
                              { hex: '#0F766E', label: 'Teal', preview: '#0F766E' },
                              { hex: '#15803D', label: 'Green', preview: '#15803D' },
                              { hex: '#D97706', label: 'Amber', preview: '#D97706' },
                              { hex: '#6D28D9', label: 'Violet', preview: '#6D28D9' },
                              { hex: '#0F172A', label: 'Obsidian', preview: '#0F172A' },
                            ]
                          : venueColorTarget === 'crease'
                          ? [
                              { hex: '', label: 'Auto', preview: analytics.arenaColors.courtPaintColor },
                              { hex: '#DC2626', label: 'Red', preview: '#DC2626' },
                              { hex: '#2563EB', label: 'Blue', preview: '#2563EB' },
                              { hex: '#059669', label: 'Emerald', preview: '#059669' },
                              { hex: '#EA580C', label: 'Orange', preview: '#EA580C' },
                              { hex: '#CA8A04', label: 'Gold', preview: '#CA8A04' },
                              { hex: '#7C3AED', label: 'Purple', preview: '#7C3AED' },
                              { hex: '#1E293B', label: 'Navy', preview: '#1E293B' },
                            ]
                          : [
                              {
                                hex: '',
                                label: 'Auto',
                                preview:
                                  ARENA_INTERIOR_PRESETS[previewArenaInterior]?.emptySeatHex || '#2B3A54',
                              },
                              { hex: analytics.clubColor, label: 'Club', preview: analytics.clubColor },
                              { hex: '#1E3A8A', label: 'Cobalt', preview: '#1E3A8A' },
                              { hex: '#991B1B', label: 'Burgundy', preview: '#991B1B' },
                              { hex: '#14532D', label: 'Forest', preview: '#14532D' },
                              { hex: '#334155', label: 'Graphite', preview: '#334155' },
                              { hex: '#92400E', label: 'Oak', preview: '#92400E' },
                              { hex: '#0F172A', label: 'Jet', preview: '#0F172A' },
                            ];
                      const currentVal =
                        venueColorTarget === 'apron'
                          ? previewArenaCustom.apronColorOverride || ''
                          : venueColorTarget === 'crease'
                          ? previewArenaCustom.creaseColorOverride || ''
                          : previewArenaCustom.seatColorOverride || '';

                      return (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {palette.map((swatch) => {
                            const isSelected = currentVal === swatch.hex;
                            return (
                              <button
                                key={`${venueColorTarget}-${swatch.label}`}
                                type="button"
                                data-testid={`${venueColorTarget}-swatch-${swatch.label.toLowerCase()}`}
                                onClick={() => {
                                  if (venueColorTarget === 'apron') {
                                    handleStageArenaCustom({
                                      apronColorOverride: swatch.hex,
                                    });
                                  } else if (venueColorTarget === 'crease') {
                                    handleStageArenaCustom({
                                      creaseColorOverride: swatch.hex,
                                    });
                                  } else {
                                    handleStageArenaCustom({
                                      seatColorOverride: swatch.hex,
                                    });
                                  }
                                }}
                                className={`min-h-[42px] px-3 py-2 rounded-[14px] border text-left transition cursor-pointer flex items-center gap-2 ${
                                  isSelected
                                    ? 'bg-[#18191F] text-white border-[#18191F]'
                                    : 'bg-[#F6F5F1] hover:bg-[#ECEAE3] text-[#14161D] border-transparent'
                                }`}
                              >
                                <span
                                  className={`w-3.5 h-3.5 rounded-full border shrink-0 ${
                                    isSelected ? 'border-white/50' : 'border-black/20'
                                  }`}
                                  style={{ backgroundColor: swatch.preview }}
                                />
                                <span className="text-[12px] font-semibold truncate">
                                  {swatch.label}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>
                )}

                {/* ROOF */}
                {venueCustomTab === 'roof' && (
                  <div className="grid grid-cols-2 gap-2">
                    {ARENA_ROOF_OPTIONS.map((opt) => {
                      const isSelected = (previewArenaCustom.roofOverride || 'auto') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            handleStageArenaCustom({ roofOverride: opt.id as ArenaRoofOverrideId })
                          }
                          className={`p-3.5 rounded-[16px] border text-left transition cursor-pointer flex flex-col justify-between gap-1.5 min-h-[72px] ${
                            isSelected
                              ? 'bg-[#18191F] text-white border-[#18191F]'
                              : 'bg-[#F6F5F1] hover:bg-[#ECEAE3] text-[#14161D] border-transparent'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13px] font-bold truncate">{opt.label}</span>
                            {isSelected && (
                              <i aria-hidden="true" className="fas fa-check text-white text-[10px]" />
                            )}
                          </div>
                          <span
                            className={`text-[11px] leading-snug truncate ${
                              isSelected ? 'text-white/75' : 'text-[#525866]'
                            }`}
                          >
                            {opt.subtitle}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* LIGHTS */}
                {venueCustomTab === 'lights' && (
                  <div className="grid grid-cols-2 gap-2">
                    {ARENA_LIGHTING_OPTIONS.map((opt) => {
                      const isSelected = (previewArenaCustom.lightingPreset || 'auto') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            handleStageArenaCustom({
                              lightingPreset: opt.id as ArenaLightingPresetId,
                            })
                          }
                          className={`p-3.5 rounded-[16px] border text-left transition cursor-pointer flex flex-col justify-between gap-1.5 min-h-[72px] ${
                            isSelected
                              ? 'bg-[#18191F] text-white border-[#18191F]'
                              : 'bg-[#F6F5F1] hover:bg-[#ECEAE3] text-[#14161D] border-transparent'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13px] font-bold truncate">{opt.label}</span>
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-white/40 shrink-0"
                              style={{ backgroundColor: opt.swatch }}
                            />
                          </div>
                          <span
                            className={`text-[11px] leading-snug truncate ${
                              isSelected ? 'text-white/75' : 'text-[#525866]'
                            }`}
                          >
                            {opt.subtitle}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* BOARD */}
                {venueCustomTab === 'board' && (
                  <div className="grid grid-cols-2 gap-2">
                    {ARENA_BOARD_OPTIONS.map((opt) => {
                      const isSelected = (previewArenaCustom.boardStyle || 'auto') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            handleStageArenaCustom({ boardStyle: opt.id as ArenaBoardStyleId })
                          }
                          className={`p-3.5 rounded-[16px] border text-left transition cursor-pointer flex flex-col justify-between gap-1.5 min-h-[72px] ${
                            isSelected
                              ? 'bg-[#18191F] text-white border-[#18191F]'
                              : 'bg-[#F6F5F1] hover:bg-[#ECEAE3] text-[#14161D] border-transparent'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13px] font-bold truncate">{opt.label}</span>
                            {isSelected && (
                              <i aria-hidden="true" className="fas fa-check text-white text-[10px]" />
                            )}
                          </div>
                          <span
                            className={`text-[11px] leading-snug truncate ${
                              isSelected ? 'text-white/75' : 'text-[#525866]'
                            }`}
                          >
                            {opt.subtitle}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* EXTRAS / FEATURES */}
                {venueCustomTab === 'features' && (
                  <div
                    role="group"
                    aria-label="Toggle Arena Interior & Broadcast Features"
                    className="grid grid-cols-2 sm:grid-cols-3 gap-2"
                  >
                    {(
                      [
                        { key: 'filledCorners', label: 'Filled Corners' },
                        { key: 'vipSuites', label: 'VIP Suites' },
                        { key: 'pressSeats', label: 'Press Seats' },
                        { key: 'centerJumbotron', label: 'Center Jumbotron' },
                        { key: 'standingTerrace', label: 'Standing Terrace' },
                      ] as const
                    ).map((feat) => {
                      const isLockedBuiltIn =
                        feat.key === 'filledCorners' && activeBowlCompat.filledCornersLocked;
                      const isEnabled = isLockedBuiltIn ? true : previewArenaFeatures[feat.key];
                      return (
                        <button
                          key={feat.key}
                          type="button"
                          aria-pressed={isEnabled}
                          aria-disabled={isLockedBuiltIn}
                          disabled={isLockedBuiltIn}
                          data-testid={`feature-toggle-${feat.key}`}
                          title={
                            isLockedBuiltIn
                              ? '360° wrap bowls include seamless filled corners automatically.'
                              : undefined
                          }
                          onClick={() => {
                            if (!isLockedBuiltIn) handleStageArenaFeature(feat.key);
                          }}
                          className={`px-3.5 py-2.5 rounded-[14px] border text-left transition flex items-center justify-between gap-1.5 min-h-[44px] ${
                            isLockedBuiltIn
                              ? 'bg-[#ECEAE3] text-[#525866] border-transparent cursor-default'
                              : isEnabled
                              ? 'bg-[#18191F] text-white border-[#18191F] cursor-pointer'
                              : 'bg-[#F6F5F1] hover:bg-[#ECEAE3] text-[#14161D] border-transparent cursor-pointer'
                          }`}
                        >
                          <span className="text-[12px] font-semibold truncate">{feat.label}</span>
                          <span
                            className={`text-[10.5px] font-semibold shrink-0 ${
                              isLockedBuiltIn
                                ? 'text-[#525866]'
                                : isEnabled
                                ? 'text-emerald-300'
                                : 'text-[#686D7B]'
                            }`}
                          >
                            {isLockedBuiltIn ? '360°' : isEnabled ? 'On' : 'Off'}
                          </span>
                        </button>
                      );
                    })}
                    {(
                      [
                        { key: 'showBroadcastCrew', label: 'TV Broadcast Crew' },
                        { key: 'showRafterBanners', label: 'Rafter Banners' },
                        { key: 'showCrowdFlags', label: 'Crowd Flags' },
                        { key: 'showTierRibbons', label: 'LED Ribbons' },
                      ] as const
                    ).map((atmo) => {
                      const isEnabled = previewArenaCustom[atmo.key] !== false;
                      return (
                        <button
                          key={atmo.key}
                          type="button"
                          aria-pressed={isEnabled}
                          data-testid={`feature-toggle-${atmo.key}`}
                          onClick={() => handleStageArenaCustom({ [atmo.key]: !isEnabled })}
                          className={`px-3.5 py-2.5 rounded-[14px] border text-left transition cursor-pointer flex items-center justify-between gap-1.5 min-h-[44px] ${
                            isEnabled
                              ? 'bg-[#18191F] text-white border-[#18191F]'
                              : 'bg-[#F6F5F1] hover:bg-[#ECEAE3] text-[#14161D] border-transparent'
                          }`}
                        >
                          <span className="text-[12px] font-semibold truncate">{atmo.label}</span>
                          <span
                            className={`text-[10.5px] font-semibold shrink-0 ${
                              isEnabled ? 'text-emerald-300' : 'text-[#686D7B]'
                            }`}
                          >
                            {isEnabled ? 'On' : 'Off'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Instant-Save Confirmation Footer */}
              {venueSavedFlash && (
                <div
                  data-testid="venue-saved-indicator"
                  className="mt-auto pt-2.5 border-t border-black/[0.06] flex items-center justify-between text-[11.5px] font-semibold text-emerald-700"
                >
                  <span>Changes saved to your club arena</span>
                  <span className="text-[10.5px] text-[#525866] font-medium">Synced to Matchday</span>
                </div>
              )}
            </section>
          </div>

          {/* =============================================================== */}
          {/* RIGHT COLUMN (3 cols): Fan Strategy + Arena Naming Rights       */}
          {/* =============================================================== */}
          <div className="contents lg:col-span-3 lg:flex lg:flex-col lg:gap-4 lg:h-full">
            {/* BOX R1: FAN STRATEGY & MATCHDAY RITUALS */}
            <section
              aria-label="Fan Strategy"
              data-testid="fan-strategy-card"
              className={`max-lg:order-3 courtside-card p-5 flex flex-col gap-3 ${
                venueSubTab !== 'fans' ? 'max-md:hidden' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1 rounded-full bg-[#F3F1EC] p-0.5 text-[11px] font-bold">
                  <button
                    type="button"
                    data-testid="venue-strategy-tab"
                    onClick={() => setVenueIdentityTab('strategy')}
                    className={`px-2.5 py-1 rounded-full transition cursor-pointer ${
                      venueIdentityTab === 'strategy'
                        ? 'bg-[#18191F] text-white'
                        : 'text-[#525866] hover:text-[#14161D]'
                    }`}
                  >
                    Fan Strategy
                  </button>
                  <button
                    type="button"
                    data-testid="venue-rituals-tab"
                    onClick={() => setVenueIdentityTab('rituals')}
                    className={`px-2.5 py-1 rounded-full transition cursor-pointer ${
                      venueIdentityTab === 'rituals'
                        ? 'bg-[#18191F] text-white'
                        : 'text-[#525866] hover:text-[#14161D]'
                    }`}
                  >
                    Rituals
                  </button>
                </div>
                {(() => {
                  const ritualOvr = evaluateMatchdayRituals(
                    resolveMatchdayRituals(state.club?.matchdayRituals),
                    state.club?.stadium || 3000,
                    state.club?.tier || 1,
                    country
                  ).ovrBonus;
                  const activeDelta = venueIdentityTab === 'rituals' ? ritualOvr : venueAtm.totalOvrDelta;
                  const activeStr =
                    venueIdentityTab === 'rituals'
                      ? `+${ritualOvr.toFixed(2)} OVR`
                      : totalOvrStr;
                  return (
                    <span
                      className={`text-[12.5px] font-extrabold tabular-nums shrink-0 ${
                        activeDelta > 0
                          ? 'text-[#15803D]'
                          : activeDelta < 0
                          ? 'text-[#C83232]'
                          : 'text-[#14161D]'
                      }`}
                    >
                      {activeStr}
                    </span>
                  );
                })()}
              </div>

              {venueIdentityTab === 'strategy' ? (
                <div
                  role="radiogroup"
                  aria-label="Select Fan Strategy"
                  className="flex flex-col gap-2"
                >
                  {(
                    [
                      {
                        key: 'balanced',
                        label: 'Balanced Bowl',
                        stats: [
                          { text: 'Steady Gate & Fill', tone: 'neutral' as const },
                        ],
                      },
                      {
                        key: 'ultras',
                        label: 'Home Fortress',
                        stats: [
                          { text: '+2 OVR', tone: 'pos' as const },
                          { text: '+15% Crowd', tone: 'pos' as const },
                          { text: '-6% Ticket', tone: 'neg' as const },
                        ],
                      },
                      {
                        key: 'community',
                        label: 'Community & Family',
                        stats: [
                          { text: '+25% Fans', tone: 'pos' as const },
                          { text: '+8% Crowd', tone: 'pos' as const },
                        ],
                      },
                      {
                        key: 'corporate',
                        label: 'Courtside & VIP',
                        stats: [
                          { text: '+20% Ticket', tone: 'pos' as const },
                          { text: '-12% Crowd', tone: 'neg' as const },
                          { text: '-1 OVR', tone: 'neg' as const },
                        ],
                      },
                    ] as const
                  ).map((item) => {
                    const isActive = activeFanStrategy === item.key;
                    const syn = evaluateFanPhilosophySynergy(item.key, state.tactic);
                    const synDelta = `${syn.synergyOvr > 0 ? '+' : ''}${syn.synergyOvr.toFixed(1)}`;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        role="radio"
                        aria-checked={isActive}
                        onClick={() => useGameStore.getState().setFanStrategy(item.key)}
                        className={`px-3 py-2.5 rounded-[15px] border text-left transition cursor-pointer flex flex-col gap-1 touch-manipulation ${
                          isActive
                            ? 'bg-white border-[#18191F] ring-1 ring-[#18191F]/15 shadow-[0_6px_16px_rgba(20,22,29,0.07)]'
                            : 'bg-[#F6F5F1] hover:bg-[#ECEAE3] border-transparent'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12.5px] font-bold text-[#14161D] leading-tight">
                            {item.label}
                          </span>
                          <span
                            aria-hidden="true"
                            className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 transition ${
                              isActive
                                ? 'bg-[#18191F] text-white'
                                : 'border border-black/[0.18] bg-white'
                            }`}
                          >
                            {isActive && <i className="fas fa-check text-[8px]" />}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] font-semibold tabular-nums leading-snug">
                          {item.stats.map((st, idx) => (
                            <React.Fragment key={st.text}>
                              {idx > 0 && <span className="text-[#9CA3AF]" aria-hidden="true">·</span>}
                              <span
                                className={
                                  st.tone === 'pos'
                                    ? 'text-[#15803D]'
                                    : st.tone === 'neg'
                                    ? 'text-[#C83232]'
                                    : 'text-[#525866]'
                                }
                              >
                                {st.text}
                              </span>
                            </React.Fragment>
                          ))}
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[10.5px] tabular-nums pt-0.5">
                          <span className="text-[#686D7B] truncate">
                            {state.tactic || 'Balanced 6-0'} fit
                          </span>
                          <span
                            className={`font-semibold shrink-0 ${
                              syn.synergyOvr > 0
                                ? 'text-[#15803D]'
                                : syn.synergyOvr < 0
                                ? 'text-[#C83232]'
                                : 'text-[#686D7B]'
                            }`}
                          >
                            {synDelta} · {syn.synergyLabel}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (() => {
                const rituals = resolveMatchdayRituals(state.club?.matchdayRituals);
                const impact = evaluateMatchdayRituals(
                  rituals,
                  state.club?.stadium || 3000,
                  state.club?.tier || 1,
                  country
                );
                return (
                  <div className="flex flex-col gap-2.5" data-testid="matchday-rituals-panel">
                    {/* Hallensprecher */}
                    <div className="flex flex-col gap-1">
                      <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#525866]">
                        Hallensprecher (Mic)
                      </span>
                      <div className="grid grid-cols-3 gap-1">
                        {ANNOUNCER_STYLES.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => useGameStore.getState().setMatchdayRituals({ announcerStyle: opt.id })}
                            className={`px-2 py-1.5 rounded-[11px] text-[10.5px] font-bold transition cursor-pointer truncate ${
                              rituals.announcerStyle === opt.id
                                ? 'bg-[#18191F] text-white'
                                : 'bg-[#F6F5F1] text-[#14161D] hover:bg-[#ECEAE3]'
                            }`}
                          >
                            {opt.shortLabel}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Goal Song / Horn (with audio preview) */}
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#525866]">
                          Goal Song &amp; Horn
                        </span>
                        <button
                          type="button"
                          onClick={() => playGoalHorn(0.85, rituals.goalSongStyle)}
                          className="text-[10.5px] font-bold text-[#14161D] hover:opacity-70 cursor-pointer"
                        >
                          ▶ Test Horn
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        {GOAL_SONG_STYLES.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            data-testid={`ritual-song-${opt.id}`}
                            onClick={() => {
                              useGameStore.getState().setMatchdayRituals({ goalSongStyle: opt.id });
                              playGoalHorn(0.7, opt.id);
                            }}
                            className={`px-2 py-1.5 rounded-[11px] text-[10.5px] font-bold transition cursor-pointer truncate ${
                              rituals.goalSongStyle === opt.id
                                ? 'bg-[#18191F] text-white'
                                : 'bg-[#F6F5F1] text-[#14161D] hover:bg-[#ECEAE3]'
                            }`}
                          >
                            {opt.shortLabel}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Klatschpappen */}
                    <div className="flex flex-col gap-1">
                      <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#525866]">
                        Klatschpappen Clappers
                      </span>
                      <div className="grid grid-cols-3 gap-1">
                        {KLATSCHPAPPEN_MODES.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            data-testid={`ritual-klatsch-${opt.id}`}
                            onClick={() => useGameStore.getState().setMatchdayRituals({ klatschpappenMode: opt.id })}
                            className={`px-2 py-1.5 rounded-[11px] text-[10.5px] font-bold transition cursor-pointer truncate ${
                              rituals.klatschpappenMode === opt.id
                                ? 'bg-[#18191F] text-white'
                                : 'bg-[#F6F5F1] text-[#14161D] hover:bg-[#ECEAE3]'
                            }`}
                          >
                            {opt.shortLabel}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Drum / Brass Section */}
                    <div className="flex flex-col gap-1">
                      <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#525866]">
                        Drum &amp; Brass Block
                      </span>
                      <div className="grid grid-cols-3 gap-1">
                        {DRUM_SECTION_MODES.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              useGameStore.getState().setMatchdayRituals({ drumSection: opt.id });
                              if (opt.id !== 'none') playDefenseDrumPulse(0.65);
                            }}
                            className={`px-2 py-1.5 rounded-[11px] text-[10.5px] font-bold transition cursor-pointer truncate ${
                              rituals.drumSection === opt.id
                                ? 'bg-[#18191F] text-white'
                                : 'bg-[#F6F5F1] text-[#14161D] hover:bg-[#ECEAE3]'
                            }`}
                          >
                            {opt.shortLabel}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Live Impact Strip */}
                    <div className="mt-0.5 px-3 py-2 rounded-[13px] bg-[#F6F5F1] flex items-center justify-between gap-2 text-[10.5px] font-semibold tabular-nums">
                      <span className="text-[#15803D]">
                        +{impact.ovrBonus.toFixed(2)} OVR · +{impact.crowdNoiseBoostPct}% Noise
                      </span>
                      <span className="text-[#14161D] truncate">
                        {impact.annualKlatschRevenue > 0
                          ? `+${formatMoney(impact.annualKlatschRevenue, country)}/yr`
                          : impact.summaryTag}
                      </span>
                    </div>
                  </div>
                );
              })()}
            </section>

            {/* BOX R2: ARENA NAMING RIGHTS (SINGLE SOURCE OF TRUTH) */}
            <section
              aria-label="Arena Naming Rights Auction"
              data-testid="arena-naming-auction"
              className={`max-lg:order-6 courtside-card p-5 flex flex-col justify-between gap-3 lg:flex-1 ${
                venueSubTab !== 'fans' ? 'max-md:hidden' : ''
              }`}
            >
              <div className="flex flex-col gap-3">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-[15px] font-bold text-[#14161D] tracking-tight">
                      Arena Naming
                    </h3>
                    <p className="text-[11px] text-[#525866] truncate mt-0.5">
                      {activeNaming
                        ? `${activeNaming.arenaName} · ${formatMoney(activeNaming.annualPayout, country)}/yr`
                        : `Current: ${analytics.arenaName}`}
                    </p>
                  </div>
                  <span
                    className={`text-[11px] font-semibold tabular-nums shrink-0 ${
                      activeNaming ? 'text-[#15803D]' : 'text-[#525866]'
                    }`}
                  >
                    {activeNaming ? `${activeNaming.yearsRemaining}y left` : '3 bids'}
                  </span>
                </div>

                <div className="flex flex-col gap-2">
                  {arenaNamingOffers.map((offer) => {
                    const isCurrentDeal =
                      state.namingRightsDeal?.arenaName === offer.arenaName &&
                      (state.namingRightsDeal?.yearsRemaining || 0) > 0;
                    const tierShort =
                      offer.tier === 'regional'
                        ? 'Regional'
                        : offer.tier === 'commercial'
                        ? 'Blue-Chip'
                        : 'Megacorp';
                    const annualShown =
                      isCurrentDeal && state.namingRightsDeal
                        ? state.namingRightsDeal.annualPayout
                        : offer.annualPayout;
                    return (
                      <div
                        key={offer.id}
                        className={`rounded-[15px] p-3 border flex flex-col gap-2 transition ${
                          isCurrentDeal
                            ? 'bg-white border-[#18191F] ring-1 ring-[#18191F]/15 shadow-[0_6px_16px_rgba(20,22,29,0.07)]'
                            : 'bg-[#F6F5F1] border-transparent'
                        }`}
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-[12.5px] font-bold text-[#14161D] truncate">
                            {offer.arenaName}
                          </span>
                          <span
                            className={`text-[10.5px] font-bold tabular-nums shrink-0 ${
                              offer.ultrasMoraleDelta >= 0 ? 'text-[#15803D]' : 'text-[#C83232]'
                            }`}
                          >
                            {offer.ultrasMoraleDelta >= 0 ? `+${offer.ultrasMoraleDelta}` : offer.ultrasMoraleDelta} Morale
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 text-[11px] tabular-nums leading-tight">
                            <span className="font-extrabold text-[#15803D] block">
                              +{formatMoney(annualShown, country)}/yr
                            </span>
                            <span className="text-[10px] text-[#686D7B] block truncate">
                              {tierShort} · {formatMoney(offer.upfrontBonus, country)} upfront
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={isCurrentDeal}
                            data-testid={`naming-offer-${offer.tier}`}
                            onClick={() => handleSignNamingOffer(offer)}
                            className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-semibold transition touch-manipulation whitespace-nowrap ${
                              isCurrentDeal
                                ? 'bg-[#ECEAE3] text-[#525866] cursor-default'
                                : 'bg-[#18191F] hover:bg-[#2A2D37] text-white cursor-pointer'
                            }`}
                          >
                            {isCurrentDeal ? 'Active' : 'Sign 3y'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                data-testid="preserve-arena-name-btn"
                onClick={handlePreserveArenaName}
                className="w-full min-h-[38px] px-3 py-2 rounded-full border border-black/[0.1] bg-white hover:bg-[#F6F5F1] text-[#14161D] text-[11px] font-semibold transition cursor-pointer touch-manipulation whitespace-nowrap"
              >
                {activeNaming
                  ? 'Restore Historic Name (+4 Morale)'
                  : 'Preserve Historic Name (+4 Morale)'}
              </button>
            </section>
          </div>
        </div>
        );
      })()}

      {/* ===================================================================== */}
      {/* TAB 5: BOARD (3D BOARDROOM + 6 EXECUTIVE CARDS + CLUB STUDIO)         */}
      {/* ===================================================================== */}
      {activeTab === 'board' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4 items-stretch">
          {renderMobileSubMenu(
            'Board sections',
            [
              { id: 'mandate', label: 'Mandate' },
              { id: 'manager', label: 'Manager' },
              { id: 'heritage', label: 'Heritage' },
            ],
            boardSubTab,
            setBoardSubTab,
            'board'
          )}
          {/* LEFT COLUMN: 1. Manager Overview + 2. Board Vision */}
          <div className="contents lg:col-span-3 lg:flex lg:flex-col lg:gap-4 lg:h-full">
            {/* BOX 1: MANAGER OVERVIEW (MATCHES REFERENCE SCREENSHOT 1) */}
            <section
              aria-label="Manager Overview"
              className={`max-lg:order-2 courtside-card p-5 flex flex-col gap-3.5 ${
                boardSubTab !== 'manager' ? 'max-md:hidden' : ''
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-[15px] font-bold text-[#14161D] tracking-tight">
                  Manager Overview
                </h3>
                <span className="text-[11px] font-medium text-[#525866] tabular-nums shrink-0">
                  Yr {state.year}
                </span>
              </div>

              <div className="flex flex-col -mt-1">
                <span className="text-[18px] font-extrabold text-[#14161D] tracking-tight truncate">
                  {state.managerName || 'General Manager'}
                </span>
                <span className="text-[12px] text-[#525866] mt-0.5 tabular-nums">
                  {analytics.coachSummary.completedSeasonsAtClub === 0
                    ? 'Season 1 (Inaugural)'
                    : `${analytics.coachSummary.completedSeasonsAtClub} ${
                        analytics.coachSummary.completedSeasonsAtClub === 1 ? 'season' : 'seasons'
                      } managed`}{' '}
                  · {state.totals?.trophies || 0}{' '}
                  {(state.totals?.trophies || 0) === 1 ? 'trophy' : 'trophies'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onOpenSkills}
                  className="bg-[#F6F5F1] hover:bg-[#ECEAE3] rounded-[18px] px-3.5 py-3 text-left transition cursor-pointer flex flex-col justify-between gap-1.5"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#525866]">
                      GM Points
                    </span>
                    <span aria-hidden="true" className="text-[11px] text-[#686D7B]">
                      →
                    </span>
                  </div>
                  <span className="text-[20px] font-extrabold text-[#14161D] tabular-nums leading-none">
                    {state.skillPoints || 0}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onShowImpact}
                  className="bg-[#F6F5F1] hover:bg-[#ECEAE3] rounded-[18px] px-3.5 py-3 text-left transition cursor-pointer flex flex-col justify-between gap-1.5"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#525866]">
                      Shields
                    </span>
                    <span aria-hidden="true" className="text-[11px] text-[#686D7B]">
                      →
                    </span>
                  </div>
                  <span className="text-[20px] font-extrabold text-[#14161D] tabular-nums leading-none">
                    {analytics.executiveRatings.immunityShields}
                  </span>
                </button>
              </div>

              <div className="flex flex-col gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={onOpenProfile}
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-full bg-[#18191F] hover:bg-[#2A2D37] text-white text-xs font-semibold flex items-center justify-between gap-2 shadow-[0_6px_16px_rgba(20,22,29,0.18)] transition cursor-pointer touch-manipulation whitespace-nowrap"
                >
                  <span>Full Manager Profile</span>
                  <span aria-hidden="true">→</span>
                </button>
                <button
                  type="button"
                  onClick={onRetire}
                  className="w-full min-h-[40px] py-2 px-4 rounded-full bg-[#FFF7F7] hover:bg-[#FEE2E2] border border-[#FECACA] text-[#C83232] text-xs font-semibold transition cursor-pointer touch-manipulation whitespace-nowrap"
                >
                  Resign Post
                </button>
              </div>
            </section>

            {/* BOX 2: BOARD VISION (MATCHES REFERENCE SCREENSHOT 1) */}
            <section
              aria-label="Board Vision"
              className={`max-lg:order-3 courtside-card p-5 flex flex-col justify-between gap-3.5 lg:flex-1 ${
                boardSubTab !== 'mandate' ? 'max-md:hidden' : ''
              }`}
            >
              <div className="flex flex-col gap-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-[15px] font-bold text-[#14161D] tracking-tight">
                    Board Vision
                  </h3>
                  <span className="text-[11px] font-medium text-[#525866] tabular-nums shrink-0">
                    {boardRoadmapSummary.yearProgressLabel}
                  </span>
                </div>

                <div className="text-[13px] font-bold text-[#14161D] -mt-1 leading-snug">
                  {boardRoadmapSummary.title}
                </div>

                <div className="flex flex-col gap-2">
                  {boardRoadmapSummary.goals.length > 0 ? (
                    boardRoadmapSummary.goals.map((goal) => (
                      <button
                        key={goal.id}
                        type="button"
                        onClick={onOpenRoadmap}
                        className="w-full text-left bg-[#F6F5F1] hover:bg-[#ECEAE3] rounded-[16px] px-3.5 py-2.5 transition cursor-pointer"
                      >
                        <div className="text-[12px] font-semibold text-[#14161D] leading-snug">
                          {goal.title}
                        </div>
                        <div className="text-[11px] text-[#525866] mt-0.5 tabular-nums">
                          Progress: {goal.progressLabel}
                        </div>
                      </button>
                    ))
                  ) : (
                    <button
                      type="button"
                      onClick={onOpenBoardExpectations}
                      className="w-full text-left bg-[#F6F5F1] hover:bg-[#ECEAE3] rounded-[16px] px-3.5 py-2.5 transition cursor-pointer"
                    >
                      <div className="text-[12px] font-semibold text-[#14161D] leading-snug">
                        {state.boardExpectation || `Finish Top ${state.boardTargetPos || 8}`}
                      </div>
                      <div className="text-[11px] text-[#525866] mt-0.5 tabular-nums">
                        Mandate · Top {state.boardTargetPos || 8}
                      </div>
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-black/[0.06] text-[11px]">
                <button
                  type="button"
                  onClick={onOpenRoadmap}
                  className="font-semibold text-[#14161D] hover:underline cursor-pointer"
                >
                  Open Roadmap →
                </button>
                <button
                  type="button"
                  onClick={onOpenClubProfile}
                  className="font-semibold text-[#525866] hover:text-[#14161D] cursor-pointer"
                >
                  Club Heritage
                </button>
              </div>
            </section>
          </div>

          {/* CENTER COLUMN: 3D Boardroom Table + Bottom Pair (Club Impact & Media Strategy) */}
          <div className="contents lg:col-span-6 lg:flex lg:flex-col lg:gap-4 lg:h-full">
            <div
              className={`max-lg:order-1 md:max-lg:col-span-2 w-full ${
                boardSubTab !== 'mandate' ? 'max-md:hidden' : ''
              }`}
            >
              <BoardroomTableCard
                club={state.club}
                clubFullName={analytics.clubFullName}
                clubShortName={analytics.clubShortName}
                clubId={analytics.clubId}
                clubColor={analytics.clubColor}
                clubColor2={analytics.clubColor2}
                clubLogo={analytics.clubLogo}
                clubFallbackLogo={analytics.clubFallbackLogo}
                managerName={state.managerName || 'General Manager'}
                archetype={analytics.coachSummary.gmArchetype}
                skillPoints={state.skillPoints || 0}
                impactScore={analytics.executiveRatings.impactScore}
                boardConfidence={boardRoadmapSummary.confidence}
                immunityShields={analytics.executiveRatings.immunityShields}
                reputation={analytics.executiveRatings.reputation}
                mediaScore={mediaScore}
                trophyTotal={analytics.trophyCollection.clubTotal}
                signedSponsorCount={activeSponsorBrands.length}
                completedGoals={boardRoadmapSummary.completedGoals}
                totalGoals={boardRoadmapSummary.totalGoals}
                onOpenBoardExpectations={onOpenBoardExpectations}
                onOpenImpact={onShowImpact}
                onOpenRoadmap={onOpenRoadmap}
                onOpenProfile={onOpenProfile}
              />
            </div>

            <div className="contents lg:grid lg:grid-cols-2 lg:gap-4 lg:flex-1 items-stretch">
              {/* BOX 3: CLUB IMPACT (MATCHES REFERENCE SCREENSHOT 1) */}
              <section
                aria-label="Club Impact"
                className={`max-lg:order-4 courtside-card p-5 flex flex-col justify-between gap-4 h-full ${
                  boardSubTab !== 'mandate' ? 'max-md:hidden' : ''
                }`}
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-[15px] font-bold text-[#14161D] tracking-tight">
                      Board Trust &amp; Impact
                    </h3>
                    <span className="text-[13px] font-extrabold text-[#14161D] tabular-nums">
                      {boardRoadmapSummary.confidence}%
                    </span>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-[11px] font-medium text-[#525866] tabular-nums">
                      <span>Board Confidence</span>
                      <span>Club Impact {analytics.executiveRatings.impactScore}/100</span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[#EFECE5] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#18191F] transition-all duration-300"
                        style={{
                          width: `${Math.min(100, Math.max(0, boardRoadmapSummary.confidence))}%`,
                        }}
                      />
                    </div>
                  </div>

                  <p className="text-[12px] text-[#525866] leading-relaxed">
                    Sustained winning seasons, European runs, and fiscal discipline strengthen ownership trust.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onShowImpact}
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-full bg-[#18191F] hover:bg-[#2A2D37] text-white text-xs font-semibold flex items-center justify-between gap-2 shadow-[0_6px_16px_rgba(20,22,29,0.18)] transition cursor-pointer touch-manipulation whitespace-nowrap"
                >
                  <span>Impact &amp; Boardroom</span>
                  <span aria-hidden="true">→</span>
                </button>
              </section>

              {/* BOX 4: MEDIA STRATEGY (MATCHES REFERENCE SCREENSHOT 1) */}
              <section
                aria-label="Media Strategy"
                className={`max-lg:order-5 courtside-card p-5 flex flex-col justify-between gap-4 h-full ${
                  boardSubTab !== 'mandate' ? 'max-md:hidden' : ''
                }`}
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-[15px] font-bold text-[#14161D] tracking-tight">
                      Media Strategy
                    </h3>
                    <span className="text-[12px] font-semibold text-[#525866] tabular-nums">
                      {mediaScore}/100
                    </span>
                  </div>

                  <div className="bg-[#F6F5F1] rounded-[18px] px-4 py-3">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#525866] block">
                      Press Temperature
                    </span>
                    <span
                      className={`text-[18px] font-extrabold block mt-0.5 leading-tight ${
                        mediaScore >= 68
                          ? 'text-[#C83232]'
                          : mediaScore >= 45
                          ? 'text-[#DF642A]'
                          : 'text-[#14161D]'
                      }`}
                    >
                      {mediaStatusLabel}
                    </span>
                  </div>

                  {(() => {
                    const topPress = buildMilestonePressNarratives({
                      clubName: state.club?.name,
                      arenaName: (state as any).arenaName || state.club?.arenaName || `${state.club?.name || 'Club'} Arena`,
                      stadiumCap: state.club?.stadium,
                      tier: state.club?.tier,
                      currentYear: state.year,
                      consecutiveTitles: state.consecutiveTitles,
                      history: state.history,
                      universeMovements: state.universeMovements,
                      rivalClubName: (state as any).rivalClubName,
                      boardTargetPos: state.boardTargetPos,
                    })[0];
                    if (!topPress) {
                      return (
                        <p className="text-[12px] text-[#525866] leading-relaxed">
                          Manage front-office press briefings, narratives, and mid-season media pressure moments.
                        </p>
                      );
                    }
                    return (
                      <div className="space-y-1">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#DF642A]">
                          {topPress.tag}
                        </div>
                        <p className="text-[12px] font-semibold text-[#14161D] leading-snug">
                          {topPress.headline}
                        </p>
                        <p className="text-[11px] text-[#525866] leading-relaxed">
                          {topPress.subline}
                        </p>
                      </div>
                    );
                  })()}
                </div>

                <button
                  type="button"
                  onClick={onOpenPressRoom}
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-full bg-[#18191F] hover:bg-[#2A2D37] text-white text-xs font-semibold flex items-center justify-between gap-2 shadow-[0_6px_16px_rgba(20,22,29,0.18)] transition cursor-pointer touch-manipulation whitespace-nowrap"
                >
                  <span>Press &amp; Pressure Hub</span>
                  <span aria-hidden="true">→</span>
                </button>
              </section>
            </div>
          </div>

          {/* RIGHT COLUMN: 5. Manager Skills + 6. Job Market & Offers */}
          <div className="contents lg:col-span-3 lg:flex lg:flex-col lg:gap-4 lg:h-full">
            {/* BOX 5: MANAGER SKILLS (MATCHES REFERENCE SCREENSHOT 1) */}
            <section
              aria-label="Manager Skills"
              className={`max-lg:order-6 courtside-card p-5 flex flex-col justify-between gap-4 ${
                boardSubTab !== 'manager' ? 'max-md:hidden' : ''
              }`}
            >
              <div className="flex flex-col gap-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-[15px] font-bold text-[#14161D] tracking-tight">
                    Manager Skills
                  </h3>
                  <span className="text-[12px] font-semibold text-[#525866] tabular-nums">
                    {state.skillPoints || 0} MP
                  </span>
                </div>

                <div className="bg-[#F6F5F1] rounded-[18px] px-4 py-3">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#525866] block">
                    Active Perks
                  </span>
                  <span className="text-[18px] font-extrabold text-[#14161D] tabular-nums block mt-0.5 leading-tight">
                    {activeManagerSkills.length} Unlocked
                  </span>
                </div>

                <p className="text-[12px] text-[#525866] leading-relaxed">
                  Invest GM Points into youth scouting, contract negotiation, and tactical mastery ({activeManagerSkills.length}/{totalManagerSkillsCount}).
                </p>
              </div>

              <button
                type="button"
                onClick={onOpenSkills}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-full bg-[#18191F] hover:bg-[#2A2D37] text-white text-xs font-semibold flex items-center justify-between gap-2 shadow-[0_6px_16px_rgba(20,22,29,0.18)] transition cursor-pointer touch-manipulation whitespace-nowrap"
              >
                <span>Open GM Skill Tree</span>
                <span aria-hidden="true">→</span>
              </button>
            </section>

            {/* BOX 6: JOB MARKET & OFFERS (MATCHES REFERENCE SCREENSHOT 1) */}
            <section
              aria-label="Job Market & Offers"
              className={`max-lg:order-7 courtside-card p-5 flex flex-col justify-between gap-4 lg:flex-1 ${
                boardSubTab !== 'manager' ? 'max-md:hidden' : ''
              }`}
            >
              <div className="flex flex-col gap-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-[15px] font-bold text-[#14161D] tracking-tight">
                    Job Market &amp; Offers
                  </h3>
                  <span className="text-[11px] font-semibold text-[#525866]">Open</span>
                </div>

                <div className="bg-[#F6F5F1] rounded-[18px] px-4 py-3">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#525866] block">
                    Career Standing
                  </span>
                  <span className="text-[17px] font-extrabold text-[#14161D] block mt-0.5 leading-tight">
                    {resolveBoardCareerStanding(
                      boardRoadmapSummary.confidence,
                      analytics.executiveRatings.impactScore
                    )}
                  </span>
                </div>

                <p className="text-[12px] text-[#525866] leading-relaxed">
                  Track open domestic &amp; international handball director posts across all European leagues (Rep {analytics.executiveRatings.reputation}/100).
                </p>
              </div>

              <button
                type="button"
                onClick={onOpenJobMarket}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-full bg-[#18191F] hover:bg-[#2A2D37] text-white text-xs font-semibold flex items-center justify-between gap-2 shadow-[0_6px_16px_rgba(20,22,29,0.18)] transition cursor-pointer touch-manipulation whitespace-nowrap"
              >
                <span>Explore Job Market</span>
                <span aria-hidden="true">→</span>
              </button>
            </section>
          </div>

          {/* FULL-WIDTH BOTTOM STUDIO: CLUB IDENTITY & KIT DESIGNER (MATCHES REFERENCE SCREENSHOT 1) */}
          <section
            aria-label="Club Identity and Kit Designer"
            data-testid="board-kits-commercial-panel"
            className={`max-lg:order-8 md:col-span-2 lg:col-span-12 courtside-card p-5 sm:p-6 ${
              boardSubTab !== 'heritage' ? 'max-md:hidden' : ''
            }`}
          >
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              {/* Left Info & Studio Buttons (5 cols) */}
              <div className="lg:col-span-5 flex flex-col gap-4 min-w-0">
                <div className="flex items-start gap-3.5 min-w-0">
                  <ClubLogo
                    club={state.club}
                    name={analytics.clubFullName}
                    clubId={analytics.clubId}
                    color={analytics.clubColor}
                    color2={analytics.clubColor2}
                    logo={analytics.clubLogo}
                    fallbackLogo={analytics.clubFallbackLogo}
                    className="w-11 h-11 rounded-full object-contain shrink-0 mt-0.5"
                  />
                  <div className="min-w-0">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#111319] text-white text-[9.5px] font-bold uppercase tracking-[0.12em]">
                      Club Studio · Official Kit
                    </span>
                    <h3 className="text-[19px] sm:text-[21px] font-extrabold text-[#14161D] tracking-tight mt-1.5 leading-tight">
                      Club Identity &amp; Kit Designer
                    </h3>
                    <p className="text-[12.5px] text-[#525866] mt-1 leading-relaxed">
                      {analytics.clubFullName} at {analytics.arenaName}. Customize matchday strips, technical kit makers, and commercial shirt partners.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenKitStudio?.('identity')}
                    data-testid="board-customize-club-btn"
                    className="min-h-[44px] px-4 py-2.5 rounded-full bg-[#F3F1EC] hover:bg-[#E7E4DC] text-[#14161D] text-xs font-semibold transition cursor-pointer whitespace-nowrap touch-manipulation"
                  >
                    Customize Club
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenKitStudio?.('kits')}
                    data-testid="board-open-kit-studio-btn"
                    className="min-h-[44px] px-4 py-2.5 rounded-full bg-[#111319] hover:bg-[#252834] text-white text-xs font-semibold transition cursor-pointer whitespace-nowrap touch-manipulation"
                  >
                    Open Kit Designer
                  </button>
                </div>

                {/* Compact Kit Maker & Sponsors Access Bar */}
                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-black/[0.06]">
                  <button
                    type="button"
                    onClick={() => onOpenKitStudio?.('makers')}
                    data-testid="board-open-kit-makers-btn"
                    className="flex items-center gap-2 px-3 py-2 rounded-[14px] bg-[#F6F5F1] hover:bg-[#ECEAE3] text-left transition cursor-pointer min-w-0"
                  >
                    <span
                      className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
                      style={{ backgroundColor: activeKitMaker.maker.accentHex }}
                    >
                      <KitMakerEmblem
                        markStyle={activeKitMaker.maker.markStyle}
                        color="#FFFFFF"
                        className="w-3.5 h-3.5"
                      />
                    </span>
                    <span className="min-w-0 flex flex-col leading-tight">
                      <span className="text-[9.5px] font-semibold uppercase tracking-wider text-[#525866]">
                        Kit Maker
                      </span>
                      <span className="text-[11px] font-bold text-[#14161D] truncate">
                        {activeKitMaker.displayName}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onShowSponsors(0)}
                    data-testid="board-open-sponsors-btn"
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-[14px] bg-[#F6F5F1] hover:bg-[#ECEAE3] text-left transition cursor-pointer min-w-0"
                  >
                    <span className="min-w-0 flex flex-col leading-tight">
                      <span className="text-[9.5px] font-semibold uppercase tracking-wider text-[#525866]">
                        Sponsors
                      </span>
                      <span className="text-[11px] font-bold text-[#14161D] truncate tabular-nums">
                        {activeSponsorBrands.length}/3 · {activeShirtSponsor?.brandName || 'Open Slot'}
                      </span>
                    </span>
                    <span aria-hidden="true" className="text-[11px] text-[#525866] shrink-0">
                      →
                    </span>
                  </button>
                </div>
              </div>

              {/* Right Side-by-Side Home Strip & Away Strip Cards (7 cols) */}
              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {(
                  [
                    {
                      key: 'home',
                      title: 'Home Strip',
                      kit: clubKits.home,
                      jerseyNumber: 10,
                    },
                    {
                      key: 'away',
                      title: 'Away Strip',
                      kit: clubKits.away,
                      jerseyNumber: 7,
                    },
                  ] as const
                ).map((strip) => {
                  const patternLabel =
                    KIT_PATTERN_LIST.find((p) => p.id === strip.kit.pattern)?.label ||
                    'Classic Solid';
                  return (
                    <button
                      key={strip.key}
                      type="button"
                      onClick={() => onOpenKitStudio?.('kits')}
                      className="group text-left rounded-[22px] bg-[#FAF9F6] hover:bg-[#F3F1EC] border border-black/[0.06] p-4 flex items-center gap-4 transition cursor-pointer"
                    >
                      <div className="w-[96px] sm:w-[106px] shrink-0 rounded-[16px] bg-white border border-black/[0.05] p-2 flex items-center justify-center shadow-2xs">
                        <KitJerseySvg
                          kit={strip.kit}
                          clubShortName={analytics.clubCode}
                          clubLogo={analytics.clubLogo}
                          kitMakerName={activeKitMaker.displayName}
                          kitMakerMark={activeKitMaker.maker.markStyle}
                          sponsorName={activeShirtSponsor?.brandName}
                          jerseyNumber={strip.jerseyNumber}
                          size="sm"
                        />
                      </div>
                      <div className="flex-1 min-w-0 space-y-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#686D7B] block">
                          {strip.title}
                        </span>
                        <div className="text-[15px] font-extrabold text-[#14161D] tracking-tight truncate">
                          {patternLabel}
                        </div>
                        <div className="text-[11px] text-[#525866] truncate">
                          Sponsor: {activeShirtSponsor?.brandName || 'No Shirt Sponsor'}
                        </div>
                        <div className="flex items-center gap-1.5 pt-1.5">
                          {[strip.kit.primary, strip.kit.secondary, strip.kit.accent].map(
                            (swatchHex, idx) => (
                              <span
                                key={idx}
                                className="w-3.5 h-3.5 rounded-full border border-black/15 shadow-2xs"
                                style={{ backgroundColor: swatchHex }}
                                title={swatchHex}
                              />
                            )
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* FULL-WIDTH ROW: EHF NATION COEFFICIENT & RIVALRY / ARENA FORTRESS RECORDS */}
          <div
            className={`max-lg:order-6 md:col-span-2 lg:col-span-12 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch ${
              boardSubTab !== 'heritage' ? 'max-md:hidden' : ''
            }`}
          >
            {/* EHF NATION COEFFICIENT & DYNAMIC EUROPEAN SLOTS */}
            <section
              aria-label="EHF Nation Coefficient"
              data-testid="ehf-coefficient-card"
              className="lg:col-span-6 courtside-card p-5 flex flex-col gap-3.5"
            >
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-bold text-[#14161D] tracking-tight">
                    EHF Nation Coefficient
                  </h3>
                  <p className="text-[11.5px] text-[#525866] mt-0.5 leading-snug">
                    5-year continental ranking. Deep Champions League &amp; European League runs lift your federation&apos;s allocation.
                  </p>
                </div>
                {userEhfNation && (
                  <span className="text-[11.5px] font-bold text-[#14161D] tabular-nums shrink-0">
                    #{userEhfNation.rank} {userEhfNation.country} · {userEhfNation.slots.clSlots} CL + {userEhfNation.slots.euroLeagueSlots} EL
                  </span>
                )}
              </div>

              <div className="overflow-x-auto -mx-1 px-1">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-black/[0.06] text-[10px] font-bold uppercase tracking-wider text-[#686D7B]">
                      <th className="py-1.5 pl-2 pr-1.5 w-7">#</th>
                      <th className="py-1.5 pr-2">Federation</th>
                      <th className="py-1.5 px-1.5 text-right">Pts</th>
                      <th className="hidden sm:table-cell py-1.5 px-2 text-right">Last Yr</th>
                      <th className="py-1.5 pl-1.5 pr-2 text-right">Berths</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.04] text-[12px] tabular-nums">
                    {(() => {
                      const topRows = ehfRankedNations.slice(0, 8);
                      const hasUserInTop = topRows.some((r) => r.country === country.toUpperCase());
                      const displayRows =
                        hasUserInTop || !userEhfNation ? topRows : [...topRows.slice(0, 7), userEhfNation];
                      return displayRows.map((row) => {
                        const isUserNation = row.country === country.toUpperCase();
                        return (
                          <tr
                            key={row.country}
                            className={isUserNation ? 'bg-[#F6F5F1] font-bold text-[#14161D]' : 'text-[#374151]'}
                          >
                            <td className="py-2 pl-2 pr-1.5 font-semibold text-[#525866]">{row.rank}</td>
                            <td className="py-2 pr-2">
                              <span className={isUserNation ? 'font-extrabold text-[#14161D]' : 'font-semibold'}>
                                {row.label}
                              </span>
                              <span className="text-[10.5px] text-[#686D7B] ml-1.5">{row.country}</span>
                            </td>
                            <td className="py-2 px-1.5 text-right font-bold text-[#14161D]">
                              {row.points.toFixed(1)}
                            </td>
                            <td
                              className={`hidden sm:table-cell py-2 px-2 text-right font-semibold ${
                                row.lastSeasonDelta > 0
                                  ? 'text-emerald-700'
                                  : row.lastSeasonDelta < 0
                                  ? 'text-rose-700'
                                  : 'text-[#686D7B]'
                              }`}
                            >
                              {row.lastSeasonDelta > 0
                                ? `+${row.lastSeasonDelta.toFixed(1)}`
                                : row.lastSeasonDelta < 0
                                ? row.lastSeasonDelta.toFixed(1)
                                : '—'}
                            </td>
                            <td className="py-2 pl-1.5 pr-2 text-right text-[11px] font-semibold text-[#525866] whitespace-nowrap">
                              {row.slots.clSlots} CL · {row.slots.euroLeagueSlots} EL
                            </td>
                          </tr>
                        );
                      });
                    })()}
                  </tbody>
                </table>
              </div>
            </section>

            {/* RIVALRY LEDGER & ARENA FORTRESS RECORDS */}
            <section
              aria-label="Rivalry Ledger and Arena Fortress"
              data-testid="club-legacy-records-card"
              className="lg:col-span-6 courtside-card p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex flex-col gap-3.5">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <h3 className="text-[16px] font-bold text-[#14161D] tracking-tight">
                      Rivalry Ledger &amp; Arena Fortress
                    </h3>
                    <p className="text-[11.5px] text-[#525866] mt-0.5 leading-snug">
                      Multi-season derby head-to-head, home cauldron records &amp; club silverware history.
                    </p>
                  </div>
                  <span className="text-[11.5px] font-bold text-[#14161D] shrink-0">
                    {clubLegacyRecords.fortress.fortressTier}
                  </span>
                </div>

                {/* Derby H2H + Arena Fortress Summary */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-[18px] bg-[#FAF9F6] border border-black/[0.06] p-3.5 flex flex-col gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#686D7B]">
                      {clubLegacyRecords.rivalry.derbyName}
                    </span>
                    <div className="text-[14px] font-extrabold text-[#14161D] truncate">
                      vs {clubLegacyRecords.rivalry.rivalName}
                    </div>
                    <div className="flex items-baseline justify-between gap-2 pt-1 tabular-nums">
                      <span className="text-[20px] font-extrabold text-[#14161D] leading-none">
                        {clubLegacyRecords.rivalry.wins}–{clubLegacyRecords.rivalry.draws}–{clubLegacyRecords.rivalry.losses}
                      </span>
                      <span className="text-[11px] font-semibold text-[#525866]">
                        {clubLegacyRecords.rivalry.dominanceLabel}
                      </span>
                    </div>
                    <span className="text-[10.5px] text-[#686D7B]">
                      All-time Derby W–D–L ({clubLegacyRecords.rivalry.totalClashes} played)
                    </span>
                  </div>

                  <div className="rounded-[18px] bg-[#FAF9F6] border border-black/[0.06] p-3.5 flex flex-col gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#686D7B] truncate">
                      {clubLegacyRecords.fortress.arenaName}
                    </span>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 pt-0.5 tabular-nums">
                      <div>
                        <span className="text-[10px] text-[#686D7B] block">Record Gate</span>
                        <span className="text-[14px] font-extrabold text-[#14161D]">
                          {formatNum(clubLegacyRecords.fortress.recordAttendance)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#686D7B] block">Peak Fill</span>
                        <span className="text-[14px] font-extrabold text-[#14161D]">
                          {clubLegacyRecords.fortress.peakUtilizationPct}%
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#686D7B] block">Unbeaten Home</span>
                        <span className="text-[13px] font-bold text-[#14161D]">
                          {clubLegacyRecords.fortress.longestHomeUnbeatenStreak > 0
                            ? `${clubLegacyRecords.fortress.longestHomeUnbeatenStreak} games`
                            : 'Season 1'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#686D7B] block">Home Win %</span>
                        <span className="text-[13px] font-bold text-[#14161D]">
                          {clubLegacyRecords.fortress.homeWinRatePct > 0
                            ? `${clubLegacyRecords.fortress.homeWinRatePct}%`
                            : '—'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Club Milestone Metrics */}
                <div className="grid grid-cols-4 gap-2 text-center bg-[#F6F5F1] rounded-[16px] p-3 tabular-nums">
                  <div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#686D7B] block">Trophies</span>
                    <span className="text-[16px] font-extrabold text-[#14161D]">{clubLegacyRecords.milestones.totalTrophies}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#686D7B] block">Europe</span>
                    <span className="text-[16px] font-extrabold text-[#14161D]">{clubLegacyRecords.milestones.europeanTrophies}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#686D7B] block">Best Pos</span>
                    <span className="text-[16px] font-extrabold text-[#14161D]">
                      {clubLegacyRecords.milestones.bestLeagueFinish ? `#${clubLegacyRecords.milestones.bestLeagueFinish}` : '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#686D7B] block">Best Pts</span>
                    <span className="text-[16px] font-extrabold text-[#14161D]">
                      {clubLegacyRecords.milestones.bestSeasonPoints > 0 ? clubLegacyRecords.milestones.bestSeasonPoints : '—'}
                    </span>
                  </div>
                </div>

                {/* Iconic Nights Archive */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#686D7B]">
                    Iconic Club Nights
                  </span>
                  {clubLegacyRecords.milestones.iconicNights.length > 0 ? (
                    <div className="flex flex-col gap-1.5">
                      {clubLegacyRecords.milestones.iconicNights.slice(0, 3).map((night) => (
                        <div
                          key={night.id}
                          className="rounded-[12px] bg-[#FAF9F6] border border-black/[0.05] px-3 py-2 flex items-baseline justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <span className="text-[12px] font-bold text-[#14161D]">{night.title}</span>
                            <span className="text-[11px] text-[#525866] ml-1.5">{night.detail}</span>
                          </div>
                          <span className="text-[11px] font-bold text-[#686D7B] tabular-nums shrink-0">
                            {night.year}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11.5px] text-[#525866] bg-[#FAF9F6] border border-black/[0.05] rounded-[12px] px-3 py-2.5">
                      Win domestic titles, European trophies, or international podium medals to hang gilded rafter banners and etch iconic nights here.
                    </p>
                  )}
                </div>
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
};
