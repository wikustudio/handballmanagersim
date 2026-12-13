import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assignMiniUltraFanProp,
  normalizeUltraCountryCode,
  resolveRegionalUltraProfile,
  selectMiniUltraSeatIds,
  SpatialSeatRecord,
} from './ultraSectionCulture';
import type { RankedSeatAssignment } from './attendanceEngine';

function buildSyntheticWestEndzone(cols = 34, rows = 10): {
  seats: SpatialSeatRecord[];
  assignments: Map<number, RankedSeatAssignment>;
} {
  const seats: SpatialSeatRecord[] = [];
  const assignments = new Map<number, RankedSeatAssignment>();
  let id = 1;
  const spanZ = 22;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const z = -spanZ / 2 + ((c + 0.5) / cols) * spanZ;
      const x = -(23 + r * 0.92);
      const y = 0.6 + r * 0.52;
      const edgeFrac = Math.abs((c + 0.5) / cols - 0.5) * 2;
      seats.push({
        x,
        y,
        z,
        rotY: Math.PI / 2,
        seat: {
          id,
          zone: 'baseline',
          tier: 'lower',
          rowFrac: rows > 1 ? r / (rows - 1) : 0,
          edgeFrac,
          isHomeUltrasEnd: true,
          sectionIndex: 40,
          colIndex: c,
          rowIndex: r,
        },
      });
      assignments.set(id, {
        id,
        occupied: true,
        role: 'home_primary',
        desirability: 0.9 - edgeFrac * 0.2 - r * 0.02,
      });
      id++;
    }
  }
  return { seats, assignments };
}

test('Spain and Portugal resolve to compact 30-40 person mini-ultra sections with flags and scarves', () => {
  for (const code of ['ESP', 'Spain', 'POR', 'Portugal']) {
    const profile = resolveRegionalUltraProfile({ country: code });
    assert.equal(profile.tier, 'iberian_mini_ultra');
    assert.equal(profile.hasMiniUltraSection, true);
    assert.ok(
      profile.targetMaxFans >= 30 && profile.targetMaxFans <= 40,
      `Expected ${code} mini-ultra target in 30..40, got ${profile.targetMaxFans}`
    );
    assert.equal(profile.hardMaxFans, 40);
    assert.ok(profile.flagShareInUltra >= 0.22, 'Expected visible flag presence in Iberian mini-ultra section');
    assert.ok(profile.scarfShareInUltra >= 0.45, 'Expected visible scarf presence in Iberian mini-ultra section');
  }
});

test('Germany and Nordic countries resolve to classic seated culture with no ultra flag/scarf bloc', () => {
  for (const code of ['GER', 'DEU', 'Germany', 'DEN', 'Denmark', 'SWE', 'NOR', 'ISL', 'FIN']) {
    const profile = resolveRegionalUltraProfile({ country: code });
    assert.equal(profile.tier, 'classic_seated', `Expected classic_seated for ${code}`);
    assert.equal(profile.hasMiniUltraSection, false);
    assert.equal(profile.targetMaxFans, 0);
    assert.equal(profile.hardMaxFans, 0);
    assert.equal(profile.flagShareInUltra, 0);
    assert.equal(profile.scarfShareInUltra, 0);
    assert.equal(profile.awayPocketMaxFlags, 0);
    assert.equal(profile.awayPocketMaxScarves, 0);
  }
});

test('Poland resolves to a modest ultra pocket — more than Germany/Nordic, clearly smaller than Spain/Portugal', () => {
  const pol = resolveRegionalUltraProfile({ country: 'POL' });
  const esp = resolveRegionalUltraProfile({ country: 'ESP' });
  const ger = resolveRegionalUltraProfile({ country: 'GER' });

  assert.equal(pol.tier, 'polish_modest_ultra');
  assert.equal(pol.hasMiniUltraSection, true);
  assert.ok(pol.targetMaxFans > ger.targetMaxFans, 'Poland must have more ultra presence than Germany');
  assert.ok(pol.targetMaxFans < esp.targetMaxFans, 'Poland must have a smaller ultra pocket than Spain/Portugal');
  assert.ok(pol.targetMaxFans >= 14 && pol.targetMaxFans <= 22, `Expected Poland pocket 14..22, got ${pol.targetMaxFans}`);
  assert.ok(pol.flagShareInUltra > 0 && pol.scarfShareInUltra > 0);
});

