import { Club, YouthDepartureRecord, YouthPoachInterest, YouthProspect } from '../types';
import { formatMoney, getLeagueScaledVal, isReserveClub } from '../data/gameConstants';

export type YouthFlightRiskTier = 'locked' | 'steady' | 'restless' | 'critical';

export interface YouthRiskProfile {
  commitment: number;
  riskTier: YouthFlightRiskTier;
  riskLabel: string;
  annualPoachChancePct: number;
  shieldSeasonsLeft: number;
  isFinalU19Year: boolean;
  isFinalGraduateSeason: boolean;
  hasActiveBid: boolean;
}

export interface YouthOffseasonContext {
  pipeline: YouthProspect[];
  currentYear: number;
  clubName: string;
  clubCountry: string;
  playedTier: number;
  academyLevel: number;
  clubOvr: number;
  relegated: boolean;
  promoted: boolean;
  wonTitle: boolean;
  headCoachArchetype?: string;
  directorArchetype?: string;
  managerSkills?: string[];
  clubVision?: string;
  rebuildYouthAccelSeasons?: number;
  rivalClubs: Array<{ name: string; country?: string; tier?: number; baseOvr?: number }>;
  rng?: () => number;
}

export interface YouthOffseasonOutcome {
  updatedPipeline: YouthProspect[];
  departures: YouthDepartureRecord[];
  departedSummaryStrings: string[];
  solidarityCompensation: number;
  returningLoans: string[];
  expiredShieldNames: string[];
  newPoachBidNames: string[];
  matureCount: number;
  agedOutCount: number;
  walkedCount: number;
  poachedCount: number;
}

const EXPORT_POWERHOUSE_COUNTRIES = new Set(['ARG', 'BRA', 'COL', 'URU', 'CHI', 'ECU']);

function normCountry(c?: string): string {
  return (c || 'GER').trim().toUpperCase();
}

export function clampCommitment(val: number): number {
  return Math.max(5, Math.min(100, Math.round(val)));
}

export function getInitialProspectCommitment(
  prospect: Pick<YouthProspect, 'type' | 'boost' | 'isTrialist' | 'isForeignImport'>,
  academyLevel: number = 1
): number {
  const base = prospect.isTrialist
    ? 86
    : prospect.type === 'generational' || (prospect.boost || 1) >= 3
      ? 72
      : prospect.type === 'top_prospect' || (prospect.boost || 1) === 2
        ? 78
        : 84;
  const facilityBoost = Math.max(0, (academyLevel - 1) * 3);
  const foreignAdjust = prospect.isForeignImport ? -4 : 0;
  return clampCommitment(base + facilityBoost + foreignAdjust);
}

/**
 * Standard transfer valuation of a youth prospect (shared between YouthModal, sellYouthProspect, and rival poaching bids).
 */
export function calculateYouthMarketValue(
  prospect: Pick<YouthProspect, 'boost' | 'type'>,
  tier: number,
  country: string
): number {
  const cleanCountry = normCountry(country);
  const boostVal = prospect.boost || 1;
  if (EXPORT_POWERHOUSE_COUNTRIES.has(cleanCountry)) {
    if (prospect.type === 'generational' || boostVal >= 3) {
      return 1800000 + (boostVal >= 3 ? 400000 : 0);
    }
    if (prospect.type === 'top_prospect' || boostVal >= 2) {
      return 600000 + boostVal * 150000;
    }
    return 150000 + boostVal * 50000;
  }

  const effBoost = Math.min(3, Math.max(1, boostVal));
  const tier1BaseFee: Record<number, number> = {
    1: 75000,
    2: 220000,
    3: 650000,
  };
  const rawBase = tier1BaseFee[effBoost] || 75000;
  let fee = Math.round(getLeagueScaledVal(tier, rawBase, cleanCountry));
  if (prospect.type === 'generational') fee = Math.round(fee * 1.25);
  else if (prospect.type === 'top_prospect') fee = Math.round(fee * 1.15);
  return fee;
}

