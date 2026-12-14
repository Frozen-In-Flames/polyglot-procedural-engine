import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateCast } from '../src/characters/index.js';
import { generateCityDistrict } from '../src/world/citygen.js';
import { Climate } from '../src/world/climate.js';
import { generateQuests, validateGeneratedQuest } from '../src/questgen/index.js';
import { createIntegratedWorld } from '../src/integrated/index.js';

test('quest generation binds city climate faction cast and proves solvability', () => {
  const city = generateCityDistrict({ seed: 2026, cols: 5, rows: 4, blockSize: 42 });
  const climate = new Climate(2026).advance(24 * 100 + 9);
  const cast = generateCast(2026);
  const quests = generateQuests(2026, city, climate, cast, 6);
  assert.equal(quests.length, 6);
  assert.deepEqual(quests, generateQuests(2026, city, climate, cast, 6));
  for (const q of quests) {
    assert.equal(q.solvable, true);
    assert.equal(q.objectives.length, 3);
    assert.ok(q.objectives.every(o => o.roadPath.length > 0));
    assert.ok(cast.some(c => c.id === q.giverId));
    assert.ok(q.faction.length > 3);
    assert.equal(validateGeneratedQuest(q, climate, 100).valid, true);
  }
});

test('generated quests and markers live in integrated world', () => {
  const world = createIntegratedWorld(2026);
  const state = world.state();
  assert.equal(state.generatedQuests.length, 6);
  assert.equal(state.entities.filter(e => e.kind === 'quest-marker').length, 6);
  assert.equal(state.activeGeneratedQuest.questId, 'generated-quest-1');
  assert.ok(state.versions.some(v => v.version === 'v3.24.0'));
  assert.equal(state.metrics.generatedQuestsSolvable, 6);
});
