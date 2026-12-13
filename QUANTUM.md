# Quantum-inspired optimization (v3.18.0)

## Origin

AQL (MPS/TEBD Bayesian quantum control, run on IBM Quantum hardware,
v2.2.0) proved a method: map the energy landscape of a control
problem, walk a Bayesian search path across it, and bracket the
optimum with flags. The visualization (qubit chain, energy-landscape
valley, Bayesian search path, two flags at the optimum) is the same
geometry a procedural engine needs for seed and world-parameter
tuning, where every evaluation is expensive and the quality surface
is coupled and rippled with local minima.

## What transferred, and what did not

Transferred: the optimization geometry. `src/quantum/index.ts` is
original classical code with no IBM, Qiskit, or third-party
dependency. Nothing here runs on quantum hardware and no quantum
speedup is claimed. The label is quantum-inspired, stated plainly:

- **Energy landscape** (`makeEnergyModel`, `energyAt`,
  `landscapeMap`): an Ising-style coupled energy function over world
  parameters (terrain roughness, water level, vegetation and
  structure density, light warmth, fog density) with pairwise
  couplings and sinusoidal ripples, so local minima are real.
  `landscapeMap` samples a 2D slice, the map made visible.
- **Bayesian search path** (`GaussianProcess`, `expectedImprovement`,
  `bayesianSearch`): Latin-hypercube seed design, GP surrogate with
  RBF kernel and Cholesky solve, expected-improvement acquisition
  over mixed global and incumbent-local candidates. The returned path
  is the trajectory drawn on the map.
- **Optimum flags** (`optimumFlags`): walk outward from the best cell
  until energy rises past a threshold; the flag span is the width of
  the valley a creator can move inside without leaving the good
  region, the same bracket the AQL map drew.
- **Tunneling annealer** (`tunnelingAnneal`): uphill acceptance decays
  with barrier width as well as height, mirroring transverse-field
  annealing geometry in classical code.
- **Pattern polish** (`patternPolish`): deterministic coordinate
  descent for local convergence after global search.
- **Pipeline** (`optimizeWorldParameters`): one seed in, tuned world
  parameters, a derived integer world seed, the recorded search path,
  map, and flags out. `landscapeSvg` renders the whole proof as a
  standalone SVG.

## Proof

Tests (`test/quantum.test.ts`, 9/9): landscape determinism and valley
floor, map argmin at the true optimum slice, flags bracket at
threshold, GP certainty at observed points, expected-improvement
ordering, Bayesian search beats same-budget random search and is
deterministic per seed, annealer escapes a ripple local minimum, full
pipeline derives a stable world seed. Measured across seeds, the
pipeline reaches near-zero energy on most landscapes within 60
Bayesian evaluations plus anneal and polish.

Demo: `demo/quantum.html` animates the search path over the landscape
with flags and tuned parameters. Proof artifacts in
`proof/quantum-optimization/`: landscape SVG, measured JSON, and a
recorded video of the search path converging.

## Honest limits

The energy model is a stand-in for expensive world-quality evaluation;
wiring it to live quality metrics (frame cost, traversal, visual
scores) is the next step. Bayesian optimization is sample-efficient,
not magic: in six dimensions 60 evaluations locate the basin, and the
annealer plus polish close the remaining distance.
