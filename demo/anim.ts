// Direct Mesh Control demo: Rig To Mesh by anatomy, click-and-drag
// posing, and the G/R/S hotkey grammar, integrated in the engine's
// 3D demo surface. The mesh is generated from the anatomical rig and
// skinned every frame; nothing here is an asset file.
import { DirectMeshControl, HotkeyController } from '../src/anim/mesh-control.js';
import type { Vec3 } from '../src/anim/runtime.js';

const canvas = document.getElementById('stage') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const statusEl = document.getElementById('status')!;
const control = new DirectMeshControl(1.8);
const hotkeys = new HotkeyController();
control.selected = 'wristL';

let yaw = 0.55, pitch = 0.12, dist = 3.05;
const CENTER: Vec3 = [0, 0.95, 0];
function camBasis() {
  const fwd: Vec3 = [-Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
  const right: Vec3 = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const up: Vec3 = [
    right[1] * fwd[2] - right[2] * fwd[1],
    right[2] * fwd[0] - right[0] * fwd[2],
    right[0] * fwd[1] - right[1] * fwd[0]];
  return { fwd, right, up };
}
function project(p: Vec3): [number, number, number] {
  const { fwd, right, up } = camBasis();
  const d: Vec3 = [p[0] - CENTER[0], p[1] - CENTER[1], p[2] - CENTER[2]];
  const x = d[0] * right[0] + d[1] * right[1] + d[2] * right[2];
  const y = d[0] * up[0] + d[1] * up[1] + d[2] * up[2];
  const z = -(d[0] * fwd[0] + d[1] * fwd[1] + d[2] * fwd[2]);
  const scale = 620 / Math.max(0.5, dist - z);
  return [490 + x * scale, 330 - y * scale, z];
}

const BONE_COLOR: Record<string, [number, number, number]> = {};
for (const j of control.rig.joints) {
  if (j.name.endsWith('L')) BONE_COLOR[j.name] = [56, 189, 248];       // ice
  else if (j.name.endsWith('R')) BONE_COLOR[j.name] = [249, 115, 22];  // fire
  else if (j.name === 'head' || j.name === 'neck') BONE_COLOR[j.name] = [226, 196, 160];
  else BONE_COLOR[j.name] = [100, 116, 180];
}

function draw() {
  const grad = ctx.createLinearGradient(0, 0, 0, 612);
  grad.addColorStop(0, '#111a38'); grad.addColorStop(1, '#070b18');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 980, 612);
  // Floor grid
  ctx.strokeStyle = 'rgba(71,85,140,.5)'; ctx.lineWidth = 1;
  for (let i = -4; i <= 4; i++) {
    for (const [a, b] of [[[i * 0.5, 0, -2], [i * 0.5, 0, 2]], [[-2, 0, i * 0.5], [2, 0, i * 0.5]]] as [Vec3, Vec3][]) {
      const pa = project(a), pb = project(b);
      ctx.beginPath(); ctx.moveTo(pa[0], pa[1]); ctx.lineTo(pb[0], pb[1]); ctx.stroke();
    }
  }
  const verts = control.posedVertices();
  const proj = verts.map(project);
  const tris: { i: number[]; z: number }[] = [];
  for (let t = 0; t < control.mesh.indices.length; t += 3) {
    const idx = control.mesh.indices.slice(t, t + 3);
    tris.push({ i: idx, z: (proj[idx[0]][2] + proj[idx[1]][2] + proj[idx[2]][2]) / 3 });
  }
  tris.sort((a, b) => a.z - b.z);
  const light: Vec3 = [0.4, 0.8, 0.45];
  for (const tri of tris) {
    const [a, b, c] = tri.i.map(i => verts[i]);
    const u: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v: Vec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n: Vec3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const nl = Math.hypot(...n) || 1; n = [n[0] / nl, n[1] / nl, n[2] / nl];
    const shade = 0.35 + 0.65 * Math.abs(n[0] * light[0] + n[1] * light[1] + n[2] * light[2]);
    const base = BONE_COLOR[control.mesh.boneOf[tri.i[0]]] ?? [148, 163, 184];
    ctx.fillStyle = `rgb(${base.map(x => Math.round(x * shade)).join(',')})`;
    ctx.beginPath();
    tri.i.forEach((vi, k) => k ? ctx.lineTo(proj[vi][0], proj[vi][1]) : ctx.moveTo(proj[vi][0], proj[vi][1]));
    ctx.closePath(); ctx.fill();
  }
  // Skeleton overlay + joints
  ctx.strokeStyle = 'rgba(248,250,252,.55)'; ctx.lineWidth = 2;
  for (const j of control.rig.joints) {
    if (!j.parent) continue;
    const a = project(control.pose.get(j.parent)!), b = project(control.pose.get(j.name)!);
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  }
  for (const j of control.rig.joints) {
    const p = project(control.pose.get(j.name)!);
    const sel = control.selected === j.name;
    ctx.beginPath(); ctx.arc(p[0], p[1], sel ? 9 : 5, 0, Math.PI * 2);
    ctx.fillStyle = sel ? '#facc15' : '#f8fafc'; ctx.fill();
    if (sel) {
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p[0], p[1], 15, 0, Math.PI * 2); ctx.stroke();
      ctx.font = 'bold 17px system-ui'; ctx.fillStyle = '#facc15'; ctx.textAlign = 'left';
      ctx.fillText(j.name, p[0] + 20, p[1] - 12);
    }
  }
  ctx.font = '16px system-ui'; ctx.fillStyle = '#e5e7eb'; ctx.textAlign = 'left';
  ctx.fillText(`mode ${hotkeys.mode}${hotkeys.axis !== 'none' ? ' axis ' + hotkeys.axis.toUpperCase() : ''}` +
    `  select ${hotkeys.selectKind}  joint ${control.selected ?? '-'}` +
    `  keyframes ${control.keyframes.length}`, 18, 30);
}

