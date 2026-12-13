// quantum/index.ts - quantum-inspired optimization for seed and world
// parameters, adapted from the method proven in Aries Hilton's AQL work
// (MPS/TEBD Bayesian quantum control on IBM Quantum hardware): map the
// energy landscape, run a Bayesian search path across it, and bracket
// the optimum with flags. This module is original classical code. It
// borrows the optimization geometry, not any vendor runtime: no IBM,
// Qiskit, or third-party dependency, and no claim of quantum speedup.
// The honest label is quantum-inspired: an Ising-style coupled energy
// function, a Gaussian-process surrogate with expected-improvement
// acquisition, and a tunneling-acceptance annealer whose uphill moves
// decay with barrier width the way transverse-field annealing decays
// with barrier area.
import { mulberry32 } from '../geo/rng.js';

export interface ParameterDim {
  name: string;
  min: number;
  max: number;
}

/** Default world-parameter space the optimizer tunes. */
export const WORLD_PARAMETERS: ParameterDim[] = [
  { name: 'terrainRoughness', min: 0, max: 1 },
  { name: 'waterLevel', min: 0, max: 1 },
  { name: 'vegetationDensity', min: 0, max: 1 },
  { name: 'structureDensity', min: 0, max: 1 },
  { name: 'lightWarmth', min: 0, max: 1 },
  { name: 'fogDensity', min: 0, max: 1 },
];

export interface EnergyModel {
  dims: ParameterDim[];
  /** Ideal point in normalized [0,1]^d coordinates. */
  optimum: number[];
  weights: number[];
  /** Symmetric coupling matrix (Ising-style interaction terms). */
  couplings: number[][];
  rippleAmplitude: number;
  rippleFrequency: number;
  seed: number;
}

/**
 * Build a deterministic coupled energy landscape from a seed. The
 * landscape is a weighted quadratic well around a hidden optimum plus
 * pairwise coupling terms and sinusoidal ripples, so it has genuine
 * local minima a naive hill-climber gets trapped in. Lower is better.
 * This stands in for any expensive world-quality evaluation: the
 * optimizer only ever sees energy values, never the optimum.
 */
export function makeEnergyModel(seed: number, dims: ParameterDim[] = WORLD_PARAMETERS): EnergyModel {
  const rng = mulberry32(seed >>> 0);
  const d = dims.length;
  const optimum = Array.from({ length: d }, () => 0.15 + 0.7 * rng());
  const weights = Array.from({ length: d }, () => 0.6 + 1.4 * rng());
  const couplings: number[][] = Array.from({ length: d }, () => new Array<number>(d).fill(0));
  for (let i = 0; i < d; i++) {
    for (let j = i + 1; j < d; j++) {
      const c = (rng() - 0.5) * 1.6;
      couplings[i][j] = c;
      couplings[j][i] = c;
    }
  }
  return {
    dims,
    optimum,
    weights,
    couplings,
    rippleAmplitude: 0.08,
    rippleFrequency: 9,
    seed,
  };
}

/** Energy at normalized coordinates x in [0,1]^d. Lower is better. */
export function energyAt(model: EnergyModel, x: number[]): number {
  const d = model.dims.length;
  let e = 0;
  for (let i = 0; i < d; i++) {
    const di = x[i] - model.optimum[i];
    e += model.weights[i] * di * di;
    e += model.rippleAmplitude * (1 - Math.cos(model.rippleFrequency * Math.PI * di));
    for (let j = i + 1; j < d; j++) {
      e += model.couplings[i][j] * di * (x[j] - model.optimum[j]);
    }
  }
  return e;
}

/** Map normalized coordinates to named world parameter values. */
export function denormalize(dims: ParameterDim[], x: number[]): Record<string, number> {
  const out: Record<string, number> = {};
  dims.forEach((dim, i) => {
    out[dim.name] = dim.min + x[i] * (dim.max - dim.min);
  });
  return out;
}

