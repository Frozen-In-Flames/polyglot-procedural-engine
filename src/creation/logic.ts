// creation/logic.ts - gameplay logic, physics bodies, navigation,
// and debugger overlay data for the creation suite (increment 4).
//
// Logic is authored data, not hand-coded level scripts: triggers,
// state machines, and quests/progression are stored in the project
// document and appended to the contract op log (see project.ts), so
// they replay deterministically and survive procedural regeneration
// exactly like manual overrides do. Physics bodies are derived from
// templates (kind + params), navigation is a grid baked from the
// resolved scene, and overlay/inspection output is pure data the
// host draws, so every piece is testable without a canvas.

import type { EntityTemplate, SceneEntity } from './project.js';

// ---- Logic definitions (authored, stored in the project) ----

export type LogicAction =
  | { type: 'add-score'; amount: number }
  | { type: 'set-flag'; flag: string; value: boolean }
  | { type: 'advance-quest'; questId: string; amount: number }
  | { type: 'log'; message: string };

export interface TriggerDef {
  kind: 'trigger';
  id: string;
  /** Event name that fires it, e.g. 'collect', 'enter', 'tick'. */
  event: string;
  /** Optional entity the event must concern. */
  entityId?: string;
  /** Optional gate: flag must equal this before firing. */
  requiresFlag?: string;
  /** Fire at most once (default true). */
  once?: boolean;
  actions: LogicAction[];
}

export interface StateMachineDef {
  kind: 'state-machine';
  id: string;
  initial: string;
  transitions: { from: string; event: string; to: string }[];
}

export interface QuestDef {
  kind: 'quest';
  id: string;
  title: string;
  /** Objective count needed to complete. */
  target: number;
  /** Quest that must complete first (progression gate). */
  requiresQuest?: string;
}

export type LogicDef = TriggerDef | StateMachineDef | QuestDef;

export function validateLogic(def: LogicDef): LogicDef {
  if (!def || typeof def.id !== 'string' || !def.id) {
    throw new Error('creation: logic needs an id');
  }
  if (def.kind === 'trigger') {
    if (!def.event) throw new Error(`creation: trigger ${def.id} needs an event`);
    if (!Array.isArray(def.actions) || def.actions.length === 0) {
      throw new Error(`creation: trigger ${def.id} needs actions`);
    }
  } else if (def.kind === 'state-machine') {
    if (!def.initial || !Array.isArray(def.transitions)) {
      throw new Error(`creation: state machine ${def.id} needs initial + transitions`);
    }
    const states = new Set([def.initial]);
    for (const t of def.transitions) { states.add(t.from); states.add(t.to); }
    for (const t of def.transitions) {
      if (!states.has(t.from) || !t.event) {
        throw new Error(`creation: state machine ${def.id} has a bad transition`);
      }
    }
  } else if (def.kind === 'quest') {
    if (!def.title || !(def.target > 0)) {
      throw new Error(`creation: quest ${def.id} needs a title and target > 0`);
    }
  } else {
    throw new Error(`creation: unknown logic kind ${(def as { kind: string }).kind}`);
  }
  return structuredClone(def);
}

// ---- Logic runtime (deterministic, event-driven) ----

export interface QuestState {
  id: string; title: string; progress: number; target: number;
  status: 'locked' | 'active' | 'complete';
}

export class LogicRuntime {
  score = 0;
  flags: { [flag: string]: boolean } = {};
  states: { [machineId: string]: string } = {};
  quests: { [questId: string]: QuestState } = {};
  log: string[] = [];
  private firedOnce = new Set<string>();
  private defs: LogicDef[];

  constructor(defs: LogicDef[] = []) {
    this.defs = defs.map(validateLogic);
    for (const d of this.defs) {
      if (d.kind === 'state-machine') this.states[d.id] = d.initial;
      if (d.kind === 'quest') {
        this.quests[d.id] = {
          id: d.id, title: d.title, progress: 0, target: d.target,
          status: d.requiresQuest ? 'locked' : 'active',
        };
      }
    }
  }

