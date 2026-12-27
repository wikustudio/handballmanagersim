import test from 'node:test';
import assert from 'node:assert/strict';
import { computeShareCardData, normalizeCardHex } from '../utils/shareCardBuilder';
import { calculateClubFinancials } from '../data/gameConstants';
import { generateMidSeasonCrisis, resolveDynamicEvent } from '../data/randomEvents';

test('normalizeCardHex handles bare hexes, 3-digit hexes, and fallbacks', () => {
  assert.equal(normalizeCardHex('009036'), '#009036');
  assert.equal(normalizeCardHex('#f0a'), '#FF00AA');
  assert.equal(normalizeCardHex('invalid', '#123456'), '#123456');
  assert.equal(normalizeCardHex(null, '#ABCDEF'), '#ABCDEF');
});

test('computeShareCardData classifies Treble, Invincible, Double, Promotion, and Collapse archetypes', () => {
  const base = {
    year: 2028,
    clubName: 'SC Magdeburg',
    clubColor: '009036',
    clubColor2: 'e30613',
    leagueName: '1. Bundesliga',
    pos: 1,
    totalTeams: 18,
    pts: 64,
    wins: 32,
    draws: 0,
    losses: 2,
    gf: 1020,
    ga: 884,
    ovr: 88,
    budgetFormatted: '€11.2M',
    coachName: 'Bennet',
    tactic: 'Fast Break',
    trophies: [],
  };

  const treble = computeShareCardData({
    ...base,
    trophies: [
      { id: 'bl', label: 'HBL 1', tier: 'gold' },
      { id: 'dfb', label: 'DHB-Pokal', tier: 'gold' },
      { id: 'cl', label: 'Champions League', tier: 'continental' },
    ],
  });
  assert.equal(treble.archetype, 'TREBLE IMMORTALS');
  assert.equal(treble.primaryHex, '#009036');
  assert.ok(treble.shareCaption.includes('SC Magdeburg'));
  assert.ok(treble.shareCaption.includes('TREBLE IMMORTALS'));

  const invincible = computeShareCardData({
    ...base,
    losses: 0,
    trophies: [{ id: 'bl', label: 'HBL 1', tier: 'gold' }],
  });
  assert.equal(invincible.archetype, 'INVINCIBLE CHAMPIONS');

  const dbl = computeShareCardData({
    ...base,
    trophies: [
      { id: 'bl', label: 'HBL 1', tier: 'gold' },
      { id: 'dfb', label: 'DHB-Pokal', tier: 'gold' },
    ],
  });
  assert.equal(dbl.archetype, 'DOMESTIC DOUBLE');

  const promo = computeShareCardData({
    ...base,
    pos: 2,
    promoted: true,
    trophies: [],
  });
  assert.equal(promo.archetype, 'PROMOTION MARCH');

  const collapse = computeShareCardData({
    ...base,
    pos: 10,
    targetPos: 1,
    wins: 14,
    losses: 18,
    pts: 30,
    trophies: [],
  });
  assert.equal(collapse.archetype, 'FALL SHORT OF MANDATE');
  assert.equal(collapse.archetypeTier, 'crimson');
});

test('treasuryReserveYield is capped realistically and repeat-champion wages escalate', () => {
  const richClub = {
    club: { id: 101, name: 'SC Magdeburg', tier: 1, baseOvr: 88, stadium: 6600, fanBase: 50000, country: 'GER' },
    budget: 25_000_000,
    euroStatus: 'CL' as const,
    history: Array.from({ length: 7 }, (_, i) => ({ year: 2020 + i, pos: 1, tier: 1, clubName: 'SC Magdeburg' })),
  };
  const finRich = calculateClubFinancials(richClub);
  assert.ok(
    (finRich.treasuryReserveYield || 0) <= 500_000,
    `Expected treasuryReserveYield capped <= €500K, got ${finRich.treasuryReserveYield}`
  );
  assert.equal(finRich.treasuryYieldCap, 500_000);
  assert.equal(finRich.dynastyWagePct, 35);

  const finOneTitle = calculateClubFinancials({
    ...richClub,
    history: [{ year: 2026, pos: 1, tier: 1, clubName: 'SC Magdeburg' }],
  });
  assert.equal(finOneTitle.dynastyWagePct, 5);
  assert.ok(
    finRich.wages > finOneTitle.wages,
    `Expected 7-title dynasty wages (${finRich.wages}) > 1-title wages (${finOneTitle.wages})`
  );
});

test('generateMidSeasonCrisis unlocks late-game dynasty era crises and resolves cleanly', () => {
  const dynastyState: any = {
    year: 2032,
    tenureYears: 7,
    budget: 12_000_000,
    reputation: 88,
    club: { id: 101, name: 'SC Magdeburg', tier: 1, baseOvr: 90, morale: 85, country: 'GER', medicalLevel: 4, fanBase: 60000 },
    history: [
      { year: 2026, pos: 1, tier: 1, clubName: 'SC Magdeburg' },
      { year: 2027, pos: 1, tier: 1, clubName: 'SC Magdeburg' },
      { year: 2028, pos: 1, tier: 1, clubName: 'SC Magdeburg' },
    ],
    worldClubs: {},
  };

  const seenTypes = new Set<string>();
  for (let i = 0; i < 120; i++) {
    const ev = generateMidSeasonCrisis(dynastyState);
    assert.ok(ev, 'Expected a mid-season crisis');
    seenTypes.add(ev.type);
    for (const choice of [0, 1]) {
      const res = resolveDynamicEvent(dynastyState, ev, choice, 1);
      assert.ok(res, `Failed resolving ${ev.type} choice ${choice}`);
      assert.ok(Number.isFinite(res.updated.budget), `Non-finite budget for ${ev.type}`);
    }
  }
  const dynastyCrises = ['tv_rights_reset', 'boardroom_regime_change', 'superclub_loyalty_demands', 'generational_crossroads'];
  const hitCount = dynastyCrises.filter((t) => seenTypes.has(t)).length;
  assert.equal(hitCount, 4, `Expected all 4 dynasty crises reachable, saw: ${[...seenTypes].join(', ')}`);
});
