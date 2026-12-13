/**
 * AAA content systems for the Polyglot Procedural Engine.
 *
 * Original, dependency-free TypeScript. Every generator is a pure function of
 * an explicit seed: no Math.random, no wall clock, no I/O. The same seed and
 * the same sequence of calls therefore reproduce the same dungeon, loot,
 * crowd, and save on every platform, which is what makes replay, lockstep
 * networking, and regression tests possible.
 *
 * Systems: seeded RNG, procedural dungeons, zone streaming cells, a quest
 * director with prerequisites, faction reputation with spillover, an
 * economy / crafting / loot layer, crowd schedules, achievements, and
 * versioned save migration with checksum integrity.
 */

export const AAA_CONTENT_VERSION = '1.0.0';

// ---------------------------------------------------------------------------
// Deterministic seeded RNG
// ---------------------------------------------------------------------------

export type Seed = string | number;

/** FNV-1a over UTF-16 code units, finished with a splitmix-style avalanche. */
export function hashString(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d);
  h ^= h >>> 15;
  return h >>> 0;
}

export function normalizeSeed(seed: Seed): number {
  if (typeof seed === 'number') {
    if (!Number.isFinite(seed)) throw new RangeError(`seed must be finite, got ${seed}`);
    return Math.floor(Math.abs(seed)) >>> 0 || 0x9e3779b9;
  }
  if (typeof seed === 'string' && seed.length > 0) return hashString(seed) || 0x9e3779b9;
  throw new RangeError('seed must be a non-empty string or a finite number');
}

function requireInt(value: number, name: string, min: number, max = Number.MAX_SAFE_INTEGER): number {
  if (!Number.isInteger(value) || value < min || value > max)
    throw new RangeError(`${name} must be an integer in [${min}, ${max}], got ${value}`);
  return value;
}

function requireFinite(value: number, name: string): number {
  if (!Number.isFinite(value)) throw new RangeError(`${name} must be finite, got ${value}`);
  return value;
}

/** Splitmix32: small, fast, and identical on every JS engine (32-bit ops only). */
export class SeededRng {
  private state: number;
  readonly seed: number;

  constructor(seed: Seed) {
    this.seed = normalizeSeed(seed);
    this.state = this.seed;
  }

  nextUint32(): number {
    this.state = (this.state + 0x9e3779b9) >>> 0;
    let z = this.state;
    z = Math.imul(z ^ (z >>> 16), 0x21f0aaad);
    z = Math.imul(z ^ (z >>> 15), 0x735a2d97);
    return (z ^ (z >>> 15)) >>> 0;
  }

  /** Uniform in [0, 1). */
  nextFloat(): number {
    return this.nextUint32() / 4294967296;
  }

  /** Uniform integer in [min, max], both inclusive. */
  int(min: number, max: number): number {
    requireInt(min, 'min', -2147483648, 2147483647);
    requireInt(max, 'max', -2147483648, 2147483647);
    if (max < min) throw new RangeError(`int range is empty: [${min}, ${max}]`);
    return min + Math.floor(this.nextFloat() * (max - min + 1));
  }

  range(min: number, max: number): number {
    requireFinite(min, 'min'); requireFinite(max, 'max');
    if (max < min) throw new RangeError(`range is empty: [${min}, ${max}]`);
    return min + this.nextFloat() * (max - min);
  }

  chance(probability: number): boolean {
    if (!(probability >= 0 && probability <= 1))
      throw new RangeError(`probability must be in [0, 1], got ${probability}`);
    return this.nextFloat() < probability;
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new RangeError('cannot pick from an empty list');
    return items[this.int(0, items.length - 1)];
  }

  /** Fisher-Yates on a copy; the input is never mutated. */
  shuffle<T>(items: readonly T[]): T[] {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
      const j = this.int(0, i);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  /**
   * Independent child stream for a named subsystem. Forking does not advance
   * this stream, so adding a loot roll can never reshuffle dungeon layout.
   */
  fork(label: string): SeededRng {
    if (!label) throw new RangeError('fork label must be non-empty');
    return new SeededRng((this.seed ^ hashString(label)) >>> 0 || 0x9e3779b9);
  }
}

// ---------------------------------------------------------------------------
// Procedural dungeon
// ---------------------------------------------------------------------------

export type TileKind = 'wall' | 'floor' | 'door' | 'spawn' | 'exit';
export interface Point { x: number; y: number }
export interface Room { x: number; y: number; w: number; h: number; cx: number; cy: number }
export interface Encounter { pos: Point; kind: string; power: number }

export interface Dungeon {
  seed: number;
  width: number;
  height: number;
  level: number;
  /** tiles[y][x] */
  tiles: TileKind[][];
  rooms: Room[];
  spawn: Point;
  exit: Point;
  doors: Point[];
  treasures: Point[];
  encounters: Encounter[];
  /** Content hash of the tile grid; equal hashes mean identical layouts. */
  hash: string;
}

export interface DungeonOptions {
  width?: number;
  height?: number;
  roomCount?: number;
  level?: number;
}

const ENCOUNTER_KINDS = ['sentry', 'brute', 'caster', 'skirmisher', 'warden'] as const;

function tileHash(tiles: TileKind[][]): string {
  return hashString(tiles.map((row) => row.map((t) => t[0]).join('')).join('/'))
    .toString(16).padStart(8, '0');
}

function overlaps(a: Room, b: Room, pad: number): boolean {
  return a.x - pad < b.x + b.w && b.x - pad < a.x + a.w &&
         a.y - pad < b.y + b.h && b.y - pad < a.y + a.h;
}

/**
 * Rooms are rejection-sampled without overlap, then joined by a Prim
 * minimum-spanning set of L-corridors (connectivity by construction) plus a
 * few seeded loop corridors so the graph is not a pure tree. Spawn is the
 * leftmost room centre; the exit is the room centre farthest from spawn by
 * BFS distance, so the critical path is as long as the layout allows.
 */
export function generateDungeon(seed: Seed, options: DungeonOptions = {}): Dungeon {
  const width = requireInt(options.width ?? 48, 'width', 16, 512);
  const height = requireInt(options.height ?? 32, 'height', 12, 512);
  const roomCount = requireInt(options.roomCount ?? 12, 'roomCount', 2, 128);
  const level = requireInt(options.level ?? 1, 'level', 1, 999);
  const rng = new SeededRng(seed).fork('dungeon');

  const rooms: Room[] = [];
  for (let attempt = 0; attempt < roomCount * 60 && rooms.length < roomCount; attempt++) {
    const w = rng.int(4, 9);
    const h = rng.int(3, 7);
    if (w + 2 > width || h + 2 > height) continue;
    const x = rng.int(1, width - w - 1);
    const y = rng.int(1, height - h - 1);
    const room: Room = { x, y, w, h, cx: x + Math.floor(w / 2), cy: y + Math.floor(h / 2) };
    if (rooms.some((r) => overlaps(room, r, 1))) continue;
    rooms.push(room);
  }
  if (rooms.length < 2)
    throw new RangeError(`could only place ${rooms.length} room(s) in ${width}x${height}; enlarge the dungeon`);

  const tiles: TileKind[][] = Array.from({ length: height }, () => Array<TileKind>(width).fill('wall'));
  for (const r of rooms)
    for (let y = r.y; y < r.y + r.h; y++)
      for (let x = r.x; x < r.x + r.w; x++) tiles[y][x] = 'floor';

  const onRoomPerimeter = (x: number, y: number): boolean =>
    rooms.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h &&
      (x === r.x || x === r.x + r.w - 1 || y === r.y || y === r.y + r.h - 1));

  const carveCorridor = (a: Point, b: Point): void => {
    const path: Point[] = [];
    let { x, y } = a;
    const horizontalFirst = rng.chance(0.5);
    const stepX = (): void => { while (x !== b.x) { x += Math.sign(b.x - x); path.push({ x, y }); } };
    const stepY = (): void => { while (y !== b.y) { y += Math.sign(b.y - y); path.push({ x, y }); } };
    if (horizontalFirst) { stepX(); stepY(); } else { stepY(); stepX(); }
    for (const p of path) {
      if (tiles[p.y][p.x] === 'wall') tiles[p.y][p.x] = 'floor';
      else if (onRoomPerimeter(p.x, p.y)) tiles[p.y][p.x] = 'door';
    }
  };

  // Prim: repeatedly join the unconnected room nearest to the connected set.
  const connected = new Set<number>([0]);
  while (connected.size < rooms.length) {
    let best: [number, number, number] | null = null; // [dist, from, to]
    for (const i of connected)
      for (let j = 0; j < rooms.length; j++) {
        if (connected.has(j)) continue;
        const d = Math.abs(rooms[i].cx - rooms[j].cx) + Math.abs(rooms[i].cy - rooms[j].cy);
        if (!best || d < best[0]) best = [d, i, j];
      }
    const [, from, to] = best as [number, number, number];
    carveCorridor({ x: rooms[from].cx, y: rooms[from].cy }, { x: rooms[to].cx, y: rooms[to].cy });
    connected.add(to);
  }
  // Seeded loops: shortcuts and flanking routes.
  const loops = Math.floor(rooms.length / 4);
  for (let i = 0; i < loops; i++) {
    const a = rng.pick(rooms); const b = rng.pick(rooms);
    if (a !== b) carveCorridor({ x: a.cx, y: a.cy }, { x: b.cx, y: b.cy });
  }

