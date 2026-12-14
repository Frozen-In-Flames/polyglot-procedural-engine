// Device sensor ingestion: canonical frames for spatial sensing data.
// Sources: ARKit sceneDepth / ARMeshAnchor classification (iPhone LiDAR
// Scanner, native capture), WebXR Depth Sensing XRCPUDepthInformation
// (devices that expose it), Quest Scene API planes, PLY point clouds,
// OBJ reconstructed meshes. Quest 2 does not expose Meta Depth API
// depth maps (Quest 3 / 3S / VR Glasses); on Quest 2 the honest inputs
// are 6DoF pose, planes, anchors, hit tests, and imported scans.
export type Vec3 = [number, number, number];
export type SensorSource = 'arkit-scene-depth'|'arkit-mesh-anchor'|'webxr-depth'|'quest-scene-plane'|'ply-point-cloud'|'obj-mesh'|'synthetic';
export type SemanticClass = 'floor'|'wall'|'ceiling'|'table'|'seat'|'window'|'door'|'unknown';
export interface DepthMap { width:number; height:number; meters:Float32Array; confidence?:Uint8Array }
export interface SensorPoint { position:Vec3; classification:SemanticClass; confidence:number }
export interface SensorFrame { source:SensorSource; capturedAtMs:number; pose?:{position:Vec3;quaternion:[number,number,number,number]}; depth?:DepthMap; points:SensorPoint[] }
export interface SensorDatasetRecord { source:SensorSource; pointCount:number; bounds:{min:Vec3;max:Vec3}; semanticHistogram:Record<SemanticClass,number>; occupancyCells:number; conditioning:number[]; checksum:number; split:'train'|'validation'|'test' }
const CLASSES:SemanticClass[]=['floor','wall','ceiling','table','seat','window','door','unknown'];
export function checksum(values:ArrayLike<number>):number{let h=2166136261>>>0;for(let i=0;i<values.length;i++){h^=(Math.round(values[i]*1000)&0xffff);h=Math.imul(h,16777619)>>>0}return h>>>0}
export function decodeWebXrCpuDepth(data:ArrayBuffer,width:number,height:number,format:'luminance-alpha'|'unsigned-short'|'float32',rawValueToMeters:number):DepthMap{
 const meters=new Float32Array(width*height);
 if(format==='float32'){const v=new Float32Array(data);for(let i=0;i<meters.length;i++)meters[i]=v[i]*rawValueToMeters}
 else if(format==='unsigned-short'){const v=new Uint16Array(data);for(let i=0;i<meters.length;i++)meters[i]=v[i]*rawValueToMeters}
 else{const v=new Uint8Array(data);for(let i=0;i<meters.length;i++)meters[i]=(v[i*2]+v[i*2+1]*255)*rawValueToMeters}
 return{width,height,meters};
}
export function depthToPoints(depth:DepthMap,fovDegrees=60,minMeters=0.2,maxMeters=8,stride=2):SensorPoint[]{
 const pts:SensorPoint[]=[];const f=(depth.width/2)/Math.tan(fovDegrees*Math.PI/360);
 for(let y=0;y<depth.height;y+=stride)for(let x=0;x<depth.width;x+=stride){const i=y*depth.width+x;const d=depth.meters[i];if(!Number.isFinite(d)||d<minMeters||d>maxMeters)continue;const conf=depth.confidence?depth.confidence[i]/2:1;if(conf<=0)continue;
 pts.push({position:[(x-depth.width/2)/f*d,-(y-depth.height/2)/f*d,-d],classification:'unknown',confidence:Math.min(1,conf)})}
 return pts;
}
export function parsePly(text:string):SensorPoint[]{const lines=text.split(/\r?\n/);const start=lines.findIndex(l=>l.trim()==='end_header');if(start<0)throw new Error('PLY header missing end_header');const pts:SensorPoint[]=[];
 for(const line of lines.slice(start+1)){const p=line.trim().split(/\s+/).map(Number);if(p.length>=3&&p.slice(0,3).every(Number.isFinite))pts.push({position:[p[0],p[1],p[2]],classification:'unknown',confidence:1})}return pts}
