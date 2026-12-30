// rominverse/genome.ts - game genome checklist.
//
// Reverse engineering from full gameplay video, not ROM downloads:
// the console list and per-system game list are the checklist; each
// game is observed in gameplay video and the observation is recorded
// in a fixed schema (mechanics, levels, sprites, palette, physics,
// music, rules). From a complete observation an inverse-render
// profile (seed + parameter sheet + op log) is generated. Titles are
// checklist entries only; no ROM, video, or asset is bundled.

import { SYSTEM_CATALOG } from './catalog.js';

export type ObservationStatus =
  | 'unobserved' | 'observing' | 'observed' | 'profiled' | 'playable';

export interface ChecklistEntry {
  systemId: string;
  title: string;
  status: ObservationStatus;
}

/** Seed checklist: well-known titles per system, all unobserved. */
export const SEED_TITLES: Record<string, string[]> = {
  'atari-2600': ['***REMOVED***', '***REMOVED***', '***REMOVED***', '***REMOVED***'],
  'atari-5200': ['***REMOVED***', '***REMOVED***', '***REMOVED***'],
  'atari-7800': ['***REMOVED***', '***REMOVED***', '***REMOVED***'],
  'atari-jaguar': ['***REMOVED***', '***REMOVED***', '***REMOVED***'],
  'atari-jaguar-cd': ['***REMOVED***', '***REMOVED***'],
  'atari-lynx': ['***REMOVED***', 'Chip\'s Challenge', '***REMOVED***'],
  nes: ['***REMOVED***', '***REMOVED***', '***REMOVED***', '***REMOVED***', '***REMOVED***'],
  snes: ['***REMOVED***', '***REMOVED***', '***REMOVED***', '***REMOVED***', '***REMOVED***'],
  n64: ['***REMOVED***', '***REMOVED***', '***REMOVED***', '***REMOVED***'],
  gamecube: ['***REMOVED***', '***REMOVED***', '***REMOVED***', '***REMOVED***'],
  wii: ['***REMOVED***', '***REMOVED***', '***REMOVED***'],
  wiiware: ['***REMOVED***', '***REMOVED***', '***REMOVED***'],
  gameboy: ['***REMOVED***', '***REMOVED***', 'Link\'s Awakening', '***REMOVED***'],
  'gameboy-color': ['***REMOVED***', '***REMOVED***', '***REMOVED***'],
  'gameboy-advance': ['***REMOVED***', '***REMOVED***', '***REMOVED***', '***REMOVED***'],
  'virtual-boy': ['Mario\'s Tennis', '***REMOVED***', '***REMOVED***'],
  'nintendo-ds': ['***REMOVED***', '***REMOVED***', '***REMOVED***'],
  'nintendo-dsi': ['***REMOVED***', 'Shantae: Risky\'s Revenge'],
  'nintendo-3ds': ['***REMOVED***', '***REMOVED***', '***REMOVED***'],
  'sg-1000': ['Girl\'s Garden', '***REMOVED***', '***REMOVED***'],
  'master-system': ['***REMOVED***', '***REMOVED***', '***REMOVED***'],
  genesis: ['***REMOVED***', '***REMOVED***', '***REMOVED***', '***REMOVED***'],
  'sega-cd': ['***REMOVED***', '***REMOVED***', '***REMOVED***'],
  'sega-32x': ['Knuckles\' Chaotix', '***REMOVED***', '***REMOVED***'],
  saturn: ['***REMOVED***', '***REMOVED***', '***REMOVED***'],
  dreamcast: ['***REMOVED***', '***REMOVED***', '***REMOVED***', '***REMOVED***'],
  'game-gear': ['***REMOVED***', 'Columns', '***REMOVED***'],
  'turbografx-16': ['Bonk\'s ***REMOVED***', '***REMOVED***', '***REMOVED***'],
  'turbografx-cd': ['***REMOVED***', '***REMOVED***', '***REMOVED***'],
  playstation: ['***REMOVED***', '***REMOVED***', '***REMOVED***', '***REMOVED***'],
  'playstation-2': ['***REMOVED***', '***REMOVED***', '***REMOVED***'],
  'playstation-3': ['***REMOVED***', 'Demon\'s Souls', '***REMOVED***'],
  psp: ['***REMOVED***', '***REMOVED***', '***REMOVED***'],
  xbox: ['***REMOVED***', '***REMOVED***', '***REMOVED***'],
  'xbox-360': ['***REMOVED***', '***REMOVED***', '***REMOVED***'],
  'neo-geo': ['***REMOVED***', 'The King of Fighters \'98', '***REMOVED***'],
  '3do': ['***REMOVED***', '***REMOVED***', '***REMOVED***'],
};

export function seedChecklist(): ChecklistEntry[] {
  const out: ChecklistEntry[] = [];
  for (const sys of SYSTEM_CATALOG)
    for (const title of SEED_TITLES[sys.id] ?? [])
      out.push({ systemId: sys.id, title, status: 'unobserved' });
  return out;
}

