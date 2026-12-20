import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildArenaLifeLayout,
  evaluateArenaLifeAgent,
  resolveArenaLifeTrafficCounts,
  resolveArenaSponsorSignage,
  resolveConcessionScaleProfile,
  resolveEntranceScaleProfile,
  resolveOrbitInteractiveState,
  resolveStableOrthoFrustumHeight,
  shouldApplyCameraTargetUpdate,
} from './arenaLifeSimulation';
import { ArenaBowlGeometryStyle } from './arenaArchitecture';

describe('arenaLifeSimulation', () => {
  it('locks orbit interaction whenever isSimulatingLive is true', () => {
    assert.equal(resolveOrbitInteractiveState(true, false), true);
    assert.equal(resolveOrbitInteractiveState(true, undefined), true);
    assert.equal(resolveOrbitInteractiveState(true, true), false);
    assert.equal(resolveOrbitInteractiveState(false, false), false);
    assert.equal(resolveOrbitInteractiveState(false, true), false);
  });

  it('prevents Home/Away azimuth flips from bouncing or overriding user ISO camera during live simulation', () => {
    // Mid-simulation Home -> Away azimuth flip must NOT move the camera
    assert.equal(
      shouldApplyCameraTargetUpdate({
        cameraModeChanged: false,
        azimuthOffsetChanged: true,
        isSimulatingLive: true,
        hasUserCustomOrbit: false,
      }),
      false
    );
    // Simulation-end settle frame must NOT snap/bounce the camera either
    assert.equal(
      shouldApplyCameraTargetUpdate({
        cameraModeChanged: false,
        azimuthOffsetChanged: true,
        isSimulatingLive: false,
        wasSimulatingLive: true,
        hasUserCustomOrbit: false,
      }),
      false
    );
    // User's manually orbited ISO angle must NOT be overwritten when idle
    assert.equal(
      shouldApplyCameraTargetUpdate({
        cameraModeChanged: false,
        azimuthOffsetChanged: true,
        isSimulatingLive: false,
        hasUserCustomOrbit: true,
      }),
      false
    );
    // Explicit user camera preset click ALWAYS applies (even during simulation)
    assert.equal(
      shouldApplyCameraTargetUpdate({
        cameraModeChanged: true,
        azimuthOffsetChanged: false,
        isSimulatingLive: true,
        hasUserCustomOrbit: true,
      }),
      true
    );
    // Idle initial/non-custom azimuth change applies cleanly
    assert.equal(
      shouldApplyCameraTargetUpdate({
        cameraModeChanged: false,
        azimuthOffsetChanged: true,
        isSimulatingLive: false,
        hasUserCustomOrbit: false,
      }),
      true
    );
  });

  it('locks orthographic frustum height across varying opponent arena capacities during simulation', () => {
    assert.equal(
      resolveStableOrthoFrustumHeight({
        computedFrustumH: 61.6,
        lockedFrustumH: 56,
        isSimulatingLive: true,
        cameraModeChanged: false,
      }),
      56
    );
    // Explicit camera preset switch (e.g., Iso -> Top) updates frustum cleanly
    assert.equal(
      resolveStableOrthoFrustumHeight({
        computedFrustumH: 66,
        lockedFrustumH: 56,
        isSimulatingLive: true,
        cameraModeChanged: true,
      }),
      66
    );
    // When idle (not simulating), frustum tracks capacity normally
    assert.equal(
      resolveStableOrthoFrustumHeight({
        computedFrustumH: 61.6,
        lockedFrustumH: null,
        isSimulatingLive: false,
        cameraModeChanged: false,
      }),
      61.6
    );
  });

  it('builds staircases, concessions, concourse sponsor banners, and lively moving fans across all 6 arena archetypes', () => {
    const archetypes: ArenaBowlGeometryStyle[] = [
      'multi_purpose_bowl',
      'civic_coliseum',
      'halo_dome',
      'collegiate_pavilion',
      'historic_fieldhouse',
      'euro_cauldron',
    ];

    for (const bowlGeometry of archetypes) {
      const layout = buildArenaLifeLayout({
        bowlGeometry,
        capacity: 12000,
        lowerRows: 7,
        endLowerRows: 5,
        rowStepH: 0.64,
        rowStepD: 1.05,
        occupancyRatio: 0.85,
        seed: 1234,
      });

      assert.ok(layout.stairFlights.length >= 6, `${bowlGeometry} should have stair flights`);
      assert.ok(layout.concessionBooths.length >= 4, `${bowlGeometry} should have concession kiosks`);
      assert.ok(layout.concourseBanners.length >= 4, `${bowlGeometry} should have concourse sponsor banners`);
      assert.ok(layout.agents.length >= 25, `${bowlGeometry} should spawn lively moving fans`);

      const roles = new Set(layout.agents.map((a) => a.role));
      assert.ok(roles.has('stair_walker'), `${bowlGeometry} should include stair walkers`);
      assert.ok(roles.has('concession_walker'), `${bowlGeometry} should include concession walkers`);
      assert.ok(roles.has('concession_patron'), `${bowlGeometry} should include concession patrons`);
      assert.ok(roles.has('concourse_stroller'), `${bowlGeometry} should include concourse strollers`);
    }
  });

  it('spawns zero moving fans when arena is empty while keeping architectural stairs and concession booths intact', () => {
    const emptyLayout = buildArenaLifeLayout({
      bowlGeometry: 'multi_purpose_bowl',
      capacity: 8500,
      lowerRows: 6,
      endLowerRows: 5,
      rowStepH: 0.64,
      rowStepD: 1.05,
      occupancyRatio: 0,
      seed: 42,
    });

    assert.equal(emptyLayout.agents.length, 0);
    assert.ok(emptyLayout.stairFlights.length > 0);
    assert.ok(emptyLayout.concessionBooths.length > 0);
    assert.ok(emptyLayout.concourseBanners.length > 0);
  });

  it('animates stair walkers up and down stairs smoothly with finite coordinates', () => {
    const layout = buildArenaLifeLayout({
      bowlGeometry: 'euro_cauldron',
      capacity: 7200,
      lowerRows: 7,
      endLowerRows: 5,
      rowStepH: 0.68,
      rowStepD: 1.05,
      occupancyRatio: 0.9,
      seed: 99,
    });

    const walker = layout.agents.find((a) => a.role === 'stair_walker');
    assert.ok(walker, 'Expected a stair_walker agent');

    const p0 = evaluateArenaLifeAgent(walker, 0);
    const pMid = evaluateArenaLifeAgent(walker, 4.5);
    const pLater = evaluateArenaLifeAgent(walker, 11.2);

    for (const pose of [p0, pMid, pLater]) {
      assert.ok(Number.isFinite(pose.x));
      assert.ok(Number.isFinite(pose.y));
      assert.ok(Number.isFinite(pose.z));
      assert.ok(Number.isFinite(pose.rotY));
    }

    const movedDist = Math.hypot(pMid.x - p0.x, pMid.y - p0.y, pMid.z - p0.z);
    assert.ok(movedDist > 0.25, 'Stair walker should visibly climb/descend over time');
  });

  it('resolves all active sponsors and kit maker branding cleanly for arena and training gym', () => {
    const panels = resolveArenaSponsorSignage({
      sponsors: [
        { slot: 1, name: 'Nordic Energy', tierTag: 'Megadeal' },
        { slot: 0, name: 'Hanse Bank', tierTag: 'Partner' },
        { slot: 3, name: 'Allianz', tierTag: 'Naming Rights' },
      ],
      kitMakerLabel: 'Hummel',
      hostClubName: 'SC Magdeburg',
      isHomeGame: true,
    });

    const labels = panels.map((p) => p.label);
    assert.ok(labels.includes('NORDIC ENERGY'));
    assert.ok(labels.includes('HANSE BANK'));
    assert.ok(labels.includes('ALLIANZ'));
    assert.ok(labels.includes('HUMMEL'));
  });

  it('still provides crisp club and kit-maker signage before any sponsor deal is signed', () => {
    const panels = resolveArenaSponsorSignage({
      sponsors: [],
      kitMakerLabel: 'Kempa',
      hostClubName: 'THW Kiel',
      isHomeGame: true,
    });

    assert.ok(panels.length >= 3);
    assert.ok(panels.some((p) => p.label === 'KEMPA'));
    assert.ok(panels.some((p) => p.label === 'THW KIEL'));
  });

  it('places concessions strictly outside under the stands and scales pavilion count and size by arena capacity and tier', () => {
    const small = resolveConcessionScaleProfile(1800, 'sportshalle');
    const municipal = resolveConcessionScaleProfile(4800, 'municipal_bowl');
    const bundesliga = resolveConcessionScaleProfile(9200, 'bundesliga_cauldron');
    const palace = resolveConcessionScaleProfile(13500, 'champions_palace');
    const dome = resolveConcessionScaleProfile(19500, 'pinnacle_dome');
    const cathedral = resolveConcessionScaleProfile(26000, 'pinnacle_dome');

    assert.equal(small.count, 2);
    assert.equal(municipal.count, 4);
    assert.equal(bundesliga.count, 6);
    assert.equal(palace.count, 8);
    assert.equal(dome.count, 10);
    assert.equal(cathedral.count, 12);
    assert.ok(small.width < municipal.width && municipal.width < bundesliga.width && bundesliga.width < dome.width);

    // Elliptical oval bowl: booths must sit strictly outside crownRx / crownRz at ground concourse level
    const ovalLayout = buildArenaLifeLayout({
      bowlGeometry: 'multi_purpose_bowl',
      capacity: 13000,
      scaleTierId: 'champions_palace',
      lowerRows: 7,
      endLowerRows: 6,
      rowStepH: 0.64,
      rowStepD: 1.05,
      concRx: 38.6,
      concRz: 28.6,
      crownRx: 44.5,
      crownRz: 34.5,
      occupancyRatio: 0.8,
      seed: 101,
    });
    assert.equal(ovalLayout.concessionBooths.length, 8);
    for (const booth of ovalLayout.concessionBooths) {
      assert.equal(booth.placement, 'exterior_concourse');
      assert.ok(booth.y <= 0.1, `Exterior concourse booth must sit at ground level (y=${booth.y})`);
      const normalizedEllipseDist = Math.hypot(booth.x / 44.5, booth.z / 34.5);
      assert.ok(normalizedEllipseDist > 1.04, `Oval booth must sit strictly outside outer crown (dist=${normalizedEllipseDist})`);
    }

    // Orthogonal small hall vs big arena: booths sit strictly outside outer stand walls
    const smallOrtho = buildArenaLifeLayout({
      bowlGeometry: 'euro_cauldron',
      capacity: 1800,
      scaleTierId: 'sportshalle',
      lowerRows: 4,
      endLowerRows: 3,
      rowStepH: 0.68,
      rowStepD: 1.05,
      southCrownDist: 19.5,
      eastCrownDist: 28.2,
      westCrownDist: 28.2,
      northCrownDist: 21.0,
      occupancyRatio: 0.8,
      seed: 202,
    });
    assert.equal(smallOrtho.concessionBooths.length, 2);
    assert.ok(smallOrtho.concessionBooths[0].z > 21.0, 'Small ortho booth must sit outside south stand wall');

    const megaOrtho = buildArenaLifeLayout({
      bowlGeometry: 'collegiate_pavilion',
      capacity: 18500,
      scaleTierId: 'pinnacle_dome',
      lowerRows: 8,
      endLowerRows: 7,
      rowStepH: 0.64,
      rowStepD: 1.05,
      filledCorners: true,
      southCrownDist: 23.0,
      northCrownDist: 26.5,
      westCrownDist: 33.0,
      eastCrownDist: 33.0,
      occupancyRatio: 0.8,
      seed: 303,
    });
    assert.equal(megaOrtho.concessionBooths.length, 10);
    assert.ok(
      megaOrtho.concessionBooths.every(
        (b) =>
          b.placement === 'exterior_concourse' &&
          (Math.abs(b.x) > 34.5 || Math.abs(b.z) > 24.5)
      ),
      'All mega ortho concessions must sit strictly outside the arena walls'
    );
  });

  it('builds symmetrical North/South and East/West staircases and concourse banners for orthogonal bowls', () => {
    const layout = buildArenaLifeLayout({
      bowlGeometry: 'euro_cauldron',
      capacity: 11200,
      scaleTierId: 'bundesliga_cauldron',
      lowerRows: 7,
      endLowerRows: 7,
      rowStepH: 0.68,
      rowStepD: 1.05,
      occupancyRatio: 0.85,
      seed: 777,
    });

    const northStair = layout.stairFlights.find((f) => f.id === 'ortho_north_stair_0');
    const southStair = layout.stairFlights.find((f) => f.id === 'ortho_south_stair_0');
    const eastStair = layout.stairFlights.find((f) => f.id === 'ortho_east_stair_0');
    const westStair = layout.stairFlights.find((f) => f.id === 'ortho_west_stair_0');

    assert.ok(northStair && southStair && eastStair && westStair);
    assert.equal(northStair.treadCount, southStair.treadCount);
    assert.equal(Math.abs(northStair.endZ), Math.abs(southStair.endZ));
    assert.equal(northStair.endY, southStair.endY);
    assert.equal(eastStair.treadCount, westStair.treadCount);
    assert.equal(Math.abs(eastStair.endX), Math.abs(westStair.endX));
    assert.equal(eastStair.endY, westStair.endY);
  });

  it('never leaks user kit maker or home sponsors onto away or neutral arenas', () => {
    const awayPanels = resolveArenaSponsorSignage({
      sponsors: [{ slot: 0, name: 'My Home Sponsor', tierTag: 'Megadeal' }],
      kitMakerLabel: 'Hummel',
      hostClubName: 'THW Kiel',
      isHomeGame: false,
      venueMode: 'away',
    });
    const awayLabels = awayPanels.map((p) => p.label);
    assert.ok(!awayLabels.includes('HUMMEL'), 'User kit maker must not leak onto away arena boards');
    assert.ok(!awayLabels.includes('MY HOME SPONSOR'), 'User sponsors must not leak onto away arena boards');
    assert.ok(awayLabels.includes('THW KIEL'), 'Away arena boards should display the away host club');

    const neutralPanels = resolveArenaSponsorSignage({
      sponsors: [{ slot: 0, name: 'My Home Sponsor', tierTag: 'Megadeal' }],
      kitMakerLabel: 'Hummel',
      hostClubName: 'SC Magdeburg',
      isHomeGame: false,
      venueMode: 'neutral',
    });
    const neutralLabels = neutralPanels.map((p) => p.label);
    assert.ok(!neutralLabels.includes('HUMMEL'), 'User kit maker must not appear on neutral final boards');
    assert.ok(!neutralLabels.includes('MY HOME SPONSOR'), 'User sponsors must not appear on neutral final boards');
    assert.ok(!neutralLabels.includes('SC MAGDEBURG'), 'Single club name must not dominate neutral final boards');
    assert.ok(neutralLabels.includes('CHAMPIONSHIP FINAL'));
  });

  it('scales indoor walkers and concession traffic monotonically with attendance occupancy and arena capacity', () => {
    const empty = resolveArenaLifeTrafficCounts({
      occupancyRatio: 0,
      capacity: 10000,
      stairFlightCount: 8,
      boothCount: 4,
    });
    assert.equal(empty.stairWalkersPerFlight, 0);
    assert.equal(empty.indoorStrollers, 0);
    assert.equal(empty.concessionWalkersPerBooth, 0);
    assert.equal(empty.exteriorPromenadeWalkers, 0);
    assert.equal(empty.concessionPatronsPerBooth, 0);

    const lowOcc = buildArenaLifeLayout({
      bowlGeometry: 'multi_purpose_bowl',
      capacity: 10000,
      lowerRows: 7,
      endLowerRows: 5,
      rowStepH: 0.64,
      rowStepD: 1.05,
      occupancyRatio: 0.25,
      seed: 51,
    });
    const midOcc = buildArenaLifeLayout({
      bowlGeometry: 'multi_purpose_bowl',
      capacity: 10000,
      lowerRows: 7,
      endLowerRows: 5,
      rowStepH: 0.64,
      rowStepD: 1.05,
      occupancyRatio: 0.6,
      seed: 51,
    });
    const highOcc = buildArenaLifeLayout({
      bowlGeometry: 'multi_purpose_bowl',
      capacity: 10000,
      lowerRows: 7,
      endLowerRows: 5,
      rowStepH: 0.64,
      rowStepD: 1.05,
      occupancyRatio: 0.95,
      seed: 51,
    });
    assert.ok(
      lowOcc.agents.length < midOcc.agents.length && midOcc.agents.length < highOcc.agents.length,
      `Expected monotonic attendance scaling: ${lowOcc.agents.length} < ${midOcc.agents.length} < ${highOcc.agents.length}`
    );

    const smallHall = buildArenaLifeLayout({
      bowlGeometry: 'euro_cauldron',
      capacity: 2000,
      scaleTierId: 'sportshalle',
      lowerRows: 4,
      endLowerRows: 3,
      rowStepH: 0.68,
      rowStepD: 1.05,
      occupancyRatio: 0.85,
      seed: 88,
    });
    const midArena = buildArenaLifeLayout({
      bowlGeometry: 'euro_cauldron',
      capacity: 6600,
      scaleTierId: 'bundesliga_cauldron',
      lowerRows: 6,
      endLowerRows: 5,
      rowStepH: 0.68,
      rowStepD: 1.05,
      occupancyRatio: 0.85,
      seed: 88,
    });
    const megaDome = buildArenaLifeLayout({
      bowlGeometry: 'multi_purpose_bowl',
      capacity: 19500,
      scaleTierId: 'pinnacle_dome',
      lowerRows: 8,
      endLowerRows: 7,
      rowStepH: 0.64,
      rowStepD: 1.05,
      occupancyRatio: 0.85,
      seed: 88,
    });
    assert.ok(
      smallHall.agents.length < midArena.agents.length &&
        midArena.agents.length < megaDome.agents.length,
      `Expected monotonic capacity scaling: ${smallHall.agents.length} < ${midArena.agents.length} < ${megaDome.agents.length}`
    );
  });

  it('walks indoor strollers across all 4 orthogonal concourse sides and animates concession walkers along real paths', () => {
    const ortho = buildArenaLifeLayout({
      bowlGeometry: 'euro_cauldron',
      capacity: 9500,
      scaleTierId: 'bundesliga_cauldron',
      lowerRows: 7,
      endLowerRows: 6,
      rowStepH: 0.68,
      rowStepD: 1.05,
      occupancyRatio: 0.88,
      seed: 314,
    });

    const strollers = ortho.agents.filter((a) => a.role === 'concourse_stroller');
    assert.ok(strollers.some((a) => a.startZ > 10), 'Orthogonal bowls should include South indoor concourse walkers');
    assert.ok(strollers.some((a) => a.startZ < -10), 'Orthogonal bowls should include North indoor concourse walkers');
    assert.ok(strollers.some((a) => a.startX > 20), 'Orthogonal bowls should include East indoor concourse walkers');
    assert.ok(strollers.some((a) => a.startX < -20), 'Orthogonal bowls should include West indoor concourse walkers');

    const boothWalker = ortho.agents.find(
      (a) => a.role === 'concession_walker' && a.midX !== undefined
    );
    assert.ok(boothWalker, 'Expected an archway-to-concession walker with mid-waypoint');

    const p0 = evaluateArenaLifeAgent(boothWalker, 0.5);
    const pMid = evaluateArenaLifeAgent(boothWalker, 3.2);
    const pLater = evaluateArenaLifeAgent(boothWalker, 6.4);
    for (const pose of [p0, pMid, pLater]) {
      assert.ok(Number.isFinite(pose.x));
      assert.ok(Number.isFinite(pose.y));
      assert.ok(Number.isFinite(pose.z));
      assert.ok(Number.isFinite(pose.rotY));
    }
    const maxStep = Math.max(
      Math.hypot(pMid.x - p0.x, pMid.z - p0.z),
      Math.hypot(pLater.x - pMid.x, pLater.z - pMid.z),
      Math.hypot(pLater.x - p0.x, pLater.z - p0.z)
    );
    assert.ok(maxStep > 1.0, `Concession walker should walk visibly along path (moved ${maxStep.toFixed(2)}m)`);
  });

  it('generates aligned upper-deck radial stair flights across oval, octagon, and orthogonal bowls when upperRows > 0', () => {
    const cases: Array<{ bowlGeometry: ArenaBowlGeometryStyle; expectedMinUpper: number }> = [
      { bowlGeometry: 'multi_purpose_bowl', expectedMinUpper: 8 },
      { bowlGeometry: 'halo_dome', expectedMinUpper: 8 },
      { bowlGeometry: 'euro_cauldron', expectedMinUpper: 4 },
    ];

    for (const c of cases) {
      const layout = buildArenaLifeLayout({
        bowlGeometry: c.bowlGeometry,
        capacity: 15500,
        scaleTierId: 'pinnacle_dome',
        lowerRows: 9,
        endLowerRows: 9,
        upperRows: 8,
        rowStepH: 0.42,
        upperRowStepH: 0.48,
        rowStepD: 1.12,
        concourseDepth: 2.55,
        concourseRise: 1.65,
        upperStartRx: 41.2,
        upperStartRz: 31.2,
        upperStartY: 5.55,
        occupancyRatio: 0.9,
        seed: 512,
      });

      const lowerFlights = layout.stairFlights.filter((f) => f.tier !== 'upper');
      const upperFlights = layout.stairFlights.filter((f) => f.tier === 'upper');

      assert.ok(lowerFlights.length >= 4, `${c.bowlGeometry}: expected lower stair flights`);
      assert.ok(
        upperFlights.length >= c.expectedMinUpper,
        `${c.bowlGeometry}: expected >= ${c.expectedMinUpper} upper-deck radial stair flights, got ${upperFlights.length}`
      );
      for (const flight of upperFlights) {
        assert.ok(flight.startY >= 3.5, `${flight.id} should begin above lower bowl (startY=${flight.startY})`);
        assert.ok(flight.endY > flight.startY, `${flight.id} should ascend upward`);
        assert.ok(flight.treadCount >= 4, `${flight.id} should have multi-tread steps (got ${flight.treadCount})`);
      }
    }
  });

  it('scales arena entrance gates by capacity, animates gate walkers, and keeps all gates clear of concessions', () => {
    assert.equal(resolveEntranceScaleProfile(1800, 'sportshalle').count, 1);
    assert.equal(resolveEntranceScaleProfile(4800, 'municipal_bowl').count, 2);
    assert.equal(resolveEntranceScaleProfile(9200, 'bundesliga_cauldron').count, 3);
    assert.equal(resolveEntranceScaleProfile(13500, 'champions_palace').count, 4);
    assert.equal(resolveEntranceScaleProfile(18500, 'pinnacle_dome').count, 4);
    assert.equal(resolveEntranceScaleProfile(26000, 'pinnacle_dome').count, 6);

    const geometries: ArenaBowlGeometryStyle[] = ['multi_purpose_bowl', 'halo_dome', 'euro_cauldron'];
    const caps = [1800, 13200, 18500, 26000];

    for (const bowlGeometry of geometries) {
      for (const capacity of caps) {
        const isMega = capacity >= 16000;
        const layout = buildArenaLifeLayout({
          bowlGeometry,
          capacity,
          lowerRows: isMega ? 10 : 6,
          endLowerRows: isMega ? 10 : 6,
          upperRows: isMega ? 8 : 4,
          rowStepH: 0.42,
          rowStepD: 1.12,
          crownRx: isMega ? 54 : 42,
          crownRz: isMega ? 44 : 32,
          southCrownDist: isMega ? 34 : 24,
          northCrownDist: isMega ? 34 : 24,
          eastCrownDist: isMega ? 44 : 34,
          westCrownDist: isMega ? 44 : 34,
          occupancyRatio: 0.85,
          seed: 901,
        });

        assert.ok(layout.entranceGates.length >= 1, `${bowlGeometry} @ ${capacity}: must have entrance gates`);
        assert.ok(
          layout.agents.some((a) => a.role === 'gate_walker'),
          `${bowlGeometry} @ ${capacity}: should spawn gate_walker fans`
        );

        // Verify zero overlap between every entrance gate plaza and every concession patio deck
        for (const gate of layout.entranceGates) {
          for (const booth of layout.concessionBooths) {
            const dist = Math.hypot(gate.x - booth.x, gate.z - booth.z);
            const minClearance = (gate.width + 2.4) * 0.45 + booth.deckWidth * 0.45;
            assert.ok(
              dist >= minClearance,
              `${bowlGeometry} @ ${capacity}: ${gate.id} and ${booth.id} overlap (dist=${dist.toFixed(2)}m < ${minClearance.toFixed(2)}m)`
            );
          }
        }

        // Verify zero overlap between adjacent concession patio decks
        for (let i = 0; i < layout.concessionBooths.length; i++) {
          for (let j = i + 1; j < layout.concessionBooths.length; j++) {
            const a = layout.concessionBooths[i];
            const b = layout.concessionBooths[j];
            const dist = Math.hypot(a.x - b.x, a.z - b.z);
            assert.ok(
              dist >= a.deckWidth * 0.85,
              `${bowlGeometry} @ ${capacity}: ${a.id} and ${b.id} decks crowd (dist=${dist.toFixed(2)}m < ${(a.deckWidth * 0.85).toFixed(2)}m)`
            );
          }
        }
      }
    }
  });
});
