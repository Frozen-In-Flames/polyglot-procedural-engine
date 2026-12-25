import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseContractJson, serializeContract } from '../src/contract/index.js';
import {
  ContractIntegratedWorld, createIntegratedContract, replayIntegrated,
} from '../src/contract/integrated.js';
import {
  ContractFileError, loadContractFile, replayContractFile, saveContractFile,
} from '../src/contract/file.js';
import { SessionRecorder, parseSessionRecording, replaySession } from '../src/contract/session.js';

function playedSession(): ContractIntegratedWorld {
  const s = ContractIntegratedWorld.create(2026, 'desktop');
  s.setDanger(0.5);
  for (let i = 0; i < 90; i++) s.step(1 / 30, [0, 1], Math.PI);
  s.camera([0, 6, 20], Math.PI);
  s.interact();
  s.toggleDrive();
  for (let i = 0; i < 30; i++) s.step(1 / 30, [0.5, 1], Math.PI * 0.9);
  s.setDanger(0.1);
  for (let i = 0; i < 60; i++) s.step(1 / 30, [0, 1], Math.PI);
  return s;
}

test('integrated world constructs entirely from a polyglot-world/1 document', () => {
  const contract = createIntegratedContract(2026, 'webxr');
  const a = new ContractIntegratedWorld(contract);
  const b = new ContractIntegratedWorld(parseContractJson(serializeContract(contract)));
  assert.equal(a.hash(), b.hash());
  assert.equal(a.state().npcs.length, 6);
  assert.ok(a.state().entities.some((e) => e.kind === 'building'));
  assert.ok(a.state().entities.some((e) => e.kind === 'dungeon-wall'));
});

test('integrated round trip: serialize, reload, identical state hash', () => {
  const live = playedSession();
  const text = serializeContract(live.contract);
  const reloaded = parseContractJson(text);
  const replay = replayIntegrated(reloaded);
  assert.equal(replay.hash, live.hash());
  assert.equal(replay.state.tick, live.state().tick);
});

test('integrated replay of fixed-step input sequence re-asserts hash, session type excluded', () => {
  const live = playedSession();
  const asWebxr = parseContractJson(serializeContract(live.contract));
  asWebxr.session.type = 'webxr';
  assert.equal(replayIntegrated(asWebxr).hash, live.hash());
  // Derived decision ops are in the log and asserted during replay.
  assert.ok(live.contract.ops.some((o) => o.op === 'integrated.npc-decisions'));
  assert.ok(live.contract.ops.some((o) => o.op === 'integrated.music-bar'));
  assert.ok(live.contract.ops.some((o) => o.op === 'integrated.camera'));
  const tampered = parseContractJson(serializeContract(live.contract));
  const derived = tampered.ops.find((o) => o.op === 'integrated.npc-decisions');
  assert.ok(derived);
  derived.args.choices = ['tampered'];
  assert.throws(() => replayIntegrated(tampered), /npc-decisions diverge/);
});

test('contract file path: save, load, replay from removable-media style path with exact hash', () => {
  const dir = mkdtempSync(join(tmpdir(), 'polyglot-contract-'));
  const path = join(dir, 'reference-world.polyglot-world.json');
  const live = playedSession();
  const saved = saveContractFile(path, live.contract);
  assert.ok(saved.bytes > 0);
  const loaded = loadContractFile(path);
  assert.equal(serializeContract(loaded), serializeContract(live.contract));
  const replay = replayContractFile(path, live.hash());
  assert.equal(replay.stateHash, live.hash());
  assert.equal(replay.ops, live.contract.ops.length);
});

test('contract file errors are named: missing, malformed, invalid, hash mismatch', () => {
  const dir = mkdtempSync(join(tmpdir(), 'polyglot-contract-'));
  assert.throws(
    () => loadContractFile(join(dir, 'nope.json')),
    (e: unknown) => e instanceof ContractFileError && e.kind === 'missing',
  );
  const bad = join(dir, 'bad.json');
  writeFileSync(bad, '{not json');
  assert.throws(
    () => loadContractFile(bad),
    (e: unknown) => e instanceof ContractFileError && e.kind === 'malformed-json',
  );
  const invalid = join(dir, 'invalid.json');
  writeFileSync(invalid, JSON.stringify({ contract: 'other/9' }));
  assert.throws(
    () => loadContractFile(invalid),
    (e: unknown) => e instanceof ContractFileError && e.kind === 'invalid-contract',
  );
  const live = playedSession();
  const good = join(dir, 'good.json');
  saveContractFile(good, live.contract);
  assert.throws(
    () => replayContractFile(good, '0000000000000000'),
    (e: unknown) => e instanceof ContractFileError && e.kind === 'hash-mismatch',
  );
});

test('webxr session recording replays headless to the sealed hash', () => {
  const recorder = SessionRecorder.create(2026, 'webxr');
  for (let i = 0; i < 120; i++) {
    recorder.frame({
      dt: 1 / 72,
      move: [0, 1],
      heading: Math.PI + Math.sin(i / 20) * 0.2,
      pose: { position: [Math.sin(i / 30), 1.6, 34 - i * 0.05], orientation: [0, Math.sin(i / 40), 0, Math.cos(i / 40)] },
      buttons: i % 30 === 0 ? [1] : [],
    });
  }
  const recording = recorder.finish();
  assert.equal(recording.format, 'polyglot-session/1');
  assert.equal(recording.frames.length, 120);
  const roundTripped = parseSessionRecording(JSON.parse(JSON.stringify(recording)));
  const replay = replaySession(roundTripped);
  assert.equal(replay.hash, recording.finalStateHash);
  assert.equal(replay.frames, 120);
  const tampered = parseSessionRecording(JSON.parse(JSON.stringify(recording)));
  tampered.finalStateHash = '0000000000000000';
  assert.throws(() => replaySession(tampered), /does not match/);
});
