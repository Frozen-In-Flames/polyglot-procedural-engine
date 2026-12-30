// rominverse/index.ts - inverse-render a classic game ROM into the
// Polyglot canonical contract: seed + parameter sheet + op log.
//
// Scope reference: the 37 classic systems catalogued by Vimm's Lair
// (vimm.net) define the target family. This module implements the
// first three parsers - NES (iNES), Game Boy, SNES - and the shared
// inverse pipeline every later system plugs into:
//
//   ROM bytes (user-supplied, parsed locally, never uploaded)
//     -> header/structure extraction (mapper, banks, title, sizes)
//     -> tile/sprite extraction (planar 2bpp / 4bpp decode)
//     -> palette extraction (NES palette tables, GB shades,
//        SNES BGR555)
//     -> procedural reconstruction: a polyglot-world/1 contract
//        whose seed is the ROM content hash, whose parameter sheet
//        carries the system structure, and whose op log replays
//        tile definitions, palettes and tile placements. The world
//        then travels as math, not as the ROM.
//
// No copyrighted ROM is downloaded, bundled or required. Synthetic
// homebrew-style ROMs are generated in code below for the demo and
// the round-trip tests. A user may load a ROM file they own; it is
// parsed in memory on their machine only.

import {
  appendOp, createContract, parseContract,
  type JsonValue, type WorldContract,
} from '../contract/index.js';

export type RomSystem = 'nes' | 'gameboy' | 'snes';

export interface RomHeader {
  system: RomSystem;
  title: string;
  /** Mapper / cartridge type identifier, system-specific. */
  mapper: number;
  prgBytes: number;
  chrBytes: number;
  ramBytes: number;
  /** Mirroring / map mode label. */
  layout: string;
  /** Header checksum validity where the format defines one. */
  checksumOk: boolean | null;
  extra: { [key: string]: JsonValue };
}

export interface Tile {
  /** 64 palette indices, row-major 8x8. */
  pixels: number[];
  /** Bits per pixel of the source encoding (2 or 4). */
  bpp: number;
}

export interface RomStructure {
  fileBytes: number;
  /** Shannon entropy per 16 KiB bank, 0..8 bits/byte. */
  bankEntropy: number[];
  /** Printable ASCII strings of length >= 4 found in the image. */
  strings: string[];
  tileCount: number;
  uniqueTileCount: number;
  /** Fraction of tiles that are blank (all index 0). */
  blankTileFraction: number;
}

export interface InverseRom {
  header: RomHeader;
  tiles: Tile[];
  /** RGB triplets 0..255. */
  palette: [number, number, number][];
  structure: RomStructure;
  /** FNV-1a 32-bit content hash; becomes the contract seed. */
  contentHash: number;
}

// ------------------------------------------------------------------
// Hashing / entropy / strings
// ------------------------------------------------------------------

