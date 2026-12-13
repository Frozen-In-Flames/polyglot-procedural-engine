// Engine interop: original PPE code. No third-party engine code copied.
// Targets are permissively licensed engines; exporters emit scene descriptions
// in their public formats. Trademarks belong to their owners; no affiliation.
export interface InteropEntity { id:string; kind:'box'|'sphere'|'light'|'camera'|'trigger'|'spawn';
  position:[number,number,number]; scale?:[number,number,number]; color?:string; }
export interface InteropScene { name:string; seed:number; entities:InteropEntity[]; }
export const ENGINE_LICENSES = [
 {engine:'A-Frame',license:'MIT',route:'integrate',value:9,effort:2,why:'Declarative WebXR ECS in browser, same surface as PPE demos'},
 {engine:'Babylon.js',license:'Apache-2.0',route:'integrate',value:9,effort:3,why:'TypeScript WebGL/WebGPU, glTF, physics, inspector'},
 {engine:'PlayCanvas',license:'MIT',route:'integrate',value:8,effort:3,why:'MIT web engine, hosted editor separate commercial service'},
 {engine:'Three.js',license:'MIT',route:'integrate',value:8,effort:2,why:'Web 3D library, glTF ecosystem'},
 {engine:'Godot',license:'MIT',route:'integrate',value:10,effort:4,why:'Full editor, 2D/3D, export targets, no royalty'},
 {engine:'Bevy',license:'MIT OR Apache-2.0',route:'integrate',value:8,effort:5,why:'Rust ECS, data-driven, WASM'},
 {engine:'O3DE',license:'Apache-2.0 OR MIT',route:'integrate',value:7,effort:8,why:'Large 3D/simulation, heavy build surface'},
 {engine:'GDevelop',license:'MIT',route:'integrate',value:7,effort:3,why:'No-code event model aligns guided order'},
 {engine:'Phaser',license:'MIT',route:'integrate',value:6,effort:2,why:'2D web template export'},
 {engine:'Stride',license:'MIT',route:'integrate',value:6,effort:5,why:'C#/.NET path'},
 {engine:'Torque3D',license:'MIT',route:'integrate',value:5,effort:6,why:'Multiplayer, world editor patterns'},
 {engine:'Cube 2',license:'zlib',route:'study-integrate',value:6,effort:5,why:'Octree level geometry, in-game editing'},
 {engine:'id Tech 1-4 / Quake family',license:'GPL-2.0-or-later / GPL-3.0-or-later',route:'clean-room only for Apache PPE',value:9,effort:4,why:'BSP/entity patterns already clean-room in PPE; copying code would impose GPL'},
 {engine:'Blender Game Engine / Blend4Web',license:'GPL',route:'clean-room only',value:6,effort:5,why:'GPL copyleft conflicts Apache distribution model'},
 {engine:'Unity',license:'Proprietary',route:'own methods',value:9,effort:7,why:'Prefab/component, DOTS ECS, asset pipeline concepts only'},
 {engine:'Unreal Engine',license:'Proprietary EULA',route:'own methods',value:10,effort:9,why:'Blueprint, Nanite/Lumen-class, networking concepts only'},
 {engine:'CryEngine',license:'Proprietary EULA',route:'own methods',value:7,effort:8,why:'Source-available is not open source'},
 {engine:'Source / Source 2',license:'Proprietary',route:'own methods',value:8,effort:7,why:'Hammer/Workshop mod tools, no general engine license'},
 {engine:'Roblox',license:'Proprietary',route:'own methods',value:7,effort:6,why:'UGC platform, Luau, creator economy concepts'},
 {engine:'Creation / Frostbite / Decima / REDengine / Northlight / Snowdrop / Anvil / Dunia / Fox / Luminous / Clausewitz / Divinity',license:'Proprietary',route:'own methods',value:8,effort:9,why:'In-house AAA engines, capability study only'},
] as const;
export function rankEngines(){return [...ENGINE_LICENSES].sort((a,b)=>(b.value/b.effort)-(a.value/a.effort));}
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function exportAFrame(scene:InteropScene):string{
 const ents=scene.entities.map(e=>{
  const pos=e.position.join(' '), scale=(e.scale??[1,1,1]).join(' ');
  if(e.kind==='light')return `  <a-light id="${esc(e.id)}" position="${pos}"></a-light>`;
  if(e.kind==='camera'||e.kind==='spawn')return `  <a-entity id="${esc(e.id)}" position="${pos}"><a-camera></a-camera></a-entity>`;
  const geo=e.kind==='sphere'?'primitive: sphere':'primitive: box';
  return `  <a-entity id="${esc(e.id)}" geometry="${geo}" position="${pos}" scale="${scale}" material="color: ${esc(e.color??'#7fd4ff')}"></a-entity>`;
 }).join('\n');
 return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(scene.name)}</title></head><body>\n<!-- PPE seed ${scene.seed}; A-Frame MIT; load aframe from your chosen CDN or bundle -->\n<a-scene>\n${ents}\n</a-scene></body></html>\n`;
}
export function exportGodotScene(scene:InteropScene):string{
 const nodes=scene.entities.map(e=>{
  const type=e.kind==='light'?'OmniLight3D':(e.kind==='camera'||e.kind==='spawn')?'Camera3D':'MeshInstance3D';
  return `[node name="${e.id.replace(/"/g,'')}" type="${type}" parent="."]\ntransform = Transform3D(1, 0, 0, 0, 1, 0, 0, 0, 1, ${e.position.join(', ')})\n`;
 }).join('\n');
 return `; PPE seed ${scene.seed}; Godot MIT; original exporter\n[gd_scene format=3]\n\n[node name="${scene.name.replace(/"/g,'')}" type="Node3D"]\n\n${nodes}`;
}
export function exportBabylonManifest(scene:InteropScene){
 return {format:'ppe-babylon-manifest/1',name:scene.name,seed:scene.seed,license:'Babylon.js Apache-2.0',
  entities:scene.entities.map(e=>({name:e.id,kind:e.kind,position:e.position,scaling:e.scale??[1,1,1],color:e.color??'#7fd4ff'}))};
}

