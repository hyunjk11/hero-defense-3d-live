"""Real village → locked/unlocked Hell → combat → settlement → Next using in-memory server."""
import functools, http.server, json, os, subprocess, threading
from pathlib import Path
from importlib.machinery import SourceFileLoader
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
Assets=SourceFileLoader("localassets",str(ROOT/"tests/pc-mail-reconnect-browser.py")).load_module().Assets
HOOK=r"""(() => {
 const user={id:'hell-browser-fixture',email:'hell-browser@example.invalid'};
 const op=body=>fetch('/__hell_api',{method:'POST',body:JSON.stringify(body)}).then(r=>r.json());
 window.__hd3dCloudMock=()=>({
  serverEconomy:true,atomicMail:true,atomicGear:true,
  auth:{onAuthStateChange(){},getSession:async()=>({data:{session:{user}}}),
   signInWithPassword:async()=>{localStorage.setItem('hd3dLiveFirebaseAuth','1');return {data:{user}};},signOut:async()=>({})},
  rpc:(name,args)=>op({kind:'rpc',name,args}),
  from(table){
   const o={kind:'query',table,action:'select',filters:{}};
   const q={select:columns=>{o.columns=columns;return q},eq:(column,value)=>{o.filters[column]=value;return q},
    order:()=>q,limit:()=>q,maybeSingle:async()=>{const r=await op(o);return {...r,data:Array.isArray(r.data)?r.data[0]||null:r.data};},
    then:(ok,err)=>op(o).then(ok,err)};return q;
  }
 });
})()"""
SIM=r"""async()=>{
 const d=await import('/tests/hard-party-balance.mjs');
 window.__isolatedReview={memoryOnly:true};G.manual=true;G.pauseRender=true;
 G.Snd.cfg.bgmOn=G.Snd.cfg.sfxOn=false;G.Snd.apply();
 sessionStorage.setItem('qa_balance_profile',JSON.stringify({strategy:'mixed'}));
 G.setAutoSkill(true,true);G.qaRun=[];G.qaActions=[];G.qaPeakElite=0;
 for(let i=0;i<10&&G.phase==='build';i++){
  for(let j=0;j<5;j++)d.shop();
  G.startWave();
  for(let j=0;j<24&&G.phase==='wave';j++){
   d.advance(6);if(j%2===1)d.shop();await new Promise(r=>setTimeout(r,0));
  }
  console.log('wave',G.wave,G.coreHp,G.completedWaves);
 }
 return {clear:G.phase==='over'&&G.completedWaves===10&&G.coreHp>0,boss:G.runBossKills,core:G.coreHp};
}"""

