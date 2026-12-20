// Direct Mesh Control / hotkeys / Rig To Mesh by anatomy (v3.39.0).
// Tests exercise the central capability: an anatomical rig generates
// a skinned mesh, and direct manipulation poses it under bone-length
// and range-of-motion constraints.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ANATOMY, buildAnatomyRig, buildRigMesh, skinMesh, fabrik, ikChain,
  DirectMeshControl, HotkeyController, rotateAlign,
} from '../src/anim/mesh-control.js';
import type { Vec3 } from '../src/anim/runtime.js';

const d = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

test('anatomy rig: human proportions from height fractions', () => {
  const rig = buildAnatomyRig(1.8);
  assert.equal(rig.joints.length, 19);
  const head = rig.rest.get('head')!, hips = rig.rest.get('hips')!;
  assert.ok(head[1] > 1.65 && head[1] < 1.8, `head joint ${head[1]}`);
  assert.ok(Math.abs(hips[1] - 0.53 * 1.8) < 1e-9);
  // Wrists rest near hip height, ankles near the ground.
  assert.ok(Math.abs(rig.rest.get('wristL')![1] - hips[1]) < 0.25);
  assert.ok(rig.rest.get('ankleL')![1] < 0.15);
  assert.ok(rig.rest.get('toeL')![2] > 0.1, 'toes point forward');
  // Symmetry: left/right mirror in x.
  for (const [l, r] of [['wristL', 'wristR'], ['kneeL', 'kneeR'], ['shoulderL', 'shoulderR']]) {
    assert.ok(Math.abs(rig.rest.get(l)![0] + rig.rest.get(r)![0]) < 1e-9, `${l}/${r}`);
    assert.ok(Math.abs(rig.rest.get(l)![1] - rig.rest.get(r)![1]) < 1e-9);
  }
  // Every bone has positive length and a stated range of motion.
  for (const j of ANATOMY) {
    if (j.parent) assert.ok(rig.boneLength.get(j.name)! > 0, j.name);
    assert.ok(j.maxBendDeg > 0 && j.maxBendDeg <= 180, j.name);
  }
});

test('rig to mesh: generated tubes, normalized skin weights', () => {
  const rig = buildAnatomyRig(1.8);
  const mesh = buildRigMesh(rig);
  assert.ok(mesh.vertices.length > 400, `${mesh.vertices.length} vertices`);
  assert.equal(mesh.indices.length % 3, 0);
  assert.ok(mesh.indices.every(i => i >= 0 && i < mesh.vertices.length));
  for (const w of mesh.weights) {
    const sum = w.reduce((s, x) => s + x.weight, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9, `weights sum ${sum}`);
    assert.ok(w.length >= 1 && w.length <= 4);
  }
  // Dominant bone of a vertex is a real bone.
  const bones = new Set(ANATOMY.filter(j => j.parent).map(j => j.name));
  assert.ok(mesh.boneOf.every(b => bones.has(b)));
});

test('skinning at rest pose is the identity, exactly', () => {
  const rig = buildAnatomyRig(1.8);
  const mesh = buildRigMesh(rig);
  const posed = skinMesh(rig, mesh, rig.rest);
  posed.forEach((p, i) => assert.ok(d(p, mesh.vertices[i]) < 1e-9, `vertex ${i}`));
});

test('rotateAlign maps direction and preserves length', () => {
  const v: Vec3 = [0.3, -0.8, 0.52];
  const r = rotateAlign([0, -1, 0], [1, 0, 0], v);
  assert.ok(Math.abs(Math.hypot(...r) - Math.hypot(...v)) < 1e-9);
  const down = rotateAlign([0, -1, 0], [1, 0, 0], [0, -2, 0]);
  assert.ok(d(down, [2, 0, 0]) < 1e-9);
  const flip = rotateAlign([0, 1, 0], [0, -1, 0], [0, 3, 0]);
  assert.ok(d(flip, [0, -3, 0]) < 1e-9);
});

