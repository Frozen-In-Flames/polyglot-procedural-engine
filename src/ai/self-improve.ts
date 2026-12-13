// ai/self-improve.ts - recursive self-improvement inside the world,
// carried out by the engine's own NPCs, with hard bounds.
//
// The loop, per generation:
//   1. NPCs observe measured world metrics (the v3.19 live evaluator:
//      A* traversal, frame work, visual balance) on several seeds.
//   2. Each NPC proposes ONE bounded, code-safe mutation. The mutation
//      language is a closed allowlist: a clamped delta to one named
//      world parameter, or a clamped delta to the NPC's own proposal
//      step size. There is no code execution, no eval, no file or
//      network access, and no way to name anything outside the list.
//   3. Every proposal is evaluated in a sandbox: candidate worlds are
//      generated on training seeds AND held-out seeds the NPCs never
//      observe, so a proposal cannot win by overfitting one world.
//   4. Promotion gate: the best candidate replaces the incumbent only
//      if mean energy improves by a margin on both seed sets, every
//      reachable-seed count never regresses, frame in budget.
//      Otherwise every proposal rolls back and the incumbent is
//      untouched. Rollback is the default; promotion must be proven.
//   5. Recursion: the promoted genome becomes the next generation's
//      incumbent, and credit assignment adapts each NPC's own step
//      size (proven proposers step further, rolled-back proposers
//      step smaller, both clamped). The improvers improve, inside
//      the same bounds, measured by the same gate.
//
// Bounds that cannot be crossed by construction: generation cap,
// evaluation budget cap, parameter clamp [0,1], per-mutation step
// clamp, NPC step-size clamp, closed mutation allowlist.
import {
  evaluateLiveWorld,
  DEFAULT_LIVE_TARGETS,
  type LiveWorldMetrics,
  type LiveWorldTargets,
} from '../quantum/live.js';
import { WORLD_PARAMETERS } from '../quantum/index.js';

export type NpcRole = 'scout' | 'gardener' | 'builder' | 'renderer' | 'director';

export interface NpcAgent {
  id: string;
  role: NpcRole;
  /** Proposal step size. Adapted by credit assignment, clamped. */
  stepSize: number;
  proposals: number;
  promotions: number;
  rollbacks: number;
}

export type Mutation =
  | { kind: 'parameter'; parameter: string; index: number; delta: number }
  | { kind: 'policy-step'; delta: number };

export interface Proposal {
  npcId: string;
  role: NpcRole;
  mutation: Mutation;
  rationale: string;
  candidate: number[];
  trainEnergy: number;
  holdoutEnergy: number;
  reachableSeeds: number;
  totalSeeds: number;
  frameOk: boolean;
  verdict: 'promoted' | 'rolled-back';
}

export interface GenerationRecord {
  generation: number;
  incumbentEnergy: number;
  proposals: Proposal[];
  promotedNpcId: string | null;
  energyAfter: number;
}

export interface SelfImprovementCertificate {
  format: 'ppe-npc-self-improvement/1';
  seed: number;
  template: TemplateName;
  bounds: {
    maxGenerations: number;
    maxEvaluations: number;
    maxStep: number;
    minNpcStep: number;
    maxNpcStep: number;
    promotionMargin: number;
    mutationAllowlist: string[];
  };
  initial: number[];
  final: number[];
  initialEnergy: number;
  finalEnergy: number;
  holdoutInitialEnergy: number;
  holdoutFinalEnergy: number;
  generations: GenerationRecord[];
  promotions: number;
  rollbacks: number;
  evaluations: number;
  npcs: NpcAgent[];
  targets: LiveWorldTargets;
}

export type TemplateName = 'walk-around' | 'jumping' | 'story' | 'sandbox';

/**
 * Guided-template variants. Each template is a measured target set:
 * the same NPC loop runs against it, and the promoted variant must
 * beat the center-parameter baseline on held-out seeds to count.
 */
export const TEMPLATE_TARGETS: Record<TemplateName, LiveWorldTargets> = {
  'walk-around': { ...DEFAULT_LIVE_TARGETS },
  jumping: {
    ...DEFAULT_LIVE_TARGETS,
    waterCoverage: 0.14,
    structureCoverage: 0.12,
    visualContrast: 0.5,
    maxPathRatio: 1.2,
    maxFrameMs: 7,
  },
  story: {
    ...DEFAULT_LIVE_TARGETS,
    vegetationCoverage: 0.34,
    lightWarmth: 0.68,
    fogDensity: 0.4,
    visualContrast: 0.46,
    maxPathRatio: 1.5,
  },
  sandbox: {
    ...DEFAULT_LIVE_TARGETS,
    vegetationCoverage: 0.32,
    structureCoverage: 0.14,
    fogDensity: 0.2,
    maxPathRatio: 1.6,
    maxFrameMs: 9,
  },
};

