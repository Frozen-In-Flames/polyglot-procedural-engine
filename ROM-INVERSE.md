# ROM Inverse Render

Inverse-render classic game ROMs into Polyglot Procedural worlds:
the ROM goes in once, locally, and what travels afterward is the
canonical contract — **seed + parameter sheet + op log** — never
the ROM.

## Scope: per-system game libraries

The scope reference is the classic-system catalogue structure of
Vimm's Lair (vimm.net): 37 systems, each with its own game library.
Inverse-rendering is scoped the same way (`src/rominverse/catalog.ts`):

- `SYSTEM_CATALOG` — all 37 systems (Atari, Nintendo, Sega, NEC,
  Sony, Microsoft, SNK, 3DO) with maker, era, graphics encoding
  family, and parser status.
- `GameLibrary` — catalog model `system -> games[]`. A game enters
  only as a user-supplied local file or a synthetic homebrew image;
  only its extracted profile is kept.
- `GameProfile` — per-game inverse-render profile: system, title,
  seed (content hash), mapper, layout, sizes, tile/palette counts,
  and a compatibility row.
- `compatibilityMatrix()` — one row per system: parser status plus
  header/tiles/palette/contract/playable coverage across the games
  filed under it.

No copyrighted ROM is downloaded, bundled, or required. Vimm is a
scope reference for the system/game-library structure only.

## Implemented parsers

| System | Header | Tiles | Palette |
|---|---|---|---|
| NES (iNES / NES 2.0) | mapper, PRG/CHR units, mirroring, trainer/battery | 2bpp planar CHR | palette-table scan in PRG → master palette |
| Game Boy | logo, title, cartridge type, sizes, header checksum | 2bpp planar | 4 DMG shades |
| SNES (LoROM/HiROM) | internal header, map mode, sizes, checksum pair | 4bpp planar | BGR555 extraction |

Shared pipeline (`src/rominverse/index.ts`): system detection,
header/structure extraction (bank entropy, strings, tile census),
planar tile decode/encode (exact inverses), palette extraction,
then `romToContract()`:

- **seed** = FNV-1a content hash of the image;
- **parameter sheet** = system structure (mapper, layout, sizes,
  entropy, strings);
- **op log** = `rom.palette`, `rom.defineTile` (unique tiles,
  rows packed base-4/base-16), `rom.placeTiles` (atlas grid).

`contractToRomWorld()` replays the contract back to tiles, palette
and grid exactly. The remaining 34 systems are catalogued as
`planned` with their graphics family named; each new parser plugs
into the same pipeline and flips its matrix row to `implemented`.

## Demo (private/local only)

The ROM inverse, genome, and genome-editor pages are private and
local only (`hidden_files/private/pages/`, gitignored); they are
not published to GitHub Pages. The rom-inverse page is playable
first: a tile platformer generated from the
reconstruction contract of a synthetic homebrew ROM generated in
code (NES / Game Boy / SNES selectable), or from a ROM file you
load locally (parsed in-page, never uploaded). Extraction report,
37-system compatibility matrix and contract JSON download are
behind the closed Menu.

## Verification

`test/rominverse.test.ts` (in `npm test`): tile codec round-trips
2bpp/4bpp exactly; synthetic NES/Game Boy/SNES ROMs parse with
valid headers/checksums; extracted tiles equal the baked-in tile
set; palettes extract exactly; contract save/load/replay
reproduces tiles, palette and grid; catalog has 37 systems with
3 implemented; negative controls reject garbage and a mutated
tile byte moves the seed.

## Game genome checklist (gameplay-video observation)

`src/rominverse/genome.ts`: 37 systems with public per-system game
counts. The title checklist itself is private and local only
(`hidden_files/private/`, gitignored); public pages and this repo
show systems, counts, and progress only, no trademarked game
titles. Gameplay observation schema
(video source/full playthrough, mechanics, levels, sprites, palette,
physics, music, rules), validation with negative controls, and
inverse-render profile generation (`polyglot-game-genome/1`: seed +
parameter sheet + op log) from complete observations only. Checklist
progress per system and overall. Private local demo page only (systems, counts, progress). No ROM downloads; observations come from
watching full gameplay video.

## Learned blocks: profiles teach genre + editor blocks

`src/rominverse/learned-blocks.ts`: observed profiles fold into the
genre blocks and the drag-and-drop editor palette automatically.
Genre is inferred from observed mechanics/rules, never the title.
Block parameters become measured means across observed games, each
carrying sample count, min/max, unit, and exact source titles
(e.g. player-jump gravity measured across observed
NES and SNES platformers). Unknown mechanics mint new learned blocks.
`GenomeBlockRegistry.addProfile` re-derives blocks on every new
observation; `editorPalette`/`instantiate` carry measured params
into editor nodes; `applyToGraph` re-measures existing editor
graphs and returns the diff. Learned blocks register with the block
runtime, so validation, code generation, and execution resolve them
like built-ins. Private local demo page only — playable platformer
first, running on learned physics; drag learned blocks into the
editor; observing another game updates blocks, nodes, and the live
game. Provenance behind the closed Menu.


## Patent-method layer

Beside full gameplay video, each private checklist entry carries a
patent search record: queries, sources, searched date, and patent
methods found (patent number, assignee, filing/publication/expiry
dates, method claims, and mapping from each claim method to the
observed mechanic it explains). Profiles carry `genome.patentMethod`
ops and a mechanic-to-patent map, so genre blocks learn the method
behind a mechanic and whether the patent is expired. Patent records
live on the private checklist with the titles; public surfaces show
systems, counts, and progress only, with no trademarked game titles.