test('FABRIK reaches reachable targets, lengths exact, base fixed', () => {
  const pts: Vec3[] = [[0, 1.5, 0], [0.2, 1.2, 0], [0.25, 0.9, 0]];
  const lengths = [d(pts[0], pts[1]), d(pts[1], pts[2])];
  const target: Vec3 = [0.55, 1.45, 0.3];
  const { points, reached } = fabrik(pts, lengths, target);
  assert.ok(reached);
  assert.ok(d(points[2], target) < 1e-3);
  assert.ok(d(points[0], pts[0]) < 1e-9);
  assert.ok(Math.abs(d(points[0], points[1]) - lengths[0]) < 1e-6);
  assert.ok(Math.abs(d(points[1], points[2]) - lengths[1]) < 1e-6);
  // Unreachable: stretches toward target, lengths still exact.
  const far = fabrik(pts, lengths, [3, 1.5, 0]);
  assert.equal(far.reached, false);
  assert.ok(Math.abs(d(far.points[1], far.points[2]) - lengths[1]) < 1e-6);
  assert.ok(far.points[2][0] > 0.6);
});

test('ik chains: wrist solves arm, ankle solves leg, head solves neck', () => {
  const rig = buildAnatomyRig(1.8);
  assert.deepEqual(ikChain(rig, 'wristL'), ['shoulderL', 'elbowL', 'wristL']);
  assert.deepEqual(ikChain(rig, 'ankleR'), ['hipR', 'kneeR', 'ankleR']);
  assert.deepEqual(ikChain(rig, 'head'), ['neck', 'head']);
});

test('direct control: dragging wrist poses arm and its mesh', () => {
  const c = new DirectMeshControl(1.8);
  const before = c.posedVertices();
  const handBefore = before.filter((_, i) => c.mesh.boneOf[i] === 'wristL');
  const target: Vec3 = [0.62, 1.5, 0.3];
  const err = c.dragJoint('wristL', target);
  assert.ok(err < 0.02, `end error ${err}`);
  assert.ok(d(c.pose.get('wristL')!, target) < 0.02);
  // Bone lengths preserved through the solve.
  for (const j of ['shoulderL', 'elbowL', 'wristL']) {
    const parent = c.rig.byName.get(j)!.parent!;
    assert.ok(Math.abs(d(c.pose.get(j)!, c.pose.get(parent)!) -
      c.rig.boneLength.get(j)!) < 1e-6, j);
  }
  // The hand mesh actually moved with the joint.
  const after = c.posedVertices();
  const handAfter = after.filter((_, i) => c.mesh.boneOf[i] === 'wristL');
  const moved = handAfter.reduce((s, p, i) => s + d(p, handBefore[i]), 0) / handAfter.length;
  assert.ok(moved > 0.3, `hand mesh moved ${moved}`);
  // The other arm did not move.
  assert.ok(d(c.pose.get('wristR')!, c.rig.rest.get('wristR')!) < 1e-9);
});

test('direct control: root drag translates whole body, lengths intact', () => {
  const c = new DirectMeshControl(1.8);
  c.dragJoint('hips', [0.4, 1.1, -0.2]);
  assert.ok(d(c.pose.get('hips')!, [0.4, 1.1, -0.2]) < 1e-9);
  assert.ok(Math.abs(d(c.pose.get('head')!, c.pose.get('neck')!) -
    c.rig.boneLength.get('head')!) < 1e-9);
});

