// Blender scene model ported from browser-mobile-3d-scene-editor into PPE.
// Objects, collections, keyframe animation. Y-up editor space; bpy export
// converts back through Blender's own object transforms as authored here.
export type Vec3 = [number, number, number];
export interface MeshData {
  positions: Float32Array; colors: Float32Array;
  indices: Uint32Array; uvs: Float32Array;
}
export interface Keyframe { time: number; position: Vec3; rotation: Vec3; scale: Vec3 }
export interface SceneObject {
  id: number; name: string; type: 'mesh' | 'camera' | 'light';
  mesh: MeshData | null; position: Vec3; rotation: Vec3; scale: Vec3;
  color: Vec3; collection: string; visible: boolean; keyframes: Keyframe[];
  lightIntensity: number; fov: number;
  armature: { bones: { name: string; head: Vec3; tail: Vec3; parent: string | null }[] } | null;
}
export interface Scene { objects: SceneObject[]; duration: number }
let nextId = 1;
export function makeObject(name: string, type: SceneObject['type'] = 'mesh',
  mesh: MeshData | null = null): SceneObject {
  return { id: nextId++, name, type, mesh, position: [0, 0, 0], rotation: [0, 0, 0],
    scale: [1, 1, 1], color: [0.8, 0.8, 0.85], collection: 'Scene', visible: true,
    keyframes: [], lightIntensity: 1, fov: 50, armature: null };
}
export function makeScene(): Scene { return { objects: [], duration: 4 }; }
export function insertKeyframe(obj: SceneObject, time: number): Keyframe {
  const kf: Keyframe = { time, position: [...obj.position] as Vec3,
    rotation: [...obj.rotation] as Vec3, scale: [...obj.scale] as Vec3 };
  obj.keyframes = obj.keyframes.filter(k => Math.abs(k.time - time) > 1e-4);
  obj.keyframes.push(kf); obj.keyframes.sort((a, b) => a.time - b.time);
  return kf;
}
export function sampleTransform(obj: SceneObject, t: number): Keyframe {
  const kfs = obj.keyframes;
  if (!kfs.length) return { time: t, position: obj.position, rotation: obj.rotation, scale: obj.scale };
  if (t <= kfs[0].time) return kfs[0];
  if (t >= kfs[kfs.length - 1].time) return kfs[kfs.length - 1];
  for (let i = 0; i < kfs.length - 1; i++) {
    const a = kfs[i], b = kfs[i + 1];
    if (t >= a.time && t <= b.time) {
      const f = (t - a.time) / ((b.time - a.time) || 1);
      const lerp3 = (u: Vec3, v: Vec3): Vec3 =>
        [u[0] + (v[0] - u[0]) * f, u[1] + (v[1] - u[1]) * f, u[2] + (v[2] - u[2]) * f];
      return { time: t, position: lerp3(a.position, b.position),
        rotation: lerp3(a.rotation, b.rotation), scale: lerp3(a.scale, b.scale) };
    }
  }
  return kfs[kfs.length - 1];
}
export function computeNormals(mesh: MeshData): Float32Array {
  const n = new Float32Array(mesh.positions.length);
  const p = mesh.positions, idx = mesh.indices;
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3];
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const o of [a, b, c]) { n[o] += nx; n[o + 1] += ny; n[o + 2] += nz; }
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= l; n[i + 1] /= l; n[i + 2] /= l;
  }
  return n;
}
export function meshBounds(mesh: MeshData): { min: Vec3; max: Vec3 } {
  const min: Vec3 = [Infinity, Infinity, Infinity], max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < mesh.positions.length; i += 3)
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], mesh.positions[i + k]);
      max[k] = Math.max(max[k], mesh.positions[i + k]);
    }
  return { min, max };
}
export function eulerToQuat([x, y, z]: Vec3): [number, number, number, number] {
  const cx = Math.cos(x / 2), sx = Math.sin(x / 2), cy = Math.cos(y / 2),
    sy = Math.sin(y / 2), cz = Math.cos(z / 2), sz = Math.sin(z / 2);
  return [sx * cy * cz + cx * sy * sz, cx * sy * cz - sx * cy * sz,
    cx * cy * sz + sx * sy * cz, cx * cy * cz - sx * sy * sz];
}
export function quatToEuler([x, y, z, w]: number[]): Vec3 {
  const sinr = 2 * (w * x + y * z), cosr = 1 - 2 * (x * x + y * y);
  const sinp = Math.max(-1, Math.min(1, 2 * (w * y - z * x)));
  const siny = 2 * (w * z + x * y), cosy = 1 - 2 * (y * y + z * z);
  return [Math.atan2(sinr, cosr), Math.asin(sinp), Math.atan2(siny, cosy)];
}
