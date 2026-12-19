import { updateKnockback } from './knockback.js';
import { abyssalStar } from '../data/abyssal-set.js';
import { ABYSSAL_STAR } from '../data/boss-sets.js';
import {legendFeedback} from '../render/legend-feedback.js';
import { skillAllowed } from '../data/hard-party.js';
import { awakeningESpec } from './awakening-e.js';
import { awakenFormCast } from '../render/awaken-form.js';
import { castAdvanceE } from './advance-e.js';
import { treeESkill, treeCooldown, treeSkillUsed } from '../data/skill-tree.js';
// ================= 전설 무기 스킬 =================
// Equipment procs use lsk/licd. Permanent Lv.10 E uses its own resolver/lcd, even without a weapon.
// (게임 난수 rand()를 쓰지 않고 별도 시드 난수를 써서 회귀 테스트 결정성을 해치지 않음). 지형은 파괴하지 않음.
import { Snd } from '../audio/audio.js';
import * as THREE from 'three';
import { QS, mulberry32 } from '../core/util.js';
import { G, later, heroFx, asSkill } from '../core/state.js';
import { scene } from '../render/scene.js';
import { disposeOwned, glow } from '../render/toon.js';
import { P, PB, debris, emit, ringFx } from '../render/vfx.js';
import { tickSkillFx, groundMark, pillar, streak } from '../render/skill-fx.js';
import { play } from '../render/characters.js';
import { makeArrow } from '../combat/projectiles.js';
import { hurt as hurt0 } from '../monsters/enemy.js';
import { groundY } from '../monsters/ai.js';
import { ARTILLERY, artilleryTargets, equipProc } from '../data/gear-proc-pc.js';
import { createGearArtilleryFx } from '../render/gear-artillery.js';
import { weaponProcFeed } from '../ui/weapon-proc-feed.js';
import { mobileApp } from '../ui/mobile-mode.js';
import { eSkillFor, eKeyFor, heroReachE } from '../data/hero-e.js';
import { procTargets } from '../data/legend-procs.js';
import { banner } from '../ui/hud.js';
import { mouseGround } from '../ui/input.js';
import { hero, heroTip, stat } from './hero.js';
import { ricochet, rosebarrage, updGun, gunFlash } from './gunner.js';
import { pawstorm, pawCanProc, tigerdash, updFtFx } from './fighter.js';

const lr = mulberry32(((+QS.get('rng') || (Math.random() * 1e9 | 0)) ^ 0x1e9e7d) >>> 0);
let lrNext = lr; const LR = () => lrNext(); G.legendSeed = s => { lrNext = mulberry32(s >>> 0); }; // 테스트: 발동 난수 고정
const FX = G.lfx = heroFx(); G.legendN = {}; // 발동 횟수 (테스트용)
G.legendDmg = 0; const hurt = (e, d, ...a) => { if (!e.dead) G.legendDmg += d; hurt0(e, d, ...a); };
const count = k => G.legendN[k] = (G.legendN[k] || 0) + 1;
let lastPT = 'mouse'; addEventListener('pointerdown', e => { lastPT = e.pointerType; }, true);
const ADD = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
const alive = () => G.enemies.filter(e => !e.dead && e.dying === undefined);
const d2 = (e, x, z) => { const dx = e.g.position.x - x, dz = e.g.position.z - z; return dx * dx + dz * dz; };
const fade = (m, dur) => { scene.add(m); G.fxs.push({ m, t: 0, dur, kind: 'fade' }); };
export const legendSkill = () => hero?.lsk ? equipProc(hero.lsk) : null;
export const heroEKey = () => hero ? eKeyFor(hero.cls, hero.C.level || 1, hero.adv) : null;
export const legendActive = () => {const s=hero?eSkillFor(hero.cls,hero.C.level||1,hero.adv):null;return heroReachE(awakeningESpec(hero,hero?.treeMods?treeESkill(s,hero.treeMods):s),hero?stat.range():0);};
export const legendCd = () => { const s = legendActive(); if(!s)return 0;const base=s.cd*(1-Math.min(40,hero.eq?.cdr||0)/100);return hero.treeMods?.eCd?treeCooldown(base,s.cd,hero.treeMods.eCd):base; };

// 목표 지점: 마우스는 커서 위치, 터치(버튼을 누름)는 영웅 근처 적이 가장 많이 모인 곳 → 없으면 바라보는 방향
function aim(maxD, at, facingOnly=false) {
  const h = hero.g.position;
  if (at && at.isVector3) { const t = at.clone().setY(0); if (t.distanceTo(h) > maxD) t.sub(h).setY(0).setLength(maxD).add(h); return t; }
  if (lastPT === 'mouse' && mouseGround.lengthSq() > 0) { const t = mouseGround.clone().setY(0); if (t.distanceTo(h) > maxD) t.sub(h).setY(0).setLength(maxD).add(h); return t; }
  if(facingOnly)return new THREE.Vector3(h.x+Math.sin(hero.face)*maxD,0,h.z+Math.cos(hero.face)*maxD);
  let best = null, bn = -1; const L = alive();
  for (const e of L) { if (d2(e, h.x, h.z) > maxD * maxD) continue; let n = 0; for (const o of L) if (d2(o, e.g.position.x, e.g.position.z) < 16) n++; if (n > bn) { bn = n; best = e; } }
  if (best) return new THREE.Vector3(best.g.position.x, 0, best.g.position.z);
  return new THREE.Vector3(h.x + Math.sin(hero.face) * 6, 0, h.z + Math.cos(hero.face) * 6);
}

