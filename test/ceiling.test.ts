// test/ceiling.test.ts - v3.17 rendering ceiling proofs.
//
// Deterministic throughout: fixed grids, a seeded LCG for ray
// directions, fixed frame-time sequences for the governor. No clocks,
// no Math.random.
//
// 1. Marching tetrahedra: sphere volume/area vs analytic, closed
//    2-manifold (0 boundary / 0 non-manifold edges, Euler = 2),
//    torus genus (Euler = 0), outward normals, determinism, empty.
// 2. BVH closest/any hit identical to brute force over seeded rays,
//    including axis-aligned rays and rays from inside the mesh.
// 3. GGX PBR: specular peak sharpens as roughness drops, metallic
//    tint, shadow kills direct light, AO occluded < open, NdotL <= 0.
// 4. ACES: 0 -> 0, monotonic, bounded in [0, 1], saturates.
// 5. Temporal: running mean is exact, EMA converges, history clamp
//    kills ghosting, Halton jitter deterministic and in range.
// 6. Governor: steps down under sustained overload to the floor,
//    steps up under sustained headroom to the ceiling, ignores a
//    single spike, does not oscillate at budget, respects cooldown.
// 7. Integration: extract -> BVH ray -> shadow + AO -> GGX -> ACES.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractSdfMesh, meshStats, buildBvh, raycastBvh, anyHitBvh,
  raycastBruteForce, shadePbr, shadowVisibility, ambientOcclusion,
  ggxDistribution, fresnelSchlick, acesTonemap, acesTonemapColor,
  linearToSrgb, TemporalAccumulator, haltonJitter, QualityGovernor,
  DEFAULT_QUALITY_LEVELS,
  type Mesh, type Sdf, type Vec3,
} from '../src/render/ceiling.js';

/** Seeded LCG: deterministic ray directions without Math.random. */
function makeRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const len = (v: Vec3): number => Math.hypot(v[0], v[1], v[2]);
const norm = (v: Vec3): Vec3 => {
  const l = len(v);
  return [v[0] / l, v[1] / l, v[2] / l];
};

const sphereSdf = (r: number): Sdf =>
  (p) => Math.hypot(p[0], p[1], p[2]) - r;

function sphereMesh(resolution = 28): Mesh {
  return extractSdfMesh(sphereSdf(1), {
    min: [-1.4, -1.4, -1.4], max: [1.4, 1.4, 1.4], resolution,
  });
}

// ---------------------------------------------------------- extraction

test('ceiling: sphere extraction volume/area match analytic, closed manifold', () => {
  const mesh = sphereMesh(28);
  const stats = meshStats(mesh);
  const volume = (4 / 3) * Math.PI;
  const area = 4 * Math.PI;
  console.log(
    `    sphere: tris=${mesh.triangleCount} verts=${mesh.vertexCount} ` +
    `vol=${stats.signedVolume.toFixed(4)} (analytic ${volume.toFixed(4)}) ` +
    `area=${stats.surfaceArea.toFixed(4)} (analytic ${area.toFixed(4)})`);
  assert.ok(mesh.triangleCount > 1000);
  assert.ok(Math.abs(stats.signedVolume - volume) / volume < 0.03,
    `volume ${stats.signedVolume} vs ${volume}`);
  assert.ok(Math.abs(stats.surfaceArea - area) / area < 0.03,
    `area ${stats.surfaceArea} vs ${area}`);
  // Closed-ish, in fact exactly closed: welded marching tetrahedra.
  assert.equal(stats.boundaryEdges, 0);
  assert.equal(stats.nonManifoldEdges, 0);
  assert.equal(stats.eulerCharacteristic, 2);
  // Vertices sit on the sphere (within a cell diagonal) and normals
  // point outward, roughly radial.
  const cell = 2.8 / 28;
  for (let v = 0; v < mesh.vertexCount; v++) {
    const p: Vec3 = [
      mesh.positions[v * 3], mesh.positions[v * 3 + 1], mesh.positions[v * 3 + 2],
    ];
    const n: Vec3 = [
      mesh.normals[v * 3], mesh.normals[v * 3 + 1], mesh.normals[v * 3 + 2],
    ];
    assert.ok(Math.abs(len(p) - 1) < cell, `vertex radius ${len(p)}`);
    assert.ok(Math.abs(len(n) - 1) < 1e-9, 'unit normal');
    const radial = norm(p);
    const alignment = n[0] * radial[0] + n[1] * radial[1] + n[2] * radial[2];
    assert.ok(alignment > 0.95, `normal alignment ${alignment}`);
  }
});