  const spawnRoom = [...rooms].sort((a, b) => a.cx - b.cx || a.cy - b.cy)[0];
  const spawn: Point = { x: spawnRoom.cx, y: spawnRoom.cy };
  const dist = bfsDistances(tiles, spawn);
  let exitRoom = spawnRoom; let exitDist = -1;
  for (const r of rooms) {
    const d = dist[r.cy][r.cx];
    if (r !== spawnRoom && d > exitDist) { exitDist = d; exitRoom = r; }
  }
  if (exitDist < 0) throw new Error('dungeon generation failed: exit room unreachable');
  const exit: Point = { x: exitRoom.cx, y: exitRoom.cy };
  tiles[spawn.y][spawn.x] = 'spawn';
  tiles[exit.y][exit.x] = 'exit';

  const doors: Point[] = [];
  const openFloor: Point[] = [];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (tiles[y][x] === 'door') doors.push({ x, y });
      if (tiles[y][x] === 'floor') openFloor.push({ x, y });
    }

  const shuffled = rng.shuffle(openFloor);
  const treasureCount = Math.min(shuffled.length, Math.max(1, Math.floor(rooms.length / 3)));
  const treasures = shuffled.slice(0, treasureCount);
  const encounterCount = Math.min(shuffled.length - treasureCount, rooms.length + level);
  const encounters: Encounter[] = shuffled
    .slice(treasureCount, treasureCount + encounterCount)
    .map((pos) => ({
      pos,
      kind: rng.pick(ENCOUNTER_KINDS),
      power: level * rng.int(8, 14),
    }));

  return {
    seed: normalizeSeed(seed), width, height, level, tiles, rooms,
    spawn, exit, doors, treasures, encounters, hash: tileHash(tiles),
  };
}

