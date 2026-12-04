// Windows Edge / Chromium integration against a loopback-only in-memory account.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {createReadStream,mkdtempSync,readFileSync,statSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createInterface} from 'node:readline';
const cwd=process.cwd(), browser=process.argv[2], out=process.argv[3]||cwd;
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const fixture=spawn(process.execPath,['tests/hell-fixture-server.mjs'],{cwd,stdio:['pipe','pipe','inherit']});
const queue=[];
createInterface({input:fixture.stdout}).on('line',l=>{try{queue.shift()?.(JSON.parse(l));}catch{fixture.kill();}});
const rpc=body=>new Promise(resolve=>{queue.push(resolve);fixture.stdin.write(JSON.stringify(body)+'\n');});
const mime={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html; charset=utf-8','.css':'text/css','.wasm':'application/wasm','.glb':'model/gltf-binary','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.mp3':'audio/mpeg','.ogg':'audio/ogg'};
const server=createServer(async (req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1:8990');
  if(url.pathname==='/__hell_api'){
    try{let data='';for await(const x of req)data+=x;const r=await rpc(JSON.parse(data));res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(r));}catch{res.writeHead(500).end();}
    return;
  }
  const file=path.resolve(cwd,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
  try{if(!file.startsWith(cwd+path.sep)||!statSync(file).isFile())throw Error();res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});createReadStream(file).pipe(res);}catch{res.writeHead(404).end();}
});
await new Promise((r,j)=>server.once('error',j).listen(8990,'127.0.0.1',r));
const base='http://127.0.0.1:8990/';
const profile=mkdtempSync(path.join(tmpdir(),'hd3d-hell-qa-'));
const p=spawn(browser,['--headless=new','--disable-background-networking','--no-first-run','--no-default-browser-check','--window-size=1400,900','--remote-debugging-port=0','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio','--user-data-dir='+profile,'about:blank'],{stdio:'ignore',windowsHide:true});
const errors=[];
let ws;
async function until(fn,ms=240000){const end=Date.now()+ms;let last;do{try{last=await fn();if(last)return last;}catch{}await delay(200);}while(Date.now()<end);throw Error('Timeout '+fn.toString().slice(0,230)+' last='+JSON.stringify(last)+' errors='+JSON.stringify(errors));}
try{
 const found=await until(async()=>{const port=readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split(/\r?\n/)[0];const j=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();return j.find(t=>t.type==='page');},25000);
 ws=new WebSocket(found.webSocketDebuggerUrl);
 await new Promise((r,j)=>{ws.addEventListener('open',r,{once:true});ws.addEventListener('error',j,{once:true});});
 let serial=0;
 const callbacks=new Map();
 ws.addEventListener('message',event=>{
   const m=JSON.parse(event.data);if(m.method==='Log.entryAdded'&&m.params.entry.level==='error')console.error('EDGE_LOG',m.params.entry.text,m.params.entry.url||'');if(m.id){const cb=callbacks.get(m.id);callbacks.delete(m.id);if(m.error)cb?.reject(Error(JSON.stringify(m.error)));else cb?.resolve(m.result);}
   if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error'){const v=m.params.args.map(a=>a.description||a.value||a.type).join(' ');errors.push(v);console.error('BROWSER_CONSOLE',v);}
   if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);
 });
 const cdp=(method,params={})=>new Promise((resolve,reject)=>{let id=++serial;callbacks.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
 const ev=async expression=>{const r=await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result?.value;};
 const visible=id=>ev(`!!document.querySelector('#${id}')?.getBoundingClientRect().width`);
 const click=async selector=>{
  await until(()=>ev(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});return !!e&&e.getBoundingClientRect().width>0&&!e.disabled})()`));
  const [x,y]=await ev(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
  await cdp('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',clickCount:1});
  await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',clickCount:1});
 };
 const go=async url=>{
  const stage=new URL(base+url).searchParams.get('stage');
  const response=await cdp('Page.navigate',{url:base+url}); if(response.errorText)throw Error(response.errorText);
  try{await until(()=>ev(`location.origin==='http://127.0.0.1:8990'&&!!window.G?.ready&&new URLSearchParams(location.search).get('stage')===${JSON.stringify(stage)}`));}
  catch(e){console.error('BROWSER_STATE',JSON.stringify(await ev("({href:location.href, ready:window.G?.ready, phase:window.G?.phase, body:document.body.innerText.slice(0,180),last:performance.getEntriesByType('resource').slice(-10).map(e=>[e.name,e.responseStatus])})")));throw e;}
 };
 const screenshot=async name=>{const r=await cdp('Page.captureScreenshot',{format:'png'});writeFileSync(path.join(out,name+'.png'),Buffer.from(r.data,'base64'));};
 await cdp('Page.enable');await cdp('Runtime.enable');await cdp('Log.enable');await cdp('Network.enable');await cdp('Network.setBlockedURLs',{urls:['https://*','http://localhost/*']});
 const hook=`(()=>{const user={id:'hell-browser-fixture',email:'hell-browser@example.invalid'};
 const op=body=>fetch('/__hell_api',{method:'POST',body:JSON.stringify(body)}).then(r=>r.json());
 window.__hd3dCloudMock=()=>({
  serverEconomy:true,atomicMail:true,atomicGear:true,
  auth:{onAuthStateChange(){},getSession:async()=>({data:{session:{user}}}),signInWithPassword:async()=>{localStorage.setItem('hd3dLiveFirebaseAuth','1');return {data:{user}};},signOut:async()=>({})},
  rpc:(name,args)=>op({kind:'rpc',name,args}),
  from(table){const o={kind:'query',table,action:'select',filters:{}};
   const q={select:c=>{o.columns=c;return q},eq:(k,v)=>{o.filters[k]=v;return q},order:()=>q,limit:()=>q,
    maybeSingle:async()=>{const r=await op(o);return {...r,data:Array.isArray(r.data)?r.data[0]||null:r.data};},then:(a,b)=>op(o).then(a,b)};return q;}
 });})()`;
 await cdp('Page.addScriptToEvaluateOnNewDocument',{source:hook});
 const refresh="(async()=>{const hg=await import('/src/account/hero-growth.js');await hg.refresh();return hg.HG.status})()";
 const openHell="(async()=>{(await import('/src/ui/stagesel.js')).openStageSel('hell-1-1')})()";
 console.log('EDGE_NAVIGATE_TOWN');
 await go('?town=1&test=1&flow=1&lazy=1');
 console.log('EDGE_TOWN_READY');
 assert.equal(await ev("(async()=>{const a=await import('/src/account/account.js');if(!a.A.user)await a.signIn('hell-browser@example.invalid','unused');if(G.screen!=='town')(await import('/src/ui/flow.js')).enterTown();return !!a.A.user})()"),true);
 await ev(refresh);await ev(openHell);
 assert.equal(await ev("document.querySelectorAll('#stTabs .chtab').length"),3);
 assert.equal(await ev("document.querySelectorAll('#stMap .snode:disabled').length"),6);
 await click('#stTabs [data-c="2"]');
 assert.equal(await ev("document.querySelectorAll('#stMap .snode:disabled').length"),6);
 await rpc({fixture:'unlock'});await ev(refresh);await click('#stTabs [data-c="1"]');
 assert.equal(await ev("document.querySelectorAll('#stMap .snode:disabled').length"),5);
 assert.match(await ev("document.querySelector('#hellStageReward').textContent"),/균열 결정 4개/);
 await screenshot('hell-trilogy-stage');
 console.log('EDGE_MAP_READY'); await click('#stGo');
 await until(()=>ev("location.search.includes('hell-1-1')&&G.phase==='build'&&G.heroes.length===2"));
 const play=`(async()=>{const d=await import('/tests/hard-party-balance.mjs');window.__isolatedReview={memoryOnly:true};sessionStorage.setItem('qa_balance_profile',JSON.stringify({strategy:'intercept',deterministic:true}));return await d.run({settle:true})})()`;
 const clear=await ev(play);
 console.log('HELL_1_1_SIM '+JSON.stringify({waves:clear.completedWaves,core:clear.core,clear:clear.clear,boss:clear.bossKilled}));
 assert(clear.clear);assert.deepEqual(clear.bossKilled,[10]);
 await until(()=>ev("document.querySelector('#runXP')?.textContent.includes('균열 결정 +4')"));
 assert.equal((await rpc({fixture:'read'})).growth.hell.material,4);
 await rpc({fixture:'seed-hell',count:6});
 console.log('EDGE_NAVIGATE_TOWN');
 await go('?town=1&test=1&flow=1&lazy=1');
 console.log('EDGE_TOWN_READY');
 await ev(refresh);
 await ev("(async()=>{(await import('/src/ui/lab.js')).openLab()})()");
 await click('#labTabs [data-t="relic"]');
 assert.match(await ev("document.querySelector('#labMats').textContent"),/24/);
 await click('[data-relic="ward"]');
 await until(()=>ev("document.querySelector('[data-relic=ward]')?.textContent.includes('장착 중')"));
 assert.match(await ev("document.querySelector('#labMats').textContent"),/8/);
 assert.equal((await rpc({fixture:'read'})).growth.hell.relics.equipped,'ward');
 await screenshot('hell-trilogy-relic');
 await go('?stage=hell-2-1&test=1&flow=1&lazy=1');
 await until(()=>ev("G.phase==='build'&&G.hellFront&&G.heroes.length===2"));
 const lanes=await ev(`(()=>{G.manual=true;const capture=n=>{G.phase='build';G.wave=n-1;G.startWave();return G.hellFront.lanes.count};return [G.xpRun.hellRelic,capture(1),capture(3)]})()`);
 assert.equal(lanes[0],'ward');assert(lanes[1][0]>lanes[1][1]&&lanes[2][0]<lanes[2][1],JSON.stringify(lanes));
 await rpc({fixture:'seed-hell',count:17});
 await go('?stage=hell-3-6&test=1&flow=1&lazy=1');
 await until(()=>ev("G.phase==='build'&&G.hellFront&&G.heroes.length===2"));
 const final=await ev(`(async()=>{const {STAGE,tileX,tileZ}=await import('/src/core/grid.js');
  G.manual=true;G.pauseRender=true;G.wave=STAGE.waves-1;G.startWave();
  for(let t=0;t<60&&!G.enemies.find(e=>e.type==='hell_rift_heart');t++)G.sim(.5,.05);
  const boss=G.enemies.find(e=>e.type==='hell_rift_heart'&&!e.dead);if(!boss)throw Error('boss absent');
  boss.hp=boss.max*.59;G.sim(.12,.03);
  if(!G.hellFront.reopen)throw Error('reopening absent');
  const lane=G.hellFront.reopen.lane,[x,z]=STAGE.seals[lane], ally=G.heroes[1];
  ally.g.position.set(tileX(x),0,tileZ(z));
  for(let i=0;i<10&&!G.hellFront.reopenDone;i++){ally.g.position.set(tileX(x),0,tileZ(z));G.sim(.1,.05);}
  return {boss:boss.E.n,reopened:lane,sealed:G.hellFront.reopenDone&&!!G.hellFront.reopenHero,wave:G.wave}
 })()`);
 assert.deepEqual(final,{boss:'균열심장 네메시스',reopened:0,sealed:true,wave:14});
 assert.deepEqual(errors,[]);
 console.log('VERIFIED browser stage locks, first clear, material receipt, crafting/equipping via actual clicks, lane rotation, final boss reopening and partner seal',JSON.stringify(final));
}finally{ws?.close();p.kill();fixture.kill();server.closeAllConnections();server.close();}
