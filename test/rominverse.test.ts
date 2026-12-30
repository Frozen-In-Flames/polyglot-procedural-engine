// test/rominverse.test.ts - ROM inverse-render round trips.
//
// Claims graded here, all on synthetic homebrew ROMs generated in
// code (no copyrighted ROM anywhere in the suite):
//   - NES iNES / Game Boy / SNES headers parse and validate;
//   - planar 2bpp/4bpp tile decode is the exact inverse of encode;
//   - extracted tiles equal the tiles baked into the synthetic ROMs;
//   - palettes extract exactly (NES table, GB shades, SNES BGR555);
//   - InverseRom -> polyglot-world/1 contract -> replay reproduces
//     tiles, palette and placement grid exactly;
//   - negative controls: garbage input is rejected, one mutated
//     tile byte moves the content hash / seed.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  contractToRomWorld, decodeTile, detectSystem, encodeTile,
  extractSnesPalette, inverseRenderRom, makeSyntheticGameBoyRom,
  makeSyntheticNesRom, makeSyntheticSnesRom, packTileRows,
  parseGameBoyHeader, parseNesHeader, parseSnesHeader,
  rgbToBgr555, bgr555ToRgb, romToContract, syntheticTiles,
  unpackTileRows, GB_SHADES, NES_MASTER_PALETTE,
} from '../src/rominverse/index.js';
import { parseContractJson, serializeContract } from '../src/contract/index.js';

test('rominverse: tile codec round-trips 2bpp and 4bpp exactly', () => {
  for (const tile of syntheticTiles()) {
    for (const bpp of [2, 4] as const) {
      const t = { pixels: tile.pixels, bpp };
      const back = decodeTile(encodeTile(t), 0, bpp);
      assert.deepEqual(back.pixels, tile.pixels);
      assert.deepEqual(
        unpackTileRows(packTileRows(t), bpp).pixels, tile.pixels);
    }
  }
  // 4bpp carries indices 0..15.
  const wide = { pixels: Array.from({ length: 64 }, (_, i) => i % 16), bpp: 4 };
  assert.deepEqual(decodeTile(encodeTile(wide), 0, 4).pixels, wide.pixels);
});

test('rominverse: synthetic NES ROM header, tiles, palette extract', () => {
  const rom = makeSyntheticNesRom();
  assert.equal(detectSystem(rom), 'nes');
  const header = parseNesHeader(rom);
  assert.equal(header.mapper, 0);
  assert.equal(header.prgBytes, 16384);
  assert.equal(header.chrBytes, 8192);
  assert.equal(header.layout, 'horizontal');

  const inv = inverseRenderRom(rom);
  const expected = syntheticTiles();
  expected.forEach((tile, i) => {
    assert.deepEqual(inv.tiles[i].pixels, tile.pixels, `tile ${i}`);
  });
  assert.equal(inv.header.extra.paletteTableFound, true);
  assert.deepEqual(
    (inv.header.extra.paletteIndices as number[]).slice(0, 4),
    [0x0f, 0x16, 0x27, 0x18]);
  assert.deepEqual(inv.palette[1], NES_MASTER_PALETTE[0x16]);
  assert.ok(inv.structure.strings.some((s) => s.includes('POLYGLOT')));
  assert.equal(inv.structure.bankEntropy.length, 2);
});

test('rominverse: synthetic Game Boy ROM header checksum + tiles', () => {
  const rom = makeSyntheticGameBoyRom();
  assert.equal(detectSystem(rom), 'gameboy');
  const header = parseGameBoyHeader(rom);
  assert.equal(header.title, 'POLYGLOTGB');
  assert.equal(header.checksumOk, true);
  assert.equal(header.prgBytes, 32768);

  const inv = inverseRenderRom(rom);
  syntheticTiles().forEach((tile, i) => {
    assert.deepEqual(inv.tiles[i].pixels, tile.pixels, `tile ${i}`);
  });
  assert.deepEqual(inv.palette, GB_SHADES);
});

