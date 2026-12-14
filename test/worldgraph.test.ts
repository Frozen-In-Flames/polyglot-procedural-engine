import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateCityDistrict } from '../src/world/citygen.js';
import { generateDungeon } from '../src/aaa/index.js';
import { buildWorldGraph, findRoute, fastTravel, validateWorldGraph } from '../src/worldgraph/index.js';
import { createIntegratedWorld } from '../src/integrated/index.js';

test('world graph connects city landmarks zones dungeon and portals', () => {
  const city = generateCityDistrict({ seed: 2026, cols: 5, rows: 4, blockSize: 42 });
  const dungeon = generateDungeon(2026, { roomCount: 9, level: 2 });
  const graph = buildWorldGraph(city, dungeon);
  assert.equal(graph.validation.connected, true);
  assert.deepEqual(validateWorldGraph(graph).unreachable, []);
  assert.ok(graph.nodes.some(n => n.kind === 'portal'));
  assert.ok(graph.nodes.some(n => n.kind === 'dungeon-room'));
  const route = findRoute(graph, 'spawn', `dungeon-room-${dungeon.rooms.length - 1}`);
  assert.ok(route);
  assert.equal(route.portals, 1);
  assert.ok(route.travelSeconds > 2);
});

test('fast travel requires unlocked fast travel node', () => {
  const city = generateCityDistrict({ seed: 2026, cols: 5, rows: 4, blockSize: 42 });
  const graph = buildWorldGraph(city, generateDungeon(2026, { roomCount: 9, level: 2 }));
  assert.equal(fastTravel(graph, 'spawn', 'portal-dungeon', new Set(['spawn'])).ok, false);
  assert.equal(fastTravel(graph, 'spawn', 'portal-dungeon', new Set(['portal-dungeon'])).ok, true);
  assert.equal(fastTravel(graph, 'spawn', 'zone-park', new Set(['zone-park'])).ok, false);
});

test('integrated world exposes graph route and portal entities', () => {
  const state = createIntegratedWorld(2026).state();
  assert.equal(state.worldGraph.validation.connected, true);
  assert.equal(state.entities.filter(e => e.kind === 'portal').length, 2);
  assert.ok(state.dungeonRoute && state.dungeonRoute.portals === 1);
  assert.ok(state.versions.some(v => v.version === 'v3.26.0'));
});