  /** Replace definitions live (PIE edit) while keeping run state. */
  setDefs(defs: LogicDef[]): void {
    const fresh = new LogicRuntime(defs);
    fresh.score = this.score; fresh.flags = this.flags;
    fresh.log = this.log; fresh.firedOnce = this.firedOnce;
    for (const id of Object.keys(fresh.states)) {
      if (this.states[id]) fresh.states[id] = this.states[id];
    }
    for (const id of Object.keys(fresh.quests)) {
      if (this.quests[id]) fresh.quests[id] = this.quests[id];
    }
    Object.assign(this, fresh);
    this.defs = fresh.defs;
  }

  /** Fire an event; returns log lines produced. Deterministic order. */
  fire(event: string, entityId?: string): string[] {
    const lines: string[] = [];
    const say = (line: string) => { this.log.push(line); lines.push(line); };
    for (const d of this.defs) {
      if (d.kind === 'state-machine') {
        const cur = this.states[d.id];
        const t = d.transitions.find((x) => x.from === cur && x.event === event);
        if (t) { this.states[d.id] = t.to; say(`${d.id}: ${cur} -> ${t.to} (${event})`); }
      }
    }
    for (const d of this.defs) {
      if (d.kind !== 'trigger' || d.event !== event) continue;
      if (d.entityId && d.entityId !== entityId) continue;
      if (d.requiresFlag && !this.flags[d.requiresFlag]) continue;
      if ((d.once ?? true) && this.firedOnce.has(d.id)) continue;
      this.firedOnce.add(d.id);
      for (const a of d.actions) {
        if (a.type === 'add-score') { this.score += a.amount; say(`${d.id}: score +${a.amount} = ${this.score}`); }
        else if (a.type === 'set-flag') { this.flags[a.flag] = a.value; say(`${d.id}: flag ${a.flag}=${a.value}`); }
        else if (a.type === 'log') say(`${d.id}: ${a.message}`);
        else if (a.type === 'advance-quest') this.advanceQuest(a.questId, a.amount, say);
      }
    }
    return lines;
  }

  private advanceQuest(questId: string, amount: number, say: (l: string) => void): void {
    const q = this.quests[questId];
    if (!q || q.status !== 'active') return;
    q.progress = Math.min(q.target, q.progress + amount);
    say(`quest ${q.id}: ${q.progress}/${q.target}`);
    if (q.progress >= q.target) {
      q.status = 'complete';
      say(`quest ${q.id} complete: ${q.title}`);
      for (const d of this.defs) {
        if (d.kind === 'quest' && d.requiresQuest === questId &&
            this.quests[d.id]?.status === 'locked') {
          this.quests[d.id].status = 'active';
          say(`quest ${d.id} unlocked: ${d.title}`);
        }
      }
    }
  }

  snapshot(): {
    score: number; flags: { [k: string]: boolean };
    states: { [k: string]: string }; quests: QuestState[]; logTail: string[];
  } {
    return {
      score: this.score, flags: { ...this.flags }, states: { ...this.states },
      quests: Object.values(this.quests).map((q) => ({ ...q })),
      logTail: this.log.slice(-8),
    };
  }
}

// ---- Physics bodies from templates ----

export interface PhysicsBody {
  entityId: string;
  shape: 'circle' | 'box';
  x: number; y: number;
  radius: number; halfW: number; halfH: number;
  vx: number; vy: number;
  mass: number;
  /** Static bodies never move; dynamic bodies integrate + collide. */
  isStatic: boolean;
  restitution: number;
  friction: number;
}

const num = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;

/**
 * Derive a body from a template instance. Template params may set
 * physics: 'static' | 'dynamic' | 'none', mass, restitution,
 * friction, radius, size. Defaults: blocks static boxes, orbs
 * dynamic circles, everything else static circles.
 */
