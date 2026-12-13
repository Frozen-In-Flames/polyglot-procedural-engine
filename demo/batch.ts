import { generateCityDistrict } from '../src/world/citygen.js';
import { Climate } from '../src/world/climate.js';
import { Blackboard, chooseUtility, powerCurve, invertCurve } from '../src/ai/behavior.js';
import { AdaptiveMusicDirector, STEMS } from '../src/audio/director.js';
import { auditPalette } from '../src/ui/accessibility.js';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const stats = document.getElementById('stats')!;

const city = generateCityDistrict({ seed: 2026, cols: 10, rows: 8 });
const zoneColor: Record<string, string> = {
  residential: '#2563eb', commercial: '#f59e0b', industrial: '#9333ea',
  park: '#16a34a', civic: '#e5e7eb',
};
const sx = 760 / (city.bounds.maxX - city.bounds.minX);
const sy = 520 / (city.bounds.maxZ - city.bounds.minZ);
const s = Math.min(sx, sy);
for (const block of city.blocks) {
  ctx.fillStyle = zoneColor[block.zone] ?? '#334155';
  ctx.globalAlpha = 0.75;
  ctx.fillRect(40 + (block.bounds.minX - city.bounds.minX) * s,
    70 + (block.bounds.minZ - city.bounds.minZ) * s,
    (block.bounds.maxX - block.bounds.minX) * s,
    (block.bounds.maxZ - block.bounds.minZ) * s);
}
ctx.globalAlpha = 1;
ctx.strokeStyle = '#0ea5e9';
for (const road of city.roads) {
  const a = city.intersections[road.from];
  const b = city.intersections[road.to];
  if (!a || !b) continue;
  ctx.lineWidth = road.kind === 'arterial' ? 3 : 1;
  ctx.beginPath();
  ctx.moveTo(40 + (a.x - city.bounds.minX) * s, 70 + (a.z - city.bounds.minZ) * s);
  ctx.lineTo(40 + (b.x - city.bounds.minX) * s, 70 + (b.z - city.bounds.minZ) * s);
  ctx.stroke();
}
ctx.fillStyle = '#e5e7eb';
ctx.font = 'bold 22px system-ui';
ctx.fillText('Procedural city district: zoning, roads, connectivity validated', 40, 44);

const climate = new Climate(2026);
const sample = climate.sampleAt(24 * 100 + 14);
const bb = new Blackboard();
bb.set('hunger', 0.8); bb.set('danger', 0.2); bb.set('energy', 0.6);
const choice = chooseUtility([
  { name: 'eat', considerations: [{ name: 'hunger', input: (b) => b.getNumber('hunger'), curve: powerCurve(2) }] },
  { name: 'flee', considerations: [{ name: 'danger', input: (b) => b.getNumber('danger'), curve: powerCurve(2) }] },
  { name: 'rest', considerations: [{ name: 'energy', input: (b) => b.getNumber('energy'), curve: invertCurve(powerCurve(1)) }] },
], bb, { seed: 2026 });
const director = new AdaptiveMusicDirector(2026);
const bars = director.schedule([
  { state: 'explore', intensity: 0.3 }, { state: 'tension', intensity: 0.6 },
  { state: 'combat', intensity: 1 }, { state: 'combat', intensity: 1 },
  { state: 'victory', intensity: 0.7 },
]);
const palette = auditPalette(
  [{ r: 37, g: 99, b: 235 }, { r: 245, g: 158, b: 11 }, { r: 22, g: 163, b: 74 }],
  'deuteranopia');

stats.textContent = [
  `City: ${city.stats.blockCount} blocks, ${city.stats.buildingCount} buildings, ` +
    `population ${city.stats.population}, jobs ${city.stats.jobs}, ` +
    `roads connected ${city.validation.connected} ` +
    `(${city.validation.reachableIntersections}/${city.validation.totalIntersections} intersections)`,
  `Climate day 100 14:00: ${sample.season}, ${sample.weather}, ` +
    `${sample.temperatureC.toFixed(1)}C, sun ${(sample.sunIntensity * 100).toFixed(0)}%, ` +
    `visibility ${sample.modifiers.visibility.toFixed(2)}`,
  `NPC utility choice: ${choice?.name ?? 'none'} (hunger 0.8, danger 0.2, energy 0.6)`,
  `Music director final bar gains: ` +
    STEMS.map((stem) => `${stem} ${bars[bars.length - 1].gains[stem].toFixed(2)}`).join(', '),
  `Palette audit (deuteranopia): ${palette.confusablePairs.length} confusable pairs, ` +
    `min distance ${palette.minDistance.toFixed(3)}`,
].join('\n');
