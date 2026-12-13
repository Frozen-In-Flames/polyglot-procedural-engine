// innovators/index.ts - clean-room capabilities studied from the field's
// innovators. No third-party code, assets, or trademarks. Legal routes and
// ranking: INNOVATORS.md. Every system is original PPE code, deterministic,
// and measured by test/innovators.test.ts.
//
// Carmack/id: frame-budget discipline -> AdaptiveResolution.
// Sweeney/Epic: virtualized geometry + visual logic -> ClusterLod, LogicGraph.
// Valve: UGC sharing -> seed share codes with checksum.
// Perlin/Quilez: procedural fields already in math/sdf.ts; here domain-warp
//   material field sampling reuses that lineage without duplicating noise.
// Roosendaal/Blender: non-destructive modifier stack.
// Linietsky/Godot: signals between scene nodes.
// Unity founders: prefab variants with override resolution.
// Luckey/Abrash: pose prediction (late-latch style) for XR comfort.
// Garriott: NPC schedules + virtue ledger in a simulated world.
// Will Wright: emergence toy - rules in, behavior out, seed-reproducible.
// Kojima: cinematic shot planner + asynchronous strand messages.

export type Vec3 = [number, number, number];
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// --- Unity-class: prefab variants -------------------------------------------
export interface PrefabNode { name: string; props: Record<string, unknown>; children?: PrefabNode[] }
export interface PrefabVariant { base: PrefabNode; overrides: Record<string, Record<string, unknown>> }
/** Resolve variant overrides by node path (a/b/c), base never mutated. */
export function resolvePrefab(v: PrefabVariant): PrefabNode {
  const walk = (n: PrefabNode, path: string): PrefabNode => ({
    name: n.name,
    props: { ...n.props, ...(v.overrides[path] ?? {}) },
    children: n.children?.map(c => walk(c, `${path}/${c.name}`)),
  });
  return walk(v.base, v.base.name);
}

// --- Blender-class: non-destructive modifier stack --------------------------
export type Modifier<T> = { name: string; enabled: boolean; apply: (v: T) => T };
export function runModifiers<T>(input: T, stack: Modifier<T>[]): T {
  return stack.reduce((v, m) => (m.enabled ? m.apply(v) : v), input);
}

// --- Godot-class: signals ----------------------------------------------------
export class SignalBus {
  private handlers = new Map<string, Set<(payload: unknown) => void>>();
  on(signal: string, fn: (payload: unknown) => void): () => void {
    if (!this.handlers.has(signal)) this.handlers.set(signal, new Set());
    this.handlers.get(signal)!.add(fn);
    return () => this.handlers.get(signal)?.delete(fn);
  }
  emit(signal: string, payload?: unknown): number {
    let n = 0;
    for (const fn of this.handlers.get(signal) ?? []) { fn(payload); n++; }
    return n;
  }
}

// --- Epic-class: visual logic graph (clean-room) ----------------------------
export interface LogicNode { id: string; op: 'const' | 'add' | 'mul' | 'gt' | 'select' | 'input'; value?: number; inputs?: string[] }
export function evalLogic(nodes: LogicNode[], inputs: Record<string, number>): Record<string, number> {
  const byId = new Map(nodes.map(n => [n.id, n]));
  const out: Record<string, number> = {};
  const visiting = new Set<string>();
  const ev = (id: string): number => {
    if (id in out) return out[id];
    const n = byId.get(id);
    if (!n) throw new Error(`unknown logic node ${id}`);
    if (visiting.has(id)) throw new Error(`logic cycle at ${id}`);
    visiting.add(id);
    const ins = (n.inputs ?? []).map(ev);
    let r: number;
    switch (n.op) {
      case 'const': r = n.value ?? 0; break;
      case 'input': r = inputs[id] ?? 0; break;
      case 'add': r = ins.reduce((a, b) => a + b, 0); break;
      case 'mul': r = ins.reduce((a, b) => a * b, 1); break;
      case 'gt': r = ins[0] > ins[1] ? 1 : 0; break;
      case 'select': r = ins[0] ? ins[1] : ins[2]; break;
    }
    visiting.delete(id);
    out[id] = r;
    return r;
  };
  for (const n of nodes) ev(n.id);
  return out;
}

