// Tactics: generic turn-based board play where a capture can be
// contested in a real-time arena duel. Data-driven move patterns,
// deterministic seeded AI, projectile duel simulation with a timer
// where the defender holds on expiry, and stacking perk modifiers.
// This is an engine system: any board game can define its pieces,
// weapons, and perks as data and run on it. Zero assets.
export interface MovePattern{leaps?:[number,number][];slides?:[number,number][];stepper?:{forward:number;doubleFromRow:number;captureDirs:[number,number][]}}
export interface PieceDef{kind:string;value:number;maxHp:number;pattern:MovePattern}
export interface Unit{id:string;kind:string;side:0|1;row:number;col:number;alive:boolean;hp:number;maxHp:number;perks:string[];kills:number}
export interface BoardMove{unitId:string;row:number;col:number;captureId:string|null}
export class Board{
 units:Unit[]=[];turn:0|1=0;winner:0|1|null=null;
 constructor(readonly rows=8,readonly cols=8,readonly defs:Record<string,PieceDef>){}
 add(u:Omit<Unit,'alive'|'hp'|'maxHp'|'perks'|'kills'>&Partial<Unit>){const d=this.defs[u.kind];const unit:Unit={alive:true,hp:d.maxHp,maxHp:d.maxHp,perks:[],kills:0,...u};this.units.push(unit);return unit}
 at(row:number,col:number){return this.units.find(u=>u.alive&&u.row===row&&u.col===col)}
 byId(id:string){return this.units.find(u=>u.id===id)}
 legalMoves(unit:Unit):BoardMove[]{if(!unit.alive||this.winner!==null)return[];const p=this.defs[unit.kind].pattern;const out:BoardMove[]=[];
  const push=(r:number,c:number)=>{if(r<0||c<0||r>=this.rows||c>=this.cols)return false;const occ=this.at(r,c);
   if(!occ){out.push({unitId:unit.id,row:r,col:c,captureId:null});return true}
   if(occ.side!==unit.side)out.push({unitId:unit.id,row:r,col:c,captureId:occ.id});return false};
  for(const[dr,dc]of p.leaps??[])push(unit.row+dr,unit.col+dc);
  for(const[dr,dc]of p.slides??[]){let r=unit.row+dr,c=unit.col+dc;while(push(r,c)){r+=dr;c+=dc}}
  if(p.stepper){const f=p.stepper.forward*(unit.side===0?-1:1);const r1=unit.row+f;
   if(r1>=0&&r1<this.rows&&!this.at(r1,unit.col)){out.push({unitId:unit.id,row:r1,col:unit.col,captureId:null});
    const home=unit.side===0?this.rows-2:1;const r2=unit.row+2*f;
    if(unit.row===home&&r2>=0&&r2<this.rows&&!this.at(r2,unit.col))out.push({unitId:unit.id,row:r2,col:unit.col,captureId:null})}
   for(const[dr,dc]of p.stepper.captureDirs){const r=unit.row+dr*(unit.side===0?-1:1),c=unit.col+dc;const occ=this.at(r,c);
    if(occ&&occ.side!==unit.side)out.push({unitId:unit.id,row:r,col:c,captureId:occ.id})}}
  return out}
 allMoves(side:0|1){return this.units.filter(u=>u.alive&&u.side===side).flatMap(u=>this.legalMoves(u))}
 /** Apply a non-capture move, or resolve a capture contest outcome.
  * attackerWins=true: defender falls, attacker takes the square.
  * false: attacker falls, defender holds the square. */
 applyMove(move:BoardMove,attackerWins=true){const unit=this.byId(move.unitId);if(!unit||!unit.alive)throw new Error('dead unit cannot move');
  if(unit.side!==this.turn)throw new Error('not this side turn');
  const legal=this.legalMoves(unit).some(m=>m.row===move.row&&m.col===move.col);
  if(!legal)throw new Error('illegal move');
  const defender=move.captureId?this.byId(move.captureId):undefined;
  if(defender&&attackerWins){defender.alive=false;unit.row=move.row;unit.col=move.col;unit.kills++}
  else if(defender&&!attackerWins){unit.alive=false;defender.kills++}
  else{unit.row=move.row;unit.col=move.col}
  this.turn=this.turn===0?1:0;return{unit,defender:defender??null}}
}
export interface WeaponDef{name:string;damage:number;fireRate:number;spread:number;projectileSpeed:number;projectileCount:number;color:string;ammoMax:number;reloadTime:number}
export interface PerkDef{id:string;name:string;description:string;hpBonus?:number;damageMul?:number;fireRateMul?:number;speedMul?:number;vampiric?:number;magMul?:number;reloadMul?:number}
export function perkTotals(perks:PerkDef[]){const t={hpBonus:0,damageMul:1,fireRateMul:1,speedMul:1,vampiric:0,magMul:1,reloadMul:1};
 for(const p of perks){t.hpBonus+=p.hpBonus??0;t.damageMul*=p.damageMul??1;t.fireRateMul*=p.fireRateMul??1;t.speedMul*=p.speedMul??1;t.vampiric+=p.vampiric??0;t.magMul*=p.magMul??1;t.reloadMul*=p.reloadMul??1}return t}
