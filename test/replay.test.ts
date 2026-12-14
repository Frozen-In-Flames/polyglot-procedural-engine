import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ReplayRecorder, verifyReplayChain, serializeReplay, parseReplay, seekReplay, compareGhost } from '../src/replay/index.js';
import { createIntegratedWorld } from '../src/integrated/index.js';

test('replay recorder chains checksums and detects tampering', () => {
  const recorder = new ReplayRecorder(2026);
  recorder.recordAction(0, { type: 'set-danger', value: 0.5 });
  for (let tick = 1; tick <= 30; tick++) {
    recorder.recordFrame({ tick, dt: 1 / 30, move: [0, 1], heading: Math.PI, position: [0, 0, 34 - tick * 0.4], playerHeading: Math.PI, gold: 0, level: 1 });
  }
  const replay = recorder.replay();
  assert.equal(replay.frames.length, 30);
  assert.equal(verifyReplayChain(replay).valid, true);
  assert.equal(parseReplay(serializeReplay(replay)).finalChecksum, replay.finalChecksum);
  const tampered = serializeReplay(replay).replace('"gold":0', '"gold":99');
  assert.throws(() => parseReplay(tampered), /invalid replay/);
});

test('replay seek and ghost comparison use recorded transforms', () => {
  const recorder = new ReplayRecorder(7);
  for (let tick = 1; tick <= 10; tick++) {
    recorder.recordFrame({ tick, dt: 0.1, move: [1, 0], heading: 0, position: [tick, 0, 34], playerHeading: tick * 0.1, gold: tick, level: 1 });
  }
  const replay = recorder.replay();
  const seek = seekReplay(replay, 6);
  assert.deepEqual(seek.ghostPosition, [6, 0, 34]);
  const comparison = compareGhost({ tick: 10, position: [10, 0, 34], heading: 1 }, seek);
  assert.equal(comparison.distance, 4);
  assert.equal(comparison.sameTick, false);
});

test('integrated replay re-simulates inputs actions and ghost seek', () => {
  const world = createIntegratedWorld(2026);
  world.setDanger(0.4);
  let state = world.state();
  for (let i = 0; i < 75; i++) state = world.step(1 / 30, [0, 1], Math.PI);
  world.toggleDrive();
  for (let i = 0; i < 45; i++) state = world.step(1 / 30, [0.2, 1], Math.PI * 0.9);
  world.interact();
  state = world.state();
  assert.equal(state.replay.frames, 120);
  assert.equal(state.replay.events, 3);
  assert.ok(state.entities.some(e => e.id === 'replay-ghost'));
  const seek = world.seekReplay(40);
  assert.equal(seek.spectatorTick, 40);
  const verification = world.verifyReplay();
  assert.equal(verification.valid, true, JSON.stringify(verification));
  assert.equal(verification.frames, 120);
  assert.ok(state.versions.some(v => v.version === 'v3.32.0'));
});
