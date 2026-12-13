import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateLiveWorld,
  generateLiveWorld,
  liveWorldSvg,
  optimizeLiveWorld,
} from '../src/quantum/live.js';

test('live world generation is deterministic and parameter-driven', () => {
  const a = generateLiveWorld(2026, [0.4, 0.35, 0.6, 0.3, 0.58, 0.28], 32);
  const b = generateLiveWorld(2026, [0.4, 0.35, 0.6, 0.3, 0.58, 0.28], 32);
  assert.deepEqual(a.heights, b.heights);
  assert.deepEqual([...a.blocked], [...b.blocked]);
  const flooded = generateLiveWorld(2026, [0.4, 1, 0.6, 0.3, 0.58, 0.28], 32);
  const water = (w: typeof a) => w.water.reduce((s, v) => s + v, 0);
  assert.ok(water(flooded) > water(a));
  assert.throws(() => generateLiveWorld(1, [0.5]), /parameters/);
  assert.throws(
    () => generateLiveWorld(1, [0.5, 0.5, 0.5, 0.5, 0.5, 2]),
    /\[0,1\]/,
  );
});

test('live metrics measure traversal, frame work, and visual balance', () => {
  const result = evaluateLiveWorld(2026, [0.42, 0.38, 0.62, 0.34, 0.58, 0.28]);
  const m = result.metrics;
  assert.ok(Number.isFinite(m.energy));
  assert.equal(m.frame.terrainCells, 1600);
  assert.ok(m.frame.estimatedMs > 0);
  assert.ok(m.visual.waterCoverage >= 0 && m.visual.waterCoverage <= 1);
  assert.ok(m.visual.vegetationCoverage >= 0 && m.visual.vegetationCoverage <= 1);
  assert.ok(m.visual.structureCoverage >= 0 && m.visual.structureCoverage <= 1);
  assert.ok(m.visual.contrast >= 0 && m.visual.contrast <= 1);
  if (m.traversal.reachable) {
    assert.ok(m.traversal.pathLength >= m.traversal.straightDistance);
    assert.ok(m.traversal.pathRatio >= 1);
  } else {
    assert.equal(m.penalties.traversal, 8);
  }
  const svg = liveWorldSvg(result);
  assert.match(svg, /Live generated world/);
  assert.match(svg, /frame estimate/);
});

test('optimizer tunes against generated worlds and beats baselines', () => {
  const result = optimizeLiveWorld(2026, { budget: 36, size: 32 });
  assert.equal(result.format, 'ppe-live-world-optimization/1');
  assert.ok(result.metrics.traversal.reachable, 'tuned world must be traversable');
  assert.ok(
    result.energy < result.baseline.energy,
    `optimized ${result.energy} vs center ${result.baseline.energy}`,
  );
  assert.ok(
    result.energy < result.randomBaseline.energy,
    `optimized ${result.energy} vs random ${result.randomBaseline.energy}`,
  );
  assert.ok(result.evaluations > result.randomBaseline.evaluations);
  for (const v of result.normalized) assert.ok(v >= 0 && v <= 1);
});

test('live optimization is deterministic per seed', () => {
  const a = optimizeLiveWorld(77, { budget: 24, size: 28 });
  const b = optimizeLiveWorld(77, { budget: 24, size: 28 });
  assert.deepEqual(a.normalized, b.normalized);
  assert.equal(a.energy, b.energy);
  assert.equal(a.worldSeed, b.worldSeed);
});
