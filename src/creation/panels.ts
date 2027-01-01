// creation/panels.ts - authoring panel logic: material, animation,
// audio, UI/HUD. Pure functions the demo panels drive; every edit
// lands as a manual override (params.*) over generated values, so
// hand tuning survives regeneration. No DOM here: testable headless.
import { evaluateGraph, compileGraph, defaultIceFireGraph } from '../material/graph.js';
import type { MatGraph } from '../material/graph.js';
import { sampleClip, blendPose, gaitClip } from '../anim/runtime.js';
import type { AnimClip, Pose } from '../anim/runtime.js';
import type { JsonValue } from '../contract/index.js';

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

// ---- Material / shader panel -------------------------------------
export interface MaterialTuning {
  roughness: number; metalness: number; noiseScale: number;
  emission: number; // 0..2 multiplier over albedo
}
export const GENERATED_MATERIAL: MaterialTuning = {
  roughness: 0.35, metalness: 0, noiseScale: 6, emission: 0,
};
/** Build the material graph with creator tuning applied. */
export function tunedGraph(t: MaterialTuning): MatGraph {
  const g = defaultIceFireGraph();
  const set = (id: string, value: number) => {
    const n = g.nodes.find((x) => x.id === id); if (n) n.params = { value };
  };
  set('scale', Math.max(0.1, t.noiseScale));
  set('rough', clamp01(t.roughness));
  g.nodes.push({ id: 'metal', op: 'const', params: { value: clamp01(t.metalness) } });
  g.nodes.push({ id: 'emisScale', op: 'const', params: { value: Math.max(0, t.emission) } });
  g.nodes.push({ id: 'emis', op: 'scaleColor', inputs: { c: 'mix', s: 'emisScale' } });
  const out = g.nodes.find((x) => x.id === 'out')!;
  out.inputs = { ...out.inputs, metalness: 'metal', emission: 'emis' };
  return g;
}
/** Live preview: sample the tuned graph on an NxN uv grid (CPU). */
export function materialPreview(t: MaterialTuning, n = 24): {
  pixels: [number, number, number][]; n: number;
  meanRoughness: number; meanMetalness: number; glsl: string;
} {
  const g = tunedGraph(t);
  const pixels: [number, number, number][] = [];
  let rough = 0, metal = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const s = evaluateGraph(g, [x / n, y / n]);
    pixels.push([
      clamp01(s.albedo[0] + s.emission[0]),
      clamp01(s.albedo[1] + s.emission[1]),
      clamp01(s.albedo[2] + s.emission[2]),
    ]);
    rough += s.roughness; metal += s.metalness;
  }
  return {
    pixels, n, meanRoughness: rough / (n * n),
    meanMetalness: metal / (n * n), glsl: compileGraph(g, 'glsl'),
  };
}
/** Override entries a material edit writes over generated values. */
export function materialOverrides(t: MaterialTuning): [string, JsonValue][] {
  return [
    ['params.material.roughness', clamp01(t.roughness)],
    ['params.material.metalness', clamp01(t.metalness)],
    ['params.material.noiseScale', Math.max(0.1, t.noiseScale)],
    ['params.material.emission', Math.max(0, t.emission)],
  ];
}

// ---- Animation timeline / state blending panel -------------------
export interface AnimTuning {
  stride: number;      // gait amplitude override
  speed: number;       // playback rate override
  blend: number;       // 0 = idle-ish (stride 0), 1 = full gait
  fadeSeconds: number; // state crossfade override
}
export const GENERATED_ANIM: AnimTuning = {
  stride: 0.45, speed: 1, blend: 1, fadeSeconds: 0.25,
};
/** Sample the tuned, blended pose at a timeline time (seconds). */
export function animPoseAt(t: AnimTuning, time: number): Pose {
  const idle: AnimClip = gaitClip('idle', 0, 0.8);
  const gait: AnimClip = gaitClip('gait', Math.max(0, t.stride), 0.8);
  const tt = time * Math.max(0.05, t.speed);
  return blendPose(sampleClip(idle, tt), sampleClip(gait, tt), clamp01(t.blend));
}
/** Timeline strip: joint heights across the clip for the panel canvas. */
export function animTimeline(t: AnimTuning, steps = 32): number[] {
  const out: number[] = [];
  for (let i = 0; i < steps; i++) {
    const pose = animPoseAt(t, (i / steps) * 0.8);
    out.push(pose.hips?.position[1] ?? 0);
  }
  return out;
}
export function animOverrides(t: AnimTuning): [string, JsonValue][] {
  return [
    ['params.anim.stride', Math.max(0, t.stride)],
    ['params.anim.speed', Math.max(0.05, t.speed)],
    ['params.anim.blend', clamp01(t.blend)],
    ['params.anim.fadeSeconds', Math.max(0.01, t.fadeSeconds)],
  ];
}

