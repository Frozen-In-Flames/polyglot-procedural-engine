import {GambitMatch,CAMPAIGN,PIECE_WEAPONS,gambitGraphRuntime,type PieceKind} from '../src/gambit/index.js';
import {makeLoop,stepLoop} from '../src/game/loop.js';
import type {BoardMove,Unit} from '../src/tactics/index.js';
import {THEME_BASS,THEME_CHORDS,THEME_LEAD,THEME_DRUMS,THEME_BPM,THEME_BEATS} from '../src/gambit/theme.js';
const canvas=document.getElementById('game') as HTMLCanvasElement;const ctx=canvas.getContext('2d')!;
const status=document.getElementById('status')!;const logEl=document.getElementById('log')!;
const perksEl=document.getElementById('perks')!;const chaptersEl=document.getElementById('chapters')!;
// One side white, one side black, as in chess: the true white glyph set
// (U+2654-U+2659) for White and the black set (U+265A-U+265F) for Black.
// U+FE0E forces text presentation so mobile browsers cannot substitute
// color-emoji chess glyphs that ignore fillStyle and mix the sides.
const GLYPH:Record<number,Record<string,string>>={
 0:{king:'♔︎',queen:'♕︎',rook:'♖︎',bishop:'♗︎',knight:'♘︎',pawn:'♙︎'},
 1:{king:'♚︎',queen:'♛︎',rook:'♜︎',bishop:'♝︎',knight:'♞︎',pawn:'♟︎'}};
function pieceStyle(side:number){return side===0
 ?{fill:'#ffffff',stroke:'#0f172a'}
 :{fill:'#05070d',stroke:'#e2e8f0'}}
let match=new GambitMatch(CAMPAIGN[0]);let selected:Unit|null=null;let legal:BoardMove[]=[];
let keys=new Set<string>();let firing=false;let aiTimer=0;let strafeDir=1;let aimErr=0;
let touchMove={x:0,y:0}; // WALK joystick: x strafe right, y walk forward
let touchAim={x:0,y:0}; // AIM joystick: x turn right, y pitch view up
let aimPitch=0; // smoothed view pitch, -1 down to 1 up
const runtime=gambitGraphRuntime();
function setStatus(t:string){status.textContent=t;logEl.textContent=match.log.slice(-6).join('\n')}
function focusDuel(){if(matchMedia('(pointer:coarse)').matches||innerWidth<=760)
 canvas.scrollIntoView({block:'start',behavior:'smooth'})}
for(const ch of CAMPAIGN){const b=document.createElement('button');b.textContent=ch.level===1?`${ch.name} (skirmish)`:ch.name;
 b.onclick=()=>{match=new GambitMatch(ch);selected=null;legal=[];perksEl.innerHTML='';
  setStatus(`${ch.name}. ${ch.description} Your move, White.`)};chaptersEl.append(b)}
document.getElementById('restart')!.addEventListener('click',()=>{match=new GambitMatch(match.chapter);selected=null;legal=[];perksEl.innerHTML='';setStatus('Match restarted. Your move, White.')});
setStatus(`Genre Blocks runtime executed: ${runtime.systems.map(s=>s.name).join(' -> ')}. Your move, White. Click a piece.`);
// Board projection: tilted 3D board, square polygons kept for picking.
type Pt=[number,number];let polys:{row:number;col:number;pts:Pt[]}[]=[];
function project(row:number,col:number):Pt{const t=row/8;const y=90+t*470;const w=330+t*300;const x=490-w/2+(col/8)*w;return[x,y]}
function squarePoly(row:number,col:number):Pt[]{return[project(row,col),project(row,col+1),project(row+1,col+1),project(row+1,col)]}
function inPoly(x:number,y:number,pts:Pt[]){let inside=false;for(let i=0,j=pts.length-1;i<pts.length;j=i++){
 const[xi,yi]=pts[i],[xj,yj]=pts[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)inside=!inside}return inside}
