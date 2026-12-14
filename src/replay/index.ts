// Replay and spectator system. Inputs and discrete actions are
// recorded with the resulting player transform and a chained checksum.
// A replay can be serialized, seeked by tick, compared against a live
// ghost transform, and verified by deterministic re-simulation.
export type ReplayAction =
  | { type: 'interact' }
  | { type: 'toggle-drive' }
  | { type: 'set-danger'; value: number };
export interface ReplayFrame {
  tick: number;
  dt: number;
  move: [number, number];
  heading: number;
  position: [number, number, number];
  playerHeading: number;
  gold: number;
  level: number;
  checksum: number;
}
export interface ReplayEvent { tick: number; action: ReplayAction }
export interface Replay {
  format: 'ppe-replay/1';
  seed: number;
  frames: ReplayFrame[];
  events: ReplayEvent[];
  finalChecksum: number;
  durationSeconds: number;
}
export interface ReplaySeek {
  tick: number;
  frame: ReplayFrame | null;
  ghostPosition: [number, number, number];
  ghostHeading: number;
}
export interface GhostComparison {
  distance: number;
  headingDelta: number;
  sameTick: boolean;
}

function round(value: number): number { return Math.round(value * 100000) / 100000; }
export function replayChecksum(previous: number, frame: Omit<ReplayFrame, 'checksum'>): number {
  const text = [previous, frame.tick, round(frame.dt), round(frame.move[0]), round(frame.move[1]), round(frame.heading),
    ...frame.position.map(round), round(frame.playerHeading), frame.gold, frame.level].join('|');
  let h = (2166136261 ^ previous) >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export class ReplayRecorder {
  readonly seed: number;
  private frames: ReplayFrame[] = [];
  private events: ReplayEvent[] = [];
  private checksum: number;
  constructor(seed: number) {
    this.seed = seed >>> 0;
    this.checksum = (2166136261 ^ this.seed) >>> 0;
  }
  recordAction(tick: number, action: ReplayAction): void {
    this.events.push({ tick, action: { ...action } });
  }
  recordFrame(frame: Omit<ReplayFrame, 'checksum'>): ReplayFrame {
    // Preserve exact inputs and transforms for re-simulation. Only the
    // checksum text is rounded, so serialization remains stable without
    // changing the simulated trajectory.
    const normalized: Omit<ReplayFrame, 'checksum'> = {
      ...frame,
      move: [frame.move[0], frame.move[1]],
      position: [frame.position[0], frame.position[1], frame.position[2]],
    };
    this.checksum = replayChecksum(this.checksum, normalized);
    const recorded = { ...normalized, checksum: this.checksum };
    this.frames.push(recorded);
    return recorded;
  }
  get frameCount(): number { return this.frames.length; }
  get eventCount(): number { return this.events.length; }
  get finalChecksum(): number { return this.checksum; }
  replay(): Replay {
    return {
      format: 'ppe-replay/1', seed: this.seed,
      frames: this.frames.map(f => ({ ...f, move: [...f.move] as [number, number], position: [...f.position] as [number, number, number] })),
      events: this.events.map(e => ({ tick: e.tick, action: { ...e.action } })),
      finalChecksum: this.checksum,
      durationSeconds: round(this.frames.reduce((sum, f) => sum + f.dt, 0)),
    };
  }
}

export function verifyReplayChain(replay: Replay): { valid: boolean; problems: string[] } {
  const problems: string[] = [];
  if (replay.format !== 'ppe-replay/1') problems.push('unknown replay format');
  let checksum = (2166136261 ^ (replay.seed >>> 0)) >>> 0;
  let lastTick = 0;
  for (const frame of replay.frames) {
    if (frame.tick <= lastTick) problems.push(`frame tick ${frame.tick} is not increasing`);
    lastTick = frame.tick;
    checksum = replayChecksum(checksum, frame);
    if (checksum !== frame.checksum) problems.push(`checksum mismatch at tick ${frame.tick}`);
  }
  if (checksum !== replay.finalChecksum) problems.push('final checksum mismatch');
  return { valid: problems.length === 0, problems };
}
export function serializeReplay(replay: Replay): string { return JSON.stringify(replay); }
export function parseReplay(text: string): Replay {
  const replay = JSON.parse(text) as Replay;
  const verification = verifyReplayChain(replay);
  if (!verification.valid) throw new Error(`invalid replay: ${verification.problems.join('; ')}`);
  return replay;
}
export function seekReplay(replay: Replay, tick: number, fallbackPosition: [number, number, number] = [0, 0, 34], fallbackHeading = Math.PI): ReplaySeek {
  let frame: ReplayFrame | null = null;
  for (const candidate of replay.frames) {
    if (candidate.tick > tick) break;
    frame = candidate;
  }
  return {
    tick,
    frame,
    ghostPosition: frame ? [...frame.position] as [number, number, number] : [...fallbackPosition] as [number, number, number],
    ghostHeading: frame ? frame.playerHeading : fallbackHeading,
  };
}
export function compareGhost(
  live: { tick: number; position: [number, number, number]; heading: number },
  seek: ReplaySeek,
): GhostComparison {
  const dx = live.position[0] - seek.ghostPosition[0];
  const dz = live.position[2] - seek.ghostPosition[2];
  let headingDelta = Math.abs(live.heading - seek.ghostHeading) % (Math.PI * 2);
  if (headingDelta > Math.PI) headingDelta = Math.PI * 2 - headingDelta;
  return { distance: Math.hypot(dx, dz), headingDelta, sameTick: live.tick === seek.tick };
}
