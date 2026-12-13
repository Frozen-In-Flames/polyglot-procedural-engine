// render/ceiling.ts - v3.17 rendering ceiling (CPU reference module).
//
// The top of the render stack, in one dependency-free deterministic
// module: SDF -> mesh extraction, accelerated ray queries against that
// mesh, physically based direct shading with shadows and ambient
// occlusion, filmic tonemapping, temporal accumulation, and a
// frame-budget quality governor that trades those costs against a
// millisecond budget. A GPU path can mirror these formulas; this module
// is the measurable reference they are checked against.
//
// Methods are classical public mathematics, implemented here from their
// definitions: marching tetrahedra over a 6-tetrahedron cube split,
// a median-split bounding volume hierarchy with slab ray/box tests and
// Moller-Trumbore ray/triangle tests, the GGX microfacet BRDF with
// height-correlated Smith masking-shadowing and Schlick Fresnel, the
// Narkowicz ACES filmic fit, Halton jitter with running-mean / EMA
// temporal accumulation and neighborhood history clamping, and an
// EMA + hysteresis + cooldown quality governor.
//
// Honest limits: single-scatter GGX (no multiple-scattering
// compensation), binary shadow visibility (no penumbra), hemisphere
// raycast AO (an approximation, not a bent-normal / visibility-cone
// solve), and extraction quality bounded by grid resolution.

export type Vec3 = [number, number, number];

/** Signed distance field: negative inside, positive outside. */
export type Sdf = (p: Vec3) => number;

// ---------------------------------------------------------------- vec3

const vAdd = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vSub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vScale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const vDot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vCross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const vLen = (a: Vec3): number => Math.sqrt(vDot(a, a));

/** Normalize, returning `fallback` for a (near-)zero vector. */
export function normalizeOr(v: Vec3, fallback: Vec3): Vec3 {
  const l = vLen(v);
  if (!(l > 1e-15) || !Number.isFinite(l)) return [...fallback] as Vec3;
  return vScale(v, 1 / l);
}

const clamp = (x: number, lo: number, hi: number): number =>
  x < lo ? lo : x > hi ? hi : x;

// ------------------------------------------------- SDF -> mesh extraction

export interface Mesh {
  /** Interleaved xyz vertex positions. */
  positions: Float64Array;
  /** Interleaved xyz unit vertex normals (SDF gradient, outward). */
  normals: Float64Array;
  /** Triangle corner indices, 3 per triangle, outward winding. */
  indices: Uint32Array;
  vertexCount: number;
  triangleCount: number;
}

export interface ExtractOptions {
  min: Vec3;
  max: Vec3;
  /** Grid cells per axis: one number for all axes, or [nx, ny, nz]. */
  resolution: number | [number, number, number];
  /** Isosurface level; 0 for a true SDF surface. Default 0. */
  iso?: number;
}