/** Gameplay observation schema: what watching full gameplay must capture. */
export interface GameplayObservation {
  systemId: string;
  title: string;
  video: { source: string; url?: string; durationSec?: number; fullPlaythrough: boolean };
  mechanics: string[];          // verbs: run, jump, shoot, ...
  levels: { count: number; structure: string; themes: string[] };
  sprites: { player: string; enemies: string[]; tileSize: number; animationFrames: number };
  palette: string[];            // observed hex colors
  physics: { gravity: number; moveSpeed: number; jumpHeight: number; scrolling: string };
  music: { channels: number; tempoBpm?: number; style: string };
  rules: { win: string; lose: string; lives: number; scoring: string };
  observer: string;
  observedAt: string;           // ISO date
}

export const OBSERVATION_FIELDS = [
  'video', 'mechanics', 'levels', 'sprites', 'palette',
  'physics', 'music', 'rules',
] as const;

export function validateObservation(o: Partial<GameplayObservation>): string[] {
  const missing: string[] = [];
  if (!o.systemId || !SYSTEM_CATALOG.some(s => s.id === o.systemId)) missing.push('systemId');
  if (!o.title) missing.push('title');
  if (!o.video?.source || !o.video.fullPlaythrough) missing.push('video.fullPlaythrough');
  if (!o.mechanics?.length) missing.push('mechanics');
  if (!o.levels || o.levels.count < 1 || !o.levels.structure) missing.push('levels');
  if (!o.sprites?.player || !o.sprites.tileSize) missing.push('sprites');
  if (!o.palette?.length || o.palette.some(c => !/^#[0-9a-f]{6}$/i.test(c))) missing.push('palette');
  if (!o.physics || !(o.physics.gravity > 0)) missing.push('physics');
  if (!o.music?.style) missing.push('music');
  if (!o.rules?.win || !o.rules.lose) missing.push('rules');
  return missing;
}

function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

export interface GenomeProfile {
  format: 'polyglot-game-genome/1';
  systemId: string;
  title: string;
  seed: number;
  parameters: Record<string, unknown>;
  opLog: { op: string; [k: string]: unknown }[];
  provenance: { method: 'gameplay-video-observation'; videoSource: string; observer: string; observedAt: string };
}

/** Inverse-render profile from a complete observation. Throws if incomplete. */
export function profileFromObservation(o: GameplayObservation): GenomeProfile {
  const missing = validateObservation(o);
  if (missing.length) throw new Error(`incomplete observation: ${missing.join(', ')}`);
  const seed = fnv1a(`${o.systemId}:${o.title}:${o.mechanics.join(',')}:${o.palette.join(',')}`);
  return {
    format: 'polyglot-game-genome/1',
    systemId: o.systemId, title: o.title, seed,
    parameters: {
      mechanics: o.mechanics, levels: o.levels, sprites: o.sprites,
      palette: o.palette, physics: o.physics, music: o.music, rules: o.rules,
    },
    opLog: [
      { op: 'genome.palette', colors: o.palette },
      { op: 'genome.physics', ...o.physics },
      { op: 'genome.mechanics', verbs: o.mechanics },
      { op: 'genome.levels', count: o.levels.count, structure: o.levels.structure, themes: o.levels.themes },
      { op: 'genome.rules', ...o.rules },
      { op: 'genome.music', ...o.music },
    ],
    provenance: { method: 'gameplay-video-observation', videoSource: o.video.source, observer: o.observer, observedAt: o.observedAt },
  };
}

export interface ChecklistProgress {
  systems: number; games: number;
  byStatus: Record<ObservationStatus, number>;
  perSystem: { systemId: string; games: number; observed: number; pct: number }[];
  pctObserved: number;
}

export function checklistProgress(entries: ChecklistEntry[]): ChecklistProgress {
  const byStatus: Record<ObservationStatus, number> = {
    unobserved: 0, observing: 0, observed: 0, profiled: 0, playable: 0,
  };
  for (const e of entries) byStatus[e.status]++;
  const done = byStatus.observed + byStatus.profiled + byStatus.playable;
  const perSystem = SYSTEM_CATALOG.map(s => {
    const games = entries.filter(e => e.systemId === s.id);
    const observed = games.filter(e => e.status !== 'unobserved' && e.status !== 'observing').length;
    return { systemId: s.id, games: games.length, observed, pct: games.length ? observed / games.length : 0 };
  });
  return {
    systems: SYSTEM_CATALOG.length, games: entries.length, byStatus, perSystem,
    pctObserved: entries.length ? done / entries.length : 0,
  };
}

export function advanceStatus(
  entries: ChecklistEntry[], systemId: string, title: string, status: ObservationStatus,
): ChecklistEntry[] {
  let hit = false;
  const out = entries.map(e => {
    if (e.systemId === systemId && e.title === title) { hit = true; return { ...e, status }; }
    return e;
  });
  if (!hit) throw new Error(`not on checklist: ${systemId} / ${title}`);
  return out;
}
