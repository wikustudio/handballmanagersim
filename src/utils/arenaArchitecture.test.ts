import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARENA_DESIGN_LIST,
  ARENA_INTERIOR_LIST,
  buildArenaArchitectureModel,
  deriveOpponentArenaProfile,
  resolveArenaScaleTier,
  resolveAwayFanPalette,
  resolveDefaultArenaDesign,
  resolveDefaultArenaInterior,
  resolveHostFanPalette,
  resolveMatchdayVenueContext,
} from './arenaArchitecture';
import { resolveArenaColorScheme } from './courtsideStats';

const sampleColors = resolveArenaColorScheme('#007A3D', '#E30613', '#1E293B', '#FFFFFF');

test('resolveArenaScaleTier scales monotonically across all 5 handball venue sizes', () => {
  const capacities = [1800, 4800, 8800, 13800, 19500];
  const tiers = capacities.map((c) => resolveArenaScaleTier(c));

  assert.equal(tiers[0].id, 'sportshalle');
  assert.equal(tiers[1].id, 'municipal_bowl');
  assert.equal(tiers[2].id, 'bundesliga_cauldron');
  assert.equal(tiers[3].id, 'champions_palace');
  assert.equal(tiers[4].id, 'pinnacle_dome');

  for (let i = 1; i < tiers.length; i++) {
    const prevTotalRows = tiers[i - 1].lowerRows + tiers[i - 1].upperRows;
    const currTotalRows = tiers[i].lowerRows + tiers[i].upperRows;
    assert.ok(
      currTotalRows >= prevTotalRows,
      `Expected rows at ${capacities[i]} (${currTotalRows}) >= ${capacities[i - 1]} (${prevTotalRows})`
    );
    assert.ok(tiers[i].sidelineCols > tiers[i - 1].sidelineCols);
  }
});

test('buildArenaArchitectureModel scales empty vs occupied seats accurately with attendance', () => {
  const emptyModel = buildArenaArchitectureModel({
    capacity: 10000,
    attendance: 0,
    designId: 'terracotta_courtside',
    clubColors: sampleColors,
  });
  assert.equal(emptyModel.occupiedVisualSeats, 0);
  assert.equal(emptyModel.emptySeats, 10000);

  const sparseModel = buildArenaArchitectureModel({
    capacity: 10000,
    attendance: 2800,
    designId: 'terracotta_courtside',
    clubColors: sampleColors,
  });
  const halfModel = buildArenaArchitectureModel({
    capacity: 10000,
    attendance: 5500,
    designId: 'terracotta_courtside',
    clubColors: sampleColors,
  });
  const selloutModel = buildArenaArchitectureModel({
    capacity: 10000,
    attendance: 10000,
    designId: 'terracotta_courtside',
    clubColors: sampleColors,
  });

  assert.ok(
    sparseModel.occupiedVisualSeats < halfModel.occupiedVisualSeats,
    '28% attendance should leave more empty seats than 55% attendance'
  );
  assert.ok(
    halfModel.occupiedVisualSeats < selloutModel.occupiedVisualSeats,
    '55% attendance should leave more empty seats than 100% sellout'
  );
  assert.equal(selloutModel.occupiedVisualSeats, selloutModel.totalVisualSeats);
  assert.equal(selloutModel.utilizationPct, 100);
});

test('all 10 arena design presets resolve valid painted 6m goal creases including EHF/HBL/Scandi Taraflex, herringbone, championship_gold, classic_walnut, and obsidian_pro', () => {
  assert.equal(ARENA_DESIGN_LIST.length, 10);
  assert.ok(ARENA_DESIGN_LIST.some((d) => d.id === 'championship_taraflex'));
  assert.ok(ARENA_DESIGN_LIST.some((d) => d.id === 'bundesliga_navy'));
  assert.ok(ARENA_DESIGN_LIST.some((d) => d.id === 'scandi_mint'));
  assert.ok(ARENA_DESIGN_LIST.some((d) => d.id === 'chevron_parquet'));
  assert.ok(ARENA_DESIGN_LIST.some((d) => d.id === 'championship_gold'));
  assert.ok(ARENA_DESIGN_LIST.some((d) => d.id === 'classic_walnut'));

  const terracotta = buildArenaArchitectureModel({
    capacity: 6600,
    attendance: 6200,
    designId: 'terracotta_courtside',
    clubColors: sampleColors,
  });
  assert.equal(terracotta.resolvedCreaseHex, '#D9632B');

  const heritage = buildArenaArchitectureModel({
    capacity: 6600,
    attendance: 6200,
    designId: 'club_heritage',
    clubColors: sampleColors,
  });
  assert.equal(heritage.resolvedCreaseHex, sampleColors.courtPaintColor);
});

test('14,000+ arenas enable luxury architectural finish while smaller arenas do not', () => {
  assert.equal(resolveArenaScaleTier(13900).hasLuxuryFinish, false);
  assert.equal(resolveArenaScaleTier(14000).hasLuxuryFinish, true);
  assert.equal(resolveArenaScaleTier(24000).hasLuxuryFinish, true);
});

