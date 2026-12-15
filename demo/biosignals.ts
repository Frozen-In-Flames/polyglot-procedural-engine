import {syntheticBiosignals,parseBiosignalCsv,datasetRecord,type BiosignalRecording,type BiosignalKind} from '../src/biosignals/index.js';
const canvas=document.getElementById('view') as HTMLCanvasElement;const ctx=canvas.getContext('2d')!;const stats=document.getElementById('stats')!;
let rec:BiosignalRecording=syntheticBiosignals();
function draw(){ctx.clearRect(0,0,900,440);const colors=['#38bdf8','#a78bfa','#f59e0b','#22c55e'];
 rec.channels.forEach((ch,ci)=>{ctx.strokeStyle=colors[ci%4];ctx.beginPath();const base=90+ci*110;for(let x=0;x<900;x++){const v=ch.samples[Math.floor(x/900*ch.samples.length)]||0;const y=base-Math.max(-45,Math.min(45,v));x?ctx.lineTo(x,y):ctx.moveTo(x,y)}ctx.stroke();ctx.fillStyle='#e5e7eb';ctx.fillText(`${ch.name} ${ch.kind.toUpperCase()}`,12,base-52)});
 stats.textContent=JSON.stringify(datasetRecord(rec),null,2)}
document.getElementById('file')!.addEventListener('change',async e=>{const f=(e.target as HTMLInputElement).files?.[0];if(!f)return;const kind=(document.getElementById('kind') as HTMLSelectElement).value as BiosignalKind;rec=parseBiosignalCsv(await f.text(),256,kind);draw()});
document.getElementById('export')!.addEventListener('click',()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(datasetRecord(rec),null,2)],{type:'application/json'}));a.download='polyglot-biosignal-dataset-record.json';a.click()});
draw();