export function bodyFromEntity(
  entity: SceneEntity, template: EntityTemplate | undefined,
): PhysicsBody | null {
  const p = { ...(template?.params ?? {}), ...entity.params };
  if (p.physics === 'none') return null;
  const kind = template?.kind ?? 'entity';
  const shape: 'circle' | 'box' =
    p.shape === 'box' || p.shape === 'circle' ? p.shape
    : kind === 'block' ? 'box' : 'circle';
  const size = num(p.size, 34);
  const radius = num(p.radius, shape === 'box' ? size / 2 : 16);
  const isStatic = p.physics === 'static' ? true
    : p.physics === 'dynamic' ? false : kind === 'block';
  return {
    entityId: entity.id, shape,
    x: entity.position[0], y: entity.position[1],
    radius, halfW: size / 2, halfH: size / 2,
    vx: num(p.vx, 0), vy: num(p.vy, 0),
    mass: Math.max(0.01, num(p.mass, 1)),
    isStatic,
    restitution: Math.min(1, Math.max(0, num(p.restitution, 0.4))),
    friction: Math.min(1, Math.max(0, num(p.friction, 0.1))),
  };
}

export function bodiesFromScene(
  entities: SceneEntity[], templates: EntityTemplate[],
): PhysicsBody[] {
  const byId = new Map(templates.map((t) => [t.templateId, t]));
  const out: PhysicsBody[] = [];
  for (const e of entities) {
    const b = bodyFromEntity(e, byId.get(e.templateId));
    if (b) out.push(b);
  }
  return out;
}

/**
 * Fixed-step 2D integration with circle/box collision resolution.
 * Deterministic: same bodies + dt, same result, every language.
 */
export function stepBodies(
  bodies: PhysicsBody[], dt: number,
  opts: { gravity?: number; bounds?: { width: number; height: number } } = {},
): PhysicsBody[] {
  const gravity = opts.gravity ?? 0;
  for (const b of bodies) {
    if (b.isStatic) continue;
    b.vy += gravity * dt;
    b.x += b.vx * dt; b.y += b.vy * dt;
    const damp = Math.max(0, 1 - b.friction * dt);
    b.vx *= damp; b.vy *= damp;
    if (opts.bounds) {
      const r = b.shape === 'circle' ? b.radius : Math.max(b.halfW, b.halfH);
      if (b.x < r) { b.x = r; b.vx = Math.abs(b.vx) * b.restitution; }
      if (b.x > opts.bounds.width - r) { b.x = opts.bounds.width - r; b.vx = -Math.abs(b.vx) * b.restitution; }
      if (b.y < r) { b.y = r; b.vy = Math.abs(b.vy) * b.restitution; }
      if (b.y > opts.bounds.height - r) { b.y = opts.bounds.height - r; b.vy = -Math.abs(b.vy) * b.restitution; }
    }
  }
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      resolvePair(bodies[i], bodies[j]);
    }
  }
  return bodies;
}

function resolvePair(a: PhysicsBody, b: PhysicsBody): void {
  if (a.isStatic && b.isStatic) return;
  // Broad phase on bounding circles, then push out along the axis.
  const ra = a.shape === 'circle' ? a.radius : Math.hypot(a.halfW, a.halfH);
  const rb = b.shape === 'circle' ? b.radius : Math.hypot(b.halfW, b.halfH);
  let dx = b.x - a.x, dy = b.y - a.y;
  let dist = Math.hypot(dx, dy);
  const minDist = (a.shape === 'circle' ? a.radius : Math.min(a.halfW, a.halfH)) +
    (b.shape === 'circle' ? b.radius : Math.min(b.halfW, b.halfH));
  if (dist >= ra + rb || dist >= minDist) return;
  if (dist < 1e-9) { dx = 1; dy = 0; dist = 1; }
  const nx = dx / dist, ny = dy / dist;
  const push = minDist - dist;
  const invA = a.isStatic ? 0 : 1 / a.mass;
  const invB = b.isStatic ? 0 : 1 / b.mass;
  const invSum = invA + invB;
  if (invSum === 0) return;
  a.x -= nx * push * (invA / invSum); a.y -= ny * push * (invA / invSum);
  b.x += nx * push * (invB / invSum); b.y += ny * push * (invB / invSum);
  const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
  const vn = rvx * nx + rvy * ny;
  if (vn < 0) {
    const e = Math.min(a.restitution, b.restitution);
    const impulse = -(1 + e) * vn / invSum;
    a.vx -= impulse * invA * nx; a.vy -= impulse * invA * ny;
    b.vx += impulse * invB * nx; b.vy += impulse * invB * ny;
  }
}