test('selectMiniUltraSeatIds caps Spain/Portugal behind-the-goal pocket at <= 40 fans even in huge 340-seat endzones', () => {
  const { seats, assignments } = buildSyntheticWestEndzone(34, 10); // 340 lower baseline seats!
  const espProfile = resolveRegionalUltraProfile({ country: 'ESP', fanStrategy: 'ultras', stakesBoost: 0.6 });
  const selection = selectMiniUltraSeatIds({
    seats,
    assignments,
    profile: espProfile,
    occupancyRatio: 1.0,
  });

  assert.ok(
    selection.seatIds.size >= 30 && selection.seatIds.size <= 40,
    `Expected strictly 30..40 ultra seats even in giant endzone, got ${selection.seatIds.size}`
  );
  assert.ok(selection.bounds, 'Expected spatial bounds for mini-ultra banner');
  // Must stay tightly centered behind the goal (|z| <= 4.5m, not spanning the full 22m stand!)
  for (const id of selection.seatIds) {
    const sp = seats.find((s) => s.seat.id === id)!;
    assert.ok(Math.abs(sp.z) <= 4.6, `Expected ultra seat tightly centered behind goal, got z=${sp.z.toFixed(2)}`);
    assert.ok(sp.seat.rowIndex <= 4, `Expected ultra seat in lower front rows, got rowIndex=${sp.seat.rowIndex}`);
  }
});

test('selectMiniUltraSeatIds returns 0 seats for Germany/Nordic or empty arenas, and smaller pocket for Poland', () => {
  const { seats, assignments } = buildSyntheticWestEndzone(30, 8);

  const gerSel = selectMiniUltraSeatIds({
    seats,
    assignments,
    profile: resolveRegionalUltraProfile({ country: 'GER' }),
    occupancyRatio: 1.0,
  });
  assert.equal(gerSel.seatIds.size, 0);
  assert.equal(gerSel.bounds, null);

  const denSel = selectMiniUltraSeatIds({
    seats,
    assignments,
    profile: resolveRegionalUltraProfile({ country: 'DEN' }),
    occupancyRatio: 1.0,
  });
  assert.equal(denSel.seatIds.size, 0);

  const emptyEspSel = selectMiniUltraSeatIds({
    seats,
    assignments,
    profile: resolveRegionalUltraProfile({ country: 'ESP' }),
    occupancyRatio: 0,
  });
  assert.equal(emptyEspSel.seatIds.size, 0);

  const polSel = selectMiniUltraSeatIds({
    seats,
    assignments,
    profile: resolveRegionalUltraProfile({ country: 'POL' }),
    occupancyRatio: 0.95,
  });
  const espSel = selectMiniUltraSeatIds({
    seats,
    assignments,
    profile: resolveRegionalUltraProfile({ country: 'ESP' }),
    occupancyRatio: 0.95,
  });
  assert.ok(polSel.seatIds.size >= 12 && polSel.seatIds.size <= 22);
  assert.ok(polSel.seatIds.size < espSel.seatIds.size);
});

test('assignMiniUltraFanProp assigns distinct flags and scarves without giving both to the same fan', () => {
  const esp = resolveRegionalUltraProfile({ country: 'ESP' });
  let flags = 0;
  let scarves = 0;
  for (let id = 1; id <= 36; id++) {
    const prop = assignMiniUltraFanProp(id, esp, true);
    assert.ok(!(prop.hasFlag && prop.hasScarf), 'A fan should not simultaneously hold both a flag and an overhead scarf');
    if (prop.hasFlag) flags++;
    if (prop.hasScarf) scarves++;
  }
  assert.ok(flags >= 5 && flags <= 16, `Expected 5..16 flags in 36-fan Iberian pocket, got ${flags}`);
  assert.ok(scarves >= 10 && scarves <= 25, `Expected 10..25 scarves in 36-fan Iberian pocket, got ${scarves}`);

  // When showCrowdFlags is false, scarves still remain while pole flags turn off
  let flagsDisabled = 0;
  let scarvesStillOn = 0;
  for (let id = 1; id <= 36; id++) {
    const prop = assignMiniUltraFanProp(id, esp, false);
    if (prop.hasFlag) flagsDisabled++;
    if (prop.hasScarf) scarvesStillOn++;
  }
  assert.equal(flagsDisabled, 0);
  assert.ok(scarvesStillOn >= 10);

  // Country alias normalization sanity check
  assert.equal(normalizeUltraCountryCode('es'), 'ESP');
  assert.equal(normalizeUltraCountryCode('pt'), 'POR');
  assert.equal(normalizeUltraCountryCode('de'), 'GER');
});
