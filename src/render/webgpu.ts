// WebGPU renderer path: capability detection, WGSL SDF raymarch
// shader generation, pipeline descriptors, honest fallback ladder
// WebGPU -> WebGL2 -> Canvas2D. Original PPE code; no dependencies.
export type RenderBackend = 'webgpu' | 'webgl2' | 'canvas2d';
export interface CapabilityReport { backend: RenderBackend; webgpu: boolean; webgl2: boolean;
  adapterInfo: string | null; reason: string; }
export function chooseBackend(caps: { webgpu: boolean; webgl2: boolean }): CapabilityReport {
  if (caps.webgpu) return { backend: 'webgpu', ...caps, adapterInfo: null,
    reason: 'navigator.gpu present; adapter request decides at init' };
  if (caps.webgl2) return { backend: 'webgl2', ...caps, adapterInfo: null,
    reason: 'WebGPU unavailable in this browser/device; WebGL2 raymarcher path' };
  return { backend: 'canvas2d', ...caps, adapterInfo: null,
    reason: 'No GPU API; CPU/canvas preview path' };
}
export async function detectCapabilities(nav: any = (globalThis as any).navigator,
    doc: any = (globalThis as any).document): Promise<CapabilityReport> {
  let webgl2 = false;
  try { webgl2 = !!doc?.createElement('canvas')?.getContext('webgl2'); } catch { webgl2 = false; }
  const webgpu = !!nav?.gpu;
  const report = chooseBackend({ webgpu, webgl2 });
  if (webgpu) {
    try { const adapter = await nav.gpu.requestAdapter();
      if (!adapter) return { ...chooseBackend({ webgpu: false, webgl2 }),
        reason: 'navigator.gpu present but no adapter (SwiftShader/headless or blocked); fallback engaged' };
      const info = adapter.info ?? {};
      report.adapterInfo = [info.vendor, info.architecture, info.device].filter(Boolean).join(' ') || 'adapter present';
    } catch (e) { return { ...chooseBackend({ webgpu: false, webgl2 }),
      reason: `WebGPU adapter request failed: ${(e as Error).message}; fallback engaged` }; }
  }
  return report;
}
export function wgslRaymarchShader(materialWgsl = ''): string {
  return `// PPE WebGPU SDF raymarcher (generated)
struct Uniforms { time: f32, aspect: f32, seed: f32, pad: f32 }
@group(0) @binding(0) var<uniform> u: Uniforms;
fn hash(p: vec3<f32>) -> f32 { return fract(sin(dot(p, vec3<f32>(127.1, 311.7, 74.7))) * 43758.5453); }
fn sdSphere(p: vec3<f32>, r: f32) -> f32 { return length(p) - r; }
fn sdBox(p: vec3<f32>, b: vec3<f32>) -> f32 { let q = abs(p) - b;
  return length(max(q, vec3<f32>(0.0))) + min(max(q.x, max(q.y, q.z)), 0.0); }
fn scene(p: vec3<f32>) -> f32 {
  let t = u.time * 0.4;
  let ice = sdSphere(p - vec3<f32>(-0.85, sin(t) * 0.15, 0.0), 0.72);
  let fire = sdBox(p - vec3<f32>(0.85, cos(t * 1.3) * 0.15, 0.0), vec3<f32>(0.55));
  let ground = p.y + 1.05;
  return min(min(ice, fire), ground);
}
fn normal(p: vec3<f32>) -> vec3<f32> { let e = 0.0015;
  return normalize(vec3<f32>(
    scene(p + vec3<f32>(e, 0.0, 0.0)) - scene(p - vec3<f32>(e, 0.0, 0.0)),
    scene(p + vec3<f32>(0.0, e, 0.0)) - scene(p - vec3<f32>(0.0, e, 0.0)),
    scene(p + vec3<f32>(0.0, 0.0, e)) - scene(p - vec3<f32>(0.0, 0.0, e)))); }
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4<f32> {
  var pos = array<vec2<f32>, 3>(vec2<f32>(-1.0, -1.0), vec2<f32>(3.0, -1.0), vec2<f32>(-1.0, 3.0));
  return vec4<f32>(pos[i], 0.0, 1.0); }
@fragment fn fs(@builtin(position) frag: vec4<f32>) -> @location(0) vec4<f32> {
  let uv = (frag.xy / vec2<f32>(960.0, 540.0)) * 2.0 - 1.0;
  let ro = vec3<f32>(0.0, 0.35, 3.6);
  let rd = normalize(vec3<f32>(uv.x * u.aspect, uv.y, -1.6));
  var t = 0.0; var hit = false;
  for (var i = 0; i < 96; i++) { let d = scene(ro + rd * t); if (d < 0.001) { hit = true; break; } t += d; if (t > 30.0) { break; } }
  var col = mix(vec3<f32>(0.02, 0.05, 0.12), vec3<f32>(0.10, 0.16, 0.30), uv.y * 0.5 + 0.5);
  if (hit) { let p = ro + rd * t; let n = normal(p);
    let viewDot = clamp(dot(n, -rd), 0.0, 1.0);
    ${materialWgsl || 'let albedo = mix(vec3<f32>(0.35, 0.75, 1.0), vec3<f32>(1.0, 0.42, 0.12), clamp(p.x * 0.5 + 0.5, 0.0, 1.0));'}
    let diff = clamp(dot(n, normalize(vec3<f32>(0.6, 0.8, 0.4))), 0.0, 1.0);
    col = albedo * (0.25 + 0.85 * diff) + pow(1.0 - viewDot, 3.0) * 0.35; }
  return vec4<f32>(col, 1.0); }
`;
}
export function webgpuPipelineDescriptor(format = 'bgra8unorm') {
  return { layout: 'auto',
    vertex: { module: 'ppe-wgsl', entryPoint: 'vs' },
    fragment: { module: 'ppe-wgsl', entryPoint: 'fs', targets: [{ format }] },
    primitive: { topology: 'triangle-list' } };
}
/** Init a real WebGPU device when the browser provides one. Returns
 * null with the capability report when it does not; never fakes a GPU. */
export async function initWebGpu(canvas: any): Promise<{ device: any; context: any;
    format: string; report: CapabilityReport } | { device: null; report: CapabilityReport }> {
  const report = await detectCapabilities();
  if (report.backend !== 'webgpu') return { device: null, report };
  const nav: any = (globalThis as any).navigator;
  const adapter = await nav.gpu.requestAdapter();
  const device = await adapter.requestDevice();
  const context = canvas.getContext('webgpu');
  const format = nav.gpu.getPreferredCanvasFormat();
  context.configure({ device, format, alphaMode: 'opaque' });
  return { device, context, format, report };
}
