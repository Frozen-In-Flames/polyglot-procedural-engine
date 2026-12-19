import {test} from 'node:test';import assert from 'node:assert/strict';
import {BLOCKS,graphFromPreset,executeGraph,validateGraph} from '../src/blocks/index.js';
test('strategy blocks exist for board, duel, perks, campaign, AI',()=>{
 for(const id of['board-grid','capture-duel','weapon-loadout','perk-pick','campaign','opponent-ai'])
  assert.ok(BLOCKS.some(b=>b.id===id),id)});
test('executeGraph runs a preset in wire order with live config',()=>{
 const g=graphFromPreset('synesthesia-horror');const r=executeGraph(g);
 assert.equal(r.systems.length,g.nodes.length);assert.equal(r.order.length,g.nodes.length);
 assert.ok(r.config['world-maze'].seed!==undefined);
 const pos=new Map(r.order.map((u,i)=>[u,i]));
 for(const w of g.wires)assert.ok(pos.get(w.from)!<pos.get(w.to)!)});
test('executeGraph rejects cycles',()=>{
 const g=graphFromPreset('platform-quest');g.wires.push({from:g.nodes[g.nodes.length-1].uid,to:g.nodes[0].uid});
 assert.throws(()=>executeGraph(g),/cycle|port/)});
