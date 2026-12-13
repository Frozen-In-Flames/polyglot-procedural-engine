import {
  evaluateLiveWorld,
  optimizeLiveWorld,
  type LiveWorldEvaluation,
} from '../src/quantum/live.js';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const stats = document.getElementById('stats')!;

const seed = 2026;
const result = optimizeLiveWorld(seed, { budget: 48, size: 40 });
const baseline = evaluateLiveWorld(seed, result.baseline.normalized, { size: 40 });
const tuned = evaluateLiveWorld(seed, result.normalized, { size: 40 });

function drawWorld(
  evaluation: LiveWorldEvaluation,
  ox: number,
  oy: number,
  sizePx: number,
  title: string,
): void {
  const { world, metrics } = evaluation;
  const cell = sizePx / world.size;
  ctx.fillStyle = '#e5e7eb';
  ctx.font = 'bold 20px system-ui';
  ctx.fillText(title, ox, oy - 14);
  for (let y = 0; y < world.size; y++) {
    for (let x = 0; x < world.size; x++) {
      const i = y * world.size + x;
      const h = world.heights[i];
      if (world.water[i]) ctx.fillStyle = `rgb(24,${90 + h * 70},${150 + h * 80})`;
      else if (world.structures[i]) ctx.fillStyle = '#f59e0b';
      else if (world.vegetation[i]) ctx.fillStyle = `rgb(${28 + h * 35},${105 + h * 70},58)`;
      else ctx.fillStyle = `rgb(${72 + h * 105},${58 + h * 72},${42 + h * 45})`;
      ctx.fillRect(ox + x * cell, oy + y * cell, cell + 0.6, cell + 0.6);
    }
  }
  if (world.path) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    world.path.forEach(([x, y], i) => {
      const px = ox + x * cell;
      const py = oy + y * cell;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
  }
  ctx.fillStyle = '#34d399';
  ctx.beginPath();
  ctx.arc(ox + 2.5 * cell, oy + 2.5 * cell, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fb7185';
  ctx.beginPath();
  ctx.arc(ox + (world.size - 2.5) * cell, oy + (world.size - 2.5) * cell, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '15px system-ui';
  const lines = [
    `energy ${metrics.energy.toFixed(4)}`,
    `reachable ${metrics.traversal.reachable} path ratio ${
      Number.isFinite(metrics.traversal.pathRatio)
        ? metrics.traversal.pathRatio.toFixed(3)
        : 'none'
    }`,
    `frame estimate ${metrics.frame.estimatedMs.toFixed(2)} ms, batches ${metrics.frame.drawBatches}`,
    `water ${(metrics.visual.waterCoverage * 100).toFixed(1)}% vegetation ${(
      metrics.visual.vegetationCoverage * 100
    ).toFixed(1)}% structures ${(metrics.visual.structureCoverage * 100).toFixed(1)}%`,
    `contrast ${metrics.visual.contrast.toFixed(3)} blocked ${(
      metrics.traversal.blockedCoverage * 100
    ).toFixed(1)}%`,
  ];
  lines.forEach((line, i) => ctx.fillText(line, ox, oy + sizePx + 28 + i * 22));
}

let pulse = 0;
function frame(): void {
  pulse = (pulse + 0.012) % 1;
  ctx.fillStyle = '#07111f';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  drawWorld(baseline, 36, 58, 520, 'Center parameters');
  drawWorld(tuned, 700, 58, 520, 'Tuned on live measurements');
  if (tuned.world.path && tuned.world.path.length > 1) {
    const scaled = pulse * (tuned.world.path.length - 1);
    const i = Math.floor(scaled);
    const t = scaled - i;
    const a = tuned.world.path[i];
    const b = tuned.world.path[Math.min(i + 1, tuned.world.path.length - 1)];
    const cell = 520 / tuned.world.size;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(700 + (a[0] + (b[0] - a[0]) * t) * cell, 58 + (a[1] + (b[1] - a[1]) * t) * cell, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

stats.textContent =
  `seed ${seed}, ${result.evaluations} generated-world evaluations, ` +
  `energy ${result.baseline.energy.toFixed(4)} to ${result.energy.toFixed(4)}, ` +
  `48-evaluation random best ${result.randomBaseline.energy.toFixed(4)}, ` +
  `world seed ${result.worldSeed}. Frame milliseconds are a deterministic ` +
  `work-model estimate, not a hardware timing.`;