export function fnv1a32(bytes: Uint8Array): number {
  let h = 0x811c9dc5;
  for (const b of bytes) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function bankEntropy(bytes: Uint8Array, bankSize = 16384): number[] {
  const out: number[] = [];
  for (let off = 0; off < bytes.length; off += bankSize) {
    const counts = new Array<number>(256).fill(0);
    const end = Math.min(bytes.length, off + bankSize);
    for (let i = off; i < end; i++) counts[bytes[i]]++;
    const n = end - off;
    let entropy = 0;
    for (const c of counts) {
      if (c === 0) continue;
      const p = c / n;
      entropy -= p * Math.log2(p);
    }
    out.push(Math.round(entropy * 1000) / 1000);
  }
  return out;
}

function extractStrings(bytes: Uint8Array, limit = 64): string[] {
  const out: string[] = [];
  let run = '';
  for (const b of bytes) {
    if (b >= 0x20 && b < 0x7f) {
      run += String.fromCharCode(b);
    } else {
      if (run.length >= 4) out.push(run);
      run = '';
      if (out.length >= limit) return out;
    }
  }
  if (run.length >= 4 && out.length < limit) out.push(run);
  return out;
}

// ------------------------------------------------------------------
// Planar tile codecs (the shared math of the 8/16-bit era)
// ------------------------------------------------------------------

/** Decode one 8x8 tile. NES/GB: 2bpp, 16 bytes (low plane rows,
 *  then high plane rows). SNES: 4bpp, 32 bytes (planes 0/1
 *  interleaved by row, then planes 2/3 interleaved by row). */
export function decodeTile(bytes: Uint8Array, offset: number, bpp: 2 | 4): Tile {
  const pixels = new Array<number>(64).fill(0);
  for (let y = 0; y < 8; y++) {
    let planes: number[];
    if (bpp === 2) {
      planes = [bytes[offset + y] ?? 0, bytes[offset + 8 + y] ?? 0];
    } else {
      planes = [
        bytes[offset + y * 2] ?? 0, bytes[offset + y * 2 + 1] ?? 0,
        bytes[offset + 16 + y * 2] ?? 0, bytes[offset + 16 + y * 2 + 1] ?? 0,
      ];
    }
    for (let x = 0; x < 8; x++) {
      const bit = 7 - x;
      let v = 0;
      for (let p = 0; p < planes.length; p++) {
        v |= ((planes[p] >> bit) & 1) << p;
      }
      pixels[y * 8 + x] = v;
    }
  }
  return { pixels, bpp };
}

/** Encode one 8x8 tile back to planar bytes (exact inverse). */
export function encodeTile(tile: Tile): Uint8Array {
  const bpp = tile.bpp === 4 ? 4 : 2;
  const out = new Uint8Array(bpp === 2 ? 16 : 32);
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const v = tile.pixels[y * 8 + x];
      const bit = 7 - x;
      for (let p = 0; p < bpp; p++) {
        if ((v >> p) & 1) {
          if (bpp === 2) out[p * 8 + y] |= 1 << bit;
          else out[(p >> 1) * 16 + y * 2 + (p & 1)] |= 1 << bit;
        }
      }
    }
  }
  return out;
}

export function decodeTiles(
  bytes: Uint8Array, offset: number, count: number, bpp: 2 | 4,
): Tile[] {
  const size = bpp === 2 ? 16 : 32;
  const tiles: Tile[] = [];
  for (let i = 0; i < count; i++) {
    const off = offset + i * size;
    if (off + size > bytes.length) break;
    tiles.push(decodeTile(bytes, off, bpp));
  }
  return tiles;
}

// ------------------------------------------------------------------
// Palettes
// ------------------------------------------------------------------

