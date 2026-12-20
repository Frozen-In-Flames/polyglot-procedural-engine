// Direct Mesh Control, click-and-drag hotkeys, and Rig To Mesh by
// anatomy. PPE could sample clips and solve two-bone IK, but an
// animator had no way to grab the mesh itself: no anatomical rig, no
// skin weights binding mesh to bones, no direct manipulation, and no
// hotkey grammar for posing. This module is that layer, zero assets:
// the skeleton is anatomical proportions, the mesh is generated tubes
// around the bones, skin weights come from distance to bone segments,
// and posing is direct manipulation under bone-length and joint
// range-of-motion constraints.
import type { Vec3 } from './runtime.js';

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 =>
  [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const norm = (a: Vec3): Vec3 => { const n = len(a) || 1; return mul(a, 1 / n); };
const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clone = (a: Vec3): Vec3 => [a[0], a[1], a[2]];

/** Rotation aligning unit vector `from` to unit vector `to`, applied
 * to `v` (Rodrigues). Identity when parallel, deterministic flip
 * axis when antiparallel. */
export function rotateAlign(from: Vec3, to: Vec3, v: Vec3): Vec3 {
  const f = norm(from), t = norm(to);
  const d = Math.max(-1, Math.min(1, dot(f, t)));
  if (d > 0.999999) return clone(v);
  if (d < -0.999999) {
    const axis = norm(Math.abs(f[1]) < 0.9 ? cross(f, [0, 1, 0]) : cross(f, [1, 0, 0]));
    return sub(mul(axis, 2 * dot(axis, v)), v);
  }
  const axis = cross(f, t);
  const s = len(axis), c = d;
  const k = norm(axis);
  // v' = v*c + (k x v)*s + k*(k.v)*(1-c)
  return add(add(mul(v, c), mul(cross(k, v), s)), mul(k, dot(k, v) * (1 - c)));
}

export function rotateAxis(v: Vec3, axis: Vec3, angle: number): Vec3 {
  const k = norm(axis), c = Math.cos(angle), s = Math.sin(angle);
  return add(add(mul(v, c), mul(cross(k, v), s)), mul(k, dot(k, v) * (1 - c)));
}

// ------------------------------------------------------------------
// Rig To Mesh by anatomy
// ------------------------------------------------------------------

export interface AnatomyJoint {
  name: string;
  parent: string | null;
  /** Rest offset from parent, as fractions of total height.
   * y up, x to the character's left, z forward. */
  offset: Vec3;
  /** Mesh tube radius around the bone ending at this joint,
   * as a fraction of height. */
  radius: number;
  /** Anatomical range of motion: max bend from the rest direction
   * of the incoming bone relative to its parent bone, degrees. */
  maxBendDeg: number;
  /** Hinge joints (elbow, knee) bend one way only. */
  hinge?: boolean;
}

/** Humanoid anatomy in height fractions (head ~1/7.5 of height,
 * hips at 0.53, shoulder line 0.82, wrist at hip height in rest). */
export const ANATOMY: AnatomyJoint[] = [
  { name: 'hips', parent: null, offset: [0, 0.53, 0], radius: 0.085, maxBendDeg: 180 },
  { name: 'spine', parent: 'hips', offset: [0, 0.12, 0], radius: 0.075, maxBendDeg: 45 },
  { name: 'chest', parent: 'spine', offset: [0, 0.13, 0], radius: 0.085, maxBendDeg: 40 },
  { name: 'neck', parent: 'chest', offset: [0, 0.07, 0], radius: 0.035, maxBendDeg: 50 },
  { name: 'head', parent: 'neck', offset: [0, 0.09, 0], radius: 0.062, maxBendDeg: 55 },
  { name: 'shoulderL', parent: 'chest', offset: [0.11, 0.045, 0], radius: 0.045, maxBendDeg: 170 },
  { name: 'elbowL', parent: 'shoulderL', offset: [0.035, -0.17, 0], radius: 0.038, maxBendDeg: 145, hinge: true },
  { name: 'wristL', parent: 'elbowL', offset: [0.02, -0.155, 0], radius: 0.028, maxBendDeg: 80 },
  { name: 'shoulderR', parent: 'chest', offset: [-0.11, 0.045, 0], radius: 0.045, maxBendDeg: 170 },
  { name: 'elbowR', parent: 'shoulderR', offset: [-0.035, -0.17, 0], radius: 0.038, maxBendDeg: 145, hinge: true },
  { name: 'wristR', parent: 'elbowR', offset: [-0.02, -0.155, 0], radius: 0.028, maxBendDeg: 80 },
  { name: 'hipL', parent: 'hips', offset: [0.055, -0.03, 0], radius: 0.065, maxBendDeg: 130 },
  { name: 'kneeL', parent: 'hipL', offset: [0.01, -0.245, 0], radius: 0.05, maxBendDeg: 140, hinge: true },
  { name: 'ankleL', parent: 'kneeL', offset: [0, -0.24, 0], radius: 0.035, maxBendDeg: 60 },
  { name: 'toeL', parent: 'ankleL', offset: [0, -0.015, 0.075], radius: 0.026, maxBendDeg: 60 },
  { name: 'hipR', parent: 'hips', offset: [-0.055, -0.03, 0], radius: 0.065, maxBendDeg: 130 },
  { name: 'kneeR', parent: 'hipR', offset: [-0.01, -0.245, 0], radius: 0.05, maxBendDeg: 140, hinge: true },
  { name: 'ankleR', parent: 'kneeR', offset: [0, -0.24, 0], radius: 0.035, maxBendDeg: 60 },
  { name: 'toeR', parent: 'ankleR', offset: [0, -0.015, 0.075], radius: 0.026, maxBendDeg: 60 },
];

export interface Rig {
  height: number;
  joints: AnatomyJoint[];
  byName: Map<string, AnatomyJoint>;
  children: Map<string, string[]>;
  rest: Map<string, Vec3>;
  /** Bone length joint->parent, 0 for root. */
  boneLength: Map<string, number>;
}

export function buildAnatomyRig(height = 1.8, anatomy: AnatomyJoint[] = ANATOMY): Rig {
  const byName = new Map(anatomy.map(j => [j.name, j]));
  const children = new Map<string, string[]>(anatomy.map(j => [j.name, []]));
  const rest = new Map<string, Vec3>();
  const boneLength = new Map<string, number>();
  for (const j of anatomy) {
    if (j.parent) {
      if (!byName.has(j.parent)) throw new Error(`unknown parent ${j.parent}`);
      children.get(j.parent)!.push(j.name);
      rest.set(j.name, add(rest.get(j.parent)!, mul(j.offset, height)));
      boneLength.set(j.name, len(mul(j.offset, height)));
    } else {
      rest.set(j.name, mul(j.offset, height));
      boneLength.set(j.name, 0);
    }
  }
  return { height, joints: anatomy, byName, children, rest, boneLength };
}

/** IK chain ending at `joint`: walks up until a branch/root joint
 * (hips, chest) so dragging a wrist solves shoulder-elbow-wrist and
 * dragging an ankle solves hip-knee-ankle. */
export function ikChain(rig: Rig, joint: string): string[] {
  // Base is the limb root (shoulder/hip/neck), fixed during the
  // solve; the torso joints above it are posed by dragging them.
  const chain = [joint];
  let cur = rig.byName.get(joint);
  while (cur?.parent && cur.parent !== 'hips' && cur.parent !== 'chest') {
    chain.unshift(cur.parent);
    cur = rig.byName.get(cur.parent);
  }
  return chain;
}

export interface SkinWeight { bone: string; weight: number }
export interface RigMesh {
  /** Bind-pose vertex positions. */
  vertices: Vec3[];
  indices: number[];
  /** Per-vertex skin weights over bones (bone = joint ending it). */
  weights: SkinWeight[][];
  /** Dominant bone per vertex, for coloring/inspection. */
  boneOf: string[];
}

function distToSegment(p: Vec3, a: Vec3, b: Vec3): number {
  const ab = sub(b, a);
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / Math.max(1e-12, dot(ab, ab))));
  return len(sub(p, add(a, mul(ab, t))));
}