function drawBoard(){ctx.fillStyle='#0b1020';ctx.fillRect(0,0,980,612);
 const grad=ctx.createLinearGradient(0,0,0,612);grad.addColorStop(0,'#111a38');grad.addColorStop(1,'#070b18');
 ctx.fillStyle=grad;ctx.fillRect(0,0,980,612);polys=[];
 for(let r=0;r<8;r++)for(let c=0;c<8;c++){const pts=squarePoly(r,c);polys.push({row:r,col:c,pts});
  ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath();
  const isLegal=legal.some(m=>m.row===r&&m.col===c);const isCap=legal.some(m=>m.row===r&&m.col===c&&m.captureId);
  ctx.fillStyle=isCap?'#b45309':isLegal?'#166534':(r+c)%2?'#24335f':'#c7d2fe';ctx.fill();
  ctx.strokeStyle='rgba(15,23,42,.6)';ctx.stroke()}
 const units=[...match.board.units].filter(u=>u.alive).sort((a,b)=>a.row-b.row);
 for(const u of units){const[x0,y0]=project(u.row,u.col);const[x1,y1]=project(u.row+1,u.col+1);
  const cx=(x0+x1)/2,cy=(y0+y1)/2;const scale=0.55+u.row/8*0.75;
  ctx.beginPath();ctx.ellipse(cx,cy+16*scale,20*scale,7*scale,0,0,Math.PI*2);
  ctx.fillStyle=u.side===0?'rgba(56,189,248,.55)':'rgba(168,85,247,.55)';ctx.fill();
  if(selected&&selected.id===u.id){ctx.strokeStyle='#facc15';ctx.lineWidth=3;ctx.stroke()}
  ctx.font=`${Math.round(46*scale)}px serif`;ctx.textAlign='center';ctx.textBaseline='middle';
  const ps=pieceStyle(u.side);ctx.fillStyle=ps.fill;ctx.strokeStyle=ps.stroke;ctx.lineWidth=1.5;
  ctx.strokeText(GLYPH[u.side][u.kind],cx,cy-8*scale);ctx.fillText(GLYPH[u.side][u.kind],cx,cy-8*scale);
  if(u.perks.length){ctx.font='12px system-ui';ctx.fillStyle='#facc15';ctx.fillText('★'.repeat(u.perks.length),cx,cy+26*scale)}}
 ctx.font='16px system-ui';ctx.fillStyle='#e5e7eb';ctx.textAlign='left';
 ctx.fillText(`${match.chapter.name}  |  ${match.board.turn===0?'White':'Black'} to move`,18,28)}
function playerDuelist(){const d=match.duel!;const atk=match.board.byId(match.pending!.unitId)!;
 return atk.side===0?{me:d.a,foe:d.b}:{me:d.b,foe:d.a}}
const pillars:[number,number][]=[[-6,-6],[6,-6],[-6,6],[6,6],[0,-9],[0,9],[-9,0],[9,0]];
function rayDist(x:number,y:number,ang:number){const dx=Math.cos(ang),dy=Math.sin(ang);let best=40;
 if(dx>0.001)best=Math.min(best,(14-x)/dx);if(dx<-0.001)best=Math.min(best,(-14-x)/dx);
 if(dy>0.001)best=Math.min(best,(14-y)/dy);if(dy<-0.001)best=Math.min(best,(-14-y)/dy);
 for(const[px,py]of pillars){const ox=x-px,oy=y-py;const b=ox*dx+oy*dy;const c=ox*ox+oy*oy-1.44;const disc=b*b-c;
  if(disc>0){const t=-b-Math.sqrt(disc);if(t>0.1)best=Math.min(best,t)}}return best}
