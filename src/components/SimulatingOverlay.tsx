import React, { useEffect, useLayoutEffect, useState, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { t } from '../data/translations';
import { Language, GameState } from '../types';
import { ClubLogo } from './ClubLogo';
import { CompetitionLogo } from './CompetitionLogo';
import { BroadcastLogo } from './BroadcastLogo';
import { getActiveClubs, isAnyModActive, mergeClubWithWorldState } from '../utils/modManager';
import { formatMoney, normalizeCountry, isReserveClub, getCountryMult, getLeagueScaledVal } from '../data/gameConstants';
import { getBroadcastingPackage } from '../data/broadcastingPackages';
import { useGameStore } from '../store/useGameStore';
import { TvCupTieModal } from './TvCupTieModal';
import { calculateProbabilisticSeason } from '../engine/engine';
import { reconcileSeasonStatsWithLeagueTable } from '../utils/leagueTableGenerator';
import { applyMatchdayCallModifiers } from '../utils/matchdayEngagement';
import { resolveMatchBroadcastTheme } from '../utils/broadcastBranding';
import type { LiveSeasonProgress } from '../utils/courtsideStats';
import {
  ManagerialDilemma,
  createPendingFollowUp,
  isPendingFollowUpDue,
  buildFollowUpDilemma,
} from '../utils/dilemmaStorylines';

export interface SimulatingOverlayProps {
  phase?: "first_half" | "second_half" | "full";
  lang: Language;
  totalMatchdays: number;
  onComplete: () => void;
  state?: GameState;
  inlineOverCourt?: boolean;
  onLiveFixtureChange?: (
    fixture: SimulatedFixture,
    matchday: number,
    targetEnd: number,
    liveProgress: LiveSeasonProgress
  ) => void;
}

export interface SimulatedFixture {
  matchday: number;
  opponent: {
    id?: number | string;
    name: string;
    baseOvr: number;
    color?: string;
    color2?: string;
    logo?: string;
    fallbackLogo?: string;
    stadium?: number;
    country?: string;
  };
  isHome: boolean;
  userGoals: number;
  oppGoals: number;
  outcome: 'W' | 'D' | 'L';
  pts: number;
  momentum: number;
  isUpset: boolean;
}

function createPRNG(seed: number) {
  let s = seed >>> 0;
  return function() {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Dilemma types are imported from ../utils/dilemmaStorylines

const MANAGERIAL_DILEMMAS: ManagerialDilemma[] = [
  {
    id: 'ligament_injury',
    titleEn: 'Top Scorer Ligament Tear',
    titleDe: 'Kreuzbandriss beim Top-Torschützen',
    descriptionEn: 'Your leading scorer collapsed clutching his knee during matchday drills. The medical team offers two rehabilitation paths.',
    descriptionDe: 'Dein bester Torschütze ist im Abschlusstraining zusammengebrochen. Die medizinische Abteilung bietet zwei Behandlungswege.',
    optA: {
      textEn: 'Private Clinic Fast-Track Rehab',
      textDe: 'Private Spezialklinik in der Schweiz',
      cost: 40000,
      ovrChange: 0,
      moraleChange: 0,
      tagEn: '-€40k · Immediate Recovery (0 OVR Loss)',
      tagDe: '-40.000 € · Sofortige Genesung (0 GES Abzug)'
    },
    optB: {
      textEn: 'Standard Public Physios',
      textDe: 'Standardmäßige Kassen-Physio',
      cost: 0,
      ovrChange: -2,
      moraleChange: 0,
      tagEn: 'Free (€0) · Out 8 Matches (-2 OVR Deficit)',
      tagDe: 'Kostenlos (0 €) · 8 Wochen Pause (-2 GES Defizit)'
    }
  },
  {
    id: 'tapping_up',
    titleEn: 'Rival Tapping Up Key Star',
    titleDe: 'Abwerbe-Versuch beim Spielmacher',
    descriptionEn: 'A higher division club has illegally tapped up your centre back playmaker through back-channels before the weekend match.',
    descriptionDe: 'Ein Spitzenklub aus der höheren Liga wirbt deinen Spielmacher mit astronomischem Handgeld ab.',
    optA: {
      textEn: 'Cash In Mid-Season',
      textDe: 'Sofort für 100.000 € verkaufen',
      cost: -100000,
      ovrChange: -2,
      moraleChange: 0,
      tagEn: '+€100k Windfall · Key Player Departs (-2 OVR)',
      tagDe: '+100.000 € Einnahme · Schlüsselspieler geht (-2 GES)'
    },
    optB: {
      textEn: 'Force Him To Stay',
      textDe: 'Wechsel verbieten & auf Vertrag pochen',
      cost: 0,
      ovrChange: 0,
      moraleChange: -15,
      tagEn: 'Keep Player · Dressing Room Unrest (-15 Morale)',
      tagDe: 'Spieler bleibt · Frust in der Kabine (-15 Moral)'
    },
    partLabelEn: 'STORYLINE · PART 1 OF 2',
    partLabelDe: 'KAPITEL · TEIL 1 VON 2',
    followUpFor: {
      A: 'tapping_up_windfall_review',
      B: 'tapping_up_agent_leak',
    }
  },
  {
    id: 'bonus_revolt',
    titleEn: 'Squad Matchday Bonus Ultimatum',
    titleDe: 'Kabinen-Streik um Siegprämien',
    descriptionEn: 'Squad captains corner you in the tunnel demanding an emergency €25,000 promotion bonus pool before the derby.',
    descriptionDe: 'Der Mannschaftsrat fordert ultimativ eine Sonderprämie von 25.000 € vor dem anstehenden Derby.',
    optA: {
      textEn: 'Authorize Bonus Pool',
      textDe: 'Sonderprämie freigeben',
      cost: 25000,
      ovrChange: 0,
      moraleChange: 15,
      tagEn: '-€25k · Squad Morale Surges (+15 Morale)',
      tagDe: '-25.000 € · Höchste Motivation (+15 Moral)'
    },
    optB: {
      textEn: 'Reject Greed Demands',
      textDe: 'Forderung ablehnen & Disziplin fordern',
      cost: 0,
      ovrChange: 0,
      moraleChange: -10,
      tagEn: 'Save Cash · Squad Discontent (-10 Morale)',
      tagDe: '0 € gespart · Mannschaft murrt (-10 Moral)'
    }
  },
  {
    id: 'tactical_leak',
    titleEn: 'Leaked Set-Play Signals',
    titleDe: 'Spionage beim Spielzug-Training',
    descriptionEn: 'Opposition analysts decoded your 7v6 and set-play calls from leaked match video.',
    descriptionDe: 'Gegnerische Videoanalysten haben deine 7-gegen-6-Laufwege und Spielzug-Kommandos entschlüsselt.',
    optA: {
      textEn: 'Hire Specialist Consultant',
      textDe: 'Taktikspezialist engagieren',
      cost: 20000,
      ovrChange: 1,
      moraleChange: 0,
      tagEn: '-€20k · Tactical System Upgrade (+1 OVR)',
      tagDe: '-20.000 € · System-Upgrade (+1 GES)'
    },
    optB: {
      textEn: 'Rely on Existing Habits',
      textDe: 'Bei gewohnten Abläufen bleiben',
      cost: 0,
      ovrChange: -1,
      moraleChange: 0,
      tagEn: 'Free (€0) · Tactical Staleness (-1 OVR Drag)',
      tagDe: '0 € Kosten · Vorhersehbare Spielzüge (-1 GES)'
    }
  },
  {
    id: 'derby_tickets',
    titleEn: 'Derby Away-Ticket Allocation Row',
    titleDe: 'Streit um Gästekarten beim Derby',
    descriptionEn: 'Local police recommend halving the visiting allocation for the upcoming derby clash. Supporters demand an all-out home cauldron.',
    descriptionDe: 'Die Polizei rät dazu, das Gästekontingent für das kommende Derby zu halbieren. Die Fans fordern eine volle Heim-Atmosphäre.',
    optA: {
      textEn: 'Expand Home Standing Terrace',
      textDe: 'Heim-Stehplätze ausweiten',
      cost: 15000,
      ovrChange: 0,
      moraleChange: 12,
      tagEn: '-€15k Security · Roaring Home Support (+12 Morale)',
      tagDe: '-15.000 € Sicherheit · Hexenkessel (+12 Moral)'
    },
    optB: {
      textEn: 'Keep Extra Corporate Seats',
      textDe: 'Zusätzliche VIP-Plätze verkaufen',
      cost: -45000,
      ovrChange: 0,
      moraleChange: -8,
      tagEn: '+€45k Gate Boost · Ultra Protest (-8 Morale)',
      tagDe: '+45.000 € Einnahme · Fan-Protest (-8 Moral)'
    },
    partLabelEn: 'STORYLINE · PART 1 OF 2',
    partLabelDe: 'KAPITEL · TEIL 1 VON 2',
    followUpFor: {
      A: 'derby_tickets_disciplinary',
      B: 'derby_tickets_boycott',
    }
  },
  {
    id: 'veteran_extension',
    titleEn: 'Club Captain Extension Ultimatum',
    titleDe: 'Vertrags-Ultimatum des Kapitäns',
    descriptionEn: 'Your 34-year-old captain threatens to sign a pre-contract with a league rival unless his salary is raised ahead of schedule.',
    descriptionDe: 'Dein 34-jähriger Kapitän droht mit einem Vorvertrag beim Ligarivalen, falls sein Gehalt nicht vorzeitig erhöht wird.',
    optA: {
      textEn: 'Approve Leadership Raise',
      textDe: 'Gehaltsbonus als Zeichen setzen',
      cost: 55000,
      ovrChange: 1,
      moraleChange: 8,
      tagEn: '-€55k · Captain Commits (+1 OVR · +8 Morale)',
      tagDe: '-55.000 € · Bekenntnis (+1 GES · +8 Moral)'
    },
    optB: {
      textEn: 'Hold Firm on Wage Structure',
      textDe: 'Gehaltsgefüge konsequent schützen',
      cost: 0,
      ovrChange: 0,
      moraleChange: -9,
      tagEn: 'Protect Payroll · Tense Locker Room (-9 Morale)',
      tagDe: 'Budget geschützt · Unruhe (-9 Moral)'
    }
  },
  {
    id: 'tv_slot_demand',
    titleEn: 'Prime-Time Broadcast Reschedule',
    titleDe: 'TV-Sender fordert Topspiel-Verlegung',
    descriptionEn: 'The league broadcaster offers a lucrative midweek feature fee—but moving the fixture leaves your squad just 48 hours of recovery.',
    descriptionDe: 'Der TV-Partner bietet eine attraktive Sonderzahlung für ein vorgezogenes Topspiel – doch deinem Kader bleiben nur 48 Stunden Regeneration.',
    optA: {
      textEn: 'Accept Prime-Time TV Fee',
      textDe: 'TV-Sonderzahlung annehmen',
      cost: -75000,
      ovrChange: -1,
      moraleChange: -4,
      tagEn: '+€75k Broadcast Fee · Short Rest (-1 OVR · -4 Morale)',
      tagDe: '+75.000 € TV-Geld · Kurze Pause (-1 GES · -4 Moral)'
    },
    optB: {
      textEn: 'Protect Weekend Recovery Window',
      textDe: 'Regenerationszeit am Wochenende sichern',
      cost: 0,
      ovrChange: 0,
      moraleChange: 6,
      tagEn: 'Fresh Legs · Club Unity (+6 Morale)',
      tagDe: 'Frische Beine · Teamgeist (+6 Moral)'
    }
  },
  {
    id: 'academy_poach_raid',
    titleEn: 'Foreign Giant Raids U19 Starlet',
    titleDe: 'Ausländischer Topklub jagt U19-Juwel',
    descriptionEn: 'A European powerhouse triggered an informal approach for your top academy backcourt prospect during mid-season exams.',
    descriptionDe: 'Ein europäischer Spitzenklub bemüht sich hinter den Kulissen um dein größtes Rückraum-Talent aus der Jugend.',
    optA: {
      textEn: 'Grant Fast-Track Pro Stipend',
      textDe: 'Sofortigen Profivertrag vorlegen',
      cost: 30000,
      ovrChange: 1,
      moraleChange: 5,
      tagEn: '-€30k · Retain Wonderkid (+1 OVR · +5 Morale)',
      tagDe: '-30.000 € · Talent gebunden (+1 GES · +5 Moral)'
    },
    optB: {
      textEn: 'Accept Training Compensation',
      textDe: 'Ausbildungsentschädigung mitnehmen',
      cost: -65000,
      ovrChange: 0,
      moraleChange: -6,
      tagEn: '+€65k Fee · Fan Backlash (-6 Morale)',
      tagDe: '+65.000 € Ablöse · Fan-Kritik (-6 Moral)'
    },
    partLabelEn: 'STORYLINE · PART 1 OF 2',
    partLabelDe: 'KAPITEL · TEIL 1 VON 2',
    followUpFor: {
      A: 'academy_wonderkid_spotlight',
      B: 'academy_parents_reassurance',
    }
  },
  {
    id: 'hall_lease_dispute',
    titleEn: 'Municipal Arena Surcharge',
    titleDe: 'Städtische Hallen-Sonderumlage',
    descriptionEn: 'The city council cited rising energy bills to levy an emergency mid-season surcharge for evening matchday lighting and heating.',
    descriptionDe: 'Die Stadt verweist auf gestiegene Energiekosten und erhebt mitten in der Saison eine Sonderumlage für Flutlicht und Hallenheizung.',
    optA: {
      textEn: 'Co-Fund LED Efficiency Retrofit',
      textDe: 'LED-Effizienzpaket mitfinanzieren',
      cost: 35000,
      ovrChange: 0,
      moraleChange: 6,
      tagEn: '-€35k · Civic Goodwill (+6 Morale)',
      tagDe: '-35.000 € · Stadt-Rückenwind (+6 Moral)'
    },
    optB: {
      textEn: 'Shift Training to Auxiliary Gym',
      textDe: 'Training in Nebenhalle verlegen',
      cost: 0,
      ovrChange: -1,
      moraleChange: -5,
      tagEn: 'Free (€0) · Cramped Prep (-1 OVR · -5 Morale)',
      tagDe: '0 € · Enge Halle (-1 GES · -5 Moral)'
    },
    partLabelEn: 'STORYLINE · PART 1 OF 2',
    partLabelDe: 'KAPITEL · TEIL 1 VON 2',
    followUpFor: {
      A: 'hall_lease_city_rebate',
      B: 'hall_lease_floor_fatigue',
    }
  },
  {
    id: 'sponsor_integrity',
    titleEn: 'Regional Sponsor PR Controversy',
    titleDe: 'PR-Skandal beim Regionalsponsor',
    descriptionEn: 'Local reporters uncovered labor violations at one of your mid-tier jersey sponsors. Fans and board members are waiting for your stance.',
    descriptionDe: 'Lokaljournalisten decken Missstände bei einem Trikotsponsor auf. Fans und Beirat erwarten eine klare Haltung der Klubführung.',
    optA: {
      textEn: 'Terminate Deal & Back Club Values',
      textDe: 'Vertrag kündigen & Haltung zeigen',
      cost: 45000,
      ovrChange: 0,
      moraleChange: 12,
      tagEn: '-€45k Buyout · Supporter Trust (+12 Morale)',
      tagDe: '-45.000 € · Vertrauen (+12 Moral)'
    },
    optB: {
      textEn: 'Keep Cash Until Season Review',
      textDe: 'Vertrag bis Saisonende erfüllen',
      cost: -25000,
      ovrChange: 0,
      moraleChange: -10,
      tagEn: '+€25k Retained · Press Heat (-10 Morale)',
      tagDe: '+25.000 € · Presse-Druck (-10 Moral)'
    },
    partLabelEn: 'STORYLINE · PART 1 OF 2',
    partLabelDe: 'KAPITEL · TEIL 1 VON 2',
    followUpFor: {
      A: 'sponsor_integrity_new_bids',
      B: 'sponsor_integrity_ethics_review',
    }
  },
  {
    id: 'referee_fallout',
    titleEn: 'Post-Match Refereeing Outcry',
    titleDe: 'Schiedsrichter-Eklat nach Spitzenspiel',
    descriptionEn: 'After two disputed late 7-meter calls cost your club points, supporters urge you to call an official league protest press conference.',
    descriptionDe: 'Nach zwei umstrittenen Siebenmeter-Entscheidungen in der Schlussminute fordern die Fans einen offiziellen Protest auf der Pressekonferenz.',
    optA: {
      textEn: 'Defend Squad Publicly (Pay Fine)',
      textDe: 'Mannschaft öffentlich verteidigen',
      cost: 20000,
      ovrChange: 0,
      moraleChange: 14,
      tagEn: '-€20k League Fine · Siege Mentality (+14 Morale)',
      tagDe: '-20.000 € Strafe · Wagenburg (+14 Moral)'
    },
    optB: {
      textEn: 'Issue Calm Diplomatic Statement',
      textDe: 'Zurückhaltendes Statement abgeben',
      cost: 0,
      ovrChange: 0,
      moraleChange: -3,
      tagEn: 'Free (€0) · Measured Tone (-3 Morale)',
      tagDe: '0 € · Sachlicher Ton (-3 Moral)'
    },
    partLabelEn: 'STORYLINE · PART 1 OF 2',
    partLabelDe: 'KAPITEL · TEIL 1 VON 2',
    followUpFor: {
      A: 'referee_followup_summons',
      B: 'referee_pundit_critique',
    }
  },
  {
    id: 'travel_charter',
    titleEn: 'Fixture Pile-Up Charter Offer',
    titleDe: 'Charterflug für Auswärtstrip',
    descriptionEn: 'Three away fixtures inside ten days are taking a toll. Operations offers a private charter to avoid overnight coach fatigue.',
    descriptionDe: 'Drei Auswärtsspiele in zehn Tagen zehren an den Kräften. Die Geschäftsstelle bietet einen Charterflug statt Nachtbus an.',
    optA: {
      textEn: 'Book Private Team Charter',
      textDe: 'Charterflug für den Kader buchen',
      cost: 28000,
      ovrChange: 1,
      moraleChange: 5,
      tagEn: '-€28k · Peak Recovery (+1 OVR · +5 Morale)',
      tagDe: '-28.000 € · Top-Erholung (+1 GES · +5 Moral)'
    },
    optB: {
      textEn: 'Stick With Overnight Coach',
      textDe: 'Bei der Busreise bleiben',
      cost: 0,
      ovrChange: -1,
      moraleChange: -2,
      tagEn: 'Free (€0) · Heavy Legs (-1 OVR · -2 Morale)',
      tagDe: '0 € · Müde Beine (-1 GES · -2 Moral)'
    }
  }
];

export const SimulatingOverlay: React.FC<SimulatingOverlayProps> = ({
  lang,
  totalMatchdays,
  onComplete,
  phase = "full",
  state,
  inlineOverCourt = false,
  onLiveFixtureChange,
}) => {
  const targetEnd = phase === "first_half" ? Math.floor(totalMatchdays / 2) : totalMatchdays;
  const startDay = phase === "second_half" ? Math.floor(totalMatchdays / 2) + 1 : 1;
  const totalDaysInPhase = Math.max(1, targetEnd - startDay + 1);

  const [matchday, setMatchday] = useState(startDay);
  const currentTickRef = useRef(startDay);
  const [isFadingOut, setIsFadingOut] = useState(false);
  const [isFinishing, setIsFinishing] = useState(false);

  const [activeDilemma, setActiveDilemma] = useState<ManagerialDilemma | null>(null);
  const [dilemmaFeedback, setDilemmaFeedback] = useState<string | null>(null);

  const [activeCupJackpot, setActiveCupJackpot] = useState<{
    giantName: string;
    giantOvr: number;
    cupName: string;
    jackpotAmount: number;
  } | null>(null);

  const isDilemmaActiveRef = useRef(false);
  const isCupJackpotActiveRef = useRef(false);
  const hasTriggeredDilemmaRef = useRef(false);
  const hasClaimedCupJackpotRef = useRef(false);
  const hasCompletedRef = useRef(false);
  const dilemmaTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finishTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fadeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (dilemmaTimeoutRef.current) clearTimeout(dilemmaTimeoutRef.current);
      if (finishTimeoutRef.current) clearTimeout(finishTimeoutRef.current);
      if (fadeTimeoutRef.current) clearTimeout(fadeTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    currentTickRef.current = startDay;
    setMatchday(startDay);
    setIsFinishing(false);
    setIsFadingOut(false);
    hasCompletedRef.current = false;
  }, [phase, startDay]);

  const clubName = state?.club?.name || 'Your Club';
  const playerOvr = state?.club?.baseOvr || 70;
  const tier = state?.club?.tier || 1;
  const tactic = state?.tactic || state?.tactics?.defensiveSystem || 'Balanced';
  const philosophy = state?.club?.philosophy || 'Total Handball';
  const morale = state?.club?.morale ?? 75;

  const [modTick, setModTick] = useState(0);
  useEffect(() => {
    const onModChange = () => setModTick(t => t + 1);
    window.addEventListener('mod-state-change', onModChange);
    return () => window.removeEventListener('mod-state-change', onModChange);
  }, []);
  const isModActive = useMemo(() => isAnyModActive(), [modTick]);

  const activeClubs = useMemo(() => {
    const base = (getActiveClubs && getActiveClubs(state?.club?.country)) || [];
    const wc = state?.worldClubs;
    if (!wc) return base;
    return base.map(c => (wc[c.id] || wc[String(c.id)]) ? mergeClubWithWorldState(c, wc[c.id] || wc[String(c.id)]) : c);
  }, [state?.worldClubs, state?.club?.country, modTick]);
  const currentCountry = normalizeCountry(state?.club?.country || 'GER');
  const broadcastPackage = useMemo(
    () =>
      getBroadcastingPackage(currentCountry, false, {
        tier,
        year: state?.year || 2026,
        clubName,
        isModActive,
      }),
    [currentCountry, tier, state?.year, clubName, isModActive]
  );
  const brandTheme = useMemo(
    () =>
      resolveMatchBroadcastTheme({
        matchType: 'league_sim',
        country: currentCountry,
        tier,
        broadcastPackage,
      }),
    [currentCountry, tier, broadcastPackage]
  );
  const sameTierClubs = useMemo(
    () => (activeClubs || []).filter(c => c.tier === tier && normalizeCountry(c.country || 'GER') === currentCountry),
    [activeClubs, tier, currentCountry]
  );
  const effectiveTierClubs = useMemo(
    () => (sameTierClubs.length >= 4 ? sameTierClubs : (activeClubs || []).filter(c => c.tier === tier)),
    [sameTierClubs, activeClubs, tier]
  );
  const leagueSize = effectiveTierClubs.length > 0 ? effectiveTierClubs.length : 18;

  const clubHist = useMemo(
    () => (state?.history || []).filter(h => !h.clubName || h.clubName === state?.club?.name),
    [state?.history, state?.club?.name]
  );
  const rawLatestHist = state?.history && state.history.length > 0 ? state.history[state.history.length - 1] : undefined;
  const lastHist =
    rawLatestHist &&
    ((rawLatestHist.clubId !== undefined && state?.club?.id !== undefined && String(rawLatestHist.clubId) === String(state.club.id)) ||
      !rawLatestHist.clubName ||
      rawLatestHist.clubName === state?.club?.name)
      ? rawLatestHist
      : undefined;
  const currentTacticTenure = useMemo(() => {
    const activeTac = state?.tactic || tactic;
    let consecutive = 0;
    for (let i = clubHist.length - 1; i >= 0; i--) {
      if ((clubHist[i] as any).tactic === activeTac) {
        consecutive++;
      } else {
        break;
      }
    }
    const recentUsage = clubHist.slice(-4).filter((h: any) => h.tactic === activeTac).length;
    return Math.max(consecutive + 1, recentUsage + 1);
  }, [clubHist, state?.tactic, tactic]);
  const hasTacticalMastermind = Boolean((state?.managerSkills || []).includes('tactical_mastermind'));

  const tierBenchmarkOvr = useMemo(() => {
    if (effectiveTierClubs.length > 0) {
      return Math.round(effectiveTierClubs.reduce((sum, c) => sum + (c.baseOvr || 70), 0) / effectiveTierClubs.length);
    }
    switch (tier) {
      case 1: return 84;
      case 2: return 73;
      case 3: return 63;
      case 4: return 55;
      default: return 60;
    }
  }, [effectiveTierClubs, tier]);

  const sortedTierClubs = useMemo(() => {
    return [...effectiveTierClubs].sort((a, b) => (b.baseOvr || 70) - (a.baseOvr || 70));
  }, [effectiveTierClubs]);

  const clubTierRankIndex = sortedTierClubs.findIndex(c => 
    (state?.club?.id !== undefined && String(c.id) === String(state.club.id)) ||
    (state?.club?.name && c?.name && c.name.toLowerCase() === state.club.name.toLowerCase())
  );
  const clubTierRank = clubTierRankIndex >= 0 ? clubTierRankIndex + 1 : Math.round(leagueSize * 0.5);

  const relegationDepth = leagueSize >= 18 ? 3 : 2;
  const relegationLine = leagueSize - relegationDepth + 1;

  const boardExp = (state?.boardExpectation || '').toLowerCase();
  const boardTargetPos = state?.boardTargetPos;
  const hasRelegationBoardObjective = 
    boardExp.includes('relegat') || 
    boardExp.includes('abstieg') || 
    boardExp.includes('survival') || 
    boardExp.includes('klassenerhalt') ||
    (boardTargetPos !== undefined && boardTargetPos >= relegationLine);

  const isProvenTopHalf = Boolean(lastHist && lastHist.pos <= Math.ceil(leagueSize * 0.5));
  const finishedInRelegationDanger = Boolean(lastHist && !lastHist.relegated && !lastHist.promoted && lastHist.pos >= relegationLine);
  const isNewlyRelegated = Boolean(lastHist && lastHist.relegated);
  const isNewlyPromoted = Boolean(lastHist && (lastHist.promoted || (lastHist.nextTier && lastHist.tier && lastHist.nextTier < lastHist.tier)));
  const isBottomTierOvr = playerOvr <= tierBenchmarkOvr - 3 || clubTierRank >= relegationLine;
  const isSeverelyUnderstrength = playerOvr <= tierBenchmarkOvr - 2 && (morale <= 50 || isNewlyPromoted);

  const contextText = ((state?.club as any)?.historicContext || (state?.club as any)?.context || '').toLowerCase();
  const mentionsRelegation = contextText.includes('relegat') || contextText.includes('abstieg') || contextText.includes('klassenerhalt') || contextText.includes('survival');

  const isRelegationSeason = Boolean(
    !isNewlyRelegated && !isProvenTopHalf && (
      hasRelegationBoardObjective ||
      finishedInRelegationDanger ||
      isBottomTierOvr ||
      isSeverelyUnderstrength ||
      (mentionsRelegation && playerOvr < tierBenchmarkOvr)
    )
  );

  const moraleMod = morale <= 35 ? -3 : morale <= 50 ? -1 : morale >= 85 ? +1 : 0;
  const contextModifier = isRelegationSeason ? -4.0 : (isProvenTopHalf ? +0.5 : 0);

  const tempoMultiplier = useMemo(() => {
    if (tactic.includes('Fast Break') || philosophy.includes('Fast Break') || tactic.includes('7v6')) return 1.18;
    if (tactic.includes('6:0') || philosophy.includes('Defensive Wall')) return 0.88;
    if (tactic.includes('5:1') || tactic.includes('3:2:1')) return 1.05;
    return 1.0; 
  }, [tactic, philosophy]);

  const opponents = useMemo(() => {
    const opps = (effectiveTierClubs || []).filter(c => 
      (state?.club?.id !== undefined ? String(c.id) !== String(state.club.id) : true) &&
      (!c?.name || !clubName || c.name.toLowerCase() !== clubName.toLowerCase())
    );
    if (opps.length > 0) return opps;
    return [{ name: 'League Rival', baseOvr: tierBenchmarkOvr, id: 9999 }];
  }, [effectiveTierClubs, state?.club?.id, clubName, tierBenchmarkOvr]);

  const halfMatchdays = Math.floor(totalMatchdays / 2);

  // 1. Pre-calculate the EXACT engine season result (two-phase aware)
  const exactSeasonStats = useMemo(() => {
    const seed = (state?.year || 2026) * 10000 + Number(state?.club?.id || 1);
    const prevPending = state?.pendingSeasonState as any;
    const meta = prevPending?._meta;

    const curMatchdayCall = state?.matchdayCall || 'balanced';
    const isDerbyActive = Boolean(
      state?.rivalClubName &&
        (effectiveTierClubs || []).some(
          (c) =>
            c?.name &&
            c.name.trim().toLowerCase() === state.rivalClubName!.trim().toLowerCase()
        )
    );
    const callMod = applyMatchdayCallModifiers({
      callId: curMatchdayCall,
      isHome: true,
      isDerby: isDerbyActive,
    });

    // When 2nd half starts, keep 1st half locked and recalculate 2nd half if OVR/morale/tactic/pressure stance/coaching call changed
    if (phase === 'second_half' && prevPending && meta?.firstHalfOutcomes) {
      const activePressureMod =
        state?.pressureSecondHalfMod?.year === state?.year ? state.pressureSecondHalfMod : null;
      const curHeadCoach = state?.headCoachArchetype || 'Standard';
      const curDirector = state?.directorArchetype || 'Standard';
      const curFanStrategy = (state?.club as any)?.fanStrategy || state?.fanStrategy || 'balanced';
      const curMedicalLevel = state?.club?.medicalLevel || 1;
      const curAcademyLevel = state?.club?.academyLevel || 1;
      const hasMidSeasonChanges =
        playerOvr !== meta.initialOvr ||
        morale !== meta.initialMorale ||
        tactic !== meta.initialTactic ||
        (meta.initialMatchdayCall !== undefined && curMatchdayCall !== meta.initialMatchdayCall) ||
        (meta.initialHeadCoach !== undefined && curHeadCoach !== meta.initialHeadCoach) ||
        (meta.initialDirector !== undefined && curDirector !== meta.initialDirector) ||
        (meta.initialFanStrategy !== undefined && curFanStrategy !== meta.initialFanStrategy) ||
        (meta.initialMedicalLevel !== undefined && curMedicalLevel !== meta.initialMedicalLevel) ||
        (meta.initialAcademyLevel !== undefined && curAcademyLevel !== meta.initialAcademyLevel) ||
        (meta.initialTacticalMastermind !== undefined && hasTacticalMastermind !== meta.initialTacticalMastermind) ||
        Boolean(activePressureMod);
      const currentSecondHalfKey = `${playerOvr}_${morale}_${tactic}_${curMatchdayCall}_${curHeadCoach}_${curDirector}_${curFanStrategy}_${curMedicalLevel}_${curAcademyLevel}_${hasTacticalMastermind}_${activePressureMod?.stanceLabel || 'none'}`;

      if (!hasMidSeasonChanges || meta.secondHalfAppliedKey === currentSecondHalfKey) {
        return prevPending;
      }

      const secondHalfEffectiveOvr = Math.max(
        30,
        Math.min(100, playerOvr + (activePressureMod?.ovrEffect || 0) + Math.round(callMod.ovrDelta))
      );
      const secondHalfEffectiveMorale = Math.max(
        0,
        Math.min(100, morale + moraleMod + (activePressureMod?.moraleDelta || 0) + callMod.moraleDelta)
      );

      const updatedStats = calculateProbabilisticSeason(
        { ...state?.club, baseOvr: secondHalfEffectiveOvr } as any,
        tierBenchmarkOvr,
        tier,
        tactic,
        leagueSize,
        secondHalfEffectiveMorale,
        {
          isUserClub: true,
          consecutiveTitles: state?.consecutiveTitles || 0,
          medicalLevel: state?.club?.medicalLevel || 1,
          academyLevel: state?.club?.academyLevel || 1,
          tacticTenure: currentTacticTenure,
          hasTacticalMastermind,
          headCoachArchetype: state?.headCoachArchetype || 'Standard',
          directorArchetype: state?.directorArchetype || 'Standard',
          fanStrategy: (state?.club as any)?.fanStrategy || state?.fanStrategy || 'balanced',
          previousSeasonRecord: clubHist.length > 0 ? {
            wins: clubHist[clubHist.length - 1].wins,
            draws: clubHist[clubHist.length - 1].draws,
            losses: clubHist[clubHist.length - 1].losses,
            gf: clubHist[clubHist.length - 1].gf,
            ga: clubHist[clubHist.length - 1].ga,
          } : undefined,
          recentHistoryRecords: clubHist.slice(-3).map(h => ({
            wins: h.wins,
            draws: h.draws,
            losses: h.losses,
            pts: h.pts,
            gf: h.gf,
            ga: h.ga,
          })),
        }
      );

      const rng2 = createPRNG(seed + 777 + playerOvr * 13 + morale * 7);
      const newPool: ('W' | 'D' | 'L')[] = [
        ...Array(updatedStats.wins).fill('W'),
        ...Array(updatedStats.draws).fill('D'),
        ...Array(updatedStats.losses).fill('L'),
      ];
      for (let i = newPool.length - 1; i > 0; i--) {
        const j = Math.floor(rng2() * (i + 1));
        [newPool[i], newPool[j]] = [newPool[j], newPool[i]];
      }

      const firstHalfOutcomes: ('W' | 'D' | 'L')[] = meta.firstHalfOutcomes.slice(0, halfMatchdays);
      const secondHalfOutcomes: ('W' | 'D' | 'L')[] = newPool.slice(halfMatchdays, totalMatchdays);
      const allOutcomes: ('W' | 'D' | 'L')[] = [...firstHalfOutcomes, ...secondHalfOutcomes];

      const wins = allOutcomes.filter(o => o === 'W').length;
      const draws = allOutcomes.filter(o => o === 'D').length;
      const losses = allOutcomes.filter(o => o === 'L').length;
      const pts = wins * 2 + draws;

      const initialRawGf = meta.initialRawGf ?? prevPending.gf;
      const initialRawGa = meta.initialRawGa ?? prevPending.ga;
      const scaledSecondHalfGf = Math.round(updatedStats.gf * callMod.gfMultiplier);
      const scaledSecondHalfGa = Math.round(updatedStats.ga * callMod.gaMultiplier);
      const rawGf = Math.round(
        initialRawGf * (halfMatchdays / totalMatchdays) +
        scaledSecondHalfGf * ((totalMatchdays - halfMatchdays) / totalMatchdays)
      );
      const rawGa = Math.round(
        initialRawGa * (halfMatchdays / totalMatchdays) +
        scaledSecondHalfGa * ((totalMatchdays - halfMatchdays) / totalMatchdays)
      );

      const initialPos = meta.initialPos ?? prevPending.pos;
      const reconciledSecondHalf = state
        ? reconcileSeasonStatsWithLeagueTable(
            state,
            activeClubs,
            tier,
            {
              ...prevPending,
              wins,
              draws,
              losses,
              pts,
              gf: rawGf,
              ga: rawGa,
              pos: initialPos,
            },
            state.year
          )
        : {
            ...prevPending,
            wins,
            draws,
            losses,
            pts,
            gf: rawGf,
            ga: rawGa,
            pos: initialPos,
          };

      return {
        ...reconciledSecondHalf,
        _meta: {
          ...meta,
          secondHalfOutcomes,
          allOutcomes,
          rawGf,
          rawGa,
          secondHalfAppliedKey: currentSecondHalfKey,
        },
      };
    }

    // If pendingSeasonState already exists during first_half (or externally injected), preserve it
    if (prevPending) {
      if (meta?.firstHalfOutcomes) {
        return prevPending;
      }
      // Attach _meta if pendingSeasonState was injected without _meta
      const rng = createPRNG(seed);
      const pool: ('W' | 'D' | 'L')[] = [
        ...Array(prevPending.wins).fill('W'),
        ...Array(prevPending.draws).fill('D'),
        ...Array(prevPending.losses).fill('L'),
      ];
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      const firstHalfOutcomes = pool.slice(0, halfMatchdays);
      const secondHalfOutcomes = pool.slice(halfMatchdays, totalMatchdays);
      return {
        ...prevPending,
        _meta: {
          initialOvr: playerOvr,
          initialMorale: morale,
          initialTactic: tactic,
          initialMatchdayCall: curMatchdayCall,
          initialHeadCoach: state?.headCoachArchetype || 'Standard',
          initialDirector: state?.directorArchetype || 'Standard',
          initialFanStrategy: (state?.club as any)?.fanStrategy || state?.fanStrategy || 'balanced',
          initialMedicalLevel: state?.club?.medicalLevel || 1,
          initialAcademyLevel: state?.club?.academyLevel || 1,
          initialTacticalMastermind: hasTacticalMastermind,
          initialPts: prevPending.pts,
          initialPos: prevPending.pos,
          initialRawGf: prevPending.gf,
          initialRawGa: prevPending.ga,
          rawGf: prevPending.gf,
          rawGa: prevPending.ga,
          firstHalfOutcomes,
          secondHalfOutcomes,
          allOutcomes: pool,
        },
      };
    }

    // Fresh calculation at the start of first_half (or full)
    const firstHalfEffectiveOvr = Math.max(
      30,
      Math.min(100, playerOvr + Math.round(callMod.ovrDelta))
    );
    const firstHalfEffectiveMorale = Math.max(
      0,
      Math.min(100, morale + moraleMod + callMod.moraleDelta)
    );
    const baseStatsRaw = calculateProbabilisticSeason(
      { ...state?.club, baseOvr: firstHalfEffectiveOvr } as any,
      tierBenchmarkOvr,
      tier,
      tactic,
      leagueSize,
      firstHalfEffectiveMorale,
      {
        isUserClub: true,
        consecutiveTitles: state?.consecutiveTitles || 0,
        medicalLevel: state?.club?.medicalLevel || 1,
        academyLevel: state?.club?.academyLevel || 1,
        tacticTenure: currentTacticTenure,
        hasTacticalMastermind,
        headCoachArchetype: state?.headCoachArchetype || 'Standard',
        directorArchetype: state?.directorArchetype || 'Standard',
        fanStrategy: (state?.club as any)?.fanStrategy || state?.fanStrategy || 'balanced',
        previousSeasonRecord: clubHist.length > 0 ? {
          wins: clubHist[clubHist.length - 1].wins,
          draws: clubHist[clubHist.length - 1].draws,
          losses: clubHist[clubHist.length - 1].losses,
          gf: clubHist[clubHist.length - 1].gf,
          ga: clubHist[clubHist.length - 1].ga,
        } : undefined,
        recentHistoryRecords: clubHist.slice(-3).map(h => ({
          wins: h.wins,
          draws: h.draws,
          losses: h.losses,
          pts: h.pts,
          gf: h.gf,
          ga: h.ga,
        })),
      }
    );
    const baseStats = {
      ...baseStatsRaw,
      gf: Math.round(baseStatsRaw.gf * callMod.gfMultiplier),
      ga: Math.round(baseStatsRaw.ga * callMod.gaMultiplier),
    };

    const reconciledBase = state
      ? reconcileSeasonStatsWithLeagueTable(state, activeClubs, tier, baseStats, state.year)
      : baseStats;

    const rng = createPRNG(seed);
    const outcomePool: ('W' | 'D' | 'L')[] = [
      ...Array(reconciledBase.wins).fill('W'),
      ...Array(reconciledBase.draws).fill('D'),
      ...Array(reconciledBase.losses).fill('L'),
    ];
    for (let i = outcomePool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [outcomePool[i], outcomePool[j]] = [outcomePool[j], outcomePool[i]];
    }

    const firstHalfOutcomes = outcomePool.slice(0, halfMatchdays);
    const secondHalfOutcomes = outcomePool.slice(halfMatchdays, totalMatchdays);

    return {
      ...reconciledBase,
      _meta: {
        initialOvr: playerOvr,
        initialMorale: morale,
        initialTactic: tactic,
        initialMatchdayCall: curMatchdayCall,
        initialHeadCoach: state?.headCoachArchetype || 'Standard',
        initialDirector: state?.directorArchetype || 'Standard',
        initialFanStrategy: (state?.club as any)?.fanStrategy || state?.fanStrategy || 'balanced',
        initialMedicalLevel: state?.club?.medicalLevel || 1,
        initialAcademyLevel: state?.club?.academyLevel || 1,
        initialTacticalMastermind: hasTacticalMastermind,
        initialPts: reconciledBase.pts,
        initialPos: reconciledBase.pos,
        initialRawGf: reconciledBase.gf,
        initialRawGa: reconciledBase.ga,
        rawGf: reconciledBase.gf,
        rawGa: reconciledBase.ga,
        firstHalfOutcomes,
        secondHalfOutcomes,
        allOutcomes: outcomePool,
      },
    };
  }, [
    phase,
    state?.pendingSeasonState,
    state?.year,
    state?.club?.id,
    state?.matchdayCall,
    state?.rivalClubName,
    effectiveTierClubs,
    playerOvr,
    tierBenchmarkOvr,
    tier,
    tactic,
    leagueSize,
    morale,
    moraleMod,
    state?.headCoachArchetype,
    state?.directorArchetype,
    (state?.club as any)?.fanStrategy,
    state?.fanStrategy,
    state?.club?.medicalLevel,
    state?.club?.academyLevel,
    hasTacticalMastermind,
    state?.pressureSecondHalfMod,
    halfMatchdays,
    totalMatchdays,
  ]);

  // 2. Distribute exact outcomes across visuals (locking 1st half scores & outcomes)
  const fixtures = useMemo<SimulatedFixture[]>(() => {
    const seed = (state?.year || 2026) * 10000 + Number(state?.club?.id || 1);
    const rng = createPRNG(seed + 101);
    const list: SimulatedFixture[] = [];

    const meta = (exactSeasonStats as any)?._meta;
    let outcomePool: ('W' | 'D' | 'L')[] = meta?.allOutcomes;

    if (!outcomePool || outcomePool.length < totalMatchdays) {
      const fallbackRng = createPRNG(seed);
      outcomePool = [
        ...Array(exactSeasonStats.wins).fill('W'),
        ...Array(exactSeasonStats.draws).fill('D'),
        ...Array(exactSeasonStats.losses).fill('L'),
      ];
      for (let i = outcomePool.length - 1; i > 0; i--) {
        const j = Math.floor(fallbackRng() * (i + 1));
        [outcomePool[i], outcomePool[j]] = [outcomePool[j], outcomePool[i]];
      }
    }

    const initialRawGf = meta?.initialRawGf ?? exactSeasonStats.gf;
    const initialRawGa = meta?.initialRawGa ?? exactSeasonStats.ga;
    const totalRawGf = meta?.rawGf ?? exactSeasonStats.gf;
    const totalRawGa = meta?.rawGa ?? exactSeasonStats.ga;

    let remainingGf1 = Math.round(initialRawGf * (halfMatchdays / totalMatchdays));
    let remainingGa1 = Math.round(initialRawGa * (halfMatchdays / totalMatchdays));
    let remainingGf2 = totalRawGf - remainingGf1;
    let remainingGa2 = totalRawGa - remainingGa1;

    for (let m = 1; m <= totalMatchdays; m++) {
      const opp = opponents[(m - 1) % opponents.length];
      const isHome = m % 2 === 1;
      const outcome = outcomePool[m - 1] || 'L';
      const pts = outcome === 'W' ? 2 : outcome === 'D' ? 1 : 0;

      const inFirstHalf = m <= halfMatchdays;
      const matchesLeftInHalf = inFirstHalf ? (halfMatchdays - m + 1) : (totalMatchdays - m + 1);
      const avgGfLeft = (inFirstHalf ? remainingGf1 : remainingGf2) / Math.max(1, matchesLeftInHalf);
      const avgGaLeft = (inFirstHalf ? remainingGa1 : remainingGa2) / Math.max(1, matchesLeftInHalf);

      let userGoals = Math.max(16, Math.round(avgGfLeft + (rng() * 4 - 2)));
      let oppGoals = Math.max(16, Math.round(avgGaLeft + (rng() * 4 - 2)));

      if (outcome === 'W') {
        if (userGoals <= oppGoals) userGoals = oppGoals + Math.floor(rng() * 3) + 1;
      } else if (outcome === 'D') {
        userGoals = oppGoals;
      } else {
        if (userGoals >= oppGoals) oppGoals = userGoals + Math.floor(rng() * 3) + 1;
      }

      if (inFirstHalf) {
        remainingGf1 -= userGoals;
        remainingGa1 -= oppGoals;
      } else {
        remainingGf2 -= userGoals;
        remainingGa2 -= oppGoals;
      }

      let momentum = 0;
      if (outcome === 'W') momentum = Math.round(52 + rng() * 34);
      else if (outcome === 'D') momentum = Math.round((rng() - 0.5) * 12);
      else momentum = -Math.round(42 + rng() * 44);

      list.push({
        matchday: m,
        opponent: {
          id: opp.id,
          name: opp.name,
          baseOvr: opp.baseOvr || tierBenchmarkOvr,
          color: (opp as any).color,
          color2: (opp as any).color2,
          logo: (opp as any).logo,
          fallbackLogo: (opp as any).fallbackLogo,
        },
        isHome,
        userGoals,
        oppGoals,
        outcome,
        pts,
        momentum,
        isUpset: outcome === 'W' && (playerOvr < (opp.baseOvr || tierBenchmarkOvr) - 2),
      });
    }

    return list;
  }, [totalMatchdays, halfMatchdays, opponents, exactSeasonStats, playerOvr, tierBenchmarkOvr, state?.year, state?.club?.id]);

  // 3. Safely sync to Zustand once per simulation phase without re-running on unrelated store updates
  const syncedPhaseSigRef = useRef<string>('');
  useEffect(() => {
    const totalGf = fixtures.reduce((sum, f) => sum + f.userGoals, 0);
    const totalGa = fixtures.reduce((sum, f) => sum + f.oppGoals, 0);
    const firstHalfSlice = fixtures.slice(0, halfMatchdays);
    const firstHalfGf = firstHalfSlice.reduce((sum, f) => sum + f.userGoals, 0);
    const firstHalfGa = firstHalfSlice.reduce((sum, f) => sum + f.oppGoals, 0);
    const targetMeta = (exactSeasonStats as any)?._meta;
    const syncSig = `${state?.year ?? 0}|${state?.club?.id ?? ''}|${phase}|${exactSeasonStats.pts}|${exactSeasonStats.pos}|${totalGf}|${totalGa}|${firstHalfGf}|${firstHalfGa}|${targetMeta?.secondHalfAppliedKey ?? ''}`;
    if (syncedPhaseSigRef.current === syncSig) return;
    syncedPhaseSigRef.current = syncSig;

    const latestState = useGameStore.getState();
    const currentPending = latestState?.pendingSeasonState as any;

    const reconciledBaseWithFixtures = latestState
      ? reconcileSeasonStatsWithLeagueTable(
          latestState,
          activeClubs,
          tier,
          {
            ...exactSeasonStats,
            gf: totalGf,
            ga: totalGa,
          },
          latestState.year
        )
      : {
          ...exactSeasonStats,
          gf: totalGf,
          ga: totalGa,
        };

    const reconciledWithFixtures = {
      ...reconciledBaseWithFixtures,
      _meta: {
        ...((reconciledBaseWithFixtures as any)?._meta || targetMeta || {}),
        firstHalfGf,
        firstHalfGa,
        firstHalfPlayed: firstHalfSlice.length,
      },
    };

    const needsSync =
      !currentPending ||
      currentPending.pts !== reconciledWithFixtures.pts ||
      currentPending.wins !== reconciledWithFixtures.wins ||
      currentPending.draws !== reconciledWithFixtures.draws ||
      currentPending.losses !== reconciledWithFixtures.losses ||
      currentPending.pos !== reconciledWithFixtures.pos ||
      currentPending.gf !== totalGf ||
      currentPending.ga !== totalGa ||
      currentPending._meta?.firstHalfGf !== firstHalfGf ||
      currentPending._meta?.firstHalfGa !== firstHalfGa ||
      Boolean(currentPending.decisionDay) !== Boolean(reconciledWithFixtures.decisionDay) ||
      currentPending._meta?.secondHalfAppliedKey !== targetMeta?.secondHalfAppliedKey ||
      !currentPending._meta?.firstHalfOutcomes;

    if (needsSync) {
      latestState.updateState({
        pendingSeasonState: reconciledWithFixtures,
      });
    }
  }, [exactSeasonStats, fixtures, halfMatchdays, phase, state?.year, state?.club?.id, activeClubs, tier]);

  const currentFixtureIndex = Math.max(0, Math.min(fixtures.length - 1, matchday - 1));
  const currentFixture = fixtures[currentFixtureIndex] || fixtures[0];

  const cumulativeStats = useMemo(() => {
    let wins = 0;
    let draws = 0;
    let losses = 0;
    let pts = 0;
    let gf = 0;
    let ga = 0;
    const outcomes: ('W' | 'D' | 'L')[] = [];

    for (let i = 0; i <= currentFixtureIndex; i++) {
      const f = fixtures[i];
      if (!f) continue;
      if (f.outcome === 'W') wins++;
      else if (f.outcome === 'D') draws++;
      else losses++;
      pts += f.pts;
      gf += f.userGoals;
      ga += f.oppGoals;
      outcomes.push(f.outcome);
    }

    return { wins, draws, losses, pts, gf, ga, lastFive: outcomes.slice(-5) };
  }, [fixtures, currentFixtureIndex]);

  const onLiveFixtureChangeRef = useRef(onLiveFixtureChange);
  useEffect(() => {
    onLiveFixtureChangeRef.current = onLiveFixtureChange;
  }, [onLiveFixtureChange]);

  const fixturesRef = useRef(fixtures);
  fixturesRef.current = fixtures;

  const emitLiveProgressForMatchday = React.useCallback(
    (day: number, endDay: number) => {
      const list = fixturesRef.current;
      if (!list || list.length === 0 || !onLiveFixtureChangeRef.current) return;
      const idx = Math.max(0, Math.min(list.length - 1, day - 1));
      const fix = list[idx] || list[0];
      if (!fix) return;

      let wins = 0;
      let draws = 0;
      let losses = 0;
      let gf = 0;
      let ga = 0;
      const outcomes: ('W' | 'D' | 'L')[] = [];
      for (let i = 0; i <= idx; i++) {
        const f = list[i];
        if (!f) continue;
        if (f.outcome === 'W') wins++;
        else if (f.outcome === 'D') draws++;
        else losses++;
        gf += f.userGoals;
        ga += f.oppGoals;
        outcomes.push(f.outcome);
      }

      onLiveFixtureChangeRef.current(fix, day, endDay, {
        matchday: day,
        targetEnd: endDay,
        wins,
        draws,
        losses,
        gf,
        ga,
        lastFive: outcomes.slice(-5),
        latestFixture: {
          opponentId: fix.opponent.id,
          opponentName: fix.opponent.name,
          opponentColor: fix.opponent.color,
          opponentColor2: fix.opponent.color2,
          opponentLogo: fix.opponent.logo,
          opponentFallbackLogo: fix.opponent.fallbackLogo,
          opponentOvr: fix.opponent.baseOvr,
          opponentStadium: fix.opponent.stadium,
          isHome: fix.isHome,
          userGoals: fix.userGoals,
          oppGoals: fix.oppGoals,
        },
      });
    },
    []
  );

  // Use useLayoutEffect so initial matchday and any fixture updates synchronize BEFORE browser paint
  useLayoutEffect(() => {
    emitLiveProgressForMatchday(matchday, targetEnd);
  }, [fixtures, matchday, targetEnd, emitLiveProgressForMatchday]);

  const progressFraction = Math.min(1, Math.max(0, (matchday - startDay) / Math.max(1, targetEnd - startDay)));

  const liveMomentumPercent = useMemo(() => {
    if (!currentFixture) return 0;
    const wave = Math.sin(progressFraction * Math.PI * 6) * 8;
    return Math.max(-95, Math.min(95, Math.round(currentFixture.momentum + wave)));
  }, [currentFixture, progressFraction]);

  const cupJackpotMatchday = useMemo(() => {
    return Math.min(targetEnd - 1, Math.max(startDay + 2, Math.floor(startDay + (targetEnd - startDay) * 0.3)));
  }, [startDay, targetEnd]);

  const dilemmaMatchday = useMemo(() => {
    return Math.min(targetEnd - 1, Math.max(startDay + 3, Math.floor(startDay + (targetEnd - startDay) * 0.62)));
  }, [startDay, targetEnd]);

  const handleResolveDilemma = (choice: 'A' | 'B') => {
    if (!activeDilemma || dilemmaFeedback) return;
    try {
      const opt = choice === 'A' ? activeDilemma.optA : activeDilemma.optB;
      const currentState = useGameStore.getState();
      const currentClub = currentState.club;

      const oldOvr = currentClub.baseOvr || 60;
      const newBudget = currentState.budget - opt.cost;
      const newOvr = Math.min(100, Math.max(35, oldOvr + opt.ovrChange));
      const actualDelta = newOvr - oldOvr;
      const newMorale = Math.min(100, Math.max(10, (currentClub.morale ?? 75) + opt.moraleChange));

      const ovrHistory = actualDelta !== 0 ? [
        {
          id: Math.random().toString(36).substring(7),
          season: currentState.year,
          change: actualDelta,
          reason: activeDilemma.titleEn,
          reasonDe: activeDilemma.titleDe,
        },
        ...(currentState.ovrHistory || [])
      ].slice(0, 30) : currentState.ovrHistory;

      const updatedClub = {
        ...currentClub,
        baseOvr: newOvr,
        morale: newMorale
      };
      const updatedWorldClubs = currentState.worldClubs
        ? {
            ...currentState.worldClubs,
            [currentClub.id]: {
              ...(currentState.worldClubs[currentClub.id] || currentClub),
              baseOvr: newOvr,
              morale: newMorale
            }
          }
        : currentState.worldClubs;

      const simPhase: 'first_half' | 'second_half' | 'full' =
        phase === 'first_half' || phase === 'second_half' ? phase : 'full';
      const nextFollowUp = activeDilemma.isFollowUp
        ? null
        : createPendingFollowUp(activeDilemma, choice, currentState.year, simPhase);

      const notificationTitle = activeDilemma.isFollowUp
        ? (lang === 'de' ? 'KAPITEL ABGESCHLOSSEN' : 'STORYLINE CONCLUDED')
        : nextFollowUp
        ? (lang === 'de' ? 'DILEMMA ENTSCHIEDEN · TEIL 1/2' : 'DILEMMA DECIDED · PART 1/2')
        : 'DILEMMA RESOLVED';

      currentState.updateState({
        budget: newBudget,
        club: updatedClub,
        worldClubs: updatedWorldClubs,
        ...(actualDelta !== 0 ? {
          startOfSeasonOvr: typeof currentState.startOfSeasonOvr === 'number' ? currentState.startOfSeasonOvr : oldOvr,
          lastOvr: typeof currentState.lastOvr === 'number' ? currentState.lastOvr : oldOvr,
          ...(actualDelta > 0
            ? { eventOvrGainThisSeason: (currentState.eventOvrGainThisSeason || 0) + actualDelta }
            : { signingFlopLossThisSeason: (currentState.signingFlopLossThisSeason || 0) + Math.abs(actualDelta) })
        } : {}),
        ovrHistory,
        midSeasonDilemmaResolvedYear: currentState.year,
        pendingDilemmaFollowUp: nextFollowUp,
        notifications: [
          {
            id: Math.random().toString(),
            type: opt.cost > 0 || opt.ovrChange < 0 ? 'info' : 'success',
            title: notificationTitle,
            message: `${lang === 'de' ? activeDilemma.titleDe : activeDilemma.titleEn}: ${lang === 'de' ? opt.textDe : opt.textEn} (${lang === 'de' ? opt.tagDe : opt.tagEn})`,
            read: false
          },
          ...(currentState.notifications || [])
        ]
      });

      const followUpHint = nextFollowUp
        ? (lang === 'de' ? ' · Nachspiel folgt später' : ' · Follow-up coming later')
        : activeDilemma.isFollowUp
        ? (lang === 'de' ? ' · Kapitel abgeschlossen' : ' · Arc concluded')
        : '';

      setDilemmaFeedback(
        lang === 'de'
          ? `Entscheidung bestätigt: ${opt.tagDe}${followUpHint} · Simulation läuft weiter...`
          : `Decision confirmed: ${opt.tagEn}${followUpHint} · Resuming campaign...`
      );
    } catch (err) {
      console.error('Failed to resolve managerial dilemma:', err);
    } finally {
      if (dilemmaTimeoutRef.current) clearTimeout(dilemmaTimeoutRef.current);
      dilemmaTimeoutRef.current = setTimeout(() => {
        setActiveDilemma(null);
        setDilemmaFeedback(null);
        isDilemmaActiveRef.current = false;
      }, 700);
    }
  };

  const handleClaimCupJackpot = () => {
    if (!activeCupJackpot) return;
    try {
      const currentState = useGameStore.getState();
      const jackpot = activeCupJackpot.jackpotAmount;

      currentState.updateState({
        budget: currentState.budget + jackpot,
        tvCupJackpotClaimedYear: currentState.year,
        notifications: [
          {
            id: Math.random().toString(),
            type: 'celebration',
            title: 'TV CUP JACKPOT DEPOSITED',
            message: `📺 TV Cup Tie against ${activeCupJackpot.giantName}: Sold-out arena & prime-time TV split injected +${formatMoney(jackpot, currentState.club?.country)} into treasury!`,
            read: false
          },
          ...(currentState.notifications || [])
        ]
      });
    } catch (err) {
      console.error('Failed to claim TV cup jackpot:', err);
    } finally {
      setActiveCupJackpot(null);
      isCupJackpotActiveRef.current = false;
    }
  };

  const onCompleteRef = React.useRef(onComplete);
  useEffect(() => { onCompleteRef.current = onComplete; }, [onComplete]);

  // Ticker Interval separated from render cycle
  useEffect(() => {
    const duration = 1800;
    const intervalTime = Math.max(45, duration / totalDaysInPhase);

    const timer = setInterval(() => {
      if (isDilemmaActiveRef.current || isCupJackpotActiveRef.current) {
        return;
      }

      const currentDay = currentTickRef.current;
      const freshState = useGameStore.getState();

      const lastSeasonHist = freshState.history && freshState.history.length > 0
        ? freshState.history[freshState.history.length - 1]
        : null;
      const isSameClubLastSeason = Boolean(
        lastSeasonHist && (!lastSeasonHist.clubName || lastSeasonHist.clubName === freshState.club?.name)
      );
      const wonAmateurCupLastYear = Boolean(
        isSameClubLastSeason && ((lastSeasonHist?.trophiesThisYear?.reg || 0) >= 1 || (lastSeasonHist?.trophiesThisYear?.dfb || 0) >= 1)
      );
      const seasonsPlayedAtClub = (freshState.history || []).filter(
        h => !h.clubName || h.clubName === freshState.club?.name
      ).length;
      const yearsSinceLastCupJackpot = freshState.tvCupJackpotClaimedYear
        ? freshState.year - freshState.tvCupJackpotClaimedYear
        : 99;
      const cupDrawRng = createPRNG((freshState.year || 2026) * 7919 + Number(freshState.club?.id || 1) * 131)();
      // Realistic rarity:
      // - Reserve teams never enter the National Cup
      // - At least 3 seasons cooldown between TV Cup Jackpots
      // - Winning the Amateur/Regional Cup last year qualifies for the National Cup 1st Round (50% chance of a prime-time TV Giant draw)
      // - Otherwise, only after Year 1 (seasonsPlayedAtClub >= 1), a rare ~14% wildcard draw chance (higher in Tier 3 at 18%, lower in Tier 5-6 at 10%)
      const wildcardProb = tier === 3 ? 0.18 : tier === 4 ? 0.14 : 0.10;
      const eligibleForTvCupDraw =
        !isReserveClub(clubName) &&
        yearsSinceLastCupJackpot >= 3 &&
        (wonAmateurCupLastYear ? cupDrawRng < 0.50 : (seasonsPlayedAtClub >= 1 && cupDrawRng < wildcardProb));

      if (
        tier >= 3 &&
        (phase === 'first_half' || phase === 'full') &&
        !hasClaimedCupJackpotRef.current &&
        freshState.tvCupJackpotClaimedYear !== freshState.year &&
        currentDay === cupJackpotMatchday &&
        eligibleForTvCupDraw
      ) {
        hasClaimedCupJackpotRef.current = true;
        isCupJackpotActiveRef.current = true;
        const normCountry = normalizeCountry(freshState.club?.country || currentCountry || 'GER');
        const domesticTier1Clubs = (activeClubs || []).filter(
          c =>
            c.tier === 1 &&
            normalizeCountry(c.country || 'GER') === normCountry &&
            !isReserveClub(c.name) &&
            (!c?.name || !clubName || c.name.toLowerCase() !== clubName.toLowerCase())
        );
        // Sort by OVR descending and pick from the top Tier 1 giants of the user's country
        const sortedGiants = [...domesticTier1Clubs].sort((a, b) => (b.baseOvr || 80) - (a.baseOvr || 80));
        const topGiantPool = sortedGiants.slice(0, Math.max(1, Math.min(5, Math.ceil(sortedGiants.length * 0.45))));
        const giantIdx = Math.floor(createPRNG((freshState.year || 2026) * 3571 + Number(freshState.club?.id || 1))() * Math.max(1, topGiantPool.length));
        const giant = topGiantPool.length > 0
          ? topGiantPool[giantIdx]
          : { name: normCountry === 'GER' ? 'THW Kiel' : 'National Giant', baseOvr: 84 };

        const cMult = getCountryMult(normCountry);
        const rawJackpot = (120000 + Math.floor(Math.random() * 130000)) * cMult;
        const jackpot = Math.max(25000, Math.round(rawJackpot / 5000) * 5000);
        const bPackage = getBroadcastingPackage(normCountry, false, { clubName, type: 'cup_qf' });
        const cupName = bPackage.nationalCupName || (normCountry === 'GER' ? 'DHB-Pokal' : 'National Cup');

        setActiveCupJackpot({
          giantName: giant.name,
          giantOvr: giant.baseOvr || 84,
          cupName,
          jackpotAmount: jackpot
        });
        return;
      }

      const simPhase: 'first_half' | 'second_half' | 'full' =
        phase === 'first_half' || phase === 'second_half' ? phase : 'full';
      const pendingFollowUpDue = isPendingFollowUpDue(freshState.pendingDilemmaFollowUp, freshState.year, simPhase);

      if (
        !hasTriggeredDilemmaRef.current &&
        (pendingFollowUpDue || freshState.midSeasonDilemmaResolvedYear !== freshState.year) &&
        !hasClaimedCupJackpotRef.current &&
        totalDaysInPhase >= 4 &&
        currentDay === dilemmaMatchday
      ) {
        hasTriggeredDilemmaRef.current = true;
        isDilemmaActiveRef.current = true;
        const dilemmaCountry = normalizeCountry(freshState.club?.country || currentCountry || 'GER');
        const dilemmaTier = freshState.club?.tier || tier || 1;
        const scaleDilemmaAmount = (eurTier1Amt: number): number => {
          if (eurTier1Amt === 0) return 0;
          const sign = eurTier1Amt < 0 ? -1 : 1;
          const scaled = Math.max(500, Math.round(getLeagueScaledVal(dilemmaTier, Math.abs(eurTier1Amt), dilemmaCountry) / 500) * 500);
          return sign * scaled;
        };
        const fmtMoney = (amt: number) => formatMoney(Math.abs(amt), dilemmaCountry);
        const fmtZero = formatMoney(0, dilemmaCountry);

        if (pendingFollowUpDue && freshState.pendingDilemmaFollowUp) {
          const followUp = buildFollowUpDilemma(
            freshState.pendingDilemmaFollowUp,
            scaleDilemmaAmount,
            fmtMoney
          );
          if (followUp) {
            setActiveDilemma(followUp);
            return;
          }
        }

        const seedDilemma =
          ((freshState.year || 2026) * 7 +
            Number(freshState.club?.id || 1) * 13 +
            ((freshState.history || []).length * 3)) >>> 0;
        const baseDilemma = MANAGERIAL_DILEMMAS[seedDilemma % MANAGERIAL_DILEMMAS.length];
        const medLvl = freshState.club?.medicalLevel || 1;
        const scaledCostA = scaleDilemmaAmount(baseDilemma.optA.cost);
        const scaledCostB = scaleDilemmaAmount(baseDilemma.optB.cost);

        const buildScaledDilemma = (d: ManagerialDilemma): ManagerialDilemma => {
          if (d.id === 'ligament_injury') {
            if (medLvl >= 2) {
              return {
                ...d,
                descriptionEn:
                  medLvl >= 3
                    ? 'Your leading scorer suffered a knee strain in matchday drills, but your Level 3+ Sports Science Lab is equipped for immediate free recovery and morale boosts.'
                    : 'Your leading scorer suffered a knee strain in matchday drills. Your Level 2 In-House Rehab Suite can treat him immediately at zero external clinic cost.',
                descriptionDe:
                  medLvl >= 3
                    ? 'Dein Top-Torjäger hat sich im Training verletzt, doch dein Sportwissenschaftliches Labor (Stufe 3+) ermöglicht eine kostenlose Sofort-Reha inklusive Moral-Schub.'
                    : 'Dein Top-Torjäger hat sich im Training verletzt. Deine vereinseigene Reha-Abteilung (Stufe 2) übernimmt die Sofort-Behandlung komplett kostenlos.',
                optA: {
                  textEn: medLvl >= 3 ? 'Sports Science Lab Fast-Track (Lvl 3+)' : 'In-House Rehab Suite Fast-Track (Lvl 2)',
                  textDe: medLvl >= 3 ? 'Sportwissenschaftliches Labor (Stufe 3+)' : 'Vereinseigene Reha-Abteilung (Stufe 2)',
                  cost: 0,
                  ovrChange: 0,
                  moraleChange: medLvl >= 3 ? 5 : 0,
                  tagEn:
                    medLvl >= 3
                      ? `Free (${fmtZero} · Lvl 3+ Lab) · 0 OVR Loss & +5 Morale`
                      : `Free (${fmtZero} · Lvl 2 Rehab) · Immediate Recovery (0 OVR Loss)`,
                  tagDe:
                    medLvl >= 3
                      ? `Kostenlos (${fmtZero} · Stufe 3+ Labor) · 0 GES Abzug & +5 Moral`
                      : `Kostenlos (${fmtZero} · Stufe 2 Reha) · Sofortige Genesung (0 GES Abzug)`,
                },
                optB: {
                  ...d.optB,
                  cost: 0,
                  tagEn: `Free (${fmtZero}) · Out 8 Matches (-2 OVR Deficit)`,
                  tagDe: `Kostenlos (${fmtZero}) · 8 Wochen Pause (-2 GES Defizit)`,
                },
              };
            }
            return {
              ...d,
              optA: {
                ...d.optA,
                cost: scaledCostA,
                tagEn: `-${fmtMoney(scaledCostA)} · Immediate Recovery (0 OVR Loss)`,
                tagDe: `-${fmtMoney(scaledCostA)} · Sofortige Genesung (0 GES Abzug)`,
              },
              optB: {
                ...d.optB,
                cost: 0,
                tagEn: `Free (${fmtZero}) · Out 8 Matches (-2 OVR Deficit)`,
                tagDe: `Kostenlos (${fmtZero}) · 8 Wochen Pause (-2 GES Defizit)`,
              },
            };
          }
          if (d.id === 'tapping_up') {
            return {
              ...d,
              optA: {
                ...d.optA,
                textDe: `Sofort für ${fmtMoney(scaledCostA)} verkaufen`,
                cost: scaledCostA,
                tagEn: `+${fmtMoney(scaledCostA)} Windfall · Key Player Departs (-2 OVR)`,
                tagDe: `+${fmtMoney(scaledCostA)} Einnahme · Schlüsselspieler geht (-2 GES)`,
              },
              optB: { ...d.optB, cost: scaledCostB },
            };
          }
          if (d.id === 'bonus_revolt') {
            return {
              ...d,
              descriptionEn: `Squad captains corner you in the tunnel demanding an emergency ${fmtMoney(scaledCostA)} promotion bonus pool before the derby.`,
              descriptionDe: `Der Mannschaftsrat fordert ultimativ eine Sonderprämie von ${fmtMoney(scaledCostA)} vor dem anstehenden Derby.`,
              optA: {
                ...d.optA,
                cost: scaledCostA,
                tagEn: `-${fmtMoney(scaledCostA)} · Squad Morale Surges (+15 Morale)`,
                tagDe: `-${fmtMoney(scaledCostA)} · Höchste Motivation (+15 Moral)`,
              },
              optB: {
                ...d.optB,
                cost: scaledCostB,
                tagDe: `${fmtZero} gespart · Mannschaft murrt (-10 Moral)`,
              },
            };
          }
          if (d.id === 'tactical_leak') {
            return {
              ...d,
              optA: {
                ...d.optA,
                cost: scaledCostA,
                tagEn: `-${fmtMoney(scaledCostA)} · Tactical System Upgrade (+1 OVR)`,
                tagDe: `-${fmtMoney(scaledCostA)} · System-Upgrade (+1 GES)`,
              },
              optB: {
                ...d.optB,
                cost: 0,
                tagEn: `Free (${fmtZero}) · Tactical Staleness (-1 OVR Drag)`,
                tagDe: `${fmtZero} Kosten · Vorhersehbare Spielzüge (-1 GES)`,
              },
            };
          }
          return d;
        };

        const pickedDilemma = buildScaledDilemma(baseDilemma);
        setActiveDilemma(pickedDilemma);
        return;
      }

      if (currentDay < targetEnd) {
        const nextDay = currentTickRef.current + 1;
        currentTickRef.current = nextDay;
        // Emit live progress in the exact same tick as setMatchday so React 18 batches
        // SimulatingOverlay + Standings + Season Snapshot into one atomic paint
        setMatchday(nextDay);
        emitLiveProgressForMatchday(nextDay, targetEnd);
      } else if (!hasCompletedRef.current) {
        hasCompletedRef.current = true;
        clearInterval(timer);
        setIsFinishing(true);
        if (finishTimeoutRef.current) clearTimeout(finishTimeoutRef.current);
        finishTimeoutRef.current = setTimeout(() => {
          setIsFadingOut(true);
          if (fadeTimeoutRef.current) clearTimeout(fadeTimeoutRef.current);
          fadeTimeoutRef.current = setTimeout(() => {
            onCompleteRef.current();
          }, 240);
        }, 360);
      }
    }, intervalTime);

    return () => clearInterval(timer);
  }, [targetEnd, totalDaysInPhase, tier, phase, cupJackpotMatchday, dilemmaMatchday, clubName, activeClubs]);

  const phaseLabel = phase === 'first_half'
    ? t(lang, '1st Half Campaign · Autumn Fixtures', `Hinrunde · Spieltage 1–${targetEnd}`)
    : phase === 'second_half'
    ? t(lang, '2nd Half Finale · Championship Deciders', 'Rückrunde & Entscheidungen')
    : t(lang, 'Season Campaign Progression', 'Saison-Simulation');

  const isMatchWin = currentFixture?.outcome === 'W';
  const isMatchDraw = currentFixture?.outcome === 'D';
  const isMatchLoss = currentFixture?.outcome === 'L';

  const formColorClass = isMatchWin
    ? 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30'
    : isMatchDraw
    ? 'text-amber-300 bg-amber-500/15 border-amber-500/30'
    : 'text-rose-400 bg-rose-500/15 border-rose-500/30';

  const formLabel = isMatchWin
    ? (currentFixture.isUpset
        ? `+3 Form · ${lang === 'de' ? 'Überraschungssieg!' : 'Upset Victory!'}`
        : `+2 Form · ${lang === 'de' ? 'Spieltag-Sieg' : 'Matchday Win'}`)
    : isMatchDraw
    ? `±0 Form · ${lang === 'de' ? 'Ausgeglichen' : 'Level Pegging'}`
    : (isRelegationSeason
        ? `-3 Form · ${lang === 'de' ? 'Abstiegskampf' : 'Relegation Struggle'}`
        : `-2 Form · ${lang === 'de' ? 'Unter Druck' : 'Under Pressure'}`);

  const headerDotClass = isMatchWin
    ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]'
    : isMatchDraw
    ? 'bg-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.8)]'
    : 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.8)]';

  const ambientGlowClass = isMatchWin
    ? 'bg-emerald-500/20'
    : isMatchDraw
    ? 'bg-amber-500/10'
    : 'bg-rose-500/20';

  return (
    <AnimatePresence>
      {!isFadingOut && inlineOverCourt && currentFixture && (
        <motion.div
          key="inline-courtside-match-center"
          data-testid="inline-court-simulation"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className="absolute inset-0 z-20 pointer-events-none flex flex-col justify-between p-2.5 sm:p-3.5 select-none"
        >
          {/* MOBILE (< 640px) COMPACT LIVE MATCHDAY + SCOREBOARD STRIP */}
          <div className="flex sm:hidden flex-col gap-1.5">
            <div className="pointer-events-auto bg-white/95 rounded-[18px] px-3 py-2.5 shadow-[0_12px_28px_rgba(15,23,42,0.16)] border border-black/[0.06] overflow-hidden relative">
              <div
                className="absolute top-0 inset-x-0 h-[3px]"
                style={{ background: brandTheme.progressGradient }}
              />
              <div className="flex items-center justify-between gap-2 text-[10px] font-semibold text-[#686D7B] mb-1.5 tabular-nums pt-0.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <CompetitionLogo
                    kind={brandTheme.competitionLogoKind}
                    country={currentCountry}
                    tier={tier}
                    className="w-4 h-4 object-contain shrink-0"
                  />
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide text-white shrink-0 ${
                      isMatchWin
                        ? 'bg-emerald-600'
                        : isMatchDraw
                        ? 'bg-amber-600'
                        : 'bg-rose-600'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                    <span>LIVE</span>
                  </span>
                  <span className="font-bold text-[#14161D] shrink-0">
                    MD {matchday}/{targetEnd}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <BroadcastLogo packageOrKey={broadcastPackage} size="xs" isModActive={isModActive} />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <ClubLogo
                    club={state?.club}
                    name={clubName}
                    clubId={state?.club?.id}
                    color={state?.club?.color}
                    color2={state?.club?.color2}
                    logo={state?.club?.logo}
                    fallbackLogo={state?.club?.fallbackLogo}
                    className="w-6 h-6 rounded-md object-contain shrink-0"
                  />
                  <span className="text-xs font-bold text-[#14161D] truncate">
                    {clubName} vs {currentFixture.opponent.name}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                  <span
                    className={`text-[17px] font-extrabold ${
                      isMatchWin
                        ? 'text-emerald-700'
                        : isMatchLoss
                        ? 'text-rose-700'
                        : 'text-[#14161D]'
                    }`}
                  >
                    {currentFixture.userGoals}
                  </span>
                  <span className="text-xs font-bold text-[#5C6270]">–</span>
                  <span className="text-[17px] font-bold text-[#686D7B]">
                    {currentFixture.oppGoals}
                  </span>
                  <ClubLogo
                    club={currentFixture.opponent as any}
                    name={currentFixture.opponent.name}
                    clubId={currentFixture.opponent.id}
                    color={currentFixture.opponent.color}
                    color2={currentFixture.opponent.color2}
                    logo={currentFixture.opponent.logo}
                    fallbackLogo={currentFixture.opponent.fallbackLogo}
                    className="w-6 h-6 rounded-md object-contain shrink-0"
                  />
                </div>
              </div>

              <div className="mt-2 w-full h-1.5 rounded-full bg-[#ECEAE4] overflow-hidden">
                <div
                  className="h-full w-full rounded-full origin-left transition-transform duration-150 will-change-transform"
                  style={{
                    background: brandTheme.progressGradient,
                    transform: `scaleX(${Math.max(0.06, progressFraction)})`,
                  }}
                />
              </div>
            </div>
          </div>

          {/* TABLET & DESKTOP (>= 640px) TWO FLOATING WHITE APPLE COURTSIDE LIVE MATCHDAY CARDS */}
          <div className="hidden sm:flex items-start justify-between gap-2.5">
            {/* Top-Left Live Matchday & Campaign Progress Card */}
            <div className="pointer-events-auto bg-white/95 rounded-[22px] px-3.5 py-3 shadow-[0_12px_30px_rgba(15,23,42,0.16)] border border-black/[0.06] min-w-0 sm:max-w-[295px] xl:max-w-[355px] overflow-hidden relative">
              <div
                className="absolute top-0 inset-x-0 h-[3px]"
                style={{ background: brandTheme.progressGradient }}
              />
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <CompetitionLogo
                    kind={brandTheme.competitionLogoKind}
                    country={currentCountry}
                    tier={tier}
                    className="w-4 h-4 object-contain shrink-0"
                  />
                  <span
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide text-white shrink-0 ${
                      isMatchWin
                        ? 'bg-emerald-600'
                        : isMatchDraw
                        ? 'bg-amber-600'
                        : 'bg-rose-600'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                    <span>LIVE</span>
                  </span>
                  <span className="text-[11px] font-bold text-[#14161D] tabular-nums shrink-0">
                    MD {matchday}/{targetEnd}
                  </span>
                </div>
                <div className="shrink-0">
                  <BroadcastLogo packageOrKey={broadcastPackage} size="xs" isModActive={isModActive} />
                </div>
              </div>

              <div className="mt-1.5 flex items-center gap-2 min-w-0">
                <ClubLogo
                  club={state?.club}
                  name={clubName}
                  clubId={state?.club?.id}
                  color={state?.club?.color}
                  color2={state?.club?.color2}
                  logo={state?.club?.logo}
                  fallbackLogo={state?.club?.fallbackLogo}
                  className="w-6 h-6 rounded-md object-contain shrink-0"
                />
                <h3 className="text-[14px] xl:text-[15px] font-bold tracking-tight text-[#14161D] leading-tight truncate">
                  {clubName} vs {currentFixture.opponent.name}
                </h3>
              </div>

              <div className="mt-2.5">
                <div className="flex items-center justify-between text-[10px] font-semibold text-[#686D7B] mb-1 tabular-nums">
                  <span className="truncate max-w-[205px]">{phaseLabel}</span>
                  <span className="text-[#14161D] font-bold">
                    {Math.round(progressFraction * 100)}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#ECEAE4] overflow-hidden">
                  <div
                    className="h-full w-full rounded-full origin-left transition-transform duration-150 will-change-transform"
                    style={{
                      background: brandTheme.progressGradient,
                      transform: `scaleX(${Math.max(0.06, progressFraction)})`,
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Top-Right Live Matchday Scoreboard Card */}
            <div className="pointer-events-auto bg-white/95 rounded-[22px] px-3.5 py-3 shadow-[0_12px_30px_rgba(15,23,42,0.16)] border border-black/[0.06] sm:min-w-[198px] xl:min-w-[228px] shrink-0">
              <div className="flex items-center justify-between gap-2 text-[10px] font-semibold text-[#686D7B] mb-2 tabular-nums">
                <span>
                  {cumulativeStats.wins}W–{cumulativeStats.draws}D–{cumulativeStats.losses}L
                </span>
                <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                  {cumulativeStats.pts} PTS
                </span>
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <ClubLogo
                      club={state?.club}
                      name={clubName}
                      clubId={state?.club?.id}
                      color={state?.club?.color}
                      color2={state?.club?.color2}
                      logo={state?.club?.logo}
                      fallbackLogo={state?.club?.fallbackLogo}
                      className="w-7 h-7 rounded-[8px] object-contain shrink-0"
                    />
                    <div className="flex flex-col min-w-0 leading-tight">
                      <span className="text-[12px] font-semibold text-[#14161D] truncate max-w-[104px]">
                        {clubName}
                      </span>
                      <span className="text-[10px] text-[#525866] tabular-nums">
                        OVR {playerOvr} · {currentFixture.isHome ? 'Home' : 'Away'}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`text-[20px] xl:text-[22px] font-bold tracking-tight tabular-nums leading-none shrink-0 ${
                      isMatchWin
                        ? 'text-emerald-700'
                        : isMatchLoss
                        ? 'text-rose-700'
                        : 'text-[#14161D]'
                    }`}
                  >
                    {currentFixture.userGoals}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <ClubLogo
                      club={currentFixture.opponent as any}
                      name={currentFixture.opponent.name}
                      clubId={currentFixture.opponent.id}
                      color={currentFixture.opponent.color}
                      color2={currentFixture.opponent.color2}
                      logo={currentFixture.opponent.logo}
                      fallbackLogo={currentFixture.opponent.fallbackLogo}
                      className="w-7 h-7 rounded-[8px] object-contain shrink-0"
                    />
                    <div className="flex flex-col min-w-0 leading-tight">
                      <span className="text-[12px] font-semibold text-[#14161D] truncate max-w-[104px]">
                        {currentFixture.opponent.name}
                      </span>
                      <span className="text-[10px] text-[#525866] tabular-nums">
                        OVR {currentFixture.opponent.baseOvr}
                      </span>
                    </div>
                  </div>
                  <span className="text-[20px] xl:text-[22px] font-bold text-[#686D7B] tracking-tight tabular-nums leading-none shrink-0">
                    {currentFixture.oppGoals}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* BOTTOM-RIGHT COMPACT MOMENTUM & OUTCOME STRIP (Lifted cleanly above Bottom-Left Camera Switcher!) */}
          <div className="flex items-end justify-end mb-12 sm:mb-14">
            <div className="pointer-events-auto bg-white/95 rounded-[16px] sm:rounded-[18px] px-3 sm:px-3.5 py-1.5 sm:py-2 shadow-[0_10px_26px_rgba(15,23,42,0.15)] border border-black/[0.06] flex items-center gap-2.5 sm:gap-3 max-w-[68%] sm:max-w-full">
              <div className="flex flex-col min-w-[104px] sm:min-w-[140px]">
                <div className="flex items-center justify-between text-[10px] font-semibold text-[#525866] mb-1">
                  <span>Momentum</span>
                  <span
                    className={`font-bold tabular-nums ${
                      isMatchWin
                        ? 'text-emerald-700'
                        : isMatchDraw
                        ? 'text-amber-700'
                        : 'text-rose-700'
                    }`}
                  >
                    {isFinishing
                      ? 'Full Time'
                      : isMatchWin
                      ? 'WIN +2P'
                      : isMatchDraw
                      ? 'DRAW +1P'
                      : 'LOSS'}
                  </span>
                </div>
                <div className="w-full h-1.5 sm:h-2 bg-[#ECEAE4] rounded-full relative overflow-hidden">
                  <div className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-black/15 z-10" />
                  {liveMomentumPercent >= 0 ? (
                    <div
                      className="absolute left-1/2 top-0 bottom-0 bg-emerald-600 rounded-r-full transition-all duration-150"
                      style={{ width: `${Math.min(50, liveMomentumPercent / 2)}%` }}
                    />
                  ) : (
                    <div
                      className="absolute top-0 bottom-0 bg-rose-600 rounded-l-full transition-all duration-150"
                      style={{
                        right: '50%',
                        width: `${Math.min(50, Math.abs(liveMomentumPercent) / 2)}%`,
                      }}
                    />
                  )}
                </div>
              </div>
              <span className="text-[11px] font-semibold text-[#14161D] whitespace-nowrap hidden sm:inline">
                {formLabel}
              </span>
            </div>
          </div>
        </motion.div>
      )}

      {!isFadingOut && !inlineOverCourt && (
        <motion.div
          key="apple-sports-match-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
          data-broadcast-dark="true"
          className="fixed inset-0 z-[9999] bg-[#07080d]/92 flex flex-col items-center justify-center p-4 sm:p-6 select-none"
        >
          <div
            className="absolute top-0 inset-x-0 h-[2px] pointer-events-none"
            style={{ background: brandTheme.topHairlineGradient }}
          />

          <motion.div 
            initial={{ scale: 0.95, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.97, opacity: 0, y: 6 }}
            transition={{ type: "spring", damping: 28, stiffness: 360 }}
            className="w-full max-w-[380px] sm:max-w-[420px] bg-[#0e1018]/98 rounded-3xl p-6 sm:p-7 flex flex-col items-center relative overflow-hidden"
            style={{
              border: `1px solid ${brandTheme.cardBorder}`,
              boxShadow: `0 30px 90px rgba(0,0,0,0.9), ${brandTheme.cardGlow}`,
            }}
          >
            <div
              className="absolute top-0 inset-x-0 h-1 pointer-events-none"
              style={{ background: brandTheme.progressGradient }}
            />
            <div 
              className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-56 h-56 blur-[52px] rounded-full pointer-events-none transition-opacity duration-300 ${ambientGlowClass}`} 
            />

            <div className="flex items-center justify-between w-full mb-5 relative z-10 gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <CompetitionLogo
                  kind={brandTheme.competitionLogoKind}
                  country={currentCountry}
                  tier={tier}
                  className="w-5 h-5 object-contain shrink-0"
                />
                <span className={`w-2 h-2 rounded-full animate-pulse shrink-0 ${headerDotClass}`} />
                <span className="text-[10px] sm:text-[11px] uppercase font-bold tracking-widest text-zinc-200 truncate">
                  {phaseLabel}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <BroadcastLogo packageOrKey={broadcastPackage} size="xs" isModActive={isModActive} />
                <span className="text-[11px] font-mono font-semibold text-zinc-300 px-2 py-0.5 rounded-full bg-white/5 border border-white/10 tabular-nums">
                  MD {matchday}/{targetEnd}
                </span>
              </div>
            </div>

            <div className="w-full grid grid-cols-5 items-center justify-items-center mb-5 relative z-10 bg-black/40 rounded-2xl p-4 border border-white/[0.08]">
              <div className="col-span-2 flex flex-col items-center text-center gap-1.5 w-full">
                <div className="w-11 h-11 rounded-2xl bg-white/5 border border-white/15 p-1 flex items-center justify-center shadow-inner">
                  <ClubLogo 
                    club={state?.club}
                    name={clubName} 
                    clubId={state?.club?.id}
                    color={state?.club?.color}
                    color2={state?.club?.color2}
                    logo={state?.club?.logo}
                    fallbackLogo={state?.club?.fallbackLogo}
                    className="w-full h-full object-contain" 
                  />
                </div>
                <span className="text-xs font-bold text-white truncate max-w-[90px] sm:max-w-[110px]">
                  {clubName}
                </span>
                <span className="text-[10px] font-mono text-zinc-400">
                  OVR {playerOvr}
                </span>
              </div>

              <div className="col-span-1 flex flex-col items-center justify-center">
                <div className="flex items-center gap-1.5 text-2xl sm:text-3xl font-light tracking-tight text-white tabular-nums font-mono">
                  <span className={isMatchWin ? 'text-emerald-400 font-semibold' : isMatchLoss ? 'text-rose-400 font-semibold' : 'text-amber-300 font-semibold'}>
                    {currentFixture.userGoals}
                  </span>
                  <span className="text-zinc-500 text-lg sm:text-xl font-thin">:</span>
                  <span className={isMatchLoss ? 'text-emerald-400 font-semibold' : isMatchWin ? 'text-zinc-400' : 'text-amber-300 font-semibold'}>
                    {currentFixture.oppGoals}
                  </span>
                </div>
                <span className={`text-[10px] uppercase tracking-wider mt-1 font-bold px-2 py-0.5 rounded-full border ${
                  isMatchWin
                    ? 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30'
                    : isMatchDraw
                    ? 'text-amber-300 bg-amber-500/15 border-amber-500/30'
                    : 'text-rose-400 bg-rose-500/15 border-rose-500/30'
                }`}>
                  {isFinishing 
                    ? 'Full Time' 
                    : isMatchWin 
                    ? 'FT · WIN (+2P)' 
                    : isMatchDraw 
                    ? 'FT · DRAW (+1P)' 
                    : 'FT · LOSS'}
                </span>
              </div>

              <div className="col-span-2 flex flex-col items-center text-center gap-1.5 w-full">
                <div className="w-11 h-11 rounded-2xl bg-white/5 border border-white/15 p-1 flex items-center justify-center shadow-inner">
                  <ClubLogo 
                    club={currentFixture.opponent as any}
                    name={currentFixture.opponent.name} 
                    clubId={currentFixture.opponent.id}
                    color={currentFixture.opponent.color}
                    color2={currentFixture.opponent.color2}
                    logo={currentFixture.opponent.logo}
                    fallbackLogo={currentFixture.opponent.fallbackLogo}
                    className="w-full h-full object-contain" 
                  />
                </div>
                <span className="text-xs font-bold text-zinc-200 truncate max-w-[90px] sm:max-w-[110px]">
                  {currentFixture.opponent.name}
                </span>
                <span className="text-[10px] font-mono text-zinc-400">
                  OVR {currentFixture.opponent.baseOvr}
                </span>
              </div>
            </div>

            <div className="w-full flex flex-col gap-2 mb-4 relative z-10">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-zinc-400 font-medium">Momentum Swings</span>
                <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold tracking-tight uppercase tabular-nums ${formColorClass}`}>
                  {formLabel}
                </span>
              </div>

              <div className="w-full h-2.5 bg-black/60 rounded-full border border-white/10 relative overflow-hidden flex items-center">
                <div className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-white/20 z-10" />
                {liveMomentumPercent >= 0 ? (
                  <motion.div 
                    className="absolute left-1/2 top-0 bottom-0 bg-gradient-to-r from-sky-500 to-emerald-400 rounded-r-full shadow-[0_0_12px_rgba(52,211,153,0.6)]"
                    style={{ width: `${Math.min(50, liveMomentumPercent / 2)}%` }}
                    transition={{ type: "spring", stiffness: 300, damping: 20 }}
                  />
                ) : (
                  <motion.div 
                    className="absolute top-0 bottom-0 bg-gradient-to-l from-rose-500 to-amber-500 rounded-l-full shadow-[0_0_12px_rgba(244,63,94,0.6)]"
                    style={{ 
                      right: '50%', 
                      width: `${Math.min(50, Math.abs(liveMomentumPercent) / 2)}%` 
                    }}
                    transition={{ type: "spring", stiffness: 300, damping: 20 }}
                  />
                )}
              </div>

              <div className="flex items-center justify-between h-4 px-1 gap-1">
                {Array.from({ length: 24 }).map((_, i) => {
                  const distanceFromCenter = Math.abs(i - 11.5) / 11.5;
                  const isActive = liveMomentumPercent >= 0 
                    ? i >= 12 && ((i - 12) / 12) <= (liveMomentumPercent / 100)
                    : i < 12 && ((12 - i) / 12) <= (Math.abs(liveMomentumPercent) / 100);
                  
                  const barScale = Math.max(0.2, Math.min(1, Math.abs(Math.sin((i / 24) * Math.PI + progressFraction * 4)) * (1 - distanceFromCenter * 0.4)));

                  return (
                    <div 
                      key={i}
                      className={`flex-1 h-3.5 rounded-full transition-transform duration-150 will-change-transform ${
                        isActive
                          ? liveMomentumPercent >= 0 ? 'bg-emerald-400' : 'bg-rose-400'
                          : isMatchDraw ? 'bg-amber-400/40' : 'bg-white/10'
                      }`}
                      style={{ transform: `scaleY(${barScale})` }}
                    />
                  );
                })}
              </div>
            </div>

            <div className="w-full flex items-center justify-between pt-3 border-t border-white/[0.08] relative z-10 text-[11px] text-zinc-400">
              <span className="flex items-center gap-1.5">
                <i className={`fas fa-chess-knight text-[10px] ${isMatchWin ? 'text-emerald-400' : isMatchDraw ? 'text-amber-400' : 'text-rose-400'}`} />
                <span className="truncate max-w-[150px]">{tactic}</span>
              </span>
              <span className="font-semibold text-zinc-300">
                {isFinishing 
                  ? `${cumulativeStats.pts} Pts (${cumulativeStats.wins}W ${cumulativeStats.draws}D ${cumulativeStats.losses}L)`
                  : `${cumulativeStats.wins}W ${cumulativeStats.draws}D ${cumulativeStats.losses}L · ${Math.round(progressFraction * 100)}%`}
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}

      {activeCupJackpot && state?.club && (
        <TvCupTieModal
          userClub={state.club}
          opponent={{
            name: activeCupJackpot.giantName,
            baseOvr: activeCupJackpot.giantOvr,
            tier: 1,
          }}
          cupName={activeCupJackpot.cupName}
          jackpotAmount={activeCupJackpot.jackpotAmount}
          lang={lang}
          onClaim={handleClaimCupJackpot}
        />
      )}

      {activeDilemma && (
          <div data-broadcast-dark="true" className="fixed inset-0 z-[10050] flex items-center justify-center p-3 sm:p-5 bg-[#05060a]/90 animate-in fade-in duration-200">
          <motion.div
            initial={{ scale: 0.92, opacity: 0, y: 15 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 10 }}
            transition={{ type: 'spring', damping: 26, stiffness: 320 }}
            className="bg-[#12131c] border border-rose-500/30 rounded-3xl max-w-lg w-full max-h-[min(92dvh,92vh)] overflow-y-auto overscroll-contain custom-scrollbar p-5 sm:p-7 shadow-[0_25px_80px_rgba(244,63,94,0.25)] relative flex flex-col cursor-default"
          >
            <div className="absolute top-0 inset-x-0 h-1.5 bg-gradient-to-r from-amber-500 via-rose-500 to-red-500 pointer-events-none" />
            <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-64 h-64 bg-rose-500/10 rounded-full blur-3xl pointer-events-none" />

            <div className="flex items-center justify-between gap-2 mb-4 flex-wrap">
              <div className="flex items-center gap-2">
                <span className="relative flex h-3 w-3 shrink-0">
                  <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${activeDilemma.isFollowUp ? 'bg-amber-400' : 'bg-rose-400'}`} />
                  <span className={`relative inline-flex rounded-full h-3 w-3 ${activeDilemma.isFollowUp ? 'bg-amber-500' : 'bg-rose-500'}`} />
                </span>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-widest uppercase border ${
                  activeDilemma.isFollowUp
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                    : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                }`}>
                  {lang === 'de'
                    ? `SPIELTAG ${matchday} · ${activeDilemma.partLabelDe || 'KRISEN-SITZUNG'}`
                    : `MATCHDAY ${matchday} · ${activeDilemma.partLabelEn || 'MANAGERIAL DILEMMA'}`}
                </span>
              </div>
              <div className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-white/[0.06] text-zinc-400 border border-white/[0.08]">
                {lang === 'de' ? 'Simulation Pausiert' : 'Simulation Paused'}
              </div>
            </div>

            <div className="mb-5">
              {(activeDilemma.priorChoiceNoteEn || activeDilemma.priorChoiceNoteDe) && (
                <p className="text-[11px] font-medium text-amber-300/90 mb-1.5">
                  {lang === 'de' ? activeDilemma.priorChoiceNoteDe : activeDilemma.priorChoiceNoteEn}
                </p>
              )}
              <h3 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight leading-snug">
                {lang === 'de' ? activeDilemma.titleDe : activeDilemma.titleEn}
              </h3>
              <p className="text-xs text-zinc-400 mt-2 leading-relaxed">
                {lang === 'de' ? activeDilemma.descriptionDe : activeDilemma.descriptionEn}
              </p>
            </div>

            <div className="space-y-3 mb-4">
              <button
                onClick={() => handleResolveDilemma('A')}
                disabled={Boolean(dilemmaFeedback)}
                className="w-full bg-[#181926] hover:bg-white/[0.04] active:scale-[0.99] border border-white/[0.08] hover:border-amber-500/30 rounded-2xl p-4 text-left transition flex items-center justify-between gap-3 cursor-pointer group disabled:opacity-50"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-xs sm:text-sm font-semibold text-white group-hover:text-amber-300 transition">
                    {lang === 'de' ? activeDilemma.optA.textDe : activeDilemma.optA.textEn}
                  </div>
                  <div className="mt-1">
                    <span className="inline-block text-[10px] font-medium px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-300 border border-amber-500/20">
                      {lang === 'de' ? activeDilemma.optA.tagDe : activeDilemma.optA.tagEn}
                    </span>
                  </div>
                </div>
                <i className="fas fa-chevron-right text-xs text-zinc-500 group-hover:text-white transition shrink-0" />
              </button>

              <button
                onClick={() => handleResolveDilemma('B')}
                disabled={Boolean(dilemmaFeedback)}
                className="w-full bg-[#181926] hover:bg-white/[0.04] active:scale-[0.99] border border-white/[0.08] hover:border-rose-500/30 rounded-2xl p-4 text-left transition flex items-center justify-between gap-3 cursor-pointer group disabled:opacity-50"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-xs sm:text-sm font-semibold text-white group-hover:text-rose-300 transition">
                    {lang === 'de' ? activeDilemma.optB.textDe : activeDilemma.optB.textEn}
                  </div>
                  <div className="mt-1">
                    <span className="inline-block text-[10px] font-medium px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-300 border border-rose-500/20">
                      {lang === 'de' ? activeDilemma.optB.tagDe : activeDilemma.optB.tagEn}
                    </span>
                  </div>
                </div>
                <i className="fas fa-chevron-right text-xs text-zinc-500 group-hover:text-white transition shrink-0" />
              </button>
            </div>

            {dilemmaFeedback && (
              <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs text-center flex items-center justify-center gap-2">
                <i className="fas fa-circle-check" />
                <span>{dilemmaFeedback}</span>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
