import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FrameBudgetTelemetry, normalizeQuestInput, openxrManifest, horizonAndroidManifestSnippet, azureQuestRoutePlan, webxrQuestSessionInit } from '../src/quest/index.js';
import { ProjectEditor } from '../src/editor/index.js';
import { Inventory, Combatant, QuestLog, DialogueRuntime, visemeTimeline, mouthOpennessAt } from '../src/gameplay/index.js';
import { WebRtcTransport, encodeSignal, decodeSignal } from '../src/net/webrtc.js';
import { Cloth, RagdollChain, Vehicle, DestructibleVoxels } from '../src/physics/depth.js';

test('frame budget telemetry verdicts', () => {
  const t = new FrameBudgetTelemetry(90);
  for (let i = 0; i < 100; i++) t.record({ tMs: i * 11, cpuMs: 6, gpuMs: 9, views: 2 });
  assert.equal(t.summary().verdict, 'within-budget');
  t.record({ tMs: 2000, cpuMs: 30, views: 2 });
  assert.ok(t.summary().missed >= 1);
});
test('quest input deadzone, trigger, pinch', () => {
  const n = normalizeQuestInput([{ handedness: 'right', axes: [0.05, -0.8], buttons: [{ pressed: true, value: 0.7 }] }],
    { right: [{ name: 'thumb-tip', position: [0, 0, 0] }, { name: 'index-finger-tip', position: [0.01, 0, 0] }] });
  assert.equal(n.controllers[0].axes[0], 0); assert.equal(n.controllers[0].trigger, 0.7);
  assert.equal(n.hands.right.pinching, true);
});
test('openxr manifest and android snippet and session init', () => {
  const m = openxrManifest(); assert.ok(m.interactionProfiles.some(p => p.includes('touch_controller')));
  assert.match(horizonAndroidManifestSnippet(), /com\.oculus\.intent\.category\.VR/);
  assert.ok(webxrQuestSessionInit('immersive-vr').optionalFeatures.includes('hand-tracking'));
  assert.throws(() => horizonAndroidManifestSnippet('Bad Name'));
});
test('azure route guard blocks over-credit and no quota', () => {
  assert.equal(azureQuestRoutePlan({ creditsRemainingUsd: 100, hourlyUsd: 2, hours: 4, gpuQuotaApproved: true, regionHasSku: true }).allowedWithinCredits, true);
  const blocked = azureQuestRoutePlan({ creditsRemainingUsd: 5, hourlyUsd: 2, hours: 4, gpuQuotaApproved: false, regionHasSku: true });
  assert.equal(blocked.allowedWithinCredits, false); assert.ok(blocked.blockers.length >= 2);
});
test('editor gizmo snap, inspector, timeline, undo redo', () => {
  const e = new ProjectEditor('World', 7);
  e.add({ id: 'hero', kind: 'character', position: [0, 0, 0], rotationDeg: [0, 0, 0], scale: [1, 1, 1], props: { voice: 'voice_aries' } });
  e.transform('hero', { position: [1.24, 0, 2.26] }, 0.5);
  assert.deepEqual(e.entities.get('hero')!.position, [1, 0, 2.5]);
  e.addKeyframe('hero', 0); e.transform('hero', { position: [3, 0, 2.5] }); e.addKeyframe('hero', 2);
  assert.deepEqual(e.sampleTimeline('hero', 1), [2, 0, 2.5]);
  assert.ok(e.inspector('hero').some(f => f.field === 'voice'));
  assert.equal(e.undo(), true); assert.equal(e.redo(), true);
  assert.equal(e.exportProject().seed, 7);
});
test('gameplay inventory combat quest dialogue visemes', () => {
  const inv = new Inventory(3); assert.equal(inv.add('key'), true); assert.equal(inv.add('rock', 3), false);
  const c = new Combatant('npc', 50, 5); assert.equal(c.damage(20), 15); assert.equal(c.hp, 35);
  const q = new QuestLog(); q.define('intro', ['meet']); q.define('door', ['open'], ['intro']);
  assert.equal(q.state('door'), 'locked'); q.accept('intro'); q.completeObjective('intro', 'meet');
  assert.equal(q.state('door'), 'available');
  const d = new DialogueRuntime(new Map([
    ['a', { id: 'a', speaker: 'Guide', text: 'Open it?', choices: [{ label: 'Unlock', next: 'b', requiresItem: 'key' }] }],
    ['b', { id: 'b', speaker: 'Guide', text: 'Welcome.' }]]), inv);
  d.start('a'); assert.equal(d.choices().length, 1); assert.equal(d.choose(0)?.id, 'b');
  const tl = visemeTimeline('mama'); assert.equal(tl[0].viseme, 'closed');
  assert.ok(mouthOpennessAt(tl, 0.07) > mouthOpennessAt(tl, 0.01));
});
test('webrtc transport queues then sends, signaling roundtrip', async () => {
  const sent: string[] = []; const signals: unknown[] = [];
  const channel: any = { readyState: 'connecting', send: (s: string) => sent.push(s), onmessage: null, onopen: null, close() {} };
  const peer: any = { createDataChannel: () => channel, ondatachannel: null, onicecandidate: null,
    createOffer: async () => ({ type: 'offer' }), createAnswer: async () => ({ type: 'answer' }),
    setLocalDescription: async () => {}, setRemoteDescription: async () => {}, addIceCandidate: async () => {},
    localDescription: { type: 'offer' }, close() {} };
  const t = new WebRtcTransport(peer, m => signals.push(m));
  await t.offer(); t.send({ player: 'a', tick: 1, input: [1] });
  assert.equal(sent.length, 0); channel.readyState = 'open'; channel.onopen();
  assert.equal(sent.length, 1); assert.equal(signals.length, 1);
  assert.equal(decodeSignal(encodeSignal({ kind: 'ice', candidate: { x: 1 } })).kind, 'ice');
  const got: unknown[] = []; t.connect(p => got.push(p));
  channel.onmessage({ data: JSON.stringify({ player: 'b', tick: 2, input: [0] }) });
  assert.equal(got.length, 1);
});
test('physics depth cloth ragdoll vehicle destruction', () => {
  const cloth = new Cloth(6, 6); for (let i = 0; i < 30; i++) cloth.step(1 / 60);
  assert.ok(cloth.maxConstraintError() < 0.05); assert.ok(cloth.pos[35][1] < 1.2);
  const rag = new RagdollChain([0, 1.8, 0], [0.5, 0.5, 0.5]);
  for (let i = 0; i < 60; i++) rag.step(1 / 60);
  assert.ok(rag.joints.every(j => j[1] >= 0));
  const v = new Vehicle(); for (let i = 0; i < 60; i++) v.step(1 / 60, 1, 0.5);
  assert.ok(v.speed > 0 && Math.abs(v.heading) > 0);
  const vox = new DestructibleVoxels(10);
  for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) vox.add(x, y, 0);
  assert.ok(vox.blast(0, 0, 0, 1.5, 20) > 0); assert.ok(vox.count < 25);
});
