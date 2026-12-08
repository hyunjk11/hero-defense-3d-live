import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import * as P from '../src/account/progress.js';import * as E from '../src/account/equip.js';
import * as ST from '../src/data/stages.js';import {CLASSES,heroLabel} from '../src/data/heroes.js';
import {CHSET,CH_KEYS,CODEX_RW} from '../src/data/items.js';
import {collectionOdds,optionalCollectionGrade} from '../src/data/hard-collection.js';
import {MORVIA,BOSS_SETS,MORVIA_HEROES} from '../src/data/boss-sets.js';
import {setStatuses,setDefinition} from '../src/account/set-status.js';
import {farmingRoute} from '../src/data/farming-route.js';
import {HELL_MATERIAL,HELL_RELICS,cleanHell,hellOpen} from '../src/data/hell.js';
const ui=new URL('../src/ui/',import.meta.url);
function fixture(features={hardCollection:1}){
 const body={innerHTML:'',querySelector(){return null;}},route={innerHTML:'',textContent:'',scrollIntoView(){}},go={onclick:null},buttons=[];let tip='',save=null,opened=null;const hellGo={onclick:null};
 const deps={HELL_MATERIAL,HELL_RELICS,cleanHell,hellOpen,pauseOnHide:false,codexMemory:{mount(){}},P,E,ST,CLASSES,heroLabel,MORVIA,BOSS_SETS,MORVIA_HEROES,setStatuses,setDefinition,SLOTS:E.SLOTS,STAT:E.STAT,CHSET,CH_KEYS,CODEX_RW,optionalCollectionGrade,farmingRoute,HG:{available:()=>true,viewSave:()=>save,HG:{features}},
  $:id=>id==='codexRoute'?route:id==='codexRouteGo'?go:id==='codexHellGo'?body.innerHTML.includes('id="codexHellGo"')?hellGo:null:body,document:{querySelectorAll:s=>s.endsWith('.cxC')?buttons:[]},Acc:{update(){}},Snd:{play(){}},
  esc:s=>s,iconKey:s=>s,weaponIcon:s=>s,icon:()=>'<i>item</i>',clsN:s=>s,GC:g=>'#fff',card:it=>'card '+it.g,
  showTip:(_b,s)=>tip=s,hideTip(){},closeInv(){},openStageSel(id){opened=id;},openDungeon(){},writeTarget(){return true;}};
 const view=fs.readFileSync(new URL('setview.js',ui),'utf8').replace(/^import .*;[^\r\n]*\r?\n/gm,'').replace(/\bexport /g,'');
 Object.assign(deps,new Function(...Object.keys(deps),view+';return {setCard};')(...Object.values(deps)));
 const source=fs.readFileSync(new URL('codex.js',ui),'utf8').replace(/^import .*;[^\r\n]*\r?\n/gm,'').replace(/\bexport /g,'');
 const {renderCodex}=new Function(...Object.keys(deps),source+';return {renderCodex};')(...Object.values(deps));
 return {hell(s){save=s;buttons.length=0;opened=null;hellGo.onclick=null;renderCodex(s,{ui:{cxTab:'hell'}});if(hellGo.onclick)hellGo.onclick();return {html:body.innerHTML,opened};},render(s,ch){save=s;buttons.length=0;const b={dataset:{ch,row:'mage',g:0,extra:optionalCollectionGrade(ch,0)&&(features.hardCollection||P.codexBits(s,ch,'mage')&1)?'1':'0'},classList:{contains:c=>c==='seen'?!!(P.codexBits(s,ch,'mage')&1):c==='na'&&!(features.hardCollection&&ch<=5)}};buttons.push(b);renderCodex(s,{ui:{cxTab:ch},tipLater(){}});b.onclick();return {html:body.innerHTML,tip};}};
}
test('chapter 3..10 white slots are hidden without changing records or completion rewards',()=>{
 for(const features of [{hardCollection:1},{}])for(const ch of [3,4,5,6,7,8,9,10]){
  const f=fixture(features),s=P.empty();s.codex[ch]=Object.fromEntries(P.codexRows().map(r=>[r,30]));
  for(const owned of [false,true]){if(owned)E.codexAdd(s,E.makeItem('weapon','mage',0,()=>.1,ch));const before=JSON.stringify(s),v=f.render(s,ch);
   assert.match(v.html,new RegExp('data-ch="'+ch+'" data-row="mage" data-g="0"[^>]*>-</button>'));
   assert.doesNotMatch(v.html,/data-extra="1"/);assert.match(v.html,/28\/28/);assert.equal(JSON.stringify(s),before);assert.equal(P.codexState(s,ch).all.done,true);
  }
 }
});
test('chapter 1 and 2 common collection remains visible',()=>{for(const ch of [1,2]){const s=P.empty(),f=fixture();assert.match(f.render(s,ch).html,new RegExp('data-ch="'+ch+'" data-row="mage" data-g="0"[^>]*>\\?</button>'));E.codexAdd(s,E.makeItem('weapon','mage',0,()=>.1,ch));assert.match(f.render(s,ch).html,new RegExp('data-ch="'+ch+'" data-row="mage" data-g="0"[^>]*><span>'));}});
test('existing drop preview keeps high-grade odds separate from additional chapter-specific odds and adds no panel',()=>{
 const source=fs.readFileSync(new URL('stagesel.js',ui),'utf8'),part=source.slice(source.indexOf('function dropHtml'),source.indexOf('let tipT'));
 const render=new Function('E','GRADES','collectionOdds','weaponIcon','iconKey',part+';return dropHtml;')(E,E.GRADES,collectionOdds,()=>'',()=>''),d=P.dropPreview('hard-5-1','mage');
 const old=render(d),now=render(d,2);assert.ok(now.includes(old.slice(0,-6)));assert.match(now,/추가 상자 2개 · 고급 70% · 희귀 30%/);assert.doesNotMatch(old,/추가 상자/);assert.doesNotMatch(now,/<dialog|confirm|panel/i);
});

test('Hell material codex reads server wallet, stays hidden until unlocked, and links the Hell map',{skip:'헬 난이도 제거됨 (2026-12-08)'},()=>{
 const f=fixture(),s=P.empty();
 assert.doesNotMatch(f.hell(s).html,/data-c="hell"/);
 s.growth={hard:{st:{'hard-10-6':1}},hell:{st:{},material:0}};
 assert.match(f.hell(s).html,/균열 결정/);
 assert.match(f.hell(s).html,/미획득/);
 s.growth.hell={st:{'hell-1-1':1},material:4,found:true};
 const read=f.hell(s);assert.match(read.html,/보유 4/);
 assert.equal(read.opened,'hell-1-1');
});
