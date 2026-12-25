// Gambit duel frame-time capture for the qualification checklist:
// fixed-step duel simulation cost per frame, headless. Reports
// mean and p95 milliseconds per 1/60s duel step as JSON.
import { GambitMatch, CAMPAIGN } from '../dist-test/src/gambit/index.js';

const match = new GambitMatch(CAMPAIGN[0], 20261219);
match.declareMove({ unitId: 'w_pawn_4', row: 3, col: 3, captureId: 'b_pawn_3' });
const input = { moveX: 0.4, moveY: 0.6, angle: 0.3, fire: true };
const samples = [];
for (let i = 0; i < 600 && match.duel; i++) {
  const start = performance.now();
  match.duel.step(1 / 60, input, { ...input, moveX: -0.4 });
  samples.push(performance.now() - start);
}
samples.sort((a, b) => a - b);
const mean = samples.reduce((a, b) => a + b, 0) / Math.max(1, samples.length);
const p95 = samples[Math.min(samples.length - 1, Math.floor(samples.length * 0.95))] ?? 0;
console.log(JSON.stringify({
  frames: samples.length,
  meanMs: Math.round(mean * 1000) / 1000,
  p95Ms: Math.round(p95 * 1000) / 1000,
}));