/**
 * Cost to counter-offer a rival poaching bid and lock in a fresh 2-season Contract Shield.
 */
export function calculateCounterOfferCost(
  prospect: Pick<YouthProspect, 'boost' | 'type' | 'poachInterest'>,
  tier: number,
  country: string
): number {
  const baseShield = Math.round(getLeagueScaledVal(tier, 35000, country));
  const boostMult = 1 + Math.max(0, (prospect.boost || 1) - 1) * 0.35;
  const bidPremium = prospect.poachInterest ? 1.25 : 1.0;
  return Math.round(baseShield * boostMult * bidPremium);
}

/**
 * Cost for a proactive Pathway Talk / Individual Mentorship session to restore commitment.
 */
export function calculatePathwayTalkCost(tier: number, country: string): number {
  return Math.round(getLeagueScaledVal(tier, 12000, country));
}

/**
 * Picks a plausible named rival club interested in poaching or signing a youth prospect.
 */
export function pickRivalPoacherClub(
  rivalClubs: Array<{ name: string; country?: string; tier?: number; baseOvr?: number }>,
  ownClubName: string,
  ownCountry: string,
  ownTier: number,
  prospectBoost: number,
  forFreeSeniorMove: boolean,
  rng: () => number
): { name: string; country: string; tier: number } {
  const cleanOwnName = ownClubName.trim().toLowerCase();
  const cleanCountry = normCountry(ownCountry);
  const candidates = (rivalClubs || []).filter(
    (c) => c?.name && c.name.trim().toLowerCase() !== cleanOwnName && !isReserveClub(c.name)
  );

  if (candidates.length === 0) {
    return { name: 'Continental Division 1 Club', country: cleanCountry, tier: 1 };
  }

  let pool: typeof candidates = [];
  if (forFreeSeniorMove) {
    // Aged-out or impatient graduate signs a senior contract with a same-country peer or one tier up/down
    pool = candidates.filter(
      (c) =>
        normCountry(c.country) === cleanCountry &&
        Math.abs((c.tier || 2) - ownTier) <= 1
    );
    if (pool.length === 0) {
      pool = candidates.filter((c) => Math.abs((c.tier || 2) - ownTier) <= 1);
    }
  } else {
    // Poachers are stronger clubs: domestic Tier 1 giants or elite Champions League clubs
    const eliteDomestic = candidates.filter(
      (c) =>
        normCountry(c.country) === cleanCountry &&
        (c.tier || 2) <= Math.max(1, ownTier - 1) &&
        ((c.baseOvr || 70) >= 78 || (c.tier || 2) === 1)
    );
    const euroGiants = candidates.filter(
      (c) => (c.tier || 2) === 1 && (c.baseOvr || 70) >= 84
    );

    if (prospectBoost >= 3 && euroGiants.length > 0 && (ownTier === 1 || rng() < 0.55)) {
      pool = euroGiants;
    } else if (eliteDomestic.length > 0) {
      pool = eliteDomestic;
    } else if (euroGiants.length > 0) {
      pool = euroGiants;
    } else {
      pool = candidates.filter((c) => (c.tier || 2) <= Math.max(1, ownTier));
    }
  }

  const finalPool = pool.length > 0 ? pool : candidates;
  const picked = finalPool[Math.floor(rng() * finalPool.length)] || finalPool[0];
  return {
    name: picked.name,
    country: normCountry(picked.country || cleanCountry),
    tier: picked.tier || 1,
  };
}

/**
 * Computes annual poaching probability for an individual prospect so UI & offseason engine share the exact same math.
 */
