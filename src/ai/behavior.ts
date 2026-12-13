// behavior.ts - deterministic behavior tree + utility AI for NPC decisions.
//
// This is the decision layer between perception (blackboard facts written by
// sensors/nav/gameplay) and actuation (action leaves that drive an agent):
// a behavior tree for structured, prioritized plans, and utility scoring for
// choosing *which* plan when several are viable. `utilityNode` bridges the
// two, so a tree can delegate a branch choice to scored options.
//
// Determinism contract: no Math.random, no Date.now, no iteration over
// unordered structures. Time enters only through `BehaviorTree.tick(dt)`,
// randomness only through an explicit seed. Same tree + same blackboard
// writes + same dt sequence + same seed => identical status trace, which is
// what makes NPC behavior replayable and unit-testable.
//
// Tick budget: every node visit consumes 1 from the per-tick budget. When
// the budget runs out mid-tree the unvisited node reports 'running' (work
// remains) and `budgetExhausted` is set on the tick result, so a caller can
// cap decision cost per frame across many agents. Memory composites (the
// default) resume at the running child next tick, so a small budget still
// makes progress instead of re-spending itself on the same early nodes.

export type NodeStatus = 'success' | 'failure' | 'running';

/** Shared facts for one agent. Insertion-ordered; snapshot is a plain copy. */
export class Blackboard {
  private readonly values = new Map<string, unknown>();

  constructor(initial?: Record<string, unknown>) {
    if (initial) for (const [k, v] of Object.entries(initial)) this.values.set(k, v);
  }

  get<T>(key: string): T | undefined {
    return this.values.get(key) as T | undefined;
  }

  /** Numeric read with fallback for missing/non-finite values (utility inputs). */
  getNumber(key: string, fallback = 0): number {
    const v = this.values.get(key);
    return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  }

  set<T>(key: string, value: T): this {
    this.values.set(key, value);
    return this;
  }

  has(key: string): boolean {
    return this.values.has(key);
  }

  delete(key: string): boolean {
    return this.values.delete(key);
  }

  clear(): void {
    this.values.clear();
  }

  keys(): string[] {
    return [...this.values.keys()];
  }

  snapshot(): Record<string, unknown> {
    return Object.fromEntries(this.values);
  }
}

/** Per-tick context handed to every node. Created by BehaviorTree.tick. */
export interface TickContext {
  readonly blackboard: Blackboard;
  /** Seconds since the previous tick (the dt passed to BehaviorTree.tick). */
  readonly dt: number;
  /** Tree elapsed time in seconds, after advancing by dt. */
  readonly time: number;
  /** 1-based tick counter. */
  readonly tick: number;
  /** Nodes actually executed this tick (budget consumed). */
  readonly visited: number;
  readonly budgetExhausted: boolean;
  /**
   * Consume one unit of tick budget. Returns false (and marks the tick
   * budget-exhausted) when no budget remains; the node must then report
   * 'running' without executing. Built-in nodes call this first.
   */
  consume(): boolean;
}

class MutableTickContext implements TickContext {
  visited = 0;
  budgetExhausted = false;
  private remaining: number;

  constructor(
    readonly blackboard: Blackboard,
    readonly dt: number,
    readonly time: number,
    readonly tick: number,
    budget: number,
  ) {
    this.remaining = budget;
  }

  consume(): boolean {
    if (this.remaining <= 0) {
      this.budgetExhausted = true;
      return false;
    }
    this.remaining -= 1;
    this.visited += 1;
    return true;
  }
}

/** Build a standalone context, e.g. to tick a subtree outside a BehaviorTree. */
export function createTickContext(opts: {
  blackboard?: Blackboard;
  dt?: number;
  time?: number;
  tick?: number;
  budget?: number;
} = {}): TickContext {
  const budget = opts.budget ?? Number.POSITIVE_INFINITY;
  assertBudget(budget);
  return new MutableTickContext(
    opts.blackboard ?? new Blackboard(),
    opts.dt ?? 0,
    opts.time ?? 0,
    opts.tick ?? 1,
    budget,
  );
}

export interface BehaviorNode {
  readonly name: string;
  readonly kind: string;
  tick(ctx: TickContext): NodeStatus;
  /** Clear internal state (cursors, cooldowns) in this subtree. */
  reset(): void;
}

function assertBudget(budget: number): void {
  if (budget !== Number.POSITIVE_INFINITY &&
      (!Number.isInteger(budget) || budget < 0)) {
    throw new RangeError(`behavior: budget must be a non-negative integer or Infinity, got ${budget}`);
  }
}

