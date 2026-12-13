// world/citygen.ts - seeded procedural city district generator.
//
// One seed regenerates the whole district: a road grid graph whose
// intersections stay mutually reachable, city blocks subdivided into
// parcels, zoning that follows distance to the district center (with a
// seeded industrial sector at the edge), building heights that fall off
// with that same distance, named landmarks, and population / job
// estimates derived from the generated floor area. Zero asset files:
// the district is the math, regenerated on demand.
//
// Layout model:
//   - Intersections sit on a grid of (cols + 1) x (rows + 1) nodes.
//     Column widths and row depths vary deterministically around
//     `blockSize`, so blocks are not all clones, but every block stays
//     an axis-aligned rectangle between its four corner intersections,
//     inset by half the road width on each side.
//   - Roads are the graph edges between orthogonal neighbours. Lines
//     through the center (and every `arterialEvery` lines) are
//     arterials; the rest are local streets. A seeded fraction of the
//     local streets is then pruned (superblocks, pedestrianised
//     streets), but a street is only removed when a BFS over the
//     remaining graph still reaches every intersection, so the road
//     graph is connected by construction, not by hope.
//   - Each block is zoned by a distance-weighted draw, then subdivided
//     into parcels. A parcel carries its building (footprint, height,
//     floors) plus the residents and jobs that floor area supports.
//
// Coordinates are engine coordinates: x east, z south, y up (heights).
// All randomness flows from one Pcg32 stream consumed in a fixed
// order, so the same seed and options always produce a deep-equal
// district.

import { Pcg32 } from '../math/determinism.js';

/** The five zoning classes a block (and its parcels) can carry. */
export type ZoneType =
  | 'residential'
  | 'commercial'
  | 'industrial'
  | 'park'
  | 'civic';

export const ZONE_TYPES: readonly ZoneType[] = [
  'residential',
  'commercial',
  'industrial',
  'park',
  'civic',
];

/** Road hierarchy. Arterials are never pruned. */
export type RoadKind = 'arterial' | 'collector' | 'local';

export type LandmarkKind =
  | 'city-hall'
  | 'central-tower'
  | 'grand-park'
  | 'transit-hub'
  | 'museum';

export interface CityGenOptions {
  /** Generation seed. Default 1. */
  seed?: number;
  /** Blocks across (east-west). Integer >= 1. Default 8. */
  cols?: number;
  /** Blocks deep (north-south). Integer >= 1. Default 8. */
  rows?: number;
  /** Mean block pitch in metres (block + one road). Default 90. */
  blockSize?: number;
  /** Local street width in metres; arterials are wider. Default 14. */
  roadWidth?: number;
  /** Every Nth road line (plus the center lines) is an arterial. Default 4. */
  arterialEvery?: number;
  /**
   * Fraction (0..0.9) of prunable local streets to attempt to remove.
   * A street is only actually removed if the graph stays connected.
   * Default 0.18.
   */
  roadRemovalFraction?: number;
}

export interface Point2 {
  x: number;
  z: number;
}

export interface Bounds2 {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
}

export interface Intersection {
  id: number;
  col: number;
  row: number;
  x: number;
  z: number;
  /** Number of road segments meeting here (after pruning). */
  degree: number;
  /** True when an arterial passes through this intersection. */
  arterial: boolean;
}

export interface RoadSegment {
  id: number;
  from: number;
  to: number;
  orientation: 'east-west' | 'north-south';
  kind: RoadKind;
  /** Centreline length in metres. */
  length: number;
  width: number;
  lanes: number;
  speedKph: number;
}

export interface CityBlock {
  id: number;
  col: number;
  row: number;
  center: Point2;
  bounds: Bounds2;
  width: number;
  depth: number;
  area: number;
  zone: ZoneType;
  /** Metres from the district center to the block center. */
  distanceToCenter: number;
  /** distanceToCenter / center-to-corner distance, in [0, 1]. */
  normalizedDistance: number;
}

export interface Parcel {
  id: number;
  blockId: number;
  zone: ZoneType;
  center: Point2;
  bounds: Bounds2;
  width: number;
  depth: number;
  area: number;
  /** Footprint / parcel area, in [0, 1]. Zero for parks. */
  coverage: number;
  footprintArea: number;
  /** Building height in metres. Zero for parks (no building). */
  buildingHeight: number;
  floors: number;
  /** Gross floor area: footprintArea * floors. */
  floorArea: number;
  population: number;
  jobs: number;
}

