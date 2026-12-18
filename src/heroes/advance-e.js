import { awakeningCatHits, AWAKENING_CAT_LIMIT, shareAwakeningShield } from './awakening-e.js';
import { pulseAwakeningAura } from '../render/awakening-aura.js';
import { createHellfireBurn } from '../data/hellfire-burn.js';
import { createSkillCues } from '../render/skill-cues.js';
import * as THREE from 'three';
import { G } from '../core/state.js';
import { scene } from '../render/scene.js';
import { disposeOwned } from '../render/toon.js';
import { groundY } from '../monsters/ai.js';
import { hurt } from '../monsters/enemy.js';
import { knock } from './knockback.js';
import { hero, stat } from './hero.js';
import { grantEShield } from '../data/hero-e.js';
import { play } from '../render/characters.js';
import { Snd } from '../audio/audio.js';
import { mobileApp } from '../ui/mobile-mode.js';
import { banner } from '../ui/hud.js';
import { catFlight, stepCatFlight } from '../data/cat-flight.js';
import { createCatSpirit, animateCatSpirit } from '../render/cat-spirit.js';
import { createRoseBloom } from '../render/rose-bloom.js';
import { fanSlash, groundMark, pillar, streak } from '../render/skill-fx.js';

// One owned group and callback per cast. No equipment proc calls or independent timers.
const skillCues=createSkillCues(scene);
// 일반 혼합용 진한 색 (2026-12-09 · 옅은 COLORS 는 밝은 바닥에서 묻힘)
const VIVID={paladin:0xffb81a,berserk:0xff1f3f,hawk:0xffb21a,duel:0xffe08a,thorn:0xffc94a,tiger:0xff7a10,wind:0x1fd8a0,flame:0xff5a10,frost:0x3ac8ff,dragon:0x2ab8ff};
const COLORS={wind:0x85ffd5,hawk:0xffdf67,flame:0xff6a22,frost:0x90eaff,paladin:0xffe8a1,berserk:0xff4260,duel:0xfff0c4,thorn:0xf73179,tiger:0xffac66,dragon:0x78e8ff};
const live=e=>!e.dead&&e.dying===undefined;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function mesh(geo,color,opacity=.8){return new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,toneMapped:false}));}
function ring(root,p,r,color){const m=mesh(new THREE.RingGeometry(Math.max(.01,r-.1),r,48),color,.65);m.rotation.x=-Math.PI/2;m.position.set(p.x,groundY(p.x,p.z)+.18,p.z);root.add(m);return m;}
function bolt(color,branch){if(branch==='thorn'){const g=new THREE.Group();for(const [r0,r1,c,o] of [[1.25,1.75,color,.85],[1.5,1.68,0xffffff,.95]]){const a=mesh(new THREE.RingGeometry(r0,r1,28,1,Math.PI*.14,Math.PI*.72),c,o);a.rotation.set(Math.PI/2,0,.3,'YXZ');a.position.z=-1.5;g.add(a);}return g;}const gun=false,sniper=branch==='hawk',length=gun?2.8:sniper?2.4:1.7,g=new THREE.Group(),shaft=mesh(new THREE.CylinderGeometry(gun?.035:.055,gun?.14:.09,length,8),color,gun?.45:.65),head=mesh(new THREE.ConeGeometry(gun?.12:sniper?.28:.2,gun?.38:sniper?.95:.7,8),color,.95);shaft.rotation.x=head.rotation.x=Math.PI/2;head.position.z=length/2+.2;g.add(shaft,head);return g;}

// Presentation only: use the casting owner, not the currently selected hero.
// No gunner-module import (which would add a circular initialization dependency).
function thornShotFeedback(h){
 const ch=h.ch;ch.aimWeapons?.(h.face);h.g.updateMatrixWorld(true);
 const from=ch.muz?.[0]?.getWorldPosition(new THREE.Vector3())||h.g.position.clone().setY(1.5);
 ch.recoil=Math.max(ch.recoil||0,1.2);
 if(ch.acts?.CutBig&&ch.strikeAt){h.gunT=0;h.atkT=Math.max(h.atkT||0,.6);ch.strikeAt('CutBig',.12,{speed:1.6});}
 else{h.gunT=Math.max(h.gunT||0,.24);play(ch,'ShootStand',{speed:1,fade:.05});}
 Snd.play('sword',{pos:from,rate:.6,vol:1.5,force:true});Snd.whoosh(from,.3,400,3000,.55);
}

