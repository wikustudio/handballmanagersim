import test from 'node:test';
import assert from 'node:assert/strict';
import { YouthProspect } from '../types';
import {
  calculateCounterOfferCost,
  calculateYouthMarketValue,
  computeProspectPoachProbability,
  evaluateProspectRiskProfile,
  getInitialProspectCommitment,
  processYouthAcademyOffseason,
} from './youthAcademyEngine';

const MOCK_RIVALS = [
  { name: 'THW Kiel', country: 'GER', tier: 1, baseOvr: 90 },
  { name: 'SC Magdeburg', country: 'GER', tier: 1, baseOvr: 92 },
  { name: 'Füchse Berlin', country: 'GER', tier: 1, baseOvr: 91 },
  { name: 'SG Flensburg-Handewitt', country: 'GER', tier: 1, baseOvr: 89 },
  { name: 'Barça Handbol', country: 'ESP', tier: 1, baseOvr: 94 },
  { name: 'Paris Saint-Germain', country: 'FRA', tier: 1, baseOvr: 91 },
  { name: 'VfL Potsdam', country: 'GER', tier: 2, baseOvr: 74 },
  { name: 'TUSEM Essen', country: 'GER', tier: 2, baseOvr: 73 },
];

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

test('prospects age each season and hard age-out at age 20 to a named club', () => {
  const cohort: YouthProspect[] = [
    {
      id: 'p_19',
      name: 'Lukas Weber',
      age: 19,
      boost: 2,
      timer: 0,
      type: 'top_prospect',
      position: 'CB',
      isProtected: true,
      protectionExpiresYear: 2030,
      commitment: 95,
    },
    {
      id: 'p_16',
      name: 'Finn Bauer',
      age: 16,
      boost: 1,
      timer: 2,
      type: 'local',
      position: 'LW',
      isProtected: true,
      protectionExpiresYear: 2030,
      commitment: 90,
    },
  ];

  const out = processYouthAcademyOffseason({
    pipeline: cohort,
    currentYear: 2026,
    clubName: 'HSV Hamburg',
    clubCountry: 'GER',
    playedTier: 1,
    academyLevel: 4,
    clubOvr: 82,
    relegated: false,
    promoted: false,
    wonTitle: false,
    rivalClubs: MOCK_RIVALS,
    rng: () => 0.99, // suppress random poaching so only aging is tested
  });

  assert.equal(out.agedOutCount, 1, '19yo prospect must age to 20 and age out of U19');
  assert.equal(out.updatedPipeline.length, 1);
  assert.equal(out.updatedPipeline[0].name, 'Finn Bauer');
  assert.equal(out.updatedPipeline[0].age, 17, 'Surviving 16yo must age to 17');
  assert.equal(out.updatedPipeline[0].seasonsInAcademy, 1);
  assert.equal(out.departures[0].reason, 'aged_out');
  assert.ok(out.departures[0].destinationClub.length > 0, 'Departure must name destination club');
  assert.ok(out.solidarityCompensation > 0, 'Aged-out player grants modest solidarity training fee');
});

test('mature graduates left idle become restless after 1 season and walk out after 2 seasons', () => {
  const grad: YouthProspect = {
    id: 'p_grad',
    name: 'Jonas Richter',
    age: 17,
    boost: 2,
    timer: 0,
    type: 'top_prospect',
    position: 'RB',
    isProtected: true,
    protectionExpiresYear: 2031,
    commitment: 82,
    seasonsReady: 0,
  };

  // Offseason 1: sits ready without promotion/loan/sale -> becomes restless (seasonsReady = 1)
  const s1 = processYouthAcademyOffseason({
    pipeline: [grad],
    currentYear: 2026,
    clubName: 'HSV Hamburg',
    clubCountry: 'GER',
    playedTier: 1,
    academyLevel: 4,
    clubOvr: 82,
    relegated: false,
    promoted: false,
    wonTitle: false,
    rivalClubs: MOCK_RIVALS,
    rng: () => 0.99,
  });

  assert.equal(s1.updatedPipeline.length, 1);
  assert.equal(s1.updatedPipeline[0].seasonsReady, 1);
  assert.ok(
    (s1.updatedPipeline[0].commitment ?? 100) < 70,
    'Sitting mature in U19 must sharply drop commitment'
  );

  // Offseason 2: left sitting AGAIN -> walks out impatiently!
  const s2 = processYouthAcademyOffseason({
    pipeline: s1.updatedPipeline,
    currentYear: 2027,
    clubName: 'HSV Hamburg',
    clubCountry: 'GER',
    playedTier: 1,
    academyLevel: 4,
    clubOvr: 82,
    relegated: false,
    promoted: false,
    wonTitle: false,
    rivalClubs: MOCK_RIVALS,
    rng: () => 0.99,
  });

  assert.equal(s2.walkedCount, 1, 'Graduate left idle for 2 seasons must walk to another club');
  assert.equal(s2.updatedPipeline.length, 0);
  assert.equal(s2.departures[0].reason, 'walked_impatient');
});

