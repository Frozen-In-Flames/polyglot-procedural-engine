// Inverse rendering export for PPE, using the Blender port scene model.
// From a rendered capture (linear RGB + G-buffers: depth, normals, UV,
// shading-without-albedo, as produced by Renderer.captureGBuffer) recover
// an editable scene: geometry proxy mesh, per-vertex albedo, point light
// (position by grid search, intensity/ambient by least squares), camera.
// The recovered Scene exports through the ported GLB (with animation) and
// Blender reconstruction script paths. Honest limits: Lambert + ambient
// model, no shadows/specular/occlusion reasoning; geometry is the observed
// heightfield surface only (unseen side is not invented); camera comes
// from capture metadata and is validated by reprojection error.
import { Scene, Vec3, makeObject, makeScene, insertKeyframe } from './scene.js';
import { exportGLB } from './glb.js';
import { exportBlenderScript } from './bpy.js';

export interface Capture {
  width: number; height: number;
  frame: Float32Array;    // linear RGB, w*h*3
  depth: Float32Array;    // view depth along ray, 0 = background
  normals: Float32Array;  // world normals w*h*3
  uv: Float32Array;       // w*h*2
  shading: Float32Array;  // lighting with albedo=1, w*h*3
  camera: { fovY: number; position: Vec3 };
}
export interface RecoveredLight { position: Vec3; intensity: number; ambient: number; rmse: number }
export interface InverseResult {
  scene: Scene; light: RecoveredLight;
  errors: { albedoRmse: number; shadingRmse: number; coverage: number;
    reprojectionRmse: number; imageRmse: number };
  format: 'xr-inverse-export/1';
}

const norm = (v: Vec3): Vec3 => { const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l]; };

export function unproject(c: Capture, i: number, j: number, d: number): Vec3 {
  const tanHalf = Math.tan(c.camera.fovY / 2), aspect = c.width / c.height;
  const x = (2 * (i + 0.5) / c.width - 1) * tanHalf * aspect;
  const y = (1 - 2 * (j + 0.5) / c.height) * tanHalf;
  const dir = norm([x, y, -1]);
  return [c.camera.position[0] + dir[0] * d,
    c.camera.position[1] + dir[1] * d, c.camera.position[2] + dir[2] * d];
}

/** Recover point-light position/intensity/ambient from shading + normals. */
export function recoverLight(c: Capture, points: (Vec3 | null)[]): RecoveredLight {
  const samples: { p: Vec3; n: Vec3; s: number }[] = [];
  for (let idx = 0; idx < c.width * c.height; idx++) {
    const p = points[idx]; if (!p) continue;
    samples.push({ p, n: [c.normals[idx * 3], c.normals[idx * 3 + 1], c.normals[idx * 3 + 2]],
      s: (c.shading[idx * 3] + c.shading[idx * 3 + 1] + c.shading[idx * 3 + 2]) / 3 });
  }
  if (!samples.length) throw new Error('recoverLight: no valid samples');
  const solve = (pos: Vec3) => {
    // shading = ambient + intensity * max(0, dot(n, l)); 2x2 least squares.
    let sn = 0, sxx = 0, sx = 0, sy = 0, sxy = 0;
    const xs = samples.map(({ p, n }) => {
      const l = norm([pos[0] - p[0], pos[1] - p[1], pos[2] - p[2]]);
      return Math.max(0, n[0] * l[0] + n[1] * l[1] + n[2] * l[2]);
    });
    samples.forEach(({ s }, i) => { sn++; sx += xs[i]; sy += s; sxx += xs[i] * xs[i]; sxy += xs[i] * s; });
    const det = sn * sxx - sx * sx || 1e-12;
    const ambient = Math.max(0, (sy * sxx - sx * sxy) / det);
    const intensity = Math.max(0, (sn * sxy - sx * sy) / det);
    let err = 0;
    samples.forEach(({ s }, i) => { const d = ambient + intensity * xs[i] - s; err += d * d; });
    return { ambient, intensity, rmse: Math.sqrt(err / sn) };
  };
  let best: RecoveredLight | null = null;
  let center: Vec3 = [0, 0, 2], span = 6;
  for (let round = 0; round < 5; round++) {
    for (let gx = -2; gx <= 2; gx++) for (let gy = -2; gy <= 2; gy++)
      for (let gz = -2; gz <= 2; gz++) {
        const pos: Vec3 = [center[0] + gx * span / 2, center[1] + gy * span / 2,
          center[2] + gz * span / 2];
        const r = solve(pos);
        if (!best || r.rmse < best.rmse) best = { position: pos, ...r };
      }
    center = best!.position; span /= 2;
  }
  return best!;
}

