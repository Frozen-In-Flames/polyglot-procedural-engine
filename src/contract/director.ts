// contract/director.ts - Director takes on the canonical contract.
//
// A take is already seed plus track sheet. This adapter maps it
// onto polyglot-world/1 without loss: each director event becomes
// one op (t = tick, op = "director.<channel>", args = event value),
// and tickRate/durationTicks ride in sheet.systems.director. The
// round trip take -> contract -> take is exact, and evaluating the
// replayed take at any tick gives the identical director state.

import {
  parseTake, TAKE_FORMAT, TAKE_VERSION,
  type DirectorChannel, type DirectorEvent, type Take,
} from '../director/take.js';
import { evaluate, type DirectorState } from '../director/evaluate.js';
import {
  createContract, parseContract, stateHash,
  type JsonValue, type SessionType, type WorldContract,
} from './index.js';

const OP_PREFIX = 'director.';

/** Map a Director take onto the canonical world contract. */
export function takeToContract(take: Take, session: SessionType = 'desktop'): WorldContract {
  const parsed = parseTake(take);
  const contract = createContract(parsed.seed, {
    world: { template: 'director' },
    systems: {
      director: { tickRate: parsed.tickRate, durationTicks: parsed.durationTicks },
    },
  }, session);
  contract.ops = parsed.events.map((e) => ({
    t: e.tick,
    op: `${OP_PREFIX}${e.channel}`,
    args: e.value as unknown as { [key: string]: JsonValue },
  }));
  return parseContract(contract);
}

/** Map a contract back to a Director take. Exact inverse of takeToContract. */
export function contractToTake(contract: WorldContract): Take {
  const parsed = parseContract(contract);
  const sys = parsed.sheet.systems.director;
  if (typeof sys !== 'object' || sys === null || Array.isArray(sys)) {
    throw new Error('contract: sheet.systems.director is required for a take');
  }
  const events: DirectorEvent[] = parsed.ops.map((op, i) => {
    if (!op.op.startsWith(OP_PREFIX)) {
      throw new Error(`contract: op ${i} "${op.op}" is not a director op`);
    }
    return {
      tick: op.t,
      channel: op.op.slice(OP_PREFIX.length) as DirectorChannel,
      value: op.args as unknown as DirectorEvent['value'],
    };
  });
  return parseTake({
    format: TAKE_FORMAT,
    version: TAKE_VERSION,
    seed: parsed.seed,
    tickRate: sys.tickRate,
    durationTicks: sys.durationTicks,
    events,
  });
}

/**
 * Replay a contract as a Director take and hash the evaluated state
 * at a tick. Save, reload, and replay must reproduce this hash.
 */
export function directorReplayHash(contract: WorldContract, tick: number): string {
  const state: DirectorState = evaluate(contractToTake(contract), tick);
  return stateHash(state);
}
