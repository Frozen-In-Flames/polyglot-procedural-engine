// Unit tests for world/citygen.ts: seeded procedural city districts.
// (a) determinism, (b) road-graph connectivity by independent BFS,
// (c) zoning, (d) height law, (e) landmarks, (f) population/jobs,
// (g) geometry containment, (h) pathfinding, (i) option validation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  generateCityDistrict,
  validateCityDistrict,
  isRoadGraphConnected,
  reachableIntersections,
  findRoadPath,
  buildingHeightFor,
  ZONE_TYPES,
  ZONE_HEIGHT_CAP,
  type CityDistrict,
} from '../src/world/citygen.js';

const SEED = 20261213;

/** Independent BFS over the road graph, written from the raw arrays. */
function bfsReachable(city: CityDistrict, start: number): Set<number> {
  const neighbours = new Map<number, number[]>();
  for (const node of city.intersections) neighbours.set(node.id, []);
  for (const road of city.roads) {
    neighbours.get(road.from)!.push(road.to);
    neighbours.get(road.to)!.push(road.from);
  }
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const next of neighbours.get(current)!) {
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen;
}

test('citygen: same seed and options -> deep-equal district', () => {
  const a = generateCityDistrict({ seed: SEED });
  const b = generateCityDistrict({ seed: SEED });
  assert.deepEqual(a, b);
  const c = generateCityDistrict({ seed: SEED + 1 });
  assert.notDeepEqual(a.blocks.map((x) => x.zone), c.blocks.map((x) => x.zone));
  // Defaults are stable too.
  assert.deepEqual(generateCityDistrict(), generateCityDistrict({ seed: 1 }));
});

test('citygen: every intersection is reachable by road (BFS)', () => {
  for (const seed of [1, 7, SEED, 99991]) {
    const city = generateCityDistrict({ seed, cols: 10, rows: 9 });
    assert.equal(city.intersections.length, 11 * 10);
    for (const start of [0, city.intersections.length - 1]) {
      assert.equal(
        bfsReachable(city, start).size,
        city.intersections.length,
        `seed ${seed} from ${start}`,
      );
    }
    assert.equal(isRoadGraphConnected(city.intersections, city.roads), true);
    assert.equal(
      reachableIntersections(city.intersections, city.roads).size,
      city.intersections.length,
    );
    assert.equal(city.validation.connected, true);
    assert.equal(city.validation.valid, true);
    assert.deepEqual(city.validation.issues, []);
    // Connected with >1 node means nobody is stranded at degree 0.
    for (const node of city.intersections) assert.ok(node.degree >= 1);
  }
});

test('citygen: street pruning removes local roads but keeps connectivity', () => {
  const full = generateCityDistrict({ seed: SEED, roadRemovalFraction: 0 });
  // Full 8x8-block grid: 9 lines x 8 segments in each direction.
  assert.equal(full.roads.length, 2 * 9 * 8);
  const pruned = generateCityDistrict({
    seed: SEED,
    roadRemovalFraction: 0.9,
  });
  assert.ok(pruned.roads.length < full.roads.length);
  assert.equal(bfsReachable(pruned, 0).size, pruned.intersections.length);
  // Arterials are never pruned.
  const arterialCount = (city: CityDistrict) =>
    city.roads.filter((r) => r.kind === 'arterial').length;
  assert.equal(arterialCount(pruned), arterialCount(full));
  assert.ok(arterialCount(full) > 0);
  for (const road of pruned.roads) {
    assert.ok(road.length > 0 && road.width > 0 && road.lanes >= 2);
  }
});

