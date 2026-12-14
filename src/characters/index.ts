// Procedural character generator. One seed and role produce a stable
// identity, body proportions, palette, outfit layers, and voice hook.
// The record is renderer data, not an asset file: the integrated demo
// builds the visible 3D body directly from these measurements.
import { Pcg32 } from '../math/determinism.js';
import type { Rgb } from '../ui/accessibility.js';

export type CharacterRole = 'scout' | 'gardener' | 'builder' | 'renderer' | 'director' | 'guide' | 'player';
export interface CharacterAppearance {
  format: 'ppe-character/1';
  id: string;
  name: string;
  role: CharacterRole;
  seed: number;
  height: number;
  shoulderWidth: number;
  torsoScale: number;
  limbLength: number;
  headScale: number;
  gait: { stride: number; cadence: number; armSwing: number };
  palette: { skin: Rgb; hair: Rgb; primary: Rgb; secondary: Rgb; accent: Rgb };
  outfit: Array<{ layer: 'base' | 'torso' | 'outer' | 'legs' | 'accent'; kind: string; color: Rgb }>;
  hairStyle: 'crop' | 'wave' | 'braid' | 'crest' | 'wrap';
  voice: { modelId: string; pitch: number; rate: number; assignment: 'default-owner' | 'role-variant' };
  traits: string[];
}

const FIRST = ['Ari', 'Mina', 'Jules', 'Noor', 'Cato', 'Sable', 'Iris', 'Remy', 'Tova', 'Ezra', 'Lena', 'Orin'];
const LAST = ['Vale', 'Marsh', 'Quill', 'Stone', 'Rook', 'Field', 'North', 'Glass', 'Harbor', 'Frost', 'Cinder', 'Bloom'];
const SKIN: Rgb[] = [
  { r: 241, g: 196, b: 160 }, { r: 224, g: 172, b: 132 }, { r: 198, g: 140, b: 102 },
  { r: 166, g: 112, b: 78 }, { r: 128, g: 82, b: 56 }, { r: 92, g: 58, b: 40 },
];
const HAIR: Rgb[] = [
  { r: 24, g: 20, b: 18 }, { r: 74, g: 48, b: 32 }, { r: 128, g: 82, b: 48 },
  { r: 196, g: 160, b: 96 }, { r: 210, g: 214, b: 220 }, { r: 92, g: 48, b: 120 },
];
const ROLE_COLORS: Record<CharacterRole, [Rgb, Rgb, Rgb]> = {
  scout: [{ r: 56, g: 189, b: 248 }, { r: 30, g: 64, b: 175 }, { r: 253, g: 224, b: 71 }],
  gardener: [{ r: 34, g: 197, b: 94 }, { r: 21, g: 101, b: 52 }, { r: 190, g: 242, b: 100 }],
  builder: [{ r: 245, g: 158, b: 11 }, { r: 124, g: 45, b: 18 }, { r: 254, g: 240, b: 138 }],
  renderer: [{ r: 168, g: 85, b: 247 }, { r: 76, g: 29, b: 149 }, { r: 103, g: 232, b: 249 }],
  director: [{ r: 239, g: 68, b: 68 }, { r: 127, g: 29, b: 29 }, { r: 253, g: 224, b: 71 }],
  guide: [{ r: 253, g: 224, b: 71 }, { r: 161, g: 98, b: 7 }, { r: 56, g: 189, b: 248 }],
  player: [{ r: 248, g: 250, b: 252 }, { r: 15, g: 23, b: 42 }, { r: 249, g: 115, b: 22 }],
};
const TRAITS = ['steady', 'curious', 'precise', 'bold', 'patient', 'wry', 'observant', 'inventive'];
const HAIR_STYLES: CharacterAppearance['hairStyle'][] = ['crop', 'wave', 'braid', 'crest', 'wrap'];
const OUTFITS: Record<CharacterRole, string[]> = {
  scout: ['field suit', 'signal vest', 'weather shell', 'trail leggings', 'route sash'],
  gardener: ['work suit', 'seed apron', 'rain coat', 'canvas leggings', 'leaf clasp'],
  builder: ['work suit', 'tool vest', 'safety shell', 'reinforced leggings', 'measure strap'],
  renderer: ['studio suit', 'light vest', 'prism coat', 'dark leggings', 'lens band'],
  director: ['stage suit', 'cue vest', 'formal coat', 'tailored leggings', 'signal pin'],
  guide: ['travel suit', 'map vest', 'lantern coat', 'road leggings', 'compass sash'],
  player: ['travel suit', 'utility vest', 'ice fire coat', 'road leggings', 'ember sash'],
};

