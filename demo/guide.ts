import { GuidedWorkflow, TEMPLATES, evaluateQuality } from '../src/guide/index.js';
let wf=new GuidedWorkflow();
try{const s=localStorage.getItem('ppe-guide');
  if(s)wf=GuidedWorkflow.importState(JSON.parse(s));}catch{}
const $=(id:string)=>document.getElementById(id)!;
function render(){const next=wf.next();const p=wf.progress();
  ($('bar') as HTMLProgressElement).value=p.percent;
  $('prog').textContent=wf.template?`${p.finished} of ${p.total} steps, ${p.percent}%`:'Start by picking a template.';
  $('templates').innerHTML=TEMPLATES.map(t=>
    `<button data-t="${t.id}" ${wf.template===t.id?'disabled':''}>${t.name}</button>`).join('')+
    `<p>${TEMPLATES.map(t=>`<b>${t.name}:</b> ${t.plain}`).join('<br>')}</p>`;
  document.querySelectorAll('[data-t]').forEach(b=>(b as HTMLButtonElement).onclick=()=>{
    wf.pickTemplate((b as HTMLElement).dataset.t as any);render();});
  $('steps').innerHTML=wf.steps().map(s=>{const done=wf.done.has(s.id);
    const isNext=next?.id===s.id;const avail=wf.available().includes(s);
    return `<div class="step ${isNext?'next':''} ${done?'done':''}">
    <b>${done?'Done: ':isNext?'Next: ':''}${s.title}</b>
    <p>${s.plain}<br><i>Why now:</i> ${s.why}<br><i>Do:</i> ${s.action}</p>
    ${avail?`<button data-done="${s.id}">Mark done</button>`:''}
    ${avail&&s.optional?`<button class="ghost" data-skip="${s.id}">Skip</button>`:''}</div>`;}).join('');
  document.querySelectorAll('[data-done]').forEach(b=>(b as HTMLButtonElement).onclick=()=>{
    wf.complete((b as HTMLElement).dataset.done!);render();});
  document.querySelectorAll('[data-skip]').forEach(b=>(b as HTMLButtonElement).onclick=()=>{
    wf.skip((b as HTMLElement).dataset.skip!);render();});
  ($('export') as HTMLButtonElement).disabled=!wf.isFinalized();
  ($('mode') as HTMLButtonElement).textContent='Advanced mode: '+(wf.mode==='advanced'?'on (full control)':'off (guided)');
  try{localStorage.setItem('ppe-guide',JSON.stringify(wf.exportState()));}catch{}}
($('export') as HTMLButtonElement).onclick=()=>{
  const tier=($('tier') as HTMLSelectElement).value as any;
  const q=evaluateQuality(tier,{playthrough:wf.done.has('playthrough')||wf.done.has('story-playthrough'),tests:true});
  const m=wf.exportManifest('my-game',q);
  $('out').textContent=JSON.stringify(m,null,1);
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(m,null,1)],{type:'application/json'}));
  a.download='my-game.ppe.json';a.click();};
($('mode') as HTMLButtonElement).onclick=()=>{wf.toggleMode();render();};
($('reset') as HTMLButtonElement).onclick=()=>{wf=new GuidedWorkflow();render();};
render();
