import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSnapshot, encodeDelta, applyDelta, resolveConflict, verifyChain, serializeSave, parseSave } from '../src/savesync/index.js';
import { createIntegratedWorld } from '../src/integrated/index.js';

test('save delta encoding applies and checksum chain verifies', () => {
  const base = createSnapshot('world', 'player', 0, { player: { gold: 0, level: 1 }, quest: 'a' });
  const next = createSnapshot('world', 'player', 10, { player: { gold: 75, level: 2 }, quest: 'a' }, base.clock);
  const delta = encodeDelta(base, next);
  assert.deepEqual(Object.keys(delta.changes).sort(), ['player.gold', 'player.level']);
  const applied = applyDelta(base, delta);
  assert.equal(applied.checksum, next.checksum);
  assert.equal(verifyChain(base, [delta]).valid, true);
  assert.equal(parseSave(serializeSave(next)).checksum, next.checksum);
  assert.throws(() => parseSave(serializeSave(next).replace('75', '76')), /checksum/);
});

test('conflict resolution uses vector clock and merges clocks', () => {
  const local = createSnapshot('world', 'alice', 5, { gold: 10, zone: 'park' }, { alice: 2 });
  const remote = createSnapshot('world', 'bob', 6, { gold: 20, item: 'key' }, { bob: 5 });
  const resolved = resolveConflict(local, remote);
  assert.equal(resolved.winner.writerId, 'bob');
  assert.deepEqual(resolved.conflicts, ['gold']);
  assert.equal(resolved.merged.data.gold, 20);
  assert.equal(resolved.merged.data.zone, 'park');
  assert.equal(resolved.merged.clock.alice, 3);
  assert.equal(resolved.merged.clock.bob, 6);
});

test('integrated save export import round trips player state', () => {
  const world = createIntegratedWorld(2026);
  for (let i = 0; i < 90; i++) world.step(1 / 30, [0, 1], Math.PI);
  const before = world.state();
  const text = world.exportSave();
  const restored = createIntegratedWorld(2026);
  assert.equal(restored.importSave(text), 'save-imported');
  const after = restored.state();
  assert.ok(Math.hypot(after.player.position[0] - before.player.position[0], after.player.position[2] - before.player.position[2]) < 0.001);
  assert.ok(after.versions.some(v => v.version === 'v3.30.0'));
  assert.ok(after.saveSync.deltaBytes > 0);
});