function bfsDistances(tiles: TileKind[][], from: Point): number[][] {
  const height = tiles.length; const width = tiles[0]?.length ?? 0;
  const dist: number[][] = Array.from({ length: height }, () => Array<number>(width).fill(-1));
  if (from.x < 0 || from.y < 0 || from.x >= width || from.y >= height) return dist;
  const queue: Point[] = [from];
  dist[from.y][from.x] = 0;
  for (let head = 0; head < queue.length; head++) {
    const p = queue[head];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = p.x + dx; const ny = p.y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      if (dist[ny][nx] !== -1 || tiles[ny][nx] === 'wall') continue;
      dist[ny][nx] = dist[p.y][p.x] + 1;
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

export function dungeonTileAt(dungeon: Dungeon, x: number, y: number): TileKind {
  if (x < 0 || y < 0 || x >= dungeon.width || y >= dungeon.height)
    throw new RangeError(`tile (${x}, ${y}) is outside ${dungeon.width}x${dungeon.height}`);
  return dungeon.tiles[y][x];
}

export function dungeonPathLength(dungeon: Dungeon, from: Point, to: Point): number {
  const dist = bfsDistances(dungeon.tiles, from);
  if (to.x < 0 || to.y < 0 || to.x >= dungeon.width || to.y >= dungeon.height) return -1;
  return dist[to.y][to.x];
}

export interface DungeonValidation { ok: boolean; issues: string[]; reachableFloor: number; totalFloor: number }

/** Structural audit: spawn/exit present, exit reachable, no orphaned floor. */
export function validateDungeon(dungeon: Dungeon): DungeonValidation {
  const issues: string[] = [];
  let totalFloor = 0; let spawns = 0; let exits = 0;
  for (const row of dungeon.tiles)
    for (const t of row) {
      if (t !== 'wall') totalFloor++;
      if (t === 'spawn') spawns++;
      if (t === 'exit') exits++;
    }
  if (spawns !== 1) issues.push(`expected exactly 1 spawn tile, found ${spawns}`);
  if (exits !== 1) issues.push(`expected exactly 1 exit tile, found ${exits}`);
  const dist = bfsDistances(dungeon.tiles, dungeon.spawn);
  let reachableFloor = 0;
  for (let y = 0; y < dungeon.height; y++)
    for (let x = 0; x < dungeon.width; x++)
      if (dungeon.tiles[y][x] !== 'wall' && dist[y][x] >= 0) reachableFloor++;
  if (dungeonPathLength(dungeon, dungeon.spawn, dungeon.exit) < 0)
    issues.push('exit is not reachable from spawn');
  if (reachableFloor < totalFloor)
    issues.push(`${totalFloor - reachableFloor} floor tile(s) are orphaned from spawn`);
  return { ok: issues.length === 0, issues, reachableFloor, totalFloor };
}

// ---------------------------------------------------------------------------
// Zone streaming cells
// ---------------------------------------------------------------------------

export type Biome = 'plains' | 'forest' | 'desert' | 'tundra' | 'swamp' | 'highlands';

export interface ZoneCell {
  cx: number;
  cz: number;
  key: string;
  biome: Biome;
  /** Mean elevation in metres, smooth across neighbouring cells. */
  elevation: number;
  /** 0 (safe) .. 10 (lethal), grows with distance from the origin. */
  danger: number;
  props: { trees: number; rocks: number; structures: number };
  spawnPoints: { x: number; z: number }[];
  hash: string;
}

export function zoneCellKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

/** Smooth value noise over an integer lattice; identical for a given seed. */
function valueNoise(seed: number, x: number, z: number): number {
  const lattice = (ix: number, iz: number): number =>
    hashString(`${seed}:${ix}:${iz}`) / 4294967296;
  const ix = Math.floor(x); const iz = Math.floor(z);
  const fx = x - ix; const fz = z - iz;
  const smooth = (t: number): number => t * t * (3 - 2 * t);
  const a = lattice(ix, iz); const b = lattice(ix + 1, iz);
  const c = lattice(ix, iz + 1); const d = lattice(ix + 1, iz + 1);
  const top = a + (b - a) * smooth(fx);
  const bottom = c + (d - c) * smooth(fx);
  return top + (bottom - top) * smooth(fz);
}

/** Pure cell generation: the same (seed, cx, cz) always yields the same cell. */
export function generateZoneCell(seed: Seed, cx: number, cz: number, cellSize = 64): ZoneCell {
  requireInt(cx, 'cx', -1000000, 1000000);
  requireInt(cz, 'cz', -1000000, 1000000);
  requireFinite(cellSize, 'cellSize');
  if (cellSize <= 0) throw new RangeError(`cellSize must be positive, got ${cellSize}`);
  const s = normalizeSeed(seed);
  const moisture = valueNoise(s ^ 0x51ab, cx / 6, cz / 6);
  const temperature = valueNoise(s ^ 0x9c3d, cx / 8, cz / 8);
  const elevation = Math.round((valueNoise(s ^ 0x77e1, cx / 5, cz / 5) * 220 - 20) * 10) / 10;
  const biome: Biome =
    elevation > 150 ? 'highlands'
    : temperature < 0.3 ? 'tundra'
    : moisture > 0.72 ? 'swamp'
    : moisture < 0.28 && temperature > 0.55 ? 'desert'
    : moisture > 0.48 ? 'forest'
    : 'plains';
  const rng = new SeededRng(s).fork(`zone:${cx},${cz}`);
  const distFromOrigin = Math.hypot(cx, cz);
  const danger = Math.max(0, Math.min(10, Math.round(distFromOrigin / 4 + rng.range(-1, 1.5))));
  const density: Record<Biome, [number, number, number]> = {
    plains: [6, 4, 1], forest: [90, 8, 0], desert: [1, 14, 1],
    tundra: [8, 18, 0], swamp: [34, 3, 0], highlands: [10, 42, 1],
  };
  const [trees, rocks, structures] = density[biome];
  const jitter = (base: number): number => Math.max(0, Math.round(base * rng.range(0.6, 1.4)));
  const spawnCount = rng.int(2, 6);
  const spawnPoints = Array.from({ length: spawnCount }, () => ({
    x: Math.round((cx * cellSize + rng.range(0, cellSize)) * 100) / 100,
    z: Math.round((cz * cellSize + rng.range(0, cellSize)) * 100) / 100,
  }));
  const cell: ZoneCell = {
    cx, cz, key: zoneCellKey(cx, cz), biome, elevation, danger,
    props: { trees: jitter(trees), rocks: jitter(rocks), structures: jitter(structures) },
    spawnPoints, hash: '',
  };
  cell.hash = hashString(JSON.stringify({ ...cell, hash: undefined }))
    .toString(16).padStart(8, '0');
  return cell;
}

export interface ZoneStreamerOptions {
  seed: Seed;
  cellSize?: number;
  /** Load radius in cells (Euclidean, from the player's cell). */
  loadRadius?: number;
  /** Unload radius in cells; must exceed loadRadius (hysteresis band). */
  unloadRadius?: number;
}

export interface StreamUpdate {
  center: { cx: number; cz: number };
  loaded: ZoneCell[];
  unloaded: string[];
  /** Desired cells not yet loaded because the per-update budget ran out. */
  pending: string[];
  active: string[];
}

/**
 * Streaming with hysteresis and a load budget: cells load nearest-first, at
 * most `maxLoads` per update, and only unload once they leave the wider
 * unload radius, so standing on a border never thrashes load/unload.
 */
export class ZoneStreamer {
  private readonly seed: number;
  private readonly cellSize: number;
  private readonly loadRadius: number;
  private readonly unloadRadius: number;
  private readonly cells = new Map<string, ZoneCell>();

  constructor(options: ZoneStreamerOptions) {
    this.seed = normalizeSeed(options.seed);
    this.cellSize = options.cellSize ?? 64;
    if (!(this.cellSize > 0)) throw new RangeError(`cellSize must be positive, got ${this.cellSize}`);
    this.loadRadius = options.loadRadius ?? 2;
    this.unloadRadius = options.unloadRadius ?? this.loadRadius + 1;
    if (!(this.loadRadius >= 0)) throw new RangeError(`loadRadius must be >= 0, got ${this.loadRadius}`);
    if (!(this.unloadRadius > this.loadRadius))
      throw new RangeError(`unloadRadius (${this.unloadRadius}) must exceed loadRadius (${this.loadRadius}) for hysteresis`);
  }

  get loadedCount(): number { return this.cells.size; }

  cellAtWorld(x: number, z: number): { cx: number; cz: number } {
    requireFinite(x, 'x'); requireFinite(z, 'z');
    return { cx: Math.floor(x / this.cellSize), cz: Math.floor(z / this.cellSize) };
  }

  /** Generate a cell without loading it (editor preview / minimap). */
  peek(cx: number, cz: number): ZoneCell {
    return generateZoneCell(this.seed, cx, cz, this.cellSize);
  }

  getLoaded(cx: number, cz: number): ZoneCell | undefined {
    return this.cells.get(zoneCellKey(cx, cz));
  }

  activeKeys(): string[] {
    return [...this.cells.keys()].sort();
  }

  update(x: number, z: number, maxLoads = Number.POSITIVE_INFINITY): StreamUpdate {
    if (!(maxLoads >= 0)) throw new RangeError(`maxLoads must be >= 0, got ${maxLoads}`);
    const center = this.cellAtWorld(x, z);
    const reach = Math.ceil(this.loadRadius);
    const desired: { cx: number; cz: number; d: number }[] = [];
    for (let cz = center.cz - reach; cz <= center.cz + reach; cz++)
      for (let cx = center.cx - reach; cx <= center.cx + reach; cx++) {
        const d = Math.hypot(cx - center.cx, cz - center.cz);
        if (d <= this.loadRadius) desired.push({ cx, cz, d });
      }
    desired.sort((a, b) => a.d - b.d || a.cz - b.cz || a.cx - b.cx);

    const loaded: ZoneCell[] = [];
    const pending: string[] = [];
    for (const want of desired) {
      const key = zoneCellKey(want.cx, want.cz);
      if (this.cells.has(key)) continue;
      if (loaded.length >= maxLoads) { pending.push(key); continue; }
      const cell = generateZoneCell(this.seed, want.cx, want.cz, this.cellSize);
      this.cells.set(key, cell);
      loaded.push(cell);
    }

    const unloaded: string[] = [];
    for (const [key, cell] of [...this.cells]) {
      if (Math.hypot(cell.cx - center.cx, cell.cz - center.cz) > this.unloadRadius) {
        this.cells.delete(key);
        unloaded.push(key);
      }
    }
    unloaded.sort();
    return { center, loaded, unloaded, pending, active: this.activeKeys() };
  }
}

// ---------------------------------------------------------------------------
// Faction reputation
// ---------------------------------------------------------------------------

export type ReputationTier =
  'hated' | 'hostile' | 'unfriendly' | 'neutral' | 'friendly' | 'honored' | 'revered' | 'exalted';

export interface FactionDef {
  id: string;
  name: string;
  allies?: string[];
  enemies?: string[];
  /** Starting reputation, clamped to [-1000, 1000]. */
  initial?: number;
}

export const REPUTATION_MIN = -1000;
export const REPUTATION_MAX = 1000;

const clampRep = (v: number): number =>
  Math.max(REPUTATION_MIN, Math.min(REPUTATION_MAX, Math.round(v)));

export function reputationTier(value: number): ReputationTier {
  requireFinite(value, 'reputation');
  if (value >= 900) return 'exalted';
  if (value >= 600) return 'revered';
  if (value >= 300) return 'honored';
  if (value >= 100) return 'friendly';
  if (value > -100) return 'neutral';
  if (value > -300) return 'unfriendly';
  if (value > -600) return 'hostile';
  return 'hated';
}

/**
 * Reputation with one-hop spillover: helping a faction pleases its allies at
 * 25% and angers its enemies at 50%. Spillover never cascades, so a single
 * action has a bounded, auditable blast radius.
 */
export class FactionReputation {
  private readonly defs = new Map<string, FactionDef>();
  private readonly values = new Map<string, number>();

  constructor(defs: FactionDef[] = []) {
    for (const def of defs) this.register(def);
  }

  register(def: FactionDef): void {
    if (!def.id) throw new RangeError('faction id must be non-empty');
    if (this.defs.has(def.id)) throw new RangeError(`duplicate faction: ${def.id}`);
    if ((def.allies ?? []).includes(def.id) || (def.enemies ?? []).includes(def.id))
      throw new RangeError(`faction ${def.id} cannot be its own ally or enemy`);
    this.defs.set(def.id, { ...def, allies: [...(def.allies ?? [])], enemies: [...(def.enemies ?? [])] });
    this.values.set(def.id, clampRep(def.initial ?? 0));
  }

  /** Referential-integrity issues (unknown ally/enemy ids); empty when clean. */
  validate(): string[] {
    const issues: string[] = [];
    for (const def of this.defs.values())
      for (const ref of [...(def.allies ?? []), ...(def.enemies ?? [])])
        if (!this.defs.has(ref)) issues.push(`faction ${def.id} references unknown faction ${ref}`);
    return issues;
  }

  has(id: string): boolean { return this.defs.has(id); }
  ids(): string[] { return [...this.defs.keys()].sort(); }

  get(id: string): number {
    const value = this.values.get(id);
    if (value === undefined) throw new RangeError(`unknown faction: ${id}`);
    return value;
  }

  tier(id: string): ReputationTier { return reputationTier(this.get(id)); }
  canAccess(id: string, minimum: number): boolean { return this.get(id) >= minimum; }

  /** Shop price multiplier: 0.8 at exalted, 1.2 at hated, 1.0 at neutral. */
  priceMultiplier(id: string): number {
    return 1 - (this.get(id) / REPUTATION_MAX) * 0.2;
  }

  /**
   * Apply a change and return the actual per-faction deltas after clamping
   * (a maxed faction reports 0, which callers can surface honestly).
   */
  adjust(id: string, delta: number, propagate = true): Record<string, number> {
    requireFinite(delta, 'delta');
    const def = this.defs.get(id);
    if (!def) throw new RangeError(`unknown faction: ${id}`);
    const changes: Record<string, number> = {};
    const apply = (factionId: string, amount: number): void => {
      if (!this.values.has(factionId) || amount === 0) return;
      const before = this.values.get(factionId) as number;
      const after = clampRep(before + amount);
      this.values.set(factionId, after);
      if (after !== before) changes[factionId] = (changes[factionId] ?? 0) + (after - before);
    };
    apply(id, delta);
    if (propagate) {
      for (const ally of def.allies ?? []) apply(ally, Math.round(delta * 0.25));
      for (const enemy of def.enemies ?? []) apply(enemy, Math.round(-delta * 0.5));
    }
    return changes;
  }

  /** Move every faction toward neutral by `amount`, never overshooting. */
  decay(amount: number): void {
    requireFinite(amount, 'amount');
    if (amount < 0) throw new RangeError(`decay amount must be >= 0, got ${amount}`);
    for (const [id, value] of this.values)
      this.values.set(id, value > 0 ? Math.max(0, value - amount) : Math.min(0, value + amount));
  }

  snapshot(): Record<string, number> {
    return Object.fromEntries([...this.values.entries()].sort(([a], [b]) => a.localeCompare(b)));
  }

  restore(snapshot: Record<string, number>): void {
    for (const [id, value] of Object.entries(snapshot)) {
      if (!this.defs.has(id)) throw new RangeError(`unknown faction in snapshot: ${id}`);
      requireFinite(value, `reputation[${id}]`);
    }
    for (const id of this.defs.keys())
      this.values.set(id, clampRep(snapshot[id] ?? 0));
  }
}

// ---------------------------------------------------------------------------
// Quest director
// ---------------------------------------------------------------------------

export interface QuestObjective {
  id: string;
  kind: string;   // e.g. 'kill', 'collect', 'visit', 'talk'
  target: string; // e.g. an enemy, item, zone, or npc id
  count: number;
}

export interface QuestRewards {
  xp?: number;
  gold?: number;
  items?: Record<string, number>;
  reputation?: Record<string, number>;
}

export interface QuestDef {
  id: string;
  title: string;
  prerequisites?: string[];
  objectives: QuestObjective[];
  rewards?: QuestRewards;
  levelReq?: number;
  factionReq?: { faction: string; minimum: number };
  repeatable?: boolean;
}

export type QuestStatus = 'available' | 'active' | 'ready' | 'completed' | 'failed' | 'locked';

export interface QuestContext {
  level?: number;
  /** Either a plain record or anything with a get(factionId) method. */
  reputation?: Record<string, number> | { get(id: string): number };
}

interface QuestState {
  status: 'inactive' | 'active' | 'completed' | 'failed';
  progress: Record<string, number>;
  completions: number;
}

export interface QuestSnapshot {
  [questId: string]: { status: QuestState['status']; progress: Record<string, number>; completions: number };
}

/**
 * Quest graph with prerequisites, level/faction gates, objective tracking by
 * game event, and one-shot reward claims. The director also ranks what to
 * offer next, favouring quests that unlock the most downstream content.
 */
export class QuestDirector {
  private readonly defs = new Map<string, QuestDef>();
  private readonly states = new Map<string, QuestState>();

  constructor(defs: QuestDef[] = []) {
    for (const def of defs) this.register(def);
  }

  register(def: QuestDef): void {
    if (!def.id) throw new RangeError('quest id must be non-empty');
    if (this.defs.has(def.id)) throw new RangeError(`duplicate quest: ${def.id}`);
    if (!def.objectives || def.objectives.length === 0)
      throw new RangeError(`quest ${def.id} must have at least one objective`);
    const objectiveIds = new Set<string>();
    for (const obj of def.objectives) {
      if (objectiveIds.has(obj.id))
        throw new RangeError(`quest ${def.id} has duplicate objective: ${obj.id}`);
      objectiveIds.add(obj.id);
      requireInt(obj.count, `objective ${obj.id} count`, 1);
    }
    if (def.levelReq !== undefined) requireInt(def.levelReq, 'levelReq', 1);
    this.defs.set(def.id, {
      ...def,
      prerequisites: [...(def.prerequisites ?? [])],
      objectives: def.objectives.map((o) => ({ ...o })),
    });
    this.states.set(def.id, { status: 'inactive', progress: {}, completions: 0 });
  }

  /** Graph audit: unknown prerequisites and prerequisite cycles. */
  validate(): string[] {
    const issues: string[] = [];
    for (const def of this.defs.values())
      for (const pre of def.prerequisites ?? [])
        if (!this.defs.has(pre)) issues.push(`quest ${def.id} requires unknown quest ${pre}`);
    const visiting = new Set<string>();
    const done = new Set<string>();
    const visit = (id: string, trail: string[]): void => {
      if (done.has(id)) return;
      if (visiting.has(id)) {
        issues.push(`prerequisite cycle: ${[...trail, id].join(' -> ')}`);
        return;
      }
      visiting.add(id);
      for (const pre of this.defs.get(id)?.prerequisites ?? [])
        if (this.defs.has(pre)) visit(pre, [...trail, id]);
      visiting.delete(id);
      done.add(id);
    };
    for (const id of this.defs.keys()) visit(id, []);
    return issues;
  }

  private def(id: string): QuestDef {
    const def = this.defs.get(id);
    if (!def) throw new RangeError(`unknown quest: ${id}`);
    return def;
  }

  private state(id: string): QuestState {
    this.def(id);
    return this.states.get(id) as QuestState;
  }

  private reputationOf(ctx: QuestContext, faction: string): number {
    if (!ctx.reputation) return 0;
    return typeof (ctx.reputation as { get?: unknown }).get === 'function'
      ? (ctx.reputation as { get(id: string): number }).get(faction)
      : ((ctx.reputation as Record<string, number>)[faction] ?? 0);
  }

  /** Human-readable reasons a quest cannot start right now; empty = can start. */
  lockedReasons(id: string, ctx: QuestContext = {}): string[] {
    const def = this.def(id);
    const state = this.state(id);
    const reasons: string[] = [];
    if (state.status === 'active') reasons.push('already active');
    if (state.status === 'completed' && !def.repeatable) reasons.push('already completed');
    for (const pre of def.prerequisites ?? []) {
      if (!this.defs.has(pre)) reasons.push(`requires unknown quest ${pre}`);
      else if (this.state(pre).status !== 'completed') reasons.push(`requires quest ${pre}`);
    }
    if (def.levelReq !== undefined && (ctx.level ?? 1) < def.levelReq)
      reasons.push(`requires level ${def.levelReq}`);
    if (def.factionReq && this.reputationOf(ctx, def.factionReq.faction) < def.factionReq.minimum)
      reasons.push(`requires ${def.factionReq.minimum} reputation with ${def.factionReq.faction}`);
    return reasons;
  }

  status(id: string, ctx: QuestContext = {}): QuestStatus {
    const state = this.state(id);
    if (state.status === 'active') return this.isReady(id) ? 'ready' : 'active';
    if (state.status === 'completed') {
      return this.def(id).repeatable && this.lockedReasons(id, ctx).length === 0
        ? 'available' : 'completed';
    }
    if (state.status === 'failed') return 'failed';
    return this.lockedReasons(id, ctx).length === 0 ? 'available' : 'locked';
  }

  available(ctx: QuestContext = {}): QuestDef[] {
    return [...this.defs.values()]
      .filter((def) => this.status(def.id, ctx) === 'available')
      .sort((a, b) => (a.levelReq ?? 1) - (b.levelReq ?? 1) || a.id.localeCompare(b.id));
  }

  /** Rank available quests: most downstream unlocks first, then lowest level. */
  suggest(ctx: QuestContext = {}, limit = 3): QuestDef[] {
    requireInt(limit, 'limit', 0);
    const unlockCount = (id: string): number =>
      [...this.defs.values()].filter((d) => (d.prerequisites ?? []).includes(id)).length;
    return this.available(ctx)
      .sort((a, b) =>
        unlockCount(b.id) - unlockCount(a.id) ||
        (a.levelReq ?? 1) - (b.levelReq ?? 1) ||
        a.id.localeCompare(b.id))
      .slice(0, limit);
  }

  start(id: string, ctx: QuestContext = {}): void {
    const reasons = this.lockedReasons(id, ctx);
    const state = this.state(id);
    // A failed quest may be retried; lockedReasons does not block it.
    if (reasons.length > 0)
      throw new RangeError(`cannot start quest ${id}: ${reasons.join('; ')}`);
    state.status = 'active';
    state.progress = {};
  }

  objectiveProgress(id: string): { objective: QuestObjective; current: number; done: boolean }[] {
    const state = this.state(id);
    return this.def(id).objectives.map((objective) => {
      const current = Math.min(objective.count, state.progress[objective.id] ?? 0);
      return { objective, current, done: current >= objective.count };
    });
  }

  isReady(id: string): boolean {
    return this.state(id).status === 'active' &&
      this.objectiveProgress(id).every((o) => o.done);
  }

  progressObjective(id: string, objectiveId: string, amount = 1): number {
    requireInt(amount, 'amount', 1);
    const state = this.state(id);
    if (state.status !== 'active')
      throw new RangeError(`quest ${id} is not active (status: ${state.status})`);
    const objective = this.def(id).objectives.find((o) => o.id === objectiveId);
    if (!objective) throw new RangeError(`quest ${id} has no objective: ${objectiveId}`);
    state.progress[objectiveId] = Math.min(
      objective.count, (state.progress[objectiveId] ?? 0) + amount);
    return state.progress[objectiveId];
  }

  /**
   * Feed a gameplay event ('kill'/'goblin', 'collect'/'herb', ...) into every
   * active quest. Returns the ids whose progress actually changed.
   */
  recordEvent(kind: string, target: string, amount = 1): string[] {
    requireInt(amount, 'amount', 1);
    const changed: string[] = [];
    for (const def of this.defs.values()) {
      if (this.state(def.id).status !== 'active') continue;
      let touched = false;
      for (const objective of def.objectives) {
        if (objective.kind !== kind || objective.target !== target) continue;
        const before = this.state(def.id).progress[objective.id] ?? 0;
        if (before >= objective.count) continue;
        this.progressObjective(def.id, objective.id, amount);
        touched = true;
      }
      if (touched) changed.push(def.id);
    }
    return changed.sort();
  }

  /** Claim rewards exactly once per completion; throws unless ready. */
  complete(id: string): QuestRewards {
    const state = this.state(id);
    if (!this.isReady(id))
      throw new RangeError(`quest ${id} is not ready to complete (status: ${this.status(id)})`);
    state.status = 'completed';
    state.completions++;
    const rewards = this.def(id).rewards ?? {};
    return {
      xp: rewards.xp ?? 0,
      gold: rewards.gold ?? 0,
      items: { ...(rewards.items ?? {}) },
      reputation: { ...(rewards.reputation ?? {}) },
    };
  }

  abandon(id: string): void {
    const state = this.state(id);
    if (state.status !== 'active') throw new RangeError(`quest ${id} is not active`);
    state.status = 'inactive';
    state.progress = {};
  }

  fail(id: string): void {
    const state = this.state(id);
    if (state.status !== 'active') throw new RangeError(`quest ${id} is not active`);
    state.status = 'failed';
    state.progress = {};
  }

  completions(id: string): number { return this.state(id).completions; }
  completedIds(): string[] {
    return [...this.states.entries()]
      .filter(([, s]) => s.status === 'completed').map(([id]) => id).sort();
  }
  activeIds(): string[] {
    return [...this.states.entries()]
      .filter(([, s]) => s.status === 'active').map(([id]) => id).sort();
  }

  snapshot(): QuestSnapshot {
    const out: QuestSnapshot = {};
    for (const id of [...this.states.keys()].sort()) {
      const s = this.states.get(id) as QuestState;
      out[id] = { status: s.status, progress: { ...s.progress }, completions: s.completions };
    }
    return out;
  }

  restore(snapshot: QuestSnapshot): void {
    for (const id of Object.keys(snapshot)) this.def(id); // reject unknown ids up front
    for (const id of this.defs.keys()) {
      const saved = snapshot[id];
      this.states.set(id, saved
        ? { status: saved.status, progress: { ...saved.progress }, completions: saved.completions }
        : { status: 'inactive', progress: {}, completions: 0 });
    }
  }
}

// ---------------------------------------------------------------------------
// Inventory, crafting, economy, loot
// ---------------------------------------------------------------------------

export class Inventory {
  private readonly counts = new Map<string, number>();

  constructor(initial: Record<string, number> = {}) {
    for (const [item, count] of Object.entries(initial)) this.add(item, count);
  }

  count(item: string): number { return this.counts.get(item) ?? 0; }
  has(item: string, count = 1): boolean { return this.count(item) >= count; }

  add(item: string, count = 1): number {
    if (!item) throw new RangeError('item id must be non-empty');
    requireInt(count, 'count', 0);
    const next = this.count(item) + count;
    if (next === 0) this.counts.delete(item); else this.counts.set(item, next);
    return next;
  }

  /** Atomic: insufficient stock removes nothing and returns false. */
  remove(item: string, count = 1): boolean {
    requireInt(count, 'count', 0);
    if (this.count(item) < count) return false;
    const next = this.count(item) - count;
    if (next === 0) this.counts.delete(item); else this.counts.set(item, next);
    return true;
  }

  entries(): [string, number][] {
    return [...this.counts.entries()].sort(([a], [b]) => a.localeCompare(b));
  }

  totalItems(): number {
    return [...this.counts.values()].reduce((sum, n) => sum + n, 0);
  }

  snapshot(): Record<string, number> { return Object.fromEntries(this.entries()); }

  static fromSnapshot(snapshot: Record<string, number>): Inventory {
    const inv = new Inventory();
    for (const [item, count] of Object.entries(snapshot)) {
      requireInt(count, `inventory[${item}]`, 0);
      if (count > 0) inv.add(item, count);
    }
    return inv;
  }
}

export interface Recipe {
  id: string;
  inputs: Record<string, number>;
  outputs: Record<string, number>;
  station?: string;
  skillReq?: number;
}

export interface CraftContext { station?: string; skill?: number }

export class CraftingSystem {
  private readonly recipes = new Map<string, Recipe>();

  constructor(recipes: Recipe[] = []) {
    for (const recipe of recipes) this.register(recipe);
  }

  register(recipe: Recipe): void {
    if (!recipe.id) throw new RangeError('recipe id must be non-empty');
    if (this.recipes.has(recipe.id)) throw new RangeError(`duplicate recipe: ${recipe.id}`);
    const check = (bag: Record<string, number>, label: string): void => {
      const entries = Object.entries(bag);
      if (entries.length === 0) throw new RangeError(`recipe ${recipe.id} has no ${label}`);
      for (const [item, count] of entries) requireInt(count, `${label}[${item}]`, 1);
    };
    check(recipe.inputs, 'inputs');
    check(recipe.outputs, 'outputs');
    this.recipes.set(recipe.id, {
      ...recipe, inputs: { ...recipe.inputs }, outputs: { ...recipe.outputs },
    });
  }

  private recipe(id: string): Recipe {
    const recipe = this.recipes.get(id);
    if (!recipe) throw new RangeError(`unknown recipe: ${id}`);
    return recipe;
  }

  /** Why crafting is blocked right now; empty array means it can proceed. */
  blockers(inventory: Inventory, id: string, times = 1, ctx: CraftContext = {}): string[] {
    requireInt(times, 'times', 1);
    const recipe = this.recipe(id);
    const reasons: string[] = [];
    if (recipe.station && ctx.station !== recipe.station)
      reasons.push(`requires station ${recipe.station}`);
    if (recipe.skillReq !== undefined && (ctx.skill ?? 0) < recipe.skillReq)
      reasons.push(`requires skill ${recipe.skillReq}`);
    for (const [item, count] of Object.entries(recipe.inputs))
      if (!inventory.has(item, count * times))
        reasons.push(`needs ${count * times} x ${item}, has ${inventory.count(item)}`);
    return reasons;
  }

  canCraft(inventory: Inventory, id: string, times = 1, ctx: CraftContext = {}): boolean {
    return this.blockers(inventory, id, times, ctx).length === 0;
  }

  maxCraftable(inventory: Inventory, id: string, ctx: CraftContext = {}): number {
    const recipe = this.recipe(id);
    if (recipe.station && ctx.station !== recipe.station) return 0;
    if (recipe.skillReq !== undefined && (ctx.skill ?? 0) < recipe.skillReq) return 0;
    return Math.min(...Object.entries(recipe.inputs)
      .map(([item, count]) => Math.floor(inventory.count(item) / count)));
  }

  /** Atomic craft: either all inputs are consumed and outputs added, or nothing changes. */
  craft(inventory: Inventory, id: string, times = 1, ctx: CraftContext = {}): Record<string, number> {
    const reasons = this.blockers(inventory, id, times, ctx);
    if (reasons.length > 0) throw new RangeError(`cannot craft ${id}: ${reasons.join('; ')}`);
    const recipe = this.recipe(id);
    for (const [item, count] of Object.entries(recipe.inputs)) inventory.remove(item, count * times);
    const produced: Record<string, number> = {};
    for (const [item, count] of Object.entries(recipe.outputs)) {
      inventory.add(item, count * times);
      produced[item] = count * times;
    }
    return produced;
  }
}

export interface Wallet { gold: number }

export interface MarketItemDef {
  item: string;
  basePrice: number;
  stock: number;
  targetStock?: number;
}

interface MarketItem extends Required<MarketItemDef> { demand: number }

/**
 * Supply/demand market. Price rises as stock falls below target and as recent
 * buying heats demand; both effects are clamped so prices stay in
 * [0.5x, 3x] of base. Trades are atomic: a failed buy/sell moves nothing.
 */
export class Market {
  private readonly items = new Map<string, MarketItem>();

  constructor(defs: MarketItemDef[] = []) {
    for (const def of defs) this.register(def);
  }

  register(def: MarketItemDef): void {
    if (!def.item) throw new RangeError('market item id must be non-empty');
    if (this.items.has(def.item)) throw new RangeError(`duplicate market item: ${def.item}`);
    requireInt(def.basePrice, 'basePrice', 1);
    requireInt(def.stock, 'stock', 0);
    const targetStock = def.targetStock ?? def.stock;
    requireInt(targetStock, 'targetStock', 1);
    this.items.set(def.item, { ...def, targetStock, demand: 0 });
  }

  private entry(item: string): MarketItem {
    const entry = this.items.get(item);
    if (!entry) throw new RangeError(`unknown market item: ${item}`);
    return entry;
  }

  stock(item: string): number { return this.entry(item).stock; }

  /** Unit buy price before any reputation multiplier. */
  price(item: string): number {
    const e = this.entry(item);
    const supplyFactor = Math.max(0.5, Math.min(3, e.targetStock / Math.max(1, e.stock)));
    return Math.max(1, Math.round(e.basePrice * supplyFactor * (1 + e.demand)));
  }

  /** Unit sell price: merchants keep a margin. */
  sellPrice(item: string): number {
    return Math.max(1, Math.floor(this.price(item) * 0.6));
  }

  buy(wallet: Wallet, inventory: Inventory, item: string, qty = 1, priceMultiplier = 1): number {
    requireInt(qty, 'qty', 1);
    requireFinite(priceMultiplier, 'priceMultiplier');
    if (priceMultiplier <= 0) throw new RangeError(`priceMultiplier must be positive, got ${priceMultiplier}`);
    const e = this.entry(item);
    if (e.stock < qty) throw new RangeError(`market has ${e.stock} x ${item}, cannot sell ${qty}`);
    const total = Math.ceil(this.price(item) * priceMultiplier) * qty;
    if (wallet.gold < total)
      throw new RangeError(`insufficient gold: need ${total}, have ${wallet.gold}`);
    wallet.gold -= total;
    e.stock -= qty;
    e.demand = Math.min(0.5, e.demand + 0.02 * qty);
    inventory.add(item, qty);
    return total;
  }

  sell(wallet: Wallet, inventory: Inventory, item: string, qty = 1): number {
    requireInt(qty, 'qty', 1);
    const e = this.entry(item);
    if (!inventory.has(item, qty))
      throw new RangeError(`inventory has ${inventory.count(item)} x ${item}, cannot sell ${qty}`);
    const total = this.sellPrice(item) * qty;
    inventory.remove(item, qty);
    e.stock += qty;
    e.demand = Math.max(-0.3, e.demand - 0.01 * qty);
    wallet.gold += total;
    return total;
  }

  /** One market day: stock drifts back toward target, demand cools. */
  tick(days = 1): void {
    requireInt(days, 'days', 1);
    for (let day = 0; day < days; day++)
      for (const e of this.items.values()) {
        const diff = e.targetStock - e.stock;
        if (diff !== 0) e.stock += Math.sign(diff) * Math.max(1, Math.ceil(Math.abs(diff) * 0.25));
        e.demand *= 0.8;
        if (Math.abs(e.demand) < 0.001) e.demand = 0;
      }
  }
}

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export const RARITY_RANK: Record<Rarity, number> = {
  common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4,
};

export interface LootEntry {
  item: string;
  weight: number;
  minQty?: number;
  maxQty?: number;
  rarity?: Rarity;
}

export interface LootDrop { item: string; qty: number; rarity: Rarity }

function validateLootTable(table: LootEntry[]): void {
  if (!table || table.length === 0) throw new RangeError('loot table must have at least one entry');
  for (const entry of table) {
    if (!entry.item) throw new RangeError('loot entry item must be non-empty');
    if (!(entry.weight > 0) || !Number.isFinite(entry.weight))
      throw new RangeError(`loot weight for ${entry.item} must be positive, got ${entry.weight}`);
    const min = entry.minQty ?? 1;
    const max = entry.maxQty ?? min;
    requireInt(min, `minQty for ${entry.item}`, 1);
    requireInt(max, `maxQty for ${entry.item}`, min);
    if (entry.rarity !== undefined && !(entry.rarity in RARITY_RANK))
      throw new RangeError(`unknown rarity: ${entry.rarity}`);
  }
}

function rollOne(table: LootEntry[], rng: SeededRng, luck: number): LootDrop {
  const weights = table.map((e) =>
    e.weight * (1 + luck * RARITY_RANK[e.rarity ?? 'common']));
  const total = weights.reduce((sum, w) => sum + w, 0);
  let roll = rng.nextFloat() * total;
  for (let i = 0; i < table.length; i++) {
    roll -= weights[i];
    if (roll < 0 || i === table.length - 1) {
      const entry = table[i];
      const min = entry.minQty ?? 1;
      const max = entry.maxQty ?? min;
      return { item: entry.item, qty: rng.int(min, max), rarity: entry.rarity ?? 'common' };
    }
  }
  throw new Error('unreachable: loot roll fell through');
}

/**
 * Deterministic loot: same seed, table, and luck always produce the same
 * drops in the same order. Luck multiplicatively boosts rarer entries.
 */
export function rollLoot(
  table: LootEntry[], seed: Seed, rolls = 1, luck = 0,
): LootDrop[] {
  validateLootTable(table);
  requireInt(rolls, 'rolls', 0);
  requireFinite(luck, 'luck');
  if (luck < 0) throw new RangeError(`luck must be >= 0, got ${luck}`);
  const rng = new SeededRng(seed).fork('loot');
  return Array.from({ length: rolls }, () => rollOne(table, rng, luck));
}

/**
 * Stateful roller with a pity timer: after `pityThreshold` consecutive drops
 * below `pityRarity`, the next drop is guaranteed to be at least that rare.
 * The guarantee is exact, not probabilistic, so it is unit-testable.
 */
export class LootRoller {
  private readonly table: LootEntry[];
  private readonly rng: SeededRng;
  private readonly pityThreshold: number;
  private readonly pityRank: number;
  private sincePityDrop = 0;

  constructor(table: LootEntry[], seed: Seed, pityThreshold = 20, pityRarity: Rarity = 'epic') {
    validateLootTable(table);
    requireInt(pityThreshold, 'pityThreshold', 1);
    if (!table.some((e) => RARITY_RANK[e.rarity ?? 'common'] >= RARITY_RANK[pityRarity]))
      throw new RangeError(`loot table has no entry at or above pity rarity ${pityRarity}`);
    this.table = table.map((e) => ({ ...e }));
    this.rng = new SeededRng(seed).fork('loot-roller');
    this.pityThreshold = pityThreshold;
    this.pityRank = RARITY_RANK[pityRarity];
  }

  get pityCounter(): number { return this.sincePityDrop; }

  roll(luck = 0): LootDrop {
    requireFinite(luck, 'luck');
    if (luck < 0) throw new RangeError(`luck must be >= 0, got ${luck}`);
    const forced = this.sincePityDrop >= this.pityThreshold;
    const pool = forced
      ? this.table.filter((e) => RARITY_RANK[e.rarity ?? 'common'] >= this.pityRank)
      : this.table;
    const drop = rollOne(pool, this.rng, luck);
    this.sincePityDrop = RARITY_RANK[drop.rarity] >= this.pityRank ? 0 : this.sincePityDrop + 1;
    return drop;
  }

  rollMany(count: number, luck = 0): LootDrop[] {
    requireInt(count, 'count', 0);
    return Array.from({ length: count }, () => this.roll(luck));
  }
}

// ---------------------------------------------------------------------------
// Crowd schedule
// ---------------------------------------------------------------------------

export interface ScheduleBlock {
  /** Start hour in [0, 24). */
  start: number;
  /** End hour in (0, 24]; end <= start means the block wraps past midnight. */
  end: number;
  zone: string;
  activity: string;
}

export interface CrowdAgent {
  id: string;
  role: string;
  homeZone: string;
  workZone: string;
  schedule: ScheduleBlock[];
}

function blockCovers(block: ScheduleBlock, hour: number): boolean {
  return block.end > block.start
    ? hour >= block.start && hour < block.end
    : hour >= block.start || hour < block.end;
}

function validateSchedule(agent: CrowdAgent): void {
  if (!agent.id) throw new RangeError('crowd agent id must be non-empty');
  if (!agent.schedule || agent.schedule.length === 0)
    throw new RangeError(`agent ${agent.id} has an empty schedule`);
  // Expand wrapped blocks onto a 0..24 line and check pairwise overlap.
  const spans: [number, number][] = [];
  for (const block of agent.schedule) {
    if (!(block.start >= 0 && block.start < 24) || !(block.end > 0 && block.end <= 24))
      throw new RangeError(`agent ${agent.id} has a block outside [0, 24]: ${block.start}-${block.end}`);
    if (block.start === block.end)
      throw new RangeError(`agent ${agent.id} has a zero-length block at ${block.start}`);
    if (block.end > block.start) spans.push([block.start, block.end]);
    else { spans.push([block.start, 24]); spans.push([0, block.end]); }
  }
  spans.sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < spans.length; i++)
    if (spans[i][0] < spans[i - 1][1])
      throw new RangeError(`agent ${agent.id} has overlapping schedule blocks`);
}

const CROWD_ROLES: { role: string; workZone: string; wake: [number, number] }[] = [
  { role: 'farmer', workZone: 'fields', wake: [4, 6] },
  { role: 'merchant', workZone: 'market', wake: [6, 8] },
  { role: 'guard', workZone: 'gate', wake: [5, 7] },
  { role: 'smith', workZone: 'forge', wake: [6, 7] },
  { role: 'innkeeper', workZone: 'tavern', wake: [7, 9] },
  { role: 'night-watch', workZone: 'gate', wake: [16, 18] },
];

/**
 * Seeded crowd: each agent gets a role, a home/work zone, and a full 24-hour
 * schedule (sleep, home, work, market, leisure, home) with a seeded wake
 * offset, so streets fill and empty on a believable daily rhythm.
 */
export function generateCrowd(seed: Seed, count: number): CrowdAgent[] {
  requireInt(count, 'count', 0, 100000);
  const rng = new SeededRng(seed).fork('crowd');
  const agents: CrowdAgent[] = [];
  for (let i = 0; i < count; i++) {
    const template = CROWD_ROLES[i % CROWD_ROLES.length];
    const wake = rng.int(template.wake[0], template.wake[1]);
    const homeZone = `homes-${rng.int(0, 3)}`;
    // Segments from wake time; durations sum to exactly 24 hours.
    const segments: [number, string, string][] = [
      [1, homeZone, 'morning'],
      [8, template.workZone, 'work'],
      [1, 'market', 'errands'],
      [3, rng.pick(['tavern', 'plaza', 'market']), 'leisure'],
      [4, homeZone, 'evening'],
      [7, homeZone, 'sleep'],
    ];
    const schedule: ScheduleBlock[] = [];
    let cursor = wake;
    for (const [duration, zone, activity] of segments) {
      const start = cursor % 24;
      const end = (cursor + duration) % 24;
      schedule.push({ start, end: end === 0 ? 24 : end, zone, activity });
      cursor += duration;
    }
    const agent: CrowdAgent = {
      id: `npc-${String(i).padStart(4, '0')}`,
      role: template.role, homeZone, workZone: template.workZone, schedule,
    };
    validateSchedule(agent);
    agents.push(agent);
  }
  return agents;
}

export class CrowdSchedule {
  private readonly agents = new Map<string, CrowdAgent>();

  constructor(agents: CrowdAgent[]) {
    for (const agent of agents) {
      validateSchedule(agent);
      if (this.agents.has(agent.id)) throw new RangeError(`duplicate crowd agent: ${agent.id}`);
      this.agents.set(agent.id, agent);
    }
  }

  static generate(seed: Seed, count: number): CrowdSchedule {
    return new CrowdSchedule(generateCrowd(seed, count));
  }

  get size(): number { return this.agents.size; }
  agentIds(): string[] { return [...this.agents.keys()].sort(); }

  private checkHour(hour: number): void {
    if (!(hour >= 0 && hour < 24)) throw new RangeError(`hour must be in [0, 24), got ${hour}`);
  }

  blockAt(agentId: string, hour: number): ScheduleBlock | undefined {
    this.checkHour(hour);
    const agent = this.agents.get(agentId);
    if (!agent) throw new RangeError(`unknown crowd agent: ${agentId}`);
    return agent.schedule.find((b) => blockCovers(b, hour));
  }

  locationAt(agentId: string, hour: number): string | undefined {
    return this.blockAt(agentId, hour)?.zone;
  }

  agentsAt(zone: string, hour: number): string[] {
    this.checkHour(hour);
    return this.agentIds().filter((id) => this.locationAt(id, hour) === zone);
  }

  /** Headcount per zone at an hour; sums to the crowd size for full schedules. */
  occupancyAt(hour: number): Record<string, number> {
    this.checkHour(hour);
    const out: Record<string, number> = {};
    for (const id of this.agents.keys()) {
      const zone = this.locationAt(id, hour);
      if (zone) out[zone] = (out[zone] ?? 0) + 1;
    }
    return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
  }

  /** Integer hour with the most agents in a zone (earliest hour wins ties). */
  peakHour(zone: string): { hour: number; count: number } {
    let best = { hour: 0, count: -1 };
    for (let hour = 0; hour < 24; hour++) {
      const count = this.agentsAt(zone, hour).length;
      if (count > best.count) best = { hour, count };
    }
    return best;
  }
}

/**
 * Ambient density curve for spawning background crowd: gaussian peaks at the
 * morning commute, midday market, and evening leisure, near-zero at night.
 * Returns a value in [0, peak].
 */
export function crowdDensityAt(hour: number, peak = 1): number {
  if (!(hour >= 0 && hour < 24)) throw new RangeError(`hour must be in [0, 24), got ${hour}`);
  requireFinite(peak, 'peak');
  if (peak < 0) throw new RangeError(`peak must be >= 0, got ${peak}`);
  const bump = (centre: number, width: number, height: number): number => {
    const d = Math.min(Math.abs(hour - centre), 24 - Math.abs(hour - centre));
    return height * Math.exp(-(d * d) / (2 * width * width));
  };
  const value = 0.03 + bump(8, 1.6, 0.75) + bump(13, 2.2, 0.9) + bump(19, 2.0, 0.65);
  return Math.min(peak, value * peak);
}

// ---------------------------------------------------------------------------
// Achievements
// ---------------------------------------------------------------------------

export interface AchievementDef {
  id: string;
  name: string;
  metric: string;
  threshold: number;
  hidden?: boolean;
}

export interface UnlockedAchievement { id: string; atTick: number }

export interface AchievementSnapshot {
  metrics: Record<string, number>;
  unlocked: UnlockedAchievement[];
}

export class AchievementTracker {
  private readonly defs = new Map<string, AchievementDef>();
  private readonly metrics = new Map<string, number>();
  private readonly unlocked = new Map<string, number>(); // id -> tick

  constructor(defs: AchievementDef[] = []) {
    for (const def of defs) this.register(def);
  }

  register(def: AchievementDef): void {
    if (!def.id) throw new RangeError('achievement id must be non-empty');
    if (!def.metric) throw new RangeError(`achievement ${def.id} metric must be non-empty`);
    if (this.defs.has(def.id)) throw new RangeError(`duplicate achievement: ${def.id}`);
    requireFinite(def.threshold, 'threshold');
    if (def.threshold <= 0)
      throw new RangeError(`achievement ${def.id} threshold must be positive, got ${def.threshold}`);
    this.defs.set(def.id, { ...def });
  }

  private checkUnlocks(metric: string, atTick: number): UnlockedAchievement[] {
    const value = this.metrics.get(metric) ?? 0;
    const newly: UnlockedAchievement[] = [];
    const candidates = [...this.defs.values()]
      .filter((d) => d.metric === metric && !this.unlocked.has(d.id) && value >= d.threshold)
      .sort((a, b) => a.threshold - b.threshold || a.id.localeCompare(b.id));
    for (const def of candidates) {
      this.unlocked.set(def.id, atTick);
      newly.push({ id: def.id, atTick });
    }
    return newly;
  }

  /** Add to a cumulative metric; returns achievements unlocked by this call. */
  record(metric: string, amount = 1, atTick = 0): UnlockedAchievement[] {
    requireFinite(amount, 'amount');
    if (amount < 0) throw new RangeError(`amount must be >= 0, got ${amount}`);
    this.metrics.set(metric, (this.metrics.get(metric) ?? 0) + amount);
    return this.checkUnlocks(metric, atTick);
  }

  /** Set a high-water metric (best combo, fastest clear inverted, ...). */
  setMetric(metric: string, value: number, atTick = 0): UnlockedAchievement[] {
    requireFinite(value, 'value');
    if (value <= (this.metrics.get(metric) ?? 0)) return [];
    this.metrics.set(metric, value);
    return this.checkUnlocks(metric, atTick);
  }

  metricValue(metric: string): number { return this.metrics.get(metric) ?? 0; }
  isUnlocked(id: string): boolean {
    if (!this.defs.has(id)) throw new RangeError(`unknown achievement: ${id}`);
    return this.unlocked.has(id);
  }

  progress(id: string): { current: number; threshold: number; ratio: number; unlocked: boolean } {
    const def = this.defs.get(id);
    if (!def) throw new RangeError(`unknown achievement: ${id}`);
    const current = this.metricValue(def.metric);
    return {
      current, threshold: def.threshold,
      ratio: Math.min(1, current / def.threshold),
      unlocked: this.unlocked.has(id),
    };
  }

  /** Definitions a UI may show: hidden ones stay secret until unlocked. */
  visible(): AchievementDef[] {
    return [...this.defs.values()]
      .filter((d) => !d.hidden || this.unlocked.has(d.id))
      .sort((a, b) => a.id.localeCompare(b.id));
  }

  unlockedList(): UnlockedAchievement[] {
    return [...this.unlocked.entries()]
      .map(([id, atTick]) => ({ id, atTick }))
      .sort((a, b) => a.atTick - b.atTick || a.id.localeCompare(b.id));
  }

  snapshot(): AchievementSnapshot {
    return {
      metrics: Object.fromEntries([...this.metrics.entries()].sort(([a], [b]) => a.localeCompare(b))),
      unlocked: this.unlockedList(),
    };
  }

  restore(snapshot: AchievementSnapshot): void {
    for (const entry of snapshot.unlocked)
      if (!this.defs.has(entry.id))
        throw new RangeError(`unknown achievement in snapshot: ${entry.id}`);
    this.metrics.clear();
    for (const [metric, value] of Object.entries(snapshot.metrics)) {
      requireFinite(value, `metrics[${metric}]`);
      this.metrics.set(metric, value);
    }
    this.unlocked.clear();
    for (const entry of snapshot.unlocked) this.unlocked.set(entry.id, entry.atTick);
  }
}

// ---------------------------------------------------------------------------
// Save version migration
// ---------------------------------------------------------------------------

export const CURRENT_SAVE_VERSION = 4;

export interface SaveSettings { difficulty: string; musicVolume: number }

export interface SaveV4 {
  version: 4;
  seed: number;
  player: { level: number; xp: number; gold: number };
  quests: { completed: string[]; active: Record<string, Record<string, number>> };
  factions: Record<string, number>;
  inventory: Record<string, number>;
  achievements: string[];
  settings: SaveSettings;
  playtimeSec: number;
  savedAtTick: number;
}

type AnyRecord = Record<string, unknown>;

function isRecord(value: unknown): value is AnyRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function corrupt(message: string): Error {
  return new Error(`corrupt save: ${message}`);
}

function numField(obj: AnyRecord, key: string, fallback: number, min = -Infinity): number {
  const value = obj[key];
  if (value === undefined) return fallback;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min)
    throw corrupt(`${key} must be a finite number >= ${min}, got ${JSON.stringify(value)}`);
  return value;
}

