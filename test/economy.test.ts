import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateCityDistrict } from '../src/world/citygen.js';
import { generateDungeon } from '../src/aaa/index.js';
import { buildWorldGraph } from '../src/worldgraph/index.js';
import { Climate } from '../src/world/climate.js';
import { Economy } from '../src/economy/index.js';
import { createIntegratedWorld } from '../src/integrated/index.js';

test('economy prices shortages and trade routes respond to stock and climate', () => {
  const city = generateCityDistrict({ seed: 2026, cols: 5, rows: 4, blockSize: 42 });
  const graph = buildWorldGraph(city, generateDungeon(2026, { roomCount: 9, level: 2 }));
  const economy = new Economy(2026, city, graph);
  const climate = new Climate(2026).advance(24 * 100 + 9);
  const before = economy.state();
  assert.equal(before.markets.length, 5);
  assert.ok(before.markets.every(m => m.goods.length === 5 && m.goods.every(g => g.price > 0)));
  let state = before;
  for (let i = 0; i < 24; i++) state = economy.step(1, climate);
  assert.equal(state.tick, 24);
  assert.ok(state.priceIndex > 0);
  assert.ok(state.routes.every(r => r.profit > 0 && r.travelSeconds > 0));
  const stocked = state.markets.find(m => m.goods.some(g => g.good === 'food' && g.stock > 2))!;
  const trade = economy.trade(stocked.zone, 'food', 1, 1000);
  assert.equal(trade.ok, true);
  assert.ok(trade.gold < 1000);
});

test('integrated economy advances with world tick', () => {
  const world = createIntegratedWorld(2026);
  let state = world.state();
  assert.equal(state.economy.markets.length, 5);
  assert.ok(state.versions.some(v => v.version === 'v3.28.0'));
  for (let i = 0; i < 180; i++) state = world.step(1 / 30, [0, 1], Math.PI);
  assert.ok(state.economy.tick >= 2);
  assert.ok(state.metrics.priceIndex as number > 0);
});
