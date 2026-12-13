// BSP/entity level prior for inverse rendering, integrated with the
// Blender port. Clean-room implementation of classic spatial partitioning
// and entity logic (public-domain concepts, no third-party code or assets):
// recovered occupancy points are partitioned by a BSP tree, dense leaves
// become editable brush boxes, recovered camera/light become entities
// (player spawn, light, trigger), and the result exports as a playable
// level (JSON + GLB with animation + Blender reconstruction script).
import { Scene, Vec3, makeObject, makeScene, insertKeyframe } from './scene.js';
import { exportGLB } from './glb.js';
import { exportBlenderScript } from './bpy.js';
import { InverseResult } from './inverse.js';

export interface Box { min: Vec3; max: Vec3; name?: string }
export interface BspNode {
  bounds: Box; axis?: number; split?: number;
  front?: BspNode; back?: BspNode; pointCount: number; leaf: boolean;
  pointBounds?: Box;
}
export interface Entity { classname: string; origin: Vec3;
  properties: Record<string, string | number> }
export interface LevelExport {
  format: 'xr-level/1'; brushes: Box[]; entities: Entity[];
  bsp: { nodes: number; leaves: number; depth: number };
  scene: Scene;
}
export const pointInBox = (p: Vec3, b: Box): boolean =>
  p[0] >= b.min[0] && p[0] <= b.max[0] && p[1] >= b.min[1] &&
  p[1] <= b.max[1] && p[2] >= b.min[2] && p[2] <= b.max[2];

export function buildBSP(points: Vec3[], bounds: Box, maxDepth = 8,
  minPoints = 12): BspNode {
  const node: BspNode = { bounds, pointCount: points.length, leaf: true };
  if (points.length) node.pointBounds = {
    min: [0, 1, 2].map(k => Math.min(...points.map(p => p[k]))) as Vec3,
    max: [0, 1, 2].map(k => Math.max(...points.map(p => p[k]))) as Vec3 };
  if (maxDepth <= 0 || points.length < minPoints * 2) return node;
  const extents = [0, 1, 2].map(k => bounds.max[k] - bounds.min[k]);
  const axis = extents.indexOf(Math.max(...extents));
  const sorted = [...points].sort((a, b) => a[axis] - b[axis]);
  // Empty-space split first: largest gap along the axis separates disjoint
  // solids (walls, platform) before median subdivision inside a solid.
  let split = sorted[Math.floor(sorted.length / 2)][axis], bestGap = 0.35;
  for (let i = 1; i < sorted.length; i++) {
    const gap = sorted[i][axis] - sorted[i - 1][axis];
    if (gap > bestGap) { bestGap = gap; split = (sorted[i][axis] + sorted[i - 1][axis]) / 2; }
  }
  if (split <= bounds.min[axis] || split >= bounds.max[axis]) return node;
  const frontBounds: Box = { min: [...bounds.min] as Vec3, max: [...bounds.max] as Vec3 };
  const backBounds: Box = { min: [...bounds.min] as Vec3, max: [...bounds.max] as Vec3 };
  frontBounds.min[axis] = split; backBounds.max[axis] = split;
  node.leaf = false; node.axis = axis; node.split = split;
  node.front = buildBSP(points.filter(p => p[axis] >= split), frontBounds, maxDepth - 1, minPoints);
  node.back = buildBSP(points.filter(p => p[axis] < split), backBounds, maxDepth - 1, minPoints);
  return node;
}
export function bspStats(root: BspNode): { nodes: number; leaves: number; depth: number } {
  if (root.leaf) return { nodes: 1, leaves: 1, depth: 0 };
  const f = bspStats(root.front!), b = bspStats(root.back!);
  return { nodes: 1 + f.nodes + b.nodes, leaves: f.leaves + b.leaves,
    depth: 1 + Math.max(f.depth, b.depth) };
}
/** Dense BSP leaves become brush boxes (the level prior). */
export function brushesFromBSP(root: BspNode, minDensity = 8): Box[] {
  if (root.leaf) {
    const vol = [0, 1, 2].reduce((a, k) =>
      a * Math.max(1e-9, root.bounds.max[k] - root.bounds.min[k]), 1);
    return root.pointCount / vol >= minDensity ? [root.pointBounds ?? root.bounds] : [];
  }
  return [...brushesFromBSP(root.front!, minDensity),
    ...brushesFromBSP(root.back!, minDensity)];
}
export function pointInSolid(p: Vec3, brushes: Box[]): boolean {
  return brushes.some(b => pointInBox(p, b));
}
/** Playable check: walk a path, report collisions and trigger entry. */
export function simulatePlayer(level: LevelExport, path: Vec3[]):
  { collisions: number; triggerEntered: boolean; end: Vec3 } {
  const trigger = level.entities.find(e => e.classname === 'trigger_multiple');
  let collisions = 0, triggerEntered = false, end = path[0];
  for (const p of path) {
    if (pointInSolid(p, level.brushes)) { collisions++; continue; }
    end = p;
    if (trigger && Math.hypot(p[0] - trigger.origin[0],
      p[1] - trigger.origin[1], p[2] - trigger.origin[2]) < 1.5)
      triggerEntered = true;
  }
  return { collisions, triggerEntered, end };
}

