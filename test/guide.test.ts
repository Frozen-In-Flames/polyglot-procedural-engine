import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GuidedWorkflow, TEMPLATES, evaluateQuality } from '../src/guide/index.js';

test('template first, then relevance-sorted next step',()=>{
  const w=new GuidedWorkflow(); assert.equal(w.next()!.id,'template');
  w.pickTemplate('first-person'); assert.equal(w.next()!.id,'world');
  w.complete('world'); assert.equal(w.next()!.id,'character');
});
test('order enforced, optional skippable, non-optional not',()=>{
  const w=new GuidedWorkflow(); w.pickTemplate('first-person');
  assert.throws(()=>w.complete('voice'),/finish first/);
  assert.throws(()=>w.skip('world'),/not optional/);
  w.complete('world'); w.skip('inverse'); w.complete('character');
  assert.equal(w.next()!.id,'goal'); // relevance 88 over voice 85? voice req character
});
test('template paths differ: story gets dialogue, no goal',()=>{
  const w=new GuidedWorkflow(); w.pickTemplate('story-world');
  const ids=w.steps().map(s=>s.id);
  assert.ok(ids.includes('dialogue')); assert.ok(!ids.includes('goal'));
  assert.ok(!ids.includes('inverse'));
});
test('full path to finalized export, progress 100',()=>{
  for(const t of TEMPLATES){const w=new GuidedWorkflow(); w.pickTemplate(t.id);
    let guard=0; while(w.next()&&guard++<30){const n=w.next()!;
      if(n.optional)w.skip(n.id); else w.complete(n.id);}
    assert.ok(w.isFinalized(),t.id); assert.equal(w.progress().percent,100);
    const m=w.exportManifest('demo'); assert.equal(m.template,t.id);
    assert.match(m.voiceDefault,/Kindling/);}
});
test('export before finalize rejected, state round-trips',()=>{
  const w=new GuidedWorkflow(); w.pickTemplate('sandbox');
  assert.throws(()=>w.exportManifest(),/not finalized/);
  w.complete('world');
  const back=GuidedWorkflow.importState(JSON.parse(JSON.stringify(w.exportState())));
  assert.equal(back.next()!.id,'character');
});

test('guided/advanced toggle preserves state both ways',()=>{
  const w=new GuidedWorkflow(); w.pickTemplate('sandbox'); w.complete('world');
  assert.equal(w.mode,'guided');
  assert.throws(()=>w.complete('finalize'),/finish first/);
  w.toggleMode(); assert.equal(w.mode,'advanced');
  w.complete('finalize'); // full control, free order
  assert.ok(w.done.has('world')&&w.done.has('finalize'));
  w.toggleMode(); assert.equal(w.mode,'guided');
  assert.equal(w.next()!.id,'character'); // resumes path, state kept
  const back=GuidedWorkflow.importState(JSON.parse(JSON.stringify(w.exportState())));
  assert.equal(back.mode,'guided'); assert.ok(back.done.has('finalize'));
});

test('quality tiers are measured gates, claims honest',()=>{
  const indie=evaluateQuality('indie',{playthrough:true,tests:true});
  assert.ok(indie.ready); assert.equal(indie.score,100);
  const aaa=evaluateQuality('aaa',{playthrough:true,tests:true});
  assert.ok(!aaa.ready); assert.match(aaa.claim,/not yet proven/);
  assert.ok(aaa.missing.includes('certification'));
  const full=evaluateQuality('aaa',Object.fromEntries(
    ['playthrough','tests','perf','accessibility','save','localization',
     'telemetry','certification','content-volume'].map(k=>[k,true])));
  assert.ok(full.ready);
});