test('continuous seat expansion (+1,000 seats) scales visual seat count and elevation smoothly, and VIP mode activates suites on <5,000 arenas', () => {
  const base3100 = buildArenaArchitectureModel({
    capacity: 3100,
    attendance: 3000,
    designId: 'terracotta_courtside',
    clubColors: sampleColors,
    vipEnabled: false,
  });
  const expanded4600 = buildArenaArchitectureModel({
    capacity: 4600,
    attendance: 4400,
    designId: 'terracotta_courtside',
    clubColors: sampleColors,
    vipEnabled: false,
  });
  const vip3100 = buildArenaArchitectureModel({
    capacity: 3100,
    attendance: 3000,
    designId: 'terracotta_courtside',
    clubColors: sampleColors,
    vipEnabled: true,
  });

  assert.ok(
    expanded4600.totalVisualSeats > base3100.totalVisualSeats,
    `Expected 4,600-seat bowl (${expanded4600.totalVisualSeats}) > 3,100-seat bowl (${base3100.totalVisualSeats})`
  );
  assert.ok(
    expanded4600.tier.standElevationScale > base3100.tier.standElevationScale,
    'Stand elevation scale should grow smoothly within a tier when adding seats'
  );
  assert.equal(base3100.tier.hasVipBoxes, false);
  assert.equal(vip3100.tier.hasVipBoxes, true, 'VIP fan strategy must activate VIP skybox suites even on 3,100-seat arenas');
  assert.ok(vip3100.tier.vipSuiteCount >= 4);
});

test('attendance scales to center line and directly behind goal first, leaving corners last to fill', async () => {
  const { evaluateArenaSeat } = await import('./arenaArchitecture');
  const ratios = [0.25, 0.5, 0.75];

  for (const occ of ratios) {
    // Sideline: center line vs corners
    let sidelineCenterOccupied = 0;
    let sidelineCornerOccupied = 0;
    const totalCols = 40;
    for (let r = 0; r < 6; r++) {
      for (let dc = -3; dc <= 3; dc++) {
        if (
          evaluateArenaSeat({
            standIndex: 0,
            tierIndex: 0,
            rowIndex: r,
            totalRowsInTier: 6,
            colIndex: Math.floor(totalCols / 2) + dc,
            totalCols,
            occupancyRatio: occ,
          }) !== 'empty'
        ) {
          sidelineCenterOccupied++;
        }
      }
      for (const cornerCol of [0, 1, 2, 3, totalCols - 4, totalCols - 3, totalCols - 2, totalCols - 1]) {
        if (
          evaluateArenaSeat({
            standIndex: 0,
            tierIndex: 0,
            rowIndex: r,
            totalRowsInTier: 6,
            colIndex: cornerCol,
            totalCols,
            occupancyRatio: occ,
          }) !== 'empty'
        ) {
          sidelineCornerOccupied++;
        }
      }
    }

    assert.ok(
      sidelineCenterOccupied > sidelineCornerOccupied,
      `At ${Math.round(occ * 100)}% occupancy, sideline center (${sidelineCenterOccupied}) must fill ahead of corners (${sidelineCornerOccupied})`
    );

    // Endzone: behind goal vs corners
    let behindGoalOccupied = 0;
    let ezCornerOccupied = 0;
    const ezCols = 20;
    for (let r = 0; r < 5; r++) {
      for (let dc = -2; dc <= 2; dc++) {
        if (
          evaluateArenaSeat({
            standIndex: 1,
            tierIndex: 0,
            rowIndex: r,
            totalRowsInTier: 5,
            colIndex: Math.floor(ezCols / 2) + dc,
            totalCols: ezCols,
            occupancyRatio: occ,
          }) !== 'empty'
        ) {
          behindGoalOccupied++;
        }
      }
      for (const cornerCol of [0, 1, ezCols - 2, ezCols - 1]) {
        if (
          evaluateArenaSeat({
            standIndex: 1,
            tierIndex: 0,
            rowIndex: r,
            totalRowsInTier: 5,
            colIndex: cornerCol,
            totalCols: ezCols,
            occupancyRatio: occ,
          }) !== 'empty'
        ) {
          ezCornerOccupied++;
        }
      }
    }

    assert.ok(
      behindGoalOccupied > ezCornerOccupied,
      `At ${Math.round(occ * 100)}% occupancy, behind-goal (${behindGoalOccupied}) must fill ahead of endzone corners (${ezCornerOccupied})`
    );
  }
});

test('all 6 arena interior architecture presets are distinct and independent from court surface design', () => {
  assert.equal(ARENA_INTERIOR_LIST.length, 6);

  const roofStyles = new Set(ARENA_INTERIOR_LIST.map((p) => p.roofStyle));
  const wallStyles = new Set(ARENA_INTERIOR_LIST.map((p) => p.perimeterWallStyle));
  const seatStyles = new Set(ARENA_INTERIOR_LIST.map((p) => p.seatStyle));
  const riserBases = new Set(ARENA_INTERIOR_LIST.map((p) => p.riserBaseHex));

  assert.equal(roofStyles.size, 6, 'Each interior option must have a distinct roof architecture');
  assert.equal(wallStyles.size, 6, 'Each interior option must have a distinct perimeter wall architecture');
  assert.equal(seatStyles.size, 6, 'Each interior option must have a distinct seat shell style');
  assert.equal(riserBases.size, 6, 'Each interior option must have a distinct riser material palette');

  // Verify interior selection combines cleanly with any court surface design (6x5 = 30 combos)
  for (const interiorPreset of ARENA_INTERIOR_LIST) {
    for (const courtPreset of ARENA_DESIGN_LIST) {
      const model = buildArenaArchitectureModel({
        capacity: 9500,
        attendance: 0,
        designId: courtPreset.id,
        interiorId: interiorPreset.id,
        clubColors: sampleColors,
      });
      assert.equal(model.interior.id, interiorPreset.id);
      assert.equal(model.design.id, courtPreset.id);
      assert.equal(
        model.resolvedCreaseHex,
        courtPreset.creasePaintOverride || sampleColors.courtPaintColor
      );
    }
  }

  // Fallback to Classic Cauldron when interiorId is omitted or invalid
  const fallbackModel = buildArenaArchitectureModel({
    capacity: 6600,
    attendance: 0,
    designId: 'nordic_birch',
    interiorId: 'unknown_interior',
    clubColors: sampleColors,
  });
  assert.equal(fallbackModel.interior.id, 'hexenkessel_cauldron');
  assert.equal(fallbackModel.design.id, 'nordic_birch');
});

