import { ProjectEditor } from '../src/editor/index.js';
import { MaterialGraphEditor, defaultIceFireGraph, evaluateGraph, compileGraph } from '../src/material/graph.js';
import { detectCapabilities, initWebGpu, wgslRaymarchShader } from '../src/render/webgpu.js';
import { PasteCodeSession, loopbackPeerPair } from '../src/net/signaling.js';
import { ProbeField } from '../src/render/probes.js';
import { exportAFrame, exportGodotScene, exportThreeScene, exportBabylonManifest,
  exportPlayCanvasScene, exportPhaserScene, exportGDevelopEvents, exportBevyEcs } from '../src/interop/index.js';
import { seedShareCode } from '../src/innovators/index.js';

const $ = (id: string) => document.getElementById(id)!;
const editor = new ProjectEditor('Ice and Fire World', 42);
editor.add({ id: 'IceCrystal', kind: 'sphere', position: [-2.2, 0.4, 0], rotationDeg: [0,0,0], scale: [1.4,1.4,1.4], props: { color: '#59bfff' } });
editor.add({ id: 'FireForge', kind: 'box', position: [2.2, 0.2, 0], rotationDeg: [0,25,0], scale: [1.5,1.5,1.5], props: { color: '#ff6b1f' } });
editor.add({ id: 'HeroSpawn', kind: 'spawn', position: [0, -1.2, 0], rotationDeg: [0,0,0], scale: [0.6,0.6,0.6], props: { color: '#ffd54f' } });
editor.select('IceCrystal'); editor.addKeyframe('IceCrystal', 0);
editor.transform('IceCrystal', { position: [-2.2, 1.4, 0] }); editor.addKeyframe('IceCrystal', 2);
editor.transform('IceCrystal', { position: [-2.2, 0.4, 0] }); editor.addKeyframe('IceCrystal', 4);
const mat = new MaterialGraphEditor(defaultIceFireGraph());
const probes = new ProbeField([-4,-2,-2],[4,3,2],[5,3,3]);
probes.bake((o)=> o[0]>0?[1.0,0.45,0.2]: o[0]<0?[0.3,0.65,1.0]:[0.25,0.3,0.45]);

const canvas = $('view') as HTMLCanvasElement, ctx = canvas.getContext('2d')!;
let playing = true, t0 = performance.now(), time = 0, frames = 0, fps = 0, fpsT = performance.now();
const toPx = (p: number[]) => [480 + p[0] * 105, 300 - p[1] * 105] as const;
function draw(now: number) {
  if (playing) time = ((now - t0) / 1000) % 4;
  ($('time') as HTMLInputElement).value = String(time);
  const g = ctx.createLinearGradient(0, 0, 0, 540);
  g.addColorStop(0, '#0a1a33'); g.addColorStop(1, '#050a16');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 960, 540);
  ctx.strokeStyle = 'rgba(90,160,255,0.25)';
  for (let i = 0; i <= 8; i++) { ctx.beginPath(); ctx.moveTo(i * 120, 405); ctx.lineTo(480 + (i - 4) * 190, 540); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(0, 405); ctx.lineTo(960, 405); ctx.stroke();
  for (const e of editor.entities.values()) {
    const sampled = editor.sampleTimeline(e.id, time);
    const pos = sampled ?? e.position;
    const [x, y] = toPx(pos); const s = 52 * e.scale[0];
    const irr = probes.sample(pos as any, [0, 1, 0]);
    ctx.save(); ctx.translate(x, y); ctx.rotate((e.rotationDeg[1] * Math.PI / 180) * 0.3 + time * (e.id === 'FireForge' ? 0.5 : 0.15));
    ctx.shadowColor = String(e.props.color); ctx.shadowBlur = 34;
    ctx.fillStyle = String(e.props.color);
    if (e.kind === 'sphere') { ctx.beginPath(); ctx.arc(0, 0, s / 2, 0, 7); ctx.fill(); }
    else if (e.kind === 'spawn') { ctx.beginPath(); ctx.moveTo(0, -s/2); ctx.lineTo(s/2, s/2); ctx.lineTo(-s/2, s/2); ctx.closePath(); ctx.fill(); }
    else ctx.fillRect(-s/2, -s/2, s, s);
    ctx.restore();
    ctx.fillStyle = `rgba(${irr.map(v => Math.round(Math.min(1, v) * 255)).join(',')},0.20)`;
    ctx.beginPath(); ctx.ellipse(x, 408, s * 0.8, 10, 0, 0, 7); ctx.fill();
    if (editor.selectedId === e.id) { ctx.strokeStyle = '#fff'; ctx.setLineDash([6,4]);
      ctx.strokeRect(x - s/2 - 8, y - s/2 - 8, s + 16, s + 16); ctx.setLineDash([]); }
    ctx.fillStyle = '#e5e7eb'; ctx.font = '15px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(e.id, x, y + s/2 + 24);
  }
  frames++; if (now - fpsT > 1000) { fps = frames; frames = 0; fpsT = now; }
  $('status').textContent = `Engine running · ${editor.entities.size} entities · timeline ${time.toFixed(2)}s · ${fps} fps · seed ${seedShareCode(42)} · probe GI ${probes.probes.length} probes`;
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);

