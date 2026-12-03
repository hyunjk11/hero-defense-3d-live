"""Exercise the actual PC mail panel with disposable accounts; no Firebase requests."""
import functools
import http.server
import os
from pathlib import Path
import threading

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
FALLBACK = Path(os.environ.get("HD3D_ASSET_ROOT", ROOT)).resolve()

class Assets(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass

    def translate_path(self, path):
        local = Path(super().translate_path(path))
        if local.exists():
            return str(local)
        rel = local.relative_to(ROOT)
        return str(FALLBACK / rel) if rel.parts and rel.parts[0] in ("audio", "lib", "models") else str(local)

FIXTURE = r"""(() => {
 const key='qa-mail-server';
 const rows=()=>JSON.parse(localStorage.getItem(key)||'[]');
 const store=data=>localStorage.setItem(key,JSON.stringify(data));
 if(!localStorage.getItem(key))store([
  {id:11,user_id:'mail-pc-fixture',title:'수령한 우편',reward:{souls:9},claimed:true,created_at:'2026-01-01T00:00:00.000Z'},
  {id:12,user_id:'mail-pc-fixture',title:'받지 않은 우편',reward:{souls:4},claimed:false,created_at:'2026-01-02T00:00:00.000Z'}
 ]);
 window.__hd3dCloudMock=()=>({
  atomicMail:true,
  auth:{onAuthStateChange(){},getSession:async()=>({data:{session:{user:{id:'mail-pc-fixture',email:'fixture@example.invalid'}}}}),
        signInWithPassword:async()=>({data:{user:{id:'mail-pc-fixture',email:'fixture@example.invalid'}}}),signOut:async()=>({})},
  from(t){
   const filter={};
   const q={select:()=>q,eq(k,v){filter[k]=v;return q;},order:()=>q,limit:()=>q,
    maybeSingle:async()=>({data:t==='hd3d_profiles'?{nickname:'Fixture'}:{data:{nick:'Fixture',souls:17},merged:true,updated_at:'fixture1'}}),
    then(ok,err){return Promise.resolve({data:t==='hd3d_mail'?rows().filter(x=>Boolean(x.archived_at)===filter.archived):[]}).then(ok,err);}
   };return q;
  },
  async rpc(name,args){
   if(name==='hd3d_my_status')return {data:{admin:false,owner:false,banned:false}};
   if(name==='hd3d_mail_archive_candidates')return {data:{ok:true,ids:rows().filter(x=>x.claimed&&!x.archived_at).map(x=>x.id)}};
   if(name==='hd3d_mail_archive'){
    if(window.failNextArchive){window.failNextArchive=false;return {error:{code:'NETWORK_ERROR',message:'fixture disconnected'}};}
    const ids=[],skipped=[],data=rows();
    for(const id of args.p_ids){
     const x=data.find(a=>a.id===id);
     if(!x||!x.claimed){skipped.push(id);continue;}
     if(args.p_restore)delete x.archived_at;else x.archived_at='2026-02-01T00:00:00.000Z';
     ids.push(id);
    }
    store(data);return {data:{ok:true,restored:args.p_restore,ids,skipped}};
   }
   throw Error('Unexpected fixture RPC: '+name);
  }
 });
})()"""

def main():
    server = http.server.ThreadingHTTPServer(('127.0.0.1',0), functools.partial(Assets, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}'
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.environ.get('BROWSER_EXECUTABLE','/usr/bin/chromium'),
                                        args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            page=browser.new_page(viewport={'width':1300,'height':800})
            errors=[]
            page.on('pageerror',lambda error:errors.append(str(error)))
            page.route('**/*',lambda route:route.continue_() if route.request.url.startswith((base+'/', 'blob:', 'data:')) else route.abort())
            page.add_init_script(FIXTURE)
            def login():
                page.wait_for_function('()=>window.G?.ready&&G.shop',timeout=100000)
                page.evaluate("""async()=>{const a=await import('/src/account/account.js');
                   if(!a.A.user)await a.signIn('fixture@example.invalid','unused');
                   if(G.screen!=='town') (await import('/src/ui/flow.js')).enterTown();
                   await G.shop.Sh.refresh();}""")
                page.locator('#twMail').click()
            page.goto(base+'/?town=1',timeout=120000)
            login()
            page.locator('#mailList [data-id="11"].mDelete').wait_for()
            assert page.locator('#mailList [data-id="12"].mDelete').count()==0
            page.evaluate('window.failNextArchive=true')
            page.locator('#mailList [data-id="11"].mDelete').click()
            page.wait_for_function("""()=>document.querySelector('#mailMsg').textContent.includes('fixture disconnected')""")
            assert page.locator('#mailList .mailItem[data-id="11"]').count()==1
            page.reload(timeout=120000)
            login()
            page.wait_for_function("""()=>!G.shop.Sh.S.mailAction&&
                JSON.parse(localStorage.getItem('qa-mail-server'))[0].archived_at&&
                !document.querySelector('#mailList .mailItem[data-id="11"]')&&
                !!document.querySelector('#mailList .mailItem[data-id="12"]')""")
            page.reload(timeout=120000)
            login()
            assert page.locator('#mailList .mailItem[data-id="11"]').count()==0
            assert page.locator('#mailList .mailItem[data-id="12"]').count()==1
            assert not errors,errors
            print('PASS Chromium: PC Delete click, disconnected write, two page reloads, received-only and durable recovery')
            browser.close()
    finally:
        server.shutdown()

if __name__=='__main__':
    main()