test('citygen: all five zones appear and parcels inherit block zoning', () => {
  for (const seed of [3, SEED, 424242]) {
    const city = generateCityDistrict({ seed });
    const zonesPresent = new Set(city.blocks.map((b) => b.zone));
    assert.deepEqual([...zonesPresent].sort(), [...ZONE_TYPES].sort());
    const counted = Object.values(city.stats.zoneBlockCounts).reduce(
      (a, b) => a + b,
      0,
    );
    assert.equal(counted, city.blocks.length);
    const blockById = new Map(city.blocks.map((b) => [b.id, b]));
    for (const parcel of city.parcels) {
      assert.equal(parcel.zone, blockById.get(parcel.blockId)!.zone);
    }
    // Zoning follows the center: commercial/civic sit closer in than
    // residential/industrial on average.
    const meanDistance = (zone: string) => {
      const blocks = city.blocks.filter((b) => b.zone === zone);
      return (
        blocks.reduce((s, b) => s + b.normalizedDistance, 0) / blocks.length
      );
    };
    assert.ok(meanDistance('commercial') < meanDistance('residential'));
    assert.ok(meanDistance('commercial') < meanDistance('industrial'));
  }
});

test('citygen: building heights fall with distance and respect zone caps', () => {
  // The height law itself, at a fixed random draw.
  for (const zone of ZONE_TYPES) {
    const near = buildingHeightFor(zone, 0, 0.5);
    const mid = buildingHeightFor(zone, 0.5, 0.5);
    const far = buildingHeightFor(zone, 1, 0.5);
    assert.ok(near >= mid && mid >= far, `${zone} monotone`);
    assert.ok(near <= ZONE_HEIGHT_CAP[zone], `${zone} cap`);
  }
  assert.equal(buildingHeightFor('park', 0, 0.99), 0);
  assert.ok(
    buildingHeightFor('commercial', 0, 0.5) >
      buildingHeightFor('residential', 0, 0.5),
  );
  assert.ok(
    buildingHeightFor('residential', 0, 0.5) >
      buildingHeightFor('industrial', 0, 0.5),
  );

  // And in a generated district.
  const city = generateCityDistrict({ seed: SEED, cols: 12, rows: 12 });
  for (const parcel of city.parcels) {
    assert.ok(parcel.buildingHeight >= 0);
    assert.ok(parcel.buildingHeight <= ZONE_HEIGHT_CAP[parcel.zone]);
    if (parcel.zone === 'park') {
      assert.equal(parcel.buildingHeight, 0);
      assert.equal(parcel.floors, 0);
    } else {
      assert.ok(parcel.buildingHeight > 0 && parcel.floors >= 1);
    }
  }
  const blockById = new Map(city.blocks.map((b) => [b.id, b]));
  const meanHeight = (parcels: typeof city.parcels) =>
    parcels.reduce((s, p) => s + p.buildingHeight, 0) / parcels.length;
  const inner = city.parcels.filter(
    (p) =>
      p.zone === 'commercial' &&
      blockById.get(p.blockId)!.normalizedDistance < 0.35,
  );
  const outer = city.parcels.filter(
    (p) =>
      p.zone === 'residential' &&
      blockById.get(p.blockId)!.normalizedDistance > 0.65,
  );
  assert.ok(inner.length > 0 && outer.length > 0);
  assert.ok(meanHeight(inner) > meanHeight(outer));
  assert.equal(
    city.stats.maxBuildingHeight,
    Math.max(...city.buildings.map((b) => b.height)),
  );
});

