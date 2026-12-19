// Gambit Vanguard, rebuilt inside Polyglot Procedural Engine.
// Developed by Aries Drake Hilton. Tactical chess where a capture
// drops both pieces into a 1v1 first-person arena duel; the winner
// takes the square and picks a perk that stays with the piece.
// Built from engine systems: tactics board and duel (v3.37.0),
// Genre Blocks graph runtime, fixed-timestep loop. This module is
// the game data and match flow; rendering lives in demo/gambit.ts.
import {Board,Duel,chooseAiMove,seededRng,type BoardMove,type Duelist,type PerkDef,type PieceDef,type Unit,type WeaponDef} from '../tactics/index.js';
import {executeGraph,graphFromPreset} from '../blocks/index.js';
export type PieceKind='pawn'|'knight'|'bishop'|'rook'|'queen'|'king';
const diag:[number,number][]=[[-1,-1],[-1,1],[1,-1],[1,1]];
const orth:[number,number][]=[[-1,0],[1,0],[0,-1],[0,1]];
export const CHESS_DEFS:Record<PieceKind,PieceDef>={
 pawn:{kind:'pawn',value:1,maxHp:100,pattern:{stepper:{forward:1,doubleFromRow:6,captureDirs:[[1,-1],[1,1]]}}},
 knight:{kind:'knight',value:3,maxHp:120,pattern:{leaps:[[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]}},
 bishop:{kind:'bishop',value:3.5,maxHp:120,pattern:{slides:diag}},
 rook:{kind:'rook',value:5,maxHp:120,pattern:{slides:orth}},
 queen:{kind:'queen',value:9,maxHp:140,pattern:{slides:[...diag,...orth]}},
 king:{kind:'king',value:100,maxHp:160,pattern:{leaps:[...diag,...orth]}}};
export const PIECE_WEAPONS:Record<PieceKind,WeaponDef>={
 pawn:{name:'Pulse Carbine',damage:24,fireRate:4.5,spread:0.02,projectileSpeed:38,projectileCount:1,color:'#38bdf8',ammoMax:20,reloadTime:1.2},
 knight:{name:'Volt Scattergun',damage:15,fireRate:1.6,spread:0.08,projectileSpeed:32,projectileCount:5,color:'#a855f7',ammoMax:6,reloadTime:1.6},
 bishop:{name:'Chrono Beam Railgun',damage:68,fireRate:1.0,spread:0.005,projectileSpeed:55,projectileCount:1,color:'#eab308',ammoMax:4,reloadTime:1.8},
 rook:{name:'Heavy Fortress Mortar',damage:85,fireRate:0.8,spread:0.03,projectileSpeed:28,projectileCount:1,color:'#f97316',ammoMax:3,reloadTime:2.0},
 queen:{name:'Twin Plasma Repeater',damage:20,fireRate:6.5,spread:0.035,projectileSpeed:42,projectileCount:2,color:'#ec4899',ammoMax:30,reloadTime:1.4},
 king:{name:'Imperial Gilded Hand-Cannon',damage:75,fireRate:1.4,spread:0.015,projectileSpeed:45,projectileCount:1,color:'#facc15',ammoMax:7,reloadTime:1.5}};
export const PERKS:PerkDef[]=[
 {id:'nanite_plating',name:'Nanite Plating',description:'+30 Max HP and restores all health.',hpBonus:30},
 {id:'hyper_chamber',name:'Hyper-Chamber',description:'+25% weapon fire rate.',fireRateMul:1.25},
 {id:'hollow_point',name:'Hollow-Point Rounds',description:'+25% projectile damage.',damageMul:1.25},
 {id:'kinetic_thrusters',name:'Kinetic Thrusters',description:'+20% arena movement speed.',speedMul:1.2},
 {id:'vampiric_core',name:'Vampiric Core',description:'Restore +15 HP when your shot strikes.',vampiric:15},
 {id:'extended_mag',name:'Extended Capacitor',description:'+50% magazine, 30% faster reload.',magMul:1.5,reloadMul:0.7}];
export interface Chapter{level:number;name:string;subtitle:string;themeColor:string;enemyHpMultiplier:number;enemyFireRateMultiplier:number;enemySpeedMultiplier:number;aiAggression:number;description:string}
export const CAMPAIGN:Chapter[]=[
 {level:1,name:'Chapter I: The Ivory Bastion',subtitle:'Apprentice Skirmish',themeColor:'#38bdf8',enemyHpMultiplier:1,enemyFireRateMultiplier:1,enemySpeedMultiplier:1,aiAggression:1,description:'Standard battlefield skirmish against the apprentice order. Master your unit weapons and secure your first perks.'},
 {level:2,name:'Chapter II: Crimson Citadel',subtitle:'Fortified Veterans',themeColor:'#f97316',enemyHpMultiplier:1.3,enemyFireRateMultiplier:1.25,enemySpeedMultiplier:1.15,aiAggression:1.4,description:'Enemy pieces are reinforced with energized plating and heightened trigger response.'},
 {level:3,name:'Chapter III: Void Grandmaster',subtitle:'Final Royal Ascendancy',themeColor:'#a855f7',enemyHpMultiplier:1.65,enemyFireRateMultiplier:1.5,enemySpeedMultiplier:1.3,aiAggression:1.8,description:'Face the supreme Obsidian Grandmaster. Elite marksmanship and an impenetrable King defensive phalanx.'}];
export const DUEL_SECONDS=45;
export type Phase='board'|'duel'|'perk'|'over';
export class GambitMatch{
 board=new Board(8,8,CHESS_DEFS);phase:Phase='board';pending:BoardMove|null=null;
 duel:Duel|null=null;perkChoices:PerkDef[]=[];perkFor:Unit|null=null;winner:0|1|null=null;
 log:string[]=[];private rng:()=>number;
 constructor(readonly chapter:Chapter=CAMPAIGN[0],seed=20261219){this.rng=seededRng(seed);
  const back:PieceKind[]=['rook','knight','bishop','queen','king','bishop','knight','rook'];
  for(let c=0;c<8;c++){this.board.add({id:`w_pawn_${c}`,kind:'pawn',side:0,row:6,col:c});
   this.board.add({id:`w_${back[c]}_${c}`,kind:back[c],side:0,row:7,col:c});
   const bp=this.board.add({id:`b_pawn_${c}`,kind:'pawn',side:1,row:1,col:c});
   const bb=this.board.add({id:`b_${back[c]}_${c}`,kind:back[c],side:1,row:0,col:c});
   for(const u of[bp,bb]){u.maxHp=Math.round(u.maxHp*chapter.enemyHpMultiplier*0.92);u.hp=u.maxHp}}
  this.log.push(`${chapter.name}: ${chapter.subtitle}. White to move.`)}
 legalFor(unit:Unit){return this.board.legalMoves(unit)}
 /** Player (White) or AI declares a move. Captures enter duel phase. */
 declareMove(move:BoardMove){if(this.phase!=='board')throw new Error('not board phase');
  const unit=this.board.byId(move.unitId)!;
  if(!move.captureId){this.board.applyMove(move);this.promote(unit);this.log.push(`${unit.kind} moves.`);return null}
  this.pending=move;this.phase='duel';
  const defender=this.board.byId(move.captureId)!;
  this.duel=new Duel(this.duelist(unit,-8,0),this.duelist(defender,8,Math.PI),DUEL_SECONDS,14,this.rng);
  this.log.push(`Capture declared: ${unit.kind} (${PIECE_WEAPONS[unit.kind as PieceKind].name}) vs ${defender.kind} (${PIECE_WEAPONS[defender.kind as PieceKind].name}). Duel.`);
  return this.duel}
 private duelist(unit:Unit,x:number,angle:number):Duelist{const weapon={...PIECE_WEAPONS[unit.kind as PieceKind]};
  const perks=unit.perks.map(id=>PERKS.find(p=>p.id===id)!).filter(Boolean);
  const hpBonus=perks.reduce((s,p)=>s+(p.hpBonus??0),0);
  if(unit.side===1)weapon.fireRate*=this.chapter.enemyFireRateMultiplier;
  return{id:unit.id,x,y:0,angle,hp:unit.maxHp+hpBonus,maxHp:unit.maxHp+hpBonus,weapon,perks,
   ammo:weapon.ammoMax,cooldown:0,reloadLeft:0,speed:5.2*(unit.side===1?this.chapter.enemySpeedMultiplier:1)}}
 /** Settle the duel. Winner takes or holds the square and picks a perk. */
 resolveDuel(){if(this.phase!=='duel'||!this.duel||!this.pending)throw new Error('no duel to resolve');
  if(!this.duel.winner)throw new Error('duel not finished');
  const attacker=this.board.byId(this.pending.unitId)!;const defender=this.board.byId(this.pending.captureId!)!;
  const attackerWins=this.duel.winner===attacker.id;
  const victor=attackerWins?attacker:defender;
  this.board.applyMove(this.pending,attackerWins);this.promote(victor);
  this.log.push(this.duel.reason==='timer'?`Time expired. Defender ${defender.kind} holds the square.`:
   `${victor.kind} wins the duel and ${attackerWins?'takes':'holds'} the square.`);
  this.pending=null;this.duel=null;
  if(!this.board.units.some(u=>u.alive&&u.kind==='king'&&u.side===0))return this.finish(1);
  if(!this.board.units.some(u=>u.alive&&u.kind==='king'&&u.side===1))return this.finish(0);
  this.perkFor=victor;this.perkChoices=this.drawPerks();this.phase='perk';return victor}
 drawPerks(){const pool=[...PERKS];const out:PerkDef[]=[];
  while(out.length<3&&pool.length)out.push(pool.splice(Math.floor(this.rng()*pool.length),1)[0]);return out}
 pickPerk(id:string){if(this.phase!=='perk'||!this.perkFor)throw new Error('no perk pick pending');
  const perk=this.perkChoices.find(p=>p.id===id);if(!perk)throw new Error('perk not offered');
  this.perkFor.perks.push(id);this.log.push(`${this.perkFor.kind} gains ${perk.name}.`);
  this.perkFor=null;this.perkChoices=[];this.phase='board';return perk}
 private promote(unit:Unit){if(unit.kind==='pawn'&&(unit.row===0||unit.row===7)){unit.kind='queen';this.log.push('Pawn promotes to Queen.')}}
 private finish(winner:0|1){this.winner=winner;this.phase='over';
  this.log.push(winner===0?'The enemy King falls. Victory.':'Your King falls. Defeat.');return null}
 aiDeclare(){const move=chooseAiMove(this.board,1,this.rng,this.chapter.aiAggression);
  if(!move){this.finish(0);return null}return this.declareMove(move)}
}
/** The game as a Genre Blocks graph, executed by the engine runtime. */
export function gambitGraphRuntime(){return executeGraph(graphFromPreset('gambit-vanguard'))}
