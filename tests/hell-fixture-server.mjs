// In-memory account for browser integration. stdin/stdout only; never connects to Firebase.
import {createInterface} from 'node:readline';
import {readFileSync} from 'node:fs';
import {MemoryStore} from '../server/memory-store.mjs';
import {runEconomyOperation} from '../cloud-functions/game/server/economy.mjs';
import {initialGrowth,totalXP} from '../src/data/hero-growth.js';
import {clean} from '../src/account/progress.js';
const id='hell-browser-fixture',user={id,email:'hell-browser@example.invalid'};
const profile=JSON.parse(readFileSync(new URL('./hard-party-profile.json',import.meta.url)));
const data=clean({...profile.save,hero:'mage',chests:[],nick:'HellFixture',battlePartner:'archer',st:{...profile.save.st,'10-6':3},adv:{mage:{b:'flame',n:1}},heroLv:{...profile.save.heroLv,mage:{hp:15,atk:15},archer:{hp:15,atk:15}}});
let now=1793600000000;const timestamp=new Date(now).toISOString();
const db=new MemoryStore({
 hd3d_progress:[{id,user_id:id,data,merged:true,updated_at:timestamp}],
 hd3d_profiles:[{id,nickname:'HellFixture'}],
 hd3d_growth_wallet:[{...initialGrowth(data),user_id:id,xp:{mage:totalXP(50),archer:totalXP(50)},hard:{version:1,st:{}}}],
});
for await(const line of createInterface({input:process.stdin})){
 try{
  const op=JSON.parse(line);let result;
  if(op.fixture==='unlock'){db.tables.hd3d_growth_wallet[0].hard.st['hard-10-6']=1;result={ok:true};}
  else if(op.fixture==='read'){const d=db.tables.hd3d_progress[0].data;result={growth:db.tables.hd3d_growth_wallet[0],chests:d.chests?.map(x=>({id:x.it.id,chapter:x.it.c,grade:x.it.g})),inventory:d.inv.map(x=>({id:x.id,chapter:x.c}))};}
  else {
   now+=30000;
   result=await runEconomyOperation(db,user,op,{now,random:()=>.21});
  }
  console.log(JSON.stringify(result));
 }catch(e){console.log(JSON.stringify({data:null,error:{message:e.message,code:e.code||'FIXTURE'}}));}
}
