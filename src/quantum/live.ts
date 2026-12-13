// quantum/live.ts - live world-quality evaluation for the optimizer.
// v3.18 tuned against a synthetic coupled energy landscape. This module
// closes that stated limit: every candidate parameter set generates an
// actual deterministic heightfield world, then measures traversal with
// the engine A* navigator, deterministic frame-cost work, and visual
// balance from the generated cells. The optimizer sees only the scalar
// energy; the certificate keeps every measured component visible.
import { findPath, navFromBlocked } from '../ai/nav.js';
import { fbm2, hash2, mulberry32 } from '../geo/rng.js';
import {
  bayesianSearch,
  denormalize,
  patternPolish,
  seedFromParameters,
  tunnelingAnneal,
  WORLD_PARAMETERS,
  type BayesianSearchResult,
} from './index.js';

export interface LiveWorldTargets {
  waterCoverage: number;
  vegetationCoverage: number;
  structureCoverage: number;
  lightWarmth: number;
  fogDensity: number;
  visualContrast: number;
  maxPathRatio: number;
  maxFrameMs: number;
}

export const DEFAULT_LIVE_TARGETS: LiveWorldTargets = {
  waterCoverage: 0.22,
  vegetationCoverage: 0.28,
  structureCoverage: 0.08,
  lightWarmth: 0.58,
  fogDensity: 0.28,
  visualContrast: 0.42,
  maxPathRatio: 1.35,
  maxFrameMs: 8,
};

export interface LiveWorld {
  seed: number;
  size: number;
  parameters: Record<string, number>;
  normalized: number[];
  heights: number[];
  water: Uint8Array;
  vegetation: Uint8Array;
  structures: Uint8Array;
  blocked: Uint8Array;
  path: [number, number][] | null;
}

export interface LiveWorldMetrics {
  energy: number;
  traversal: {
    reachable: boolean;
    pathLength: number;
    straightDistance: number;
    pathRatio: number;
    blockedCoverage: number;
  };
  frame: {
    /** Deterministic work-model estimate, not a hardware timing. */
    estimatedMs: number;
    terrainCells: number;
    vegetationInstances: number;
    structureInstances: number;
    visibleFraction: number;
    drawBatches: number;
  };
  visual: {
    waterCoverage: number;
    vegetationCoverage: number;
    structureCoverage: number;
    lightWarmth: number;
    fogDensity: number;
    contrast: number;
    heightRange: number;
    slopeMean: number;
  };
  penalties: Record<string, number>;
}

export interface LiveWorldEvaluation {
  world: LiveWorld;
  metrics: LiveWorldMetrics;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

function validateNormalized(x: number[]): void {
  if (x.length !== WORLD_PARAMETERS.length) {
    throw new Error(`live world needs ${WORLD_PARAMETERS.length} parameters`);
  }
  for (const v of x) {
    if (!Number.isFinite(v) || v < 0 || v > 1) {
      throw new Error('live world parameters must be finite values in [0,1]');
    }
  }
}

/**
 * Generate the measured world. Roughness changes relief and slope,
 * water level floods low cells, vegetation and structures occupy land,
 * and steep/water/structure cells block the same A* grid games use.
 */
export function generateLiveWorld(
  seed: number,
  normalized: number[],
  size = 40,
): LiveWorld {
  validateNormalized(normalized);
  if (!Number.isInteger(size) || size < 12 || size > 96) {
    throw new Error('live world size must be an integer in [12,96]');
  }
  const [roughness, waterLevel, vegetationDensity, structureDensity] = normalized;
  const parameters = denormalize(WORLD_PARAMETERS, normalized);
  const heights = new Array<number>(size * size);
  const water = new Uint8Array(size * size);
  const vegetation = new Uint8Array(size * size);
  const structures = new Uint8Array(size * size);
  const blocked = new Uint8Array(size * size);
  const waterThreshold = 0.18 + waterLevel * 0.58;
  const relief = 0.35 + roughness * 1.85;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const base = fbm2(x / 9, y / 9, seed, 4);
      const detail = fbm2(x / 3.1, y / 3.1, seed ^ 0x51ab, 3);
      // A shallow diagonal valley keeps traversal possible without
      // making it free: roughness and flooding can still close it.
      const valleyDistance = Math.abs(x - y) / size;
      const valley = Math.max(0, 0.16 - valleyDistance * 0.35);
      heights[i] = clamp01(0.5 + (base - 0.5) * relief + (detail - 0.5) * roughness * 0.28 - valley);
    }
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const h = heights[i];
      const east = heights[y * size + Math.min(size - 1, x + 1)];
      const south = heights[Math.min(size - 1, y + 1) * size + x];
      const slope = Math.max(Math.abs(east - h), Math.abs(south - h));
      water[i] = h < waterThreshold ? 1 : 0;