function refreshOutliner() {
  $('outliner').innerHTML = '';
  for (const e of editor.entities.values()) {
    const b = document.createElement('button'); b.textContent = `${e.id} (${e.kind})`;
    if (editor.selectedId === e.id) b.className = 'sel';
    b.onclick = () => { editor.select(e.id); refreshOutliner(); refreshInspector(); };
    $('outliner').appendChild(b);
  }
}
function refreshInspector() {
  const id = editor.selectedId; const box = $('inspector');
  if (!id) { box.textContent = 'Nothing selected'; return; }
  const e = editor.entities.get(id)!;
  box.innerHTML = `<label>${id} position X/Y</label><div class="row">
    <input id="ix" type="number" step="0.1" value="${e.position[0]}">
    <input id="iy" type="number" step="0.1" value="${e.position[1]}"></div>
    <label>Scale</label><input id="is" type="number" step="0.1" value="${e.scale[0]}">
    <label>Color</label><input id="ic" type="color" value="${e.props.color}">`;
  const apply = () => { editor.transform(id, { position: [Number(($('ix') as HTMLInputElement).value),
      Number(($('iy') as HTMLInputElement).value), 0],
      scale: [Number(($('is') as HTMLInputElement).value), Number(($('is') as HTMLInputElement).value), 1] }, 0.1);
    editor.setProp(id, 'color', ($('ic') as HTMLInputElement).value); };
  box.querySelectorAll('input').forEach(i => i.addEventListener('change', apply));
}
refreshOutliner(); refreshInspector();
let counter = 1;
$('addBox').onclick = () => { editor.add({ id: `Box${counter++}`, kind: 'box',
  position: [Math.random() * 4 - 2, 0, 0], rotationDeg: [0,0,0], scale: [1,1,1], props: { color: '#69f0ae' } });
  refreshOutliner(); refreshInspector(); };
$('addSphere').onclick = () => { editor.add({ id: `Orb${counter++}`, kind: 'sphere',
  position: [Math.random() * 4 - 2, 0.6, 0], rotationDeg: [0,0,0], scale: [1,1,1], props: { color: '#82b1ff' } });
  refreshOutliner(); refreshInspector(); };
$('play').onclick = () => { playing = !playing; t0 = performance.now() - time * 1000;
  $('play').textContent = playing ? 'Pause' : 'Play'; };
$('time').addEventListener('input', e => { playing = false; $('play').textContent = 'Play';
  time = Number((e.target as HTMLInputElement).value); });
$('key').onclick = () => { if (editor.selectedId) editor.addKeyframe(editor.selectedId, time); };
$('undo').onclick = () => { editor.undo(); refreshOutliner(); refreshInspector(); };
$('redo').onclick = () => { editor.redo(); refreshOutliner(); refreshInspector(); };
// Drag selected entity in viewport
let dragging: string | null = null;
canvas.addEventListener('pointerdown', ev => {
  const r = canvas.getBoundingClientRect();
  const mx = (ev.clientX - r.left) * 960 / r.width, my = (ev.clientY - r.top) * 540 / r.height;
  for (const e of editor.entities.values()) { const [x, y] = toPx(e.position);
    if (Math.hypot(mx - x, my - y) < 60) { dragging = e.id; editor.select(e.id);
      refreshOutliner(); refreshInspector(); break; } }
});
canvas.addEventListener('pointermove', ev => { if (!dragging) return;
  const r = canvas.getBoundingClientRect();
  const mx = (ev.clientX - r.left) * 960 / r.width, my = (ev.clientY - r.top) * 540 / r.height;
  editor.transform(dragging, { position: [(mx - 480) / 105, (300 - my) / 105, 0] }, 0.1); refreshInspector(); });
