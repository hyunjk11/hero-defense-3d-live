import test from 'node:test';
import assert from 'node:assert/strict';
import {HELL_VERSION,HELL_CHAPTER,hellWave,hellTerrain,chooseHellSeal,hellMaterialCount,cleanHell,HELL_MATERIAL} from '../src/data/hell.js';
import {stageUnlocked,nextStage} from '../src/data/stages.js';
import {dropPreview} from '../src/account/progress.js';
import {ETYPES} from '../src/data/monsters.js';
import {runEconomyOperation} from '../server/economy.mjs';
import {MemoryStore} from '../server/memory-store.mjs';
import {initialGrowth} from '../src/data/hero-growth.js';
import {empty,clean} from '../src/account/progress.js';

const user={id:'hell-qa',email:'fixture@example.invalid'};
const id=i=>'hell-1-'+i;
function fixture(hard){
 let now=1793600000000;
 const data=clean({...empty(),st:{'10-6':3,'1-1':3},souls:19});
 const db=new MemoryStore({hd3d_progress:[{user_id:user.id,data,updated_at:new Date(now).toISOString()}],hd3d_growth_wallet:[{...initialGrowth(data),user_id:user.id,hard:{version:1,st:hard?{'hard-10-6':1}:{}}}]});
 const rpc=(name,args)=>runEconomyOperation(db,user,{kind:'rpc',name:'hd3d_growth_'+name,args},{now,random:()=>.3}).then(r=>r.data);
 const start=(stage,token,extra={})=>rpc('start',{p_id:token,p_mode:'campaign',p_stage:stage,p_hero:'mage',p_partner:'archer',p_partyVersion:1,p_hellVersion:HELL_VERSION,...extra});
 const settle=(token,extra={})=>rpc('progress',{p_token:token,p_completed:10,p_win:true,p_finish:true,p_stars:2,p_bossKills:[10],...extra});
 return {db,rpc,start,settle,tick:()=>now+=90000};
}
test('six authored maps with legal dual routes, build pockets, and a real enemy for every slot',()=>{
 assert.equal(HELL_CHAPTER.stages.length,6);
 const seen=new Set();
 for(const s of HELL_CHAPTER.stages){
  const map=hellTerrain(s);assert(!seen.has(s.seed));seen.add(s.seed);
  for(const p of s.seals)assert.equal(map.get(p.join(',')),'seal');
  for(const spawn of s.spawns){
   const found=new Set([spawn.join(',')]),queue=[spawn];
   while(queue.length){const [x,y]=queue.shift();for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const c=[x+dx,y+dy],k=c.join(',');if(!found.has(k)&&map.get(k)==='route'){found.add(k);queue.push(c);}
   }}
   assert(found.has(s.core.join(',')),s.id);
  }
  for(let w=1;w<=10;w++){
   const q=hellWave(s,w);assert(q.length>8);
   for(const e of q)assert(ETYPES[e.type]&&[0,1].includes(e.lane));
   assert.equal(q.filter(e=>ETYPES[e.type].boss).length,w===10?1:0);
   if(w>=4)assert.equal(new Set(q.map(e=>e.lane)).size,2);
   const a=hellWave(s,w,0),b=hellWave(s,w,1);
   assert.deepEqual(a.filter(e=>e.group!=='reinforcement'),b.filter(e=>e.group!=='reinforcement'));
   assert(a.filter(e=>e.group==='reinforcement').every(e=>e.lane===1));
   assert(b.filter(e=>e.group==='reinforcement').every(e=>e.lane===0));
  }
  const state={seal:-1};assert(!chooseHellSeal(state,s,s.sealWave-2,0));
  assert(chooseHellSeal(state,s,s.sealWave-1,1));assert(!chooseHellSeal(state,s,s.sealWave-1,0));
 }
});
test('Hell remains locked without Hard 10-6; require party, validate boss and settle once with no Hard/Normal clear mutations',async()=>{
 const locked=fixture(false);assert.equal((await locked.start(id(1),'locked-first')).reason,'locked');
 const f=fixture(true);
 assert.equal((await f.rpc('status',{})).features.hell,HELL_VERSION);
 assert.equal((await f.start(id(2),'locked-second')).reason,'locked');
 assert.equal((await f.start(id(1),'missing-party',{p_partner:undefined})).reason,'invalid_party');
 const old=structuredClone(f.db.tables.hd3d_progress[0].data.st);
 for(let i=1;i<=6;i++){
  const token='hell-first-'+i;
  const begin=await f.start(id(i),token);assert(begin.ok,JSON.stringify(begin));assert.deepEqual(begin.party,['mage','archer']);
  assert.equal((await f.settle(token)).reason,'too_fast');f.tick();
  assert.equal((await f.settle(token,{p_bossKills:[]})).reason,'invalid');
  const r=await f.settle(token);assert(r.ok&&r.hardSaved,JSON.stringify(r));
  assert.equal(r.hardReward.chests,0); assert.equal(r.hardReward.hellMaterial,4); assert.equal(r.growth.hell.material,i*4); assert.equal(r.growth.hell.found,true);assert.equal(r.hardReward.skin,i===1?'rift-tower':undefined);
  assert.equal(r.growth.hell.st[id(i)],2);assert.deepEqual(r.growth.hard.st,{'hard-10-6':1});
  const save={...f.db.tables.hd3d_progress[0].data,growth:r.growth};
  assert.deepEqual(save.st,old);assert.deepEqual(save.chests,[]);
  assert.equal(nextStage(save,id(i)),i===6?null:id(i+1));
  if(i<6)assert(stageUnlocked(save,id(i+1)));
  const once=structuredClone(f.db.tables);
  assert.equal((await f.settle(token)).already,true);assert.deepEqual(f.db.tables,once);
 }
 const repeat=await f.start(id(1),'hell-repeat');assert(repeat.ok&&repeat.repeat);f.tick();
 const again=await f.settle('hell-repeat');assert.equal(again.hardReward.chests,0); assert.equal(again.hardReward.hellMaterial,2); assert.equal(again.growth.hell.material,26);assert.equal(again.hardReward.skin,undefined);
 const abort=await f.start(id(1),'hell-defeat');assert(abort.ok);f.tick();
 const loss=await f.settle('hell-defeat',{p_completed:2,p_win:false,p_bossKills:[]});assert(loss.ok);assert.equal(loss.hardReward.chests,0);assert.equal(loss.growth.hell.material,26);
});