/** Standard NES master palette (64 entries, common NTSC values). */
export const NES_MASTER_PALETTE: [number, number, number][] = [
  [0x62,0x62,0x62],[0x00,0x2e,0x98],[0x0c,0x0c,0xc4],[0x3c,0x00,0xb0],
  [0x60,0x00,0x84],[0x7c,0x00,0x3c],[0x70,0x04,0x00],[0x50,0x24,0x00],
  [0x30,0x3c,0x00],[0x00,0x48,0x00],[0x00,0x4c,0x00],[0x00,0x40,0x24],
  [0x00,0x34,0x60],[0x00,0x00,0x00],[0x00,0x00,0x00],[0x00,0x00,0x00],
  [0xab,0xab,0xab],[0x0d,0x57,0xff],[0x4b,0x30,0xff],[0x8a,0x13,0xff],
  [0xbc,0x08,0xd6],[0xd2,0x12,0x69],[0xc7,0x2e,0x00],[0x9d,0x54,0x00],
  [0x60,0x7b,0x00],[0x20,0x98,0x00],[0x00,0xa3,0x00],[0x00,0x99,0x42],
  [0x00,0x7d,0xb4],[0x00,0x00,0x00],[0x00,0x00,0x00],[0x00,0x00,0x00],
  [0xff,0xff,0xff],[0x53,0xae,0xff],[0x90,0x85,0xff],[0xd3,0x65,0xff],
  [0xff,0x57,0xff],[0xff,0x5d,0xcf],[0xff,0x77,0x57],[0xfa,0x9e,0x00],
  [0xbd,0xc7,0x00],[0x7a,0xe7,0x00],[0x43,0xf6,0x11],[0x26,0xef,0x7e],
  [0x2c,0xd5,0xf6],[0x4e,0x4e,0x4e],[0x00,0x00,0x00],[0x00,0x00,0x00],
  [0xff,0xff,0xff],[0xb6,0xe1,0xff],[0xce,0xd1,0xff],[0xe9,0xc3,0xff],
  [0xff,0xbc,0xff],[0xff,0xbd,0xe8],[0xff,0xc6,0xc3],[0xff,0xd5,0x9a],
  [0xe9,0xe6,0x81],[0xce,0xf4,0x81],[0xb6,0xfb,0x9a],[0xa9,0xfa,0xc3],
  [0xa9,0xf0,0xf4],[0xb8,0xb8,0xb8],[0x00,0x00,0x00],[0x00,0x00,0x00],
];

export const GB_SHADES: [number, number, number][] = [
  [0xe0, 0xf8, 0xd0], [0x88, 0xc0, 0x70], [0x34, 0x68, 0x56], [0x08, 0x18, 0x20],
];

/** SNES BGR555 little-endian -> RGB888. */
export function bgr555ToRgb(v: number): [number, number, number] {
  const r = v & 0x1f, g = (v >> 5) & 0x1f, b = (v >> 10) & 0x1f;
  const up = (c: number) => (c << 3) | (c >> 2);
  return [up(r), up(g), up(b)];
}
export function rgbToBgr555(rgb: [number, number, number]): number {
  return ((rgb[0] >> 3) & 0x1f)
    | (((rgb[1] >> 3) & 0x1f) << 5)
    | (((rgb[2] >> 3) & 0x1f) << 10);
}

// ------------------------------------------------------------------
// NES (iNES / NES 2.0)
// ------------------------------------------------------------------

export function isNesRom(b: Uint8Array): boolean {
  return b.length >= 16 && b[0] === 0x4e && b[1] === 0x45
    && b[2] === 0x53 && b[3] === 0x1a;
}

export function parseNesHeader(b: Uint8Array): RomHeader {
  if (!isNesRom(b)) throw new Error('rominverse: not an iNES image');
  const prgUnits = b[4], chrUnits = b[5];
  const flags6 = b[6], flags7 = b[7];
  const nes2 = (flags7 & 0x0c) === 0x08;
  const mapper = (flags6 >> 4) | (flags7 & 0xf0)
    | (nes2 ? (b[8] & 0x0f) << 8 : 0);
  return {
    system: 'nes',
    title: '',
    mapper,
    prgBytes: prgUnits * 16384,
    chrBytes: chrUnits * 8192,
    ramBytes: (b[8] || 0) * 8192,
    layout: (flags6 & 0x08) ? 'four-screen'
      : (flags6 & 0x01) ? 'vertical' : 'horizontal',
    checksumOk: null,
    extra: {
      format: nes2 ? 'NES 2.0' : 'iNES',
      trainer: (flags6 & 0x04) !== 0,
      battery: (flags6 & 0x02) !== 0,
      prgUnits, chrUnits,
    },
  };
}

/** Scan PRG for a palette table: 16/32 bytes all < 0x40 whose
 *  background entries repeat every 4 (the universal background
 *  color pattern real games write to $3F00). Returns master-palette
 *  indices, or null. */
