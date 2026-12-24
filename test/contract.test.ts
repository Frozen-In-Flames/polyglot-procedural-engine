// test/contract.test.ts - canonical world contract polyglot-world/1.
//
// Claims graded here:
//   - save/load round-trip is exact and canonical (key order free);
//   - session type never changes world semantics or the hash;
//   - Director take -> contract -> take is exact, and replayed
//     evaluation hashes identically after save and reload;
//   - Gambit match recorded as ops replays from seed + op log to
//     the identical state hash, including a capture duel settled
//     by recorded fixed-step inputs and a perk pick;
//   - malformed contracts are rejected, not coerced;
//   - negative control: one mutated op moves the replay hash.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  appendOp, canonicalStringify, contractHash, createContract,
  parseContract, parseContractJson, serializeContract, stateHash,
} from '../src/contract/index.js';
import {
  contractToTake, directorReplayHash, takeToContract,
} from '../src/contract/director.js';
import {
  createGambitContract, gambitStateHash, recordGambitOp,
  replayGambitContract,
} from '../src/contract/gambit.js';
import { createTake, parseTake, type Take } from '../src/director/index.js';
import { CAMPAIGN, GambitMatch } from '../src/gambit/index.js';

test('contract: save/load round-trip is exact and canonical', () => {
  const c = createContract(42, { world: { template: 'gambit-vanguard', chapter: 1 } });
  appendOp(c, { t: 0, op: 'gambit.move', args: { unitId: 'w_pawn_4', row: 4, col: 4, captureId: null } });
  const text = serializeContract(c);
  const back = parseContractJson(text);
  assert.deepEqual(back, parseContract(c));
  assert.equal(serializeContract(back), text);
  // Key construction order does not change the canonical form.
  assert.equal(canonicalStringify({ b: 1, a: { d: 4, c: 3 } }),
    canonicalStringify({ a: { c: 3, d: 4 }, b: 1 }));
});

test('contract: session type is recorded but never changes semantics', () => {
  const desktop = createContract(7, { world: { template: 'x' } }, 'desktop');
  const webxr = createContract(7, { world: { template: 'x' } }, 'webxr');
  appendOp(desktop, { t: 0, op: 'a', args: {} });
  appendOp(webxr, { t: 0, op: 'a', args: {} });
  assert.equal(contractHash(desktop), contractHash(webxr));
  assert.notEqual(serializeContract(desktop), serializeContract(webxr));
});

test('contract: malformed contracts are rejected', () => {
  assert.throws(() => parseContract({ contract: 'nope' }), /format must be/);
  assert.throws(() => parseContractJson('{"contract":"polyglot-world/1","seed":"x","sheet":{},"ops":[],"session":{"type":"desktop"}}'), /seed/);
  const c = createContract(1);
  appendOp(c, { t: 5, op: 'a', args: {} });
  assert.throws(() => appendOp(c, { t: 4, op: 'b', args: {} }), /precedes/);
  const bad = JSON.parse(serializeContract(c));
  bad.ops.push({ t: 6, op: 'b', args: { fn: 'x' } });
  bad.session.type = 'holodeck';
  assert.throws(() => parseContract(bad), /session\.type/);
});

function sampleTake(): Take {
  const take = createTake(20261022);
  take.durationTicks = 600;
  take.events = [
    { tick: 0, channel: 'camera', value: { position: [-11.5, 3.6, 4.0], yaw: -Math.PI / 2, pitch: -0.04 } },
    { tick: 300, channel: 'camera', value: { position: [-5.5, 5.6, 4.0], yaw: -Math.PI / 2 + 0.6, pitch: 0.16 } },
    { tick: 0, channel: 'light', value: { offset: [0, 0] } },
    { tick: 50, channel: 'action', value: { move: [0, 1], jump: false } },
    { tick: 120, channel: 'cue', value: { name: 'bell' } },
  ];
  return take;
}

test('director: take -> contract -> take exact; replay hash survives save/load', () => {
  const take = sampleTake();
  const contract = takeToContract(take);
  assert.deepEqual(contractToTake(contract), parseTake(take));
  const before = directorReplayHash(contract, 300);
  const reloaded = parseContractJson(serializeContract(contract));
  assert.equal(directorReplayHash(reloaded, 300), before);
  // Session change does not move the evaluated state.
  const xr = takeToContract(take, 'webxr');
  assert.equal(directorReplayHash(xr, 300), before);
  // Negative control: one mutated op moves the hash.
  const mutated = parseContractJson(serializeContract(contract));
  const cam = mutated.ops.find((o) => o.op === 'director.camera' && o.t === 300)!;
  (cam.args as { yaw: number }).yaw += 0.5;
  assert.notEqual(directorReplayHash(mutated, 300), before);
});

test('gambit: recorded match replays from seed + op log to identical hash', () => {
  const seed = 5;
  const contract = createGambitContract(seed, 1);
  const match = new GambitMatch(CAMPAIGN[0], seed);
  recordGambitOp(contract, match, 'gambit.move',
    { unitId: 'w_pawn_4', row: 4, col: 4, captureId: null });
  recordGambitOp(contract, match, 'gambit.move',
    { unitId: 'b_pawn_3', row: 3, col: 3, captureId: null });
  recordGambitOp(contract, match, 'gambit.move',
    { unitId: 'w_pawn_4', row: 3, col: 3, captureId: 'b_pawn_3' });
  assert.equal(match.phase, 'duel');
  // Recorded fixed-step duel inputs: attacker fires down +x axis,
  // defender holds. Deterministic under the seeded match RNG.
  const idle = { moveX: 0, moveY: 0, angle: Math.PI, fire: false };
  const firing = { moveX: 0, moveY: 0, angle: 0, fire: true };
  let steps = 0;
  while (!match.duel!.winner && steps < 60 * 46) {
    recordGambitOp(contract, match, 'gambit.duel-step',
      { dt: 1 / 60, a: firing, b: idle });
    steps++;
  }
  assert.ok(match.duel!.winner, 'duel settles under recorded inputs');
  recordGambitOp(contract, match, 'gambit.resolve-duel');
  if ((match.phase as string) === 'perk') {
    recordGambitOp(contract, match, 'gambit.perk', { id: match.perkChoices[0].id });
  }
  const playedHash = gambitStateHash(match);

  // Save, reload, replay from the contract alone.
  const reloaded = parseContractJson(serializeContract(contract));
  const replayed = replayGambitContract(reloaded);
  assert.equal(gambitStateHash(replayed), playedHash);
  assert.equal(replayed.phase, match.phase);
  assert.deepEqual(replayed.log, match.log);

  // Negative control: one extra op changes the replayed state.
  const mutated = parseContractJson(serializeContract(contract));
  appendOp(mutated, { t: mutated.ops.length, op: 'gambit.ai-move', args: {} });
  assert.notEqual(gambitStateHash(replayGambitContract(mutated)), playedHash);
});

test('stateHash: stable, order-free, value-sensitive', () => {
  assert.equal(stateHash({ a: 1, b: [2, 3] }), stateHash({ b: [2, 3], a: 1 }));
  assert.notEqual(stateHash({ a: 1 }), stateHash({ a: 2 }));
  assert.match(stateHash({ a: 1 }), /^[0-9a-f]{16}$/);
});
