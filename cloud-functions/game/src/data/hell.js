// Hell has its own progression and material. Chapter 9 scenery is reused.
export const HELL_VERSION=2, HELL_COLORS=[0xc989ff,0x58e5ff];
const maps=[
 ['무너진 관문',[11,13],[[0,1],[23,8]],[[7,6],[16,9]],6,350,1],
 ['쌍월의 고개',[11,12],[[0,8],[22,0]],[[6,7],[16,6]],7,380,1.03],
 ['깨진 다리',[12,13],[[2,0],[23,5]],[[7,6],[17,8]],8,410,1.06],
 ['공허의 제단',[12,11],[[0,3],[22,15]],[[6,6],[18,11]],8,440,1.09],
 ['균열 첨탑',[12,12],[[1,0],[23,8]],[[7,5],[18,9]],9,470,1.12],
 ['봉인된 왕좌',[11,13],[[0,2],[22,0]],[[6,5],[17,5]],10,500,1.15],
];
export const HELL_CHAPTER={id:1,n:'헬 1장 · 균열 전선',short:'균열 전선',color:'#d38cff',bg:'radial-gradient(ellipse at 50% 55%, #49316e, #1b122e 60%, #100b1b)',stages:maps.map(([n,core,spawns,seals,sealWave,startGold,scale],idx)=>({id:'hell-1-'+(idx+1),no:'헬 1-'+(idx+1),n,idx,hell:true,hard:true,ch:9,last:idx===5,boss:true,waves:10,core,spawns,seals,sealWave,startGold,scale,hp:1,attackMul:1.1,q:[.52,.7,.88],bed:0,seed:79101+idx*179}))};
export const HELL_STAGES=Object.fromEntries(HELL_CHAPTER.stages.map(s=>[s.id,s]));
export const hellOpen=save=>Number(save?.growth?.hard?.st?.['hard-10-6'])>0;
export const HELL_MATERIAL={name:"균열 결정",key:"rift-crystal",color:"#d38cff"};
const wholeHell=n=>Number.isSafeInteger(n)&&n>0?Math.min(999999,n):0;
export const hellSealPending=(stage,wave,seal=-1)=>!!stage?.hell&&wave===stage.sealWave-1&&seal===-1;
export function cleanHell(value){
 const st={};for(const s of HELL_CHAPTER.stages){const n=value?.st?.[s.id];if(Number.isInteger(n)&&n>=1&&n<=3)st[s.id]=n;}
 const material=wholeHell(value?.material);
 return {st,material,found:!!value?.found||material>0};
}
export const hellUnlocked=(save,s)=>!!s&&hellOpen(save)&&(s.idx===0||!!save.growth?.hell?.st?.[s.id]||!!save.growth?.hell?.st?.[HELL_CHAPTER.stages[s.idx-1].id]);
export function hellWave(s,n,closed=-1){
 if(!s?.hell||!Number.isInteger(n)||n<1||n>s.waves)return [];
 const q=[],front=(n===2||s.idx%2&&n>=4)?1:0;
 const add=(type,lane,group='main')=>q.push({type,lane,group});
 if(n<=3){for(let i=0;i<8+n*3;i++)add(n===2||n===3&&i%3===0?'void_lantern':'rift_runner',n===2||n===3&&i%3===0?1:0);}
 else {
  for(let i=0;i<10+n*2;i++){const lane=i%2===0?front:1-front;add(i%5===0?'void_walker':i%4===0||lane===1&&i%3===0?'void_lantern':n>=6&&i%7===0?'rift_lancer':'rift_runner',lane);}
  if(n>=s.sealWave){for(let i=0;i<4+s.idx;i++)add(i%2?'rift_lancer':'void_walker',closed===0?1:closed===1?0:1-front,'reinforcement');}
  if(n===s.waves)q.splice(Math.floor(q.length/2),0,{type:'hell_gatekeeper',lane:front,group:'boss'});
 }
 return q;
}
// Choice is committed before the reinforcement wave. No live enemy changes route.
export function chooseHellSeal(state,s,wave,lane){
 if(!s?.hell||state.seal!==-1||wave!==s.sealWave-1||!(lane===0||lane===1))return false;
 state.seal=lane; return true;
}
export const hellHp=(s,n)=>s.scale*(2.55+.40*(n-1));
export function hellXP(s,completed,win,first){
 const n=Math.max(0,Math.min(s.waves,completed|0));
 return n*52+(win&&n===s.waves?180+(first?240:0):0);
}
export const hellMaterialCount=(s,n,win,first=false)=>s?.hell&&win&&n===s.waves?(first?4:2):0;

// Two established approaches and broad construction pockets around the fork.
export function hellTerrain(stage){
 const tiles=new Map(),[cx,cz]=stage.core,merge=[cx,Math.max(3,cz-3)];
 const put=(x,z,t)=>{if(x>=0&&x<24&&z>=0&&z<16)tiles.set(x+','+z,t);};
 const line=([x,z],[a,b])=>{put(x,z,'route');while(x!==a||z!==b){if(x!==a)x+=Math.sign(a-x);else z+=Math.sign(b-z);put(x,z,'route');}};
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
