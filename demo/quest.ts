import { FrameBudgetTelemetry, QUEST2_PROFILE, webxrQuestSessionInit } from '../src/quest/index.js';
import { ProjectEditor } from '../src/editor/index.js';
import { Cloth } from '../src/physics/depth.js';
import { visemeTimeline, mouthOpennessAt } from '../src/gameplay/index.js';
const canvas = document.getElementById('c') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const status = document.getElementById('status')!;
const editor = new ProjectEditor('Quest World', 42);
editor.add({ id: 'hero', kind: 'character', position: [0, 0, 0], rotationDeg: [0, 0, 0], scale: [1, 1, 1], props: { voice: 'voice_aries' } });
editor.addKeyframe('hero', 0); editor.transform('hero', { position: [4, 0, 0] }); editor.addKeyframe('hero', 4);
const cloth = new Cloth(14, 10, 18, [80, 90, 0]);
const telemetry = new FrameBudgetTelemetry(90);
const visemes = visemeTimeline('Welcome to Polyglot Procedural');
let last = performance.now(); const start = last;
function frame(now: number) {
  const cpu0 = performance.now();
  const t = (now - start) / 1000;
  cloth.step(1 / 60);
  ctx.fillStyle = '#07111f'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#67e8f9'; ctx.beginPath();
  cloth.pos.forEach((p, i) => { if (i % cloth.w === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); });
  ctx.stroke();
  const hero = editor.sampleTimeline('hero', t % 4)!;
  const x = 120 + hero[0] * 90, y = 330;
  ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(x, y - 60, 26, 0, 7); ctx.fill();
  ctx.fillStyle = '#111'; const open = mouthOpennessAt(visemes, t % 2);
  ctx.fillRect(x - 10, y - 52, 20, 3 + open * 14);
  ctx.fillStyle = '#e5e7eb'; ctx.font = '18px system-ui';
  ctx.fillText('Polyglot Procedural: Quest-ready world, editor timeline, cloth, lip-sync', 24, 34);
  telemetry.record({ tMs: now, cpuMs: performance.now() - cpu0, views: 2 });
  const s = telemetry.summary();
  status.textContent = `${QUEST2_PROFILE.device} target ${telemetry.targetHz} Hz, budget ${s.budgetMs.toFixed(2)} ms, p95 ${s.p95Ms.toFixed(2)} ms, ${s.verdict}. Selected: ${editor.selectedId}.`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
const btn = document.getElementById('vr') as HTMLButtonElement;
const xr = (navigator as any).xr;
if (!xr) { btn.disabled = true; btn.textContent = 'WebXR not available in this browser'; }
else xr.isSessionSupported('immersive-vr').then((ok: boolean) => {
  btn.disabled = !ok; btn.textContent = ok ? 'Enter VR (Quest WebXR)' : 'Immersive VR not supported here';
});
btn.onclick = async () => {
  const session = await xr.requestSession('immersive-vr', webxrQuestSessionInit('immersive-vr'));
  status.textContent = 'Immersive session started. Input sources: ' + session.inputSources.length;
  session.addEventListener('end', () => status.textContent = 'Immersive session ended; telemetry retained.');
};
