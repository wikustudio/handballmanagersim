/**
 * Pure arc-length uniform seat layout samplers for all 3D arena archetypes.
 *
 * Guarantees consistent shoulder-to-shoulder fan spacing around ellipses,
 * chamfered octagons (Halo Dome), and orthogonal stands so sidelines never
 * look sparse while corners bunch up.
 */

export interface ArcSampledSeatPoint {
  x: number;
  z: number;
  rotY: number;
  /** Parametric angle in [0, 2π) around the bowl center */
  angle: number;
  /** Octagon facet index (0..7) when sampled on an octagon */
  sideIdx: number;
  /** Normalized progress [0, 1] along the current facet or section */
  frac: number;
  /** Column index along the row */
  colIndex: number;
}

/**
 * Samples seats along an ellipse (rx, rz) at uniform Euclidean arc-length intervals,
 * leaving clean radial stair aisles at regular section boundaries.
 */
export function sampleUniformEllipseSeats(params: {
  rx: number;
  rz: number;
  targetPitch?: number;
  sectionCount?: number;
  aisleGapSeats?: number;
}): ArcSampledSeatPoint[] {
  const {
    rx,
    rz,
    targetPitch = 0.68,
    sectionCount = 8,
    aisleGapSeats = 1,
  } = params;

  if (rx <= 0.5 || rz <= 0.5) return [];

  // High-resolution cumulative arc-length table for exact uniform spacing
  const LUT_STEPS = 720;
  const cumLen = new Float64Array(LUT_STEPS + 1);
  let prevX = rx;
  let prevZ = 0;
  cumLen[0] = 0;

  for (let i = 1; i <= LUT_STEPS; i++) {
    const theta = (i / LUT_STEPS) * Math.PI * 2;
    const x = Math.cos(theta) * rx;
    const z = Math.sin(theta) * rz;
    cumLen[i] = cumLen[i - 1] + Math.hypot(x - prevX, z - prevZ);
    prevX = x;
    prevZ = z;
  }

  const totalPerimeter = cumLen[LUT_STEPS];
  const rawSlots = Math.max(sectionCount * 4, Math.round(totalPerimeter / Math.max(0.5, targetPitch)));
  // Snap slot count to a clean multiple of sectionCount so radial aisles align row-to-row
  const slotsPerSection = Math.max(4, Math.round(rawSlots / sectionCount));
  const totalSlots = slotsPerSection * sectionCount;

  const angleAtArc = (targetS: number): number => {
    const s = ((targetS % totalPerimeter) + totalPerimeter) % totalPerimeter;
    let lo = 0;
    let hi = LUT_STEPS;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (cumLen[mid] <= s) lo = mid;
      else hi = mid;
    }
    const segLen = Math.max(1e-6, cumLen[hi] - cumLen[lo]);
    const frac = (s - cumLen[lo]) / segLen;
    return ((lo + frac) / LUT_STEPS) * Math.PI * 2;
  };

  const seats: ArcSampledSeatPoint[] = [];
  const leftSkip = aisleGapSeats >= 2 ? Math.ceil(aisleGapSeats / 2) : aisleGapSeats;
  const rightSkip = aisleGapSeats >= 2 ? Math.floor(aisleGapSeats / 2) : 0;
  for (let c = 0; c < totalSlots; c++) {
    const slotInSection = c % slotsPerSection;
    if (slotInSection < leftSkip || slotInSection >= slotsPerSection - rightSkip) continue;

    const arcDist = ((c + 0.5) / totalSlots) * totalPerimeter;
    const angle = angleAtArc(arcDist);
    const x = Math.cos(angle) * rx;
    const z = Math.sin(angle) * rz;
    const rotY = Math.atan2(-x, -z);
    const sideIdx = Math.floor(c / slotsPerSection);
    const frac = slotInSection / slotsPerSection;

    seats.push({
      x,
      z,
      rotY,
      angle,
      sideIdx,
      frac,
      colIndex: c,
    });
  }

  return seats;
}

/**
 * Returns the exact parametric ellipse angles at each uniform arc-length section boundary
 * matching sampleUniformEllipseSeats so radial stair aisles sit dead-center in seat gaps.
 */