function setStatus(t: string) { statusEl.textContent = t; }
setStatus('Click and drag a joint. G/R/S then move mouse to grab, rotate, scale.');

// --- Walk cycle: procedural gait posed through the same rig ---
function applyWalk(phase: number) {
  control.pose = new Map([...control.rig.rest].map(([k, v]) => [k, [...v] as Vec3]));
  const s = Math.sin(phase), c = Math.cos(phase);
  control.dragJoint('hips', [0.03 * s, 0.53 * 1.8 + 0.035 * Math.abs(c), 0]);
  control.rotateJoint('hipL', [1, 0, 0], -0.55 * s);
  control.rotateJoint('hipR', [1, 0, 0], 0.55 * s);
  control.rotateJoint('kneeL', [1, 0, 0], Math.max(0, -0.9 * c) + 0.08);
  control.rotateJoint('kneeR', [1, 0, 0], Math.max(0, 0.9 * c) + 0.08);
  control.rotateJoint('shoulderL', [1, 0, 0], 0.5 * s);
  control.rotateJoint('shoulderR', [1, 0, 0], -0.5 * s);
  control.rotateJoint('elbowL', [1, 0, 0], -0.45 - 0.25 * s);
  control.rotateJoint('elbowR', [1, 0, 0], -0.45 + 0.25 * s);
  control.rotateJoint('spine', [0, 1, 0], 0.08 * s);
}