/** Generate the mesh from the rig: a tapered tube per bone, then
 * skin weights from inverse-square distance to every bone segment,
 * top 4 kept and normalized. The mesh is the rig, fleshed out. */
export function buildRigMesh(rig: Rig, radial = 8, rings = 3): RigMesh {
  const vertices: Vec3[] = [];
  const indices: number[] = [];
  const boneOf: string[] = [];
  const bones = rig.joints.filter(j => j.parent);
  for (const j of bones) {
    const a = rig.rest.get(j.parent!)!, b = rig.rest.get(j.name)!;
    const dir = norm(sub(b, a));
    const u = norm(Math.abs(dir[1]) < 0.9 ? cross(dir, [0, 1, 0]) : cross(dir, [1, 0, 0]));
    const v = cross(dir, u);
    const rParent = rig.byName.get(j.parent!)!.radius * rig.height;
    const rJoint = j.radius * rig.height;
    const base = vertices.length;
    for (let ring = 0; ring <= rings; ring++) {
      const t = ring / rings;
      const center = lerp3(a, b, t);
      // Slight muscle bulge mid-bone, taper at the joint.
      const r = (rParent + (rJoint - rParent) * t) * (1 + 0.18 * Math.sin(t * Math.PI));
      for (let s = 0; s < radial; s++) {
        const th = (s / radial) * Math.PI * 2;
        const off = add(mul(u, Math.cos(th) * r), mul(v, Math.sin(th) * r));
        vertices.push(add(center, off));
        boneOf.push(j.name);
      }
    }
    for (let ring = 0; ring < rings; ring++) {
      for (let s = 0; s < radial; s++) {
        const s2 = (s + 1) % radial;
        const i0 = base + ring * radial + s, i1 = base + ring * radial + s2;
        const i2 = base + (ring + 1) * radial + s, i3 = base + (ring + 1) * radial + s2;
        indices.push(i0, i2, i1, i1, i2, i3);
      }
    }
    // End cap fan at the joint so limbs close.
    const capCenter = vertices.length;
    vertices.push(add(b, mul(dir, rJoint * 0.7)));
    boneOf.push(j.name);
    const lastRing = base + rings * radial;
    for (let s = 0; s < radial; s++) {
      indices.push(lastRing + s, capCenter, lastRing + (s + 1) % radial);
    }
  }
  const weights: SkinWeight[][] = vertices.map(p => {
    const scored = bones.map(j => {
      const d = distToSegment(p, rig.rest.get(j.parent!)!, rig.rest.get(j.name)!);
      return { bone: j.name, weight: 1 / (d * d + 0.0004) };
    }).sort((x, y) => y.weight - x.weight).slice(0, 4);
    const total = scored.reduce((s, w) => s + w.weight, 0);
    return scored.map(w => ({ bone: w.bone, weight: w.weight / total }));
  });
  return { vertices, indices, weights, boneOf };
}

