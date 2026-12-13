// ui/accessibility.ts - accessibility profiles as engine data.
// Remappable input with conflict detection, color-vision-safe palette
// transforms (protanopia/deuteranopia/tritanopia simulation matrices),
// subtitle timing from text length and reading speed, motion and flash
// reduction settings, and one-handed control layouts. Profiles are
// plain serializable data so a creator ships them with the game and a
// player carries them between games.

export type ColorVision = 'typical' | 'protanopia' | 'deuteranopia' | 'tritanopia';

export interface Rgb { r: number; g: number; b: number }

// Machado-style simulation matrices (severity 1.0), applied in sRGB space.
const CVD_MATRICES: Record<Exclude<ColorVision, 'typical'>, number[][]> = {
  protanopia: [
    [0.567, 0.433, 0], [0.558, 0.442, 0], [0, 0.242, 0.758],
  ],
  deuteranopia: [
    [0.625, 0.375, 0], [0.7, 0.3, 0], [0, 0.3, 0.7],
  ],
  tritanopia: [
    [0.95, 0.05, 0], [0, 0.433, 0.567], [0, 0.475, 0.525],
  ],
};

export function simulateColorVision(color: Rgb, vision: ColorVision): Rgb {
  if (vision === 'typical') return { ...color };
  const m = CVD_MATRICES[vision];
  const clamp = (v: number) => Math.min(255, Math.max(0, Math.round(v)));
  return {
    r: clamp(m[0][0] * color.r + m[0][1] * color.g + m[0][2] * color.b),
    g: clamp(m[1][0] * color.r + m[1][1] * color.g + m[1][2] * color.b),
    b: clamp(m[2][0] * color.r + m[2][1] * color.g + m[2][2] * color.b),
  };
}

/** Perceptual distance after simulation; low means the pair confuses. */
export function distinguishability(a: Rgb, b: Rgb, vision: ColorVision): number {
  const sa = simulateColorVision(a, vision);
  const sb = simulateColorVision(b, vision);
  const dr = sa.r - sb.r, dg = sa.g - sb.g, db = sa.b - sb.b;
  return Math.sqrt(dr * dr + dg * dg + db * db) / (255 * Math.sqrt(3));
}

export interface PaletteAudit {
  vision: ColorVision;
  pairsChecked: number;
  confusablePairs: Array<{ a: number; b: number; distance: number }>;
  minDistance: number;
}

export function auditPalette(palette: Rgb[], vision: ColorVision, threshold = 0.12): PaletteAudit {
  const confusable: PaletteAudit['confusablePairs'] = [];
  let min = 1;
  let pairs = 0;
  for (let i = 0; i < palette.length; i++) {
    for (let j = i + 1; j < palette.length; j++) {
      pairs++;
      const d = distinguishability(palette[i], palette[j], vision);
      if (d < min) min = d;
      if (d < threshold) confusable.push({ a: i, b: j, distance: d });
    }
  }
  return { vision, pairsChecked: pairs, confusablePairs: confusable, minDistance: pairs ? min : 1 };
}

// ---- Input remapping ----

export interface BindingConflict { input: string; actions: string[] }

export class InputMap {
  private bindings = new Map<string, string[]>(); // action -> inputs

  constructor(defaults: Record<string, string[]> = {}) {
    for (const [action, inputs] of Object.entries(defaults)) {
      this.bindings.set(action, [...inputs]);
    }
  }

  bind(action: string, input: string): void {
    const list = this.bindings.get(action) ?? [];
    if (!list.includes(input)) list.push(input);
    this.bindings.set(action, list);
  }

  unbind(action: string, input: string): void {
    const list = this.bindings.get(action);
    if (list) this.bindings.set(action, list.filter((i) => i !== input));
  }

  inputsFor(action: string): string[] { return [...(this.bindings.get(action) ?? [])]; }

  actionFor(input: string): string | undefined {
    for (const [action, inputs] of this.bindings) {
      if (inputs.includes(input)) return action;
    }
    return undefined;
  }

  conflicts(): BindingConflict[] {
    const byInput = new Map<string, string[]>();
    for (const [action, inputs] of this.bindings) {
      for (const input of inputs) {
        const list = byInput.get(input) ?? [];
        list.push(action);
        byInput.set(input, list);
      }
    }
    return [...byInput.entries()]
      .filter(([, actions]) => actions.length > 1)
      .map(([input, actions]) => ({ input, actions }));
  }

  unboundActions(required: string[]): string[] {
    return required.filter((a) => (this.bindings.get(a) ?? []).length === 0);
  }

  toJSON(): Record<string, string[]> {
    return Object.fromEntries([...this.bindings.entries()].map(([k, v]) => [k, [...v]]));
  }

  static fromJSON(data: Record<string, string[]>): InputMap { return new InputMap(data); }
}

export const ONE_HANDED_LEFT: Record<string, string[]> = {
  moveForward: ['KeyW'], moveBack: ['KeyS'], moveLeft: ['KeyA'], moveRight: ['KeyD'],
  jump: ['Space'], interact: ['KeyE'], attack: ['KeyF'], menu: ['Tab'],
};
export const ONE_HANDED_RIGHT: Record<string, string[]> = {
  moveForward: ['ArrowUp'], moveBack: ['ArrowDown'], moveLeft: ['ArrowLeft'], moveRight: ['ArrowRight'],
  jump: ['Numpad0'], interact: ['Enter'], attack: ['ShiftRight'], menu: ['Backspace'],
};

// ---- Subtitles ----

export interface SubtitleCue { text: string; startSec: number; endSec: number }

/** Reading-speed based cue timing: chars/sec, min/max duration, gap. */
export function subtitleCues(
  lines: string[],
  options: { charsPerSec?: number; minSec?: number; maxSec?: number; gapSec?: number } = {},
): SubtitleCue[] {
  const cps = options.charsPerSec ?? 17;
  const minSec = options.minSec ?? 1.2;
  const maxSec = options.maxSec ?? 7;
  const gap = options.gapSec ?? 0.25;
  let t = 0;
  return lines.map((text) => {
    const duration = Math.min(maxSec, Math.max(minSec, text.length / cps));
    const cue = { text, startSec: t, endSec: t + duration };
    t += duration + gap;
    return cue;
  });
}

// ---- Profile ----

export interface AccessibilityProfile {
  colorVision: ColorVision;
  reduceMotion: boolean;
  reduceFlashing: boolean;
  /** Camera shake multiplier 0..1. */
  shakeScale: number;
  /** Hold-to-toggle conversions for sustained inputs. */
  toggleHold: string[];
  subtitleCharsPerSec: number;
  inputMap: Record<string, string[]>;
}

export function defaultProfile(): AccessibilityProfile {
  return {
    colorVision: 'typical', reduceMotion: false, reduceFlashing: false,
    shakeScale: 1, toggleHold: [], subtitleCharsPerSec: 17, inputMap: {},
  };
}

/** Apply motion/flash settings to an effect intensity. */
export function effectIntensity(profile: AccessibilityProfile, kind: 'shake' | 'flash' | 'motion', base: number): number {
  if (kind === 'shake') return base * Math.min(1, Math.max(0, profile.shakeScale));
  if (kind === 'flash' && profile.reduceFlashing) return Math.min(base, 0.15);
  if (kind === 'motion' && profile.reduceMotion) return base * 0.2;
  return base;
}
