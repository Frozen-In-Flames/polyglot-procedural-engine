// Playable first: the scene you edit is the scene you play.
// Editor controls live behind the closed Creation suite menu.
import {
  CreationSession, cookProject, createProject, parseProjectJson, serializeProject,
} from '../src/creation/project.js';
import {Profiler} from '../src/creation/profiler.js';
import {
  LogicRuntime, bodiesFromScene, buildNavGrid, debugOverlay, findPath, inspectLines,
} from '../src/creation/logic.js';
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
session.addLogic({ kind: 'quest', id: 'collect-quest', title: 'Collect orbs', target: 3 });
session.addLogic({ kind: 'trigger', id: 'on-collect', event: 'collect', once: false,
  actions: [{ type: 'add-score', amount: 10 },
    { type: 'advance-quest', questId: 'collect-quest', amount: 1 }] });
session.addLogic({ kind: 'state-machine', id: 'player', initial: 'idle',
  transitions: [{ from: 'idle', event: 'move', to: 'moving' },
    { from: 'moving', event: 'stop', to: 'idle' },
    { from: 'moving', event: 'collect', to: 'collecting' },
    { from: 'collecting', event: 'move', to: 'moving' },
    { from: 'idle', event: 'collect', to: 'collecting' }] });
session.play();

let selectedId: string | null = null;
let inspectorReady = false;
const GEN_SEED = 99;
const player = { x: 120, y: 320, r: 16, score: 0 };
const runtime = new LogicRuntime(session.project.logic);
let navPath: [number, number][] = [];
let wasMoving = false;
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
  const live = document.getElementById('live-state');
  if (live) live.textContent = inspectLines({ entities: session.scene().entities,
    templates: session.project.templates, runtime, tick: session.pie.tick,
    playing: session.pie.playing, selectedId }).join('\n');
  const logEl = document.getElementById('event-log');
  if (logEl) logEl.textContent = runtime.snapshot().logTail.join('\n') || '(no events yet)';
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
    const moving = keys.size > 0 || !!drag;
    if (moving && !wasMoving) runtime.fire('move');
    if (!moving && wasMoving) runtime.fire('stop');
    wasMoving = moving;
    // Physics: player circle collides with static template bodies.
    for (const b of bodiesFromScene(session.scene().entities, session.project.templates)) {
      if (!b.isStatic) continue;
      const cx = Math.max(b.x - b.halfW, Math.min(b.x + b.halfW, player.x));
      const cy = Math.max(b.y - b.halfH, Math.min(b.y + b.halfH, player.y));
      const dx = player.x - cx, dy = player.y - cy;
      const d = Math.hypot(dx, dy);
      if (d > 0 && d < player.r) {
        player.x = cx + (dx / d) * player.r;
        player.y = cy + (dy / d) * player.r;
      } else if (d === 0) { player.y = b.y - b.halfH - player.r; }
    }
    // Navigation: A* over grid baked from static bodies, to nearest orb.
    if (session.pie.tick % 20 === 0) {
      const orbs = session.scene().entities.filter((e) =>
        session.project.templates.find((t) => t.templateId === e.templateId)?.kind === 'orb');
      const target = orbs.sort((a, b2) =>
        Math.hypot(a.position[0] - player.x, a.position[1] - player.y) -
        Math.hypot(b2.position[0] - player.x, b2.position[1] - player.y))[0];
      if (target) {
        const nav = buildNavGrid(
          bodiesFromScene(session.scene().entities, session.project.templates),
          { width: canvas.width, height: canvas.height }, 40);
        navPath = findPath(nav, [player.x, player.y],
          [target.position[0], target.position[1]]);
      } else navPath = [];
    }
    for (const e of [...session.scene().entities]) {
      const template = session.project.templates.find((t) => t.templateId === e.templateId);
      if (template?.kind === 'orb' &&
          Math.hypot(e.position[0] - player.x, e.position[1] - player.y) < player.r + 16) {
        session.remove(e.id); player.score++; runtime.fire('collect', e.id);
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
  const showColliders = ($('dbg-colliders') as HTMLInputElement)?.checked;
  const showNav = ($('dbg-nav') as HTMLInputElement)?.checked;
  const showPath = ($('dbg-path') as HTMLInputElement)?.checked;
  if (showColliders || showNav || showPath) {
    const bodies = bodiesFromScene(session.scene().entities, session.project.templates);
    const nav = buildNavGrid(bodies, { width: canvas.width, height: canvas.height }, 40);
    for (const c of debugOverlay({ bodies, nav, path: showPath ? navPath : [],
      showColliders, showNav })) {
      if (c.type === 'cell') { ctx.fillStyle = 'rgba(248,113,113,.18)'; ctx.fillRect(c.x, c.y, c.size, c.size); }
      else if (c.type === 'circle') { ctx.strokeStyle = c.color; ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, 7); ctx.stroke(); }
      else if (c.type === 'box') { ctx.strokeStyle = c.color; ctx.strokeRect(c.x, c.y, c.w, c.h); }
      else if (c.type === 'label') { ctx.fillStyle = '#e2e8f0'; ctx.font = '11px system-ui'; ctx.fillText(c.text, c.x - 24, c.y); }
      else if (c.type === 'path') {
        ctx.strokeStyle = '#22d3ee'; ctx.lineWidth = 3; ctx.beginPath();
        c.points.forEach(([x, y], i) => i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y));
        ctx.stroke(); ctx.lineWidth = 1;
      }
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
  else { session.addLogic({ kind: 'quest', id: 'collect-quest', title: 'Collect orbs', target: 3 });
session.addLogic({ kind: 'trigger', id: 'on-collect', event: 'collect', once: false,
  actions: [{ type: 'add-score', amount: 10 },
    { type: 'advance-quest', questId: 'collect-quest', amount: 1 }] });
session.addLogic({ kind: 'state-machine', id: 'player', initial: 'idle',
  transitions: [{ from: 'idle', event: 'move', to: 'moving' },
    { from: 'moving', event: 'stop', to: 'idle' },
    { from: 'moving', event: 'collect', to: 'collecting' },
    { from: 'collecting', event: 'move', to: 'moving' },
    { from: 'idle', event: 'collect', to: 'collecting' }] });
session.play(); $('play').textContent = 'Pause'; }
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

// ---- Authoring panels (behind closed menu): material, animation,
// audio, HUD. Each Apply writes manual overrides over generated
// values on the selected entity; HUD also drives the live score.
import {
  materialPreview, materialOverrides, animTimeline, animOverrides,
  audioOverrides, hudLayout, hudOverrides, GENERATED_AUDIO, GENERATED_HUD,
} from '../src/creation/panels.js';
import type { HudWidget } from '../src/creation/panels.js';
const num = (id: string) => Number(($(id) as HTMLInputElement).value);
const hudWidgets: HudWidget[] = structuredClone(GENERATED_HUD);
function applyEdits(edits: [string, unknown][], note: string) {
  if (!selectedId) { status('· select an entity first'); return; }
  for (const [field, value] of edits) {
    session.setOverride(selectedId, field as `params.${string}`, value as never);
  }
  refreshInspector(); status(note);
}
function drawMaterial() {
  const t = { roughness: num('mat-rough'), metalness: num('mat-metal'),
    noiseScale: num('mat-noise'), emission: num('mat-emit') };
  const prev = materialPreview(t, 24);
  const c = $('mat-preview') as HTMLCanvasElement;
  const g = c.getContext('2d')!;
  const cell = c.width / prev.n;
  prev.pixels.forEach((p, i) => {
    g.fillStyle = `rgb(${p.map((v) => Math.round(v * 255)).join(',')})`;
    g.fillRect((i % prev.n) * cell, Math.floor(i / prev.n) * cell, cell + 1, cell + 1);
  });
  return t;
}
for (const id of ['mat-rough', 'mat-metal', 'mat-noise', 'mat-emit']) {
  $(id).addEventListener('input', drawMaterial);
}
$('apply-material').onclick = () =>
  applyEdits(materialOverrides(drawMaterial()), '· material override applied');
function drawAnim() {
  const t = { stride: num('anim-stride'), speed: num('anim-speed'),
    blend: num('anim-blend'), fadeSeconds: num('anim-fade') };
  const strip = animTimeline(t, 48);
  const c = $('anim-strip') as HTMLCanvasElement;
  const g = c.getContext('2d')!;
  g.fillStyle = '#0b1220'; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = '#59bfff'; g.lineWidth = 2; g.beginPath();
  strip.forEach((v, i) => {
    const x = (i / (strip.length - 1)) * c.width;
    const y = c.height - 6 - (v - 0.9) * 300;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  });
  g.stroke();
  return t;
}
for (const id of ['anim-stride', 'anim-speed', 'anim-blend', 'anim-fade']) {
  $(id).addEventListener('input', drawAnim);
}
$('apply-anim').onclick = () =>
  applyEdits(animOverrides(drawAnim()), '· animation override applied');
const busRows = GENERATED_AUDIO.buses.map((b) => {
  const row = document.createElement('div');
  row.innerHTML = `<label>${b.name} dB <input id="bus-${b.name}-gain" type="range" min="-24" max="6" step="1" value="${b.gainDb}"></label>
    <label>pan <input id="bus-${b.name}-pan" type="range" min="-1" max="1" step="0.1" value="${b.pan}"></label>
    <label><input id="bus-${b.name}-mute" type="checkbox"> mute</label>`;
  $('aud-buses').appendChild(row);
  return b.name;
});
$('apply-audio').onclick = () => applyEdits(audioOverrides({
  eventName: ($('aud-event') as HTMLInputElement).value || 'collect',
  pitch: num('aud-pitch'), attenuation: num('aud-atten'),
  buses: busRows.map((name) => ({
    name, gainDb: num(`bus-${name}-gain`), pan: num(`bus-${name}-pan`),
    muted: ($(`bus-${name}-mute`) as HTMLInputElement).checked,
  })),
}), '· audio override applied');
$('apply-hud').onclick = () => {
  const score = hudWidgets[0];
  score.text = ($('hud-text') as HTMLInputElement).value || 'Score {score}';
  score.anchor = ($('hud-anchor') as HTMLSelectElement).value as HudWidget['anchor'];
  score.scale = num('hud-scale'); score.opacity = num('hud-opacity');
  const layout = hudLayout(score, canvas.width, canvas.height);
  const hud = $('hud');
  hud.textContent = score.text.replace('{score}', String(player.score));
  hud.style.left = `${Math.max(10, layout.x - (score.anchor.includes('right') ? 180 : score.anchor.includes('center') ? 90 : 0))}px`;
  hud.style.top = `${Math.max(10, layout.y - layout.fontPx)}px`;
  hud.style.fontSize = `${layout.fontPx}px`;
  hud.style.opacity = String(score.opacity);
  applyEdits(hudOverrides(hudWidgets), '· HUD override applied');
};
drawMaterial(); drawAnim();

$('apply-logic').onclick = () => {
  const target = Math.max(1, Math.round(num('quest-target')));
  session.removeLogic('collect-quest');
  session.addLogic({ kind: 'quest', id: 'collect-quest', title: 'Collect orbs', target });
  runtime.setDefs(session.project.logic);
  status(`· quest authored: collect ${target}`);
};
