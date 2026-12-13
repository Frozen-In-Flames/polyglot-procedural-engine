// Physics depth: cloth, ragdoll chain, simple vehicle, destructible
// voxels. Verlet/constraint math, deterministic, zero assets.
export type V3 = [number, number, number];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export class Cloth {
  pos: V3[] = []; prev: V3[] = []; private cons: [number, number, number][] = [];
  constructor(readonly w: number, readonly h: number, spacing = 0.2, origin: V3 = [0, 2, 0]) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p: V3 = [origin[0] + x * spacing, origin[1] - y * spacing, origin[2]];
      this.pos.push(p); this.prev.push([...p]); }
    const idx = (x: number, y: number) => y * w + x;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (x + 1 < w) this.cons.push([idx(x, y), idx(x + 1, y), spacing]);
      if (y + 1 < h) this.cons.push([idx(x, y), idx(x, y + 1), spacing]); }
  }
  step(dt: number, gravity = -9.8, iterations = 3) {
    for (let i = 0; i < this.pos.length; i++) {
      if (i < this.w) continue; // pinned top row
      const p = this.pos[i], q = this.prev[i];
      const next: V3 = [p[0] + (p[0] - q[0]) * 0.99, p[1] + (p[1] - q[1]) * 0.99 + gravity * dt * dt, p[2] + (p[2] - q[2]) * 0.99];
      this.prev[i] = [...p]; this.pos[i] = next; }
    for (let it = 0; it < iterations; it++) for (const [a, b, rest] of this.cons) {
      const d = sub(this.pos[b], this.pos[a]); const l = len(d) || 1e-9; const diff = (l - rest) / l;
      const pinnedA = a < this.w, pinnedB = b < this.w;
      if (!pinnedA) this.pos[a] = this.pos[a].map((v, j) => v + d[j] * diff * (pinnedB ? 1 : 0.5)) as V3;
      if (!pinnedB) this.pos[b] = this.pos[b].map((v, j) => v - d[j] * diff * (pinnedA ? 1 : 0.5)) as V3; }
  }
  maxConstraintError() { return Math.max(...this.cons.map(([a, b, r]) => Math.abs(len(sub(this.pos[b], this.pos[a])) - r))); }
}
export class RagdollChain {
  joints: V3[]; private prev: V3[];
  constructor(start: V3, readonly boneLengths: number[]) {
    this.joints = [start]; let y = start[1];
    for (const l of boneLengths) { y -= l; this.joints.push([start[0], y, start[2]]); }
    this.prev = this.joints.map(p => [...p] as V3); }
  step(dt: number, floorY = 0) {
    for (let i = 1; i < this.joints.length; i++) { const p = this.joints[i], q = this.prev[i];
      this.prev[i] = [...p];
      this.joints[i] = [p[0] + (p[0] - q[0]) * 0.98, Math.max(floorY, p[1] + (p[1] - q[1]) * 0.98 - 9.8 * dt * dt), p[2] + (p[2] - q[2]) * 0.98]; }
    for (let it = 0; it < 4; it++) for (let i = 0; i < this.boneLengths.length; i++) {
      const a = this.joints[i], b = this.joints[i + 1]; const d = sub(b, a); const l = len(d) || 1e-9;
      const diff = (l - this.boneLengths[i]) / l;
      this.joints[i + 1] = b.map((v, j) => Math.max(j === 1 ? floorY : -Infinity, v - d[j] * diff)) as V3; }
  }
}
export class Vehicle {
  position: V3 = [0, 0, 0]; heading = 0; speed = 0;
  constructor(readonly wheelBase = 2.6, readonly maxSteer = 0.55) {}
  step(dt: number, throttle: number, steer: number) {
    this.speed += (throttle * 8 - this.speed * 0.6) * dt;
    const angle = Math.max(-this.maxSteer, Math.min(this.maxSteer, steer * this.maxSteer));
    this.heading += (this.speed / this.wheelBase) * Math.tan(angle) * dt;
    this.position[0] += Math.sin(this.heading) * this.speed * dt;
    this.position[2] += Math.cos(this.heading) * this.speed * dt;
    return { position: [...this.position] as V3, heading: this.heading, speed: this.speed };
  }
}
export class DestructibleVoxels {
  private cells = new Map<string, number>();
  constructor(readonly strength = 10) {}
  private key(x: number, y: number, z: number) { return `${x},${y},${z}`; }
  add(x: number, y: number, z: number, hp = this.strength) { this.cells.set(this.key(x, y, z), hp); }
  damage(x: number, y: number, z: number, amount: number) {
    const k = this.key(x, y, z); const hp = this.cells.get(k); if (hp === undefined) return { destroyed: false, remaining: null };
    const remaining = hp - amount;
    if (remaining <= 0) { this.cells.delete(k); return { destroyed: true, remaining: 0 }; }
    this.cells.set(k, remaining); return { destroyed: false, remaining }; }
  blast(cx: number, cy: number, cz: number, radius: number, power: number) {
    let destroyed = 0;
    for (const k of [...this.cells.keys()]) { const [x, y, z] = k.split(',').map(Number);
      const d = Math.hypot(x - cx, y - cy, z - cz);
      if (d <= radius && this.damage(x, y, z, power * (1 - d / (radius + 1))).destroyed) destroyed++; }
    return destroyed; }
  get count() { return this.cells.size; }
}
