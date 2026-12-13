import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolvePrefab,runModifiers,SignalBus,evalLogic,selectClusters,AdaptiveResolution,predictPose,npcActivity,VirtueLedger,emergenceStep,StrandBoard,planShots,seedShareCode,parseSeedShareCode,warpedField} from '../src/innovators/index.js';

test('prefab variant overrides by path, base unmutated; modifier stack non-destructive',()=>{
  const base={name:'house',props:{color:'red'},children:[{name:'door',props:{open:false}}]};
  const out=resolvePrefab({base,overrides:{house:{color:'blue'},'house/door':{open:true}}});
  assert.equal(out.props.color,'blue'); assert.equal(out.children![0].props.open,true);
  assert.equal(base.props.color,'red');
  const r=runModifiers(2,[{name:'double',enabled:true,apply:v=>v*2},{name:'off',enabled:false,apply:v=>v+100},{name:'inc',enabled:true,apply:v=>v+1}]);
  assert.equal(r,5);
});

test('signals emit and unsubscribe',()=>{
  const bus=new SignalBus(); let seen=0;
  const off=bus.on('goal',()=>seen++);
  assert.equal(bus.emit('goal'),1); off(); assert.equal(bus.emit('goal'),0); assert.equal(seen,1);
});

test('visual logic graph evaluates, cycle rejected',()=>{
  const out=evalLogic([
    {id:'hp',op:'input'},{id:'ten',op:'const',value:10},
    {id:'alive',op:'gt',inputs:['hp','ten']},
    {id:'speed',op:'select',inputs:['alive','ten','hp']}],{hp:20});
  assert.equal(out.alive,1); assert.equal(out.speed,10);
  assert.throws(()=>evalLogic([{id:'a',op:'add',inputs:['b']},{id:'b',op:'add',inputs:['a']}],{}),/cycle/);
});

test('cluster LOD respects error and triangle budget',()=>{
  const clusters=Array.from({length:50},(_,i)=>({id:'c'+i,center:[i*10,0,0] as [number,number,number],radius:2,triangles:1000,error:0.05}));
  const sel=selectClusters(clusters,[0,0,0],8,5000);
  assert.ok(sel.triangles<=5000); assert.ok(sel.ids.length>=1);
});

test('adaptive resolution drops under load, recovers with headroom; pose prediction clamped',()=>{
  const ar=new AdaptiveResolution(11.1);
  const dropped=ar.update(22.2); assert.ok(dropped<0.6);
  let s=dropped; for(let i=0;i<20;i++)s=ar.update(5);
  assert.ok(s>dropped);
  const p=predictPose({pos:[0,0,0],vel:[10,0,0],yaw:0,yawRate:2},1);
  assert.equal(p.pos[0],0.5,'dt clamped to 50ms horizon'); assert.ok(Math.abs(p.yaw-0.1)<1e-9);
});

test('NPC schedule wraps midnight; virtue clamps',()=>{
  const sched=[{fromHour:7,activity:'work',place:'forge'},{fromHour:19,activity:'tavern',place:'inn'},{fromHour:23,activity:'sleep',place:'home'}];
  assert.equal(npcActivity(sched,8).activity,'work');
  assert.equal(npcActivity(sched,3).activity,'sleep');
  const v=new VirtueLedger(); v.record('honesty',150); assert.equal(v.get('honesty'),100);
});

test('emergence is deterministic and glider translates',()=>{
  let g=new Array(100).fill(0);
  const set=(x:number,y:number)=>g[y*10+x]=1;
  set(1,0);set(2,1);set(0,2);set(1,2);set(2,2);
  const g0=[...g];
  for(let i=0;i<4;i++)g=emergenceStep(g,10,10);
  // glider period 4: same shape shifted (+1,+1)
  const expected=new Array(100).fill(0);
  for(let y=0;y<10;y++)for(let x=0;x<10;x++)if(g0[y*10+x])expected[((y+1)%10)*10+((x+1)%10)]=1;
  assert.deepEqual(g,expected);
});

test('strand board nearby sorted by likes; shots ordered wide to close',()=>{
  const b=new StrandBoard();
  b.post({id:'1',at:[1,0,0],text:'bridge here',likes:3,author:'a'});
  b.post({id:'2',at:[2,0,0],text:'careful',likes:9,author:'b'});
  b.post({id:'3',at:[100,0,0],text:'far',likes:99,author:'c'});
  assert.deepEqual(b.nearby([0,0,0],5).map(m=>m.id),['2','1']);
  const shots=planShots([0,1.7,0],0);
  assert.deepEqual(shots.map(s=>s.kind),['wide','medium','close']);
  const dist=(s:typeof shots[0])=>Math.hypot(s.camera[0],s.camera[1]-1.7,s.camera[2]);
  assert.ok(dist(shots[0])>dist(shots[1])&&dist(shots[1])>dist(shots[2]));
});

test('seed share codes round-trip and reject tampering',()=>{
  for(const seed of [0,1,42,123456789,4294967295]){
    assert.equal(parseSeedShareCode(seedShareCode(seed)),seed>>>0);
  }
  const code=seedShareCode(42);
  const tampered=code.slice(0,-1)+(code.endsWith('0')?'1':'0');
  assert.equal(parseSeedShareCode(tampered),null);
  assert.equal(parseSeedShareCode('nonsense'),null);
});

test('warped field deterministic, bounded, varies',()=>{
  assert.equal(warpedField(1.3,2.7,7),warpedField(1.3,2.7,7));
  let min=1,max=-1;
  for(let x=0;x<20;x++)for(let y=0;y<20;y++){const v=warpedField(x*0.35,y*0.35,3);min=Math.min(min,v);max=Math.max(max,v);}
  assert.ok(min>=-1&&max<=1); assert.ok(max-min>0.8,'field actually varies');
});
