// Animation runtime: clip sampling, pose blending, a state machine
// with crossfades, and two-bone IK. PPE could import armatures and
// keyframes (Blender port) but had no runtime to play, blend, or aim
// them, which is what makes a character alive instead of a statue.
export type Vec3=[number,number,number];
export interface JointPose{position:Vec3;rotation:[number,number,number,number];}
export type Pose=Record<string,JointPose>;
export interface AnimClip{name:string;duration:number;loop?:boolean;
  tracks:Record<string,{time:number;pose:JointPose}[]>;}
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
function slerp(q1:number[],q2:number[],t:number){
  let d=q1[0]*q2[0]+q1[1]*q2[1]+q1[2]*q2[2]+q1[3]*q2[3];
  const s=d<0?-1:1;d=Math.abs(d);
  if(d>0.9995){const r=q1.map((v,i)=>lerp(v,s*q2[i],t));
    const n=Math.hypot(...r)||1;return r.map(v=>v/n);}
  const th=Math.acos(Math.min(1,d)),sn=Math.sin(th);
  const a=Math.sin((1-t)*th)/sn,b=Math.sin(t*th)/sn;
  return q1.map((v,i)=>a*v+b*s*q2[i]);}
export function sampleClip(clip:AnimClip,time:number):Pose{
  const t=clip.loop&&clip.duration>0
    ?((time%clip.duration)+clip.duration)%clip.duration
    :Math.max(0,Math.min(clip.duration,time));
  const out:Pose={};
  for(const [joint,keys] of Object.entries(clip.tracks)){
    if(!keys.length)continue;
    const sorted=[...keys].sort((a,b)=>a.time-b.time);
    if(t<=sorted[0].time){out[joint]=structuredClone(sorted[0].pose);continue;}
    const last=sorted[sorted.length-1];
    if(t>=last.time){out[joint]=structuredClone(last.pose);continue;}
    let i=0;while(sorted[i+1].time<t)i++;
    const a=sorted[i],b=sorted[i+1];
    const f=(t-a.time)/Math.max(1e-9,b.time-a.time);
    out[joint]={position:[0,1,2].map(k=>
        lerp(a.pose.position[k],b.pose.position[k],f)) as Vec3,
      rotation:slerp(a.pose.rotation,b.pose.rotation,f) as JointPose['rotation']};}
  return out;}
export function blendPose(a:Pose,b:Pose,t:number):Pose{
  const out:Pose={};const joints=new Set([...Object.keys(a),...Object.keys(b)]);
  for(const j of joints){const pa=a[j],pb=b[j];
    if(!pa){out[j]=structuredClone(pb);continue;}
    if(!pb){out[j]=structuredClone(pa);continue;}
    out[j]={position:[0,1,2].map(k=>lerp(pa.position[k],pb.position[k],t)) as Vec3,
      rotation:slerp(pa.rotation,pb.rotation,t) as JointPose['rotation']};}
  return out;}
/** State machine with timed crossfade between clips. */
export class AnimStateMachine{
  private clips=new Map<string,AnimClip>();
  current:string; private previous:string|null=null;
  private fade=0; private fadeDur=0.25; private time=0; private prevTime=0;
  constructor(clips:AnimClip[],start:string){
    for(const c of clips)this.clips.set(c.name,c);
    if(!this.clips.has(start))throw new Error(`unknown clip ${start}`);
    this.current=start;}
  transition(to:string,fadeDur=0.25){
    if(!this.clips.has(to))throw new Error(`unknown clip ${to}`);
    if(to===this.current)return;
    this.previous=this.current;this.prevTime=this.time;
    this.current=to;this.time=0;this.fade=0;this.fadeDur=Math.max(1e-6,fadeDur);}
  update(dt:number):Pose{
    this.time+=dt;
    const cur=sampleClip(this.clips.get(this.current)!,this.time);
    if(!this.previous)return cur;
    this.prevTime+=dt;this.fade+=dt/this.fadeDur;
    if(this.fade>=1){this.previous=null;return cur;}
    const prev=sampleClip(this.clips.get(this.previous)!,this.prevTime);
    return blendPose(prev,cur,this.fade);}}
/** Analytic two-bone IK in the plane defined by root, target, pole.
 * Returns elbow position; lengths preserved exactly. */
export function twoBoneIK(root:Vec3,target:Vec3,l1:number,l2:number,
  pole:Vec3):{elbow:Vec3;end:Vec3;reached:boolean}{
  const sub=(a:Vec3,b:Vec3):Vec3=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const add=(a:Vec3,b:Vec3):Vec3=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
  const mul=(a:Vec3,s:number):Vec3=>[a[0]*s,a[1]*s,a[2]*s];
  const len=(a:Vec3)=>Math.hypot(...a);
  const norm=(a:Vec3):Vec3=>{const n=len(a)||1;return mul(a,1/n);};
  const toT=sub(target,root);let d=len(toT);
  const maxD=l1+l2-1e-9, reached=d<=maxD;
  const dir=d>1e-9?norm(toT):[1,0,0] as Vec3;
  d=Math.min(Math.max(d,Math.abs(l1-l2)+1e-9),maxD);
  const end=add(root,mul(dir,d));
  const a=(l1*l1-l2*l2+d*d)/(2*d);
  const h=Math.sqrt(Math.max(0,l1*l1-a*a));
  // Pole direction orthogonalized against dir.
  let pd=sub(pole,root);
  pd=sub(pd,mul(dir,pd[0]*dir[0]+pd[1]*dir[1]+pd[2]*dir[2]));
  if(len(pd)<1e-9)pd=Math.abs(dir[1])<0.9?[0,1,0]:[1,0,0];
  const elbow=add(add(root,mul(dir,a)),mul(norm(pd),h));
  return {elbow,end,reached};}
/** Procedural locomotion clip: legs/arms swing from gait phase.
 * Zero-asset character motion for guided templates. */
export function gaitClip(name='walk',stride=0.45,duration=0.8):AnimClip{
  const key=(phase:number,sign:number):JointPose=>{
    const s=Math.sin(phase)*sign;
    return {position:[0,0,s*stride],
      rotation:[Math.sin(phase)*0.5*sign,0,0,Math.cos(phase*0.5)]};};
  const times=[0,0.25,0.5,0.75,1].map(f=>f*duration);
  const track=(sign:number)=>times.map(t=>({time:t,
    pose:key(t/duration*Math.PI*2,sign)}));
  return {name,duration,loop:true,tracks:{
    legL:track(1),legR:track(-1),armL:track(-1),armR:track(1),
    hips:times.map(t=>({time:t,pose:{position:
      [0,0.95+Math.abs(Math.sin(t/duration*Math.PI*2))*0.04,0],
      rotation:[0,0,0,1]}}))}};}
