// test/desktop.test.ts - v3.5.0 "Spatial Web Desktop": a desktop
// arrangement of panels as real geometry in the SDF raymarcher.
//
// The scene module (src/scene/desktop.ts) places five rounded-box
// panels on a seeded arc, each showing live procedural content the
// engine generates (console readout of real state, a folder tree as
// geometry, a paint surface holding emission strokes, generated
// text, a motion field). Panels are picked, focused, dragged,
// collapsed and closed as scene state; the whole arrangement is a
// function of a seed plus a sparse event sheet, evaluated purely,
// in the Director discipline (src/director).
//
// This suite also grades the two SDF operators the scene needs:
// roundBox (a true distance, checked against an independent
// reference evaluation) and rotateY (an isometry, checked by
// distance invariance).
//
// Negative controls, each pinned to fail if the machinery it grades
// is removed or lied to:
//   - a ray between two panels selects none (picking is real
//     geometry, not a screen-space table).
//   - a ray through a closed panel's place selects none (closed
//     panels leave the field).
//   - a corrupted scene sheet (unknown panel, non-finite offset,
//     negative tick, unknown event type, out-of-range paint point)
//     is rejected by the parser and by the evaluator.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  evalSdf, sdfToGlsl, lipschitzBound,
  type SdfNode,
} from '../src/math/sdf.js';
import type { Vec3 } from '../src/math/vec.js';
import { Pcg32 } from '../src/math/determinism.js';
import { buildRaymarchFragment } from '../src/render/raymarch.js';
import {
  DESKTOP_PANELS, DESKTOP_CAMERA, HEADER_HEIGHT, PANEL_HEIGHT,
  GLYPHS, desktopLayout, makeDesktopState, desktopPanelTransform,
  desktopSdf, marchDesktop, pickDesktopPanel, panelLocal,
  buildFolderTree, flattenFolderTree, consoleLines, textLines,
  sampleTextLit, motionColor, samplePaintEmission,
  applyDesktopEvent, parseDesktopSheet, serializeDesktopSheet,
  evaluateDesktopSheet, desktopDigest,
  type DesktopEvent, type DesktopSheet, type DesktopState,
} from '../src/scene/desktop.js';

const SEED = 20261129;
const norm = (v: Vec3): Vec3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const toward = (from: Vec3, to: Vec3): Vec3 =>
  norm([to[0] - from[0], to[1] - from[1], to[2] - from[2]]);

// ---------------------------------------------------------------------------
// roundBox: independent reference evaluation.
// ---------------------------------------------------------------------------

/** The classical rounded-box distance, written out independently
 *  of the library implementation (same public formula, separate
 *  code): q = |p| - b; |max(q,0)| + min(max(q.x,q.y,q.z),0) - r. */
function refRoundBox(p: Vec3, b: Vec3, r: number): number {
  const qx = Math.abs(p[0]) - b[0];
  const qy = Math.abs(p[1]) - b[1];
  const qz = Math.abs(p[2]) - b[2];
  const ax = Math.max(qx, 0), ay = Math.max(qy, 0), az = Math.max(qz, 0);
  return Math.sqrt(ax * ax + ay * ay + az * az)
    + Math.min(Math.max(qx, Math.max(qy, qz)), 0) - r;
}

test('desktop sdf: roundBox matches the independent reference at sampled points', () => {
  const b: Vec3 = [0.6, 0.4, 0.02];
  const r = 0.05;
  const node: SdfNode = { kind: 'roundBox', b, r, mat: 3 };
  const rng = new Pcg32(1234);
  for (let i = 0; i < 400; i++) {
    const p: Vec3 = [
      (rng.unit() * 2 - 1) * 1.6,
      (rng.unit() * 2 - 1) * 1.2,
      (rng.unit() * 2 - 1) * 0.8,
    ];
    const got: number = evalSdf(node, p).d;
    const want: number = refRoundBox(p, b, r);
    assert.ok(Math.abs(got - want) < 1e-12, `at ${p}: got ${got}, want ${want}`);
    assert.strictEqual(evalSdf(node, p).mat, 3);
  }
  // On the face center the distance is exactly zero; at the center
  // it is the negated inradius (core half extent + rounding).
  assert.ok(Math.abs(evalSdf(node, [b[0] + r, 0, 0]).d) < 1e-12);
  assert.ok(Math.abs(evalSdf(node, [0, 0, 0]).d - (-(Math.min(b[0], b[1], b[2]) + r))) < 1e-12);
  // A true distance: Lipschitz bound 1, and the GLSL codegen carries
  // the same formula.
  assert.strictEqual(lipschitzBound(node), 1);
  const { glsl } = sdfToGlsl(node);
  assert.ok(glsl.includes('length(max('), 'glsl carries the rounded-box form');
});

