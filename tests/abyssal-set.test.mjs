import assert from 'node:assert/strict';
import * as E from '../src/account/equip.js';
import * as P from '../src/account/progress.js';
import * as RI from '../src/account/rewarditems.js';
import {ABYSSAL,ABYSSAL_STAR,abyssalSpec,abyssalRoll,MORVIA} from '../src/data/boss-sets.js';
import {setStatuses,setsForItems} from '../src/account/set-status.js';
import {abyssalStar} from '../src/data/abyssal-set.js';

import {packItem,unpackItem} from '../src/account/storpack.js';
globalThis.location={search:''};const {card}=await import('../src/ui/itemview.js');const {setCard}=await import('../src/ui/setview.js');
const save=P.empty();
for(const s of ['weapon','armor','acc']){const spec=abyssalSpec(s,'mage');assert.ok(RI.validItem(spec));const it=E.makeItem(s,'mage',4,RI.seeded(s),'abyssal');save.inv.push(it);E.equip(save,'mage',it.id);assert.equal(it.set,'abyssal');assert.ok(it.n);assert.deepEqual(E.cleanItem(unpackItem(packItem(it)),P.HEROES),E.cleanItem(it,P.HEROES));assert.match(card(it),/별의 동행/);}
assert.equal(ABYSSAL.grade,4);assert.equal(MORVIA.grade,3);
assert.equal(abyssalRoll('mage',()=>0).s,'weapon');assert.equal(abyssalRoll('mage',()=>.5).s,'armor');assert.equal(abyssalRoll('mage',()=>.999).s,'acc');
assert.ok(!RI.validItem({...abyssalSpec('armor'),g:3}));assert.ok(!RI.validItem({...abyssalSpec('weapon','mage'),h:'mechanic'}));
const state=setStatuses(save,'mage').find(s=>s.key==='abyssal');assert.equal(state.count,3);assert.ok(state.tiers.every(t=>t.active));assert.match(setCard(state),/별의 동행/);
const hero={equippedSets:setsForItems(save.inv,'mage'),dead:0,g:{position:{x:0,z:0}}};
const e=(x,dead=0)=>({dead,E:{fly:false},g:{position:{x,z:0}}});const enemies=[e(1),e(2),e(3),e(3.9),e(4.5),e(5),e(9),e(0,1)];
// 1.2초마다 가장 가까운 적 1명, 10번째에 심연 유성 (그 적 둘레 반경 3, 최대 5명)
assert.equal(abyssalStar(hero,enemies,0,.5),null);assert.equal(abyssalStar(hero,enemies,.5,.5),null);
let shot=abyssalStar(hero,enemies,1.2,.2);assert.equal(shot.bolt,enemies[0]);assert.equal(shot.meteor,null);assert.equal(hero.abyssalState.gauge,1);
assert.equal(abyssalStar(hero,enemies,1.3,.1),null,'no second bolt inside the interval');
for(let i=2;i<ABYSSAL_STAR.gauge;i++){shot=abyssalStar(hero,enemies,i*1.2,1.2);assert.equal(shot.meteor,null);}
shot=abyssalStar(hero,enemies,12,1.2);assert.deepEqual(shot.meteor,enemies.slice(0,4));assert.equal(abyssalStar({...hero,abyssalState:{t:0,gauge:9}},[e(1),e(1.1),e(1.2),e(1.3),e(1.4),e(1.5),e(1.6)],12,1.2).meteor.length,ABYSSAL_STAR.max);assert.equal(hero.abyssalState.gauge,0);
assert.equal(abyssalStar(hero,[e(8)],14,1.2),null,'out of range: the star waits and keeps its gauge');assert.equal(hero.abyssalState.gauge,0);
hero.dead=1;assert.equal(abyssalStar(hero,enemies,20,1.2),null);assert.equal(hero.abyssalState,null);
E.unequip(save,'mage','armor');hero.dead=0;hero.equippedSets=setsForItems(E.equippedItems(save,'mage'),'mage');assert.equal(abyssalStar(hero,enemies,30,5),null);assert.equal(hero.abyssalState,null);
const r={items:[abyssalSpec('armor')]};const mailed=P.applyMail(P.empty(),901,r)[0];assert.equal(mailed.chests[0].it.set,'abyssal');assert.deepEqual(P.applyMail(mailed,901,r)[0],P.clean(mailed));E.openChests(mailed,1);assert.equal(mailed.inv[0].set,'abyssal');
console.log('abyssal set: 3 slots, validation, storage, mail replay, active UI, following star bolts and gauge meteor passed');

const {fixture}=await import('./support/advance-e-runtime.mjs');
for(const cls of ['warrior','mage','archer','gunner','fighter']){
 const f=fixture(cls,null);f.hero.equippedSets=[{key:'abyssal',tiers:[{pieces:3,active:true}]}];const t=f.target(0,2);f.target(1,2);f.target(1.5,2);f.target(1.8,2);
 f.hero.lsk=null;f.tick(1.25);assert.equal(f.hits.length,1,cls+' star bolt without a basic attack');assert.equal(f.hits[0].loss,20);assert.equal(f.hits[0].target,t.id);
 f.tick(1.2*(ABYSSAL_STAR.gauge-1));const meteor=f.hits.filter(h=>h.loss===200);
 assert.equal(f.hits.filter(h=>h.loss===20).length,ABYSSAL_STAR.gauge);assert.equal(meteor.length,4);assert.equal(f.G.legendN.abyssalStar,1);assert.equal(f.FX.length,0,'no persistent FX timers');
 for(let i=0;i<5;i++)f.api.legendProc(t,{mode:'melee'});assert.equal(f.hits.length,ABYSSAL_STAR.gauge+4,'basic attacks no longer trigger the set');
}
console.log('abyssal live combat module: five hero classes the star attacks on its own and the meteor hits everyone nearby');
