export interface DilemmaOption {
  textEn: string;
  textDe: string;
  cost: number;
  ovrChange: number;
  moraleChange: number;
  tagEn: string;
  tagDe: string;
}

export interface ManagerialDilemma {
  id: string;
  titleEn: string;
  titleDe: string;
  descriptionEn: string;
  descriptionDe: string;
  optA: DilemmaOption;
  optB: DilemmaOption;
  partLabelEn?: string;
  partLabelDe?: string;
  isFollowUp?: boolean;
  priorChoiceNoteEn?: string;
  priorChoiceNoteDe?: string;
  followUpFor?: {
    A?: string;
    B?: string;
  };
}

export interface PendingDilemmaFollowUp {
  followUpId: string;
  sourceDilemmaId: string;
  sourceChoice: 'A' | 'B';
  sourceTitleEn: string;
  sourceTitleDe: string;
  sourceChoiceTextEn: string;
  sourceChoiceTextDe: string;
  triggerYear: number;
  triggerPhase: 'second_half' | 'any';
}

export const FOLLOW_UP_DILEMMAS: Record<string, ManagerialDilemma> = {
  tapping_up_windfall_review: {
    id: 'tapping_up_windfall_review',
    isFollowUp: true,
    partLabelEn: 'FOLLOW-UP · PART 2',
    partLabelDe: 'NACHSPIEL · TEIL 2',
    titleEn: 'Fan Q&A: Reinvest the Sale Windfall',
    titleDe: 'Fan-Forum: Transfererlös investieren',
    descriptionEn: 'Supporters and the board question why the mid-season playmaker sale fee is still sitting in reserves. How do you answer?',
    descriptionDe: 'Fans und Beirat fragen nach, warum die Ablöse aus dem Spielmacher-Verkauf noch auf dem Konto liegt. Wie reagierst du?',
    optA: {
      textEn: 'Fund Short-Term Replacement Package',
      textDe: 'Sofortigen Ersatz-Deal finanzieren',
      cost: 55000,
      ovrChange: 2,
      moraleChange: 6,
      tagEn: '-€55k · Squad Rebuilt (+2 OVR · +6 Morale)',
      tagDe: '-55.000 € · Kader gestärkt (+2 GES · +6 Moral)',
    },
    optB: {
      textEn: 'Ring-Fence Cash for Club Reserves',
      textDe: 'Geld für Rücklagen sichern',
      cost: 0,
      ovrChange: 0,
      moraleChange: -6,
      tagEn: 'Keep Reserves · Fan Frustration (-6 Morale)',
      tagDe: 'Rücklagen sichern · Fan-Unmut (-6 Moral)',
    },
  },
  tapping_up_agent_leak: {
    id: 'tapping_up_agent_leak',
    isFollowUp: true,
    partLabelEn: 'FOLLOW-UP · PART 2',
    partLabelDe: 'NACHSPIEL · TEIL 2',
    titleEn: 'Agent Leaks Contract Dispute to Press',
    titleDe: 'Berater leakt Vertragsstreit an Presse',
    descriptionEn: 'Your blocked playmaker’s agent went to regional reporters claiming broken promises. The board wants the distraction closed immediately.',
    descriptionDe: 'Der Berater deines gehaltenen Spielmachers kritisiert den Klub öffentlich in der Lokalpresse. Der Beirat fordert Ruhe.',
    optA: {
      textEn: 'Pay Mediation & Loyalty Settlement',
      textDe: 'Einigung & Treuebonus zahlen',
      cost: 35000,
      ovrChange: 1,
      moraleChange: 12,
      tagEn: '-€35k · Locker Room Peace (+1 OVR · +12 Morale)',
      tagDe: '-35.000 € · Ruhe im Team (+1 GES · +12 Moral)',
    },
    optB: {
      textEn: 'Hold Firm & Back Club Discipline',
      textDe: 'Hart bleiben & Linie verteidigen',
      cost: 0,
      ovrChange: 0,
      moraleChange: -8,
      tagEn: 'Save Cash · Media Storm (-8 Morale)',
      tagDe: '0 € · Medien-Wirbel (-8 Moral)',
    },
  },
  derby_tickets_disciplinary: {
    id: 'derby_tickets_disciplinary',
    isFollowUp: true,
    partLabelEn: 'FOLLOW-UP · PART 2',
    partLabelDe: 'NACHSPIEL · TEIL 2',
    titleEn: 'League Hearing: Packed Terrace Incident',
    titleDe: 'Liga-Anhörung: Vorfall in der Fankurve',
    descriptionEn: 'A smoke flare ignited in the expanded home standing block during the derby. The disciplinary board invites your response.',
    descriptionDe: 'Im ausgeweiteten Heim-Stehblock wurde beim Derby Pyrotechnik gezündet. Das Sportgericht fordert eine Stellungnahme.',
    optA: {
      textEn: 'Accept Fine & Joint Fan-Safety Pledge',
      textDe: 'Strafe & Sicherheitskonzept akzeptieren',
      cost: 22000,
      ovrChange: 0,
      moraleChange: 6,
      tagEn: '-€22k · Fair-Play Respect (+6 Morale)',
      tagDe: '-22.000 € · Fair-Play-Bonus (+6 Moral)',
    },
    optB: {
      textEn: 'Contest the Ruling Publicly',
      textDe: 'Urteil öffentlich anfechten',
      cost: 0,
      ovrChange: 0,
      moraleChange: -5,
      tagEn: 'Free (€0) · Prolonged Board Tension (-5 Morale)',
      tagDe: '0 € · Anhaltende Unruhe (-5 Moral)',
    },
  },
  derby_tickets_boycott: {
    id: 'derby_tickets_boycott',
    isFollowUp: true,
    partLabelEn: 'FOLLOW-UP · PART 2',
    partLabelDe: 'NACHSPIEL · TEIL 2',
    titleEn: 'Supporter Group Silent-Protest Threat',
    titleDe: 'Ultras drohen mit Stimmungsboykott',
    descriptionEn: 'Upset over the corporate-seat derby move, active supporter groups threaten fifteen minutes of silence at your next home game.',
    descriptionDe: 'Nach dem VIP-Verkauf beim Derby drohen Fanclubs mit 15 Minuten Schweigen beim nächsten Heimspiel.',
    optA: {
      textEn: 'Subsidize Away-Bus & Fan Tickets',
      textDe: 'Fanbusse & Ticketrabatt sponsern',
      cost: 25000,
      ovrChange: 0,
      moraleChange: 12,
      tagEn: '-€25k · Bridge Rebuilt (+12 Morale)',
      tagDe: '-25.000 € · Frieden geschlossen (+12 Moral)',
    },
    optB: {
      textEn: 'Stay Committed to Hospitality Yield',
      textDe: 'VIP-Kurs konsequent fortsetzen',
      cost: -20000,
      ovrChange: 0,
      moraleChange: -7,
      tagEn: '+€20k VIP Upsell · Chilly Arena (-7 Morale)',
      tagDe: '+20.000 € VIP-Erlös · Kühle Halle (-7 Moral)',
    },
  },
  sponsor_integrity_new_bids: {
    id: 'sponsor_integrity_new_bids',
    isFollowUp: true,
    partLabelEn: 'FOLLOW-UP · PART 2',
    partLabelDe: 'NACHSPIEL · TEIL 2',
    titleEn: 'New Jersey Partners Respond to Your Stand',
    titleDe: 'Neue Sponsoren reagieren auf eure Haltung',
    descriptionEn: 'Your decision to cut ties with the controversial sponsor earned regional praise. Two replacement offers sit on your desk.',
    descriptionDe: 'Euer konsequenter Sponsoren-Ausstieg sorgte für positive Schlagzeilen. Zwei Nachfolge-Angebote liegen vor.',
    optA: {
      textEn: 'Sign Long-Term Local Family Brand',
      textDe: 'Regionalen Traditions-Partner binden',
      cost: -40000,
      ovrChange: 0,
      moraleChange: 8,
      tagEn: '+€40k Clean Deal · Strong Goodwill (+8 Morale)',
      tagDe: '+40.000 € · Starkes Image (+8 Moral)',
    },
    optB: {
      textEn: 'Take Highest Short-Term Bridge Offer',
      textDe: 'Höchstes Kurzfrist-Angebot nehmen',
      cost: -70000,
      ovrChange: 0,
      moraleChange: -2,
      tagEn: '+€70k Fast Cash · Skeptical Press (-2 Morale)',
      tagDe: '+70.000 € · Skeptische Presse (-2 Moral)',
    },
  },
  sponsor_integrity_ethics_review: {
    id: 'sponsor_integrity_ethics_review',
    isFollowUp: true,
    partLabelEn: 'FOLLOW-UP · PART 2',
    partLabelDe: 'NACHSPIEL · TEIL 2',
    titleEn: 'Board Ethics Committee Review',
    titleDe: 'Ethik-Prüfung durch den Beirat',
    descriptionEn: 'Co-sponsors raised concerns after you kept the disputed jersey partner on board. The committee requests a formal response.',
    descriptionDe: 'Co-Sponsoren äußern Bedenken, nachdem der umstrittene Partner an Bord blieb. Der Beirat verlangt ein Statement.',
    optA: {
      textEn: 'Fund Independent Compliance Audit',
      textDe: 'Unabhängiges Audit finanzieren',
      cost: 30000,
      ovrChange: 0,
      moraleChange: 8,
      tagEn: '-€30k · Restores Board Trust (+8 Morale)',
      tagDe: '-30.000 € · Vertrauen gesichert (+8 Moral)',
    },
    optB: {
      textEn: 'Ride Out Criticism Until Summer',
      textDe: 'Kritik bis zum Sommer aussitzen',
      cost: 0,
      ovrChange: 0,
      moraleChange: -9,
      tagEn: 'Free (€0) · Reputational Drag (-9 Morale)',
      tagDe: '0 € · Imageschaden (-9 Moral)',
    },
  },
  academy_wonderkid_spotlight: {
    id: 'academy_wonderkid_spotlight',
    isFollowUp: true,
    partLabelEn: 'FOLLOW-UP · PART 2',
    partLabelDe: 'NACHSPIEL · TEIL 2',
    titleEn: 'Youth Breakthrough Headline',
    titleDe: 'Nachwuchs-Juwel sorgt für Schlagzeilen',
    descriptionEn: 'The U19 backcourt talent you tied down just earned national youth call-up buzz. Performance staff pitches a development push.',
    descriptionDe: 'Das gehaltene U19-Rückraumtalent steht vor dem Sprung ins Nationalteam. Das Trainerteam schlägt ein Förderpaket vor.',
    optA: {
      textEn: 'Invest in Specialist Shooting Mentor',
      textDe: 'Individuellen Wurf-Mentor engagieren',
      cost: 22000,
      ovrChange: 1,
      moraleChange: 6,
      tagEn: '-€22k · Accelerated Leap (+1 OVR · +6 Morale)',
      tagDe: '-22.000 € · Entwicklungssprung (+1 GES · +6 Moral)',
    },
    optB: {
      textEn: 'Keep Him Grounded in Regular Rotation',
      textDe: 'Behutsam in der Rotation aufbauen',
      cost: 0,
      ovrChange: 0,
      moraleChange: 3,
      tagEn: 'Free (€0) · Steady Progress (+3 Morale)',
      tagDe: '0 € · Ruhiger Aufbau (+3 Moral)',
    },
  },
  academy_parents_reassurance: {
    id: 'academy_parents_reassurance',
    isFollowUp: true,
    partLabelEn: 'FOLLOW-UP · PART 2',
    partLabelDe: 'NACHSPIEL · TEIL 2',
    titleEn: 'Academy Families Seek Assurances',
    titleDe: 'Jugend-Eltern fordern Klarheit',
    descriptionEn: 'Rival scouts are citing your U19 sale to recruit local prospects away. Academy directors want a visible commitment.',
    descriptionDe: 'Rivalen nutzen den Verkauf deines U19-Talents im Recruiting gegen euch. Die Jugendleitung fordert ein klares Signal.',
    optA: {
      textEn: 'Host Open Academy Reinvestment Day',
      textDe: 'Reinvestitions-Tag im Nachwuchs starten',
      cost: 25000,
      ovrChange: 1,
      moraleChange: 7,
      tagEn: '-€25k · Pipeline Protected (+1 OVR · +7 Morale)',
      tagDe: '-25.000 € · Talentbasis gestärkt (+1 GES · +7 Moral)',
    },
    optB: {
      textEn: 'Keep Fee Focused on First-Team Cash',
      textDe: 'Erlös bei den Profis belassen',
      cost: 0,
      ovrChange: 0,
      moraleChange: -6,
      tagEn: 'Keep Cash · Recruiting Doubt (-6 Morale)',
      tagDe: 'Geld gesichert · Zweifel im Umfeld (-6 Moral)',
    },
  },
  referee_followup_summons: {
    id: 'referee_followup_summons',
    isFollowUp: true,
    partLabelEn: 'FOLLOW-UP · PART 2',
    partLabelDe: 'NACHSPIEL · TEIL 2',
    titleEn: 'League Discipline Follow-Up Summons',
    titleDe: 'Nachladung durch den Ligaausschuss',
    descriptionEn: 'After your fiery post-match defense, league officials ask you to co-sign a fair-play statement before the run-in.',
    descriptionDe: 'Nach deiner scharfen Schiedsrichter-Kritik bittet die Liga vor dem Saisonendspurt um eine gemeinsame Fair-Play-Erklärung.',
    optA: {
      textEn: 'Co-Sign Respect Statement Calmly',
      textDe: 'Sachliches Fair-Play-Statement mittragen',
      cost: 0,
      ovrChange: 0,
      moraleChange: 4,
      tagEn: 'Free (€0) · Calm Relations (+4 Morale)',
      tagDe: '0 € · Wogen geglättet (+4 Moral)',
    },
    optB: {
      textEn: 'Double Down With Legal Representation',
      textDe: 'Mit Anwalt weiter Druck machen',
      cost: 18000,
      ovrChange: 0,
      moraleChange: 9,
      tagEn: '-€18k · Fierce Locker-Room Loyalty (+9 Morale)',
      tagDe: '-18.000 € · Voller Rückhalt (+9 Moral)',
    },
  },
  referee_pundit_critique: {
    id: 'referee_pundit_critique',
    isFollowUp: true,
    partLabelEn: 'FOLLOW-UP · PART 2',
    partLabelDe: 'NACHSPIEL · TEIL 2',
    titleEn: 'Pundits Question Club Edge',
    titleDe: 'TV-Experten zweifeln an der Bissigkeit',
    descriptionEn: 'Following your diplomatic post-match tone, weekend TV analysts claim your club is too polite in tight finals.',
    descriptionDe: 'Nach deinem ruhigen Statement behaupten TV-Experten, deinem Klub fehle in engen Spielen die nötige Härte.',
    optA: {
      textEn: 'Book High-Impact Mental Coach Session',
      textDe: 'Mental-Coach für die Endphase holen',
      cost: 18000,
      ovrChange: 1,
      moraleChange: 5,
      tagEn: '-€18k · Sharper Edge (+1 OVR · +5 Morale)',
      tagDe: '-18.000 € · Mehr Biss (+1 GES · +5 Moral)',
    },
    optB: {
      textEn: 'Ignore Noise & Trust Game Plan',
      textDe: 'Ruhe bewahren & Plan vertrauen',
      cost: 0,
      ovrChange: 0,
      moraleChange: -3,
      tagEn: 'Free (€0) · Mild Press Noise (-3 Morale)',
      tagDe: '0 € · Leichte Kritik (-3 Moral)',
    },
  },
  hall_lease_city_rebate: {
    id: 'hall_lease_city_rebate',
    isFollowUp: true,
    partLabelEn: 'FOLLOW-UP · PART 2',
    partLabelDe: 'NACHSPIEL · TEIL 2',
    titleEn: 'City Hall Sustainability Grant',
    titleDe: 'Städtischer Nachhaltigkeits-Zuschuss',
    descriptionEn: 'Your co-funded LED retrofit cut peak energy load ahead of schedule. The council offers either a cash rebate or arena show upgrades.',
    descriptionDe: 'Die mitfinanzierte LED-Umrüstung senkte den Verbrauch schneller als geplant. Die Stadt bietet einen Zuschuss oder Show-Upgrade.',
    optA: {
      textEn: 'Take Direct Energy Rebate Cash',
      textDe: 'Direkten Förderzuschuss abrufen',
      cost: -32000,
      ovrChange: 0,
      moraleChange: 2,
      tagEn: '+€32k Rebate · Clean Ledger (+2 Morale)',
      tagDe: '+32.000 € Zuschuss · Stabile Kasse (+2 Moral)',
    },
    optB: {
      textEn: 'Upgrade Matchday Light Show',
      textDe: 'In Einlauf-Lichtshow investieren',
      cost: 0,
      ovrChange: 0,
      moraleChange: 10,
      tagEn: 'Free Upgrade · Electric Home Intro (+10 Morale)',
      tagDe: 'Kostenloses Upgrade · Gänsehaut-Einlauf (+10 Moral)',
    },
  },
  hall_lease_floor_fatigue: {
    id: 'hall_lease_floor_fatigue',
    isFollowUp: true,
    partLabelEn: 'FOLLOW-UP · PART 2',
    partLabelDe: 'NACHSPIEL · TEIL 2',
    titleEn: 'Auxiliary Gym Floor Complaints',
    titleDe: 'Beschwerden über harten Hallenboden',
    descriptionEn: 'Several veterans report sore knees after weeks in the cramped auxiliary gym. Your physio recommends immediate relief.',
    descriptionDe: 'Mehrere Routiniers klagen nach Wochen in der Nebenhalle über Knieprobleme. Die Physio rät zum sofortigen Handeln.',
    optA: {
      textEn: 'Rent Sprung-Floor Private Facility',
      textDe: 'Moderne Halle kurzfristig anmieten',
      cost: 24000,
      ovrChange: 1,
      moraleChange: 6,
      tagEn: '-€24k · Recovery Restored (+1 OVR · +6 Morale)',
      tagDe: '-24.000 € · Frische Gelenke (+1 GES · +6 Moral)',
    },
    optB: {
      textEn: 'Lighten Weekly Contact Drills',
      textDe: 'Trainingsbelastung herunterfahren',
      cost: 0,
      ovrChange: -1,
      moraleChange: 2,
      tagEn: 'Free (€0) · Reduced Sharpness (-1 OVR · +2 Morale)',
      tagDe: '0 € · Weniger Schärfe (-1 GES · +2 Moral)',
    },
  },
};