export function castAdvanceE(s,target,FX){
 const h=hero,awakened=s.awakening===true,giantCat=awakened&&s.b==='dragon',closingIce=awakened&&s.b==='frost',shieldShare=awakened&&s.b==='paladin',roseJudgment=awakened&&s.h==='gunner'&&s.b==='thorn',origin=h.g.position.clone(),dir=target.clone().sub(origin).setY(0);
 if(dir.lengthSq()<.001)dir.set(Math.sin(h.face),0,Math.cos(h.face));dir.normalize();
 const angle=Math.atan2(dir.x,dir.z),radius=s.radius||1,reach=s.reach*(s.reachMul||1),baseDamage=stat.dmg()*stat.skillMul(),damage=baseDamage*s.mul,color=roseJudgment?0xffe8a8:COLORS[s.b],txt='#'+color.toString(16).padStart(6,'0');
 if(awakened)pulseAwakeningAura(h,G.t);
 h.face=angle;h.eCastAngle=angle;h.path=[];h.eCastT=s.kind==='cone'||s.kind==='paw'?s.cast+(s.ticks-1)*s.interval+.12:s.cast;h.atkT=Math.max(h.atkT,h.eCastT);
 const clip=h.cls==='mage'?'Spellcast_Long':h.cls==='warrior'?(h.ch.acts?.['1H_Melee_Attack_Chop']?'1H_Melee_Attack_Chop':'2H_Melee_Attack_Chop'):h.cls==='gunner'?'ShootStand':h.cls==='fighter'?(s.kind==='paw'?'PalmS':h.ch.acts?.JabLs?'JabLs':'PunchCombo'):'2H_Ranged_Shoot';
 // 연타(cone): 타격마다 다음 동작을 다시 틀어 정점을 다음 타격 순간에 맞춤 (서윤 백호연격 = 왼·오른 잽 번갈아)
 const coneClip=i=>h.cls==='fighter'&&h.ch.acts?.JabLs?(i%2?'JabRs':'JabLs'):clip;
 if(!h.ch.strikeAt?.(clip,s.cast))play(h.ch,clip,{once:true,force:true,speed:1.3});
 banner(s.n+'!',txt,850);Snd.play(h.cls==='gunner'?'draw':h.cls==='warrior'?'stomp':'magic',{pos:origin,force:true});
 const root=new THREE.Group();root.name='advance-e:'+s.key;if(awakened)root.userData.awakening=s.b;scene.add(root);
 const terrain=G.tiles,bolts=[],sharedHits=new Set(),aim=target.clone();let time=0,fired=0,ended=false,shield=null,hitCues=0;
 const cue=(kind,p,size=1,duration=.28,a=angle,length=0)=>skillCues.show(root,kind,{x:p.x,y:groundY(p.x,p.z)+.22,z:p.z},color,size,duration,a,length,s.b);
 if(s.kind==='line'||s.kind==='fan')for(const k of s.kind==='fan'?[-1,0,1]:[0])cue('aim',origin,1,s.cast,angle+k*(s.spread||0)*radius,reach);
 const hit=(e,mul=1,source=h.g.position,big=true)=>{if(!live(e))return;G.legendDmg=(G.legendDmg||0)+damage*mul;hurt(e,damage*mul,txt,big,{x:source.x,z:source.z,kind:s.ground?'melee':'ranged'});if(s.kind!=='paw'&&s.kind!=='bloom'&&hitCues++<16)cue('impact',e.g.position,1.2,.38);};
 const roseFinale=()=>{ // 만개 폭발: 범위 안 모든 적에게 한 번 크게
  const R=s.area*radius,c=aim.clone().setY(groundY(aim.x,aim.z));
  groundMark(c,R*1.25,VIVID.duel,.65);pillar(c,R*.42,11,0xffd36a,.6);
  for(let i=0;i<8;i++){const a=angle+i*Math.PI/4;streak(c.clone().setY(c.y+.9),{x:c.x+Math.sin(a)*R*1.2,z:c.z+Math.cos(a)*R*1.2},i%2?0xfff6dc:VIVID.duel,{w:.45,dur:.45});}
  G.shake=Math.max(G.shake||0,awakened?.6:.45);Snd.play('glass',{pos:aim,rate:1.2,force:true});Snd.play('boom',{pos:aim,vol:.8,rate:1.1,force:true});
  for(const e of eligible())if(distance(e.g.position,aim)<=R)hit(e,s.finaleK);
 };
 const burn=s.burnDps?createHellfireBurn(h):null;
 const eligible=()=>G.enemies.filter(e=>live(e)&&(!s.ground||!e.E.fly));
 let cat=null,flight=null,catFade=0,stopVoice=null,shared=null,allyShell=null,closingRing=null,catImpact=false;
 const voices=[];
 const close=()=>{burn?.clear();rose?.dispose();skillCues.clear(root);for(const stop of voices)stop();stopVoice?.();stopVoice=null;cat?.traverse(o=>{if(o.isInstancedMesh)o.dispose();});scene.remove(root);disposeOwned(root);if(h.eShield===shield)h.eShield=null;if(shared&&shared.ally.eShield===shared.shield)shared.ally.eShield=null;};
 const shoot=(a,hits=new Set(),limit=1)=>{const m=bolt(color,s.b),d=new THREE.Vector3(Math.sin(a),0,Math.cos(a));m.position.copy(h.g.position).setY(groundY(h.g.position.x,h.g.position.z)+1.3);m.rotation.y=a;m.scale.setScalar(radius);root.add(m);bolts.push({m,d,hits,left:limit,dist:0});};
 let field=null,fieldRing=null,blades=null,rose=null,shell=null;
 const burnMarks=new Map();
 if(s.kind==='field'){
  field=new THREE.Group();field.position.set(aim.x,groundY(aim.x,aim.z)+.15,aim.z);root.add(field);fieldRing=ring(root,aim,s.area*radius,color);if(closingIce){closingRing=ring(root,aim,s.area*radius,0xd2f9ff);closingRing.visible=false;}
  const g=new THREE.ConeGeometry(s.b==='frost'?.16:.45,s.b==='frost'?.8:4.8,6),mat=mesh(g,color,.65).material;
  for(let i=0;i<(s.b==='frost'?24:9);i++){const m=new THREE.Mesh(g,mat),a=i*2.4,r=(.3+(i%5)/5)*s.area*radius;m.position.set(Math.sin(a)*r,s.b==='frost'?1+(i%4)*.65:1.2,Math.cos(a)*r);field.add(m);}
 }else if(s.kind==='shield'){
  shell=new THREE.Mesh(new THREE.SphereGeometry(2.3,28,18),new THREE.MeshBasicMaterial({color:VIVID.paladin,transparent:true,opacity:.3,depthWrite:false,side:THREE.DoubleSide,toneMapped:false}));root.add(shell);ring(root,origin,s.area*radius,color);
  const edge=new THREE.Mesh(new THREE.TorusGeometry(2.3,.07,6,48),new THREE.MeshBasicMaterial({color:0xfff1b0,transparent:true,opacity:.9,depthWrite:false,toneMapped:false}));edge.rotation.x=Math.PI/2;shell.add(edge); // 방벽 허리띠 (잘 보이게)
  const crest=mesh(new THREE.CircleGeometry(.7,6),color,.8);crest.position.set(0,0,2.25);shell.add(crest);
 }else if(s.kind==='cone'){
  // 예전 얇은 도넛 3개(0.14초) → 타격마다 굵은 초승달 베기 (fire 안 fanSlash · render/skill-fx.js)
 }else if(s.kind==='bloom'){
  ring(root,aim,s.area*radius,color);
 }else{const m=ring(root,origin,1.6,color);m.userData.charge=true;}
 const fieldHit=()=>{for(const e of eligible())if(distance(e.g.position,aim)<=s.area*radius){hit(e);if(!live(e))continue;if(burn)burn.add(e,G.t,baseDamage*s.burnDps*(s.damageMul||1),s.burnDuration);if(s.slow){e.slowAmt=Math.max(e.slowT>0?e.slowAmt||0:0,e.E.boss?s.bossSlow:s.slow);e.slowT=Math.max(e.slowT||0,.65);}}};
 const fire=()=>{
  if(s.kind!=='paw'){
   // Field accents on onset/final pulse; other skills accent their real shots/strikes.
   if(s.b!=='thorn'&&s.b!=='duel'&&(s.kind!=='field'||fired===0||fired===s.ticks-1)){const stop=Snd.skill?.(s.b,s.kind==='field'?aim:h.g.position);if(stop)voices.push(stop);}
   if(s.kind==='bloom'){}else if(s.kind==='field'||s.kind==='shield')cue('pulse',s.kind==='field'?aim:h.g.position,s.area*radius,.32);
   else cue('pulse',h.g.position,s.kind==='cone'?1.8:1.25,.32);
  }
  if(s.kind==='cone'&&fired<s.ticks-1)h.ch.strikeAt?.(coneClip(fired+1),s.interval);
  if(s.kind==='fan')for(const k of [-1,0,1])shoot(angle+k*s.spread*radius,sharedHits,99);
  else if(s.kind==='line'){if(s.b==='thorn')thornShotFeedback(h);if(roseJudgment)cue('aim',origin,1.35,.24,angle,reach);shoot(angle);
   const o=h.g.position,first=eligible().map(e=>{const dx=e.g.position.x-o.x,dz=e.g.position.z-o.z,al=dx*dir.x+dz*dir.z;return {al,d2:dx*dx+dz*dz-al*al};}).filter(x=>x.al>0&&x.al<=reach&&x.d2<=(s.width*radius+.4)**2).sort((a,b)=>a.al-b.al)[0];
   const len=first?first.al+.6:reach,vc=VIVID[s.b]||color,end=o.clone().addScaledVector(dir,len);
   streak(o.clone().setY(1.3),end,vc,{w:s.b==='hawk'?.8:.6,dur:.45,y:1.3});groundMark(o,2,vc,.3);if(first){groundMark(end,2.2,vc,.4);pillar(end,.7,4,vc,.4);G.shake=Math.max(G.shake||0,.3);}}
  else if(s.kind==='paw'){
   cat=createCatSpirit();cat.scale.setScalar(1.9*radius);root.add(cat);flight=giantCat?{x:origin.x,z:origin.z,dx:dir.x,dz:dir.z,time:0,dist:0,done:false,left:AWAKENING_CAT_LIMIT}:catFlight(origin,dir,s);
   cat.position.set(origin.x,groundY(origin.x,origin.z)+1.2,origin.z);cat.rotation.y=angle;stopVoice=Snd.meow?.(origin)||null;
  }
  else if(s.kind==='field')fieldHit();
  else if(s.kind==='shield'){shield=grantEShield(h,s,G.t);pillar(h.g.position,1.6,6,VIVID.paladin,.6);groundMark(h.g.position,s.area*radius,VIVID.paladin,.5);if(shieldShare){shared=shareAwakeningShield(h,G.heroes||[],s,G.t);if(shared){if(!mobileApp)Snd.combatCue?.('awakening_twin_shield',shared.ally.g.position);allyShell=mesh(new THREE.SphereGeometry(1.8,16,10),color,.14);root.add(allyShell);}}for(const e of eligible())if(distance(e.g.position,h.g.position)<=s.area*radius)hit(e);}
  else if(s.kind==='cone'){
   const center=h.g.position,vc=VIVID[s.b]||color,last=fired===s.ticks-1;
   fanSlash(center,angle,s.area*radius*1.05,Math.min(Math.PI*1.9,s.arc*2*radius+.3),vc,{dur:.32,y:1,dir:fired%2?-1:1,sweep:.9,inner:.25});
   if(last){groundMark(center,s.area*radius,vc,.45);G.shake=Math.max(G.shake||0,.25);}
   for(const e of eligible()){const dx=e.g.position.x-center.x,dz=e.g.position.z-center.z,d=Math.hypot(dx,dz),dot=d?Math.max(-1,Math.min(1,(dx*dir.x+dz*dir.z)/d)):1;
    if(d<=s.area*radius&&Math.acos(dot)<=Math.min(Math.PI*.9,s.arc*radius)){hit(e);if(live(e)&&s.knockBase&&fired===s.ticks-1&&!e.E.boss){knock(e,center.x,center.z,s.knockBase*(s.knock||1),.6);}}}
  }else if(s.kind==='bloom'){
   const R=s.area*radius,c=aim.clone().setY(groundY(aim.x,aim.z));
   if(!fired){
    // 쌍권총으로 장미 씨앗을 쏜다 → 그 자리에 거대한 장미가 핀다
    const ch=h.ch;ch.aimWeapons?.(h.face);h.g.updateMatrixWorld(true);
    for(const k of [0,1]){const from=ch.muz?.[k]?.getWorldPosition(new THREE.Vector3())||h.g.position.clone().setY(1.4),f=ch.flashes?.[k];if(f){f.t=.07*2;f.big=2;f.g.visible=true;f.g.rotation.y=angle;}ch.gunKick?.(k);streak(from,aim,k?0xffffff:VIVID.duel,{w:.5,dur:.35,y:1.3});}
    h.gunT=Math.max(h.gunT||0,.24);Snd.gun(h.g.position,{rate:.8,vol:1.1,skill:true});Snd.whoosh(aim,s.ticks*s.interval+.3,260,2600,.55);
    rose=createRoseBloom(root,c,R,s.ticks*s.interval+.1,mobileApp);
   }
   groundMark(c,R,fired%2?0xfff0c4:VIVID.duel,.3);fanSlash(c,angle+fired*2.1,R,3.6,fired%2?0xfff6dc:VIVID.duel,{dur:.3,y:.7+(fired%3)*.55,sweep:2.2,inner:.55});
   for(const e of eligible())if(distance(e.g.position,aim)<=R)hit(e,1,h.g.position,false);
  }
 };
 FX.push(dt=>{
  const owned=(G.heroes?.includes(h)||G.hero===h),inBattle=['build','wave'].includes(G.phase)&&G.screen!=='town';
  if(!owned||!h.g.parent||h.dead>0||h.warpT>0||G.tiles!==terrain||!inBattle){close();return false;}
  time+=dt;skillCues.update(root,dt);
  if(field){field.visible=time>=s.cast&&time<s.cast+s.duration;fieldRing.visible=time<s.cast+s.duration;field.rotation.y+=dt*(s.b==='frost'?1.1:.25);const fade=Math.min(1,Math.max(0,(s.cast+s.duration-time)/.3));
   for(let i=0;i<field.children.length;i++){const m=field.children[i];m.rotation.z+=dt*(s.b==='frost'?2:.1);m.material.opacity=(s.b==='frost'?.52:.48)*fade;
    if(s.b==='frost')m.position.y=3.4-((i*.47+time*3.5)%2.8);else m.scale.y=.8+.22*Math.sin(time*12+i*2.4);}}

  if(closingRing){const left=s.cast+s.duration-time;closingRing.visible=left>0&&left<=.55;if(closingRing.visible){const f=left/.55;closingRing.scale.set(f,f,1);closingRing.material.opacity=.85;}}
  if(allyShell){const a=shared.ally;allyShell.visible=!!a.g.parent&&a.hp>0&&a.eShield===shared.shield&&shared.shield.until>G.t;if(allyShell.visible)allyShell.position.set(a.g.position.x,a.g.position.y+1.25,a.g.position.z);}
  if(shell){shell.visible=!shieldShare||!shield||h.eShield===shield;shell.position.copy(h.g.position);shell.position.y+=1.4;shell.rotation.y=time*.35;shell.material.opacity=shield?.value?Math.max(.12,.32*shield.value/shield.initial):.2;}
  if(blades){blades.position.copy(h.g.position);blades.rotation.y=angle;const strike=Math.max(0,Math.floor((time-s.cast)/s.interval)),age=time-s.cast-strike*s.interval;
   blades.visible=time>=s.cast&&strike<s.ticks&&age<.14;blades.rotation.y=angle+(strike%2?1:-1)*(.25-age*3);blades.scale.setScalar(.82+Math.min(1,age/.14)*.18);
   for(const m of blades.children)m.material.opacity=.75*Math.max(0,1-age/.16);}
  rose?.update(time-s.cast);
  const count=s.kind==='paw'?1:(s.ticks||1),interval=s.kind==='field'?s.duration/s.ticks:(s.interval||1);
  while(fired<count&&time>=s.cast+fired*interval){fire();fired++;}
  burn?.step(G.t,(e,d)=>{G.legendDmg=(G.legendDmg||0)+d;hurt(e,d,txt,false,{x:origin.x,z:origin.z,kind:'ranged'});},burn?.size?new Set(G.enemies):null);
  if(burn){
   for(const m of burnMarks.values())m.visible=false;
   burn.visit(e=>{
    let m=burnMarks.get(e);
    if(!m&&burnMarks.size<16){m=mesh(new THREE.ConeGeometry(.22,.8,5),0xff9b37,.6);root.add(m);burnMarks.set(e,m);}
    if(m){m.visible=true;m.position.copy(e.g.position);m.position.y+=(e.E.fly?3:1.8)+.12*Math.sin(time*12);m.scale.setScalar(.85+.15*Math.sin(time*16));m.rotation.y=time*3;}
   });
  }
  if(cat){
   if(!flight.done&&giantCat){
    const prev=flight.dist;flight.dist=Math.min(reach,prev+26*dt);flight.time+=dt;
    for(const e of awakeningCatHits(G.enemies,origin,dir,prev,flight.dist,s.width*radius,sharedHits,flight.left)){
     if(!catImpact&&!mobileApp){catImpact=true;Snd.combatCue?.('awakening_cat_impact',e.g.position);}
     sharedHits.add(e);flight.left--;hit(e,2.2,{x:origin.x,z:origin.z});
    }
    flight.x=origin.x+dir.x*flight.dist;flight.z=origin.z+dir.z*flight.dist;flight.done=flight.dist>=reach;
   }else if(!flight.done)stepCatFlight(flight,dt,G.enemies,G.t,e=>hit(e,1,{x:flight.x-flight.dx,z:flight.z-flight.dz}));else catFade+=dt;
   const facing=flight.target||flight.seek,targetHeight=facing?.E.fly?facing.g.position.y+3:groundY(flight.x,flight.z)+1.2;
   cat.position.set(flight.x,flight.target?targetHeight:cat.position.y+(targetHeight-cat.position.y)*Math.min(1,dt*16),flight.z);cat.rotation.y=Math.atan2(flight.dx,flight.dz);
   const fade=Math.max(0,1-catFade/.18),appear=Math.min(1,Math.max(.01,(time-s.cast)/.09));cat.scale.setScalar((giantCat?3.15:1.9)*radius*appear*(1+catFade));animateCatSpirit(cat,flight.time,flight.pulse,fade);
   if(flight.done&&catFade>=.18){close();return false;}
  }
  for(let i=bolts.length-1;i>=0;i--){const b=bolts[i],p=b.m.position,from=p.clone(),step=Math.min((s.kind==='paw'?24:65)*dt,reach-b.dist);p.addScaledVector(b.d,step);b.dist+=step;
   const candidates=eligible().map(e=>{const dx=e.g.position.x-from.x,dz=e.g.position.z-from.z,along=dx*b.d.x+dz*b.d.z,t=Math.max(0,Math.min(step,along));return {e,along,d2:(dx-b.d.x*t)**2+(dz-b.d.z*t)**2};}).filter(x=>x.along>=0&&x.along<=step&&!b.hits.has(x.e)&&x.d2<=(s.width*radius)**2).sort((a,b)=>a.along-b.along);
   for(const {e} of candidates){
    b.hits.add(e);const priority=roseJudgment&&(e.E.elite||e.E.boss);
    if(roseJudgment)cue('pulse',e.g.position,priority?2.2:1.75,.46);
    hit(e,priority?s.priorityDamage:1);if(--b.left<=0)break;
   }
   if(b.left<=0||b.dist>=reach){root.remove(b.m);disposeOwned(b.m);bolts.splice(i,1);}
  }
  if(s.kind==='field'&&time>=s.cast+s.duration&&!ended){ended=true;if(closingIce&&!mobileApp)Snd.combatCue?.('awakening_frost_collapse',aim);if(s.freeze)for(const e of eligible())if(distance(e.g.position,aim)<=s.area*radius){e.stunT=Math.max(e.stunT||0,Math.min(e.E.boss?.25:.75,(e.E.boss?s.bossFreeze:s.freeze)*(s.cc||1)));e.frozen=true;}}
  if(rose&&!ended&&time>=s.cast+s.ticks*s.interval+.1){roseFinale();ended=true;}
  const duration=s.kind==='bloom'?s.cast+s.ticks*s.interval+.75:s.kind==='field'?s.cast+s.duration:s.kind==='shield'?s.cast+Math.min(8,s.duration*(s.durationMul||1)):s.cast+(count-1)*interval+.3;
  if(s.kind!=='paw'&&(s.kind==='shield'&&shield&&h.eShield!==shield&&(!shared||shared.ally.eShield!==shared.shield)||time>=duration&&!(burn?.size)&&bolts.length===0&&!skillCues.has(root))){close();return false;}
  return true;
 });
 return true;
}