test('ceiling: torus extraction has genus 1 (Euler 0) and analytic volume', () => {
  const R = 0.7, r = 0.3;
  const torus: Sdf = (p) => {
    const q = Math.hypot(p[0], p[2]) - R;
    return Math.hypot(q, p[1]) - r;
  };
  const mesh = extractSdfMesh(torus, {
    min: [-1.15, -0.55, -1.15], max: [1.15, 0.55, 1.15],
    resolution: [40, 20, 40],
  });
  const stats = meshStats(mesh);
  const volume = 2 * Math.PI * Math.PI * R * r * r;
  console.log(
    `    torus: tris=${mesh.triangleCount} vol=${stats.signedVolume.toFixed(4)} ` +
    `(analytic ${volume.toFixed(4)}) euler=${stats.eulerCharacteristic}`);
  assert.equal(stats.boundaryEdges, 0);
  assert.equal(stats.nonManifoldEdges, 0);
  assert.equal(stats.eulerCharacteristic, 0);
  assert.ok(Math.abs(stats.signedVolume - volume) / volume < 0.05,
    `volume ${stats.signedVolume} vs ${volume}`);
});

test('ceiling: extraction is deterministic; empty and full fields are empty', () => {
  const a = sphereMesh(12);
  const b = sphereMesh(12);
  assert.deepEqual(Array.from(a.positions), Array.from(b.positions));
  assert.deepEqual(Array.from(a.indices), Array.from(b.indices));
  assert.deepEqual(Array.from(a.normals), Array.from(b.normals));

  const bounds = { min: [-1, -1, -1] as Vec3, max: [1, 1, 1] as Vec3, resolution: 8 };
  const empty = extractSdfMesh(() => 1, bounds); // all outside
  assert.equal(empty.triangleCount, 0);
  assert.equal(meshStats(empty).signedVolume, 0);
  const full = extractSdfMesh(() => -1, bounds); // all inside
  assert.equal(full.triangleCount, 0);
  assert.throws(
    () => extractSdfMesh(sphereSdf(1), { ...bounds, resolution: 0 }),
    RangeError);
});

// ------------------------------------------------------------------ BVH