export function createPendingFollowUp(
  dilemma: ManagerialDilemma,
  choice: 'A' | 'B',
  currentYear: number,
  currentPhase: 'first_half' | 'second_half' | 'full'
): PendingDilemmaFollowUp | null {
  const followUpId = dilemma.followUpFor?.[choice];
  if (!followUpId || !FOLLOW_UP_DILEMMAS[followUpId]) return null;
  const opt = choice === 'A' ? dilemma.optA : dilemma.optB;
  const isFirstHalf = currentPhase === 'first_half';
  return {
    followUpId,
    sourceDilemmaId: dilemma.id,
    sourceChoice: choice,
    sourceTitleEn: dilemma.titleEn,
    sourceTitleDe: dilemma.titleDe,
    sourceChoiceTextEn: opt.textEn,
    sourceChoiceTextDe: opt.textDe,
    triggerYear: isFirstHalf ? currentYear : currentYear + 1,
    triggerPhase: isFirstHalf ? 'second_half' : 'any',
  };
}

export function isPendingFollowUpDue(
  pending: PendingDilemmaFollowUp | null | undefined,
  currentYear: number,
  currentPhase: 'first_half' | 'second_half' | 'full'
): boolean {
  if (!pending || !FOLLOW_UP_DILEMMAS[pending.followUpId]) return false;
  if (currentYear > pending.triggerYear) return true;
  if (currentYear < pending.triggerYear) return false;
  if (pending.triggerPhase === 'any') return true;
  return currentPhase === 'second_half' || currentPhase === 'full';
}