test('anatomical limits: elbow cannot bend past its range', () => {
  const c = new DirectMeshControl(1.8);
  // Drag the wrist back into the shoulder: demands extreme elbow bend.
  const shoulder = c.pose.get('shoulderL')!;
  c.dragJoint('wristL', [shoulder[0] + 0.02, shoulder[1] + 0.02, 0]);
  const upper = d(c.pose.get('elbowL')!, c.pose.get('shoulderL')!);
  const fore = d(c.pose.get('wristL')!, c.pose.get('elbowL')!);
  assert.ok(Math.abs(upper - c.rig.boneLength.get('elbowL')!) < 1e-6);
  assert.ok(Math.abs(fore - c.rig.boneLength.get('wristL')!) < 1e-6);
  const shNow = c.pose.get('shoulderL')!;
  const a: Vec3 = [c.pose.get('elbowL')![0] - shNow[0],
    c.pose.get('elbowL')![1] - shNow[1], c.pose.get('elbowL')![2] - shNow[2]];
  const b: Vec3 = [c.pose.get('wristL')![0] - c.pose.get('elbowL')![0],
    c.pose.get('wristL')![1] - c.pose.get('elbowL')![1],
    c.pose.get('wristL')![2] - c.pose.get('elbowL')![2]];
  const angle = Math.acos(Math.max(-1, Math.min(1,
    (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (upper * fore))));
  assert.ok(angle <= (145 + 12) * Math.PI / 180, `elbow bend ${angle * 180 / Math.PI}deg`);
});

test('rotate and scale pose subtrees under constraints', () => {
  const c = new DirectMeshControl(1.8);
  const wristBefore = [...c.pose.get('wristL')!] as Vec3;
  c.rotateJoint('shoulderL', [0, 0, 1], Math.PI / 2);
  assert.ok(d(c.pose.get('wristL')!, wristBefore) > 0.2, 'arm raised by FK rotation');
  assert.ok(Math.abs(d(c.pose.get('elbowL')!, c.pose.get('shoulderL')!) -
    c.rig.boneLength.get('elbowL')!) < 1e-6);
  const legBefore = d(c.pose.get('ankleL')!, c.pose.get('hipL')!);
  c.scaleJoint('hipL', 1.4);
  assert.ok(d(c.pose.get('ankleL')!, c.pose.get('hipL')!) > legBefore * 1.2);
  c.scaleJoint('hipL', 100); // clamped, anatomy cannot explode
  assert.ok(d(c.pose.get('ankleL')!, c.pose.get('hipL')!) < legBefore * 3.2);
});

test('grab brush: center moves full delta, edge falls off, outside untouched', () => {
  const c = new DirectMeshControl(1.8);
  const chest = c.pose.get('chest')!;
  const before = c.posedVertices();
  const moved = c.grabMesh(chest, [0, 0, 0.3], 0.35);
  assert.ok(moved > 10, `${moved} vertices in brush`);
  const after = c.posedVertices();
  let maxMove = 0, farMove = 0;
  after.forEach((p, i) => {
    const m = d(p, before[i]);
    maxMove = Math.max(maxMove, m);
    if (d(before[i], chest) > 0.6) farMove = Math.max(farMove, m);
  });
  assert.ok(maxMove > 0.15, `center displacement ${maxMove}`);
  assert.ok(farMove < 1e-9, 'vertices outside brush untouched');
});

test('undo/redo and reset restore exact poses', () => {
  const c = new DirectMeshControl(1.8);
  const rest = c.snapshot();
  c.checkpoint();
  c.dragJoint('wristR', [-0.7, 1.6, 0.2]);
  assert.ok(d(c.pose.get('wristR')!, rest.joints.wristR) > 0.2);
  assert.ok(c.undo());
  assert.ok(d(c.pose.get('wristR')!, rest.joints.wristR) < 1e-9);
  assert.ok(c.redo());
  assert.ok(d(c.pose.get('wristR')!, rest.joints.wristR) > 0.2);
  c.resetPose();
  assert.ok(d(c.pose.get('wristR')!, rest.joints.wristR) < 1e-9);
  assert.ok(c.offsets.every(o => d(o, [0, 0, 0]) === 0));
});

test('keyframes record and interpolate poses', () => {
  const c = new DirectMeshControl(1.8);
  c.recordKeyframe(0);
  const start = [...c.pose.get('wristL')!] as Vec3;
  c.dragJoint('wristL', [0.7, 1.5, 0.3]);
  const end = [...c.pose.get('wristL')!] as Vec3;
  c.recordKeyframe(1);
  const mid = c.sampleKeyframes(0.5).get('wristL')!;
  assert.ok(Math.abs(mid[0] - (start[0] + end[0]) / 2) < 1e-9);
  assert.ok(d(c.sampleKeyframes(0).get('wristL')!, start) < 1e-9);
  assert.ok(d(c.sampleKeyframes(2).get('wristL')!, end) < 1e-9);
});

test('picking selects nearest joint within radius only', () => {
  const c = new DirectMeshControl(1.8);
  const projected = new Map<string, [number, number]>([
    ['wristL', [100, 100]], ['head', [300, 80]],
  ]);
  assert.equal(c.pickJoint(projected, 108, 96), 'wristL');
  assert.equal(c.pickJoint(projected, 200, 200), null);
});

test('hotkey grammar: G/R/S modes, axis lock toggle, cancel/confirm', () => {
  const h = new HotkeyController();
  assert.equal(h.handleKey('g').mode, 'grab');
  assert.equal(h.handleKey('x').axis, 'x');
  assert.equal(h.handleKey('x').axis, 'none', 'axis toggles off');
  assert.equal(h.handleKey('y').axis, 'y');
  assert.equal(h.handleKey('r').mode, 'rotate');
  assert.equal(h.axis, 'none', 'mode switch clears axis');
  assert.equal(h.handleKey('Escape').kind, 'cancel');
  assert.equal(h.mode, 'none');
  h.handleKey('s');
  assert.equal(h.handleKey('Enter').kind, 'confirm');
  assert.equal(h.mode, 'none');
  assert.equal(h.handleKey('x').kind, 'none', 'axis needs a mode');
});

test('hotkey grammar: undo/redo, keyframe, play, tab, reset, frame', () => {
  const h = new HotkeyController();
  assert.equal(h.handleKey('z', { ctrl: true }).kind, 'undo');
  assert.equal(h.handleKey('z', { ctrl: true, shift: true }).kind, 'redo');
  assert.equal(h.handleKey('y', { ctrl: true }).kind, 'redo');
  assert.equal(h.handleKey('k').kind, 'keyframe');
  assert.equal(h.handleKey(' ').kind, 'playpause');
  assert.equal(h.playing, true);
  assert.equal(h.handleKey('Tab').kind, 'select-kind');
  assert.equal(h.selectKind, 'vertex');
  assert.equal(h.handleKey('0').kind, 'reset-pose');
  assert.equal(h.handleKey('f').kind, 'frame');
  assert.equal(h.handleKey('q').kind, 'none');
});

test('drag math: camera plane, axis lock, shift precision', () => {
  const h = new HotkeyController();
  h.handleKey('g');
  const right: Vec3 = [1, 0, 0], up: Vec3 = [0, 1, 0];
  const d1 = h.dragDelta(100, -50, right, up, 0.01);
  assert.ok(d(d1, [1, 0.5, 0]) < 1e-9);
  const dPrecise = h.dragDelta(100, -50, right, up, 0.01, true);
  assert.ok(d(dPrecise, [0.1, 0.05, 0]) < 1e-9, 'shift is 10x finer');
  h.handleKey('y');
  const dAxis = h.dragDelta(100, -50, right, up, 0.01);
  assert.ok(d(dAxis, [0, 0.5, 0]) < 1e-9, 'Y lock keeps only Y');
  assert.deepEqual(h.rotationAxis([0, 0, -1]), [0, 1, 0]);
  h.handleKey('y'); // unlock
  assert.deepEqual(h.rotationAxis([0, 0, -1]), [0, 0, -1]);
  assert.ok(h.dragAngle(100) > h.dragAngle(100, true));
  assert.ok(h.dragScale(-100) > 1 && h.dragScale(100) < 1);
});
