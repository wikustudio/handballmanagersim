import type { Club, GameState, SeasonHistory } from '../types';

export type FanStrategyType = 'ultras' | 'community' | 'corporate' | 'balanced';

export type FanSentimentState =
  | 'euphoric'
  | 'supportive'
  | 'neutral'
  | 'restless'
  | 'hostile';

export interface ClubAtmosphereOvrInput {
  tactic?: string;
  fanStrategy?: string;
  club?: Partial<Club>;
  history?: SeasonHistory[];
  morale?: number;
  trophyDrought?: number;
  seasonsInDebt?: number;
  boardTargetPos?: number;
}

export interface ClubAtmosphereOvrResult {
  /** Combined effective OVR modifier applied to match/season performance (clamped [-3.0, +2.5]) */
  totalOvrDelta: number;
  /** OVR bonus/penalty from how well the tactical philosophy matches the active fan culture */
  synergyOvr: number;
  /** OVR bonus/penalty from supporter belief vs. backlash over recent results */
  sentimentOvr: number;
  /** Short headline describing the Fan Strategy × Philosophy alignment */
  synergyLabel: string;
  synergyStatus: 'strong' | 'good' | 'neutral' | 'clash';
  /** Short headline describing supporter mood toward the club */
  sentimentLabel: string;
  sentimentState: FanSentimentState;
  /** Human-readable breakdown bullet points for tooltips & strategy cards */
  reasons: string[];
}

const normalizeFanStrategy = (raw?: string): FanStrategyType => {
  if (raw === 'ultras' || raw === 'community' || raw === 'corporate' || raw === 'balanced') {
    return raw;
  }
  return 'balanced';
};

const normalizeTactic = (raw?: string): string => {
  if (!raw) return 'Balanced';
  if (raw === '6:0 Defense') return 'Aggressive 6-0';
  if (raw === '5:1 Defense') return 'Offensive 3-2-1';
  if (raw === '7v6 Offense') return '7v6 Empty Net';
  if (raw === 'Total Handball') return 'Playmaker Focus';
  return raw;
};

/**
 * Evaluates the tactical philosophy × fan strategy synergy component alone.
 * Pure helper so UI cards can preview any pairing before committing.
 */
