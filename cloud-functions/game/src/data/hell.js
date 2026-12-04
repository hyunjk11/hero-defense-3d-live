// Hell has its own progression and material. Chapter 9 scenery is reused.
export const HELL_VERSION=3, HELL_COLORS=[0xc989ff,0x58e5ff];
const front=[
 ['무너진 관문',[11,13],[[0,1],[23,8]],[[7,6],[16,9]],6,350,1],
 ['쌍월의 고개',[11,12],[[0,8],[22,0]],[[6,7],[16,6]],7,380,1.03],
 ['깨진 다리',[12,13],[[2,0],[23,5]],[[7,6],[17,8]],8,410,1.06],
 ['공허의 제단',[12,11],[[0,3],[22,15]],[[6,6],[18,11]],8,440,1.09],
 ['균열 첨탑',[12,12],[[1,0],[23,8]],[[7,5],[18,9]],9,470,1.12],
 ['봉인된 왕좌',[11,13],[[0,2],[22,0]],[[6,5],[17,5]],10,500,1.15],
];
const twisted=[
 ['갈라진 둑',[12,13],[[0,4],[23,3]],[[6,6],[17,7]],5,165,1],
 ['뒤틀린 교차로',[11,12],[[2,0],[23,11]],[[6,5],[17,8]],6,170,1.05],
 ['검은 수로',[13,13],[[0,9],[20,0]],[[7,7],[18,5]],6,175,1.1],
 ['저무는 성채',[12,12],[[3,0],[23,7]],[[7,4],[18,8]],7,180,1.15],
 ['공명의 틈',[10,13],[[0,6],[22,1]],[[5,6],[17,5]],8,185,1.2],
 ['역류하는 문',[12,13],[[0,2],[23,9]],[[6,5],[17,9]],9,190,1.25],
];
const heart=[
 ['심연의 계단',[11,13],[[0,7],[22,2]],[[5,6],[17,5]],6,175,1],
 ['재의 회랑',[12,12],[[3,0],[23,10]],[[7,4],[18,8]],7,180,1.06],
 ['금간 왕궁',[12,13],[[0,4],[22,0]],[[6,5],[16,6]],7,185,1.12],
 ['거꾸로 선 탑',[13,12],[[0,9],[23,4]],[[8,7],[18,5]],8,190,1.18],
 ['마지막 봉인',[11,13],[[1,0],[23,7]],[[6,5],[17,8]],9,195,1.24],
 ['균열의 심장',[12,13],[[0,3],[23,3]],[[6,6],[17,6]],10,200,1.3],
];
const chapter=(id,short,color,bg,maps,waves,ch,slope,hpBase)=>({
 id,n:'헬 '+id+'장 · '+short,short,color,bg,
 stages:maps.map(([n,core,spawns,seals,sealWave,startGold,scale],idx)=>({
  id:'hell-'+id+'-'+(idx+1),no:'헬 '+id+'-'+(idx+1),n,idx,hell:true,hellChapter:id,hard:true,ch,last:idx===5,boss:true,waves,
  core,spawns,seals,sealWave,startGold:id===1?135+idx*6:startGold,scale,hpBase,slope,
  bossType:id===3&&idx===5?'hell_rift_heart':id===2?'hell_rift_marshal':'hell_gatekeeper',
  attackMul:1.08+id*.06,q:[.52,.7,.88],bed:0,seed:79101+(id-1)*4109+idx*179,
 }))
});
export const HELL_CHAPTERS=[
 chapter(1,'균열 전선','#d38cff','radial-gradient(ellipse at 50% 55%, #49316e, #1b122e 60%, #100b1b)',front,10,9,1.10,3.8),
 chapter(2,'뒤틀린 전선','#77d9e8','radial-gradient(ellipse at 49% 55%, #285b68, #132b37 62%, #0a1721)',twisted,12,8,1.20,5.0),
 chapter(3,'균열의 심장','#ff9188','radial-gradient(ellipse at 53% 58%, #743242, #361b2b 62%, #1b0b16)',heart,14,10,1.33,6.4),
];
export const HELL_CHAPTER=HELL_CHAPTERS[0]; // Existing consumers of the first chapter.
export const HELL_ORDER=HELL_CHAPTERS.flatMap(c=>c.stages);
export const HELL_STAGES=Object.fromEntries(HELL_ORDER.map(s=>[s.id,s]));
export const nextHellStage=s=>HELL_ORDER[HELL_ORDER.indexOf(s)+1]||null;
export const HELL_RELICS=Object.freeze([
 Object.freeze({id:'ward',name:'봉인 방패',icon:'◈',cost:16,boss:'hell-1-6',desc:'봉인: 주변 타워에 18초 보호막'}),
 Object.freeze({id:'mend',name:'균열 봉합석',icon:'✦',cost:16,boss:'hell-1-6',desc:'봉인: 주변 타워 체력 25% 수리'}),
 Object.freeze({id:'core',name:'심장 파편',icon:'◆',cost:20,boss:'hell-2-6',desc:'봉인: 코어 최대 체력 12% 회복'}),
]);
export const relicOf=id=>HELL_RELICS.find(r=>r.id===id)||null;
export const hellOpen=save=>Number(save?.growth?.hard?.st?.['hard-10-6'])>0;
export const HELL_MATERIAL={name:"균열 결정",key:"rift-crystal",color:"#d38cff"};
const wholeHell=n=>Number.isSafeInteger(n)&&n>0?Math.min(999999,n):0;
export const hellSealPending=(stage,wave,seal=-1)=>!!stage?.hell&&wave===stage.sealWave-1&&seal===-1;
export function cleanHell(value){
 const st={};for(const s of HELL_ORDER){const n=value?.st?.[s.id];if(Number.isInteger(n)&&n>=1&&n<=3)st[s.id]=n;}
 const material=wholeHell(value?.material);
 const owned=HELL_RELICS.filter(r=>Array.isArray(value?.relics?.owned)&&value.relics.owned.includes(r.id)&&st[r.boss]).map(r=>r.id);
 const equipped=owned.includes(value?.relics?.equipped)?value.relics.equipped:null;
 return {st,material,found:!!value?.found||material>0,...(owned.length?{relics:{owned,equipped}}:{})};
}
export const hellUnlocked=(save,s)=>{
 const pos=HELL_ORDER.indexOf(s), st=save?.growth?.hell?.st||{};
 return pos>=0&&hellOpen(save)&&(pos===0||st[s.id]>0||st[HELL_ORDER[pos-1].id]>0);
};
export const hellPressureLane=(s,n)=>s.hellChapter===1?(n===2||s.idx%2&&n>=4?1:0):(Math.floor((n-1)/(s.hellChapter===2?2:3))+s.idx)%2;
export function hellWave(s,n,closed=-1){
 if(!s?.hell||!Number.isInteger(n)||n<1||n>s.waves)return [];
 const q=[],front=hellPressureLane(s,n),ch=s.hellChapter;
 const add=(type,lane,group='main')=>q.push({type,lane,group});
 const early=n<=3;
 const count=early?9+n*3+ch:13+2*n+3*ch;
 for(let i=0;i<count;i++){
  const lane=ch===1?i%2===0?front:1-front:i%5===4?1-front:front;
  const type=early?(i%4===0&&n>=2?'void_lantern':'rift_runner'):
   i%7===0&&n>=6?'rift_caller':i%5===0?'void_walker':i%4===0?'void_lantern':i%3===0?'rift_lancer':'rift_runner';
  add(type,lane);
 }
 if(n>=s.sealWave){
  const lane=closed===0?1:closed===1?0:front;
  for(let i=0;i<5+ch*2+Math.floor(s.idx/2);i++)add(i%2?'rift_lancer':'void_walker',lane,'reinforcement');
 }
 if(n===s.waves)q.splice(Math.floor(q.length/3),0,{type:s.bossType,lane:front,group:'boss'});
 return q;
}
export const hellReopenWave=(s,lane)=>s?.bossType==='hell_rift_heart'&&(lane===0||lane===1)?
 Array.from({length:8},(_,i)=>({type:i%3===0?'void_walker':'rift_lancer',lane})):[];

