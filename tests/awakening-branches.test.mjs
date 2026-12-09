import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../src/data/awakening.js';
import { ADV } from '../src/data/advance.js';
import { ADV_E } from '../src/data/hero-e.js';
import { awakeningESpec } from '../src/heroes/awakening-e.js';

test('every advancement branch can awaken and gets a stronger named E',()=>{
 for(const [hero,bs] of Object.entries(ADV))for(const b of Object.keys(bs)){
  assert.equal(A.awakeningSupported(hero,{b}),true,hero+'/'+b);
  const name=A.awakeningSkillName(hero,b);assert.ok(name,hero+'/'+b);
  const base=ADV_E[hero][b],up=awakeningESpec({awakeningLevel:3},base);
  assert.equal(up.awakening,true);assert.equal(up.n,name);
  for(const k of ['mul','ticks','width','radius','reachMul','knockBase'])if(up[k]!==undefined&&base[k]!==undefined)assert.ok(up[k]>=base[k],hero+'/'+b+' '+k);
  assert.equal(awakeningESpec({awakeningLevel:3,awakeningUseE:false},base),base);
  assert.equal(awakeningESpec({awakeningLevel:null},base),base);
 }
 assert.equal(A.awakeningSupported('archer',null),false);
 assert.equal(A.awakeningSupported('gunner',{b:'nope'}),false);
 assert.equal(A.awakeningSkillName('gunner','hawk'),null);
});
test('awakening level belongs to the hero and survives a branch switch',()=>{
 const g={awakening:A.cleanAwakening({archer:4,warrior:9,bogus:1})};
 assert.deepEqual(g.awakening,{archer:4,warrior:9});
 assert.equal(A.awakeningLevel(g,'warrior',{b:'paladin'}),9);
 assert.equal(A.awakeningLevel(g,'warrior',{b:'berserk'}),9);
 assert.equal(A.awakeningLevel(g,'archer','wind'),4);
 assert.equal(A.awakeningLevel(g,'archer',undefined),null);
});
