// audio/director.ts - adaptive music director.
// Intensity-driven layer mixing: a game state (exploration, tension,
// combat, victory, calm) plus a continuous intensity value maps to
// deterministic stem gains with slew-rate limiting so layers crossfade
// musically instead of jumping. Chord progression generation is seeded
// and scale-constrained; the director emits a schedule of bar-level
// decisions a synth or sampler can render. No audio files: every
// decision is data derived from the seed and the state trace.

export type MusicState = 'calm' | 'explore' | 'tension' | 'combat' | 'victory';
export type Stem = 'pad' | 'bass' | 'arp' | 'percussion' | 'lead' | 'texture';
export const STEMS: Stem[] = ['pad', 'bass', 'arp', 'percussion', 'lead', 'texture'];

const STATE_GAINS: Record<MusicState, Record<Stem, number>> = {
  calm:    { pad: 0.8, bass: 0.3, arp: 0.2, percussion: 0.0, lead: 0.2, texture: 0.6 },
  explore: { pad: 0.7, bass: 0.5, arp: 0.5, percussion: 0.2, lead: 0.4, texture: 0.4 },
  tension: { pad: 0.6, bass: 0.7, arp: 0.6, percussion: 0.5, lead: 0.3, texture: 0.7 },
  combat:  { pad: 0.4, bass: 0.9, arp: 0.7, percussion: 1.0, lead: 0.8, texture: 0.3 },
  victory: { pad: 0.9, bass: 0.6, arp: 0.6, percussion: 0.4, lead: 1.0, texture: 0.5 },
};

export interface DirectorConfig {
  bpm?: number;
  /** Max gain change per bar (slew limit). Default 0.25. */
  slewPerBar?: number;
  /** Root MIDI note. Default 57 (A3). */
  rootMidi?: number;
  /** Scale semitone offsets. Default natural minor. */
  scale?: number[];
}

export interface BarDecision {
  bar: number;
  state: MusicState;
  intensity: number;
  gains: Record<Stem, number>;
  chordRootMidi: number;
  chordNotesMidi: number[];
  bpm: number;
}

function clamp01(v: number): number { return Math.min(1, Math.max(0, v)); }

function hashSeed(seed: string | number): number {
  let h = 2166136261;
  const s = String(seed);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export class AdaptiveMusicDirector {
  private gains: Record<Stem, number>;
  private bar = 0;
  private rngState: number;
  private readonly bpm: number;
  private readonly slew: number;
  private readonly root: number;
  private readonly scale: number[];
  /** Scale-degree progression pool (i, VI, III, VII family in minor). */
  private readonly progressionDegrees = [0, 5, 2, 6, 0, 3, 5, 4];

  constructor(seed: string | number, config: DirectorConfig = {}) {
    this.rngState = hashSeed(seed) || 1;
    this.bpm = config.bpm ?? 96;
    this.slew = config.slewPerBar ?? 0.25;
    this.root = config.rootMidi ?? 57;
    this.scale = config.scale ?? [0, 2, 3, 5, 7, 8, 10];
    this.gains = { ...STATE_GAINS.calm };
  }

  private rand(): number {
    // mulberry32
    this.rngState = (this.rngState + 0x6d2b79f5) >>> 0;
    let t = this.rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Target gains for a state at an intensity, before slew limiting. */
  targetGains(state: MusicState, intensity: number): Record<Stem, number> {
    const base = STATE_GAINS[state];
    const i = clamp01(intensity);
    const out = {} as Record<Stem, number>;
    for (const stem of STEMS) {
      // Intensity scales rhythmic stems up, ambient stems down.
      const rhythmic = stem === 'percussion' || stem === 'arp' || stem === 'bass';
      const factor = rhythmic ? 0.55 + 0.65 * i : 1.1 - 0.35 * i;
      out[stem] = clamp01(base[stem] * factor);
    }
    return out;
  }

  /** Advance one bar and return the render decision for that bar. */
  nextBar(state: MusicState, intensity: number): BarDecision {
    const target = this.targetGains(state, intensity);
    for (const stem of STEMS) {
      const delta = target[stem] - this.gains[stem];
      const step = Math.max(-this.slew, Math.min(this.slew, delta));
      this.gains[stem] = clamp01(this.gains[stem] + step);
    }
    const degree = this.progressionDegrees[this.bar % this.progressionDegrees.length];
    const chordRoot = this.root + this.scale[degree % this.scale.length];
    // Triad from scale degrees d, d+2, d+4 with octave wrap.
    const chordNotes = [0, 2, 4].map((off) => {
      const d = degree + off;
      return this.root + this.scale[d % this.scale.length] + 12 * Math.floor(d / this.scale.length);
    });
    // Combat raises tempo slightly; calm relaxes it. Deterministic.
    const bpm = Math.round(this.bpm * (state === 'combat' ? 1.08 : state === 'calm' ? 0.94 : 1));
    const decision: BarDecision = {
      bar: this.bar, state, intensity: clamp01(intensity),
      gains: { ...this.gains }, chordRootMidi: chordRoot,
      chordNotesMidi: chordNotes, bpm,
    };
    this.bar++;
    return decision;
  }

  /** Render a whole state trace (one entry per bar) deterministically. */
  schedule(trace: Array<{ state: MusicState; intensity: number }>): BarDecision[] {
    return trace.map((t) => this.nextBar(t.state, t.intensity));
  }

  /** Seeded melodic motif: scale-constrained note sequence, rhythm in beats. */
  motif(notes: number): Array<{ midi: number; beat: number; lengthBeats: number }> {
    const out: Array<{ midi: number; beat: number; lengthBeats: number }> = [];
    let degree = 7; // tonic, upper octave
    let beat = 0;
    for (let n = 0; n < notes; n++) {
      const step = Math.floor(this.rand() * 5) - 2; // -2..+2 scale steps
      degree = Math.max(0, Math.min(14, degree + step));
      const midi = this.root + 12 + this.scale[degree % this.scale.length]
        + 12 * Math.floor(degree / this.scale.length) - 12;
      const lengthBeats = [0.5, 1, 1, 2][Math.floor(this.rand() * 4)];
      out.push({ midi, beat, lengthBeats });
      beat += lengthBeats;
    }
    return out;
  }
}