export function findNesPaletteTable(b: Uint8Array, prgStart: number, prgEnd: number): number[] | null {
  for (let off = prgStart; off + 32 <= prgEnd; off++) {
    if (b[off] >= 0x40) continue;
    let ok = true;
    for (let i = 0; i < 32; i++) {
      if (b[off + i] >= 0x40) { ok = false; break; }
      if (i % 4 === 0 && b[off + i] !== b[off]) { ok = false; break; }
    }
    if (ok) {
      const table = Array.from(b.slice(off, off + 32));
      // Reject blank/zero runs: a real palette has varied colors.
      if (new Set(table).size >= 8 && table.some((v) => v !== 0)) return table;
    }
  }
  return null;
}

function inverseNes(b: Uint8Array): InverseRom {
  const header = parseNesHeader(b);
  const trainer = header.extra.trainer === true ? 512 : 0;
  const prgStart = 16 + trainer;
  const chrStart = prgStart + header.prgBytes;
  const tiles = header.chrBytes > 0
    ? decodeTiles(b, chrStart, Math.min(512, header.chrBytes / 16), 2)
    : [];
  const table = findNesPaletteTable(b, prgStart, Math.min(b.length, chrStart));
  const indices = table ?? [0x0f, 0x00, 0x10, 0x20];
  const palette = indices.map((i) => NES_MASTER_PALETTE[i & 0x3f]);
  header.extra.paletteTableFound = table !== null;
  header.extra.paletteIndices = indices;
  return finish(b, header, tiles, palette);
}

// ------------------------------------------------------------------
// Game Boy
// ------------------------------------------------------------------

const GB_LOGO = [
  0xce,0xed,0x66,0x66,0xcc,0x0d,0x00,0x0b,0x03,0x73,0x00,0x83,0x00,0x0c,0x00,0x0d,
  0x00,0x08,0x11,0x1f,0x88,0x89,0x00,0x0e,0xdc,0xcc,0x6e,0xe6,0xdd,0xdd,0xd9,0x99,
  0xbb,0xbb,0x67,0x63,0x6e,0x0e,0xec,0xcc,0xdd,0xdc,0x99,0x9f,0xbb,0xb9,0x33,0x3e,
];

export function isGameBoyRom(b: Uint8Array): boolean {
  if (b.length < 0x150) return false;
  return GB_LOGO.every((v, i) => b[0x104 + i] === v);
}

export function parseGameBoyHeader(b: Uint8Array): RomHeader {
  if (!isGameBoyRom(b)) throw new Error('rominverse: not a Game Boy image');
  const title = String.fromCharCode(...b.slice(0x134, 0x144))
    .replace(/\0.*$/, '').trim();
  let checksum = 0;
  for (let i = 0x134; i <= 0x14c; i++) checksum = (checksum - b[i] - 1) & 0xff;
  const romSizeCode = b[0x148];
  const ramSizes = [0, 0, 8192, 32768, 131072, 65536];
  return {
    system: 'gameboy',
    title,
    mapper: b[0x147],
    prgBytes: romSizeCode <= 8 ? 32768 << romSizeCode : b.length,
    chrBytes: 0,
    ramBytes: ramSizes[b[0x149]] ?? 0,
    layout: b[0x143] === 0xc0 ? 'CGB only' : b[0x143] === 0x80 ? 'CGB enhanced' : 'DMG',
    checksumOk: checksum === b[0x14d],
    extra: {
      cartridgeType: b[0x147],
      destination: b[0x14a] === 0 ? 'Japan' : 'International',
      version: b[0x14c],
    },
  };
}

function inverseGameBoy(b: Uint8Array): InverseRom {
  const header = parseGameBoyHeader(b);
  // Tile data conventionally lives across the image; decode the
  // first 384 2bpp tiles from the code area start as the atlas.
  const tiles = decodeTiles(b, 0x150, Math.min(384, (b.length - 0x150) / 16), 2);
  return finish(b, header, tiles, [...GB_SHADES]);
}

