// contract/integrated.ts - Integrated World on polyglot-world/1.
//
// The richest scene in the engine now constructs and runs entirely
// from a contract document: seed + parameter sheet + op log +
// session type. Every subsystem (city, dungeon, NPCs, climate,
// quest/economy, physics, voice, adaptive music, character cast)
// is generated deterministically from the seed inside
// IntegratedWorld; every runtime mutation enters through an op:
//
//   integrated.step          {dt, move:[x,y], heading}  fixed-step input
//   integrated.interact      {}                          quest/economy/dialogue
//   integrated.set-danger    {value}                     NPC behavior input
//   integrated.toggle-drive  {}                          foot/vehicle/mount
//   integrated.camera        {position:[x,y,z], heading} director/camera take
//   integrated.pose          {position, orientation, buttons} XR input frame
//
// Derived decisions are also written back into the log as
// verification ops when they change, so the log is the single
// source of truth and replay can assert them instead of trusting
// side effects:
//
//   integrated.npc-decisions {choices:[...]}  asserted on replay
//   integrated.music-bar     {bar, state}     asserted on replay
//
// Replay builds a fresh IntegratedWorld from the seed and applies
// the ops in order. No wall clock, no Math.random in the step
// path, so replay reproduces the identical state hash.

import { IntegratedWorld, type IntegratedState } from '../integrated/index.js';
import {
  appendOp, createContract, parseContract, stateHash,
  type JsonValue, type SessionType, type WorldContract, type WorldOp,
} from './index.js';

export function createIntegratedContract(
  seed = 2026,
  session: SessionType = 'desktop',
): WorldContract {
  return createContract(seed, {
    world: { template: 'integrated-world', cityCols: 5, cityRows: 4, blockSize: 42, dungeonRooms: 9, dungeonLevel: 2 },
    systems: {
      climate: { startHourOffset: 24 * 100 + 9 },
      npcs: { count: 6 },
      economy: { stepSeconds: 2 },
      physics: { cloth: '8x5', ragdoll: true, voxels: 12 },
      quest: { generated: 6 },
    },
    audio: { adaptiveMusic: true, voice: 'voice_aries' },
  }, session);
}

function round6(v: unknown): unknown {
  if (typeof v === 'number') return Math.round(v * 1e6) / 1e6;
  if (Array.isArray(v)) return v.map(round6);
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) out[k] = round6(val);
    return out;
  }
  return v;
}

/** Hashable snapshot of everything mutable in the integrated world. */
export function integratedSnapshot(state: IntegratedState): unknown {
  return round6({
    tick: state.tick,
    player: state.player,
    npcs: state.npcs.map((n) => ({ id: n.id, position: n.position, heading: n.heading, choice: n.choice, activity: n.activity })),
    climate: state.climate,
    music: state.music,
    quest: state.quest,
    activeGeneratedQuest: state.activeGeneratedQuest,
    danger: state.danger,
    driveMode: state.driveMode,
    vehicle: state.vehicle,
    mount: state.mount,
    dialogue: state.dialogue,
    events: state.events,
    metrics: state.metrics,
    entities: state.entities.map((e) => [e.id, e.position]),
    cloth: state.cloth,
    ragdoll: state.ragdoll,
  });
}

export function integratedStateHash(world: IntegratedWorld): string {
  return stateHash(integratedSnapshot(world.state()));
}

const DERIVED_OPS = new Set(['integrated.npc-decisions', 'integrated.music-bar']);