export interface Building {
  id: number;
  parcelId: number;
  blockId: number;
  zone: ZoneType;
  center: Point2;
  /** Footprint rectangle, centred on the parcel. */
  width: number;
  depth: number;
  footprintArea: number;
  height: number;
  floors: number;
}

export interface Landmark {
  id: number;
  kind: LandmarkKind;
  name: string;
  position: Point2;
  /** Height of the landmark structure in metres (0 for the park). */
  height: number;
  blockId: number | null;
  parcelId: number | null;
  intersectionId: number | null;
}

export interface CityStats {
  totalArea: number;
  blockArea: number;
  roadLength: number;
  roadArea: number;
  intersectionCount: number;
  roadCount: number;
  blockCount: number;
  parcelCount: number;
  buildingCount: number;
  landmarkCount: number;
  population: number;
  jobs: number;
  /** jobs / population, or 0 when nobody lives here. */
  jobsPerResident: number;
  populationDensityPerKm2: number;
  averageBuildingHeight: number;
  maxBuildingHeight: number;
  zoneBlockCounts: Record<ZoneType, number>;
  zoneAreas: Record<ZoneType, number>;
}

export interface CityValidation {
  valid: boolean;
  connected: boolean;
  reachableIntersections: number;
  totalIntersections: number;
  unreachableIntersectionIds: number[];
  issues: string[];
}

export interface CityDistrict {
  seed: number;
  cols: number;
  rows: number;
  center: Point2;
  bounds: Bounds2;
  intersections: Intersection[];
  roads: RoadSegment[];
  blocks: CityBlock[];
  parcels: Parcel[];
  buildings: Building[];
  landmarks: Landmark[];
  stats: CityStats;
  validation: CityValidation;
}

// ---------------------------------------------------------------------------
// Zoning / height model constants
// ---------------------------------------------------------------------------

/** Hard height caps per zone, in metres. */
export const ZONE_HEIGHT_CAP: Record<ZoneType, number> = {
  residential: 60,
  commercial: 150,
  industrial: 24,
  park: 0,
  civic: 55,
};

/** Floor-to-floor height per zone, in metres. */
const FLOOR_HEIGHT: Record<ZoneType, number> = {
  residential: 3.1,
  commercial: 3.8,
  industrial: 5.0,
  park: 3.0,
  civic: 4.0,
};

/** Footprint coverage range [min, max] per zone. */
const COVERAGE: Record<ZoneType, [number, number]> = {
  residential: [0.35, 0.55],
  commercial: [0.55, 0.8],
  industrial: [0.45, 0.65],
  park: [0, 0],
  civic: [0.4, 0.6],
};

/** Gross floor area per resident / per job, in m^2. */
const M2_PER_RESIDENT = 38;
const M2_PER_JOB: Record<ZoneType, number> = {
  residential: 240, // home working / ground-floor services only
  commercial: 28,
  industrial: 55,
  park: 0, // park jobs scale with land area instead
  civic: 35,
};
const PARK_M2_PER_JOB = 9000;

const LANDMARK_NAMES: Record<LandmarkKind, readonly string[]> = {
  'city-hall': ['City Hall', 'Civic Hall', 'Municipal Hall', 'Town Hall'],
  'central-tower': [
    'Meridian Tower',
    'Central Spire',
    'Union Tower',
    'Apex Tower',
    'Crown Tower',
  ],
  'grand-park': [
    'Grand Park',
    'Central Green',
    'Founders Park',
    'Riverside Green',
    'Botanic Gardens',
  ],
  'transit-hub': [
    'Central Station',
    'Union Station',
    'Grand Central Hub',
    'Meridian Station',
  ],
  museum: [
    'Museum of the City',
    'Art Museum',
    'Science Museum',
    'History Museum',
  ],
};

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Building height for a zone at a normalized distance from the center.
 * `unit` is a [0, 1) random draw scaling the result within its band.
 * Pure and monotone non-increasing in distance for every built zone;
 * parks are always 0. This is the height law the generator applies.
 */
export function buildingHeightFor(
  zone: ZoneType,
  normalizedDistance: number,
  unit: number,
): number {
  const d = clamp01(normalizedDistance);
  const u = clamp01(unit);
  const falloff = 1 - d;
  let base: number;
  switch (zone) {
    case 'commercial':
      base = 14 + 118 * Math.pow(falloff, 2.2);
      break;
    case 'residential':
      base = 9 + 44 * falloff * falloff;
      break;
    case 'civic':
      base = 12 + 34 * falloff;
      break;
    case 'industrial':
      base = 7 + 11 * falloff;
      break;
    case 'park':
      return 0;
  }
  const height = base * (0.65 + 0.7 * u);
  return Math.min(height, ZONE_HEIGHT_CAP[zone]);
}