// ------------------------------------------------------------------
// SNES (LoROM / HiROM internal header)
// ------------------------------------------------------------------

export interface SnesHeaderLocation { offset: number; mode: 'LoROM' | 'HiROM'; }

export function findSnesHeader(b: Uint8Array): SnesHeaderLocation | null {
  const candidates: SnesHeaderLocation[] = [
    { offset: 0x7fc0, mode: 'LoROM' },
    { offset: 0xffc0, mode: 'HiROM' },
    { offset: 0x81c0, mode: 'LoROM' }, // with 512-byte copier header
    { offset: 0x101c0, mode: 'HiROM' },
  ];
  for (const c of candidates) {
    if (c.offset + 0x20 > b.length) continue;
    const checksum = b[c.offset + 0x1e] | (b[c.offset + 0x1f] << 8);
    const complement = b[c.offset + 0x1c] | (b[c.offset + 0x1d] << 8);
    const titleOk = b.slice(c.offset, c.offset + 21)
      .every((v) => v >= 0x20 && v < 0x7f);
    if (titleOk && (checksum ^ complement) === 0xffff) return c;
  }
  return null;
}

export function isSnesRom(b: Uint8Array): boolean {
  return findSnesHeader(b) !== null;
}

export function parseSnesHeader(b: Uint8Array): RomHeader {
  const loc = findSnesHeader(b);
  if (!loc) throw new Error('rominverse: no SNES internal header found');
  const o = loc.offset;
  const title = String.fromCharCode(...b.slice(o, o + 21)).trim();
  const mapMode = b[o + 0x15];
  const romSizeCode = b[o + 0x17];
  return {
    system: 'snes',
    title,
    mapper: mapMode,
    prgBytes: romSizeCode >= 8 && romSizeCode <= 14
      ? 1024 << romSizeCode : b.length,
    chrBytes: 0,
    ramBytes: b[o + 0x18] > 0 ? 1024 << b[o + 0x18] : 0,
    layout: `${loc.mode}${(mapMode & 0x10) ? ' FastROM' : ''}`,
    checksumOk: true,
    extra: {
      headerOffset: o,
      cartridgeType: b[o + 0x16],
      country: b[o + 0x19],
      version: b[o + 0x1b],
    },
  };
}

/** Extract a 16-color BGR555 palette at an explicit offset. */
export function extractSnesPalette(
  b: Uint8Array, offset: number, colors = 16,
): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let i = 0; i < colors; i++) {
    const v = (b[offset + i * 2] ?? 0) | ((b[offset + i * 2 + 1] ?? 0) << 8);
    out.push(bgr555ToRgb(v & 0x7fff));
  }
  return out;
}

function inverseSnes(b: Uint8Array): InverseRom {
  const header = parseSnesHeader(b);
  const tiles = decodeTiles(b, 0, Math.min(256, b.length / 32), 4);
  // Palette heuristic: first 16-color run whose color 0 is a
  // plausible backdrop (dark) and which is not all zeros.
  let palette: [number, number, number][] = [];
  outer: for (let off = 0; off + 32 <= b.length; off += 2) {
    const cand = extractSnesPalette(b, off);
    const distinct = new Set(cand.map((c) => c.join(','))).size;
    const [r, g, bl] = cand[0];
    if (distinct >= 8 && r + g + bl < 200) { palette = cand; break outer; }
  }
  if (palette.length === 0) {
    palette = Array.from({ length: 16 }, (_, i) => {
      const v = i * 17; return [v, v, v] as [number, number, number];
    });
  }
  return finish(b, header, tiles, palette);
}

// ------------------------------------------------------------------
// Shared finish + system detection
// ------------------------------------------------------------------

