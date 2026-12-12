/**
 * Late-Game Difficulty, Youth Diminishing Returns, and Dynasty Gravity Solver.
 *
 * Prevents trivial OVR-100 exploits (e.g., hoarding unlimited youth academy graduates
 * for flat +2/+3 OVR boosts every season) while keeping early- and mid-game progression
 * rewarding and making 90+ OVR European dynasties genuinely challenging to sustain.
 */

export interface YouthPromotionGainResult {
  effectiveGain: number;
  diminished: boolean;
  reason: string;
}

export interface EliteDynastyDecayInput {
  currentOvr: number;
  medicalLevel: number;
  hasTeamBonding: boolean;
  consecutiveTitles: number;
  tier: number;
  randRoll?: number; // 0..1 deterministic hook for testing
}

export interface EliteDynastyDecayResult {
  extraEliteDecay: number;
  minimumNaturalDecay: number;
  minimumRetirementPenalty: number;
  narrativeTag: string | null;
}

/**
 * Total senior-squad youth promotions allowed per season (including mature graduates!).
 * Prevents stockpiling 8+ mature prospects and dumping them all in one offseason.
 */
export function getTotalYouthPromotionsLimit(tier: number, academyLevel: number): number {
  const lvl = Math.max(1, Math.min(5, Math.floor(academyLevel || 1)));
  if (tier === 1) {
    if (lvl >= 5) return 3;
    if (lvl >= 3) return 2;
    return 1;
  }
  if (lvl >= 4) return 3;
  return 2;
}

/**
 * Diminishing returns when promoting a youth player into an already elite squad.
 * A local prospect (+1 raw) helps a 75 OVR squad immediately, but at 88+ OVR they serve
 * as rotational depth (+0 OVR, +1 squad slot / resale asset) unless they are a Top Prospect
 * or rare Generational Wonderkid.
 */
export function computeYouthPromotionOvrGain(
  rawBoost: number,
  currentClubOvr: number,
  isMature: boolean
): YouthPromotionGainResult {
  const boost = Math.max(1, Math.round(rawBoost || 1));
  const ovr = Math.max(30, Math.min(100, Math.round(currentClubOvr || 70)));

  if (ovr >= 100) {
    return {
      effectiveGain: 0,
      diminished: true,
      reason: 'Squad already at 100 OVR ceiling',
    };
  }

  // Below 86 OVR: full youth impact (early/mid-career building remains rewarding)
  if (ovr < 86) {
    const earlyPenalty = !isMature && ovr >= 82 && boost >= 2 ? 1 : 0;
    const effectiveGain = Math.max(1, boost - earlyPenalty);
    return {
      effectiveGain,
      diminished: effectiveGain < boost,
      reason: earlyPenalty > 0 ? 'Early call-up adaptation (-1 OVR vs graduated potential)' : 'Full impact',
    };
  }

  // 86..89 OVR: Top-flight contender threshold — breaking into starting 7 gets harder
  if (ovr <= 89) {
    if (boost <= 1) {
      return {
        effectiveGain: isMature ? 1 : 0,
        diminished: !isMature,
        reason: isMature
          ? 'Graduated rotational starter (+1 OVR)'
          : 'Unmatured local youth adds bench depth only at 86+ OVR',
      };
    }
    const effectiveGain = isMature ? Math.max(1, boost - 1) : 1;
    return {
      effectiveGain,
      diminished: effectiveGain < boost,
      reason: 'High squad standard compresses immediate OVR impact',
    };
  }

  // 90..93 OVR: European Superclub tier — only Top Prospects (+1) and Generational (+2/+1) move the needle
  if (ovr <= 93) {
    if (boost <= 1) {
      return {
        effectiveGain: 0,
        diminished: true,
        reason: 'Local youth adds squad depth & resale value (0 OVR at 90+ superclub level)',
      };
    }
    if (boost === 2) {
      return {
        effectiveGain: isMature ? 1 : 0,
        diminished: true,
        reason: isMature
          ? 'Top prospect breaks into elite rotation (+1 OVR)'
          : 'Unmatured prospect needs graduation to improve a 90+ roster',
      };
    }
    // Generational (+3+ raw)
    return {
      effectiveGain: isMature ? 2 : 1,
      diminished: true,
      reason: isMature
        ? 'Generational prodigy elevates elite roster (+2 OVR)'
        : 'Early generational call-up (+1 OVR)',
    };
  }

  // 94..97 OVR: Historic Dynasty plateau — only matured Generational Wonderkids add +1 OVR
  if (ovr <= 97) {
    if (boost >= 3 && isMature) {
      return {
        effectiveGain: 1,
        diminished: true,
        reason: 'Generational talent marginally upgrades historic 94+ squad (+1 OVR)',
      };
    }
    return {
      effectiveGain: 0,
      diminished: true,
      reason: 'Squad already at 94+ historic peak — youth provides depth/transfer value only',
    };
  }

  // 98..99 OVR: Near-100 perfection — youth call-ups maintain roster numbers only (no free 100 OVR spam)
  return {
    effectiveGain: 0,
    diminished: true,
    reason: 'Near-100 OVR peak cannot be pushed higher by academy call-ups alone',
  };
}