def main():
    server=http.server.ThreadingHTTPServer(('127.0.0.1',8990),functools.partial(Assets,directory=str(ROOT)))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    node=subprocess.Popen(['node','tests/hell-fixture-server.mjs'],cwd=ROOT,stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
    def request(data):
        node.stdin.write(json.dumps(data)+'\n');node.stdin.flush()
        return json.loads(node.stdout.readline())
    base='http://127.0.0.1:8990/'
    stages=[f'hell-1-{i}' for i in range(1,7)]
    def nodes(page,unlocked):
        found=page.locator('#stMap .snode').evaluate_all('els=>els.map(n=>[n.dataset.id,n.disabled,n.classList.contains("locked")])')
        assert found==[[stage,i>=unlocked,i>=unlocked] for i,stage in enumerate(stages)],found
    try:
        with sync_playwright() as pw:
            with pw.chromium.launch(executable_path=os.environ.get('BROWSER_EXECUTABLE','/usr/bin/chromium'),
              args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio']) as b:
                p=b.new_page(viewport={'width':1400,'height':900})
                errors=[];seen=[];p.on('pageerror',lambda e:errors.append(e.stack))
                def route(r):
                    u=r.request.url
                    if u==base+'__hell_api':
                        payload=r.request.post_data_json
                        response=request(payload)
                        seen.append((payload.get('table') or payload.get('name'),response.get('error')))
                        return r.fulfill(json=response)
                    return r.continue_() if u.startswith((base,'blob:','data:')) else r.abort()
                p.route('**/*',route);p.add_init_script(HOOK)
                p.goto(base+'?town=1&test=1&flow=1&lazy=1');p.wait_for_function('()=>window.G?.ready',timeout=60000)
                p.evaluate("""async()=>{const a=await import('/src/account/account.js');if(!a.A.user)await a.signIn('hell-browser@example.invalid','unused');
                            if(G.screen!=='town')(await import('/src/ui/flow.js')).enterTown();
                            await (await import('/src/account/hero-growth.js')).refresh();}""")
                p.evaluate("""async()=>{const ui=await import('/src/ui/stagesel.js');ui.openStageSel('hell-1-1')}""")
                p.locator('#stHell').wait_for()
                assert p.locator('#stGo').count()==0 and '하드 10-6' in p.locator('#stInfo').inner_text()
                nodes(p,0)
                assert '균열 전선' in p.locator('#stTabs .chtab').inner_text()
                p.locator('#stHard').click()
                assert p.locator('#stMap .snode').count()==6 and p.locator('#stMap [data-id="hard-1-2"]').count()==1
                p.locator('#stHell').click()
                nodes(p,0)
                request({'fixture':'unlock'})
                p.evaluate("""async()=>{await (await import('/src/account/hero-growth.js')).refresh()}""")
                p.locator('#stGo').wait_for(timeout=15000)
                nodes(p,1)
                p.evaluate("()=>document.querySelector('#stMap [data-id=hell-1-2]').click()")
                assert p.locator('#stMap .snode.sel').get_attribute('data-id')=='hell-1-1'
                info=p.locator('#stInfo').inner_text()
                for text in ['무너진 관문','웨이브 10','포털 2개','봉인석','코어 체력 70%','클리어 장비 상자 2개','균열 봉인자']:
                    assert text in info,info
                gear=p.locator('#stInfo .drop .drc')
                assert gear.count()==3
                for i in range(3):
                    gear.nth(i).click()
                    p.locator('#itemTip').wait_for()
                    assert '견본' in p.locator('#itemTip').inner_text()
                p.evaluate("async()=>{(await import('/src/ui/gear.js')).hideTip()}")
                if os.environ.get('HELL_MENU_SHOTS'):p.screenshot(path=os.environ['HELL_MENU_SHOTS']+'/before.png')
                p.locator('#stGo').click(timeout=15000)
                p.wait_for_url('**/*stage=hell-1-1**')
                p.wait_for_function("()=>window.G?.phase==='build'&&G.hellFront&&G.heroes.length===2",timeout=65000)
                p.wait_for_function("()=>G.wavePrev?.().list.some(x=>x.t==='rift_runner')")
                assert p.evaluate("()=>G.wavePrev().boss")==None
                print('PC town, stage details, five locked nodes, three gear previews and wave preview and sortie OK',flush=True)
                result=p.evaluate(SIM);assert result['clear'] and result['boss']==[10],result
                p.wait_for_function("()=>document.querySelector('#runXP')?.textContent.includes('균열 포탑 외형 획득')",timeout=15000)
                settled=request({'fixture':'read'});assert settled['growth']['hell']['st']['hell-1-1']>0,settled
                assert len(settled['chests'])==2 and all(item['chapter']==9 and item['grade']>=1 for item in settled['chests']),settled
                rewarded={x['id'] for x in settled['chests']}
                p.locator('#scNext').click(timeout=8000)
                p.wait_for_url('**/*stage=hell-1-2**')
                p.wait_for_function("()=>window.G?.phase==='build'&&G.hellSkin&&G.heroes.length===2",timeout=65000)
                p.evaluate("async()=>{await (await import('/src/ui/result.js')).goTown()}")
                p.wait_for_url('**/*town=1**')
                p.wait_for_function("()=>window.G?.screen==='town'",timeout=65000)
                p.evaluate("async()=>{await (await import('/src/account/hero-growth.js')).refresh();(await import('/src/ui/stagesel.js')).openStageSel('hell-1-2')}")
                p.locator('#stMap [data-id="hell-1-2"]').wait_for()
                nodes(p,2)
                assert '쌍월의 고개' in p.locator('#stInfo').inner_text()
                if os.environ.get('HELL_MENU_SHOTS'):p.screenshot(path=os.environ['HELL_MENU_SHOTS']+'/after.png')
                p.locator('#stClose').click()
                assert p.locator('#twChestN').inner_text()=='2'
                p.locator('#twChest').click()
                p.locator('#cbAll').click()
                p.locator('#cbGrid .sumT').nth(1).wait_for(timeout=15000)
                opened=request({'fixture':'read'})
                assert opened['chests']==[] and rewarded <= {x['id'] for x in opened['inventory'] if x['chapter']==9},opened
                assert not errors,errors
                print('PASS PC Hell: six nodes, locked stages / next unlocked, tooltip, two server chests opened into inventory',result,flush=True)
    except Exception:
        print('last RPCs:',seen[-30:] if 'seen' in locals() else [],'errors:',errors if 'errors' in locals() else [],flush=True)
        raise
    finally:
        node.terminate();node.wait(timeout=10);server.shutdown()
if __name__=='__main__': main()
