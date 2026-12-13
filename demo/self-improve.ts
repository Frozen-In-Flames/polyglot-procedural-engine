// demo/self-improve.ts - playable NPC recursive self-improvement.
//
// The scene is the proof: the actual generated world for each
// generation is rendered and playable (WASD / arrows / touch pad).
// Five NPCs walk the measured A* path in the world they are
// improving. Stepping generations regenerates the world from the
// exact promoted candidate genome recorded in the certificate, so
// what changes on screen is what the promotion gate measured.
// The energy chart sits below the scene and plots the same
// generations the scene steps through.
import { runTemplateVariants, type TemplateName } from '../src/ai/self-improve.js';
import { generateLiveWorld, type LiveWorld } from '../src/quantum/live.js';

const SEED = 2026;
const SIZE = 32; // same size the certificate was measured at
const results = runTemplateVariants(SEED, { generations: 12, size: 32 });

const canvas = document.getElementById('scene') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const hud = document.getElementById('hud')!;
const stats = document.getElementById('stats')!;
const templateSel = document.getElementById('template') as HTMLSelectElement;
const genLabel = document.getElementById('gen-label')!;

const NPC_COLORS: Record<string, string> = {
  scout: '#38bdf8', gardener: '#4ade80', builder: '#fbbf24',
  renderer: '#f472b6', director: '#a78bfa',
};
const NPC_ROLES = Object.keys(NPC_COLORS);

let template: TemplateName = 'walk-around';
let generation = 0; // 0 = initial world, 1..N = after that generation
let world: LiveWorld;
let player = { x: 2, y: 2 };
let playing = false;
let playTimer: number | undefined;
let tick = 0;

function certificate() {
  return results.find((r) => r.template === template)!.certificate;
}

/** Exact genome in force after `generation` generations. */
function genomeAt(generation: number): number[] {
  const cert = certificate();
  let genome = cert.initial;
  for (let g = 0; g < generation && g < cert.generations.length; g++) {
    const record = cert.generations[g];
    const promoted = record.proposals.find((p) => p.verdict === 'promoted');
    if (promoted) genome = promoted.candidate;
  }
  return genome;
}

function loadGeneration(g: number): void {
  const cert = certificate();
  generation = Math.max(0, Math.min(cert.generations.length, g));
  world = generateLiveWorld(SEED, genomeAt(generation), SIZE);
  if (world.blocked[player.y * SIZE + player.x]) player = { x: 2, y: 2 };
  const record = generation > 0 ? cert.generations[generation - 1] : null;
  const promoted = record?.proposals.find((p) => p.verdict === 'promoted');
  const energy = record ? record.energyAfter : cert.initialEnergy;
  genLabel.textContent = `Generation ${generation} of ${cert.generations.length}`;
  hud.textContent =
    `${template} world, seed ${SEED}. Energy ${energy.toFixed(3)} ` +
    `(initial ${cert.initialEnergy.toFixed(3)}, final ${cert.finalEnergy.toFixed(3)}). ` +
    (generation === 0
      ? 'Initial world before NPC proposals. Walk with WASD or arrows, then step a generation.'
      : promoted
        ? `${promoted.role} proposal promoted: ${promoted.rationale} The world above is that candidate.`
        : 'All five proposals rolled back this generation; the world is unchanged.') +
    ` Path to goal: ${world.path ? 'reachable' : 'blocked'}.`;
  drawChart();
}

function tileColor(x: number, y: number): string {
  const i = y * SIZE + x;
  if (world.water[i]) return '#155e8a';
  const h = world.heights[i];
  const g = Math.round(70 + h * 110);
  return `rgb(${Math.round(g * 0.45)},${g},${Math.round(g * 0.4)})`;
}

