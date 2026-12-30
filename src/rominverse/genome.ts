// rominverse/genome.ts - game genome checklist.
//
// Reverse engineering from full gameplay video, not ROM downloads:
// the console list and per-system game list are the checklist; each
// game is observed in gameplay video and the observation is recorded
// in a fixed schema (mechanics, levels, sprites, palette, physics,
// music, rules) beside a patent-method layer (patent number,
// assignee, method claims, mechanic mapping, expiry). From a
// complete observation an inverse-render
// profile (seed + parameter sheet + op log) is generated. The
// title checklist is private and local only (hidden_files/private/,
// gitignored); public surfaces show systems, counts, and progress
// only, with no trademarked game titles. No ROM, video, or asset
// is bundled.

import { SYSTEM_CATALOG } from './catalog.js';

export type ObservationStatus =
  | 'unobserved' | 'observing' | 'observed' | 'profiled' | 'playable';

export interface ChecklistEntry {
  systemId: string;
  title: string;               // private checklist only, never public
  status: ObservationStatus;
  patentSearch?: PatentSearchRecord;
}

/**
 * Public seed counts per system: numbers only. The game-title
 * checklist itself is private and local (hidden_files/private/,
 * gitignored); no trademarked titles appear in this repo or on
 * public pages. Public surfaces show systems, counts, progress.
 */
export const SEED_COUNTS: Record<string, number> = {
  'atari-2600': 4,
  'atari-5200': 3,
  'atari-7800': 3,
  'atari-jaguar': 3,
  'atari-jaguar-cd': 2,
  'atari-lynx': 3,
  'nes': 5,
  'snes': 5,
  'n64': 4,
  'gamecube': 4,
  'wii': 3,
  'wiiware': 3,
  'gameboy': 4,
  'gameboy-color': 3,
  'gameboy-advance': 4,
  'virtual-boy': 3,
  'nintendo-ds': 3,
  'nintendo-dsi': 2,
  'nintendo-3ds': 3,
  'sg-1000': 3,
  'master-system': 3,
  'genesis': 4,
  'sega-cd': 3,
  'sega-32x': 3,
  'saturn': 3,
  'dreamcast': 4,
  'game-gear': 3,
  'turbografx-16': 3,
  'turbografx-cd': 3,
  'playstation': 4,
  'playstation-2': 3,
  'playstation-3': 3,
  'psp': 3,
  'xbox': 3,
  'xbox-360': 3,
  'neo-geo': 3,
  '3do': 3,
};

/** Build checklist entries from a private title list supplied locally. */
export function seedChecklist(titles: Record<string, string[]> = {}): ChecklistEntry[] {
  const out: ChecklistEntry[] = [];
  for (const sys of SYSTEM_CATALOG)
    for (const title of titles[sys.id] ?? [])
      out.push({ systemId: sys.id, title, status: 'unobserved' });
  return out;
}

/** Public progress: systems, counts, observed counts. No titles. */
export function publicProgress(observed: Record<string, number> = {}): ChecklistProgress {
  const entries: ChecklistEntry[] = [];
  for (const sys of SYSTEM_CATALOG) {
    const total = SEED_COUNTS[sys.id] ?? 0;
    const done = Math.min(observed[sys.id] ?? 0, total);
    for (let i = 0; i < total; i++)
      entries.push({ systemId: sys.id, title: '', status: i < done ? 'observed' : 'unobserved' });
  }
  return checklistProgress(entries);
}


/** One patent whose method claims may explain an observed mechanic. */
export interface PatentMethod {
  patentNumber: string;        // e.g. US1234567B2, EP..., JP...
  jurisdiction?: string;       // US, EP, JP, WO...
  assignee: string;
  title?: string;
  filingDate?: string;         // ISO date
  publicationDate?: string;    // ISO date
  expiryDate?: string;         // ISO date; expected/actual expiry
  legalStatus?: 'active' | 'expired' | 'pending' | 'unknown';
  methodClaims: { claim: string; method: string }[];
  mechanicMapping: { mechanic: string; method: string; evidence?: string }[];
  sourceUrl?: string;
  searchedAt?: string;         // ISO date
}