/** Deterministic integer world seed derived from optimized parameters. */
export function seedFromParameters(x: number[]): number {
  let h = 0x811c9dc5;
  for (const v of x) {
    const q = Math.round(v * 1e6);
    h ^= q & 0xffff;
    h = Math.imul(h, 0x01000193);
    h ^= (q >>> 16) & 0xffff;
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export interface LandscapeMap {
  dimX: number;
  dimY: number;
  resolution: number;
  /** Row-major energies, resolution x resolution. */
  grid: number[];
  min: number;
  max: number;
  /** Grid coordinates of the lowest cell. */
  argmin: { gx: number; gy: number; x: number; y: number; energy: number };
}

/**
 * Sample a 2D slice of the landscape over two dimensions, holding the
 * rest at `fixed`. This is the map the AQL visualization drew: the
 * valley structure made visible before searching it.
 */
export function landscapeMap(
  model: EnergyModel,
  dimX: number,
  dimY: number,
  fixed: number[],
  resolution = 48,
): LandscapeMap {
  if (dimX === dimY) throw new Error('landscapeMap needs two distinct dimensions');
  const grid = new Array<number>(resolution * resolution);
  let min = Infinity;
  let max = -Infinity;
  let argmin = { gx: 0, gy: 0, x: 0, y: 0, energy: Infinity };
  const x = fixed.slice();
  for (let gy = 0; gy < resolution; gy++) {
    for (let gx = 0; gx < resolution; gx++) {
      x[dimX] = gx / (resolution - 1);
      x[dimY] = gy / (resolution - 1);
      const e = energyAt(model, x);
      grid[gy * resolution + gx] = e;
      if (e < min) min = e;
      if (e > max) max = e;
      if (e < argmin.energy) argmin = { gx, gy, x: x[dimX], y: x[dimY], energy: e };
    }
  }
  return { dimX, dimY, resolution, grid, min, max, argmin };
}

export interface OptimumFlags {
  /** Threshold energy the flags bracket at. */
  threshold: number;
  /** Lowest-energy point found on the slice. */
  optimum: { x: number; y: number; energy: number };
  /** Flag positions where energy crosses the threshold around the optimum. */
  left: { x: number; y: number } | null;
  right: { x: number; y: number } | null;
  below: { x: number; y: number } | null;
  above: { x: number; y: number } | null;
}

/**
 * Bracket the optimum with flags, as in the AQL map: walk outward from
 * the best cell along each axis until energy rises past a threshold
 * above the minimum. The flag span is the width of the valley a creator
 * can move inside without leaving the good region.
 */
export function optimumFlags(map: LandscapeMap, riseAboveMin = 0.05): OptimumFlags {
  const { resolution, grid, argmin } = map;
  const threshold = argmin.energy + riseAboveMin;
  const at = (gx: number, gy: number) => grid[gy * resolution + gx];
  const toXY = (gx: number, gy: number) => ({
    x: gx / (resolution - 1),
    y: gy / (resolution - 1),
  });
  const walk = (dx: number, dy: number): { x: number; y: number } | null => {
    let gx = argmin.gx;
    let gy = argmin.gy;
    for (;;) {
      const nx = gx + dx;
      const ny = gy + dy;
      if (nx < 0 || ny < 0 || nx >= resolution || ny >= resolution) return null;
      if (at(nx, ny) > threshold) return toXY(gx, gy);
      gx = nx;
      gy = ny;
    }
  };
  return {
    threshold,
    optimum: { x: argmin.x, y: argmin.y, energy: argmin.energy },
    left: walk(-1, 0),
    right: walk(1, 0),
    below: walk(0, -1),
    above: walk(0, 1),
  };
}

// --- Gaussian-process surrogate with expected improvement ---------------

function cholesky(a: number[][]): number[][] {
  const n = a.length;
  const l: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = a[i][j];
      for (let k = 0; k < j; k++) s -= l[i][k] * l[j][k];
      if (i === j) {
        l[i][j] = Math.sqrt(Math.max(s, 1e-12));
      } else {
        l[i][j] = s / l[j][j];
      }
    }
  }
  return l;
}

function solveLower(l: number[][], b: number[]): number[] {
  const n = l.length;
  const x = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    let s = b[i];
    for (let k = 0; k < i; k++) s -= l[i][k] * x[k];
    x[i] = s / l[i][i];
  }
  return x;
}

function solveUpperFromLower(l: number[][], b: number[]): number[] {
  const n = l.length;
  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = b[i];
    for (let k = i + 1; k < n; k++) s -= l[k][i] * x[k];
    x[i] = s / l[i][i];
  }
  return x;
}

export class GaussianProcess {
  private xs: number[][] = [];
  private ys: number[] = [];
  private meanY = 0;
  private stdY = 1;
  private chol: number[][] = [];
  private alpha: number[] = [];

  constructor(
    private lengthScale = 0.55,
    private signalVariance = 1,
    private noiseVariance = 1e-6,
  ) {}