test('ceiling: BVH closest hit matches brute force on seeded rays', () => {
  const mesh = sphereMesh(20);
  const bvh = buildBvh(mesh);
  assert.ok(bvh.nodes.length > 1 && bvh.nodes.length < mesh.triangleCount);
  const rng = makeRng(0xc0ffee);
  let hits = 0;
  let misses = 0;
  const check = (origin: Vec3, dir: Vec3, maxDist = Infinity): void => {
    const fast = raycastBvh(bvh, origin, dir, maxDist);
    const slow = raycastBruteForce(mesh, origin, dir, maxDist);
    assert.equal(fast === null, slow === null,
      `hit/miss mismatch origin=${origin} dir=${dir}`);
    assert.equal(anyHitBvh(bvh, origin, dir, maxDist), slow !== null,
      'anyHit mismatch');
    if (fast && slow) {
      hits++;
      assert.ok(Math.abs(fast.t - slow.t) < 1e-9,
        `t ${fast.t} vs ${slow.t}`);
      assert.equal(fast.triangleIndex, slow.triangleIndex);
      // Hit point lies on the unit sphere (within extraction error).
      assert.ok(Math.abs(len(fast.point) - 1) < 0.05);
      // Outward-wound face normal points away from the centre.
      const radial = norm(fast.point);
      const d = fast.normal[0] * radial[0] + fast.normal[1] * radial[1] +
        fast.normal[2] * radial[2];
      assert.ok(d > 0.8, `face normal radial alignment ${d}`);
    } else {
      misses++;
    }
  };

  // 600 rays from a shell aimed near the centre (mostly hits), some
  // with a finite maxDist cutting before/after the surface.
  for (let i = 0; i < 600; i++) {
    const z = 2 * rng() - 1;
    const phi = 2 * Math.PI * rng();
    const s = Math.sqrt(1 - z * z);
    const origin: Vec3 = [3 * s * Math.cos(phi), 3 * s * Math.sin(phi), 3 * z];
    const target: Vec3 = [1.6 * rng() - 0.8, 1.6 * rng() - 0.8, 1.6 * rng() - 0.8];
    const dir = norm([target[0] - origin[0], target[1] - origin[1], target[2] - origin[2]]);
    check(origin, dir, i % 3 === 0 ? 2.5 : Infinity);
  }
  // 100 rays from inside the sphere outward (back faces still hit).
  for (let i = 0; i < 100; i++) {
    const origin: Vec3 = [0.4 * rng() - 0.2, 0.4 * rng() - 0.2, 0.4 * rng() - 0.2];
    const dir = norm([2 * rng() - 1, 2 * rng() - 1, 2 * rng() - 1]);
    check(origin, dir);
  }
  // Axis-aligned rays (zero direction components) on a grid.
  for (let gx = -2; gx <= 2; gx++) {
    for (let gy = -2; gy <= 2; gy++) {
      check([gx * 0.4, gy * 0.4, 3], [0, 0, -1]);
      check([3, gx * 0.4, gy * 0.4], [-1, 0, 0]);
      check([gx * 0.4, 3, gy * 0.4], [0, -1, 0]);
    }
  }
  console.log(`    bvh vs brute: ${hits} hits, ${misses} misses, all identical`);
  assert.ok(hits > 400 && misses > 50, `hits=${hits} misses=${misses}`);
});

// ------------------------------------------------------------- GGX / PBR

test('ceiling: GGX peak sharpens as roughness drops; Fresnel bounds', () => {
  // D peaks at nDotH = 1 and the peak grows as alpha shrinks.
  assert.ok(ggxDistribution(1, 0.01) > ggxDistribution(1, 0.25));
  assert.ok(ggxDistribution(1, 0.25) > ggxDistribution(0.9, 0.25));
  // Schlick: F = F0 head-on, -> 1 at grazing.
  assert.deepEqual(fresnelSchlick(1, [0.04, 0.04, 0.04]), [0.04, 0.04, 0.04]);
  assert.deepEqual(fresnelSchlick(0, [0.04, 0.5, 1]), [1, 1, 1]);

  const shade = (roughness: number, lightDir: Vec3, metallic = 0,
    albedo: Vec3 = [0.8, 0.8, 0.8]): Vec3 => shadePbr({
    normal: [0, 0, 1],
    viewDirection: [0, 0, 1],
    material: { albedo, metallic, roughness },
    lights: [{ direction: lightDir, radiance: [3, 3, 3] }],
  });
  const aligned: Vec3 = [0, 0, 1]; // half-vector == normal
  const offAxis = norm([Math.sin(0.6), 0, Math.cos(0.6)]);
  const sharpRatio = shade(0.1, aligned)[0] / shade(0.1, offAxis)[0];
  const roughRatio = shade(0.9, aligned)[0] / shade(0.9, offAxis)[0];
  console.log(`    ggx peak/off-axis: rough=0.1 x${sharpRatio.toFixed(1)}, ` +
    `rough=0.9 x${roughRatio.toFixed(2)}`);
  assert.ok(sharpRatio > 10, `sharp ratio ${sharpRatio}`);
  assert.ok(roughRatio < sharpRatio && roughRatio > 1);

  // Metallic specular takes the albedo tint; dielectric stays neutral.
  const metal = shade(0.3, aligned, 1, [0.9, 0.2, 0.1]);
  const dielectric = shade(0.3, aligned, 0, [0.9, 0.2, 0.1]);
  assert.ok(metal[0] / metal[1] > dielectric[0] / dielectric[1],
    'metal tint stronger than dielectric');

  // Everything finite and non-negative across a parameter sweep.
  for (const roughness of [0, 0.05, 0.3, 0.7, 1]) {
    for (const metallic of [0, 0.5, 1]) {
      const c = shade(roughness, norm([0.4, 0.3, 0.8]), metallic);
      for (const channel of c) {
        assert.ok(Number.isFinite(channel) && channel >= 0);
      }
    }
  }
});

