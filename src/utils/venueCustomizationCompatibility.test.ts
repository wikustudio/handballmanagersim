import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ARENA_BOARD_OPTIONS,
  ARENA_INTERIOR_LIST,
  ARENA_INTERIOR_PRESETS,
  ARENA_ROOF_OPTIONS,
  ARENA_SIZE_PREVIEW_PRESETS,
  buildArenaArchitectureModel,
  buildOvalCourtsideSeatingLayout,
  getBowlCustomizationCompatibility,
  reconcileVenueCustomization,
} from './arenaArchitecture';
import { resolveArenaColorScheme } from './courtsideStats';

test('buildOvalCourtsideSeatingLayout places 4-sided courtside decks & seats strictly inside the elliptical pit without apron overlap', () => {
  const apronLength = 47;
  const apronWidth = 27;
  const baseRx = apronLength / 2 + 7.2; // 30.7
  const baseRz = apronWidth / 2 + 7.2; // 20.7
  const coliseumInnerRx = baseRx - 0.55; // 30.15
  const coliseumInnerRz = baseRz - 0.55; // 20.15

  for (const capacity of [1800, 4500, 13500, 28000]) {
    const layout = buildOvalCourtsideSeatingLayout({
      apronLength,
      apronWidth,
      innerPitRx: coliseumInnerRx,
      innerPitRz: coliseumInnerRz,
      capacity,
      isColiseum: true,
    });

    assert.equal(layout.rowCount, capacity >= 4500 ? 3 : 2);
    assert.ok(layout.decks.length >= 8, 'Expected decks on all 4 sides');
    assert.ok(layout.seats.length >= 90, 'Expected substantial courtside seating');

    const sidesCovered = new Set(layout.seats.map((s) => s.side));
    assert.deepEqual(
      [...sidesCovered].sort(),
      ['east', 'north', 'south', 'west'],
      'Courtside seating should cover all 4 sides of the court'
    );

    // Every corner of every deck must stay strictly inside the Coliseum inner retaining wall
    for (const deck of layout.decks) {
      const corners: [number, number][] = [
        [deck.x - deck.width / 2, deck.z - deck.depth / 2],
        [deck.x + deck.width / 2, deck.z - deck.depth / 2],
        [deck.x - deck.width / 2, deck.z + deck.depth / 2],
        [deck.x + deck.width / 2, deck.z + deck.depth / 2],
      ];
      for (const [cx, cz] of corners) {
        const ellipseMetric = (cx / coliseumInnerRx) ** 2 + (cz / coliseumInnerRz) ** 2;
        assert.ok(
          ellipseMetric < 0.99,
          `Deck corner (${cx.toFixed(2)}, ${cz.toFixed(2)}) exceeded inner pit ellipse (${ellipseMetric.toFixed(3)})`
        );
      }

      // Deck must never intrude into the court apron rectangle
      if (deck.side === 'north' || deck.side === 'south') {
        const innerEdgeZ = Math.abs(deck.z) - deck.depth / 2;
        assert.ok(innerEdgeZ >= apronWidth / 2, `Sideline deck clipped apron at z=${innerEdgeZ}`);
      } else {
        const innerEdgeX = Math.abs(deck.x) - deck.width / 2;
        assert.ok(innerEdgeX >= apronLength / 2, `Baseline deck clipped apron at x=${innerEdgeX}`);
      }
    }

    // Sideline decks and baseline decks must never intersect at corners
    const sidelineMaxX = Math.max(
      ...layout.decks
        .filter((d) => d.side === 'north' || d.side === 'south')
        .map((d) => Math.abs(d.x) + d.width / 2)
    );
    const baselineMinX = Math.min(
      ...layout.decks
        .filter((d) => d.side === 'west' || d.side === 'east')
        .map((d) => Math.abs(d.x) - d.width / 2)
    );
    assert.ok(
      sidelineMaxX < baselineMinX,
      `Sideline decks (${sidelineMaxX}) overlapped baseline decks (${baselineMinX})`
    );
  }
});

