import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  sampleUniformEllipseSeats,
  sampleUniformOctagonSeats,
  computeUniformOrthogonalCols,
} from './arenaSeatLayout';

test('sampleUniformEllipseSeats produces uniform Euclidean spacing on sidelines and ends', () => {
  const seats = sampleUniformEllipseSeats({
    rx: 37,
    rz: 26,
    targetPitch: 0.68,
    sectionCount: 8,
    aisleGapSeats: 1,
  });

  assert.ok(seats.length >= 240, `expected >= 240 seats on 200m ellipse, got ${seats.length}`);

  // Measure intra-section neighbor spacings (skipping aisle gaps)
  const spacings: number[] = [];
  for (let i = 1; i < seats.length; i++) {
    if (seats[i].sideIdx !== seats[i - 1].sideIdx) continue;
    const d = Math.hypot(seats[i].x - seats[i - 1].x, seats[i].z - seats[i - 1].z);
    spacings.push(d);
  }

  const minGap = Math.min(...spacings);
  const maxGap = Math.max(...spacings);
  assert.ok(minGap >= 0.58 && maxGap <= 0.78, `expected uniform ~0.68m pitch, got [${minGap.toFixed(3)}, ${maxGap.toFixed(3)}]`);
  assert.ok(maxGap / minGap < 1.12, `ellipse spacing should be uniform (<1.12x ratio), got ${(maxGap / minGap).toFixed(3)}`);
});

test('sampleUniformOctagonSeats scales sideline seat density proportionally to edge length (Halo Dome fix)', () => {
  const seats = sampleUniformOctagonSeats({
    rx: 34,
    rz: 24,
    chamfer: 0.28,
    targetPitch: 0.68,
  });

  const northSideline = seats.filter((s) => s.sideIdx === 0);
  const neCorner = seats.filter((s) => s.sideIdx === 1);

  // North sideline (~49m) MUST have roughly 3x+ as many seats as short NE corner (~12m)
  assert.ok(
    northSideline.length > neCorner.length * 2.5,
    `sideline (${northSideline.length}) should be much denser than short corner (${neCorner.length})`
  );

  // Neighbor spacing along north sideline should be shoulder-to-shoulder (~0.58-0.78m), NOT 2.5m!
  const sidelineGaps: number[] = [];
  for (let i = 1; i < northSideline.length; i++) {
    if (northSideline[i].colIndex - northSideline[i - 1].colIndex > 1) continue; // skip aisle
    sidelineGaps.push(Math.hypot(northSideline[i].x - northSideline[i - 1].x, northSideline[i].z - northSideline[i - 1].z));
  }
  const avgSidelineGap = sidelineGaps.reduce((a, b) => a + b, 0) / sidelineGaps.length;
  assert.ok(
    avgSidelineGap >= 0.58 && avgSidelineGap <= 0.78,
    `Halo Dome sideline avg pitch should be ~0.68m, got ${avgSidelineGap.toFixed(3)}m`
  );
});

test('computeUniformOrthogonalCols keeps sideline and endzone stands shoulder-to-shoulder', () => {
  const sidelineCols = computeUniformOrthogonalCols(46, 0.68);
  const endzoneCols = computeUniformOrthogonalCols(24, 0.68);
  assert.ok(sidelineCols >= 62 && sidelineCols <= 70, `expected 62..70 sideline cols, got ${sidelineCols}`);
  assert.ok(endzoneCols >= 31 && endzoneCols <= 36, `expected 31..36 endzone cols, got ${endzoneCols}`);
});
