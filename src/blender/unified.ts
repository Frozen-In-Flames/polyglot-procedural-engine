// Unified inverse pipeline (v3.8.0): Blender inverse rendering combined
// with the Quake-class BSP/entity level prior in ONE pipeline.
// Single entry: unifiedPipeline(input) where input is a capture sequence
// (rendered frames with G-buffers) or .blend bytes. Output: editable
// inverse-rendered scene AND playable BSP level in one merged animated
// scene, entities placed from recovered lights and movers, measured
// error certificates, GLB + level JSON + Blender script bundle.
// Clean-room classic concepts only; no third-party code or assets.
import { Scene, Vec3, makeScene, makeObject } from './scene.js';
import { Capture, InverseResult, ErrorCertificate,
  inverseRenderSequence, inverseRenderExport, unproject } from './inverse.js';
import { Box, Entity, LevelExport, buildBSP, bspStats, voxelBrushes,
  inverseLevelExport, exportLevelBundle, simulatePlayer } from './bsp-inverse.js';
import { exportGLB } from './glb.js';
import { exportBlenderScript } from './bpy.js';

export type UnifiedInput =
  | { kind: 'captures'; captures: Capture[]; times?: number[] }
  | { kind: 'blend'; bytes: Uint8Array; blendToScene: (b: Uint8Array) => Scene };

export interface UnifiedCertificate {
  format: 'xr-unified-certificate/1';
  inverse: ErrorCertificate | null;
  imageRmse: number; coverage: number;
  bsp: { nodes: number; leaves: number; depth: number };
  brushes: number; entities: number;
  animationChannels: number; duration: number;
  playable: { collisions: number; triggerEntered: boolean };
}

export interface UnifiedResult {
  format: 'xr-unified-pipeline/1';
  scene: Scene;            // merged: inverse scene + level brushes/entities
  inverse: InverseResult | null;
  level: LevelExport;
  certificate: UnifiedCertificate;
}

function boundsOf(points: Vec3[], pad = 0.5): Box {
  const min = [0, 1, 2].map(k =>
    Math.min(...points.map(p => p[k])) - pad) as Vec3;
  const max = [0, 1, 2].map(k =>
    Math.max(...points.map(p => p[k])) + pad) as Vec3;
  return { min, max };
}

/** Entities from recovered lights and movers: every light object becomes a
 *  `light` entity (animated lights also get a `path_corner` chain from
 *  their keyframes), every keyframed mesh becomes a `func_door` mover. */
export function entitiesFromScene(scene: Scene): Entity[] {
  const entities: Entity[] = [];
  for (const o of scene.objects) {
    if (o.type === 'light') {
      entities.push({ classname: 'light', origin: o.position,
        properties: { intensity: o.lightIntensity, targetname: o.name } });
      o.keyframes.forEach((kf, i) => entities.push({
        classname: 'path_corner', origin: kf.position,
        properties: { targetname: `${o.name}_path`, time: kf.time, index: i } }));
    } else if (o.type === 'camera') {
      entities.push({ classname: 'info_player_start', origin: o.position,
        properties: { angle: 0, targetname: o.name } });
    } else if (o.keyframes.length > 1) {
      entities.push({ classname: 'func_door', origin: o.position,
        properties: { targetname: o.name, keyframes: o.keyframes.length,
          speed: 1 } });
    }
  }
  return entities;
}

/** One pipeline: render captures or .blend in; editable inverse scene +
 *  playable BSP level + animation + certificates out. */
