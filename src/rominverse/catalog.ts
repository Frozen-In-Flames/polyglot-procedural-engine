// rominverse/catalog.ts - per-system game library structure.
//
// Scope reference: Vimm's Lair (vimm.net) catalogues games per
// classic system. Inverse-rendering therefore scopes the same way:
// a catalog of systems, each holding a library of games, each game
// carrying an inverse-render profile and a compatibility row. No
// copyrighted ROM is downloaded or bundled; games enter the library
// only as user-supplied local files or synthetic homebrew images,
// and only their extracted profile (math) is kept.

import {
  inverseRenderRom, romToContract,
  type InverseRom, type RomSystem,
} from './index.js';

export type ParserStatus = 'implemented' | 'planned';

export interface SystemProfile {
  id: string;
  name: string;
  maker: string;
  era: string;
  /** Tile/sprite encoding family the inverse renderer targets. */
  graphics: string;
  parser: ParserStatus;
  /** Implemented parser id, when parser === 'implemented'. */
  romSystem?: RomSystem;
}

/** The classic-system scope (37 systems), Vimm-style catalogue. */
export const SYSTEM_CATALOG: SystemProfile[] = [
  { id: 'atari-2600', name: 'Atari 2600', maker: 'Atari', era: '1977', graphics: 'TIA playfield/sprites', parser: 'planned' },
  { id: 'atari-5200', name: 'Atari 5200', maker: 'Atari', era: '1982', graphics: 'ANTIC/GTIA charsets', parser: 'planned' },
  { id: 'atari-7800', name: 'Atari 7800', maker: 'Atari', era: '1986', graphics: 'MARIA display lists', parser: 'planned' },
  { id: 'atari-jaguar', name: 'Atari Jaguar', maker: 'Atari', era: '1993', graphics: 'object processor sprites', parser: 'planned' },
  { id: 'atari-jaguar-cd', name: 'Atari Jaguar CD', maker: 'Atari', era: '1995', graphics: 'object processor sprites', parser: 'planned' },
  { id: 'atari-lynx', name: 'Atari Lynx', maker: 'Atari', era: '1989', graphics: 'Suzy sprites', parser: 'planned' },
  { id: 'nes', name: 'Nintendo Entertainment System', maker: 'Nintendo', era: '1983', graphics: '2bpp planar CHR tiles', parser: 'implemented', romSystem: 'nes' },
  { id: 'snes', name: 'Super Nintendo', maker: 'Nintendo', era: '1990', graphics: '2/4/8bpp planar tiles, BGR555', parser: 'implemented', romSystem: 'snes' },
  { id: 'n64', name: 'Nintendo 64', maker: 'Nintendo', era: '1996', graphics: 'RCP textures/display lists', parser: 'planned' },
  { id: 'gamecube', name: 'GameCube', maker: 'Nintendo', era: '2001', graphics: 'GX textures/models', parser: 'planned' },
  { id: 'wii', name: 'Wii', maker: 'Nintendo', era: '2006', graphics: 'GX textures/models', parser: 'planned' },
  { id: 'wiiware', name: 'WiiWare', maker: 'Nintendo', era: '2008', graphics: 'GX textures/models', parser: 'planned' },
  { id: 'gameboy', name: 'Game Boy', maker: 'Nintendo', era: '1989', graphics: '2bpp planar tiles, 4 shades', parser: 'implemented', romSystem: 'gameboy' },
  { id: 'gameboy-color', name: 'Game Boy Color', maker: 'Nintendo', era: '1998', graphics: '2bpp tiles, BGR555 palettes', parser: 'planned' },
  { id: 'gameboy-advance', name: 'Game Boy Advance', maker: 'Nintendo', era: '2001', graphics: '4/8bpp tiles, BGR555', parser: 'planned' },
  { id: 'virtual-boy', name: 'Virtual Boy', maker: 'Nintendo', era: '1995', graphics: '2bpp tiles, red shades', parser: 'planned' },
  { id: 'nintendo-ds', name: 'Nintendo DS', maker: 'Nintendo', era: '2004', graphics: 'tiles + 3D textures', parser: 'planned' },
  { id: 'nintendo-dsi', name: 'Nintendo DSi', maker: 'Nintendo', era: '2008', graphics: 'tiles + 3D textures', parser: 'planned' },
  { id: 'nintendo-3ds', name: 'Nintendo 3DS', maker: 'Nintendo', era: '2011', graphics: 'PICA textures/models', parser: 'planned' },
  { id: 'sg-1000', name: 'SG-1000', maker: 'Sega', era: '1983', graphics: 'TMS9918 patterns', parser: 'planned' },
  { id: 'master-system', name: 'Master System', maker: 'Sega', era: '1985', graphics: '4bpp planar tiles', parser: 'planned' },
  { id: 'genesis', name: 'Genesis / Mega Drive', maker: 'Sega', era: '1988', graphics: '4bpp tiles, CRAM palettes', parser: 'planned' },
  { id: 'sega-cd', name: 'Sega CD', maker: 'Sega', era: '1991', graphics: '4bpp tiles + ASIC scaling', parser: 'planned' },
  { id: 'sega-32x', name: 'Sega 32X', maker: 'Sega', era: '1994', graphics: 'framebuffer sprites', parser: 'planned' },
  { id: 'saturn', name: 'Saturn', maker: 'Sega', era: '1994', graphics: 'VDP1 sprites / VDP2 planes', parser: 'planned' },
  { id: 'dreamcast', name: 'Dreamcast', maker: 'Sega', era: '1998', graphics: 'PVR textures/models', parser: 'planned' },
  { id: 'game-gear', name: 'Game Gear', maker: 'Sega', era: '1990', graphics: '4bpp planar tiles', parser: 'planned' },
  { id: 'turbografx-16', name: 'TurboGrafx-16 / PC Engine', maker: 'NEC', era: '1987', graphics: '4bpp planar tiles', parser: 'planned' },
  { id: 'turbografx-cd', name: 'TurboGrafx-CD', maker: 'NEC', era: '1988', graphics: '4bpp planar tiles', parser: 'planned' },
  { id: 'playstation', name: 'PlayStation', maker: 'Sony', era: '1994', graphics: 'TIM textures / models', parser: 'planned' },
  { id: 'playstation-2', name: 'PlayStation 2', maker: 'Sony', era: '2000', graphics: 'GS textures/models', parser: 'planned' },
  { id: 'playstation-3', name: 'PlayStation 3', maker: 'Sony', era: '2006', graphics: 'RSX textures/models', parser: 'planned' },
  { id: 'psp', name: 'PSP', maker: 'Sony', era: '2004', graphics: 'GE textures/models', parser: 'planned' },
  { id: 'xbox', name: 'Xbox', maker: 'Microsoft', era: '2001', graphics: 'NV2A textures/models', parser: 'planned' },
  { id: 'xbox-360', name: 'Xbox 360', maker: 'Microsoft', era: '2005', graphics: 'Xenos textures/models', parser: 'planned' },
  { id: 'neo-geo', name: 'Neo Geo', maker: 'SNK', era: '1990', graphics: '4bpp sprite tiles', parser: 'planned' },
  { id: '3do', name: '3DO', maker: '3DO', era: '1993', graphics: 'CEL sprites', parser: 'planned' },
];

