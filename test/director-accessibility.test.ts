import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AdaptiveMusicDirector, STEMS } from '../src/audio/director.js';
import {
  auditPalette, defaultProfile, distinguishability, effectIntensity,
  InputMap, ONE_HANDED_LEFT, simulateColorVision, subtitleCues,
} from '../src/ui/accessibility.js';

test('director gains slew-limit toward combat and stay in [0,1]', () => {
  const d = new AdaptiveMusicDirector(2026);
  let prev = d.nextBar('calm', 0.1).gains;
  for (let bar = 0; bar < 12; bar++) {
    const decision = d.nextBar('combat', 1);
    for (const stem of STEMS) {
      assert.ok(decision.gains[stem] >= 0 && decision.gains[stem] <= 1);
      assert.ok(Math.abs(decision.gains[stem] - prev[stem]) <= 0.25 + 1e-9,
        `${stem} slew respected`);
    }
    prev = decision.gains;
  }
  assert.ok(prev.percussion > 0.8, 'percussion arrives at combat level');
  assert.ok(prev.texture < 0.5, 'texture recedes in combat');
});

test('director schedule is deterministic and chord notes are in scale', () => {
  const trace = Array.from({ length: 16 }, (_, i) => ({
    state: (i < 8 ? 'explore' : 'tension') as 'explore' | 'tension', intensity: i / 16,
  }));
  const a = new AdaptiveMusicDirector('seed-a').schedule(trace);
  const b = new AdaptiveMusicDirector('seed-a').schedule(trace);
  assert.deepEqual(a, b);
  const scale = [0, 2, 3, 5, 7, 8, 10];
  for (const bar of a) {
    for (const note of bar.chordNotesMidi) {
      assert.ok(scale.includes(((note - 57) % 12 + 12) % 12), `note ${note} in minor scale`);
    }
  }
});

test('motif is seeded, scale-constrained, and time-ordered', () => {
  const m1 = new AdaptiveMusicDirector(7).motif(24);
  const m2 = new AdaptiveMusicDirector(7).motif(24);
  assert.deepEqual(m1, m2);
  const scale = [0, 2, 3, 5, 7, 8, 10];
  let lastBeat = -1;
  for (const note of m1) {
    assert.ok(scale.includes(((note.midi - 57) % 12 + 12) % 12));
    assert.ok(note.beat > lastBeat);
    lastBeat = note.beat;
  }
});

test('color vision simulation confuses red/green under deuteranopia', () => {
  const red = { r: 200, g: 40, b: 40 };
  const green = { r: 40, g: 160, b: 40 };
  const typical = distinguishability(red, green, 'typical');
  const deut = distinguishability(red, green, 'deuteranopia');
  assert.ok(deut < typical, `${deut} < ${typical}`);
  assert.deepEqual(simulateColorVision(red, 'typical'), red);
});

test('palette audit flags confusable pairs and passes a safe palette', () => {
  const risky = auditPalette(
    [{ r: 200, g: 40, b: 40 }, { r: 40, g: 160, b: 40 }, { r: 40, g: 40, b: 220 }],
    'deuteranopia');
  assert.equal(risky.pairsChecked, 3);
  const safe = auditPalette(
    [{ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 }, { r: 0, g: 90, b: 200 }, { r: 240, g: 200, b: 0 }],
    'deuteranopia');
  assert.equal(safe.confusablePairs.length, 0);
  assert.ok(safe.minDistance > risky.minDistance);
});

test('input map detects conflicts, unbound actions, round-trips', () => {
  const map = new InputMap(ONE_HANDED_LEFT);
  assert.equal(map.conflicts().length, 0);
  map.bind('attack', 'KeyE'); // interact already uses KeyE
  const conflicts = map.conflicts();
  assert.equal(conflicts.length, 1);
  assert.deepEqual(conflicts[0].actions.sort(), ['attack', 'interact']);
  map.unbind('attack', 'KeyE');
  assert.equal(map.conflicts().length, 0);
  assert.deepEqual(map.unboundActions(['jump', 'crouch']), ['crouch']);
  const restored = InputMap.fromJSON(map.toJSON());
  assert.deepEqual(restored.inputsFor('jump'), ['Space']);
  assert.equal(restored.actionFor('KeyW'), 'moveForward');
});

test('subtitle cues respect reading speed and bounds', () => {
  const cues = subtitleCues(['Hi.', 'x'.repeat(170), 'A normal line of dialogue here.']);
  assert.ok(cues[0].endSec - cues[0].startSec >= 1.2, 'min duration');
  assert.ok(cues[1].endSec - cues[1].startSec <= 7, 'max duration');
  for (let i = 1; i < cues.length; i++) {
    assert.ok(cues[i].startSec > cues[i - 1].endSec, 'ordered with gap');
  }
});

test('profile effect intensity honors motion and flash reduction', () => {
  const profile = { ...defaultProfile(), reduceMotion: true, reduceFlashing: true, shakeScale: 0.25 };
  assert.equal(effectIntensity(profile, 'shake', 1), 0.25);
  assert.ok(effectIntensity(profile, 'flash', 1) <= 0.15);
  assert.equal(effectIntensity(profile, 'motion', 1), 0.2);
  assert.equal(effectIntensity(defaultProfile(), 'flash', 1), 1);
});