test('interior features (filledCorners, vipSuites, pressSeats, centerJumbotron, standingTerrace) have distinct defaults per interior and support explicit overrides', () => {
  const defaultCombos = new Set(
    ARENA_INTERIOR_LIST.map((p) =>
      `${p.defaultFeatures.filledCorners}-${p.defaultFeatures.vipSuites}-${p.defaultFeatures.pressSeats}-${p.defaultFeatures.centerJumbotron}-${p.defaultFeatures.standingTerrace}`
    )
  );
  assert.equal(
    defaultCombos.size,
    6,
    'Each of the 6 interior presets should showcase a unique default feature combination'
  );

  // Classic Cauldron defaults: open corners, no VIP on 6,600 arena, press seats ON
  const cauldronDefault = buildArenaArchitectureModel({
    capacity: 6600,
    attendance: 6600,
    designId: 'terracotta_courtside',
    interiorId: 'hexenkessel_cauldron',
    clubColors: sampleColors,
  });
  assert.equal(cauldronDefault.features.filledCorners, false);
  assert.equal(cauldronDefault.features.vipSuites, false);
  assert.equal(cauldronDefault.features.pressSeats, true);

  // Toggling Filled Corners ON adds visual corner seats and keeps 100% sellout exact
  const cauldronFilled = buildArenaArchitectureModel({
    capacity: 6600,
    attendance: 6600,
    designId: 'terracotta_courtside',
    interiorId: 'hexenkessel_cauldron',
    interiorFeatures: { filledCorners: true, vipSuites: true, pressSeats: false },
    clubColors: sampleColors,
  });
  assert.equal(cauldronFilled.features.filledCorners, true);
  assert.equal(cauldronFilled.features.vipSuites, true);
  assert.equal(cauldronFilled.features.pressSeats, false);
  assert.ok(
    cauldronFilled.totalVisualSeats > cauldronDefault.totalVisualSeats,
    `Filled corners (${cauldronFilled.totalVisualSeats}) should add visual seats over open corners (${cauldronDefault.totalVisualSeats})`
  );
  assert.equal(
    cauldronFilled.occupiedVisualSeats,
    cauldronFilled.totalVisualSeats,
    '100% sellout with filled corners must occupy every visual seat including corner bays'
  );

  // VIP Fan Strategy activates vipSuites even when preset default has vipSuites: false
  const cauldronVipStrategy = buildArenaArchitectureModel({
    capacity: 6600,
    attendance: 5000,
    designId: 'terracotta_courtside',
    interiorId: 'hexenkessel_cauldron',
    vipEnabled: true,
    clubColors: sampleColors,
  });
  assert.equal(cauldronVipStrategy.features.vipSuites, true);
});

test('Home vs Away matchday venue rotation swaps to opponent arena, rotates 3D azimuth by 180 deg, and equips Away kit', () => {
  const oppProfile = deriveOpponentArenaProfile({
    id: 42,
    name: 'THW Kiel',
    country: 'GER',
    stadium: 10285,
  });
  assert.equal(oppProfile.capacity, 10285);
  assert.ok(oppProfile.arenaName.length > 3);

  const homeCtx = resolveMatchdayVenueContext({
    isHomeGame: true,
    userClub: { id: 1, name: 'SC Magdeburg', color: '#007A3D', color2: '#E30613', country: 'GER' },
    userArenaName: 'GETEC Arena',
    userCapacity: 6600,
    userAttendance: 6400,
    userInteriorId: 'hexenkessel_cauldron',
    userDesignId: 'terracotta_courtside',
    opponent: { id: 42, name: 'THW Kiel', code: 'KIE', color: '#111827', color2: '#FFFFFF', stadium: 10285 },
    userCode: 'SCM',
  });

  const awayCtx = resolveMatchdayVenueContext({
    isHomeGame: false,
    userClub: { id: 1, name: 'SC Magdeburg', color: '#007A3D', color2: '#E30613', country: 'GER' },
    userArenaName: 'GETEC Arena',
    userCapacity: 6600,
    userAttendance: 6400,
    userInteriorId: 'hexenkessel_cauldron',
    userDesignId: 'terracotta_courtside',
    opponent: { id: 42, name: 'THW Kiel', code: 'KIE', color: '#111827', color2: '#FFFFFF', stadium: 10285 },
    userCode: 'SCM',
  });

  assert.equal(homeCtx.isHomeGame, true);
  assert.equal(homeCtx.venueName, 'GETEC Arena');
  assert.equal(homeCtx.cameraAzimuthOffsetRad, 0);
  assert.equal(homeCtx.hostClubName, 'SC Magdeburg');

  assert.equal(awayCtx.isHomeGame, false);
  assert.equal(awayCtx.venueName, oppProfile.arenaName);
  assert.equal(awayCtx.cameraAzimuthOffsetRad, Math.PI);
  assert.equal(awayCtx.hostClubName, 'THW Kiel');
  assert.equal(awayCtx.visitorClubName, 'SC Magdeburg');
  assert.notEqual(awayCtx.userKit.primary, homeCtx.userKit.primary);
});

