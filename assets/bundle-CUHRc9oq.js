function i(a){const t=JSON.stringify(a);let e=2166136261;for(let s=0;s<t.length;s++)e^=t.charCodeAt(s),e=Math.imul(e,16777619);return e>>>0}class h{constructor(t,e,s,n=2,r=128){this.players=t,this.step=e,this.initial=s,this.ringSize=r,this.tick=0,this.inputs=new Map,this.snapshots=[],this.desyncs=[],this.inputDelay=n,this.snapshots.push({tick:0,state:structuredClone(s),checksum:i(s)})}get state(){return this.snapshots[this.snapshots.length-1].state}submit(t,e,s=this.tick){const n=s+this.inputDelay;return this.inputs.has(n)||this.inputs.set(n,new Map),this.inputs.get(n).set(t,[...e]),{player:t,tick:n,input:[...e]}}receive(t){this.inputs.has(t.tick)||this.inputs.set(t.tick,new Map),this.inputs.get(t.tick).set(t.player,[...t.input])}advance(){const t=this.tick+1,e=this.inputs.get(t)??new Map,s=this.players.every(o=>e.has(o)),n=new Map;for(const o of this.players)n.set(o,e.get(o)??this.lastInput(o));const r=this.step(structuredClone(this.state),n,t);return this.tick=t,this.snapshots.push({tick:t,state:r,checksum:i(r)}),this.snapshots.length>this.ringSize&&this.snapshots.shift(),s}lastInput(t){for(let e=this.tick;e>=0;e--){const s=this.inputs.get(e);if(s!=null&&s.has(t))return s.get(t)}return[]}checksumAt(t){var e;return(e=this.snapshots.find(s=>s.tick===t))==null?void 0:e.checksum}verifyRemote(t,e){const s=this.checksumAt(t);if(s===void 0)return{known:!1,match:!1};const n=s===e;return n||this.desyncs.push({tick:t,local:s,remote:e}),{known:!0,match:n}}rollback(t){if(!this.snapshots.find(r=>r.tick===t))return-1;const s=this.tick;this.snapshots=this.snapshots.filter(r=>r.tick<=t),this.tick=t;let n=0;for(;this.tick<s;)this.advance(),n++;return n}}class p{constructor(){this.peers=new Set}connect(t){return this.peers.add(t),()=>this.peers.delete(t)}send(t){for(const e of this.peers)e(structuredClone(t))}}function u(a,t=new Date){const e={format:"ppe-project/1",...a,createdAt:t.toISOString()};return{...e,checksum:i({...e,checksum:0})}}function l(a){return a.format==="ppe-project/1"&&a.checksum===i({...a,checksum:0})}function d(a){return JSON.stringify(a)}class f{constructor(t,e="ppe-save-"){this.store=t,this.prefix=e}save(t,e){const s={format:"ppe-save/1",savedAt:new Date().toISOString(),state:e},n={...s,checksum:i(s)};this.store.setItem(this.prefix+t,JSON.stringify(n))}load(t){const e=this.store.getItem(this.prefix+t);if(!e)return null;const s=JSON.parse(e),{checksum:n,...r}=s;if(n!==i(r))throw new Error(`save slot ${t} is corrupt`);return r.state}delete(t){this.store.removeItem(this.prefix+t)}}const c=a=>a.replace(/[&<>"']/g,t=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[t]);function y(a){if(!l(a))throw new Error("cannot publish a corrupt project");const t=JSON.stringify(a).replace(/</g,"\\u003c");return`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${c(a.name)}</title>
<style>body{margin:0;background:#0b1020;color:#e8ecff;font-family:system-ui}
#hud{padding:12px}canvas{display:block;margin:auto;background:#16204a;
max-width:96vw;touch-action:none}button{font-size:16px;padding:8px 14px}</style>
</head><body><div id="hud"><h1>${c(a.name)}</h1>
<p>Template: ${c(a.template)} · Seed: ${a.seed} · Built with Polyglot Procedural Engine. Arrow keys / WASD or drag to move. Reach the goal.</p>
<button id="save">Save</button> <button id="resume">Resume</button>
<span id="status" role="status"></span></div>
<canvas id="game" width="720" height="480" aria-label="game canvas"></canvas>
<script>const PROJECT=${t};
let s=PROJECT.seed>>>0;const rnd=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296};
const walls=Array.from({length:26},()=>({x:rnd()*680+10,y:rnd()*420+10,w:24+rnd()*70,h:14}));
let player={x:40,y:420},goal={x:650,y:50},won=false;
const c=document.getElementById('game'),x=c.getContext('2d'),st=document.getElementById('status');
const keys={};addEventListener('keydown',e=>keys[e.key.toLowerCase()]=1);
addEventListener('keyup',e=>keys[e.key.toLowerCase()]=0);
let drag=null;c.addEventListener('pointerdown',e=>drag=[e.offsetX,e.offsetY]);
c.addEventListener('pointerup',()=>drag=null);
c.addEventListener('pointermove',e=>{if(drag){player.x+=e.offsetX-drag[0];player.y+=e.offsetY-drag[1];drag=[e.offsetX,e.offsetY]}});
function frame(){const v=3;
 if(keys.arrowleft||keys.a)player.x-=v;if(keys.arrowright||keys.d)player.x+=v;
 if(keys.arrowup||keys.w)player.y-=v;if(keys.arrowdown||keys.s)player.y+=v;
 player.x=Math.max(8,Math.min(712,player.x));player.y=Math.max(8,Math.min(472,player.y));
 if(!won&&Math.hypot(player.x-goal.x,player.y-goal.y)<24){won=true;st.textContent='Goal reached. You finished '+PROJECT.name+'.'}
 x.fillStyle='#16204a';x.fillRect(0,0,720,480);x.fillStyle='#3d5afe';
 for(const w of walls)x.fillRect(w.x,w.y,w.w,w.h);
 x.fillStyle='#ffd54f';x.beginPath();x.arc(goal.x,goal.y,14,0,7);x.fill();
 x.fillStyle='#69f0ae';x.beginPath();x.arc(player.x,player.y,11,0,7);x.fill();
 requestAnimationFrame(frame)}frame();
document.getElementById('save').onclick=()=>{localStorage.setItem('ppe:'+PROJECT.name,JSON.stringify({player,won}));st.textContent='Saved.'};
document.getElementById('resume').onclick=()=>{const r=localStorage.getItem('ppe:'+PROJECT.name);
 if(r){const d=JSON.parse(r);player=d.player;won=d.won;st.textContent='Resumed.'}else st.textContent='No save found.'};
<\/script></body></html>`}function m(a){return{web:{ready:!0,artifact:"single-file HTML",needs:[]},itch:{ready:!0,artifact:"single-file HTML (zip optional)",needs:["store page copy","screenshots","price or free"]},steam:{ready:!1,artifact:"HTML wrapped in a desktop shell",needs:["Steamworks account","app fee","desktop wrapper build","store assets","build review"]},quest:{ready:!1,artifact:"WebXR build",needs:["real headset test","store review","comfort rating"]},project:a.name}}export{h as L,f as S,p as a,d as b,i as c,u as m,y as p,m as s,l as v};