test('Hell source has a separate collectible material; legacy records keep their achievements',()=>{
 for(const st of HELL_CHAPTER.stages){
  assert.equal(dropPreview(st.id,'mage'),null);
  assert.equal(hellMaterialCount(st,10,true,true),4);
  assert.equal(hellMaterialCount(st,10,true,false),2);
  assert.equal(hellMaterialCount(st,9,true,true),0);
 }
 assert.equal(HELL_MATERIAL.name,'균열 결정');
 assert.deepEqual(cleanHell({st:{'hell-1-1':3}}),{st:{'hell-1-1':3},material:0,found:false});
 assert.equal(cleanHell({material:0,found:true}).found,true);
 assert.equal(cleanHell({material:-1}).material,0);
});

test('In-flight version-1 contract gets its legacy receipt without signing up new legacy runs',async()=>{
 const f=fixture(true),token='hell-admitted-v1';
 assert.equal((await f.start(id(1),'legacy-new-run',{p_hellVersion:1})).reason,'invalid');
 assert((await f.start(id(1),token)).ok);
 delete f.db.tables.hd3d_growth_runs[0].hellVersion;
 assert((await f.start(id(1),token,{p_hellVersion:1})).ok);
 f.tick();
 const result=await f.settle(token);
 assert(result.ok);assert.equal(result.hardReward.chests,2);
 assert.equal(result.growth.hell.material,0);
 assert.equal(f.db.tables.hd3d_progress[0].data.chests.length,2);
});