test('ceiling: shadow kills direct light; ambient scales with AO', () => {
  const base = {
    normal: [0, 1, 0] as Vec3,
    viewDirection: norm([0, 1, 1]),
    material: { albedo: [0.7, 0.5, 0.3] as Vec3, metallic: 0, roughness: 0.6 },
    ambient: [0.2, 0.2, 0.2] as Vec3,
  };
  const lit = shadePbr({
    ...base, ao: 1,
    lights: [{ direction: [0, 1, 0], radiance: [3, 3, 3], shadow: 1 }],
  });
  const shadowed = shadePbr({
    ...base, ao: 1,
    lights: [{ direction: [0, 1, 0], radiance: [3, 3, 3], shadow: 0 }],
  });
  const shadowedNoAo = shadePbr({
    ...base, ao: 0,
    lights: [{ direction: [0, 1, 0], radiance: [3, 3, 3], shadow: 0 }],
  });
  const backFacing = shadePbr({
    ...base, ao: 1,
    lights: [{ direction: [0, -1, 0], radiance: [3, 3, 3], shadow: 1 }],
  });
  for (let c = 0; c < 3; c++) {
    assert.ok(lit[c] > shadowed[c], 'lit brighter than shadowed');
    assert.ok(shadowed[c] > 0, 'ambient remains in shadow');
    assert.equal(shadowedNoAo[c], 0, 'shadow + no AO = black');
    assert.equal(backFacing[c], shadowed[c], 'back-facing light adds nothing');
  }
});

/** Thin slab floating above the origin: shadow + AO occluder. */
function slabBvh() {
  const slab: Sdf = (p) => {
    const d: Vec3 = [Math.abs(p[0]) - 0.8, Math.abs(p[1] - 0.5) - 0.05,
      Math.abs(p[2]) - 0.8];
    const outside = Math.hypot(
      Math.max(d[0], 0), Math.max(d[1], 0), Math.max(d[2], 0));
    return outside + Math.min(Math.max(d[0], d[1], d[2]), 0);
  };
  const mesh = extractSdfMesh(slab, {
    min: [-1, 0.3, -1], max: [1, 0.7, 1], resolution: [20, 8, 20],
  });
  return buildBvh(mesh);
}