      if (!water[i]) {
        const vegNoise = hash2(x, y, seed ^ 0x766567);
        vegetation[i] = vegNoise < vegetationDensity * 0.72 && slope < 0.16 ? 1 : 0;
        const structureNoise = fbm2(x / 5, y / 5, seed ^ 0x737472, 2);
        const structureHash = hash2(x, y, seed ^ 0x627569);
        structures[i] =
          structureNoise > 1 - structureDensity * 0.34 &&
          structureHash < 0.42 + structureDensity * 0.45 &&
          slope < 0.12
            ? 1
            : 0;
        if (structures[i]) vegetation[i] = 0;
      }
      blocked[i] = water[i] || structures[i] || slope > 0.19 ? 1 : 0;
    }
  }

  // Spawn and goal pads are always clear, as in a playable level.
  for (const [cx, cy] of [[2, 2], [size - 3, size - 3]] as const) {
    for (let y = cy - 1; y <= cy + 1; y++) {
      for (let x = cx - 1; x <= cx + 1; x++) {
        const i = y * size + x;
        blocked[i] = 0;
        water[i] = 0;
        structures[i] = 0;
      }
    }
  }

  const blockedCells: [number, number][] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (blocked[y * size + x]) blockedCells.push([x, y]);
    }
  }
  const nav = navFromBlocked(size, size, 1, blockedCells);
  const path = findPath(nav, [2.5, 2.5], [size - 2.5, size - 2.5]);

  return {
    seed,
    size,
    parameters,
    normalized: normalized.slice(),
    heights,
    water,
    vegetation,
    structures,
    blocked,
    path,
  };
}

function pathLength(path: [number, number][] | null): number {
  if (!path || path.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < path.length; i++) {
    total += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
  }
  return total;
}

const squaredDeviation = (value: number, target: number, scale: number) =>
  ((value - target) / scale) ** 2;