// --- Epic-class: virtualized cluster LOD ------------------------------------
export interface Cluster { id: string; center: Vec3; radius: number; triangles: number; error: number }
/** Pick clusters within screen-space error budget; nearer/finer wins, total
 *  triangles capped. Returns chosen ids and measured triangle total. */
export function selectClusters(clusters: Cluster[], camera: Vec3, maxErrorPx: number, triBudget: number, focalPx = 1000): { ids: string[]; triangles: number } {
  const scored = clusters.map(c => {
    const d = Math.max(0.001, Math.hypot(c.center[0] - camera[0], c.center[1] - camera[1], c.center[2] - camera[2]) - c.radius);
    return { c, px: (c.error * focalPx) / d };
  }).filter(s => s.px <= maxErrorPx || s.c.error === 0)
    .sort((a, b) => b.px - a.px);
  const ids: string[] = []; let triangles = 0;
  for (const s of scored) {
    if (triangles + s.c.triangles > triBudget && ids.length) continue;
    ids.push(s.c.id); triangles += s.c.triangles;
  }
  return { ids, triangles };
}

// --- Carmack/Abrash: adaptive resolution under frame budget -----------------
export class AdaptiveResolution {
  scale = 1;
  constructor(private targetMs = 11.1, private min = 0.5, private max = 1.25) {}
  /** Feed measured frame ms; returns render scale. Hysteresis avoids oscillation. */
  update(frameMs: number): number {
    if (frameMs > this.targetMs * 1.1) this.scale = clamp(this.scale * (this.targetMs / frameMs), this.min, this.max);
    else if (frameMs < this.targetMs * 0.85) this.scale = clamp(this.scale * 1.05, this.min, this.max);
    return this.scale;
  }
}

// --- Luckey/Abrash: pose prediction -----------------------------------------
export interface Pose { pos: Vec3; vel: Vec3; yaw: number; yawRate: number }
/** Predict pose dt ahead (late-latch style); dt clamped to sane horizon. */
export function predictPose(p: Pose, dtSeconds: number): Pose {
  const dt = clamp(dtSeconds, 0, 0.05);
  return {
    pos: [p.pos[0] + p.vel[0] * dt, p.pos[1] + p.vel[1] * dt, p.pos[2] + p.vel[2] * dt],
    vel: [...p.vel] as Vec3, yaw: p.yaw + p.yawRate * dt, yawRate: p.yawRate,
  };
}

// --- Garriott: NPC schedules + virtue ---------------------------------------
export interface ScheduleEntry { fromHour: number; activity: string; place: string }
export function npcActivity(schedule: ScheduleEntry[], hour: number): ScheduleEntry {
  const sorted = [...schedule].sort((a, b) => a.fromHour - b.fromHour);
  let cur = sorted[sorted.length - 1];
  for (const e of sorted) if (hour >= e.fromHour) cur = e;
  return cur;
}
export class VirtueLedger {
  private scores = new Map<string, number>();
  record(virtue: string, delta: number): number {
    const v = clamp((this.scores.get(virtue) ?? 0) + delta, -100, 100);
    this.scores.set(virtue, v); return v;
  }
  get(virtue: string): number { return this.scores.get(virtue) ?? 0; }
}

// --- Will Wright: emergence toy ---------------------------------------------
/** Deterministic cellular emergence: rules in, behavior out, seed exact. */
export function emergenceStep(grid: number[], w: number, h: number): number[] {
  const next = new Array(w * h).fill(0);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const xx = (x + dx + w) % w, yy = (y + dy + h) % h;
      n += grid[yy * w + xx] ? 1 : 0;
    }
    const alive = grid[y * w + x] ? 1 : 0;
    next[y * w + x] = alive ? (n === 2 || n === 3 ? 1 : 0) : (n === 3 ? 1 : 0);
  }
  return next;
}