test('ceiling: shadow visibility and AO respond to an occluder', () => {
  const bvh = slabBvh();
  const point: Vec3 = [0, 0, 0];
  const up: Vec3 = [0, 1, 0];
  assert.equal(shadowVisibility(bvh, point, up, [0, 1, 0]), 0,
    'slab blocks the overhead light');
  assert.equal(shadowVisibility(bvh, point, up, norm([1, 0.1, 0])), 1,
    'near-horizontal light clears the slab');
  // Distance-limited shadow: occluder beyond maxDist does not block.
  assert.equal(shadowVisibility(bvh, point, up, [0, 1, 0], 0.2), 1);

  const occluded = ambientOcclusion(bvh, point, up, { samples: 32, radius: 1 });
  const emptyMesh: Mesh = {
    positions: new Float64Array(0), normals: new Float64Array(0),
    indices: new Uint32Array(0), vertexCount: 0, triangleCount: 0,
  };
  const open = ambientOcclusion(buildBvh(emptyMesh), point, up,
    { samples: 32, radius: 1 });
  console.log(`    ao: occluded=${occluded.toFixed(3)} open=${open.toFixed(3)}`);
  assert.equal(open, 1);
  assert.ok(occluded < 0.75 && occluded >= 0, `occluded AO ${occluded}`);
  // Deterministic: same query, same value.
  assert.equal(
    ambientOcclusion(bvh, point, up, { samples: 32, radius: 1 }), occluded);
  assert.throws(() => ambientOcclusion(bvh, point, up, { samples: 0 }), RangeError);
});

// ------------------------------------------------------------------ ACES

test('ceiling: ACES tonemap bounds, monotonicity, saturation', () => {
  assert.equal(acesTonemap(0), 0);
  assert.equal(acesTonemap(-5), 0);
  let prev = 0;
  for (let i = 0; i <= 200; i++) {
    const x = Math.pow(10, -4 + (8 * i) / 200); // 1e-4 .. 1e4
    const y = acesTonemap(x);
    assert.ok(y >= 0 && y <= 1, `aces(${x}) = ${y} out of [0,1]`);
    assert.ok(y >= prev, `not monotonic at ${x}`);
    prev = y;
  }
  assert.ok(acesTonemap(1e6) > 0.999, 'saturates to 1');
  // Mid-grey lands in a sane filmic range, exposure brightens.
  const mid = acesTonemap(0.18);
  assert.ok(mid > 0.2 && mid < 0.35, `aces(0.18) = ${mid}`);
  const dark = acesTonemapColor([0.5, 0.25, 0.1], 0.5);
  const bright = acesTonemapColor([0.5, 0.25, 0.1], 2);
  for (let c = 0; c < 3; c++) {
    assert.ok(bright[c] > dark[c] && bright[c] <= 1 && dark[c] >= 0);
  }
  // sRGB transfer endpoints and monotonicity.
  assert.equal(linearToSrgb(0), 0);
  assert.ok(Math.abs(linearToSrgb(1) - 1) < 1e-12);
  assert.ok(linearToSrgb(0.5) > 0.5, 'gamma lifts midtones');
});

// --------------------------------------------------------------- temporal

test('ceiling: temporal running mean exact, EMA converges, clamp kills ghost', () => {
  // Running mean of 1, 2, 3, 4 is exactly 2.5.
  const acc = new TemporalAccumulator(2, 1);
  let out: Float64Array = new Float64Array(0);
  for (const v of [1, 2, 3, 4]) out = acc.accumulate(new Array(6).fill(v));
  assert.equal(acc.sampleCount, 4);
  for (const channel of out) assert.ok(Math.abs(channel - 2.5) < 1e-12);

  // Constant input is a fixed point of both modes.
  const constant = new TemporalAccumulator(3, 3);
  for (let i = 0; i < 10; i++) {
    out = constant.accumulate(new Array(27).fill(0.7), { alpha: 0.1 });
  }
  for (const channel of out) assert.ok(Math.abs(channel - 0.7) < 1e-12);

  // EMA from black toward white converges geometrically.
  const ema = new TemporalAccumulator(1, 1);
  ema.accumulate([0, 0, 0]);
  for (let i = 0; i < 100; i++) out = ema.accumulate([1, 1, 1], { alpha: 0.1 });
  assert.ok(Math.abs(out[0] - 1) < 1e-4, `ema ${out[0]}`);

  // Ghosting: history bright, scene goes dark. Unclamped EMA keeps
  // 90% of the ghost; neighborhood clamp removes it in one frame.
  const ghost = (clampHistory: boolean): number => {
    const a = new TemporalAccumulator(4, 4);
    a.accumulate(new Array(48).fill(1));
    return a.accumulate(new Array(48).fill(0),
      { alpha: 0.1, clampHistory })[0];
  };
  assert.ok(Math.abs(ghost(false) - 0.9) < 1e-12);
  assert.equal(ghost(true), 0);

  // Reset returns to the empty state; bad sizes are rejected.
  acc.reset();
  assert.equal(acc.sampleCount, 0);
  assert.deepEqual(Array.from(acc.peek()), new Array(6).fill(0));
  assert.throws(() => acc.accumulate([1, 2, 3]), RangeError);
  assert.throws(() => acc.accumulate(new Array(6).fill(0), { alpha: 0 }), RangeError);
  assert.throws(() => new TemporalAccumulator(0, 4), RangeError);
});

