import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateCast, generateCharacter, validateCharacter } from '../src/characters/index.js';
import { createIntegratedWorld } from '../src/integrated/index.js';

test('character generator is deterministic and seed sensitive', () => {
  assert.deepEqual(generateCharacter(2026, 'guide', 5), generateCharacter(2026, 'guide', 5));
  assert.notDeepEqual(generateCharacter(2026, 'guide', 5), generateCharacter(2027, 'guide', 5));
});

test('cast has unique identities, valid proportions, outfit layers, voice hooks', () => {
  const cast = generateCast(2026);
  assert.equal(cast.length, 6);
  assert.equal(new Set(cast.map(c => c.name)).size, 6);
  assert.equal(new Set(cast.map(c => c.seed)).size, 6);
  for (const c of cast) {
    assert.equal(validateCharacter(c).valid, true);
    assert.equal(c.outfit.length, 5);
    assert.ok(c.height > 0.9 && c.height < 1.15);
    assert.ok(c.voice.modelId.length > 3);
  }
  assert.equal(cast.find(c => c.role === 'guide')?.voice.modelId, 'voice_aries');
  assert.equal(generateCharacter(2026, 'player').name, 'Frozen In Flames');
});

test('generated cast drives integrated NPC state', () => {
  const world = createIntegratedWorld(2026);
  const state = world.state();
  assert.equal(state.cast.length, 6);
  assert.deepEqual(state.npcs.map(n => n.name), state.cast.map(c => c.name));
  assert.deepEqual(state.npcs.map(n => n.appearance.seed), state.cast.map(c => c.seed));
  assert.ok(state.versions.some(v => v.version === 'v3.23.0' && v.activeInWorld));
  assert.equal(state.metrics.castValid, true);
});
