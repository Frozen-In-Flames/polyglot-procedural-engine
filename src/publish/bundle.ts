// Publishing: versioned project save/load, save slots, and a
// single-file playable HTML bundle. The guided path ended at a
// manifest; a finished game needs an artifact a player can open,
// a save that resumes, and store checklists named honestly.
import {checksumState} from '../net/session.js';
export interface ProjectBundle{format:'ppe-project/1';name:string;
  template:string;seed:number;world:unknown;characters:unknown[];
  voices:Record<string,string>;goal:unknown;quality?:unknown;
  guideState?:unknown;createdAt:string;checksum:number;}
export function makeProject(p:Omit<ProjectBundle,'format'|'createdAt'|'checksum'>,
  now=new Date()):ProjectBundle{
  const base={format:'ppe-project/1' as const,...p,
    createdAt:now.toISOString()};
  return {...base,checksum:checksumState({...base,checksum:0})};}
export function verifyProject(p:ProjectBundle):boolean{
  return p.format==='ppe-project/1'&&
    p.checksum===checksumState({...p,checksum:0});}
export function serializeProject(p:ProjectBundle){return JSON.stringify(p);}
export function parseProject(json:string):ProjectBundle{
  const p=JSON.parse(json) as ProjectBundle;
  if(!verifyProject(p))throw new Error('project checksum mismatch: file is corrupt or tampered');
  return p;}
/** Save slots over any key/value store (localStorage in browser). */
export class SaveSlots{
  constructor(private store:{getItem(k:string):string|null;
    setItem(k:string,v:string):void;removeItem(k:string):void},
    private prefix='ppe-save-'){}
  save(slot:string,state:unknown){
    const payload={format:'ppe-save/1',savedAt:new Date().toISOString(),state};
    const sealed={...payload,checksum:checksumState(payload)};
    this.store.setItem(this.prefix+slot,JSON.stringify(sealed));}
  load<T>(slot:string):T|null{
    const raw=this.store.getItem(this.prefix+slot);if(!raw)return null;
    const sealed=JSON.parse(raw);
    const {checksum,...payload}=sealed;
    if(checksum!==checksumState(payload))
      throw new Error(`save slot ${slot} is corrupt`);
    return payload.state as T;}
  delete(slot:string){this.store.removeItem(this.prefix+slot);}}
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
/** One self-contained HTML file: opens anywhere, embeds the project,
 * regenerates the world from seed in-page, keyboard/touch playable
 * goal loop, save/resume via localStorage. No network, no assets. */
export function playableHtml(p:ProjectBundle):string{
  if(!verifyProject(p))throw new Error('cannot publish a corrupt project');
  const data=JSON.stringify(p).replace(/</g,'\\u003c');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(p.name)}</title>
<style>body{margin:0;background:#0b1020;color:#e8ecff;font-family:system-ui}
#hud{padding:12px}canvas{display:block;margin:auto;background:#16204a;
max-width:96vw;touch-action:none}button{font-size:16px;padding:8px 14px}</style>
</head><body><div id="hud"><h1>${esc(p.name)}</h1>
<p>Template: ${esc(p.template)} · Seed: ${p.seed} · Built with Polyglot Procedural Engine. Arrow keys / WASD or drag to move. Reach the goal.</p>
<button id="save">Save</button> <button id="resume">Resume</button>
<span id="status" role="status"></span></div>
<canvas id="game" width="720" height="480" aria-label="game canvas"></canvas>
<script>const PROJECT=${data};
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
</script></body></html>`;}
/** Store readiness, named honestly: what each channel still needs. */
export function storeChecklists(p:ProjectBundle){
  return {
    web:{ready:true,artifact:'single-file HTML',needs:[]},
    itch:{ready:true,artifact:'single-file HTML (zip optional)',
      needs:['store page copy','screenshots','price or free']},
    steam:{ready:false,artifact:'HTML wrapped in a desktop shell',
      needs:['Steamworks account','app fee','desktop wrapper build',
        'store assets','build review']},
    quest:{ready:false,artifact:'WebXR build',
      needs:['real headset test','store review','comfort rating']},
    project:p.name};}
