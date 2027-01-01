// creation/overrides.ts - manual override layer over procedural output.
//
// Generation is cheap and repeatable; artistic intent is not. A manual
// override is a creator edit (sculpt/paint/adjust: transform, material
// params, visibility, scale, rotation) recorded against a stable
// generated entity id. Regenerating from the seed rebuilds the base
// scene, then overrides re-apply on top, so hand polish survives
// regeneration instead of being erased by it. Overrides are ops on
// the canonical contract (see project.ts), never side state.

import type { JsonValue } from '../contract/index.js';
import type { SceneEntity } from './project.js';

export type OverrideField =
  | 'position' | 'rotation' | 'scale' | 'hidden' | `params.${string}`;

export interface ManualOverride {
  entityId: string;
  field: OverrideField;
  value: JsonValue;
  /** Always 'manual': provenance separates hand edits from generation. */
  source: 'manual';
}

export interface ResolvedEntity extends SceneEntity {
  /** Fields a creator overrode by hand on this entity. */
  overridden: OverrideField[];
}

/** Deterministic PRNG (mulberry32): same seed, same generated scene. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generate a base scene layer from a seed. Ids are stable
 * (`gen-<seed>-<i>`) so overrides bind across regeneration.
 */
export function generateLayer(
  templateId: string, seed: number, count: number,
  area: { width: number; height: number },
  params: { [key: string]: JsonValue } = {},
): SceneEntity[] {
  const rand = rng(seed);
  const out: SceneEntity[] = [];
  for (let i = 0; i < count; i++) {
    out.push({
      id: `gen-${seed}-${i}`,
      templateId,
      position: [Math.round(rand() * area.width), Math.round(rand() * area.height), 0],
      params: { ...structuredClone(params), generated: true, genSeed: seed },
    });
  }
  return out;
}

/** Apply manual overrides over a generated (or authored) entity list. */
export function applyOverrides(
  entities: SceneEntity[], overrides: ManualOverride[],
): ResolvedEntity[] {
  const byId = new Map<string, ManualOverride[]>();
  for (const o of overrides) {
    const list = byId.get(o.entityId) ?? [];
    list.push(o); byId.set(o.entityId, list);
  }
  return entities.map((e) => {
    const resolved: ResolvedEntity = {
      ...structuredClone(e), overridden: [],
    };
    for (const o of byId.get(e.id) ?? []) {
      if (o.field === 'position') {
        const v = o.value as number[];
        resolved.position = [v[0], v[1], v[2] ?? 0];
      } else if (o.field.startsWith('params.')) {
        resolved.params[o.field.slice('params.'.length)] = structuredClone(o.value);
      } else {
        resolved.params[o.field] = structuredClone(o.value);
      }
      if (!resolved.overridden.includes(o.field)) resolved.overridden.push(o.field);
    }
    return resolved;
  });
}

/** Snap a scalar to a grid; grid <= 0 disables snapping. */
export function snap(value: number, grid: number): number {
  return grid > 0 ? Math.round(value / grid) * grid : value;
}
export function snapPosition(
  position: [number, number, number], grid: number,
): [number, number, number] {
  return [snap(position[0], grid), snap(position[1], grid), position[2]];
}

/**
 * Deterministic scatter positions with a minimum separation attempt:
 * same seed and inputs always produce the same layout.
 */
export function scatterPositions(
  seed: number, count: number,
  area: { width: number; height: number }, minDistance = 0,
): [number, number, number][] {
  const rand = rng(seed);
  const out: [number, number, number][] = [];
  for (let i = 0; i < count; i++) {
    let best: [number, number, number] = [0, 0, 0];
    for (let attempt = 0; attempt < 24; attempt++) {
      const candidate: [number, number, number] = [
        Math.round(rand() * area.width), Math.round(rand() * area.height), 0,
      ];
      best = candidate;
      if (out.every((p) => Math.hypot(p[0] - candidate[0], p[1] - candidate[1]) >= minDistance)) break;
    }
    out.push(best);
  }
  return out;
}
