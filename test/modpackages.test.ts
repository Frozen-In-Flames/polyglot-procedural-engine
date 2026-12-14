import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE_MODS, validateModManifest, resolveModLoadOrder, applyMods, type ModManifest } from '../src/modpackages/index.js';
import { createIntegratedWorld } from '../src/integrated/index.js';

const baseEntity = { id: 'gate', kind: 'gate', position: [0, 6, -24] as [number, number, number], scale: [7, 7, 7] as [number, number, number], color: { r: 249, g: 115, b: 22 }, solid: false };

test('mod manifests validate permissions and reject script code', () => {
  assert.equal(validateModManifest(SAMPLE_MODS[0]).valid, true);
  const noPermission: ModManifest = { ...SAMPLE_MODS[1], permissions: ['emit-event'] };
  const result = validateModManifest(noPermission);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(e => e.includes('lacks permission')));
  const scripted = { ...SAMPLE_MODS[1], script: 'globalThis.pwned = true' } as unknown as ModManifest;
  assert.ok(validateModManifest(scripted).errors.some(e => e.includes('script fields')));
});

test('dependency resolution produces deterministic load order and rejects cycles', () => {
  const resolution = resolveModLoadOrder(SAMPLE_MODS);
  assert.equal(resolution.valid, true);
  assert.deepEqual(resolution.order, ['frozen-beacons', 'district-banners']);
  const cyclic: ModManifest[] = [
    { ...SAMPLE_MODS[1], id: 'mod-a', dependencies: [{ id: 'mod-b', version: '>=1.0.0' }], actions: [] },
    { ...SAMPLE_MODS[1], id: 'mod-b', dependencies: [{ id: 'mod-a', version: '>=1.0.0' }], actions: [] },
  ];
  const bad = resolveModLoadOrder(cyclic);
  assert.equal(bad.valid, false);
  assert.ok(bad.errors[0].includes('cycle'));
  const missing = resolveModLoadOrder([{ ...SAMPLE_MODS[0], dependencies: [{ id: 'not-installed', version: '>=1.0.0' }] }]);
  assert.equal(missing.valid, false);
});

test('sandboxed apply spawns and recolors only declared entities', () => {
  const result = applyMods([baseEntity], resolveModLoadOrder(SAMPLE_MODS));
  assert.deepEqual(result.applied, ['frozen-beacons', 'district-banners']);
  assert.deepEqual(result.spawned, ['mod-beacon-spawn', 'mod-banner-west', 'mod-banner-east']);
  assert.deepEqual(result.recolored, ['gate']);
  assert.equal(result.entities.find(e => e.id === 'gate')?.color.b, 248);
  assert.equal(result.rejected.length, 0);
});

test('integrated world loads sample mods into playable 3D entities', () => {
  const world = createIntegratedWorld(2026);
  const state = world.state();
  assert.equal(state.mods.valid, true);
  assert.deepEqual(state.mods.order, ['frozen-beacons', 'district-banners']);
  for (const id of state.mods.spawned) assert.ok(state.entities.some(e => e.id === id), id);
  assert.ok(state.versions.some(v => v.version === 'v3.31.0'));
  assert.equal(state.metrics.modsApplied, 2);
});