function drawDuel(){const{me,foe}=playerDuelist();const d=match.duel!;
 canvas.dataset.playerX=me.x.toFixed(3);canvas.dataset.playerY=me.y.toFixed(3);canvas.dataset.playerAngle=me.angle.toFixed(3);canvas.dataset.playerPitch=aimPitch.toFixed(3);
 const horizon=306+aimPitch*70; // AIM stick up pitches view up: world shifts down
 const sky=ctx.createLinearGradient(0,0,0,Math.max(horizon,1));sky.addColorStop(0,'#1e1b4b');sky.addColorStop(1,'#312e81');
 ctx.fillStyle=sky;ctx.fillRect(0,0,980,horizon);ctx.fillStyle='#111827';ctx.fillRect(0,horizon,980,612-horizon);
 const cols=196;for(let i=0;i<cols;i++){const ang=me.angle+(i/cols-0.5)*1.15;const dist=rayDist(me.x,me.y,ang);
  const h=Math.min(560,2600/Math.max(dist,0.4)*Math.cos((i/cols-0.5)*1.15));const shade=Math.max(0.15,1-dist/30);
  ctx.fillStyle=`rgb(${Math.round(76*shade+30)},${Math.round(60*shade+20)},${Math.round(160*shade+40)})`;
  ctx.fillRect(i*5,horizon-h/2,5,h)}
 // Enemy billboard
 const dx=foe.x-me.x,dy=foe.y-me.y;const dist=Math.hypot(dx,dy);
 let rel=Math.atan2(dy,dx)-me.angle;while(rel>Math.PI)rel-=2*Math.PI;while(rel<-Math.PI)rel+=2*Math.PI;
 if(Math.abs(rel)<0.62&&dist<rayDist(me.x,me.y,me.angle+rel)+0.6){const sx=490+rel/1.15*980;
  const h=Math.min(520,2300/Math.max(dist,0.6));const foeUnit=match.board.byId(foe.id)!;
  ctx.fillStyle='rgba(168,85,247,.9)';ctx.beginPath();ctx.ellipse(sx,horizon+h*0.28,h*0.16,h*0.07,0,0,Math.PI*2);ctx.fill();
  ctx.font=`${Math.round(h*0.62)}px serif`;ctx.textAlign='center';
  const fps=pieceStyle(foeUnit.side);ctx.fillStyle=fps.fill;
  ctx.strokeStyle=fps.stroke;ctx.lineWidth=2;ctx.strokeText(GLYPH[foeUnit.side][foeUnit.kind],sx,horizon);ctx.fillText(GLYPH[foeUnit.side][foeUnit.kind],sx,horizon);
  ctx.fillStyle='#450a0a';ctx.fillRect(sx-h*0.22,horizon-h*0.48,h*0.44,10);
  ctx.fillStyle='#ef4444';ctx.fillRect(sx-h*0.22,horizon-h*0.48,h*0.44*Math.max(0,foe.hp/foe.maxHp),10)}
 for(const p of d.projectiles){const pdx=p.x-me.x,pdy=p.y-me.y;const pd=Math.hypot(pdx,pdy);
  let pr=Math.atan2(pdy,pdx)-me.angle;while(pr>Math.PI)pr-=2*Math.PI;while(pr<-Math.PI)pr+=2*Math.PI;
  if(Math.abs(pr)<0.6&&pd>0.4){ctx.fillStyle=p.color;ctx.beginPath();
   ctx.arc(490+pr/1.15*980,horizon,Math.max(2,26/pd),0,Math.PI*2);ctx.fill()}}
 // Weapon view model + crosshair + HUD
 const meUnit=match.board.byId(me.id)!;const weapon=PIECE_WEAPONS[meUnit.kind as PieceKind];
 ctx.fillStyle='#1f2937';ctx.beginPath();ctx.moveTo(430,612);ctx.lineTo(478,470);ctx.lineTo(522,470);ctx.lineTo(580,612);ctx.closePath();ctx.fill();
 ctx.fillStyle=weapon.color;ctx.fillRect(484,452,12,44);
 ctx.strokeStyle='#f8fafc';ctx.lineWidth=2;ctx.beginPath();
 ctx.moveTo(472,306);ctx.lineTo(508,306);ctx.moveTo(490,288);ctx.lineTo(490,324);ctx.stroke();
 ctx.font='20px system-ui';ctx.textAlign='left';ctx.fillStyle='#e5e7eb';
 ctx.fillText(`${meUnit.kind}  ${weapon.name}`,18,34);
 ctx.fillText(`HP ${Math.ceil(Math.max(0,me.hp))}/${me.maxHp}   Ammo ${me.ammo}${me.reloadLeft>0?'  RELOADING':''}`,18,62);
 ctx.textAlign='right';ctx.fillStyle=d.timeLeft<10?'#f87171':'#facc15';
 ctx.fillText(`Duel ${Math.max(0,d.timeLeft).toFixed(1)}s`,962,34);
 ctx.fillStyle='#e5e7eb';ctx.fillText(`Enemy HP ${Math.ceil(Math.max(0,foe.hp))}`,962,62)}
