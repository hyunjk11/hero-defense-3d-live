// 🎒 가방 확장 (2026-12-15): 순수 로직 + 서버 장비 액션
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryStore} from '../server/memory-store.mjs';
import {runEconomyOperation} from '../server/economy.mjs';
import * as P from '../src/account/progress.js';
import * as E from '../src/account/equip.js';
import * as SG from '../src/account/storage.js';
const now=1800000000000,iso=new Date(now).toISOString(),user={id:'bag-a',email:'a@example.invalid'};
const rng=(n=7)=>()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
const fixture=save=>new MemoryStore({hd3d_progress:[{user_id:user.id,data:SG.packSave(save),merged:true,updated_at:iso}]});
const saved=db=>P.clean(db.tables.hd3d_progress[0].data);
const rpc=(db,args)=>runEconomyOperation(db,user,{kind:'rpc',name:'hd3d_gear_action',args},{now,random:rng()});
const funded=()=>{const s=P.empty();s.souls=100000;s.mat={steel:10000,crystal:1000};return s;};
test('bag capacity: 40 base, +10 per step, 80 max, key omitted at 0',()=>{
 let s=P.clean({});assert.equal(E.bagCap(s),40);assert.equal('bagX' in s,false);assert.equal(SG.bagMax(),80);assert.equal(SG.BAG_COST.length,E.BAG_STEPS);
 assert.equal(P.clean({bagX:99}).bagX,4);assert.equal('bagX' in P.clean({bagX:-3}),false);
 s=funded();let r;[s,r]=SG.bagExpand(s,'gold');assert.equal(r,'none');
 [s,r]=SG.bagExpand(s,'steel');assert.equal(r,'ok');assert.equal(s.mat.steel,10000-120);assert.equal(E.bagCap(s),50);
 [s,r]=SG.bagExpand(s,'souls');assert.equal(r,'ok');assert.equal(s.souls,100000-900);
 [s]=SG.bagExpand(s,'steel');[s]=SG.bagExpand(s,'steel');assert.equal(E.bagCap(s),80);assert.equal(SG.bagNextCost(s),null);
 const st=s.mat.steel;[s,r]=SG.bagExpand(s,'steel');assert.equal(r,'max');assert.equal(s.mat.steel,st);
 assert.equal(P.clean(JSON.parse(JSON.stringify(s))).bagX,4);
 const poor=P.clean({souls:1,mat:{steel:1,crystal:0}});assert.equal(SG.bagExpand(poor,'steel')[1],'poor');assert.equal(SG.bagExpand(poor,'souls')[1],'poor');assert.equal(E.bagCap(poor),40);
});
test('expanded bag really holds more; merge keeps the larger step',()=>{
 const s=funded();s.inv=Array.from({length:40},(_,i)=>E.makeItem('armor',null,0,rng(i+1)));
 const extra=E.makeItem('armor',null,0,rng(999));
 assert.equal(E.addItems(s,[extra])[0].auto,true);assert.equal(s.inv.length,40);
 SG.bagExpand(s,'steel');assert.equal(E.addItems(s,[E.makeItem('armor',null,0,rng(1000))])[0].auto,false);assert.equal(s.inv.length,41);
 assert.equal(P.clean(JSON.parse(JSON.stringify(s))).inv.length,41);
 assert.equal(P.merge(P.clean({bagX:1}),P.clean({bagX:3})).bagX,3);
});
test('server: expand with item "bag" grows the bag only; storage expand is unchanged; other items rejected',async()=>{
 const db=fixture(funded());
 let r=await rpc(db,{p_id:'bag-expand-1',p_action:'expand',p_item:'bag',p_pay:'steel'});assert.equal(r.data.reason,'ok');
 let s=saved(db);assert.equal(s.bagX,1);assert.equal('storX' in s,false);assert.equal(s.mat.steel,10000-120);
 r=await rpc(db,{p_id:'bag-expand-1',p_action:'expand',p_item:'bag',p_pay:'steel'});assert(r.data.already);assert.equal(saved(db).mat.steel,10000-120);
 r=await rpc(db,{p_id:'stor-expand-1',p_action:'expand',p_pay:'souls'});assert.equal(r.data.reason,'ok');s=saved(db);assert.equal(s.storX,1);assert.equal(s.bagX,1);
 r=await rpc(db,{p_id:'odd-expand-1',p_action:'expand',p_item:'other',p_pay:'steel'});assert.equal(r.data.ok,false);assert.equal(saved(db).mat.steel,10000-120);
 const broke=fixture(P.empty());r=await rpc(broke,{p_id:'bag-expand-2',p_action:'expand',p_item:'bag',p_pay:'steel'});assert.equal(r.data.reason,'poor');assert.equal('bagX' in saved(broke),false);
});