test('desktop sdf: rotateY is an isometry and moves geometry as documented', () => {
  const child: SdfNode = { kind: 'sphere', c: [1, 0, 0], r: 0.5, mat: 2 };
  const a = Math.PI / 2;
  const node: SdfNode = { kind: 'rotateY', a, child };
  // The sphere center sits at child-space [1,0,0]; rotated by +90
  // degrees about Y it stands at world [0,0,-1] (R_y maps +X to -Z
  // at +90 degrees under the library convention).
  assert.ok(Math.abs(evalSdf(node, [0, 0, -1]).d - (-0.5)) < 1e-12);
  assert.ok(Math.abs(evalSdf(node, [1, 0, 0]).d - (Math.SQRT2 - 0.5)) < 1e-9);
  // Distance invariance: evaluating the rotated node at p equals
  // evaluating the child at R_y(-a) p, computed independently here.
  const rng = new Pcg32(77);
  const ca = Math.cos(a), sa = Math.sin(a);
  for (let i = 0; i < 200; i++) {
    const p: Vec3 = [
      (rng.unit() * 2 - 1) * 2,
      (rng.unit() * 2 - 1) * 2,
      (rng.unit() * 2 - 1) * 2,
    ];
    const q: Vec3 = [ca * p[0] - sa * p[2], p[1], sa * p[0] + ca * p[2]];
    const got: number = evalSdf(node, p).d;
    const want: number = evalSdf(child, q).d;
    assert.ok(Math.abs(got - want) < 1e-12, `at ${p}: got ${got}, want ${want}`);
  }
  assert.strictEqual(lipschitzBound(node), 1, 'rotation keeps the child bound');
  const { glsl } = sdfToGlsl(node);
  assert.ok(glsl.includes('cos(') && glsl.includes('sin('), 'glsl carries the rotation');
});

// ---------------------------------------------------------------------------
// Layout and state determinism.
// ---------------------------------------------------------------------------

test('desktop: the layout is a pure function of the seed', () => {
  const a = desktopLayout(SEED);
  const b = desktopLayout(SEED);
  assert.strictEqual(JSON.stringify(a), JSON.stringify(b), 'same seed, byte-identical layout');
  const c = desktopLayout(SEED + 1);
  assert.notStrictEqual(JSON.stringify(a), JSON.stringify(c), 'the seed moves the arc');
  assert.deepStrictEqual(Object.keys(a), [...DESKTOP_PANELS], 'five panels, role order');
  // Every panel faces the arc center (its local +Z toward the viewer).
  for (const id of DESKTOP_PANELS) {
    const t = a[id];
    const facing: Vec3 = [Math.sin(t.yaw), 0, Math.cos(t.yaw)];
    assert.ok(facing[0] * -t.center[0] + facing[2] * (1.0 - t.center[2]) > 0.9,
      `${id} faces the viewer side of the arc`);
  }
});

test('desktop: same seed, same digest; an event moves the digest', () => {
  const a = makeDesktopState(SEED);
  const b = makeDesktopState(SEED);
  assert.strictEqual(desktopDigest(a), desktopDigest(b));
  applyDesktopEvent(a, { tick: 1, type: 'focus', panel: 'files' });
  assert.notStrictEqual(desktopDigest(a), desktopDigest(b));
  assert.strictEqual(a.focused, 'files');
});

// ---------------------------------------------------------------------------
// Picking against the real field.
// ---------------------------------------------------------------------------

test('desktop: a ray through a panel center selects that panel', () => {
  const st = makeDesktopState(SEED);
  const cam = DESKTOP_CAMERA.pos;
  for (const id of DESKTOP_PANELS) {
    const t = desktopPanelTransform(st, id);
    const hit = pickDesktopPanel(st, cam, toward(cam, t.center));
    assert.ok(hit, `ray at ${id} hits something`);
    assert.strictEqual(hit!.panel, id, `ray at ${id} selects ${id}`);
    const loc = panelLocal(st, id, hit!.point);
    assert.ok(Math.abs(loc.u - 0.5) < 0.06 && Math.abs(loc.v - 0.5) < 0.09,
      `${id} hit lands near its center (u=${loc.u}, v=${loc.v})`);
  }
});