// --- v3.15.0 expanded genre exports (original exporters) ---
export function exportThreeScene(scene:InteropScene){
 return {format:'ppe-three-manifest/1',name:scene.name,seed:scene.seed,license:'Three.js MIT',
  note:'Mesh path: build BufferGeometry/BoxGeometry/SphereGeometry per entity; swap SDF proxy for mesh when triangle budget allows',
  objects:scene.entities.map(e=>({name:e.id,
    geometry:e.kind==='sphere'?'SphereGeometry':e.kind==='box'?'BoxGeometry':null,
    light:e.kind==='light'?'PointLight':null,camera:e.kind==='camera'||e.kind==='spawn',
    position:e.position,scale:e.scale??[1,1,1],color:e.color??'#7fd4ff'}))};
}
export function exportPlayCanvasScene(scene:InteropScene){
 return {format:'ppe-playcanvas-manifest/1',name:scene.name,seed:scene.seed,license:'PlayCanvas MIT',
  entities:scene.entities.map(e=>({name:e.id,components:
    e.kind==='light'?{light:{type:'point'}}:
    e.kind==='camera'||e.kind==='spawn'?{camera:{fov:60}}:
    {render:{type:e.kind==='sphere'?'sphere':'box'},material:{diffuse:e.color??'#7fd4ff'}},
    position:e.position,scale:e.scale??[1,1,1]}))};
}
export function exportPhaserScene(scene:InteropScene):string{
 const items=scene.entities.map(e=>
  `    this.add.rectangle(${Math.round(e.position[0]*40+400)}, ${Math.round(300-e.position[1]*40)}, 36, 36, 0x${(e.color??'#7fd4ff').replace('#','')}).setName('${e.id.replace(/'/g,'')}');`).join('\n');
 return `// PPE seed ${scene.seed}; Phaser MIT; 2D genre export of ${scene.name}\nexport class PpeScene extends Phaser.Scene {\n  create() {\n${items}\n  }\n}\n`;
}
export interface GDevelopEvent { conditions:{type:string;object?:string}[]; actions:{type:string;object?:string;value?:string}[]; }
export function exportGDevelopEvents(scene:InteropScene){
 const events:GDevelopEvent[]=[
  {conditions:[{type:'AtBeginningOfScene'}],actions:scene.entities.map(e=>({type:'Create',object:e.id,value:`${e.position[0]},${e.position[1]}`}))},
  {conditions:[{type:'Collision',object:'Hero'}],actions:scene.entities.filter(e=>e.kind==='trigger').map(e=>({type:'TriggerGoal',object:e.id}))},
 ];
 return {format:'ppe-gdevelop-events/1',name:scene.name,seed:scene.seed,license:'GDevelop MIT',
  note:'Event-sheet view: conditions left, actions right, guided order preserved',events};
}
export function exportBevyEcs(scene:InteropScene){
 return {format:'ppe-bevy-ecs/1',name:scene.name,seed:scene.seed,license:'Bevy MIT OR Apache-2.0',
  note:'ECS pattern: components are data, systems are functions; spawn via Commands',
  components:['Transform','ProceduralMesh','Material','Light','Camera','Trigger'],
  entities:scene.entities.map(e=>({name:e.id,components:{
    Transform:{translation:e.position,scale:e.scale??[1,1,1]},
    ...(e.kind==='box'||e.kind==='sphere'?{ProceduralMesh:{shape:e.kind},Material:{color:e.color??'#7fd4ff'}}:{}),
    ...(e.kind==='light'?{Light:{intensity:1000}}:{}),
    ...(e.kind==='camera'||e.kind==='spawn'?{Camera:{}}:{}),
    ...(e.kind==='trigger'?{Trigger:{}}:{})}}))};
}
/** Cube2-class in-game editing (clean-room): octree voxel edit ops
 * applied live to a level grid, undoable, exportable as brush list. */