function assertChildren(kind: string, children: BehaviorNode[]): void {
  if (!Array.isArray(children)) throw new TypeError(`behavior: ${kind} children must be an array`);
  for (const c of children) {
    if (!c || typeof c.tick !== 'function') {
      throw new TypeError(`behavior: ${kind} child is not a BehaviorNode`);
    }
  }
}

export interface CompositeOptions {
  name?: string;
  /**
   * Memory composites (default) resume at the child that returned 'running'
   * and reset after a terminal status. Reactive composites (memory: false)
   * restart from the first child every tick, so earlier condition guards are
   * re-evaluated while a later action runs - at the cost of re-ticking
   * earlier children, which must then be idempotent.
   */
  memory?: boolean;
}

abstract class Composite implements BehaviorNode {
  abstract readonly kind: string;
  readonly name: string;
  protected readonly children: BehaviorNode[];
  protected readonly memory: boolean;
  private cursor = 0;

  protected constructor(
    defaultName: string,
    children: BehaviorNode[],
    opts: CompositeOptions,
  ) {
    assertChildren(defaultName, children);
    this.name = opts.name ?? defaultName;
    this.children = [...children];
    this.memory = opts.memory ?? true;
  }

  reset(): void {
    this.cursor = 0;
    for (const c of this.children) c.reset();
  }

  /** Terminal status when every child was consumed without deciding. */
  protected abstract get exhaustedStatus(): NodeStatus;
  /** Child status that decides the composite immediately. */
  protected abstract get decidingStatus(): NodeStatus;

  tick(ctx: TickContext): NodeStatus {
    if (!ctx.consume()) return 'running';
    const start = this.memory ? this.cursor : 0;
    for (let i = start; i < this.children.length; i++) {
      const status = this.children[i].tick(ctx);
      if (status === 'running') {
        this.cursor = i;
        return 'running';
      }
      if (status === this.decidingStatus) {
        this.cursor = 0;
        return status;
      }
      // Non-deciding terminal status: advance to the next child this tick.
    }
    this.cursor = 0;
    return this.exhaustedStatus;
  }
}

/**
 * Sequence: tick children in order; first 'failure' fails the sequence,
 * 'running' pauses it, all 'success' succeeds. Empty sequence succeeds.
 */
export class SequenceNode extends Composite {
  readonly kind = 'sequence';
  protected readonly exhaustedStatus: NodeStatus = 'success';
  protected readonly decidingStatus: NodeStatus = 'failure';
  constructor(children: BehaviorNode[], opts: CompositeOptions = {}) {
    super('sequence', children, opts);
  }
}

/**
 * Selector (fallback): tick children in priority order; first 'success'
 * succeeds the selector, 'running' pauses it, all 'failure' fails.
 * Empty selector fails.
 */
export class SelectorNode extends Composite {
  readonly kind = 'selector';
  protected readonly exhaustedStatus: NodeStatus = 'failure';
  protected readonly decidingStatus: NodeStatus = 'success';
  constructor(children: BehaviorNode[], opts: CompositeOptions = {}) {
    super('selector', children, opts);
  }
}

export const sequence = (children: BehaviorNode[], opts?: CompositeOptions): SequenceNode =>
  new SequenceNode(children, opts);
export const selector = (children: BehaviorNode[], opts?: CompositeOptions): SelectorNode =>
  new SelectorNode(children, opts);

/** Inverter: success <-> failure, running passes through unchanged. */
export class InverterNode implements BehaviorNode {
  readonly kind = 'inverter';
  readonly name: string;
  constructor(private readonly child: BehaviorNode, opts: { name?: string } = {}) {
    assertChildren('inverter', [child]);
    this.name = opts.name ?? 'inverter';
  }
  tick(ctx: TickContext): NodeStatus {
    if (!ctx.consume()) return 'running';
    const s = this.child.tick(ctx);
    return s === 'running' ? 'running' : s === 'success' ? 'failure' : 'success';
  }
  reset(): void {
    this.child.reset();
  }
}
export const inverter = (child: BehaviorNode, opts?: { name?: string }): InverterNode =>
  new InverterNode(child, opts);

export type CooldownTrigger = 'success' | 'failure' | 'terminal';

/**
 * Cooldown decorator: after the child returns the trigger status (default
 * 'success'), the child is not ticked again until `seconds` of tree time
 * have elapsed; while cooling the node reports 'failure' so an enclosing
 * selector falls through to the next option. 'running' never starts the
 * cooldown. A duration of 0 never blocks.
 */