// --- Kojima: strand messages + cinematic shots ------------------------------
export interface StrandMessage { id: string; at: Vec3; text: string; likes: number; author: string }
export class StrandBoard {
  private msgs: StrandMessage[] = [];
  post(m: StrandMessage): void { this.msgs.push(m); }
  /** Messages a later player finds near a place, most-liked first. */
  nearby(at: Vec3, radius: number): StrandMessage[] {
    return this.msgs
      .filter(m => Math.hypot(m.at[0] - at[0], m.at[1] - at[1], m.at[2] - at[2]) <= radius)
      .sort((a, b) => b.likes - a.likes);
  }
}
export interface Shot { kind: 'wide' | 'medium' | 'close'; camera: Vec3; lookAt: Vec3; durationS: number }
/** Plan a three-shot cinematic beat around a subject, rule-of-thirds offset. */
export function planShots(subject: Vec3, facingYaw: number): Shot[] {
  const f: Vec3 = [Math.sin(facingYaw), 0, Math.cos(facingYaw)];
  const r: Vec3 = [f[2], 0, -f[0]];
  const at = (dist: number, side: number, height: number): Vec3 => [
    subject[0] + f[0] * dist + r[0] * side, subject[1] + height,
    subject[2] + f[2] * dist + r[2] * side];
  return [
    { kind: 'wide', camera: at(14, 4, 5), lookAt: subject, durationS: 3 },
    { kind: 'medium', camera: at(6, 2, 1.8), lookAt: subject, durationS: 2.5 },
    { kind: 'close', camera: at(2.2, 0.7, 0.4), lookAt: subject, durationS: 2 },
  ];
}

// --- Valve-class: UGC seed share codes --------------------------------------
const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export function seedShareCode(seed: number): string {
  let s = seed >>> 0, body = '';
  for (let i = 0; i < 7; i++) { body = B32[s % 32] + body; s = Math.floor(s / 32); }
  let check = 0;
  for (const ch of body) check = (check * 31 + B32.indexOf(ch)) % 32;
  return `PPE-${body}${B32[check]}`;
}
export function parseSeedShareCode(code: string): number | null {
  const m = /^PPE-([0-9A-Z]{8})$/.exec(code.trim().toUpperCase());
  if (!m) return null;
  const body = m[1].slice(0, 7);
  let check = 0;
  for (const ch of body) { const i = B32.indexOf(ch); if (i < 0) return null; check = (check * 31 + i) % 32; }
  if (B32[check] !== m[1][7]) return null;
  let seed = 0;
  for (const ch of body) seed = seed * 32 + B32.indexOf(ch);
  return seed >>> 0;
}

// --- Perlin/Quilez lineage: domain-warped material field --------------------
/** Smooth value field with domain warp; deterministic, range about [-1,1].
 *  Original implementation; complements math/sdf.ts noise, no copied code. */
export function warpedField(x: number, y: number, seed = 1): number {
  const hash = (ix: number, iy: number) => {
    let h = (ix * 374761393 + iy * 668265263 + seed * 2246822519) >>> 0;
    h = ((h ^ (h >> 13)) * 1274126177) >>> 0;
    return ((h ^ (h >> 16)) >>> 0) / 4294967295 * 2 - 1;
  };
  const noise = (px: number, py: number) => {
    const ix = Math.floor(px), iy = Math.floor(py);
    const fx = px - ix, fy = py - iy;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
  const qx = noise(x, y), qy = noise(x + 5.2, y + 1.3);
  return clamp(noise(x + 2.4 * qx, y + 2.4 * qy), -1, 1);
}
