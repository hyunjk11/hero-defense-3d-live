import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {HELL_MATERIAL} from '../src/data/hell.js';
const txt=readFileSync(new URL('../src/ui/help.js',import.meta.url),'utf8').replace(/^import .+;\s*$/gm,'').replace(/\bexport\s+/g,'');
const index=readFileSync(new URL('../index.html',import.meta.url),'utf8');
function fixture(pauseOnHide=false,screen='town'){
  const nodes=new Map();let focused='',esc=null,keydown=null;
  function node(id) {
    const attrs={};const classes=new Set(['hidden']);
    const e={id,attrs,sets:classes,onclick:null,isConnected:true,closest(){return null;},setAttribute(k,v){attrs[k]=v;},
      focus(){focused=id;},classList:{contains:x=>classes.has(x),add:x=>classes.add(x),remove:x=>classes.delete(x)}};
    Object.defineProperty(e,'className',{set(s){classes.clear();s.split(' ').forEach(x=>classes.add(x));}});
    nodes.set(id,e);return e;
  }
  const guide=node('twGuide'), close=node('khClose');const body={appendChild(x){nodes.set(x.id,x);}};
  const document={body,activeElement:guide,createElement:()=>node('pending')};
  const G={screen};
  const deps={document,G,pauseOnHide,HELL_MATERIAL,towerVisible:()=>false,$:(x)=>nodes.get(x),typing:()=>false,
    escLayer:(_n,_z,open,close)=>esc={open,close},addEventListener:(_event,cb)=>keydown=cb};
  new Function(...Object.keys(deps),txt)(...Object.values(deps));
  return {guide,close,G,panel:()=>nodes.get('keyHelp'),esc:()=>esc,key:(s)=>keydown({key:s,preventDefault(){}}),focus:()=>focused};
}
test('PC town guide opens on demand near existing controls, closes on Escape and restores focus',()=>{
 assert.match(index,/<button id="twGuide"[^>]+>설명서<\/button>/);
 const x=fixture();assert.equal(x.guide.sets.has('hidden'),false);assert.equal(x.esc().open(),false);x.guide.onclick();
 assert.equal(x.esc().open(),true);assert.match(x.panel().innerHTML,/aria-modal="true"/);
 for(const copy of ['출정','전투','성장','헬 1장','균열 결정'])assert(x.panel().innerHTML.includes(copy));
 assert.equal(x.guide.attrs['aria-expanded'],'true');assert.equal(x.focus(),'khClose');
 let trapped=false;x.panel().onkeydown({key:'Tab',preventDefault(){trapped=true;},stopPropagation(){}});
 assert(trapped);x.esc().close();assert.equal(x.guide.attrs['aria-expanded'],'false');assert.equal(x.focus(),'twGuide');
});
test('existing H shortcut shows the keyboard table, and PC guide is not reachable outside town or in mobile',()=>{
 const x=fixture();x.key('h');assert.match(x.panel().innerHTML,/단축키 안내/);assert.doesNotMatch(x.panel().innerHTML,/헬 1장/);x.key('h');assert(!x.esc().open());
 for(const y of [fixture(true),fixture(false,'game')]){y.guide.onclick?.();assert(!y.esc().open());}
});
test('close button and outside click close the guide; content click does not',()=>{
 const x=fixture();x.guide.onclick();x.panel().onclick({target:{}});assert(x.esc().open());
 x.panel().onclick({target:x.panel()});assert(!x.esc().open());
 x.guide.onclick();x.close.onclick();assert(!x.esc().open());
});
