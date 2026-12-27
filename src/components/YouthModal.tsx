import React, { useState, useRef, useEffect } from 'react';
import { motion } from 'motion/react';
import { GameState, Language, YouthDepartureRecord, getAcademySlotLimit, calculateCohortRating } from '../types';
import { useGameStore } from '../store/useGameStore';
import { formatMoney, getLeagueScaledVal } from '../data/gameConstants';
import { generateYouthProspect } from '../engine/engine';
import {
  YouthRiskProfile,
  calculateCounterOfferCost,
  calculatePathwayTalkCost,
  calculateYouthMarketValue,
  clampCommitment,
  evaluateProspectRiskProfile,
} from '../engine/youthAcademyEngine';
import { YouthChampionshipModal } from './YouthChampionshipModal';
import { CountUp } from './CountUp';
import { ClubLogo } from './ClubLogo';
import { TrophyGraphic } from './TrophyGraphic';
import { useModalDismiss } from '../utils/modalUtils';
import { computeYouthPromotionOvrGain, getTotalYouthPromotionsLimit } from '../utils/difficultyBalance';

interface YouthModalProps {
  onGachaReveal?: (data: any) => void;
  protectionCost?: number;
  creditLimit?: number;
  state: GameState;
  lang: Language;
  actionCost: number;
  financials: { wages: number; estRevenue: number; net: number };
  onRecruitYouth: (customCost?: number, customProspect?: any) => { success: boolean; message?: string; prospect?: any } | void;
  onProtectYouth?: (id: string) => void;
  canAfford: boolean;
  onClose: () => void;
}

const DEPARTURE_REASON_META: Record<
  YouthDepartureRecord['reason'],
  { label: string; icon: string; toneClass: string }
> = {
  poached: {
    label: 'Poached',
    icon: 'fa-bolt',
    toneClass: 'text-rose-400 bg-rose-500/10 border-rose-500/20',
  },
  walked_impatient: {
    label: 'Walked (No Pathway)',
    icon: 'fa-person-walking-arrow-right',
    toneClass: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
  },
  aged_out: {
    label: 'Aged Out (U19 Cap)',
    icon: 'fa-hourglass-end',
    toneClass: 'text-amber-300 bg-amber-500/10 border-amber-500/20',
  },
  sold: {
    label: 'Sold',
    icon: 'fa-coins',
    toneClass: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  },
  bid_accepted: {
    label: 'Buyout Accepted',
    icon: 'fa-handshake',
    toneClass: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  },
  promoted: {
    label: 'Promoted',
    icon: 'fa-arrow-up',
    toneClass: 'text-sky-400 bg-sky-500/10 border-sky-500/20',
  },
};

