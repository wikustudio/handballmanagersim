export type TitleRaceArchetype =
  | 'runaway_leader'
  | 'two_horse_breakaway'
  | 'photo_finish_pack'
  | 'open_parity';

export type EuroRaceArchetype =
  | 'euro_gridlock'
  | 'clear_top_pack'
  | 'midtable_wave';

export type RelegationRaceArchetype =
  | 'relegation_dogfight'
  | 'cut_adrift_anchor'
  | 'bottom_three_scrap';

export type SeasonArcType =
  | 'fast_start'
  | 'late_surge'
  | 'midseason_dip'
  | 'steady_pace';

export interface SeasonStandingsProfile {
  titleRace: TitleRaceArchetype;
  euroRace: EuroRaceArchetype;
  relegationRace: RelegationRaceArchetype;
  summaryLabel: string;
}

export interface ScenarioSlotTarget {
  rank: number; // 1-indexed
  pts: number;
  w: number;
  d: number;
  l: number;
  gd: number;
  gf: number;
  ga: number;
}

export interface MatchdayCumulativeSnapshot {
  w: number;
  d: number;
  l: number;
  pts: number;
  gf: number;
  ga: number;
  gd: number;
}

function seededRandom(seed: number): number {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

function hashCountry(country: string): number {
  const norm = (country || 'GER').trim().toUpperCase();
  let h = 0;
  for (let i = 0; i < norm.length; i++) {
    h = (Math.imul(31, h) + norm.charCodeAt(i)) | 0;
  }
  return Math.abs(h) % 997;
}

/**
 * Deterministically picks authentic, varied seasonal race scenarios per (year, tier, country).
 * Ensures seasons organically alternate between runaway champions, two-horse breakaways,
 * tight multi-club title races, congested European/international battles, and relegation dogfights.
 */
export function resolveSeasonStandingsProfile(
  simYear: number,
  currentTier: number,
  currentCountry: string
): SeasonStandingsProfile {
  const cHash = hashCountry(currentCountry);
  const baseSeed = simYear * 137 + currentTier * 43 + cHash * 17;

  const titleRoll = seededRandom(baseSeed + 11);
  let titleRace: TitleRaceArchetype;
  if (titleRoll < 0.24) titleRace = 'runaway_leader';
  else if (titleRoll < 0.48) titleRace = 'two_horse_breakaway';
  else if (titleRoll < 0.76) titleRace = 'photo_finish_pack';
  else titleRace = 'open_parity';

  const euroRoll = seededRandom(baseSeed + 29);
  let euroRace: EuroRaceArchetype;
  if (euroRoll < 0.40) euroRace = 'euro_gridlock';
  else if (euroRoll < 0.72) euroRace = 'clear_top_pack';
  else euroRace = 'midtable_wave';

  const relRoll = seededRandom(baseSeed + 53);
  let relegationRace: RelegationRaceArchetype;
  if (relRoll < 0.40) relegationRace = 'relegation_dogfight';
  else if (relRoll < 0.72) relegationRace = 'cut_adrift_anchor';
  else relegationRace = 'bottom_three_scrap';

  const titleLabelMap: Record<TitleRaceArchetype, string> = {
    runaway_leader: 'Runaway Leader',
    two_horse_breakaway: 'Two-Horse Title Breakaway',
    photo_finish_pack: 'Tight Title Race',
    open_parity: 'Open Parity Race',
  };

  return {
    titleRace,
    euroRace,
    relegationRace,
    summaryLabel: titleLabelMap[titleRace],
  };
}

/**
 * Converts a target point total (2 pts/win, 1 pt/draw) into realistic handball W-D-L splits.
 */
export function resolveHandballRecordFromPoints(
  ptsTarget: number,
  totalMatches: number,
  drawBiasSeed: number,
  isExtremeSlot: boolean
): { w: number; d: number; l: number; pts: number } {
  const maxPts = totalMatches * 2;
  const clampedPts = Math.max(0, Math.min(maxPts, Math.round(ptsTarget)));

  // Handball naturally produces fewer draws than football (typically 1-4 per 34 games).
  const parity = clampedPts % 2; // 1 if odd (must have >=1 draw), 0 if even
  const maxExtraDrawPairs = isExtremeSlot ? 1 : 2;
  const roll = seededRandom(drawBiasSeed);
  const desiredPairs =
    roll < 0.38 ? 0 : roll < 0.82 ? Math.min(1, maxExtraDrawPairs) : maxExtraDrawPairs;

  let w = Math.min(totalMatches, Math.floor(clampedPts / 2));
  let d = parity;

  // Trade 1 win for 2 draws if matches capacity allows, keeping exact same points total
  let pairsAdded = 0;
  while (pairsAdded < desiredPairs && w > 1 && w + d + 1 <= totalMatches) {
    w -= 1;
    d += 2;
    pairsAdded += 1;
  }

  if (w + d > totalMatches) {
    d = Math.max(0, totalMatches - w);
  }
  const l = Math.max(0, totalMatches - w - d);
  const pts = w * 2 + d;
  return { w, d, l, pts };
}

/**
 * Generates a realistic, non-linear full-table point & goal-difference distribution for a division.
 * Index 0 corresponds to rank 1 (champion pace), index N-1 to last place.
 */
export function generateScenarioPointCurve(params: {
  simYear: number;
  currentTier: number;
  currentCountry: string;
  targetTotalClubs: number;
  totalMatches: number;
}): { profile: SeasonStandingsProfile; slots: ScenarioSlotTarget[] } {
  const { simYear, currentTier, currentCountry, targetTotalClubs, totalMatches } = params;
  const profile = resolveSeasonStandingsProfile(simYear, currentTier, currentCountry);
  const cHash = hashCountry(currentCountry);
  const seedBase = simYear * 199 + currentTier * 59 + cHash * 23;
  const maxPts = totalMatches * 2;
  const scale = totalMatches / 34; // Scales gaps proportionally for 22/26/30/34-match leagues

  // 1. Anchor top & bottom pace based on archetype
  const jitterTop = (seededRandom(seedBase + 3) - 0.5) * 0.04;
  const jitterBot = (seededRandom(seedBase + 7) - 0.5) * 0.04;

  let topPct: number;
  switch (profile.titleRace) {
    case 'runaway_leader':
      // Dominant breakaway (~86–90% of max pts, e.g., 58–61 in 34g, while #2 sits ~7–10 pts behind)
      topPct = 0.875 + jitterTop;
      break;
    case 'two_horse_breakaway':
      // Two giants push each other (~84–88%)
      topPct = 0.855 + jitterTop;
      break;
    case 'photo_finish_pack':
      // Tight 3-4 club title pack (~80–84%)
      topPct = 0.82 + jitterTop;
      break;
    case 'open_parity':
    default:
      // Wide open league (~76–81%)
      topPct = 0.785 + jitterTop;
      break;
  }

  let bottomPct: number;
  switch (profile.relegationRace) {
    case 'cut_adrift_anchor':
      // Stranded bottom club (~6–11% of max pts, e.g., 4–7 pts in 34g)
      bottomPct = 0.085 + jitterBot * 0.8;
      break;
    case 'relegation_dogfight':
      // Competitive bottom (~19–25% of max pts, e.g., 13–17 pts in 34g)
      bottomPct = 0.22 + jitterBot;
      break;
    case 'bottom_three_scrap':
    default:
      bottomPct = 0.145 + jitterBot;
      break;
  }

  const championPts = Math.max(
    Math.round(maxPts * 0.68),
    Math.min(maxPts - 2, Math.round(maxPts * topPct))
  );
  const bottomPts = Math.max(
    2,
    Math.min(Math.round(maxPts * 0.32), Math.round(maxPts * bottomPct))
  );

  // 2. Build raw curve with archetype-driven shaping across top, European pack, and relegation zone
  const rawPts: number[] = [];
  for (let i = 0; i < targetTotalClubs; i++) {
    const rank = i + 1;
    const norm = i / Math.max(1, targetTotalClubs - 1);
    // Gentle S-curve baseline rather than flat straight line
    let pt = championPts - norm * (championPts - bottomPts);

    // --- Title Zone Shaping (ranks 1..4) ---
    if (profile.titleRace === 'runaway_leader') {
      if (rank === 1) {
        pt = championPts;
      } else if (rank >= 2 && rank <= 5) {
        // Sharp drop-off after dominant champion (6–10 pts clear in 34-game league)
        const breakawayGap = Math.round((6 + seededRandom(seedBase + 101) * 4) * scale);
        pt = championPts - breakawayGap - (rank - 2) * Math.max(1, Math.round(2.0 * scale));
      }
    } else if (profile.titleRace === 'two_horse_breakaway') {
      if (rank === 1) {
        pt = championPts;
      } else if (rank === 2) {
        const gap12 = seededRandom(seedBase + 107) < 0.45 ? 1 : 2;
        pt = championPts - gap12;
      } else if (rank >= 3 && rank <= 5) {
        // 3rd trails top 2 by 5–8 pts
        const dropAfterTop2 = Math.round((6 + seededRandom(seedBase + 113) * 3) * scale);
        pt = championPts - dropAfterTop2 - (rank - 3) * Math.max(1, Math.round(2.1 * scale));
      }
    } else if (profile.titleRace === 'photo_finish_pack') {
      const packSize = Math.min(4, Math.max(3, Math.floor(targetTotalClubs * 0.24)));
      if (rank <= packSize) {
        // Tight multi-way title race: 0–1 pt increments across top 3–4
        pt = championPts - (rank - 1) - (seededRandom(seedBase + 127 + rank * 7) < 0.45 ? 1 : 0);
      }
    } else if (profile.titleRace === 'open_parity') {
      if (rank <= 6) {
        pt = championPts - (rank - 1) * Math.max(1, Math.round(1.6 * scale));
      }
    }

    // --- European / Upper-Midtable Zone Shaping (ranks 4..9 on 16-18 team leagues) ---
    const euroStart = Math.min(4, Math.max(3, Math.floor(targetTotalClubs * 0.22)));
    const euroEnd = Math.min(targetTotalClubs - 4, euroStart + Math.max(3, Math.floor(targetTotalClubs * 0.26)));
    if (rank >= euroStart && rank <= euroEnd) {
      const euroAnchor =
        championPts -
        (euroStart - 1) * ((championPts - bottomPts) / Math.max(1, targetTotalClubs - 1));
      if (profile.euroRace === 'euro_gridlock') {
        // Compress 4th–8th into a thrilling 2–5 pt scrap for European cups
        const offsetFromStart = rank - euroStart;
        const compressedStep = Math.max(0.65, 1.05 * scale);
        const gridlockBase = Math.min(
          rawPts[euroStart - 2] ?? euroAnchor,
          Math.round(euroAnchor - (profile.titleRace === 'runaway_leader' ? 3 * scale : 1 * scale))
        );
        pt = gridlockBase - offsetFromStart * compressedStep;
      } else if (profile.euroRace === 'clear_top_pack' && rank >= euroStart + 2) {
        // Distinct cliff between Euro spots and quiet midtable
        pt -= Math.round(2.5 * scale);
      }
    }

    // --- Relegation Zone Shaping (bottom 5-6 clubs) ---
    const fromBottom = targetTotalClubs - rank; // 0 = last, 1 = 2nd last, ...
    if (profile.relegationRace === 'relegation_dogfight' && fromBottom <= 5) {
      // Bottom 6 packed tightly within ~4–6 pts total
      const step = Math.max(0.7, 1.05 * scale);
      pt = bottomPts + fromBottom * step + (seededRandom(seedBase + 211 + rank * 13) < 0.35 ? 1 : 0);
    } else if (profile.relegationRace === 'cut_adrift_anchor') {
      if (fromBottom === 0) {
        pt = bottomPts;
      } else if (fromBottom === 1) {
        const adriftGap = Math.round((5 + seededRandom(seedBase + 223) * 4) * scale);
        pt = bottomPts + adriftGap;
      } else if (fromBottom <= 4) {
        // Tight scrap just above the stranded cellar club
        const baseAboveAnchor = bottomPts + Math.round((6 + seededRandom(seedBase + 223) * 4) * scale);
        pt = baseAboveAnchor + (fromBottom - 1) * Math.max(0.9, 1.25 * scale);
      }
    } else if (profile.relegationRace === 'bottom_three_scrap' && fromBottom <= 3) {
      pt = bottomPts + fromBottom * Math.max(0.85, 1.2 * scale);
    }

    // Subtle deterministic noise on mid-table rows so adjacent gaps vary naturally (0..4 pts)
    if (rank > 2 && fromBottom > 1) {
      const microJitter = (seededRandom(seedBase + 307 + rank * 29) - 0.5) * 2.6;
      pt += microJitter;
    }

    rawPts.push(Math.max(2, Math.min(maxPts - 2, Math.round(pt))));
  }

  // 3. Enforce strict non-increasing points from rank 1 to N while preserving realistic ties & gaps
  for (let i = 1; i < rawPts.length; i++) {
    if (rawPts[i] > rawPts[i - 1]) {
      rawPts[i] = rawPts[i - 1];
    }
  }
  // Never let a runaway leader accidentally lose its breakaway gap due to clamping
  if (profile.titleRace === 'runaway_leader' && rawPts.length >= 2) {
    const minBreakaway = Math.max(4, Math.round(5 * scale));
    if (rawPts[0] - rawPts[1] < minBreakaway) {
      rawPts[1] = Math.max(2, rawPts[0] - minBreakaway);
      for (let i = 2; i < rawPts.length; i++) {
        if (rawPts[i] > rawPts[i - 1]) rawPts[i] = rawPts[i - 1];
      }
    }
  }

  // 4. Convert each slot into authentic W-D-L, GF, GA, and GD consistent with points dominance
  const leagueMidPts = rawPts.reduce((acc, p) => acc + p, 0) / Math.max(1, rawPts.length);
  const slots: ScenarioSlotTarget[] = [];
  let prevPts = maxPts + 1;
  let prevGd = 9999;

  for (let i = 0; i < targetTotalClubs; i++) {
    const rank = i + 1;
    const targetPts = rawPts[i];
    const isExtremeSlot = rank <= 2 || rank >= targetTotalClubs - 1;
    const rec = resolveHandballRecordFromPoints(
      targetPts,
      totalMatches,
      seedBase + 503 + rank * 41,
      isExtremeSlot
    );

    // Goal difference tracks point margin vs league median (~4.8 goals per point above average in handball)
    const ptsOverAvg = rec.pts - leagueMidPts;
    const gdJitter = Math.round((seededRandom(seedBase + 613 + rank * 19) - 0.5) * 14 * scale);
    let gd = Math.round(ptsOverAvg * 4.6 + gdJitter);

    // Strict tie-breaker ordering: if tied on points with row above, GD must be strictly lower
    if (rec.pts === prevPts && gd >= prevGd) {
      gd = prevGd - (1 + Math.floor(seededRandom(seedBase + 701 + rank * 11) * 4));
    }

    const avgGoalsPerGame =
      28.2 +
      ((targetTotalClubs - rank) / Math.max(1, targetTotalClubs)) * 2.6 +
      (seededRandom(seedBase + 809 + rank * 17) - 0.5) * 2.2;
    const baseGoals = Math.round(totalMatches * avgGoalsPerGame);
    const gf = Math.max(totalMatches * 20, Math.round(baseGoals + gd / 2));
    const ga = Math.max(totalMatches * 18, gf - gd);

    slots.push({
      rank,
      pts: rec.pts,
      w: rec.w,
      d: rec.d,
      l: rec.l,
      gd: gf - ga,
      gf,
      ga,
    });

    prevPts = rec.pts;
    prevGd = gf - ga;
  }

  return { profile, slots };
}

/**
 * Picks a deterministic season momentum arc for an AI club so mid-season standings feature
 * realistic early pace-setters, mid-season slumps, and late surges before converging to exact final totals.
 */
function pickClubSeasonArc(clubSeed: number): SeasonArcType {
  const r = seededRandom(clubSeed + 47);
  if (r < 0.25) return 'fast_start';
  if (r < 0.50) return 'late_surge';
  if (r < 0.72) return 'midseason_dip';
  return 'steady_pace';
}

/**
 * Builds a deterministic matchday-by-matchday cumulative trajectory (`1..totalMatches`)
 * whose final element (`snapshots[totalMatches - 1]`) matches `(fullW, fullD, fullL, fullGf, fullGa)` 100% identically.
 */
export function buildShapedMatchdaySnapshots(params: {
  fullW: number;
  fullD: number;
  fullL: number;
  fullGf: number;
  fullGa: number;
  totalMatches: number;
  clubSeed: number;
}): MatchdayCumulativeSnapshot[] {
  const { fullW, fullD, fullL, fullGf, fullGa, totalMatches, clubSeed } = params;
  const arc = pickClubSeasonArc(clubSeed);

  // Assign each matchday slot a priority weight for wins based on the club's momentum arc
  const matchdaySlots = Array.from({ length: totalMatches }, (_, idx) => {
    const progress = idx / Math.max(1, totalMatches - 1); // 0.0 -> 1.0
    const noise = seededRandom(clubSeed * 13 + idx * 37 + 91);
    let arcBias = 0;
    if (arc === 'fast_start') {
      // Wins weighted slightly toward early matchdays
      arcBias = (1 - progress) * 0.36;
    } else if (arc === 'late_surge') {
      // Wins weighted slightly toward second half / run-in
      arcBias = progress * 0.36;
    } else if (arc === 'midseason_dip') {
      // Strong start & finish, dip around matchdays 35%-65%
      arcBias = Math.abs(progress - 0.5) * 0.52;
    }
    return {
      matchdayIdx: idx,
      score: noise + arcBias,
    };
  });

  // Sort matchday indices by arc-shaped score: highest scores get W, middle get D, lowest get L
  const rankedIndices = [...matchdaySlots].sort((a, b) => b.score - a.score);
  const outcomes: ('W' | 'D' | 'L')[] = new Array(totalMatches).fill('L');
  for (let i = 0; i < totalMatches; i++) {
    const targetIdx = rankedIndices[i].matchdayIdx;
    if (i < fullW) outcomes[targetIdx] = 'W';
    else if (i < fullW + fullD) outcomes[targetIdx] = 'D';
    else outcomes[targetIdx] = 'L';
  }

  // Distribute exact GF/GA across matchdays so final cumulative GF === fullGf and GA === fullGa
  const snapshots: MatchdayCumulativeSnapshot[] = [];
  let w = 0;
  let d = 0;
  let l = 0;
  let gf = 0;
  let ga = 0;
  let remGf = fullGf;
  let remGa = fullGa;

  for (let m = 1; m <= totalMatches; m++) {
    const out = outcomes[m - 1] || 'L';
    if (out === 'W') w++;
    else if (out === 'D') d++;
    else l++;

    let mGf: number;
    let mGa: number;

    if (m === totalMatches) {
      // Final matchday absorbs exact remainder so MD totalMatches converges 1:1 with final table!
      mGf = Math.max(12, remGf);
      mGa = Math.max(12, remGa);
      // Adjust exact sum directly into final cumulative totals to guarantee exact equality
      gf = fullGf;
      ga = fullGa;
    } else {
      const left = totalMatches - m + 1;
      const avgGf = remGf / Math.max(1, left);
      const avgGa = remGa / Math.max(1, left);
      const jitter = Math.round((seededRandom(clubSeed + m * 53) - 0.5) * 4);
      mGf = Math.max(18, Math.round(avgGf + jitter));
      mGa = Math.max(18, Math.round(avgGa - jitter));
      const margin = 1 + Math.floor(seededRandom(clubSeed + m * 71) * 4);

      if (out === 'W') {
        if (mGf <= mGa) mGf = mGa + margin;
      } else if (out === 'D') {
        const mid = Math.round((mGf + mGa) / 2);
        mGf = mid;
        mGa = mid;
      } else {
        if (mGa <= mGf) mGa = mGf + margin;
      }

      remGf -= mGf;
      remGa -= mGa;
      gf += mGf;
      ga += mGa;
    }

    snapshots.push({
      w,
      d,
      l,
      pts: w * 2 + d,
      gf,
      ga,
      gd: gf - ga,
    });
  }

  return snapshots;
}
