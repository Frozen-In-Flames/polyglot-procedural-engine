import { writeFileSync } from 'node:fs';
import {
  evaluateLiveWorld,
  liveWorldSvg,
  optimizeLiveWorld,
} from '../../dist/quantum/live.js';

const seeds = [2026, 123, 42, 7, 99, 555];
const rows = [];
let hero = null;
for (const seed of seeds) {
  const result = optimizeLiveWorld(seed, { budget: 48, size: 40 });
  if (seed === 2026) hero = result;
  rows.push({
    seed,
    evaluations: result.evaluations,
    energy: result.energy,
    centerEnergy: result.baseline.energy,
    randomBestEnergy: result.randomBaseline.energy,
    reachable: result.metrics.traversal.reachable,
    pathRatio: result.metrics.traversal.pathRatio,
    frameEstimateMs: result.metrics.frame.estimatedMs,
    waterCoverage: result.metrics.visual.waterCoverage,
    vegetationCoverage: result.metrics.visual.vegetationCoverage,
    structureCoverage: result.metrics.visual.structureCoverage,
    contrast: result.metrics.visual.contrast,
    parameters: result.parameters,
    worldSeed: result.worldSeed,
  });
  console.log(seed, result.energy, result.baseline.energy, result.randomBaseline.energy);
}

const measured = {
  format: 'ppe-live-quality-proof/1',
  date: '2026-12-13',
  method:
    'Bayesian search, tunneling anneal, and pattern polish where every evaluation generates a deterministic heightfield world and measures A* traversal, deterministic frame work, and visual balance',
  frameNote:
    'Frame milliseconds are a deterministic work-model estimate for tuning, not a hardware timing.',
  rows,
};
writeFileSync(new URL('./measured.json', import.meta.url), JSON.stringify(measured, null, 2) + '\n');
const evaluation = evaluateLiveWorld(hero.seed, hero.normalized, { size: 40 });
writeFileSync(new URL('./live-world.svg', import.meta.url), liveWorldSvg(evaluation) + '\n');
