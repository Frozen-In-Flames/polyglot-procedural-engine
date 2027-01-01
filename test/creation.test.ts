import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CreationSession, cookProject, createProject, parseProjectJson, serializeProject,
} from '../src/creation/project.js';

function seeded(): CreationSession {
  const s = new CreationSession(createProject('First Game', 42));
  const orb = s.addTemplate('orb', { color: '#59bfff', radius: 0.5 });
  const block = s.addTemplate('block', { color: '#ff6b1f' });
  s.place(orb.templateId, [1, 2, 0]);
  s.place(block.templateId, [-1, 0, 0]);
  return s;
}

test('project round-trips canonical bytes with stable ids', () => {
  const s = seeded();
  const text = serializeProject(s.project);
  const back = parseProjectJson(text);
  assert.equal(serializeProject(back), text);
  assert.equal(back.scenes[0].entities.length, 2);
  assert.notEqual(back.scenes[0].entities[0].id, back.scenes[0].entities[1].id);
});

test('every edit is an op on the canonical contract', () => {
  const s = seeded();
  const ops = s.project.contract.ops.map((o) => o.op);
  assert.deepEqual(ops, ['creation.add-template', 'creation.add-template',
    'creation.place', 'creation.place']);
  assert.equal(s.project.contract.seed, 42);
});

test('undo/redo restore scene and op log together', () => {
  const s = seeded();
  const before = s.sceneHash();
  const e = s.scene().entities[0];
  s.move(e.id, [9, 9, 0]);
  assert.notEqual(s.sceneHash(), before);
  assert.equal(s.undo(), true);
  assert.equal(s.sceneHash(), before);
  assert.equal(s.redo(), true);
  assert.deepEqual(s.scene().entities[0].position, [9, 9, 0]);
});

test('templates instantiate with copied params; scenes switch', () => {
  const s = seeded();
  const scene2 = s.addScene('Level 2');
  s.setActiveScene(scene2.sceneId);
  const orb = s.project.templates[0];
  const placed = s.place(orb.templateId, [0, 0, 0]);
  s.setParam(placed.id, 'color', '#00ff00');
  assert.equal(orb.params.color, '#59bfff');
  assert.equal(s.scene().entities[0].params.color, '#00ff00');
  assert.throws(() => s.place('template-nope', [0, 0, 0]), /unknown template/);
});

test('play-in-editor runs the live scene; profiler measures frames', () => {
  const s = seeded();
  s.play(); assert.equal(s.pie.playing, true);
  assert.equal(s.step(3), 3);
  // Live edit while playing: the edited scene is the played scene.
  const e = s.scene().entities[0];
  s.move(e.id, [5, 5, 0]);
  assert.deepEqual(s.scene().entities[0].position, [5, 5, 0]);
  s.pause(); assert.equal(s.pie.playing, false);
  s.recordFrame(10, 2); s.recordFrame(20, 2);
  const p = s.profileSummary();
  assert.equal(p.frames, 2); assert.equal(p.avgFrameMs, 15);
  assert.ok(Math.abs(p.fps - 1000 / 15) < 1e-9);
});

test('cook strips unreferenced templates and hashes the package', () => {
  const s = seeded();
  s.addTemplate('unused', {});
  const cooked = cookProject(s.project);
  assert.equal(cooked.format, 'polyglot-package/1');
  assert.equal(cooked.templates.length, 2);
  assert.match(cooked.hash, /^[0-9a-f]{16}$/);
  assert.equal(cookProject(s.project).hash, cooked.hash);
});

test('invalid projects are rejected, never coerced', () => {
  const s = seeded();
  const bad = JSON.parse(serializeProject(s.project));
  bad.scenes[0].entities[0].templateId = 'template-missing';
  assert.throws(() => parseProjectJson(JSON.stringify(bad)), /unknown template/);
  const badSeed = JSON.parse(serializeProject(s.project));
  badSeed.seed = 7;
  assert.throws(() => parseProjectJson(JSON.stringify(badSeed)), /seed differs/);
});
