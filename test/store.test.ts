import { test } from 'node:test';
import assert from 'node:assert';
import { STORE_TARGETS, validateSpec, versionCodeFor, storeManifest, readiness, androidManifestXml } from '../src/publish/store.js';
const spec = { name: 'Polyglot Procedural', version: '3.17.0', versionCode: 3017000, bundleId: 'com.frozeninflames.ppe' };
test('targets cover steam itch quest play web', () => {
  assert.deepEqual(STORE_TARGETS.map((t) => t.id), ['steam', 'itch', 'quest', 'play', 'web']);
});
test('spec validation negative controls', () => {
  assert.equal(validateSpec(spec).length, 0);
  assert.ok(validateSpec({ ...spec, version: '3.17' }).length > 0);
  assert.ok(validateSpec({ ...spec, bundleId: 'PPE' }).length > 0);
  assert.ok(validateSpec({ ...spec, versionCode: 0 }).length > 0);
});
test('version code monotonic', () => {
  assert.ok(versionCodeFor('3.17.0') > versionCodeFor('3.16.9'));
  assert.throws(() => versionCodeFor('x.y.z'));
});
test('manifest and readiness name missing requirements', () => {
  const m = storeManifest('quest', spec);
  assert.equal(m.artifact, 'signed APK');
  const r = readiness('quest', ['signed APK']);
  assert.equal(r.ready, false);
  assert.ok(r.missing.includes('developer account'));
  assert.equal(readiness('web', ['static hosting', 'relative asset paths']).ready, true);
  assert.throws(() => storeManifest('nope', spec));
});
test('android manifest carries identity', () => {
  const xml = androidManifestXml(spec);
  assert.ok(xml.includes('com.frozeninflames.ppe') && xml.includes('3.17.0'));
});