function stringArray(value: unknown, key: string): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.some((v) => typeof v !== 'string'))
    throw corrupt(`${key} must be an array of strings`);
  return [...new Set(value as string[])];
}

function numberRecord(value: unknown, key: string): Record<string, number> {
  if (value === undefined) return {};
  if (!isRecord(value)) throw corrupt(`${key} must be an object`);
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(value)) {
    if (typeof v !== 'number' || !Number.isFinite(v))
      throw corrupt(`${key}.${k} must be a finite number`);
    out[k] = v;
  }
  return out;
}

/**
 * Migration chain. Each step is a pure vN -> vN+1 transform; migrateSave runs
 * the chain from whatever version it is handed up to CURRENT_SAVE_VERSION.
 *   v1: flat {seed, level, gold, completedQuests}
 *   v2: player object, inventory, factions
 *   v3: achievements, settings, playtime
 *   v4: structured quests {completed, active}, savedAtTick
 */
function migrateV1toV2(save: AnyRecord): AnyRecord {
  return {
    version: 2,
    seed: numField(save, 'seed', 1),
    player: {
      level: numField(save, 'level', 1, 1),
      xp: 0,
      gold: numField(save, 'gold', 0, 0),
    },
    completedQuests: stringArray(save.completedQuests, 'completedQuests'),
    inventory: {},
    factions: {},
  };
}