export const YouthModal: React.FC<YouthModalProps> = ({
  state: propState,
  onRecruitYouth,
  onProtectYouth,
  onClose,
  canAfford,
  protectionCost = 25000,
  creditLimit = 0,
}) => {
  useModalDismiss(onClose);
  const storeState = useGameStore();
  const state = (storeState && storeState.club?.name) ? storeState : propState;
  const t = (en: string, _de?: string, _ignoredEs?: string) => en;
  const [showChampionship, setShowChampionship] = useState(false);
  const [activeTab, setActiveTab] = useState<'squad' | 'log'>('squad');
  const [isScouting, setIsScouting] = useState(false);
  const isScoutingRef = useRef(false);

  useEffect(() => {
    return () => {
      isScoutingRef.current = false;
    };
  }, []);

  const [scoutNotice, setScoutNotice] = useState<{
    type: 'success' | 'rejection';
    text: string;
  } | null>(null);

  const pipeline = state.youthPipeline || [];
  const departureLog = state.youthDepartureLog || [];
  const academyLvl = state.club.academyLevel || 1;
  const maxSlots = getAcademySlotLimit(academyLvl);
  const activeCohort = pipeline.filter(p => !p.isLoanedOut);
  const activeProspects = activeCohort.length;
  const isAcademyFull = activeProspects >= maxSlots;
  const isSquadFull = (state.club.squadSize || 18) >= 22;
  const hasPlayedTournamentThisSeason = state.youthChampionshipSimulatedYear === state.year;
  const tier = state.club.tier || 1;
  const cleanCountry = (state.club.country || 'GER').trim().toUpperCase();
  const fm = (val: number) => formatMoney(val, cleanCountry);
  const hasTalentScout = (state.managerSkills || []).includes('talent_scout');
  const pathwayTalkCost = calculatePathwayTalkCost(tier, cleanCountry);

  const trialistsRecruitedThisSeason = pipeline.filter(
    p => p.isTrialist && (p.enrolledYear === state.year || !p.enrolledYear)
  ).length;
  const isTrialistLimitReached = trialistsRecruitedThisSeason >= 1 || (state.schoolTrialistsThisSeason || 0) >= 1;
  const maxScoutingThisSeason = academyLvl;
  const scoutsUsedThisSeason = state.youthScoutsThisSeason || 0;
  const isScoutingLimitReached = scoutsUsedThisSeason >= maxScoutingThisSeason;
  const totalPromotionsCap = getTotalYouthPromotionsLimit(tier, academyLvl);
  const promotionsUsedThisSeason = (state.youthPullsSeasonYear === state.year) ? (state.youthPullsThisSeason || 0) : 0;
  const isPromotionCapReached = promotionsUsedThisSeason >= totalPromotionsCap;

  const smallAcquisitionFee = Math.round(
    getLeagueScaledVal(state.club.tier || 1, 15000, state.club.country || 'GER')
  );

  const u19Rating = calculateCohortRating(
    state.club.baseOvr || 70,
    state.club.academyLevel || state.club.youthAcademy || 1,
    pipeline
  );

  // Pre-evaluate live risk profiles across all prospects
  const riskById = new Map<string, YouthRiskProfile>(
    pipeline.map((p): [string, YouthRiskProfile] => [
      p.id,
      evaluateProspectRiskProfile(
        p,
        state.year,
        tier,
        academyLvl,
        activeProspects,
        hasTalentScout
      ),
    ])
  );

  const activeBidsCount = activeCohort.filter((p) => Boolean(p.poachInterest)).length;
  const criticalRiskCount = activeCohort.filter((p) => riskById.get(p.id)?.riskTier === 'critical').length;
  const graduatesReadyCount = activeCohort.filter((p) => (p.timer || 0) <= 0).length;
  const isOvercrowded = activeProspects > 6;

  // Sort active prospects so urgent items (live rival bids, critical risk, mature graduates) float to the top
  const sortedPipeline = [...pipeline].sort((a, b) => {
    const aBid = a.poachInterest ? 1 : 0;
    const bBid = b.poachInterest ? 1 : 0;
    if (aBid !== bBid) return bBid - aBid;
    const aRisk = riskById.get(a.id)?.riskTier === 'critical' ? 1 : 0;
    const bRisk = riskById.get(b.id)?.riskTier === 'critical' ? 1 : 0;
    if (aRisk !== bRisk) return bRisk - aRisk;
    const aMature = (a.timer || 0) <= 0 && !a.isLoanedOut ? 1 : 0;
    const bMature = (b.timer || 0) <= 0 && !b.isLoanedOut ? 1 : 0;
    if (aMature !== bMature) return bMature - aMature;
    return (b.boost || 1) - (a.boost || 1);
  });

  const handleScoutNewTalent = () => {
    if (isAcademyFull || isScouting || isScoutingRef.current) return;
    isScoutingRef.current = true;
    setIsScouting(true);
    setScoutNotice(null);

    const options = {
      headCoachArchetype: state.headCoachArchetype || state.tactic,
      directorArchetype: state.directorArchetype,
      managerSkills: state.managerSkills,
      clubVision: state.clubVision,
    };
    const prospect = generateYouthProspect(academyLvl, state.club.country || 'GER', state.club.tier || 1, options);
    const result = onRecruitYouth(smallAcquisitionFee, prospect) as { success: boolean; message?: string; prospect?: any } | undefined;

    if (result && result.success === false) {
      setScoutNotice({
        type: 'rejection',
        text: result.message || t('Cannot recruit prospect right now.', 'Aufnahme nicht möglich.'),
      });
      setTimeout(() => {
        isScoutingRef.current = false;
        setIsScouting(false);
      }, 300);
      return;
    }

    if (prospect.boost < 3 && prospect.type !== 'generational') {
      setScoutNotice({
        type: 'success',
        text: `${prospect.name} (${prospect.position}, +${prospect.boost} OVR) signed`,
      });
    }

    setTimeout(() => {
      isScoutingRef.current = false;
      setIsScouting(false);
    }, 300);
  };

  const handleScoutSchoolTrialist = () => {
    if (isAcademyFull || isScouting || isScoutingRef.current || isTrialistLimitReached) return;
    isScoutingRef.current = true;
    setIsScouting(true);
    setScoutNotice(null);

    const options = {
      headCoachArchetype: state.headCoachArchetype || state.tactic,
      directorArchetype: state.directorArchetype,
      managerSkills: state.managerSkills,
      clubVision: state.clubVision,
    };
    const prospect = generateYouthProspect(academyLvl, state.club.country || 'GER', state.club.tier || 1, options);
    prospect.type = 'local';
    prospect.tierType = 'local';
    prospect.boost = 1;
    prospect.age = 15;
    prospect.timer = Math.max(2, prospect.timer || 2);
    prospect.isTrialist = true;
    prospect.enrolledYear = state.year;

    const result = onRecruitYouth(0, prospect) as { success: boolean; message?: string; prospect?: any } | undefined;

    if (result && result.success === false) {
      setScoutNotice({
        type: 'rejection',
        text: result.message || t('Trialist unavailable.', 'Probetraining nicht möglich.'),
      });
      setTimeout(() => {
        isScoutingRef.current = false;
        setIsScouting(false);
      }, 300);
      return;
    }

    setScoutNotice({
      type: 'success',
      text: `${prospect.name} (${prospect.position}, +1 OVR) joined on free trial`,
    });

    setTimeout(() => {
      isScoutingRef.current = false;
      setIsScouting(false);
    }, 300);
  };

  const handleScoutForeignImport = () => {
    if (isAcademyFull || isScouting || isScoutingRef.current || academyLvl < 4 || isScoutingLimitReached) return;
    isScoutingRef.current = true;
    setIsScouting(true);
    setScoutNotice(null);

    const options = {
      headCoachArchetype: state.headCoachArchetype || state.tactic,
      directorArchetype: state.directorArchetype,
      managerSkills: state.managerSkills,
      clubVision: state.clubVision,
      isForeignImport: true,
    };
    const prospect = generateYouthProspect(academyLvl, state.club.country || 'GER', state.club.tier || 1, options);
    const result = onRecruitYouth(smallAcquisitionFee, prospect) as { success: boolean; message?: string; prospect?: any } | undefined;

    if (result && result.success === false) {
      setScoutNotice({
        type: 'rejection',
        text: result.message || t('Cannot recruit prospect right now.', 'Aufnahme nicht möglich.'),
      });
      setTimeout(() => {
        isScoutingRef.current = false;
        setIsScouting(false);
      }, 300);
      return;
    }

    setScoutNotice({
      type: 'success',
      text: `${prospect.name} (${prospect.nationality || 'INT'}, +${prospect.boost} OVR) signed`,
    });

    setTimeout(() => {
      isScoutingRef.current = false;
      setIsScouting(false);
    }, 300);
  };

  const getProspectSaleFee = (p: any) => calculateYouthMarketValue(p, tier, cleanCountry);

  if (showChampionship) {
    return (
      <YouthChampionshipModal
        state={state}
        onClose={() => setShowChampionship(false)}
        onComplete={(wonTitle) => {
          const store = useGameStore.getState();
          const currentNotifications = store.notifications || [];
          if (wonTitle) {
            const prevOvr = store.club.baseOvr || 60;
            const nextOvr = Math.min(store.maxOvrCap || 100, prevOvr + 1);
            const actualGain = Math.max(0, nextOvr - prevOvr);
            const nextMorale = Math.min(100, (store.club.morale ?? 100) + 15);
            const newHistory = actualGain > 0
              ? [{ id: Math.random().toString(36).substring(7), season: store.year, change: actualGain, reason: 'Youth Champions', reasonDe: 'Jugendmeister' }, ...(store.ovrHistory || [])].slice(0, 30)
              : (store.ovrHistory || []);
            const updatedClub = {
              ...store.club,
              morale: nextMorale,
              baseOvr: nextOvr
            };
            const boostedPipeline = (store.youthPipeline || []).map((prospect) =>
              prospect.isLoanedOut
                ? prospect
                : {
                    ...prospect,
                    commitment: clampCommitment((prospect.commitment ?? 78) + 15),
                  }
            );
            store.updateState({
              youthTitlesWon: (store.youthTitlesWon || 0) + 1,
              youthChampionshipSimulatedYear: store.year,
              youthPipeline: boostedPipeline,
              lastOvr: typeof store.lastOvr === 'number' ? store.lastOvr : prevOvr,
              startOfSeasonOvr: typeof store.startOfSeasonOvr === 'number' ? store.startOfSeasonOvr : prevOvr,
              ovrHistory: newHistory,
              eventOvrGainThisSeason: (store.eventOvrGainThisSeason || 0) + actualGain,
              club: updatedClub,
              worldClubs: {
                ...(store.worldClubs || {}),
                [store.club.id]: {
                  ...(store.worldClubs?.[store.club.id] || store.club),
                  morale: nextMorale,
                  baseOvr: nextOvr
                },
                [String(store.club.id)]: {
                  ...(store.worldClubs?.[String(store.club.id)] || store.club),
                  morale: nextMorale,
                  baseOvr: nextOvr
                }
              },
              notifications: [{
                id: Math.random().toString(),
                type: 'celebration',
                title: '🏆 U19 Youth Champions!',
                message: 'Youth Champions! Your senior squad gains +1 OVR & +15 Morale, and every U19 prospect gains +15% commitment.',
                read: false
              }, ...currentNotifications]
            });
          } else {
            store.updateState({
              youthChampionshipSimulatedYear: store.year,
              notifications: [{
                id: Math.random().toString(),
                type: 'info',
                title: 'U19 Championship',
                message: 'Your U19 team was eliminated from the championship.',
                read: false
              }, ...currentNotifications]
            });
          }
        }}
      />
    );
  }

  const canEnterCup = activeProspects >= 6 && !hasPlayedTournamentThisSeason;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-black/80 flex items-center justify-center p-3 sm:p-4 z-[100] backdrop-blur-2xl cursor-pointer animate-in fade-in duration-150"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        transition={{ type: 'spring', damping: 28, stiffness: 380 }}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-2xl bg-[#14151e] rounded-[28px] border border-white/[0.04] shadow-[0_25px_70px_rgba(0,0,0,0.85)] flex flex-col max-h-[90vh] overflow-hidden cursor-default pointer-events-auto"
      >
        {/* Top Ambient Hairline */}
        <div className="absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-emerald-400/25 to-transparent pointer-events-none" />

        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.04] shrink-0 bg-[#14151e]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center text-sm border border-emerald-500/20 shrink-0">
              <i className="fas fa-seedling" />
            </div>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-2 mb-0.5">
                <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-400 leading-none">
                  {t(`ACADEMY LEVEL ${academyLvl}/5`, `AKADEMIE STUFE ${academyLvl}/5`)}
                </span>
                <div className="flex items-center gap-0.5 text-[10px] text-amber-400">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <i key={`star-${i}`} className={`fas fa-star ${i < academyLvl ? 'text-amber-400' : 'text-white/10'}`} />
                  ))}
                </div>
              </div>
              <h2 className="text-lg sm:text-xl font-semibold text-white tracking-tight leading-snug truncate">
                {t('Youth Academy', 'Jugendakademie')}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden sm:flex items-center gap-2 bg-[#10121a] border border-white/[0.04] px-3 py-1.5 rounded-xl">
              <ClubLogo
                name={state.club.name}
                logo={state.club.logo}
                fallbackLogo={state.club.fallbackLogo}
                color={state.club.color}
                className="w-4 h-4 object-contain shrink-0"
                fallbackClassName="w-4 h-4 text-[7px] rounded flex items-center justify-center font-bold text-white shrink-0"
              />
              <span className="text-xs font-medium text-zinc-300 truncate max-w-[120px]">
                {state.club.name}
              </span>
            </div>
            <button
              aria-label="Close modal"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.04] flex items-center justify-center transition active:scale-95 text-zinc-400 hover:text-white cursor-pointer"
            >
              <i className="fas fa-xmark text-sm" />
            </button>
          </div>
        </div>

        {/* Top 3-Column Metrics Bento + U19 Championship Card + Dynamic Status Strip */}
        <div className="px-5 pt-3 shrink-0 flex flex-col gap-2">
          <div className="bg-[#10121a] border border-white/[0.04] rounded-2xl p-3 grid grid-cols-3 gap-3">
            <div>
              <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-widest block mb-1">
                {t('TREASURY', 'BUDGET')}
              </span>
              <span className={`text-lg sm:text-xl font-semibold tracking-tight tabular-nums ${state.budget < 0 ? 'text-rose-400' : 'text-white'}`}>
                <CountUp value={state.budget} formatValue={fm} duration={600} />
              </span>
            </div>

            <div className="border-l border-white/[0.04] pl-3">
              <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-widest block mb-1">
                {t('U19 STRENGTH', 'U19-STÄRKE')}
              </span>
              <div className="flex items-baseline gap-1.5">
                <span className="text-lg sm:text-xl font-semibold tracking-tight tabular-nums text-white">
                  {u19Rating}
                </span>
                <span className="text-xs font-medium text-emerald-400">OVR</span>
              </div>
            </div>

            <div className="border-l border-white/[0.04] pl-3 text-right">
              <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-widest block mb-1">
                {t('ACADEMY SLOTS', 'PLÄTZE')}
              </span>
              <span className="text-lg sm:text-xl font-semibold tracking-tight tabular-nums text-white">
                {activeProspects}<span className="text-xs sm:text-sm font-normal text-zinc-500">/{maxSlots}</span>
              </span>
            </div>
          </div>

          {/* U19 National Cup Card */}
          <div className={`rounded-2xl p-3 border transition-all flex items-center justify-between gap-3 ${
            canEnterCup
              ? 'bg-[#10121a] border-amber-500/25'
              : 'bg-[#10121a] border-white/[0.04]'
          }`}>
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="w-10 h-11 rounded-xl bg-[#181924] border border-white/[0.06] flex items-center justify-center shrink-0 overflow-hidden">
                <TrophyGraphic size="sm" type="league" showStars={false} className="scale-75" />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs sm:text-sm font-semibold text-white truncate">
                    {t('U19 National Cup', 'U19-Meisterschaft')}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-white/[0.03] border border-white/[0.06] text-amber-400">
                    +1 OVR · +15% Commit
                  </span>
                  {(state.youthTitlesWon || 0) > 0 && (
                    <span className="text-[10px] font-mono text-emerald-400 tabular-nums">
                      · {state.youthTitlesWon}x Won
                    </span>
                  )}
                </div>

                {/* 6-Player Squad Readiness Segments */}
                <div className="flex items-center gap-1.5 mt-2">
                  {Array.from({ length: 6 }).map((_, idx) => {
                    const filled = idx < activeProspects;
                    return (
                      <div
                        key={`u19-dot-${idx}`}
                        className={`h-1.5 flex-1 max-w-[28px] rounded-full transition-all ${
                          filled
                            ? canEnterCup
                              ? 'bg-amber-400'
                              : 'bg-emerald-400'
                            : 'bg-white/[0.06]'
                        }`}
                      />
                    );
                  })}
                  <span className="text-[10px] font-mono text-zinc-400 tabular-nums ml-1">
                    {Math.min(6, activeProspects)}/6 U19 Squad
                  </span>
                </div>
              </div>
            </div>

            {!hasPlayedTournamentThisSeason ? (
              activeProspects >= 6 ? (
                <button
                  onClick={() => setShowChampionship(true)}
                  className="px-3.5 py-2 rounded-xl bg-[#181924] hover:bg-white/[0.08] border border-amber-500/30 text-amber-300 font-medium text-xs transition active:scale-95 cursor-pointer shrink-0 whitespace-nowrap flex items-center gap-1.5"
                >
                  <i className="fas fa-play text-[10px]" />
                  <span>{t('Play Cup', 'Spielen')}</span>
                </button>
              ) : (
                <span className="px-2.5 py-1.5 rounded-xl bg-white/[0.03] border border-white/[0.05] text-[11px] text-zinc-500 font-medium shrink-0 whitespace-nowrap tabular-nums">
                  {t(`Need ${6 - activeProspects} more`, `Noch ${6 - activeProspects}`)}
                </span>
              )
            ) : (
              <span className="px-2.5 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-[11px] text-emerald-400 font-medium shrink-0 whitespace-nowrap flex items-center gap-1.5">
                <i className="fas fa-check text-[10px]" />
                <span>{t('Played', 'Gespielt')}</span>
              </span>
            )}
          </div>

          {/* Dynamic Academy Pulse & Tab Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="inline-flex items-center p-1 rounded-xl bg-[#10121a] border border-white/[0.04]">
              <button
                type="button"
                onClick={() => setActiveTab('squad')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                  activeTab === 'squad'
                    ? 'bg-[#181924] text-white border border-white/[0.06]'
                    : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                }`}
              >
                <span>Active Squad</span>
                <span className="font-mono text-[10px] text-zinc-400 tabular-nums">{pipeline.length}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('log')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                  activeTab === 'log'
                    ? 'bg-[#181924] text-white border border-white/[0.06]'
                    : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                }`}
              >
                <span>Movement Log</span>
                <span className="font-mono text-[10px] text-zinc-400 tabular-nums">{departureLog.length}</span>
              </button>
            </div>

            {/* Live Attention Indicators */}
            <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
              {activeBidsCount > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-rose-500/10 border border-rose-500/25 text-rose-400 font-semibold flex items-center gap-1.5 tabular-nums">
                  <i className="fas fa-bolt text-[10px]" />
                  <span>{activeBidsCount} Rival {activeBidsCount === 1 ? 'Bid' : 'Bids'}</span>
                </span>
              )}
              {criticalRiskCount > 0 && activeBidsCount === 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/25 text-amber-400 font-semibold flex items-center gap-1.5 tabular-nums">
                  <i className="fas fa-triangle-exclamation text-[10px]" />
                  <span>{criticalRiskCount} Flight Risk</span>
                </span>
              )}
              {graduatesReadyCount > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 font-semibold flex items-center gap-1.5 tabular-nums">
                  <i className="fas fa-graduation-cap text-[10px]" />
                  <span>{graduatesReadyCount} Ready</span>
                </span>
              )}
            </div>
          </div>

          {/* Overcrowding Bottleneck Notice */}
          {isOvercrowded && activeTab === 'squad' && (
            <div className="px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-300 text-[11px] flex items-center gap-2 leading-snug">
              <i className="fas fa-users-slash text-xs shrink-0" />
              <span>
                <strong>Overcrowded Cohort ({activeProspects} active):</strong> Keeping 7+ prospects drains commitment each offseason and attracts multi-club poaching raids. Promote, loan, or cash in before they walk.
              </span>
            </div>
          )}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 pt-3.5 space-y-2.5 custom-scrollbar">
          {/* Brief Feedback Toast */}
          {scoutNotice && (
            <div className={`px-3.5 py-2 rounded-xl border flex items-center justify-between text-xs ${
              scoutNotice.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                : 'bg-amber-500/10 border-amber-500/25 text-amber-300'
            }`}>
              <span className="font-medium leading-snug">{scoutNotice.text}</span>
              <button onClick={() => setScoutNotice(null)} className="text-zinc-400 hover:text-white ml-2 cursor-pointer shrink-0">
                <i className="fas fa-xmark text-xs" />
              </button>
            </div>
          )}

          {activeTab === 'log' ? (
            departureLog.length === 0 ? (
              <div className="bg-[#10121a] border border-white/[0.04] rounded-2xl p-8 text-center flex flex-col items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-white/[0.04] border border-white/[0.06] text-zinc-400 flex items-center justify-center text-sm">
                  <i className="fas fa-clock-rotate-left" />
                </div>
                <div className="text-white font-semibold text-sm">No Academy Movement Yet</div>
                <div className="text-zinc-500 text-xs max-w-xs leading-relaxed">
                  Promotions, buyout sales, rival poaching raids, impatient walkouts, and U19 age-outs are recorded here across seasons.
                </div>
              </div>
            ) : (
              departureLog.map((rec, idx) => {
                const meta = DEPARTURE_REASON_META[rec.reason] || DEPARTURE_REASON_META.poached;
                return (
                  <div
                    key={`${rec.id}-${idx}`}
                    className="rounded-2xl p-3.5 bg-[#10121a] border border-white/[0.04] flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-white text-xs sm:text-sm">
                          {rec.prospectName}
                        </span>
                        <span className="text-[10px] font-mono text-zinc-400">
                          {rec.position} · {rec.age}y · +{rec.boost} OVR
                        </span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border inline-flex items-center gap-1 ${meta.toneClass}`}>
                          <i className={`fas ${meta.icon} text-[9px]`} />
                          <span>{meta.label}</span>
                        </span>
                      </div>
                      <div className="text-[11px] text-zinc-400 mt-1 flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono text-zinc-500">{rec.season}</span>
                        <span className="text-zinc-600">·</span>
                        <span>Destination: <strong className="text-zinc-200">{rec.destinationClub}</strong></span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      {rec.compensation > 0 ? (
                        <span className="px-2.5 py-1 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-mono font-semibold tabular-nums">
                          +{fm(rec.compensation)}
                        </span>
                      ) : (
                        <span className="text-[11px] font-mono text-zinc-500">
                          {rec.reason === 'promoted' ? '1st Team' : 'Free'}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )
          ) : sortedPipeline.length === 0 ? (
            <div className="bg-[#10121a] border border-white/[0.04] rounded-2xl p-8 text-center flex flex-col items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center text-sm">
                <i className="fas fa-user-graduate" />
              </div>
              <div className="text-white font-semibold text-sm">{t('No Youth Players Yet', 'Noch keine Talente')}</div>
              <div className="text-zinc-500 text-xs max-w-xs leading-relaxed">
                {t('Scout 6 players below to enter the National U19 Cup. Prospects age every year, attract rival poachers, and demand a senior pathway once ready.', 'Scoute unten 6 Talente für die U19-Meisterschaft und deinen Profikader.')}
              </div>
            </div>
          ) : (
            sortedPipeline.map((p, idx) => {
              const isGenerational = p.type === 'generational' || (p.boost || 1) >= 3;
              const isTop = p.type === 'top_prospect' || (p.boost || 1) === 2;
              const isMature = (p.timer || 0) <= 0 && !p.isLoanedOut;
              const fee = getProspectSaleFee(p);
              const rawBoost = p.boost || 1;
              const risk = riskById.get(p.id) || evaluateProspectRiskProfile(
                p,
                state.year,
                tier,
                academyLvl,
                activeProspects,
                hasTalentScout
              );
              const counterCost = calculateCounterOfferCost(p, tier, cleanCountry);
              const canAffordCounter = state.budget >= -creditLimit + counterCost;
              const canAffordTalk = state.budget >= -creditLimit + pathwayTalkCost;
              const talkedThisYear = p.lastTalkYear === state.year;
              const shieldActive = risk.shieldSeasonsLeft > 0;

              const badgeColors = isGenerational
                ? 'bg-amber-500/10 border-amber-500/25 text-amber-400'
                : isTop
                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-400'
                : 'bg-sky-500/10 border-sky-500/25 text-sky-400';

              const tierLabel = isGenerational
                ? t('Generational', 'Jahrhunderttalent')
                : isTop
                ? t('Top Prospect', 'Top-Talent')
                : t('Prospect', 'Talent');

              const riskBadgeStyle =
                risk.riskTier === 'critical'
                  ? 'bg-rose-500/10 border-rose-500/25 text-rose-400'
                  : risk.riskTier === 'restless'
                  ? 'bg-amber-500/10 border-amber-500/25 text-amber-400'
                  : risk.riskTier === 'locked'
                  ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-400'
                  : 'bg-white/[0.03] border-white/[0.06] text-zinc-400';

              const commitBarColor =
                risk.commitment >= 75
                  ? 'bg-emerald-400'
                  : risk.commitment >= 50
                  ? 'bg-amber-400'
                  : 'bg-rose-400';

              return (
                <div
                  key={`${p.id}-${idx}`}
                  className={`rounded-2xl p-3.5 border transition-all flex flex-col gap-2.5 ${
                    p.poachInterest
                      ? 'bg-[#10121a] border-rose-500/35'
                      : isMature
                      ? 'bg-[#10121a] border-emerald-500/25'
                      : risk.riskTier === 'critical'
                      ? 'bg-[#10121a] border-amber-500/30'
                      : 'bg-[#10121a] border-white/[0.04] hover:border-white/[0.08]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    {/* Left: Position Avatar + Name + Age/Status */}
                    <div className="flex items-start gap-3 min-w-0">
                      <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 font-mono mt-0.5 ${badgeColors}`}>
                        <span className="text-[11px] font-bold leading-none">{p.position || 'U19'}</span>
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-white text-xs sm:text-sm truncate">
                            {p.name || `Talent #${idx + 1}`}
                          </span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-medium uppercase bg-white/[0.03] border border-white/[0.06] text-zinc-300">
                            {tierLabel}
                          </span>
                          {p.isForeignImport && (
                            <span className="text-[10px] font-mono text-zinc-400 bg-white/[0.03] border border-white/[0.06] px-1.5 py-0.5 rounded shrink-0">
                              {p.nationality}
                            </span>
                          )}
                        </div>

                        <div className="text-[11px] text-zinc-400 flex items-center gap-1.5 flex-wrap mt-1">
                          <span className={`tabular-nums font-semibold ${risk.isFinalU19Year ? 'text-amber-400' : 'text-zinc-200'}`}>
                            {p.age}y{risk.isFinalU19Year ? ' (Final U19)' : ''}
                          </span>
                          <span className="text-zinc-600">·</span>
                          {p.isLoanedOut ? (
                            <span className="text-sky-400 font-medium flex items-center gap-1">
                              <i className="fas fa-repeat text-[10px]" />
                              <span>{t('On Loan (+1 OVR next season)', 'Ausgeliehen (+1 GES)')}</span>
                            </span>
                          ) : isMature ? (
                            <span className={`font-medium flex items-center gap-1 ${risk.isFinalGraduateSeason ? 'text-amber-400' : 'text-emerald-400'}`}>
                              <i className={`fas ${risk.isFinalGraduateSeason ? 'fa-clock' : 'fa-circle-check'} text-[10px]`} />
                              <span>
                                {risk.isFinalGraduateSeason
                                  ? t('Last Chance · Walks Next Summer', 'Letzte Chance')
                                  : t('Graduate Ready · Promote or Sell', 'Bereit für Profikader')}
                              </span>
                            </span>
                          ) : (
                            <span className="tabular-nums">
                              {p.timer === 1 ? t('1 season to graduate', 'Noch 1 Saison') : t(`${p.timer} seasons to graduate`, `Noch ${p.timer} Saisons`)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Right: Potential OVR Badge + Risk Pill */}
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <div className="px-2.5 py-1 rounded-xl bg-[#181924] border border-white/[0.04] text-right tabular-nums">
                        <span className={`text-xs font-semibold font-mono ${
                          rawBoost >= 3 ? 'text-amber-400' : rawBoost === 2 ? 'text-emerald-400' : 'text-zinc-300'
                        }`}>
                          +{rawBoost} OVR
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border whitespace-nowrap ${riskBadgeStyle}`}
                        title={`Estimated annual rival poach risk: ~${risk.annualPoachChancePct}%`}
                      >
                        {risk.riskLabel}
                      </span>
                    </div>
                  </div>

                  {/* Commitment & Retention Telemetry Bar */}
                  {!p.isLoanedOut && (
                    <div className="flex items-center gap-3 text-[11px] pt-0.5">
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 shrink-0">
                          Commitment
                        </span>
                        <div className="flex-1 h-1.5 rounded-full bg-white/[0.06] overflow-hidden max-w-[140px]">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${commitBarColor}`}
                            style={{ width: `${risk.commitment}%` }}
                          />
                        </div>
                        <span className="font-mono text-[11px] font-semibold text-zinc-300 tabular-nums shrink-0">
                          {risk.commitment}%
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-[10px] font-mono text-zinc-400 shrink-0 tabular-nums">
                        {shieldActive && (
                          <span className="text-emerald-400 flex items-center gap-1">
                            <i className="fas fa-shield-halved text-[9px]" />
                            <span>{risk.shieldSeasonsLeft}y Shield</span>
                          </span>
                        )}
                        <span
                          className={
                            risk.annualPoachChancePct >= 40
                              ? 'text-rose-400'
                              : risk.annualPoachChancePct >= 22
                              ? 'text-amber-400'
                              : 'text-zinc-500'
                          }
                        >
                          Poach ~{risk.annualPoachChancePct}%/yr
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Active Rival Buyout Bid Box */}
                  {p.poachInterest && !p.isLoanedOut && (
                    <div className="rounded-xl p-3 bg-rose-500/10 border border-rose-500/25 flex flex-col gap-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-rose-300 flex items-center gap-1.5">
                            <i className="fas fa-bolt text-[10px]" />
                            <span>{p.poachInterest.clubName} Buyout Offer</span>
                          </div>
                          <p className="text-[11px] text-zinc-300 mt-0.5 leading-snug">
                            {p.poachInterest.reason}. Ignoring this bid leaves {p.name} highly likely to leave at season end for lower solidarity compensation.
                          </p>
                        </div>
                        <span className="px-2 py-0.5 rounded-lg bg-[#181924] border border-emerald-500/30 text-emerald-400 font-mono text-xs font-semibold tabular-nums shrink-0">
                          +{fm(p.poachInterest.offerFee)}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const res = useGameStore.getState().respondToYouthPoachBid(p.id, 'accept');
                            setScoutNotice({
                              type: res.success ? 'success' : 'rejection',
                              text: res.message,
                            });
                          }}
                          className="py-1.5 px-3 rounded-xl bg-[#181924] hover:bg-emerald-500/15 text-white border border-emerald-500/30 text-xs font-medium transition cursor-pointer active:scale-95 flex items-center justify-center gap-1.5 whitespace-nowrap"
                        >
                          <i className="fas fa-coins text-[10px] text-emerald-400" />
                          <span>Accept Bid</span>
                          <span className="font-mono text-emerald-400 tabular-nums">+{fm(p.poachInterest.offerFee)}</span>
                        </button>

                        <button
                          type="button"
                          disabled={!canAffordCounter}
                          onClick={(e) => {
                            e.stopPropagation();
                            const res = useGameStore.getState().respondToYouthPoachBid(p.id, 'counter');
                            setScoutNotice({
                              type: res.success ? 'success' : 'rejection',
                              text: res.message,
                            });
                          }}
                          className="py-1.5 px-3 rounded-xl bg-[#181924] hover:bg-amber-500/15 text-white border border-amber-500/30 text-xs font-medium transition cursor-pointer active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 whitespace-nowrap"
                          title="Match rival terms to lock a fresh 2-season Contract Shield and +25% commitment"
                        >
                          <i className="fas fa-shield-halved text-[10px] text-amber-400" />
                          <span>Counter &amp; Retain</span>
                          <span className="font-mono text-amber-400 tabular-nums">-{fm(counterCost)}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Action Row for Developing U19 Prospects (Loan / Pathway Talk / 2-Yr Shield) */}
                  {!isMature && !p.isLoanedOut && (
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 pt-2 border-t border-white/[0.04]">
                      {!p.loanBonusEarned && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const res = useGameStore.getState().loanYouthProspect(p.id);
                            setScoutNotice({
                              type: res.success ? 'success' : 'rejection',
                              text: res.message
                            });
                          }}
                          className="flex-1 min-w-[110px] py-1.5 px-2.5 rounded-xl bg-[#181924] hover:bg-sky-500/15 text-zinc-200 hover:text-white border border-white/[0.06] hover:border-sky-500/30 text-xs font-medium transition cursor-pointer flex items-center justify-center gap-1.5 active:scale-95 whitespace-nowrap"
                          title={t('Send on 1-season affiliate loan (+1 OVR bonus & protects from poaching)', 'Für 1 Saison verleihen (+1 GES Bonus)')}
                        >
                          <i className="fas fa-repeat text-[10px] text-sky-400" />
                          <span>{t('Farm Loan', 'Leihe')}</span>
                          <span className="font-mono text-sky-400 tabular-nums">+1 OVR</span>
                        </button>
                      )}

                      {!p.poachInterest && (
                        <button
                          type="button"
                          disabled={talkedThisYear || !canAffordTalk}
                          onClick={(e) => {
                            e.stopPropagation();
                            const res = useGameStore.getState().holdYouthPathwayTalk(p.id);
                            setScoutNotice({
                              type: res.success ? 'success' : 'rejection',
                              text: res.message,
                            });
                          }}
                          className="flex-1 min-w-[110px] py-1.5 px-2.5 rounded-xl bg-[#181924] hover:bg-amber-500/15 text-zinc-200 hover:text-white border border-white/[0.06] hover:border-amber-500/30 text-xs font-medium transition cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap active:scale-95"
                          title={
                            talkedThisYear
                              ? 'Pathway talk already held this season'
                              : `Hold individual pathway meeting (+18% Commitment, -${fm(pathwayTalkCost)})`
                          }
                        >
                          <i className="fas fa-comments text-[10px] text-amber-400" />
                          <span>{talkedThisYear ? 'Talked' : 'Pathway Talk'}</span>
                          {!talkedThisYear && (
                            <span className="font-mono text-amber-400 tabular-nums">-{fm(pathwayTalkCost)}</span>
                          )}
                        </button>
                      )}

                      {academyLvl >= 3 && !shieldActive && !p.poachInterest && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onProtectYouth?.(p.id);
                            setScoutNotice({
                              type: 'success',
                              text: `${p.name} signed a 2-season Contract Shield (-${fm(protectionCost)})`
                            });
                          }}
                          disabled={state.budget < -creditLimit + protectionCost}
                          className="flex-1 min-w-[110px] py-1.5 px-2.5 rounded-xl bg-[#181924] hover:bg-emerald-500/15 text-zinc-200 hover:text-white border border-white/[0.06] hover:border-emerald-500/30 text-xs font-medium transition cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-40 whitespace-nowrap active:scale-95"
                          title={`Sign 2-season Contract Shield to deter poachers (-${fm(protectionCost)})`}
                        >
                          <i className="fas fa-shield-halved text-[10px] text-emerald-400" />
                          <span>{t('2y Shield', 'Schützen')}</span>
                          <span className="tabular-nums font-mono text-emerald-400">-{fm(protectionCost)}</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Clean Action Row for Mature Graduates (2-col when Rival Buyout Bid supersedes standard Sell) */}
                  {isMature && (() => {
                    const effectivePromo = computeYouthPromotionOvrGain(rawBoost, state.club.baseOvr || 60, true);
                    const promoDisabled = isSquadFull || isPromotionCapReached;
                    const hasBid = Boolean(p.poachInterest);
                    return (
                    <div className={`grid ${hasBid ? 'grid-cols-2' : 'grid-cols-3'} gap-1.5 sm:gap-2 pt-2 border-t border-white/[0.04]`}>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (promoDisabled) return;
                          const res = useGameStore.getState().pullYouthPlayer(p.id);
                          setScoutNotice({
                            type: res.success ? 'success' : 'rejection',
                            text: res.message
                          });
                        }}
                        disabled={promoDisabled}
                        title={isPromotionCapReached ? `Season promotion limit reached (${promotionsUsedThisSeason}/${totalPromotionsCap})` : effectivePromo.reason}
                        className={`py-2 px-2 sm:px-3 rounded-xl text-xs font-medium transition flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap min-w-0 ${
                          promoDisabled
                            ? 'bg-white/[0.02] text-zinc-500 border border-white/[0.04] cursor-not-allowed'
                            : 'bg-[#181924] hover:bg-emerald-500/15 text-white border border-emerald-500/25 cursor-pointer active:scale-95'
                        }`}
                      >
                        <i className="fas fa-arrow-up text-[10px] text-emerald-400 shrink-0" />
                        <span className="truncate">
                          {isSquadFull ? t('Squad Full', 'Kader voll') : isPromotionCapReached ? t('Cap Used', 'Limit') : t('Promote', 'Profis')}
                        </span>
                        <span className="font-mono text-emerald-400 tabular-nums shrink-0">
                          {effectivePromo.effectiveGain > 0 ? `+${effectivePromo.effectiveGain}` : 'Depth'}
                        </span>
                      </button>

                      {!p.loanBonusEarned ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const res = useGameStore.getState().loanYouthProspect(p.id);
                            setScoutNotice({
                              type: res.success ? 'success' : 'rejection',
                              text: res.message
                            });
                          }}
                          className="py-2 px-2 sm:px-3 rounded-xl bg-[#181924] hover:bg-sky-500/15 text-white border border-white/[0.06] text-xs font-medium transition flex items-center justify-center gap-1 sm:gap-1.5 cursor-pointer active:scale-95 whitespace-nowrap min-w-0"
                        >
                          <i className="fas fa-repeat text-[10px] text-sky-400 shrink-0" />
                          <span className="truncate">{t('Loan', 'Leihe')}</span>
                          <span className="font-mono text-sky-400 tabular-nums shrink-0">+1 OVR</span>
                        </button>
                      ) : (
                        <div className="py-2 px-2 sm:px-3 rounded-xl bg-white/[0.02] border border-white/[0.04] text-zinc-500 text-xs font-medium flex items-center justify-center whitespace-nowrap min-w-0">
                          <span className="truncate">{t('Loaned Out', 'Verliehen')}</span>
                        </div>
                      )}

                      {!hasBid && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const res = useGameStore.getState().sellYouthProspect(p.id);
                            setScoutNotice({
                              type: res.success ? 'success' : 'rejection',
                              text: res.message
                            });
                          }}
                          className="py-2 px-2 sm:px-3 rounded-xl bg-[#181924] hover:bg-white/[0.08] text-zinc-200 border border-white/[0.06] text-xs font-medium transition flex items-center justify-center gap-1 sm:gap-1.5 cursor-pointer active:scale-95 whitespace-nowrap min-w-0"
                        >
                          <span className="truncate">{t('Sell', 'Verkauf')}</span>
                          <span className="font-mono text-emerald-400 tabular-nums shrink-0">+{fm(fee)}</span>
                        </button>
                      )}
                    </div>
                    );
                  })()}
                </div>
              );
            })
          )}
        </div>

        {/* Modal Footer: Clean Scouting Controls */}
        <div className="p-4 border-t border-white/[0.04] bg-[#10121a] flex flex-col gap-2.5 shrink-0">
          {!isAcademyFull && (
            <div className="flex flex-col sm:flex-row sm:flex-nowrap items-stretch sm:items-center gap-2">
              {canAfford && (
                <button
                  type="button"
                  onClick={handleScoutNewTalent}
                  disabled={isScouting || isScoutingRef.current || isScoutingLimitReached}
                  className="w-full sm:flex-1 min-w-0 py-2.5 px-3 sm:px-3.5 rounded-xl bg-[#181924] hover:bg-white/[0.06] text-white border border-white/[0.06] text-xs font-medium transition active:scale-[0.99] cursor-pointer flex items-center justify-between gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <span className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                    <i className="fas fa-magnifying-glass text-emerald-400 text-xs shrink-0" />
                    <span className="truncate">{t('Scout Talent', 'Talent scouten')}</span>
                    <span className="text-[10px] font-mono text-zinc-500 tabular-nums shrink-0">
                      ({scoutsUsedThisSeason}/{maxScoutingThisSeason})
                    </span>
                  </span>
                  <span className="font-mono text-emerald-400 tabular-nums shrink-0">
                    -{fm(smallAcquisitionFee)}
                  </span>
                </button>
              )}

              {canAfford && academyLvl >= 4 && (
                <button
                  type="button"
                  onClick={handleScoutForeignImport}
                  disabled={isScouting || isScoutingRef.current || isScoutingLimitReached}
                  className="w-full sm:flex-1 min-w-0 py-2.5 px-3 sm:px-3.5 rounded-xl bg-[#181924] hover:bg-white/[0.06] text-white border border-white/[0.06] text-xs font-medium transition active:scale-[0.99] cursor-pointer flex items-center justify-between gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <span className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                    <i className="fas fa-earth-europe text-sky-400 text-xs shrink-0" />
                    <span className="truncate">{t('Foreign', 'Ausland')}</span>
                  </span>
                  <span className="font-mono text-sky-400 tabular-nums shrink-0">
                    -{fm(smallAcquisitionFee)}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={handleScoutSchoolTrialist}
                disabled={isScouting || isScoutingRef.current || isTrialistLimitReached}
                className="w-full sm:w-auto sm:flex-initial min-w-0 py-2.5 px-3 sm:px-3.5 rounded-xl bg-[#181924] hover:bg-white/[0.06] text-zinc-200 border border-white/[0.06] text-xs font-medium transition active:scale-[0.99] cursor-pointer flex items-center justify-between sm:justify-start gap-2 disabled:opacity-40 disabled:cursor-not-allowed sm:shrink-0"
              >
                <span className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                  <i className="fas fa-seedling text-emerald-400 text-xs shrink-0" />
                  <span className="truncate">{t('Free Trial', 'Schultalent')}</span>
                </span>
                <span className="font-mono text-emerald-400 tabular-nums shrink-0">{fm(0)}</span>
              </button>
            </div>
          )}

          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="w-full py-2.5 px-5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300 hover:text-white text-xs font-medium transition active:scale-[0.99] border border-white/[0.06] cursor-pointer"
          >
            {t('Close Window', 'Fenster schließen')}
          </button>
        </div>
      </motion.div>
    </div>
  );
};