// Cube corners, index bits (x=1, y=2, z=4). The 6 tetrahedra all share
// the body diagonal 0-7, so every cube face is split along the same
// diagonal from both sides: neighbouring cubes agree on face
// triangulation and the extracted surface has no cracks.
const CUBE_CORNERS: ReadonlyArray<readonly [number, number, number]> = [
  [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
  [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
];
const CUBE_TETS: ReadonlyArray<readonly [number, number, number, number]> = [
  [0, 1, 3, 7], [0, 3, 2, 7], [0, 2, 6, 7],
  [0, 6, 4, 7], [0, 4, 5, 7], [0, 5, 1, 7],
];

/**
 * Extract the iso surface of an SDF as a welded triangle mesh by
 * marching tetrahedra. Vertices on a grid edge (including tet
 * diagonals) are shared through an edge cache keyed by the unordered
 * pair of grid-node ids, so a surface that closes inside the bounds
 * extracts as a closed 2-manifold (every edge in exactly 2 triangles).
 * Vertex normals come from the SDF gradient (central differences).
 */
export function extractSdfMesh(sdf: Sdf, opts: ExtractOptions): Mesh {
  const iso = opts.iso ?? 0;
  const res = typeof opts.resolution === 'number'
    ? [opts.resolution, opts.resolution, opts.resolution] as const
    : opts.resolution;
  const [nx, ny, nz] = res;
  for (let a = 0; a < 3; a++) {
    if (!Number.isInteger(res[a]) || res[a] < 1) {
      throw new RangeError(`resolution[${a}] must be a positive integer`);
    }
    if (!(opts.max[a] > opts.min[a])) {
      throw new RangeError(`max[${a}] must exceed min[${a}]`);
    }
  }
  const cell: Vec3 = [
    (opts.max[0] - opts.min[0]) / nx,
    (opts.max[1] - opts.min[1]) / ny,
    (opts.max[2] - opts.min[2]) / nz,
  ];
  const nodePos = (i: number, j: number, k: number): Vec3 => [
    opts.min[0] + i * cell[0],
    opts.min[1] + j * cell[1],
    opts.min[2] + k * cell[2],
  ];
  const nodeId = (i: number, j: number, k: number): number =>
    (k * (ny + 1) + j) * (nx + 1) + i;

  // Sample the field once on the grid.
  const values = new Float64Array((nx + 1) * (ny + 1) * (nz + 1));
  for (let k = 0; k <= nz; k++) {
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        values[nodeId(i, j, k)] = sdf(nodePos(i, j, k));
      }
    }
  }

  const positions: number[] = [];
  const indices: number[] = [];
  const edgeVertex = new Map<string, number>();

  // Welded vertex where the iso surface crosses grid edge a-b.
  const crossing = (
    idA: number, posA: Vec3, valA: number,
    idB: number, posB: Vec3, valB: number,
  ): number => {
    const key = idA < idB ? `${idA}_${idB}` : `${idB}_${idA}`;
    const cached = edgeVertex.get(key);
    if (cached !== undefined) return cached;
    // Signs differ across the edge, so valB - valA is never zero here.
    const t = clamp((iso - valA) / (valB - valA), 0, 1);
    const idx = positions.length / 3;
    positions.push(
      posA[0] + (posB[0] - posA[0]) * t,
      posA[1] + (posB[1] - posA[1]) * t,
      posA[2] + (posB[2] - posA[2]) * t,
    );
    edgeVertex.set(key, idx);
    return idx;
  };

  const vertexAt = (idx: number): Vec3 => [
    positions[idx * 3], positions[idx * 3 + 1], positions[idx * 3 + 2],
  ];

  // Emit one triangle, flipping winding so its normal points away from
  // the inside region (outward, toward increasing field value).
  const emitTri = (a: number, b: number, c: number, insideCentroid: Vec3): void => {
    const pa = vertexAt(a), pb = vertexAt(b), pc = vertexAt(c);
    const normal = vCross(vSub(pb, pa), vSub(pc, pa));
    const centroid = vScale(vAdd(vAdd(pa, pb), pc), 1 / 3);
    if (vDot(normal, vSub(centroid, insideCentroid)) < 0) {
      indices.push(a, c, b);
    } else {
      indices.push(a, b, c);
    }
  };

  interface Corner { id: number; pos: Vec3; val: number }
  const marchTet = (tet: Corner[]): void => {
    const inside = tet.filter((c) => c.val < iso);
    const outside = tet.filter((c) => c.val >= iso);
    if (inside.length === 0 || outside.length === 0) return;
    const insideCentroid = inside
      .reduce<Vec3>((s, c) => vAdd(s, c.pos), [0, 0, 0]);
    const ic = vScale(insideCentroid, 1 / inside.length);
    const cross = (a: Corner, b: Corner): number =>
      crossing(a.id, a.pos, a.val, b.id, b.pos, b.val);
    if (inside.length === 1 || inside.length === 3) {
      // One corner on its own side: a single triangle on the three
      // edges from that corner to the other side.
      const lone = inside.length === 1 ? inside[0] : outside[0];
      const rest = inside.length === 1 ? outside : inside;
      emitTri(cross(lone, rest[0]), cross(lone, rest[1]), cross(lone, rest[2]), ic);
    } else {
      // 2 inside (a, b), 2 outside (c, d): quad a-c, a-d, b-d, b-c in
      // cycle order, split on the a-c / b-d diagonal. Both triangles
      // are oriented by the same outward test.
      const [a, b] = inside;
      const [c, d] = outside;
      const ac = cross(a, c), ad = cross(a, d), bd = cross(b, d), bc = cross(b, c);
      emitTri(ac, ad, bd, ic);
      emitTri(ac, bd, bc, ic);
    }
  };

  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const corners: Corner[] = CUBE_CORNERS.map(([di, dj, dk]) => ({
          id: nodeId(i + di, j + dj, k + dk),
          pos: nodePos(i + di, j + dj, k + dk),
          val: values[nodeId(i + di, j + dj, k + dk)],
        }));
        for (const tet of CUBE_TETS) {
          marchTet([corners[tet[0]], corners[tet[1]], corners[tet[2]], corners[tet[3]]]);
        }
      }
    }
  }

  // Vertex normals from the SDF gradient; fall back to +Y where the
  // gradient vanishes (e.g. a constant field at the iso level).
  const vertexCount = positions.length / 3;
  const normals = new Float64Array(positions.length);
  const eps = Math.min(cell[0], cell[1], cell[2]) * 1e-3;
  for (let v = 0; v < vertexCount; v++) {
    const p = vertexAt(v);
    const grad: Vec3 = [
      sdf([p[0] + eps, p[1], p[2]]) - sdf([p[0] - eps, p[1], p[2]]),
      sdf([p[0], p[1] + eps, p[2]]) - sdf([p[0], p[1] - eps, p[2]]),
      sdf([p[0], p[1], p[2] + eps]) - sdf([p[0], p[1], p[2] - eps]),
    ];
    const n = normalizeOr(grad, [0, 1, 0]);
    normals[v * 3] = n[0];
    normals[v * 3 + 1] = n[1];
    normals[v * 3 + 2] = n[2];
  }

  return {
    positions: Float64Array.from(positions),
    normals,
    indices: Uint32Array.from(indices),
    vertexCount,
    triangleCount: indices.length / 3,
  };
}

export interface MeshStats {
  /** Signed volume enclosed (positive for outward winding). */
  signedVolume: number;
  surfaceArea: number;
  /** Undirected edges shared by exactly 1 triangle (holes / rim). */
  boundaryEdges: number;
  /** Undirected edges shared by 3+ triangles. */
  nonManifoldEdges: number;
  /** V - E + F; 2 for a closed genus-0 mesh, 0 for a torus. */
  eulerCharacteristic: number;
}