function migrateV2toV3(save: AnyRecord): AnyRecord {
  if (!isRecord(save.player)) throw corrupt('player must be an object');
  return {
    ...save,
    version: 3,
    achievements: stringArray(save.achievements, 'achievements'),
    settings: isRecord(save.settings)
      ? {
          difficulty: typeof save.settings.difficulty === 'string' ? save.settings.difficulty : 'normal',
          musicVolume: numField(save.settings, 'musicVolume', 0.8, 0),
        }
      : { difficulty: 'normal', musicVolume: 0.8 },
    playtimeSec: numField(save, 'playtimeSec', 0, 0),
  };
}

function migrateV3toV4(save: AnyRecord): SaveV4 {
  if (!isRecord(save.player)) throw corrupt('player must be an object');
  const settings = isRecord(save.settings) ? save.settings : {};
  const activeRaw = isRecord(save.quests) ? save.quests.active : undefined;
  const active: Record<string, Record<string, number>> = {};
  if (activeRaw !== undefined) {
    if (!isRecord(activeRaw)) throw corrupt('quests.active must be an object');
    for (const [questId, progress] of Object.entries(activeRaw))
      active[questId] = numberRecord(progress, `quests.active.${questId}`);
  }
  const completed = isRecord(save.quests)
    ? stringArray(save.quests.completed, 'quests.completed')
    : stringArray(save.completedQuests, 'completedQuests');
  return {
    version: 4,
    seed: normalizeSeed(numField(save, 'seed', 1)),
    player: {
      level: Math.floor(numField(save.player, 'level', 1, 1)),
      xp: numField(save.player, 'xp', 0, 0),
      gold: numField(save.player, 'gold', 0, 0),
    },
    quests: { completed, active },
    factions: numberRecord(save.factions, 'factions'),
    inventory: numberRecord(save.inventory, 'inventory'),
    achievements: stringArray(save.achievements, 'achievements'),
    settings: {
      difficulty: typeof settings.difficulty === 'string' ? settings.difficulty : 'normal',
      musicVolume: Math.min(1, numField(settings, 'musicVolume', 0.8, 0)),
    },
    playtimeSec: numField(save, 'playtimeSec', 0, 0),
    savedAtTick: numField(save, 'savedAtTick', 0, 0),
  };
}