export interface GameCompatibility {
  header: boolean;
  tiles: boolean;
  palette: boolean;
  structure: boolean;
  contract: boolean;
  playable: boolean;
}

export interface GameProfile {
  systemId: string;
  title: string;
  /** Content hash = reconstruction seed. The ROM is not stored. */
  seed: number;
  mapper: number;
  layout: string;
  fileBytes: number;
  tileCount: number;
  uniqueTileCount: number;
  paletteColors: number;
  compatibility: GameCompatibility;
}

/** Build the per-game inverse-render profile from an extracted ROM. */
export function profileGame(systemId: string, inv: InverseRom): GameProfile {
  const contract = romToContract(inv);
  return {
    systemId,
    title: inv.header.title || '(untitled)',
    seed: inv.contentHash,
    mapper: inv.header.mapper,
    layout: inv.header.layout,
    fileBytes: inv.structure.fileBytes,
    tileCount: inv.structure.tileCount,
    uniqueTileCount: inv.structure.uniqueTileCount,
    paletteColors: inv.palette.length,
    compatibility: {
      header: true,
      tiles: inv.tiles.length > 0,
      palette: inv.palette.length > 0,
      structure: inv.structure.bankEntropy.length > 0,
      contract: contract.ops.length > 0,
      playable: inv.tiles.length > 0 && inv.palette.length > 0,
    },
  };
}

/** Catalog model: system -> library of game profiles. */
export class GameLibrary {
  private games = new Map<string, GameProfile[]>();

  constructor() {
    for (const system of SYSTEM_CATALOG) this.games.set(system.id, []);
  }

  systems(): SystemProfile[] {
    return [...SYSTEM_CATALOG];
  }

  /** Inverse-render a user-supplied local ROM and file its profile
   *  under its system. Returns the profile; ROM bytes are dropped. */
  addRom(bytes: Uint8Array): GameProfile {
    const inv = inverseRenderRom(bytes);
    const system = SYSTEM_CATALOG.find((s) => s.romSystem === inv.header.system);
    if (!system) throw new Error(`rominverse: no catalog system for ${inv.header.system}`);
    const profile = profileGame(system.id, inv);
    this.games.get(system.id)!.push(profile);
    return profile;
  }

  gamesFor(systemId: string): GameProfile[] {
    return [...(this.games.get(systemId) ?? [])];
  }

  totalGames(): number {
    let n = 0;
    for (const list of this.games.values()) n += list.length;
    return n;
  }

  /** Compatibility matrix: one row per system, parser status plus
   *  per-capability coverage across the games filed under it. */
  compatibilityMatrix(): {
    systemId: string; name: string; parser: ParserStatus;
    games: number; header: number; tiles: number; palette: number;
    contract: number; playable: number;
  }[] {
    return SYSTEM_CATALOG.map((system) => {
      const list = this.games.get(system.id) ?? [];
      const count = (pick: (g: GameProfile) => boolean) =>
        list.filter(pick).length;
      return {
        systemId: system.id,
        name: system.name,
        parser: system.parser,
        games: list.length,
        header: count((g) => g.compatibility.header),
        tiles: count((g) => g.compatibility.tiles),
        palette: count((g) => g.compatibility.palette),
        contract: count((g) => g.compatibility.contract),
        playable: count((g) => g.compatibility.playable),
      };
    });
  }
}