function showPerks(){perksEl.innerHTML='';const label=document.createElement('span');
 label.textContent=`${match.perkFor!.kind} wins. Pick a perk (stays with the piece): `;perksEl.append(label);
 for(const perk of match.perkChoices){const b=document.createElement('button');b.className='perk';
  b.textContent=`${perk.name}: ${perk.description}`;
  b.onclick=()=>{match.pickPerk(perk.id);perksEl.innerHTML='';afterTurn()};perksEl.append(b)}}
function afterTurn(){if(match.phase==='over'){setStatus(match.winner===0?'Victory. The enemy King falls.':'Defeat. Your King falls.');return}
 if(match.board.turn===1){setStatus('Grandmaster is thinking...');aiTimer=0.7}
 else setStatus('Your move, White. Click a piece.')}
function duelStep(dt:number){const{me,foe}=playerDuelist();const d=match.duel!;
 if(keys.has('q'))me.angle-=2.4*dt;if(keys.has('e'))me.angle+=2.4*dt;
 me.angle+=touchAim.x*2.6*dt; // AIM stick: analog turn rate
 aimPitch+=(touchAim.y-aimPitch)*Math.min(1,dt*10);
 let fwd=(keys.has('w')||keys.has('arrowup')?1:0)-(keys.has('s')||keys.has('arrowdown')?1:0)+touchMove.y;
 let str=(keys.has('d')?1:0)-(keys.has('a')?1:0)+touchMove.x;
 const mag=Math.hypot(fwd,str);if(mag>1){fwd/=mag;str/=mag}
 const mx=Math.cos(me.angle)*fwd-Math.sin(me.angle)*str,my=Math.sin(me.angle)*fwd+Math.cos(me.angle)*str;
 const foeAng=Math.atan2(me.y-foe.y,me.x-foe.x)+aimErr;
 if(Math.random()<dt*0.7){strafeDir*=-1;aimErr=(Math.random()-0.5)*0.22/match.chapter.aiAggression}
 const foeDist=Math.hypot(me.x-foe.x,me.y-foe.y);
 const approach=foeDist>9?1:foeDist<4?-0.6:0;
 const fx=Math.cos(foeAng)*approach-Math.sin(foeAng)*strafeDir*0.8;
 const fy=Math.sin(foeAng)*approach+Math.cos(foeAng)*strafeDir*0.8;
 const meInput={moveX:mx,moveY:my,angle:me.angle,fire:firing,reload:keys.has('r')};
 const foeInput={moveX:fx,moveY:fy,angle:foeAng,fire:foeDist<22&&Math.abs(aimErr)<0.16};
 if(match.duel!.a===me)d.step(dt,meInput,foeInput);else d.step(dt,foeInput,meInput);
 if(d.winner){const victor=match.resolveDuel();firing=false;
  if(match.phase==='perk'){setStatus(match.log[match.log.length-1]);
   if(victor&&victor.side===0)showPerks();
   else{const pick=match.perkChoices[Math.floor(Math.random()*match.perkChoices.length)];
    match.pickPerk(pick.id);afterTurn()}}
  else afterTurn()}}
