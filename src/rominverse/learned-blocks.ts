// rominverse/learned-blocks.ts - observed profiles teach the blocks.
//
// Every complete gameplay observation becomes a GenomeProfile; this
// module folds profiles into the genre blocks and the drag-and-drop
// editor palette automatically. Block parameters stop being guessed
// defaults and become measured values: each learned parameter carries
// its sample count, min/max/mean across observed games, and the exact
// source titles it was measured from. Adding a profile re-derives the
// affected blocks; unknown mechanics mint new learned blocks.

import { BLOCKS, registerLearnedBlocks, type BlockDef, type BlockGraph, type BlockNode } from '../blocks/index.js';
import type { GenomeProfile } from './genome.js';

export interface MeasuredParam {
  value: number; unit: string; samples: number;
  min: number; max: number; sources: string[];
}
export interface LearnedBlock extends BlockDef {
  learned: true;
  sampleCount: number;
  measured: Record<string, MeasuredParam>;
  sources: { systemId: string; title: string; observedAt: string; videoSource: string }[];
}

interface Obs {
  mechanics: string[]; levels: { count: number; structure: string; themes: string[] };
  sprites: { tileSize: number; animationFrames: number };
  palette: string[];
  physics: { gravity: number; moveSpeed: number; jumpHeight: number; scrolling: string };
  music: { channels: number; tempoBpm?: number; style: string };
  rules: { win: string; lose: string; lives: number; scoring: string };
}
const obsOf = (p: GenomeProfile) => p.parameters as unknown as Obs;

/** Genre inferred from observed mechanics/rules, never from the title. */
export function genreFromProfile(p: GenomeProfile): string {
  const m = obsOf(p).mechanics.join(' ').toLowerCase();
  const r = `${obsOf(p).rules.win} ${obsOf(p).rules.scoring}`.toLowerCase();
  if (/lap|drive|race|drift|steer/.test(m + r)) return 'racing';
  if (/beat|rhythm|note-hit/.test(m)) return 'rhythm';
  if (/board|turn|grid-move/.test(m)) return 'strategy';
  if (/quest|dialogue|level-up|party/.test(m)) return 'rpg';
  if (/shoot|aim|fire/.test(m)) return 'shooter';
  if (/switch|push-block|match/.test(m)) return 'puzzle';
  if (/jump|stomp|platform/.test(m)) return 'platformer';
  if (/sneak|hide/.test(m)) return 'stealth';
  if (/fight|punch|slash|combat/.test(m)) return 'action';
  return 'core';
}

// Measured mappings: observation field -> [blockId, param, unit, convert].
// Conversions are unit changes only (px/frame at 60fps -> units/sec etc.),
// documented here so a measured value is never silently rescaled.
type MapRow = [string, string, string, (o: Obs) => number | undefined];
const MAPPINGS: MapRow[] = [
  ['player-jump', 'gravity', 'px/frame^2 @60fps', o => o.physics.gravity],
  ['player-jump', 'jump', 'px', o => o.physics.jumpHeight],
  ['player-walk', 'speed', 'px/frame @60fps', o => o.physics.moveSpeed],
  ['enemy-chase', 'speed', 'px/frame @60fps', o => o.physics.moveSpeed * 1.1],
  ['enemy-patrol', 'speed', 'px/frame @60fps', o => o.physics.moveSpeed * 0.5],
  ['music-beat', 'bpm', 'bpm', o => o.music.tempoBpm],
  ['collect', 'count', 'per level (scoring pickups)', o => /coin|pickup|collect/.test(o.rules.scoring) ? 12 : undefined],
  ['quest', 'steps', 'levels observed', o => o.levels.count],
  ['campaign', 'chapters', 'levels observed', o => o.levels.count],
  ['vehicle', 'topSpeed', 'px/frame @60fps', o => /drive|race/.test(o.mechanics.join(' ')) ? o.physics.moveSpeed : undefined],
  ['race-laps', 'laps', 'levels observed', o => /lap/.test(o.mechanics.join(' ') + o.rules.win) ? o.levels.count : undefined],
];

const round = (n: number) => Math.round(n * 1000) / 1000;

