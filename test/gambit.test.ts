import {test} from 'node:test';import assert from 'node:assert/strict';
import {GambitMatch,CAMPAIGN,PIECE_WEAPONS,PERKS,gambitGraphRuntime} from '../src/gambit/index.js';
test('match sets up 32 pieces, chapter scaling applies',()=>{
 const m=new GambitMatch(CAMPAIGN[0]);assert.equal(m.board.units.filter(u=>u.alive).length,32);
 const hard=new GambitMatch(CAMPAIGN[2]);
 assert.ok(hard.board.byId('b_king_4')!.maxHp>m.board.byId('b_king_4')!.maxHp)});
test('all six piece weapons match the design',()=>{
 assert.equal(PIECE_WEAPONS.pawn.name,'Pulse Carbine');
 assert.equal(PIECE_WEAPONS.bishop.name,'Chrono Beam Railgun');
 assert.equal(PIECE_WEAPONS.knight.name,'Volt Scattergun');
 assert.equal(PIECE_WEAPONS.rook.name,'Heavy Fortress Mortar');
 assert.equal(PIECE_WEAPONS.queen.name,'Twin Plasma Repeater');
 assert.equal(PIECE_WEAPONS.king.name,'Imperial Gilded Hand-Cannon')});
test('non-capture move passes turn; capture enters 45s duel',()=>{
 const m=new GambitMatch(CAMPAIGN[0],5);
 m.declareMove({unitId:'w_pawn_4',row:4,col:4,captureId:null});assert.equal(m.board.turn,1);
 m.declareMove({unitId:'b_pawn_3',row:3,col:3,captureId:null});assert.equal(m.board.turn,0);
 const duel=m.declareMove({unitId:'w_pawn_4',row:3,col:3,captureId:'b_pawn_3'});
 assert.equal(m.phase,'duel');assert.equal(duel!.timeLeft,45)});
test('duel win takes square, perk pick stays with piece',()=>{
 const m=new GambitMatch(CAMPAIGN[0],5);
 m.declareMove({unitId:'w_pawn_4',row:4,col:4,captureId:null});
 m.declareMove({unitId:'b_pawn_3',row:3,col:3,captureId:null});
 m.declareMove({unitId:'w_pawn_4',row:3,col:3,captureId:'b_pawn_3'});
 m.duel!.b.hp=0;m.duel!.step(1/60,{moveX:0,moveY:0,angle:0,fire:false},{moveX:0,moveY:0,angle:0,fire:false});
 const victor=m.resolveDuel();assert.equal(victor!.id,'w_pawn_4');
 assert.equal(m.board.byId('b_pawn_3')!.alive,false);assert.equal(m.phase,'perk');
 assert.equal(m.perkChoices.length,3);
 m.pickPerk(m.perkChoices[0].id);assert.equal(m.phase,'board');
 assert.equal(m.board.byId('w_pawn_4')!.perks.length,1);assert.equal(m.board.turn,1)});
test('timer expiry: defender holds, attacker falls',()=>{
 const m=new GambitMatch(CAMPAIGN[0],5);
 m.declareMove({unitId:'w_pawn_4',row:4,col:4,captureId:null});
 m.declareMove({unitId:'b_pawn_3',row:3,col:3,captureId:null});
 m.declareMove({unitId:'w_pawn_4',row:3,col:3,captureId:'b_pawn_3'});
 m.duel!.timeLeft=0.01;
 m.duel!.step(0.1,{moveX:0,moveY:0,angle:0,fire:false},{moveX:0,moveY:0,angle:0,fire:false});
 assert.equal(m.duel!.reason,'timer');m.resolveDuel();
 assert.equal(m.board.byId('w_pawn_4')!.alive,false);
 assert.equal(m.board.byId('b_pawn_3')!.alive,true)});
test('king falling ends the match',()=>{
 const m=new GambitMatch(CAMPAIGN[0],5);m.board.turn=1;
 m.board.byId('b_queen_3')!.row=6;m.board.byId('b_queen_3')!.col=4;
 m.declareMove({unitId:'b_queen_3',row:7,col:4,captureId:'w_king_4'});
 m.duel!.b.hp=0;m.duel!.step(1/60,{moveX:0,moveY:0,angle:0,fire:false},{moveX:0,moveY:0,angle:0,fire:false});
 m.resolveDuel();assert.equal(m.phase,'over');assert.equal(m.winner,1)});
test('game graph executes through Genre Blocks runtime',()=>{
 const r=gambitGraphRuntime();const ids=r.systems.map(s=>s.blockId);
 for(const id of['board-grid','capture-duel','weapon-loadout','perk-pick','campaign','opponent-ai'])
  assert.ok(ids.includes(id),id);
 assert.equal(r.config['capture-duel'].duelSeconds,45)});
test('six perks defined',()=>assert.equal(PERKS.length,6));