export const SELF_IMPROVE_BOUNDS = {
  maxGenerations: 24,
  maxEvaluations: 4000,
  maxStep: 0.18,
  minNpcStep: 0.01,
  maxNpcStep: 0.18,
  promotionMargin: 0.002,
} as const;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const clampStep = (v: number) =>
  Math.min(SELF_IMPROVE_BOUNDS.maxStep, Math.max(-SELF_IMPROVE_BOUNDS.maxStep, v));

export function createNpcTeam(): NpcAgent[] {
  const roles: NpcRole[] = ['scout', 'gardener', 'builder', 'renderer', 'director'];
  return roles.map((role) => ({
    id: `npc-${role}`,
    role,
    stepSize: 0.07,
    proposals: 0,
    promotions: 0,
    rollbacks: 0,
  }));
}

/** Closed allowlist validation. Anything else is rejected, not run. */
export function validateMutation(m: Mutation): Mutation {
  if (m.kind === 'parameter') {
    const dim = WORLD_PARAMETERS[m.index];
    if (!dim || dim.name !== m.parameter) {
      throw new Error(`mutation parameter not in allowlist: ${m.parameter}`);
    }
    if (!Number.isFinite(m.delta)) throw new Error('mutation delta must be finite');
    return { ...m, delta: clampStep(m.delta) };
  }
  if (m.kind === 'policy-step') {
    if (!Number.isFinite(m.delta)) throw new Error('mutation delta must be finite');
    return { kind: 'policy-step', delta: clampStep(m.delta) };
  }
  throw new Error(`mutation kind not in allowlist: ${(m as { kind: string }).kind}`);
}

export function applyMutation(genome: number[], m: Mutation): number[] {
  const valid = validateMutation(m);
  const next = genome.slice();
  if (valid.kind === 'parameter') {
    next[valid.index] = clamp01(next[valid.index] + valid.delta);
  }
  return next;
}

/**
 * Promotion gate, exported so tests can prove rollback directly.
 * Proven means: improves on training AND held-out seeds by the
 * margin, reachable-seed count never regresses, frame in budget.
 */
export function shouldPromote(args: {
  incumbentTrain: number;
  incumbentHoldout: number;
  candidateTrain: number;
  candidateHoldout: number;
  reachableSeeds: number;
  incumbentReachableSeeds: number;
  frameOk: boolean;
}): boolean {
  const margin = SELF_IMPROVE_BOUNDS.promotionMargin;
  return (
    args.reachableSeeds >= args.incumbentReachableSeeds &&
    args.frameOk &&
    args.candidateTrain < args.incumbentTrain - margin &&
    args.candidateHoldout < args.incumbentHoldout - margin
  );
}

interface Observation {
  metrics: LiveWorldMetrics;
  penalties: Record<string, number>;
}

function observe(
  seeds: number[],
  genome: number[],
  size: number,
  targets: LiveWorldTargets,
  counter: { evaluations: number },
): { energy: number; observation: Observation; reachableSeeds: number; frameOk: boolean } {
  let energy = 0;
  let reachableSeeds = 0;
  let frameOk = true;
  let last: LiveWorldMetrics | null = null;
  const penalties: Record<string, number> = {};
  for (const s of seeds) {
    counter.evaluations++;
    const { metrics } = evaluateLiveWorld(s, genome, { size, targets });
    energy += metrics.energy;
    if (metrics.traversal.reachable) reachableSeeds++;
    frameOk = frameOk && metrics.frame.estimatedMs <= targets.maxFrameMs + 1.5;
    last = metrics;
    for (const [k, v] of Object.entries(metrics.penalties)) {
      penalties[k] = (penalties[k] ?? 0) + v / seeds.length;
    }
  }
  return {
    energy: energy / seeds.length,
    observation: { metrics: last!, penalties },
    reachableSeeds,
    frameOk,
  };
}

/**
 * Each NPC reads the measured penalties in its domain and proposes
 * the bounded parameter move that addresses the largest one. The
 * direction comes from measured coverage versus the template
 * target, never from a hidden optimum.
 */