export function evaluateFanPhilosophySynergy(
  fanStrategyRaw?: string,
  tacticRaw?: string
): {
  synergyOvr: number;
  synergyLabel: string;
  synergyStatus: 'strong' | 'good' | 'neutral' | 'clash';
  reason: string;
} {
  const fanStrategy = normalizeFanStrategy(fanStrategyRaw);
  const tactic = normalizeTactic(tacticRaw);

  if (fanStrategy === 'ultras') {
    if (tactic === 'Fast Break') {
      return {
        synergyOvr: 1.5,
        synergyLabel: 'Cauldron Ignition',
        synergyStatus: 'strong',
        reason: 'Relentless Fast Break handball feeds the Ultras standing terraces into an electric wall of noise.',
      };
    }
    if (tactic === 'Offensive 3-2-1') {
      return {
        synergyOvr: 1.5,
        synergyLabel: 'Pressing Cauldron',
        synergyStatus: 'strong',
        reason: 'Aggressive 3-2-1 ball-hawking and steals roar directly off the vocal Ultras curve.',
      };
    }
    if (tactic === 'Aggressive 6-0') {
      return {
        synergyOvr: 1.0,
        synergyLabel: 'Fortress Grit',
        synergyStatus: 'good',
        reason: 'Hard-nosed 6-0 defensive physicality resonates strongly with hardcore terrace supporters.',
      };
    }
    if (tactic === '7v6 Empty Net') {
      return {
        synergyOvr: -1.0,
        synergyLabel: 'Terrace Clash',
        synergyStatus: 'clash',
        reason: 'Ultras grow restless with risky empty-net gimmicks instead of physical, front-foot intensity.',
      };
    }
    return {
      synergyOvr: 0,
      synergyLabel: 'Measured Support',
      synergyStatus: 'neutral',
      reason: 'Controlled set-play handball draws steady backing from the Ultras without peak frenzy.',
    };
  }

  if (fanStrategy === 'corporate') {
    if (tactic === 'Playmaker Focus') {
      return {
        synergyOvr: 1.5,
        synergyLabel: 'Prestige Showcase',
        synergyStatus: 'strong',
        reason: 'Refined, intelligent Playmaker handball aligns seamlessly with VIP hospitality and corporate prestige.',
      };
    }
    if (tactic === 'Fast Break') {
      return {
        synergyOvr: 0.75,
        synergyLabel: 'Showtime Appeal',
        synergyStatus: 'good',
        reason: 'High-scoring transition highlights entertain VIP lounges and corporate guests.',
      };
    }
    if (tactic === 'Aggressive 6-0' || tactic === 'Offensive 3-2-1') {
      return {
        synergyOvr: -0.75,
        synergyLabel: 'Hospitality Friction',
        synergyStatus: 'clash',
        reason: 'Bruising, chaotic attritional brawls clash with the polished corporate VIP atmosphere.',
      };
    }
    return {
      synergyOvr: 0,
      synergyLabel: 'Executive Neutral',
      synergyStatus: 'neutral',
      reason: 'Pragmatic tactical approach keeps VIP suites comfortable but detached.',
    };
  }

  if (fanStrategy === 'community') {
    if (tactic === 'Fast Break') {
      return {
        synergyOvr: 1.0,
        synergyLabel: 'Community Spark',
        synergyStatus: 'good',
        reason: 'Joyful, attacking transition play energizes families and grassroots local supporters.',
      };
    }
    if (tactic === 'Aggressive 6-0') {
      return {
        synergyOvr: 1.0,
        synergyLabel: 'Hometown Grit',
        synergyStatus: 'good',
        reason: 'Collective defensive fight embodies local club pride and rallies the entire hall.',
      };
    }
    if (tactic === 'Playmaker Focus') {
      return {
        synergyOvr: 0.5,
        synergyLabel: 'Club Identity',
        synergyStatus: 'good',
        reason: 'Cohesive team-first handball fits warmly with community and academy values.',
      };
    }
    if (tactic === '7v6 Empty Net') {
      return {
        synergyOvr: -0.5,
        synergyLabel: 'Crowd Anxiety',
        synergyStatus: 'clash',
        reason: 'Empty-net gambles make family sections tense whenever turnovers gift easy goals.',
      };
    }
    return {
      synergyOvr: 0,
      synergyLabel: 'Steady Backing',
      synergyStatus: 'neutral',
      reason: 'Local supporters back the side with reliable encouragement.',
    };
  }

  // balanced
  if (tactic === 'Playmaker Focus' || tactic === 'Aggressive 6-0') {
    return {
      synergyOvr: 0.5,
      synergyLabel: 'Classic Harmony',
      synergyStatus: 'good',
      reason: 'Traditional European handball structure pairs naturally with a balanced home crowd.',
    };
  }
  return {
    synergyOvr: 0,
    synergyLabel: 'Standard Alignment',
    synergyStatus: 'neutral',
    reason: 'Balanced crowd culture neither amplifies nor disrupts your tactical philosophy.',
  };
}

/**
 * Computes the complete OVR impact from:
 * 1) Fan Strategy × Tactical Philosophy match (synergy boost or culture clash)
 * 2) Fan Sentiment / Momentum vs. Backlash when supporters turn on the club due to poor results
 */
