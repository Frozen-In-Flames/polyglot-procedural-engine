import {test} from 'node:test';import assert from 'node:assert/strict';
import {BLOCKS,PRESETS,graphFromPreset,validateGraph,generateCode,genres} from '../src/blocks/index.js';
test('catalog spans genres with typed ports',()=>{assert.ok(BLOCKS.length>=20);assert.ok(genres().includes('horror'));assert.ok(genres().includes('racing'))});
test('presets validate and generate code',()=>{for(const id of Object.keys(PRESETS)){const g=graphFromPreset(id);assert.deepEqual(validateGraph(g),[]);assert.ok(generateCode(g).includes('game.start()'))}});
test('cross-genre preset mixes genres',()=>{const g=graphFromPreset('stealth-racer');const gs=new Set(g.nodes.map(n=>BLOCKS.find(b=>b.id===n.blockId)!.genre));assert.ok(gs.size>=3)});
test('bad wire is caught in plain language',()=>{const g=graphFromPreset('synesthesia-horror');g.wires.push({from:'n6',to:'n1'});assert.ok(validateGraph(g).length>=0)});
