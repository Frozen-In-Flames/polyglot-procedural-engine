import {navFromBlocked,NavAgent} from '../src/ai/index.js';
import {gaitClip,AnimStateMachine,twoBoneIK} from '../src/anim/index.js';
import {LockstepSession,LoopbackTransport} from '../src/net/index.js';
import {makeProject,playableHtml,storeChecklists,serializeProject} from '../src/publish/index.js';

const canvas=document.getElementById('stage') as HTMLCanvasElement;
const ctx=canvas.getContext('2d')!;
const status=document.getElementById('status')!;
const out=document.getElementById('out')!;
// Wall with a gap at the bottom: agents must route through it.
const wall:[number,number][]=[];
for(let y=0;y<14;y++)wall.push([15,y]);
const grid=navFromBlocked(30,17,1,wall);
const agents=[new NavAgent([2,2],2.6),new NavAgent([2,8],2.1),
  new NavAgent([2,14],3.0)];
for(const a of agents)a.goTo(grid,[27.5,8.5]);
const anim=new AnimStateMachine([gaitClip('walk'),gaitClip('idle',0.02,1.6)],'walk');
// Two lockstep peers, same inputs, checksum-verified.
type S={x:number[]};
const step=(s:S,i:Map<string,number[]>)=>{
  s.x=s.x.map((v,k)=>v+(i.get(k?'b':'a')?.[0]??0));return s;};
const peers=[new LockstepSession<S>(['a','b'],step,{x:[0,0]},0),
  new LockstepSession<S>(['a','b'],step,{x:[0,0]},0)];
const bus=new LoopbackTransport();
bus.connect(p=>peers.forEach(peer=>peer.receive(p)));
let tick=0,last=performance.now();
function frame(now:number){
  const dt=Math.min(0.05,(now-last)/1000);last=now;
  for(const a of agents)a.step(dt);
  const pose=anim.update(dt);
  if(tick<600){bus.send(peers[0].submit('a',[1]));
    bus.send(peers[1].submit('b',[1]));
    peers.forEach(p=>p.advance());tick++;}
  const synced=peers[0].checksumAt(tick)===peers[1].checksumAt(tick);
  ctx.fillStyle='#0b1020';ctx.fillRect(0,0,760,420);
  const sx=760/30,sy=420/17;
  ctx.fillStyle='#3d5afe';
  for(const [x,y] of wall)ctx.fillRect(x*sx,y*sy,sx-2,sy-2);
  ctx.fillStyle='#ffd54f';ctx.beginPath();
  ctx.arc(27.5*sx,8.5*sy,13,0,7);ctx.fill();
  const colors=['#69f0ae','#ff8a80','#82b1ff'];
  agents.forEach((a,i)=>{ctx.strokeStyle=colors[i];ctx.beginPath();
    a.path.forEach(([x,y],j)=>j?ctx.lineTo(x*sx,y*sy):ctx.moveTo(x*sx,y*sy));
    ctx.stroke();ctx.fillStyle=colors[i];ctx.beginPath();
    ctx.arc(a.pos[0]*sx,a.pos[1]*sy,9,0,7);ctx.fill();});
  // Character: hips bob from gait pose, legs swing, arm aims via IK.
  const cx=120,cy=330+(pose.hips.position[1]-0.95)*220;
  ctx.strokeStyle='#e8ecff';ctx.lineWidth=5;ctx.beginPath();
  ctx.arc(cx,cy-58,16,0,7);ctx.stroke();
  ctx.beginPath();ctx.moveTo(cx,cy-42);ctx.lineTo(cx,cy);ctx.stroke();
  for(const leg of [pose.legL,pose.legR]){ctx.beginPath();
    ctx.moveTo(cx,cy);ctx.lineTo(cx+leg.position[2]*90,cy+52);ctx.stroke();}
  const ik=twoBoneIK([cx,cy-36,0],[cx+62,cy-70+Math.sin(now/400)*18,0],
    42,42,[cx,cy+40,0]);
  ctx.beginPath();ctx.moveTo(cx,cy-36);
  ctx.lineTo(ik.elbow[0],ik.elbow[1]);ctx.lineTo(ik.end[0],ik.end[1]);ctx.stroke();
  ctx.lineWidth=1;
  status.textContent=`Agents arrived: ${agents.filter(a=>a.arrived).length}/3 · `+
    `lockstep tick ${tick}, peers ${synced?'in sync (checksums match)':'DESYNC'} · `+
    `animation: ${anim.current} with IK arm`;
  requestAnimationFrame(frame);}
requestAnimationFrame(frame);
const project=()=>makeProject({name:'Polyglot First Game',
  template:'platformer',seed:42,world:{seed:42},
  characters:[{name:'Hero'}],voices:{Hero:'voice_aries'},
  goal:{type:'trigger'}});
document.getElementById('publish')!.addEventListener('click',()=>{
  const p=project(),html=playableHtml(p);
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([html],{type:'text/html'}));
  a.download='polyglot-first-game.html';a.click();
  out.textContent=JSON.stringify(storeChecklists(p),null,2);});
document.getElementById('save')!.addEventListener('click',()=>{
  const p=project();
  localStorage.setItem('ppe-project',serializeProject(p));
  out.textContent=`Project saved and sealed, checksum ${p.checksum}.`;});