/**
 * Progressive late-game dynasty gravity & aging pressure.
 * Staying above 90+ OVR requires constant elite recruitment and smart rebuild cycles;
 * Medical Level 4–5 softens the drop rather than granting near-zero decay immunity.
 */
export function computeEliteDynastyDecay(
  input: EliteDynastyDecayInput
): EliteDynastyDecayResult {
  const ovr = Math.max(30, Math.min(100, Math.round(input.currentOvr || 70)));
  const med = Math.max(1, Math.min(5, Math.floor(input.medicalLevel || 1)));
  const streak = Math.max(0, Math.floor(input.consecutiveTitles || 0));
  const roll = input.randRoll ?? 0.5;

  if (ovr < 88) {
    return {
      extraEliteDecay: 0,
      minimumNaturalDecay: 0,
      minimumRetirementPenalty: 0,
      narrativeTag: null,
    };
  }

  // Base gravity climbs sharply across 88-90, 91-93, 94-96, and 97-100
  let extra = 0;
  let minNatural = 1;
  let minRetire = 1;
  let narrativeTag: string | null = null;

  if (ovr >= 97) {
    extra = med >= 5 ? 2 : med >= 4 ? 3 : 4;
    minNatural = 2;
    minRetire = 2;
    narrativeTag = 'Historic Peak Gravity (Superstar Churn & Salary Squeeze)';
  } else if (ovr >= 94) {
    extra = med >= 5 ? 1 : med >= 4 ? 2 : 3;
    minNatural = 2;
    minRetire = 1;
    narrativeTag = 'Dynasty Fatigue & Elite Contract Demands';
  } else if (ovr >= 91) {
    extra = med >= 5 ? (roll < 0.45 ? 1 : 0) : 1;
    minNatural = 1;
    minRetire = 1;
    narrativeTag = 'Top-Flight Target & Veteran Mileage';
  } else {
    // 88..90
    extra = med >= 4 ? 0 : 1;
    minNatural = 1;
    minRetire = 0;
    narrativeTag = extra > 0 ? 'Championship Core Aging' : null;
  }

  // Multi-title complacency / fixture congestion tax in Tier 1
  if (input.tier === 1 && streak >= 3) {
    extra += 1;
    narrativeTag = `Dynasty Tax (${streak}x Consecutive Titles · Rival Tactical Study)`;
  }

  // Skipping team retreat while holding a 94+ or title-defending ego-heavy locker room adds friction
  if (!input.hasTeamBonding && (ovr >= 94 || (ovr >= 91 && streak >= 1)) && roll < 0.6) {
    extra += 1;
  }

  return {
    extraEliteDecay: extra,
    minimumNaturalDecay: minNatural,
    minimumRetirementPenalty: minRetire,
    narrativeTag,
  };
}

/**
 * Raises the AI rival / Nemesis arms-race ceiling when the user builds a 90+ dynasty,
 * ensuring Tier 1 and Champions League rivals remain fierce late-game threats.
 */
export function computeAiArmsRaceTargetCap(
  userOvr: number,
  consecutiveTitles: number
): number {
  const ovr = Math.max(60, Math.min(100, Math.round(userOvr || 80)));
  const streak = Math.max(0, Math.floor(consecutiveTitles || 0));
  if (ovr >= 94 || streak >= 3) return 96;
  if (ovr >= 90 || streak >= 2) return 95;
  return 93;
}

export type TransferActionType = 'reg' | 'key' | 'superstar' | 'loan' | 'sell';

export interface TransferOvrGainResult {
  effectiveGain: number;
  diminished: boolean;
  reason: string;
}

/**
 * Diminishing returns on incoming transfer OVR boosts for 88+ OVR European superclubs.
 * Prevents cash-rich dynasties from trivially buying +2/+3/+4 players back to 100 OVR
 * every single offseason, while keeping early/mid-game transfers (below 88 OVR) at full impact
 * and preserving full negative impacts on transfer flops and player sales.
 */
