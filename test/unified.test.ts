import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JOURNEY, ALL_VERSIONS, validateJourney, startProgress, completeStop, percent } from '../src/unified/journey.js';
import { readFileSync, existsSync } from 'node:fs';

test('journey valid, every version exactly once, 80 versions', () => {
  assert.deepEqual(validateJourney(), []);
  assert.equal(ALL_VERSIONS.length, 80);
  assert.equal(new Set(ALL_VERSIONS).size, 80);
  assert.ok(ALL_VERSIONS.includes('0.1.0') && ALL_VERSIONS.includes('3.41.0'));
});
test('every stop surface exists on disk', () => {
  for (const s of JOURNEY) assert.ok(existsSync('demo/' + s.href.replace('./', '')), s.href);
});
test('every changelog version is assigned', () => {
  const log = readFileSync('CHANGELOG.md', 'utf8');
  const vers = [...log.matchAll(/^## \[([0-9.]+)\]/gm)].map(m => m[1]);
  for (const v of new Set(vers)) assert.ok(ALL_VERSIONS.includes(v), 'unassigned ' + v);
});
test('playthrough completes in order to 100%', () => {
  let p = startProgress();
  for (const s of JOURNEY) { assert.equal(p.current, s.id); p = completeStop(p, s.id); }
  assert.equal(percent(p), 100);
});
test('no private genome surface in journey', () => {
  for (const s of JOURNEY) assert.ok(!/genome|rom-inverse/.test(s.href), s.href);
});