/** Geometric and topological audit of a mesh. */
export function meshStats(mesh: Mesh): MeshStats {
  const p = (idx: number): Vec3 => [
    mesh.positions[idx * 3], mesh.positions[idx * 3 + 1], mesh.positions[idx * 3 + 2],
  ];
  let signedVolume = 0;
  let surfaceArea = 0;
  const edgeUse = new Map<string, number>();
  const countEdge = (a: number, b: number): void => {
    const key = a < b ? `${a}_${b}` : `${b}_${a}`;
    edgeUse.set(key, (edgeUse.get(key) ?? 0) + 1);
  };
  for (let t = 0; t < mesh.triangleCount; t++) {
    const a = mesh.indices[t * 3], b = mesh.indices[t * 3 + 1], c = mesh.indices[t * 3 + 2];
    const pa = p(a), pb = p(b), pc = p(c);
    signedVolume += vDot(pa, vCross(pb, pc)) / 6;
    surfaceArea += vLen(vCross(vSub(pb, pa), vSub(pc, pa))) / 2;
    countEdge(a, b);
    countEdge(b, c);
    countEdge(c, a);
  }
  let boundaryEdges = 0;
  let nonManifoldEdges = 0;
  for (const use of edgeUse.values()) {
    if (use === 1) boundaryEdges++;
    else if (use > 2) nonManifoldEdges++;
  }
  return {
    signedVolume,
    surfaceArea,
    boundaryEdges,
    nonManifoldEdges,
    eulerCharacteristic: mesh.vertexCount - edgeUse.size + mesh.triangleCount,
  };
}

// ------------------------------------------------------------------- BVH

export interface RayHit {
  /** Distance along the ray (direction need not be unit; t is in
   *  units of the direction vector). */
  t: number;
  triangleIndex: number;
  /** Barycentric coordinates: hit = (1-u-v)*a + u*b + v*c. */
  u: number;
  v: number;
  point: Vec3;
  /** Geometric face normal as wound (not flipped toward the ray). */
  normal: Vec3;
}

interface BvhNode {
  min: Vec3;
  max: Vec3;
  /** Child node indices; left < 0 marks a leaf. */
  left: number;
  right: number;
  /** Leaf: slice [start, start+count) of the triangle order array. */
  start: number;
  count: number;
}

export interface Bvh {
  mesh: Mesh;
  nodes: BvhNode[];
  /** Triangle indices permuted so each leaf owns a contiguous slice. */
  order: number[];
  leafSize: number;
}

/**
 * Build a median-split BVH over a mesh's triangles. Deterministic:
 * splits choose the longest centroid axis and sort by centroid with
 * triangle index as tie-break, so the same mesh always builds the
 * same tree.
 */
export function buildBvh(mesh: Mesh, leafSize = 4): Bvh {
  if (!Number.isInteger(leafSize) || leafSize < 1) {
    throw new RangeError('leafSize must be a positive integer');
  }
  const triCount = mesh.triangleCount;
  const centroids: Vec3[] = new Array(triCount);
  const triMin: Vec3[] = new Array(triCount);
  const triMax: Vec3[] = new Array(triCount);
  for (let t = 0; t < triCount; t++) {
    const pts = [0, 1, 2].map((s) => {
      const idx = mesh.indices[t * 3 + s];
      return [
        mesh.positions[idx * 3],
        mesh.positions[idx * 3 + 1],
        mesh.positions[idx * 3 + 2],
      ] as Vec3;
    });
    centroids[t] = vScale(vAdd(vAdd(pts[0], pts[1]), pts[2]), 1 / 3);
    triMin[t] = [
      Math.min(pts[0][0], pts[1][0], pts[2][0]),
      Math.min(pts[0][1], pts[1][1], pts[2][1]),
      Math.min(pts[0][2], pts[1][2], pts[2][2]),
    ];
    triMax[t] = [
      Math.max(pts[0][0], pts[1][0], pts[2][0]),
      Math.max(pts[0][1], pts[1][1], pts[2][1]),
      Math.max(pts[0][2], pts[1][2], pts[2][2]),
    ];
  }

  const order = Array.from({ length: triCount }, (_, i) => i);
  const nodes: BvhNode[] = [];

  const build = (start: number, end: number): number => {
    const nodeIndex = nodes.length;
    const node: BvhNode = {
      min: [Infinity, Infinity, Infinity],
      max: [-Infinity, -Infinity, -Infinity],
      left: -1, right: -1, start, count: end - start,
    };
    nodes.push(node);
    const cMin: Vec3 = [Infinity, Infinity, Infinity];
    const cMax: Vec3 = [-Infinity, -Infinity, -Infinity];
    for (let s = start; s < end; s++) {
      const t = order[s];
      for (let a = 0; a < 3; a++) {
        node.min[a] = Math.min(node.min[a], triMin[t][a]);
        node.max[a] = Math.max(node.max[a], triMax[t][a]);
        cMin[a] = Math.min(cMin[a], centroids[t][a]);
        cMax[a] = Math.max(cMax[a], centroids[t][a]);
      }
    }
    const count = end - start;
    if (count <= leafSize) return nodeIndex;
    // Longest centroid axis; degenerate (all centroids equal) -> leaf.
    let axis = 0;
    for (let a = 1; a < 3; a++) {
      if (cMax[a] - cMin[a] > cMax[axis] - cMin[axis]) axis = a;
    }
    if (!(cMax[axis] - cMin[axis] > 0)) return nodeIndex;
    const segment = order.slice(start, end).sort((x, y) => {
      const d = centroids[x][axis] - centroids[y][axis];
      return d !== 0 ? d : x - y;
    });
    for (let s = 0; s < segment.length; s++) order[start + s] = segment[s];
    const mid = start + Math.floor(count / 2);
    node.left = build(start, mid);
    node.right = build(mid, end);
    node.count = 0;
    return nodeIndex;
  };

  if (triCount > 0) build(0, triCount);
  return { mesh, nodes, order, leafSize };
}