  private kernel(a: number[], b: number[]): number {
    let sq = 0;
    for (let i = 0; i < a.length; i++) {
      const d = (a[i] - b[i]) / this.lengthScale;
      sq += d * d;
    }
    return this.signalVariance * Math.exp(-0.5 * sq);
  }

  fit(xs: number[][], ys: number[]): void {
    this.xs = xs.map((x) => x.slice());
    this.meanY = ys.reduce((s, v) => s + v, 0) / ys.length;
    const variance = ys.reduce((s, v) => s + (v - this.meanY) ** 2, 0) / ys.length;
    this.stdY = Math.sqrt(variance) || 1;
    this.ys = ys.map((v) => (v - this.meanY) / this.stdY);
    const n = xs.length;
    const k: number[][] = Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) =>
        this.kernel(xs[i], xs[j]) + (i === j ? this.noiseVariance : 0),
      ),
    );
    this.chol = cholesky(k);
    this.alpha = solveUpperFromLower(this.chol, solveLower(this.chol, this.ys));
  }

  predict(x: number[]): { mean: number; std: number } {
    const ks = this.xs.map((xi) => this.kernel(xi, x));
    const meanStd = ks.reduce((s, v, i) => s + v * this.alpha[i], 0);
    const v = solveLower(this.chol, ks);
    const varStd = Math.max(
      this.signalVariance - v.reduce((s, t) => s + t * t, 0),
      0,
    );
    return {
      mean: this.meanY + meanStd * this.stdY,
      std: Math.sqrt(varStd) * this.stdY,
    };
  }
}

function normalCdf(z: number): number {
  return 0.5 * (1 + erf(z / Math.SQRT2));
}

function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
      t *
      Math.exp(-ax * ax);
  return sign * y;
}

/** Expected improvement over the best observed energy (minimization). */
export function expectedImprovement(mean: number, std: number, best: number): number {
  if (std <= 1e-12) return Math.max(best - mean, 0);
  const z = (best - mean) / std;
  const pdf = Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
  return (best - mean) * normalCdf(z) + std * pdf;
}

export interface SearchStep {
  iteration: number;
  x: number[];
  energy: number;
  bestEnergy: number;
  /** Acquisition value that selected this point (0 for seed points). */
  acquisition: number;
}

export interface BayesianSearchResult {
  path: SearchStep[];
  best: { x: number[]; energy: number };
  evaluations: number;
}

/**
 * Bayesian search across the landscape: seed with a Latin-hypercube
 * design, then repeatedly fit the GP surrogate and evaluate the point
 * of maximum expected improvement among seeded candidates. The returned
 * path is the search trajectory drawn on the AQL map.
 */
export function bayesianSearch(
  evaluate: (x: number[]) => number,
  dimensions: number,
  options: { seed?: number; budget?: number; seedPoints?: number; candidates?: number } = {},
): BayesianSearchResult {
  const seed = options.seed ?? 1;
  const budget = options.budget ?? 60;
  const seedPoints = Math.min(options.seedPoints ?? 8, budget);
  const candidates = options.candidates ?? 512;
  const rng = mulberry32(seed >>> 0);

  // Latin hypercube seed design.
  const perms: number[][] = [];
  for (let d = 0; d < dimensions; d++) {
    const perm = Array.from({ length: seedPoints }, (_, i) => i);
    for (let i = seedPoints - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [perm[i], perm[j]] = [perm[j], perm[i]];
    }
    perms.push(perm);
  }

  const path: SearchStep[] = [];
  const xs: number[][] = [];
  const ys: number[] = [];
  let best = { x: [] as number[], energy: Infinity };

  const record = (x: number[], acquisition: number) => {
    const energy = evaluate(x);
    xs.push(x.slice());
    ys.push(energy);
    if (energy < best.energy) best = { x: x.slice(), energy };
    path.push({
      iteration: path.length,
      x: x.slice(),
      energy,
      bestEnergy: best.energy,
      acquisition,
    });
  };

  for (let i = 0; i < seedPoints; i++) {
    const x = perms.map((perm) => (perm[i] + rng()) / seedPoints);
    record(x, 0);
  }

  const gp = new GaussianProcess();
  while (path.length < budget) {
    gp.fit(xs, ys);
    let bestCandidate: number[] | null = null;
    let bestAcquisition = -Infinity;
    for (let c = 0; c < candidates; c++) {
      // Mix global candidates with local perturbations of the incumbent.
      const x =
        c % 3 === 0
          ? best.x.map((v) => Math.min(1, Math.max(0, v + (rng() - 0.5) * 0.25)))
          : Array.from({ length: dimensions }, () => rng());
      const { mean, std } = gp.predict(x);
      const ei = expectedImprovement(mean, std, best.energy);
      if (ei > bestAcquisition) {
        bestAcquisition = ei;
        bestCandidate = x;
      }
    }
    record(bestCandidate as number[], bestAcquisition);
  }

  return { path, best, evaluations: path.length };
}