export class CooldownNode implements BehaviorNode {
  readonly kind = 'cooldown';
  readonly name: string;
  private readyAt = Number.NEGATIVE_INFINITY;

  constructor(
    private readonly child: BehaviorNode,
    readonly seconds: number,
    opts: { name?: string; trigger?: CooldownTrigger } = {},
  ) {
    assertChildren('cooldown', [child]);
    if (!Number.isFinite(seconds) || seconds < 0) {
      throw new RangeError(`behavior: cooldown seconds must be finite and >= 0, got ${seconds}`);
    }
    this.name = opts.name ?? 'cooldown';
    this.trigger = opts.trigger ?? 'success';
  }

  private readonly trigger: CooldownTrigger;

  /** Seconds of cooldown remaining at tree time `time` (0 when ready). */
  remaining(time: number): number {
    return Math.max(0, this.readyAt - time);
  }

  tick(ctx: TickContext): NodeStatus {
    if (!ctx.consume()) return 'running';
    if (ctx.time < this.readyAt) return 'failure';
    const s = this.child.tick(ctx);
    const triggered =
      this.trigger === 'terminal' ? s !== 'running' : s === this.trigger;
    if (triggered) this.readyAt = ctx.time + this.seconds;
    return s;
  }

  reset(): void {
    this.readyAt = Number.NEGATIVE_INFINITY;
    this.child.reset();
  }
}
export const cooldown = (
  child: BehaviorNode,
  seconds: number,
  opts?: { name?: string; trigger?: CooldownTrigger },
): CooldownNode => new CooldownNode(child, seconds, opts);

/** Condition leaf: predicate over the blackboard -> success/failure. */
export class ConditionNode implements BehaviorNode {
  readonly kind = 'condition';
  constructor(
    readonly name: string,
    private readonly predicate: (blackboard: Blackboard, ctx: TickContext) => boolean,
  ) {}
  tick(ctx: TickContext): NodeStatus {
    if (!ctx.consume()) return 'running';
    return this.predicate(ctx.blackboard, ctx) ? 'success' : 'failure';
  }
  reset(): void {}
}
export const condition = (
  name: string,
  predicate: (blackboard: Blackboard, ctx: TickContext) => boolean,
): ConditionNode => new ConditionNode(name, predicate);

/**
 * Action leaf. The function returns a NodeStatus, or a boolean
 * (true = success, false = failure), or void (= success).
 */
export class ActionNode implements BehaviorNode {
  readonly kind = 'action';
  constructor(
    readonly name: string,
    private readonly fn: (
      blackboard: Blackboard,
      ctx: TickContext,
    ) => NodeStatus | boolean | void,
  ) {}
  tick(ctx: TickContext): NodeStatus {
    if (!ctx.consume()) return 'running';
    const r = this.fn(ctx.blackboard, ctx);
    if (r === undefined || r === true) return 'success';
    if (r === false) return 'failure';
    if (r === 'success' || r === 'failure' || r === 'running') return r;
    throw new TypeError(`behavior: action '${this.name}' returned invalid status ${String(r)}`);
  }
  reset(): void {}
}
export const action = (
  name: string,
  fn: (blackboard: Blackboard, ctx: TickContext) => NodeStatus | boolean | void,
): ActionNode => new ActionNode(name, fn);

export interface TickResult {
  status: NodeStatus;
  /** Nodes executed this tick; never exceeds the budget. */
  visited: number;
  /** True when the budget cut the tick short (status is then 'running'). */
  budgetExhausted: boolean;
  tick: number;
  time: number;
}

/**
 * Owns a root node, a blackboard, tree time, and the per-tick node budget
 * (default: unbounded). tick(dt) advances tree time by dt (seconds since
 * the previous tick), then ticks the root once.
 */
export class BehaviorTree {
  readonly blackboard: Blackboard;
  private readonly budget: number;
  private tickCount = 0;
  private elapsed = 0;

  constructor(
    private readonly root: BehaviorNode,
    opts: { blackboard?: Blackboard; budget?: number } = {},
  ) {
    assertChildren('tree root', [root]);
    this.blackboard = opts.blackboard ?? new Blackboard();
    this.budget = opts.budget ?? Number.POSITIVE_INFINITY;
    assertBudget(this.budget);
  }

  get time(): number {
    return this.elapsed;
  }

  get ticks(): number {
    return this.tickCount;
  }

