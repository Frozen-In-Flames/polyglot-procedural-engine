// scene/desktop.ts - Spatial Web Desktop (v3.5.0): a desktop
// arrangement of window-like panels as real geometry in the SDF
// raymarcher.
//
// Five rounded-box panels stand in a shallow arc at reading
// distance, each one a node in the same SDF tree the engine
// raymarches everywhere else (src/math/sdf.ts), lit by the same
// march. The panels are not pictures of windows and this is not
// an operating system: there is no kernel, no process model and
// no file system here. What each panel shows is live procedural
// content the engine actually generates:
//
//   console  a scrolling readout of real engine state (seed,
//            tick, frame cost, ray count, state digest), typeset
//            in the procedural microfont below.
//   files    a folder tree drawn as nested geometry: one thin
//            box per tree entry, generated from a tree data
//            structure in code. A displayed tree, not a file
//            system, and never described as one.
//   paint    a surface the pointer paints into: strokes are held
//            as data and read back as the surface's emission, so
//            painting changes what the surface emits.
//   text     procedurally typeset lines generated from the
//            scene's own data (seed, panel roster, stroke count).
//            A reading surface; it edits nothing.
//   motion   a panel playing a procedural motion field (orbiting
//            glow blobs over seeded noise), a function of the
//            tick. Playback of generated motion only.
//
// Window management is scene state, not DOM illusion: picking is
// a march against the panel SDFs, focus moves the panel toward
// the viewer along its facing direction and brightens it, drag
// moves its center in its plane, collapse shrinks it to its
// header band in place, and closing removes it from the field.
//
// Determinism is the Director discipline (src/director): the
// whole arrangement is a function of a seed plus a sparse event
// sheet (ppe-desktop-sheet), and evaluateDesktopSheet is a pure
// fold of that sheet, so a recorded performance of panel events
// replays exactly, digest for digest. The scene tree is built
// only of true distances (plane, roundBox, box under translate
// and rotateY, unioned), so its Lipschitz bound is exactly 1 and
// the marcher may step the full field value; the composed bound
// is graded in the suite.
//
// Framing (v3.5.1): the arrangement is a function of the seed
// and a viewport class. Wide viewports get the arc; narrow
// ones (portrait phones) get a stacked column, because the
// arc's panels shrink with the aspect, fall under the
// legibility floor graded in the suite at phone aspects, and
// leave a tall frame mostly empty, while the stack holds its
// panel height at every narrow aspect. The class is part of
// the evaluated state and of sheet v2, so a sheet replays
// under the arrangement it was recorded with.
// The camera itself is a view concern, not state: a pure fit
// (desktopCameraForAspect) that places the camera on its view
// axis at the smallest distance whose projection of every panel
// corner, in the base arrangement and under each focus, falls
// inside a caller-supplied frame rectangle, centered there by
// a lens shift. Hosts pass the rectangle their own overlays
// leave free, so panels are never framed underneath HUD cards.
import type { Vec3 } from '../math/vec.js';
import {
  marchRay, hash3, valueNoise3,
  type SdfNode, type MarchResult,
} from '../math/sdf.js';
import { cameraBasis } from '../render/raymarch.js';
import { Pcg32 } from '../math/determinism.js';

// ---------------------------------------------------------------------------
// Panels, layout constants, camera.
// ---------------------------------------------------------------------------

export const DESKTOP_PANELS = ['console', 'files', 'paint', 'text', 'motion'] as const;
export type DesktopPanelId = (typeof DESKTOP_PANELS)[number];

export const DESKTOP_TITLES: Record<DesktopPanelId, string> = {
  console: 'CONSOLE',
  files: 'FILES',
  paint: 'PAINT',
  text: 'TEXT',
  motion: 'MOTION',
};

export const PANEL_WIDTH = 1.35;
export const PANEL_HEIGHT = 0.95;
export const PANEL_DEPTH = 0.07;
/** Header band height: also the full height of a collapsed panel. */
export const HEADER_HEIGHT = 0.16;
const PANEL_ROUND = 0.03;
const FOCUS_LIFT = 0.38;
const ARC_RADIUS = 3.4;
const ARC_CENTER: Vec3 = [0, 1.5, 1.0];
const ARC_ANGLES = [-1.0, -0.5, 0, 0.5, 1.0];
/** Material id of the ground plane (panels take 0..4 in role order). */
export const GROUND_MAT = 5;

/** The two arrangements a desktop can take, by viewport class.
 *  'arc' is the original shallow arc. 'stack' is a vertical
 *  column facing the viewer, for narrow viewports: at portrait
 *  aspects the arc fits the frame only from a camera distance
 *  where a panel's projected height falls under
 *  DESKTOP_MIN_PANEL_NDC (graded in the suite), while the stack
 *  keeps every panel legible. The names state the geometry. */
export type DesktopArrangement = 'arc' | 'stack';

/** Aspect at or above which the arc is the arrangement.
 *  Below it the stack takes over. 1.05 is the landscape
 *  boundary: at it, the fitted arc holds one panel at 0.21
 *  of the frame height (NDC units, graded in the suite), and
 *  that height only falls as the frame narrows, crossing the
 *  legibility floor before portrait phone aspects (0.11 at
 *  390x844). The stack holds 0.32 at every aspect below the
 *  boundary, and fills a tall frame the arc would leave
 *  mostly empty. */
export const DESKTOP_ARC_MIN_ASPECT = 1.05;

/** Legibility floor: the smallest projected height of one
 *  panel, in NDC units (the frame is 2 tall), at which the
 *  face is still a reading surface rather than a thumbnail.
 *  The arrangement rule above is this floor applied to the
 *  arc; the suite grades both sides of it. */
export const DESKTOP_MIN_PANEL_NDC = 0.14;

/** The viewport class of an aspect ratio (width / height). */
export function desktopArrangementForAspect(aspect: number): DesktopArrangement {
  if (!Number.isFinite(aspect) || aspect <= 0) {
    throw new Error(`desktop: aspect must be a positive finite number, got ${aspect}`);
  }
  return aspect >= DESKTOP_ARC_MIN_ASPECT ? 'arc' : 'stack';
}

const STACK_PITCH = 1.04;
const STACK_CENTER_Y = 2.62;
const STACK_Z = -1.4;

export const DESKTOP_CAMERA: { pos: Vec3; target: Vec3; fovY: number } = {
  pos: [0, 1.55, 2.7],
  target: [0, 1.42, -2.0],
  fovY: 1.0,
};

export interface PanelTransform {
  center: Vec3;
  /** Rotation about Y; the panel's local +Z faces the viewer. */
  yaw: number;
  width: number;
  height: number;
}

/** The seeded base layout under an arrangement: five panels
 *  on a shallow arc facing the viewer ('arc'), or in a vertical
 *  column facing the viewer ('stack'), jittered by the seed
 *  (angle, height, radius on the arc; across, height, depth in
 *  the stack, from the same draw sequence). Pure. */