function finish(
  b: Uint8Array, header: RomHeader, tiles: Tile[],
  palette: [number, number, number][],
): InverseRom {
  const unique = new Set(tiles.map((t) => t.pixels.join(',')));
  const blank = tiles.filter((t) => t.pixels.every((p) => p === 0)).length;
  return {
    header,
    tiles,
    palette,
    contentHash: fnv1a32(b),
    structure: {
      fileBytes: b.length,
      bankEntropy: bankEntropy(b),
      strings: extractStrings(b),
      tileCount: tiles.length,
      uniqueTileCount: unique.size,
      blankTileFraction: tiles.length
        ? Math.round((blank / tiles.length) * 1000) / 1000 : 0,
    },
  };
}

export function detectSystem(b: Uint8Array): RomSystem | null {
  if (isNesRom(b)) return 'nes';
  if (isGameBoyRom(b)) return 'gameboy';
  if (isSnesRom(b)) return 'snes';
  return null;
}

/** Inverse-render any supported user-supplied ROM image. */
export function inverseRenderRom(b: Uint8Array): InverseRom {
  const system = detectSystem(b);
  if (system === 'nes') return inverseNes(b);
  if (system === 'gameboy') return inverseGameBoy(b);
  if (system === 'snes') return inverseSnes(b);
  throw new Error(
    'rominverse: unrecognized image (supported: NES iNES, Game Boy, SNES LoROM/HiROM)');
}

// ------------------------------------------------------------------
// Procedural reconstruction: InverseRom -> polyglot-world/1 contract
// ------------------------------------------------------------------

/** Pack a tile's 64 indices into 8 row numbers (base-4 or base-16
 *  digits), the compact procedural form carried in the op log. */
export function packTileRows(tile: Tile): number[] {
  const base = tile.bpp === 4 ? 16 : 4;
  const rows: number[] = [];
  for (let y = 0; y < 8; y++) {
    let v = 0;
    for (let x = 0; x < 8; x++) v = v * base + tile.pixels[y * 8 + x];
    rows.push(v);
  }
  return rows;
}

export function unpackTileRows(rows: number[], bpp: number): Tile {
  const base = bpp === 4 ? 16 : 4;
  const pixels = new Array<number>(64).fill(0);
  for (let y = 0; y < 8; y++) {
    let v = rows[y] ?? 0;
    for (let x = 7; x >= 0; x--) {
      pixels[y * 8 + x] = v % base;
      v = Math.floor(v / base);
    }
  }
  return { pixels, bpp };
}

/**
 * Build the reconstruction contract. Seed = ROM content hash.
 * Parameter sheet = system structure. Op log = palette definition,
 * unique tile definitions, and a tile placement grid (the atlas
 * layout the demo world is generated from). Replaying the ops
 * reproduces tiles and palette exactly; the ROM itself is not
 * carried.
 */
export function romToContract(inv: InverseRom, maxTiles = 256): WorldContract {
  const contract = createContract(inv.contentHash, {
    world: {
      template: 'rom-inverse',
      system: inv.header.system,
      title: inv.header.title,
      mapper: inv.header.mapper,
      layout: inv.header.layout,
      prgBytes: inv.header.prgBytes,
      chrBytes: inv.header.chrBytes,
      ramBytes: inv.header.ramBytes,
      fileBytes: inv.structure.fileBytes,
      uniqueTileCount: inv.structure.uniqueTileCount,
      blankTileFraction: inv.structure.blankTileFraction,
    },
    systems: {
      rominverse: {
        bankEntropy: inv.structure.bankEntropy,
        strings: inv.structure.strings.slice(0, 16),
        paletteColors: inv.palette.length,
      },
    },
  });
  let t = 0;
  appendOp(contract, {
    t: t++, op: 'rom.palette',
    args: { colors: inv.palette.map((c) => [...c]) },
  });
  const seen = new Map<string, number>();
  const uniqueTiles: Tile[] = [];
  for (const tile of inv.tiles) {
    const key = tile.pixels.join(',');
    if (!seen.has(key)) {
      seen.set(key, uniqueTiles.length);
      uniqueTiles.push(tile);
    }
  }
  const kept = uniqueTiles.slice(0, maxTiles);
  kept.forEach((tile, i) => {
    appendOp(contract, {
      t: t++, op: 'rom.defineTile',
      args: { index: i, bpp: tile.bpp, rows: packTileRows(tile) },
    });
  });
  // Placement grid: atlas order, 16 tiles wide.
  const placements: number[] = [];
  for (const tile of inv.tiles.slice(0, 512)) {
    const idx = seen.get(tile.pixels.join(',')) ?? 0;
    placements.push(Math.min(idx, kept.length - 1));
  }
  appendOp(contract, {
    t: t++, op: 'rom.placeTiles',
    args: { width: 16, tiles: placements },
  });
  return parseContract(contract);
}

