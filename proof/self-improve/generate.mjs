import { mkdirSync, writeFileSync } from 'node:fs';
import { runTemplateVariants } from '../../dist/ai/self-improve.js';

const results = runTemplateVariants(2026, { generations: 14, size: 32 });
const rows = results.map((r) => {
  const c = r.certificate;
  console.log(r.template, c.initialEnergy.toFixed(3), '->', c.finalEnergy.toFixed(3),
    'holdout', c.holdoutInitialEnergy.toFixed(3), '->', c.holdoutFinalEnergy.toFixed(3),
    'promoted', r.promoted, c.promotions, 'promotions', c.rollbacks, 'rollbacks');
  return {
    template: r.template,
    promoted: r.promoted,
    initialEnergy: c.initialEnergy,
    finalEnergy: c.finalEnergy,
    holdoutInitialEnergy: c.holdoutInitialEnergy,
    holdoutFinalEnergy: c.holdoutFinalEnergy,
    promotions: c.promotions,
    rollbacks: c.rollbacks,
    evaluations: c.evaluations,
    initial: c.initial,
    final: c.final,
    npcs: c.npcs,
    generations: c.generations.map((g) => ({
      generation: g.generation,
      promotedNpcId: g.promotedNpcId,
      energyAfter: g.energyAfter,
      proposals: g.proposals.map((p) => ({
        npcId: p.npcId, rationale: p.rationale, mutation: p.mutation,
        trainEnergy: p.trainEnergy, holdoutEnergy: p.holdoutEnergy,
        reachableSeeds: p.reachableSeeds, totalSeeds: p.totalSeeds,
        verdict: p.verdict,
      })),
    })),
  };
});
mkdirSync(new URL('.', import.meta.url), { recursive: true });
writeFileSync(new URL('./measured.json', import.meta.url), JSON.stringify({
  format: 'ppe-npc-self-improvement-proof/1',
  seed: 2026,
  note: 'NPC proposals sandbox-evaluated on training and held-out seeds; promotion requires improvement on both, reachable-seed count never regresses, frame in budget. Rollback is default.',
  templates: rows,
}, null, 2) + '\n');