/**
 * Migrate any supported save to the current version. The input is deep-cloned
 * first and never mutated; unknown or future versions are rejected outright
 * rather than silently mangled.
 */
export function migrateSave(input: unknown): SaveV4 {
  if (!isRecord(input)) throw corrupt('save must be an object');
  const version = input.version;
  if (typeof version !== 'number' || !Number.isInteger(version))
    throw corrupt(`version must be an integer, got ${JSON.stringify(version)}`);
  if (version < 1 || version > CURRENT_SAVE_VERSION)
    throw new Error(`unsupported save version: ${version} (supported: 1..${CURRENT_SAVE_VERSION})`);
  let save: AnyRecord = JSON.parse(JSON.stringify(input)) as AnyRecord;
  if (version === 1) save = migrateV1toV2(save);
  if ((save.version as number) === 2) save = migrateV2toV3(save);
  // v3 and v4 both normalise through the final step (v4 is idempotent there).
  return migrateV3toV4(save);
}

export function createSave(seed: Seed, overrides: Partial<Omit<SaveV4, 'version' | 'seed'>> = {}): SaveV4 {
  return migrateSave({
    version: CURRENT_SAVE_VERSION,
    seed: normalizeSeed(seed),
    player: { level: 1, xp: 0, gold: 0 },
    quests: { completed: [], active: {} },
    factions: {}, inventory: {}, achievements: [],
    settings: { difficulty: 'normal', musicVolume: 0.8 },
    playtimeSec: 0, savedAtTick: 0,
    ...overrides,
  });
}

