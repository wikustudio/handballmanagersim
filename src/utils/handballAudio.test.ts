import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isArenaAudioEnabled,
  setArenaAudioEnabled,
  toggleArenaAudio,
  subscribeArenaAudio,
  playGoalHorn,
  playRefereeWhistle,
  playTimeoutBuzzer,
  playCrowdClap,
  playTrophyFanfare,
} from './handballAudio';

test('handballAudio toggles cleanly, notifies subscribers, and safely no-ops in headless Node', () => {
  setArenaAudioEnabled(true);
  assert.equal(isArenaAudioEnabled(), true);

  const seen: boolean[] = [];
  const unsub = subscribeArenaAudio((val) => seen.push(val));

  const next = toggleArenaAudio();
  assert.equal(next, false);
  assert.equal(isArenaAudioEnabled(), false);

  const next2 = toggleArenaAudio();
  assert.equal(next2, true);
  assert.deepEqual(seen, [false, true]);
  unsub();

  // Calling all procedural cues in Node (no AudioContext) must never throw
  assert.doesNotThrow(() => {
    playGoalHorn();
    playRefereeWhistle();
    playTimeoutBuzzer(true);
    playCrowdClap();
    playTrophyFanfare();
  });
});