/** Linear blend skinning. Each bone transform rotates the rest
 * segment direction onto the posed direction about the parent joint.
 * At rest pose this is the identity, exactly. */
export function skinMesh(rig: Rig, mesh: RigMesh, pose: Map<string, Vec3>,
  offsets?: Vec3[]): Vec3[] {
  const boneXform = new Map<string, (p: Vec3) => Vec3>();
  for (const j of rig.joints) {
    if (!j.parent) continue;
    const restA = rig.rest.get(j.parent)!, restB = rig.rest.get(j.name)!;
    const poseA = pose.get(j.parent)!, poseB = pose.get(j.name)!;
    const restDir = sub(restB, restA), poseDir = sub(poseB, poseA);
    boneXform.set(j.name, (p: Vec3) =>
      add(poseA, rotateAlign(restDir, poseDir, sub(p, restA))));
  }
  return mesh.vertices.map((p, i) => {
    const src = offsets ? add(p, offsets[i]) : p;
    let out: Vec3 = [0, 0, 0];
    for (const w of mesh.weights[i]) {
      out = add(out, mul(boneXform.get(w.bone)!(src), w.weight));
    }
    return out;
  });
}

// ------------------------------------------------------------------
// Direct Mesh Control
// ------------------------------------------------------------------

export interface PoseSnapshot {
  joints: Record<string, Vec3>;
  offsets: Vec3[];
}
export interface Keyframe { time: number; joints: Record<string, Vec3> }