function propose(
  npc: NpcAgent,
  genome: number[],
  obs: Observation,
  targets: LiveWorldTargets,
): { mutation: Mutation; rationale: string } {
  const m = obs.metrics;
  const step = npc.stepSize;
  const param = (index: number, delta: number, rationale: string) => ({
    mutation: validateMutation({
      kind: 'parameter',
      parameter: WORLD_PARAMETERS[index].name,
      index,
      delta,
    }),
    rationale,
  });
  switch (npc.role) {
    case 'scout': {
      // Traversal: blocked or winding worlds need less relief/water.
      if (!m.traversal.reachable || obs.penalties.traversal > 0.05) {
        return param(0, -step, 'scout: traversal penalty, lower terrain roughness');
      }
      if (obs.penalties.blocked > 0.02) {
        return param(1, -step, 'scout: blocked coverage high, lower water level');
      }
      return param(0, step * 0.5, 'scout: traversal clean, probe more relief');
    }
    case 'gardener': {
      const waterErr = m.visual.waterCoverage - targets.waterCoverage;
      const vegErr = m.visual.vegetationCoverage - targets.vegetationCoverage;
      if (Math.abs(waterErr) > Math.abs(vegErr)) {
        return param(1, waterErr > 0 ? -step : step,
          `gardener: water ${(m.visual.waterCoverage).toFixed(2)} vs target ${targets.waterCoverage}`);
      }
      return param(2, vegErr > 0 ? -step : step,
        `gardener: vegetation ${(m.visual.vegetationCoverage).toFixed(2)} vs target ${targets.vegetationCoverage}`);
    }
    case 'builder': {
      const err = m.visual.structureCoverage - targets.structureCoverage;
      return param(3, err > 0 ? -step : step,
        `builder: structures ${(m.visual.structureCoverage).toFixed(2)} vs target ${targets.structureCoverage}`);
    }
    case 'renderer': {
      if (obs.penalties.frame > 0.02) {
        return param(5, step, 'renderer: frame work over budget, raise fog culling');
      }
      const fogErr = genome[5] - targets.fogDensity;
      return param(5, fogErr > 0 ? -step : step,
        `renderer: fog ${genome[5].toFixed(2)} vs target ${targets.fogDensity}`);
    }
    case 'director': {
      const warmthErr = genome[4] - targets.lightWarmth;
      const contrastErr = m.visual.contrast - targets.visualContrast;
      if (Math.abs(warmthErr) > Math.abs(contrastErr)) {
        return param(4, warmthErr > 0 ? -step : step,
          `director: warmth ${genome[4].toFixed(2)} vs target ${targets.lightWarmth}`);
      }
      return param(0, contrastErr > 0 ? -step * 0.6 : step * 0.6,
        `director: contrast ${m.visual.contrast.toFixed(2)} vs target ${targets.visualContrast}`);
    }
  }
}

