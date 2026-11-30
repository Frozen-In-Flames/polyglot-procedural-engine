// demo/desktop.ts - "Spatial Web Desktop": five panels as real
// geometry in the SDF raymarcher, showing live procedural content.
//
// The scene lives in src/scene/desktop.ts: a seeded arc of
// rounded-box panels, picked / focused / dragged / collapsed /
// closed as scene state, rendered here by CPU sphere tracing of
// the composed SDF tree (the Living World demo's discipline: what
// the v3.5.0 suite grades is what this page shows). Every
// interaction is committed as an event on a scene sheet (seed +
// sparse events, pure evaluation, the Director discipline), so
// the performance on the panels can be saved, loaded and replayed
// exactly, digest for digest.
import {
  DESKTOP_PANELS, DESKTOP_TITLES, PANEL_DEPTH,
  PANEL_HEIGHT, HEADER_HEIGHT, PAINT_PALETTE,
  makeDesktopState, desktopLayout, desktopSdf, shadeDesktop, pickDesktopPanel, panelLocal,
  desktopPanelTransform, applyDesktopEvent, parseDesktopSheet,
  serializeDesktopSheet, evaluateDesktopSheet, desktopDigest,
  desktopArrangementForAspect, desktopCameraForAspect,
  cameraBasis, makeLoop, stepLoop,
  type DesktopState, type DesktopEvent, type DesktopPanelId, type DesktopSheet,
  type DesktopArrangement, type DesktopCamera, type DesktopFrameRect,
  type SdfNode, type Vec3, type LoopState,
} from '../src/index.js';

const canvas = document.getElementById('scene') as HTMLCanvasElement;
const statusEl = document.getElementById('status') as HTMLDivElement;
const logEl = document.getElementById('world-log') as HTMLPreElement;
const dockEl = document.getElementById('dock') as HTMLDivElement;
const listEl = document.getElementById('panel-list') as HTMLUListElement;
const hudEl = document.getElementById('hud') as HTMLDivElement;
const sideEl = document.getElementById('side') as HTMLDivElement;
const hintEl = document.getElementById('hint') as HTMLDivElement;
const menuBtn = document.getElementById('menu-open') as HTMLButtonElement;
const seedInput = document.getElementById('seed') as HTMLInputElement;
const btnReset = document.getElementById('btn-reset') as HTMLButtonElement;
const btnSave = document.getElementById('btn-save') as HTMLButtonElement;
const btnLoad = document.getElementById('btn-load') as HTMLButtonElement;
const btnReplay = document.getElementById('btn-replay') as HTMLButtonElement;
const sheetFile = document.getElementById('sheet-file') as HTMLInputElement;

function setStatus(msg: string): void {
  statusEl.textContent = msg;
}

// ---------------------------------------------------------------------------
// State, sheet, modes.
// ---------------------------------------------------------------------------
type Mode = 'live' | 'replaying';
let mode: Mode = 'live';
let seed = Number(seedInput.value) || 20261129;
let arrangement: DesktopArrangement = desktopArrangementForAspect(
  window.innerWidth / window.innerHeight);
let state: DesktopState = makeDesktopState(seed, arrangement);
let loop: LoopState = makeLoop();
let liveEvents: DesktopEvent[] = [];
let replaySheet: DesktopSheet | null = null;
let replayTick = 0;
let expectedDigest: string | null = null;
let replayNote = '';

/** Commit an interaction: fold it into the live state and record
 *  it on the sheet. One path for both, so live and replay agree.
 *  A fresh commit after loading a sheet extends that sheet, so
 *  the stored sheet is dropped and Replay falls back to the live
 *  event list. */
function commit(ev: DesktopEvent): void {
  applyDesktopEvent(state, ev);
  liveEvents.push(ev);
  replaySheet = null;
  btnReplay.disabled = false;
}

function rebuild(newSeed: number): void {
  seed = newSeed;
  arrangement = desktopArrangementForAspect(window.innerWidth / window.innerHeight);
  state = makeDesktopState(seed, arrangement);
  loop = makeLoop();
  liveEvents = [];
  replaySheet = null;
  mode = 'live';
  btnReplay.disabled = true;
  expectedDigest = null;
  replayNote = '';
  refitView(true);
  refreshDock();
  refreshList();
}