test('venue customization overrides roof, lighting, scoreboard, apron color, and 6 distinct 3D arena archetypes', () => {
  const bowlStyles = new Set(ARENA_INTERIOR_LIST.map((p) => p.bowlGeometry));
  assert.equal(
    bowlStyles.size,
    6,
    'Arena interiors must span all 6 distinct 3D archetypes (multi_purpose_bowl, collegiate_pavilion, civic_coliseum, historic_fieldhouse, euro_cauldron, halo_dome)'
  );

  // Franchise mapping resolves valid archetypes across tiers & capacities
  const megaDefault = resolveDefaultArenaInterior({ id: 1, name: 'THW Kiel', country: 'GER', stadium: 14000 });
  const smallDefault = resolveDefaultArenaInterior({ id: 2, name: 'Small Hall HC', country: 'DEN', stadium: 2100 });
  assert.ok(megaDefault === 'cyber_obsidian_arena' || megaDefault === 'alpine_glass_pavilion');
  assert.ok(smallDefault === 'nordic_timber_hall' || smallDefault === 'continental_brutalist');

  const customized = buildArenaArchitectureModel({
    capacity: 9500,
    attendance: 8200,
    designId: 'championship_gold',
    interiorId: 'alpine_glass_pavilion',
    clubColors: sampleColors,
    fanStrategy: 'ultras',
    customConfig: {
      roofOverride: 'led_halo',
      lightingPreset: 'warm_amber',
      boardStyle: 'halo_ring',
      apronColorOverride: '#1E3A8A',
    },
  });

  assert.equal(customized.interior.bowlGeometry, 'multi_purpose_bowl');
  assert.equal(customized.fanStrategy, 'ultras');
  assert.equal(customized.effectiveRoofStyle, 'led_halo');
  assert.equal(customized.effectiveLightingPreset, 'warm_amber');
  assert.equal(customized.effectiveBoardStyle, 'halo_ring');
  assert.equal(customized.resolvedApronHex, '#1E3A8A');
  assert.equal(customized.resolvedCreaseHex, '#1E3A8A');
  assert.equal(customized.showBroadcastCrew, true);
  assert.equal(customized.showRafterBanners, true);
  assert.equal(customized.showCrowdFlags, true);
  assert.equal(customized.showTierRibbons, true);
});

test('iconic European clubs resolve distinct arena archetypes & court surfaces, and custom crease/seat/broadcast toggles override independently', () => {
  assert.equal(resolveDefaultArenaInterior({ name: 'SC Magdeburg', country: 'GER' }), 'hexenkessel_cauldron');
  assert.equal(resolveDefaultArenaDesign({ name: 'SC Magdeburg', country: 'GER' }), 'club_heritage');

  assert.equal(resolveDefaultArenaInterior({ name: 'Barça', country: 'ESP' }), 'mediterranean_palau');
  assert.equal(resolveDefaultArenaDesign({ name: 'Barça', country: 'ESP' }), 'championship_taraflex');

  assert.equal(resolveDefaultArenaInterior({ name: 'Füchse Berlin', country: 'GER' }), 'cyber_obsidian_arena');
  assert.equal(resolveDefaultArenaDesign({ name: 'Füchse Berlin', country: 'GER' }), 'obsidian_pro');

  assert.equal(resolveDefaultArenaInterior({ name: 'SG Flensburg-Handewitt', country: 'GER' }), 'nordic_timber_hall');
  assert.equal(resolveDefaultArenaDesign({ name: 'SG Flensburg-Handewitt', country: 'GER' }), 'nordic_birch');

  const customArena = buildArenaArchitectureModel({
    capacity: 11200,
    attendance: 9400,
    designId: 'chevron_parquet',
    interiorId: 'mediterranean_palau',
    clubColors: sampleColors,
    customConfig: {
      apronColorOverride: '#0F172A',
      creaseColorOverride: '#DC2626',
      seatColorOverride: '#1E3A8A',
      showBroadcastCrew: false,
      showRafterBanners: false,
      showCrowdFlags: false,
      showTierRibbons: false,
    },
  });

  assert.equal(customArena.resolvedApronHex, '#0F172A');
  assert.equal(customArena.resolvedCreaseHex, '#DC2626');
  assert.equal(customArena.resolvedCenterCircleHex, '#DC2626');
  assert.equal(customArena.resolvedSeatHex, '#1E3A8A');
  assert.equal(customArena.showBroadcastCrew, false);
  assert.equal(customArena.showRafterBanners, false);
  assert.equal(customArena.showCrowdFlags, false);
  assert.equal(customArena.showTierRibbons, false);

  const awayWithAuthenticVenue = resolveMatchdayVenueContext({
    isHomeGame: false,
    userClub: { id: 1, name: 'SC Magdeburg', color: '#007A3D', color2: '#E30613', country: 'GER' },
    userArenaName: 'GETEC Arena',
    userCapacity: 6600,
    userAttendance: 6400,
    userInteriorId: 'hexenkessel_cauldron',
    userDesignId: 'club_heritage',
    opponent: {
      id: 2,
      name: 'Füchse Berlin',
      code: 'BER',
      color: '#15803D',
      color2: '#FFFFFF',
      stadium: 9000,
      arenaName: 'Max-Schmeling-Halle',
    },
    userCode: 'SCM',
  });
  assert.equal(awayWithAuthenticVenue.venueName, 'Max-Schmeling-Halle');
  assert.equal(awayWithAuthenticVenue.interiorId, 'cyber_obsidian_arena');
  assert.equal(awayWithAuthenticVenue.designId, 'obsidian_pro');
});