/** FABRIK: move chain joints so the end reaches `target`, base
 * fixed, every segment length preserved. Returns reached flag. */
export function fabrik(points: Vec3[], lengths: number[], target: Vec3,
  iterations = 24): { points: Vec3[]; reached: boolean } {
  const pts = points.map(clone);
  const base = clone(pts[0]);
  const total = lengths.reduce((s, l) => s + l, 0);
  if (len(sub(target, base)) >= total) {
    // Stretch straight at the target, lengths exact.
    const dir = norm(sub(target, base));
    let acc = 0;
    for (let i = 1; i < pts.length; i++) { acc += lengths[i - 1]; pts[i] = add(base, mul(dir, acc)); }
    return { points: pts, reached: false };
  }
  for (let iter = 0; iter < iterations; iter++) {
    pts[pts.length - 1] = clone(target);
    for (let i = pts.length - 2; i >= 0; i--) {
      const dir = norm(sub(pts[i], pts[i + 1]));
      pts[i] = add(pts[i + 1], mul(dir, lengths[i]));
    }
    pts[0] = clone(base);
    for (let i = 1; i < pts.length; i++) {
      const dir = norm(sub(pts[i], pts[i - 1]));
      pts[i] = add(pts[i - 1], mul(dir, lengths[i - 1]));
    }
    if (len(sub(pts[pts.length - 1], target)) < 1e-5) break;
  }
  return { points: pts, reached: len(sub(pts[pts.length - 1], target)) < 1e-3 };
}

export class DirectMeshControl {
  readonly rig: Rig;
  readonly mesh: RigMesh;
  pose: Map<string, Vec3>;
  /** Per-vertex sculpt offsets in bind space (grab brush). */
  offsets: Vec3[];
  selected: string | null = null;
  private undoStack: PoseSnapshot[] = [];
  private redoStack: PoseSnapshot[] = [];
  keyframes: Keyframe[] = [];

  constructor(height = 1.8, anatomy: AnatomyJoint[] = ANATOMY) {
    this.rig = buildAnatomyRig(height, anatomy);
    this.mesh = buildRigMesh(this.rig);
    this.pose = new Map([...this.rig.rest].map(([k, v]) => [k, clone(v)]));
    this.offsets = this.mesh.vertices.map(() => [0, 0, 0] as Vec3);
  }

  snapshot(): PoseSnapshot {
    return {
      joints: Object.fromEntries([...this.pose].map(([k, v]) => [k, clone(v)])),
      offsets: this.offsets.map(clone),
    };
  }
  restore(s: PoseSnapshot) {
    this.pose = new Map(Object.entries(s.joints).map(([k, v]) => [k, clone(v)]));
    this.offsets = s.offsets.map(clone);
  }
  /** Call before a drag/edit so Ctrl+Z and Esc can return here. */
  checkpoint() {
    this.undoStack.push(this.snapshot());
    if (this.undoStack.length > 100) this.undoStack.shift();
    this.redoStack = [];
  }
  undo(): boolean {
    const s = this.undoStack.pop();
    if (!s) return false;
    this.redoStack.push(this.snapshot());
    this.restore(s);
    return true;
  }
  redo(): boolean {
    const s = this.redoStack.pop();
    if (!s) return false;
    this.undoStack.push(this.snapshot());
    this.restore(s);
    return true;
  }
  resetPose() {
    this.checkpoint();
    this.pose = new Map([...this.rig.rest].map(([k, v]) => [k, clone(v)]));
    this.offsets = this.mesh.vertices.map(() => [0, 0, 0] as Vec3);
  }

  posedVertices(): Vec3[] { return skinMesh(this.rig, this.mesh, this.pose, this.offsets); }

