import {test} from 'node:test';import assert from 'node:assert/strict';
import {decodeWebXrCpuDepth,depthToPoints,parsePly,parseObjVertices,parseArkitMeshJson,voxelDownsample,datasetRecord,gamificationHooks,syntheticRoomFrame} from '../src/sensors/index.js';
test('WebXR CPU depth decodes formats to meters',()=>{const buf=new Uint16Array([1000,2000]).buffer;const d=decodeWebXrCpuDepth(buf,2,1,'unsigned-short',0.001);assert.deepEqual([...d.meters],[1,2]);
 const la=new Uint8Array([10,1,20,2]).buffer;assert.ok(Math.abs(decodeWebXrCpuDepth(la,2,1,'luminance-alpha',0.01).meters[0]-2.65)<1e-6)});
test('depth map back-projects to metric points with confidence',()=>{const pts=depthToPoints({width:3,height:3,meters:new Float32Array(9).fill(2),confidence:new Uint8Array(9).fill(2)},60,0.2,8,1);assert.equal(pts.length,9);assert.equal(pts[4].position[2],-2)});
test('PLY, OBJ, ARKit mesh JSON ingest',()=>{assert.equal(parsePly('ply\nend_header\n0 0 0\n1 2 3\n').length,2);assert.equal(parseObjVertices('v 0 0 0\nv 1 1 1\nf 1 2 2\n').length,2);
 const f=parseArkitMeshJson(JSON.stringify({anchors:[{classification:'floor',vertices:[[0,0,0],[1,0,0]]}]}));assert.equal(f.points[0].classification,'floor')});
test('dataset record and gamification hooks from real-shaped scan',()=>{const frame=syntheticRoomFrame();const rec=datasetRecord(frame);assert.ok(rec.pointCount>100);assert.ok(rec.semanticHistogram.floor>0);assert.equal(rec.conditioning.length,12);
 const hooks=gamificationHooks(frame);assert.ok(hooks.spawnPoints.length>0);assert.ok(hooks.obstacles.length>0);assert.ok(voxelDownsample(frame.points,1).length<frame.points.length)});