canvas.addEventListener('pointerdown',e=>{const rect=canvas.getBoundingClientRect();
 const x=(e.clientX-rect.left)/rect.width*980,y=(e.clientY-rect.top)/rect.height*612;
 if(match.phase==='duel'){aimPointer=e.pointerId;lastX=e.clientX;dragging=true;
  if(e.pointerType==='mouse')firing=true; // touch drag aims; FIRE button shoots
  return}
 if(match.phase!=='board'||match.board.turn!==0)return;
 const sq=polys.find(p=>inPoly(x,y,p.pts));if(!sq)return;
 const move=legal.find(m=>m.row===sq.row&&m.col===sq.col);
 if(selected&&move){const duel=match.declareMove(move);selected=null;legal=[];
  if(duel){setStatus(match.log[match.log.length-1]+' Fight: WASD move, Q/E or drag turn, click fire. Touch: WALK stick moves, AIM stick turns, hold FIRE.');focusDuel()}
  else afterTurn();return}
 const unit=match.board.at(sq.row,sq.col);
 if(unit&&unit.side===0){selected=unit;legal=match.legalFor(unit);
  setStatus(`${unit.kind} selected. ${PIECE_WEAPONS[unit.kind as PieceKind].name}. ${legal.length} legal squares.`)}
 else{selected=null;legal=[]}});
let dragging=false,lastX=0,aimPointer=-1;
canvas.addEventListener('pointermove',e=>{if(match.phase!=='duel'||!dragging||e.pointerId!==aimPointer)return;
 const{me}=playerDuelist();me.angle+=(e.clientX-lastX)*0.005;lastX=e.clientX});
function endAim(e:PointerEvent){if(e.pointerId===aimPointer){dragging=false;aimPointer=-1;
 if(e.pointerType==='mouse')firing=false}}
addEventListener('pointerup',endAim);addEventListener('pointercancel',endAim);
addEventListener('keydown',e=>{keys.add(e.key.toLowerCase());if(e.key===' ')firing=true});
addEventListener('keyup',e=>{keys.delete(e.key.toLowerCase());if(e.key===' ')firing=false});
const fireBtn=document.getElementById('fire')!;
fireBtn.addEventListener('pointerdown',e=>{e.preventDefault();firing=true});
for(const ev of ['pointerup','pointercancel','pointerleave'])fireBtn.addEventListener(ev,()=>firing=false);
const reloadBtn=document.getElementById('reload')!;
reloadBtn.addEventListener('pointerdown',e=>{e.preventDefault();keys.add('r')});
for(const ev of ['pointerup','pointercancel','pointerleave'])reloadBtn.addEventListener(ev,()=>keys.delete('r'));
// Virtual joysticks, WALK and AIM side by side as circled in play
// feedback 2026-12-20: WALK push up walks forward, down backs up,
// sideways strafes. AIM push left/right turns at an analog rate,
// up/down pitches the view. Analog magnitude, dead zone, knob follows
// the thumb, springs back to center on release. Each stick tracks its
// own pointerId, so walk, aim, and FIRE work at the same time.
function makeStick(elId:string,knobId:string,onChange:(x:number,y:number)=>void){
 const el=document.getElementById(elId)!,knob=document.getElementById(knobId)!;
 let pointer=-1;
 function set(dx:number,dy:number){const r=el.getBoundingClientRect().width/2-8;
  const len=Math.hypot(dx,dy),clamped=Math.min(len,r),ang=Math.atan2(dy,dx);
  const cx=len?Math.cos(ang)*clamped:0,cy=len?Math.sin(ang)*clamped:0;
  knob.style.transform=`translate(calc(-50% + ${cx}px),calc(-50% + ${cy}px))`;
  let vx=cx/r,vy=-cy/r;if(Math.hypot(vx,vy)<0.12){vx=0;vy=0}
  onChange(vx,vy);el.dataset.x=vx.toFixed(3);el.dataset.y=vy.toFixed(3)}
 function to(e:PointerEvent){const rect=el.getBoundingClientRect();
  set(e.clientX-(rect.left+rect.width/2),e.clientY-(rect.top+rect.height/2))}
 el.addEventListener('pointerdown',e=>{e.preventDefault();pointer=e.pointerId;
  el.setPointerCapture(e.pointerId);to(e)});
 el.addEventListener('pointermove',e=>{if(e.pointerId===pointer)to(e)});
 function end(e:PointerEvent){if(e.pointerId===pointer){pointer=-1;set(0,0)}}
 el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end)}