export function computeTransferOvrGain(
  rawGain: number,
  currentClubOvr: number,
  transferType: TransferActionType
): TransferOvrGainResult {
  const delta = Math.round(rawGain || 0);
  const ovr = Math.max(30, Math.min(100, Math.round(currentClubOvr || 70)));

  // Sales, neutral deals, and transfer flops always apply in full
  if (transferType === 'sell' || delta <= 0) {
    return {
      effectiveGain: delta,
      diminished: false,
      reason: delta < 0 ? 'Full negative impact' : 'Neutral impact',
    };
  }

  if (ovr >= 100) {
    return {
      effectiveGain: 0,
      diminished: true,
      reason: 'Squad already at 100 OVR ceiling',
    };
  }

  // Early & mid-career (< 88 OVR): full transfer impact
  if (ovr < 88) {
    return {
      effectiveGain: Math.min(delta, 100 - ovr),
      diminished: false,
      reason: 'Full transfer impact',
    };
  }

  // 88..91 OVR: Title contender — regular/loan additions cap at +1, key signings compress slightly
  if (ovr <= 91) {
    if (transferType === 'reg' || transferType === 'loan') {
      const effectiveGain = Math.min(1, delta);
      return {
        effectiveGain,
        diminished: effectiveGain < delta,
        reason:
          effectiveGain < delta
            ? 'Elite roster standard compresses rotation signing to +1 OVR'
            : 'Rotational depth upgrade (+1 OVR)',
      };
    }
    if (transferType === 'key') {
      const effectiveGain = delta >= 4 ? 3 : delta >= 3 ? 2 : delta;
      return {
        effectiveGain,
        diminished: effectiveGain < delta,
        reason:
          effectiveGain < delta
            ? 'High squad baseline compresses key signing impact'
            : 'Key starter strengthens title contender',
      };
    }
    return {
      effectiveGain: Math.min(delta, 100 - ovr),
      diminished: false,
      reason: 'World-class superstar elevates contender',
    };
  }

  // 92..95 OVR: Champions League Superclub — only Key (+1/+2) and Superstar (+2) move the starting 7
  if (ovr <= 95) {
    if (transferType === 'reg' || transferType === 'loan') {
      return {
        effectiveGain: 0,
        diminished: true,
        reason: '92+ superclub: standard/loan signings provide bench depth & stamina cover (+0 OVR)',
      };
    }
    if (transferType === 'key') {
      const effectiveGain = delta >= 4 ? 2 : 1;
      return {
        effectiveGain,
        diminished: effectiveGain < delta,
        reason: '92+ superclub: key signings add marginal starting-seven lift',
      };
    }
    // Superstar
    const effectiveGain = Math.min(2, delta);
    return {
      effectiveGain,
      diminished: effectiveGain < delta,
      reason: 'World-class superstar upgrades elite 92+ core (+2 OVR)',
    };
  }

  // 96..98 OVR: Historic Dynasty Plateau — only Superstars (+1) or rare +4 key coups (+1) push higher
  if (ovr <= 98) {
    if (transferType === 'superstar' || (transferType === 'key' && delta >= 4)) {
      return {
        effectiveGain: 1,
        diminished: true,
        reason: '96+ historic dynasty: marquee signing adds +1 OVR peak refinement',
      };
    }
    return {
      effectiveGain: 0,
      diminished: true,
      reason: '96+ historic dynasty: only world-class superstars can elevate this roster',
    };
  }

  // 99 OVR: Only a marquee Superstar signing can hit 100 OVR perfection
  if (transferType === 'superstar') {
    return {
      effectiveGain: 1,
      diminished: delta > 1,
      reason: 'Galactico signing completes a historic 100 OVR peak',
    };
  }
  return {
    effectiveGain: 0,
    diminished: true,
    reason: '99 OVR ceiling: only a world-class superstar can reach 100 OVR',
  };
}

/**
 * Progressive "Superclub Tax" transfer market inflation for 88+ OVR and multi-title clubs.
 * Selling clubs demand steep buyout premiums when Champions League dynasties come shopping.
 */
export function computeLateGameTransferPriceMultiplier(
  currentClubOvr: number,
  consecutiveTitles: number,
  tier: number
): number {
  const ovr = Math.max(30, Math.min(100, Math.round(currentClubOvr || 70)));
  const streak = Math.max(0, Math.floor(consecutiveTitles || 0));

  let mult = 1.0;
  if (ovr >= 96) {
    mult = 2.15 + (ovr - 96) * 0.12; // 2.15x .. 2.63x
  } else if (ovr >= 92) {
    mult = 1.45 + (ovr - 92) * 0.16; // 1.45x .. 1.93x
  } else if (ovr >= 88) {
    mult = 1.12 + (ovr - 88) * 0.08; // 1.12x .. 1.36x
  }

  if (tier === 1 && streak >= 2) {
    mult *= 1 + Math.min(0.4, (streak - 1) * 0.1);
  }

  return Number(mult.toFixed(2));
}