/** Moller-Trumbore, double-sided. Returns [t, u, v] or null. */
function intersectTriangle(
  mesh: Mesh, tri: number, origin: Vec3, dir: Vec3,
): [number, number, number] | null {
  const idx = [0, 1, 2].map((s) => mesh.indices[tri * 3 + s]);
  const a: Vec3 = [
    mesh.positions[idx[0] * 3], mesh.positions[idx[0] * 3 + 1], mesh.positions[idx[0] * 3 + 2],
  ];
  const b: Vec3 = [
    mesh.positions[idx[1] * 3], mesh.positions[idx[1] * 3 + 1], mesh.positions[idx[1] * 3 + 2],
  ];
  const c: Vec3 = [
    mesh.positions[idx[2] * 3], mesh.positions[idx[2] * 3 + 1], mesh.positions[idx[2] * 3 + 2],
  ];
  const e1 = vSub(b, a);
  const e2 = vSub(c, a);
  const pvec = vCross(dir, e2);
  const det = vDot(e1, pvec);
  if (Math.abs(det) < 1e-14) return null; // ray parallel to triangle
  const invDet = 1 / det;
  const tvec = vSub(origin, a);
  const u = vDot(tvec, pvec) * invDet;
  // Small barycentric tolerance so rays through a shared edge register
  // on at least one of the two triangles instead of leaking between.
  if (u < -1e-9 || u > 1 + 1e-9) return null;
  const qvec = vCross(tvec, e1);
  const v = vDot(dir, qvec) * invDet;
  if (v < -1e-9 || u + v > 1 + 1e-9) return null;
  const t = vDot(e2, qvec) * invDet;
  if (!(t >= 0)) return null;
  return [t, u, v];
}

function makeHit(mesh: Mesh, tri: number, origin: Vec3, dir: Vec3,
  hit: [number, number, number]): RayHit {
  const [t, u, v] = hit;
  const pts = [0, 1, 2].map((s) => {
    const idx = mesh.indices[tri * 3 + s];
    return [
      mesh.positions[idx * 3],
      mesh.positions[idx * 3 + 1],
      mesh.positions[idx * 3 + 2],
    ] as Vec3;
  });
  const normal = normalizeOr(
    vCross(vSub(pts[1], pts[0]), vSub(pts[2], pts[0])), [0, 1, 0]);
  return {
    t, triangleIndex: tri, u, v,
    point: vAdd(origin, vScale(dir, t)),
    normal,
  };
}

/** Closest-hit accumulator shared by BVH and brute force so both pick
 *  the identical winner, including equal-t ties (lowest index wins). */
class ClosestHit {
  best: RayHit | null = null;
  constructor(private mesh: Mesh, private origin: Vec3, private dir: Vec3,
    readonly maxDist: number) {}
  consider(tri: number): void {
    const hit = intersectTriangle(this.mesh, tri, this.origin, this.dir);
    if (!hit || hit[0] > this.maxDist) return;
    const cur = this.best;
    if (
      cur === null ||
      hit[0] < cur.t - 1e-12 ||
      (Math.abs(hit[0] - cur.t) <= 1e-12 && tri < cur.triangleIndex)
    ) {
      this.best = makeHit(this.mesh, tri, this.origin, this.dir, hit);
    }
  }
  /** Current pruning bound: nothing farther than this can win or tie. */
  get bound(): number {
    return (this.best?.t ?? this.maxDist) + 1e-12;
  }
}

/** Slab ray/box test. Returns entry t (may be negative) or null. */
function rayBox(min: Vec3, max: Vec3, origin: Vec3, invDir: Vec3): number | null {
  let tMin = -Infinity;
  let tMax = Infinity;
  for (let a = 0; a < 3; a++) {
    if (invDir[a] === Infinity || invDir[a] === -Infinity) {
      if (origin[a] < min[a] || origin[a] > max[a]) return null;
      continue;
    }
    let t0 = (min[a] - origin[a]) * invDir[a];
    let t1 = (max[a] - origin[a]) * invDir[a];
    if (t0 > t1) [t0, t1] = [t1, t0];
    tMin = Math.max(tMin, t0);
    tMax = Math.min(tMax, t1);
    if (tMin > tMax) return null;
  }
  return tMax < 0 ? null : tMin;
}

