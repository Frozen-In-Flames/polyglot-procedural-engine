import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GENERATED_MATERIAL, materialPreview, materialOverrides,
  GENERATED_ANIM, animPoseAt, animTimeline, animOverrides,
  GENERATED_AUDIO, busGainAt, panGains, audioOverrides,
  GENERATED_HUD, hudLayout, hudOverrides,
} from '../src/creation/panels.js';
import { CreationSession, createProject } from '../src/creation/project.js';

test('material preview reflects tuning and compiles GLSL', () => {
  const base = materialPreview(GENERATED_MATERIAL);
  assert.equal(base.pixels.length, 24 * 24);
  assert.ok(Math.abs(base.meanRoughness - 0.35) < 1e-9);
  assert.ok(base.glsl.includes('albedo'));
  const tuned = materialPreview({ roughness: 0.9, metalness: 1, noiseScale: 2, emission: 1 });
  assert.ok(Math.abs(tuned.meanRoughness - 0.9) < 1e-9);
  assert.ok(Math.abs(tuned.meanMetalness - 1) < 1e-9);
  const sum = (p: [number, number, number][]) => p.flat().reduce((a, b) => a + b, 0);
  assert.ok(sum(tuned.pixels) > sum(base.pixels), 'emission brightens preview');
});

test('animation blend: blend 0 is idle, blend 1 is full gait', () => {
  const idle = animPoseAt({ ...GENERATED_ANIM, blend: 0 }, 0.2);
  const gait = animPoseAt({ ...GENERATED_ANIM, blend: 1 }, 0.2);
  assert.ok(Math.abs(idle.legL.position[2]) < 1e-9);
  assert.ok(Math.abs(gait.legL.position[2]) > 0.1);
  const strip = animTimeline(GENERATED_ANIM);
  assert.equal(strip.length, 32);
  assert.ok(Math.max(...strip) > Math.min(...strip), 'hips bob over timeline');
});

test('audio mixer: gain, mute, attenuation, pan', () => {
  const sfx = GENERATED_AUDIO.buses[1];
  assert.ok(Math.abs(busGainAt(sfx, 0, 12) - 1) < 1e-9);
  assert.ok(busGainAt(sfx, 12, 12) < 0.51 && busGainAt(sfx, 12, 12) > 0.49);
  assert.equal(busGainAt({ ...sfx, muted: true }, 0, 12), 0);
  const [l, r] = panGains(0);
  assert.ok(Math.abs(l - r) < 1e-9);
  assert.ok(panGains(-1)[0] > 0.99 && panGains(1)[1] > 0.99);
});

test('HUD layout anchors responsively', () => {
  const score = GENERATED_HUD[0];
  const a = hudLayout(score, 800, 600);
  const b = hudLayout(score, 400, 300);
  assert.equal(a.x, 14); assert.equal(b.x, 14);
  assert.ok(a.y > b.y, 'bottom anchor follows viewport height');
  const center = hudLayout({ ...score, anchor: 'center', scale: 2 }, 800, 600);
  assert.deepEqual([center.x, center.y, center.fontPx], [400, 300, 32]);
});

test('panel edits write manual overrides surviving regeneration', () => {
  const session = new CreationSession(createProject('Panels', 7));
  const orb = session.addTemplate('orb', { color: '#59bfff' });
  session.generate(orb.templateId, 99, 4, { width: 600, height: 400 });
  const id = session.scene().entities[0].id;
  const edits = [
    ...materialOverrides({ roughness: 0.8, metalness: 0.5, noiseScale: 3, emission: 0.4 }),
    ...animOverrides({ stride: 0.7, speed: 1.5, blend: 0.6, fadeSeconds: 0.5 }),
    ...audioOverrides(GENERATED_AUDIO),
    ...hudOverrides(GENERATED_HUD),
  ];
  for (const [field, value] of edits) {
    session.setOverride(id, field as `params.${string}`, value);
  }
  session.generate(orb.templateId, 99, 4, { width: 600, height: 400 });
  const resolved = session.resolvedEntities().find((e) => e.id === id)!;
  assert.equal(resolved.params['material.roughness'], 0.8);
  assert.equal(resolved.params['anim.stride'], 0.7);
  assert.equal(resolved.params['audio.bus.sfx.gainDb'], 0);
  assert.equal(resolved.params['hud.score.anchor'], 'bottom-left');
  assert.ok(resolved.overridden.length >= edits.length);
});
