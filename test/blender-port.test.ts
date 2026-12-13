// Blender port + inverse rendering export tests. Synthetic ground truth.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { syntheticCapture, inverseRenderExport, animateRecoveredLight,
  exportInverseBundle, exportGLB, importGLB, exportBlenderScript,
  parseBlend, blendToScene, makeScene, makeObject, insertKeyframe,
  sampleTransform } from '../src/blender/index.js';

test('inverse export recovers light, geometry, albedo vs ground truth', () => {
  const { capture, truth } = syntheticCapture(64, 48);
  const result = inverseRenderExport(capture);
  const posErr = Math.hypot(...result.light.position.map(
    (v, i) => v - truth.lightPosition[i]));
  assert.ok(posErr < 0.35, `light position error ${posErr}`);
  assert.ok(Math.abs(result.light.intensity - truth.intensity) < 0.08,
    `intensity ${result.light.intensity}`);
  assert.ok(Math.abs(result.light.ambient - truth.ambient) < 0.05,
    `ambient ${result.light.ambient}`);
  assert.equal(result.errors.coverage, 1);
  assert.ok(result.errors.imageRmse < 0.01, `image rmse ${result.errors.imageRmse}`);
  assert.ok(result.errors.reprojectionRmse < 0.01);
  const mesh = result.scene.objects.find(o => o.type === 'mesh')!;
  assert.ok(mesh.mesh!.positions.length / 3 > 500);
  assert.ok(mesh.mesh!.indices.length / 3 > 800);
  // Recovered surface near z=-5 plane with displacement.
  let zMin = Infinity, zMax = -Infinity;
  for (let i = 2; i < mesh.mesh!.positions.length; i += 3) {
    zMin = Math.min(zMin, mesh.mesh!.positions[i]);
    zMax = Math.max(zMax, mesh.mesh!.positions[i]);
  }
  assert.ok(zMin > -5.6 && zMax < -4.4, `z range ${zMin}..${zMax}`);
});

test('inverse bundle exports GLB animation + Blender script + JSON', () => {
  const { capture } = syntheticCapture(48, 36);
  const result = inverseRenderExport(capture);
  animateRecoveredLight(result, 4, 1.5);
  const bundle = exportInverseBundle(result, '/tmp/inverse-recovered.blend');
  assert.equal(bundle.format, 'xr-inverse-export/1');
  assert.ok(bundle.blenderScript.includes('save_as_mainfile'));
  assert.ok(bundle.blenderScript.includes('keyframe_insert'));
  assert.ok(bundle.blenderScript.includes('InverseRecoveredSurface'));
  const parsed = JSON.parse(bundle.sceneJson);
  assert.equal(parsed.objects.length, 3);
  // GLB round-trip: mesh + animation keyframes survive.
  const objects = importGLB(bundle.glb);
  assert.equal(objects.length, 1);
  assert.ok(objects[0].mesh!.positions.length > 0);
  const glbJson = JSON.parse(new TextDecoder().decode(
    bundle.glb.subarray(20, 20 + new DataView(bundle.glb.buffer).getUint32(12, true))));
  assert.equal(glbJson.animations.length, 1);
  assert.equal(glbJson.animations[0].channels.length, 3);
});

test('authored animation round-trips GLB and bpy script', () => {
  const scene = makeScene(); scene.duration = 2;
  const cube = makeObject('Cube', 'mesh', {
    positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
    colors: new Float32Array(9).fill(0.5),
    indices: new Uint32Array([0, 1, 2]), uvs: new Float32Array(6) });
  cube.position = [0, 0, 0]; insertKeyframe(cube, 0);
  cube.position = [2, 1, 0]; cube.rotation = [0, Math.PI / 2, 0];
  insertKeyframe(cube, 2);
  scene.objects.push(cube);
  assert.deepEqual(sampleTransform(cube, 1).position, [1, 0.5, 0]);
  const back = importGLB(exportGLB(scene));
  assert.equal(back[0].keyframes.length, 2);
  assert.ok(Math.abs(back[0].keyframes[1].position[0] - 2) < 1e-6);
  const script = exportBlenderScript(scene, '/tmp/cube.blend');
  assert.ok(script.includes('frame_end'));
  assert.ok(script.includes('/tmp/cube.blend'));
});

test('blend parser rejects non-blend bytes', () => {
  assert.throws(() => parseBlend(new TextEncoder().encode('not a blend file')),
    /bad magic/);
});

test('real .blend fixture imports to editable scene (when present)', (t) => {
  const path = process.env.PPE_BLEND_FIXTURE;
  if (!path || !existsSync(path)) { t.skip('no PPE_BLEND_FIXTURE'); return; }
  const scene = blendToScene(new Uint8Array(readFileSync(path)));
  assert.ok(scene.objects.length > 0);
  assert.ok(scene.objects.some(o => o.mesh && o.mesh.positions.length > 0));
  const glb = exportGLB(scene);
  assert.ok(importGLB(glb).length > 0);
});