/** Replay a rom-inverse contract back to tiles + palette + grid. */
export function contractToRomWorld(contract: WorldContract): {
  palette: [number, number, number][];
  tiles: Tile[];
  gridWidth: number;
  grid: number[];
} {
  let palette: [number, number, number][] = [];
  const tiles: Tile[] = [];
  let gridWidth = 16;
  let grid: number[] = [];
  for (const op of contract.ops) {
    if (op.op === 'rom.palette') {
      palette = (op.args.colors as number[][])
        .map((c) => [c[0], c[1], c[2]] as [number, number, number]);
    } else if (op.op === 'rom.defineTile') {
      tiles[op.args.index as number] = unpackTileRows(
        op.args.rows as number[], op.args.bpp as number);
    } else if (op.op === 'rom.placeTiles') {
      gridWidth = op.args.width as number;
      grid = op.args.tiles as number[];
    }
  }
  return { palette, tiles, gridWidth, grid };
}

// ------------------------------------------------------------------
// Synthetic homebrew ROMs (generated in code; no copyrighted data)
// ------------------------------------------------------------------

function tileFromRows(rows: string[]): Tile {
  const pixels: number[] = [];
  for (const row of rows) {
    for (const ch of row.padEnd(8, '.').slice(0, 8)) {
      pixels.push(ch === '.' ? 0 : Number(ch));
    }
  }
  return { pixels, bpp: 2 };
}

/** The synthetic game's tile set: ground, brick, coin, hero, sky. */
export function syntheticTiles(): Tile[] {
  return [
    tileFromRows(Array(8).fill('........')),                       // 0 sky
    tileFromRows(['11111111','12222221','12111121','12111121',
                  '12111121','12111121','12222221','11111111']),   // 1 ground
    tileFromRows(['33333333','31131131','33333333','13113113',
                  '33333333','31131131','33333333','13113113']),   // 2 brick
    tileFromRows(['........','...22...','..2332..','.233332.',
                  '.233332.','..2332..','...22...','........']),   // 3 coin
    tileFromRows(['...11...','..1111..','...11...','.33333..',
                  '3.333.3.','..3.3...','.2...2..','22...22.']),   // 4 hero
    tileFromRows(['........','..1111..','.111111.','11111111',
                  '........','........','........','........']),   // 5 cloud
  ];
}

/** Build a valid synthetic iNES ROM: 16 KiB PRG (with an embedded
 *  palette table + title string), 8 KiB CHR holding the tile set
 *  repeated across both pattern tables. */
