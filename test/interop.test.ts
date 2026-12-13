import {test} from 'node:test'; import assert from 'node:assert/strict';
import {ENGINE_LICENSES,rankEngines,exportAFrame,exportGodotScene,exportBabylonManifest} from '../src/interop/index.js';
const scene={name:'Demo <World>',seed:42,entities:[
 {id:'spawn',kind:'spawn' as const,position:[0,1.7,5] as [number,number,number]},
 {id:'rock',kind:'sphere' as const,position:[1,0,0] as [number,number,number],color:'#ff8855'},
 {id:'sun',kind:'light' as const,position:[3,5,2] as [number,number,number]}]};
test('license registry separates permissive, GPL clean-room, proprietary',()=>{
 assert.ok(ENGINE_LICENSES.find(e=>e.engine==='Godot'&&e.license==='MIT'));
 assert.match(ENGINE_LICENSES.find(e=>e.engine.startsWith('id Tech'))!.route,/clean-room/);
 assert.match(ENGINE_LICENSES.find(e=>e.engine==='Unreal Engine')!.route,/own methods/);
 assert.ok(rankEngines()[0].value/rankEngines()[0].effort>=4);
});
test('A-Frame export is declarative WebXR scene, escaped',()=>{
 const h=exportAFrame(scene); assert.match(h,/<a-scene>/); assert.match(h,/a-camera/);
 assert.match(h,/Demo &lt;World&gt;/); assert.doesNotMatch(h,/Demo <World>/);
});
test('Godot and Babylon exports carry seed and entities',()=>{
 assert.match(exportGodotScene(scene),/gd_scene format=3/);
 assert.match(exportGodotScene(scene),/OmniLight3D/);
 const m=exportBabylonManifest(scene); assert.equal(m.seed,42); assert.equal(m.entities.length,3);
});