/** The sheet of the current performance: v2, carrying the
 *  arrangement it is being performed under. */
function currentSheet(): DesktopSheet {
  return {
    format: 'ppe-desktop-sheet',
    version: 2,
    seed,
    arrangement: state.arrangement,
    durationTicks: state.tick,
    events: liveEvents,
  };
}

// ---------------------------------------------------------------------------
// Camera and rays: the fitted camera (v3.5.1). The engine fits
// the camera to the viewport aspect and to the frame rectangle
// this page's own overlays leave free, so the whole arrangement
// is inside the frame and clear of the HUD cards at any window
// shape. The fit is recomputed when the rectangle changes
// (resize, cards opened or closed); crossing into the other
// viewport class re-evaluates the recorded performance under
// the other arrangement, same seed, same events.
// ---------------------------------------------------------------------------
const overlayEls = [hudEl, sideEl, dockEl, hintEl, menuBtn];

function windowAspect(): number {
  return window.innerWidth / window.innerHeight;
}

/** The frame rectangle, in NDC, that the overlays leave free:
 *  top-anchored overlays (the two cards, the menu button) bound
 *  it from above, bottom-anchored ones (dock, hint) from below. */
function frameRect(): DesktopFrameRect {
  const W = window.innerWidth, H = window.innerHeight;
  let topPx = 0, bottomPx = 0;
  for (const el of overlayEls) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (r.top < H / 2) topPx = Math.max(topPx, r.bottom);
    else bottomPx = Math.max(bottomPx, H - r.top);
  }
  const GAP = 10, M = 0.03;
  let top = 1 - (2 * (topPx + GAP)) / H;
  let bottom = -1 + (2 * (bottomPx + GAP)) / H;
  if (top - bottom < 0.5) {
    // The overlays cover most of the frame: frame to the full
    // window rather than a sliver between them.
    top = 1 - M;
    bottom = -1 + M;
  }
  return { left: -1 + M, right: 1 - M, bottom, top };
}

let view: DesktopCamera = desktopCameraForAspect(state, windowAspect(), frameRect());
let viewKey = '';
function refitView(force = false): void {
  const aspect = windowAspect();
  const rect = frameRect();
  const key = [
    aspect.toFixed(4), rect.left.toFixed(3), rect.right.toFixed(3),
    rect.bottom.toFixed(3), rect.top.toFixed(3), state.arrangement, state.seed,
  ].join('|');
  if (!force && key === viewKey) return;
  viewKey = key;
  view = desktopCameraForAspect(state, aspect, rect);
}

/** The viewport crossed into the other class: re-evaluate the
 *  recorded performance under the new arrangement. */
function reframeForAspect(): void {
  const next = desktopArrangementForAspect(windowAspect());
  if (next === state.arrangement) {
    refitView(true);
    return;
  }
  arrangement = next;
  const events = (mode === 'replaying' && replaySheet) ? replaySheet.events : liveEvents;
  const tick = state.tick;
  mode = 'live';
  replaySheet = null;
  expectedDigest = null;
  replayNote = '';
  state = evaluateDesktopSheet({ ...currentSheet(), arrangement: next, events }, tick);
  liveEvents = [...events];
  btnReplay.disabled = liveEvents.length === 0;
  frameTree = desktopSdf(state);
  refitView(true);
  refreshDock();
  refreshList();
  setStatus(`viewport crossed into the ${next} class: the same performance, re-evaluated under the ${next} arrangement.`);
}
window.addEventListener('resize', reframeForAspect);

function rayFor(nx: number, ny: number, aspect: number): { ro: Vec3; rd: Vec3 } {
  const basis = cameraBasis({ pos: view.pos, target: view.target, fovY: view.fovY, aspect });
  const tanF = Math.tan(view.fovY / 2);
  // Invert the lens shift: the pixel at NDC (nx, ny) sees the
  // scene point whose unshifted projection is (nx - shiftX,
  // ny - shiftY).
  const ux = nx - view.shiftX, uy = ny - view.shiftY;
  const d: Vec3 = [
    basis.fwd[0] + basis.right[0] * ux * tanF * aspect + basis.up[0] * uy * tanF,
    basis.fwd[1] + basis.right[1] * ux * tanF * aspect + basis.up[1] * uy * tanF,
    basis.fwd[2] + basis.right[2] * ux * tanF * aspect + basis.up[2] * uy * tanF,
  ];
  const dl = Math.hypot(d[0], d[1], d[2]) || 1;
  return { ro: view.pos, rd: [d[0] / dl, d[1] / dl, d[2] / dl] };
}

