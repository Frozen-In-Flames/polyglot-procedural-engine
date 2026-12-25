// contract/session.ts - deterministic session recording + replay.
//
// A recording is the contract document plus the fixed-step input
// stream that was played into it, sealed with the final state
// hash. For WebXR/headset sessions each frame carries pose
// (position + orientation quaternion) and buttons alongside the
// locomotion input; on device, the same recorder is fed from the
// XR frame loop, and headless replay must reproduce the identical
// hash. Real Quest hardware proof remains a separate gate: this
// module makes the recording format and replay path ready and
// proves them headless.
//
// Format: polyglot-session/1
//   { format, contract, frames: [{t, dt, move, heading, pose?, buttons?}],
//     finalStateHash }

import { parseContract, type WorldContract } from './index.js';
import { ContractIntegratedWorld, replayIntegrated } from './integrated.js';

export const SESSION_FORMAT = 'polyglot-session/1';

export interface SessionFrame {
  t: number;
  dt: number;
  move: [number, number];
  heading: number;
  pose?: { position: [number, number, number]; orientation: [number, number, number, number] };
  buttons?: number[];
}

export interface SessionRecording {
  format: typeof SESSION_FORMAT;
  contract: WorldContract;
  frames: SessionFrame[];
  finalStateHash: string;
}

/** Records a live integrated session frame by frame. */
export class SessionRecorder {
  readonly session: ContractIntegratedWorld;
  private readonly frames: SessionFrame[] = [];

  constructor(session: ContractIntegratedWorld) {
    this.session = session;
  }

  static create(seed = 2026, type: 'desktop' | 'webxr' | 'mobile' | 'headless' = 'webxr'): SessionRecorder {
    return new SessionRecorder(ContractIntegratedWorld.create(seed, type));
  }

  frame(input: Omit<SessionFrame, 't'>): void {
    const t = this.frames.length + 1;
    if (input.pose) {
      this.session.pose(input.pose.position, input.pose.orientation, input.buttons ?? []);
    }
    this.session.step(input.dt, input.move, input.heading);
    this.frames.push({ t, ...input });
  }

  finish(): SessionRecording {
    return {
      format: SESSION_FORMAT,
      contract: parseContract(this.session.contract),
      frames: [...this.frames],
      finalStateHash: this.session.hash(),
    };
  }
}

export function parseSessionRecording(data: unknown): SessionRecording {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('session: recording must be an object');
  }
  const rec = data as Record<string, unknown>;
  if (rec.format !== SESSION_FORMAT) throw new Error(`session: format must be "${SESSION_FORMAT}"`);
  const contract = parseContract(rec.contract);
  if (!Array.isArray(rec.frames)) throw new Error('session: frames must be an array');
  const frames = rec.frames.map((raw, i) => {
    if (!raw || typeof raw !== 'object') throw new Error(`session: frame ${i} is not an object`);
    const f = raw as Record<string, unknown>;
    if (typeof f.dt !== 'number' || !Array.isArray(f.move) || typeof f.heading !== 'number') {
      throw new Error(`session: frame ${i} needs numeric dt, move [x,y], heading`);
    }
    return f as unknown as SessionFrame;
  });
  if (typeof rec.finalStateHash !== 'string' || rec.finalStateHash.length === 0) {
    throw new Error('session: finalStateHash is required');
  }
  return { format: SESSION_FORMAT, contract, frames, finalStateHash: rec.finalStateHash };
}

/**
 * Replay a recording headless: rebuild from the contract document
 * (which already carries every op, pose frames included) and
 * verify the sealed final state hash exactly.
 */
export function replaySession(recording: SessionRecording): { hash: string; frames: number } {
  const parsed = parseSessionRecording(recording);
  const { hash } = replayIntegrated(parsed.contract);
  if (hash !== parsed.finalStateHash) {
    throw new Error(`session: replay hash ${hash} does not match recorded finalStateHash ${parsed.finalStateHash}`);
  }
  return { hash, frames: parsed.frames.length };
}