test('reconcileVenueCustomization keeps Board style, Center Jumbotron, and 360° bowl corners conflict-free', () => {
  // Start in Collegiate Pavilion (orthogonal, default endzone_wall, centerJumbotron false)
  let draft = {
    interiorId: 'continental_brutalist' as const,
    features: { ...ARENA_INTERIOR_PRESETS.continental_brutalist.defaultFeatures },
    custom: { boardStyle: 'auto' as const, roofOverride: 'auto' as const },
  };

  // Turning Center Jumbotron ON must reconcile boardStyle out of endzone_wall so it actually renders
  draft = reconcileVenueCustomization(draft, { type: 'toggle_feature', key: 'centerJumbotron' });
  assert.equal(draft.features.centerJumbotron, true);
  assert.equal(draft.custom.boardStyle, 'jumbotron_cube');

  // Selecting endzone_wall on Board tab must sync centerJumbotron back to false
  draft = reconcileVenueCustomization(draft, {
    type: 'patch_custom',
    patch: { boardStyle: 'endzone_wall' },
  });
  assert.equal(draft.features.centerJumbotron, false);
  assert.equal(draft.custom.boardStyle, 'endzone_wall');

  // Toggle VIP Suites OFF & Standing Terrace ON, then switch to Civic Coliseum (360° bowl)
  draft = reconcileVenueCustomization(draft, { type: 'toggle_feature', key: 'vipSuites' });
  draft = reconcileVenueCustomization(draft, { type: 'toggle_feature', key: 'standingTerrace' });
  const switched = reconcileVenueCustomization(draft, {
    type: 'select_bowl',
    interiorId: 'mediterranean_palau',
  });

  // Explicit user feature toggles are preserved across bowl switches
  assert.equal(switched.features.vipSuites, draft.features.vipSuites);
  assert.equal(switched.features.standingTerrace, draft.features.standingTerrace);
  // 360° bowl enforces filledCorners = true and keeps it locked on toggle
  assert.equal(switched.features.filledCorners, true);
  const afterCornerToggle = reconcileVenueCustomization(switched, {
    type: 'toggle_feature',
    key: 'filledCorners',
  });
  assert.equal(afterCornerToggle.features.filledCorners, true);

  // Switching to Halo Dome and turning Center Jumbotron ON reconciles to halo_ring
  const halo = reconcileVenueCustomization(switched, {
    type: 'select_bowl',
    interiorId: 'cyber_obsidian_arena',
  });
  const haloOn = reconcileVenueCustomization(halo, {
    type: 'toggle_feature',
    key: 'centerJumbotron',
  });
  assert.equal(haloOn.features.centerJumbotron, true);
  assert.equal(haloOn.custom.boardStyle, 'halo_ring');
});

test('buildArenaArchitectureModel honors every Bowl × Roof × Board × Size Preview preset & explicit VIP toggle', () => {
  const clubColors = resolveArenaColorScheme('#14532D', '#F8FAFC', '#1D4ED8', '#FFFFFF');

  // Explicit vipSuites: false must be respected even for Corporate clubs
  const noVipCorporate = buildArenaArchitectureModel({
    capacity: 12000,
    attendance: 9000,
    interiorId: 'alpine_glass_pavilion',
    interiorFeatures: { vipSuites: false },
    clubColors,
    vipEnabled: true,
    fanStrategy: 'corporate',
  });
  assert.equal(noVipCorporate.features.vipSuites, false);

  // Size preview presets must scale monotonically across tiers
  let prevTotalRows = 0;
  for (const sizePreset of ARENA_SIZE_PREVIEW_PRESETS) {
    const model = buildArenaArchitectureModel({
      capacity: sizePreset.capacity,
      attendance: 0,
      interiorId: 'hexenkessel_cauldron',
      clubColors,
    });
    const totalRows = model.tier.lowerRows + model.tier.upperRows;
    assert.ok(
      totalRows >= prevTotalRows,
      `Expected rows to scale non-decreasingly at ${sizePreset.capacity} seats`
    );
    prevTotalRows = totalRows;
  }

  // Full matrix check: all 6 bowls × all 7 roofs × all 5 boards
  for (const bowl of ARENA_INTERIOR_LIST) {
    const compat = getBowlCustomizationCompatibility(bowl.id);
    for (const roof of ARENA_ROOF_OPTIONS) {
      for (const board of ARENA_BOARD_OPTIONS) {
        const model = buildArenaArchitectureModel({
          capacity: 13500,
          attendance: 11200,
          interiorId: bowl.id,
          interiorFeatures: {
            filledCorners: false,
            vipSuites: true,
            pressSeats: true,
            standingTerrace: true,
            centerJumbotron: board.id === 'jumbotron_cube' || board.id === 'halo_ring',
          },
          customConfig: {
            roofOverride: roof.id,
            boardStyle: board.id,
          },
          clubColors,
        });

        assert.equal(model.interior.id, bowl.id);
        if (compat.filledCornersLocked) {
          assert.equal(model.features.filledCorners, true);
        }
        if (roof.id !== 'auto') {
          assert.equal(model.effectiveRoofStyle, roof.id);
        }
        if (board.id !== 'auto') {
          assert.equal(model.effectiveBoardStyle, board.id);
        }
        assert.ok(model.totalVisualSeats > 0);
        assert.ok(model.occupiedVisualSeats > 0);
      }
    }
  }
});