/** Measure a generated world and reduce it to optimizer energy. */
export function evaluateLiveWorld(
  seed: number,
  normalized: number[],
  options: { size?: number; targets?: Partial<LiveWorldTargets> } = {},
): LiveWorldEvaluation {
  const targets = { ...DEFAULT_LIVE_TARGETS, ...options.targets };
  const world = generateLiveWorld(seed, normalized, options.size ?? 40);
  const cells = world.size * world.size;
  let waterCount = 0;
  let vegetationCount = 0;
  let structureCount = 0;
  let blockedCount = 0;
  let heightSum = 0;
  let heightSqSum = 0;
  let slopeSum = 0;
  let minHeight = Infinity;
  let maxHeight = -Infinity;

  for (let y = 0; y < world.size; y++) {
    for (let x = 0; x < world.size; x++) {
      const i = y * world.size + x;
      const h = world.heights[i];
      waterCount += world.water[i];
      vegetationCount += world.vegetation[i];
      structureCount += world.structures[i];
      blockedCount += world.blocked[i];
      heightSum += h;
      heightSqSum += h * h;
      minHeight = Math.min(minHeight, h);
      maxHeight = Math.max(maxHeight, h);
      const east = world.heights[y * world.size + Math.min(world.size - 1, x + 1)];
      const south = world.heights[Math.min(world.size - 1, y + 1) * world.size + x];
      slopeSum += Math.max(Math.abs(east - h), Math.abs(south - h));
    }
  }

  const meanHeight = heightSum / cells;
  const heightStd = Math.sqrt(Math.max(0, heightSqSum / cells - meanHeight ** 2));
  const waterCoverage = waterCount / cells;
  const vegetationCoverage = vegetationCount / cells;
  const structureCoverage = structureCount / cells;
  const blockedCoverage = blockedCount / cells;
  const contrast = clamp01(
    heightStd * 1.7 +
      Math.abs(waterCoverage - vegetationCoverage) * 0.22 +
      structureCoverage * 0.55 -
      normalized[5] * 0.16,
  );
  const straightDistance = Math.hypot(world.size - 5, world.size - 5);
  const length = pathLength(world.path);
  const reachable = world.path !== null;
  const pathRatio = reachable ? length / straightDistance : Infinity;

  // Deterministic frame-work model. Fog culls distant instances, while
  // dense vegetation/structures add instance and shadow work. This is
  // an estimate for tuning; hardware timing remains a device proof.
  const visibleFraction = clamp01(1 - normalized[5] * 0.58);
  const visibleVegetation = Math.round(vegetationCount * visibleFraction);
  const visibleStructures = Math.round(structureCount * visibleFraction);
  const drawBatches = 5 + Math.ceil(visibleVegetation / 180) + Math.ceil(visibleStructures / 90);
  const estimatedMs =
    0.55 +
    cells * 0.00042 +
    visibleVegetation * 0.0048 +
    visibleStructures * 0.011 +
    drawBatches * 0.035 +
    normalized[0] * 0.35;

  const penalties: Record<string, number> = {
    traversal: reachable
      ? Math.max(0, pathRatio - targets.maxPathRatio) ** 2 * 5
      : 8,
    blocked: Math.max(0, blockedCoverage - 0.48) ** 2 * 8,
    frame: Math.max(0, estimatedMs - targets.maxFrameMs) ** 2 * 0.35,
    water: squaredDeviation(waterCoverage, targets.waterCoverage, 0.16),
    vegetation: squaredDeviation(
      vegetationCoverage,
      targets.vegetationCoverage,
      0.16,
    ),
    structures: squaredDeviation(
      structureCoverage,
      targets.structureCoverage,
      0.08,
    ),
    warmth: squaredDeviation(normalized[4], targets.lightWarmth, 0.28),
    fog: squaredDeviation(normalized[5], targets.fogDensity, 0.28),
    contrast: squaredDeviation(contrast, targets.visualContrast, 0.2),
  };
  const energy = Object.values(penalties).reduce((sum, v) => sum + v, 0);

  return {
    world,
    metrics: {
      energy,
      traversal: {
        reachable,
        pathLength: length,
        straightDistance,
        pathRatio,
        blockedCoverage,
      },
      frame: {
        estimatedMs,
        terrainCells: cells,
        vegetationInstances: visibleVegetation,
        structureInstances: visibleStructures,
        visibleFraction,
        drawBatches,
      },
      visual: {
        waterCoverage,
        vegetationCoverage,
        structureCoverage,
        lightWarmth: normalized[4],
        fogDensity: normalized[5],
        contrast,
        heightRange: maxHeight - minHeight,
        slopeMean: slopeSum / cells,
      },
      penalties,
    },
  };
}

export interface LiveWorldOptimization {
  format: 'ppe-live-world-optimization/1';
  seed: number;
  parameters: Record<string, number>;
  normalized: number[];
  worldSeed: number;
  energy: number;
  metrics: LiveWorldMetrics;
  baseline: { normalized: number[]; energy: number; metrics: LiveWorldMetrics };
  randomBaseline: { evaluations: number; energy: number; normalized: number[] };
  search: BayesianSearchResult;
  anneal: { acceptedUphill: number; evaluations: number };
  evaluations: number;
  targets: LiveWorldTargets;
}

/**
 * Tune parameters against generated-world measurements, not the
 * synthetic landscape. Bayesian search finds the basin, tunneling
 * anneal crosses local barriers, pattern polish closes locally.
 */