export function computeEllipseSectionBoundaryAngles(
  rx: number,
  rz: number,
  sectionCount = 8
): number[] {
  if (rx <= 0.5 || rz <= 0.5 || sectionCount <= 0) return [];
  const LUT_STEPS = 720;
  const cumLen = new Float64Array(LUT_STEPS + 1);
  let prevX = rx;
  let prevZ = 0;
  cumLen[0] = 0;

  for (let i = 1; i <= LUT_STEPS; i++) {
    const theta = (i / LUT_STEPS) * Math.PI * 2;
    const x = Math.cos(theta) * rx;
    const z = Math.sin(theta) * rz;
    cumLen[i] = cumLen[i - 1] + Math.hypot(x - prevX, z - prevZ);
    prevX = x;
    prevZ = z;
  }

  const totalPerimeter = cumLen[LUT_STEPS];
  const angles: number[] = [];
  for (let i = 0; i < sectionCount; i++) {
    const targetS = (i / sectionCount) * totalPerimeter;
    let lo = 0;
    let hi = LUT_STEPS;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (cumLen[mid] <= targetS) lo = mid;
      else hi = mid;
    }
    const segLen = Math.max(1e-6, cumLen[hi] - cumLen[lo]);
    const frac = (targetS - cumLen[lo]) / segLen;
    angles.push(((lo + frac) / LUT_STEPS) * Math.PI * 2);
  }
  return angles;
}

/**
 * Samples seats along a chamfered octagonal bowl (Halo Dome) with true Euclidean
 * edge-length proportionality so long sidelines and short chamfered corners share
 * the exact same shoulder-to-shoulder seat pitch.
 */
export function sampleUniformOctagonSeats(params: {
  rx: number;
  rz: number;
  chamfer?: number;
  targetPitch?: number;
}): ArcSampledSeatPoint[] {
  const { rx, rz, chamfer = 0.28, targetPitch = 0.68 } = params;
  if (rx <= 0.5 || rz <= 0.5) return [];

  const cx = rx * (1 - chamfer);
  const cz = rz * (1 - chamfer);
  const verts: [number, number][] = [
    [-cx, -rz], // 0: North sideline (-Z)
    [cx, -rz],  // 1: NE chamfered corner
    [rx, -cz],  // 2: East baseline (+X)
    [rx, cz],   // 3: SE chamfered corner
    [cx, rz],   // 4: South sideline (+Z)
    [-cx, rz],  // 5: SW chamfered corner
    [-rx, cz],  // 6: West baseline (-X)
    [-rx, -cz], // 7: NW chamfered corner
  ];

  const seats: ArcSampledSeatPoint[] = [];
  let runningCol = 0;

  for (let sideIdx = 0; sideIdx < 8; sideIdx++) {
    const a = verts[sideIdx];
    const b = verts[(sideIdx + 1) % 8];
    const edgeLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
    // Trim 0.65m at each facet junction to form clean radial corner aisles
    const usableLen = Math.max(0.8, edgeLen - 1.3);
    const slots = Math.max(3, Math.round(usableLen / Math.max(0.5, targetPitch)));
    const isLongSideline = sideIdx === 0 || sideIdx === 4;

    // Add 2 interior stair aisles on long sidelines for architectural realism
    const aisle1 = isLongSideline && slots >= 24 ? Math.floor(slots * 0.33) : -1;
    const aisle2 = isLongSideline && slots >= 24 ? Math.floor(slots * 0.67) : -1;

    for (let s = 0; s < slots; s++) {
      if (s === aisle1 || s === aisle2) {
        runningCol++;
        continue;
      }
      const trimFrac = 0.65 / Math.max(1.5, edgeLen);
      const localFrac = (s + 0.5) / slots;
      const edgeT = trimFrac + localFrac * (1 - trimFrac * 2);
      const x = a[0] + (b[0] - a[0]) * edgeT;
      const z = a[1] + (b[1] - a[1]) * edgeT;
      const rotY = Math.atan2(-x, -z);
      const angle = (Math.atan2(z, x) + Math.PI * 2) % (Math.PI * 2);

      seats.push({
        x,
        z,
        rotY,
        angle,
        sideIdx,
        frac: localFrac,
        colIndex: runningCol++,
      });
    }
  }

  return seats;
}

/**
 * Computes dense, shoulder-to-shoulder column count for orthogonal rectangular stands.
 */
export function computeUniformOrthogonalCols(spanLen: number, targetPitch = 0.68): number {
  const usable = Math.max(4, spanLen - 1.4);
  return Math.max(18, Math.min(78, Math.round(usable / Math.max(0.55, targetPitch))));
}