test('rominverse: synthetic SNES LoROM header, 4bpp tiles, palette', () => {
  const rom = makeSyntheticSnesRom();
  assert.equal(detectSystem(rom), 'snes');
  const header = parseSnesHeader(rom);
  assert.equal(header.title, 'POLYGLOT SNES DEMO');
  assert.equal(header.layout, 'LoROM');
  assert.equal(header.prgBytes, 262144);
  assert.equal(header.checksumOk, true);

  const inv = inverseRenderRom(rom);
  syntheticTiles().forEach((tile, i) => {
    assert.deepEqual(inv.tiles[i].pixels, tile.pixels, `tile ${i}`);
    assert.equal(inv.tiles[i].bpp, 4);
  });
  const palette = extractSnesPalette(rom, 0x8000);
  assert.deepEqual(palette[2], bgr555ToRgb(rgbToBgr555([248, 56, 0])));
  assert.equal(palette.length, 16);
});

test('rominverse: contract reconstruction replays tiles/palette/grid', () => {
  for (const rom of [
    makeSyntheticNesRom(), makeSyntheticGameBoyRom(), makeSyntheticSnesRom(),
  ]) {
    const inv = inverseRenderRom(rom);
    const contract = romToContract(inv);
    assert.equal(contract.seed, inv.contentHash);
    assert.equal(contract.sheet.world.template, 'rom-inverse');
    assert.equal(contract.sheet.world.system, inv.header.system);
    // Canonical save/load is exact.
    const text = serializeContract(contract);
    assert.equal(serializeContract(parseContractJson(text)), text);

    const world = contractToRomWorld(contract);
    assert.deepEqual(world.palette, inv.palette);
    // Every unique extracted tile is defined exactly once.
    const unique = new Set(inv.tiles.map((t) => t.pixels.join(',')));
    assert.equal(world.tiles.length, Math.min(unique.size, 256));
    for (const tile of world.tiles) {
      assert.ok(unique.has(tile.pixels.join(',')));
    }
    // Placement grid references defined tiles only.
    assert.ok(world.grid.length > 0);
    assert.ok(world.grid.every((i) => i >= 0 && i < world.tiles.length));
    // First placements are the synthetic tile set in order.
    assert.deepEqual(world.grid.slice(0, 6), [0, 1, 2, 3, 4, 5]);
  }
});

test('rominverse: negative controls reject garbage, mutation moves seed', () => {
  assert.equal(detectSystem(new Uint8Array(1024)), null);
  assert.throws(() => inverseRenderRom(new Uint8Array(1024)),
    /unrecognized image/);
  assert.throws(() => parseNesHeader(new Uint8Array(64)), /not an iNES/);

  const rom = makeSyntheticNesRom();
  const mutated = new Uint8Array(rom);
  mutated[16 + 16384 + 16] ^= 0xff; // flip a CHR tile byte
  const a = inverseRenderRom(rom);
  const b = inverseRenderRom(mutated);
  assert.notEqual(a.contentHash, b.contentHash);
  assert.notDeepEqual(a.tiles[1].pixels, b.tiles[1].pixels);
});

import {
  GameLibrary, SYSTEM_CATALOG,
} from '../src/rominverse/catalog.js';

test('rominverse: per-system catalog, game library, compatibility matrix', () => {
  assert.equal(SYSTEM_CATALOG.length, 37);
  const implemented = SYSTEM_CATALOG.filter((s) => s.parser === 'implemented');
  assert.deepEqual(implemented.map((s) => s.id).sort(),
    ['gameboy', 'nes', 'snes']);

  const library = new GameLibrary();
  const nes = library.addRom(makeSyntheticNesRom());
  assert.equal(nes.systemId, 'nes');
  assert.equal(nes.compatibility.playable, true);
  assert.equal(nes.compatibility.contract, true);
  library.addRom(makeSyntheticGameBoyRom());
  library.addRom(makeSyntheticSnesRom());
  assert.equal(library.totalGames(), 3);
  assert.equal(library.gamesFor('snes')[0].title, 'POLYGLOT SNES DEMO');
  assert.equal(library.gamesFor('genesis').length, 0);

  const matrix = library.compatibilityMatrix();
  assert.equal(matrix.length, 37);
  const nesRow = matrix.find((r) => r.systemId === 'nes')!;
  assert.deepEqual(
    [nesRow.parser, nesRow.games, nesRow.tiles, nesRow.playable],
    ['implemented', 1, 1, 1]);
  const genesisRow = matrix.find((r) => r.systemId === 'genesis')!;
  assert.equal(genesisRow.parser, 'planned');
  assert.equal(genesisRow.games, 0);
});
