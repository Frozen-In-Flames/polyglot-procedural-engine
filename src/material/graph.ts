// Material graph editor core: typed node graph, deterministic CPU
// evaluation, GLSL + WGSL code generation. Original PPE code.
export type PortType = 'float' | 'vec3';
export interface MatNode { id: string; op: string; params?: Record<string, number | number[]>;
  inputs?: Record<string, string>; x?: number; y?: number; }
export interface MatGraph { name: string; nodes: MatNode[]; output: string; }
export const NODE_DEFS: Record<string, { inputs: Record<string, PortType>; out: PortType; label: string }> = {
  const: { inputs: {}, out: 'float', label: 'Constant' },
  color: { inputs: {}, out: 'vec3', label: 'Color' },
  uv: { inputs: {}, out: 'vec3', label: 'UV' },
  noise: { inputs: { scale: 'float' }, out: 'float', label: 'Value Noise' },
  add: { inputs: { a: 'float', b: 'float' }, out: 'float', label: 'Add' },
  mul: { inputs: { a: 'float', b: 'float' }, out: 'float', label: 'Multiply' },
  mix: { inputs: { a: 'vec3', b: 'vec3', t: 'float' }, out: 'vec3', label: 'Mix' },
  scaleColor: { inputs: { c: 'vec3', s: 'float' }, out: 'vec3', label: 'Scale Color' },
  fresnel: { inputs: { power: 'float' }, out: 'float', label: 'Fresnel' },
  output: { inputs: { albedo: 'vec3', roughness: 'float', metalness: 'float', emission: 'vec3' },
    out: 'vec3', label: 'Surface Output' },
};
export function validateGraph(g: MatGraph): string[] {
  const errs: string[] = []; const byId = new Map(g.nodes.map(n => [n.id, n]));
  if (!byId.has(g.output)) errs.push('missing output node');
  for (const n of g.nodes) {
    const def = NODE_DEFS[n.op]; if (!def) { errs.push(`unknown op ${n.op}`); continue; }
    for (const [port, type] of Object.entries(def.inputs)) {
      const src = n.inputs?.[port];
      if (!src) { if (n.op !== 'output') errs.push(`${n.id}.${port} unconnected`); continue; }
      const sn = byId.get(src);
      if (!sn) errs.push(`${n.id}.${port} -> unknown ${src}`);
      else if (NODE_DEFS[sn.op] && NODE_DEFS[sn.op].out !== type)
        errs.push(`${n.id}.${port} expects ${type}, got ${NODE_DEFS[sn.op].out}`);
    }
  }
  // Cycle check (DFS colors)
  const color = new Map<string, number>();
  const visit = (id: string): boolean => {
    if (color.get(id) === 1) return true; if (color.get(id) === 2) return false;
    color.set(id, 1);
    for (const src of Object.values(byId.get(id)?.inputs ?? {})) if (byId.has(src) && visit(src)) return true;
    color.set(id, 2); return false;
  };
  for (const n of g.nodes) if (visit(n.id)) { errs.push('cycle detected'); break; }
  return errs;
}
const hash2 = (x: number, y: number) => {
  let h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h);
};
export function valueNoise(x: number, y: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return hash2(xi, yi) * (1 - u) * (1 - v) + hash2(xi + 1, yi) * u * (1 - v)
       + hash2(xi, yi + 1) * (1 - u) * v + hash2(xi + 1, yi + 1) * u * v;
}
export interface SurfaceSample { albedo: [number, number, number]; roughness: number;
  metalness: number; emission: [number, number, number]; }
