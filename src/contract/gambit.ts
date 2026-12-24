// contract/gambit.ts - Gambit Vanguard, the reference playable
// template, on the canonical world contract.
//
// A match is seed + chapter (parameter sheet) + op log. Ops:
//   gambit.move          {unitId, row, col, captureId}
//   gambit.ai-move       {}
//   gambit.duel-step     {dt, a: DuelInput, b: DuelInput}
//   gambit.resolve-duel  {}
//   gambit.perk          {id}
// Replay builds a fresh GambitMatch from the seed and chapter and
// applies the ops in order. The match RNG is seeded, duel inputs
// are recorded, and no wall clock is read, so replay reproduces
// the identical state hash. This is the template every other demo
// follows onto the contract.

import { CAMPAIGN, GambitMatch } from '../gambit/index.js';
import type { BoardMove, DuelInput } from '../tactics/index.js';
import {
  appendOp, createContract, parseContract, stateHash,
  type JsonValue, type SessionType, type WorldContract, type WorldOp,
} from './index.js';

/** Fresh Gambit contract for a seed and campaign chapter (1-based level). */
export function createGambitContract(
  seed = 20261219,
  chapterLevel = 1,
  session: SessionType = 'desktop',
): WorldContract {
  const chapter = CAMPAIGN.find((c) => c.level === chapterLevel);
  if (!chapter) throw new Error(`contract: unknown Gambit chapter level ${chapterLevel}`);
  return createContract(seed, {
    world: { template: 'gambit-vanguard', chapter: chapterLevel },
    systems: { gambit: { duelSeconds: 45, board: '8x8' } },
    audio: { theme: 'vari-theory-d-natural-minor-100bpm' },
  }, session);
}

function chapterOf(contract: WorldContract) {
  const level = contract.sheet.world.chapter;
  const chapter = CAMPAIGN.find((c) => c.level === level);
  if (!chapter) throw new Error(`contract: unknown Gambit chapter level ${String(level)}`);
  return chapter;
}

/** Apply one op to a live match. The same function drives play and replay. */
export function applyGambitOp(match: GambitMatch, op: WorldOp): void {
  switch (op.op) {
    case 'gambit.move':
      match.declareMove({
        unitId: String(op.args.unitId),
        row: Number(op.args.row),
        col: Number(op.args.col),
        captureId: (op.args.captureId as string | null) ?? null,
      } satisfies BoardMove);
      return;
    case 'gambit.ai-move':
      match.aiDeclare();
      return;
    case 'gambit.duel-step': {
      if (!match.duel) throw new Error('contract: duel-step outside duel phase');
      match.duel.step(
        Number(op.args.dt),
        op.args.a as unknown as DuelInput,
        op.args.b as unknown as DuelInput,
      );
      return;
    }
    case 'gambit.resolve-duel':
      match.resolveDuel();
      return;
    case 'gambit.perk':
      match.pickPerk(String(op.args.id));
      return;
    default:
      throw new Error(`contract: unknown Gambit op "${op.op}"`);
  }
}

/**
 * Record-and-apply: appends the op to the contract and applies it
 * to the live match, so the contract always describes the match
 * exactly as played.
 */
export function recordGambitOp(
  contract: WorldContract,
  match: GambitMatch,
  op: string,
  args: { [key: string]: JsonValue } = {},
): void {
  const t = contract.ops.length;
  appendOp(contract, { t, op, args });
  applyGambitOp(match, contract.ops[contract.ops.length - 1]);
}

/** Hashable snapshot of match state: board, phase, duel, log. */
export function gambitSnapshot(match: GambitMatch): unknown {
  return {
    phase: match.phase,
    turn: match.board.turn,
    winner: match.winner,
    units: [...match.board.units]
      .sort((a, b) => (a.id < b.id ? -1 : 1))
      .map((u) => ({
        id: u.id, kind: u.kind, side: u.side, row: u.row, col: u.col,
        alive: u.alive, hp: u.hp, maxHp: u.maxHp, perks: [...u.perks], kills: u.kills,
      })),
    duel: match.duel
      ? {
          a: { id: match.duel.a.id, x: match.duel.a.x, y: match.duel.a.y, hp: match.duel.a.hp },
          b: { id: match.duel.b.id, x: match.duel.b.x, y: match.duel.b.y, hp: match.duel.b.hp },
          timeLeft: match.duel.timeLeft,
          winner: match.duel.winner,
          reason: match.duel.reason,
        }
      : null,
    perkChoices: match.perkChoices.map((p) => p.id),
    log: [...match.log],
  };
}

export function gambitStateHash(match: GambitMatch): string {
  return stateHash(gambitSnapshot(match));
}

/** Replay a Gambit contract from seed and op log into a fresh match. */
export function replayGambitContract(contract: WorldContract): GambitMatch {
  const parsed = parseContract(contract);
  if (parsed.sheet.world.template !== 'gambit-vanguard') {
    throw new Error('contract: sheet.world.template must be "gambit-vanguard"');
  }
  const match = new GambitMatch(chapterOf(parsed), parsed.seed);
  for (const op of parsed.ops) applyGambitOp(match, op);
  return match;
}