let walking = false, walkPhase = 0, playingKeys = false, keyTime = 0;
let proofStart = 0;
function frame(now: number) {
  if (walking) { walkPhase += 0.045; applyWalk(walkPhase); }
  if (playingKeys && control.keyframes.length >= 2) {
    keyTime = (keyTime + 0.016) % 2;
    control.pose = control.sampleKeyframes(keyTime);
  }
  if (proofStart) {
    const t = (now - proofStart) / 9000;
    if (t >= 1) { proofStart = 0; setStatus('Proof sequence done: drag, step, grab brush, walk, wave.'); }
    else proofPose(t);
  }
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/** Deterministic scripted posing for proof capture: a pure function
 * of t in [0,1], rebuilt from rest every call. */
function proofPose(t: number) {
  control.pose = new Map([...control.rig.rest].map(([k, v]) => [k, [...v] as Vec3]));
  control.offsets = control.mesh.vertices.map(() => [0, 0, 0] as Vec3);
  const seg = (a: number, b: number) => Math.max(0, Math.min(1, (t - a) / (b - a)));
  const ease = (x: number) => x * x * (3 - 2 * x);
  if (t < 0.25) {           // drag left wrist up and out (IK)
    control.selected = 'wristL';
    const f = ease(seg(0, 0.25));
    const rest = control.rig.rest.get('wristL')!;
    control.dragJoint('wristL', [rest[0] + 0.3 * f, rest[1] + 0.62 * f, rest[2] + 0.3 * f]);
    setStatus('Drag wristL: FABRIK arm solve, bone lengths exact');
  } else if (t < 0.45) {    // step right ankle forward (IK leg)
    control.selected = 'ankleR';
    const f = ease(seg(0.25, 0.45));
    const rest = control.rig.rest.get('ankleR')!;
    control.dragJoint('ankleR', [rest[0], rest[1] + 0.28 * Math.sin(f * Math.PI), rest[2] + 0.5 * f]);
    setStatus('Drag ankleR: leg IK step, knee hinge limit enforced');
  } else if (t < 0.62) {    // grab brush pulls chest surface forward
    control.selected = 'chest';
    const f = ease(seg(0.45, 0.62));
    control.grabMesh(control.pose.get('chest')!, [0, 0, 0.34 * f], 0.38);
    setStatus('Grab brush: mesh surface pulled, smoothstep falloff');
  } else if (t < 0.85) {    // walk cycle
    control.selected = 'hips';
    applyWalk(seg(0.62, 0.85) * Math.PI * 4);
    setStatus('Walk cycle posed through the anatomical rig');
  } else {                  // wave: rotate shoulder + elbow oscillation
    control.selected = 'elbowR';
    const f = seg(0.85, 1);
    control.rotateJoint('shoulderR', [0, 0, 1], -2.4 * ease(Math.min(1, f * 2)));
    control.rotateJoint('elbowR', [0, 0, 1], 0.7 * Math.sin(f * Math.PI * 6) * ease(Math.min(1, f * 2)));
    setStatus('Rotate hotkey pose: shoulder raise, elbow wave');
  }
  yaw = 0.55 + 0.35 * Math.sin(t * Math.PI * 2);
}

// --- Pointer: click-and-drag joints / vertices, orbit empty space ---
let drag: { kind: 'joint' | 'vertex' | 'orbit'; joint?: string; center?: Vec3;
  lastX: number; lastY: number } | null = null;
let modalStart: { x: number; y: number; snapshot: ReturnType<DirectMeshControl['snapshot']> } | null = null;

function pointerPos(e: PointerEvent): [number, number] {
  const r = canvas.getBoundingClientRect();
  return [(e.clientX - r.left) * 980 / r.width, (e.clientY - r.top) * 612 / r.height];
}
canvas.addEventListener('pointerdown', e => {
  const [x, y] = pointerPos(e);
  canvas.setPointerCapture(e.pointerId);
  if (hotkeys.mode !== 'none') { // click confirms modal transform
    hotkeys.handleKey('Enter'); modalStart = null;
    setStatus('Confirmed.'); return;
  }
  walking = false; playingKeys = false; proofStart = 0;
  if (hotkeys.selectKind === 'joint') {
    const projected = new Map([...control.pose].map(([k, v]) => {
      const p = project(v); return [k, [p[0], p[1]]] as [string, [number, number]];
    }));
    const picked = control.pickJoint(projected, x, y, 34);
    if (picked) {
      control.selected = picked;
      control.checkpoint();
      drag = { kind: 'joint', joint: picked, lastX: x, lastY: y };
      setStatus(`Dragging ${picked}. Release to set, Ctrl+Z to undo.`);
      return;
    }
  } else {
    const verts = control.posedVertices();
    let best = -1, bestD = 40;
    verts.forEach((v, i) => {
      const p = project(v);
      const dd = Math.hypot(p[0] - x, p[1] - y);
      if (dd < bestD) { bestD = dd; best = i; }
    });
    if (best >= 0) {
      control.checkpoint();
      drag = { kind: 'vertex', center: verts[best], lastX: x, lastY: y };
      setStatus('Grabbing mesh surface. Drag to pull, release to set.');
      return;
    }
  }
  drag = { kind: 'orbit', lastX: x, lastY: y };
});
let lastPointer: [number, number] = [490, 306];
canvas.addEventListener('pointermove', e => {
  const [x, y] = pointerPos(e);
  lastPointer = [x, y];
  const { right, up, fwd } = camBasis();
  const worldPerPixel = dist / 620;
  if (hotkeys.mode !== 'none' && modalStart && control.selected) {
    const dx = x - modalStart.x, dy = y - modalStart.y;
    control.restore(modalStart.snapshot);
    if (hotkeys.mode === 'grab') {
      const delta = hotkeys.dragDelta(dx, dy, right, up, worldPerPixel, e.shiftKey);
      const cur = control.pose.get(control.selected)!;
      control.dragJoint(control.selected,
        [cur[0] + delta[0], cur[1] + delta[1], cur[2] + delta[2]]);
    } else if (hotkeys.mode === 'rotate') {
      control.rotateJoint(control.selected, hotkeys.rotationAxis(fwd),
        hotkeys.dragAngle(dx, e.shiftKey));
    } else if (hotkeys.mode === 'scale') {
      control.scaleJoint(control.selected, hotkeys.dragScale(dy, e.shiftKey));
    }
    return;
  }
  if (!drag) return;
  const dx = x - drag.lastX, dy = y - drag.lastY;
  drag.lastX = x; drag.lastY = y;
  if (drag.kind === 'orbit') {
    yaw -= dx * 0.008; pitch = Math.max(-1.2, Math.min(1.2, pitch + dy * 0.008));
  } else if (drag.kind === 'joint' && drag.joint) {
    const delta = hotkeys.dragDelta(dx, dy, right, up, worldPerPixel, e.shiftKey);
    const cur = control.pose.get(drag.joint)!;
    const err = control.dragJoint(drag.joint,
      [cur[0] + delta[0], cur[1] + delta[1], cur[2] + delta[2]]);
    setStatus(`Dragging ${drag.joint}${err > 0.01 ? ` (limit reached, ${err.toFixed(2)}m short)` : ''}`);
  } else if (drag.kind === 'vertex' && drag.center) {
    const delta = hotkeys.dragDelta(dx, dy, right, up, worldPerPixel, e.shiftKey);
    control.grabMesh(drag.center, delta, 0.38);
    drag.center = [drag.center[0] + delta[0], drag.center[1] + delta[1], drag.center[2] + delta[2]];
  }
});
canvas.addEventListener('pointerup', () => { drag = null; });
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  dist = Math.max(2.2, Math.min(9, dist + Math.sign(e.deltaY) * 0.3));
}, { passive: false });