addEventListener('pointerup', () => dragging = null);
// Material preview
function drawMaterial() {
  const c = $('mat') as HTMLCanvasElement, mctx = c.getContext('2d')!;
  const img = mctx.createImageData(240, 90);
  for (let y = 0; y < 90; y++) for (let x = 0; x < 240; x++) {
    const s = evaluateGraph(mat.graph, [x / 240, y / 90]);
    const i = (y * 240 + x) * 4;
    img.data[i] = Math.min(255, s.albedo[0] * 255); img.data[i+1] = Math.min(255, s.albedo[1] * 255);
    img.data[i+2] = Math.min(255, s.albedo[2] * 255); img.data[i+3] = 255;
  }
  const tmp = document.createElement('canvas'); tmp.width = 240; tmp.height = 90;
  tmp.getContext('2d')!.putImageData(img, 0, 0);
  mctx.imageSmoothingEnabled = true; mctx.drawImage(tmp, 0, 0, 480, 180);
  $('matInfo').textContent = `${mat.graph.nodes.length} nodes · GLSL ${compileGraph(mat.graph,'glsl').split('\n').length} lines · WGSL ${compileGraph(mat.graph,'wgsl').split('\n').length} lines`;
}
drawMaterial();
$('scale').addEventListener('input', e => { const v = Number((e.target as HTMLInputElement).value);
  $('scaleVal').textContent = String(v); mat.setParam('scale', 'value', v); drawMaterial(); });
// Renderer capability
detectCapabilities().then(r => { $('gpu').textContent =
  `Backend: ${r.backend}. ${r.reason}${r.adapterInfo ? ' Adapter: ' + r.adapterInfo : ''}`; });
$('gpuBtn').onclick = async () => {
  const res: any = await initWebGpu(canvas);
  $('gpu').textContent = res.device
    ? `WebGPU device ready (${res.format}). WGSL raymarcher ${wgslRaymarchShader().length} chars.`
    : `WebGPU not available here: ${res.report.reason}. Canvas preview keeps running.`;
};
// Paste-code multiplayer (loopback pair in-page; real RTCPeerConnection
// uses the same session class across two browsers)
const pair = loopbackPeerPair();
const host = new PasteCodeSession(pair.hostPeer, 'host');
const guest = new PasteCodeSession(pair.guestPeer, 'guest');
let guestCode = '';
$('host').onclick = async () => { ($('code') as HTMLTextAreaElement).value = await host.start();
  $('netState').textContent = 'host code ready: send it to player 2, then paste their answer'; };
$('join').onclick = async () => { guestCode = await guest.start(($('code') as HTMLTextAreaElement).value);
  ($('code') as HTMLTextAreaElement).value = guestCode;
  $('netState').textContent = `guest answer ready, state ${guest.refreshState()}`; };
$('accept').onclick = async () => { await host.acceptRemote(($('code') as HTMLTextAreaElement).value);
  $('netState').textContent = `connected: host ${host.refreshState()}, guest ${guest.refreshState()}`; };
// Exports
const scene = () => ({ name: editor.name, seed: editor.seed,
  entities: [...editor.entities.values()].map(e => ({ id: e.id, kind: e.kind as any,
    position: e.position, scale: e.scale, color: String(e.props.color ?? '#7fd4ff') })) });
const targets: Record<string, () => string> = {
  'A-Frame': () => exportAFrame(scene()), 'Godot': () => exportGodotScene(scene()),
  'Three.js': () => JSON.stringify(exportThreeScene(scene()), null, 2),
  'Babylon': () => JSON.stringify(exportBabylonManifest(scene()), null, 2),
  'PlayCanvas': () => JSON.stringify(exportPlayCanvasScene(scene()), null, 2),
  'Phaser': () => exportPhaserScene(scene()),
  'GDevelop': () => JSON.stringify(exportGDevelopEvents(scene()), null, 2),
  'Bevy ECS': () => JSON.stringify(exportBevyEcs(scene()), null, 2),
};
for (const [name, fn] of Object.entries(targets)) {
  const b = document.createElement('button'); b.textContent = name;
  b.onclick = () => { const text = fn();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    a.download = `ppe-scene-${name.toLowerCase().replace(/[^a-z]+/g, '-')}.txt`; a.click();
    $('exportInfo').textContent = `${name} export: ${text.length} chars, seed ${editor.seed}`; };
  $('exports').appendChild(b);
}