export function desktopLayout(
  seed: number, arrangement: DesktopArrangement = 'arc',
): Record<DesktopPanelId, PanelTransform> {
  const rng = new Pcg32((seed ^ 0x5eed) >>> 0);
  const out = {} as Record<DesktopPanelId, PanelTransform>;
  DESKTOP_PANELS.forEach((id, i) => {
    const j1 = rng.unit() * 2 - 1;
    const j2 = rng.unit() * 2 - 1;
    const j3 = rng.unit() * 2 - 1;
    if (arrangement === 'stack') {
      out[id] = {
        center: [
          j1 * 0.015,
          STACK_CENTER_Y + (DESKTOP_PANELS.length - 1) / 2 * STACK_PITCH
            - i * STACK_PITCH + j3 * 0.05,
          STACK_Z + j2 * 0.08,
        ],
        yaw: 0,
        width: PANEL_WIDTH,
        height: PANEL_HEIGHT,
      };
      return;
    }
    const angle = ARC_ANGLES[i] + j1 * 0.015;
    const radius = ARC_RADIUS + j2 * 0.08;
    const y = ARC_CENTER[1] + j3 * 0.05;
    out[id] = {
      center: [
        ARC_CENTER[0] + Math.sin(angle) * radius,
        y,
        ARC_CENTER[2] - Math.cos(angle) * radius,
      ],
      yaw: -angle,
      width: PANEL_WIDTH,
      height: PANEL_HEIGHT,
    };
  });
  return out;
}

// ---------------------------------------------------------------------------
// The folder tree (files panel content and geometry source).
// ---------------------------------------------------------------------------

export interface FolderNode {
  name: string;
  kind: 'folder' | 'file';
  children?: FolderNode[];
}

export interface FolderRow {
  name: string;
  kind: 'folder' | 'file';
  depth: number;
}

export const MAX_TREE_ROWS = 10;

/** A folder tree generated from the seed: fixed shape (a root,
 *  three folders, two files each), seeded names. Pure. */
export function buildFolderTree(seed: number): FolderNode {
  const rng = new Pcg32((seed ^ 0xf11e5) >>> 0);
  const pick = (arr: string[], n: number): string[] => {
    const c = [...arr];
    const outNames: string[] = [];
    for (let i = 0; i < n; i++) {
      outNames.push(c.splice(Math.floor(rng.unit() * c.length), 1)[0]);
    }
    return outNames;
  };
  const file = (name: string): FolderNode => ({ name, kind: 'file' });
  const folder = (name: string, kids: string[]): FolderNode => ({
    name, kind: 'folder', children: kids.map(file),
  });
  return {
    name: 'USER',
    kind: 'folder',
    children: [
      folder('DOCUMENTS', pick(['NOTES', 'PLAN', 'IDEAS', 'SPEC', 'LIST'], 2).map(s => `${s}.TXT`)),
      folder('PROJECTS', pick(['ENGINE', 'WORLD', 'AUDIO', 'DEMO'], 2).map(s => `${s}.PPE`)),
      folder('SYSTEM', [
        `${pick(['SYSLOG', 'BOOTLOG'], 1)[0]}.TXT`,
        `${pick(['CORE', 'MATH', 'GLSL'], 1)[0]}.BIN`,
      ]),
    ],
  };
}

/** Preorder flattening with depth, capped at MAX_TREE_ROWS rows. */
export function flattenFolderTree(root: FolderNode): FolderRow[] {
  const rows: FolderRow[] = [];
  const walk = (n: FolderNode, depth: number): void => {
    if (rows.length >= MAX_TREE_ROWS) return;
    rows.push({ name: n.name, kind: n.kind, depth });
    for (const c of n.children ?? []) walk(c, depth + 1);
  };
  walk(root, 0);
  return rows;
}

const ROW_PITCH = 0.068;
const ROW_HALF_H = 0.022;
const ROW_HALF_D = 0.008;

/** Local-space row placement (panel frame, before the panel's own
 *  transform): rows hang below the header band, indented by depth. */
function rowLocal(row: FolderRow, i: number): { c: Vec3; halfW: number } {
  const w = 0.30 + row.name.length * 0.026 + (row.kind === 'folder' ? 0.05 : 0);
  const x = -PANEL_WIDTH / 2 + 0.08 + row.depth * 0.07 + w / 2;
  const y = PANEL_HEIGHT / 2 - HEADER_HEIGHT - 0.05 - i * ROW_PITCH;
  return { c: [x, y, PANEL_DEPTH / 2 + ROW_HALF_D], halfW: w / 2 };
}

// ---------------------------------------------------------------------------
// State.
// ---------------------------------------------------------------------------

export interface DesktopPanelState {
  id: DesktopPanelId;
  open: boolean;
  collapsed: boolean;
  /** Drag offset from the seeded base layout. */
  offset: Vec3;
}

export interface PaintStroke {
  points: [number, number][];
  color: Vec3;
}

export interface DesktopState {
  seed: number;
  /** The arrangement the layout is evaluated under: part of
   *  the evaluated state, carried by sheet v2, and keyed into
   *  the digest, so the same seed under the same viewport
   *  class reproduces the same desktop. */
  arrangement: DesktopArrangement;
  tick: number;
  panels: DesktopPanelState[];
  focused: DesktopPanelId | null;
  strokes: PaintStroke[];
  /** Console log lines, oldest first, capped. Derived from the
   *  event history, so it is part of the deterministic state. */
  log: string[];
  /** Bumped whenever geometry-bearing state changes (focus, drag,
   *  collapse, open), so hosts can cache the SDF tree. */
  structureVersion: number;
}

export const PAINT_PALETTE: Vec3[] = [
  [1.0, 0.45, 0.3],
  [0.35, 0.8, 1.0],
  [1.0, 0.8, 0.35],
  [0.55, 1.0, 0.6],
  [0.8, 0.6, 1.0],
];

const LOG_CAP = 32;

export function makeDesktopState(seed: number, arrangement: DesktopArrangement = 'arc'): DesktopState {
  if (!Number.isInteger(seed)) {
    throw new Error(`desktop: seed must be an integer, got ${seed}`);
  }
  if (arrangement !== 'arc' && arrangement !== 'stack') {
    throw new Error(`desktop: unknown arrangement ${String(arrangement)}`);
  }
  return {
    seed,
    arrangement,
    tick: 0,
    panels: DESKTOP_PANELS.map(id => ({
      id, open: true, collapsed: false, offset: [0, 0, 0] as Vec3,
    })),
    focused: null,
    strokes: [],
    log: ['SCENE BUILT FROM SEED'],
    structureVersion: 0,
  };
}

function panelState(state: DesktopState, id: DesktopPanelId): DesktopPanelState {
  const p = state.panels.find(p => p.id === id);
  if (!p) throw new Error(`desktop: unknown panel ${String(id)}`);
  return p;
}

/** The effective transform of a panel under the current state:
 *  seeded base + drag offset + focus lift, height collapsed to
 *  the header band when collapsed (top edge stays in place). */
export function desktopPanelTransform(state: DesktopState, id: DesktopPanelId): PanelTransform {
  const base = desktopLayout(state.seed, state.arrangement)[id];
  const ps = panelState(state, id);
  const center: Vec3 = [
    base.center[0] + ps.offset[0],
    base.center[1] + ps.offset[1],
    base.center[2] + ps.offset[2],
  ];
  if (state.focused === id) {
    const fx = Math.sin(base.yaw), fz = Math.cos(base.yaw);
    center[0] += fx * FOCUS_LIFT;
    center[2] += fz * FOCUS_LIFT;
  }
  const height = ps.collapsed ? HEADER_HEIGHT : PANEL_HEIGHT;
  if (ps.collapsed) center[1] += (PANEL_HEIGHT - HEADER_HEIGHT) / 2;
  return { center, yaw: base.yaw, width: PANEL_WIDTH, height };
}

/** A point in a panel's local frame: u left-to-right, v
 *  bottom-to-top (both across the effective size), lx/ly/lz the
 *  raw local coordinates in world units. */