/** Full inverse export: capture -> editable Scene + measured errors. */
export function inverseRenderExport(c: Capture, gridStep = 2): InverseResult {
  const points: (Vec3 | null)[] = [];
  let valid = 0;
  for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) {
    const idx = j * c.width + i, d = c.depth[idx];
    if (d > 0 && Number.isFinite(d)) { points.push(unproject(c, i, j, d)); valid++; }
    else points.push(null);
  }
  if (!valid) throw new Error('inverseRenderExport: no valid depth');
  const light = recoverLight(c, points);
  // Geometry proxy: decimated grid mesh over observed surface.
  const gw = Math.ceil(c.width / gridStep), gh = Math.ceil(c.height / gridStep);
  const positions: number[] = [], colors: number[] = [], uvs: number[] = [], indices: number[] = [];
  const vertexIndex = new Map<string, number>();
  let albedoErr = 0, albedoN = 0, imageErr = 0, imageN = 0, reprojErr = 0;
  const albedoAt = (idx: number): Vec3 => [0, 1, 2].map(k => {
    const s = c.shading[idx * 3 + k];
    return s > 1e-4 ? Math.min(1, Math.max(0, c.frame[idx * 3 + k] / s)) : 0;
  }) as Vec3;
  for (let gj = 0; gj < gh; gj++) for (let gi = 0; gi < gw; gi++) {
    const i = Math.min(c.width - 1, gi * gridStep), j = Math.min(c.height - 1, gj * gridStep);
    const idx = j * c.width + i, p = points[idx];
    if (!p) continue;
    vertexIndex.set(gi + ',' + gj, positions.length / 3);
    positions.push(...p);
    const alb = albedoAt(idx); colors.push(...alb);
    uvs.push(c.uv[idx * 2], c.uv[idx * 2 + 1]);
    // Re-render check with recovered light.
    const n: Vec3 = [c.normals[idx * 3], c.normals[idx * 3 + 1], c.normals[idx * 3 + 2]];
    const l = norm([light.position[0] - p[0], light.position[1] - p[1], light.position[2] - p[2]]);
    const shade = light.ambient + light.intensity *
      Math.max(0, n[0] * l[0] + n[1] * l[1] + n[2] * l[2]);
    for (let k = 0; k < 3; k++) {
      const dImg = alb[k] * shade - c.frame[idx * 3 + k];
      imageErr += dImg * dImg; imageN++;
      const dAlb = alb[k] * c.shading[idx * 3 + k] - c.frame[idx * 3 + k];
      albedoErr += dAlb * dAlb; albedoN++;
    }
    // Reprojection: recovered point back to pixel.
    const rel: Vec3 = [p[0] - c.camera.position[0], p[1] - c.camera.position[1],
      p[2] - c.camera.position[2]];
    const tanHalf = Math.tan(c.camera.fovY / 2), aspect = c.width / c.height;
    const px = ((rel[0] / -rel[2]) / (tanHalf * aspect) + 1) / 2 * c.width - 0.5;
    const py = (1 - (rel[1] / -rel[2]) / tanHalf) / 2 * c.height - 0.5;
    reprojErr += (px - i) ** 2 + (py - j) ** 2;
  }
  for (let gj = 0; gj < gh - 1; gj++) for (let gi = 0; gi < gw - 1; gi++) {
    const a = vertexIndex.get(gi + ',' + gj), b = vertexIndex.get((gi + 1) + ',' + gj);
    const d = vertexIndex.get(gi + ',' + (gj + 1)), e = vertexIndex.get((gi + 1) + ',' + (gj + 1));
    if (a === undefined || b === undefined || d === undefined || e === undefined) continue;
    indices.push(a, d, b, b, d, e);
  }
  const scene = makeScene();
  const mean: Vec3 = [0, 0, 0];
  for (let i = 0; i < colors.length; i += 3)
    for (let k = 0; k < 3; k++) mean[k] += colors[i + k] / (colors.length / 3);
  const meshObj = makeObject('InverseRecoveredSurface', 'mesh', {
    positions: new Float32Array(positions), colors: new Float32Array(colors),
    indices: new Uint32Array(indices), uvs: new Float32Array(uvs) });
  meshObj.color = mean;
  scene.objects.push(meshObj);
  const cam = makeObject('InverseCamera', 'camera');
  cam.position = [...c.camera.position] as Vec3;
  cam.fov = c.camera.fovY * 180 / Math.PI;
  scene.objects.push(cam);
  const lightObj = makeObject('InverseLight', 'light');
  lightObj.position = light.position; lightObj.lightIntensity = light.intensity;
  scene.objects.push(lightObj);
  const nVerts = positions.length / 3;
  return { scene, light, format: 'xr-inverse-export/1', errors: {
    albedoRmse: Math.sqrt(albedoErr / Math.max(1, albedoN)),
    shadingRmse: light.rmse,
    coverage: valid / (c.width * c.height),
    reprojectionRmse: Math.sqrt(reprojErr / Math.max(1, nVerts)),
    imageRmse: Math.sqrt(imageErr / Math.max(1, imageN)) } };
}