// ---- Audio event / mixer panel -----------------------------------
export interface AudioBus { name: string; gainDb: number; pan: number; muted: boolean }
export interface AudioEventTuning {
  eventName: string; pitch: number; attenuation: number; // radius m
  buses: AudioBus[];
}
export const GENERATED_AUDIO: AudioEventTuning = {
  eventName: 'collect', pitch: 1, attenuation: 12,
  buses: [
    { name: 'music', gainDb: -6, pan: 0, muted: false },
    { name: 'sfx', gainDb: 0, pan: 0, muted: false },
    { name: 'voice', gainDb: -3, pan: 0, muted: false },
  ],
};
/** Effective linear gain of a bus at a distance (inverse falloff). */
export function busGainAt(bus: AudioBus, distance: number, attenuation: number): number {
  if (bus.muted) return 0;
  const base = Math.pow(10, bus.gainDb / 20);
  const fall = attenuation > 0 ? attenuation / (attenuation + Math.max(0, distance)) : 1;
  return base * fall;
}
/** Stereo gains from pan (equal-power). */
export function panGains(pan: number): [number, number] {
  const a = ((Math.max(-1, Math.min(1, pan)) + 1) * Math.PI) / 4;
  return [Math.cos(a), Math.sin(a)];
}
export function audioOverrides(t: AudioEventTuning): [string, JsonValue][] {
  const out: [string, JsonValue][] = [
    ['params.audio.event', t.eventName],
    ['params.audio.pitch', Math.max(0.1, t.pitch)],
    ['params.audio.attenuation', Math.max(0, t.attenuation)],
  ];
  for (const b of t.buses) {
    out.push([`params.audio.bus.${b.name}.gainDb`, b.gainDb]);
    out.push([`params.audio.bus.${b.name}.pan`, Math.max(-1, Math.min(1, b.pan))]);
    out.push([`params.audio.bus.${b.name}.muted`, b.muted]);
  }
  return out;
}

// ---- UI / HUD authoring panel ------------------------------------
export type HudAnchor = 'top-left' | 'top-center' | 'top-right'
  | 'bottom-left' | 'bottom-center' | 'bottom-right' | 'center';
export interface HudWidget {
  id: string; text: string; anchor: HudAnchor;
  scale: number; opacity: number; visible: boolean;
}
export const GENERATED_HUD: HudWidget[] = [
  { id: 'score', text: 'Score {score}', anchor: 'bottom-left', scale: 1, opacity: 1, visible: true },
  { id: 'hint', text: 'Collect the orbs', anchor: 'top-left', scale: 1, opacity: 0.9, visible: true },
];
/** Resolve a widget to pixel position for a viewport (responsive). */
export function hudLayout(w: HudWidget, vw: number, vh: number): { x: number; y: number; fontPx: number } {
  const pad = 14, fontPx = Math.round(16 * Math.max(0.5, w.scale));
  const [v, h] = w.anchor === 'center' ? ['center', 'center'] : w.anchor.split('-');
  const x = h === 'left' ? pad : h === 'right' ? vw - pad : vw / 2;
  const y = v === 'top' ? pad + fontPx : v === 'bottom' ? vh - pad : vh / 2;
  return { x, y, fontPx };
}
export function hudOverrides(widgets: HudWidget[]): [string, JsonValue][] {
  const out: [string, JsonValue][] = [];
  for (const w of widgets) {
    out.push([`params.hud.${w.id}.text`, w.text]);
    out.push([`params.hud.${w.id}.anchor`, w.anchor]);
    out.push([`params.hud.${w.id}.scale`, Math.max(0.5, w.scale)]);
    out.push([`params.hud.${w.id}.opacity`, clamp01(w.opacity)]);
    out.push([`params.hud.${w.id}.visible`, w.visible]);
  }
  return out;
}
