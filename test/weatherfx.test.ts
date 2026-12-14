import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Climate } from '../src/world/climate.js';
import { generateWeatherBuffer, precipitationKind, summarizeWeatherBuffer } from '../src/weatherfx/index.js';
import { createIntegratedWorld } from '../src/integrated/index.js';

test('weather buffer is deterministic and climate bound', () => {
  const climate = new Climate(2026).advance(24 * 100 + 9);
  const a = generateWeatherBuffer(2026, climate, 120, [0, 0, 34], 900);
  const b = generateWeatherBuffer(2026, climate, 120, [0, 0, 34], 900);
  assert.equal(a.checksum, b.checksum);
  assert.deepEqual([...a.positions.slice(0, 12)], [...b.positions.slice(0, 12)]);
  assert.equal(a.positions.length, a.count * 3);
  assert.equal(a.fog.density.length, 192);
  assert.ok(a.fog.mean >= 0 && a.fog.max <= 1);
  assert.equal(summarizeWeatherBuffer(a).kind, precipitationKind(climate));
  const later = generateWeatherBuffer(2026, climate, 240, [0, 0, 34], 900);
  assert.notEqual(later.checksum, a.checksum);
});

test('integrated state exposes weather buffer for renderer', () => {
  const world = createIntegratedWorld(2026);
  let state = world.state();
  assert.ok(state.weatherPositions.length > 0);
  assert.equal(state.weatherPositions.length, state.weatherSizes.length * 3);
  assert.ok(state.versions.some(v => v.version === 'v3.29.0'));
  for (let i = 0; i < 60; i++) state = world.step(1 / 30, [0, 1], Math.PI);
  assert.ok(Number(state.weatherFx.count) > 0);
});