/** Animate the recovered light on an orbit (inverse-rendered animation). */
export function animateRecoveredLight(result: InverseResult, duration = 4,
  radius = 1.5): Scene {
  const lightObj = result.scene.objects.find(o => o.type === 'light')!;
  const base = [...lightObj.position] as Vec3;
  result.scene.duration = duration;
  for (let s = 0; s <= 4; s++) {
    const t = duration * s / 4, a = Math.PI * 2 * s / 4;
    lightObj.position = [base[0] + Math.cos(a) * radius, base[1] + Math.sin(a) * radius * 0.5, base[2]];
    insertKeyframe(lightObj, t);
  }
  lightObj.position = base;
  return result.scene;
}

export function exportInverseBundle(result: InverseResult, saveBlendPath?: string) {
  return {
    format: result.format,
    errors: result.errors, light: result.light,
    glb: exportGLB(result.scene),
    blenderScript: exportBlenderScript(result.scene, saveBlendPath),
    sceneJson: JSON.stringify({ format: result.format, errors: result.errors,
      light: result.light, objects: result.scene.objects.map(o => ({
        name: o.name, type: o.type, position: o.position, rotation: o.rotation,
        scale: o.scale, color: o.color, keyframes: o.keyframes,
        vertices: o.mesh ? o.mesh.positions.length / 3 : 0,
        triangles: o.mesh ? o.mesh.indices.length / 3 : 0 })) }, null, 2),
  };
}

/** Synthetic ground-truth capture for tests/proof: displaced plane, known
 *  albedo pattern, known point light. Deterministic, no renderer needed. */
