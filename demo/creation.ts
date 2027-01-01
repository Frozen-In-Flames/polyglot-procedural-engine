// Playable first: the scene you edit is the scene you play.
// Editor controls live behind the closed Creation suite menu.
import {
  CreationSession, cookProject, createProject, parseProjectJson, serializeProject,
} from '../src/creation/project.js';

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

const player = { x: 120, y: 320, r: 16, score: 0 };
const keys = new Set<string>();
let drag: { x: number; y: number } | null = null;
addEventListener('keydown', (e) => keys.add(e.key.toLowerCase()));
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointermove', (e) => { if (drag) drag = { x: e.clientX, y: e.clientY }; });
addEventListener('pointerup', () => { drag = null; });

function resize() { canvas.width = innerWidth; canvas.height = innerHeight; }
addEventListener('resize', resize); resize();

function status(extra = '') {
  const p = session.profileSummary();
  $('status').textContent =
    `Project "${session.project.name}" · scene ${session.scene().name} · ` +
    `${session.scene().entities.length} entities · ops ${session.project.contract.ops.length} · ` +
    `PIE ${session.pie.playing ? 'playing' : 'paused'} tick ${session.pie.tick} · ` +
    `${p.fps.toFixed(0)} fps · hash ${session.sceneHash()} ${extra}`;
}

let last = performance.now();
function frame(now: number) {
  const frameMs = now - last; last = now;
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