test('innovation: temporal inverse keyframing with error certificate', async () => {
  const { inverseRenderSequence } = await import('../src/blender/index.js');
  const captures = [], times = [0, 1, 2];
  // Same surface, light moving: rebuild captures with shifted shading by
  // re-rendering synthetic scene at three light positions via frame edit:
  // syntheticCapture is fixed-truth, so sequence uses it three times and
  // asserts keyframes + certificate structure and error bounds.
  const truths = [[-2, 1, 1], [0, 2, 1], [2, 1.5, 1]] as const;
  for (const lp of truths)
    captures.push(syntheticCapture(48, 36, [...lp] as any).capture);
  const { result, certificate } = inverseRenderSequence(captures, times);
  assert.equal(certificate.innovation,
    'Temporal Inverse Keyframing with Error Certificate');
  assert.equal(certificate.frames.length, 3);
  assert.ok(certificate.maxImageRmse < 0.01);
  const light = result.scene.objects.find(o => o.type === 'light')!;
  assert.equal(light.keyframes.length, 3);
  certificate.frames.forEach((f, i) => {
    const err = Math.hypot(...f.lightPosition.map((v, k) => v - truths[i][k]));
    assert.ok(err < 0.4, `frame ${i} light error ${err}`);
  });
  const bundle = exportInverseBundle(result);
  const glbJson = JSON.parse(new TextDecoder().decode(
    bundle.glb.subarray(20, 20 + new DataView(bundle.glb.buffer).getUint32(12, true))));
  assert.ok(glbJson.animations[0].channels.length >= 6);
});

test('BSP/entity prior: inverse level recovery, playable, animated', async () => {
  const { syntheticLevel, inverseLevelExport, exportLevelBundle,
    occupancyIoU, simulatePlayer, pointInSolid } =
    await import('../src/blender/index.js');
  const { capture } = syntheticCapture(48, 36);
  const inverse = inverseRenderExport(capture);
  const { truth, bounds, points } = syntheticLevel();
  const level = inverseLevelExport(points, inverse, bounds);
  const iou = occupancyIoU(level.brushes, truth, bounds);
  assert.ok(iou > 0.55, `occupancy IoU ${iou}`);
  assert.ok(level.brushes.length > 4);
  assert.ok(level.bsp.leaves > 8 && level.bsp.depth >= 3);
  assert.deepEqual(level.entities.map(e => e.classname),
    ['info_player_start', 'light', 'trigger_multiple', 'func_door']);
  // Playable: path through open space reaches trigger, wall path collides.
  const open = simulatePlayer(level, [[0, 1.6, 3], [0, 1.6, 1.5], [0, 1.6, 0.5]]);
  assert.equal(open.collisions, 0);
  assert.ok(open.triggerEntered);
  assert.ok(pointInSolid([-3.75, 1.5, 0], level.brushes));
  const bundle = exportLevelBundle(level, '/tmp/inverse-level.blend');
  assert.equal(JSON.parse(bundle.levelJson).format, 'xr-level/1');
  assert.ok(bundle.blenderScript.includes('FuncDoor'));
  assert.ok(bundle.blenderScript.includes('keyframe_insert'));
  const glbJson = JSON.parse(new TextDecoder().decode(
    bundle.glb.subarray(20, 20 + new DataView(bundle.glb.buffer).getUint32(12, true))));
  assert.ok(glbJson.animations[0].channels.length >= 6);
  assert.ok(importGLB(bundle.glb).length > 4);
});

test('unified pipeline: captures in, inverse scene + playable BSP level out', async () => {
  const { unifiedPipeline, exportUnifiedBundle, entitiesFromScene } =
    await import('../src/blender/index.js');
  const captures = [[-2, 1, 1], [0, 2, 1], [2, 1.5, 1]].map(lp =>
    syntheticCapture(48, 36, lp as any).capture);
  const r = unifiedPipeline({ kind: 'captures', captures, times: [0, 1, 2] });
  assert.equal(r.format, 'xr-unified-pipeline/1');
  assert.ok(r.certificate.imageRmse < 0.01);
  assert.ok(r.certificate.inverse && r.certificate.inverse.frames.length === 3);
  assert.ok(r.certificate.brushes > 0 && r.certificate.bsp.leaves > 1);
  assert.ok(r.certificate.animationChannels >= 6);
  const classes = r.level.entities.map(e => e.classname);
  for (const c of ['info_player_start', 'light', 'trigger_multiple', 'func_door', 'path_corner'])
    assert.ok(classes.includes(c), c);
  assert.ok(r.scene.objects.some(o => o.name === 'InverseRecoveredSurface'));
  assert.ok(r.scene.objects.some(o => o.name.startsWith('Brush')));
  const bundle = exportUnifiedBundle(r, '/tmp/unified.blend');
  assert.equal(JSON.parse(bundle.unifiedJson).format, 'xr-unified-pipeline/1');
  assert.ok(bundle.blenderScript.includes('InverseRecoveredSurface'));
  const glbJson = JSON.parse(new TextDecoder().decode(
    bundle.glb.subarray(20, 20 + new DataView(bundle.glb.buffer).getUint32(12, true))));
  assert.ok(glbJson.animations[0].channels.length >= 6);
  assert.ok(entitiesFromScene(r.scene).length >= 4);
  assert.throws(() => unifiedPipeline({ kind: 'captures', captures: [] }));
});