export function computeProspectPoachProbability(params: {
  prospect: YouthProspect;
  currentYear: number;
  playedTier: number;
  academyLevel: number;
  activeCohortSize: number;
  hasTalentScout: boolean;
  relegated?: boolean;
}): number {
  const {
    prospect,
    currentYear,
    playedTier,
    academyLevel,
    activeCohortSize,
    hasTalentScout,
    relegated = false,
  } = params;

  if (prospect.isLoanedOut) return 0;

  const commitment = clampCommitment(
    prospect.commitment ?? getInitialProspectCommitment(prospect, academyLevel)
  );
  const boost = prospect.boost || 1;
  const isStar = boost >= 3 || prospect.type === 'generational';
  const shieldActive =
    Boolean(prospect.isProtected) &&
    (prospect.protectionExpiresYear === undefined || prospect.protectionExpiresYear > currentYear);

  // Base poaching pressure
  let prob = isStar ? 0.36 : boost === 2 ? 0.22 : 0.12;
  if (boost >= 4) prob = 0.46;

  // Active unresolved rival poaching bid dramatically raises raid completion risk if ignored
  if (prospect.poachInterest) {
    prob += shieldActive ? 0.24 : 0.36;
  }

  // Low commitment accelerates departures
  if (commitment < 45) {
    prob += 0.26;
  } else if (commitment < 65) {
    prob += 0.13;
  } else if (commitment >= 85) {
    prob -= 0.06;
  }

  // Cohort overcrowding (hoarding 7+ prospects creates playing-time bottleneck)
  if (activeCohortSize > 6) {
    prob += Math.min(0.24, (activeCohortSize - 6) * 0.05);
  }

  // Sitting mature in academy without pathway makes rival poaching much easier
  if ((prospect.timer || 0) <= 0) {
    prob += 0.14 + Math.min(0.2, (prospect.seasonsReady || 0) * 0.15);
  }

  // Lower-tier clubs face heavier raids from top-flight buyers
  if (playedTier > 1) {
    prob += (playedTier - 1) * 0.09 + (isStar ? 0.1 : 0.03);
  }

  // Relegation triggers youth exodus pressure
  if (relegated) {
    prob += 0.18;
  }

  // Academy facility retention shield (helps significantly, never makes autopilot immune)
  const facilityReduction = (academyLevel - 1) * 0.06;
  prob -= facilityReduction;
  if (academyLevel >= 5 && !prospect.poachInterest && commitment >= 70 && activeCohortSize <= 6) {
    prob *= isStar ? 0.38 : 0.24;
  }

  // Active 2-year legal contract shield
  if (shieldActive) {
    const baseDefense = (prospect.protectionDefenseChance || 45 + 10 * academyLevel) / 100;
    const shieldFactor = Math.max(0.18, 1 - Math.min(0.88, baseDefense * 0.85));
    prob *= shieldFactor;
  }

  if (hasTalentScout) {
    prob *= 0.65;
  }

  return Math.max(0.03, Math.min(0.92, prob));
}

/**
 * UI-friendly risk profile for rendering badges, meters, and warnings on every prospect card.
 */