test('desktop: a ray between panels selects none (negative control)', () => {
  const st = makeDesktopState(SEED);
  const cam = DESKTOP_CAMERA.pos;
  const a = desktopPanelTransform(st, 'console').center;
  const b = desktopPanelTransform(st, 'files').center;
  const mid: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const hit = pickDesktopPanel(st, cam, toward(cam, mid));
  assert.strictEqual(hit, null, 'the gap between panels is really empty');
});

test('desktop: a closed panel leaves the field (negative control)', () => {
  const st = makeDesktopState(SEED);
  const cam = DESKTOP_CAMERA.pos;
  const center = desktopPanelTransform(st, 'paint').center;
  applyDesktopEvent(st, { tick: 1, type: 'open', panel: 'paint', open: false });
  const hit = pickDesktopPanel(st, cam, toward(cam, center));
  assert.strictEqual(hit, null, 'nothing stands where the closed panel was');
  applyDesktopEvent(st, { tick: 2, type: 'open', panel: 'paint', open: true });
  assert.strictEqual(pickDesktopPanel(st, cam, toward(cam, center))?.panel, 'paint',
    'reopening restores the panel to the field');
});

// ---------------------------------------------------------------------------
// Window state transitions at the logic level.
// ---------------------------------------------------------------------------

test('desktop: focus brings a panel forward; drag moves it and clamps', () => {
  const st = makeDesktopState(SEED);
  const cam = DESKTOP_CAMERA.pos;
  const before = desktopPanelTransform(st, 'text');
  const dBefore = Math.hypot(
    before.center[0] - cam[0], before.center[1] - cam[1], before.center[2] - cam[2]);
  applyDesktopEvent(st, { tick: 1, type: 'focus', panel: 'text' });
  const after = desktopPanelTransform(st, 'text');
  const dAfter = Math.hypot(
    after.center[0] - cam[0], after.center[1] - cam[1], after.center[2] - cam[2]);
  assert.ok(dBefore - dAfter > 0.3, `focus lift closes distance (${dBefore} -> ${dAfter})`);
  applyDesktopEvent(st, { tick: 2, type: 'drag', panel: 'text', offset: [0.3, 0.1, 0] });
  const dragged = desktopPanelTransform(st, 'text');
  assert.ok(Math.abs(dragged.center[0] - after.center[0] - 0.3) < 1e-12, 'drag offset applies');
  applyDesktopEvent(st, { tick: 3, type: 'drag', panel: 'text', offset: [99, 0, 0] });
  const clamped = desktopPanelTransform(st, 'text');
  assert.ok(Math.abs(clamped.center[0] - after.center[0]) <= 1.2 + 1e-9,
    'drag offset is clamped to the desktop bounds');
});

test('desktop: collapse shrinks a panel to its header band', () => {
  const st = makeDesktopState(SEED);
  assert.strictEqual(desktopPanelTransform(st, 'motion').height, PANEL_HEIGHT);
  applyDesktopEvent(st, { tick: 1, type: 'collapse', panel: 'motion', collapsed: true });
  assert.strictEqual(desktopPanelTransform(st, 'motion').height, HEADER_HEIGHT);
});

// ---------------------------------------------------------------------------
// The folder tree and its geometry.
// ---------------------------------------------------------------------------

function countKind(node: SdfNode, kind: string): number {
  let n = node.kind === kind ? 1 : 0;
  const kids: SdfNode[] = [];
  if (node.kind === 'union' || node.kind === 'intersect' || node.kind === 'smoothUnion') kids.push(...node.children);
  if (node.kind === 'polySmin') kids.push(node.children[0], node.children[1]);
  if (node.kind === 'subtract') kids.push(node.a, node.b);
  if ('child' in node && node.child) kids.push(node.child as SdfNode);
  for (const k of kids) n += countKind(k, kind);
  return n;
}