/**
 * Tunneling-acceptance annealer: quantum-inspired refinement. Uphill
 * moves are accepted with probability exp(-barrierHeight * barrierWidth
 * / temperature), so narrow barriers between nearby valleys are crossed
 * more readily than wide ones at the same height, mirroring transverse
 * field annealing. Classical code, deterministic per seed.
 */
export function tunnelingAnneal(
  evaluate: (x: number[]) => number,
  start: number[],
  options: { seed?: number; steps?: number; startTemperature?: number } = {},
): { x: number[]; energy: number; acceptedUphill: number; evaluations: number } {
  const rng = mulberry32((options.seed ?? 7) >>> 0);
  const steps = options.steps ?? 400;
  const t0 = options.startTemperature ?? 0.08;
  let current = start.slice();
  let currentEnergy = evaluate(current);
  let best = { x: current.slice(), energy: currentEnergy };
  let acceptedUphill = 0;
  let evaluations = 1;
  for (let s = 0; s < steps; s++) {
    const temperature = t0 * (1 - s / steps) + 1e-4;
    const scale = 0.18 * (1 - s / steps) + 0.01;
    const proposal = current.map((v) =>
      Math.min(1, Math.max(0, v + (rng() - 0.5) * 2 * scale)),
    );
    const proposalEnergy = evaluate(proposal);
    evaluations++;
    const delta = proposalEnergy - currentEnergy;
    if (delta <= 0) {
      current = proposal;
      currentEnergy = proposalEnergy;
    } else {
      const width = Math.hypot(...proposal.map((v, i) => v - current[i]));
      const p = Math.exp((-delta * Math.max(width, 0.02)) / temperature);
      if (rng() < p) {
        current = proposal;
        currentEnergy = proposalEnergy;
        acceptedUphill++;
      }
    }
    if (currentEnergy < best.energy) best = { x: current.slice(), energy: currentEnergy };
  }
  return { ...best, acceptedUphill, evaluations };
}


/**
 * Pattern-search polish: deterministic coordinate descent with a
 * shrinking step, the local convergence stage after global search.
 */
export function patternPolish(
  evaluate: (x: number[]) => number,
  start: number[],
  options: { startStep?: number; minStep?: number } = {},
): { x: number[]; energy: number; evaluations: number } {
  let x = start.slice();
  let energy = evaluate(x);
  let evaluations = 1;
  let step = options.startStep ?? 0.2;
  const minStep = options.minStep ?? 1e-4;
  while (step > minStep) {
    let improved = true;
    while (improved) {
      improved = false;
      for (let d = 0; d < x.length; d++) {
        for (const dir of [-1, 1]) {
          const y = x.slice();
          y[d] = Math.min(1, Math.max(0, y[d] + dir * step));
          if (y[d] === x[d]) continue;
          const ey = evaluate(y);
          evaluations++;
          if (ey < energy) {
            x = y;
            energy = ey;
            improved = true;
          }
        }
      }
    }
    step /= 2;
  }
  return { x, energy, evaluations };
}

export interface WorldOptimization {
  seed: number;
  parameters: Record<string, number>;
  normalized: number[];
  energy: number;
  worldSeed: number;
  search: BayesianSearchResult;
  anneal: { acceptedUphill: number; evaluations: number };
  map: LandscapeMap;
  flags: OptimumFlags;
}

/**
 * Full pipeline: Bayesian search over world parameters, tunneling
 * anneal refinement, then the landscape map and optimum flags on the
 * two most sensitive dimensions. One call turns a seed into tuned
 * world parameters with the whole search recorded as proof.
 */