function boxMesh(box: Box, color: Vec3) {
  const [x0, y0, z0] = box.min, [x1, y1, z1] = box.max;
  const corners: Vec3[] = [[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],
    [x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]];
  const faces = [[0,1,2],[0,2,3],[4,6,5],[4,7,6],[0,4,5],[0,5,1],
    [1,5,6],[1,6,2],[2,6,7],[2,7,3],[3,7,4],[3,4,0]];
  const positions = new Float32Array(corners.flat());
  const colors = new Float32Array(corners.flatMap(() => color));
  return { positions, colors, indices: new Uint32Array(faces.flat()),
    uvs: new Float32Array(corners.length * 2) };
}

/** Inverse level recovery: occupancy points + recovered inverse scene
 *  (camera/light) -> BSP brushes + entities + animated playable level. */
export function voxelBrushes(points: Vec3[], bounds: Box, cell = 0.25): Box[] {
  const occupied = new Set<string>();
  for (const p of points) {
    const key = [0, 1, 2].map(k =>
      Math.floor((p[k] - bounds.min[k]) / cell)).join(',');
    occupied.add(key);
  }
  const brushes: Box[] = [];
  const done = new Set<string>();
  const key = (x: number, y: number, z: number) => `${x},${y},${z}`;
  for (const start of occupied) {
    if (done.has(start)) continue;
    const [ix, iy, iz] = start.split(',').map(Number);
    let sx = 1, sy = 1, sz = 1;
    const free = (x: number, y: number, z: number) =>
      occupied.has(key(x, y, z)) && !done.has(key(x, y, z));
    while ([...Array(sy)].every((_, dy) => [...Array(sz)].every((_, dz) =>
      free(ix + sx, iy + dy, iz + dz)))) sx++;
    while ([...Array(sx)].every((_, dx) => [...Array(sz)].every((_, dz) =>
      free(ix + dx, iy + sy, iz + dz)))) sy++;
    while ([...Array(sx)].every((_, dx) => [...Array(sy)].every((_, dy) =>
      free(ix + dx, iy + dy, iz + sz)))) sz++;
    for (let dx = 0; dx < sx; dx++) for (let dy = 0; dy < sy; dy++)
      for (let dz = 0; dz < sz; dz++) done.add(key(ix + dx, iy + dy, iz + dz));
    brushes.push({
      min: [bounds.min[0] + ix * cell, bounds.min[1] + iy * cell,
        bounds.min[2] + iz * cell],
      max: [bounds.min[0] + (ix + sx) * cell,
        bounds.min[1] + (iy + sy) * cell, bounds.min[2] + (iz + sz) * cell] });
  }
  return brushes;
}
export function inverseLevelExport(points: Vec3[], inverse: InverseResult,
  bounds: Box): LevelExport {
  const root = buildBSP(points, bounds);
  const brushes = voxelBrushes(points, bounds);
  const cam = inverse.scene.objects.find(o => o.type === 'camera')!;
  const centroid: Vec3 = [0, 1, 2].map(k =>
    points.reduce((a, p) => a + p[k], 0) / Math.max(1, points.length)) as Vec3;
  const entities: Entity[] = [
    { classname: 'info_player_start', origin: cam.position,
      properties: { angle: 0 } },
    { classname: 'light', origin: inverse.light.position,
      properties: { intensity: inverse.light.intensity,
        ambient: inverse.light.ambient } },
    { classname: 'trigger_multiple', origin: centroid,
      properties: { wait: 1 } },
    { classname: 'func_door', origin: centroid,
      properties: { speed: 1, lip: 0.1 } },
  ];
  const scene = makeScene(); scene.duration = 4;
  brushes.forEach((brush, i) => {
    const obj = makeObject(`Brush${i}`, 'mesh',
      boxMesh(brush, [0.45, 0.5, 0.6]));
    scene.objects.push(obj);
  });
  const door = makeObject('FuncDoor', 'mesh', boxMesh(
    { min: [centroid[0] - 0.5, centroid[1] - 1, centroid[2] - 0.1],
      max: [centroid[0] + 0.5, centroid[1] + 1, centroid[2] + 0.1] },
    [0.7, 0.35, 0.2]));
  door.position = [0, 0, 0]; insertKeyframe(door, 0);
  door.position = [0, 1.8, 0]; insertKeyframe(door, 2);
  door.position = [0, 0, 0]; insertKeyframe(door, 4);
  scene.objects.push(door);
  const lightObj = makeObject('LevelLight', 'light');
  lightObj.position = inverse.light.position;
  lightObj.lightIntensity = inverse.light.intensity;
  insertKeyframe(lightObj, 0);
  lightObj.position = [inverse.light.position[0] + 1.5,
    inverse.light.position[1], inverse.light.position[2]];
  insertKeyframe(lightObj, 2);
  lightObj.position = inverse.light.position; insertKeyframe(lightObj, 4);
  scene.objects.push(lightObj);
  const camObj = makeObject('PlayerSpawn', 'camera');
  camObj.position = cam.position; scene.objects.push(camObj);
  return { format: 'xr-level/1', brushes, entities,
    bsp: bspStats(root), scene };
}