/** Canonical JSON: object keys sorted recursively, so checksums are stable. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (isRecord(value))
    return `{${Object.keys(value).sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(',')}}`;
  return JSON.stringify(value) ?? 'null';
}

export function saveChecksum(save: SaveV4): string {
  return hashString(canonicalJson(save)).toString(16).padStart(8, '0');
}

/** Serialise with a checksum envelope so tampering/corruption is detectable. */
export function serializeSave(save: SaveV4): string {
  const current = migrateSave(save);
  return JSON.stringify({
    format: 'aaa-save',
    checksum: saveChecksum(current),
    payload: current,
  });
}

/**
 * Parse a serialised save. Accepts the checksum envelope (verified) and, for
 * importing legacy files, a bare save object of any supported version.
 */
export function parseSave(text: string): SaveV4 {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw corrupt('not valid JSON');
  }
  if (isRecord(parsed) && parsed.format === 'aaa-save') {
    if (typeof parsed.checksum !== 'string' || !isRecord(parsed.payload))
      throw corrupt('envelope is missing checksum or payload');
    const save = migrateSave(parsed.payload);
    if (saveChecksum(save) !== parsed.checksum)
      throw corrupt('checksum mismatch (save was modified or damaged)');
    return save;
  }
  return migrateSave(parsed);
}