export function panelLocal(
  state: DesktopState, id: DesktopPanelId, point: Vec3,
): { u: number; v: number; lx: number; ly: number; lz: number } {
  const t = desktopPanelTransform(state, id);
  const dx = point[0] - t.center[0];
  const dy = point[1] - t.center[1];
  const dz = point[2] - t.center[2];
  const ca = Math.cos(t.yaw), sa = Math.sin(t.yaw);
  const lx = ca * dx - sa * dz;
  const ly = dy;
  const lz = sa * dx + ca * dz;
  return { u: lx / t.width + 0.5, v: ly / t.height + 0.5, lx, ly, lz };
}

// ---------------------------------------------------------------------------
// The SDF scene.
// ---------------------------------------------------------------------------

/** Build the scene tree for a state: ground plane, one rounded
 *  box per open panel, and the files tree rows as thin boxes on
 *  the files panel's face. Only true distances, so the composed
 *  Lipschitz bound is exactly 1. */
export function desktopSdf(state: DesktopState): SdfNode {
  const children: SdfNode[] = [
    { kind: 'plane', n: [0, 1, 0], h: 0, mat: GROUND_MAT },
  ];
  const rows = flattenFolderTree(buildFolderTree(state.seed));
  for (const ps of state.panels) {
    if (!ps.open) continue;
    const idx = DESKTOP_PANELS.indexOf(ps.id);
    const t = desktopPanelTransform(state, ps.id);
    const parts: SdfNode[] = [
      {
        kind: 'roundBox',
        b: [t.width / 2 - PANEL_ROUND, t.height / 2 - PANEL_ROUND, PANEL_DEPTH / 2 - PANEL_ROUND],
        r: PANEL_ROUND,
        mat: idx,
      },
    ];
    if (ps.id === 'files' && !ps.collapsed) {
      rows.forEach((row, i) => {
        const { c, halfW } = rowLocal(row, i);
        parts.push({ kind: 'box', b: [halfW, ROW_HALF_H, ROW_HALF_D], c, mat: idx });
      });
    }
    const inner: SdfNode = parts.length === 1 ? parts[0] : { kind: 'union', children: parts };
    children.push({
      kind: 'translate', t: t.center,
      child: { kind: 'rotateY', a: t.yaw, child: inner },
    });
  }
  return { kind: 'union', children };
}

/** March the desktop scene. The tree is all true distances, so
 *  the Lipschitz bound is passed explicitly as 1 and the marcher
 *  steps the full field value. Normals are not requested: every
 *  surface in this scene (plane, rounded box, box) carries a
 *  closed-form normal, and shadeDesktop shades with it. Pass a
 *  prebuilt tree when marching many rays against one state. */
export function marchDesktop(
  state: DesktopState, ro: Vec3, rd: Vec3, tree: SdfNode = desktopSdf(state),
): MarchResult {
  // maxDist reaches past the farthest fitted camera: the
  // framing fit (desktopCameraForAspect) may stand the camera
  // well back on narrow aspects, and the march must still see
  // the whole arrangement from there.
  return marchRay(tree, ro, rd, {}, { lipschitz: 1, maxDist: 24, eps: 2.5e-3, normals: false });
}

/**
 * The exact gradient direction of the rounded-box closed form at
 * a local point (b: core half-extents, r: rounding radius; r = 0
 * gives the sharp box). Outside the core the gradient follows the
 * positive part of q = |p| - b; inside a face region it is that
 * face's axis. This is the same normal sdfNormal would measure
 * by differences, in closed form.
 */
function roundBoxNormalLocal(lx: number, ly: number, lz: number, b: Vec3): Vec3 {
  const qx = Math.abs(lx) - b[0], qy = Math.abs(ly) - b[1], qz = Math.abs(lz) - b[2];
  const ax = Math.max(qx, 0), ay = Math.max(qy, 0), az = Math.max(qz, 0);
  const l = Math.sqrt(ax * ax + ay * ay + az * az);
  const sx = lx < 0 ? -1 : 1, sy = ly < 0 ? -1 : 1, sz = lz < 0 ? -1 : 1;
  if (l > 0) return [sx * ax / l, sy * ay / l, sz * az / l];
  if (qx >= qy && qx >= qz) return [sx, 0, 0];
  if (qy >= qz) return [0, sy, 0];
  return [0, 0, sz];
}

/** Rotate a panel-local direction into world space (R_y(yaw)). */
function localDirToWorld(yaw: number, d: Vec3): Vec3 {
  const ca = Math.cos(yaw), sa = Math.sin(yaw);
  return [ca * d[0] + sa * d[2], d[1], -sa * d[0] + ca * d[2]];
}

/** Pick the panel a ray meets first, or null. Rows pick as the
 *  files panel (they carry its material). */
export function pickDesktopPanel(
  state: DesktopState, ro: Vec3, rd: Vec3, tree: SdfNode = desktopSdf(state),
): { panel: DesktopPanelId; point: Vec3 } | null {
  const res = marchDesktop(state, ro, rd, tree);
  if (!res.hit || res.mat >= GROUND_MAT) return null;
  return { panel: DESKTOP_PANELS[res.mat], point: res.pos };
}

// ---------------------------------------------------------------------------
// The procedural microfont: 3x5 glyphs, defined as data in code.
// Every character the generators below can emit has a glyph, and
// the generators stay inside this charset by construction (the
// suite checks both the coverage and that no two glyphs agree).
// ---------------------------------------------------------------------------

export const GLYPHS: Record<string, string[]> = {
  'A': ['.#.', '#.#', '###', '#.#', '#.#'],
  'B': ['##.', '#.#', '##.', '#.#', '##.'],
  'C': ['.##', '#..', '#..', '#..', '.##'],
  'D': ['##.', '#.#', '#.#', '#.#', '##.'],
  'E': ['###', '#..', '##.', '#..', '###'],
  'F': ['###', '#..', '##.', '#..', '#..'],
  'G': ['.##', '#..', '#.#', '#.#', '.##'],
  'H': ['#.#', '#.#', '###', '#.#', '#.#'],
  'I': ['###', '.#.', '.#.', '.#.', '###'],
  'J': ['..#', '..#', '..#', '#.#', '.#.'],
  'K': ['#.#', '#.#', '##.', '#.#', '#.#'],
  'L': ['#..', '#..', '#..', '#..', '###'],
  'M': ['#.#', '###', '###', '#.#', '#.#'],
  'N': ['#.#', '###', '#.#', '#.#', '#.#'],
  'O': ['.#.', '#.#', '#.#', '#.#', '.#.'],
  'P': ['##.', '#.#', '##.', '#..', '#..'],
  'Q': ['.#.', '#.#', '#.#', '##.', '.##'],
  'R': ['##.', '#.#', '##.', '#.#', '#.#'],
  'S': ['.##', '#..', '.#.', '..#', '##.'],
  'T': ['###', '.#.', '.#.', '.#.', '.#.'],
  'U': ['#.#', '#.#', '#.#', '#.#', '###'],
  'V': ['#.#', '#.#', '#.#', '#.#', '.#.'],
  'W': ['#.#', '#.#', '#.#', '###', '###'],
  'X': ['#.#', '#.#', '.#.', '#.#', '#.#'],
  'Y': ['#.#', '#.#', '.#.', '.#.', '.#.'],
  'Z': ['###', '..#', '.#.', '#..', '###'],
  '0': ['###', '#.#', '#.#', '#.#', '###'],
  '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['##.', '..#', '.#.', '#..', '###'],
  '3': ['##.', '..#', '.#.', '..#', '##.'],
  '4': ['#.#', '#.#', '###', '..#', '..#'],
  '5': ['###', '#..', '##.', '..#', '##.'],
  '6': ['.##', '#..', '##.', '#.#', '.#.'],
  '7': ['###', '..#', '.#.', '.#.', '.#.'],
  '8': ['.#.', '#.#', '.#.', '#.#', '.#.'],
  '9': ['.#.', '#.#', '.##', '..#', '##.'],
  ' ': ['...', '...', '...', '...', '...'],
  '.': ['...', '...', '...', '...', '.#.'],
  ',': ['...', '...', '...', '.#.', '#..'],
  ':': ['...', '.#.', '...', '.#.', '...'],
  ';': ['...', '.#.', '...', '.#.', '#..'],
  '-': ['...', '...', '###', '...', '...'],
  '+': ['...', '.#.', '###', '.#.', '...'],
  '/': ['..#', '..#', '.#.', '#..', '#..'],
  '(': ['.#.', '#..', '#..', '#..', '.#.'],
  ')': ['.#.', '..#', '..#', '..#', '.#.'],
  '#': ['#.#', '###', '#.#', '###', '#.#'],
  '=': ['...', '###', '...', '###', '...'],
  '_': ['...', '...', '...', '...', '###'],
  '%': ['#.#', '..#', '.#.', '#..', '#.#'],
  '!': ['.#.', '.#.', '.#.', '...', '.#.'],
  '?': ['##.', '..#', '.#.', '...', '.#.'],
  "'": ['.#.', '.#.', '...', '...', '...'],
  '*': ['...', '#.#', '.#.', '#.#', '...'],
  '<': ['..#', '.#.', '#..', '.#.', '..#'],
  '>': ['#..', '.#.', '..#', '.#.', '#..'],
};

