import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  WORLD_PARAMETERS,
  makeEnergyModel,
  energyAt,
  landscapeMap,
  optimumFlags,
  GaussianProcess,
  expectedImprovement,
  bayesianSearch,
  tunnelingAnneal,
  optimizeWorldParameters,
  seedFromParameters,
  landscapeSvg,
} from '../src/quantum/index.js';

test('energy landscape is deterministic and optimum is the valley floor', () => {
  const a = makeEnergyModel(42);
  const b = makeEnergyModel(42);
  assert.deepEqual(a.optimum, b.optimum);
  const floor = energyAt(a, a.optimum);
  assert.ok(Math.abs(floor) < 1e-9, `floor ${floor}`);
  const rngPoints = [
    [0, 0, 0, 0, 0, 0],
    [1, 1, 1, 1, 1, 1],
    [0.5, 0.5, 0.5, 0.5, 0.5, 0.5],
  ];
  for (const p of rngPoints) assert.ok(energyAt(a, p) > floor);
});

test('landscape map grid, argmin near true optimum slice', () => {
  const model = makeEnergyModel(7);
  const map = landscapeMap(model, 0, 1, model.optimum, 48);
  assert.equal(map.grid.length, 48 * 48);
  assert.ok(map.min < map.max);
  assert.ok(Math.abs(map.argmin.x - model.optimum[0]) < 0.05);
  assert.ok(Math.abs(map.argmin.y - model.optimum[1]) < 0.05);
  assert.throws(() => landscapeMap(model, 1, 1, model.optimum), /distinct/);
});

test('optimum flags bracket the valley at threshold', () => {
  const model = makeEnergyModel(7);
  const map = landscapeMap(model, 0, 1, model.optimum, 64);
  const flags = optimumFlags(map, 0.05);
  assert.ok(flags.threshold > flags.optimum.energy);
  assert.ok(flags.left && flags.left.x <= flags.optimum.x);
  assert.ok(flags.right && flags.right.x >= flags.optimum.x);
  assert.ok(flags.below && flags.below.y <= flags.optimum.y);
  assert.ok(flags.above && flags.above.y >= flags.optimum.y);
});

test('GP posterior is certain at observed points, uncertain far away', () => {
  const gp = new GaussianProcess();
  const xs = [[0.2, 0.2], [0.8, 0.8], [0.2, 0.8], [0.8, 0.2]];
  const ys = xs.map(([x, y]) => (x - 0.5) ** 2 + (y - 0.5) ** 2);
  gp.fit(xs, ys);
  const atObserved = gp.predict([0.2, 0.2]);
  assert.ok(Math.abs(atObserved.mean - ys[0]) < 0.02, `mean ${atObserved.mean}`);
  assert.ok(atObserved.std < 0.05, `std ${atObserved.std}`);
  const far = gp.predict([0.5, 0.5]);
  assert.ok(far.std > atObserved.std);
});

test('expected improvement rewards low mean and high uncertainty', () => {
  assert.ok(expectedImprovement(0, 0.1, 1) > expectedImprovement(0.9, 0.1, 1));
  assert.ok(expectedImprovement(0.9, 1, 1) > expectedImprovement(0.9, 0.01, 1));
  assert.equal(expectedImprovement(2, 0, 1), 0);
});

test('Bayesian search beats same-budget random search on the landscape', () => {
  const model = makeEnergyModel(123);
  const evaluate = (x: number[]) => energyAt(model, x);
  const result = bayesianSearch(evaluate, 6, { seed: 5, budget: 60 });
  assert.equal(result.evaluations, 60);
  assert.equal(result.path.length, 60);
  for (let i = 1; i < result.path.length; i++) {
    assert.ok(result.path[i].bestEnergy <= result.path[i - 1].bestEnergy);
  }
  // Random baseline, same budget, deterministic.
  let s = 999;
  const rand = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  let randomBest = Infinity;
  for (let i = 0; i < 60; i++) {
    const x = Array.from({ length: 6 }, () => rand());
    randomBest = Math.min(randomBest, evaluate(x));
  }
  assert.ok(
    result.best.energy < randomBest,
    `bayesian ${result.best.energy} vs random ${randomBest}`,
  );
  assert.ok(result.best.energy < 0.5, `best ${result.best.energy}`);
});

test('Bayesian search is deterministic per seed', () => {
  const model = makeEnergyModel(9);
  const evaluate = (x: number[]) => energyAt(model, x);
  const a = bayesianSearch(evaluate, 6, { seed: 3, budget: 30 });
  const b = bayesianSearch(evaluate, 6, { seed: 3, budget: 30 });
  assert.deepEqual(a.best, b.best);
  assert.deepEqual(
    a.path.map((p) => p.energy),
    b.path.map((p) => p.energy),
  );
});

test('tunneling annealer escapes a ripple local minimum', () => {
  // 1D double well with ripples: local minima trap greedy descent.
  const evaluate = (x: number[]) =>
    (x[0] - 0.72) ** 2 + 0.06 * (1 - Math.cos(14 * Math.PI * (x[0] - 0.72)));
  const result = tunnelingAnneal(evaluate, [0.1], { seed: 11, steps: 600 });
  assert.ok(Math.abs(result.x[0] - 0.72) < 0.03, `x ${result.x[0]}`);
  assert.ok(result.energy < 0.01, `energy ${result.energy}`);
});

test('full pipeline tunes world parameters and derives a stable seed', () => {
  const result = optimizeWorldParameters(2026);
  assert.deepEqual(Object.keys(result.parameters), WORLD_PARAMETERS.map((d) => d.name));
  for (const v of Object.values(result.parameters)) assert.ok(v >= 0 && v <= 1);
  assert.ok(result.energy < 0.02, `energy ${result.energy}`);
  assert.equal(result.worldSeed, seedFromParameters(result.normalized));
  const again = optimizeWorldParameters(2026);
  assert.equal(again.worldSeed, result.worldSeed);
  assert.equal(again.energy, result.energy);
  const svg = landscapeSvg(result);
  assert.match(svg, /<svg/);
  assert.match(svg, /optimum flags/);
  assert.match(svg, /polyline/);
});
