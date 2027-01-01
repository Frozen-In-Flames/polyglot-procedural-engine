// Playable first: the scene you edit is the scene you play.
// Editor controls live behind the closed Creation suite menu.
import {
  CreationSession, cookProject, createProject, parseProjectJson, serializeProject,
} from '../src/creation/project.js';
import {Profiler} from '../src/creation/profiler.js';
const profiler=new Profiler();

const $ = (id: string) => document.getElementById(id)!;
const canvas = $('view') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;

const session = new CreationSession(createProject('First Game', 42));
const orb = session.addTemplate('orb', { color: '#59bfff', radius: 16 });
const block = session.addTemplate('block', { color: '#ff6b1f', size: 34 });
session.place(orb.templateId, [180, 140, 0]);
session.place(orb.templateId, [420, 300, 0]);
session.place(orb.templateId, [640, 160, 0]);
session.place(block.templateId, [320, 220, 0]);
session.place(block.templateId, [540, 360, 0]);
session.play();

let selectedId: string | null = null;
let inspectorReady = false;
const GEN_SEED = 99;
const player = { x: 120, y: 320, r: 16, score: 0 };
const keys = new Set<string>();
let drag: { x: number; y: number } | null = null;
addEventListener('keydown', (e) => keys.add(e.key.toLowerCase()));
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
canvas.addEventListener('pointerdown', (e) => {
  drag = { x: e.clientX, y: e.clientY };
  const hit = session.scene().entities.find((en) =>
    Math.hypot(en.position[0] - e.clientX, en.position[1] - e.clientY) < 26);
  if (hit) { selectedId = hit.id; refreshInspector(); }
});
canvas.addEventListener('pointermove', (e) => { if (drag) drag = { x: e.clientX, y: e.clientY }; });
addEventListener('pointerup', () => { drag = null; });

function resize() { canvas.width = innerWidth; canvas.height = innerHeight; }
addEventListener('resize', resize); resize();

function status(extra = '') {
  if (document.getElementById('outliner')) refreshInspectorSafe();
  const p = session.profileSummary();
  $('status').textContent =
    `Project "${session.project.name}" · scene ${session.scene().name} · ` +
    `${session.scene().entities.length} entities · ops ${session.project.contract.ops.length} · ` +
    `PIE ${session.pie.playing ? 'playing' : 'paused'} tick ${session.pie.tick} · ` +
    `${profiler.overlayText().split('\n')[0]} · ${p.fps.toFixed(0)} fps · hash ${session.sceneHash()} ${extra}`;
}

let last = performance.now();
function frame(now: number) {
  const frameMs = now - last; last = now;
  profiler.push({frameMs,cpuMs:frameMs*0.4,gpuMs:frameMs*0.5,audioMs:0.2,entities:session.scene().entities.length,seed:GEN_SEED});
  if (session.pie.playing) {
    session.step(1);
    const speed = 3.2;
    if (keys.has('arrowleft') || keys.has('a')) player.x -= speed;
    if (keys.has('arrowright') || keys.has('d')) player.x += speed;
    if (keys.has('arrowup') || keys.has('w')) player.y -= speed;
    if (keys.has('arrowdown') || keys.has('s')) player.y += speed;
    if (drag) {
      const dx = drag.x - player.x, dy = drag.y - player.y;
      const d = Math.hypot(dx, dy);
      if (d > 4) { player.x += (dx / d) * speed; player.y += (dy / d) * speed; }
    }
    player.x = Math.max(player.r, Math.min(canvas.width - player.r, player.x));
    player.y = Math.max(player.r, Math.min(canvas.height - player.r, player.y));
    for (const e of [...session.scene().entities]) {
      const template = session.project.templates.find((t) => t.templateId === e.templateId);
      if (template?.kind === 'orb' &&
          Math.hypot(e.position[0] - player.x, e.position[1] - player.y) < player.r + 16) {
        session.remove(e.id); player.score++;
      }
    }
  }
  const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
  g.addColorStop(0, '#0a1a33'); g.addColorStop(1, '#050a16');
  ctx.fillStyle = g; ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (const e of session.scene().entities) {
    const template = session.project.templates.find((t) => t.templateId === e.templateId);
    ctx.save(); ctx.shadowColor = String(e.params.color); ctx.shadowBlur = 26;
    ctx.fillStyle = String(e.params.color);
    if (template?.kind === 'orb') {
      ctx.beginPath(); ctx.arc(e.position[0], e.position[1], 16, 0, 7); ctx.fill();
    } else {
      ctx.fillRect(e.position[0] - 17, e.position[1] - 17, 34, 34);
    }
    ctx.restore();
    if (e.id === selectedId) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(e.position[0], e.position[1], 24, 0, 7); ctx.stroke();
    }
    if (session.project.overrides.some((o) => o.entityId === e.id)) {
      ctx.fillStyle = '#ffd54f';
      ctx.beginPath(); ctx.arc(e.position[0] + 18, e.position[1] - 18, 5, 0, 7); ctx.fill();
    }
  }
  ctx.save(); ctx.shadowColor = '#ffd54f'; ctx.shadowBlur = 30; ctx.fillStyle = '#ffd54f';
  ctx.beginPath(); ctx.arc(player.x, player.y, player.r, 0, 7); ctx.fill(); ctx.restore();
  ctx.fillStyle = '#e5e7eb'; ctx.font = '700 16px system-ui';
  ctx.fillText(`Score ${player.score}`, 14, canvas.height - 16);
  session.recordFrame(frameMs, session.scene().entities.length + 1);
  if (session.profile.frames % 20 === 0) status();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame); status();