export const TEXT_COLS = 26;
export const TEXT_ROWS = 9;
const FONT_PIXEL = 0.0105;
const TITLE_PIXEL = 0.013;

/**
 * Is the font pixel at integer field coordinates (px, py) lit?
 * The field is a grid of character cells, 4 pixels wide (3 glyph
 * columns + 1 space) and 6 tall (5 glyph rows + 1 space), lines
 * laid out top to bottom. Throws on a character with no glyph:
 * the generators must stay inside the charset, loudly.
 */
export function sampleTextLit(lines: string[], px: number, py: number): boolean {
  const lineIdx = Math.floor(py / 6);
  const rowInCell = py - lineIdx * 6;
  if (rowInCell === 5 || lineIdx < 0 || lineIdx >= lines.length) return false;
  const charIdx = Math.floor(px / 4);
  const colInCell = px - charIdx * 4;
  if (colInCell === 3 || charIdx < 0 || charIdx >= lines[lineIdx].length) return false;
  const glyph = GLYPHS[lines[lineIdx][charIdx]];
  if (!glyph) {
    throw new Error(`desktop: no glyph for ${JSON.stringify(lines[lineIdx][charIdx])}`);
  }
  return glyph[rowInCell][colInCell] === '#';
}

/** Sample a text field placed in panel-local coordinates: x0 is
 *  the field's left edge, topY its top edge, pixel the world size
 *  of one font pixel. */
function litInField(
  lines: string[], lx: number, ly: number, x0: number, topY: number, pixel: number,
): boolean {
  const px = Math.floor((lx - x0) / pixel);
  const py = Math.floor((topY - ly) / pixel);
  if (px < 0 || py < 0) return false;
  return sampleTextLit(lines, px, py);
}

/** Body text field lit test for a point in panel-local coords. */
function bodyTextLit(lines: string[], lx: number, ly: number, height: number): boolean {
  const x0 = -(TEXT_COLS * 4 * FONT_PIXEL) / 2;
  const topY = height / 2 - HEADER_HEIGHT - 0.045;
  return litInField(lines, lx, ly, x0, topY, FONT_PIXEL);
}

/** Header title lit test for a point in panel-local coords. */
function titleLit(title: string, lx: number, ly: number, height: number): boolean {
  const x0 = -PANEL_WIDTH / 2 + 0.07;
  const topY = height / 2 - HEADER_HEIGHT / 2 + (5 * TITLE_PIXEL) / 2;
  return litInField([title], lx, ly, x0, topY, TITLE_PIXEL);
}

// ---------------------------------------------------------------------------
// Generated content: console lines, text lines, motion, paint.
// ---------------------------------------------------------------------------

export interface DesktopStats {
  tick: number;
  frameMs: number;
  rays: number;
  digest: string;
}

/** The console panel's lines: real engine state, formatted for
 *  the microfont's charset, with the recent event log at the end. */
export function consoleLines(state: DesktopState, stats: DesktopStats): string[] {
  const open = state.panels.filter(p => p.open).length;
  return [
    'SPATIAL WEB DESKTOP',
    `SEED ${state.seed}`,
    `TICK ${stats.tick} FRAME ${stats.frameMs.toFixed(1)}MS`,
    `RAYS ${stats.rays} MARCH SDF`,
    `DIGEST ${stats.digest.slice(0, 8).toUpperCase()}`,
    `FOCUS ${state.focused ? state.focused.toUpperCase() : 'NONE'}`,
    `PANELS ${open} OPEN ${DESKTOP_PANELS.length - open} SHUT`,
    `STROKES ${state.strokes.length} ON PAINT`,
    ...state.log.slice(-4),
  ];
}

/** The text panel's lines: generated from the scene's own data.
 *  A reading surface; nothing here edits anything. */
export function textLines(state: DesktopState): string[] {
  const n = state.strokes.length;
  return [
    'THE DESKTOP IS A FUNCTION',
    `OF SEED ${state.seed}`,
    state.arrangement === 'stack' ? 'FIVE PANELS IN A STACK' : 'FIVE PANELS STAND IN AN ARC',
    'EACH ONE IS A ROUNDED BOX',
    'IN THE ENGINE RAYMARCHER',
    'THE CONSOLE REPORTS TRUTH',
    'THE TREE IS GEOMETRY',
    n > 0 ? `PAINT HOLDS ${n} STROKE${n === 1 ? '' : 'S'}` : 'PAINT WAITS FOR A STROKE',
    'THIS TEXT IS GENERATED',
    'ZERO ASSETS WERE USED',
  ];
}

/** The motion panel's field at panel UV and tick: two orbiting
 *  glow blobs over a slow seeded noise drift. Pure in (u, v, tick). */
export function motionColor(state: DesktopState, u: number, v: number, tick: number): Vec3 {
  const t = tick / 60;
  const x = u * 3, y = v * 3;
  const c1x = 1.5 + 1.05 * Math.cos(0.6 * t), c1y = 1.5 + 0.75 * Math.sin(0.83 * t);
  const c2x = 1.5 + 1.15 * Math.cos(-0.47 * t + 2.0), c2y = 1.5 + 0.85 * Math.sin(0.71 * t + 1.0);
  const d1 = (x - c1x) * (x - c1x) + (y - c1y) * (y - c1y);
  const d2 = (x - c2x) * (x - c2x) + (y - c2y) * (y - c2y);
  const drift = valueNoise3(x * 1.3 + t * 0.25, y * 1.3, 0.5, state.seed % 997);
  const i = Math.exp(-d1 * 1.5) + 0.7 * Math.exp(-d2 * 1.9) + 0.3 * drift;
  const s = Math.min(1, Math.max(0, i / 1.6));
  const deep: Vec3 = [0.03, 0.05, 0.12];
  const teal: Vec3 = [0.1, 0.5, 0.55];
  const amber: Vec3 = [1.0, 0.7, 0.3];
  if (s < 0.5) {
    const k = s * 2;
    return [
      deep[0] + (teal[0] - deep[0]) * k,
      deep[1] + (teal[1] - deep[1]) * k,
      deep[2] + (teal[2] - deep[2]) * k,
    ];
  }
  const k = (s - 0.5) * 2;
  return [
    teal[0] + (amber[0] - teal[0]) * k,
    teal[1] + (amber[1] - teal[1]) * k,
    teal[2] + (amber[2] - teal[2]) * k,
  ];
}