test('ceiling: Halton jitter deterministic, in range, low-discrepancy', () => {
  assert.deepEqual(haltonJitter(0), [0, 1 / 3 - 0.5]);
  assert.deepEqual(haltonJitter(1), [-0.25, 2 / 3 - 0.5]);
  const seen = new Set<string>();
  let sumX = 0, sumY = 0;
  for (let i = 0; i < 256; i++) {
    const [x, y] = haltonJitter(i);
    assert.ok(x >= -0.5 && x < 0.5 && y >= -0.5 && y < 0.5);
    seen.add(`${x},${y}`);
    sumX += x;
    sumY += y;
  }
  assert.equal(seen.size, 256, 'no repeats in 256 frames');
  assert.ok(Math.abs(sumX / 256) < 0.01 && Math.abs(sumY / 256) < 0.01,
    'jitter is centred');
});

// --------------------------------------------------------------- governor

test('ceiling: governor steps down under sustained overload to the floor', () => {
  const gov = new QualityGovernor({ budgetMs: 16.7 });
  const changeFrames: number[] = [];
  let last = gov.update(25);
  for (let frame = 1; frame < 400; frame++) {
    last = gov.update(25);
    if (last.changed) {
      assert.equal(last.direction, 'down');
      changeFrames.push(frame);
    }
  }
  console.log(`    governor down: changes at frames ${changeFrames.join(', ')}`);
  assert.equal(gov.levelIndex, DEFAULT_QUALITY_LEVELS.length - 1);
  assert.equal(gov.level.name, 'minimum');
  assert.equal(changeFrames.length, DEFAULT_QUALITY_LEVELS.length - 1,
    'one change per ladder step, then holds at the floor');
  for (let i = 1; i < changeFrames.length; i++) {
    assert.ok(changeFrames[i] - changeFrames[i - 1] >= 24,
      'cooldown respected between changes');
  }
});

test('ceiling: governor steps up under sustained headroom to the ceiling', () => {
  const gov = new QualityGovernor({
    budgetMs: 16.7, startIndex: DEFAULT_QUALITY_LEVELS.length - 1,
  });
  let changes = 0;
  for (let frame = 0; frame < 400; frame++) {
    const update = gov.update(6);
    if (update.changed) {
      changes++;
      assert.equal(update.direction, 'up');
    }
  }
  assert.equal(gov.levelIndex, 0);
  assert.equal(gov.level.name, 'ultra');
  assert.equal(changes, DEFAULT_QUALITY_LEVELS.length - 1);
});

