// Genre Blocks: predefined game-function blocks users drag, connect,
// and combine across genres. A block is a preset with typed ports,
// plain-language parameters, and a code generator. Presets are whole
// graphs. No brand names: the pattern is blocks plus wires plus play.
export type PortType='world'|'player'|'enemy'|'item'|'score'|'sound'|'signal'|'any';
export interface BlockDef{id:string;genre:string;name:string;does:string;inputs:PortType[];outputs:PortType[];params:Record<string,number|string|boolean>;code:(p:Record<string,any>)=>string}
export interface BlockNode{uid:string;blockId:string;params:Record<string,any>;x:number;y:number}
export interface Wire{from:string;to:string}
export interface BlockGraph{nodes:BlockNode[];wires:Wire[]}
const B=(id:string,genre:string,name:string,does:string,inputs:PortType[],outputs:PortType[],params:any,code:(p:any)=>string):BlockDef=>({id,genre,name,does,inputs,outputs,params,code});
export const BLOCKS:BlockDef[]=[
 B('world-maze','world','Procedural maze','Generates a seeded maze world',['signal'],['world'],{seed:7,width:21},p=>`world = proceduralMaze(${p.seed}, ${p.width})`),
 B('world-terrain','world','Procedural terrain','Heightfield terrain from noise',['signal'],['world'],{seed:3,roughness:0.6},p=>`world = terrain(seed=${p.seed}, roughness=${p.roughness})`),
 B('world-city','world','Procedural city','Districts, streets, buildings',['signal'],['world'],{seed:5,blocks:42},p=>`world = city(seed=${p.seed}, blocks=${p.blocks})`),
 B('player-walk','player','Walk and look','First-person movement',['world'],['player'],{speed:2.4},p=>`player = walker(world, speed=${p.speed})`),
 B('player-jump','platformer','Jump physics','Gravity, jump, coyote time',['player'],['player'],{gravity:22,jump:8},p=>`player.addJump(gravity=${p.gravity}, jump=${p.jump})`),
 B('player-sneak','stealth','Sneak','Quiet slow movement',['player'],['player','sound'],{noiseDb:42},p=>`player.addSneak(noiseDb=${p.noiseDb})`),
 B('enemy-hears','horror','Monster hears sound','Blind hunter follows noise',['sound','world'],['enemy','signal'],{thresholdDb:35},p=>`monster = hearingHunter(world, thresholdDb=${p.thresholdDb})`),
 B('enemy-patrol','stealth','Patrol guard','Waypoint patrol and vision cone',['world'],['enemy','signal'],{speed:1.2},p=>`guard = patrol(world, speed=${p.speed})`),
 B('enemy-chase','action','Chase AI','Pursues player on sight',['player','world'],['enemy'],{speed:2.8},p=>`enemy = chaser(player, world, speed=${p.speed})`),
 B('combat-melee','action','Melee combat','Swing, hit, knockback',['player','enemy'],['score'],{damage:25},p=>`combat = melee(player, enemy, damage=${p.damage})`),
 B('combat-shoot','shooter','Hitscan shooting','Aim, fire, recoil',['player','enemy'],['score'],{damage:34},p=>`gun = hitscan(player, damage=${p.damage})`),
 B('collect','platformer','Collectibles','Coins, echoes, pickups',['world','player'],['score','item'],{count:12},p=>`pickups = scatter(world, count=${p.count})`),
 B('quest','rpg','Quest chain','Objective, reward, next quest',['player','item','score'],['score','signal'],{steps:3},p=>`quests = questChain(steps=${p.steps})`),
 B('dialogue','rpg','Dialogue tree','Choices that branch story',['player'],['signal'],{branches:2},p=>`dialogue = dialogueTree(branches=${p.branches})`),
 B('inventory','rpg','Inventory','Items, equip, use',['item'],['item'],{slots:12},p=>`bag = inventory(slots=${p.slots})`),
 B('race-laps','racing','Lap timer','Checkpoints and lap timing',['world','player'],['score'],{laps:3},p=>`race = lapTimer(world, laps=${p.laps})`),
 B('vehicle','racing','Vehicle physics','Drive, drift, boost',['player','world'],['player'],{topSpeed:38},p=>`car = vehicle(player, topSpeed=${p.topSpeed})`),
 B('puzzle-switch','puzzle','Switch and door','Lever opens locked door',['player','world'],['signal'],{},()=>`puzzle = switchDoor(world, player)`),
 B('sound-color','horror','Sound reveals color','Noise paints the world',['sound'],['world'],{decay:0.7},p=>`field = colorField(decay=${p.decay})`),
 B('music-beat','rhythm','Beat timing','Hit on the beat to score',['sound'],['score'],{bpm:120},p=>`rhythm = beatJudge(bpm=${p.bpm})`),
 B('win-exit','core','Quiet exit win','Reach exit, hold silent',['player','world','signal'],['signal'],{holdSeconds:3},p=>`win = quietExit(holdSeconds=${p.holdSeconds})`),
 B('score-hud','core','Score HUD','Score, timer, health display',['score'],['signal'],{},()=>`hud = scoreHud()`),
 B('biosignal','accessibility','EEG / EMG input','Biosignals drive controls',['signal'],['player','signal'],{thresholdUv:50},p=>`input = biosignal(thresholdUv=${p.thresholdUv})`),
 B('sensor-scan','world','Room scan import','Real room becomes level',['signal'],['world'],{},()=>`world = sensorWorld()`),
 B('board-grid','strategy','Turn-based board','Grid board, data-driven piece movement, alternating turns',['signal'],['world','signal'],{rows:8,cols:8},p=>`board = turnBoard(rows=${p.rows}, cols=${p.cols})`),
 B('capture-duel','strategy','Capture duel','A capture drops both pieces into a 1v1 arena duel; winner takes the square',['world','player','enemy'],['signal','score'],{duelSeconds:45},p=>`duels = captureDuels(board, seconds=${p.duelSeconds}, defenderHoldsOnTimer=true)`),
 B('weapon-loadout','shooter','Piece weapons','Each piece kind carries its own weapon stats',['player'],['player'],{},()=>`weapons = pieceWeapons()`),
 B('perk-pick','rpg','Perk pick on win','Duel winner picks an upgrade that stays with the piece',['score','signal'],['item','signal'],{choices:3},p=>`perks = perkPick(choices=${p.choices}, staysWithPiece=true)`),
 B('campaign','core','Chapter campaign','Escalating chapters against a scaling opponent',['signal'],['signal','score'],{chapters:3},p=>`campaign = chapters(${p.chapters})`),
 B('opponent-ai','strategy','Board opponent AI','Heuristic opponent: captures by value, advances otherwise',['world'],['enemy','signal'],{aggression:1},p=>`opponent = boardAi(aggression=${p.aggression})`),
];
// Learned blocks (measured from observed game profiles) register here
// so validation, code generation, and runtime resolve them like built-ins.
const LEARNED=new Map<string,BlockDef>();
export function registerLearnedBlocks(defs:BlockDef[]){for(const d of defs)LEARNED.set(d.id,d)}
export function findBlock(id:string):BlockDef|undefined{return BLOCKS.find(b=>b.id===id)??LEARNED.get(id)}
export const PRESETS:Record<string,{name:string;blocks:string[]}> ={
 'synesthesia-horror':{name:'Synesthesia Horror',blocks:['world-maze','player-walk','player-sneak','sound-color','enemy-hears','win-exit']},
 'platform-quest':{name:'Platform Quest',blocks:['world-terrain','player-walk','player-jump','collect','quest','score-hud']},
 'stealth-racer':{name:'Stealth Racer (cross-genre)',blocks:['world-city','vehicle','race-laps','enemy-patrol','player-sneak','score-hud']},
 'rhythm-dungeon':{name:'Rhythm Dungeon (cross-genre)',blocks:['world-maze','player-walk','combat-melee','music-beat','inventory','quest']},
 'gambit-vanguard':{name:'Gambit Vanguard',blocks:['board-grid','opponent-ai','weapon-loadout','capture-duel','perk-pick','campaign','score-hud']},
};
export function graphFromPreset(id:string):BlockGraph{const preset=PRESETS[id];if(!preset)throw new Error(`unknown preset ${id}`);
 const nodes=preset.blocks.map((blockId,i)=>({uid:`n${i+1}`,blockId,params:{...findBlock(blockId)!.params},x:40+i*170,y:80+(i%2)*150}));
 const wires:Wire[]=[];for(let i=1;i<nodes.length;i++){const db=findBlock(nodes[i].blockId)!;const src=[...nodes.slice(0,i)].reverse().find(n=>findBlock(n.blockId)!.outputs.some(o=>db.inputs.includes(o)));if(src)wires.push({from:src.uid,to:nodes[i].uid})}
 return{nodes,wires}}