test('citygen: landmarks exist, are named, and reference real places', () => {
  const city = generateCityDistrict({ seed: SEED });
  const kinds = city.landmarks.map((l) => l.kind);
  for (const kind of ['city-hall', 'central-tower', 'grand-park', 'transit-hub']) {
    assert.ok(kinds.includes(kind as never), `missing ${kind}`);
  }
  assert.equal(new Set(kinds).size, kinds.length, 'landmark kinds unique');
  const parcelIds = new Set(city.parcels.map((p) => p.id));
  const blockIds = new Set(city.blocks.map((b) => b.id));
  const nodeIds = new Set(city.intersections.map((n) => n.id));
  for (const landmark of city.landmarks) {
    assert.ok(landmark.name.length > 0);
    assert.ok(landmark.position.x >= city.bounds.minX);
    assert.ok(landmark.position.x <= city.bounds.maxX);
    assert.ok(landmark.position.z >= city.bounds.minZ);
    assert.ok(landmark.position.z <= city.bounds.maxZ);
    if (landmark.parcelId !== null) assert.ok(parcelIds.has(landmark.parcelId));
    if (landmark.blockId !== null) assert.ok(blockIds.has(landmark.blockId));
    if (landmark.intersectionId !== null) {
      assert.ok(nodeIds.has(landmark.intersectionId));
    }
  }
  // The central tower really is the tallest commercial building.
  const tower = city.landmarks.find((l) => l.kind === 'central-tower')!;
  const tallestCommercial = Math.max(
    ...city.parcels
      .filter((p) => p.zone === 'commercial')
      .map((p) => p.buildingHeight),
  );
  assert.equal(tower.height, tallestCommercial);
  // City hall sits on a civic parcel; the grand park on a park block.
  const hall = city.landmarks.find((l) => l.kind === 'city-hall')!;
  assert.equal(city.parcels[hall.parcelId!].zone, 'civic');
  const park = city.landmarks.find((l) => l.kind === 'grand-park')!;
  assert.equal(city.blocks[park.blockId!].zone, 'park');
  assert.equal(park.height, 0);
});

test('citygen: population and job estimates sum from parcels', () => {
  const city = generateCityDistrict({ seed: SEED });
  assert.equal(
    city.stats.population,
    city.parcels.reduce((s, p) => s + p.population, 0),
  );
  assert.equal(
    city.stats.jobs,
    city.parcels.reduce((s, p) => s + p.jobs, 0),
  );
  assert.ok(city.stats.population > 0);
  assert.ok(city.stats.jobs > 0);
  assert.ok(city.stats.jobsPerResident > 0);
  assert.ok(city.stats.populationDensityPerKm2 > 0);
  // Residents live in residential parcels; commercial/industrial/civic
  // floor area is where the jobs are.
  for (const parcel of city.parcels) {
    if (parcel.zone !== 'residential') assert.equal(parcel.population, 0);
    if (parcel.zone === 'commercial' || parcel.zone === 'industrial') {
      assert.ok(parcel.jobs > 0, `${parcel.zone} parcel ${parcel.id} jobs`);
    }
    assert.equal(parcel.floorArea, parcel.footprintArea * parcel.floors);
  }
  // A bigger district houses and employs more people.
  const big = generateCityDistrict({ seed: SEED, cols: 16, rows: 16 });
  assert.ok(big.stats.population > city.stats.population);
  assert.ok(big.stats.jobs > city.stats.jobs);
});

test('citygen: geometry is contained and roads match their endpoints', () => {
  const city = generateCityDistrict({ seed: 77, cols: 7, rows: 5 });
  const nodeById = new Map(city.intersections.map((n) => [n.id, n]));
  for (const road of city.roads) {
    const a = nodeById.get(road.from)!;
    const b = nodeById.get(road.to)!;
    const expected = Math.hypot(b.x - a.x, b.z - a.z);
    assert.ok(Math.abs(road.length - expected) < 1e-9);
    if (road.orientation === 'east-west') assert.equal(a.z, b.z);
    else assert.equal(a.x, b.x);
  }
  for (const block of city.blocks) {
    assert.ok(block.bounds.minX >= city.bounds.minX);
    assert.ok(block.bounds.maxX <= city.bounds.maxX);
    assert.ok(block.bounds.minZ >= city.bounds.minZ);
    assert.ok(block.bounds.maxZ <= city.bounds.maxZ);
    assert.ok(block.normalizedDistance >= 0 && block.normalizedDistance <= 1);
  }
  const blockById = new Map(city.blocks.map((b) => [b.id, b]));
  for (const parcel of city.parcels) {
    const block = blockById.get(parcel.blockId)!;
    assert.ok(parcel.bounds.minX >= block.bounds.minX - 1e-9);
    assert.ok(parcel.bounds.maxX <= block.bounds.maxX + 1e-9);
    assert.ok(parcel.bounds.minZ >= block.bounds.minZ - 1e-9);
    assert.ok(parcel.bounds.maxZ <= block.bounds.maxZ + 1e-9);
    assert.ok(parcel.coverage >= 0 && parcel.coverage <= 1);
  }
  // Buildings are exactly the built parcels, footprint inside the parcel.
  const builtParcels = city.parcels.filter((p) => p.buildingHeight > 0);
  assert.equal(city.buildings.length, builtParcels.length);
  for (const building of city.buildings) {
    const parcel = city.parcels[building.parcelId];
    assert.equal(building.height, parcel.buildingHeight);
    assert.ok(building.width <= parcel.width + 1e-9);
    assert.ok(building.depth <= parcel.depth + 1e-9);
  }
});