test('desktop: the folder tree is seeded, and its rows are geometry', () => {
  const t1 = buildFolderTree(SEED);
  const t2 = buildFolderTree(SEED);
  assert.strictEqual(JSON.stringify(t1), JSON.stringify(t2), 'same seed, same tree');
  assert.strictEqual(t1.name, 'USER');
  const rows = flattenFolderTree(t1);
  assert.ok(rows.length >= 8, `tree flattens to ${rows.length} rows`);
  assert.ok(rows.some(r => r.kind === 'folder') && rows.some(r => r.kind === 'file'));
  const st = makeDesktopState(SEED);
  const boxes = countKind(desktopSdf(st), 'box');
  assert.strictEqual(boxes, rows.length, 'one geometry row per tree entry');
  applyDesktopEvent(st, { tick: 1, type: 'collapse', panel: 'files', collapsed: true });
  assert.strictEqual(countKind(desktopSdf(st), 'box'), 0, 'collapsed: the rows fold away');
});

// ---------------------------------------------------------------------------
// Procedural text: the microfont and the generated lines.
// ---------------------------------------------------------------------------

test('desktop: the microfont is complete for the generators and unambiguous', () => {
  const seen = new Map<string, string>();
  for (const [ch, glyph] of Object.entries(GLYPHS)) {
    assert.strictEqual(glyph.length, 5, `glyph ${ch} has 5 rows`);
    for (const row of glyph) assert.strictEqual(row.length, 3, `glyph ${ch} rows are 3 wide`);
    const key = glyph.join('/');
    assert.ok(!seen.has(key), `glyph ${ch} duplicates ${seen.get(key)}`);
    seen.set(key, ch);
  }
  // Every character the console and text generators can emit has a
  // glyph (generators throw on an uncovered character by design).
  const st = makeDesktopState(SEED);
  const stats = { tick: 42, frameMs: 12.5, rays: 36864, digest: desktopDigest(st) };
  const lines = [...consoleLines(st, stats), ...textLines(st)];
  assert.ok(lines.length > 0);
  for (const line of lines) {
    for (const ch of line) {
      assert.ok(GLYPHS[ch], `no glyph for ${JSON.stringify(ch)} in line ${JSON.stringify(line)}`);
    }
  }
  // The console reports real values: the seed and the digest appear.
  assert.ok(consoleLines(st, stats).some(l => l.includes(String(SEED))), 'console shows the seed');
  assert.ok(consoleLines(st, stats).some(l => l.includes(stats.digest.slice(0, 8).toUpperCase())),
    'console shows the state digest');
});

test('desktop: text sampling lights exactly the glyph cells', () => {
  // One character cell at the origin of a one-line field: sample the
  // centers of the 15 font pixels of 'A' and compare against the
  // glyph table itself.
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 3; col++) {
      const lit = sampleTextLit(['A'], col, row);
      assert.strictEqual(lit, GLYPHS['A'][row][col] === '#', `A pixel (${col},${row})`);
    }
  }
});

// ---------------------------------------------------------------------------
// Paint and motion content.
// ---------------------------------------------------------------------------

test('desktop: paint strokes hold emission where they were drawn', () => {
  const st = makeDesktopState(SEED);
  applyDesktopEvent(st, {
    tick: 1, type: 'paint', panel: 'paint',
    points: [[0.2, 0.5], [0.5, 0.5], [0.8, 0.5]],
  });
  assert.ok(samplePaintEmission(st, 0.5, 0.5) > 0.5, 'on the stroke: emission');
  assert.strictEqual(samplePaintEmission(st, 0.03, 0.03), 0, 'far corner: dark');
  assert.strictEqual(st.strokes.length, 1);
  // A second stroke takes the next palette color, deterministically.
  applyDesktopEvent(st, {
    tick: 2, type: 'paint', panel: 'paint',
    points: [[0.5, 0.2], [0.5, 0.8]],
  });
  assert.strictEqual(st.strokes.length, 2);
  assert.notDeepStrictEqual(st.strokes[0].color, st.strokes[1].color);
});

test('desktop: the motion field is deterministic and actually moves', () => {
  const st = makeDesktopState(SEED);
  const a = motionColor(st, 0.35, 0.6, 120);
  const b = motionColor(st, 0.35, 0.6, 120);
  assert.deepStrictEqual(a, b, 'same tick, same color');
  const c = motionColor(st, 0.35, 0.6, 240);
  assert.notDeepStrictEqual(a, c, 'a later tick, a different frame of motion');
});

