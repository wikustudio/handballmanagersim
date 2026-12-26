import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FOLLOW_UP_DILEMMAS,
  createPendingFollowUp,
  isPendingFollowUpDue,
  buildFollowUpDilemma,
  ManagerialDilemma,
} from './dilemmaStorylines';

const samplePart1: ManagerialDilemma = {
  id: 'sponsor_integrity',
  titleEn: 'Regional Sponsor PR Controversy',
  titleDe: 'PR-Skandal beim Regionalsponsor',
  descriptionEn: 'Local reporters uncovered labor violations.',
  descriptionDe: 'Lokaljournalisten decken Missstände auf.',
  optA: {
    textEn: 'Terminate Deal & Back Club Values',
    textDe: 'Vertrag kündigen & Haltung zeigen',
    cost: 45000,
    ovrChange: 0,
    moraleChange: 12,
    tagEn: '-€45k',
    tagDe: '-45.000 €',
  },
  optB: {
    textEn: 'Keep Cash Until Season Review',
    textDe: 'Vertrag bis Saisonende erfüllen',
    cost: -25000,
    ovrChange: 0,
    moraleChange: -10,
    tagEn: '+€25k',
    tagDe: '+25.000 €',
  },
  followUpFor: {
    A: 'sponsor_integrity_new_bids',
    B: 'sponsor_integrity_ethics_review',
  },
};

test('all follow-up dilemma definitions have complete bilingual copy', () => {
  const keys = Object.keys(FOLLOW_UP_DILEMMAS);
  assert.ok(keys.length >= 12);
  for (const key of keys) {
    const d = FOLLOW_UP_DILEMMAS[key];
    assert.equal(d.id, key);
    assert.equal(d.isFollowUp, true);
    assert.ok(d.titleEn.length > 5 && d.titleDe.length > 5);
    assert.ok(d.optA.textEn.length > 3 && d.optB.textEn.length > 3);
    assert.ok(d.optA.tagEn.length > 3 && d.optB.tagEn.length > 3);
  }
});

test('first-half choice schedules Part 2 for second half of same season', () => {
  const pending = createPendingFollowUp(samplePart1, 'A', 2026, 'first_half');
  assert.ok(pending);
  assert.equal(pending.followUpId, 'sponsor_integrity_new_bids');
  assert.equal(pending.triggerYear, 2026);
  assert.equal(pending.triggerPhase, 'second_half');

  assert.equal(isPendingFollowUpDue(pending, 2026, 'first_half'), false);
  assert.equal(isPendingFollowUpDue(pending, 2026, 'second_half'), true);
  assert.equal(isPendingFollowUpDue(pending, 2026, 'full'), true);
  assert.equal(isPendingFollowUpDue(pending, 2027, 'first_half'), true);
});

test('second-half or full-season choice schedules Part 2 for following season', () => {
  const pending = createPendingFollowUp(samplePart1, 'B', 2026, 'second_half');
  assert.ok(pending);
  assert.equal(pending.followUpId, 'sponsor_integrity_ethics_review');
  assert.equal(pending.triggerYear, 2027);
  assert.equal(pending.triggerPhase, 'any');

  assert.equal(isPendingFollowUpDue(pending, 2026, 'second_half'), false);
  assert.equal(isPendingFollowUpDue(pending, 2027, 'first_half'), true);
});

test('buildFollowUpDilemma scales costs and preserves prior-choice narrative context', () => {
  const pending = createPendingFollowUp(samplePart1, 'B', 2026, 'first_half')!;
  const built = buildFollowUpDilemma(
    pending,
    (amt) => Math.round(amt * 0.5),
    (amt) => `€${(Math.abs(amt) / 1000).toFixed(0)}k`
  );
  assert.ok(built);
  assert.equal(built.optA.cost, 15000);
  assert.match(built.optA.tagEn, /-€15k/);
  assert.match(built.priorChoiceNoteEn || '', /Regional Sponsor PR Controversy/);
  assert.match(built.priorChoiceNoteEn || '', /Keep Cash Until Season Review/);
});