export function optimizeLiveWorld(
  seed: number,
  options: {
    budget?: number;
    size?: number;
    targets?: Partial<LiveWorldTargets>;
  } = {},
): LiveWorldOptimization {
  const budget = options.budget ?? 48;
  const size = options.size ?? 40;
  const targets = { ...DEFAULT_LIVE_TARGETS, ...options.targets };
  let evaluations = 0;
  const evaluate = (x: number[]) => {
    evaluations++;
    return evaluateLiveWorld(seed, x, { size, targets }).metrics.energy;
  };

  const baselineNormalized = new Array(WORLD_PARAMETERS.length).fill(0.5);
  const baselineEvaluation = evaluateLiveWorld(seed, baselineNormalized, { size, targets });

  const rng = mulberry32((seed ^ 0x72616e64) >>> 0);
  let randomBest = { normalized: baselineNormalized.slice(), energy: Infinity };
  for (let i = 0; i < budget; i++) {
    const x = Array.from({ length: WORLD_PARAMETERS.length }, () => rng());
    const energy = evaluate(x);
    if (energy < randomBest.energy) randomBest = { normalized: x, energy };
  }

  const search = bayesianSearch(evaluate, WORLD_PARAMETERS.length, { seed, budget });
  const annealed = tunnelingAnneal(evaluate, search.best.x, {
    seed: seed ^ 0x9e3779b9,
    steps: 260,
  });
  const polished = patternPolish(evaluate, annealed.x, { startStep: 0.12 });
  const finalEvaluation = evaluateLiveWorld(seed, polished.x, { size, targets });

  return {
    format: 'ppe-live-world-optimization/1',
    seed,
    parameters: denormalize(WORLD_PARAMETERS, polished.x),
    normalized: polished.x,
    worldSeed: seedFromParameters(polished.x),
    energy: finalEvaluation.metrics.energy,
    metrics: finalEvaluation.metrics,
    baseline: {
      normalized: baselineNormalized,
      energy: baselineEvaluation.metrics.energy,
      metrics: baselineEvaluation.metrics,
    },
    randomBaseline: {
      evaluations: budget,
      energy: randomBest.energy,
      normalized: randomBest.normalized,
    },
    search,
    anneal: {
      acceptedUphill: annealed.acceptedUphill,
      evaluations: annealed.evaluations + polished.evaluations,
    },
    evaluations,
    targets,
  };
}

/** Standalone SVG of the tuned generated world and its A* route. */
export function liveWorldSvg(
  evaluation: LiveWorldEvaluation,
  width = 720,
  height = 720,
): string {
  const { world, metrics } = evaluation;
  const cellW = width / world.size;
  const cellH = height / world.size;
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<rect width="${width}" height="${height}" fill="#07111f"/>`,
  ];
  for (let y = 0; y < world.size; y++) {
    for (let x = 0; x < world.size; x++) {
      const i = y * world.size + x;
      const h = world.heights[i];
      let fill: string;
      if (world.water[i]) fill = `rgb(24,${90 + Math.round(h * 70)},${150 + Math.round(h * 80)})`;
      else if (world.structures[i]) fill = '#f59e0b';
      else if (world.vegetation[i]) fill = `rgb(${28 + Math.round(h * 35)},${105 + Math.round(h * 70)},58)`;
      else fill = `rgb(${72 + Math.round(h * 105)},${58 + Math.round(h * 72)},${42 + Math.round(h * 45)})`;
      parts.push(
        `<rect x="${(x * cellW).toFixed(1)}" y="${(y * cellH).toFixed(1)}" width="${(cellW + 0.5).toFixed(1)}" height="${(cellH + 0.5).toFixed(1)}" fill="${fill}"/>`,
      );
    }
  }
  if (world.path) {
    const points = world.path
      .map(([x, y]) => `${(x * cellW).toFixed(1)},${(y * cellH).toFixed(1)}`)
      .join(' ');
    parts.push(
      `<polyline points="${points}" fill="none" stroke="#ffffff" stroke-width="4" stroke-linejoin="round"/>`,
    );
  }
  parts.push(
    `<circle cx="${2.5 * cellW}" cy="${2.5 * cellH}" r="8" fill="#34d399"/>`,
    `<circle cx="${(world.size - 2.5) * cellW}" cy="${(world.size - 2.5) * cellH}" r="8" fill="#fb7185"/>`,
    `<rect x="12" y="12" width="430" height="54" rx="8" fill="rgba(7,17,31,0.82)"/>`,
    `<text x="24" y="36" fill="#e5e7eb" font-family="system-ui" font-size="16">Live generated world, measured traversal route</text>`,
    `<text x="24" y="57" fill="#8be9c9" font-family="system-ui" font-size="13">energy ${metrics.energy.toFixed(4)} path ratio ${metrics.traversal.pathRatio.toFixed(3)} frame estimate ${metrics.frame.estimatedMs.toFixed(2)} ms</text>`,
    '</svg>',
  );
  return parts.join('\n');
}