export function unifiedPipeline(input: UnifiedInput): UnifiedResult {
  let inverse: InverseResult | null = null;
  let cert: ErrorCertificate | null = null;
  let baseScene: Scene;
  let points: Vec3[] = [];

  if (input.kind === 'captures') {
    if (!input.captures.length) throw new Error('unifiedPipeline: no captures');
    const times = input.times ?? input.captures.map((_, i) => i);
    if (input.captures.length > 1) {
      const seq = inverseRenderSequence(input.captures, times);
      inverse = seq.result; cert = seq.certificate;
    } else {
      inverse = inverseRenderExport(input.captures[0]);
    }
    baseScene = inverse.scene;
    const c = input.captures[0];
    for (let j = 0; j < c.height; j += 2) for (let i = 0; i < c.width; i += 2) {
      const d = c.depth[j * c.width + i];
      if (d > 0 && Number.isFinite(d)) points.push(unproject(c, i, j, d));
    }
  } else {
    baseScene = input.blendToScene(input.bytes);
    for (const o of baseScene.objects) {
      if (!o.mesh) continue;
      const p = o.mesh.positions;
      for (let i = 0; i < p.length; i += 3)
        points.push([p[i] + o.position[0], p[i + 1] + o.position[1],
          p[i + 2] + o.position[2]]);
    }
    // Synthesize an InverseResult shell so level export reuses recovered
    // camera/light placement from the .blend scene itself.
    const cam = baseScene.objects.find(o => o.type === 'camera');
    const light = baseScene.objects.find(o => o.type === 'light');
    inverse = { scene: baseScene, format: 'xr-inverse-export/1',
      light: { position: light?.position ?? [0, 3, 0],
        intensity: light?.lightIntensity ?? 1, ambient: 0.15, rmse: 0 },
      errors: { albedoRmse: 0, shadingRmse: 0, coverage: 1,
        reprojectionRmse: 0, imageRmse: 0 } };
    if (!cam) { const c = makeObject('UnifiedCamera', 'camera');
      c.position = [0, 1.6, 6]; baseScene.objects.push(c); }
  }
  if (!points.length) throw new Error('unifiedPipeline: no occupancy points');

  const bounds = boundsOf(points);
  const level = inverseLevelExport(points, inverse, bounds);
  // Entities: level defaults + recovered lights/movers from base scene.
  const recovered = entitiesFromScene(baseScene);
  const seen = new Set(level.entities.map(e => e.classname + e.origin.join(',')));
  for (const e of recovered)
    if (!seen.has(e.classname + e.origin.join(','))) level.entities.push(e);

  // Merged animated scene: inverse/blend objects (animation preserved)
  // plus level brushes/door/light, one duration.
  const scene = makeScene();
  scene.duration = Math.max(baseScene.duration, level.scene.duration);
  scene.objects.push(...baseScene.objects, ...level.scene.objects);

  const spawn = level.entities.find(e => e.classname === 'info_player_start')!;
  const trigger = level.entities.find(e => e.classname === 'trigger_multiple')!;
  const path: Vec3[] = [spawn.origin,
    [(spawn.origin[0] + trigger.origin[0]) / 2,
     Math.max(spawn.origin[1], trigger.origin[1]) + 2,
     (spawn.origin[2] + trigger.origin[2]) / 2],
    [trigger.origin[0], trigger.origin[1] + 0.8, trigger.origin[2] + 1.2]];
  const playable = simulatePlayer(level, path);
  const animationChannels = scene.objects.reduce(
    (a, o) => a + (o.keyframes.length > 1 ? 3 : 0), 0);

  return { format: 'xr-unified-pipeline/1', scene, inverse, level,
    certificate: { format: 'xr-unified-certificate/1', inverse: cert,
      imageRmse: inverse.errors.imageRmse, coverage: inverse.errors.coverage,
      bsp: level.bsp, brushes: level.brushes.length,
      entities: level.entities.length, animationChannels,
      duration: scene.duration,
      playable: { collisions: playable.collisions,
        triggerEntered: playable.triggerEntered } } };
}

export function exportUnifiedBundle(result: UnifiedResult,
  saveBlendPath?: string) {
  const levelBundle = exportLevelBundle(result.level, saveBlendPath);
  return {
    format: result.format,
    certificate: result.certificate,
    glb: exportGLB(result.scene),
    levelJson: levelBundle.levelJson,
    blenderScript: exportBlenderScript(result.scene, saveBlendPath),
    unifiedJson: JSON.stringify({ format: result.format,
      certificate: result.certificate,
      entities: result.level.entities,
      objects: result.scene.objects.map(o => ({ name: o.name, type: o.type,
        keyframes: o.keyframes.length,
        vertices: o.mesh ? o.mesh.positions.length / 3 : 0 })) }, null, 2),
  };
}