/** Apply one op to a live world. Same function drives play and replay. */
export function applyIntegratedOp(world: IntegratedWorld, op: WorldOp): void {
  switch (op.op) {
    case 'integrated.step': {
      const move = op.args.move as number[];
      world.step(Number(op.args.dt), [Number(move[0]), Number(move[1])], Number(op.args.heading));
      return;
    }
    case 'integrated.interact': world.interact(); return;
    case 'integrated.set-danger': world.setDanger(Number(op.args.value)); return;
    case 'integrated.toggle-drive': world.toggleDrive(); return;
    case 'integrated.camera':
    case 'integrated.pose':
      // Recorded input surface: camera takes and XR pose frames are
      // part of the log and the hash, world semantics unchanged.
      return;
    case 'integrated.npc-decisions': {
      const actual = world.state().npcs.map((n) => n.choice);
      const expected = op.args.choices as string[];
      if (JSON.stringify(actual) !== JSON.stringify(expected)) {
        throw new Error(`contract: npc-decisions diverge at tick ${op.t}: replay ${JSON.stringify(actual)} vs log ${JSON.stringify(expected)}`);
      }
      return;
    }
    case 'integrated.music-bar': {
      const music = world.state().music as unknown as Record<string, JsonValue>;
      if (music.bar !== op.args.bar) {
        throw new Error(`contract: music-bar diverges at tick ${op.t}: replay bar ${String(music.bar)} vs log ${String(op.args.bar)}`);
      }
      return;
    }
    default:
      throw new Error(`contract: unknown integrated op "${op.op}"`);
  }
}

/**
 * Live session: owns the contract and the world. Every mutation
 * appends its op first, then applies it, then records derived
 * decision ops when NPC choices or the music bar change.
 */
export class ContractIntegratedWorld {
  readonly contract: WorldContract;
  readonly world: IntegratedWorld;
  private tick = 0;
  private lastChoices: string;
  private lastBar: number;

  constructor(contract: WorldContract) {
    this.contract = parseContract(contract);
    if (this.contract.sheet.world.template !== 'integrated-world') {
      throw new Error('contract: sheet.world.template must be "integrated-world"');
    }
    this.world = new IntegratedWorld(this.contract.seed);
    for (const op of this.contract.ops) {
      applyIntegratedOp(this.world, op);
      this.tick = Math.max(this.tick, op.t);
    }
    const s = this.world.state();
    this.lastChoices = JSON.stringify(s.npcs.map((n) => n.choice));
    this.lastBar = (s.music as unknown as Record<string, number>).bar ?? 0;
  }

  static create(seed = 2026, session: SessionType = 'desktop'): ContractIntegratedWorld {
    return new ContractIntegratedWorld(createIntegratedContract(seed, session));
  }

  private record(op: string, args: { [key: string]: JsonValue }): void {
    const entry: WorldOp = { t: this.tick, op, args };
    appendOp(this.contract, entry);
    applyIntegratedOp(this.world, entry);
    if (!DERIVED_OPS.has(op)) this.recordDerived();
  }

  private recordDerived(): void {
    const s = this.world.state();
    const choices = s.npcs.map((n) => n.choice);
    const key = JSON.stringify(choices);
    if (key !== this.lastChoices) {
      this.lastChoices = key;
      appendOp(this.contract, { t: this.tick, op: 'integrated.npc-decisions', args: { choices } });
    }
    const bar = (s.music as unknown as Record<string, number>).bar ?? 0;
    if (bar !== this.lastBar) {
      this.lastBar = bar;
      appendOp(this.contract, { t: this.tick, op: 'integrated.music-bar', args: { bar } });
    }
  }

  step(dt: number, move: [number, number], heading: number): IntegratedState {
    this.tick++;
    this.record('integrated.step', { dt, move: [move[0], move[1]], heading });
    return this.world.state();
  }

  interact(): string {
    this.record('integrated.interact', {});
    return this.world.state().events[this.world.state().events.length - 1] ?? '';
  }

  setDanger(value: number): void { this.record('integrated.set-danger', { value }); }
  toggleDrive(): void { this.record('integrated.toggle-drive', {}); }
  camera(position: [number, number, number], heading: number): void {
    this.record('integrated.camera', { position: [...position], heading });
  }
  pose(position: [number, number, number], orientation: [number, number, number, number], buttons: number[]): void {
    this.record('integrated.pose', { position: [...position], orientation: [...orientation], buttons: [...buttons] });
  }

  state(): IntegratedState { return this.world.state(); }
  hash(): string { return integratedStateHash(this.world); }
}

/** Replay a contract headless and return the final state hash. */
export function replayIntegrated(contract: WorldContract): { hash: string; state: IntegratedState } {
  const session = new ContractIntegratedWorld(contract);
  return { hash: session.hash(), state: session.state() };
}