export function validateGraph(graph:BlockGraph):string[]{const errors:string[]=[];const byUid=new Map(graph.nodes.map(n=>[n.uid,n]));
 for(const wire of graph.wires){const a=byUid.get(wire.from),b=byUid.get(wire.to);if(!a||!b){errors.push('wire points at missing block');continue}
  const da=findBlock(a.blockId)!,db=findBlock(b.blockId)!;
  if(!da.outputs.some(o=>o==='any'||db.inputs.includes(o)||db.inputs.includes('any')))errors.push(`${da.name} cannot feed ${db.name}: no matching port`)}
 return errors}
export function generateCode(graph:BlockGraph):string{const errors=validateGraph(graph);if(errors.length)throw new Error(errors.join('; '));
 return['// Generated by Polyglot Genre Blocks. Edit freely: blocks are presets, code is yours.','import { createGame } from "polyglot-procedural-engine";','const game = createGame();',
 ...graph.nodes.map(n=>findBlock(n.blockId)!.code(n.params)),'game.start();'].join('\n')}
export function genres():string[]{return[...new Set([...BLOCKS,...LEARNED.values()].map(b=>b.genre))]}

// Runtime execution: a graph is not only code generation. executeGraph
// topologically orders nodes by wires and instantiates each block as a
// live system descriptor with its parameters, so Play runs the graph.
export interface RuntimeSystem{uid:string;blockId:string;genre:string;name:string;params:Record<string,any>}
export interface RuntimeResult{order:string[];systems:RuntimeSystem[];config:Record<string,Record<string,any>>}
export function executeGraph(graph:BlockGraph):RuntimeResult{
 const errors=validateGraph(graph);if(errors.length)throw new Error(errors.join('; '));
 const indeg=new Map(graph.nodes.map(n=>[n.uid,0]));const adj=new Map<string,string[]>(graph.nodes.map(n=>[n.uid,[]]));
 for(const w of graph.wires){if(indeg.has(w.to)&&adj.has(w.from)){indeg.set(w.to,indeg.get(w.to)!+1);adj.get(w.from)!.push(w.to)}}
 const queue=graph.nodes.filter(n=>indeg.get(n.uid)===0).map(n=>n.uid);const order:string[]=[];
 while(queue.length){const uid=queue.shift()!;order.push(uid);for(const to of adj.get(uid)??[]){indeg.set(to,indeg.get(to)!-1);if(indeg.get(to)===0)queue.push(to)}}
 if(order.length!==graph.nodes.length)throw new Error('graph has a wire cycle; runtime cannot order it');
 const byUid=new Map(graph.nodes.map(n=>[n.uid,n]));const systems:RuntimeSystem[]=[];const config:Record<string,Record<string,any>>={};
 for(const uid of order){const node=byUid.get(uid)!;const def=findBlock(node.blockId);if(!def)throw new Error(`unknown block ${node.blockId}`);
  systems.push({uid,blockId:node.blockId,genre:def.genre,name:def.name,params:{...node.params}});config[node.blockId]={...node.params}}
 return{order,systems,config}}