/** Per game/system patent search record on the private checklist. */
export interface PatentSearchRecord {
  status: 'not-searched' | 'searched' | 'none-found';
  queries: string[];
  sources: string[];           // e.g. Google Patents, USPTO, Espacenet
  searchedAt?: string;         // ISO date
  patents: PatentMethod[];
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Validate one patent-method record; returns problem field names. */
export function validatePatentMethod(p: Partial<PatentMethod>, mechanics: string[] = []): string[] {
  const bad: string[] = [];
  if (!p.patentNumber || !/^[A-Z]{2}[0-9A-Z/-]+$/i.test(p.patentNumber)) bad.push('patentNumber');
  if (!p.assignee) bad.push('assignee');
  if (!p.methodClaims?.length || p.methodClaims.some(c => !c.claim || !c.method)) bad.push('methodClaims');
  if (!p.mechanicMapping?.length || p.mechanicMapping.some(m => !m.mechanic || !m.method)) bad.push('mechanicMapping');
  else if (mechanics.length && p.mechanicMapping.some(m => !mechanics.includes(m.mechanic)))
    bad.push('mechanicMapping.mechanic');
  for (const f of ['filingDate', 'publicationDate', 'expiryDate', 'searchedAt'] as const)
    if (p[f] && !ISO_DATE.test(p[f]!)) bad.push(f);
  if (p.filingDate && p.expiryDate && ISO_DATE.test(p.filingDate) && ISO_DATE.test(p.expiryDate)
      && p.expiryDate <= p.filingDate) bad.push('expiryDate');
  return bad;
}

/** Legal status from expiry when known; recorded status wins otherwise. */
export function patentLegalStatus(p: PatentMethod, at = new Date().toISOString().slice(0, 10)):
  'active' | 'expired' | 'pending' | 'unknown' {
  if (p.expiryDate && ISO_DATE.test(p.expiryDate)) return p.expiryDate <= at ? 'expired' : 'active';
  return p.legalStatus ?? 'unknown';
}

/** Mechanic -> patent methods explaining it, for genre/block learning. */
export function mechanicPatentMap(patents: PatentMethod[] = []):
  Record<string, { patentNumber: string; assignee: string; method: string; expiryDate?: string }[]> {
  const out: Record<string, { patentNumber: string; assignee: string; method: string; expiryDate?: string }[]> = {};
  for (const p of patents)
    for (const m of p.mechanicMapping)
      (out[m.mechanic] ??= []).push({
        patentNumber: p.patentNumber, assignee: p.assignee,
        method: m.method, expiryDate: p.expiryDate,
      });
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
  patentSearch?: PatentSearchRecord;  // searched beside the video
  patents?: PatentMethod[];           // methods behind the mechanics
  observer: string;
  observedAt: string;           // ISO date
}

export const OBSERVATION_FIELDS = [
  'video', 'mechanics', 'levels', 'sprites', 'palette',
  'physics', 'music', 'rules', 'patents',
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
  const patents = o.patents ?? o.patentSearch?.patents ?? [];
  if (o.patentSearch && o.patentSearch.status !== 'not-searched'
      && (!o.patentSearch.queries?.length || !o.patentSearch.sources?.length))
    missing.push('patentSearch');
  if (patents.some(p => validatePatentMethod(p, o.mechanics ?? []).length))
    missing.push('patents');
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
  provenance: { method: 'gameplay-video-observation+patent-methods'; videoSource: string;
    patentNumbers: string[]; observer: string; observedAt: string };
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
      patents: o.patents ?? o.patentSearch?.patents ?? [],
      mechanicPatents: mechanicPatentMap(o.patents ?? o.patentSearch?.patents ?? []),
    },
    opLog: [
      { op: 'genome.palette', colors: o.palette },
      { op: 'genome.physics', ...o.physics },
      { op: 'genome.mechanics', verbs: o.mechanics },
      { op: 'genome.levels', count: o.levels.count, structure: o.levels.structure, themes: o.levels.themes },
      { op: 'genome.rules', ...o.rules },
      { op: 'genome.music', ...o.music },
      ...(o.patents ?? o.patentSearch?.patents ?? []).map(p => ({
        op: 'genome.patentMethod', patentNumber: p.patentNumber, assignee: p.assignee,
        expiryDate: p.expiryDate, legalStatus: patentLegalStatus(p, o.observedAt),
        methodClaims: p.methodClaims, mechanicMapping: p.mechanicMapping,
      })),
    ],
    provenance: { method: 'gameplay-video-observation+patent-methods', videoSource: o.video.source,
      patentNumbers: (o.patents ?? o.patentSearch?.patents ?? []).map(p => p.patentNumber),
      observer: o.observer, observedAt: o.observedAt },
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