// ---------- proc (기본 공격 직후 호출) ----------
export function legendProc(t, attack) { const k0 = G.procHit; try { return asSkill(() => legendProc0(t, attack)); } finally { G.procHit = k0; } } // 피해 미터: 전설 효과 = 스킬 피해
function legendProc0(t, attack) {
  if (hero?.cls === 'mechanic') return; // No proc can run for an old restored character context.
  const s = legendSkill(); if (!s || s.type !== 'proc' || hero.licd > 0 || !t || t.dead) return;
  if (hero.cls === 'fighter' && !pawCanProc(t, attack)) return; // 빗나감·사거리 이탈은 확률/쿨다운을 소비하지 않음
  if (s.max && !procTargets(s, t, G.enemies, G.t, attack).length) return;
  const ch = hero.lsk === 'foxcall' && attack?.mode === 'ranged' && hero.adv?.k === 'dragon' ? .2 : s.chance;
  if (LR() >= (G.legendForce ? 1 : ch)) return; hero.licd = s.icd; count(hero.lsk); G.procHit = G.procK?.(s.icd, 1 / Math.max(.01, G.legendForce ? 1 : ch)) ?? 1;
  if (hero.lsk === 'foxcall') { if (G.gumihoCall) G.gumihoCall(hero, t, stat.dmg()); return; }
  const oldProc = ({ multishot, frostorb, boomerang, pawstorm })[hero.lsk];
  if (s === ARTILLERY) { artillery(t,s); return; }
  // A ricochet needs a second target. Report it only when the first tracer really appears.
  if (hero.lsk === 'ricochet') { const caster = hero; ricochet(t,s,4,true,() => legendFeedback(caster,t,s,[],FX,true)); return; }
  if (oldProc) {
    if (!mobileApp) Snd.combatCue?.('gear_' + hero.lsk, hero.g.position);
    legendFeedback(hero,t,s,[],FX,true); oldProc(t, s, attack);
  } else impactProc(t, s, attack);
}
let artilleryFx = null, artilleryMap = null;
const battleFx = () => (!G.screen || G.screen === 'game' || G.screen === 'run') && ['build','wave'].includes(G.phase);
export function updateGearArtillery(dt) {
  if (!artilleryFx || artilleryMap === null) return;
  if (G.tiles !== artilleryMap || !battleFx()) { artilleryFx.clear(); artilleryMap=null; return; }
  artilleryFx.update(dt);
}

function artillery(target, s) {
  if (!battleFx()) return;
  const caster=hero, map=G.tiles, wave=G.wave;
  const {x,z}=target.g.position, damage=stat.dmg()*s.mul;
  const src={x:caster.g.position.x,z:caster.g.position.z,kind:'ranged'};
  const fx=artilleryFx ||= createGearArtilleryFx({scene,groundY});
  if (map!==artilleryMap) { fx.clear(); artilleryMap=map; }
  const cancel=fx.mark(x,z,s.delay,s.radius);
  weaponProcFeed.record(document.getElementById('weaponProcFeed'),G,caster,s,performance.now());
  const point=new THREE.Vector3(x,groundY(x,z),z);
  Snd.combatCue?.('artillery_call',point);
  later(s.delay,()=> {
    if (G.tiles!==map || G.wave!==wave || !battleFx() || (G.hero!==caster && !G.heroes?.includes(caster))) {
      if (typeof cancel==='function') cancel();
      return;
    }
    if (typeof cancel==='function') cancel();
    fx.strike(x,z,s.radius);
    Snd.combatCue?.('artillery_impact',point);
    Snd.play('boom',{pos:point,rate:.8,vol:.55});
    G.shake=Math.max(G.shake||0,.22);
    for(const e of artilleryTargets(G.enemies,x,z,G.t)) hurt(e,damage,'#ffda9c',true,src);
  });
}