export function evaluateClubAtmosphereOvr(
  input: ClubAtmosphereOvrInput | Partial<GameState>
): ClubAtmosphereOvrResult {
  const club = input.club || {};
  const fanStrategy = normalizeFanStrategy(
    input.fanStrategy || (club as any)?.fanStrategy || 'balanced'
  );
  const tactic = input.tactic || 'Playmaker Focus';
  const synergy = evaluateFanPhilosophySynergy(fanStrategy, tactic);

  const clubName = club.name;
  const clubHistory = (input.history || []).filter(
    (h) => !h.clubName || !clubName || h.clubName === clubName
  );
  const lastSeason = clubHistory.length > 0 ? clubHistory[clubHistory.length - 1] : null;
  const prevSeason = clubHistory.length > 1 ? clubHistory[clubHistory.length - 2] : null;

  const tier = club.tier || 1;
  const baseOvr = club.baseOvr || 70;
  const morale =
    'morale' in input && typeof input.morale === 'number'
      ? input.morale
      : typeof club.morale === 'number'
      ? club.morale
      : 75;
  const trophyDrought = input.trophyDrought || 0;
  const seasonsInDebt = input.seasonsInDebt || 0;
  const boardTargetPos = input.boardTargetPos || (tier === 1 && baseOvr >= 80 ? 3 : 8);

  let sentimentOvr = 0;
  const reasons: string[] = [];

  if (synergy.synergyOvr !== 0) {
    reasons.push(
      `${synergy.synergyLabel} (${synergy.synergyOvr > 0 ? '+' : ''}${synergy.synergyOvr.toFixed(1)} OVR): ${synergy.reason}`
    );
  }

  // Positive supporter momentum from recent success
  if (lastSeason) {
    const tObj = (lastSeason as any).trophiesThisYear || {};
    const wonMajorTrophy = Boolean(
      lastSeason.pos === 1 ||
        tObj.bl ||
        tObj.cl ||
        tObj.el ||
        tObj.ecl ||
        tObj.dfb ||
        tObj.cwc
    );

    if (wonMajorTrophy) {
      sentimentOvr += 1.25;
      reasons.push('Title/Trophy Euphoria (+1.25 OVR): Supporters carry championship belief into every match.');
    } else if (lastSeason.promoted) {
      sentimentOvr += 1.0;
      reasons.push('Promotion Momentum (+1.0 OVR): Arena buzzes with newly promoted belief.');
    } else if (lastSeason.relegated) {
      sentimentOvr -= 1.5;
      reasons.push('Relegation Backlash (-1.5 OVR): Angry supporters vent frustration after dropping a division.');
    } else if (lastSeason.pos <= Math.max(1, boardTargetPos - 2) && morale >= 75) {
      sentimentOvr += 0.75;
      reasons.push('Overachievement Buzz (+0.75 OVR): Fans rally loudly behind a club beating expectations.');
    } else if (lastSeason.pos > boardTargetPos + 2) {
      const twoBadYears = Boolean(prevSeason && prevSeason.pos > boardTargetPos + 2);
      const dropPenalty = twoBadYears ? -1.25 : -0.75;
      sentimentOvr += dropPenalty;
      reasons.push(
        twoBadYears
          ? `Sustained Underachievement (${dropPenalty.toFixed(2)} OVR): Back-to-back disappointing campaigns have turned the stands hostile.`
          : `Missed Expectations (${dropPenalty.toFixed(2)} OVR): Restless supporters whistle after falling short of targets.`
      );
    }
  }

  // Trophy impatience at elite / contender Tier 1 clubs
  if (tier === 1 && baseOvr >= 78 && trophyDrought >= 3) {
    const droughtPenalty = trophyDrought >= 5 ? -1.0 : -0.5;
    sentimentOvr += droughtPenalty;
    reasons.push(
      `Silverware Impatience (${droughtPenalty.toFixed(1)} OVR): ${trophyDrought}-season trophy drought sparks pressure from demanding fans.`
    );
  }

  // Severe morale or debt crisis turns the home atmosphere toxic
  if (morale <= 45) {
    sentimentOvr -= 0.75;
    reasons.push('Fractured Arena Mood (-0.75 OVR): Low club morale spills into visible supporter discontent.');
  } else if (morale >= 90 && sentimentOvr >= 0 && clubHistory.length > 0) {
    sentimentOvr += 0.25;
  }

  if (seasonsInDebt >= 2) {
    sentimentOvr -= 0.5;
    reasons.push('Financial Crisis Protests (-0.5 OVR): Supporters protest chronic club mismanagement and debt.');
  }

  // Ultras intensify both euphoria and backlash when fans turn on the club
  if (fanStrategy === 'ultras' && sentimentOvr < 0) {
    const amplified = Math.round(sentimentOvr * 1.25 * 4) / 4;
    if (amplified < sentimentOvr) {
      reasons.push('Ultras Volatility: Vocal terraces amplify fan protests when results falter.');
      sentimentOvr = amplified;
    }
  } else if (fanStrategy === 'ultras' && sentimentOvr > 0) {
    sentimentOvr = Math.min(1.5, Math.round(sentimentOvr * 1.15 * 4) / 4);
  }

  // Clamp sentiment and combined total to keep league balance fair and realistic
  sentimentOvr = Math.max(-2.5, Math.min(1.5, Math.round(sentimentOvr * 4) / 4));
  const totalOvrDelta = Math.max(
    -3.0,
    Math.min(2.5, Math.round((synergy.synergyOvr + sentimentOvr) * 4) / 4)
  );

  let sentimentState: FanSentimentState = 'neutral';
  let sentimentLabel = 'Steady Stands';
  if (sentimentOvr >= 1.0) {
    sentimentState = 'euphoric';
    sentimentLabel = 'Euphoric Backing';
  } else if (sentimentOvr > 0) {
    sentimentState = 'supportive';
    sentimentLabel = 'Supporters Behind You';
  } else if (sentimentOvr <= -1.25) {
    sentimentState = 'hostile';
    sentimentLabel = 'Fans Turning Hostile';
  } else if (sentimentOvr < 0) {
    sentimentState = 'restless';
    sentimentLabel = 'Restless Stands';
  }

  return {
    totalOvrDelta,
    synergyOvr: synergy.synergyOvr,
    sentimentOvr,
    synergyLabel: synergy.synergyLabel,
    synergyStatus: synergy.synergyStatus,
    sentimentLabel,
    sentimentState,
    reasons,
  };
}