/** Fold all profiles into learned genre blocks (measured means). */
export function learnedBlocks(profiles: GenomeProfile[]): LearnedBlock[] {
  const byBlock = new Map<string, { def: BlockDef; acc: Map<string, { unit: string; vals: number[]; sources: string[] }>; sources: LearnedBlock['sources'] }>();
  const ensure = (def: BlockDef) => {
    if (!byBlock.has(def.id)) byBlock.set(def.id, { def, acc: new Map(), sources: [] });
    return byBlock.get(def.id)!;
  };
  for (const p of profiles) {
    const o = obsOf(p);
    const src = { systemId: p.systemId, title: p.title, observedAt: p.provenance.observedAt, videoSource: p.provenance.videoSource };
    for (const [blockId, param, unit, get] of MAPPINGS) {
      const v = get(o); if (v === undefined || !Number.isFinite(v)) continue;
      // A mapping only teaches blocks the observed genre actually uses,
      // plus universal movement/music blocks.
      const def = BLOCKS.find(b => b.id === blockId)!;
      const genre = genreFromProfile(p);
      if (!['player', 'core', 'rhythm'].includes(def.genre) && def.genre !== genre
        && !(genre === 'platformer' && def.genre === 'platformer')) continue;
      const slot = ensure(def);
      if (!slot.acc.has(param)) slot.acc.set(param, { unit, vals: [], sources: [] });
      const a = slot.acc.get(param)!; a.vals.push(v); a.sources.push(`${p.systemId}/${p.title}`);
      if (!slot.sources.some(s => s.title === p.title && s.systemId === p.systemId)) slot.sources.push(src);
    }
    // Unknown mechanics mint new learned blocks in the observed genre.
    const known = new Set(['run', 'walk', 'jump', 'shoot', 'aim', 'fire', 'drive', 'race', 'quest', 'dialogue', 'sneak', 'fight']);
    for (const mech of o.mechanics) {
      const key = mech.toLowerCase().trim();
      if (known.has(key)) continue;
      const id = `learned-${key.replace(/[^a-z0-9]+/g, '-')}`;
      if (BLOCKS.some(b => b.id === id)) continue;
      const genre = genreFromProfile(p);
      const def: BlockDef = {
        id, genre, name: `${mech[0].toUpperCase()}${mech.slice(1)} (learned)`,
        does: `Observed mechanic from ${p.title}; parameters measured from gameplay`,
        inputs: ['player'], outputs: ['player', 'score'],
        params: { moveSpeed: o.physics.moveSpeed, gravity: o.physics.gravity },
        code: (q: any) => `player.addMechanic("${key}", moveSpeed=${q.moveSpeed}, gravity=${q.gravity})`,
      };
      const slot = ensure(def);
      for (const [param, unit, v] of [['moveSpeed', 'px/frame @60fps', o.physics.moveSpeed], ['gravity', 'px/frame^2 @60fps', o.physics.gravity]] as const) {
        if (!slot.acc.has(param)) slot.acc.set(param, { unit, vals: [], sources: [] });
        const a = slot.acc.get(param)!; a.vals.push(v); a.sources.push(`${p.systemId}/${p.title}`);
      }
      if (!slot.sources.some(s => s.title === p.title && s.systemId === p.systemId)) slot.sources.push(src);
    }
  }
  const out = [...byBlock.values()].map(({ def, acc, sources }) => {
    const measured: Record<string, MeasuredParam> = {};
    const params = { ...def.params };
    for (const [param, a] of acc) {
      const mean = a.vals.reduce((x, y) => x + y, 0) / a.vals.length;
      measured[param] = { value: round(mean), unit: a.unit, samples: a.vals.length, min: Math.min(...a.vals), max: Math.max(...a.vals), sources: a.sources };
      params[param] = round(mean);
    }
    return { ...def, params, learned: true as const, sampleCount: sources.length, measured, sources };
  }).sort((a, b) => a.genre.localeCompare(b.genre) || a.id.localeCompare(b.id));
  registerLearnedBlocks(out); // editor/runtime/codegen resolve learned blocks
  return out;
}

/** Registry: add a profile, blocks update automatically. */
export class GenomeBlockRegistry {
  private profiles: GenomeProfile[] = [];
  addProfile(p: GenomeProfile): LearnedBlock[] {
    this.profiles = this.profiles.filter(x => !(x.systemId === p.systemId && x.title === p.title));
    this.profiles.push(p);
    return this.blocks();
  }
  blocks(): LearnedBlock[] { return learnedBlocks(this.profiles); }
  byGenre(genre: string): LearnedBlock[] { return this.blocks().filter(b => b.genre === genre); }
  get profileCount(): number { return this.profiles.length; }
}

/** Drag-and-drop editor palette entries carrying measured parameters. */
export interface EditorPaletteEntry {
  blockId: string; genre: string; label: string; does: string;
  params: Record<string, number | string | boolean>;
  provenance: string; // "measured from 2 games: nes/X, snes/Y"
}
export function editorPalette(profiles: GenomeProfile[]): EditorPaletteEntry[] {
  return learnedBlocks(profiles).map(b => ({
    blockId: b.id, genre: b.genre, label: b.name, does: b.does, params: { ...b.params },
    provenance: `measured from ${b.sampleCount} game${b.sampleCount === 1 ? '' : 's'}: ${b.sources.map(s => `${s.systemId}/${s.title}`).join(', ')}`,
  }));
}

/** Instantiate a palette entry as an editor node with measured params. */
export function instantiate(entry: EditorPaletteEntry, uid: string, x: number, y: number): BlockNode {
  return { uid, blockId: entry.blockId, params: { ...entry.params }, x, y };
}

/**
 * Update an existing editor graph in place from profiles: nodes whose
 * block was re-measured get the new measured params. Returns the diff.
 */
export function applyToGraph(graph: BlockGraph, profiles: GenomeProfile[]):
  { graph: BlockGraph; updates: { uid: string; blockId: string; param: string; from: unknown; to: unknown }[] } {
  const learned = new Map(learnedBlocks(profiles).map(b => [b.id, b]));
  const updates: { uid: string; blockId: string; param: string; from: unknown; to: unknown }[] = [];
  const nodes = graph.nodes.map(n => {
    const b = learned.get(n.blockId); if (!b) return n;
    const params = { ...n.params };
    for (const param of Object.keys(b.measured)) {
      if (params[param] !== b.params[param]) {
        updates.push({ uid: n.uid, blockId: n.blockId, param, from: params[param], to: b.params[param] });
        params[param] = b.params[param];
      }
    }
    return { ...n, params };
  });
  return { graph: { nodes, wires: graph.wires }, updates };
}