// Immediate bounded follow-up to a basic attack. No new timers/projectile ownership or recursive proc calls.
function impactProc(t, s, attack) {
  const targets = procTargets(s, t, G.enemies, G.t, attack), dmg = stat.dmg() * s.mul;
  for (const e of targets) {
    hurt(e, dmg, '#'+s.color.toString(16), false, { x: hero.g.position.x, z: hero.g.position.z, kind: s.ground || (s.h === 'fighter' && attack?.mode !== 'ranged') ? 'melee' : 'ranged' });
    if (!e.dead && s.slow) { e.slowAmt = e.slowT > 0 ? Math.max(e.slowAmt || 0, s.slow) : s.slow; e.slowT = Math.max(e.slowT || 0, s.slowTime); }
    emit(P, e.g.position.x, e.g.position.y + 1.3, e.g.position.z, 12, s.color, 4, .35);
  }
  if (targets.length) {
    ringFx(t.g.position, s.radius || .8, s.color, .25);
    // 잘 보이게 (2026-12-09): 바닥 충격파 + 맞은 적마다 빛기둥 + 직선형(관통·장미)은 영웅→대상 광선
    groundMark(t.g.position, Math.max(1.5, (s.radius || .8) * 1.2), s.color, .4);
    for (const e of targets) pillar(e.g.position, .6, 2.8, s.color, .35);
    if (hero.lsk === 'pierce' || hero.lsk === 'rosebarrage') streak(hero.g.position.clone().setY(1.3), t.g.position, s.color, { w: .35, dur: .3, y: 1.3 });
    if (mobileApp) Snd.play('zap', { pos: t.g.position, vol: .35, rate: 1.5 });
    else Snd.combatCue?.('gear_' + hero.lsk,t.g.position);
  }
  legendFeedback(hero,t,s,targets,FX);
}
// 멀티샷: 황금 화살 5발 부채꼴
function multishot(t, s) {
  const from = heroTip(), a0 = Math.atan2(t.g.position.x - from.x, t.g.position.z - from.z), dmg = stat.dmg() * s.mul, max = stat.range() * 1.25 + 4;
  Snd.play('draw', { pos: from, rate: 1.3 }); for (let k = 0; k < 3; k++) Snd.play('bolt', { pos: from, delay: k * .04, rate: 1.1 + k * .15, force: true });
  emit(P, from.x, from.y, from.z, 24, 0xffd86a, 5, .35, 0, .6); ringFx(hero.g.position, 1.8, 0xffd86a, .3);
  for (let i = -2; i <= 2; i++) { const a = a0 + i * .2, m = makeArrow(0xffd86a); m.scale.setScalar(1.35); m.position.copy(from); m.rotation.y = a; scene.add(m);
    const dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)); let dist = 0;
    FX.push(dt => { const st = 34 * dt; m.position.addScaledVector(dir, st); dist += st; m.position.y = Math.max(.9, m.position.y - dt * 1.2);
      emit(P, m.position.x, m.position.y, m.position.z, 1, 0xffc84a, .3, .3, 0, 0);
      for (const e of alive()) if (d2(e, m.position.x, m.position.z) < .8) { hurt(e, dmg, '#ffe08a', false, { x: m.position.x - dir.x, z: m.position.z - dir.z, kind: 'ranged' }); emit(P, m.position.x, m.position.y, m.position.z, 10, 0xffe08a, 4, .3); scene.remove(m); return false; }
      if (dist > max) { scene.remove(m); return false; } return true; }); }
}
// 프로즌 오브: 느린 얼음 구체 — 주변 피해·둔화, 끝에서 폭발해 빙결
function frostorb(t, s) {
  const from = heroTip(), dir = new THREE.Vector3(t.g.position.x - from.x, 0, t.g.position.z - from.z).normalize(), base = stat.dmg();
  const g = new THREE.Group(), core = new THREE.Mesh(new THREE.IcosahedronGeometry(.55, 1), glow(0xbaf4ff, 4)), aura = new THREE.Mesh(new THREE.SphereGeometry(2.2, 20, 14), ADD(0x5ac8ff));
  aura.material.opacity = .16; const ring = new THREE.Mesh(new THREE.RingGeometry(2, 2.25, 40), ADD(0x9ae8ff)); ring.rotation.x = -Math.PI / 2; ring.position.y = -1.1; ring.material.opacity = .6;
  g.add(core, aura, ring); g.position.set(from.x, 1.4, from.z); scene.add(g);
  Snd.play('magic', { pos: from, rate: 1.7, force: true }); Snd.play('glass', { pos: from, rate: 1.5, vol: .5 }); emit(P, from.x, from.y, from.z, 30, 0x9ae8ff, 5, .5, 0, 1);
  let life = Math.max(1.2, Math.min(3, (Math.hypot(t.g.position.x - from.x, t.g.position.z - from.z) + 1.5) / 3.6)), tick = 0; // 대상 뒤쪽에서 폭발
  FX.push(dt => { life -= dt; tick -= dt; g.position.addScaledVector(dir, 3.6 * dt); core.rotation.x += dt * 3; core.rotation.y += dt * 4; aura.scale.setScalar(1 + Math.sin(G.t * 9) * .06); ring.rotation.z += dt * 2;
    g.position.y = 1.4 + Math.sin(G.t * 5) * .15; if (Math.random() < .9) { const a = Math.random() * 6.28; emit(P, g.position.x + Math.cos(a) * 1.6, g.position.y - .6, g.position.z + Math.sin(a) * 1.6, 1, 0xcaf6ff, .8, .6, -1, .2); }
    if (tick <= 0) { tick = .3; for (const e of alive()) if (d2(e, g.position.x, g.position.z) < 2.2 * 2.2) { e.slowT = Math.max(e.slowT, .6); e.slowAmt = Math.max(e.slowT > .6 ? e.slowAmt || 0 : 0, .5); hurt(e, base * s.mul, '#aee8ff'); } }
    if (life > 0) return true;
    scene.remove(g); disposeOwned(g); const p = g.position; ringFx(p, 3.4, 0xbaf4ff, .5); ringFx(p, 2.2, 0xffffff, .3); emit(P, p.x, p.y, p.z, 90, 0xbaf4ff, 9, .8, -6, 2); emit(PB, p.x, p.y, p.z, 14, 0x7ad8ff, 3, .6, 0, 1.5); debris(p.x, p.y, p.z, 10, [0xdaf6ff, 0x9ae0ff], 6);
    Snd.play('glass', { pos: p, force: true }); Snd.play('zap', { pos: p, rate: .7 });
    for (const e of alive()) if (d2(e, p.x, p.z) < 9) { hurt(e, base * 1.2, '#dff8ff', true); if (e.dead) continue; e.stunT = e.E.boss ? .4 : 1.1; e.frozen = true; }
    return false; });
}
// 회선대검: 회전하며 날아갔다 돌아오는 대검
function boomerang(t, s) {
  const h = hero.g.position, dir = new THREE.Vector3(t.g.position.x - h.x, 0, t.g.position.z - h.z).normalize(), dmg = stat.dmg() * s.mul;
  const g = new THREE.Group(), blade = new THREE.Mesh(new THREE.BoxGeometry(.32, .09, 2.6), glow(0xffe2a8, 2.2)), guard = new THREE.Mesh(new THREE.BoxGeometry(.9, .14, .16), glow(0xffa83a, 1.5)), trail = new THREE.Mesh(new THREE.RingGeometry(.9, 1.45, 32, 1, 0, Math.PI * 1.3), ADD(0xffa04a));
  blade.position.z = .7; guard.position.z = -.6; trail.rotation.x = -Math.PI / 2; trail.material.opacity = .45; g.add(blade, guard, trail); g.position.set(h.x, 1.2, h.z); scene.add(g);
  Snd.whoosh(h, .9, 300, 1800, .5); Snd.play('sword', { pos: h, rate: .8, force: true }); emit(P, h.x, 1.2, h.z, 16, 0xffb07a, 5, .3);
  let out = true, dist = 0, hit = new Set(), back = 0;
  FX.push(dt => { g.rotation.y += dt * 22; const p = g.position;
    if (out) { const st = 17 * dt; p.addScaledVector(dir, st); dist += st; if (dist > 8.5) { out = false; hit = new Set(); Snd.whoosh(p, .7, 400, 2000, .4); } }
    else { const hp = hero.g.position, v = new THREE.Vector3(hp.x - p.x, 0, hp.z - p.z), L = v.length(); back += dt; if (L < .9 || back > 2.5) { scene.remove(g); disposeOwned(g); emit(P, hp.x, 1.2, hp.z, 12, 0xffd0a0, 3, .3); Snd.play('hitArmor', { pos: hp, rate: 1.4 }); return false; } p.addScaledVector(v.normalize(), Math.min(L, 20 * dt)); }
    emit(P, p.x + Math.sin(g.rotation.y) * 1.4, 1.2, p.z + Math.cos(g.rotation.y) * 1.4, 2, 0xffa04a, .6, .3, 0, 0);
    for (const e of alive()) if (!e.E.fly && !hit.has(e) && d2(e, p.x, p.z) < 1.7 * 1.7) { hit.add(e); hurt(e, dmg, '#ffcf9a', false, { x: p.x, z: p.z, kind: 'melee' }); emit(P, e.g.position.x, 1.2, e.g.position.z, 10, 0xffc07a, 4, .3); }
    return true; });
}

