import { runTemplateVariants } from '../src/ai/self-improve.js';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const stats = document.getElementById('stats')!;

const results = runTemplateVariants(2026, { generations: 12, size: 32 });
const hero = results[0].certificate;

ctx.fillStyle = '#e5e7eb';
ctx.font = 'bold 22px system-ui';
ctx.fillText('Walk-around: energy per generation (lower is better)', 40, 44);
const energies = hero.generations.map((g) => g.energyAfter);
const maxE = Math.max(hero.initialEnergy, ...energies);
const minE = Math.min(...energies);
const x0 = 60, y0 = 90, w = 760, h = 420;
ctx.strokeStyle = '#164e63';
ctx.strokeRect(x0, y0, w, h);
ctx.strokeStyle = '#34d399';
ctx.lineWidth = 3;
ctx.beginPath();
energies.forEach((e, i) => {
  const x = x0 + (i / Math.max(1, energies.length - 1)) * w;
  const y = y0 + h - ((e - minE) / Math.max(1e-9, maxE - minE)) * (h - 30) - 10;
  if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
});
ctx.stroke();
hero.generations.forEach((g, i) => {
  const x = x0 + (i / Math.max(1, energies.length - 1)) * w;
  ctx.fillStyle = g.promotedNpcId ? '#34d399' : '#fb7185';
  ctx.beginPath();
  ctx.arc(x, y0 + h + 24, 7, 0, Math.PI * 2);
  ctx.fill();
});
ctx.fillStyle = '#cbd5e1';
ctx.font = '15px system-ui';
ctx.fillText('green dot: proven promotion   red dot: all proposals rolled back', x0, y0 + h + 58);

let ty = 90;
ctx.fillStyle = '#e5e7eb';
ctx.font = 'bold 19px system-ui';
ctx.fillText('Template variants (held-out energy)', 860, 44);
ctx.font = '16px system-ui';
for (const r of results) {
  const c = r.certificate;
  ctx.fillStyle = r.promoted ? '#34d399' : '#fb7185';
  ctx.fillText(
    `${r.template}: ${c.holdoutInitialEnergy.toFixed(2)} -> ${c.holdoutFinalEnergy.toFixed(2)} ${r.promoted ? 'PROMOTED' : 'held'}`,
    860, ty,
  );
  ty += 30;
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText(`  ${c.promotions} promotions, ${c.rollbacks} rollbacks`, 860, ty);
  ty += 44;
}

stats.textContent = results.map((r) => {
  const c = r.certificate;
  return `${r.template}: train ${c.initialEnergy.toFixed(3)} -> ${c.finalEnergy.toFixed(3)}, ` +
    `held-out ${c.holdoutInitialEnergy.toFixed(3)} -> ${c.holdoutFinalEnergy.toFixed(3)}, ` +
    `${c.promotions} promoted, ${c.rollbacks} rolled back, ${c.evaluations} sandbox evaluations. ` +
    `NPC steps: ${c.npcs.map((n) => `${n.role} ${n.stepSize.toFixed(3)}`).join(', ')}.`;
}).join('\n');