export function optimizeWorldParameters(
  seed: number,
  options: { budget?: number; dims?: ParameterDim[] } = {},
): WorldOptimization {
  const dims = options.dims ?? WORLD_PARAMETERS;
  const model = makeEnergyModel(seed, dims);
  const evaluate = (x: number[]) => energyAt(model, x);
  const search = bayesianSearch(evaluate, dims.length, {
    seed,
    budget: options.budget ?? 60,
  });
  const annealed = tunnelingAnneal(evaluate, search.best.x, { seed: seed ^ 0x9e3779b9, steps: 1200 });
  const polished = patternPolish(evaluate, annealed.x);
  const normalized = polished.x;
  // Map the two dimensions with the largest weights.
  const order = model.weights
    .map((w, i) => ({ w, i }))
    .sort((a, b) => b.w - a.w)
    .map((o) => o.i);
  const map = landscapeMap(model, order[0], order[1], normalized, 56);
  const flags = optimumFlags(map);
  return {
    seed,
    parameters: denormalize(dims, normalized),
    normalized,
    energy: polished.energy,
    worldSeed: seedFromParameters(normalized),
    search,
    anneal: { acceptedUphill: annealed.acceptedUphill, evaluations: annealed.evaluations + polished.evaluations },
    map,
    flags,
  };
}

/**
 * Render the landscape map, Bayesian search path, and optimum flags as
 * a standalone SVG string. Ice-to-fire palette: deep blue valleys,
 * ember ridges, path in white, flags bracketing the optimum.
 */
export function landscapeSvg(
  result: WorldOptimization,
  width = 640,
  height = 640,
): string {
  const { map, flags } = result;
  const res = map.resolution;
  const cellW = width / res;
  const cellH = height / res;
  const span = map.max - map.min || 1;
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<rect width="${width}" height="${height}" fill="#07111f"/>`,
  ];
  for (let gy = 0; gy < res; gy++) {
    for (let gx = 0; gx < res; gx++) {
      const t = (map.grid[gy * res + gx] - map.min) / span;
      const r = Math.round(20 + 235 * Math.pow(t, 1.6));
      const g = Math.round(60 + 90 * Math.sin(Math.PI * Math.min(t * 1.4, 1)));
      const b = Math.round(160 * Math.pow(1 - t, 1.4) + 20);
      parts.push(
        `<rect x="${(gx * cellW).toFixed(1)}" y="${(height - (gy + 1) * cellH).toFixed(1)}" width="${(cellW + 0.6).toFixed(1)}" height="${(cellH + 0.6).toFixed(1)}" fill="rgb(${r},${g},${b})"/>`,
      );
    }
  }
  const px = (x: number) => (x * width).toFixed(1);
  const py = (y: number) => (height - y * height).toFixed(1);
  const pathPoints = result.search.path
    .map((s) => `${px(s.x[map.dimX])},${py(s.x[map.dimY])}`)
    .join(' ');
  parts.push(
    `<polyline points="${pathPoints}" fill="none" stroke="#ffffff" stroke-width="1.6" stroke-opacity="0.85"/>`,
  );
  for (const s of result.search.path) {
    parts.push(
      `<circle cx="${px(s.x[map.dimX])}" cy="${py(s.x[map.dimY])}" r="2.4" fill="#ffffff" fill-opacity="0.8"/>`,
    );
  }
  const flag = (p: { x: number; y: number } | null, label: string) => {
    if (!p) return;
    parts.push(
      `<g><line x1="${px(p.x)}" y1="${py(p.y)}" x2="${px(p.x)}" y2="${(Number(py(p.y)) - 26).toFixed(1)}" stroke="#fbbf24" stroke-width="2"/>` +
        `<polygon points="${px(p.x)},${(Number(py(p.y)) - 26).toFixed(1)} ${(Number(px(p.x)) + 16).toFixed(1)},${(Number(py(p.y)) - 20).toFixed(1)} ${px(p.x)},${(Number(py(p.y)) - 14).toFixed(1)}" fill="#fbbf24"/>` +
        `<title>${label}</title></g>`,
    );
  };
  flag(flags.left, 'left flag');
  flag(flags.right, 'right flag');
  flag(flags.below, 'below flag');
  flag(flags.above, 'above flag');
  parts.push(
    `<circle cx="${px(flags.optimum.x)}" cy="${py(flags.optimum.y)}" r="6" fill="none" stroke="#34d399" stroke-width="2.5"/>`,
    `<text x="12" y="24" fill="#e5e7eb" font-family="system-ui" font-size="15">Energy landscape, Bayesian search path, optimum flags</text>`,
    `<text x="12" y="${height - 12}" fill="#8be9c9" font-family="system-ui" font-size="13">best energy ${result.energy.toFixed(4)} world seed ${result.worldSeed}</text>`,
    '</svg>',
  );
  return parts.join('\n');
}