const PAINT_ASPECT = PANEL_WIDTH / PANEL_HEIGHT;
const PAINT_BRUSH = 0.035;

function segmentDistance(
  u: number, v: number, a: [number, number], b: [number, number],
): number {
  const ax = a[0] * PAINT_ASPECT, ay = a[1];
  const bx = b[0] * PAINT_ASPECT, by = b[1];
  const px = u * PAINT_ASPECT, py = v;
  const abx = bx - ax, aby = by - ay;
  const len2 = abx * abx + aby * aby;
  let t = len2 > 0 ? ((px - ax) * abx + (py - ay) * aby) / len2 : 0;
  t = Math.min(1, Math.max(0, t));
  const dx = px - (ax + abx * t), dy = py - (ay + aby * t);
  return Math.sqrt(dx * dx + dy * dy);
}

function strokeIntensity(stroke: PaintStroke, u: number, v: number): number {
  let best = Infinity;
  const pts = stroke.points;
  if (pts.length === 1) {
    best = segmentDistance(u, v, pts[0], pts[0]);
  }
  for (let i = 0; i + 1 < pts.length; i++) {
    best = Math.min(best, segmentDistance(u, v, pts[i], pts[i + 1]));
  }
  return Math.min(1, Math.max(0, 1 - best / PAINT_BRUSH));
}

/** Emission intensity of the paint surface at panel UV: what the
 *  strokes contribute, 0 where nothing was drawn. */
export function samplePaintEmission(state: DesktopState, u: number, v: number): number {
  let m = 0;
  for (const s of state.strokes) m = Math.max(m, strokeIntensity(s, u, v));
  return m;
}

