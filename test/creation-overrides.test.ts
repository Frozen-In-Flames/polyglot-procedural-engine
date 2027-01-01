import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CreationSession, createProject, parseProjectJson, serializeProject,
} from '../src/creation/project.js';
import {
  applyOverrides, generateLayer, scatterPositions, snap, snapPosition,
} from '../src/creation/overrides.js';

function seeded(): { s: CreationSession; orbId: string } {
  const s = new CreationSession(createProject('Override Game', 7));
  const orb = s.addTemplate('orb', { color: '#59bfff', radius: 16 });
  return { s, orbId: orb.templateId };
}

test('manual overrides survive regeneration from the same seed', () => {
  const { s, orbId } = seeded();
  const generated = s.generate(orbId, 99, 6, { width: 800, height: 500 });
  const target = generated[2];
  const basePosition = [...target.position];
  s.setOverride(target.id, 'position', [111, 222, 0]);
  s.setOverride(target.id, 'params.color', '#ff00aa');
  s.setOverride(target.id, 'scale', 2.5);
  // Regenerate: base rebuilds identically, hand polish re-applies.
  const again = s.generate(orbId, 99, 6, { width: 800, height: 500 });
  const resolved = again.find((e) => e.id === target.id)!;
  assert.deepEqual(resolved.position, [111, 222, 0]);
  assert.notDeepEqual(resolved.position, basePosition);
  assert.equal(resolved.params.color, '#ff00aa');
  assert.equal(resolved.params.scale, 2.5);
  assert.deepEqual([...resolved.overridden].sort(),
    ['params.color', 'position', 'scale']);
  // Untouched generated entities keep generated values.
  assert.equal(again[0].overridden.length, 0);
});

test('overrides are contract ops and round-trip in the project file', () => {
  const { s, orbId } = seeded();
  const [first] = s.generate(orbId, 5, 3, { width: 400, height: 300 });
  s.setOverride(first.id, 'hidden', true);
  const ops = s.project.contract.ops.map((o) => o.op);
  assert.ok(ops.includes('creation.generate'));
  assert.ok(ops.includes('creation.override'));
  const back = parseProjectJson(serializeProject(s.project));
  assert.equal(back.overrides.length, 1);
  assert.equal(back.overrides[0].source, 'manual');
  assert.equal(serializeProject(back), serializeProject(s.project));
});

test('undo/redo cover override and regeneration together', () => {
  const { s, orbId } = seeded();
  const [first] = s.generate(orbId, 5, 3, { width: 400, height: 300 });
  const before = s.sceneHash();
  s.setOverride(first.id, 'params.color', '#000000');
  assert.notEqual(s.sceneHash(), before);
  assert.equal(s.undo(), true);
  assert.equal(s.sceneHash(), before);
  assert.equal(s.redo(), true);
  assert.equal(s.resolvedEntities().find((e) => e.id === first.id)!.params.color, '#000000');
});

test('snap, duplicate, and scatter are deterministic placement ops', () => {
  assert.equal(snap(47, 20), 40);
  assert.equal(snap(51, 20), 60);
  assert.deepEqual(snapPosition([47, 51, 3], 20), [40, 60, 3]);
  assert.deepEqual(scatterPositions(3, 5, { width: 500, height: 400 }, 60),
    scatterPositions(3, 5, { width: 500, height: 400 }, 60));
  const { s, orbId } = seeded();
  const placed = s.scatter(orbId, 3, 5, { width: 500, height: 400 }, 60);
  assert.equal(placed.length, 5);
  const copy = s.duplicate(placed[0].id, [43, 37, 0], 20);
  assert.equal(copy.position[0] % 20, 0);
  assert.equal(copy.position[1] % 20, 0);
  assert.notEqual(copy.id, placed[0].id);
  const moved = s.moveSnapped(copy.id, [123, 87, 0], 25);
  assert.deepEqual(moved.position, [125, 75, 0]);
});

test('applyOverrides is pure over the generated base', () => {
  const base = generateLayer('template-1', 11, 4, { width: 300, height: 200 },
    { color: '#ffffff' });
  const snapshot = structuredClone(base);
  const resolved = applyOverrides(base, [
    { entityId: base[1].id, field: 'rotation', value: 45, source: 'manual' },
  ]);
  assert.deepEqual(base, snapshot);
  assert.equal(resolved[1].params.rotation, 45);
  assert.deepEqual(generateLayer('template-1', 11, 4, { width: 300, height: 200 }),
    generateLayer('template-1', 11, 4, { width: 300, height: 200 }));
});
