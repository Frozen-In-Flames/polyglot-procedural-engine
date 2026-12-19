import {test} from 'node:test';import assert from 'node:assert/strict';
import {Board,Duel,chooseAiMove,perkTotals,seededRng,type PieceDef,type Duelist} from '../src/tactics/index.js';
const defs:Record<string,PieceDef>={pawn:{kind:'pawn',value:1,maxHp:100,pattern:{stepper:{forward:1,doubleFromRow:6,captureDirs:[[1,-1],[1,1]]}}},
 knight:{kind:'knight',value:3,maxHp:120,pattern:{leaps:[[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]}},
 rook:{kind:'rook',value:5,maxHp:120,pattern:{slides:[[-1,0],[1,0],[0,-1],[0,1]]}}};
test('board movement: pawn double step, knight leaps, rook slides blocked',()=>{
 const b=new Board(8,8,defs);const p=b.add({id:'p',kind:'pawn',side:0,row:6,col:4});
 assert.equal(b.legalMoves(p).length,2);
 const k=b.add({id:'k',kind:'knight',side:0,row:7,col:1});assert.equal(b.legalMoves(k).length,3);
 const r=b.add({id:'r',kind:'rook',side:0,row:7,col:0});b.add({id:'e',kind:'pawn',side:1,row:5,col:0});
 const rm=b.legalMoves(r);assert.ok(rm.some(m=>m.row===5&&m.captureId==='e'));assert.ok(!rm.some(m=>m.row===4))});
test('capture contest: attacker win takes square, loss falls, turns alternate',()=>{
 const b=new Board(8,8,defs);const r=b.add({id:'r',kind:'rook',side:0,row:7,col:0});
 b.add({id:'e',kind:'pawn',side:1,row:5,col:0});
 b.applyMove({unitId:'r',row:5,col:0,captureId:'e'},true);
 assert.equal(b.byId('e')!.alive,false);assert.equal(r.row,5);assert.equal(b.turn,1);
 const b2=new Board(8,8,defs);b2.add({id:'r',kind:'rook',side:0,row:7,col:0});
 const e2=b2.add({id:'e',kind:'pawn',side:1,row:5,col:0});
 b2.applyMove({unitId:'r',row:5,col:0,captureId:'e'},false);
 assert.equal(b2.byId('r')!.alive,false);assert.equal(e2.alive,true);assert.equal(e2.row,5)});
test('illegal move and wrong turn throw',()=>{const b=new Board(8,8,defs);
 b.add({id:'r',kind:'rook',side:0,row:7,col:0});b.add({id:'e',kind:'pawn',side:1,row:1,col:0});
 assert.throws(()=>b.applyMove({unitId:'r',row:6,col:1,captureId:null}));
 assert.throws(()=>b.applyMove({unitId:'e',row:2,col:0,captureId:null}))});
const weapon={name:'Test',damage:50,fireRate:5,spread:0,projectileSpeed:40,projectileCount:1,color:'#fff',ammoMax:10,reloadTime:1};
const duelist=(id:string,x:number,angle:number):Duelist=>({id,x,y:0,angle,hp:100,maxHp:100,weapon,perks:[],ammo:10,cooldown:0,reloadLeft:0,speed:5});
test('duel: projectiles eliminate, defender holds on timer expiry',()=>{
 const d=new Duel(duelist('a',-5,0),duelist('b',5,Math.PI),45,14,seededRng(1));
 let w:string|null=null;for(let i=0;i<600&&!w;i++)w=d.step(1/60,{moveX:0,moveY:0,angle:0,fire:true},{moveX:0,moveY:0,angle:Math.PI,fire:false});
 assert.equal(w,'a');assert.equal(d.reason,'elimination');
 const d2=new Duel(duelist('a',-5,0),duelist('b',5,Math.PI),0.05,14,seededRng(1));
 assert.equal(d2.step(0.1,{moveX:0,moveY:0,angle:0,fire:false},{moveX:0,moveY:0,angle:Math.PI,fire:false}),'b');
 assert.equal(d2.reason,'timer')});
test('perks stack multiplicatively and vampiric heals on hit',()=>{
 const t=perkTotals([{id:'x',name:'X',description:'',damageMul:1.25,fireRateMul:1.25},{id:'y',name:'Y',description:'',damageMul:1.25,vampiric:15}]);
 assert.ok(Math.abs(t.damageMul-1.5625)<1e-9);assert.equal(t.vampiric,15);
 const a=duelist('a',-5,0);a.hp=50;a.perks=[{id:'v',name:'V',description:'',vampiric:15}];
 const d=new Duel(a,duelist('b',5,Math.PI),45,14,seededRng(2));
 for(let i=0;i<120&&a.hp===50;i++)d.step(1/60,{moveX:0,moveY:0,angle:0,fire:true},{moveX:0,moveY:0,angle:Math.PI,fire:false});
 assert.equal(a.hp,65)});
test('AI prefers the highest value capture, deterministic with seed',()=>{
 const b=new Board(8,8,defs);b.turn=1;b.add({id:'r',kind:'rook',side:1,row:0,col:0});
 b.add({id:'p',kind:'pawn',side:0,row:3,col:0});b.add({id:'k',kind:'knight',side:0,row:0,col:5});
 const m1=chooseAiMove(b,1,seededRng(7));const m2=chooseAiMove(b,1,seededRng(7));
 assert.deepEqual(m1,m2);assert.equal(m1!.captureId,'k')});