test('citygen: road pathfinding returns a valid shortest route', () => {
  const city = generateCityDistrict({ seed: SEED });
  const last = city.intersections.length - 1;
  const path = findRoadPath(city, 0, last);
  assert.ok(path !== null && path.length >= 2);
  assert.equal(path[0], 0);
  assert.equal(path[path.length - 1], last);
  const edgeKeys = new Set(
    city.roads.flatMap((r) => [`${r.from}-${r.to}`, `${r.to}-${r.from}`]),
  );
  for (let i = 1; i < path.length; i++) {
    assert.ok(edgeKeys.has(`${path[i - 1]}-${path[i]}`), `step ${i} is a road`);
  }
  // No repeated intersections on a shortest path.
  assert.equal(new Set(path).size, path.length);
  assert.deepEqual(findRoadPath(city, 5, 5), [5]);
  assert.throws(() => findRoadPath(city, 0, 999999), RangeError);
  assert.throws(() => findRoadPath(city, -1, 0), RangeError);
});

test('citygen: validator catches a severed road graph', () => {
  const city = generateCityDistrict({ seed: SEED });
  const isolated = city.intersections[city.intersections.length - 1].id;
  const severed: CityDistrict = {
    ...city,
    roads: city.roads.filter((r) => r.from !== isolated && r.to !== isolated),
  };
  const report = validateCityDistrict(severed);
  assert.equal(report.connected, false);
  assert.equal(report.valid, false);
  assert.deepEqual(report.unreachableIntersectionIds, [isolated]);
  assert.equal(
    report.reachableIntersections,
    report.totalIntersections - 1,
  );
  assert.ok(report.issues.length > 0);
});

test('citygen: invalid options throw and tiny districts still generate', () => {
  assert.throws(() => generateCityDistrict({ cols: 0 }), RangeError);
  assert.throws(() => generateCityDistrict({ rows: 2.5 }), RangeError);
  assert.throws(() => generateCityDistrict({ blockSize: 5 }), RangeError);
  assert.throws(
    () => generateCityDistrict({ blockSize: 50, roadWidth: 50 }),
    RangeError,
  );
  assert.throws(
    () => generateCityDistrict({ roadRemovalFraction: 1.5 }),
    RangeError,
  );
  assert.throws(() => generateCityDistrict({ arterialEvery: 0 }), RangeError);

  const tiny = generateCityDistrict({ seed: 5, cols: 1, rows: 1 });
  assert.equal(tiny.blocks.length, 1);
  assert.equal(tiny.intersections.length, 4);
  assert.equal(bfsReachable(tiny, 0).size, 4);
  assert.equal(tiny.validation.valid, true);
  assert.ok(tiny.landmarks.some((l) => l.kind === 'transit-hub'));

  const small = generateCityDistrict({ seed: 5, cols: 3, rows: 3 });
  assert.equal(bfsReachable(small, 0).size, small.intersections.length);
  assert.equal(small.validation.valid, true);
});
