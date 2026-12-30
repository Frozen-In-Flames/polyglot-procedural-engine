import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  seedChecklist, checklistProgress, advanceStatus, publicProgress, SEED_COUNTS,
  validateObservation, profileFromObservation, validatePatentMethod,
  patentLegalStatus, mechanicPatentMap, type GameplayObservation, type PatentMethod,
} from '../src/rominverse/genome.js';
import { SYSTEM_CATALOG } from '../src/rominverse/catalog.js';

const obs: GameplayObservation = {
  systemId: 'nes', title: 'synthetic example platformer',
  video: { source: 'full playthrough video', durationSec: 1800, fullPlaythrough: true },
  mechanics: ['run', 'jump', 'stomp'],
  levels: { count: 32, structure: '8 worlds x 4 stages', themes: ['overworld', 'underground', 'castle'] },
  sprites: { player: 'hero 16x16', enemies: ['walker', 'flyer'], tileSize: 16, animationFrames: 3 },
  palette: ['#5c94fc', '#e45c10', '#00a800'],
  physics: { gravity: 0.5, moveSpeed: 2.5, jumpHeight: 64, scrolling: 'horizontal' },
  music: { channels: 5, tempoBpm: 180, style: 'chiptune' },
  rules: { win: 'reach goal', lose: 'fall or enemy contact', lives: 3, scoring: 'points' },
  patentSearch: { status: 'searched', queries: ['side scrolling jump method'],
    sources: ['Google Patents'], searchedAt: '2026-12-30', patents: [] },
  patents: [{
    patentNumber: 'US0000000A', jurisdiction: 'US', assignee: 'Example Assignee',
    filingDate: '1980-01-01', expiryDate: '2000-01-01',
    methodClaims: [{ claim: '1', method: 'variable-height jump from button hold time' }],
    mechanicMapping: [{ mechanic: 'jump', method: 'variable-height jump', evidence: 'video 00:03:12' }],
    searchedAt: '2026-12-30',
  }],
  observer: 'test', observedAt: '2026-12-30',
};

test('genome: public counts cover 37 systems, no titles', () => {
  assert.equal(SYSTEM_CATALOG.length, 37);
  const p = publicProgress();
  assert.ok(p.games >= 100);
  assert.equal(p.pctObserved, 0);
  for (const s of SYSTEM_CATALOG) assert.ok((SEED_COUNTS[s.id] ?? 0) > 0, s.id);
  assert.ok(!JSON.stringify(p).match(/title/i) || p.perSystem.every(r => !('title' in r)));
});

test('genome: private checklist builds from locally supplied titles', () => {
  const c = seedChecklist({ nes: ['synthetic example platformer'] });
  assert.equal(c.length, 1);
  assert.equal(c[0].status, 'unobserved');
});

test('genome: progress and status advance', () => {
  let c = seedChecklist({ nes: ['synthetic example platformer', 'synthetic example racer'] });
  assert.equal(checklistProgress(c).pctObserved, 0);
  c = advanceStatus(c, 'nes', 'synthetic example platformer', 'observed');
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
  assert.equal(a.provenance.method, 'gameplay-video-observation+patent-methods');
  assert.deepEqual(a.provenance.patentNumbers, ['US0000000A']);
  assert.ok(a.opLog.some(o => o.op === 'genome.patentMethod' && o.legalStatus === 'expired'));
  assert.throws(() => profileFromObservation({ ...obs, mechanics: [] }));
});

test('genome: patent-method layer validation, expiry, mechanic mapping', () => {
  const pat = obs.patents![0] as PatentMethod;
  assert.deepEqual(validatePatentMethod(pat, obs.mechanics), []);
  assert.equal(patentLegalStatus(pat, '2026-12-30'), 'expired');
  assert.equal(patentLegalStatus({ ...pat, expiryDate: '2040-01-01' }, '2026-12-30'), 'active');
  assert.equal(mechanicPatentMap([pat]).jump[0].patentNumber, 'US0000000A');
  // negative controls: bad number, unmapped mechanic, expiry before filing
  assert.ok(validatePatentMethod({ ...pat, patentNumber: 'not a patent' }).includes('patentNumber'));
  assert.ok(validatePatentMethod(pat, ['drive']).includes('mechanicMapping.mechanic'));
  assert.ok(validatePatentMethod({ ...pat, expiryDate: '1970-01-01' }).includes('expiryDate'));
  assert.ok(validateObservation({ ...obs, patents: [{ ...pat, assignee: '' }] }).includes('patents'));
  assert.ok(validateObservation({ ...obs,
    patentSearch: { status: 'searched', queries: [], sources: [], patents: [] } })
    .includes('patentSearch'));
  // public progress carries no titles and no patent records
  assert.ok(!JSON.stringify(publicProgress()).match(/patent|US0000000/i));
});