/** Emission color of the paint surface at panel UV. */
export function samplePaintColor(state: DesktopState, u: number, v: number): Vec3 {
  const out: Vec3 = [0, 0, 0];
  for (const s of state.strokes) {
    const i = strokeIntensity(s, u, v);
    out[0] += s.color[0] * i;
    out[1] += s.color[1] * i;
    out[2] += s.color[2] * i;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Shading: the composed view of the scene (CPU reference march,
// the same discipline as the Living World demo: what the suite
// grades is what the page shows).
// ---------------------------------------------------------------------------

const LIGHT_DIR: Vec3 = (() => {
  const l = Math.hypot(0.35, 0.75, 0.55);
  return [0.35 / l, 0.75 / l, 0.55 / l];
})();

const PANEL_ACCENTS: Record<DesktopPanelId, Vec3> = {
  console: [0.35, 0.95, 0.75],
  files: [1.0, 0.75, 0.35],
  paint: [0.85, 0.55, 1.0],
  text: [0.95, 0.9, 0.75],
  motion: [0.45, 0.75, 1.0],
};

/** Sky for a missed ray: gradient plus a generated star field
 *  (direction cells hashed with the seed, twinkling by tick). */
export function desktopSkyColor(state: DesktopState, rd: Vec3): Vec3 {
  const t = Math.min(1, Math.max(0, rd[1] * 0.5 + 0.5));
  const col: Vec3 = [
    0.02 + (0.1 - 0.02) * t,
    0.03 + (0.16 - 0.03) * t,
    0.06 + (0.3 - 0.06) * t,
  ];
  const cx = Math.floor(rd[0] * 260), cy = Math.floor(rd[1] * 260), cz = Math.floor(rd[2] * 260);
  const h = hash3(cx, cy, cz, state.seed);
  if (h > 0.998) {
    const tw = 0.6 + 0.4 * Math.sin(state.tick * 0.15 + h * 80);
    col[0] += tw; col[1] += tw; col[2] += tw;
  }
  return col;
}

function lambert(normal: Vec3): number {
  return 0.38 + 0.62 * Math.max(0,
    normal[0] * LIGHT_DIR[0] + normal[1] * LIGHT_DIR[1] + normal[2] * LIGHT_DIR[2]);
}

/**
 * Shade one ray against the scene: march, then compose the color
 * from the hit (surface shading from the SDF normal; panel faces
 * carry their generated content fields). Pass a prebuilt tree
 * when shading many rays against one state.
 */
export function shadeDesktop(
  state: DesktopState, ro: Vec3, rd: Vec3, stats: DesktopStats,
  tree: SdfNode = desktopSdf(state),
): Vec3 {
  const res = marchDesktop(state, ro, rd, tree);
  if (!res.hit) return desktopSkyColor(state, rd);
  if (res.mat === GROUND_MAT) {
    const p = res.pos;
    const shade = lambert([0, 1, 0]);
    const v = valueNoise3(p[0] * 1.5, 0.5, p[2] * 1.5, state.seed % 997);
    const base: Vec3 = [0.08 + 0.04 * v, 0.1 + 0.04 * v, 0.14 + 0.05 * v];
    const fog = 1 - Math.exp(-0.045 * res.dist);
    const horizon: Vec3 = [0.05, 0.07, 0.11];
    return [
      (base[0] * shade) * (1 - fog) + horizon[0] * fog,
      (base[1] * shade) * (1 - fog) + horizon[1] * fog,
      (base[2] * shade) * (1 - fog) + horizon[2] * fog,
    ];
  }
  const id = DESKTOP_PANELS[res.mat];
  const accent = PANEL_ACCENTS[id];
  const t = desktopPanelTransform(state, id);
  const loc = panelLocal(state, id, res.pos);
  const focused = state.focused === id;
  // Closed-form surface normal: the rounded box's own gradient in
  // panel space, rotated to world. (Files rows are sharp boxes:
  // the same form with their own half-extents, handled below.)
  const nLocal = roundBoxNormalLocal(loc.lx, loc.ly, loc.lz, [
    t.width / 2 - PANEL_ROUND, t.height / 2 - PANEL_ROUND, PANEL_DEPTH / 2 - PANEL_ROUND,
  ]);
  const shade = lambert(localDirToWorld(t.yaw, nLocal));
  const frame: Vec3 = [
    0.15 + accent[0] * 0.14,
    0.17 + accent[1] * 0.14,
    0.21 + accent[2] * 0.14,
  ];
  const front = loc.lz > PANEL_DEPTH / 2 - 0.004;
  if (!front) {
    return [frame[0] * shade, frame[1] * shade, frame[2] * shade];
  }
  // On a files row (geometry proud of the face): row colors, with
  // the row box's own closed-form normal.
  if (id === 'files' && loc.lz > PANEL_DEPTH / 2 + 0.004) {
    const rows = flattenFolderTree(buildFolderTree(state.seed));
    const topY = PANEL_HEIGHT / 2 - HEADER_HEIGHT - 0.05;
    const i = Math.min(rows.length - 1, Math.max(0, Math.round((topY - loc.ly) / ROW_PITCH)));
    const row = rows[i];
    const { c: rc, halfW } = rowLocal(row, i);
    const rn = roundBoxNormalLocal(
      loc.lx - rc[0], loc.ly - rc[1], loc.lz - rc[2],
      [halfW, ROW_HALF_H, ROW_HALF_D],
    );
    const rowShade = lambert(localDirToWorld(t.yaw, rn));
    const c: Vec3 = row.depth === 0 ? [0.5, 0.5, 0.55]
      : row.kind === 'folder' ? [0.55, 0.4, 0.16] : [0.3, 0.36, 0.44];
    return [c[0] * rowShade, c[1] * rowShade, c[2] * rowShade];
  }
  const border = Math.abs(loc.lx) > t.width / 2 - 0.045 || Math.abs(loc.ly) > t.height / 2 - 0.045;
  if (border) return [frame[0] * shade, frame[1] * shade, frame[2] * shade];
  const header = loc.ly > t.height / 2 - HEADER_HEIGHT;
  if (header || panelState(state, id).collapsed) {
    const boost = focused ? 1.35 : 1.0;
    const bg: Vec3 = [
      (frame[0] * 1.25 + accent[0] * 0.13) * boost,
      (frame[1] * 1.25 + accent[1] * 0.13) * boost,
      (frame[2] * 1.25 + accent[2] * 0.13) * boost,
    ];
    if (titleLit(DESKTOP_TITLES[id], loc.lx, loc.ly, t.height)) {
      return [
        Math.min(1.4, accent[0] * 1.5 + 0.12),
        Math.min(1.4, accent[1] * 1.5 + 0.12),
        Math.min(1.4, accent[2] * 1.5 + 0.12),
      ];
    }
    return [bg[0] * shade, bg[1] * shade, bg[2] * shade];
  }
  // Body fields, one per panel role.
  const focusGain = focused ? 1.18 : 1.0;
  switch (id) {
    case 'console': {
      const bg: Vec3 = [0.02, 0.05, 0.045];
      const lines = consoleLines(state, stats).slice(-TEXT_ROWS);
      if (bodyTextLit(lines, loc.lx, loc.ly, t.height)) return [0.35, 1.0, 0.7];
      return [bg[0] * shade * focusGain, bg[1] * shade * focusGain, bg[2] * shade * focusGain];
    }
    case 'files': {
      const bg: Vec3 = [0.03, 0.04, 0.06];
      return [bg[0] * shade * focusGain, bg[1] * shade * focusGain, bg[2] * shade * focusGain];
    }
    case 'paint': {
      const bg: Vec3 = [0.05, 0.03, 0.08];
      const em = samplePaintColor(state, loc.u, loc.v);
      return [
        bg[0] * shade * focusGain + em[0] * 1.5,
        bg[1] * shade * focusGain + em[1] * 1.5,
        bg[2] * shade * focusGain + em[2] * 1.5,
      ];
    }
    case 'text': {
      const bg: Vec3 = [0.04, 0.045, 0.05];
      const lines = textLines(state).slice(0, TEXT_ROWS);
      if (bodyTextLit(lines, loc.lx, loc.ly, t.height)) return [0.92, 0.88, 0.78];
      return [bg[0] * shade * focusGain, bg[1] * shade * focusGain, bg[2] * shade * focusGain];
    }
    case 'motion': {
      const c = motionColor(state, loc.u, loc.v, state.tick);
      const g = (0.7 + 0.3 * shade) * focusGain;
      return [c[0] * g, c[1] * g, c[2] * g];
    }
  }
}

// ---------------------------------------------------------------------------
// Framing: the camera as a pure function of the arrangement and
// the viewport. The camera is a view concern, never state: it
// does not enter the digest, and a sheet replays under whatever
// camera the host's current viewport fits.
// ---------------------------------------------------------------------------

/** A fitted camera: the rig the host renders and picks with.
 *  shiftX/shiftY are a lens shift in NDC units: the projection
 *  of a point is its pinhole NDC plus the shift, so a host's
 *  ray for a pixel at NDC (nx, ny) is built from
 *  (nx - shiftX, ny - shiftY). */
export interface DesktopCamera {
  pos: Vec3;
  target: Vec3;
  fovY: number;
  shiftX: number;
  shiftY: number;
}

/** A rectangle in NDC space (the frame is [-1, 1] on both
 *  axes) that the arrangement must be framed inside. Hosts
 *  shrink it to the region their own overlays leave free. */
export interface DesktopFrameRect {
  left: number;
  right: number;
  bottom: number;
  top: number;
}

/** The default frame: the full viewport with a small margin. */
export const DESKTOP_FRAME_DEFAULT: DesktopFrameRect = {
  left: -0.94, right: 0.94, bottom: -0.94, top: 0.94,
};

/** Project a world point through a fitted camera at an aspect:
 *  [ndcX, ndcY, viewDepth]. The same math the demo's ray
 *  construction inverts, so what is graded here is what the
 *  page shows. */
export function projectDesktopPoint(cam: DesktopCamera, aspect: number, p: Vec3): Vec3 {
  const basis = cameraBasis({ pos: cam.pos, target: cam.target, fovY: cam.fovY, aspect });
  const vx = p[0] - cam.pos[0], vy = p[1] - cam.pos[1], vz = p[2] - cam.pos[2];
  const z = vx * basis.fwd[0] + vy * basis.fwd[1] + vz * basis.fwd[2];
  const x = vx * basis.right[0] + vy * basis.right[1] + vz * basis.right[2];
  const y = vx * basis.up[0] + vy * basis.up[1] + vz * basis.up[2];
  const tanF = Math.tan(cam.fovY / 2);
  return [x / (z * tanF * aspect) + cam.shiftX, y / (z * tanF) + cam.shiftY, z];
}

/** Fit padding on each panel box, in world units: the files
 *  rows stand proud of the face (PANEL_DEPTH / 2 + 0.016), so
 *  the graded box is a little deeper than the panel box. */
const FIT_PAD = 0.02;

/** The eight corners of a panel's box under a transform. */
function panelCorners(t: PanelTransform): Vec3[] {
  const ca = Math.cos(t.yaw), sa = Math.sin(t.yaw);
  const hw = t.width / 2 + FIT_PAD, hh = t.height / 2 + FIT_PAD, hd = PANEL_DEPTH / 2 + FIT_PAD;
  const out: Vec3[] = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const lx = sx * hw, ly = sy * hh, lz = sz * hd;
    out.push([
      t.center[0] + ca * lx + sa * lz,
      t.center[1] + ly,
      t.center[2] - sa * lx + ca * lz,
    ]);
  }
  return out;
}

/** The states the fit must hold for: the base arrangement, and
 *  the base arrangement with each panel focused in turn (focus
 *  steps a panel toward the viewer, so it is the largest each
 *  panel gets without a drag). Built fresh from the seed, so
 *  closed or dragged panels in a live state do not shrink the
 *  frame the dock would reopen them into. */
function fitStates(state: DesktopState): DesktopState[] {
  const base = makeDesktopState(state.seed, state.arrangement);
  const out = [base];
  for (const id of DESKTOP_PANELS) out.push({ ...base, focused: id });
  return out;
}

/** The projected bounds of the whole arrangement under a
 *  camera: every panel corner of every fit state, or null if
 *  any corner sits at or behind the camera plane. */
export function desktopProjectedBounds(
  state: DesktopState, cam: DesktopCamera, aspect: number,
): { minX: number; maxX: number; minY: number; maxY: number } | null {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const st of fitStates(state)) {
    for (const id of DESKTOP_PANELS) {
      for (const c of panelCorners(desktopPanelTransform(st, id))) {
        const [nx, ny, z] = projectDesktopPoint(cam, aspect, c);
        if (z <= 0.05) return null;
        minX = Math.min(minX, nx); maxX = Math.max(maxX, nx);
        minY = Math.min(minY, ny); maxY = Math.max(maxY, ny);
      }
    }
  }
  return { minX, maxX, minY, maxY };
}

/** The base rig of an arrangement, before fitting: the arc's
 *  shipped rig, or the stack's, standing the same distance in
 *  front of the column's center with the same slight downward
 *  tilt. */
function baseRig(arrangement: DesktopArrangement): { pos: Vec3; target: Vec3; fovY: number } {
  if (arrangement === 'stack') {
    return {
      pos: [0, STACK_CENTER_Y + 0.13, STACK_Z + 4.1],
      target: [0, STACK_CENTER_Y, STACK_Z],
      fovY: DESKTOP_CAMERA.fovY,
    };
  }
  return DESKTOP_CAMERA;
}

/**
 * Fit the camera for a viewport: the camera stands on its
 * arrangement's view axis (the line from the rig target
 * through the rig position) at the smallest distance at which
 * the arrangement's projected bounds fit the frame
 * rectangle's size, and a lens shift then centers those
 * bounds in the rectangle. Pure in (seed, arrangement,
 * aspect, rect): the same viewport always fits the same
 * camera, and where the shipped rig already fits, the fit
 * returns it (distance factor 1, shift from centering only).
 */
export function desktopCameraForAspect(
  state: DesktopState, aspect: number,
  rect: DesktopFrameRect = DESKTOP_FRAME_DEFAULT,
): DesktopCamera {
  if (!Number.isFinite(aspect) || aspect <= 0) {
    throw new Error(`desktop: aspect must be a positive finite number, got ${aspect}`);
  }
  if (!(rect.right > rect.left) || !(rect.top > rect.bottom)
    || ![rect.left, rect.right, rect.bottom, rect.top].every(Number.isFinite)) {
    throw new Error('desktop: frame rect must be finite with right > left and top > bottom');
  }
  const base = baseRig(state.arrangement);
  const rigAt = (k: number): DesktopCamera => ({
    pos: [
      base.target[0] + (base.pos[0] - base.target[0]) * k,
      base.target[1] + (base.pos[1] - base.target[1]) * k,
      base.target[2] + (base.pos[2] - base.target[2]) * k,
    ],
    target: base.target,
    fovY: base.fovY,
    shiftX: 0,
    shiftY: 0,
  });
  const sizeFits = (k: number): boolean => {
    const b = desktopProjectedBounds(state, rigAt(k), aspect);
    return b !== null
      && (b.maxX - b.minX) <= (rect.right - rect.left)
      && (b.maxY - b.minY) <= (rect.top - rect.bottom);
  };
  let k = 1;
  if (!sizeFits(1)) {
    let hi = 2;
    while (!sizeFits(hi) && hi < 512) hi *= 2;
    let lo = 1;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (sizeFits(mid)) hi = mid; else lo = mid;
    }
    k = hi;
  }
  const cam = rigAt(k);
  const b = desktopProjectedBounds(state, cam, aspect);
  if (b) {
    cam.shiftX = (rect.left + rect.right) / 2 - (b.minX + b.maxX) / 2;
    cam.shiftY = (rect.bottom + rect.top) / 2 - (b.minY + b.maxY) / 2;
  }
  return cam;
}