  private subtree(joint: string): string[] {
    const out: string[] = [];
    const walk = (n: string) => { out.push(n); for (const c of this.rig.children.get(n)!) walk(c); };
    walk(joint);
    return out;
  }

  /** Clamp the bend AT a joint to its anatomical range: the angle
   * between the incoming bone (parent->joint) and each outgoing bone
   * (joint->child) may not exceed the rest angle plus maxBendDeg.
   * Hinge joints (elbow, knee) also may not straighten backward past
   * rest. Applied by rotating the child's subtree about the joint. */
  private clampBendAt(joint: string) {
    const j = this.rig.byName.get(joint)!;
    if (!j.parent || j.maxBendDeg >= 180) return;
    const jPos = this.pose.get(joint)!;
    const inDir = norm(sub(jPos, this.pose.get(j.parent)!));
    const restIn = norm(sub(this.rig.rest.get(joint)!, this.rig.rest.get(j.parent)!));
    for (const child of this.rig.children.get(joint)!) {
      const outDir = norm(sub(this.pose.get(child)!, jPos));
      const restOut = norm(sub(this.rig.rest.get(child)!, this.rig.rest.get(joint)!));
      const restAngle = Math.acos(Math.max(-1, Math.min(1, dot(restIn, restOut))));
      const angle = Math.acos(Math.max(-1, Math.min(1, dot(inDir, outDir))));
      const maxAngle = restAngle + j.maxBendDeg * Math.PI / 180;
      const minAngle = j.hinge ? Math.max(0, restAngle - 0.05) : 0;
      let fix = 0;
      if (angle > maxAngle) fix = angle - maxAngle;
      else if (angle < minAngle) fix = angle - minAngle;
      if (!fix) continue;
      let axis = cross(inDir, outDir);
      if (len(axis) < 1e-9) axis = Math.abs(inDir[1]) < 0.9 ? cross(inDir, [0, 1, 0]) : cross(inDir, [1, 0, 0]);
      axis = norm(axis);
      for (const n of this.subtree(child)) {
        this.pose.set(n, add(jPos, rotateAxis(sub(this.pose.get(n)!, jPos), axis, -fix)));
      }
    }
  }

  /** Drag a joint to a world target. End effectors solve their IK
   * chain (FABRIK, base fixed); mid joints move under both segment
   * lengths; the root translates the whole body. Descendants of a
   * solved chain end follow rigidly. Returns end error distance. */
  dragJoint(joint: string, target: Vec3): number {
    const j = this.rig.byName.get(joint);
    if (!j) throw new Error(`unknown joint ${joint}`);
    if (!j.parent) {
      const delta = sub(target, this.pose.get(joint)!);
      for (const n of this.subtree(joint)) this.pose.set(n, add(this.pose.get(n)!, delta));
      return 0;
    }
    const chain = ikChain(this.rig, joint);
    const isEnd = chain[chain.length - 1] === joint &&
      (this.rig.children.get(joint)!.length === 0 ||
        this.rig.children.get(joint)!.every(c => c.startsWith('toe')));
    if (isEnd && chain.length >= 2) {
      const before = new Map(chain.map(n => [n, clone(this.pose.get(n)!)]));
      const lengths = chain.slice(1).map(n => this.rig.boneLength.get(n)!);
      // Solve, clamp anatomical bends, re-solve: clamping moves the
      // end off target, and iterating converges both constraints.
      for (let iter = 0; iter < 5; iter++) {
        const { points } = fabrik(chain.map(n => this.pose.get(n)!), lengths, target);
        chain.forEach((n, i) => this.pose.set(n, points[i]));
        for (const n of chain) this.clampBendAt(n);
        if (len(sub(this.pose.get(joint)!, target)) < 1e-4) break;
      }
      // Descendants below the chain end (toes) follow the end bone.
      const endDelta = sub(this.pose.get(joint)!, before.get(joint)!);
      for (const n of this.subtree(joint)) {
        if (n !== joint) this.pose.set(n, add(this.pose.get(n)!, endDelta));
      }
      return len(sub(this.pose.get(joint)!, target));
    }
    // Mid/root-of-chain joint: move it, keep parent segment length,
    // descendants follow rigidly, then re-solve child chains by
    // translating (their lengths are internal and stay exact).
    const parentPos = this.pose.get(j.parent)!;
    const dir = norm(sub(target, parentPos));
    const placed = add(parentPos, mul(dir, this.rig.boneLength.get(joint)!));
    const delta = sub(placed, this.pose.get(joint)!);
    for (const n of this.subtree(joint)) this.pose.set(n, add(this.pose.get(n)!, delta));
    this.clampBendAt(j.parent);
    this.clampBendAt(joint);
    return len(sub(this.pose.get(joint)!, target));
  }

