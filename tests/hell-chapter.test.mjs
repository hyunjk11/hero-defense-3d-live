import test from 'node:test';
import assert from 'node:assert/strict';
import {HELL_VERSION,HELL_CHAPTER,HELL_CHAPTERS,HELL_ORDER,hellPressureLane,hellReopenStep,hellReopenWave,activateHellRelic,absorbHellWard,hellWave,hellTerrain,chooseHellSeal,hellMaterialCount,cleanHell,HELL_MATERIAL} from '../src/data/hell.js';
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
test('eighteen authored maps with legal dual routes, build pockets, and a real enemy for every slot',()=>{
 assert.deepEqual(HELL_CHAPTERS.map(c=>c.stages.length),[6,6,6]);
 assert.equal(HELL_ORDER.length,18);
 const seen=new Set();
 for(const s of HELL_ORDER){
  const map=hellTerrain(s);assert(!seen.has(s.seed));seen.add(s.seed);
  for(const p of s.seals)assert.equal(map.get(p.join(',')),'seal');
  for(const spawn of s.spawns){
   const found=new Set([spawn.join(',')]),queue=[spawn];
   while(queue.length){const [x,y]=queue.shift();for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const c=[x+dx,y+dy],k=c.join(',');if(!found.has(k)&&map.get(k)==='route'){found.add(k);queue.push(c);}
   }}
   assert(found.has(s.core.join(',')),s.id);
  }
  for(let w=1;w<=s.waves;w++){
   const q=hellWave(s,w);assert(q.length>8);
   for(const e of q)assert(ETYPES[e.type]&&[0,1].includes(e.lane));
   assert.equal(q.filter(e=>ETYPES[e.type].boss).length,w===s.waves?1:0);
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
test('Hell remains locked without Hard 10-6; require party, validate boss and settle once with no Hard/Normal clear mutations',{skip:'헬 난이도 제거됨 (2026-12-08)'},async()=>{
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
  assert.equal(nextStage(save,id(i)),i===6?'hell-2-1':id(i+1));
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

test('In-flight version-1 contract gets its legacy receipt without signing up new legacy runs',{skip:'헬 난이도 제거됨 (2026-12-08)'},async()=>{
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

test('three chapters unlock consecutively; new rewards and relics are atomic, scoped and persistent',{skip:'헬 난이도 제거됨 (2026-12-08)'},async()=>{
 const f=fixture(true);const wallet=()=>f.db.tables.hd3d_growth_wallet[0];
 const action=(act,item,id,ex={})=>f.rpc('hell_relic',{p_action:act,p_relic:item,p_revision:wallet().rev,p_id:id,...ex});
 const attempts=[];
 assert.equal((await action('craft','ward','trilogy-lock')).reason,'locked');
 assert.equal((await f.start('hell-2-1','trilogy-locked')).reason,'locked');
 assert.equal((await f.start('hell-2-1','legacy-v2-ch2',{p_hellVersion:2})).reason,'invalid');
 assert((await f.start('hell-1-1','legacy-v2-ch1',{p_hellVersion:2})).ok);
 const originalProgress=structuredClone(f.db.tables.hd3d_progress);
 for(const [i,s] of HELL_ORDER.entries()){
   const token='trilogy-stage-'+i, before=wallet().hell?.material||0;
   if(i<HELL_ORDER.length-1)assert.equal((await f.start(HELL_ORDER[i+1].id,'early-stage-'+i)).reason,'locked');
   const start=await f.start(s.id,token);assert(start.ok,JSON.stringify(start));attempts.push(start.hellRelic??null);
   f.tick();
   assert.equal((await f.settle(token,{p_completed:s.waves,p_bossKills:[s.waves-1]})).reason,'invalid');
   const finish=await f.settle(token,{p_completed:s.waves,p_bossKills:[s.waves]});
   assert(finish.ok,JSON.stringify(finish));assert.equal(finish.hardReward.hellMaterial,4);
   assert.equal(finish.hardReward.skin,i===0?'rift-tower':undefined);
   assert.equal(wallet().hell.material,before+4);
   if(i===5){
     const rev=wallet().rev;
     const craft=await action('craft','ward','trilogy-craft-ward');assert(craft.ok);
     assert.equal(craft.growth.hell.material,8);assert.equal(craft.growth.hell.relics.equipped,'ward');
     assert.equal((await action('craft','ward','trilogy-craft-ward',{p_revision:rev})).already,true);
     assert.equal((await action('equip','ward','trilogy-craft-ward',{p_revision:rev})).reason,'id_reused');
     assert.equal((await action('craft','mend','trilogy-stale',{p_revision:rev})).reason,'conflict');
     assert.equal((await action('craft','mend','trilogy-poor')).reason,'material');
     assert.equal((await action('equip','mend','trilogy-not-owned')).reason,'not_owned');
   }
   if(i===11){
     assert((await action('craft','mend','trilogy-craft-mend')).ok);
     assert((await action('equip','mend','trilogy-equip-mend')).ok);
     assert.equal((await f.start(s.id,token)).hellRelic,'ward');
   }
 }
 assert.deepEqual(attempts,[...Array(6).fill(null),...Array(6).fill('ward'),...Array(6).fill('mend')]);
 assert.equal(nextStage({growth:wallet()},'hell-3-6'),null);
 assert.equal(Object.keys(wallet().hell.st).length,18);
 assert.equal(wallet().hell.material,40);
 assert.deepEqual(f.db.tables.hd3d_progress,originalProgress);
 assert.equal((await f.rpc('status',{})).growth.hell.relics.equipped,'mend');
 assert.equal((await action('craft','core','trilogy-craft-core')).growth.hell.material,20);
 assert.equal((await action('equip','core','trilogy-equip-core')).growth.hell.relics.equipped,'core');
});

test('chapter 2 pressure rotates and only chapter 3 final boss can reopen a portal',()=>{
 const s=HELL_STAGES_LOCAL('hell-2-1');
 assert.notEqual(hellPressureLane(s,3),hellPressureLane(s,1));
 for(const n of [1,3,5,7]){const q=hellWave(s,n).filter(e=>e.group==='main');assert(q.filter(e=>e.lane===hellPressureLane(s,n)).length>q.length*.72);}
 const boss={hp:61,max:100},last=HELL_ORDER.at(-1),h={seal:1};
 assert.equal(hellReopenStep(h,s,0,boss,0),null);
 assert.equal(hellReopenStep(h,last,0,boss,0),null); boss.hp=60;
 assert.equal(hellReopenStep(h,last,1,boss,0),'open');assert.equal(h.reopen.lane,1);
 assert.equal(hellReopenStep(h,last,9,boss,.7),'sealed');
 assert.equal(hellReopenStep(h,last,12,boss,0),null);
 const fail={seal:0};assert.equal(hellReopenStep(fail,last,1,boss,0),'open');
 assert.equal(hellReopenStep(fail,last,10,boss,.69),'spawn');
 assert(hellReopenWave(last,0).length===8&&hellReopenWave(last,0).every(e=>e.lane===0&&ETYPES[e.type]));
});
function HELL_STAGES_LOCAL(id){return HELL_ORDER.find(s=>s.id===id);}

test('relic effects are Hell-only, range limited, timed, and do not stack or exceed HP',()=>{
 const t=(x,hp)=>({max:100,hp,anchor:{position:{x,z:0}},hb:{set(v){this.ratio=v;}}});
 const close=t(4,80),far=t(5,80),s={towers:[close,far],coreHp:900,coreMax:1000,stage:HELL_ORDER[0]};
 const at={x:0,z:0};
 assert.deepEqual(activateHellRelic(s,'ward',at,5),[close]);
 assert.equal(absorbHellWard(close,10,7),0);assert.equal(close.hellShield,25);
 assert.equal(absorbHellWard(close,40,11),15);assert.equal(absorbHellWard(far,40,11),40);
 activateHellRelic(s,'ward',at,5);activateHellRelic(s,'ward',at,5);assert.equal(close.hellShield,35);
 assert.equal(absorbHellWard(close,40,23),40);
 activateHellRelic(s,'mend',at,0);assert.equal(close.hp,100);assert.equal(close.hb.ratio,1);assert.equal(far.hp,80);
 activateHellRelic(s,'core',at,0);assert.equal(s.coreHp,1000);
 s.stage={hell:false};s.coreHp=50;activateHellRelic(s,'core',at,0);assert.equal(s.coreHp,50);
});

test('Hell difficulty is removed: no Hell stage ever unlocks',()=>{
 const save={growth:{hard:{st:{'hard-10-6':3}},hell:{st:Object.fromEntries(HELL_ORDER.map(x=>[x.id,3]))}}};
 for(const s of HELL_ORDER)assert.equal(stageUnlocked(save,s.id),false,s.id);
});
