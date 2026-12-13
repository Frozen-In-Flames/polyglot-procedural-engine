import { VoiceRegistry, synthesizeParametric, serializeVoiceModel,
  KINDLING_DEFAULT } from '../src/voice/index.js';
const reg = new VoiceRegistry();
try { const saved = localStorage.getItem('ppe-voice-registry');
  if (saved) Object.assign(reg, VoiceRegistry.importState(JSON.parse(saved)));
} catch {}
const $ = (id:string)=>document.getElementById(id)!;
const out = $('out') as HTMLPreElement;
function refresh(msg=''){ const sel=$('voice') as HTMLSelectElement;
  sel.innerHTML=reg.list().map(m=>`<option value="${m.id}">${m.name}</option>`).join('');
  out.textContent = msg + '\n' + reg.list().map(m=>`${m.id}: ${m.label}`).join('\n');
  try{localStorage.setItem('ppe-voice-registry',JSON.stringify(reg.exportState()));}catch{} }
refresh('Default: '+KINDLING_DEFAULT.label);
($('assign') as HTMLButtonElement).onclick=()=>{ const id=($('voice') as HTMLSelectElement).value;
  reg.assignCharacter(($('char') as HTMLInputElement).value,id);
  reg.assignWorld(($('world') as HTMLInputElement).value,id);
  refresh(`Assigned ${id} to character and world.`); };
($('file') as HTMLInputElement).onchange=async e=>{ const f=(e.target as HTMLInputElement).files?.[0];
  if(!f)return; try{ const m=reg.upload(new Uint8Array(await f.arrayBuffer()));
    refresh(`Uploaded locally: ${m.name} (${m.id})`); }
  catch(err){ refresh('Upload rejected: '+(err as Error).message); } };
($('sample') as HTMLButtonElement).onclick=()=>{ const m={...KINDLING_DEFAULT,
  id:'my_voice',name:'My Voice',owner:'Me',renderer:'parametric' as const,
  label:'My synthesized voice, labeled synthesized',
  consent:{subject:'Me',rightsBasis:'consent',recordedAt:new Date().toISOString()},
  host:undefined};
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([serializeVoiceModel(m)],{type:'application/json'}));
  a.download='my_voice.ppevoice.json'; a.click(); };
($('speak') as HTMLButtonElement).onclick=async()=>{
  const model=reg.resolve(($('char') as HTMLInputElement).value,
    ($('world') as HTMLInputElement).value);
  const r=synthesizeParametric(model,($('line') as HTMLTextAreaElement).value);
  const ctx=new AudioContext(); const buf=ctx.createBuffer(1,r.samples.length,r.sampleRate);
  buf.copyToChannel(r.samples,0); const src=ctx.createBufferSource();
  src.buffer=buf; src.connect(ctx.destination); src.start();
  refresh('Speaking: '+r.label); };