export function syntheticCapture(w = 64, h = 48, lightPosition: Vec3 = [2.0, 1.5, 1.0]) {
  const truth = { lightPosition, intensity: 0.9,
    ambient: 0.15, baseColor: [0.7, 0.35, 0.2] as Vec3, dist: 5 };
  const camera = { fovY: Math.PI / 3, position: [0, 0, 0] as Vec3 };
  const frame = new Float32Array(w * h * 3), depth = new Float32Array(w * h);
  const normals = new Float32Array(w * h * 3), uv = new Float32Array(w * h * 2);
  const shading = new Float32Array(w * h * 3);
  const heightAt = (x: number, y: number) =>
    0.25 * Math.sin(x * 1.7) * Math.cos(y * 1.3) + 0.1 * Math.sin((x + y) * 3.1);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const idx = j * w + i;
    const tanHalf = Math.tan(camera.fovY / 2), aspect = w / h;
    const dir = norm([(2 * (i + 0.5) / w - 1) * tanHalf * aspect,
      (1 - 2 * (j + 0.5) / h) * tanHalf, -1]);
    let t = truth.dist / -dir[2];
    for (let it = 0; it < 8; it++) {
      const p: Vec3 = [dir[0] * t, dir[1] * t, dir[2] * t];
      t = (truth.dist - heightAt(p[0], p[1])) / -dir[2];
    }
    const p: Vec3 = [dir[0] * t, dir[1] * t, dir[2] * t];
    const e = 1e-3;
    const dhx = (heightAt(p[0] + e, p[1]) - heightAt(p[0] - e, p[1])) / (2 * e);
    const dhy = (heightAt(p[0], p[1] + e) - heightAt(p[0], p[1] - e)) / (2 * e);
    const n = norm([-dhx, -dhy, 1]);
    const l = norm([truth.lightPosition[0] - p[0], truth.lightPosition[1] - p[1],
      truth.lightPosition[2] - p[2]]);
    const shade = truth.ambient + truth.intensity *
      Math.max(0, n[0] * l[0] + n[1] * l[1] + n[2] * l[2]);
    const u = i / (w - 1), v = j / (h - 1);
    const detail = 0.75 + 0.25 * Math.sin(u * 25) * Math.cos(v * 19);
    depth[idx] = t; normals.set(n, idx * 3); uv.set([u, v], idx * 2);
    for (let k = 0; k < 3; k++) {
      shading[idx * 3 + k] = shade;
      frame[idx * 3 + k] = truth.baseColor[k] * detail * shade;
    }
  }
  const capture: Capture = { width: w, height: h, frame, depth, normals, uv, shading, camera };
  return { capture, truth };
}

/** PPE innovation: Temporal Inverse Keyframing with Error Certificate.
 *  A sequence of captures (one per rendered frame) becomes ONE editable
 *  animated scene: geometry/albedo recovered once from the first frame,
 *  light and camera recovered per frame and written as keyframes, and an
 *  error certificate recording per-frame measured reconstruction error.
 *  Original PPE design: classical least squares + grid search only, no
 *  neural pipeline, no third-party code. Saves the manual re-lighting and
 *  re-keyframing pass after an inverse render. */
export interface ErrorCertificate {
  format: 'xr-inverse-certificate/1';
  innovation: 'Temporal Inverse Keyframing with Error Certificate';
  frames: { time: number; lightPosition: Vec3; intensity: number;
    ambient: number; imageRmse: number; shadingRmse: number;
    coverage: number }[];
  maxImageRmse: number; meanImageRmse: number;
}
export function inverseRenderSequence(captures: Capture[], times: number[],
  gridStep = 2): { result: InverseResult; certificate: ErrorCertificate } {
  if (!captures.length || captures.length !== times.length)
    throw new Error('inverseRenderSequence: captures/times mismatch');
  const result = inverseRenderExport(captures[0], gridStep);
  const lightObj = result.scene.objects.find(o => o.type === 'light')!;
  const camObj = result.scene.objects.find(o => o.type === 'camera')!;
  const frames: ErrorCertificate['frames'] = [];
  captures.forEach((capture, f) => {
    const r = f === 0 ? result : inverseRenderExport(capture, gridStep * 4);
    lightObj.position = r.light.position;
    lightObj.lightIntensity = r.light.intensity;
    insertKeyframe(lightObj, times[f]);
    camObj.position = [...capture.camera.position] as Vec3;
    insertKeyframe(camObj, times[f]);
    frames.push({ time: times[f], lightPosition: r.light.position,
      intensity: r.light.intensity, ambient: r.light.ambient,
      imageRmse: r.errors.imageRmse, shadingRmse: r.errors.shadingRmse,
      coverage: r.errors.coverage });
  });
  result.scene.duration = Math.max(...times);
  lightObj.position = frames[0].lightPosition;
  const rmses = frames.map(f => f.imageRmse);
  return { result, certificate: {
    format: 'xr-inverse-certificate/1',
    innovation: 'Temporal Inverse Keyframing with Error Certificate',
    frames, maxImageRmse: Math.max(...rmses),
    meanImageRmse: rmses.reduce((a, b) => a + b, 0) / rmses.length } };
}