// ---- Navigation grid + A* from the resolved scene ----

export interface NavGrid {
  cols: number; rows: number; cell: number;
  /** Row-major walkable flags. */
  walkable: boolean[];
}

export function buildNavGrid(
  bodies: PhysicsBody[], bounds: { width: number; height: number },
  cell = 40, agentRadius = 14,
): NavGrid {
  const cols = Math.max(1, Math.floor(bounds.width / cell));
  const rows = Math.max(1, Math.floor(bounds.height / cell));
  const walkable = new Array<boolean>(cols * rows).fill(true);
  for (const b of bodies) {
    if (!b.isStatic) continue;
    const r = (b.shape === 'circle' ? b.radius : Math.max(b.halfW, b.halfH)) + agentRadius;
    const c0 = Math.max(0, Math.floor((b.x - r) / cell));
    const c1 = Math.min(cols - 1, Math.floor((b.x + r) / cell));
    const r0 = Math.max(0, Math.floor((b.y - r) / cell));
    const r1 = Math.min(rows - 1, Math.floor((b.y + r) / cell));
    for (let y = r0; y <= r1; y++) {
      for (let x = c0; x <= c1; x++) {
        const cx = (x + 0.5) * cell, cy = (y + 0.5) * cell;
        if (Math.hypot(cx - b.x, cy - b.y) <= r) walkable[y * cols + x] = false;
      }
    }
  }
  return { cols, rows, cell, walkable };
}

function nearestWalkable(grid: NavGrid, x: number, y: number): number {
  const c = Math.min(grid.cols - 1, Math.max(0, Math.floor(x / grid.cell)));
  const r = Math.min(grid.rows - 1, Math.max(0, Math.floor(y / grid.cell)));
  if (grid.walkable[r * grid.cols + c]) return r * grid.cols + c;
  for (let ring = 1; ring < Math.max(grid.cols, grid.rows); ring++) {
    for (let dy = -ring; dy <= ring; dy++) {
      for (let dx = -ring; dx <= ring; dx++) {
        const cc = c + dx, rr = r + dy;
        if (cc < 0 || rr < 0 || cc >= grid.cols || rr >= grid.rows) continue;
        if (grid.walkable[rr * grid.cols + cc]) return rr * grid.cols + cc;
      }
    }
  }
  return -1;
}

/** A* path (world points, cell centers) or [] when unreachable. */
export function findPath(
  grid: NavGrid, from: [number, number], to: [number, number],
): [number, number][] {
  const start = nearestWalkable(grid, from[0], from[1]);
  const goal = nearestWalkable(grid, to[0], to[1]);
  if (start < 0 || goal < 0) return [];
  const { cols, rows, cell, walkable } = grid;
  const gx = goal % cols, gy = Math.floor(goal / cols);
  const gScore = new Map<number, number>([[start, 0]]);
  const cameFrom = new Map<number, number>();
  const open = new Set<number>([start]);
  const h = (i: number) =>
    Math.abs((i % cols) - gx) + Math.abs(Math.floor(i / cols) - gy);
  while (open.size) {
    let cur = -1, best = Infinity;
    for (const i of open) {
      const f = (gScore.get(i) ?? Infinity) + h(i);
      if (f < best) { best = f; cur = i; }
    }
    if (cur === goal) {
      const path: [number, number][] = [];
      let i: number | undefined = cur;
      while (i !== undefined) {
        path.unshift([(i % cols + 0.5) * cell, (Math.floor(i / cols) + 0.5) * cell]);
        i = cameFrom.get(i);
      }
      return path;
    }
    open.delete(cur);
    const cx = cur % cols, cy = Math.floor(cur / cols);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const ni = ny * cols + nx;
      if (!walkable[ni]) continue;
      const g = (gScore.get(cur) ?? Infinity) + 1;
      if (g < (gScore.get(ni) ?? Infinity)) {
        gScore.set(ni, g); cameFrom.set(ni, cur); open.add(ni);
      }
    }
  }
  return [];
}