function pointerRay(e: PointerEvent): { ro: Vec3; rd: Vec3 } {
  // The offscreen render is stretched to the window, so a client
  // point maps to the same fraction of the render; the frustum
  // aspect is the render's, not the window's.
  const [W, H] = resSize;
  const nx = (2 * e.clientX) / window.innerWidth - 1;
  const ny = 1 - (2 * e.clientY) / window.innerHeight;
  return rayFor(nx, ny, W / H);
}

// ---------------------------------------------------------------------------
// Dock and panel list (DOM HUD controls for scene state).
// ---------------------------------------------------------------------------
const dockBtns = new Map<DesktopPanelId, HTMLButtonElement>();
for (const id of DESKTOP_PANELS) {
  const b = document.createElement('button');
  b.textContent = DESKTOP_TITLES[id];
  b.onclick = () => {
    if (mode !== 'live') return;
    const ps = state.panels.find(p => p.id === id)!;
    if (!ps.open) {
      commit({ tick: state.tick, type: 'open', panel: id, open: true });
      setStatus(`${DESKTOP_TITLES[id]} reopened from the dock.`);
    } else if (state.focused !== id) {
      commit({ tick: state.tick, type: 'focus', panel: id });
      setStatus(`${DESKTOP_TITLES[id]} focused: it steps forward out of the arc.`);
    }
    refreshDock();
    refreshList();
  };
  dockEl.appendChild(b);
  dockBtns.set(id, b);
}

function refreshDock(): void {
  for (const id of DESKTOP_PANELS) {
    const b = dockBtns.get(id)!;
    const ps = state.panels.find(p => p.id === id)!;
    b.classList.toggle('focused', state.focused === id && ps.open);
    b.classList.toggle('shut', !ps.open);
  }
}

function refreshList(): void {
  listEl.innerHTML = '';
  for (const id of DESKTOP_PANELS) {
    const ps = state.panels.find(p => p.id === id)!;
    const li = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = DESKTOP_TITLES[id] + (ps.open ? '' : ' (shut)');
    const btns = document.createElement('span');
    const bCollapse = document.createElement('button');
    bCollapse.textContent = ps.collapsed ? 'Expand' : 'Collapse';
    bCollapse.disabled = !ps.open || mode !== 'live';
    bCollapse.onclick = () => {
      commit({ tick: state.tick, type: 'collapse', panel: id, collapsed: !ps.collapsed });
      setStatus(ps.collapsed
        ? `${DESKTOP_TITLES[id]} collapsed to its header band.`
        : `${DESKTOP_TITLES[id]} expanded.`);
      refreshDock();
      refreshList();
    };
    const bClose = document.createElement('button');
    bClose.textContent = ps.open ? 'Close' : 'Open';
    bClose.disabled = mode !== 'live';
    bClose.onclick = () => {
      commit({ tick: state.tick, type: 'open', panel: id, open: !ps.open });
      setStatus(ps.open
        ? `${DESKTOP_TITLES[id]} closed: it leaves the scene field entirely.`
        : `${DESKTOP_TITLES[id]} reopened.`);
      refreshDock();
      refreshList();
    };
    btns.append(bCollapse, document.createTextNode(' '), bClose);
    li.append(name, btns);
    listEl.appendChild(li);
  }
}