/** Closest hit along a ray via the BVH, or null within maxDist. */
export function raycastBvh(
  bvh: Bvh, origin: Vec3, dir: Vec3, maxDist = Infinity,
): RayHit | null {
  if (bvh.nodes.length === 0) return null;
  const invDir: Vec3 = [1 / dir[0], 1 / dir[1], 1 / dir[2]];
  const closest = new ClosestHit(bvh.mesh, origin, dir, maxDist);
  const stack = [0];
  while (stack.length > 0) {
    const node = bvh.nodes[stack.pop() as number];
    const entry = rayBox(node.min, node.max, origin, invDir);
    if (entry === null || entry > closest.bound) continue;
    if (node.left < 0) {
      for (let s = node.start; s < node.start + node.count; s++) {
        closest.consider(bvh.order[s]);
      }
    } else {
      stack.push(node.left, node.right);
    }
  }
  return closest.best;
}

/** Any hit along a ray via the BVH (shadow / AO queries). */
export function anyHitBvh(
  bvh: Bvh, origin: Vec3, dir: Vec3, maxDist = Infinity,
): boolean {
  if (bvh.nodes.length === 0) return false;
  const invDir: Vec3 = [1 / dir[0], 1 / dir[1], 1 / dir[2]];
  const stack = [0];
  while (stack.length > 0) {
    const node = bvh.nodes[stack.pop() as number];
    const entry = rayBox(node.min, node.max, origin, invDir);
    if (entry === null || entry > maxDist) continue;
    if (node.left < 0) {
      for (let s = node.start; s < node.start + node.count; s++) {
        const hit = intersectTriangle(bvh.mesh, bvh.order[s], origin, dir);
        if (hit && hit[0] <= maxDist) return true;
      }
    } else {
      stack.push(node.left, node.right);
    }
  }
  return false;
}

/** Reference closest hit: test every triangle. The BVH must match. */
export function raycastBruteForce(
  mesh: Mesh, origin: Vec3, dir: Vec3, maxDist = Infinity,
): RayHit | null {
  const closest = new ClosestHit(mesh, origin, dir, maxDist);
  for (let t = 0; t < mesh.triangleCount; t++) closest.consider(t);
  return closest.best;
}

// ------------------------------------------------------------ PBR shading

export interface Material {
  /** Linear-space base color, each channel in [0, 1]. */
  albedo: Vec3;
  /** 0 = dielectric, 1 = metal. */
  metallic: number;
  /** Perceptual roughness in [0, 1]; clamped to [0.045, 1] in shading. */
  roughness: number;
}

export interface DirectionalLight {
  /** Direction from the surface toward the light. */
  direction: Vec3;
  /** Linear radiance arriving along that direction. */
  radiance: Vec3;
  /** Shadow visibility in [0, 1]; 1 = fully lit. Default 1. */
  shadow?: number;
}

export interface ShadeInput {
  normal: Vec3;
  /** Direction from the surface toward the viewer. */
  viewDirection: Vec3;
  material: Material;
  lights: DirectionalLight[];
  /** Ambient / environment irradiance term, scaled by ao. Default 0. */
  ambient?: Vec3;
  /** Ambient occlusion factor in [0, 1]. Default 1. */
  ao?: number;
}

/** GGX normal distribution D(h); alpha = roughness^2. */
export function ggxDistribution(nDotH: number, alpha: number): number {
  const a2 = alpha * alpha;
  const denom = nDotH * nDotH * (a2 - 1) + 1;
  return a2 / (Math.PI * denom * denom);
}

/** Height-correlated Smith masking-shadowing G for GGX. */
export function smithGeometry(nDotL: number, nDotV: number, alpha: number): number {
  const lambda = (nDot: number): number => {
    const d = Math.max(nDot, 1e-6);
    return (-1 + Math.sqrt(1 + alpha * alpha * (1 - d * d) / (d * d))) / 2;
  };
  return 1 / (1 + lambda(nDotL) + lambda(nDotV));
}

/** Schlick Fresnel: F0 + (1 - F0)(1 - cosTheta)^5, per channel. */
export function fresnelSchlick(cosTheta: number, f0: Vec3): Vec3 {
  const m = Math.pow(1 - clamp(cosTheta, 0, 1), 5);
  return [
    f0[0] + (1 - f0[0]) * m,
    f0[1] + (1 - f0[1]) * m,
    f0[2] + (1 - f0[2]) * m,
  ];
}

/**
 * Direct-light PBR shading: GGX specular + Lambert diffuse, per light
 * scaled by radiance, NdotL, and shadow visibility, plus an ambient
 * term scaled by AO and the diffuse albedo. Returns linear HDR color
 * (tonemap separately). Back-facing lights contribute nothing.
 */
