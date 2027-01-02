import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  LogicRuntime, bodiesFromScene, buildNavGrid, debugOverlay,
  findPath, inspectLines, stepBodies,
} from '../src/creation/logic.js';
import {
  CreationSession, cookProject, createProject, parseProjectJson,
  serializeProject,
} from '../src/creation/project.js';

function seeded() {
  const session = new CreationSession(createProject('Logic', 7));
  const orb = session.addTemplate('orb', { color: '#59bfff', radius: 16 });
  const block = session.addTemplate('block', { color: '#ff6b1f', size: 34 });
  session.addLogic({ kind: 'quest', id: 'collect-3', title: 'Collect 3 orbs', target: 3 });
  session.addLogic({ kind: 'quest', id: 'collect-5', title: 'Collect 5 more',
    target: 5, requiresQuest: 'collect-3' });
  session.addLogic({ kind: 'trigger', id: 'on-collect', event: 'collect', once: false,
    actions: [{ type: 'add-score', amount: 10 },
      { type: 'advance-quest', questId: 'collect-3', amount: 1 },
      { type: 'advance-quest', questId: 'collect-5', amount: 1 }] });
  session.addLogic({ kind: 'state-machine', id: 'player', initial: 'idle',
    transitions: [{ from: 'idle', event: 'move', to: 'moving' },
      { from: 'moving', event: 'stop', to: 'idle' },
      { from: 'moving', event: 'collect', to: 'collecting' },
      { from: 'collecting', event: 'move', to: 'moving' }] });
  return { session, orb, block };
}

test('logic authored as contract ops survives regeneration and save/load', () => {
  const { session, orb } = seeded();
  session.generate(orb.templateId, 99, 4, { width: 600, height: 400 });
  const id = session.scene().entities[0].id;
  session.setOverride(id, 'params.color', '#ffd54f');
  session.generate(orb.templateId, 99, 4, { width: 600, height: 400 });
  assert.equal(session.project.logic.length, 4);
  assert.equal(session.resolvedEntities().find((e) => e.id === id)!.params.color, '#ffd54f');
  assert.ok(session.project.contract.ops.some((o) => o.op === 'creation.logic-add'));
  const loaded = parseProjectJson(serializeProject(session.project));
  assert.equal(loaded.logic.length, 4);
  assert.equal(cookProject(session.project).logic.length, 4);
  assert.throws(() => session.addLogic(
    { kind: 'quest', id: 'collect-3', title: 'dup', target: 1 }), /duplicate logic/);
  session.undo(); // undoes regeneration, logic intact
  assert.equal(session.project.logic.length, 4);
});

test('triggers, state machine, quest progression run deterministically', () => {
  const { session } = seeded();
  const run = () => {
    const rt = new LogicRuntime(session.project.logic);
    rt.fire('move');
    for (let i = 0; i < 3; i++) { rt.fire('collect'); rt.fire('move'); }
    return rt;
  };
  const a = run(), b = run();
  assert.deepEqual(a.snapshot(), b.snapshot());
  assert.equal(a.score, 30);
  assert.equal(a.states.player, 'moving');
  assert.equal(a.quests['collect-3'].status, 'complete');
  assert.equal(a.quests['collect-5'].status, 'active', 'progression unlocks next quest');
  assert.ok(a.log.some((l) => l.includes('quest collect-3 complete')));
  // Locked quest does not advance before its gate completes.
  const rt = new LogicRuntime(session.project.logic);
  rt.fire('collect');
  assert.equal(rt.quests['collect-5'].progress, 0);
});

test('physics bodies derive from templates and collide deterministically', () => {
  const { session, orb, block } = seeded();
  session.place(block.templateId, [200, 200, 0]);
  session.place(orb.templateId, [200, 120, 0]);
  const bodies = bodiesFromScene(session.scene().entities, session.project.templates);
  const box = bodies.find((x) => x.shape === 'box')!;
  const ball = bodies.find((x) => x.shape === 'circle')!;
  assert.equal(box.isStatic, true);
  assert.equal(ball.isStatic, false);
  ball.vy = 240;
  for (let i = 0; i < 60; i++) stepBodies(bodies, 1 / 60, { gravity: 600, bounds: { width: 800, height: 600 } });
  assert.ok(ball.y < box.y, 'ball rests/bounces above static block, never tunnels through');
  assert.ok(Math.abs(ball.x - 200) < 1, 'head-on collision stays on axis');
  const again = bodiesFromScene(session.scene().entities, session.project.templates);
  again.find((x) => x.shape === 'circle')!.vy = 240;
  for (let i = 0; i < 60; i++) stepBodies(again, 1 / 60, { gravity: 600, bounds: { width: 800, height: 600 } });
  assert.equal(again[1].y, ball.y, 'same inputs, same physics');
});

test('navigation grid blocks static bodies and A* routes around them', () => {
  const { session, block } = seeded();
  // Wall of blocks across the middle with a gap at x=700.
  for (let x = 20; x <= 620; x += 56) session.place(block.templateId, [x, 300, 0]);
  const bodies = bodiesFromScene(session.scene().entities, session.project.templates);
  const nav = buildNavGrid(bodies, { width: 800, height: 600 }, 40);
  assert.ok(nav.walkable.some((w) => !w), 'static bodies block cells');
  const path = findPath(nav, [100, 100], [100, 500]);
  assert.ok(path.length > 5, 'path exists around the wall');
  assert.ok(path.some(([x]) => x >= 620), 'path detours through the gap');
  for (const [x, y] of path) {
    const c = Math.floor(x / nav.cell), r = Math.floor(y / nav.cell);
    assert.ok(nav.walkable[r * nav.cols + c], 'every path cell walkable');
  }
  // Fully walled goal is unreachable, not a crash.
  const sealed = buildNavGrid(
    [...bodies, ...[620, 676, 732, 788].map((x, i) => ({
      ...bodies[0], entityId: `seal-${i}`, x, y: 300 }))],
    { width: 800, height: 600 }, 40);
  assert.deepEqual(findPath(sealed, [100, 100], [100, 500]), []);
});

test('debugger overlay and live inspection expose colliders/nav/state', () => {
  const { session, orb, block } = seeded();
  session.place(block.templateId, [200, 200, 0]);
  const placed = session.place(orb.templateId, [320, 200, 0]);
  const bodies = bodiesFromScene(session.scene().entities, session.project.templates);
  const nav = buildNavGrid(bodies, { width: 800, height: 600 }, 40);
  const path = findPath(nav, [80, 80], [320, 200]);
  const overlay = debugOverlay({ bodies, nav, path, showColliders: true, showNav: true });
  assert.ok(overlay.some((c) => c.type === 'box'));
  assert.ok(overlay.some((c) => c.type === 'circle'));
  assert.ok(overlay.some((c) => c.type === 'cell' && c.blocked));
  assert.ok(overlay.some((c) => c.type === 'path'));
  assert.equal(debugOverlay({ bodies, nav, path }).length, 1, 'overlays off by default, path only');
  const rt = new LogicRuntime(session.project.logic);
  rt.fire('collect');
  const lines = inspectLines({ entities: session.scene().entities,
    templates: session.project.templates, runtime: rt, tick: 12,
    playing: true, selectedId: placed.id });
  assert.ok(lines[0].includes('tick 12'));
  assert.ok(lines.some((l) => l.includes('quest collect-3 [active] 1/3')));
  assert.ok(lines.some((l) => l.includes(`selected ${placed.id}`)));
});
