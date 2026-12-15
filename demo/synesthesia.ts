import {proceduralMaze,ColorField,MonsterHearing,pitchToHue,type SoundEvent} from '../src/synesthesia/index.js';
const canvas=document.getElementById('view') as HTMLCanvasElement;const ctx=canvas.getContext('2d')!;const status=document.getElementById('status')!;
let grid=proceduralMaze(7);let player={x:1.5,y:1.5,angle:0};let monster={x:18.5,y:12.5};let field=new ColorField();let hearing=new MonsterHearing();let sneak=false,state='playing',quiet=0,last=performance.now(),stepTimer=0;
const keys=new Set<string>();
function emit(kind:string,levelDb:number,frequencyHz:number,pos=player){const e:SoundEvent={position:{x:pos.x,y:pos.y},levelDb,frequencyHz,kind};field.paint(e.position,pitchToHue(frequencyHz),Math.min(1,levelDb/90),levelDb>80?6:3);hearing.hear(e,monster,grid)}
function solid(x:number,y:number){return (grid[Math.floor(y)]?.[Math.floor(x)]||'#')==='#'}
function move(dx:number,dy:number){if(!solid(player.x+dx,player.y))player.x+=dx;if(!solid(player.x,player.y+dy))player.y+=dy}
function frame(now:number){const dt=Math.min(0.05,(now-last)/1000);last=now;
 if(state==='playing'){let moved=false;const speed=sneak?1.1:2.4;
  if(keys.has('a'))player.angle-=2.2*dt;if(keys.has('d'))player.angle+=2.2*dt;
  if(keys.has('w')){move(Math.cos(player.angle)*speed*dt,Math.sin(player.angle)*speed*dt);moved=true}
  if(keys.has('s')){move(-Math.cos(player.angle)*speed*dt,-Math.sin(player.angle)*speed*dt);moved=true}
  stepTimer-=dt;if(moved&&stepTimer<=0){emit('footstep',sneak?42:68,sneak?90:140);stepTimer=sneak?0.55:0.35}
  hearing.decay(dt);field.decay(dt);
  if(hearing.target){const dx=hearing.target.x-monster.x,dy=hearing.target.y-monster.y,d=Math.hypot(dx,dy);if(d>0.2){const sp=0.7+hearing.alertness*1.5;const nx=monster.x+dx/d*sp*dt,ny=monster.y+dy/d*sp*dt;if(!solid(nx,monster.y))monster.x=nx;if(!solid(monster.x,ny))monster.y=ny}}
  if(Math.hypot(monster.x-player.x,monster.y-player.y)<0.55){state='caught';emit('catch',95,60)}
  const cell=grid[Math.floor(player.y)]?.[Math.floor(player.x)];if(cell==='E'&&!moved){quiet+=dt;if(quiet>=3)state='escaped'}else quiet=0;
 }
 // Raycast: darkness unless sound painted the wall cell.
 ctx.fillStyle='#000';ctx.fillRect(0,0,960,600);
 for(let col=0;col<240;col++){const ray=player.angle-0.55+1.1*col/239;let d=0,hit=false;while(d<18){d+=0.03;const x=player.x+Math.cos(ray)*d,y=player.y+Math.sin(ray)*d;if(solid(x,y)){hit=true;const paint=field.sample(x,y);const h=560/Math.max(0.4,d*Math.cos(ray-player.angle));const light=paint?paint.energy/(1+d*0.25):0.015;ctx.fillStyle=paint?`hsl(${paint.hue} 90% ${8+light*45}%)`:'#050505';ctx.fillRect(col*4,300-h/2,4,h);break}}if(!hit){}}
 const md=Math.hypot(monster.x-player.x,monster.y-player.y);const ma=Math.atan2(monster.y-player.y,monster.x-player.x)-player.angle;
 if(Math.abs(ma)<0.6&&md<10){const paint=field.sample(monster.x,monster.y);const size=420/Math.max(0.6,md);ctx.fillStyle=paint?`hsla(0 90% 45% / ${0.25+paint.energy*0.75})`:'rgba(60,0,0,0.35)';ctx.beginPath();ctx.ellipse(480+Math.tan(ma)*700,300,size*0.28,size*0.5,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#fff';ctx.fillRect(480+Math.tan(ma)*700-size*0.12,300-size*0.22,5,5);ctx.fillRect(480+Math.tan(ma)*700+size*0.1,300-size*0.22,5,5)}
 status.textContent=state==='caught'?'Caught. It heard you. Restart.':state==='escaped'?'Escaped in silence. You beat the room.':`Monster alertness ${Math.round(hearing.alertness*100)}% · distance ${md.toFixed(1)} m · ${sneak?'sneaking':'walking'}${quiet?` · quiet exit ${quiet.toFixed(1)}/3.0s`:''}`;
 requestAnimationFrame(frame)}
addEventListener('keydown',e=>keys.add(e.key.toLowerCase()));addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
document.querySelectorAll('[data-k]').forEach(b=>{const k=(b as HTMLElement).dataset.k!;b.addEventListener('pointerdown',()=>keys.add(k));b.addEventListener('pointerup',()=>keys.delete(k));b.addEventListener('pointerleave',()=>keys.delete(k))});
document.getElementById('sneak')!.addEventListener('click',e=>{sneak=!sneak;(e.target as HTMLElement).textContent=`Sneak: ${sneak?'on':'off'}`});
document.getElementById('clap')!.addEventListener('click',()=>emit('clap',92,900));
document.getElementById('throw')!.addEventListener('click',()=>emit('glass',96,2400,{x:player.x+Math.cos(player.angle)*4,y:player.y+Math.sin(player.angle)*4}));
document.getElementById('restart')!.addEventListener('click',()=>{grid=proceduralMaze(Math.floor(Math.random()*9999));player={x:1.5,y:1.5,angle:0};monster={x:18.5,y:12.5};field=new ColorField();hearing=new MonsterHearing();state='playing';quiet=0});
emit('room-tone',70,60);requestAnimationFrame(frame);
