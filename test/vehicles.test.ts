import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HANDLING_PROFILES, HandlingBody, surfaceAt } from '../src/vehicles/index.js';
import { Climate } from '../src/world/climate.js';
import { createIntegratedWorld } from '../src/integrated/index.js';

test('vehicle handling responds to throttle steer surface and climate grip', () => {
  const climate = new Climate(2026).advance(24 * 100 + 9);
  const road = new HandlingBody(HANDLING_PROFILES[0], [0, 0.8, 0], 0);
  const park = new HandlingBody(HANDLING_PROFILES[0], [0, 0.8, 0], 0);
  for (let i = 0; i < 120; i++) { road.step(1 / 60, 1, 0.5, climate, 'road'); park.step(1 / 60, 1, 0.5, climate, 'park'); }
  assert.ok(road.state.speed > 5);
  assert.ok(road.state.odometer > 5);
  assert.ok(road.state.grip > park.state.grip);
  assert.notEqual(road.state.heading, 0);
  assert.equal(surfaceAt(50, -40), 'dungeon');
});

test('mount stamina drains under throttle and recovers at rest', () => {
  const climate = new Climate(2026).advance(24 * 100 + 9);
  const mount = new HandlingBody(HANDLING_PROFILES[1], [0, 0.8, 0], 0);
  for (let i = 0; i < 240; i++) mount.step(1 / 60, 1, 0.2, climate, 'park');
  const drained = mount.state.stamina;
  assert.ok(drained < 1);
  assert.ok(mount.state.speed > 3);
  for (let i = 0; i < 240; i++) mount.step(1 / 60, 0, 0, climate, 'park');
  assert.ok(mount.state.stamina > drained);
});

test('drive mode moves integrated player with vehicle then mount', () => {
  const world = createIntegratedWorld(2026);
  assert.equal(world.toggleDrive(), 'vehicle');
  let state = world.state();
  for (let i = 0; i < 90; i++) state = world.step(1 / 30, [0.2, 1], 0);
  assert.equal(state.driveMode, 'vehicle');
  assert.ok(state.vehicle.speed > 1);
  assert.deepEqual(state.player.position, [state.vehicle.position[0], 0, state.vehicle.position[2]]);
  assert.equal(world.toggleDrive(), 'mount');
  for (let i = 0; i < 60; i++) state = world.step(1 / 30, [0, 1], 0);
  assert.ok(state.mount.speed > 0.5);
  assert.ok(state.versions.some(v => v.version === 'v3.25.0'));
});
