// XR spatial coupling: session-type adapters binding procedural content
// to room anchors, detected planes/meshes, occlusion, hand/controller
// poses. Interface + simulated room; real device wiring is per-host
// (WebXR/Quest) and marked unproven until headset-tested.
export interface Anchor{id:string;kind:'floor'|'wall'|'table'|'mesh';position:[number,number,number];extent:[number,number]}
export interface SpatialSession{type:'vr'|'ar'|'mr'|'flat';anchors():Anchor[];occludes(p:[number,number,number]):boolean;handPose(side:'left'|'right'):[number,number,number]|null}
/** Simulated room: floor y=0, wall z=-3 occludes behind it, table anchor. */
export class SimulatedRoom implements SpatialSession{
 type='mr' as const;
 anchors():Anchor[]{return[{id:'floor',kind:'floor',position:[0,0,0],extent:[6,6]},{id:'wall-n',kind:'wall',position:[0,1.5,-3],extent:[6,3]},{id:'table',kind:'table',position:[0.8,0.75,-1.2],extent:[1.2,0.8]}]}
 occludes(p:[number,number,number]){return p[2]<-3||p[1]<0}
 handPose(side:'left'|'right'):[number,number,number]{return side==='left'?[-0.25,1.1,-0.5]:[0.25,1.1,-0.5]}
}
/** Place procedural entity on nearest anchor surface; returns snapped y. */
export function snapToAnchor(s:SpatialSession,x:number,z:number):number{
 let best=0,bd=1e9;for(const a of s.anchors()){if(a.kind==='wall')continue;
  const d=(a.position[0]-x)**2+(a.position[2]-z)**2;if(d<bd){bd=d;best=a.position[1]}}return best}
