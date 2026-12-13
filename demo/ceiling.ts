import { extractSdfMesh, meshStats, buildBvh, raycastBvh, acesTonemapColor } from '../src/render/ceiling.js';
import { generateDungeon, validateDungeon } from '../src/aaa/index.js';
import { MatchmakingQueue } from '../src/net/matchmaking.js';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const stats = document.getElementById('stats')!;
// Smooth-min union of sphere and box: ice and fire forms, zero assets.
const sdf = (p: [number, number, number]): number => {
  const s = Math.hypot(p[0] - 0.45, p[1], p[2]) - 0.55;
  const q = [Math.abs(p[0] + 0.5) - 0.35, Math.abs(p[1] + 0.1) - 0.35, Math.abs(p[2]) - 0.35];
  const b = Math.hypot(Math.max(q[0], 0), Math.max(q[1], 0), Math.max(q[2], 0)) + Math.min(Math.max(q[0], q[1], q[2]), 0);
  const k = 0.35, h = Math.min(1, Math.max(0, 0.5 + 0.5 * (b - s) / k));
  return b * (1 - h) + s * h - k * h * (1 - h);
};
const mesh = extractSdfMesh(sdf, { min: [-1.4, -1, -1], max: [1.4, 1, 1], resolution: 40 });
const ms = meshStats(mesh);
const bvh = buildBvh(mesh);
const hit = raycastBvh(bvh, [0, 0, 4], [0, 0, -1]);
const dungeon = generateDungeon('frozen-in-flames', {});
const dv = validateDungeon(dungeon);
const queue = new MatchmakingQueue({ playersPerMatch: 2 });
queue.enqueue({ playerId: 'aries', elo: 1800, enqueuedAt: 0, pings: { central: 18 } });
queue.enqueue({ playerId: 'challenger', elo: 1830, enqueuedAt: 100, pings: { central: 24 } });
const matches = queue.drain(1000);
stats.textContent =
  `mesh ${mesh.vertexCount} verts ${mesh.triangleCount} tris volume ${ms.signedVolume.toFixed(3)} boundaryEdges ${ms.boundaryEdges} euler ${ms.eulerCharacteristic}\n` +
  `BVH center ray hit distance ${hit ? hit.t.toFixed(3) : 'none'}\n` +
  `dungeon ${dungeon.rooms.length} rooms hash ${dungeon.hash} valid ${dv.ok} reachable ${dv.reachableFloor}/${dv.totalFloor}\n` +
  `matchmaking ${matches.length} match region ${matches[0]?.region?.region} elo spread ${matches[0]?.eloSpread}`;
function frame(t: number): void {
  const a = t / 1600, ca = Math.cos(a), sa = Math.sin(a);
  ctx.fillStyle = '#0b1020'; ctx.fillRect(0, 0, 960, 540);
  const tris: { z: number; pts: number[][]; shade: number; x: number }[] = [];
  for (let i = 0; i < mesh.triangleCount; i++) {
    const pts: number[][] = []; let z = 0, shade = 0, x = 0;
    for (let c = 0; c < 3; c++) {
      const vi = mesh.indices[i * 3 + c];
      const px = mesh.positions[vi * 3], py = mesh.positions[vi * 3 + 1], pz = mesh.positions[vi * 3 + 2];
      const rx = px * ca - pz * sa, rz = px * sa + pz * ca;
      pts.push([480 + rx * 260, 270 - py * 260]); z += rz; x += px;
      shade += Math.max(0, mesh.normals[vi * 3] * 0.4 + mesh.normals[vi * 3 + 1] * 0.7 + mesh.normals[vi * 3 + 2] * 0.5);
    }
    tris.push({ z: z / 3, pts, shade: shade / 3, x: x / 3 });
  }
  tris.sort((m, n) => m.z - n.z);
  for (const tr of tris) {
    const warm = Math.min(1, Math.max(0, tr.x * 0.6 + 0.5));
    const col = acesTonemapColor([(0.1 + warm) * (0.25 + tr.shade), (0.45 - warm * 0.2) * (0.25 + tr.shade), (1 - warm * 0.75) * (0.25 + tr.shade)], 1.2);
    ctx.fillStyle = `rgb(${col.map((v) => Math.round(Math.min(1, v) * 255)).join(',')})`;
    ctx.beginPath(); ctx.moveTo(tr.pts[0][0], tr.pts[0][1]);
    ctx.lineTo(tr.pts[1][0], tr.pts[1][1]); ctx.lineTo(tr.pts[2][0], tr.pts[2][1]); ctx.fill();
  }
  // Dungeon minimap, generated live.
  const cell = 7;
  for (let y = 0; y < dungeon.height; y++) for (let x = 0; x < dungeon.width; x++) {
    const tile = dungeon.tiles[y][x];
    if (tile === 'wall') continue;
    ctx.fillStyle = tile === 'exit' ? '#f59e0b' : tile === 'spawn' ? '#34d399' : '#1d4ed8';
    ctx.fillRect(12 + x * cell, 300 + y * cell, cell - 1, cell - 1);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
