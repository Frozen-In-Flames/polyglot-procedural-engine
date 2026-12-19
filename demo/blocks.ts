import {BLOCKS,PRESETS,graphFromPreset,validateGraph,generateCode,executeGraph,type BlockGraph} from '../src/blocks/index.js';
let graph:BlockGraph=graphFromPreset('synesthesia-horror');let counter=100;
const canvas=document.getElementById('canvas')!;const palette=document.getElementById('palette')!;const presets=document.getElementById('presets')!;
const status=document.getElementById('status')!;const code=document.getElementById('code')!;
for(const[id,p]of Object.entries(PRESETS)){const b=document.createElement('button');b.textContent=`Preset: ${p.name}`;b.onclick=()=>{graph=graphFromPreset(id);render()};presets.append(b)}
for(const block of BLOCKS){const b=document.createElement('button');b.textContent=`+ ${block.name} (${block.genre})`;b.title=block.does;b.onclick=()=>{const uid=`n${counter++}`;const last=graph.nodes[graph.nodes.length-1];graph.nodes.push({uid,blockId:block.id,params:{...block.params},x:60+(graph.nodes.length%4)*170,y:60+Math.floor(graph.nodes.length/4)*130});if(last)graph.wires.push({from:last.uid,to:uid});render()};palette.append(b)}
function render(){canvas.querySelectorAll('.block').forEach(e=>e.remove());const svg=document.getElementById('wires')!;svg.innerHTML='';
 const byUid=new Map(graph.nodes.map(n=>[n.uid,n]));
 for(const w of graph.wires){const a=byUid.get(w.from)!,b=byUid.get(w.to)!;const line=document.createElementNS('http://www.w3.org/2000/svg','line');line.setAttribute('x1',String(a.x+150));line.setAttribute('y1',String(a.y+35));line.setAttribute('x2',String(b.x));line.setAttribute('y2',String(b.y+35));line.setAttribute('stroke','#38bdf8');line.setAttribute('stroke-width','3');svg.append(line)}
 for(const node of graph.nodes){const def=BLOCKS.find(b=>b.id===node.blockId)!;const el=document.createElement('div');el.className='block';el.style.left=node.x+'px';el.style.top=node.y+'px';el.innerHTML=`<strong>${def.name}</strong><small>${def.genre} · ${def.does}</small>`;
  el.addEventListener('pointerdown',e=>{el.setPointerCapture(e.pointerId);const ox=e.clientX-node.x,oy=e.clientY-node.y;const move=(ev:PointerEvent)=>{node.x=Math.max(0,ev.clientX-ox);node.y=Math.max(0,ev.clientY-oy);render()};const up=()=>{removeEventListener('pointermove',move);removeEventListener('pointerup',up)};addEventListener('pointermove',move);addEventListener('pointerup',up)});
  canvas.append(el)}
 const errors=validateGraph(graph);status.textContent=errors.length?`Fix: ${errors.join('; ')}`:`${graph.nodes.length} blocks wired. Ready to play.`;
 code.textContent=errors.length?'':generateCode(graph)}
document.getElementById('play')!.addEventListener('click',()=>{const errors=validateGraph(graph);if(errors.length){status.textContent=`Cannot play yet: ${errors.join('; ')}`}else{const r=executeGraph(graph);status.textContent=`Runtime executed ${r.systems.length} systems in wire order: ${r.systems.map(x=>x.name).join(' -> ')}`}render()});
document.getElementById('export')!.addEventListener('click',()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(graph,null,2)],{type:'application/json'}));a.download='polyglot-genre-blocks.json';a.click()});
render();