// ---------------------------------------------------------------------------
// Facade: one seeded content system wiring every subsystem together
// ---------------------------------------------------------------------------

export interface AaaContentOptions {
  seed: Seed;
  quests?: QuestDef[];
  factions?: FactionDef[];
  achievements?: AchievementDef[];
  recipes?: Recipe[];
  market?: MarketItemDef[];
  crowdSize?: number;
  loadRadius?: number;
}

export interface ClaimResult {
  rewards: QuestRewards;
  levelUps: number;
  unlocked: UnlockedAchievement[];
}

/**
 * The integrated system: quest completion pays gold/xp/items/reputation,
 * feeds achievements, and levels the player; the whole state round-trips
 * through the versioned save format.
 */
export class AaaContentSystem {
  readonly seed: number;
  readonly quests: QuestDirector;
  readonly factions: FactionReputation;
  readonly achievements: AchievementTracker;
  readonly crafting: CraftingSystem;
  readonly market: Market;
  readonly streamer: ZoneStreamer;
  readonly crowd: CrowdSchedule;
  inventory = new Inventory();
  readonly wallet: Wallet = { gold: 0 };
  level = 1;
  xp = 0;

  constructor(options: AaaContentOptions) {
    this.seed = normalizeSeed(options.seed);
    this.quests = new QuestDirector(options.quests ?? []);
    this.factions = new FactionReputation(options.factions ?? []);
    this.achievements = new AchievementTracker(options.achievements ?? []);
    this.crafting = new CraftingSystem(options.recipes ?? []);
    this.market = new Market(options.market ?? []);
    this.streamer = new ZoneStreamer({ seed: this.seed, loadRadius: options.loadRadius ?? 2 });
    this.crowd = CrowdSchedule.generate(this.seed, options.crowdSize ?? 60);
  }

  questContext(): QuestContext {
    return { level: this.level, reputation: this.factions };
  }

  dungeon(options: DungeonOptions = {}): Dungeon {
    return generateDungeon(this.seed, options);
  }

  loot(table: LootEntry[], rolls = 1, luck = 0): LootDrop[] {
    return rollLoot(table, this.seed, rolls, luck);
  }

  /** XP needed to go from `level` to `level + 1`. */
  static xpForLevel(level: number): number {
    requireInt(level, 'level', 1);
    return 100 * level;
  }

  gainXp(amount: number): number {
    requireFinite(amount, 'amount');
    if (amount < 0) throw new RangeError(`xp amount must be >= 0, got ${amount}`);
    this.xp += amount;
    let levelUps = 0;
    while (this.xp >= AaaContentSystem.xpForLevel(this.level)) {
      this.xp -= AaaContentSystem.xpForLevel(this.level);
      this.level++;
      levelUps++;
    }
    return levelUps;
  }

  /** Complete a ready quest and apply every reward to the live systems. */
  claimQuest(questId: string, atTick = 0): ClaimResult {
    const rewards = this.quests.complete(questId);
    this.wallet.gold += rewards.gold ?? 0;
    for (const [item, count] of Object.entries(rewards.items ?? {}))
      this.inventory.add(item, count);
    for (const [faction, delta] of Object.entries(rewards.reputation ?? {}))
      if (this.factions.has(faction)) this.factions.adjust(faction, delta);
    const levelUps = this.gainXp(rewards.xp ?? 0);
    const unlocked = [
      ...this.achievements.record('quests_completed', 1, atTick),
      ...this.achievements.setMetric('level', this.level, atTick),
    ];
    return { rewards, levelUps, unlocked };
  }

  toSave(savedAtTick = 0, playtimeSec = 0): SaveV4 {
    const questSnapshot = this.quests.snapshot();
    const active: Record<string, Record<string, number>> = {};
    for (const [id, state] of Object.entries(questSnapshot))
      if (state.status === 'active') active[id] = { ...state.progress };
    return createSave(this.seed, {
      player: { level: this.level, xp: this.xp, gold: this.wallet.gold },
      quests: { completed: this.quests.completedIds(), active },
      factions: this.factions.snapshot(),
      inventory: this.inventory.snapshot(),
      achievements: this.achievements.unlockedList().map((a) => a.id),
      playtimeSec,
      savedAtTick,
    });
  }

  /** Restore player-facing state from any supported save version. */
  loadSave(input: unknown): SaveV4 {
    const save = migrateSave(input);
    this.level = save.player.level;
    this.xp = save.player.xp;
    this.wallet.gold = save.player.gold;
    this.inventory = Inventory.fromSnapshot(save.inventory);
    // Only restore factions this build knows about; unknown ids are dropped
    // rather than crashing a save from a newer content pack.
    const knownFactions = Object.fromEntries(
      Object.entries(save.factions).filter(([id]) => this.factions.has(id)));
    this.factions.restore(knownFactions);
    const questSnapshot: QuestSnapshot = {};
    for (const id of save.quests.completed)
      questSnapshot[id] = { status: 'completed', progress: {}, completions: 1 };
    for (const [id, progress] of Object.entries(save.quests.active))
      questSnapshot[id] = { status: 'active', progress: { ...progress }, completions: 0 };
    const knownQuests = Object.fromEntries(
      Object.entries(questSnapshot).filter(([id]) => {
        try { this.quests.completions(id); return true; } catch { return false; }
      }));
    this.quests.restore(knownQuests);
    const achievementSnapshot = this.achievements.snapshot();
    achievementSnapshot.unlocked = save.achievements
      .filter((id) => {
        try { this.achievements.isUnlocked(id); return true; } catch { return false; }
      })
      .map((id) => ({ id, atTick: save.savedAtTick }));
    this.achievements.restore(achievementSnapshot);
    return save;
  }
}