export function shadePbr(input: ShadeInput): Vec3 {
  const n = normalizeOr(input.normal, [0, 1, 0]);
  const v = normalizeOr(input.viewDirection, [0, 0, 1]);
  const { albedo } = input.material;
  const metallic = clamp(input.material.metallic, 0, 1);
  const roughness = clamp(input.material.roughness, 0.045, 1);
  const alpha = roughness * roughness;
  const f0: Vec3 = [
    0.04 + (albedo[0] - 0.04) * metallic,
    0.04 + (albedo[1] - 0.04) * metallic,
    0.04 + (albedo[2] - 0.04) * metallic,
  ];
  const nDotV = Math.max(vDot(n, v), 1e-6);
  const out: Vec3 = [0, 0, 0];

  for (const light of input.lights) {
    const l = normalizeOr(light.direction, [0, 1, 0]);
    const nDotL = vDot(n, l);
    if (nDotL <= 0) continue;
    const shadow = clamp(light.shadow ?? 1, 0, 1);
    if (shadow === 0) continue;
    const h = normalizeOr(vAdd(l, v), n);
    const nDotH = Math.max(vDot(n, h), 0);
    const vDotH = Math.max(vDot(v, h), 0);
    const d = ggxDistribution(nDotH, alpha);
    const g = smithGeometry(nDotL, nDotV, alpha);
    const f = fresnelSchlick(vDotH, f0);
    for (let c = 0; c < 3; c++) {
      const specular = (d * g * f[c]) / (4 * nDotL * nDotV);
      const diffuse = ((1 - f[c]) * (1 - metallic) * albedo[c]) / Math.PI;
      out[c] += (diffuse + specular) * light.radiance[c] * nDotL * shadow;
    }
  }

  const ambient = input.ambient ?? [0, 0, 0];
  const ao = clamp(input.ao ?? 1, 0, 1);
  for (let c = 0; c < 3; c++) {
    out[c] += ambient[c] * albedo[c] * (1 - metallic * 0.5) * ao;
  }
  return out;
}

/**
 * Binary shadow visibility toward a directional light: 0 if any
 * triangle blocks the ray within maxDist, else 1. The origin is
 * lifted along the normal by `bias` to avoid self-intersection acne.
 */
export function shadowVisibility(
  bvh: Bvh, point: Vec3, normal: Vec3, lightDirection: Vec3,
  maxDist = Infinity, bias = 1e-4,
): number {
  const n = normalizeOr(normal, [0, 1, 0]);
  const origin = vAdd(point, vScale(n, bias));
  const dir = normalizeOr(lightDirection, [0, 1, 0]);
  return anyHitBvh(bvh, origin, dir, maxDist) ? 0 : 1;
}

export interface AoOptions {
  /** Hemisphere ray count. Default 16. */
  samples?: number;
  /** Occluders farther than this do not occlude. Default 1. */
  radius?: number;
  /** Normal offset for ray origins. Default 1e-4. */
  bias?: number;
}

/**
 * Raycast ambient occlusion: deterministic Fibonacci-hemisphere rays
 * around the normal, cosine-weighted, with linear distance falloff
 * inside the radius. 1 = fully open, 0 = fully occluded.
 */
export function ambientOcclusion(
  bvh: Bvh, point: Vec3, normal: Vec3, opts: AoOptions = {},
): number {
  const samples = opts.samples ?? 16;
  const radius = opts.radius ?? 1;
  const bias = opts.bias ?? 1e-4;
  if (!Number.isInteger(samples) || samples < 1) {
    throw new RangeError('samples must be a positive integer');
  }
  if (!(radius > 0)) throw new RangeError('radius must be positive');
  const n = normalizeOr(normal, [0, 1, 0]);
  // Any tangent frame: pick the axis least aligned with n.
  const helper: Vec3 = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const tangent = normalizeOr(vCross(helper, n), [1, 0, 0]);
  const bitangent = vCross(n, tangent);
  const origin = vAdd(point, vScale(n, bias));
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  let weightSum = 0;
  let occlusion = 0;
  for (let i = 0; i < samples; i++) {
    // Uniform hemisphere: cosTheta spread over (0, 1].
    const cosTheta = 1 - (i + 0.5) / samples;
    const sinTheta = Math.sqrt(Math.max(0, 1 - cosTheta * cosTheta));
    const phi = i * goldenAngle;
    const dir = vAdd(
      vAdd(vScale(tangent, sinTheta * Math.cos(phi)),
        vScale(bitangent, sinTheta * Math.sin(phi))),
      vScale(n, cosTheta),
    );
    const weight = cosTheta;
    weightSum += weight;
    const hit = raycastBvh(bvh, origin, dir, radius);
    if (hit) occlusion += weight * (1 - hit.t / radius);
  }
  return clamp(1 - occlusion / weightSum, 0, 1);
}

// ------------------------------------------------- tonemap / color output

/**
 * ACES filmic tonemap (Narkowicz fit): maps linear HDR to [0, 1],
 * 0 -> 0, monotonic, saturating to 1. Negative input clamps to 0.
 */
export function acesTonemap(x: number): number {
  if (!(x > 0)) return 0;
  const y = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
  return clamp(y, 0, 1);
}

/** ACES per channel after an exposure multiplier. */
export function acesTonemapColor(color: Vec3, exposure = 1): Vec3 {
  return [
    acesTonemap(color[0] * exposure),
    acesTonemap(color[1] * exposure),
    acesTonemap(color[2] * exposure),
  ];
}