  tick(dt = 0): TickResult {
    if (!Number.isFinite(dt) || dt < 0) {
      throw new RangeError(`behavior: dt must be finite and >= 0, got ${dt}`);
    }
    this.elapsed += dt;
    this.tickCount += 1;
    const ctx = new MutableTickContext(
      this.blackboard, dt, this.elapsed, this.tickCount, this.budget,
    );
    const status = this.root.tick(ctx);
    return {
      status,
      visited: ctx.visited,
      budgetExhausted: ctx.budgetExhausted,
      tick: this.tickCount,
      time: this.elapsed,
    };
  }

  /** Reset node state, tick count, and tree time. Blackboard is kept. */
  reset(): void {
    this.root.reset();
    this.tickCount = 0;
    this.elapsed = 0;
  }
}

// ---------------------------------------------------------------------------
// Utility AI: score options from normalized considerations through response
// curves, pick the best. Aggregation is the weighted geometric mean of the
// curved considerations, so the score stays in [0, 1] (times the option
// weight) regardless of consideration count, and any consideration curved
// to 0 vetoes the option outright.
// ---------------------------------------------------------------------------

/** Maps a normalized input in [0, 1] to a utility in [0, 1]. */
export type ResponseCurve = (x: number) => number;

const clamp01 = (x: number): number =>
  Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0;

function assertFinite(label: string, v: number): void {
  if (!Number.isFinite(v)) throw new RangeError(`behavior: ${label} must be finite, got ${v}`);
}

/** y = clamp01(slope * x + intercept). Default identity. */
export function linearCurve(slope = 1, intercept = 0): ResponseCurve {
  assertFinite('linearCurve slope', slope);
  assertFinite('linearCurve intercept', intercept);
  return (x) => clamp01(slope * clamp01(x) + intercept);
}

/** y = clamp01(slope * x^exponent + intercept); exponent > 1 rewards high inputs. */
export function powerCurve(exponent: number, slope = 1, intercept = 0): ResponseCurve {
  assertFinite('powerCurve exponent', exponent);
  assertFinite('powerCurve slope', slope);
  assertFinite('powerCurve intercept', intercept);
  return (x) => clamp01(slope * Math.pow(clamp01(x), exponent) + intercept);
}

/** Logistic sigmoid centered at `midpoint`; negative steepness inverts it. */
export function logisticCurve(steepness = 10, midpoint = 0.5): ResponseCurve {
  assertFinite('logisticCurve steepness', steepness);
  assertFinite('logisticCurve midpoint', midpoint);
  return (x) => clamp01(1 / (1 + Math.exp(-steepness * (clamp01(x) - midpoint))));
}

/** y = above when x >= threshold, else below. */
export function stepCurve(threshold: number, below = 0, above = 1): ResponseCurve {
  assertFinite('stepCurve threshold', threshold);
  return (x) => clamp01(clamp01(x) >= threshold ? above : below);
}

/** y = 1 - curve(x): turns "more is better" into "less is better". */
export function invertCurve(curve: ResponseCurve): ResponseCurve {
  return (x) => clamp01(1 - curve(x));
}

export interface Consideration {
  name: string;
  /** Normalized input in [0, 1] (clamped), read from the blackboard. */
  input: (blackboard: Blackboard) => number;
  /** Default identity (linearCurve()). */
  curve?: ResponseCurve;
  /** Relative weight in the geometric mean. Default 1, must be >= 0. */
  weight?: number;
}

export interface UtilityOption {
  name: string;
  considerations: Consideration[];
  /** Overall multiplier on the aggregated score. Default 1, must be >= 0. */
  weight?: number;
  /** Optional behavior subtree executed when this option is chosen. */
  node?: BehaviorNode;
}

export interface ConsiderationScore {
  name: string;
  input: number;
  curved: number;
  weight: number;
}

export interface UtilityScore {
  name: string;
  option: UtilityOption;
  score: number;
  factors: ConsiderationScore[];
}

function assertWeight(label: string, w: number): void {
  if (!Number.isFinite(w) || w < 0) {
    throw new RangeError(`behavior: ${label} weight must be finite and >= 0, got ${w}`);
  }
}

/** Score one option against the blackboard, with a per-factor breakdown. */
export function scoreUtility(option: UtilityOption, blackboard: Blackboard): UtilityScore {
  const optionWeight = option.weight ?? 1;
  assertWeight(`option '${option.name}'`, optionWeight);
  const factors: ConsiderationScore[] = option.considerations.map((c) => {
    const weight = c.weight ?? 1;
    assertWeight(`consideration '${c.name}'`, weight);
    const input = clamp01(c.input(blackboard));
    const curved = clamp01((c.curve ?? linearCurve())(input));
    return { name: c.name, input, curved, weight };
  });
  let score: number;
  if (factors.length === 0) {
    score = optionWeight;
  } else if (factors.some((f) => f.curved === 0 && f.weight > 0)) {
    score = 0; // a zero consideration vetoes the option
  } else {
    const totalWeight = factors.reduce((s, f) => s + f.weight, 0);
    if (totalWeight === 0) {
      score = 0;
    } else {
      const logMean =
        factors.reduce((s, f) => s + f.weight * Math.log(Math.max(f.curved, Number.MIN_VALUE)), 0) /
        totalWeight;
      score = optionWeight * Math.exp(logMean);
    }
  }
  return { name: option.name, option, score, factors };
}