// ---------------------------------------------------------------------------
// Sheet controls: save, load, replay.
// ---------------------------------------------------------------------------
btnReset.onclick = () => {
  const v = Number(seedInput.value);
  rebuild(Number.isInteger(v) ? v : seed);
  setStatus(`desktop rebuilt from the seed. Same seed, same ${arrangement}, same tree.`);
};
btnSave.onclick = () => {
  const sheet = currentSheet();
  const blob = new Blob([serializeDesktopSheet(sheet)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'ppe-desktop-sheet.json';
  a.click();
  URL.revokeObjectURL(a.href);
  setStatus(`sheet saved: ${liveEvents.length} events over ${state.tick} ticks, seed ${seed}.`);
};
btnLoad.onclick = () => sheetFile.click();
sheetFile.addEventListener('change', async () => {
  const f = sheetFile.files?.[0];
  if (!f) return;
  try {
    const sheet = parseDesktopSheet(JSON.parse(await f.text()));
    rebuild(sheet.seed);
    seedInput.value = String(sheet.seed);
    replaySheet = sheet;
    liveEvents = [...sheet.events];
    expectedDigest = null;
    btnReplay.disabled = false;
    setStatus(`sheet loaded: ${sheet.events.length} events over ${sheet.durationTicks} ticks, seed ${sheet.seed}. Replay performs it from a fresh desktop.`);
  } catch (err) {
    setStatus('that file is not a valid desktop sheet: ' + (err as Error).message);
  }
});
btnReplay.onclick = () => {
  if (mode === 'replaying') return;
  const sheet: DesktopSheet = replaySheet ?? currentSheet();
  expectedDigest = desktopDigest(state);
  replaySheet = sheet;
  replayTick = 0;
  mode = 'replaying';
  state = evaluateDesktopSheet(sheet, 0);
  replayNote = `replaying ${sheet.events.length} events over ${sheet.durationTicks} ticks`;
  setStatus('replay: the sheet performs the desktop from the seed. Interaction is paused.');
  refreshDock();
  refreshList();
};

// ---------------------------------------------------------------------------
// Pointer interaction: pick, focus, drag, paint. All against the
// real SDF tree (one build per frame, shared with the render).
// ---------------------------------------------------------------------------
let frameTree: SdfNode = desktopSdf(state);
interface DragSession {
  panel: DesktopPanelId;
  planePoint: Vec3;
  planeNormal: Vec3;
  grabPoint: Vec3;
  startCenter: Vec3;
  moved: boolean;
}
interface PaintSession {
  points: [number, number][];
}
let drag: DragSession | null = null;
let paint: PaintSession | null = null;
let previewStroke: [number, number][] | null = null;

const DRAG_CLAMPS: [number, number][] = [[-1.2, 1.2], [-0.55, 0.55], [-0.45, 0.45]];
const clampOffset = (o: Vec3): Vec3 => [
  Math.min(DRAG_CLAMPS[0][1], Math.max(DRAG_CLAMPS[0][0], o[0])),
  Math.min(DRAG_CLAMPS[1][1], Math.max(DRAG_CLAMPS[1][0], o[1])),
  Math.min(DRAG_CLAMPS[2][1], Math.max(DRAG_CLAMPS[2][0], o[2])),
];

canvas.addEventListener('pointerdown', (e) => {
  if (mode !== 'live') return;
  const { ro, rd } = pointerRay(e);
  let hit = pickDesktopPanel(state, ro, rd, frameTree);
  if (!hit) return;
  const id = hit.panel;
  if (state.focused !== id) {
    // Focusing moves the panel, so pick again against the moved
    // scene before setting up paint or drag from the hit point.
    commit({ tick: state.tick, type: 'focus', panel: id });
    refreshDock();
    frameTree = desktopSdf(state);
    hit = pickDesktopPanel(state, ro, rd, frameTree);
    if (!hit || hit.panel !== id) return;
  }
  const loc = panelLocal(state, id, hit.point);
  if (id === 'paint' && loc.lz > PANEL_DEPTH / 2 - 0.004
    && loc.u > 0.03 && loc.u < 0.97 && loc.v > 0.03 && loc.v < 0.97) {
    paint = { points: [[loc.u, loc.v]] };
    previewStroke = paint.points;
    return;
  }
  const t = desktopPanelTransform(state, id);
  drag = {
    panel: id,
    planePoint: hit.point,
    planeNormal: [Math.sin(t.yaw), 0, Math.cos(t.yaw)],
    grabPoint: hit.point,
    startCenter: t.center,
    moved: false,
  };
});

window.addEventListener('pointermove', (e) => {
  if (mode !== 'live') return;
  const { ro, rd } = pointerRay(e);
  if (paint) {
    const hit = pickDesktopPanel(state, ro, rd, frameTree);
    if (hit && hit.panel === 'paint') {
      const loc = panelLocal(state, 'paint', hit.point);
      const last = paint.points[paint.points.length - 1];
      const du = loc.u - last[0], dv = loc.v - last[1];
      if (du * du + dv * dv > 0.008 * 0.008 && paint.points.length < 512) {
        paint.points.push([
          Math.min(1, Math.max(0, loc.u)),
          Math.min(1, Math.max(0, loc.v)),
        ]);
      }
    }
    return;
  }
  if (!drag) return;
  const n = drag.planeNormal;
  const denom = rd[0] * n[0] + rd[1] * n[1] + rd[2] * n[2];
  if (Math.abs(denom) < 1e-6) return;
  const s = ((drag.planePoint[0] - ro[0]) * n[0]
    + (drag.planePoint[1] - ro[1]) * n[1]
    + (drag.planePoint[2] - ro[2]) * n[2]) / denom;
  if (s <= 0) return;
  const p: Vec3 = [ro[0] + rd[0] * s, ro[1] + rd[1] * s, ro[2] + rd[2] * s];
  // The effective center is layout + offset + focus lift (+ the
  // collapse shift on Y). Solve for the offset that puts the
  // center at startCenter + pointer displacement.
  const layout = desktopLayout(seed, state.arrangement)[drag.panel];
  const ps = state.panels.find(p => p.id === drag!.panel)!;
  const lift: Vec3 = state.focused === drag.panel
    ? [n[0] * 0.38, 0, n[2] * 0.38] : [0, 0, 0];
  const shiftY = ps.collapsed ? (PANEL_HEIGHT - HEADER_HEIGHT) / 2 : 0;
  const newCenter: Vec3 = [
    drag.startCenter[0] + (p[0] - drag.grabPoint[0]),
    drag.startCenter[1] + (p[1] - drag.grabPoint[1]),
    drag.startCenter[2] + (p[2] - drag.grabPoint[2]),
  ];
  ps.offset = clampOffset([
    newCenter[0] - layout.center[0] - lift[0],
    newCenter[1] - layout.center[1] - lift[1] - shiftY,
    newCenter[2] - layout.center[2] - lift[2],
  ]);
  state.structureVersion++;
  drag.moved = true;
});

window.addEventListener('pointerup', () => {
  if (paint) {
    if (paint.points.length > 0) {
      commit({ tick: state.tick, type: 'paint', panel: 'paint', points: paint.points });
      setStatus(`stroke recorded: ${paint.points.length} points. It stays on the surface as emission, and on the sheet as an event.`);
    }
    paint = null;
    previewStroke = null;
  }
  if (drag && drag.moved) {
    const ps = state.panels.find(p => p.id === drag!.panel)!;
    commit({ tick: state.tick, type: 'drag', panel: drag.panel, offset: [...ps.offset] as Vec3 });
    setStatus(`${DESKTOP_TITLES[drag.panel]} dragged. The sheet carries the new offset.`);
  }
  drag = null;
});

// ---------------------------------------------------------------------------
// Render: CPU sphere trace of the composed desktop tree into an
// offscreen canvas at adaptive resolution (the Living World
// demo's render discipline).
// ---------------------------------------------------------------------------
const off = document.createElement('canvas');
const offCtx = off.getContext('2d') as CanvasRenderingContext2D;
const viewCtx = canvas.getContext('2d') as CanvasRenderingContext2D;
// Resolution levels are heights; the width follows the window
// aspect, so the render's frustum is the window's frustum (the
// v3.5.0 levels were fixed 16:9 and stretched, which is part of
// why the arc overflowed the frame it was graded in).
const RES_HEIGHTS = [180, 144, 108, 90];
let resIdx = 1;
let resSize: [number, number] = [256, 144];
let img: ImageData | null = null;
let renderMs = 0;
let raysLastFrame = 0;
let cachedDigest = desktopDigest(state);

function computeResSize(): [number, number] {
  const h = RES_HEIGHTS[resIdx];
  const w = Math.max(48, Math.min(640, Math.round(h * windowAspect())));
  return [w, h];
}

function ensureSize(): void {
  resSize = computeResSize();
  const [w, h] = resSize;
  if (off.width !== w || off.height !== h) {
    off.width = w;
    off.height = h;
    img = offCtx.createImageData(w, h);
  }
  const cw = window.innerWidth;
  const ch = window.innerHeight;
  if (canvas.width !== cw || canvas.height !== ch) {
    canvas.width = cw;
    canvas.height = ch;
  }
}

function render(): void {
  ensureSize();
  const [W, H] = resSize;
  if (!img) return;
  const t0 = performance.now();
  frameTree = desktopSdf(state);
  const stats = { tick: state.tick, frameMs: renderMs, rays: raysLastFrame, digest: cachedDigest };
  // Paint preview: the in-progress stroke renders as emission, in
  // the palette color it will be committed with, before it lands
  // on the sheet on release.
  let previewPushed = false;
  if (previewStroke && previewStroke.length > 0) {
    state.strokes.push({
      points: previewStroke,
      color: [...PAINT_PALETTE[state.strokes.length % PAINT_PALETTE.length]] as Vec3,
    });
    previewPushed = true;
  }
  const data = img.data;
  let k = 0;
  for (let y = 0; y < H; y++) {
    const ny = 1 - (2 * (y + 0.5)) / H;
    for (let x = 0; x < W; x++) {
      const nx = (2 * (x + 0.5)) / W - 1;
      const { ro, rd } = rayFor(nx, ny, W / H);
      const col = shadeDesktop(state, ro, rd, stats, frameTree);
      for (let c = 0; c < 3; c++) {
        const v = col[c];
        data[k++] = Math.round(255 * (v / (1 + v)));
      }
      data[k++] = 255;
    }
  }
  if (previewPushed) state.strokes.pop();
  raysLastFrame = W * H;
  offCtx.putImageData(img, 0, 0);
  viewCtx.imageSmoothingEnabled = false;
  viewCtx.drawImage(off, 0, 0, canvas.width, canvas.height);
  renderMs = performance.now() - t0;
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------
let frameNo = 0;
let slowFrames = 0;
function hud(): void {
  refitView();
  cachedDigest = desktopDigest(state);
  const [W, H] = resSize;
  const lines = [
    `mode ${mode.toUpperCase()} · tick ${state.tick} (60 Hz)`,
    `seed ${seed}`,
    `focus ${state.focused ?? 'none'}`,
    `panels open ${state.panels.filter(p => p.open).length}/${DESKTOP_PANELS.length}`,
    `strokes ${state.strokes.length} on paint`,
    `events on sheet ${liveEvents.length}`,
    `digest ${cachedDigest}`,
    ...(replayNote ? [replayNote] : []),
    `render ${W}x${H}, ${raysLastFrame} rays, ${renderMs.toFixed(0)} ms`,
    'demo render marches the SDF tree on the CPU;',
    'the suite grades the same tree and its GLSL.',
  ];
  logEl.textContent = lines.join('\n');
}

// ---------------------------------------------------------------------------
// Frame loop
// ---------------------------------------------------------------------------
let last = performance.now();
function frame(): void {
  const now = performance.now();
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  stepLoop(loop, dt, () => {
    if (mode === 'replaying' && replaySheet) {
      replayTick++;
      state = evaluateDesktopSheet(replaySheet, replayTick);
      if (replayTick >= replaySheet.durationTicks) {
        const finalDigest = desktopDigest(state);
        replayNote = expectedDigest
          ? (finalDigest === expectedDigest
            ? `replay digest ${finalDigest} MATCHES the live performance exactly`
            : `replay digest ${finalDigest} differs from the live ${expectedDigest}`)
          : `replay finished at digest ${finalDigest}`;
        mode = 'live';
        liveEvents = [...replaySheet.events];
        setStatus('replay ended. ' + replayNote + '.');
        refreshDock();
        refreshList();
      }
    } else {
      state.tick++;
    }
  });
  render();
  frameNo++;
  if (frameNo % 6 === 0) hud();
  if (renderMs > 70) {
    slowFrames++;
    if (slowFrames >= 20 && resIdx < RES_HEIGHTS.length - 1) {
      resIdx++;
      slowFrames = 0;
    }
  } else {
    slowFrames = 0;
    if (renderMs < 20 && resIdx > 0 && frameNo % 240 === 0) resIdx--;
  }
  requestAnimationFrame(frame);
}

refreshDock();
refreshList();
refitView(true);
setStatus(`ready: the ${arrangement} is built from the seed and framed to this window. Click the paint panel and draw; the console panel is reporting this scene back at itself.`);
frame();