export class VoxelEditor {
  private cells=new Map<string,string>(); private undoStack:string[]=[];
  constructor(readonly size=32){}
  private key(x:number,y:number,z:number){return `${x},${y},${z}`;}
  private check(x:number,y:number,z:number){
    if([x,y,z].some(v=>v<0||v>=this.size||!Number.isInteger(v)))throw new Error('voxel out of bounds');}
  set(x:number,y:number,z:number,material:string|null){
    this.check(x,y,z); this.undoStack.push(JSON.stringify([...this.cells]));
    if(material===null)this.cells.delete(this.key(x,y,z));
    else this.cells.set(this.key(x,y,z),material);}
  fillBox(min:[number,number,number],max:[number,number,number],material:string){
    this.undoStack.push(JSON.stringify([...this.cells]));
    for(let x=min[0];x<=max[0];x++)for(let y=min[1];y<=max[1];y++)for(let z=min[2];z<=max[2];z++){
      this.check(x,y,z); this.cells.set(this.key(x,y,z),material);}}
  get(x:number,y:number,z:number){return this.cells.get(this.key(x,y,z))??null;}
  get count(){return this.cells.size;}
  undo(){const s=this.undoStack.pop(); if(!s)return false; this.cells=new Map(JSON.parse(s)); return true;}
  brushes(){return [...this.cells].map(([k,material])=>({cell:k.split(',').map(Number),material}));}
}
export const EXPORT_TARGETS=[
 {target:'A-Frame',genre:'WebXR declarative',feasibility:9,legal:'MIT'},
 {target:'Three.js',genre:'Web 3D mesh path',feasibility:9,legal:'MIT'},
 {target:'Babylon.js',genre:'Web 3D/WebGPU + inspector',feasibility:8,legal:'Apache-2.0'},
 {target:'PlayCanvas',genre:'Web engine embed',feasibility:8,legal:'MIT'},
 {target:'Phaser',genre:'2D web',feasibility:9,legal:'MIT'},
 {target:'Godot',genre:'Full editor + native exports',feasibility:8,legal:'MIT'},
 {target:'GDevelop',genre:'No-code event sheet',feasibility:8,legal:'MIT'},
 {target:'Bevy',genre:'Rust ECS native/WASM',feasibility:6,legal:'MIT OR Apache-2.0'},
 {target:'Cube2 pattern',genre:'In-game octree editing',feasibility:6,legal:'zlib study, clean-room ops'},
] as const;