test('all 326 Tier 1 & Tier 2 clubs across all 13 countries have curated real-world arena names and original 3D designs', async () => {
  const { ALL_CLUBS } = await import('../data/clubsData');
  const { getClubHomeArena } = await import('../data/gameConstants');
  const { getOriginalClubArenaProfile } = await import('../data/tier12OriginalArenas');

  const tier12Clubs = ALL_CLUBS.filter(
    (c) => (c.tier === 1 || c.tier === 2) && !/\bII$|\b2$|\bB$/.test(c.name.trim())
  );
  assert.ok(tier12Clubs.length >= 320, `Expected >= 320 Tier 1/2 clubs, got ${tier12Clubs.length}`);

  const interiorsUsed = new Set<string>();
  const designsUsed = new Set<string>();

  for (const club of tier12Clubs) {
    const profile = getOriginalClubArenaProfile(club.name);
    assert.ok(profile, `Missing original Tier 1/2 arena profile for ${club.country} T${club.tier} "${club.name}"`);

    const arenaName = getClubHomeArena(club);
    assert.equal(arenaName, profile.arenaName);
    assert.notEqual(
      arenaName,
      `${club.name} Arena`,
      `Club "${club.name}" should not fall back to generic "{Club} Arena"`
    );

    const interiorId = resolveDefaultArenaInterior(club);
    const designId = resolveDefaultArenaDesign(club);
    assert.equal(interiorId, profile.interiorId);
    assert.equal(designId, profile.designId);

    interiorsUsed.add(interiorId);
    designsUsed.add(designId);
  }

  assert.equal(interiorsUsed.size, 6, 'Tier 1/2 original arenas must span all 6 bowl archetypes');
  assert.equal(designsUsed.size, 10, 'Tier 1/2 original arenas must span all 10 court surfaces');
});

test('original Tier 1/2 arenas resolve diacritic/alias names and propagate seat & apron colors', async () => {
  const { getOriginalClubArenaProfile } = await import('../data/tier12OriginalArenas');
  const { resolveDefaultArenaCustomConfig } = await import('./arenaArchitecture');

  const leipzig = getOriginalClubArenaProfile('DHfK Leipzig');
  assert.ok(leipzig);
  assert.equal(leipzig.arenaName, 'QUARTERBACK Immobilien ARENA, Leipzig');
  assert.equal(leipzig.designId, 'championship_taraflex');
  assert.equal(leipzig.apronColorOverride, '#007A3D');

  const barcaCustom = resolveDefaultArenaCustomConfig({ name: 'Barca' });
  assert.equal(barcaCustom.seatColorOverride, '#1D4ED8');
  assert.equal(barcaCustom.apronColorOverride, '#132248');

  const erlangen = getOriginalClubArenaProfile('HC Erlangen');
  assert.ok(erlangen);
  assert.equal(erlangen.designId, 'championship_taraflex');
});

test('resolveSymmetricalArenaDimensions scales all four sides and all four corners equally across every arena tier', async () => {
  const { resolveSymmetricalArenaDimensions } = await import('./arenaArchitecture');
  const capacities = [1800, 4800, 9200, 14500, 22000];
  let prevDepth = 0;
  let prevCrownH = 0;

  for (const cap of capacities) {
    const tier = resolveArenaScaleTier(cap);
    const dims = resolveSymmetricalArenaDimensions({
      tier,
      rakeMultiplier: 1.05,
      hasVipBand: cap >= 9000,
    });

    assert.equal(dims.northLowerRows, dims.southLowerRows);
    assert.equal(dims.northLowerRows, dims.westLowerRows);
    assert.equal(dims.northLowerRows, dims.eastLowerRows);
    assert.equal(dims.northLowerRows, dims.cornerLowerRows);

    assert.equal(dims.northUpperRows, dims.southUpperRows);
    assert.equal(dims.northUpperRows, dims.westUpperRows);
    assert.equal(dims.northUpperRows, dims.eastUpperRows);
    assert.equal(dims.northUpperRows, dims.cornerUpperRows);

    assert.equal(dims.octApronClearanceX, dims.octApronClearanceZ);
    assert.ok(dims.radialStandDepth >= prevDepth);
    assert.ok(dims.crownHeight >= prevCrownH);
    prevDepth = dims.radialStandDepth;
    prevCrownH = dims.crownHeight;
  }
});