// --- Hotkeys ---
window.addEventListener('keydown', e => {
  const action = hotkeys.handleKey(e.key, { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey });
  if (action.kind === 'none') return;
  e.preventDefault();
  walking = false; playingKeys = false; proofStart = 0;
  switch (action.kind) {
    case 'mode':
      control.checkpoint();
      modalStart = { x: lastPointer[0], y: lastPointer[1], snapshot: control.snapshot() };
      setStatus(`${action.mode} ${control.selected ?? ''}: move mouse, X/Y/Z axis, Shift precision, click/Enter confirm, Esc cancel.`);
      break;
    case 'axis': setStatus(`Axis lock ${hotkeys.axis.toUpperCase()}`); break;
    case 'cancel':
      if (modalStart) control.restore(modalStart.snapshot);
      modalStart = null; setStatus('Cancelled, pose restored.'); break;
    case 'confirm': modalStart = null; setStatus('Confirmed.'); break;
    case 'undo': setStatus(control.undo() ? 'Undo.' : 'Nothing to undo.'); break;
    case 'redo': setStatus(control.redo() ? 'Redo.' : 'Nothing to redo.'); break;
    case 'keyframe': {
      const t = control.keyframes.length;
      control.recordKeyframe(t);
      setStatus(`Keyframe ${t} recorded at t=${t}. Record another pose, then Play keyframes.`);
      break;
    }
    case 'playpause':
      walking = hotkeys.playing;
      setStatus(walking ? 'Walk cycle playing. Space to stop.' : 'Walk stopped.');
      break;
    case 'select-kind':
      setStatus(`Select mode: ${hotkeys.selectKind}. Click ${hotkeys.selectKind === 'joint' ? 'a joint' : 'the mesh surface'} and drag.`);
      break;
    case 'reset-pose': control.resetPose(); setStatus('Pose reset to anatomical rest.'); break;
    case 'frame': yaw = 0.55; pitch = 0.12; dist = 3.05; setStatus('Camera framed.'); break;
  }
});

document.getElementById('walk')!.addEventListener('click', () => {
  walking = !walking; hotkeys.playing = walking; playingKeys = false; proofStart = 0;
  setStatus(walking ? 'Walk cycle playing.' : 'Walk stopped.');
});
document.getElementById('keyframe')!.addEventListener('click', () => {
  const t = control.keyframes.length;
  control.recordKeyframe(t);
  setStatus(`Keyframe ${t} recorded at t=${t}.`);
});
document.getElementById('playkeys')!.addEventListener('click', () => {
  if (control.keyframes.length < 2) { setStatus('Record at least 2 keyframes first (pose, K, pose, K).'); return; }
  playingKeys = true; walking = false; keyTime = 0;
  setStatus('Playing keyframes.');
});
document.getElementById('reset')!.addEventListener('click', () => {
  walking = false; playingKeys = false; proofStart = 0;
  control.resetPose(); setStatus('Pose reset to anatomical rest.');
});
document.getElementById('proof')!.addEventListener('click', () => {
  walking = false; playingKeys = false;
  proofStart = performance.now();
  setStatus('Proof sequence: drag, step, grab brush, walk, wave.');
});

// Proof-capture hooks: deterministic pose + state readout.
(window as unknown as Record<string, unknown>).__animProof = (t: number) => { proofPose(t); draw(); };
(window as unknown as Record<string, unknown>).__animState = () => ({
  selected: control.selected,
  mode: hotkeys.mode,
  wristL: control.pose.get('wristL'),
  ankleR: control.pose.get('ankleR'),
  vertices: control.mesh.vertices.length,
  joints: control.rig.joints.length,
  status: statusEl.textContent,
});
draw();