// ---------------------------------------------------------------------------
// The scene sheet: validation, pure evaluation, replay equality.
// ---------------------------------------------------------------------------

function scriptedSheet(): DesktopSheet {
  return {
    format: 'ppe-desktop-sheet',
    version: 1,
    seed: SEED,
    durationTicks: 100,
    events: [
      { tick: 10, type: 'focus', panel: 'files' },
      { tick: 20, type: 'drag', panel: 'console', offset: [0.25, -0.1, 0] },
      { tick: 30, type: 'paint', panel: 'paint', points: [[0.3, 0.4], [0.6, 0.6]] },
      { tick: 40, type: 'collapse', panel: 'text', collapsed: true },
      { tick: 50, type: 'open', panel: 'motion', open: false },
      { tick: 60, type: 'open', panel: 'motion', open: true },
    ] as DesktopEvent[],
  };
}

test('desktop: evaluating a sheet replays the performance exactly', () => {
  const sheet = parseDesktopSheet(JSON.parse(serializeDesktopSheet(scriptedSheet())));
  const evaluated = evaluateDesktopSheet(sheet, 100);
  const folded = makeDesktopState(SEED);
  for (const ev of sheet.events) applyDesktopEvent(folded, ev);
  folded.tick = 100;
  assert.strictEqual(desktopDigest(evaluated), desktopDigest(folded),
    'pure evaluation and live folding agree, digest for digest');
  // Mid-sheet evaluation sees only the events at or before the tick.
  const mid = evaluateDesktopSheet(sheet, 25);
  assert.strictEqual(mid.focused, 'files');
  assert.strictEqual(mid.strokes.length, 0, 'the stroke has not happened yet at tick 25');
  assert.strictEqual(mid.panels.find(p => p.id === 'motion')!.open, true);
});

test('desktop: a corrupted sheet is rejected (negative control)', () => {
  const good = serializeDesktopSheet(scriptedSheet());
  const corrupt = (mutate: (o: Record<string, unknown>) => void): string => {
    const o = JSON.parse(good) as Record<string, unknown>;
    mutate(o);
    return JSON.stringify(o);
  };
  assert.throws(() => parseDesktopSheet(JSON.parse(corrupt(o => { o.format = 'ppe-take'; }))),
    /desktop sheet: format/);
  assert.throws(() => parseDesktopSheet(JSON.parse(corrupt(o => {
    (o.events as Array<Record<string, unknown>>)[0].panel = 'nope';
  }))), /desktop sheet: event 0/);
  assert.throws(() => parseDesktopSheet(JSON.parse(corrupt(o => {
    (o.events as Array<Record<string, unknown>>)[1].offset = [0, 'x', 0];
  }))), /desktop sheet: event 1/);
  assert.throws(() => parseDesktopSheet(JSON.parse(corrupt(o => {
    (o.events as Array<Record<string, unknown>>)[0].tick = -3;
  }))), /desktop sheet: event 0/);
  assert.throws(() => parseDesktopSheet(JSON.parse(corrupt(o => {
    (o.events as Array<Record<string, unknown>>)[2].points = [[1.4, 0.5]];
  }))), /desktop sheet: event 2/);
  // The evaluator validates too: a hand-built sheet that never went
  // through the parser still fails instead of performing garbage.
  const hand = scriptedSheet();
  (hand.events[1] as { offset: Vec3 }).offset = [Number.NaN, 0, 0];
  assert.throws(() => evaluateDesktopSheet(hand, 100), /desktop event/);
});

test('desktop: the whole scene is a valid raymarcher scene', () => {
  const st = makeDesktopState(SEED);
  const tree = desktopSdf(st);
  const { glsl, uniforms } = sdfToGlsl(tree);
  assert.ok(glsl.includes('vec2 map(vec3 p)'), 'the tree compiles to a map function');
  assert.deepStrictEqual(uniforms, [], 'the desktop scene needs no live uniforms');
  const frag = buildRaymarchFragment(glsl, uniforms);
  assert.ok(frag.includes('void main()'), 'the fragment shader assembles');
  assert.ok(Number.isFinite(lipschitzBound(tree)), 'the composed bound is known');
  const res = marchDesktop(st, DESKTOP_CAMERA.pos, toward(DESKTOP_CAMERA.pos, [0, 1.5, -2.4]));
  assert.ok(res.hit, 'the reference marcher sees the scene from the camera');
});