export function evaluateProspectRiskProfile(
  prospect: YouthProspect,
  currentYear: number,
  playedTier: number,
  academyLevel: number,
  activeCohortSize: number,
  hasTalentScout: boolean
): YouthRiskProfile {
  const commitment = clampCommitment(
    prospect.commitment ?? getInitialProspectCommitment(prospect, academyLevel)
  );
  const shieldActive =
    Boolean(prospect.isProtected) &&
    (prospect.protectionExpiresYear === undefined || prospect.protectionExpiresYear > currentYear);
  const shieldSeasonsLeft = shieldActive
    ? Math.max(1, (prospect.protectionExpiresYear ?? currentYear + 2) - currentYear)
    : 0;
  const isFinalU19Year = (prospect.age || 16) >= 19;
  const isFinalGraduateSeason = (prospect.timer || 0) <= 0 && (prospect.seasonsReady || 0) >= 1;
  const hasActiveBid = Boolean(prospect.poachInterest);
  const poachProb = computeProspectPoachProbability({
    prospect,
    currentYear,
    playedTier,
    academyLevel,
    activeCohortSize,
    hasTalentScout,
  });

  let riskTier: YouthFlightRiskTier = 'steady';
  let riskLabel = 'Committed';

  if (prospect.isLoanedOut) {
    riskTier = 'locked';
    riskLabel = 'On Farm Loan';
  } else if (isFinalU19Year || isFinalGraduateSeason || hasActiveBid || commitment < 45 || poachProb >= 0.45) {
    riskTier = 'critical';
    riskLabel = hasActiveBid
      ? 'Rival Bid Active'
      : isFinalU19Year
        ? 'Final U19 Year'
        : isFinalGraduateSeason
          ? 'Demanding 1st Team'
          : 'Flight Risk';
  } else if (commitment < 68 || poachProb >= 0.24 || (!shieldActive && (prospect.boost || 1) >= 3)) {
    riskTier = 'restless';
    riskLabel = commitment < 68 ? 'Restless' : 'Scouted by Rivals';
  } else if (shieldActive && commitment >= 75) {
    riskTier = 'locked';
    riskLabel = `Shielded (${shieldSeasonsLeft}y)`;
  }

  return {
    commitment,
    riskTier,
    riskLabel,
    annualPoachChancePct: Math.round(poachProb * 100),
    shieldSeasonsLeft,
    isFinalU19Year,
    isFinalGraduateSeason,
    hasActiveBid,
  };
}

/**
 * Generates an interactive rival poaching bid for a high-value or restless prospect entering the next season.
 */
function buildPoachInterest(
  prospect: YouthProspect,
  nextYear: number,
  playedTier: number,
  clubCountry: string,
  rivalClubs: YouthOffseasonContext['rivalClubs'],
  ownClubName: string,
  rng: () => number
): YouthPoachInterest {
  const rival = pickRivalPoacherClub(
    rivalClubs,
    ownClubName,
    clubCountry,
    playedTier,
    prospect.boost || 1,
    false,
    rng
  );
  const marketVal = calculateYouthMarketValue(prospect, playedTier, clubCountry);
  // Active rival bidding war pays 15%–35% premium if you cash in proactively!
  const premiumMult = 1.15 + rng() * 0.2;
  const offerFee = Math.round(marketVal * premiumMult);

  const reasons =
    (prospect.timer || 0) <= 0
      ? [
          `Offering immediate senior minutes after U19 graduation`,
          `Testing your resolve with a senior-pathway buyout bid`,
        ]
      : (prospect.boost || 1) >= 3
        ? [
            `Top-flight scouts targeting breakthrough ${prospect.position || 'U19'} prodigy`,
            `Aggressive continental raid with fast-track pro deal`,
          ]
        : [
            `Monitoring academy depth bottleneck for a quick buyout`,
            `Looking to lure developing ${prospect.position || 'U19'} talent`,
          ];

  return {
    clubName: rival.name,
    clubCountry: rival.country,
    clubTier: rival.tier,
    offerFee,
    expiresSeason: nextYear,
    reason: reasons[Math.floor(rng() * reasons.length)] || reasons[0],
  };
}

/**
 * Resolves a full end-of-season Youth Academy cycle:
 * 1. Ages every prospect (+1 year) and advances training timers & loan returns.
 * 2. Expires 2-year Contract Shields cleanly.
 * 3. Updates player commitment based on overcrowding, club trajectory (relegation/promotion/title),
 *    and time spent sitting idle at graduation.
 * 4. Processes hard U19 age-outs (age >= 20), impatient graduate walkouts (seasonsReady >= 2),
 *    and scale-aware rival poaching (1 cap for lean <=4 cohort, up to 2 for 5–7, up to 3 for 8+ hoarded cohorts).
 * 5. Attaches fresh interactive rival poaching bids (`poachInterest`) for the upcoming season so
 *    active managers can Accept Bid for profit, Counter & Retain, or Promote.
 */
