import { optimizeWorldParameters, WORLD_PARAMETERS } from '../src/quantum/index.js';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const stats = document.getElementById('stats')!;

const result = optimizeWorldParameters(2026);
const { map, flags } = result;
const res = map.resolution;
const plotW = 640;
const plotH = 640;
const span = map.max - map.min || 1;

// Landscape heatmap: ice valleys to ember ridges.
for (let gy = 0; gy < res; gy++) {
  for (let gx = 0; gx < res; gx++) {
    const t = (map.grid[gy * res + gx] - map.min) / span;
    const r = Math.round(20 + 235 * Math.pow(t, 1.6));
    const g = Math.round(60 + 90 * Math.sin(Math.PI * Math.min(t * 1.4, 1)));
    const b = Math.round(160 * Math.pow(1 - t, 1.4) + 20);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(
      (gx * plotW) / res,
      plotH - ((gy + 1) * plotH) / res,
      plotW / res + 1,
      plotH / res + 1,
    );
  }
}

const px = (x: number) => x * plotW;
const py = (y: number) => plotH - y * plotH;

// Animated Bayesian search path.
let shown = 0;
function frame(): void {
  if (shown < result.search.path.length) {
    const s = result.search.path[shown];
    const x = px(s.x[map.dimX]);
    const y = py(s.x[map.dimY]);
    if (shown > 0) {
      const prev = result.search.path[shown - 1];
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(px(prev.x[map.dimX]), py(prev.x[map.dimY]));
      ctx.lineTo(x, y);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fill();
    shown++;
    stats.textContent =
      `iteration ${shown}/${result.search.path.length} energy ${s.energy.toFixed(4)} ` +
      `best ${s.bestEnergy.toFixed(4)}`;
    requestAnimationFrame(frame);
    return;
  }
  // Optimum flags and ring.
  const flag = (p: { x: number; y: number } | null) => {
    if (!p) return;
    const x = px(p.x);
    const y = py(p.y);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - 28);
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(x, y - 28);
    ctx.lineTo(x + 18, y - 21);
    ctx.lineTo(x, y - 14);
    ctx.fill();
  };
  flag(flags.left);
  flag(flags.right);
  flag(flags.below);
  flag(flags.above);
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(px(flags.optimum.x), py(flags.optimum.y), 8, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#e5e7eb';
  ctx.font = '16px system-ui';
  ctx.fillText(
    `${WORLD_PARAMETERS[map.dimX].name} x ${WORLD_PARAMETERS[map.dimY].name}`,
    660,
    40,
  );
  ctx.font = '14px system-ui';
  let ly = 76;
  for (const [name, value] of Object.entries(result.parameters)) {
    ctx.fillText(`${name}: ${value.toFixed(3)}`, 660, ly);
    ly += 24;
  }
  ctx.fillStyle = '#8be9c9';
  ctx.fillText(`best energy ${result.energy.toFixed(5)}`, 660, ly + 12);
  ctx.fillText(`world seed ${result.worldSeed}`, 660, ly + 36);
  stats.textContent =
    `search ${result.search.evaluations} evaluations, anneal uphill accepts ` +
    `${result.anneal.acceptedUphill}, final energy ${result.energy.toFixed(5)}, ` +
    `world seed ${result.worldSeed}`;
}
requestAnimationFrame(frame);