/**
 * Deterministic tie-break hash of (seed, option name): FNV-1a folded through
 * a splitmix32 finalizer. Keyed by name, so the winner among tied options
 * does not depend on the order options were listed in.
 */
export function tieBreakHash(seed: number | string, name: string): number {
  const s = `${seed}:${name}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x21f0aaad);
  h ^= h >>> 15;
  h = Math.imul(h, 0x735a2d97);
  h ^= h >>> 15;
  return h >>> 0;
}

export interface ChooseOptions {
  /** Tie-break seed. Same seed + same tied names => same winner. Default 0. */
  seed?: number | string;
  /** Scores within this distance of the best count as tied. Default 1e-9. */
  epsilon?: number;
}

/**
 * Rank all options best-first. Ties (within epsilon of each other in the
 * ordering) are broken by tieBreakHash(seed, name), then by name, so the
 * ranking is total and order-independent.
 */
export function rankUtility(
  options: UtilityOption[],
  blackboard: Blackboard,
  opts: ChooseOptions = {},
): UtilityScore[] {
  const seed = opts.seed ?? 0;
  const epsilon = opts.epsilon ?? 1e-9;
  if (!Number.isFinite(epsilon) || epsilon < 0) {
    throw new RangeError(`behavior: epsilon must be finite and >= 0, got ${epsilon}`);
  }
  return options
    .map((o) => scoreUtility(o, blackboard))
    .sort((a, b) => {
      if (Math.abs(a.score - b.score) > epsilon) return b.score - a.score;
      const byHash = tieBreakHash(seed, b.name) - tieBreakHash(seed, a.name);
      if (byHash !== 0) return byHash;
      return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
    });
}

/** Pick the best option, or null when there are no options. */
export function chooseUtility(
  options: UtilityOption[],
  blackboard: Blackboard,
  opts: ChooseOptions = {},
): UtilityScore | null {
  const ranked = rankUtility(options, blackboard, opts);
  return ranked.length ? ranked[0] : null;
}

/**
 * Behavior-tree node that scores its options each tick, records the winner
 * on the blackboard (key `${name}:choice` unless overridden), and ticks the
 * winner's subtree. An option without a node reports 'success' (the choice
 * itself is the act, read back from the blackboard). No options => failure.
 * Scoring reads are not charged to the tick budget; the node visit and the
 * chosen subtree are.
 */
export class UtilityNode implements BehaviorNode {
  readonly kind = 'utility';
  readonly name: string;
  private readonly seed: number | string | ((ctx: TickContext) => number | string);
  private readonly epsilon: number | undefined;
  private readonly choiceKey: string;

  constructor(
    private readonly options: UtilityOption[],
    opts: {
      name?: string;
      /** Fixed seed, or a function of the tick (e.g. ctx => ctx.tick). */
      seed?: number | string | ((ctx: TickContext) => number | string);
      epsilon?: number;
      choiceKey?: string;
    } = {},
  ) {
    this.name = opts.name ?? 'utility';
    this.seed = opts.seed ?? 0;
    this.epsilon = opts.epsilon;
    this.choiceKey = opts.choiceKey ?? `${this.name}:choice`;
  }

  tick(ctx: TickContext): NodeStatus {
    if (!ctx.consume()) return 'running';
    const seed = typeof this.seed === 'function' ? this.seed(ctx) : this.seed;
    const best = chooseUtility(this.options, ctx.blackboard, {
      seed,
      epsilon: this.epsilon,
    });
    if (!best) return 'failure';
    ctx.blackboard.set(this.choiceKey, best.name);
    ctx.blackboard.set(`${this.choiceKey}:score`, best.score);
    return best.option.node ? best.option.node.tick(ctx) : 'success';
  }

  reset(): void {
    for (const o of this.options) o.node?.reset();
  }
}
export const utilityNode = (
  options: UtilityOption[],
  opts?: ConstructorParameters<typeof UtilityNode>[1],
): UtilityNode => new UtilityNode(options, opts);