test('cannot hoard 10 prospects on autopilot across 4 seasons without heavy churn', () => {
  let pipeline: YouthProspect[] = Array.from({ length: 10 }, (_, idx) => ({
    id: `hoard_${idx}`,
    name: `Prospect ${idx + 1}`,
    age: 15 + (idx % 3), // ages 15, 16, 17
    boost: idx < 3 ? 3 : idx < 7 ? 2 : 1,
    timer: idx % 3 === 2 ? 1 : idx % 3 === 1 ? 2 : 3,
    type: idx < 3 ? 'generational' : idx < 7 ? 'top_prospect' : 'local',
    position: 'CB',
    isProtected: idx < 4, // even if 4 were initially shielded, shields expire after 2 seasons!
    protectionExpiresYear: idx < 4 ? 2028 : undefined,
    commitment: getInitialProspectCommitment({ type: idx < 3 ? 'generational' : 'local', boost: idx < 3 ? 3 : 1 }, 4),
    seasonsInAcademy: 0,
    seasonsReady: 0,
  }));

  const rng = makeSeededRng(4242);
  let totalDepartures = 0;

  for (let yr = 2026; yr < 2030; yr += 1) {
    const out = processYouthAcademyOffseason({
      pipeline,
      currentYear: yr,
      clubName: 'MT Melsungen',
      clubCountry: 'GER',
      playedTier: 2,
      academyLevel: 4,
      clubOvr: 76,
      relegated: false,
      promoted: false,
      wonTitle: false,
      rivalClubs: MOCK_RIVALS,
      rng,
    });
    pipeline = out.updatedPipeline;
    totalDepartures += out.departures.length;
  }

  assert.ok(
    totalDepartures >= 6,
    `10-player autopilot cohort over 4 seasons must suffer heavy attrition (>= 6 departures), got ${totalDepartures}`
  );
  assert.ok(
    pipeline.length <= 4,
    `Cannot keep 10 players across 4 seasons on autopilot (remaining: ${pipeline.length})`
  );
});

test('2-year contract shields expire cleanly and relegation elevates poaching pressure', () => {
  const shieldedStar: YouthProspect = {
    id: 'p_star',
    name: 'Elias Knorr',
    age: 16,
    boost: 3,
    timer: 2,
    type: 'generational',
    isProtected: true,
    protectionExpiresYear: 2027, // expires entering 2027
    protectionDefenseChance: 85,
    commitment: 80,
  };

  const probNormal = computeProspectPoachProbability({
    prospect: shieldedStar,
    currentYear: 2026,
    playedTier: 1,
    academyLevel: 4,
    activeCohortSize: 4,
    hasTalentScout: false,
    relegated: false,
  });

  const probRelegated = computeProspectPoachProbability({
    prospect: shieldedStar,
    currentYear: 2026,
    playedTier: 1,
    academyLevel: 4,
    activeCohortSize: 9,
    hasTalentScout: false,
    relegated: true,
  });

  assert.ok(probRelegated > probNormal, 'Relegation + overcrowding must significantly increase poaching risk');

  const out = processYouthAcademyOffseason({
    pipeline: [shieldedStar],
    currentYear: 2026,
    clubName: 'HSV Hamburg',
    clubCountry: 'GER',
    playedTier: 1,
    academyLevel: 4,
    clubOvr: 80,
    relegated: true,
    promoted: false,
    wonTitle: false,
    rivalClubs: MOCK_RIVALS,
    rng: () => 0.99,
  });

  assert.equal(out.expiredShieldNames.length, 1, 'Shield with protectionExpiresYear === 2027 must expire after 2026 season');
  assert.equal(out.updatedPipeline[0].isProtected, false);
});

test('rival poaching bids pay a premium over standard sale valuation and flag critical risk profile', () => {
  const star: YouthProspect = {
    id: 'p_bid',
    name: 'Paul Köster',
    age: 17,
    boost: 3,
    timer: 1,
    type: 'generational',
    position: 'LB',
    isProtected: false,
    commitment: 62,
  };

  const out = processYouthAcademyOffseason({
    pipeline: [star],
    currentYear: 2026,
    clubName: 'VfL Gummersbach',
    clubCountry: 'GER',
    playedTier: 1,
    academyLevel: 4,
    clubOvr: 81,
    relegated: false,
    promoted: false,
    wonTitle: false,
    rivalClubs: MOCK_RIVALS,
    // First rng call (0.99) skips poaching; second call (0.05) triggers incoming rival buyout bid
    rng: (() => {
      const seq = [0.99, 0.05, 0.2, 0.5, 0.1];
      let idx = 0;
      return () => seq[idx++ % seq.length];
    })(),
  });

  assert.equal(out.updatedPipeline.length, 1);
  const updated = out.updatedPipeline[0];
  assert.ok(updated.poachInterest, 'Expected rival club poaching bid to attach');
  const standardVal = calculateYouthMarketValue(updated, 1, 'GER');
  assert.ok(
    updated.poachInterest!.offerFee >= Math.round(standardVal * 1.15),
    `Active rival bid (${updated.poachInterest!.offerFee}) must pay a >=15% premium over standard sale (${standardVal})`
  );

  const counterCost = calculateCounterOfferCost(updated, 1, 'GER');
  assert.ok(counterCost > 0 && counterCost < updated.poachInterest!.offerFee);

  const risk = evaluateProspectRiskProfile(updated, 2027, 1, 4, 6, false);
  assert.equal(risk.hasActiveBid, true);
  assert.equal(risk.riskTier, 'critical');
  assert.equal(risk.riskLabel, 'Rival Bid Active');
});
