import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMilestonePressNarratives } from './milestonePress';

test('arena inauguration triggers in opening year and gives year-two callback next season', () => {
  const year1 = buildMilestonePressNarratives({
    clubName: 'SG Flensburg-Handewitt',
    arenaName: 'Campushalle',
    stadiumCap: 7500,
    currentYear: 2028,
    history: [{ year: 2027, clubName: 'SG Flensburg-Handewitt', tier: 1, pos: 3, stadium: 6300 } as any],
  });
  assert.ok(year1.some((n) => n.category === 'arena_era' && n.tag === 'NEW ARENA ERA'));

  const year2 = buildMilestonePressNarratives({
    clubName: 'SG Flensburg-Handewitt',
    arenaName: 'Campushalle',
    stadiumCap: 7500,
    currentYear: 2029,
    history: [
      { year: 2027, clubName: 'SG Flensburg-Handewitt', tier: 1, pos: 3, stadium: 6300 } as any,
      { year: 2028, clubName: 'SG Flensburg-Handewitt', tier: 1, pos: 2, stadium: 7500 } as any,
    ],
  });
  assert.ok(year2.some((n) => n.category === 'arena_era' && n.tag === 'ARENA CALLBACK'));
});

test('consecutive struggles surface prolonged slump press narrative', () => {
  const notes = buildMilestonePressNarratives({
    clubName: 'HC Erlangen',
    currentYear: 2029,
    tier: 1,
    history: [
      { year: 2027, clubName: 'HC Erlangen', tier: 1, pos: 14 } as any,
      { year: 2028, clubName: 'HC Erlangen', tier: 1, pos: 13 } as any,
    ],
  });
  assert.ok(notes.some((n) => n.category === 'slump_watch' && n.tone === 'neg'));
});

test('dynasty, promotion, and European debut narratives are ranked and capped cleanly at 3', () => {
  const notes = buildMilestonePressNarratives({
    clubName: 'SC Magdeburg',
    currentYear: 2029,
    consecutiveTitles: 3,
    latestPromoted: true,
    latestInEurope: true,
    stadiumCap: 8200,
    history: [{ year: 2028, clubName: 'SC Magdeburg', tier: 1, pos: 1, stadium: 6600, promoted: true } as any],
  });
  assert.equal(notes.length, 3);
  assert.equal(notes[0].category, 'arena_era');
  assert.equal(notes[1].category, 'dynasty');
});

test('multi-season feud surfaces in press desk once rival clashes repeat', () => {
  const notes = buildMilestonePressNarratives({
    clubName: 'THW Kiel',
    rivalClubName: 'SG Flensburg-Handewitt',
    currentYear: 2030,
    history: [
      {
        year: 2027,
        clubName: 'THW Kiel',
        tier: 1,
        pos: 1,
        universeMovements: [{ type: 'intl_cup', cupTitle: 'Final vs SG Flensburg-Handewitt' }],
      } as any,
      {
        year: 2028,
        clubName: 'THW Kiel',
        tier: 1,
        pos: 2,
        universeMovements: [{ type: 'intl_cup', cupTitle: 'Final vs SG Flensburg-Handewitt' }],
      } as any,
    ],
  });
  assert.ok(notes.some((n) => n.category === 'feud_watch'));
});