// Choice is committed before the reinforcement wave. No live enemy changes route.
export function chooseHellSeal(state,s,wave,lane){
 if(!s?.hell||state.seal!==-1||wave!==s.sealWave-1||!(lane===0||lane===1))return false;
 state.seal=lane; return true;
}
export const hellHp=(s,n)=>s.scale*(s.hpBase+s.slope*(n-1)+.075*Math.max(0,n-4)**2);
export function hellXP(s,completed,win,first){
 const n=Math.max(0,Math.min(s.waves,completed|0));
 return n*52+(win&&n===s.waves?180+(first?240:0):0);
}
export const hellMaterialCount=(s,n,win,first=false)=>s?.hell&&win&&n===s.waves?(first?4:2):0;

// Two established approaches and broad construction pockets around the fork.
export function hellTerrain(stage){
 const tiles=new Map(),[cx,cz]=stage.core,merge=[cx,Math.max(3,cz-3)];
 const put=(x,z,t)=>{if(x>=0&&x<24&&z>=0&&z<16)tiles.set(x+','+z,t);};
 const reserved=new Set(stage.seals.map(([x,z])=>x+','+z));
 const line=([x,z],[a,b])=>{
  const direct=[[x,z]];
  while(x!==a||z!==b){if(x!==a)x+=Math.sign(a-x);else z+=Math.sign(b-z);direct.push([x,z]);}
  if(direct.every(p=>!reserved.has(p.join(',')))){direct.forEach(([c,r])=>put(c,r,'route'));return;}
  // Detour around the interaction tile rather than accidentally severing the lane.
  const from=direct[0], goal=a+','+b, queue=[from], prev=new Map([[from.join(','),null]]);
  for(let i=0;i<queue.length&&!prev.has(goal);i++){
   const [c,r]=queue[i], parent=c+','+r;
   for(const [dx,dz] of [[Math.sign(a-c)||1,0],[0,Math.sign(b-r)||1],[-(Math.sign(a-c)||1),0],[0,-(Math.sign(b-r)||1)]]){
    const nx=c+dx,nz=r+dz,key=nx+','+nz;
    if(nx<0||nx>=24||nz<0||nz>=16||reserved.has(key)||prev.has(key))continue;
    prev.set(key,parent);queue.push([nx,nz]);
   }
  }
  for(let key=goal;key&&prev.has(key);key=prev.get(key))tiles.set(key,'route');
 };
 const lanes=stage.spawns.map(([x,z],i)=>{
  const [sx,sz]=stage.seals[i],bend=[i===0?sx+1:sx-1,Math.min(z,sz)];
  return [[x,z],bend,[bend[0],merge[1]],merge];
 });
 for(const [x,z] of [...stage.seals,merge,stage.core])for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++)put(x+dx,z+dz,'grass');
 for(const lane of lanes)for(let i=1;i<lane.length;i++)line(lane[i-1],lane[i]);
 line(merge,stage.core);
 for(const [x,z] of stage.seals)put(x,z,'seal');
 return tiles;
}