export function evaluateGraph(g: MatGraph, uv: [number, number], viewDot = 0.5): SurfaceSample {
  const errs = validateGraph(g); if (errs.length) throw new Error(errs.join('; '));
  const byId = new Map(g.nodes.map(n => [n.id, n])); const memo = new Map<string, number | number[]>();
  const ev = (id: string): number | number[] => {
    if (memo.has(id)) return memo.get(id)!;
    const n = byId.get(id)!; const inp = (p: string) => ev(n.inputs![p]);
    let r: number | number[];
    switch (n.op) {
      case 'const': r = Number(n.params?.value ?? 0); break;
      case 'color': r = (n.params?.rgb as number[]) ?? [1, 1, 1]; break;
      case 'uv': r = [uv[0], uv[1], 0]; break;
      case 'noise': { const s = Number(inp('scale')); r = valueNoise(uv[0] * s, uv[1] * s); break; }
      case 'add': r = Number(inp('a')) + Number(inp('b')); break;
      case 'mul': r = Number(inp('a')) * Number(inp('b')); break;
      case 'mix': { const a = inp('a') as number[], b = inp('b') as number[], t = Number(inp('t'));
        r = a.map((v, i) => v + (b[i] - v) * Math.max(0, Math.min(1, t))); break; }
      case 'scaleColor': { const c = inp('c') as number[], s = Number(inp('s')); r = c.map(v => v * s); break; }
      case 'fresnel': r = Math.pow(1 - Math.max(0, Math.min(1, viewDot)), Number(inp('power'))); break;
      case 'output': r = (n.inputs?.albedo ? inp('albedo') : [0.8, 0.8, 0.8]) as number[]; break;
      default: throw new Error(`unimplemented op ${n.op}`);
    }
    memo.set(id, r); return r;
  };
  const out = byId.get(g.output)!;
  const vec = (p: string, d: number[]) => (out.inputs?.[p] ? ev(out.inputs[p]) as number[] : d);
  const flt = (p: string, d: number) => (out.inputs?.[p] ? Number(ev(out.inputs[p])) : d);
  return { albedo: vec('albedo', [0.8, 0.8, 0.8]) as [number, number, number],
    roughness: Math.max(0.02, Math.min(1, flt('roughness', 0.6))),
    metalness: Math.max(0, Math.min(1, flt('metalness', 0))),
    emission: vec('emission', [0, 0, 0]) as [number, number, number] };
}
const f = (n: number) => { const s = Number(n).toFixed(6); return s.includes('.') ? s : s + '.0'; };
export function compileGraph(g: MatGraph, lang: 'glsl' | 'wgsl'): string {
  const errs = validateGraph(g); if (errs.length) throw new Error(errs.join('; '));
  const byId = new Map(g.nodes.map(n => [n.id, n]));
  const order: string[] = []; const seen = new Set<string>();
  const walk = (id: string) => { if (seen.has(id)) return; seen.add(id);
    for (const s of Object.values(byId.get(id)?.inputs ?? {})) walk(s); order.push(id); };
  walk(g.output);
  const v3 = lang === 'glsl' ? 'vec3' : 'vec3<f32>';
  const lines: string[] = [];
  for (const id of order) {
    const n = byId.get(id)!; if (n.op === 'output') continue;
    const v = `n_${id.replace(/[^A-Za-z0-9_]/g, '_')}`;
    const ref = (p: string) => `n_${n.inputs![p].replace(/[^A-Za-z0-9_]/g, '_')}`;
    const decl = (t: string, expr: string) => lang === 'glsl' ? `${t} ${v} = ${expr};` : `let ${v}: ${t} = ${expr};`;
    switch (n.op) {
      case 'const': lines.push(decl(lang === 'glsl' ? 'float' : 'f32', f(Number(n.params?.value ?? 0)))); break;
      case 'color': { const c = (n.params?.rgb as number[]) ?? [1, 1, 1];
        lines.push(decl(v3, `${v3}(${c.map(f).join(', ')})`)); break; }
      case 'uv': lines.push(decl(v3, lang === 'glsl' ? 'vec3(vUv, 0.0)' : 'vec3<f32>(uv, 0.0)')); break;
      case 'noise': lines.push(decl(lang === 'glsl' ? 'float' : 'f32',
        `ppeValueNoise(${lang === 'glsl' ? 'vUv' : 'uv'} * ${ref('scale')})`)); break;
      case 'add': lines.push(decl(lang === 'glsl' ? 'float' : 'f32', `${ref('a')} + ${ref('b')}`)); break;
      case 'mul': lines.push(decl(lang === 'glsl' ? 'float' : 'f32', `${ref('a')} * ${ref('b')}`)); break;
      case 'mix': lines.push(decl(v3, `mix(${ref('a')}, ${ref('b')}, clamp(${ref('t')}, 0.0, 1.0))`)); break;
      case 'scaleColor': lines.push(decl(v3, `${ref('c')} * ${ref('s')}`)); break;
      case 'fresnel': lines.push(decl(lang === 'glsl' ? 'float' : 'f32',
        `pow(1.0 - clamp(viewDot, 0.0, 1.0), ${ref('power')})`)); break;
    }
  }
  const out = byId.get(g.output)!;
  const oref = (p: string, d: string) => out.inputs?.[p]
    ? `n_${out.inputs[p].replace(/[^A-Za-z0-9_]/g, '_')}` : d;
  lines.push(lang === 'glsl'
    ? `albedo = ${oref('albedo', 'vec3(0.8)')}; roughness = ${oref('roughness', '0.6')}; metalness = ${oref('metalness', '0.0')}; emission = ${oref('emission', 'vec3(0.0)')};`
    : `let albedo: vec3<f32> = ${oref('albedo', 'vec3<f32>(0.8)')}; let roughness: f32 = ${oref('roughness', '0.6')}; let metalness: f32 = ${oref('metalness', '0.0')}; let emission: vec3<f32> = ${oref('emission', 'vec3<f32>(0.0)')};`);
  return lines.join('\n');
}
export function defaultIceFireGraph(): MatGraph {
  return { name: 'Ice and Fire', output: 'out', nodes: [
    { id: 'ice', op: 'color', params: { rgb: [0.35, 0.75, 1.0] }, x: 20, y: 20 },
    { id: 'fire', op: 'color', params: { rgb: [1.0, 0.42, 0.12] }, x: 20, y: 110 },
    { id: 'scale', op: 'const', params: { value: 6 }, x: 20, y: 200 },
    { id: 'n', op: 'noise', inputs: { scale: 'scale' }, x: 190, y: 110 },
    { id: 'mix', op: 'mix', inputs: { a: 'ice', b: 'fire', t: 'n' }, x: 360, y: 60 },
    { id: 'rough', op: 'const', params: { value: 0.35 }, x: 360, y: 170 },
    { id: 'out', op: 'output', inputs: { albedo: 'mix', roughness: 'rough' }, x: 530, y: 90 },
  ] };
}
export class MaterialGraphEditor {
  constructor(public graph: MatGraph) {}
  addNode(n: MatNode) { if (this.graph.nodes.some(x => x.id === n.id)) throw new Error(`duplicate ${n.id}`);
    if (!NODE_DEFS[n.op]) throw new Error(`unknown op ${n.op}`); this.graph.nodes.push(structuredClone(n)); }
  connect(from: string, to: string, port: string) {
    const t = this.graph.nodes.find(n => n.id === to); if (!t) throw new Error(`unknown ${to}`);
    const def = NODE_DEFS[t.op]; if (!def.inputs[port]) throw new Error(`${to} has no port ${port}`);
    t.inputs = { ...(t.inputs ?? {}), [port]: from };
    const errs = validateGraph(this.graph).filter(e => e.includes('cycle') || e.includes('expects'));
    if (errs.length) { delete t.inputs[port]; throw new Error(errs.join('; ')); }
  }
  setParam(id: string, key: string, value: number | number[]) {
    const n = this.graph.nodes.find(x => x.id === id); if (!n) throw new Error(`unknown ${id}`);
    n.params = { ...(n.params ?? {}), [key]: value }; }
  serialize() { return JSON.stringify({ format: 'ppe-material-graph/1', ...this.graph }); }
  static parse(s: string): MaterialGraphEditor { const d = JSON.parse(s);
    if (d.format !== 'ppe-material-graph/1') throw new Error('bad material graph format');
    return new MaterialGraphEditor({ name: d.name, nodes: d.nodes, output: d.output }); }
}