// ---------------------------------------------------------------------------
// Road graph helpers (BFS)
// ---------------------------------------------------------------------------

function adjacency(
  intersections: readonly Intersection[],
  roads: readonly RoadSegment[],
): Map<number, number[]> {
  const adj = new Map<number, number[]>();
  for (const node of intersections) adj.set(node.id, []);
  for (const road of roads) {
    adj.get(road.from)?.push(road.to);
    adj.get(road.to)?.push(road.from);
  }
  for (const list of adj.values()) list.sort((a, b) => a - b);
  return adj;
}

/** BFS reachable set from `startId` over the road graph. */
export function reachableIntersections(
  intersections: readonly Intersection[],
  roads: readonly RoadSegment[],
  startId = 0,
): Set<number> {
  const adj = adjacency(intersections, roads);
  const seen = new Set<number>();
  if (!adj.has(startId)) return seen;
  const queue = [startId];
  seen.add(startId);
  for (let head = 0; head < queue.length; head++) {
    for (const next of adj.get(queue[head]) ?? []) {
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen;
}

/** True when every intersection is reachable from every other (BFS). */
export function isRoadGraphConnected(
  intersections: readonly Intersection[],
  roads: readonly RoadSegment[],
): boolean {
  if (intersections.length === 0) return true;
  return (
    reachableIntersections(intersections, roads, intersections[0].id).size ===
    intersections.length
  );
}

/**
 * Shortest road path (fewest segments) between two intersections, as a
 * list of intersection ids including both ends, or null when no path
 * exists. Throws RangeError for unknown intersection ids.
 */
export function findRoadPath(
  city: Pick<CityDistrict, 'intersections' | 'roads'>,
  fromId: number,
  toId: number,
): number[] | null {
  const adj = adjacency(city.intersections, city.roads);
  if (!adj.has(fromId)) throw new RangeError(`unknown intersection ${fromId}`);
  if (!adj.has(toId)) throw new RangeError(`unknown intersection ${toId}`);
  if (fromId === toId) return [fromId];
  const parent = new Map<number, number>([[fromId, -1]]);
  const queue = [fromId];
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    for (const next of adj.get(current) ?? []) {
      if (parent.has(next)) continue;
      parent.set(next, current);
      if (next === toId) {
        const path = [toId];
        let step = current;
        while (step !== -1) {
          path.push(step);
          step = parent.get(step) ?? -1;
        }
        return path.reverse();
      }
      queue.push(next);
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

/**
 * Structural validation of a generated (or hand-built) district: road
 * connectivity by BFS, geometry containment, zone/height sanity, and
 * reference integrity. Returns a report; never throws on bad input
 * shapes beyond missing arrays.
 */
export function validateCityDistrict(
  city: Pick<
    CityDistrict,
    'bounds' | 'intersections' | 'roads' | 'blocks' | 'parcels' | 'landmarks'
  >,
): CityValidation {
  const issues: string[] = [];
  const nodeIds = new Set(city.intersections.map((n) => n.id));

  for (const road of city.roads) {
    if (!nodeIds.has(road.from) || !nodeIds.has(road.to)) {
      issues.push(`road ${road.id} references a missing intersection`);
    }
    if (road.from === road.to) issues.push(`road ${road.id} is a self-loop`);
    if (!(road.length > 0)) issues.push(`road ${road.id} has no length`);
  }

  const reachable =
    city.intersections.length === 0
      ? new Set<number>()
      : reachableIntersections(
          city.intersections,
          city.roads,
          city.intersections[0].id,
        );
  const unreachable = city.intersections
    .map((n) => n.id)
    .filter((id) => !reachable.has(id));
  if (unreachable.length > 0) {
    issues.push(
      `${unreachable.length} intersection(s) unreachable by road: ` +
        unreachable.join(', '),
    );
  }

  const blockById = new Map(city.blocks.map((b) => [b.id, b]));
  for (const block of city.blocks) {
    if (!ZONE_TYPES.includes(block.zone)) {
      issues.push(`block ${block.id} has unknown zone ${String(block.zone)}`);
    }
    if (
      block.bounds.minX < city.bounds.minX ||
      block.bounds.maxX > city.bounds.maxX ||
      block.bounds.minZ < city.bounds.minZ ||
      block.bounds.maxZ > city.bounds.maxZ
    ) {
      issues.push(`block ${block.id} escapes the district bounds`);
    }
  }

  const eps = 1e-9;
  for (const parcel of city.parcels) {
    const block = blockById.get(parcel.blockId);
    if (!block) {
      issues.push(`parcel ${parcel.id} references a missing block`);
      continue;
    }
    if (parcel.zone !== block.zone) {
      issues.push(`parcel ${parcel.id} zone differs from its block`);
    }
    if (
      parcel.bounds.minX < block.bounds.minX - eps ||
      parcel.bounds.maxX > block.bounds.maxX + eps ||
      parcel.bounds.minZ < block.bounds.minZ - eps ||
      parcel.bounds.maxZ > block.bounds.maxZ + eps
    ) {
      issues.push(`parcel ${parcel.id} escapes its block`);
    }
    if (parcel.buildingHeight < 0) {
      issues.push(`parcel ${parcel.id} has negative building height`);
    }
    if (parcel.buildingHeight > ZONE_HEIGHT_CAP[parcel.zone] + eps) {
      issues.push(`parcel ${parcel.id} exceeds its zone height cap`);
    }
    if (parcel.zone === 'park' && parcel.buildingHeight !== 0) {
      issues.push(`park parcel ${parcel.id} carries a building`);
    }
  }

  const parcelIds = new Set(city.parcels.map((p) => p.id));
  for (const landmark of city.landmarks) {
    if (landmark.parcelId !== null && !parcelIds.has(landmark.parcelId)) {
      issues.push(`landmark ${landmark.id} references a missing parcel`);
    }
    if (landmark.blockId !== null && !blockById.has(landmark.blockId)) {
      issues.push(`landmark ${landmark.id} references a missing block`);
    }
    if (
      landmark.intersectionId !== null &&
      !nodeIds.has(landmark.intersectionId)
    ) {
      issues.push(`landmark ${landmark.id} references a missing intersection`);
    }
  }

  return {
    valid: issues.length === 0,
    connected: unreachable.length === 0,
    reachableIntersections: reachable.size,
    totalIntersections: city.intersections.length,
    unreachableIntersectionIds: unreachable,
    issues,
  };
}

// ---------------------------------------------------------------------------
// Generator
// ---------------------------------------------------------------------------

function requireInt(name: string, value: number, min: number): number {
  if (!Number.isInteger(value) || value < min) {
    throw new RangeError(`${name} must be an integer >= ${min}, got ${value}`);
  }
  return value;
}

function requireFinite(name: string, value: number, minExclusive: number): number {
  if (!Number.isFinite(value) || value <= minExclusive) {
    throw new RangeError(`${name} must be > ${minExclusive}, got ${value}`);
  }
  return value;
}

/** Weighted zone draw for one block. */
function drawZone(
  rng: Pcg32,
  d: number,
  industrialAlignment: number,
): ZoneType {
  const falloff = 1 - d;
  const edge = clamp01((d - 0.5) / 0.5); // 0 in the core, 1 at the rim
  const weights: [ZoneType, number][] = [
    ['commercial', 2.9 * falloff * falloff + (d < 0.22 ? 1.0 : 0.04)],
    ['civic', d < 0.45 ? 1.1 * (1 - d / 0.45) + 0.22 : 0.1],
    ['residential', 0.55 + 1.8 * d],
    [
      'industrial',
      6.5 * edge * edge * Math.max(0, industrialAlignment) ** 2 + 0.03,
    ],
    ['park', 0.3],
  ];
  let total = 0;
  for (const [, w] of weights) total += w;
  let roll = rng.unit() * total;
  for (const [zone, w] of weights) {
    roll -= w;
    if (roll < 0) return zone;
  }
  return 'residential';
}

/**
 * Guarantee every zone appears at least once when the district has at
 * least five blocks, by converting the best-suited block for each
 * missing zone. Conversions never steal the sole block of another zone.
 */
function ensureAllZones(blocks: CityBlock[], industrialDir: Point2): void {
  if (blocks.length < ZONE_TYPES.length) return;
  const counts = new Map<ZoneType, number>();
  for (const b of blocks) counts.set(b.zone, (counts.get(b.zone) ?? 0) + 1);

  const score = (zone: ZoneType, b: CityBlock): number => {
    const d = b.normalizedDistance;
    switch (zone) {
      case 'commercial':
      case 'civic':
        return -d; // nearest the center
      case 'residential':
        return d; // farthest out
      case 'park':
        return -Math.abs(d - 0.55); // mid-ring green
      case 'industrial': {
        const len = Math.hypot(b.center.x, b.center.z) || 1;
        const align =
          (b.center.x / len) * industrialDir.x +
          (b.center.z / len) * industrialDir.z;
        return d + align; // rim, inside the industrial sector
      }
    }
  };

  for (const zone of ZONE_TYPES) {
    if ((counts.get(zone) ?? 0) > 0) continue;
    let best: CityBlock | null = null;
    let bestScore = -Infinity;
    for (const b of blocks) {
      if ((counts.get(b.zone) ?? 0) <= 1) continue; // keep sole providers
      const s = score(zone, b);
      if (s > bestScore) {
        bestScore = s;
        best = b;
      }
    }
    if (best) {
      counts.set(best.zone, (counts.get(best.zone) ?? 1) - 1);
      best.zone = zone;
      counts.set(zone, 1);
    }
  }
}

/** Parcel subdivision grid [cols, rows] for a block of the given zone. */
function parcelGrid(zone: ZoneType, rng: Pcg32): [number, number] {
  switch (zone) {
    case 'park':
    case 'civic':
      return [1, 1];
    case 'industrial':
      return rng.unit() < 0.5 ? [1, 2] : [2, 1];
    case 'commercial':
      return rng.unit() < 0.35 ? [1, 2] : [2, 2];
    case 'residential':
      return rng.unit() < 0.3 ? [2, 3] : [2, 2];
  }
}

function parcelPopulationJobs(parcel: Parcel): void {
  parcel.floorArea = parcel.footprintArea * parcel.floors;
  parcel.population =
    parcel.zone === 'residential'
      ? Math.round(parcel.floorArea / M2_PER_RESIDENT)
      : 0;
  parcel.jobs =
    parcel.zone === 'park'
      ? Math.round(parcel.area / PARK_M2_PER_JOB)
      : Math.round(parcel.floorArea / M2_PER_JOB[parcel.zone]);
}

/**
 * Generate a city district. Deterministic in (seed, options): the same
 * inputs always return a deep-equal district, and the road graph is
 * always connected (validated by BFS before returning).
 */
export function generateCityDistrict(
  options: CityGenOptions = {},
): CityDistrict {
  const seed = (options.seed ?? 1) >>> 0;
  const cols = requireInt('cols', options.cols ?? 8, 1);
  const rows = requireInt('rows', options.rows ?? 8, 1);
  const blockSize = requireFinite('blockSize', options.blockSize ?? 90, 10);
  const roadWidth = requireFinite('roadWidth', options.roadWidth ?? 14, 0);
  const arterialEvery = requireInt(
    'arterialEvery',
    options.arterialEvery ?? 4,
    1,
  );
  const removalFraction = options.roadRemovalFraction ?? 0.18;
  if (
    !Number.isFinite(removalFraction) ||
    removalFraction < 0 ||
    removalFraction > 0.9
  ) {
    throw new RangeError(
      `roadRemovalFraction must be in [0, 0.9], got ${removalFraction}`,
    );
  }
  if (roadWidth >= blockSize) {
    throw new RangeError('roadWidth must be smaller than blockSize');
  }

  const rng = new Pcg32(seed);

  // -- Grid geometry: variable column widths / row depths ---------------
  const colPitches: number[] = [];
  for (let c = 0; c < cols; c++) {
    colPitches.push(blockSize * (0.82 + 0.43 * rng.unit()));
  }
  const rowPitches: number[] = [];
  for (let r = 0; r < rows; r++) {
    rowPitches.push(blockSize * (0.82 + 0.43 * rng.unit()));
  }
  const totalWidth = colPitches.reduce((a, b) => a + b, 0);
  const totalDepth = rowPitches.reduce((a, b) => a + b, 0);

  // Intersection centreline coordinates, district centred on the origin.
  const xs: number[] = [-totalWidth / 2];
  for (const pitch of colPitches) xs.push(xs[xs.length - 1] + pitch);
  const zs: number[] = [-totalDepth / 2];
  for (const pitch of rowPitches) zs.push(zs[zs.length - 1] + pitch);

  const bounds: Bounds2 = {
    minX: xs[0],
    minZ: zs[0],
    maxX: xs[xs.length - 1],
    maxZ: zs[zs.length - 1],
  };
  const center: Point2 = { x: 0, z: 0 };
  const cornerDistance = Math.hypot(totalWidth / 2, totalDepth / 2) || 1;

  // -- Intersections ------------------------------------------------------
  const centerCol = Math.round(cols / 2);
  const centerRow = Math.round(rows / 2);
  const isArterialLine = (index: number, centerIndex: number): boolean =>
    index === centerIndex || index % arterialEvery === 0;

  const intersections: Intersection[] = [];
  const nodeId = (col: number, row: number): number =>
    row * (cols + 1) + col;
  for (let row = 0; row <= rows; row++) {
    for (let col = 0; col <= cols; col++) {
      intersections.push({
        id: nodeId(col, row),
        col,
        row,
        x: xs[col],
        z: zs[row],
        degree: 0,
        arterial:
          isArterialLine(col, centerCol) || isArterialLine(row, centerRow),
      });
    }
  }

  // -- Roads: full grid, then connectivity-preserving pruning ------------
  const roadSpec = (
    kind: RoadKind,
  ): { width: number; lanes: number; speedKph: number } => {
    switch (kind) {
      case 'arterial':
        return { width: roadWidth * 1.8, lanes: 6, speedKph: 60 };
      case 'collector':
        return { width: roadWidth * 1.35, lanes: 4, speedKph: 50 };
      case 'local':
        return { width: roadWidth, lanes: 2, speedKph: 30 };
    }
  };
  const lineKind = (index: number, centerIndex: number): RoadKind => {
    if (isArterialLine(index, centerIndex)) return 'arterial';
    if (index % 2 === 0) return 'collector';
    return 'local';
  };

  let roads: RoadSegment[] = [];
  let nextRoadId = 0;
  for (let row = 0; row <= rows; row++) {
    for (let col = 0; col < cols; col++) {
      const kind = lineKind(row, centerRow);
      roads.push({
        id: nextRoadId++,
        from: nodeId(col, row),
        to: nodeId(col + 1, row),
        orientation: 'east-west',
        kind,
        length: xs[col + 1] - xs[col],
        ...roadSpec(kind),
      });
    }
  }
  for (let col = 0; col <= cols; col++) {
    for (let row = 0; row < rows; row++) {
      const kind = lineKind(col, centerCol);
      roads.push({
        id: nextRoadId++,
        from: nodeId(col, row),
        to: nodeId(col, row + 1),
        orientation: 'north-south',
        kind,
        length: zs[row + 1] - zs[row],
        ...roadSpec(kind),
      });
    }
  }

  // Prune local streets in seeded order; a removal stands only when BFS
  // still reaches every intersection without it.
  const prunable = roads.filter((r) => r.kind === 'local');
  for (let i = prunable.length - 1; i > 0; i--) {
    const j = Math.floor(rng.unit() * (i + 1));
    [prunable[i], prunable[j]] = [prunable[j], prunable[i]];
  }
  const targetRemovals = Math.floor(prunable.length * removalFraction);
  let removed = 0;
  for (const candidate of prunable) {
    if (removed >= targetRemovals) break;
    const trial = roads.filter((r) => r.id !== candidate.id);
    if (isRoadGraphConnected(intersections, trial)) {
      roads = trial;
      removed++;
    }
  }
  roads.sort((a, b) => a.id - b.id);
  for (const road of roads) {
    intersections[road.from].degree++;
    intersections[road.to].degree++;
  }

  // -- Blocks and zoning ---------------------------------------------------
  const industrialAngle = rng.unit() * Math.PI * 2;
  const industrialDir: Point2 = {
    x: Math.cos(industrialAngle),
    z: Math.sin(industrialAngle),
  };

  const blocks: CityBlock[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const inset = roadWidth / 2;
      const blockBounds: Bounds2 = {
        minX: xs[col] + inset,
        maxX: xs[col + 1] - inset,
        minZ: zs[row] + inset,
        maxZ: zs[row + 1] - inset,
      };
      const width = blockBounds.maxX - blockBounds.minX;
      const depth = blockBounds.maxZ - blockBounds.minZ;
      const blockCenter: Point2 = {
        x: (blockBounds.minX + blockBounds.maxX) / 2,
        z: (blockBounds.minZ + blockBounds.maxZ) / 2,
      };
      const distance = Math.hypot(blockCenter.x, blockCenter.z);
      const normalized = clamp01(distance / cornerDistance);
      const alignment =
        distance > 0
          ? (blockCenter.x / distance) * industrialDir.x +
            (blockCenter.z / distance) * industrialDir.z
          : 0;
      blocks.push({
        id: row * cols + col,
        col,
        row,
        center: blockCenter,
        bounds: blockBounds,
        width,
        depth,
        area: width * depth,
        zone: drawZone(rng, normalized, alignment),
        distanceToCenter: distance,
        normalizedDistance: normalized,
      });
    }
  }
  ensureAllZones(blocks, industrialDir);

  // -- Parcels and buildings ------------------------------------------------
  const parcels: Parcel[] = [];
  for (const block of blocks) {
    const [pCols, pRows] = parcelGrid(block.zone, rng);
    const alley = 2; // metres between neighbouring parcels
    const cellW = block.width / pCols;
    const cellD = block.depth / pRows;
    for (let pr = 0; pr < pRows; pr++) {
      for (let pc = 0; pc < pCols; pc++) {
        const pBounds: Bounds2 = {
          minX: block.bounds.minX + pc * cellW + alley / 2,
          maxX: block.bounds.minX + (pc + 1) * cellW - alley / 2,
          minZ: block.bounds.minZ + pr * cellD + alley / 2,
          maxZ: block.bounds.minZ + (pr + 1) * cellD - alley / 2,
        };
        const width = pBounds.maxX - pBounds.minX;
        const depth = pBounds.maxZ - pBounds.minZ;
        const [covMin, covMax] = COVERAGE[block.zone];
        const coverage =
          block.zone === 'park' ? 0 : covMin + (covMax - covMin) * rng.unit();
        const height = buildingHeightFor(
          block.zone,
          block.normalizedDistance,
          rng.unit(),
        );
        const parcel: Parcel = {
          id: parcels.length,
          blockId: block.id,
          zone: block.zone,
          center: {
            x: (pBounds.minX + pBounds.maxX) / 2,
            z: (pBounds.minZ + pBounds.maxZ) / 2,
          },
          bounds: pBounds,
          width,
          depth,
          area: width * depth,
          coverage,
          footprintArea: width * depth * coverage,
          buildingHeight: height,
          floors:
            height > 0
              ? Math.max(1, Math.round(height / FLOOR_HEIGHT[block.zone]))
              : 0,
          floorArea: 0,
          population: 0,
          jobs: 0,
        };
        parcelPopulationJobs(parcel);
        parcels.push(parcel);
      }
    }
  }

  // -- Landmarks -------------------------------------------------------------
  const landmarks: Landmark[] = [];
  const pickName = (kind: LandmarkKind): string => {
    const names = LANDMARK_NAMES[kind];
    return names[Math.floor(rng.unit() * names.length) % names.length];
  };
  const parcelsOf = (zone: ZoneType): Parcel[] =>
    parcels.filter((p) => p.zone === zone);
  const blockOf = (parcel: Parcel): CityBlock => blocks[parcel.blockId];
  const addLandmark = (
    kind: LandmarkKind,
    position: Point2,
    height: number,
    blockId: number | null,
    parcelId: number | null,
    intersectionId: number | null,
  ): void => {
    landmarks.push({
      id: landmarks.length,
      kind,
      name: pickName(kind),
      position,
      height,
      blockId,
      parcelId,
      intersectionId,
    });
  };
  /** Raise a parcel's building to at least `minHeight` (within its cap). */
  const raiseBuilding = (parcel: Parcel, minHeight: number): void => {
    const target = Math.min(minHeight, ZONE_HEIGHT_CAP[parcel.zone]);
    if (parcel.buildingHeight >= target) return;
    parcel.buildingHeight = target;
    parcel.floors = Math.max(
      1,
      Math.round(target / FLOOR_HEIGHT[parcel.zone]),
    );
    parcelPopulationJobs(parcel);
  };

  // City hall: civic parcel nearest the center.
  const civicParcels = parcelsOf('civic');
  if (civicParcels.length > 0) {
    const hall = [...civicParcels].sort(
      (a, b) =>
        blockOf(a).distanceToCenter - blockOf(b).distanceToCenter ||
        a.id - b.id,
    )[0];
    raiseBuilding(hall, 26);
    addLandmark(
      'city-hall',
      { ...hall.center },
      hall.buildingHeight,
      hall.blockId,
      hall.id,
      null,
    );
  }

  // Central tower: the tallest commercial building in the district.
  const commercialParcels = parcelsOf('commercial');
  if (commercialParcels.length > 0) {
    const tower = [...commercialParcels].sort(
      (a, b) => b.buildingHeight - a.buildingHeight || a.id - b.id,
    )[0];
    addLandmark(
      'central-tower',
      { ...tower.center },
      tower.buildingHeight,
      tower.blockId,
      tower.id,
      null,
    );
  }

  // Grand park: the largest park block.
  const parkBlocks = blocks.filter((b) => b.zone === 'park');
  if (parkBlocks.length > 0) {
    const park = [...parkBlocks].sort(
      (a, b) => b.area - a.area || a.id - b.id,
    )[0];
    const parkParcel = parcels.find((p) => p.blockId === park.id) ?? null;
    addLandmark(
      'grand-park',
      { ...park.center },
      0,
      park.id,
      parkParcel ? parkParcel.id : null,
      null,
    );
  }

  // Transit hub: the intersection nearest the district center.
  const hub = [...intersections].sort(
    (a, b) =>
      Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z) || a.id - b.id,
  )[0];
  addLandmark(
    'transit-hub',
    { x: hub.x, z: hub.z },
    14,
    null,
    null,
    hub.id,
  );

  // Museum: a second civic parcel when one exists beyond city hall.
  if (civicParcels.length > 1) {
    const hallParcelId = landmarks.find((l) => l.kind === 'city-hall')
      ?.parcelId;
    const museum = [...civicParcels]
      .filter((p) => p.id !== hallParcelId)
      .sort((a, b) => b.area - a.area || a.id - b.id)[0];
    if (museum) {
      raiseBuilding(museum, 20);
      addLandmark(
        'museum',
        { ...museum.center },
        museum.buildingHeight,
        museum.blockId,
        museum.id,
        null,
      );
    }
  }

  // -- Buildings (derived view of built parcels) -----------------------------
  const buildings: Building[] = parcels
    .filter((p) => p.buildingHeight > 0)
    .map((p, i) => {
      const scale = Math.sqrt(p.coverage);
      return {
        id: i,
        parcelId: p.id,
        blockId: p.blockId,
        zone: p.zone,
        center: { ...p.center },
        width: p.width * scale,
        depth: p.depth * scale,
        footprintArea: p.footprintArea,
        height: p.buildingHeight,
        floors: p.floors,
      };
    });

  // -- Stats ------------------------------------------------------------------
  const zoneBlockCounts = Object.fromEntries(
    ZONE_TYPES.map((z) => [z, 0]),
  ) as Record<ZoneType, number>;
  const zoneAreas = Object.fromEntries(
    ZONE_TYPES.map((z) => [z, 0]),
  ) as Record<ZoneType, number>;
  for (const block of blocks) {
    zoneBlockCounts[block.zone]++;
    zoneAreas[block.zone] += block.area;
  }
  const population = parcels.reduce((sum, p) => sum + p.population, 0);
  const jobs = parcels.reduce((sum, p) => sum + p.jobs, 0);
  const totalArea = totalWidth * totalDepth;
  const stats: CityStats = {
    totalArea,
    blockArea: blocks.reduce((sum, b) => sum + b.area, 0),
    roadLength: roads.reduce((sum, r) => sum + r.length, 0),
    roadArea: roads.reduce((sum, r) => sum + r.length * r.width, 0),
    intersectionCount: intersections.length,
    roadCount: roads.length,
    blockCount: blocks.length,
    parcelCount: parcels.length,
    buildingCount: buildings.length,
    landmarkCount: landmarks.length,
    population,
    jobs,
    jobsPerResident: population > 0 ? jobs / population : 0,
    populationDensityPerKm2:
      totalArea > 0 ? population / (totalArea / 1_000_000) : 0,
    averageBuildingHeight:
      buildings.length > 0
        ? buildings.reduce((sum, b) => sum + b.height, 0) / buildings.length
        : 0,
    maxBuildingHeight: buildings.reduce(
      (max, b) => Math.max(max, b.height),
      0,
    ),
    zoneBlockCounts,
    zoneAreas,
  };

  const city: CityDistrict = {
    seed,
    cols,
    rows,
    center,
    bounds,
    intersections,
    roads,
    blocks,
    parcels,
    buildings,
    landmarks,
    stats,
    validation: { valid: false, connected: false, reachableIntersections: 0, totalIntersections: 0, unreachableIntersectionIds: [], issues: [] },
  };
  city.validation = validateCityDistrict(city);
  if (!city.validation.connected) {
    // Pruning only removes streets that keep BFS connectivity, so this
    // is unreachable unless the generator itself is broken. Fail loud.
    throw new Error(
      `citygen: road graph disconnected for seed ${seed}: ` +
        city.validation.issues.join('; '),
    );
  }
  return city;
}