  /** Rotate a joint's whole subtree about the joint (FK posing),
   * then enforce anatomical bend limits on that joint. */
  rotateJoint(joint: string, axis: Vec3, angle: number) {
    const pivot = this.pose.get(joint)!;
    for (const n of this.subtree(joint)) {
      if (n === joint) continue;
      this.pose.set(n, add(pivot, rotateAxis(sub(this.pose.get(n)!, pivot), axis, angle)));
    }
    this.clampBendAt(joint);
  }

  /** Scale segment lengths below a joint (proportion posing),
   * clamped so anatomy cannot collapse or explode. */
  scaleJoint(joint: string, factor: number) {
    const f = Math.max(0.5, Math.min(2, factor));
    const pivot = this.pose.get(joint)!;
    for (const n of this.subtree(joint)) {
      if (n === joint) continue;
      this.pose.set(n, add(pivot, mul(sub(this.pose.get(n)!, pivot), f)));
    }
  }

  /** Grab brush: pull mesh vertices near a posed-space point by
   * `delta`, smoothstep falloff to `radius`. This is direct mesh
   * control proper: the surface itself moves, skinning carries it. */
  grabMesh(center: Vec3, delta: Vec3, radius: number): number {
    const posed = this.posedVertices();
    let moved = 0;
    for (let i = 0; i < posed.length; i++) {
      const d = len(sub(posed[i], center));
      if (d >= radius) continue;
      const t = 1 - d / radius;
      const fall = t * t * (3 - 2 * t);
      this.offsets[i] = add(this.offsets[i], mul(delta, fall));
      moved++;
    }
    return moved;
  }

  /** Pick the nearest joint to a screen point, given projected
   * positions. Pure logic so picking is testable headless. */
  pickJoint(projected: Map<string, [number, number]>, x: number, y: number,
    maxDist = 28): string | null {
    let best: string | null = null, bestD = maxDist;
    for (const [name, [px, py]] of projected) {
      const d = Math.hypot(px - x, py - y);
      if (d < bestD) { bestD = d; best = name; }
    }
    return best;
  }

  recordKeyframe(time: number) {
    const joints = Object.fromEntries([...this.pose].map(([k, v]) => [k, clone(v)]));
    this.keyframes = this.keyframes.filter(k => Math.abs(k.time - time) > 1e-9);
    this.keyframes.push({ time, joints });
    this.keyframes.sort((a, b) => a.time - b.time);
  }

  /** Interpolated joint positions at `time` from recorded keyframes. */
  sampleKeyframes(time: number): Map<string, Vec3> {
    if (!this.keyframes.length) return new Map(this.pose);
    const ks = this.keyframes;
    if (time <= ks[0].time) return new Map(Object.entries(ks[0].joints).map(([k, v]) => [k, clone(v)]));
    const last = ks[ks.length - 1];
    if (time >= last.time) return new Map(Object.entries(last.joints).map(([k, v]) => [k, clone(v)]));
    let i = 0;
    while (ks[i + 1].time < time) i++;
    const a = ks[i], b = ks[i + 1];
    const f = (time - a.time) / (b.time - a.time);
    const smooth = f * f * (3 - 2 * f);
    return new Map(Object.keys(a.joints).map(k =>
      [k, lerp3(a.joints[k], b.joints[k], smooth)] as [string, Vec3]));
  }
}

// ------------------------------------------------------------------
// Click and Drag Hotkeys
// ------------------------------------------------------------------