/** Linear to sRGB electro-optical transfer, input clamped to [0, 1]. */
export function linearToSrgb(x: number): number {
  const c = clamp(x, 0, 1);
  return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

// --------------------------------------------------- temporal accumulation

/** Radical inverse of index i (1-based) in the given base. */
function radicalInverse(i: number, base: number): number {
  let f = 1;
  let r = 0;
  while (i > 0) {
    f /= base;
    r += f * (i % base);
    i = Math.floor(i / base);
  }
  return r;
}

/**
 * Deterministic sub-pixel jitter for frame `frameIndex` (0-based):
 * Halton(2, 3) mapped to [-0.5, 0.5)^2. Reproducible across runs, so
 * temporal accumulation is testable bit-for-bit.
 */
export function haltonJitter(frameIndex: number): [number, number] {
  return [
    radicalInverse(frameIndex + 1, 2) - 0.5,
    radicalInverse(frameIndex + 1, 3) - 0.5,
  ];
}

export interface AccumulateOptions {
  /**
   * Fixed EMA weight for the new frame, in (0, 1]. Omit for a running
   * mean (weight 1/(n+1)), which converges to the exact sample mean.
   */
  alpha?: number;
  /**
   * Clamp history per channel to the min/max of the current frame's
   * 3x3 neighborhood before blending. Kills ghosting behind motion at
   * some denoising cost. Default false.
   */
  clampHistory?: boolean;
}

/**
 * Temporal accumulator over an RGB frame buffer. Feed one frame per
 * render (jittered by haltonJitter for antialiasing); read back the
 * accumulated image. Deterministic for a deterministic frame sequence.
 */
export class TemporalAccumulator {
  private history: Float64Array;
  private count = 0;

  constructor(readonly width: number, readonly height: number) {
    if (!Number.isInteger(width) || width < 1 ||
        !Number.isInteger(height) || height < 1) {
      throw new RangeError('width and height must be positive integers');
    }
    this.history = new Float64Array(width * height * 3);
  }

  get sampleCount(): number {
    return this.count;
  }

  reset(): void {
    this.history.fill(0);
    this.count = 0;
  }

  /** Copy of the accumulated image so far (zeros before any frame). */
  peek(): Float64Array {
    return this.history.slice();
  }

  /**
   * Blend one RGB frame (width*height*3 values) into the history and
   * return a copy of the accumulated image.
   */
  accumulate(frame: ArrayLike<number>, opts: AccumulateOptions = {}): Float64Array {
    const expected = this.width * this.height * 3;
    if (frame.length !== expected) {
      throw new RangeError(`frame length ${frame.length} != ${expected}`);
    }
    if (opts.alpha !== undefined && !(opts.alpha > 0 && opts.alpha <= 1)) {
      throw new RangeError('alpha must be in (0, 1]');
    }
    if (this.count === 0) {
      for (let i = 0; i < expected; i++) this.history[i] = frame[i];
      this.count = 1;
      return this.peek();
    }
    const weight = opts.alpha ?? 1 / (this.count + 1);
    const { width: w, height: h } = this;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        for (let c = 0; c < 3; c++) {
          const i = (y * w + x) * 3 + c;
          let hist = this.history[i];
          if (opts.clampHistory) {
            let lo = Infinity;
            let hi = -Infinity;
            for (let dy = -1; dy <= 1; dy++) {
              const yy = clamp(y + dy, 0, h - 1);
              for (let dx = -1; dx <= 1; dx++) {
                const xx = clamp(x + dx, 0, w - 1);
                const v = frame[(yy * w + xx) * 3 + c];
                if (v < lo) lo = v;
                if (v > hi) hi = v;
              }
            }
            hist = clamp(hist, lo, hi);
          }
          this.history[i] = hist * (1 - weight) + frame[i] * weight;
        }
      }
    }
    this.count++;
    return this.peek();
  }
}

// ---------------------------------------------- frame-budget quality governor

export interface QualityLevel {
  name: string;
  /** Render resolution scale relative to native, in (0, 1]. */
  renderScale: number;
  shadowMapSize: number;
  /** Hemisphere AO rays per shaded point. */
  aoSamples: number;
  /** Temporal accumulation weight cap per frame (lower = more history). */
  temporalAlpha: number;
}

/** Highest quality first; the governor walks this list. */
export const DEFAULT_QUALITY_LEVELS: readonly QualityLevel[] = [
  { name: 'ultra', renderScale: 1.0, shadowMapSize: 2048, aoSamples: 32, temporalAlpha: 0.1 },
  { name: 'high', renderScale: 0.85, shadowMapSize: 2048, aoSamples: 16, temporalAlpha: 0.125 },
  { name: 'balanced', renderScale: 0.7, shadowMapSize: 1024, aoSamples: 8, temporalAlpha: 1 / 6 },
  { name: 'performance', renderScale: 0.55, shadowMapSize: 512, aoSamples: 4, temporalAlpha: 0.25 },
  { name: 'minimum', renderScale: 0.4, shadowMapSize: 512, aoSamples: 2, temporalAlpha: 0.5 },
];

export interface GovernorOptions {
  /** Frame-time budget in ms. Default 11.1 (90 Hz XR). */
  budgetMs?: number;
  /** Quality ladder, highest first. Default DEFAULT_QUALITY_LEVELS. */
  levels?: readonly QualityLevel[];
  /** Starting ladder index. Default 0 (highest). */
  startIndex?: number;
  /** EMA weight for each frame-time sample. Default 0.08. */
  emaAlpha?: number;
  /** Consecutive over-budget EMA frames before stepping down. Default 4. */
  downStreak?: number;
  /** Consecutive under-threshold EMA frames before stepping up. Default 24. */
  upStreak?: number;
  /** Minimum frames between quality changes. Default 24. */
  cooldownFrames?: number;
  /** Step down when EMA exceeds budgetMs * this. Default 1.0. */
  downThreshold?: number;
  /** Step up when EMA falls below budgetMs * this. Default 0.75. The
   *  gap between thresholds is the hysteresis band that stops
   *  oscillation around the budget. */
  upThreshold?: number;
}

