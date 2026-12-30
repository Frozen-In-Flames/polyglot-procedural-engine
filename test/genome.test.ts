import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  seedChecklist, checklistProgress, advanceStatus,
  validateObservation, profileFromObservation, type GameplayObservation,
} from '../src/rominverse/genome.js';
import { SYSTEM_CATALOG } from '../src/rominverse/catalog.js';

const obs: GameplayObservation = {
  systemId: 'nes', title: '***REMOVED***',
  video: { source: 'full playthrough video', durationSec: 1800, fullPlaythrough: true },
  mechanics: ['run', 'jump', 'stomp'],
  levels: { count: 32, structure: '8 worlds x 4 stages', themes: ['overworld', 'underground', 'castle'] },
  sprites: { player: 'plumber 16x16', enemies: ['goomba', 'koopa'], tileSize: 16, animationFrames: 3 },
  palette: ['#5c94fc', '#e45c10', '#00a800'],
  physics: { gravity: 0.5, moveSpeed: 2.5, jumpHeight: 64, scrolling: 'horizontal' },
  music: { channels: 5, tempoBpm: 180, style: 'chiptune' },
  rules: { win: 'reach flagpole', lose: 'fall or enemy contact', lives: 3, scoring: 'points + coins' },
  observer: 'test', observedAt: '2026-12-30',
};

test('genome: checklist covers 37 systems, seeded, unobserved', () => {
  const c = seedChecklist();
  assert.equal(SYSTEM_CATALOG.length, 37);
  assert.ok(c.length >= 100);
  assert.ok(c.every(e => e.status === 'unobserved'));
  for (const s of SYSTEM_CATALOG)
    assert.ok(c.some(e => e.systemId === s.id), s.id);
});

test('genome: progress and status advance', () => {
  let c = seedChecklist();
  assert.equal(checklistProgress(c).pctObserved, 0);
  c = advanceStatus(c, 'nes', '***REMOVED***', 'observed');
  const p = checklistProgress(c);
  assert.equal(p.byStatus.observed, 1);
  assert.ok(p.pctObserved > 0);
  assert.throws(() => advanceStatus(c, 'nes', 'Nope', 'observed'));
});

test('genome: observation validation negative controls', () => {
  assert.deepEqual(validateObservation(obs), []);
  assert.ok(validateObservation({ ...obs, video: { source: 'clip', fullPlaythrough: false } })
    .includes('video.fullPlaythrough'));
  assert.ok(validateObservation({ ...obs, palette: ['red'] }).includes('palette'));
  assert.ok(validateObservation({}).length >= 8);
});

test('genome: profile from observation is deterministic', () => {
  const a = profileFromObservation(obs);
  const b = profileFromObservation(obs);
  assert.equal(a.seed, b.seed);
  assert.equal(a.format, 'polyglot-game-genome/1');
  assert.ok(a.opLog.some(o => o.op === 'genome.physics'));
  assert.equal(a.provenance.method, 'gameplay-video-observation');
  assert.throws(() => profileFromObservation({ ...obs, mechanics: [] }));
});
