import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createIntegratedWorld } from '../src/integrated/index.js';

test('integrated world activates every v3.6-v3.21 system in one state', () => {
  const world = createIntegratedWorld(2026);
  const state = world.state();
  assert.equal(state.format, 'ppe-integrated-world/1');
  assert.deepEqual(state.versions.map(v => v.version), [
    'v3.6.0', 'v3.7.0', 'v3.8.0', 'v3.9.0', 'v3.10.0', 'v3.11.0',
    'v3.12.0', 'v3.13.0', 'v3.14.0', 'v3.15.0', 'v3.16.0', 'v3.17.0',
    'v3.18.0', 'v3.19.0', 'v3.20.0', 'v3.21.0', 'v3.23.0', 'v3.24.0', 'v3.25.0', 'v3.26.0', 'v3.27.0', 'v3.28.0', 'v3.29.0', 'v3.30.0', 'v3.31.0', 'v3.32.0',
  ]);
  assert.ok(state.versions.every(v => v.activeInWorld && v.evidence.length > 20));
  assert.ok(state.entities.some(e => e.kind === 'inverse-brush'));
  assert.ok(state.entities.some(e => e.kind === 'building'));
  assert.ok(state.entities.some(e => e.kind === 'dungeon-wall'));
  assert.ok(state.entities.some(e => e.kind === 'gate'));
  assert.equal(state.npcs.length, 6);
  assert.ok(state.exports.interop);
  assert.ok(state.exports.companies);
  assert.ok(state.exports.accessibility);
});

test('gameplay step moves player and NPCs through shared climate and music', () => {
  const world = createIntegratedWorld(2026);
  const before = world.state();
  let state = before;
  for (let i = 0; i < 90; i++) state = world.step(1 / 30, [0, 1], Math.PI);
  assert.notDeepEqual(state.player.position, before.player.position);
  assert.ok(state.npcs.some((npc, i) => npc.position[0] !== before.npcs[i].position[0] || npc.position[2] !== before.npcs[i].position[2]));
  assert.ok(state.tick >= 90);
  assert.ok(state.music.bar >= 1);
  assert.notEqual(state.checksum, before.checksum);
});

test('danger changes NPC behavior and interaction updates quest economy', () => {
  const world = createIntegratedWorld(2026);
  world.setDanger(0.95);
  let state = world.step(1 / 30, [0, 0]);
  assert.ok(state.npcs.every(npc => npc.choice === 'flee'));
  world.setDanger(0.1);
  for (let i = 0; i < 240; i++) state = world.step(1 / 30, [0, 1], Math.PI);
  const result = world.interact();
  state = world.state();
  assert.ok(['quest-claimed', 'voxel-blast', 'dialogue', 'generated-dialogue', 'generated-objective-complete', 'portal-travel'].includes(result));
  assert.ok(state.events.length > 0);
});