export interface GovernorUpdate {
  level: QualityLevel;
  levelIndex: number;
  changed: boolean;
  /** 'down' = quality reduced, 'up' = quality raised, null = no change. */
  direction: 'down' | 'up' | null;
  /** Smoothed frame time after this sample, ms. */
  emaMs: number;
}

/**
 * Frame-budget quality governor. Feed it measured frame times; it
 * steps quality down under sustained overload and back up under
 * sustained headroom. Guards keep it stable: EMA smoothing seeded at
 * the budget with each sample clamped to twice the budget (a single
 * spike cannot move it, even as the very first frame), asymmetric
 * streak requirements (drop fast, climb slow), a hysteresis band
 * around the budget, and a cooldown between changes. Fully
 * deterministic in the frame-time sequence, so behavior is
 * unit-testable without a clock.
 */
export class QualityGovernor {
  private readonly budgetMs: number;
  private readonly levels: readonly QualityLevel[];
  private readonly emaAlpha: number;
  private readonly downStreakNeeded: number;
  private readonly upStreakNeeded: number;
  private readonly cooldownFrames: number;
  private readonly downThreshold: number;
  private readonly upThreshold: number;
  private index: number;
  private ema: number;
  private overStreak = 0;
  private underStreak = 0;
  private cooldown = 0;
  private frames = 0;

  constructor(opts: GovernorOptions = {}) {
    this.budgetMs = opts.budgetMs ?? 11.1;
    this.levels = opts.levels ?? DEFAULT_QUALITY_LEVELS;
    this.emaAlpha = opts.emaAlpha ?? 0.08;
    this.downStreakNeeded = opts.downStreak ?? 4;
    this.upStreakNeeded = opts.upStreak ?? 24;
    this.cooldownFrames = opts.cooldownFrames ?? 24;
    this.downThreshold = opts.downThreshold ?? 1.0;
    this.upThreshold = opts.upThreshold ?? 0.75;
    if (!(this.budgetMs > 0)) throw new RangeError('budgetMs must be positive');
    if (this.levels.length === 0) throw new RangeError('levels must be non-empty');
    if (!(this.emaAlpha > 0 && this.emaAlpha <= 1)) {
      throw new RangeError('emaAlpha must be in (0, 1]');
    }
    if (!(this.upThreshold < this.downThreshold)) {
      throw new RangeError('upThreshold must be below downThreshold (hysteresis)');
    }
    const start = opts.startIndex ?? 0;
    if (!Number.isInteger(start) || start < 0 || start >= this.levels.length) {
      throw new RangeError('startIndex out of range');
    }
    this.index = start;
    this.ema = this.budgetMs;
  }

  get level(): QualityLevel {
    return this.levels[this.index];
  }

  get levelIndex(): number {
    return this.index;
  }

  get emaMs(): number {
    return this.ema;
  }

  get frameCount(): number {
    return this.frames;
  }

  reset(startIndex = 0): void {
    if (!Number.isInteger(startIndex) || startIndex < 0 ||
        startIndex >= this.levels.length) {
      throw new RangeError('startIndex out of range');
    }
    this.index = startIndex;
    this.ema = this.budgetMs;
    this.overStreak = 0;
    this.underStreak = 0;
    this.cooldown = 0;
    this.frames = 0;
  }

  /** Record one frame time and return the (possibly new) quality. */
  update(frameMs: number): GovernorUpdate {
    if (!Number.isFinite(frameMs) || frameMs < 0) {
      throw new RangeError('frameMs must be a finite non-negative number');
    }
    this.frames++;
    // Clamp the sample so one pathological frame (shader compile,
    // GC pause) cannot drag the EMA over the threshold on its own;
    // sustained overload still saturates the clamp and steps down.
    const sample = Math.min(frameMs, 2 * this.budgetMs);
    this.ema += this.emaAlpha * (sample - this.ema);
    if (this.cooldown > 0) this.cooldown--;

    if (this.ema > this.budgetMs * this.downThreshold) {
      this.overStreak++;
      this.underStreak = 0;
    } else if (this.ema < this.budgetMs * this.upThreshold) {
      this.underStreak++;
      this.overStreak = 0;
    } else {
      // Inside the hysteresis band: hold quality, clear both streaks.
      this.overStreak = 0;
      this.underStreak = 0;
    }

    let direction: 'down' | 'up' | null = null;
    if (this.cooldown === 0) {
      if (this.overStreak >= this.downStreakNeeded &&
          this.index < this.levels.length - 1) {
        this.index++;
        direction = 'down';
      } else if (this.underStreak >= this.upStreakNeeded && this.index > 0) {
        this.index--;
        direction = 'up';
      }
    }
    if (direction !== null) {
      this.cooldown = this.cooldownFrames;
      this.overStreak = 0;
      this.underStreak = 0;
    }
    return {
      level: this.level,
      levelIndex: this.index,
      changed: direction !== null,
      direction,
      emaMs: this.ema,
    };
  }
}
