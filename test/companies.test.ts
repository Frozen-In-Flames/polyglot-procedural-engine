import {test} from 'node:test';
import assert from 'node:assert/strict';
import {COMPANY_AUDIT,rankCompanies,steamDepotManifest,playfabManifest,rojoProject,wechatMiniGameManifest,eosManifest,tabletopSheet,SeasonCalendar,experimentBucket,eloUpdate,zoneSchedule,creatorSplit,validateLocalization,validateQuestGraph,rngAudit,funnelMetrics,crowdWaves} from '../src/companies/index.js';

test('audit covers all 50 companies, ranked by feasibility x usefulness',()=>{
  assert.equal(COMPANY_AUDIT.length,50);
  assert.equal(new Set(COMPANY_AUDIT.map(c=>c.company)).size,50);
  const ranked=rankCompanies();
  assert.equal(ranked[0].feasibility*ranked[0].usefulness,25);
  for(let i=1;i<ranked.length;i++)
    assert.ok(ranked[i-1].feasibility*ranked[i-1].usefulness>=ranked[i].feasibility*ranked[i].usefulness);
  for(const c of COMPANY_AUDIT){assert.ok(c.publicSurface.length>10);assert.ok(c.expectedFeature.length>10);}
});

test('exporters produce manifests and reject bad ids',()=>{
  const g={title:'Ice and Fire',seed:42,version:'1.0.0'};
  assert.equal(steamDepotManifest(g,1000).depots[0].id,1001);
  assert.throws(()=>steamDepotManifest(g,0),/appId/);
  assert.ok(playfabManifest(g,'ABC').services.includes('leaderboards'));
  assert.throws(()=>playfabManifest(g,''),/titleId/);
  const rojo=rojoProject(g);
  assert.equal(rojo.project.name,'ice-and-fire'); assert.match(rojo.entryLuau,/seed = 42/);
  assert.equal(wechatMiniGameManifest(g).packageBudgetMB,4);
  assert.ok(eosManifest(g,'prod').services.includes('lobbies'));
  const sheet=tabletopSheet('Frozen',{STR:16,DEX:10,CHA:8});
  assert.equal(sheet.modifiers.STR,3); assert.equal(sheet.modifiers.CHA,-1);
  assert.throws(()=>tabletopSheet('x',{STR:99}),/range/);
});

test('season calendar rejects overlap; experiment bucket deterministic',()=>{
  const cal=new SeasonCalendar(); cal.add('winter',1,14); cal.add('spring',15,28);
  assert.deepEqual(cal.activeOn(14),['winter']); assert.deepEqual(cal.activeOn(20),['spring']);
  assert.throws(()=>cal.add('clash',10,20),/overlaps/);
  assert.equal(experimentBucket('exp','user1',4),experimentBucket('exp','user1',4));
  const counts=[0,0,0,0];
  for(let i=0;i<4000;i++)counts[experimentBucket('exp','u'+i,4)]++;
  for(const c of counts)assert.ok(c>800&&c<1200,`bucket balanced ${counts}`);
});

test('elo zero-sum; zone shrinks; creator split exact with no debt',()=>{
  const [a,b]=eloUpdate(1500,1500,1); assert.equal(a,1516); assert.equal(b,1484);
  assert.equal(a+b,3000);
  const z=zoneSchedule(1000,5); for(let i=1;i<z.length;i++)assert.ok(z[i]<z[i-1]);
  const s=creatorSplit(10001,70);
  assert.equal(s.creatorCents+s.platformCents,10001); assert.equal(s.debtCents,0);
});

test('localization and quest graph validation catch defects',()=>{
  const ok=validateLocalization({hi:'Hi {name}'},{hi:'Hola {name}'}); assert.equal(ok.ok,true);
  const bad=validateLocalization({hi:'Hi {name}',bye:'Bye'},{hi:'Hola',extra:'x'});
  assert.equal(bad.ok,false); assert.deepEqual(bad.missing,['bye']);
  assert.deepEqual(bad.placeholderMismatch,['hi']);
  const q=validateQuestGraph([{id:'a',next:['b']},{id:'b',next:['c']},{id:'c',next:[]},{id:'lost',next:['nowhere']}],'a');
  assert.equal(q.ok,false); assert.deepEqual(q.unreachable,['lost']); assert.deepEqual(q.dangling,['nowhere']);
  const good=validateQuestGraph([{id:'a',next:['b']},{id:'b',next:[]}],'a'); assert.equal(good.ok,true);
});

test('rng audit passes fair counts, flags loaded counts; funnel and crowd',()=>{
  assert.equal(rngAudit([100,102,98,100,101,99]).fair,true);
  assert.equal(rngAudit([600,10,10,10,10,10]).fair,false);
  const f=funnelMetrics([{name:'install',users:1000},{name:'play',users:500},{name:'finish',users:100}]);
  assert.equal(f[1].fromStart,0.5); assert.equal(f[2].fromPrevious,0.2);
  assert.deepEqual(crowdWaves(250,100),[100,100,50]);
  assert.deepEqual(crowdWaves(0,100),[]);
});