export type ManipMode = 'none' | 'grab' | 'rotate' | 'scale';
export type AxisLock = 'none' | 'x' | 'y' | 'z';
export type SelectKind = 'joint' | 'vertex';
export interface HotkeyAction {
  kind: 'mode' | 'axis' | 'confirm' | 'cancel' | 'undo' | 'redo' |
    'keyframe' | 'playpause' | 'select-kind' | 'reset-pose' | 'frame' | 'none';
  mode?: ManipMode;
  axis?: AxisLock;
}

/** The click-and-drag hotkey grammar, Blender-style because that is
 * the grammar animators already have in their hands:
 *   G grab/move   R rotate   S scale   X/Y/Z axis lock (toggle)
 *   Shift precision while dragging     Esc cancel   Enter/click confirm
 *   Ctrl+Z undo   Ctrl+Shift+Z / Ctrl+Y redo
 *   K record keyframe   Space play/pause   Tab joint/vertex select
 *   0 reset pose   F frame camera
 * Pure state machine: the demo feeds it keys and pointer deltas. */
export class HotkeyController {
  mode: ManipMode = 'none';
  axis: AxisLock = 'none';
  selectKind: SelectKind = 'joint';
  playing = false;

  handleKey(key: string, mods: { ctrl?: boolean; shift?: boolean } = {}): HotkeyAction {
    const k = key.toLowerCase();
    if (mods.ctrl && k === 'z') return { kind: mods.shift ? 'redo' : 'undo' };
    if (mods.ctrl && k === 'y') return { kind: 'redo' };
    switch (k) {
      case 'g': this.mode = 'grab'; this.axis = 'none'; return { kind: 'mode', mode: 'grab' };
      case 'r': this.mode = 'rotate'; this.axis = 'none'; return { kind: 'mode', mode: 'rotate' };
      case 's': this.mode = 'scale'; this.axis = 'none'; return { kind: 'mode', mode: 'scale' };
      case 'x': case 'y': case 'z': {
        if (this.mode === 'none') return { kind: 'none' };
        this.axis = this.axis === k ? 'none' : (k as AxisLock);
        return { kind: 'axis', axis: this.axis };
      }
      case 'escape': this.mode = 'none'; this.axis = 'none'; return { kind: 'cancel' };
      case 'enter': this.mode = 'none'; this.axis = 'none'; return { kind: 'confirm' };
      case 'k': return { kind: 'keyframe' };
      case ' ': this.playing = !this.playing; return { kind: 'playpause' };
      case 'tab':
        this.selectKind = this.selectKind === 'joint' ? 'vertex' : 'joint';
        return { kind: 'select-kind' };
      case '0': return { kind: 'reset-pose' };
      case 'f': return { kind: 'frame' };
      default: return { kind: 'none' };
    }
  }

  /** Convert a pointer drag (pixels) into a world delta in the
   * camera plane, honoring axis lock and Shift precision. */
  dragDelta(dxPx: number, dyPx: number, camRight: Vec3, camUp: Vec3,
    worldPerPixel: number, precision = false): Vec3 {
    const scale = worldPerPixel * (precision ? 0.1 : 1);
    let d = add(mul(camRight, dxPx * scale), mul(camUp, -dyPx * scale));
    if (this.axis !== 'none') {
      const i = { x: 0, y: 1, z: 2 }[this.axis];
      const kept: Vec3 = [0, 0, 0];
      kept[i] = d[i];
      d = kept;
    }
    return d;
  }

  /** Rotate-mode drag: horizontal pixels to radians about camera
   * forward, or the locked world axis when X/Y/Z is set. */
  dragAngle(dxPx: number, precision = false): number {
    return dxPx * 0.01 * (precision ? 0.1 : 1);
  }
  dragScale(dyPx: number, precision = false): number {
    return Math.exp(-dyPx * 0.005 * (precision ? 0.1 : 1));
  }
  rotationAxis(camForward: Vec3): Vec3 {
    if (this.axis === 'x') return [1, 0, 0];
    if (this.axis === 'y') return [0, 1, 0];
    if (this.axis === 'z') return [0, 0, 1];
    return norm(camForward);
  }
}
