import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MaterialGraphEditor, defaultIceFireGraph, evaluateGraph, compileGraph, validateGraph } from '../src/material/graph.js';
import { chooseBackend, wgslRaymarchShader, webgpuPipelineDescriptor } from '../src/render/webgpu.js';
import { PasteCodeSession, loopbackPeerPair, encodeBundle, decodeBundle } from '../src/net/signaling.js';
import { generateApkShell, apkShellChecklist } from '../src/quest/apk.js';
import { ProbeField } from '../src/render/probes.js';
import { exportThreeScene, exportPlayCanvasScene, exportPhaserScene, exportGDevelopEvents,
  exportBevyEcs, VoxelEditor, EXPORT_TARGETS } from '../src/interop/index.js';

const scene = { name: 'Ice and Fire World', seed: 42, entities: [
  { id: 'IceCrystal', kind: 'sphere' as const, position: [-2.2, 0.4, 0] as [number,number,number], color: '#59bfff' },
  { id: 'FireForge', kind: 'box' as const, position: [2.2, 0.2, 0] as [number,number,number], color: '#ff6b1f' },
  { id: 'Goal', kind: 'trigger' as const, position: [0, 0, 0] as [number,number,number] },
]};

test('material graph evaluates deterministically and compiles GLSL+WGSL', () => {
  const g = defaultIceFireGraph();
  assert.deepEqual(validateGraph(g), []);
  const a = evaluateGraph(g, [0.25, 0.75]), b = evaluateGraph(g, [0.25, 0.75]);
  assert.deepEqual(a, b);
  assert.ok(a.albedo.every(v => v >= 0 && v <= 1.01));
  assert.equal(a.roughness, 0.35);
  assert.match(compileGraph(g, 'glsl'), /albedo = n_mix/);
  assert.match(compileGraph(g, 'wgsl'), /let albedo: vec3<f32>/);
});
test('material editor rejects cycles and type mismatches, round-trips', () => {
  const ed = new MaterialGraphEditor(defaultIceFireGraph());
  assert.throws(() => ed.connect('mix', 'n', 'scale')); // vec3 into float / cycle class
  const ed2 = MaterialGraphEditor.parse(ed.serialize());
  assert.equal(ed2.graph.nodes.length, ed.graph.nodes.length);
});
test('webgpu backend ladder is honest', () => {
  assert.equal(chooseBackend({ webgpu: true, webgl2: true }).backend, 'webgpu');
  assert.equal(chooseBackend({ webgpu: false, webgl2: true }).backend, 'webgl2');
  assert.equal(chooseBackend({ webgpu: false, webgl2: false }).backend, 'canvas2d');
  const wgsl = wgslRaymarchShader();
  assert.match(wgsl, /@fragment/); assert.match(wgsl, /scene\(/);
  assert.equal(webgpuPipelineDescriptor().fragment.entryPoint, 'fs');
});
test('paste-code signaling connects host and guest, packets flow', async () => {
  const pair = loopbackPeerPair();
  const host = new PasteCodeSession(pair.hostPeer, 'host', () => 1);
  const guest = new PasteCodeSession(pair.guestPeer, 'guest', () => 2);
  const hostCode = await host.start();
  assert.ok(hostCode.startsWith('PPE1.'));
  assert.equal(decodeBundle(hostCode).role, 'host');
  const guestCode = await guest.start(hostCode);
  await host.acceptRemote(guestCode);
  assert.equal(host.refreshState(), 'open');
  assert.equal(guest.refreshState(), 'open');
  const got: any[] = []; guest.onPacket(p => got.push(p));
  host.send({ tick: 7, player: 'a', input: [1, 0] } as any);
  assert.equal(got.length, 1); assert.equal(got[0].tick, 7);
  assert.throws(() => decodeBundle('nope'));
  assert.equal(decodeBundle(encodeBundle({ format: 'ppe-signal/1', role: 'host',
    description: { type: 'offer' }, candidates: [], createdAt: 0 })).role, 'host');
});
test('quest apk shell generates complete project, checklist honest', () => {
  const files = generateApkShell({ seed: 42 });
  for (const k of ['settings.gradle','app/build.gradle','app/src/main/AndroidManifest.xml',
    'app/src/main/cpp/main.cpp','app/src/main/cpp/CMakeLists.txt','app/src/main/assets/ppe-project.json'])
    assert.ok(files[k]?.length > 20, k);
  assert.match(files['app/src/main/cpp/main.cpp'], /xrCreateInstance/);
  assert.match(files['app/src/main/AndroidManifest.xml'], /com\.oculus\.intent\.category\.VR/);
  assert.throws(() => generateApkShell({ packageName: 'bad' }));
  assert.equal(apkShellChecklist()[0].done, true);
  assert.equal(apkShellChecklist()[2].done, false); // APK not claimed built
});
test('probe GI bakes and interpolates toward fire side', () => {
  const f = new ProbeField([-4,-2,-2],[4,3,2],[5,3,3]);
  assert.equal(f.bake((o,d)=> o[0]>0?[1,0.45,0.2]:o[0]<0?[0.3,0.65,1]:[0.25,0.3,0.45]), 45);
  const fire = f.sample([3,0,0],[1,0,0]), ice = f.sample([-3,0,0],[-1,0,0]);
  assert.ok(fire[0] > ice[0] && ice[2] > fire[2]);
});
test('genre exports: three/playcanvas/phaser/gdevelop/bevy', () => {
  assert.equal(exportThreeScene(scene).objects[0].geometry, 'SphereGeometry');
  assert.ok(exportPlayCanvasScene(scene).entities[1].components.render);
  assert.match(exportPhaserScene(scene), /Phaser\.Scene/);
  assert.ok(exportGDevelopEvents(scene).events[0].actions.length >= 3);
  const bevy = exportBevyEcs(scene);
  assert.ok(bevy.entities[0].components.ProceduralMesh);
  assert.ok(bevy.entities[2].components.Trigger);
  assert.ok(EXPORT_TARGETS.every(t => t.feasibility >= 6 && t.legal.length > 2));
});
test('cube2-class voxel editing with undo', () => {
  const v = new VoxelEditor(16);
  v.fillBox([0,0,0],[2,2,0],'ice'); assert.equal(v.count, 9);
  v.set(1,1,0,null); assert.equal(v.count, 8);
  assert.equal(v.undo(), true); assert.equal(v.count, 9);
  assert.equal(v.brushes().length, 9);
  assert.throws(() => v.set(99,0,0,'x'));
});
