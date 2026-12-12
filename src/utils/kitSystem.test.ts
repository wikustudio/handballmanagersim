import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KIT_MAKER_CATALOG,
  KIT_PATTERN_LIST,
  calculateKitMakerContractAnnualPayout,
  colorDistance,
  getKitMakerDisplayName,
  getKitMakerOffers,
  randomizeClubKit,
  resolveActiveKitMaker,
  resolveActiveShirtSponsor,
  resolveClubKits,
  resolveMatchupKits,
} from './kitSystem';

test('resolveClubKits generates distinct high-contrast original Home and Away kits by default and preserves custom overrides', () => {
  const club = { id: 101, name: 'SC Magdeburg', color: '#007A3D', color2: '#E30613' };
  const kits = resolveClubKits(club);

  assert.equal(kits.home.primary, '#007A3D');
  assert.ok(
    colorDistance(kits.home.primary, kits.away.primary) >= 120,
    'Away kit primary must strongly contrast against Home kit primary'
  );
  assert.ok(KIT_PATTERN_LIST.some((p) => p.id === kits.home.pattern));
  assert.ok(KIT_PATTERN_LIST.some((p) => p.id === kits.away.pattern));

  const customKits = resolveClubKits({
    ...club,
    kits: {
      home: {
        pattern: 'diagonal_sash',
        primary: '#112233',
        secondary: '#FACC15',
        accent: '#FFFFFF',
        shorts: '#0F172A',
        collar: 'polo',
      },
      away: {
        pattern: 'nordic_chevrons',
        primary: '#FFFFFF',
        secondary: '#112233',
        accent: '#14161D',
        shorts: '#112233',
        collar: 'v_neck',
      },
    },
  });
  assert.equal(customKits.home.pattern, 'diagonal_sash');
  assert.equal(customKits.home.collar, 'polo');
  assert.equal(customKits.away.pattern, 'nordic_chevrons');
});

test('resolveMatchupKits rotates user between Home Kit (home game) and Away Kit (away game) with clash resolution', () => {
  const userClub = { id: 101, name: 'SC Magdeburg', color: '#007A3D', color2: '#E30613' };
  const oppClub = { id: 104, name: 'THW Kiel', color: '#111827', color2: '#FFFFFF' };

  const homeGame = resolveMatchupKits({ userClub, opponentClub: oppClub, isUserHome: true });
  assert.equal(homeGame.userKit.primary, '#007A3D');
  assert.equal(homeGame.hostKit.primary, '#007A3D');
  assert.ok(colorDistance(homeGame.hostKit.primary, homeGame.visitorKit.primary) >= 105);

  const awayGame = resolveMatchupKits({ userClub, opponentClub: oppClub, isUserHome: false });
  assert.equal(awayGame.hostKit.primary, '#111827');
  assert.notEqual(awayGame.userKit.primary, '#007A3D');
  assert.ok(colorDistance(awayGame.hostKit.primary, awayGame.visitorKit.primary) >= 105);

  // Even when both clubs share identical colors, clash resolution separates them cleanly
  const sameColorClash = resolveMatchupKits({
    userClub: { id: 1, name: 'Red A', color: '#D92626', color2: '#FFFFFF' },
    opponentClub: { id: 2, name: 'Red B', color: '#D92626', color2: '#FFFFFF' },
    isUserHome: false,
  });
  assert.ok(colorDistance(sameColorClash.hostKit.primary, sameColorClash.visitorKit.primary) >= 105);
});

test('Kit Makers catalog switches cleanly between fictional (Mod OFF) and real-world brands (Mod ON) and scales payouts', () => {
  assert.ok(KIT_MAKER_CATALOG.length >= 8);
  assert.equal(getKitMakerDisplayName('nordic_chevron', false), 'KRONVIK');
  assert.equal(getKitMakerDisplayName('nordic_chevron', true), 'hummel');
  assert.equal(getKitMakerDisplayName('handball_wing', false), 'KREISWERK');
  assert.equal(getKitMakerDisplayName('handball_wing', true), 'Kempa');

  const lowRepOffers = getKitMakerOffers(
    { club: { id: 1, name: 'Local Club', tier: 4, baseOvr: 56, color: '#2563EB', country: 'GER', fanBase: 800 }, reputation: 25 },
    false
  );
  const eliteRepOffers = getKitMakerOffers(
    { club: { id: 2, name: 'Elite Club', tier: 1, baseOvr: 88, color: '#007A3D', country: 'GER', fanBase: 9000 }, reputation: 85 },
    true
  );

  assert.ok(lowRepOffers.some((o) => !o.eligible), 'Top-tier makers should require higher reputation');
  assert.ok(eliteRepOffers.every((o) => o.eligible), '85 reputation should unlock all kit makers');
  assert.ok(eliteRepOffers[0].annualPayout > lowRepOffers[0].annualPayout * 3);

  const p2 = calculateKitMakerContractAnnualPayout(100000, 2, 1);
  const p4 = calculateKitMakerContractAnnualPayout(100000, 4, 1);
  assert.ok(p4 > p2, '4-year commitment should earn a higher annual rate than 2-year deal');
});

test('resolveActiveKitMaker and resolveActiveShirtSponsor reflect active deals', () => {
  const active = resolveActiveKitMaker(
    {
      club: { id: 101, name: 'Club', tier: 1, baseOvr: 80, color: '#007A3D' },
      kitMakerDeal: {
        makerId: 'handball_wing',
        brandName: 'Kempa',
        annualPayout: 140000,
        merchBoostPct: 14,
        contractYears: 3,
        yearsRemaining: 2,
        signedYear: 2026,
      },
    },
    true
  );
  assert.equal(active.isSigned, true);
  assert.equal(active.displayName, 'Kempa');

  const sponsor = resolveActiveShirtSponsor({
    year: 2026,
    seasonSponsorDealsYear: 2026,
    seasonSponsorDeals: {
      1: { status: 'signed', brandName: 'Nordic Energy', brandLogo: '' },
    },
  });
  assert.equal(sponsor?.brandName, 'Nordic Energy');
});

test('side_panels pattern is registered and randomizeClubKit generates valid home and away strips', () => {
  assert.ok(KIT_PATTERN_LIST.some((p) => p.id === 'side_panels'));
  const homeRand = randomizeClubKit('home', 12345);
  const awayRand = randomizeClubKit('away', 12345);

  assert.ok(KIT_PATTERN_LIST.some((p) => p.id === homeRand.pattern));
  assert.ok(KIT_PATTERN_LIST.some((p) => p.id === awayRand.pattern));
  assert.ok(['crew', 'v_neck', 'polo'].includes(homeRand.collar));
  assert.ok(['crew', 'v_neck', 'polo'].includes(awayRand.collar));
  assert.ok(homeRand.primary.startsWith('#') && awayRand.primary.startsWith('#'));
  assert.notEqual(homeRand.primary, awayRand.primary);
});

