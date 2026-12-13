import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VoiceRegistry, KINDLING_DEFAULT, parseVoiceUpload,
  synthesizeParametric, serializeVoiceModel } from '../src/voice/index.js';

test('Kindling is default for character and world, labeled synthesized',()=>{
  const r=new VoiceRegistry();
  assert.equal(r.resolve('hero','world').id,'voice_aries');
  assert.match(r.resolve().label,/synthesized/);
  assert.equal(KINDLING_DEFAULT.owner,'Aries Drake Hilton');
  assert.throws(()=>r.remove('voice_aries'),/default/);
});
test('upload, assign per character/world, resolution order',()=>{
  const r=new VoiceRegistry();
  const m=r.upload(JSON.stringify({...KINDLING_DEFAULT,id:'npc_voice',
    name:'NPC',owner:'User',renderer:'parametric',host:undefined,
    consent:{subject:'User',rightsBasis:'consent',recordedAt:'2026-12-12'}}));
  r.assignWorld('w1',m.id);
  assert.equal(r.resolve('anyone','w1').id,'npc_voice');
  r.assignCharacter('hero','voice_aries');
  assert.equal(r.resolve('hero','w1').id,'voice_aries');
  const back=VoiceRegistry.importState(JSON.parse(JSON.stringify(r.exportState())));
  assert.equal(back.resolve('anyone','w1').id,'npc_voice');
});
test('validation: consent required, remote refs and bad ids rejected',()=>{
  assert.throws(()=>parseVoiceUpload(JSON.stringify({...KINDLING_DEFAULT,
    id:'x',consent:{}})),/consent/);
  assert.throws(()=>parseVoiceUpload(JSON.stringify({...KINDLING_DEFAULT,
    id:'x',host:{modelRef:'https://example.com/m.onnx'}})),/local reference/);
  assert.throws(()=>parseVoiceUpload('not json'),/JSON/);
  assert.throws(()=>parseVoiceUpload(JSON.stringify({...KINDLING_DEFAULT,
    id:'bad id!'})),/slug/);
});
test('kindling voice-character upload converts',()=>{
  const m=parseVoiceUpload(JSON.stringify({kind:'kindling/voice-character',
    id:'voice_user',name:'User',identity:{vector:[60,10,1800,3,4,60]},
    range_map:{low_midi:40,high_midi:76},
    consent:{subject:'User',rightsBasis:'consent'},
    pronunciation:{languages:['en']}}));
  assert.equal(m.format,'ppe-voice/1'); assert.equal(m.range.highMidi,76);
});
test('parametric synthesis produces bounded audio, serialize round-trips',()=>{
  const r=synthesizeParametric(KINDLING_DEFAULT,'Proof first then publish');
  assert.ok(r.samples.length>10000);
  assert.ok(Math.max(...r.samples.map(Math.abs))<=1.2);
  assert.match(r.label,/parametric/);
  assert.equal(parseVoiceUpload(serializeVoiceModel(KINDLING_DEFAULT)).id,'voice_aries');
});