test('2,000-seat halls stay genuinely intimate single-tier venues and 20,000-seat domes deliver a true ~10x scale jump', async () => {
  const { resolveSymmetricalArenaDimensions } = await import('./arenaArchitecture');

  // 2,000-seat hall (even on high-tech presets like cyber_obsidian_arena or alpine_glass_pavilion)
  const smallHalo = buildArenaArchitectureModel({
    capacity: 2000,
    attendance: 1850,
    designId: 'championship_taraflex',
    interiorId: 'cyber_obsidian_arena',
    clubColors: sampleColors,
  });
  const smallDims = resolveSymmetricalArenaDimensions({
    tier: smallHalo.tier,
    rakeMultiplier: smallHalo.interior.rakeMultiplier,
    hasVipBand: smallHalo.features.vipSuites,
  });

  assert.equal(smallDims.upperRows, 0, '2,000-seat hall must be strictly single-tier (no forced upper deck)');
  assert.ok(smallDims.lowerRows <= 3, `2,000-seat hall should have <= 3 compact lower rows, got ${smallDims.lowerRows}`);
  assert.equal(smallHalo.features.vipSuites, false, '2,000-seat hall should not auto-enable a 360 VIP skybox ring');
  assert.equal(smallHalo.features.centerJumbotron, false, '2,000-seat hall should not auto-enable a mega center jumbotron');
  assert.ok(smallDims.radialStandDepth <= 3.6, `2,000-seat stand depth (${smallDims.radialStandDepth}m) must feel intimate`);
  assert.ok(smallDims.crownHeight <= 2.2, `2,000-seat crown height (${smallDims.crownHeight}m) must feel low & cozy`);

  // Explicit user overrides still work at 2,000 seats
  const smallOverride = buildArenaArchitectureModel({
    capacity: 2000,
    attendance: 1850,
    designId: 'championship_taraflex',
    interiorId: 'cyber_obsidian_arena',
    interiorFeatures: { vipSuites: true, centerJumbotron: true },
    clubColors: sampleColors,
  });
  assert.equal(smallOverride.features.vipSuites, true);
  assert.equal(smallOverride.features.centerJumbotron, true);

  // 20,000-seat super-dome
  const megaHalo = buildArenaArchitectureModel({
    capacity: 20000,
    attendance: 19200,
    designId: 'championship_taraflex',
    interiorId: 'cyber_obsidian_arena',
    clubColors: sampleColors,
  });
  const megaDims = resolveSymmetricalArenaDimensions({
    tier: megaHalo.tier,
    rakeMultiplier: megaHalo.interior.rakeMultiplier,
    hasVipBand: megaHalo.features.vipSuites,
  });

  assert.ok(megaDims.lowerRows >= 10, `20k dome should have >= 10 lower rows, got ${megaDims.lowerRows}`);
  assert.ok(megaDims.upperRows >= 8, `20k dome should have >= 8 upper rows, got ${megaDims.upperRows}`);
  assert.equal(megaHalo.features.vipSuites, true);
  assert.equal(megaHalo.features.centerJumbotron, true);

  const depthRatio = megaDims.radialStandDepth / smallDims.radialStandDepth;
  const heightRatio = megaDims.crownHeight / smallDims.crownHeight;
  const courtArea = 47 * 27;
  const smallBowlArea = (47 + 2 * smallDims.radialStandDepth) * (27 + 2 * smallDims.radialStandDepth) - courtArea;
  const megaBowlArea = (47 + 2 * megaDims.radialStandDepth) * (27 + 2 * megaDims.radialStandDepth) - courtArea;
  const areaRatio = megaBowlArea / smallBowlArea;

  assert.ok(depthRatio >= 6.5, `20k vs 2k stand depth ratio should be >= 6.5x (got ${depthRatio.toFixed(2)}x)`);
  assert.ok(heightRatio >= 8.0, `20k vs 2k vertical crown height ratio should be >= 8.0x (got ${heightRatio.toFixed(2)}x)`);
  assert.ok(
    areaRatio >= 8.5 && areaRatio <= 16.0,
    `20k vs 2k seating footprint area ratio should truly feel ~10x (got ${areaRatio.toFixed(2)}x)`
  );
});