export function exportLevelBundle(level: LevelExport, saveBlendPath?: string) {
  return {
    format: level.format,
    levelJson: JSON.stringify({ format: level.format, brushes: level.brushes,
      entities: level.entities, bsp: level.bsp }, null, 2),
    glb: exportGLB(level.scene),
    blenderScript: exportBlenderScript(level.scene, saveBlendPath),
  };
}

/** Synthetic ground-truth level: floor, two walls, platform. Occupancy
 *  points sampled inside solid boxes, as recovered from multi-view renders. */
export function syntheticLevel() {
  const truth: Box[] = [
    { name: 'floor', min: [-4, -0.5, -4], max: [4, 0, 4] },
    { name: 'wallA', min: [-4, 0, -4], max: [-3.5, 3, 4] },
    { name: 'wallB', min: [3.5, 0, -4], max: [4, 3, 0] },
    { name: 'platform', min: [-1, 0, -1], max: [1, 1, 1] },
  ];
  const bounds: Box = { min: [-4, -0.5, -4], max: [4, 3, 4] };
  const points: Vec3[] = [];
  let seed = 12345;
  const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648; };
  for (const box of truth)
    for (let i = 0; i < 3000; i++)
      points.push([0, 1, 2].map(k =>
        box.min[k] + rand() * (box.max[k] - box.min[k])) as Vec3);
  return { truth, bounds, points };
}
/** Occupancy IoU of recovered brushes vs ground-truth boxes, grid sampled. */
export function occupancyIoU(brushes: Box[], truth: Box[], bounds: Box,
  step = 0.25): number {
  let inter = 0, union = 0;
  for (let x = bounds.min[0]; x <= bounds.max[0]; x += step)
    for (let y = bounds.min[1]; y <= bounds.max[1]; y += step)
      for (let z = bounds.min[2]; z <= bounds.max[2]; z += step) {
        const p: Vec3 = [x, y, z];
        const a = pointInSolid(p, brushes), b = pointInSolid(p, truth);
        if (a && b) inter++;
        if (a || b) union++;
      }
  return union ? inter / union : 1;
}
