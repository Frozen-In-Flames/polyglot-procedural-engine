import {test} from 'node:test';
import assert from 'node:assert/strict';
import {navFromBlocked,navFromBoxes,findPath,NavAgent} from '../src/ai/index.js';
import {gaitClip,sampleClip,blendPose,AnimStateMachine,twoBoneIK} from '../src/anim/index.js';
import {LockstepSession,LoopbackTransport,checksumState} from '../src/net/index.js';
import {makeProject,parseProject,serializeProject,verifyProject,SaveSlots,playableHtml,storeChecklists} from '../src/publish/index.js';

test('nav: A* routes around a wall, agent arrives, unreachable is null',()=>{
  const wall:[number,number][]=[];
  for(let y=0;y<9;y++)wall.push([5,y]); // gap at y=9
  const g=navFromBlocked(11,11,1,wall);
  const p=findPath(g,[0.5,0.5],[10.5,0.5]);
  assert.ok(p); assert.ok(p!.some(([,y])=>y>8.5),'path uses the gap');
  const a=new NavAgent([0.5,0.5],3); assert.ok(a.goTo(g,[10.5,0.5]));
  for(let i=0;i<600&&!a.arrived;i++)a.step(1/60);
  assert.ok(a.arrived); assert.ok(Math.hypot(a.pos[0]-10.5,a.pos[1]-0.5)<0.6);
  const sealed=navFromBlocked(3,3,1,[[1,0],[1,1],[1,2]]);
  assert.equal(findPath(sealed,[0.5,0.5],[2.5,0.5]),null);
  const fromBoxes=navFromBoxes([
    {min:[0,-0.1,0],max:[10,0.1,10]},        // floor, ignored
    {min:[4,0,0],max:[5,3,8]}]);             // wall with gap
  assert.ok(findPath(fromBoxes,[1,1],[9,1]));
});

test('anim: gait loops, blend midpoint, state machine crossfades, IK exact',()=>{
  const walk=gaitClip('walk'), idle=gaitClip('idle',0.02,1.6);
  const a=sampleClip(walk,0), b=sampleClip(walk,walk.duration);
  assert.ok(Math.abs(a.legL.position[2]-b.legL.position[2])<1e-9,'loop wraps');
  const mid=blendPose(sampleClip(walk,0.2),sampleClip(idle,0.2),0.5);
  assert.ok(mid.legL && mid.hips);
  const sm=new AnimStateMachine([walk,idle],'idle');
  sm.update(0.1); sm.transition('walk',0.2);
  let pose=sm.update(0.1); assert.ok(pose.legL);
  pose=sm.update(0.2); assert.equal(sm.current,'walk');
  assert.throws(()=>sm.transition('nope'),/unknown clip/);
  const ik=twoBoneIK([0,0,0],[1,0,0],0.8,0.8,[0,-1,0]);
  assert.ok(ik.reached);
  assert.ok(Math.abs(Math.hypot(...ik.elbow)-0.8)<1e-9,'upper length exact');
  const fore=[ik.end[0]-ik.elbow[0],ik.end[1]-ik.elbow[1],ik.end[2]-ik.elbow[2]];
  assert.ok(Math.abs(Math.hypot(...fore)-0.8)<1e-9,'fore length exact');
  assert.ok(ik.elbow[1]<0,'elbow bends toward pole');
  const far=twoBoneIK([0,0,0],[5,0,0],0.8,0.8,[0,-1,0]);
  assert.equal(far.reached,false);
  assert.ok(Math.hypot(...far.end)<=1.6+1e-9,'clamped to reach');
});

test('net: lockstep peers stay identical, desync detected, rollback corrects',()=>{
  type S={x:number[]};
  const step=(s:S,inputs:Map<string,number[]>)=>{
    s.x=s.x.map((v,i)=>v+(inputs.get(i?'b':'a')?.[0]??0));return s;};
  const mk=()=>new LockstepSession<S>(['a','b'],step,{x:[0,0]},0);
  const p1=mk(),p2=mk(),bus=new LoopbackTransport();
  bus.connect(pkt=>{p1.receive(pkt);p2.receive(pkt);});
  for(let t=0;t<30;t++){
    bus.send(p1.submit('a',[1])); bus.send(p2.submit('b',[2]));
    p1.advance();p2.advance();}
  assert.deepEqual(p1.state,{x:[30,60]});
  assert.equal(p1.checksumAt(30),p2.checksumAt(30));
  assert.ok(p1.verifyRemote(30,p2.checksumAt(30)!).match);
  assert.equal(p1.verifyRemote(30,12345).match,false);
  assert.equal(p1.desyncs.length,1);
  // Late corrected input + rollback resimulates deterministically.
  p1.receive({player:'a',tick:26,input:[10]});
  assert.equal(p1.rollback(25),5);
  assert.equal(p1.state.x[0],39); // 25 + 10 + 1+1+1+1
  assert.equal(checksumState({x:[1]}),checksumState({x:[1]}));
});

test('publish: project seals, corrupt rejected, saves round-trip, HTML playable',()=>{
  const p=makeProject({name:'First <Game>',template:'platformer',seed:42,
    world:{seed:42},characters:[{name:'Hero'}],
    voices:{Hero:'voice_aries'},goal:{type:'trigger'}});
  assert.ok(verifyProject(p));
  assert.deepEqual(parseProject(serializeProject(p)).name,'First <Game>');
  const tampered={...p,seed:7};
  assert.equal(verifyProject(tampered),false);
  assert.throws(()=>parseProject(JSON.stringify(tampered)),/checksum/);
  const mem=new Map<string,string>();
  const slots=new SaveSlots({getItem:k=>mem.get(k)??null,
    setItem:(k,v)=>{mem.set(k,v);},removeItem:k=>{mem.delete(k);}});
  slots.save('1',{pos:[3,4],won:false});
  assert.deepEqual(slots.load('1'),{pos:[3,4],won:false});
  assert.equal(slots.load('empty'),null);
  const html=playableHtml(p);
  assert.match(html,/<!doctype html>/i);
  assert.match(html,/First &lt;Game&gt;/,'name escaped');
  assert.match(html,/Goal reached/);
  assert.match(html,/localStorage/);
  assert.ok(!/https?:\/\//.test(html),'zero network dependence');
  const stores=storeChecklists(p);
  assert.ok(stores.web.ready&&stores.itch.ready);
  assert.equal(stores.steam.ready,false);
  assert.ok(stores.quest.needs.some(n=>/headset/.test(n)));
});
