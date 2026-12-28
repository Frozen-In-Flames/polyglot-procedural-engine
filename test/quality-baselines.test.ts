// test/quality-baselines.test.ts - hardware baseline proofs.
// RK3588 ARM64 floor, Ryzen mini-PC class headroom, deterministic
// governor. Same numbers as the DMT / Dragon Garden demos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  QUALITY_TIERS, detectQualityTier, fitResolution, ScaleGovernor, evaluateBudget,
} from '../src/render/quality-baselines.js';

test('RK3588 is the floor: unknown and ARM hardware get the baseline', () => {
  assert.equal(detectQualityTier({}).tier.id, 'rk3588');
  assert.equal(detectQualityTier({ gpuRenderer: 'Mali-G610' }).tier.id, 'rk3588');
  assert.equal(detectQualityTier({ platform: 'Linux aarch64', cores: 8 }).tier.id, 'rk3588');
  assert.equal(detectQualityTier({ platform: 'Android', cores: 8 }).tier.id, 'rk3588');
});

test('Ryzen mini-PC class only when proven; override wins', () => {
  assert.equal(detectQualityTier({ gpuRenderer: 'AMD Radeon 860M' }).tier.id, 'ryzen-mini');
  assert.equal(detectQualityTier({ platform: 'Win32', cores: 16 }).tier.id, 'ryzen-mini');
  assert.equal(
    detectQualityTier({ override: 'rk3588', gpuRenderer: 'AMD Radeon 860M' }).tier.id, 'rk3588');
  assert.equal(detectQualityTier({ override: 'ryzen-mini' }).tier.id, 'ryzen-mini');
});

test('resolution caps: RK3588 never exceeds 720p internal, Ryzen reaches 1080p+', () => {
  const rk = QUALITY_TIERS['rk3588'], ry = QUALITY_TIERS['ryzen-mini'];
  const a = fitResolution(1920, 1080, rk, 1, 2);
  assert.ok(a.width <= 1280 && a.height <= 720, JSON.stringify(a));
  const b = fitResolution(1920, 1080, ry, 1, 1);
  assert.deepEqual([b.width, b.height], [1920, 1080]);
  assert.ok(fitResolution(1920, 1080, ry, 1.25, 1).width > 1920, 'supersample headroom');
  const d = fitResolution(800, 450, rk, 0.5, 1);
  assert.deepEqual([d.width, d.height], [400, 225]);
});

test('governor steps down under sustained overload, up under headroom, ignores one spike', () => {
  const rk = QUALITY_TIERS['rk3588'];
  const g = new ScaleGovernor(rk);
  g.update(500);
  assert.equal(g.scale, rk.scale.start);
  for (let i = 0; i < 400; i++) g.update(33);
  assert.equal(g.scale, rk.scale.min);
  const g2 = new ScaleGovernor(QUALITY_TIERS['ryzen-mini']);
  g2.scale = 0.6;
  for (let i = 0; i < 600; i++) g2.update(8);
  assert.equal(g2.scale, QUALITY_TIERS['ryzen-mini'].scale.max);
  assert.throws(() => g.update(-1), RangeError);
});

test('budget evaluation flags draw/triangle/particle/fps violations', () => {
  const rk = QUALITY_TIERS['rk3588'];
  assert.ok(evaluateBudget(rk, { drawCalls: 90, triangles: 1000, particles: 40, fps: 60 }).ok);
  const bad = evaluateBudget(rk, { drawCalls: 301, triangles: 400_000, particles: 2001, fps: 30 });
  assert.equal(bad.ok, false);
  assert.equal(bad.violations.length, 4);
});

test('tier numbers match the shared estate baseline contract', () => {
  const rk = QUALITY_TIERS['rk3588'], ry = QUALITY_TIERS['ryzen-mini'];
  assert.deepEqual(
    [rk.targetFps, rk.maxInternalWidth, rk.maxInternalHeight, rk.maxDrawCalls, rk.maxTriangles, rk.shadowMapSize],
    [60, 1280, 720, 300, 350_000, 512]);
  assert.deepEqual(
    [ry.targetFps, ry.maxInternalWidth, ry.maxInternalHeight, ry.maxDrawCalls, ry.maxTriangles, ry.shadowMapSize],
    [60, 1920, 1080, 1000, 2_000_000, 2048]);
});