// ---- Debugger overlays + live inspection (pure draw data) ----

export type OverlayCommand =
  | { type: 'circle'; x: number; y: number; r: number; label: string; color: string }
  | { type: 'box'; x: number; y: number; w: number; h: number; label: string; color: string }
  | { type: 'cell'; x: number; y: number; size: number; blocked: boolean }
  | { type: 'path'; points: [number, number][] }
  | { type: 'label'; x: number; y: number; text: string };

export function debugOverlay(opts: {
  bodies?: PhysicsBody[]; nav?: NavGrid; path?: [number, number][];
  showColliders?: boolean; showNav?: boolean;
}): OverlayCommand[] {
  const out: OverlayCommand[] = [];
  if (opts.showNav && opts.nav) {
    const { cols, rows, cell, walkable } = opts.nav;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (!walkable[y * cols + x]) {
          out.push({ type: 'cell', x: x * cell, y: y * cell, size: cell, blocked: true });
        }
      }
    }
  }
  if (opts.showColliders && opts.bodies) {
    for (const b of opts.bodies) {
      const color = b.isStatic ? '#f87171' : '#4ade80';
      if (b.shape === 'circle') {
        out.push({ type: 'circle', x: b.x, y: b.y, r: b.radius, label: b.entityId, color });
      } else {
        out.push({ type: 'box', x: b.x - b.halfW, y: b.y - b.halfH,
          w: b.halfW * 2, h: b.halfH * 2, label: b.entityId, color });
      }
      out.push({ type: 'label', x: b.x, y: b.y - b.radius - 6,
        text: `${b.entityId} ${b.isStatic ? 'static' : 'dynamic'}` });
    }
  }
  if (opts.path && opts.path.length > 1) out.push({ type: 'path', points: opts.path });
  return out;
}

/** Live entity/state inspection lines for the PIE panel. */
export function inspectLines(opts: {
  entities: SceneEntity[]; templates: EntityTemplate[];
  runtime: LogicRuntime; tick: number; playing: boolean;
  selectedId?: string | null;
}): string[] {
  const kindOf = new Map(opts.templates.map((t) => [t.templateId, t.kind]));
  const snap = opts.runtime.snapshot();
  const lines = [
    `PIE ${opts.playing ? 'playing' : 'paused'} tick ${opts.tick} · entities ${opts.entities.length} · score ${snap.score}`,
  ];
  for (const [id, state] of Object.entries(snap.states)) lines.push(`state ${id}: ${state}`);
  for (const q of snap.quests) {
    lines.push(`quest ${q.id} [${q.status}] ${q.progress}/${q.target} ${q.title}`);
  }
  for (const [flag, value] of Object.entries(snap.flags)) lines.push(`flag ${flag}=${value}`);
  const sel = opts.entities.find((e) => e.id === opts.selectedId);
  if (sel) {
    lines.push(`selected ${sel.id} (${kindOf.get(sel.templateId) ?? '?'}) ` +
      `@ ${Math.round(sel.position[0])},${Math.round(sel.position[1])} ` +
      `params ${JSON.stringify(sel.params)}`);
  }
  return lines;
}