let placed = 0;
$('add-orb').onclick = () => { placed++;
  session.place(orb.templateId, [140 + (placed * 97) % 560, 120 + (placed * 61) % 320, 0]); status(); };
$('add-block').onclick = () => { placed++;
  session.place(block.templateId, [160 + (placed * 113) % 540, 160 + (placed * 53) % 300, 0]); status(); };
$('undo').onclick = () => { session.undo(); status(); };
$('redo').onclick = () => { session.redo(); status(); };
$('play').onclick = () => {
  if (session.pie.playing) { session.pause(); $('play').textContent = 'Play'; }
  else { session.play(); $('play').textContent = 'Pause'; }
  status();
};
$('save').onclick = () => {
  localStorage.setItem('polyglot-project', serializeProject(session.project));
  status('· saved');
};
$('load').onclick = () => {
  const text = localStorage.getItem('polyglot-project');
  if (text) { session.project = parseProjectJson(text); status('· loaded'); }
  else status('· nothing saved');
};
$('cook').onclick = () => {
  const cooked = cookProject(session.project);
  status(`· cooked ${cooked.templates.length} templates, package hash ${cooked.hash}`);
};

function refreshInspectorSafe() { if (inspectorReady) refreshInspector(); }
// Inspector + outliner over creation entities (behind the closed menu).
function refreshInspector() {
  const outliner = $('outliner') as HTMLSelectElement;
  const resolved = session.resolvedEntities();
  outliner.innerHTML = resolved.map((e) => {
    const kind = session.project.templates.find((t) => t.templateId === e.templateId)?.kind ?? '?';
    const mark = e.overridden.length ? ' *override' : '';
    return `<option value="${e.id}"${e.id === selectedId ? ' selected' : ''}>${e.id} · ${kind} · ${Math.round(e.position[0])},${Math.round(e.position[1])}${mark}</option>`;
  }).join('');
  const sel = resolved.find((e) => e.id === selectedId) ?? resolved[0];
  if (sel) {
    selectedId = sel.id;
    $('insp-id').textContent = sel.id + (sel.overridden.length ? ` (${sel.overridden.join(', ')})` : '');
    ($('insp-x') as HTMLInputElement).value = String(Math.round(sel.position[0]));
    ($('insp-y') as HTMLInputElement).value = String(Math.round(sel.position[1]));
    const color = String(sel.params.color ?? '#59bfff');
    if (/^#[0-9a-f]{6}$/i.test(color)) ($('insp-color') as HTMLInputElement).value = color;
  }
}
($('outliner') as HTMLSelectElement).onchange = (e) => {
  selectedId = (e.target as HTMLSelectElement).value; refreshInspector();
};
$('apply-override').onclick = () => {
  if (!selectedId) return;
  const grid = ($('snap') as HTMLInputElement).checked ? 20 : 0;
  const x = Number(($('insp-x') as HTMLInputElement).value);
  const y = Number(($('insp-y') as HTMLInputElement).value);
  const snapped = grid ? [Math.round(x / grid) * grid, Math.round(y / grid) * grid, 0] : [x, y, 0];
  session.setOverride(selectedId, 'position', snapped);
  session.setOverride(selectedId, 'params.color', ($('insp-color') as HTMLInputElement).value);
  refreshInspector(); status('· override applied');
};
$('duplicate').onclick = () => {
  if (!selectedId) return;
  const copy = session.duplicate(selectedId, [40, 40, 0],
    ($('snap') as HTMLInputElement).checked ? 20 : 0);
  selectedId = copy.id; refreshInspector(); status('· duplicated');
};
$('generate').onclick = () => {
  session.generate(orb.templateId, GEN_SEED, 8, { width: Math.max(400, canvas.width - 80), height: Math.max(300, canvas.height - 160) });
  refreshInspector(); status('· generated layer');
};
$('regenerate').onclick = () => {
  session.generate(orb.templateId, GEN_SEED, 8, { width: Math.max(400, canvas.width - 80), height: Math.max(300, canvas.height - 160) });
  refreshInspector(); status('· regenerated, overrides kept');
};
$('scatter').onclick = () => {
  session.scatter(orb.templateId, 1234 + placed, 6,
    { width: Math.max(400, canvas.width - 80), height: Math.max(300, canvas.height - 160) }, 90);
  placed++; refreshInspector(); status('· scattered');
};
refreshInspector();

inspectorReady = true; refreshInspector();