test('resolveMatchdayVenueContext uses visiting club real colors for away fans (not generic away change-kit)', () => {
  // Home match: Leipzig (green/white) hosts Flensburg (navy/white) — on-court away kit may be white,
  // but Flensburg away fans must wear Flensburg navy (#002855), NOT generic white (#F7F7F5).
  const homeCtx = resolveMatchdayVenueContext({
    isHomeGame: true,
    userClub: { id: 109, name: 'SC DHfK Leipzig', color: '009036', color2: 'ffffff', country: 'GER' },
    userArenaName: 'QUARTERBACK Immobilien ARENA',
    userCapacity: 12250,
    userAttendance: 8200,
    userInteriorId: 'hexenkessel_cauldron',
    userDesignId: 'club_heritage',
    opponent: {
      id: 103,
      name: 'SG Flensburg-Handewitt',
      code: 'FLE',
      color: '002855',
      color2: 'ffffff',
      stadium: 6300,
    },
    userCode: 'LEI',
  });

  assert.equal(homeCtx.hostPrimaryHex.toUpperCase(), '#009036');
  assert.equal(homeCtx.visitorPrimaryHex.toUpperCase(), '#002855');
  assert.equal(homeCtx.visitorSecondaryHex.toUpperCase(), '#FFFFFF');
  // Court players still get the clash-free Away kit
  assert.notEqual(homeCtx.visitorKit.primary.toUpperCase(), '#009036');

  // Home match against crimson opponent (MT Melsungen #E30613)
  const vsMelsungen = resolveMatchdayVenueContext({
    isHomeGame: true,
    userClub: { id: 109, name: 'SC DHfK Leipzig', color: '009036', color2: 'ffffff', country: 'GER' },
    userArenaName: 'QUARTERBACK Immobilien ARENA',
    userCapacity: 12250,
    userAttendance: 8200,
    userInteriorId: 'hexenkessel_cauldron',
    userDesignId: 'club_heritage',
    opponent: {
      id: 105,
      name: 'MT Melsungen',
      code: 'MTM',
      color: 'e30613',
      color2: 'ffffff',
      stadium: 4300,
    },
    userCode: 'LEI',
  });
  assert.equal(vsMelsungen.visitorPrimaryHex.toUpperCase(), '#E30613');

  // Away match: User (Leipzig green) travels to Melsungen (red) — traveling user fans wear Leipzig green!
  const awayCtx = resolveMatchdayVenueContext({
    isHomeGame: false,
    userClub: { id: 109, name: 'SC DHfK Leipzig', color: '009036', color2: 'ffffff', country: 'GER' },
    userArenaName: 'QUARTERBACK Immobilien ARENA',
    userCapacity: 12250,
    userAttendance: 8200,
    userInteriorId: 'hexenkessel_cauldron',
    userDesignId: 'club_heritage',
    opponent: {
      id: 105,
      name: 'MT Melsungen',
      code: 'MTM',
      color: 'e30613',
      color2: 'ffffff',
      stadium: 4300,
    },
    userCode: 'LEI',
  });
  assert.equal(awayCtx.hostPrimaryHex.toUpperCase(), '#E30613');
  assert.equal(awayCtx.visitorPrimaryHex.toUpperCase(), '#009036');
  assert.equal(awayCtx.visitorSecondaryHex.toUpperCase(), '#FFFFFF');
});

test('resolveAwayFanPalette preserves authentic club colors across distinct, dark, white-primary, and derby matchups', () => {
  // 1. Distinct dark primary (Flensburg navy/white at Leipzig green): keeps #002855 + lifted navy companion + white
  const flensburg = resolveAwayFanPalette({
    hostPrimaryHex: '#009036',
    visitorPrimaryHex: '#002855',
    visitorSecondaryHex: '#FFFFFF',
  });
  assert.equal(flensburg.primaryHex.toUpperCase(), '#002855');
  assert.equal(flensburg.secondaryHex.toUpperCase(), '#FFFFFF');
  assert.notEqual(flensburg.primaryHex.toUpperCase(), '#FACC15');

  // 2. White-primary club (THW Kiel white/black at Leipzig green): white + black/charcoal, never muddy grey or yellow
  const kiel = resolveAwayFanPalette({
    hostPrimaryHex: '#009036',
    visitorPrimaryHex: '#FFFFFF',
    visitorSecondaryHex: '#000000',
  });
  assert.equal(kiel.primaryHex.toUpperCase(), '#FFFFFF');
  assert.equal(kiel.secondaryHex.toUpperCase(), '#000000');
  assert.equal(kiel.deepHex.toUpperCase(), '#1C2230');

  // 3. Same-color derby with vivid real secondary (SC Magdeburg green/red at Leipzig green/white):
  // promotes Magdeburg's authentic red #E30613 alongside green #009036 (never fake yellow #FACC15!)
  const magdeburgAtLeipzig = resolveAwayFanPalette({
    hostPrimaryHex: '#009036',
    visitorPrimaryHex: '#009036',
    visitorSecondaryHex: '#E30613',
  });
  assert.equal(magdeburgAtLeipzig.primaryHex.toUpperCase(), '#E30613');
  assert.equal(magdeburgAtLeipzig.secondaryHex.toUpperCase(), '#009036');

  // 4. Same-color derby without contrasting secondary (Füchse Berlin green/white at Leipzig green/white):
  // stays true to Berlin's green & white — never invents random yellow
  const berlinAtLeipzig = resolveAwayFanPalette({
    hostPrimaryHex: '#009036',
    visitorPrimaryHex: '#009036',
    visitorSecondaryHex: '#FFFFFF',
  });
  assert.equal(berlinAtLeipzig.primaryHex.toUpperCase(), '#009036');
  assert.equal(berlinAtLeipzig.secondaryHex.toUpperCase(), '#FFFFFF');
  assert.notEqual(berlinAtLeipzig.primaryHex.toUpperCase(), '#FACC15');
});