export function processYouthAcademyOffseason(ctx: YouthOffseasonContext): YouthOffseasonOutcome {
  const rng = ctx.rng || Math.random;
  const nextYear = ctx.currentYear + 1;
  const academyLevel = ctx.academyLevel || 1;
  const playedTier = ctx.playedTier || 1;
  const clubCountry = normCountry(ctx.clubCountry);
  const hasTalentScout = (ctx.managerSkills || []).includes('talentscout');
  const isYouthCoach = ctx.headCoachArchetype === 'Youth Developer' || hasTalentScout;
  const isYouthVision = ctx.clubVision === 'Youth Academy Focus';

  const activeCountStart = ctx.pipeline.filter((p) => !p.isLoanedOut).length;
  // Scale-aware poaching cap: lean managed cohorts stay protected (max 1), while hoarded 8–12 cohorts can lose multiple players
  const maxPoachesThisSeason = activeCountStart >= 8 ? 3 : activeCountStart >= 5 ? 2 : 1;

  const departures: YouthDepartureRecord[] = [];
  const departedSummaryStrings: string[] = [];
  const returningLoans: string[] = [];
  const expiredShieldNames: string[] = [];
  const newPoachBidNames: string[] = [];

  let solidarityCompensation = 0;
  let poachedCount = 0;
  let agedOutCount = 0;
  let walkedCount = 0;

  // Step 1: Advance age, seasonsInAcademy, loan returns, training timers, shield expiry, and commitment
  const agedPipeline: YouthProspect[] = ctx.pipeline.map((te) => {
    const nextAge = (te.age || 16) + 1;
    const nextSeasonsInAcademy = (te.seasonsInAcademy || 0) + 1;
    const baseCommitment = clampCommitment(
      te.commitment ?? getInitialProspectCommitment(te, academyLevel)
    );

    // Returning from 1-season farm loan
    if (te.isLoanedOut && nextYear >= (te.loanReturnSeason || 0)) {
      returningLoans.push(te.name);
      return {
        ...te,
        age: nextAge,
        seasonsInAcademy: nextSeasonsInAcademy,
        isLoanedOut: false,
        loanBonusEarned: true,
        timer: Math.max(0, (te.timer || 0) - 1),
        seasonsReady: 0,
        commitment: clampCommitment(baseCommitment + 8),
        poachInterest: null,
      };
    }

    if (te.isLoanedOut) {
      return {
        ...te,
        age: nextAge,
        seasonsInAcademy: nextSeasonsInAcademy,
      };
    }

    // Check if Contract Shield expired entering nextYear
    let isProtected = Boolean(te.isProtected);
    let protectionExpiresYear = te.protectionExpiresYear;
    if (isProtected) {
      if (protectionExpiresYear === undefined) {
        // Legacy save migration: old permanent shields now carry 1 remaining grace year
        protectionExpiresYear = nextYear + 1;
      } else if (protectionExpiresYear <= nextYear) {
        isProtected = false;
        protectionExpiresYear = undefined;
        expiredShieldNames.push(te.name);
      }
    }

    // Advance development timer
    const wasAlreadyMature = (te.timer || 0) <= 0;
    const coachAccel = isYouthCoach ? 0.2 : 0;
    const rebuildBonus = (ctx.rebuildYouthAccelSeasons || 0) > 0 ? 0.3 : 0;
    const accelChance = Math.min(
      0.95,
      (academyLevel >= 5 ? 0.65 : academyLevel >= 4 ? 0.45 : academyLevel >= 3 ? 0.25 : 0) +
        coachAccel +
        rebuildBonus
    );
    const progress = (te.timer || 0) > 1 && rng() < accelChance ? 2 : 1;
    const nextTimer = Math.max(0, (te.timer || 0) - progress);

    // Track seasons sitting idle as a mature graduate
    const nextSeasonsReady = wasAlreadyMature ? (te.seasonsReady || 0) + 1 : 0;

    // Dynamic commitment delta
    let commitDelta = 0;
    // Overcrowding bottleneck penalty when hoarding 7+ prospects
    if (activeCountStart > 6) {
      commitDelta -= (activeCountStart - 6) * 5;
    }
    // Sitting mature without promotion/loan/sale drains patience sharply
    if (wasAlreadyMature) {
      commitDelta -= 22;
    } else if (nextSeasonsInAcademy >= 3) {
      // Long-tenured academy players grow restless waiting for a pathway
      commitDelta -= 10;
    } else {
      commitDelta -= 3;
    }
    // Unanswered rival poaching bid turns their head
    if (te.poachInterest) {
      commitDelta -= 14;
    }
    // Club sporting momentum & culture
    if (ctx.relegated) commitDelta -= 18;
    if (ctx.promoted || ctx.wonTitle) commitDelta += 9;
    if (isYouthVision) commitDelta += 5;
    if (isYouthCoach) commitDelta += 4;
    if (academyLevel >= 4) commitDelta += 3;

    return {
      ...te,
      age: nextAge,
      seasonsInAcademy: nextSeasonsInAcademy,
      timer: nextTimer,
      seasonsReady: nextSeasonsReady,
      isProtected,
      protectionExpiresYear,
      commitment: clampCommitment(baseCommitment + commitDelta),
    };
  });

  // Step 2: Process natural departures (Age-Outs, Impatient Graduate Walkouts, and Rival Poaching)
  // Evaluate higher-risk / star / targeted prospects first so hoarding stars has real teeth
  const remaining: YouthProspect[] = [];

  for (const te of agedPipeline) {
    if (te.isLoanedOut || returningLoans.includes(te.name)) {
      remaining.push(te);
      continue;
    }

    // A) Hard U19 Age-Out (age >= 20): Cannot keep 20-year-olds in U19 forever!
    if ((te.age || 16) >= 20) {
      agedOutCount += 1;
      const dest = pickRivalPoacherClub(
        ctx.rivalClubs,
        ctx.clubName,
        clubCountry,
        playedTier,
        te.boost || 1,
        true,
        rng
      );
      const comp = Math.round(
        getLeagueScaledVal(playedTier, 22000 + (te.boost || 1) * 14000, clubCountry)
      );
      solidarityCompensation += comp;
      const summary = `${te.name} aged out of U19 (${te.age}y) → signed senior deal with ${dest.name} (+${formatMoney(comp, clubCountry)} training fee)`;
      departedSummaryStrings.push(summary);
      departures.push({
        id: `ydep_${ctx.currentYear}_${te.id}`,
        season: ctx.currentYear,
        prospectName: te.name,
        age: te.age,
        position: te.position,
        boost: te.boost || 1,
        destinationClub: dest.name,
        reason: 'aged_out',
        compensation: comp,
        summary,
      });
      continue;
    }

    // B) Impatient Graduate Walkout: sat mature for 2+ seasons without promotion/loan/sale
    if ((te.seasonsReady || 0) >= 2) {
      walkedCount += 1;
      const dest = te.poachInterest
        ? { name: te.poachInterest.clubName, country: te.poachInterest.clubCountry || clubCountry, tier: te.poachInterest.clubTier || 1 }
        : pickRivalPoacherClub(
            ctx.rivalClubs,
            ctx.clubName,
            clubCountry,
            playedTier,
            te.boost || 1,
            true,
            rng
          );
      const comp = Math.round(
        getLeagueScaledVal(playedTier, 25000 + (te.boost || 1) * 15000, clubCountry)
      );
      solidarityCompensation += comp;
      const summary = `${te.name} refused another U19 year → walked to ${dest.name} (+${formatMoney(comp, clubCountry)} solidarity fee)`;
      departedSummaryStrings.push(summary);
      departures.push({
        id: `ydep_${ctx.currentYear}_${te.id}`,
        season: ctx.currentYear,
        prospectName: te.name,
        age: te.age,
        position: te.position,
        boost: te.boost || 1,
        destinationClub: dest.name,
        reason: 'walked_impatient',
        compensation: comp,
        summary,
      });
      continue;
    }

    // C) Rival Club Poaching (respecting scale-aware cap)
    if (poachedCount < maxPoachesThisSeason) {
      const poachProb = computeProspectPoachProbability({
        prospect: te,
        currentYear: ctx.currentYear,
        playedTier,
        academyLevel,
        activeCohortSize: activeCountStart,
        hasTalentScout,
        relegated: ctx.relegated,
      });

      if (rng() < poachProb) {
        poachedCount += 1;
        const poacher = te.poachInterest
          ? {
              name: te.poachInterest.clubName,
              country: te.poachInterest.clubCountry || clubCountry,
              tier: te.poachInterest.clubTier || 1,
            }
          : pickRivalPoacherClub(
              ctx.rivalClubs,
              ctx.clubName,
              clubCountry,
              playedTier,
              te.boost || 1,
              false,
              rng
            );
        const compBase = te.isProtected
          ? 70000 + (te.boost || 1) * 32000
          : 42000 + (te.boost || 1) * 22000;
        const comp = Math.round(getLeagueScaledVal(playedTier, compBase, clubCountry));
        solidarityCompensation += comp;
        const tag = te.isProtected ? 'buyout clause' : 'solidarity comp';
        const summary = `${te.name} poached by ${poacher.name} (+${formatMoney(comp, clubCountry)} ${tag})`;
        departedSummaryStrings.push(summary);
        departures.push({
          id: `ydep_${ctx.currentYear}_${te.id}`,
          season: ctx.currentYear,
          prospectName: te.name,
          age: te.age,
          position: te.position,
          boost: te.boost || 1,
          destinationClub: poacher.name,
          reason: 'poached',
          compensation: comp,
          summary,
        });
        continue;
      }
    }

    // Survived this season — clear any expired old bid before generating fresh incoming approaches
    remaining.push({
      ...te,
      poachInterest:
        te.poachInterest && te.poachInterest.expiresSeason >= nextYear
          ? te.poachInterest
          : null,
    });
  }

  // Step 3: Generate fresh interactive Rival Poaching Bids for the upcoming season (up to 2 active bids)
  const remainingActiveCount = remaining.filter((p) => !p.isLoanedOut).length;
  let activeBidCount = remaining.filter((p) => Boolean(p.poachInterest)).length;
  const maxActiveBids = remainingActiveCount >= 6 ? 2 : 1;

  const finalPipeline = remaining.map((te) => {
    if (te.isLoanedOut || te.poachInterest || activeBidCount >= maxActiveBids) {
      return te;
    }
    const isStar = (te.boost || 1) >= 2 || te.type === 'generational' || te.type === 'top_prospect';
    const isRestless = (te.commitment ?? 80) < 68 || (te.seasonsReady || 0) >= 1;
    if (!isStar && !isRestless && remainingActiveCount < 6) {
      return te;
    }

    let bidChance = isStar ? 0.34 : 0.16;
    if (isRestless) bidChance += 0.25;
    if (remainingActiveCount >= 7) bidChance += 0.15;
    if (te.isProtected) bidChance *= 0.65;
    if (playedTier > 1) bidChance += 0.1;

    if (rng() < Math.min(0.85, bidChance)) {
      activeBidCount += 1;
      const bid = buildPoachInterest(
        te,
        nextYear,
        playedTier,
        clubCountry,
        ctx.rivalClubs,
        ctx.clubName,
        rng
      );
      newPoachBidNames.push(`${te.name} (${bid.clubName})`);
      return {
        ...te,
        poachInterest: bid,
      };
    }
    return te;
  });

  const matureCount = finalPipeline.filter((p) => (p.timer || 0) <= 0 && !p.isLoanedOut).length;

  return {
    updatedPipeline: finalPipeline,
    departures,
    departedSummaryStrings,
    solidarityCompensation,
    returningLoans,
    expiredShieldNames,
    newPoachBidNames,
    matureCount,
    agedOutCount,
    walkedCount,
    poachedCount,
  };
}