// ---------------------------------------------------------------------------
// Events and the scene sheet (the Director discipline, applied to
// panel interactions): a sheet is the seed plus sparse timestamped
// events; evaluation is a pure fold; validation is total and
// coercion-free, in the parser and in the evaluator alike.
// ---------------------------------------------------------------------------

export type DesktopEvent =
  | { tick: number; type: 'focus'; panel: DesktopPanelId }
  | { tick: number; type: 'drag'; panel: DesktopPanelId; offset: Vec3 }
  | { tick: number; type: 'collapse'; panel: DesktopPanelId; collapsed: boolean }
  | { tick: number; type: 'open'; panel: DesktopPanelId; open: boolean }
  | { tick: number; type: 'paint'; panel: 'paint'; points: [number, number][] };

export interface DesktopSheet {
  format: 'ppe-desktop-sheet';
  /** v1: seed plus events, the arc implied. v2 adds the
   *  arrangement the performance was recorded under, so a
   *  sheet replays in the viewport class it was made in. A v1
   *  sheet still parses and evaluates, as the arc. */
  version: 1 | 2;
  seed: number;
  /** Absent means 'arc' (the v1 default). The parser fills it
   *  in, so an evaluated sheet always carries it. */
  arrangement?: DesktopArrangement;
  durationTicks: number;
  events: DesktopEvent[];
}

export const DESKTOP_SHEET_FORMAT = 'ppe-desktop-sheet';
export const DESKTOP_SHEET_VERSION = 1;
/** The sheet version that carries the arrangement. */
export const DESKTOP_SHEET_FRAMING_VERSION = 2;

const EVENT_TYPES: readonly string[] = ['focus', 'drag', 'collapse', 'open', 'paint'];
const DRAG_CLAMPS: [number, number][] = [[-1.2, 1.2], [-0.55, 0.55], [-0.45, 0.45]];

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isPanelId(v: unknown): v is DesktopPanelId {
  return typeof v === 'string' && (DESKTOP_PANELS as readonly string[]).includes(v);
}

/** Structural validity of one event, with a caller-named prefix.
 *  Shared by the parser ('desktop sheet: event i') and the
 *  evaluator's fold ('desktop event'). */
function checkEvent(raw: unknown, prefix: string): DesktopEvent {
  if (typeof raw !== 'object' || raw === null) {
    throw new Error(`${prefix} is not an object`);
  }
  const e = raw as Record<string, unknown>;
  if (!Number.isInteger(e.tick) || (e.tick as number) < 0) {
    throw new Error(`${prefix} tick must be a non-negative integer`);
  }
  if (typeof e.type !== 'string' || !EVENT_TYPES.includes(e.type)) {
    throw new Error(`${prefix} has unknown type ${String(e.type)}`);
  }
  if (!isPanelId(e.panel)) {
    throw new Error(`${prefix} has unknown panel ${String(e.panel)}`);
  }
  const panel = e.panel as DesktopPanelId;
  const tick = e.tick as number;
  switch (e.type) {
    case 'focus':
      return { tick, type: 'focus', panel };
    case 'drag': {
      const o = e.offset;
      if (!Array.isArray(o) || o.length !== 3 || !o.every(isFiniteNumber)) {
        throw new Error(`${prefix} drag offset must be three finite numbers`);
      }
      return { tick, type: 'drag', panel, offset: [o[0], o[1], o[2]] as Vec3 };
    }
    case 'collapse':
      if (typeof e.collapsed !== 'boolean') {
        throw new Error(`${prefix} collapse needs a boolean collapsed`);
      }
      return { tick, type: 'collapse', panel, collapsed: e.collapsed };
    case 'open':
      if (typeof e.open !== 'boolean') {
        throw new Error(`${prefix} open needs a boolean open`);
      }
      return { tick, type: 'open', panel, open: e.open };
    case 'paint': {
      if (panel !== 'paint') {
        throw new Error(`${prefix} paint events belong to the paint panel`);
      }
      const pts = e.points;
      if (!Array.isArray(pts) || pts.length < 1 || pts.length > 512) {
        throw new Error(`${prefix} paint needs 1..512 points`);
      }
      const points = pts.map((p, j) => {
        if (!Array.isArray(p) || p.length !== 2 || !p.every(isFiniteNumber)
          || p[0] < 0 || p[0] > 1 || p[1] < 0 || p[1] > 1) {
          throw new Error(`${prefix} paint point ${j} must be a [u, v] pair inside [0, 1]`);
        }
        return [p[0], p[1]] as [number, number];
      });
      return { tick, type: 'paint', panel: 'paint', points };
    }
    default:
      throw new Error(`${prefix} has unknown type ${String(e.type)}`);
  }
}

function pushLog(state: DesktopState, line: string): void {
  state.log.push(line);
  while (state.log.length > LOG_CAP) state.log.shift();
}

/**
 * Apply one event to a state (the fold step of evaluation, and
 * the live path in the demo: both go through here, so a recorded
 * performance and its replay cannot drift apart). Validates the
 * event structurally and semantically; an invalid event throws
 * and changes nothing.
 */
