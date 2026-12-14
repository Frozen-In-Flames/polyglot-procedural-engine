import {syntheticRoomFrame,parsePly,parseObjVertices,parseArkitMeshJson,datasetRecord,gamificationHooks,type SensorFrame} from '../src/sensors/index.js';
const canvas=document.getElementById('view') as HTMLCanvasElement;const ctx=canvas.getContext('2d')!;const stats=document.getElementById('stats')!;
let frame:SensorFrame=syntheticRoomFrame();
function draw(){const rec=datasetRecord(frame);const hooks=gamificationHooks(frame);ctx.clearRect(0,0,canvas.width,canvas.height);
 const colors:Record<string,string>={floor:'#22c55e',wall:'#38bdf8',table:'#f59e0b',unknown:'#e5e7eb',ceiling:'#a78bfa',seat:'#fb7185',window:'#67e8f9',door:'#facc15'};
 for(const p of frame.points){ctx.fillStyle=colors[p.classification];ctx.fillRect(450+p.position[0]*95,330+p.position[2]*65,3,3)}
 ctx.fillStyle='#fff';for(const p of hooks.collectibles){ctx.beginPath();ctx.arc(450+p[0]*95,330+p[2]*65,6,0,7);ctx.fill()}
 stats.textContent=JSON.stringify({source:frame.source,points:frame.points.length,record:rec,hooks:{spawns:hooks.spawnPoints.length,obstacles:hooks.obstacles.length,collectibles:hooks.collectibles.length}},null,2)}
document.getElementById('file')!.addEventListener('change',async e=>{const f=(e.target as HTMLInputElement).files?.[0];if(!f)return;const text=await f.text();
 frame=f.name.endsWith('.ply')?{source:'ply-point-cloud',capturedAtMs:Date.now(),points:parsePly(text)}:f.name.endsWith('.obj')?{source:'obj-mesh',capturedAtMs:Date.now(),points:parseObjVertices(text)}:parseArkitMeshJson(text);draw()});
document.getElementById('export')!.addEventListener('click',()=>{const blob=new Blob([JSON.stringify(datasetRecord(frame),null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='polyglot-sensor-dataset-record.json';a.click()});
draw();