function draw(): void {
  tick++;
  const W = canvas.width, H = canvas.height;
  ctx.fillStyle = '#0b1020';
  ctx.fillRect(0, 0, W, H);
  // Isometric projection of the generated heightfield.
  const tw = W / (SIZE * 1.05);
  const th = tw / 2;
  const ox = W / 2, oy = 30;
  const iso = (x: number, y: number, z = 0): [number, number] => [
    ox + (x - y) * tw * 0.5,
    oy + (x + y) * th * 0.5 - z,
  ];
  const pathSet = new Set((world.path ?? []).map(([x, y]) => y * SIZE + x));
  for (let s = 0; s < SIZE * 2 - 1; s++) {
    for (let x = Math.max(0, s - SIZE + 1); x <= Math.min(SIZE - 1, s); x++) {
      const y = s - x;
      const i = y * SIZE + x;
      const lift = world.water[i] ? 0 : world.heights[i] * 26;
      const [cx, cy] = iso(x, y, lift);
      ctx.fillStyle = tileColor(x, y);
      ctx.beginPath();
      ctx.moveTo(cx, cy - th / 2);
      ctx.lineTo(cx + tw / 2, cy);
      ctx.lineTo(cx, cy + th / 2);
      ctx.lineTo(cx - tw / 2, cy);
      ctx.closePath();
      ctx.fill();
      if (pathSet.has(i)) {
        ctx.fillStyle = 'rgba(250,204,21,0.55)';
        ctx.beginPath();
        ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      if (world.vegetation[i]) {
        ctx.fillStyle = '#166534';
        ctx.beginPath();
        ctx.arc(cx, cy - 6, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      if (world.structures[i]) {
        ctx.fillStyle = '#9a3412';
        ctx.fillRect(cx - 4, cy - 14, 8, 12);
        ctx.fillStyle = '#c2410c';
        ctx.fillRect(cx - 4, cy - 14, 8, 3);
      }
    }
  }
  if (world.path && world.path.length > 1) {
    ctx.strokeStyle = 'rgba(250,204,21,0.8)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    world.path.forEach(([x, y], i) => {
      const tx = Math.round(x), ty = Math.round(y);
      const lift = world.water[ty * SIZE + tx] ? 0 : world.heights[ty * SIZE + tx] * 26;
      const [cx, cy] = iso(x, y, lift);
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
  }
  // Goal pad.
  const [gx, gy] = iso(SIZE - 3, SIZE - 3, world.heights[(SIZE - 3) * SIZE + SIZE - 3] * 26);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(gx, gy - 6, 9, 0, Math.PI * 2);
  ctx.stroke();
  // The five NPCs walk the measured path in their own world.
  if (world.path && world.path.length > 1) {
    NPC_ROLES.forEach((role, k) => {
      // Interpolate along path waypoints so NPCs walk, not teleport.
      const pts = world.path!;
      const segLens = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
      const total = segLens.reduce((a, b) => a + b, 0) || 1;
      let d = (tick * 0.05 + k * (total / NPC_ROLES.length)) % total;
      let nx = pts[0][0], ny = pts[0][1];
      for (let i = 0; i < segLens.length; i++) {
        if (d <= segLens[i]) {
          const f = segLens[i] ? d / segLens[i] : 0;
          nx = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f;
          ny = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f;
          break;
        }
        d -= segLens[i];
      }
      const tx = Math.round(nx), ty = Math.round(ny);
      const lift = world.water[ty * SIZE + tx] ? 0 : world.heights[ty * SIZE + tx] * 26;
      const [cx, cy] = iso(nx, ny, lift);
      ctx.fillStyle = NPC_COLORS[role];
      ctx.beginPath();
      ctx.arc(cx, cy - 9, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0b1020';
      ctx.font = 'bold 8px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(role[0].toUpperCase(), cx, cy - 6);
    });
  }
  // Player.
  const plift = world.water[player.y * SIZE + player.x]
    ? 0 : world.heights[player.y * SIZE + player.x] * 26;
  const [px, py] = iso(player.x, player.y, plift);
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(px, py - 11, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0ea5e9';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 13px system-ui';
  ctx.textAlign = 'left';
  NPC_ROLES.forEach((role, k) => {
    ctx.fillStyle = NPC_COLORS[role];
    ctx.fillText(`● ${role}`, 14, 24 + k * 18);
  });
  requestAnimationFrame(draw);
}

function drawChart(): void {
  const chart = document.getElementById('chart') as HTMLCanvasElement;
  const c = chart.getContext('2d')!;
  const cert = certificate();
  const energies = [cert.initialEnergy, ...cert.generations.map((g) => g.energyAfter)];
  const maxE = Math.max(...energies), minE = Math.min(...energies);
  c.fillStyle = '#0b1020';
  c.fillRect(0, 0, chart.width, chart.height);
  c.strokeStyle = '#34d399';
  c.lineWidth = 2.5;
  c.beginPath();
  energies.forEach((e, i) => {
    const x = 30 + (i / (energies.length - 1)) * (chart.width - 60);
    const y = 16 + (1 - (e - minE) / Math.max(1e-9, maxE - minE)) * (chart.height - 48);
    if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
  });
  c.stroke();
  energies.forEach((e, i) => {
    const x = 30 + (i / (energies.length - 1)) * (chart.width - 60);
    const y = 16 + (1 - (e - minE) / Math.max(1e-9, maxE - minE)) * (chart.height - 48);
    c.fillStyle = i === generation ? '#facc15' : '#34d399';
    c.beginPath();
    c.arc(x, y, i === generation ? 6 : 3.5, 0, Math.PI * 2);
    c.fill();
  });
  c.fillStyle = '#cbd5e1';
  c.font = '13px system-ui';
  c.textAlign = 'left';
  c.fillText(
    `Energy per generation for the ${template} world above (yellow = generation on screen)`,
    30, chart.height - 8,
  );
}

function move(dx: number, dy: number): void {
  const nx = Math.max(0, Math.min(SIZE - 1, player.x + dx));
  const ny = Math.max(0, Math.min(SIZE - 1, player.y + dy));
  if (!world.blocked[ny * SIZE + nx]) player = { x: nx, y: ny };
}

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'w' || k === 'arrowup') move(0, -1);
  else if (k === 's' || k === 'arrowdown') move(0, 1);
  else if (k === 'a' || k === 'arrowleft') move(-1, 0);
  else if (k === 'd' || k === 'arrowright') move(1, 0);
  else return;
  e.preventDefault();
});
document.querySelectorAll<HTMLButtonElement>('[data-move]').forEach((b) => {
  b.addEventListener('click', () => {
    const [dx, dy] = b.dataset.move!.split(',').map(Number);
    move(dx, dy);
  });
});
document.getElementById('prev')!.addEventListener('click', () => loadGeneration(generation - 1));
document.getElementById('next')!.addEventListener('click', () => loadGeneration(generation + 1));
document.getElementById('play')!.addEventListener('click', (e) => {
  playing = !playing;
  (e.target as HTMLButtonElement).textContent = playing ? 'Pause generations' : 'Play generations';
  if (playing) {
    playTimer = window.setInterval(() => {
      if (generation >= certificate().generations.length) loadGeneration(0);
      else loadGeneration(generation + 1);
    }, 1400);
  } else if (playTimer) clearInterval(playTimer);
});
templateSel.addEventListener('change', () => {
  template = templateSel.value as TemplateName;
  player = { x: 2, y: 2 };
  loadGeneration(0);
});

stats.textContent = results.map((r) => {
  const c = r.certificate;
  return `${r.template}: held-out energy ${c.holdoutInitialEnergy.toFixed(3)} -> ` +
    `${c.holdoutFinalEnergy.toFixed(3)}, ${c.promotions} promoted, ${c.rollbacks} rolled back, ` +
    `${c.evaluations} sandbox evaluations.`;
}).join('\n');

loadGeneration(0);
requestAnimationFrame(draw);