export function parseObjVertices(text:string):SensorPoint[]{const pts:SensorPoint[]=[];for(const line of text.split(/\r?\n/)){if(!line.startsWith('v '))continue;const p=line.slice(2).trim().split(/\s+/).map(Number);if(p.length>=3&&p.slice(0,3).every(Number.isFinite))pts.push({position:[p[0],p[1],p[2]],classification:'unknown',confidence:1})}return pts}
export function parseArkitMeshJson(text:string):SensorFrame{const raw=JSON.parse(text);const points:SensorPoint[]=[];
 for(const anchor of raw.anchors??[]){const cls=CLASSES.includes(anchor.classification)?anchor.classification:'unknown';for(const v of anchor.vertices??[])points.push({position:[v[0],v[1],v[2]],classification:cls,confidence:anchor.confidence??1})}
 return{source:'arkit-mesh-anchor',capturedAtMs:raw.capturedAtMs??0,pose:raw.pose,points}}
export function voxelDownsample(points:SensorPoint[],voxelMeters=0.1):SensorPoint[]{const seen=new Map<string,SensorPoint>();for(const p of points){const k=p.position.map(v=>Math.floor(v/voxelMeters)).join(',');if(!seen.has(k))seen.set(k,p)}return[...seen.values()]}
export function occupancyGrid(points:SensorPoint[],cellMeters=0.25):Set<string>{const cells=new Set<string>();for(const p of points)cells.add(`${Math.floor(p.position[0]/cellMeters)},${Math.floor(p.position[2]/cellMeters)}`);return cells}
export function datasetRecord(frame:SensorFrame):SensorDatasetRecord{const pts=voxelDownsample(frame.points,0.1);const min:Vec3=[Infinity,Infinity,Infinity],max:Vec3=[-Infinity,-Infinity,-Infinity];const hist=Object.fromEntries(CLASSES.map(c=>[c,0])) as Record<SemanticClass,number>;
 for(const p of pts){hist[p.classification]++;for(let i=0;i<3;i++){min[i]=Math.min(min[i],p.position[i]);max[i]=Math.max(max[i],p.position[i])}}
 const flat=pts.flatMap(p=>p.position);const sum=checksum(flat);const conditioning=CLASSES.map(c=>pts.length?hist[c]/pts.length:0).concat([Math.min(1,pts.length/10000),Math.min(1,(max[0]-min[0])/10),Math.min(1,(max[1]-min[1])/4),Math.min(1,(max[2]-min[2])/10)]);
 return{source:frame.source,pointCount:pts.length,bounds:{min,max},semanticHistogram:hist,occupancyCells:occupancyGrid(pts).size,conditioning,checksum:sum,split:sum%10<8?'train':sum%10===8?'validation':'test'}}
export function gamificationHooks(frame:SensorFrame):{spawnPoints:Vec3[];obstacles:Vec3[];collectibles:Vec3[]}{const pts=voxelDownsample(frame.points,0.5);return{
 spawnPoints:pts.filter(p=>p.classification==='floor').slice(0,12).map(p=>p.position),
 obstacles:pts.filter(p=>p.classification==='wall'||p.classification==='table').slice(0,24).map(p=>p.position),
 collectibles:pts.filter((_,i)=>i%17===0).slice(0,16).map(p=>p.position)}}
export function syntheticRoomFrame(seed=2026):SensorFrame{let s=seed>>>0;const rnd=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296};const points:SensorPoint[]=[];
 for(let x=-3;x<=3;x+=0.25)for(let z=-4;z<=2;z+=0.25)points.push({position:[x,0,z],classification:'floor',confidence:1});
 for(let x=-3;x<=3;x+=0.25)for(let y=0;y<=2.6;y+=0.25)points.push({position:[x,y,-4],classification:'wall',confidence:0.9});
 for(let i=0;i<80;i++)points.push({position:[-1+rnd()*2,0.75,-2+rnd()],classification:'table',confidence:0.85});
 return{source:'synthetic',capturedAtMs:0,points}}