export function runRecursiveSelfImprovement(
  seed: number,
  options: {
    template?: TemplateName;
    generations?: number;
    size?: number;
    initial?: number[];
  } = {},
): SelfImprovementCertificate {
  const template = options.template ?? 'walk-around';
  const targets = TEMPLATE_TARGETS[template];
  const generations = Math.min(
    options.generations ?? 14,
    SELF_IMPROVE_BOUNDS.maxGenerations,
  );
  const size = options.size ?? 32;
  const trainSeeds = [seed, seed + 101, seed + 202];
  const holdoutSeeds = [seed + 9001, seed + 9102];
  const counter = { evaluations: 0 };
  const npcs = createNpcTeam();
  let incumbent = (options.initial ?? new Array(WORLD_PARAMETERS.length).fill(0.5)).slice();
  if (incumbent.length !== WORLD_PARAMETERS.length) {
    throw new Error('initial genome length mismatch');
  }
  incumbent = incumbent.map(clamp01);
  const initial = incumbent.slice();

  let incumbentEval = observe(trainSeeds, incumbent, size, targets, counter);
  let incumbentHoldout = observe(holdoutSeeds, incumbent, size, targets, counter);
  const initialEnergy = incumbentEval.energy;
  const holdoutInitialEnergy = incumbentHoldout.energy;
  const records: GenerationRecord[] = [];
  let promotions = 0;
  let rollbacks = 0;

  for (let g = 0; g < generations; g++) {
    if (counter.evaluations > SELF_IMPROVE_BOUNDS.maxEvaluations) break;
    const proposals: Proposal[] = [];
    let best: { proposal: Proposal; genome: number[] } | null = null;

    for (const npc of npcs) {
      const { mutation, rationale } = propose(npc, incumbent, incumbentEval.observation, targets);
      const candidate = applyMutation(incumbent, mutation);
      const train = observe(trainSeeds, candidate, size, targets, counter);
      const holdout = observe(holdoutSeeds, candidate, size, targets, counter);
      const proposal: Proposal = {
        npcId: npc.id,
        role: npc.role,
        mutation,
        rationale,
        candidate,
        trainEnergy: train.energy,
        holdoutEnergy: holdout.energy,
        reachableSeeds: train.reachableSeeds + holdout.reachableSeeds,
        totalSeeds: trainSeeds.length + holdoutSeeds.length,
        frameOk: train.frameOk && holdout.frameOk,
        verdict: 'rolled-back',
      };
      proposals.push(proposal);
      npc.proposals++;
      const proven = shouldPromote({
        incumbentTrain: incumbentEval.energy,
        incumbentHoldout: incumbentHoldout.energy,
        candidateTrain: train.energy,
        candidateHoldout: holdout.energy,
        reachableSeeds: proposal.reachableSeeds,
        incumbentReachableSeeds: incumbentEval.reachableSeeds + incumbentHoldout.reachableSeeds,
        frameOk: proposal.frameOk,
      });
      if (proven && (!best || train.energy + holdout.energy <
          best.proposal.trainEnergy + best.proposal.holdoutEnergy)) {
        best = { proposal, genome: candidate };
      }
    }

    let promotedNpcId: string | null = null;
    if (best) {
      best.proposal.verdict = 'promoted';
      promotedNpcId = best.proposal.npcId;
      incumbent = best.genome;
      promotions++;
      incumbentEval = observe(trainSeeds, incumbent, size, targets, counter);
      incumbentHoldout = observe(holdoutSeeds, incumbent, size, targets, counter);
    }
    // Credit assignment: the improvers improve. Proven proposers
    // step further next generation; rolled-back proposers step
    // smaller. Both clamped to the same bounds as any mutation.
    for (const proposal of proposals) {
      const npc = npcs.find((n) => n.id === proposal.npcId)!;
      if (proposal.verdict === 'promoted') {
        npc.promotions++;
        npc.stepSize = Math.min(SELF_IMPROVE_BOUNDS.maxNpcStep, npc.stepSize * 1.2);
      } else {
        npc.rollbacks++;
        rollbacks++;
        npc.stepSize = Math.max(SELF_IMPROVE_BOUNDS.minNpcStep, npc.stepSize * 0.75);
      }
    }
    records.push({
      generation: g,
      incumbentEnergy: records.length
        ? records[records.length - 1].energyAfter
        : initialEnergy,
      proposals,
      promotedNpcId,
      energyAfter: incumbentEval.energy,
    });
    if (!best && npcs.every((n) => n.stepSize <= SELF_IMPROVE_BOUNDS.minNpcStep * 1.5)) {
      break; // converged: no proven move at minimum step
    }
  }

  return {
    format: 'ppe-npc-self-improvement/1',
    seed,
    template,
    bounds: {
      ...SELF_IMPROVE_BOUNDS,
      mutationAllowlist: ['parameter', 'policy-step'],
    },
    initial,
    final: incumbent,
    initialEnergy,
    finalEnergy: incumbentEval.energy,
    holdoutInitialEnergy,
    holdoutFinalEnergy: incumbentHoldout.energy,
    generations: records,
    promotions,
    rollbacks,
    evaluations: counter.evaluations,
    npcs,
    targets,
  };
}

export interface TemplateVariantResult {
  template: TemplateName;
  certificate: SelfImprovementCertificate;
  baselineHoldoutEnergy: number;
  promoted: boolean;
}

/** Run the NPC loop for every guided template; promote proven variants. */
export function runTemplateVariants(
  seed: number,
  options: { generations?: number; size?: number } = {},
): TemplateVariantResult[] {
  const templates: TemplateName[] = ['walk-around', 'jumping', 'story', 'sandbox'];
  return templates.map((template) => {
    const certificate = runRecursiveSelfImprovement(seed, { ...options, template });
    return {
      template,
      certificate,
      baselineHoldoutEnergy: certificate.holdoutInitialEnergy,
      promoted:
        certificate.holdoutFinalEnergy <
        certificate.holdoutInitialEnergy - SELF_IMPROVE_BOUNDS.promotionMargin,
    };
  });
}