test('resolveHostFanPalette prevents washed-out grey for white-primary clubs and preserves dark-primary legibility', () => {
  // THW Kiel (#FFFFFF / #000000): crisp white + bold charcoal/black companion instead of muddy #A8A8A8 grey
  const kiel = resolveHostFanPalette({
    hostPrimaryHex: '#FFFFFF',
    hostSecondaryHex: '#000000',
  });
  assert.equal(kiel.isLightPrimary, true);
  assert.equal(kiel.primaryHex.toUpperCase(), '#FFFFFF');
  assert.equal(kiel.deepHex.toUpperCase(), '#1C2230');
  assert.equal(kiel.secondaryHex.toUpperCase(), '#1C2230');
  assert.equal(kiel.flagPrimaryHex.toUpperCase(), '#FFFFFF');
  assert.equal(kiel.flagSecondaryHex.toUpperCase(), '#1C2230');

  // White-primary club with missing secondary still derives dark contrast automatically
  const whiteNoSec = resolveHostFanPalette({
    hostPrimaryHex: 'ffffff',
    hostSecondaryHex: undefined,
  });
  assert.equal(whiteNoSec.isLightPrimary, true);
  assert.equal(whiteNoSec.secondaryHex.toUpperCase(), '#181C26');

  // Flensburg very dark navy (#002855 / #FFFFFF): lifted tonal companion instead of crushed black
  const flensburg = resolveHostFanPalette({
    hostPrimaryHex: '#002855',
    hostSecondaryHex: '#FFFFFF',
  });
  assert.equal(flensburg.isLightPrimary, false);
  assert.equal(flensburg.primaryHex.toUpperCase(), '#002855');
  assert.notEqual(flensburg.deepHex.toUpperCase(), '#000000');

  // Magdeburg vivid green (#009036 / #E30613)
  const scm = resolveHostFanPalette({
    hostPrimaryHex: '#009036',
    hostSecondaryHex: '#E30613',
  });
  assert.equal(scm.isLightPrimary, false);
  assert.equal(scm.primaryHex.toUpperCase(), '#009036');
  assert.equal(scm.secondaryHex.toUpperCase(), '#E30613');
});

test('resolveDefaultArenaCustomConfig honors explicit empty-string color resets after JSON roundtrip', async () => {
  const { resolveDefaultArenaCustomConfig } = await import('./arenaArchitecture');

  // Barça has curated seat (#1D4ED8) and apron (#132248) overrides by default
  const barcaDefaults = resolveDefaultArenaCustomConfig({ name: 'Barça' });
  assert.equal(barcaDefaults.apronColorOverride, '#132248');
  assert.equal(barcaDefaults.seatColorOverride, '#1D4ED8');

  // When user clicks "Club"/"Auto" reset, we persist '' so JSON.stringify preserves the reset
  const persistedCustom = JSON.parse(
    JSON.stringify({
      apronColorOverride: '',
      seatColorOverride: '',
      creaseColorOverride: '',
    })
  );
  const afterReset = resolveDefaultArenaCustomConfig({
    name: 'Barça',
    arenaCustom: persistedCustom,
  });
  assert.equal(afterReset.apronColorOverride, '');
  assert.equal(afterReset.seatColorOverride, '');
  assert.equal(afterReset.creaseColorOverride, '');

  const model = buildArenaArchitectureModel({
    capacity: 7585,
    attendance: 6800,
    designId: 'club_heritage',
    interiorId: 'mediterranean_palau',
    clubColors: sampleColors,
    customConfig: afterReset,
  });
  // Empty string falls back cleanly to club / design palette instead of resurrecting Barça's old curated override
  assert.notEqual(model.resolvedApronHex, '#132248');
});

test('all 6 arena archetypes maintain realistic sweeping bowl rake angles (no steep vertical cliffs) from 6.6k to 20k', async () => {
  const { resolveSymmetricalArenaDimensions } = await import('./arenaArchitecture');
  const capacities = [6600, 15000, 20000];

  for (const interior of ARENA_INTERIOR_LIST) {
    for (const capacity of capacities) {
      const model = buildArenaArchitectureModel({
        capacity,
        attendance: Math.round(capacity * 0.9),
        designId: 'championship_taraflex',
        interiorId: interior.id,
        clubColors: sampleColors,
      });
      const dims = resolveSymmetricalArenaDimensions({
        tier: model.tier,
        rakeMultiplier: model.interior.rakeMultiplier,
        hasVipBand: model.features.vipSuites,
      });

      const lowerAngleDeg = (Math.atan2(dims.rowStepH, dims.rowStepD) * 180) / Math.PI;
      const upperAngleDeg = (Math.atan2(dims.upperRowStepH, dims.rowStepD) * 180) / Math.PI;
      const overallAngleDeg = (Math.atan2(dims.crownHeight, dims.radialStandDepth) * 180) / Math.PI;

      assert.ok(
        lowerAngleDeg >= 15 && lowerAngleDeg <= 26.5,
        `${interior.id} @ ${capacity}: lower rake ${lowerAngleDeg.toFixed(1)}° should be sweeping (15°–26.5°)`
      );
      assert.ok(
        upperAngleDeg > lowerAngleDeg && upperAngleDeg <= 29.5,
        `${interior.id} @ ${capacity}: upper rake ${upperAngleDeg.toFixed(1)}° should be gently steeper than lower (${lowerAngleDeg.toFixed(1)}°) and <= 29.5°`
      );
      assert.ok(
        overallAngleDeg <= 27,
        `${interior.id} @ ${capacity}: overall bowl angle ${overallAngleDeg.toFixed(1)}° must stay <= 27°`
      );
    }
  }
});
