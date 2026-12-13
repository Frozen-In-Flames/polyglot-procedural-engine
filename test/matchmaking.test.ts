import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  sha256Hex, expectedScore, kFactor, updateElo, chooseRegion,
  Party, Lobby, MatchmakingQueue,
  generateRoomCode, normalizeRoomCode, isValidRoomCode,
  encodeBrokerMessage, decodeBrokerMessage, SignalingBroker,
  issueReconnectToken, verifyReconnectToken, ReconnectGuard,
  canonicalStringify, stateChecksum, verifyStateClaim, ChecksumValidator,
} from '../src/net/matchmaking.js';

test('sha256 matches published vectors', () => {
  assert.equal(sha256Hex(''),
    'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(sha256Hex('abc'),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('elo: expectation, zero-sum update, clamps, negatives', () => {
  assert.equal(expectedScore(1500, 1500), 0.5);
  assert.ok(expectedScore(1700, 1500) > 0.75);
  assert.ok(Math.abs(expectedScore(1600, 1400) + expectedScore(1400, 1600) - 1) < 1e-12);
  const win = updateElo(1500, 1500, 1);
  const loss = updateElo(1500, 1500, 0);
  assert.equal(win, 1516);
  assert.equal(loss, 1484);
  assert.equal(updateElo(1500, 1500, 0.5), 1500);
  assert.ok(updateElo(1200, 1800, 1) > updateElo(1800, 1200, 1) - 600, 'upset pays more');
  assert.equal(updateElo(3999, 3999, 1, 10000), 4000, 'clamped at max');
  assert.equal(updateElo(1, 1, 0, 10000), 0, 'clamped at min');
  assert.equal(kFactor(0), 40); assert.equal(kFactor(50), 24); assert.equal(kFactor(500), 16);
  assert.throws(() => updateElo(1500, 1500, 0.7), /score/);
  assert.throws(() => updateElo(NaN, 1500, 1), /rating/);
  assert.throws(() => kFactor(-1), /gamesPlayed/);
});

test('region: minimax ping, tie-breaks, shared-only, budget, negatives', () => {
  const choice = chooseRegion([
    { 'us-east': 20, 'eu-west': 90, 'us-west': 70 },
    { 'us-east': 60, 'eu-west': 30, 'us-west': 65 },
  ]);
  assert.equal(choice?.region, 'us-east'); // worst ping 60 beats 65 and 90
  assert.equal(choice?.maxPingMs, 60);
  assert.equal(choice?.avgPingMs, 40);
  // Tie on worst ping: lower average wins; then name for determinism.
  assert.equal(chooseRegion([{ a: 50, b: 50 }, { a: 50, b: 10 }])?.region, 'b');
  assert.equal(chooseRegion([{ b: 50, a: 50 }])?.region, 'a');
  // Region measured by only one player is ineligible.
  assert.equal(chooseRegion([{ a: 10, b: 5 }, { a: 10 }])?.region, 'a');
  assert.equal(chooseRegion([{ a: 10 }, { b: 10 }]), null);
  assert.equal(chooseRegion([]), null);
  assert.equal(chooseRegion([{ a: 200 }], { maxPingMs: 100 }), null);
  assert.throws(() => chooseRegion([{ a: -1 }]), /negative ping/);
  assert.throws(() => chooseRegion([{ a: NaN }]), /ping/);
});

test('party: join/leave/kick/disband, leader transfer, ready gate', () => {
  const p = new Party('party-1', 'alice', 1500, 3, 0);
  p.join('bob', 1600, 1);
  p.join('carol', 1400, 2);
  assert.throws(() => p.join('dave', 1500), /full/);
  assert.throws(() => p.join('bob', 1500), /already/);
  assert.throws(() => p.queueUnit(), /not all ready/);
  p.setReady('alice', true); p.setReady('bob', true); p.setReady('carol', true);
  const unit = p.queueUnit();
  assert.deepEqual(unit.playerIds, ['alice', 'bob', 'carol']);
  assert.equal(unit.avgElo, 1500);
  assert.throws(() => p.kick('bob', 'carol'), /only the party leader/);
  assert.throws(() => p.kick('alice', 'alice'), /themselves/);
  assert.throws(() => p.kick('alice', 'nobody'), /not in party/);
  p.kick('alice', 'carol');
  assert.equal(p.size, 2);
  p.leave('alice');
  assert.equal(p.leaderId, 'bob', 'earliest remaining member leads');
  assert.throws(() => p.disband('alice'), /only the party leader/);
  p.disband('bob');
  assert.ok(p.dissolved);
  assert.throws(() => p.join('dave', 1500), /dissolved/);
  assert.throws(() => new Party('x', 'a', 9999), /elo out of range/);
  assert.throws(() => p.setReady('ghost', true), /not in party/);
});

test('lobby: capacity, ready gate, host-only start, host transfer', () => {
  const lobby = new Lobby('lobby-1', 'alice', 1500, 2, 2, 0);
  assert.throws(() => lobby.start('alice'), /at least 2/);
  lobby.join('bob', 1550, 1);
  assert.throws(() => lobby.join('carol', 1500), /full/);
  assert.throws(() => lobby.join('bob', 1500), /already/);
  assert.throws(() => lobby.start('bob'), /only the host/);
  lobby.setReady('alice', true);
  assert.throws(() => lobby.start('alice'), /not all players are ready/);
  lobby.setReady('bob', true);
  assert.ok(lobby.allReady);
  assert.deepEqual(lobby.start('alice').map(m => m.playerId), ['alice', 'bob']);
  assert.equal(lobby.state, 'in-match');
  assert.throws(() => lobby.join('carol', 1500), /in-match/);

  const l2 = new Lobby('lobby-2', 'alice', 1500, 4, 2, 0);
  l2.join('bob', 1500, 5);
  l2.join('carol', 1500, 3);
  l2.leave('alice');
  assert.equal(l2.hostId, 'carol', 'earliest joined inherits host');
  assert.throws(() => l2.leave('alice'), /not in lobby/);
  assert.throws(() => l2.close('bob'), /only the host/);
  l2.close('carol');
  assert.equal(l2.state, 'closed');
  assert.throws(() => new Lobby('x', 'a', 1500, 2, 3), /minPlayers/);
});

test('queue: close Elo matches immediately, deterministic ids', () => {
  const q = new MatchmakingQueue();
  q.enqueue({ playerId: 'alice', elo: 1500, enqueuedAt: 0 });
  assert.equal(q.tryMatch(0), null, 'alone in queue');
  q.enqueue({ playerId: 'bob', elo: 1560, enqueuedAt: 0 });
  q.enqueue({ playerId: 'carol', elo: 2400, enqueuedAt: 0 });
  const m = q.tryMatch(0);
  assert.deepEqual(m?.playerIds, ['alice', 'bob']);
  assert.equal(m?.eloSpread, 60);
  assert.equal(m?.avgElo, 1530);
  assert.equal(q.size, 1, 'carol still waiting');
  assert.throws(() => q.enqueue({ playerId: 'carol', elo: 2400, enqueuedAt: 1 }), /already queued/);
  assert.throws(() => q.enqueue({ playerId: 'bad id!', elo: 1500, enqueuedAt: 0 }), /invalid player id/);
  assert.throws(() => q.enqueue({ playerId: 'dave', elo: 5000, enqueuedAt: 0 }), /elo out of range/);
  assert.ok(q.cancel('carol'));
  assert.equal(q.cancel('carol'), false);
});

test('queue: window widens with wait and caps at maxWindow', () => {
  const q = new MatchmakingQueue({ baseWindow: 100, widenPerSecond: 10, maxWindow: 400 });
  q.enqueue({ playerId: 'alice', elo: 1000, enqueuedAt: 0 });
  q.enqueue({ playerId: 'bob', elo: 1300, enqueuedAt: 0 });
  assert.equal(q.windowFor({ playerId: 'x', elo: 0, enqueuedAt: 0 }, 0), 100);
  assert.equal(q.windowFor({ playerId: 'x', elo: 0, enqueuedAt: 0 }, 10000), 200);
  assert.equal(q.windowFor({ playerId: 'x', elo: 0, enqueuedAt: 0 }, 10_000_000), 400, 'capped');
  assert.equal(q.tryMatch(0), null, '300 apart, window 100');
  assert.equal(q.tryMatch(19999), null, 'window just under 300');
  const m = q.tryMatch(20000);
  assert.deepEqual(m?.playerIds, ['alice', 'bob'], 'window reached 300 at 20s');
  assert.equal(m?.maxWaitMs, 20000);

  // Beyond the cap, no amount of waiting matches them.
  const q2 = new MatchmakingQueue({ baseWindow: 100, widenPerSecond: 10, maxWindow: 400 });
  q2.enqueue({ playerId: 'alice', elo: 1000, enqueuedAt: 0 });
  q2.enqueue({ playerId: 'bob', elo: 1500, enqueuedAt: 0 });
  assert.equal(q2.tryMatch(10_000_000), null);
  assert.deepEqual(q2.pruneExpired(10_000_000, 60_000).map(t => t.playerId), ['alice', 'bob']);
  assert.equal(q2.size, 0);
  assert.throws(() => new MatchmakingQueue({ playersPerMatch: 1 }), /playersPerMatch/);
  assert.throws(() => new MatchmakingQueue({ baseWindow: 500, maxWindow: 100 }), /maxWindow/);
});

test('queue: parties are atomic and must be complete', () => {
  const q = new MatchmakingQueue({ playersPerMatch: 4, baseWindow: 200 });
  // Incomplete party (1 of 2 present) cannot match even with fillers.
  q.enqueue({ playerId: 'alice', elo: 1500, enqueuedAt: 0, partyId: 'p1', partySize: 2 });
  q.enqueue({ playerId: 'carol', elo: 1500, enqueuedAt: 0 });
  q.enqueue({ playerId: 'dave', elo: 1500, enqueuedAt: 0 });
  q.enqueue({ playerId: 'erin', elo: 1500, enqueuedAt: 0 });
  assert.equal(q.tryMatch(0), null, 'anchor party incomplete, no match anchored elsewhere');
  q.enqueue({ playerId: 'bob', elo: 1520, enqueuedAt: 1000, partyId: 'p1', partySize: 2 });
  const m = q.tryMatch(1000);
  assert.equal(m?.playerIds.length, 4);
  assert.ok(m!.playerIds.includes('alice') && m!.playerIds.includes('bob'),
    'party members matched together, never split');
  assert.equal(q.size, 1);
  assert.throws(
    () => q.enqueue({ playerId: 'frank', elo: 1500, enqueuedAt: 0, partyId: 'p2', partySize: 5 }),
    /partySize/);
  const q2 = new MatchmakingQueue({ playersPerMatch: 4 });
  q2.enqueue({ playerId: 'a', elo: 1500, enqueuedAt: 0, partyId: 'p', partySize: 2 });
  assert.throws(
    () => q2.enqueue({ playerId: 'b', elo: 1500, enqueuedAt: 0, partyId: 'p', partySize: 3 }),
    /inconsistent partySize/);
});

test('queue: region ping budget gates matches, best region reported', () => {
  const q = new MatchmakingQueue({ maxPingMs: 100 });
  q.enqueue({ playerId: 'alice', elo: 1500, enqueuedAt: 0, pings: { 'us-east': 20, 'eu-west': 90 } });
  q.enqueue({ playerId: 'bob', elo: 1510, enqueuedAt: 0, pings: { 'us-east': 40, 'eu-west': 30 } });
  const m = q.tryMatch(0);
  assert.equal(m?.region?.region, 'us-east');
  assert.equal(m?.region?.maxPingMs, 40);

  const far = new MatchmakingQueue({ maxPingMs: 50 });
  far.enqueue({ playerId: 'alice', elo: 1500, enqueuedAt: 0, pings: { 'us-east': 20 } });
  far.enqueue({ playerId: 'bob', elo: 1510, enqueuedAt: 0, pings: { 'us-east': 180 } });
  assert.equal(far.tryMatch(0), null, 'worst ping over budget');

  const silent = new MatchmakingQueue({ maxPingMs: 50 });
  silent.enqueue({ playerId: 'alice', elo: 1500, enqueuedAt: 0, pings: { 'us-east': 20 } });
  silent.enqueue({ playerId: 'bob', elo: 1510, enqueuedAt: 0 });
  assert.equal(silent.tryMatch(0), null, 'no ping report, no match under a budget');
  assert.throws(
    () => silent.enqueue({ playerId: 'carol', elo: 1500, enqueuedAt: 0, pings: { x: -5 } }),
    /negative ping/);
});

test('queue: drain forms multiple matches in anchor order', () => {
  const q = new MatchmakingQueue({ baseWindow: 100 });
  for (const [id, elo] of [['a', 1000], ['b', 1010], ['c', 2000], ['d', 2050]] as const)
    q.enqueue({ playerId: id, elo, enqueuedAt: 0 });
  const matches = q.drain(0);
  assert.equal(matches.length, 2);
  assert.deepEqual(matches[0].playerIds, ['a', 'b']);
  assert.deepEqual(matches[1].playerIds, ['c', 'd']);
  assert.notEqual(matches[0].matchId, matches[1].matchId);
  assert.equal(q.size, 0);
});

test('room codes: deterministic, check character, lookalike normalisation', () => {
  const code = generateRoomCode(42);
  assert.equal(code, generateRoomCode(42), 'same seed, same code');
  assert.notEqual(code, generateRoomCode(43));
  assert.equal(code.length, 7);
  assert.ok(isValidRoomCode(code));
  assert.ok(isValidRoomCode(code.toLowerCase()));
  assert.ok(isValidRoomCode(`${code.slice(0, 3)}-${code.slice(3)}`), 'hyphen tolerated');
  // Any single-character corruption breaks the check character
  // (unless it collides modulo 32, so corrupt the check char itself).
  const badCheck = code.slice(0, 6) + (code[6] === '0' ? '1' : '0');
  assert.equal(isValidRoomCode(badCheck), false);
  assert.equal(isValidRoomCode('ABC'), false);
  assert.equal(isValidRoomCode('!!!!!!!'), false);
  assert.equal(isValidRoomCode(''), false);
  assert.equal(normalizeRoomCode('oil-234'), '011234');
  for (let seed = 0; seed < 200; seed++)
    assert.ok(isValidRoomCode(generateRoomCode(seed)), `seed ${seed}`);
});

test('broker codec: offer/answer/ice round-trip, tamper fails closed', () => {
  const room = generateRoomCode(7);
  const offer = { kind: 'offer' as const, room, from: 'alice', to: 'bob', sdp: 'v=0 o=- 1 2 IN IP4 127.0.0.1' };
  const frame = encodeBrokerMessage(offer);
  assert.ok(frame.startsWith('PPEB1.'));
  assert.deepEqual(decodeBrokerMessage(frame), offer);
  const ice = { kind: 'ice' as const, room, from: 'bob', to: 'alice', candidate: 'candidate:1 1 udp 1 192.0.2.1 9 typ host' };
  assert.deepEqual(decodeBrokerMessage(encodeBrokerMessage(ice)), ice);
  const answer = { kind: 'answer' as const, room, from: 'bob', to: 'alice', sdp: 'v=0 answer' };
  assert.deepEqual(decodeBrokerMessage(encodeBrokerMessage(answer)), answer);
  assert.deepEqual(
    decodeBrokerMessage(encodeBrokerMessage({ kind: 'join', room, from: 'alice' })),
    { kind: 'join', room, from: 'alice' });

  // Flip one payload character: checksum must catch it.
  const parts = frame.split('.');
  const flipped = parts[1][0] === 'A' ? 'B' + parts[1].slice(1) : 'A' + parts[1].slice(1);
  assert.throws(() => decodeBrokerMessage(`PPEB1.${flipped}.${parts[2]}`), /checksum/);
  assert.throws(() => decodeBrokerMessage('PPE1.whatever'), /not a PPE broker frame/);
  assert.throws(() => decodeBrokerMessage(''), /not a PPE broker frame/);
  assert.throws(() => decodeBrokerMessage(frame.slice(0, -4)), /checksum/);
  // Validation at encode time too.
  assert.throws(() => encodeBrokerMessage(
    { kind: 'offer', room: 'BADCODE', from: 'alice', to: 'bob', sdp: 'x' }), /room code/);
  assert.throws(() => encodeBrokerMessage(
    { kind: 'offer', room, from: 'alice', to: 'bob', sdp: '' }), /sdp/);
  assert.throws(() => encodeBrokerMessage(
    { kind: 'ice', room, from: 'alice', to: 'bob', candidate: 'x'.repeat(5000) }), /candidate/);
  assert.throws(() => encodeBrokerMessage(
    // @ts-expect-error deliberate unknown kind
    { kind: 'teleport', room, from: 'alice' }), /unknown broker message kind/);
});

test('broker relay: members only, no self-relay, ping fan-out, capacity', () => {
  const room = generateRoomCode(11);
  const broker = new SignalingBroker(2);
  assert.deepEqual(broker.join(room, 'alice'), []);
  assert.deepEqual(broker.join(room, 'bob'), ['alice']);
  assert.deepEqual(broker.join(room, 'alice'), ['bob'], 'rejoin is idempotent');
  assert.throws(() => broker.join(room, 'carol'), /room is full/);
  assert.throws(() => broker.join('BADCODE', 'carol'), /invalid room code/);

  const offer = { kind: 'offer' as const, room, from: 'alice', to: 'bob', sdp: 'v=0' };
  assert.deepEqual(broker.route(offer), [{ to: 'bob', message: offer }]);
  assert.throws(() => broker.route({ ...offer, from: 'mallory' }), /not a member/);
  assert.throws(() => broker.route({ ...offer, to: 'mallory' }), /not a member/);
  assert.throws(() => broker.route({ ...offer, to: 'alice' }), /oneself/);
  // A different room does not leak membership.
  const other = generateRoomCode(12);
  assert.throws(() => broker.route({ ...offer, room: other }), /not a member/);

  const pings = broker.route({ kind: 'ping', room, from: 'alice', nonce: 'n1' });
  assert.deepEqual(pings.map(d => d.to), ['bob']);

  assert.ok(broker.leave(room, 'bob'));
  assert.equal(broker.leave(room, 'bob'), false);
  assert.deepEqual(broker.members(room), ['alice']);
  assert.throws(() => broker.route(offer), /not a member/, 'bob left, offer undeliverable');
});

test('reconnect token: verify, expiry, binding, tamper, single-use', () => {
  const secret = 'server-secret-at-least-16-chars';
  const token = issueReconnectToken({
    playerId: 'alice', matchId: 'match-1', issuedAt: 1000, ttlMs: 60000,
    nonce: 'nonce-1', secret,
  });
  assert.ok(token.startsWith('PPER1.'));
  const ok = verifyReconnectToken(token, { secret, now: 2000, playerId: 'alice', matchId: 'match-1' });
  assert.ok(ok.ok);
  if (ok.ok) assert.equal(ok.claim.expiresAt, 61000);
  assert.deepEqual(
    verifyReconnectToken(token, { secret, now: 61000 }), { ok: false, reason: 'token expired' });
  assert.deepEqual(
    verifyReconnectToken(token, { secret, now: 500 }), { ok: false, reason: 'token not yet valid' });
  assert.equal(verifyReconnectToken(token, { secret, now: 2000, playerId: 'bob' }).ok, false);
  assert.equal(verifyReconnectToken(token, { secret, now: 2000, matchId: 'match-2' }).ok, false);
  assert.equal(verifyReconnectToken(token, { secret: 'wrong-secret-wrong-secret', now: 2000 }).ok, false);
  const parts = token.split('.');
  const tampered = `PPER1.${parts[1][0] === 'A' ? 'B' : 'A'}${parts[1].slice(1)}.${parts[2]}`;
  assert.equal(verifyReconnectToken(tampered, { secret, now: 2000 }).ok, false);
  assert.equal(verifyReconnectToken('garbage', { secret, now: 2000 }).ok, false);
  assert.throws(() => issueReconnectToken({
    playerId: 'alice', matchId: 'm', issuedAt: 0, ttlMs: 1000, nonce: 'n', secret: 'short',
  }), /at least 16/);
  assert.throws(() => issueReconnectToken({
    playerId: 'alice', matchId: 'm', issuedAt: 0, ttlMs: 0, nonce: 'n', secret,
  }), /ttlMs/);

  const guard = new ReconnectGuard();
  assert.ok(guard.redeem(token, { secret, now: 2000 }).ok);
  assert.deepEqual(guard.redeem(token, { secret, now: 3000 }),
    { ok: false, reason: 'token already redeemed' }, 'replay rejected');
});

test('checksum: canonical order-independence, chaining, tamper, negatives', () => {
  assert.equal(canonicalStringify({ b: 1, a: { d: 4, c: 3 } }),
    canonicalStringify({ a: { c: 3, d: 4 }, b: 1 }));
  assert.equal(canonicalStringify({ x: -0 }), '{"x":0}');
  const state = { tick: 5, players: [{ id: 'a', x: 1.5 }, { id: 'b', x: -2 }] };
  const sum = stateChecksum(state, 5);
  assert.match(sum, /^[0-9a-f]{64}$/);
  assert.ok(verifyStateClaim(state, 5, sum));
  assert.equal(verifyStateClaim({ ...state, tick: 6 }, 5, sum), false, 'state tampered');
  assert.equal(verifyStateClaim(state, 6, sum), false, 'wrong tick');
  assert.equal(verifyStateClaim(state, 5, 'not-hex'), false);
  // Chaining: same state, different history, different checksum.
  assert.notEqual(stateChecksum(state, 5, sum), sum);
  assert.ok(verifyStateClaim(state, 5, stateChecksum(state, 5, 'prev'), 'prev'));
  assert.throws(() => canonicalStringify({ x: NaN }), /non-finite/);
  assert.throws(() => canonicalStringify({ x: Infinity }), /non-finite/);
  assert.throws(() => canonicalStringify({ f: () => 1 }), /unsupported/);
  const cyclic: Record<string, unknown> = {};
  cyclic.self = cyclic;
  assert.throws(() => canonicalStringify(cyclic), /circular/);
  assert.throws(() => stateChecksum(state, -1), /tick/);
});

test('checksum validator: majority judges minority, strikes accumulate', () => {
  const v = new ChecksumValidator(['alice', 'bob', 'carol'], 2);
  const good = (tick: number) => stateChecksum({ x: tick }, tick);
  const bad = (tick: number) => stateChecksum({ x: -tick }, tick);
  assert.throws(() => v.submit('mallory', 1, good(1)), /unknown player/);
  assert.throws(() => v.submit('alice', 1, 'xyz'), /64 lowercase hex/);
  assert.throws(() => v.submit('alice', -1, good(1)), /tick/);

  // Tick 1: carol disagrees with the majority.
  assert.equal(v.submit('alice', 1, good(1)).status, 'pending');
  assert.equal(v.submit('bob', 1, good(1)).status, 'consensus');
  const verdict = v.submit('carol', 1, bad(1));
  assert.equal(verdict.status, 'mismatch');
  assert.equal(v.strikes('carol'), 1);
  assert.equal(v.strikes('alice'), 0);
  assert.equal(v.consensusAt(1), good(1));
  assert.equal(v.isFlagged('carol'), false);
  // Resubmitting the same claim does not double-strike.
  v.submit('carol', 1, bad(1));
  assert.equal(v.strikes('carol'), 1);

  // Tick 2: carol equivocates (two different claims, one tick).
  v.submit('carol', 2, good(2));
  assert.equal(v.submit('carol', 2, bad(2)).status, 'conflict');
  assert.equal(v.strikes('carol'), 2);
  assert.ok(v.isFlagged('carol'), 'strike limit reached');

  // Honest lockstep peers never strike.
  const honest = new ChecksumValidator(['alice', 'bob']);
  for (let tick = 0; tick < 50; tick++) {
    const c = stateChecksum({ x: tick * 2 }, tick);
    honest.submit('alice', tick, c);
    assert.equal(honest.submit('bob', tick, c).status, 'consensus');
  }
  assert.equal(honest.strikes('alice') + honest.strikes('bob'), 0);
  assert.throws(() => new ChecksumValidator(['solo']), /at least 2/);
  assert.throws(() => new ChecksumValidator(['a', 'a']), /duplicate/);
});
