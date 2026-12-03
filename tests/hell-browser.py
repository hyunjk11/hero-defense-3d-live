"""Run real Hell combat at 60 simulation ticks/s with normal costs and damage.
Uses synthetic Hard-endgame gear/actors; no production traffic or changes.
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
from importlib.machinery import SourceFileLoader

ROOT=Path(__file__).resolve().parents[1]
Assets=SourceFileLoader("localassets",str(ROOT/"tests/pc-mail-reconnect-browser.py")).load_module().Assets
server=http.server.ThreadingHTTPServer(('127.0.0.1',8990),functools.partial(Assets,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()

SETUP=r"""async ({sealed,strategy})=>{
 window.__isolatedReview={memoryOnly:true};
 const [HP,HF,P,E,AD,T,HG]=await Promise.all([import('/src/heroes/hard-party.js'),import('/src/world/hell-front.js'),
   import('/src/account/progress.js'),import('/src/account/equip.js'),import('/src/data/advance.js'),
   import('/src/data/skill-tree.js'),import('/src/data/hero-growth.js')]);
 const stage=G.STAGE_CFG,profile=await (await fetch('/tests/hard-party-profile.json')).json(),s=profile.save;
 s.adv.mage={b:strategy==='mixed'?'flame':'frost',n:1};s.adv.archer={b:'ranger',n:1};
 const pair=['mage','archer'];
 for(const h of pair){s.heroLv[h]={hp:15,atk:15};}
 const loadouts=Object.fromEntries(pair.map(h=>{
   const branch=s.adv[h]?.b,adv=AD.advOf(h,s.adv[h]);let trees={};
   for(const tier of [15,20,30,40,50]){const opt=T.treeOptions(h,branch,tier)[0];if(opt)trees=T.changeTree(trees,h,branch,50,0,tier,opt.id)||trees;}
   return [h,{perm:s.heroLv[h],equip:E.bonus(s,h),legend:E.legendOf(s,h),adv,heroLevel:50,heroTree:T.treeBuild(trees,h,branch,50),heroGear:E.equippedItems(s,h)}];
 }));
 const run={party:pair,loadouts};
 G.manual=true;G.pauseRender=true;G.screen='game';G.stage=stage;G.grow=true;
 G.gold+=stage.startGold;G.dropCh=stage.ch;G.runBossKills=[];G.runDrops=[];G.runStart=performance.now();G.completedWaves=0;
 G.onXPWave=null;G.onRunEnd=null;G.onStageClear=()=>{G.phase='over'};
 Object.assign(G,loadouts.mage);G.research=s.research;G.focus=0;G.advBar=AD.advBarMul(loadouts.mage.adv);G.growthEnabled=true;
 await HP.prepareHardParty(run);G.choose('mage');if(!HP.startHardParty(run))throw Error('two heroes required');HF.initHellFront();
 G.Snd.cfg.bgmOn=G.Snd.cfg.sfxOn=false;G.Snd.apply();
 const driver=await import('/tests/hard-party-balance.mjs');
 sessionStorage.setItem('qa_balance_profile',JSON.stringify({deterministic:true,strategy}));
 const {setDmgCap}=await import('/src/render/vfx.js');setDmgCap(-1);
 G.setAutoSkill(true,true);G.qaRun=[];G.qaActions=[];G.qaPeakElite=0;
 const obs={seal:null,started:[],cleared:[],sealed,root:stage.id};
 const snap=()=>({wave:G.wave,queue:G.spawnQ.length,lanes:G.spawnLane?.slice(),shown:HF.hellPressure(),core:G.coreHp});
 window.hd={obs,snap,async wave(){
   if(G.phase!=='build')throw Error('not ready');
   for(let i=0;i<5;i++)driver.shop();
   if(G.wave===stage.sealWave-1){
     const target=stage.seals[sealed],p=G.tileXZ(...target);
     G.heroGoTo(...p);
     for(let i=0;i<40&&G.hellFront.seal<0;i++)G.sim(.5,1/60);
     obs.seal={lane:G.hellFront.seal,wave:G.wave,path:Math.hypot(G.hero.g.position.x-p[0],G.hero.g.position.z-p[1])};
     if(G.hellFront.seal!==sealed)throw Error('seal not reached '+JSON.stringify(obs.seal));
     G.heroGoTo(...G.tileXZ(...G.CORE));G.sim(4,1/60);
   }
   const before=snap().shown;
   G.startWave();const info=snap();
   if(JSON.stringify(before)!==JSON.stringify(info.shown))throw Error('preview mismatch');
   obs.started.push({wave:G.wave,lanes:info.shown,types:G.spawnQ.slice()});
   let end;
   for(let i=0;i<24&&G.phase==='wave';i++){end=driver.advance(6);if(i%2===1)driver.shop();await new Promise(r=>setTimeout(r,0));}
   if(G.phase==='wave')throw Error('wave timeout '+JSON.stringify(snap()));
   obs.cleared.push({wave:G.completedWaves,core:G.coreHp});
   return {wave:G.wave,phase:G.phase,core:G.coreHp,kills:G.stats.kills,towers:G.towers.length,boss:G.runBossKills.slice(),result:obs};
 }};
 return {heroes:G.heroes.map(h=>h.cls),routes:G.routeVis(),combat:G.phase};
}"""

def main():
    stages=sys.argv[1].split(',') if len(sys.argv)>1 else [f'hell-1-{i}' for i in range(1,7)]
    output=Path(os.environ.get('HELL_QA_OUTPUT','/tmp/hero-hell-qa'));output.mkdir(exist_ok=True)
    base='http://127.0.0.1:8990/'
    with sync_playwright() as pw:
        with pw.chromium.launch(executable_path=os.environ.get('BROWSER_EXECUTABLE','/usr/bin/chromium'),
              args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio']) as b:
            for i,sid in enumerate(stages):
                p=b.new_page(viewport={'width':1440,'height':900})
                errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
                p.route('**/*',lambda r:r.continue_() if r.request.url.startswith((base,'data:','blob:')) else r.abort())
                p.goto(base+f'?test=1&stage={sid}&rng=18509',timeout=120000)
                p.wait_for_function('()=>window.G?.ready&&G.phase==="select"',timeout=60000)
                info=p.evaluate(SETUP,{'sealed':i%2,'strategy':'mixed' if i%2==0 else 'control'})
                print(sid,info,flush=True)
                assert len(info['heroes'])==2 and all(r['tiles']>1 for r in info['routes'])
                result={}
                for _ in range(10):
                    result=p.evaluate('()=>hd.wave()')
                    print(sid,result['wave'],result['phase'],result['core'],result['towers'],flush=True)
                    if result['phase']=='over':break
                (output/f'{sid}-{i}.json').write_text(json.dumps({'first':info,'last':result,'errors':errors},ensure_ascii=False,indent=2))
                assert not errors,errors
                assert result.get('core',0)>0 and result.get('boss')==[10] and result['result']['cleared'][-1]['wave']==10,result
                p.close()
if __name__=='__main__':
    try:main()
    finally:server.shutdown()