// Final boss phase: one telegraphed reopening, in either lane, never during preparation.
export function hellReopenStep(state, stage, now, boss, held) {
 if(stage.bossType!=='hell_rift_heart'||state.reopenDone)return null;
 if(!state.reopen){
  if(!boss||boss.dead||boss.hp>boss.max*.60)return null;
  state.reopen={lane:state.seal>=0?state.seal:1-hellPressureLane(stage,stage.waves),until:now+9};
  return 'open';
 }
 if(!boss||boss.dead){state.reopenDone=true;return 'closed';}
 if(now>=state.reopen.until){state.reopenDone=true;return 'spawn';}
 if(held>=.7){state.reopenDone=true;return 'sealed';}
 return null;
}
export const hellRelicRadius=4.8;
export function activateHellRelic(state, id, pos, now){
 if(!state.stage?.hell||!relicOf(id))return [];
 if(id==='core'){
  state.coreHp=Math.min(state.coreMax,state.coreHp+state.coreMax*.12);
  return [];
 }
 const towers=state.towers.filter(t=>!t.dead&&Math.hypot(t.anchor.position.x-pos.x,t.anchor.position.z-pos.z)<=hellRelicRadius);
 for(const t of towers){
  if(id==='ward'){t.hellShield=t.max*.35;t.hellShieldUntil=now+18;}
  else {t.hp=Math.min(t.max,t.hp+t.max*.25);t.hb.set(t.hp/t.max);}
 }
 return towers;
}
export function absorbHellWard(tower, damage, now) {
 if(!(tower.hellShieldUntil>now)||!(tower.hellShield>0))return damage;
 const absorb=Math.min(tower.hellShield,damage);
 tower.hellShield-=absorb;return damage-absorb;
}