test('ceiling: governor ignores spikes and does not oscillate at budget', () => {
  // One 100 ms spike inside an otherwise comfortable stream.
  const spiked = new QualityGovernor({ budgetMs: 16.7 });
  for (let i = 0; i < 30; i++) spiked.update(10);
  spiked.update(100);
  for (let i = 0; i < 60; i++) {
    assert.equal(spiked.update(10).changed, false);
  }
  assert.equal(spiked.levelIndex, 0);

  // Same spike as the very first frame (cold start) also cannot move it.
  const cold = new QualityGovernor({ budgetMs: 16.7 });
  assert.equal(cold.update(100).changed, false);
  for (let i = 0; i < 60; i++) {
    assert.equal(cold.update(10).changed, false);
  }
  assert.equal(cold.levelIndex, 0);

  // Exactly at budget, and alternating around it: hysteresis holds.
  const steady = new QualityGovernor({ budgetMs: 16.7, startIndex: 2 });
  for (let i = 0; i < 300; i++) {
    assert.equal(steady.update(16.7).changed, false);
  }
  const alternating = new QualityGovernor({ budgetMs: 16.7, startIndex: 2 });
  for (let i = 0; i < 300; i++) {
    assert.equal(alternating.update(i % 2 === 0 ? 15 : 18.4).changed, false);
  }
  assert.equal(steady.levelIndex, 2);
  assert.equal(alternating.levelIndex, 2);

  // Ladder sanity + validation.
  for (let i = 1; i < DEFAULT_QUALITY_LEVELS.length; i++) {
    assert.ok(DEFAULT_QUALITY_LEVELS[i].renderScale <
      DEFAULT_QUALITY_LEVELS[i - 1].renderScale);
    assert.ok(DEFAULT_QUALITY_LEVELS[i].aoSamples <=
      DEFAULT_QUALITY_LEVELS[i - 1].aoSamples);
  }
  assert.throws(() => new QualityGovernor({ budgetMs: 0 }), RangeError);
  assert.throws(() => new QualityGovernor({ startIndex: 99 }), RangeError);
  assert.throws(() => steady.update(-1), RangeError);
  assert.throws(() => steady.update(Number.NaN), RangeError);
});

test('ceiling: governor recovers after overload ends', () => {
  const gov = new QualityGovernor({ budgetMs: 16.7 });
  for (let i = 0; i < 200; i++) gov.update(25);
  const droppedTo = gov.levelIndex;
  assert.ok(droppedTo > 0, 'dropped under overload');
  for (let i = 0; i < 600; i++) gov.update(7);
  assert.equal(gov.levelIndex, 0, 'climbed back to ultra');
});

// ------------------------------------------------------------ integration

test('ceiling: end-to-end extract -> ray -> shadow/AO -> GGX -> ACES', () => {
  const mesh = sphereMesh(24);
  const bvh = buildBvh(mesh);
  const hit = raycastBvh(bvh, [0, 0, 3], [0, 0, -1]);
  assert.ok(hit);
  assert.ok(Math.abs(hit.t - 2) < 0.05, `hit t=${hit.t}, surface at 2`);

  const lightDir = norm([0.5, 0.8, 0.6]);
  const shadow = shadowVisibility(bvh, hit.point, hit.normal, lightDir);
  const ao = ambientOcclusion(bvh, hit.point, hit.normal,
    { samples: 16, radius: 0.5 });
  assert.equal(shadow, 1, 'convex sphere does not shadow its lit face');
  assert.ok(ao > 0.9, `convex surface AO near open: ${ao}`);

  const linear = shadePbr({
    normal: hit.normal,
    viewDirection: [0, 0, 1],
    material: { albedo: [0.8, 0.3, 0.2], metallic: 0.1, roughness: 0.35 },
    lights: [{ direction: lightDir, radiance: [3, 3, 3], shadow }],
    ambient: [0.15, 0.15, 0.15],
    ao,
  });
  const display = acesTonemapColor(linear, 1.2).map(linearToSrgb) as Vec3;
  console.log(`    integration: linear=[${linear.map((c) => c.toFixed(3))}] ` +
    `display=[${display.map((c) => c.toFixed(3))}] ao=${ao.toFixed(3)}`);
  for (let c = 0; c < 3; c++) {
    assert.ok(linear[c] > 0 && Number.isFinite(linear[c]));
    assert.ok(display[c] > 0 && display[c] <= 1);
  }
  assert.ok(display[0] > display[2], 'red albedo reads red');
});