// ---------- active ([E]) ----------
export function castLegend(at) { if (!skillAllowed(hero, 'E')) return false; return asSkill(castLegend0, at); }
function castLegend0(at) {
  const s = legendActive(); if (!s || !hero || hero.dead > 0 || hero.lcd > 0 || hero.eCastT > 0 || hero.leap || (hero.ft && hero.ft.leap) || (G.phase !== 'build' && G.phase !== 'wave')) { if (s && hero && hero.lcd > 0) Snd.play('error'); return false; }
  if (hero.warpT > 0) return false; hero.qPoseT=0;hero.ePoseT=0; hero.lcd = legendCd(); hero.spinT = 0; hero.roseT = 0; if (hero.swirl) hero.swirl.visible = false; const key = s.key; G.heroEN ||= {}; G.heroEN[key] = (G.heroEN[key] || 0) + 1;
  if (!s.kind) legendFeedback(hero,hero,s,[],FX,true);
  if (s.kind) castAdvanceE(s, aim((s.reach*(s.reachMul||1)) || 1, at,s.awakening&&s.b==='dragon'), FX); else if (key === 'rosebarrage') rosebarrage(s, aim(stat.range(), at)); else if (key === 'tigerdash') tigerdash(s, aim(10, at)); else ({ pierce, meteorstorm, quake })[key](s, at);
  if(!s.kind&&(key==='pierce'||key==='meteorstorm')){hero.ePoseT=Math.max(0,hero.atkT||0);hero.ePoseTerrain=G.tiles;}
  G.Snd?.voice?.(hero.cls+'_e',1,hero.adv?.k);if(s.awakening)awakenFormCast(hero); // 각성 변신 연출 (render/awaken-form.js)
  if(hero.treeMods?.weave||hero.treeMods?.pursuit||hero.treeMods?.pursuitRanged)treeSkillUsed(hero,'e',G.t);hero.autoSkillUntil = G.t + Math.max(.8, hero.atkT || 0); return true;
}
// 관통샷: 충전 → 일직선 모든 적 관통하는 황금 화살 + 큰 잔상
function pierce(s, at) {
  const tg = aim(stat.range(), at), h = hero.g.position, ang = hero.face = Math.atan2(tg.x - h.x, tg.z - h.z), CC = 0xffe07a; hero.path = []; banner('관통샷!', '#ffd86a', 800);
  play(hero.ch, hero.ch.acts.Ranged_Skill ? 'Ranged_Skill' : '2H_Ranged_Shoot', { once: true, force: true, speed: .9 }); hero.atkT = .9;
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(.25, 1), glow(CC, 6)); scene.add(orb); ringFx(h, 2.6, 0xffd86a, .45);
  Snd.play('draw', { pos: h, rate: .7, force: true }); Snd.whoosh(h, .45, 200, 3000, .4); let ch = 0;
  FX.push(dt => { ch += dt; hero.face = ang; const tip = heroTip(); orb.position.copy(tip); orb.scale.setScalar(1 + ch * 6); const a = Math.random() * 6.28; emit(P, tip.x + Math.cos(a) * 1.4, tip.y + Math.sin(a) * .8, tip.z + Math.sin(a) * 1.4, 2, 0xffe07a, -2.5, .3, 0, 0);
    if (ch < .4) return true; scene.remove(orb); disposeOwned(orb); fire(tip); return false; });
  const fire = from => {
    const dir = new THREE.Vector3(Math.sin(ang), 0, Math.cos(ang)), dmg = stat.dmg() * s.mul * stat.skillMul(), m = makeArrow(CC), hit = new Set(), L = stat.range(); let dist = 0;
    m.scale.set(3.2*(s.radius||1), 3.2*(s.radius||1), 2.4); m.position.copy(from).setY(1.3); m.rotation.y = ang; scene.add(m); const start = m.position.clone();
    Snd.play('bolt', { pos: from, rate: .55, force: true }); Snd.play('boom', { pos: from, vol: .4, rate: 1.6 }); Snd.whoosh(from, .6, 600, 4000, .5); G.shake = Math.max(G.shake || 0, .3); emit(PB, from.x, 1.3, from.z, 8, 0xffd86a, 4, .4, 0, .5);
    FX.push(dt => { const st = 60 * dt, px = m.position.x, pz = m.position.z; m.position.addScaledVector(dir, st); dist += st; const p = m.position;
      emit(PB, p.x, p.y, p.z, 2, 0xffc84a, .5, .35, 0, .3); emit(P, p.x, p.y, p.z, 6, 0xfff0b0, 1.5, .45, 0, .4);
      // 이번 프레임 이동 구간(선분) 기준 판정 → 느린 프레임(dt 0.05 = 3칸)에서도 적을 건너뛰지 않음
      const segD2 = e => { const ex = e.g.position.x - px, ez = e.g.position.z - pz, t = Math.max(0, Math.min(st, ex * dir.x + ez * dir.z)), qx = ex - dir.x * t, qz = ez - dir.z * t; return qx * qx + qz * qz; };
      for (const e of alive()) if (!hit.has(e) && segD2(e) < (1.3*(s.radius||1))**2) { hit.add(e); hurt(e, dmg, '#ffd86a', true); emit(P, e.g.position.x, 1.4, e.g.position.z, 20, 0xffe08a, 6, .4);
      }
      if (dist < L) return true; scene.remove(m);
      const len = start.distanceTo(p), beam = new THREE.Mesh(new THREE.CylinderGeometry(.18, .5, len, 10, 1, true), ADD(0xffd86a)); beam.rotation.set(Math.PI / 2, 0, 0); beam.position.set(0, 0, 0);
      const holder = new THREE.Group(); holder.add(beam); beam.position.z = len / 2; holder.position.copy(start); holder.rotation.y = ang; scene.add(holder); beam.material.opacity = .8; G.fxs.push({ m: beam, t: 0, dur: .6, kind: 'fade', holder });
      return false; });
  };
}
// 메테오 스톰: 거대 운석 6개
function meteorstorm(s, at) {
  const tg = aim(stat.range(), at), h = hero.g.position, dmg = stat.dmg() * s.mul * stat.skillMul(); hero.face = Math.atan2(tg.x - h.x, tg.z - h.z); hero.path = [];
  banner('메테오 스톰!', '#ff7a3a', 1000); play(hero.ch, 'Spellcast_Summon', { once: true, force: true }) || play(hero.ch, 'Spellcast_Long', { once: true, force: true, speed: 1.2 }); hero.atkT = 1.2;
  const warn = new THREE.Mesh(new THREE.CircleGeometry(5.2*(s.radius||1), 48), ADD(0xff3a1a)); warn.rotation.x = -Math.PI / 2; warn.position.set(tg.x, .25, tg.z); warn.material.opacity = .25; scene.add(warn); ringFx(tg, 6*(s.radius||1), 0xff5a2a, 1.6); ringFx(tg, 4*(s.radius||1), 0xffa04a, 1.2);
  emit(PB, h.x, 2.4, h.z, 10, 0xff6a2a, 3, .8, 3, 1); Snd.play('meteorCast', { pos: h, rate: .65, force: true }); Snd.whoosh(tg, 2, 120, 700, .6);
  let wt = 0; FX.push(dt => { wt += dt; warn.material.opacity = .18 + Math.abs(Math.sin(wt * 10)) * .2; if (wt < 2.3) return true; scene.remove(warn); disposeOwned(warn); return false; });
  for (let i = 0; i < 6; i++) later(.25 + i * .28, () => { const big = i === 5, a = LR() * 6.28, rr = big ? 0 : (1.2 + LR() * 2.8)*(s.radius||1), dest = new THREE.Vector3(tg.x + Math.cos(a) * rr, 0, tg.z + Math.sin(a) * rr), R = (big ? 4.2 : 3)*(s.radius||1);
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(big ? 2.2 : 1.5, 1), glow(big ? 0xff3a0a : 0xff6a1a, 6)), shell = new THREE.Mesh(new THREE.SphereGeometry(big ? 3.2 : 2.3, 16, 12), ADD(0xffb04a)); shell.material.opacity = .25; m.add(shell);
    m.position.set(dest.x - 10, 30, dest.z - 6); scene.add(m); const v = dest.clone().sub(m.position).normalize();
    FX.push(dt => { m.position.addScaledVector(v, 44 * dt); m.rotation.x += dt * 6; m.rotation.z += dt * 4; emit(P, m.position.x, m.position.y, m.position.z, 10, 0xff8a2a, 2.5, .55, 2, 2.5); emit(PB, m.position.x, m.position.y, m.position.z, 1, 0xff5a1a, 1, .5, 0, 1);
      if (m.position.y > .5) return true; scene.remove(m); disposeOwned(m);
      for (const e of alive()) if (d2(e, dest.x, dest.z) <= R * R) { e.slowT = Math.max(e.slowT, 1.2); e.slowAmt = Math.max(e.slowAmt || 0, .4); hurt(e, dmg * (big ? 1.5 : 1), '#ffb05a', true); }
      G.shake = Math.max(G.shake, big ? 1 : .5); ringFx(dest, R + 1, 0xff8a2a, .5); ringFx(dest, R * .6, 0xffe0a0, .3); emit(PB, dest.x, .5, dest.z, big ? 40 : 20, 0xff7a2a, big ? 10 : 7, .9, -4, 3); emit(P, dest.x, .5, dest.z, big ? 160 : 80, 0xffcc5a, big ? 14 : 10, 1, -14, 3);
      debris(dest.x, .5, dest.z, big ? 26 : 12, [0x3a2a2a, 0xff6a2a, 0x6a4a3a], big ? 10 : 7); scorch(dest, R); Snd.play('meteor', { pos: dest, force: true, rate: big ? .8 : 1 + i * .05 }); Snd.play('boom', { pos: dest, vol: big ? 1 : .7 });
      return false; }); });
}
function scorch(p, r) { const m = new THREE.Mesh(new THREE.CircleGeometry(r * .8, 32), new THREE.MeshBasicMaterial({ color: 0xff4a0a, transparent: true, opacity: .7, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); m.rotation.x = -Math.PI / 2; m.position.set(p.x, .22, p.z); fade(m, 1.2); }
// 천지파열무: 도약 → 내려찍기 충격파 + 균열 + 띄우기(기절)
function quake(s, at) {
  // 2026-12-13: 도약 없앰 — 제자리에서 힘을 모아 쿵 내려찍는다
  const h = hero.g.position, tg = aim(8, at), from = h.clone(), to = from.clone();
  hero.face = Math.atan2(tg.x - h.x, tg.z - h.z) || hero.face; hero.path = []; banner(s.pool ? '분화 일격!' : '천지파열무!', s.pool ? '#ff7a3a' : '#ffaa5a', 1000);
  // Meshy 세라: 칼을 치켜들었다가 0.6초 순간 내려베기 · 그 외: 잠깐 버틴 뒤(updLeap0) 내려찍기 클립
  const chop = !!(hero.ch.strike?.['1H_Melee_Attack_Chop'] && hero.ch.strikeAt?.('1H_Melee_Attack_Chop', .6));
  Snd.whoosh(h, .6, 200, 1400, .5); Snd.play('stomp', { pos: h, rate: 1.3 }); emit(P, h.x, .3, h.z, 30, 0xc8b090, 4, .5, -4, 1.5);
  hero.leap = { t: 0, dur: .6, from, to, s, chop: chop ? 1 : 0 };
  quakeCharge(from, 5.5 * (s.radius || 1), .6);
}
// hero.js updHero에서 hero.leap이 있을 때만 호출
export function updLeap(dt) { return asSkill(updLeap0, dt); }
function updLeap0(dt) {
  const L = hero.leap, p = hero.g.position; L.t += dt; const k = Math.min(1, L.t / L.dur);
  p.x = L.from.x; p.z = L.from.z; p.y = groundY(p.x, p.z); hero.g.rotation.y = hero.face;
  if (k > .55 && !L.chop) { L.chop = 1; play(hero.ch, '2H_Melee_Attack_Chop', { once: true, force: true, speed: 1.8 }); }
  emit(P, p.x + (Math.random() - .5) * 2, p.y + .2, p.z + (Math.random() - .5) * 2, 2, 0xffa04a, 1, .3, 3, .3);
  if (k < 1) return; hero.leap = null; p.y = groundY(p.x, p.z); hero.atkT = .5; smash(p.clone(), L.s);
}
function smash(c, s) {
  const R = 5.5*(s.radius||1), dmg = stat.dmg() * s.mul * stat.skillMul(); G.shake = Math.max(G.shake, 1.1);
  for (const e of alive()) if (!e.E.fly && d2(e, c.x, c.z) <= R * R) { hurt(e, dmg, '#ffb07a', true); if (!e.dead) { e.stunT = (e.E.boss ? .3 : .8)*(s.cc||1); e.kup = { t: 0, dur: e.stunT, h: e.E.boss ? .4 : 1.6 }; e.frozen = false; } }
  for (let i = 0; i < 3; i++) later(i * .1, () => ringFx(c, R + 1.5 - i, [0xffa04a, 0xffd0a0, 0xff6a2a][i], .55));
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), ADD(0xffb06a)); dome.position.set(c.x, .1, c.z); dome.material.opacity = .5; scene.add(dome);
  let dt0 = 0; FX.push(dt => { dt0 += dt; dome.scale.set(1 + dt0 * 16, 1 + dt0 * 6, 1 + dt0 * 16); dome.material.opacity = .5 * (1 - dt0 / .4); if (dt0 < .4) return true; scene.remove(dome); disposeOwned(dome); return false; });
  quakeBurst(c, R);
  emit(PB, c.x, .4, c.z, 30, 0xc8a070, 9, 1, -6, 3); emit(P, c.x, .4, c.z, 140, 0xffb06a, 13, .8, -12, 3); debris(c.x, .3, c.z, 30, [0x7a6a5a, 0x5a4a3a, 0xa08a6a], 9);
  Snd.play('boom', { pos: c, force: true }); Snd.play('breakRock', { pos: c, force: true }); Snd.play('stomp', { pos: c, rate: .7, force: true }); Snd.play('meteor', { pos: c, vol: .5, rate: 1.4 });
}
// 내려찍은 자리에서 균열 → 충격파 → 바위 가시가 바깥으로 차례로 퍼져 나간다 (2026-12-13)
function quakeBurst(c, R) {
  const y = groundY(c.x, c.z), g = new THREE.Group(); g.position.set(c.x, y, c.z); scene.add(g);
  const lite = !!mobileApp, N = lite ? 10 : 16, cracks = [], spikes = [], rings = [];
  const glowM = new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 1, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  const darkM = new THREE.MeshBasicMaterial({ color: 0x140a04, transparent: true, opacity: .85, depthWrite: false, side: THREE.DoubleSide });
  const bar = (len, w, m, yy) => { const geo = new THREE.PlaneGeometry(w, len); geo.translate(0, len / 2, 0); const p = new THREE.Mesh(geo, m); p.rotation.x = -Math.PI / 2; p.position.y = yy; return p; };
  for (let i = 0; i < N; i++) {
    const a = i / N * 6.283 + (Math.random() - .5) * .28, len = R * (.8 + Math.random() * .65), pv = new THREE.Group(); pv.rotation.y = a; pv.scale.z = .02;
    pv.add(bar(len, .62, darkM, .22), bar(len, .24, glowM, .25));
    for (const side of i % 2 ? [1] : [-1, 1]) { const br = new THREE.Group(), bl = len * (.3 + Math.random() * .25); br.position.z = -len * (.45 + Math.random() * .2); br.rotation.y = side * (.45 + Math.random() * .35); br.add(bar(bl, .4, darkM, .22), bar(bl, .15, glowM, .25)); pv.add(br); }
    g.add(pv); cracks.push({ pv, d: Math.random() * .06 });
  }
  // 바닥을 훑고 나가는 충격파 띠 + 번쩍이는 원판
  for (const [d, w, col] of [[0, .16, 0xfff0c8], [.07, .3, 0xff9a3a], [.16, .1, 0xffd0a0]]) { const m = new THREE.Mesh(new THREE.RingGeometry(1 - w, 1, 64), ADD(col)); m.rotation.x = -Math.PI / 2; m.position.y = .3; m.scale.setScalar(.01); g.add(m); rings.push({ m, d }); }
  const flash = new THREE.Mesh(new THREE.CircleGeometry(1, 48), ADD(0xffb060)); flash.rotation.x = -Math.PI / 2; flash.position.y = .27; flash.material.opacity = .55; g.add(flash);
  // 바위 가시: 안쪽 고리부터 바깥 고리까지 차례로 솟았다가 가라앉는다
  const rockG = new THREE.ConeGeometry(.8, 1.7, 5), rockM = [0xb09a78, 0x94806a, 0xc8b08a].map(col => new THREE.MeshLambertMaterial({ color: col, flatShading: true, emissive: 0x3a2412 }));
  [[.36, lite ? 4 : 6], [.66, lite ? 6 : 9], [.97, lite ? 8 : 12]].forEach(([rr, n], ri) => { const off = Math.random() * 6.283;
    for (let i = 0; i < n; i++) { const a = off + i / n * 6.283 + (Math.random() - .5) * .25, r = R * rr * (.92 + Math.random() * .16), tilt = new THREE.Group(), m = new THREE.Mesh(rockG, rockM[(i + ri) % 3]), h = (.75 + Math.random() * .5) * (1 + ri * .15);
      tilt.position.set(Math.sin(a) * r, 0, Math.cos(a) * r); tilt.rotation.y = a; tilt.rotation.x = .3 + Math.random() * .3; m.position.y = .85; m.scale.set(.75 + Math.random() * .5, 1, .75 + Math.random() * .5); tilt.scale.set(1, .001, 1); tilt.add(m); g.add(tilt);
      spikes.push({ tilt, h, d: .04 + ri * .09 + Math.random() * .03, x: c.x + Math.sin(a) * r, z: c.z + Math.cos(a) * r, up: false }); } });
  for (let k = 0; k < 3; k++) later(k * .09, () => { const r = R * (.36 + k * .31), n = lite ? 6 : 10; for (let i = 0; i < n; i++) { const a = i / n * 6.283; emit(PB, c.x + Math.sin(a) * r, y + .3, c.z + Math.cos(a) * r, 3, 0xc8a070, 5, .7, -5, 1.2); } G.shake = Math.max(G.shake, .7 - k * .15); });
  const ease = k => 1 - (1 - k) * (1 - k) * (1 - k); let t = 0;
  FX.push(dt => { t += dt;
    for (const q of cracks) q.pv.scale.z = Math.max(.02, ease(Math.min(1, Math.max(0, t - q.d) / .3)));
    for (const q of rings) { const k = Math.min(1, Math.max(0, t - q.d) / .42); q.m.scale.setScalar(Math.max(.01, ease(k) * R * 1.25)); q.m.material.opacity = .95 * (1 - k * k); }
    const fk = Math.min(1, t / .3); flash.scale.setScalar(.3 + ease(fk) * R * 1.05); flash.material.opacity = .55 * (1 - fk);
    for (const q of spikes) { const u = t - q.d; if (u <= 0) continue; if (!q.up) { q.up = true; emit(P, q.x, y + .4, q.z, 5, 0xffb06a, 5, .4, -8, .8); }
      const k = u < .1 ? u / .1 * 1.18 : u < .18 ? 1.18 - (u - .1) / .08 * .18 : u < .8 ? 1 : Math.max(0, 1 - (u - .8) / .4); q.tilt.scale.y = Math.max(.001, k * q.h); }
    glowM.opacity = t < .5 ? 1 : Math.max(0, 1 - (t - .5) / 1.1); darkM.opacity = t < 1.5 ? .85 : Math.max(0, .85 * (1 - (t - 1.5) / .7));
    if (t < 2.2) return true; scene.remove(g); disposeOwned(g); return false; });
}
// 내려찍기 전 0.6초: 범위 고리가 발밑으로 빨려 들어오며 힘을 모은다
function quakeCharge(c, R, dur) {
  const m = new THREE.Mesh(new THREE.RingGeometry(.93, 1, 64), ADD(0xffa04a)); m.rotation.x = -Math.PI / 2; m.position.set(c.x, groundY(c.x, c.z) + .26, c.z); m.material.opacity = 0; scene.add(m); let t = 0;
  FX.push(dt => { t += dt; const k = Math.min(1, t / dur); m.scale.setScalar(Math.max(.4, R * (1 - k * k * .92))); m.material.opacity = .25 + k * .7;
    if (k > .15) { const a = Math.random() * 6.283, r = R * (1 - k) * .9 + .6; emit(P, c.x + Math.sin(a) * r, m.position.y + .1, c.z + Math.cos(a) * r, 2, 0xffc07a, 2, .35, 6, .4); }
    if (k < 1 && hero && hero.leap) return true; scene.remove(m); disposeOwned(m); return false; });
}
// 심연의 별 3세트 '별의 동행': 영웅마다 매 프레임 (조작 영웅 = updLegend, 동료 = updLegendHero). 피해 미터에는 스킬 피해로 잡힌다
function abyssalTick(dt) {
  if (!hero?.equippedSets?.length || G.phase !== 'wave') return;
  const r = abyssalStar(hero, G.enemies, G.t, dt); if (!r) return;
  const from = { x: hero.g.position.x, z: hero.g.position.z, kind: 'ranged' }, dmg = stat.dmg();
  asSkill(() => {
    hurt(r.bolt, dmg * ABYSSAL_STAR.bolt, '#79dbff', false, from); G.abyssalBolt?.(hero, r.bolt);
    if (r.meteor) { count('abyssalStar'); for (const e of r.meteor) hurt(e, dmg * ABYSSAL_STAR.mul, '#79dbff', true, from); G.abyssalFx?.(r.bolt, r.meteor); }
  });
}
// 매 프레임: 쿨다운 + 이펙트 (전설 스킬이 없고 이펙트도 없으면 즉시 반환)
export function updLegend(dt) {
  if (hero) { hero.eCastT = Math.max(0, (hero.eCastT || 0) - dt); hero.lcd = Math.max(0, (hero.lcd || 0) - dt); hero.licd = Math.max(0, (hero.licd || 0) - dt); abyssalTick(dt); }
  for (let i = FX.length - 1; i >= 0; i--) if (!FX[i](dt)) FX.splice(i, 1);
  tickSkillFx(dt); // render/skill-fx.js 연출
  updGun(dt); updateKnockback(dt); updFtFx(dt);
}
// 파티의 다른 영웅(조작 영웅 아닌): 영웅별 부분만 (이펙트 목록은 updLegend 가 한 번만 돌림)
export function updLegendHero(dt) {
  if (hero) { hero.eCastT = Math.max(0, (hero.eCastT || 0) - dt); hero.lcd = Math.max(0, (hero.lcd || 0) - dt); hero.licd = Math.max(0, (hero.licd || 0) - dt); abyssalTick(dt); }
  gunFlash(dt);
}