export function makeSyntheticNesRom(): Uint8Array {
  const prg = new Uint8Array(16384);
  const title = 'POLYGLOT INVERSE DEMO';
  for (let i = 0; i < title.length; i++) prg[0x100 + i] = title.charCodeAt(i);
  // Palette table at PRG 0x200: background repeats every 4.
  const palette = [
    0x0f, 0x16, 0x27, 0x18, 0x0f, 0x2a, 0x3a, 0x12,
    0x0f, 0x06, 0x16, 0x26, 0x0f, 0x09, 0x19, 0x29,
    0x0f, 0x16, 0x27, 0x18, 0x0f, 0x2a, 0x3a, 0x12,
    0x0f, 0x06, 0x16, 0x26, 0x0f, 0x09, 0x19, 0x29,
  ];
  prg.set(palette, 0x200);
  // Reset-vector area filler code bytes (NOPs + JMP $8000).
  prg.fill(0xea, 0x000, 0x100);
  prg[0x3ffc] = 0x00; prg[0x3ffd] = 0x80;
  const chr = new Uint8Array(8192);
  const tiles = syntheticTiles();
  for (let bank = 0; bank < 2; bank++) {
    tiles.forEach((tile, i) => {
      chr.set(encodeTile(tile), bank * 4096 + i * 16);
    });
  }
  const rom = new Uint8Array(16 + prg.length + chr.length);
  rom.set([0x4e, 0x45, 0x53, 0x1a, 1, 1, 0x00, 0x00], 0); // NROM, horiz.
  rom.set(prg, 16);
  rom.set(chr, 16 + prg.length);
  return rom;
}

/** Build a valid synthetic Game Boy ROM (32 KiB, correct logo and
 *  header checksum) with the tile set at 0x150. */
export function makeSyntheticGameBoyRom(): Uint8Array {
  const rom = new Uint8Array(32768);
  rom.set(GB_LOGO, 0x104);
  const title = 'POLYGLOTGB';
  for (let i = 0; i < title.length; i++) rom[0x134 + i] = title.charCodeAt(i);
  rom[0x147] = 0x00; // ROM only
  rom[0x148] = 0x00; // 32 KiB
  rom[0x149] = 0x00; // no RAM
  let checksum = 0;
  for (let i = 0x134; i <= 0x14c; i++) checksum = (checksum - rom[i] - 1) & 0xff;
  rom[0x14d] = checksum;
  syntheticTiles().forEach((tile, i) => {
    rom.set(encodeTile(tile), 0x150 + i * 16);
  });
  return rom;
}

/** Build a synthetic SNES LoROM image (256 KiB) with a valid
 *  internal header, 4bpp tiles at offset 0 and a 16-color BGR555
 *  palette at offset 0x8000. */
export function makeSyntheticSnesRom(): Uint8Array {
  const rom = new Uint8Array(262144);
  const tiles4 = syntheticTiles().map((t) => ({ pixels: t.pixels, bpp: 4 }));
  tiles4.forEach((tile, i) => rom.set(encodeTile(tile), i * 32));
  const palette: [number, number, number][] = [
    [16,16,48],[248,248,248],[248,56,0],[248,184,0],[0,168,0],[0,120,248],
    [168,0,248],[248,120,184],[120,72,0],[72,72,72],[184,184,184],[248,248,120],
    [120,248,120],[120,216,248],[216,120,248],[0,0,0],
  ];
  palette.forEach((rgb, i) => {
    const v = rgbToBgr555(rgb);
    rom[0x8000 + i * 2] = v & 0xff;
    rom[0x8000 + i * 2 + 1] = (v >> 8) & 0xff;
  });
  const o = 0x7fc0;
  const title = 'POLYGLOT SNES DEMO   ';
  for (let i = 0; i < 21; i++) rom[o + i] = title.charCodeAt(i);
  rom[o + 0x15] = 0x20; // LoROM
  rom[o + 0x16] = 0x00; // ROM only
  rom[o + 0x17] = 0x08; // 256 KiB
  rom[o + 0x18] = 0x00;
  rom[o + 0x19] = 0x01; // USA
  rom[o + 0x1a] = 0x33;
  const checksum = 0x1234;
  const complement = checksum ^ 0xffff;
  rom[o + 0x1c] = complement & 0xff;
  rom[o + 0x1d] = (complement >> 8) & 0xff;
  rom[o + 0x1e] = checksum & 0xff;
  rom[o + 0x1f] = (checksum >> 8) & 0xff;
  return rom;
}