export interface Duelist{id:string;x:number;y:number;angle:number;hp:number;maxHp:number;weapon:WeaponDef;perks:PerkDef[];ammo:number;cooldown:number;reloadLeft:number;speed:number}
export interface Projectile{x:number;y:number;vx:number;vy:number;owner:string;damage:number;life:number;color:string}
export interface DuelInput{moveX:number;moveY:number;angle:number;fire:boolean;reload?:boolean}
export class Duel{
 projectiles:Projectile[]=[];timeLeft:number;winner:string|null=null;reason:'elimination'|'timer'|null=null;hits:Record<string,number>={};
 constructor(readonly a:Duelist,readonly b:Duelist,seconds=45,readonly arena=14,private rng:()=>number=Math.random){this.timeLeft=seconds}
 private fire(d:Duelist){const t=perkTotals(d.perks);const mag=Math.round(d.weapon.ammoMax*t.magMul);
  if(d.cooldown>0||d.reloadLeft>0)return;if(d.ammo<=0){d.reloadLeft=d.weapon.reloadTime*t.reloadMul;return}
  d.ammo--;d.cooldown=1/(d.weapon.fireRate*t.fireRateMul);
  for(let i=0;i<d.weapon.projectileCount;i++){const ang=d.angle+(this.rng()*2-1)*d.weapon.spread*8;
   this.projectiles.push({x:d.x+Math.cos(d.angle)*0.5,y:d.y+Math.sin(d.angle)*0.5,vx:Math.cos(ang)*d.weapon.projectileSpeed,vy:Math.sin(ang)*d.weapon.projectileSpeed,owner:d.id,damage:d.weapon.damage*t.damageMul,life:2.5,color:d.weapon.color})}
  if(d.ammo<=0)d.reloadLeft=d.weapon.reloadTime*t.reloadMul;void mag}
 step(dt:number,ia:DuelInput,ib:DuelInput){if(this.winner)return this.winner;
  this.timeLeft-=dt;
  for(const[d,input]of[[this.a,ia],[this.b,ib]]as const){const t=perkTotals(d.perks);
   d.angle=input.angle;d.cooldown=Math.max(0,d.cooldown-dt);
   if(input.reload&&d.reloadLeft<=0&&d.ammo<d.weapon.ammoMax)d.reloadLeft=d.weapon.reloadTime*t.reloadMul;
   if(d.reloadLeft>0){d.reloadLeft-=dt;if(d.reloadLeft<=0)d.ammo=Math.round(d.weapon.ammoMax*t.magMul)}
   const len=Math.hypot(input.moveX,input.moveY)||1;const sp=d.speed*t.speedMul;
   d.x=Math.max(-this.arena,Math.min(this.arena,d.x+input.moveX/len*sp*dt*(input.moveX||input.moveY?1:0)));
   d.y=Math.max(-this.arena,Math.min(this.arena,d.y+input.moveY/len*sp*dt*(input.moveX||input.moveY?1:0)));
   if(input.fire)this.fire(d)}
  for(const p of this.projectiles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;
   const target=p.owner===this.a.id?this.b:this.a;const shooter=p.owner===this.a.id?this.a:this.b;
   if(p.life>0&&Math.hypot(p.x-target.x,p.y-target.y)<0.55){target.hp-=p.damage;p.life=0;this.hits[shooter.id]=(this.hits[shooter.id]??0)+1;
    const vamp=perkTotals(shooter.perks).vampiric;if(vamp)shooter.hp=Math.min(shooter.maxHp,shooter.hp+vamp)}}
  this.projectiles=this.projectiles.filter(p=>p.life>0&&Math.abs(p.x)<=this.arena+2&&Math.abs(p.y)<=this.arena+2);
  if(this.b.hp<=0){this.winner=this.a.id;this.reason='elimination'}
  else if(this.a.hp<=0){this.winner=this.b.id;this.reason='elimination'}
  else if(this.timeLeft<=0){this.winner=this.b.id;this.reason='timer'} // defender (b) holds on expiry
  return this.winner}
}
/** Seeded RNG so AI and tests are deterministic. */
export function seededRng(seed:number){let s=seed>>>0||1;return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296}}
/** Heuristic board AI: captures by piece value, advancement otherwise. */
export function chooseAiMove(board:Board,side:0|1,rng:()=>number,aggression=1):BoardMove|null{
 const moves=board.allMoves(side);if(!moves.length)return null;let best=-Infinity;const scored=moves.map(m=>{let score=rng()*0.8;
  if(m.captureId){const t=board.byId(m.captureId)!;score+=board.defs[t.kind].value*10*aggression}
  else score+=(side===1?m.row:board.rows-1-m.row)*0.5;best=Math.max(best,score);return{m,score}});
 const top=scored.filter(s=>s.score>=best-1.5);return top[Math.floor(rng()*top.length)].m}