function mixSeed(seed: number, role: CharacterRole, index: number): number {
  let h = (seed ^ Math.imul(index + 1, 0x9e3779b1)) >>> 0;
  for (const ch of role) h = Math.imul(h ^ ch.charCodeAt(0), 0x85ebca6b) >>> 0;
  return h >>> 0;
}

export function generateCharacter(seed: number, role: CharacterRole, index = 0): CharacterAppearance {
  const characterSeed = mixSeed(seed >>> 0, role, index);
  const rng = new Pcg32(characterSeed);
  const pick = <T,>(items: readonly T[]): T => items[Math.floor(rng.unit() * items.length) % items.length];
  const range = (min: number, max: number): number => min + rng.unit() * (max - min);
  const [primary, secondary, accent] = ROLE_COLORS[role];
  const skin = pick(SKIN);
  const hair = pick(HAIR);
  const outfitKinds = OUTFITS[role];
  const layers: CharacterAppearance['outfit'][number]['layer'][] = ['base', 'torso', 'outer', 'legs', 'accent'];
  const colors = [secondary, primary, secondary, { r: 30, g: 41, b: 59 }, accent];
  const traitA = pick(TRAITS);
  let traitB = pick(TRAITS);
  if (traitB === traitA) traitB = TRAITS[(TRAITS.indexOf(traitA) + 3) % TRAITS.length];
  return {
    format: 'ppe-character/1',
    id: `character-${role}-${index}`,
    name: role === 'player' ? 'Frozen In Flames' : `${pick(FIRST)} ${pick(LAST)}`,
    role,
    seed: characterSeed,
    height: range(0.92, 1.12),
    shoulderWidth: range(0.86, 1.22),
    torsoScale: range(0.88, 1.18),
    limbLength: range(0.9, 1.16),
    headScale: range(0.92, 1.1),
    gait: { stride: range(0.82, 1.2), cadence: range(0.88, 1.14), armSwing: range(0.7, 1.25) },
    palette: { skin, hair, primary, secondary, accent },
    outfit: layers.map((layer, i) => ({ layer, kind: outfitKinds[i], color: colors[i] })),
    hairStyle: pick(HAIR_STYLES),
    voice: {
      modelId: role === 'guide' || role === 'player' ? 'voice_aries' : `voice_${role}_${characterSeed.toString(36)}`,
      pitch: range(0.88, 1.12),
      rate: range(0.92, 1.08),
      assignment: role === 'guide' || role === 'player' ? 'default-owner' : 'role-variant',
    },
    traits: [traitA, traitB],
  };
}

export function generateCast(seed: number): CharacterAppearance[] {
  const roles: CharacterRole[] = ['scout', 'gardener', 'builder', 'renderer', 'director', 'guide'];
  return roles.map((role, i) => generateCharacter(seed, role, i));
}

export function validateCharacter(c: CharacterAppearance): { valid: boolean; problems: string[] } {
  const problems: string[] = [];
  if (c.format !== 'ppe-character/1') problems.push('format');
  if (!c.name || !c.id) problems.push('identity');
  for (const [key, value] of Object.entries({ height: c.height, shoulderWidth: c.shoulderWidth, torsoScale: c.torsoScale, limbLength: c.limbLength, headScale: c.headScale })) {
    if (!(value >= 0.8 && value <= 1.3)) problems.push(key);
  }
  if (c.outfit.length !== 5) problems.push('outfit layers');
  if (!c.voice.modelId || c.voice.pitch < 0.8 || c.voice.pitch > 1.2) problems.push('voice');
  return { valid: problems.length === 0, problems };
}