export function applyDesktopEvent(state: DesktopState, raw: DesktopEvent): void {
  const ev = checkEvent(raw, 'desktop event:');
  const ps = panelState(state, ev.panel);
  switch (ev.type) {
    case 'focus': {
      if (!ps.open) throw new Error(`desktop event: cannot focus closed panel ${ev.panel}`);
      state.focused = ev.panel;
      state.structureVersion++;
      pushLog(state, `FOCUS ${ev.panel.toUpperCase()}`);
      return;
    }
    case 'drag': {
      if (!ps.open) throw new Error(`desktop event: cannot drag closed panel ${ev.panel}`);
      ps.offset = [
        Math.min(DRAG_CLAMPS[0][1], Math.max(DRAG_CLAMPS[0][0], ev.offset[0])),
        Math.min(DRAG_CLAMPS[1][1], Math.max(DRAG_CLAMPS[1][0], ev.offset[1])),
        Math.min(DRAG_CLAMPS[2][1], Math.max(DRAG_CLAMPS[2][0], ev.offset[2])),
      ];
      state.structureVersion++;
      pushLog(state, `DRAG ${ev.panel.toUpperCase()}`);
      return;
    }
    case 'collapse': {
      if (!ps.open) throw new Error(`desktop event: cannot collapse closed panel ${ev.panel}`);
      ps.collapsed = ev.collapsed;
      state.structureVersion++;
      pushLog(state, `${ev.collapsed ? 'COLLAPSE' : 'EXPAND'} ${ev.panel.toUpperCase()}`);
      return;
    }
    case 'open': {
      ps.open = ev.open;
      if (!ev.open && state.focused === ev.panel) state.focused = null;
      state.structureVersion++;
      pushLog(state, `${ev.open ? 'OPEN' : 'CLOSE'} ${ev.panel.toUpperCase()}`);
      return;
    }
    case 'paint': {
      if (!ps.open) throw new Error('desktop event: cannot paint a closed panel');
      state.strokes.push({
        points: ev.points.map(p => [p[0], p[1]] as [number, number]),
        color: [...PAINT_PALETTE[state.strokes.length % PAINT_PALETTE.length]] as Vec3,
      });
      pushLog(state, `PAINT STROKE ${ev.points.length} PTS`);
      return;
    }
  }
}

/** Canonical event order: by tick, then type, then panel. */
export function sortDesktopEvents(events: DesktopEvent[]): DesktopEvent[] {
  return events.sort((a, b) =>
    a.tick - b.tick
    || (a.type < b.type ? -1 : a.type > b.type ? 1 : 0)
    || (a.panel < b.panel ? -1 : a.panel > b.panel ? 1 : 0));
}

/** Validate an unknown value as a DesktopSheet. Nothing is
 *  coerced: a sheet that parses is a sheet the evaluator can run
 *  exactly as written. */
export function parseDesktopSheet(data: unknown): DesktopSheet {
  if (typeof data !== 'object' || data === null) {
    throw new Error('desktop sheet: not an object');
  }
  const o = data as Record<string, unknown>;
  if (o.format !== DESKTOP_SHEET_FORMAT) {
    throw new Error(`desktop sheet: format must be "${DESKTOP_SHEET_FORMAT}"`);
  }
  if (o.version !== DESKTOP_SHEET_VERSION && o.version !== DESKTOP_SHEET_FRAMING_VERSION) {
    throw new Error(`desktop sheet: unsupported version ${String(o.version)}`);
  }
  let arrangement: DesktopArrangement = 'arc';
  if (o.version === DESKTOP_SHEET_FRAMING_VERSION) {
    if (o.arrangement !== 'arc' && o.arrangement !== 'stack') {
      throw new Error(`desktop sheet: unknown arrangement ${String(o.arrangement)}`);
    }
    arrangement = o.arrangement;
  } else if (o.arrangement !== undefined && o.arrangement !== 'arc') {
    throw new Error('desktop sheet: a version 1 sheet has no arrangement but the arc');
  }
  if (!Number.isInteger(o.seed)) throw new Error('desktop sheet: seed must be an integer');
  if (!Number.isInteger(o.durationTicks) || (o.durationTicks as number) < 0) {
    throw new Error('desktop sheet: durationTicks must be a non-negative integer');
  }
  if (!Array.isArray(o.events)) throw new Error('desktop sheet: events must be an array');
  const seen = new Set<string>();
  const events = o.events.map((raw, i) => {
    const ev = checkEvent(raw, `desktop sheet: event ${i}`);
    if (ev.type !== 'paint') {
      const key = `${ev.tick}:${ev.type}:${ev.panel}`;
      if (seen.has(key)) throw new Error(`desktop sheet: duplicate event at ${key}`);
      seen.add(key);
    }
    return ev;
  });
  return {
    format: DESKTOP_SHEET_FORMAT,
    version: o.version as 1 | 2,
    seed: o.seed as number,
    arrangement,
    durationTicks: o.durationTicks as number,
    events: sortDesktopEvents(events),
  };
}

/** Serialize a sheet to canonical JSON (events sorted). A v1
 *  sheet serializes as v1 (no arrangement field); a v2 sheet
 *  carries its arrangement. */
export function serializeDesktopSheet(sheet: DesktopSheet): string {
  const canonical: DesktopSheet = { ...sheet, events: sortDesktopEvents([...sheet.events]) };
  if (canonical.version === DESKTOP_SHEET_VERSION) delete canonical.arrangement;
  return JSON.stringify(canonical, null, 2);
}

/**
 * The pure evaluator: the state of the desktop at a tick of a
 * sheet. A function of the sheet and the tick only, so any host
 * gets the same performance. Events apply at their tick (step
 * semantics); every event is validated as it folds, so a sheet
 * that bypassed the parser still fails here rather than
 * performing garbage.
 */
export function evaluateDesktopSheet(sheet: DesktopSheet, tick: number): DesktopState {
  if (!Number.isInteger(tick) || tick < 0) {
    throw new Error(`desktop: evaluate tick must be a non-negative integer, got ${tick}`);
  }
  const state = makeDesktopState(sheet.seed, sheet.arrangement ?? 'arc');
  const events = sortDesktopEvents([...sheet.events]);
  for (const ev of events) {
    if (ev.tick > tick) break;
    applyDesktopEvent(state, ev);
  }
  state.tick = tick;
  return state;
}

/** Deterministic digest of a desktop state (FNV-1a over a
 *  canonical string, the same construction as the Living
 *  World's digest). Bit-identical across runs of the same seed
 *  and sheet. */
export function desktopDigest(state: DesktopState): string {
  const parts: string[] = [
    `seed=${state.seed}`, `arrangement=${state.arrangement}`, `tick=${state.tick}`,
  ];
  for (const p of state.panels) {
    parts.push(
      `${p.id}:${p.open ? 1 : 0}${p.collapsed ? 1 : 0}:`
      + p.offset.map(v => v.toPrecision(17)).join(','),
    );
  }
  parts.push(`focus=${state.focused ?? 'none'}`);
  for (const s of state.strokes) {
    parts.push(`stroke:${s.color.map(v => v.toPrecision(17)).join(',')}:`
      + s.points.map(p => `${p[0].toPrecision(17)},${p[1].toPrecision(17)}`).join(';'));
  }
  parts.push(`log=${state.log.join('/')}`);
  const s = parts.join('|');
  let h1 = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (let i = 0; i < s.length; i++) {
    h1 ^= BigInt(s.charCodeAt(i));
    h1 = (h1 * prime) & mask;
  }
  return h1.toString(16).padStart(16, '0');
}