makeStick('stick','stick-knob',(x,y)=>{touchMove={x,y}});
makeStick('aim-stick','aim-knob',(x,y)=>{touchAim={x,y}});
// VariTheory theme performed live with WebAudio: D natural minor, 100 BPM.
let audio:AudioContext|null=null,musicTimer=0;
document.getElementById('music')!.addEventListener('click',()=>{
 if(audio){audio.close();audio=null;clearInterval(musicTimer);return}
 audio=new AudioContext();const spb=60/THEME_BPM;let startAt=audio.currentTime+0.1;let loop=0;
 const note=(midi:number,at:number,dur:number,vel:number,type:OscillatorType)=>{
  const o=audio!.createOscillator(),g=audio!.createGain();o.type=type;
  o.frequency.value=440*Math.pow(2,(midi-69)/12);
  g.gain.setValueAtTime(vel*0.16,at);g.gain.exponentialRampToValueAtTime(0.001,at+dur);
  o.connect(g).connect(audio!.destination);o.start(at);o.stop(at+dur+0.05)};
 const drum=(n:number,at:number,vel:number)=>{if(n===36){const o=audio!.createOscillator(),g=audio!.createGain();
   o.frequency.setValueAtTime(120,at);o.frequency.exponentialRampToValueAtTime(40,at+0.18);
   g.gain.setValueAtTime(vel*0.5,at);g.gain.exponentialRampToValueAtTime(0.001,at+0.2);
   o.connect(g).connect(audio!.destination);o.start(at);o.stop(at+0.22)}
  else{const len=audio!.sampleRate*0.06;const buf=audio!.createBuffer(1,len,audio!.sampleRate);
   const data=buf.getChannelData(0);for(let i=0;i<len;i++)data[i]=(Math.random()*2-1)*(1-i/len);
   const src=audio!.createBufferSource();src.buffer=buf;const g=audio!.createGain();
   g.gain.value=vel*(n===38?0.32:0.12);const f=audio!.createBiquadFilter();
   f.type=n===38?'bandpass':'highpass';f.frequency.value=n===38?1800:7000;
   src.connect(f).connect(g).connect(audio!.destination);src.start(at)}};
 const schedule=()=>{const base=startAt+loop*THEME_BEATS*spb;
  for(const[b,n,dur,v]of THEME_BASS)note(n,base+b*spb,dur*spb,v,'triangle');
  for(const[b,n,dur,v]of THEME_CHORDS)note(n,base+b*spb,dur*spb,v,'sine');
  for(const[b,n,dur,v]of THEME_LEAD)note(n,base+b*spb,dur*spb,v,'square');
  for(const[b,n,v]of THEME_DRUMS)drum(n,base+b*spb,v);loop++};
 schedule();musicTimer=setInterval(()=>{if(audio&&audio.currentTime>startAt+(loop-0.5)*THEME_BEATS*spb)schedule()},2000) as unknown as number});
// Proof hook: ?demo=duel jumps straight into a capture duel.
if(new URLSearchParams(location.search).get('demo')==='duel'){
 match.declareMove({unitId:'w_pawn_4',row:4,col:4,captureId:null});
 match.declareMove({unitId:'b_pawn_3',row:3,col:3,captureId:null});
 match.declareMove({unitId:'w_pawn_4',row:3,col:3,captureId:'b_pawn_3'});
 setStatus(match.log[match.log.length-1]+' Fight: WASD move, Q/E or drag turn, click fire. Touch: WALK stick moves, AIM stick turns, hold FIRE.');focusDuel()}
const loop=makeLoop();let last=performance.now();
function frame(now:number){const dt=Math.min(0.1,(now-last)/1000);last=now;
 stepLoop(loop,dt,tickDt=>{if(match.phase==='duel')duelStep(tickDt);
  else{aimPitch+=(0-aimPitch)*Math.min(1,tickDt*10); // pitch recenters between duels
  if(match.phase==='board'&&match.board.turn===1){aiTimer-=tickDt;
   if(aiTimer<=0){const duel=match.aiDeclare();
    if(match.phase==='duel'){setStatus(match.log[match.log.length-1]+' Defend your square.');focusDuel()}
    else afterTurn();void duel}}}});
 if(match.phase==='duel')drawDuel();else drawBoard();
 requestAnimationFrame(frame)}
requestAnimationFrame(frame);
