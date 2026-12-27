import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { getLeagueTitlePrize, LEAGUE_TITLE_BASE_PRIZES, getCountryMult } from '../data/gameConstants';
import { resolveDynamicEvent } from '../data/randomEvents';
import { getRealDataClubs, mergeClubWithWorldState } from '../utils/modManager';

test('getLeagueTitlePrize avoids double-scaling tier prizes', () => {
  assert.equal(getLeagueTitlePrize(1, 'GER'), 350000);
  assert.equal(getLeagueTitlePrize(2, 'GER'), 120000);
  assert.equal(getLeagueTitlePrize(3, 'GER'), 45000);
  assert.equal(getLeagueTitlePrize(4, 'GER'), 15000);
  assert.equal(getLeagueTitlePrize(5, 'GER'), 5000);
  assert.equal(getLeagueTitlePrize(6, 'GER'), 2500);

  // Country multiplier should scale from base prize without compounding tier decay
  const tier4Esp = getLeagueTitlePrize(4, 'ESP');
  const expectedEsp = Math.round((LEAGUE_TITLE_BASE_PRIZES[4] * getCountryMult('ESP')) / 50) * 50;
  assert.equal(tier4Esp, expectedEsp);
  assert.ok(tier4Esp > 2000, `Expected non-tiny Tier 4 ESP title prize, got ${tier4Esp}`);
});

test('SC Magdeburg Youngsters (id 10001) resolves its local SVG logo path and asset exists', () => {
  const realClubs = getRealDataClubs();
  const scmYoungsters = realClubs.find((c) => Number(c.id) === 10001 || c.name === 'SC Magdeburg Youngsters');
  assert.ok(scmYoungsters, 'Expected SC Magdeburg Youngsters in real data clubs');
  assert.equal(scmYoungsters.logo, '/assets/logos/club_10001.svg');

  const merged = mergeClubWithWorldState(scmYoungsters, {});
  assert.equal(merged.logo, '/assets/logos/club_10001.svg');

  const logoPath = path.resolve(process.cwd(), 'public/assets/logos/club_10001.svg');
  assert.ok(fs.existsSync(logoPath), 'Expected public/assets/logos/club_10001.svg to exist');
  assert.ok(fs.statSync(logoPath).size > 1000, 'Expected club_10001.svg to be non-empty');
});

test('sponsor_pullout mid-season event resolves both choices cleanly without NaN budgets', () => {
  const baseState: any = {
    year: 2026,
    budget: 200000,
    reputation: 45,
    youthPipeline: [],
    ovrHistory: [],
    worldClubs: {
      10001: { id: 10001, name: 'SC Magdeburg Youngsters', country: 'GER', tier: 4, baseOvr: 62, fanBase: 1200, morale: 70 },
    },
    club: { id: 10001, name: 'SC Magdeburg Youngsters', country: 'GER', tier: 4, baseOvr: 62, fanBase: 1200, morale: 70, currentBudget: 200000 },
  };

  const sponsorPulloutEvent: any = {
    type: 'sponsor_pullout',
    title: { en: 'SPONSOR PULLOUT', de: 'SPONSOR-RÜCKZUG' },
    desc: { en: 'PR scandal threatens sponsor.', de: 'PR-Skandal droht.' },
    opt1: {
      title: { en: 'Suspend the player (-1 OVR)', de: 'Spieler suspendieren (-1 OVR)' },
      goodPct: 100,
      goodTxt: { en: 'Sponsor retained, but squad weakened.', de: 'Sponsor gehalten.' },
      badPct: 0,
      badTxt: { en: '', de: '' },
    },
    opt2: {
      title: { en: 'Defend the player (Risk Sponsor)', de: 'Spieler verteidigen' },
      goodPct: 30,
      goodTxt: { en: 'Sponsor backed down! (+10 Morale)', de: 'Sponsor lenkte ein!' },
      badPct: 70,
      badTxt: { en: 'Sponsor left!', de: 'Sponsor weg!' },
    },
    extraData: {
      opt1Cost: 0,
      opt1Good: { ovr: -1 },
      opt2Good: { morale: 10 },
      opt2Bad: { budget: -8750 },
    },
  };

  const res1 = resolveDynamicEvent(baseState, sponsorPulloutEvent, 0, 4);
  assert.ok(res1, 'Choice 0 must return a resolution');
  assert.equal(res1.updated.club.baseOvr, 61);
  assert.ok(Number.isFinite(res1.updated.budget));
  assert.equal(res1.updated.club.currentBudget, res1.updated.budget);

  const res2 = resolveDynamicEvent(baseState, sponsorPulloutEvent, 1, 4);
  assert.ok(res2, 'Choice 1 must return a resolution');
  assert.ok(Number.isFinite(res2.updated.budget));
  assert.equal(res2.updated.club.currentBudget, res2.updated.budget);
  assert.ok(res2.toastMsg.length > 0);
});

test('blocking modals suppress floating toasts and Arena3DViewport repaints cached court logo in place', () => {
  const modalFiles = [
    'src/components/AchievementModal.tsx',
    'src/components/ActiveEventModal.tsx',
    'src/components/SeasonFinishModal.tsx',
    'src/components/StatusChangeModal.tsx',
    'src/components/WinterBreakModal.tsx',
    'src/components/KeyMatchModal.tsx',
    'src/components/PressureMomentModal.tsx',
    'src/components/BankruptcyModal.tsx',
  ];
  for (const rel of modalFiles) {
    const src = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    assert.ok(src.includes('useSuppressToasts(true)'), `${rel} must call useSuppressToasts(true)`);
  }

  const arenaSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/Arena3DViewport.tsx'), 'utf8');
  assert.ok(
    arenaSrc.includes('applyLiveArenaSkinRef.current?.();\n      repaintCourtSurfaceInPlace();') ||
      arenaSrc.includes('repaintCourtSurfaceInPlace();'),
    'Arena3DViewport must repaint court surface when restoring cached stadium'
  );

  const dashboardSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/Dashboard.tsx'), 'utf8');
  assert.ok(!dashboardSrc.includes('generateRandomEvent('), 'Dashboard must not spawn unsolicited random events after closing season modals');
});
