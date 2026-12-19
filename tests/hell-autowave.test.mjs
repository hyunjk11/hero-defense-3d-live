import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import {hellSealPending} from '../src/data/hell.js';
const source=readFileSync(new URL('../src/ui/autowave.js',import.meta.url),'utf8')
  .replace(/^import .+;\s*$/gm,'').replace(/\bexport\s+/g,'')
  +'\nthis.update=updAutoWave;';
function load({auto=true,instant=true,hell=true,wave=5,seal=-1}={}){
  const G={phase:'build',wave,t:12,coreHp:30,hellFront:{seal}}, button={dataset:{}}, calls=[];
  const keys={hd3d_live_autoWave:auto?'1':'0',hd3d_live_autoWaveInstant:instant?'1':'0'};
  const sandbox={$:id=>id==='startWave'?button:null,G,STAGE:{hell,sealWave:6,waves:10},startWave:x=>{calls.push(x);G.wave++;G.phase='wave';},hellSealPending,localStorage:{getItem:k=>keys[k]}};
  vm.runInNewContext(source,sandbox);
  return {G,button,calls,update:sandbox.update};
}
test('unselected Hell seal allows 15 seconds even in instant mode, then starts without a choice',()=>{
 const x=load();x.update();assert.equal(x.button.dataset.auto,'15');assert.equal(x.calls.length,0);
 x.G.t=26.99;x.update();assert.equal(x.calls.length,0);x.G.t=27;x.update();assert.equal(x.calls.length,1);assert.equal(x.G.wave,6);x.update();assert.equal(x.calls.length,1);
});
test('activating a seal lets instant mode continue without waiting; default timer is unchanged',()=>{
 const x=load();x.update();x.G.hellFront.seal=0;x.update(123);assert.equal(x.calls.length,0);x.update();assert.deepEqual(x.calls,[123]);
 const y=load({instant:false,seal:1});y.update();assert.equal(y.calls.length,0);y.G.t+=15;y.update();assert.equal(y.calls.length,1);
});
test('first setup, paused states, disabled auto, and normal instant rules unchanged',()=>{
 for(const x of [load({wave:0}),load({auto:false}),load({wave:10})]){x.update(42);assert.equal(x.calls.length,0);}
 const x=load({hell:false});x.update(42);assert.equal(x.calls.length,0);x.update();assert.deepEqual(x.calls,[42]);const y=load();y.G.paused=true;y.update();assert.equal(y.G.autoWaveAt,undefined);
});
