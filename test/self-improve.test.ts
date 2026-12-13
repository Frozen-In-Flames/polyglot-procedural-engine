import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyMutation,
  runRecursiveSelfImprovement,
  runTemplateVariants,
  shouldPromote,
  validateMutation,
  SELF_IMPROVE_BOUNDS,
} from '../src/ai/self-improve.js';

test('NPC loop improves the world on training and held-out seeds', () => {
  const cert = runRecursiveSelfImprovement(2026, { generations: 14, size: 32 });
  assert.equal(cert.format, 'ppe-npc-self-improvement/1');
  assert.ok(cert.promotions > 0, 'at least one proven promotion');
  assert.ok(cert.rollbacks > 0, 'unproven proposals rolled back');
  assert.ok(cert.finalEnergy < cert.initialEnergy,
    `${cert.finalEnergy} < ${cert.initialEnergy}`);
  assert.ok(cert.holdoutFinalEnergy < cert.holdoutInitialEnergy,
    'improvement generalizes to seeds NPCs never observed');
  for (const v of cert.final) assert.ok(v >= 0 && v <= 1);
  assert.ok(cert.evaluations <= SELF_IMPROVE_BOUNDS.maxEvaluations);
});

test('every generation is audited with rationale and verdict', () => {
  const cert = runRecursiveSelfImprovement(77, { generations: 6, size: 28 });
  assert.ok(cert.generations.length > 0);
  for (const gen of cert.generations) {
    assert.equal(gen.proposals.length, 5);
    for (const p of gen.proposals) {
      assert.ok(p.rationale.length > 0);
      assert.ok(p.verdict === 'promoted' || p.verdict === 'rolled-back');
      if (p.mutation.kind === 'parameter') {
        assert.ok(Math.abs(p.mutation.delta) <= SELF_IMPROVE_BOUNDS.maxStep);
      }
    }
    const promoted = gen.proposals.filter((p) => p.verdict === 'promoted');
    assert.ok(promoted.length <= 1, 'at most one promotion per generation');
  }
  // Energy never regresses across generations: rollback is default.
  for (let i = 1; i < cert.generations.length; i++) {
    assert.ok(cert.generations[i].energyAfter <= cert.generations[i - 1].energyAfter + 1e-9);
  }
});

test('promotion gate rejects unproven candidates', () => {
  const base = {
    incumbentTrain: 2, incumbentHoldout: 2,
    candidateTrain: 1, candidateHoldout: 1,
    reachableSeeds: 5, incumbentReachableSeeds: 5, frameOk: true,
  };
  assert.equal(shouldPromote(base), true);
  assert.equal(shouldPromote({ ...base, candidateHoldout: 2.5 }), false,
    'holdout regression rolls back');
  assert.equal(shouldPromote({ ...base, reachableSeeds: 4 }), false);
  assert.equal(shouldPromote({ ...base, frameOk: false }), false);
  assert.equal(shouldPromote({ ...base, candidateTrain: 1.999 }), false,
    'inside margin is not proven');
});

test('mutation language is a closed allowlist, no code path', () => {
  assert.throws(
    () => validateMutation({ kind: 'code', delta: 0.1 } as never),
    /allowlist/,
  );
  assert.throws(
    () => validateMutation({ kind: 'parameter', parameter: 'eval', index: 0, delta: 0.1 }),
    /allowlist/,
  );
  const clamped = validateMutation({
    kind: 'parameter', parameter: 'waterLevel', index: 1, delta: 99,
  });
  assert.equal(clamped.kind === 'parameter' && clamped.delta, SELF_IMPROVE_BOUNDS.maxStep);
  const genome = applyMutation([0.5, 0.95, 0.5, 0.5, 0.5, 0.5], clamped);
  assert.ok(genome[1] <= 1);
});

test('NPC step sizes adapt by credit and stay clamped', () => {
  const cert = runRecursiveSelfImprovement(2026, { generations: 14, size: 32 });
  for (const npc of cert.npcs) {
    assert.ok(npc.stepSize >= SELF_IMPROVE_BOUNDS.minNpcStep);
    assert.ok(npc.stepSize <= SELF_IMPROVE_BOUNDS.maxNpcStep);
    assert.equal(npc.proposals, npc.promotions + npc.rollbacks);
  }
  assert.ok(cert.npcs.some((n) => n.promotions > 0));
});

test('deterministic per seed', () => {
  const a = runRecursiveSelfImprovement(9, { generations: 5, size: 28 });
  const b = runRecursiveSelfImprovement(9, { generations: 5, size: 28 });
  assert.deepEqual(a.final, b.final);
  assert.equal(a.finalEnergy, b.finalEnergy);
  assert.equal(a.promotions, b.promotions);
});

test('template variants promote only proven improvements', () => {
  const results = runTemplateVariants(2026, { generations: 12, size: 32 });
  assert.deepEqual(results.map((r) => r.template),
    ['walk-around', 'jumping', 'story', 'sandbox']);
  for (const r of results) {
    if (r.promoted) {
      assert.ok(r.certificate.holdoutFinalEnergy < r.baselineHoldoutEnergy);
    }
    assert.ok(r.certificate.finalEnergy <= r.certificate.initialEnergy + 1e-9,
      `${r.template} never regresses`);
  }
  assert.ok(results.some((r) => r.promoted), 'at least one template variant proven');
});
