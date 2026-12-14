import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateCast } from '../src/characters/index.js';
import { Climate } from '../src/world/climate.js';
import { generateCastDialogue, generateConversation, validateConversation } from '../src/dialoguegen/index.js';
import { createIntegratedWorld } from '../src/integrated/index.js';

test('dialogue generation binds speaker faction climate reputation quest and visemes', () => {
  const cast = generateCast(2026);
  const climate = new Climate(2026).advance(24 * 100 + 9);
  const conversations = generateCastDialogue(2026, cast, climate, 30, 'Delivery for Jules Field');
  assert.equal(conversations.length, 6);
  for (const c of conversations) {
    assert.equal(c.validation.valid, true);
    assert.ok(c.faction.length > 3);
    assert.ok(c.climateTag.includes('/'));
    assert.ok(c.nodes.every(n => n.visemes.length > 0 && n.durationSeconds > 0));
    assert.ok(c.nodes.some(n => n.text.includes('reputation') || n.text.includes('trust') || n.text.includes('doors')));
  }
  assert.deepEqual(generateConversation(2026, cast[5], climate, 0, 'Quest'), generateConversation(2026, cast[5], climate, 0, 'Quest'));
  assert.equal(validateConversation(conversations[0]).valid, true);
});

test('integrated interaction advances generated dialogue', () => {
  const world = createIntegratedWorld(2026);
  let state = world.state();
  assert.equal(state.conversations.length, 6);
  assert.ok(state.versions.some(v => v.version === 'v3.27.0'));
  const results = [world.interact(), world.interact(), world.interact()];
  state = world.state();
  assert.ok(results.includes('generated-dialogue') || state.events.some(e => e.includes('Dialogue')));
  assert.ok(state.activeDialogue.nodeId.length > 0);
});