export function buildFollowUpDilemma(
  pending: PendingDilemmaFollowUp,
  scaleAmount: (eurTier1Amt: number) => number,
  fmtMoney: (amt: number) => string
): ManagerialDilemma | null {
  const base = FOLLOW_UP_DILEMMAS[pending.followUpId];
  if (!base) return null;

  const formatScaledTag = (template: string, rawCost: number, scaledCost: number): string => {
    if (rawCost === 0 || scaledCost === rawCost) return template;
    const absRaw = Math.abs(rawCost);
    const kToken = `${Math.round(absRaw / 1000)}k`;
    const deToken = `${Math.round(absRaw / 1000)}.000 €`;
    const formatted = fmtMoney(scaledCost);
    if (template.includes(`€${kToken}`)) {
      return template.replace(`€${kToken}`, formatted);
    }
    if (template.includes(deToken)) {
      return template.replace(deToken, formatted);
    }
    return template;
  };

  const scaledA = scaleAmount(base.optA.cost);
  const scaledB = scaleAmount(base.optB.cost);

  return {
    ...base,
    isFollowUp: true,
    priorChoiceNoteEn: `Following "${pending.sourceTitleEn}" → ${pending.sourceChoiceTextEn}`,
    priorChoiceNoteDe: `Nach „${pending.sourceTitleDe}“ → ${pending.sourceChoiceTextDe}`,
    optA: {
      ...base.optA,
      cost: scaledA,
      tagEn: formatScaledTag(base.optA.tagEn, base.optA.cost, scaledA),
      tagDe: formatScaledTag(base.optA.tagDe, base.optA.cost, scaledA),
    },
    optB: {
      ...base.optB,
      cost: scaledB,
      tagEn: formatScaledTag(base.optB.tagEn, base.optB.cost, scaledB),
      tagDe: formatScaledTag(base.optB.tagDe, base.optB.cost, scaledB),
    },
  };
}
