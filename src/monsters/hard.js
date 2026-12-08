import * as THREE from 'three';
import { scene } from '../render/scene.js';
import { G } from '../core/state.js';
import { STAGE } from '../core/grid.js';
import { hardEnemy, pulseStep, hardHit, hardDirection, hardShape } from '../data/hard.js';
import { ringFx } from '../render/vfx.js';
import { heroDamage } from '../heroes/hero.js';
import { infernoEnemy, enragedEnemy } from '../data/inferno.js';
import { activePacts } from '../core/pacts.js';
import { banner } from '../ui/hud.js';

export function hardDefinition(base, elite, summoned) {
  const stage = G.practiceSandbox ? G.practiceHard : STAGE;
  const E = stage?.hard ? hardEnemy(base,elite,!!summoned,G.enemies.filter(e=>!e.dead&&e.E.hardElite).length,stage.attackMul) : base;
  return stage?.inferno ? infernoEnemy(E, activePacts()) : E;
}
export function hardTick(e,dt) {
  const stage = G.practiceSandbox ? G.practiceHard : STAGE;
  if(stage?.inferno)infernoTick(e,dt);
  if(!stage?.hard||!(e.E.hardElite||e.E.boss))return false;
  // Skill-only minibosses (e.g. storm sentinel) retain their native attack cycle.
  if(['storm-ring','machine-grid','abyss-cross','citadel-seal'].includes(stage.rule)&&!(e.E.dps>0))return false;
  const heroes=(G.heroes.length?G.heroes:[G.hero]).filter(h=>h&&h.dead<=0);
  const h=heroes.reduce((a,h)=>!a||h.g.position.distanceToSquared(e.g.position)<a.g.position.distanceToSquared(e.g.position)?h:a,null);
  const event=pulseStep(e,dt,h?.g.position,e.E.boss,stage.rule);
  if(event?.kind==='warn'){if(hardShape(event))chapterWarning(event,e);else warning(event);}
  if(event?.kind==='hit'){
    if(hardShape(event))chapterWarning(event,null);else ringFx(event.p,event.rule==='ash-eruption'?3.6:3.2,0xffc55a,.25);
    for(const h of heroes)if(hardHit(event,h.g.position)){heroDamage(e.E.dps*(['desert-twin','storm-ring','machine-grid','abyss-cross','citadel-seal'].includes(event.rule)?.55:hardShape(event)?1.2:event.rule==='ash-eruption'?1.5:1.4),h);if(event.rule==='ice-fracture')h.hardSlowUntil=Math.max(h.hardSlowUntil||0,G.t+1.5);}
    G.hardPulseHits=(G.hardPulseHits||0)+1;
  }
  return !!e.hardCast;
}

// Owned warning mesh uses the existing effect lifecycle (expiry and return both dispose it).
function warning(event){
 if(event.rule!=='ice-fracture'&&event.rule!=='ash-eruption'){ringFx(event.p,3.2,0xff6344,1.2);return;}
 // Telegraphs must stay visible across raised terrain; only the new chapters
 // use this fixed-footprint overlay. Collision still comes from hardHit.
 const ice=event.rule==='ice-fracture';
 const geometry=ice?new THREE.PlaneGeometry(2.7,10):new THREE.RingGeometry(3.25,3.6,48);
 const m=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color:ice?0x65dfff:0xff903d,transparent:true,opacity:.65,side:THREE.DoubleSide,depthWrite:false,depthTest:false,toneMapped:false}));
 m.renderOrder=20;
 if(!ice){m.rotation.x=-Math.PI/2;m.position.set(event.p.x,.22,event.p.z);scene.add(m);G.fxs.push({m,t:0,dur:1.5,kind:'hard-circle'});return;}
 const u=hardDirection(event);
 m.rotation.set(-Math.PI/2,0,Math.atan2(u.x,u.z));m.position.set(event.from.x+u.x*5,.22,event.from.z+u.z*5);scene.add(m);G.fxs.push({m,t:0,dur:1.35,kind:'hard-line'});
}

// Each mesh belongs to G.fxs; cancelled/dead casters release it on the next fx update.
function chapterWarning(event,owner){
 const shape=hardShape(event),live=owner?()=>!owner.dead&&owner.dying===undefined&&!(owner.stunT>0)&&!!owner.hardCast:undefined;
 const angles=shape.kind==='cross'?[shape.angle,shape.angle+Math.PI/2]:[shape.angle||0];
 const footprints=shape.kind==='lanes'?shape.offsets.map(offset=>({angle:shape.angle,offset})):angles.map(angle=>({angle,offset:0}));
 for(const {angle,offset} of footprints){
  const geometry=shape.kind==='annulus'?new THREE.RingGeometry(shape.inner,shape.outer,64):new THREE.PlaneGeometry(shape.width,shape.length);
  const material=new THREE.MeshBasicMaterial({color:shape.color,transparent:true,opacity:.5,side:THREE.DoubleSide,depthWrite:false,depthTest:false,toneMapped:false});
  const m=new THREE.Mesh(geometry,material);m.renderOrder=20;m.rotation.set(-Math.PI/2,0,shape.kind==='lanes'?-angle:angle);m.position.set(event.p.x+Math.cos(angle)*offset,.24,event.p.z+Math.sin(angle)*offset);scene.add(m);
  G.fxs.push({m,t:0,dur:owner?shape.dur:.25,kind:'hard-'+shape.kind,live});
  if(shape.kind==='lanes'){
   // An inward border keeps the visible outer edge exactly on the collision footprint.
   const w=shape.width/2,l=shape.length/2,b=.09;
   const frame=new THREE.Shape([new THREE.Vector2(-w,-l),new THREE.Vector2(w,-l),new THREE.Vector2(w,l),new THREE.Vector2(-w,l)]);
   frame.holes.push(new THREE.Path([new THREE.Vector2(-w+b,-l+b),new THREE.Vector2(-w+b,l-b),new THREE.Vector2(w-b,l-b),new THREE.Vector2(w-b,-l+b)]));
   const edge=new THREE.Mesh(new THREE.ShapeGeometry(frame),new THREE.MeshBasicMaterial({color:0xb83112,transparent:true,opacity:.95,side:THREE.DoubleSide,depthWrite:false,depthTest:false,toneMapped:false}));
   edge.rotation.copy(m.rotation);edge.position.copy(m.position);edge.position.y+=.002;edge.renderOrder=21;scene.add(edge);
   G.fxs.push({m:edge,t:0,dur:owner?shape.dur:.25,kind:'hard-lane-edge',live});
  }
 }
}

// 헬 계약: 재생(초당 최대 체력 %)과 광폭 보스(체력 절반 아래에서 한 번 강해짐)
function infernoTick(e,dt){
 if(e.dead||e.dying!==undefined)return;
 if(e.E.infernoRegen&&e.hp<e.max)e.hp=Math.min(e.max,e.hp+e.max*e.E.infernoRegen*dt);
 if(e.E.infernoEnrage&&e.hp<e.max*.5){e.E=enragedEnemy(e.E);banner('😡 '+(e.E.n||'보스')+' 광폭화!','#ff5a3c',1800);}
}
