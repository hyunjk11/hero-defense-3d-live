"""Play the real 1-1 with local assets, blocked external requests, and a muted OS output.
BROWSER_EXECUTABLE and GAME_ASSET_ROOT are optional. Headless shell has no tab strip;
when an actual second tab doesn't hide the first, dispatch the visibility lifecycle in page.
"""
import json, mimetypes, os, time
from pathlib import Path
from urllib.parse import urlsplit, unquote
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ASSETS = Path(os.environ.get('GAME_ASSET_ROOT', ROOT))
ORIGIN = 'https://hyunjk11.github.io/hero-defense-3d-live/'
SNAP = '''() => ({time:G.t, phase:G.phase, wave:G.wave, enemies:G.enemies.length, queue:G.spawnQ.length,
  combat:G.enemies.some(e=>e.g), paused:G.paused, hidden:document.hidden, muted:G.Snd.bg.muted,
  sound:G.Snd.ctx?.state, gpu:G.renderer.info.render.frame, settings:JSON.stringify(G.Snd.cfg)})'''

def local(route):
    url = route.request.url
    if not url.startswith(ORIGIN): return route.abort()
    name = unquote(urlsplit(url).path).removeprefix('/hero-defense-3d-live/') or 'index.html'
    if '..' in Path(name).parts: return route.abort()
    f = ROOT / name
    if not f.is_file() and name.split('/')[0] in ('lib','audio','models'): f = ASSETS / name
    if not f.is_file(): return route.fulfill(status=404, body='')
    route.fulfill(path=str(f), content_type='application/javascript' if name.endswith(('.js','.mjs')) else mimetypes.guess_type(name)[0] or 'application/octet-stream')
def vis(pg, value):
    pg.evaluate("""v => {for(const name of ['hidden','visibilityState']) Object.defineProperty(document,name,
      {configurable:true,get:()=> name==='hidden'?v:(v?'hidden':'visible')}); document.dispatchEvent(new Event('visibilitychange')); }""",value)
def test(p, mobile):
    b=p.chromium.launch(executable_path=os.environ.get('BROWSER_EXECUTABLE') or None,
                        args=['--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'], headless=True)
    ctx=b.new_context(viewport={'width':680,'height':380}); ctx.route('**/*',local); pg=ctx.new_page()
    errors=[]; pg.on('pageerror',lambda e:errors.append(str(e)))
    pg.goto(ORIGIN+'?stage=1-1&seed=1101&rng=999&test=1'+('&mobileApp=1' if mobile else ''))
    pg.wait_for_function('()=>window.G?.ready',timeout=120000)
    pg.evaluate("()=>G.choose('mage')")
    pg.wait_for_function("()=>G.phase==='build'",timeout=30000)
    pg.evaluate("()=>{G.startWave();G.manual=false;G.setSpeed(2)}")
    pg.mouse.click(5,5)
    pg.wait_for_function("()=>G.Snd.ctx?.state==='running' && G.phase==='wave'",timeout=20000)
    start=pg.evaluate(SNAP)
    if start['hidden']: raise AssertionError(start)
    tab=ctx.new_page(); tab.bring_to_front()
    real=pg.evaluate('document.hidden')
    if not real: vis(pg,True)
    hidden=pg.evaluate(SNAP)
    # Let the browser iterate the real spawner/AI, not G.sim or a mocked step.
    time.sleep(3.2)
    end=pg.evaluate(SNAP)
    assert end['hidden'] and end['muted'] and end['sound']=='suspended',(hidden,end)
    assert end['settings']==start['settings'] and end['gpu']==hidden['gpu'],(hidden,end)
    if mobile: assert end['paused'] and end['time']==hidden['time'],(hidden,end)
    else:
        assert not end['paused'] and end['time']>hidden['time']+2 and end['queue']<hidden['queue'],(hidden,end)
        pg.evaluate("()=>G.setPaused(true)"); paused=pg.evaluate(SNAP)
        time.sleep(1.4)
        assert pg.evaluate(SNAP)['time']==paused['time']
    pg.bring_to_front()
    if not real: vis(pg,False); pg.evaluate("()=>dispatchEvent(new Event('focus'))")
    assert pg.evaluate(SNAP)['paused']
    pg.evaluate('()=>G.setPaused(false)')
    pg.wait_for_function('v=>G.t>v',arg=end['time']+.05)
    assert not errors,errors
    print(json.dumps(dict(mode='mobile' if mobile else 'pc',realTabHide=real,start=start,hidden=hidden,end=end)),flush=True)
    b.close()
with sync_playwright() as p:
    test(p,False);test(p,True)
