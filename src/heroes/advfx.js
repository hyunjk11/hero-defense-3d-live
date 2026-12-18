import { treeImpactMul } from '../data/skill-tree.js';
// ================= 전직 실전 효과 (design 7절) =================
// J-4 기본 공격 변형 · J-5 Q 스킬 변형 8종 · J-6 오라 링/무기 스케일. hero.adv 가 있을 때만 호출 → 전직 없으면 기존 경로 그대로 (회귀 불변)
// 확률(성기사 기절)은 Math.random — 게임 난수(rand) 소비 없음. 카운터 G.advN (테스트용), 전직 효과 피해 합계 G.advDmg
import * as THREE from 'three';
import { Snd } from '../audio/audio.js';
import { G, later, heroFx, asSkill } from '../core/state.js';
import { scene } from '../render/scene.js';
import { P, PB, emit, ringFx } from '../render/vfx.js';
import { glow, disposeOwned } from '../render/toon.js';
import { Q } from '../render/quality.js';
import { play } from '../render/characters.js';
import { makeArrow, shoot } from '../combat/projectiles.js';
import { hurt } from '../monsters/enemy.js';
import { banner } from '../ui/hud.js';
import { hero, stat } from './hero.js';
import { makeSpinFx, startSpinFx, spinBurst } from '../render/spin-fx.js';
import { stickyZone, groundMark, pillar, streak } from '../render/skill-fx.js';
import { gunSkill, ricochet, bloom, muzzle, flash, petals, tracer } from './gunner.js';
import { slashWave, slashSweep } from '../render/scythe-fx.js';
import { reaperStrike, lifeWisp, preloadReaper } from '../render/reaper-fx.js';

const FX = heroFx(); // 만든 영웅 문맥으로 실행 (파티)
G.advN = {}; G.advDmg = 0;
const alive = () => G.enemies.filter(e => !e.dead && e.dying === undefined);
const d2 = (e, x, z) => { const dx = e.g.position.x - x, dz = e.g.position.z - z; return dx * dx + dz * dz; };
const near = (x, z, r) => alive().filter(e => d2(e, x, z) <= r * r);
const cnt = (k, n = 1) => { G.advN[k] = (G.advN[k] || 0) + n; };
const hit = (e, d, col, big) => { if (e.dead) return; G.advDmg += d; hurt(e, d, col, big); };
const ADD = (c, o = .8) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
const css = c => '#' + c.toString(16).padStart(6, '0');
// 무기 스케일: 무기가 스킨된 손 뼈 (Meshy 모델은 무기가 몸 메시에 붙어 있어 손 뼈 크기로 키움 — 새 모델 없음)
const WBONE = { archer: ['LeftHand'], mage: ['RightHand'], warrior: ['RightHand'], gunner: ['LeftHand', 'RightHand'] }; // 소총 몸(사신 수녀)은 ws 1 → 손 뼈 크기 그대로

// ---------- 출정 시 초기화: 발밑 오라 링 (성능 모드 1메시) + 무기 스케일 ----------
export function advInit(h) {
  G.advN = {}; G.advDmg = 0; FX.length = 0; const A = h.adv; if (!A) return;
  const g = new THREE.Group(); g.position.y = .07; g.renderOrder = 2;
  const r1 = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.38, 48), ADD(A.col, .55)); r1.rotation.x = -Math.PI / 2; g.add(r1);
  if (!Q.perf) { const r2 = new THREE.Mesh(new THREE.RingGeometry(1.45, 1.62, 6, 1, 0, Math.PI * 2), ADD(A.col, .4)); r2.rotation.x = -Math.PI / 2; g.add(r2); } // 육각 바깥 링 (반대로 회전)
  h.g.add(g); h.aura = g; h.advBones = (WBONE[h.cls] || []).map(n => h.ch.root && h.ch.root.getObjectByName(n)).filter(Boolean);
  if (h.ch.ring) h.ch.ring.material.color.setHex(A.col);
}
// ---------- 매 프레임 (updHero 맨 앞, mixer 갱신 직후) ----------
export function advUpd(dt) {
  const h = hero, A = h.adv; if (h.aura) { h.aura.rotation.y += dt * 1.4; const [a, b] = h.aura.children; a.material.opacity = .42 + Math.sin(G.t * 3) * .14; if (b) b.rotation.z -= dt * 2.6; }
  if (A.ws && A.ws !== 1) for (const b of h.advBones) b.scale.setScalar(A.ws);
  if (h.advStunCd > 0) h.advStunCd -= dt; if (h.sanctT > 0) asSkill(updSanct, dt);
  if (G.heroes.length <= 1) advFx(dt); // 파티: 이펙트는 updParty 에서 한 번만 (core/party 루프)
}
export function advFx(dt) { for (let i = FX.length - 1; i >= 0; i--) if (!FX[i](dt)) FX.splice(i, 1); }
// 전직 저격수: 체력 높은 적(보스) 우선
export function advPick(rng) { const p = hero.g.position; let best = null, bh = -1;
  for (const e of G.enemies) { if (e.dead || e.immT > G.t || (hero.cls === 'warrior' && e.E.fly)) continue; if (d2(e, p.x, p.z) < rng * rng && e.hp > bh) { bh = e.hp; best = e; } } return best; }

// ---------- J-4 기본 공격 ----------
// 실바: 순찰자 = 두 번째 대상(70%), 저격수 = 방어 무시 금빛 화살
export function advArrow(t, from, dmg) { const A = hero.adv, a = A.atk, mods=hero.treeMods, impactMul=mods?.execute?e=>treeImpactMul(mods,e):undefined, onHit = mods?.pierce ? (tp,tg) => treePierce(from,tp,tg,dmg,stat.range(),mods.pierce,A.col,mods.pierceCount||2,impactMul) : undefined;
  if (a.ap) { shoot('arrow', from, t, dmg, { color: A.col, ap: true, big: true, spd: 46, onHit, impactMul }); cnt('ap'); return; }
  shoot('arrow', from, t, dmg, { color: A.col, onHit, impactMul }); if (!(a.targets > 1)) return; const p = hero.g.position, r = stat.range();
  const L = alive().filter(e => e !== t && !(e.immT > G.t) && d2(e, p.x, p.z) <= r * r).sort((x, y) => d2(x, p.x, p.z) - d2(y, p.x, p.z)).slice(0, a.targets - 1);
  for (const e of L) { shoot('arrow', from, e, dmg * a.k2, { color: A.col, impactMul }); cnt('multi'); } }
// 루나: 업화 = 착탄 지점 불꽃, 서리 = 강한 둔화 + 5번째 공격 빙결
export function advOrb(t, from, dmg) { const A = hero.adv, a = A.atk, o = { aoe: hero.C.aoe*(hero.treeMods?.aoe||1), col: A.col };
  if (a.burn) o.onHit = tp => burnField(tp, dmg * a.burn.k, a.burn.t, a.burn.r);
  else if (a.slow) { const fr = ++hero.advHits % a.freezeEvery === 0; o.onHit = (tp, tg) => frostHit(tp, tg, a, fr); }
  shoot('orb', from, t, dmg, o); emit(P, from.x, from.y, from.z, 10, A.col, 3, .3); }
function burnField(p, dps, dur, r) { cnt('burn'); const m = new THREE.Mesh(new THREE.CircleGeometry(r, 28), ADD(0xff6a1a, .5)); m.rotation.x = -Math.PI / 2; m.position.set(p.x, .12, p.z); scene.add(m);
  let t = 0, tick = .25; FX.push(dt => { t += dt; tick -= dt; if (tick <= 0 && t <= dur + .01) { tick = .25; for (const e of near(p.x, p.z, r)) { if (e.E.fly) continue; hit(e, dps * .25, '#ffb05a'); cnt('burnTick'); } }
    m.material.opacity = .5 * Math.max(0, 1 - t / dur) * (.8 + Math.sin(t * 20) * .2); if (Math.random() < .5) emit(P, p.x + (Math.random() - .5) * r * 1.4, .3, p.z + (Math.random() - .5) * r * 1.4, 1, Math.random() < .5 ? 0xff8a2a : 0xffd04a, 1, .5, 3, .2);
    if (t < dur) return true; scene.remove(m); m.geometry.dispose(); m.material.dispose(); return false; }); }
function frostHit(tp, tg, a, fr) { for (const e of near(tp.x, tp.z, hero.C.aoe*(hero.treeMods?.aoe||1))) { e.slowT = Math.max(e.slowT, a.slowT); e.slowAmt = Math.max(e.slowAmt || 0, Math.min(.7, .45 + a.slow)); }
  if (fr && tg && !tg.dead) { tg.stunT = Math.max(tg.stunT || 0, tg.E.boss ? a.freezeBoss : a.freezeT); tg.frozen = true; cnt('freeze'); ringFx(tg.g.position, 1.6, 0x8ae8ff, .35); emit(PB, tp.x, tp.y, tp.z, 8, 0x8ae8ff, 3, .6, 0, .8); Snd.play('glass', { pos: tp, vol: .4 }); } }
// 세라: 광전사 흡혈 (근접 타격 피해 합 × 4%)
export function advLeech(d) { const a = hero.adv.atk; if (!a.leech || d <= 0 || hero.dead > 0) return; const v = d * a.leech; hero.hp = Math.min(hero.max, hero.hp + v); cnt('leech'); G.advHeal = (G.advHeal || 0) + v;
  if (Math.random() < .3) emit(P, hero.g.position.x, 1.4, hero.g.position.z, 4, 0xff3a4a, 2, .4, 2, .4); }
export const advAtkMul = () => { const a = hero.adv && hero.adv.atk; return a && a.lowHp && hero.hp <= hero.max * a.lowHp ? a.lowAtk : 1; }; // 광전사: 체력 50% 이하 공격력 +20%
// 세라: 성기사 피격 시 10% 확률 주변 적 기절 (내부 쿨 2초)
export function advOnHurt() { const a = hero.adv.atk; if (!a.stunCh || hero.advStunCd > 0 || hero.dead > 0 || !(G.advForceStun || Math.random() < a.stunCh)) return; hero.advStunCd = a.stunCd; const p = hero.g.position;
  for (const e of near(p.x, p.z, a.stunR)) { if (e.E.fly) continue; e.stunT = Math.max(e.stunT || 0, e.E.boss ? a.stunT * .5 : a.stunT); e.frozen = false; cnt('stunHit'); }
  cnt('stun'); ringFx(p, a.stunR, 0xffe9a0, .35); emit(P, p.x, 1.2, p.z, 24, 0xfff0b0, 5, .4, 0, 1); Snd.play('block', { pos: p, rate: .8 }); }
// 세라핌: 탄 색 + 결투가(6번째 탄 도탄 3명 50%). 사신 수녀는 rifleShot (gunAttack 에서 분기)
export function advBullet(t) { const A = hero.adv, a = A.atk, o = { col: A.col };
  if (a.ricoEvery) { if (++hero.advHits % a.ricoEvery === 0) { cnt('rico'); o.onHit = (tp, tg) => tg && ricochet(tg, { mul: a.ricoK }, a.ricoN, false); } }
  return o; }

// 세라핌 사신 수녀: 소총 관통탄 (즉발 직선) — 목표 방향으로 사거리+1 까지, 폭 pierceW 안의 적을 가까운 순으로 최대 3명 (100/70/50%), 공중 포함
// 치명타(stat.crit) = 큰 숫자, 보스/정예 bossK. 피해는 G.advDmg 에도 합산(뒤 대상만 = 관통 추가분)
const bossy = e => !!(e.E.boss || e.elite);
export function rifleLine(from, dir, len, w, n) { const L = []; for (const e of alive()) { if (e.immT > G.t) continue; const dx = e.g.position.x - from.x, dz = e.g.position.z - from.z, along = dx * dir.x + dz * dir.z; if (along < -.4 || along > len) continue;
    const side = Math.abs(dx * dir.z - dz * dir.x); if (side <= w + (e.E.boss ? .5 : 0)) L.push([along, e]); } L.sort((a, b) => a[0] - b[0]); return n ? L.slice(0, n).map(x => x[1]) : L.map(x => x[1]); }
export function rifleShot(t) { preloadReaper(); const A = hero.adv, a = A.atk, from = muzzle(0), tp = t.g.position, hp = hero.g.position, dir = new THREE.Vector3(tp.x - hp.x, 0, tp.z - hp.z); if (dir.lengthSq() < 1e-4) return; dir.normalize();
  const base = stat.basicDmg(t) * (a.basicK || 1), crit = stat.crit, len = stat.range() + 1, L = rifleLine(hp, dir, len, a.pierceW, 0); if (!L.includes(t)) L.unshift(t); else { L.splice(L.indexOf(t), 1); L.unshift(t); } // 조준한 적이 항상 첫 번째(100%)
  const hits = L.slice(0, a.pierce.length); hero.ch.recoil = 1; if (hero.ch.acts?.CutA && !hero.path?.length) { hero.gunT = 0; hero.atkT = Math.max(hero.atkT || 0, .5); hero.ch.strikeAt((G.advN.rifle || 0) % 2 ? 'CutB' : 'CutA', .1, { speed: 1.5 }); } /* 온몸으로 베는 동작 (서 있을 때) */ G.advN.rifle = (G.advN.rifle || 0) + 1; if (crit) cnt('rifleCrit');
  hits.forEach((e, i) => { const d = base * a.pierce[i] * (bossy(e) ? a.bossK : 1), q = e.g.position; if (i) { G.advDmg += d; cnt('pierceHit'); } if (bossy(e)) cnt('bossHit');
    hurt(e, d, crit ? '#ffe08a' : i ? '#b8d0ff' : '#e6eeff', crit, { x: hp.x, z: hp.z, kind: 'ranged' }); emit(P, q.x, 1.1, q.z, i ? 4 : 7, i ? 0x8fb8ff : 0xffe0c0, 3.5, .25); });
  const last = hits[hits.length - 1].g.position, end = new THREE.Vector3(last.x, 1.1, last.z).addScaledVector(dir, hits.length > 1 ? .6 : .2), f2 = from.clone();
  f2.set(hp.x, 1.25, hp.z).addScaledVector(dir, .9); end.y = 1.25; /* 낫 참격: 몸 앞에서 한 번 베고, 초승달이 마지막 적까지 날아간다 (총알 궤적·총구 섬광·총소리 없음) */
  FX.push(slashSweep(hp, hero.face, A.col, { dir: G.advN.rifle % 2 ? 1 : -1 })); FX.push(slashWave(f2, end, crit ? 0xffe08a : A.col, { r: crit ? 1.9 : 1.5 }));
  if (!hero.awForm?.on) { Snd.play('sword', { pos: hp, rate: crit ? .7 : .85, vol: .96, force: true }); Snd.whoosh(hp, .22, 500, 3200, .4); } } // 각성 변신 중엔 변신 동작에 맞춰 냄 (render/awaken-form.js)
// 관통 저격 (Q): 0.6초 조준(레이저 조준선) → 직선 위 모든 적 1100% (보스 포함, 감쇠 없음) — 굵은 장미빛 빔 + 총구 섬광 + 꽃잎
const SNIPE_AIM = .6; const GLACIER_T = 1.6;
function pierceShot(tgt, mul, base) { const SNIPE_LEN = stat.range(), A = hero.adv, hp = hero.g.position, dir = new THREE.Vector3(tgt.x - hp.x, 0, tgt.z - hp.z); if (dir.lengthSq() < .01) dir.set(Math.sin(hero.face), 0, Math.cos(hero.face)); dir.normalize();
  const ang = hero.face = Math.atan2(dir.x, dir.z), id = (hero.snipeId || 0) + 1; hero.snipeId = id; hero.snipeA = ang; hero.snipeT = SNIPE_AIM + .3; hero.gunT = SNIPE_AIM + .35; hero.path = []; G.gunN.skill++;
  banner('생명수확!', A.c, 1000); { const far = Math.min(SNIPE_LEN, Math.max(3.4, Math.hypot(tgt.x - hp.x, tgt.z - hp.z))); FX.push(reaperStrike(new THREE.Vector3(hp.x + dir.x * far, 0, hp.z + dir.z * far), ang, SNIPE_AIM, A.col)); } play(hero.ch, 'ShootStand', { force: true }); if (hero.ch.acts?.CutBig) { hero.gunT = 0; hero.atkT = SNIPE_AIM + .55; hero.ch.strikeAt('CutBig', SNIPE_AIM, { speed: 1.5 }); } ringFx(hp, 1.8, A.col, SNIPE_AIM); Snd.play('draw', { pos: hp, rate: .8, force: true }); Snd.whoosh(hp, SNIPE_AIM, 200, 1800, .3);
  // 베기 예고: 낫이 지나갈 길을 따라 땅에 가는 빛 금 (깜빡이며 굵어짐)
  const sight = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, 1, 5).rotateX(Math.PI / 2).translate(0, 0, .5), ADD(0x5f8dff, .5)); scene.add(sight); let t = 0;
  FX.push(dt => { t += dt; if (!hero || hero.dead > 0 || hero.snipeId !== id || t >= SNIPE_AIM) { scene.remove(sight); sight.geometry.dispose(); sight.material.dispose(); return false; }
    const f = hero.g.position.clone().setY(.12); sight.position.copy(f); sight.lookAt(f.clone().addScaledVector(dir, 10)); sight.scale.set(1 + t * 3, 1 + t * 3, SNIPE_LEN * .6); sight.material.opacity = .25 + .35 * (t / SNIPE_AIM) + Math.sin(t * 40) * .1; return true; });
  later(SNIPE_AIM, () => { if (!hero || hero.dead > 0 || hero.snipeId !== id || !(hero.snipeT > 0)) return; hero.face = ang; const from = muzzle(0), d = base * 11 * mul;
    let n = 0, reap = 0; const cut = []; for (const e of rifleLine(hero.g.position, dir, SNIPE_LEN, 1.1, 0)) { const h0 = Math.max(0, e.hp); hit(e, d, '#ffe08a', true); reap += Math.max(0, h0 - Math.max(0, e.hp)); cut.push(e.g.position.clone().setY(1.2)); n++; cnt('snipeHit'); const q = e.g.position; emit(P, q.x, 1.2, q.z, 12, 0x8fb8ff, 5, .4, -3, .6); }
    from.set(hp.x, 1.3, hp.z).addScaledVector(dir, 1); const end = from.clone().addScaledVector(dir, SNIPE_LEN); end.y = from.y; hero.ch.recoil = 1.6; G.shake = Math.max(G.shake || 0, .45); cnt('pierceshot');
    FX.push(slashSweep(hp, ang, 0xffffff, { r: 3.6, w: 1.1, dur: .34, arc: 3 })); FX.push(slashSweep(hp, ang, A.col, { r: 4.2, w: 1.4, dur: .4, arc: 3, dir: -1, tilt: .3 }));
    for (let i = 0; i < 3; i++) later(i * .05, () => FX.push(slashWave(from, end, i ? A.col : 0xffffff, { r: 2.6 + i * .5, w: .9, dur: .32, tilt: i ? -.3 : .35 }))); streak(from, end, 0x5f8dff, { w: .9, dur: .5 }); ringFx(from, 2.4, A.col, .35); emit(PB, from.x, from.y, from.z, 18, A.col, 6, .45, 0, .6);
    for (let i = 0; i < 6; i++) petals(from.clone().addScaledVector(dir, SNIPE_LEN * (i + 1) / 7).setY(.3), 5, 2.5); petals(from.clone().setY(.2), 10, 3);
    Snd.play('sword', { pos: from, rate: .5, vol: 1.28, force: true }); Snd.play('boom', { pos: from, vol: .35, rate: 1.7 }); Snd.whoosh(from, .5, 600, 4200, .6); G.advN.snipeN = n; harvest(reap, cut); });
  return true; }
// 생명수확: 이번 베기로 실제 깎은 체력만큼 다친 아군 타워를 채움 (많이 다친 타워부터 · 한 번에 타워마다 최대 체력의 20%까지 · 남는 양은 버림)
function harvest(pool, cut) { G.advN.reap = pool; let used = 0, i = 0; const L = (G.towers || []).filter(t => !t.dead && t.hp > 0 && t.hp < t.max).sort((a, b) => a.hp / a.max - b.hp / b.max);
  for (const t of L) { if (pool <= 0) break; const add = Math.min(pool, t.max - t.hp, t.max * .2); t.hp += add; pool -= add; used += add; if (t.hb) t.hb.set(t.hp / t.max); const p = t.anchor ? t.anchor.position : t.m.g.position, to = new THREE.Vector3(p.x, 1.6, p.z);
    if (i < 8) { FX.push(lifeWisp(cut[i % Math.max(1, cut.length)] || hero.g.position.clone().setY(1.2), to, i * .06)); later(.7 + i * .06, () => { emit(P, to.x, 1.5, to.z, 14, 0x7aff9a, 4, .7, -2, 1.5); ringFx(to, 1.4, 0x7aff9a, .4); }); } i++; }
  G.advN.reapHeal = used; if (used > 0) Snd.play('magic', { pos: hero.g.position, rate: 1.4, vol: .5 }); }
function beam(a, b, col) { const L = a.distanceTo(b), m = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, 1, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0, .5), ADD(col, .85)); m.position.copy(a); m.lookAt(b); m.scale.set(1, 1, L); scene.add(m); let t = 0;
  FX.push(dt => { t += dt; const k = t / .45; m.scale.set(1 + k * 1.5, 1 + k * 1.5, L); m.material.opacity = .85 * (1 - k); if (k < 1) return true; scene.remove(m); m.geometry.dispose(); m.material.dispose(); return false; }); }

// ---------- J-5 Q 스킬 (castSkill 에서 목표 계산 후 호출, true 면 기본 스킬 대신) ----------
export function advSkill(tgt, mul, base) { const A = hero.adv, k = A && A.skill; if (!k) return false; const hp = hero.g.position, qr=hero.treeMods?.qRadius||1, qc=hero.treeMods?.qCC||1, qd=hero.treeMods?.qDuration||1; cnt('skill_' + k);
  if (k === 'storm') { // 폭풍 화살비: 반경 5.5 · 48발 · 1초 30% 둔화
    ringFx(tgt, 5.5*qr, A.col, 1.4); banner('폭풍 화살비!', A.c, 900); play(hero.ch, hero.ch.acts.Ranged_Skill ? 'Ranged_Skill' : '2H_Ranged_Shoot', { once: true, force: true, speed: 1.2 }); hero.atkT = .6;
    for (let i = 0; i < 48; i++) later(i * .03, () => { const a = Math.random() * 6.28, rr = Math.sqrt(Math.random()) * 5.5*qr, p = new THREE.Vector3(tgt.x + Math.cos(a) * rr, 18, tgt.z + Math.sin(a) * rr);
      const m = makeArrow(A.col); m.position.copy(p); m.rotation.x = Math.PI / 2; scene.add(m); G.projs.push({ h:G.curHero, mk:1, kind: 'rain', m, dest: p.clone().setY(0), dmg: base * 4.5 * mul, spd: 40, slowT: 1, slowAmt: .3 }); }); // 발당 130→340→450%: 넓어진 반경 때문에 대상당 피해가 기본 화살비보다 낮던 문제
    Snd.play('draw', { pos: hp }); Snd.whoosh(tgt, 1.1, 300, 3400, .4); for (let j = 1; j < 9; j++) Snd.play('arrow', { pos: tgt, delay: j * .12, force: true, vol: .7 }); return true; }
  if (k === 'snipe') { // 일섬 저격: 직선 관통 600% (방어 무시, 공중 포함)
    const dir = new THREE.Vector3(tgt.x - hp.x, 0, tgt.z - hp.z); if (dir.lengthSq() < .01) dir.set(Math.sin(hero.face), 0, Math.cos(hero.face)); dir.normalize(); hero.face = Math.atan2(dir.x, dir.z); const len = stat.range();
    banner('일섬 저격!', A.c, 900); play(hero.ch, '2H_Ranged_Shoot', { once: true, force: true, speed: .9 }); hero.atkT = .7; G.shake = Math.max(G.shake || 0, .3);
    streak(hp.clone().setY(1.3), hp.clone().addScaledVector(dir, len), 0xff6a1a, { w: .12, dur: .25, y: 1.3 }); // 조준선
    later(.25, () => { if (!hero || hero.dead > 0) return; const from = hp.clone().setY(1.4), m = makeArrow(A.col); m.scale.set(3, 3, 3.2); m.position.copy(from); m.lookAt(from.clone().add(dir)); scene.add(m);
      G.projs.push({ h: G.curHero, mk:1, kind: 'pierce', m, dir, left: len, spd: 75, dmg: base * 6 * mul, hit: new Set(), tw: null, air: true, col: A.col, txt: '#ffe08a', onHit: e => { G.advDmg += base * 6 * mul; cnt('snipeHit'); } });
      ringFx(from, 2.2, A.col, .3); emit(PB, from.x, from.y, from.z, 20, A.col, 6, .4, 0, .5); Snd.play('bolt', { pos: from, rate: .6, force: true });
      streak(from, from.clone().addScaledVector(dir, len), 0xffb21a, { w: .8, dur: .5, y: 1.3 }); groundMark(hp, 2.4, 0xffb21a, .35); /* 일섬: 금빛 궤적 (잘 보이게) */ Snd.whoosh(from, .5, 600, 4000, .6); }); return true; }
  if (k === 'meteors') { // 유성우: 메테오 3개 (각 ×7, 0.3초 간격, 반경 3 산포)
    banner('유성우!', A.c, 900); play(hero.ch, 'Spellcast_Long', { once: true, force: true, speed: 1.4 }); hero.atkT = 1; ringFx(tgt, 5.5*qr, 0xff6a2a, 1.2);
    for (let i = 0; i < 3; i++) later(i * .3, () => { const a = hero.face + i * 2.094, rr = i ? 2.4*qr : 0, d = new THREE.Vector3(tgt.x + Math.sin(a) * rr, 0, tgt.z + Math.cos(a) * rr);
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(.95, 1), glow(0xff5a1a, 5)); m.position.set(d.x - 8, 26, d.z - 4); scene.add(m); G.projs.push({ h:G.curHero, mk:1, kind: 'meteor', m, dest: d, dmg: base * 7 * mul, spd: 32, r: 3.4*qr }); });
    Snd.play('meteorCast', { pos: hp, rate: .9 }); Snd.whoosh(tgt, 1.4, 150, 900, .5); return true; }
  if (k === 'glacier') { // 빙하 낙하: 거대 빙하 한 덩이가 천천히 낙하(1.6초) → 반경 5 피해 1300% + 빙결 2초 (보스 0.5초). 떨어지는 동안 그림자 안의 적은 40% 둔화
    banner('빙하 낙하!', A.c, 900); play(hero.ch, 'Spellcast_Long', { once: true, force: true, speed: 1.4 }); hero.atkT = 1; ringFx(tgt, 5, 0x8ae8ff, GLACIER_T); const gd = new THREE.Vector3(tgt.x, 0, tgt.z), gdmg = base * 13 * mul;
    for (const e of near(gd.x, gd.z, 5)) { e.slowT = Math.max(e.slowT, GLACIER_T + .2); e.slowAmt = Math.max(e.slowAmt || 0, .4); }
    glacierFall(gd, 5, GLACIER_T, () => { for (const e of near(gd.x, gd.z, 5)) { e.stunT = Math.max(e.stunT || 0, e.E.boss ? Math.min(.6,.5*qc) : Math.min(2.4,2*qc)); e.frozen = true; e.slowT = Math.max(e.slowT, Math.min(4.2,3.5*qc)); e.slowAmt = Math.max(e.slowAmt || 0, .4); cnt('glacierFreeze'); hit(e, gdmg, '#bff4ff', true); }
      cnt('glacier'); ringFx(gd, 6.5, 0xbff4ff, .7); ringFx(gd, 4, 0x8ae8ff, .45); emit(PB, gd.x, .6, gd.z, 60, 0x8ae8ff, 9, 1, -4, 4); emit(P, gd.x, .6, gd.z, 140, 0xe0fbff, 12, 1.1, -8, 4); G.shake = Math.max(G.shake || 0, .9); Snd.play('glass', { pos: gd, force: true }); Snd.play('boom', { pos: gd, vol: .9, rate: .5, force: true }); });
    Snd.play('meteorCast', { pos: hp, rate: .8 }); Snd.whoosh(gd, GLACIER_T, 420, 70, .55); return true; }
  if (k === 'sanct') { // 성역: 4초, 반경 3.5 — 적 40% 둔화 + 0.5초마다 공격력 155%, 영웅 초당 3% 회복
    hero.sanctT = 4; hero.sanctR=3.5*qr; hero.sanctTick = 0; hero.sanctMul = mul; banner('성역!', A.c, 900); play(hero.ch, 'Cheer', { once: true, force: true }); hero.atkT = .6;
    if (!hero.sanct) { hero.sanct = stickyZone(3.5, 0xffc23a); hero.g.add(hero.sanct); } // 금빛 바닥 원 + 빛 벽 (render/skill-fx.js · 풀·눈 맵에서도 보이게)
    hero.sanct.scale.setScalar(qr); hero.sanct.visible = true; ringFx(hp, 4.2, 0xffe9a0, .5); pillar(hp, 1.4, 6, 0xffc23a, .7); groundMark(hp, 3.5 * qr * 1.2, 0xffc23a, .5); emit(PB, hp.x, 1, hp.z, 20, 0xfff0b0, 4, .8, -2, 2); Snd.play('levelUp', { pos: hp, vol: .5, force: true }); Snd.play('magic', { pos: hp, rate: .7 }); return true; }
  if (k === 'bloodspin') { // 피의 회오리: 4초 · 반경 +20% · 이동 +30%
    hero.spinT = 4*qd; hero.spinR = 3.6 * 1.2; hero.spinSpd = 1.3; hero.spinCol = ['#ff6a6a', 0xff3a3a]; banner('피의 회오리!', A.c, 900); play(hero.ch, '2H_Melee_Attack_Spinning', { speed: 1.4 });
    if (!hero.swirl) { hero.swirl = makeSpinFx(0xe0102a, hero.spinR); hero.g.add(hero.swirl); }
    startSpinFx(hero.swirl); hero.spinTick = 0; spinBurst(hp, hero.spinR, 0xff3a4a); Snd.whoosh(hp, .6, 300, 1400, .6); for (let j = 0; j < 6; j++) Snd.play('sword', { pos: hp, delay: j * .3, force: true, rate: 1.2 }); return true; }
  if (k === 'rose+') { gunSkill(mul * 2.1, base, 1.4, 1.4 / 1.3); banner('최후의 기도+!', A.c, 1000); return true; } // 지속 +40% · 탄 수 +30% · 피해 ×2.1
  if (k === 'pierceshot') return pierceShot(tgt, mul, base); // 관통 저격: 0.6초 조준 → 직선 1100% 관통
  return false;
}
// 빙하 낙하: 거대 빙하 한 덩이가 dur 초 동안 천천히 떨어진다 (땅에는 커지는 그림자). 닿는 순간 onLand() 한 번, 잠깐 박혀 있다가 땅속으로 가라앉으며 사라진다
function glacierFall(d, R, dur, onLand) { const ico = new THREE.IcosahedronGeometry(1, 0), oct = new THREE.OctahedronGeometry(1, 0), ice = glow(0x58b8ec, .55), lit = glow(0xc8f4ff, 1.5), hold = .8;
  const sh = new THREE.Mesh(new THREE.CircleGeometry(R, 40), new THREE.MeshBasicMaterial({ color: 0x06283e, transparent: true, opacity: 0, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.position.set(d.x, .22, d.z); scene.add(sh);
  const g = new THREE.Group(), body = new THREE.Mesh(ico, ice); body.scale.set(R * .8, R * 1.2, R * .8); g.add(body);
  for (let i = 0; i < 7; i++) { const a = i * .898, s = new THREE.Mesh(oct, i % 2 ? lit : ice), w = R * (.26 + (i % 3) * .06); s.scale.set(w, R * (.7 + (i % 4) * .15), w); s.position.set(Math.cos(a) * R * .56, R * (-.3 + (i % 3) * .35), Math.sin(a) * R * .56); s.rotation.set(Math.sin(a) * .35, a, -Math.cos(a) * .35); g.add(s); }
  const y1 = R * .6, y0 = y1 + 36, x0 = d.x - 3, z0 = d.z - 2; g.position.set(x0, y0, z0); scene.add(g); let t = 0, landed = false;
  FX.push(dt => { t += dt; const k = Math.min(1, t / dur), f = k * (.55 + .45 * k);
    if (!landed) { g.position.set(x0 + (d.x - x0) * f, y0 + (y1 - y0) * f, z0 + (d.z - z0) * f); g.rotation.y += dt * .35; g.rotation.z = (1 - f) * .22; sh.material.opacity = .5 * k; sh.scale.setScalar(.35 + .65 * k);
      if (Math.random() < .8) emit(P, g.position.x + (Math.random() - .5) * R, g.position.y + R * .6, g.position.z + (Math.random() - .5) * R, 3, 0xdff8ff, 1.5, .7, 1, 2);
      if (k < 1) return true; landed = true; scene.remove(sh); sh.geometry.dispose(); sh.material.dispose(); onLand(); }
    const u = (t - dur) / hold; if (u < 1) { const q = Math.max(0, (u - .35) / .65); g.position.y = y1 - q * q * R * 2.2; if (q > 0 && Math.random() < .7) emit(P, d.x + (Math.random() - .5) * R * 1.2, .4, d.z + (Math.random() - .5) * R * 1.2, 3, 0xbff4ff, 4, .5, -6, 1); return true; }
    scene.remove(g); disposeOwned(g); return false; }); }
function updSanct(dt) { const h = hero, p = h.g.position; h.sanctT -= dt; h.sanctTick -= dt; h.hp = Math.min(h.max, h.hp + h.max * .03 * dt); G.advHeal = (G.advHeal || 0) + h.max * .03 * dt;
  if (h.sanctTick <= 0) { h.sanctTick = .5; for (const e of near(p.x, p.z, h.sanctR||3.5)) { e.slowT = Math.max(e.slowT, .6); e.slowAmt = Math.max(e.slowAmt || 0, .4); hit(e, stat.dmg() * 1.55 * (h.sanctMul || 1), '#fff0b0') /* 틱당 50→100% (2026-12-09) → 155% (2026-12-16) */; cnt('sanctHit'); } emit(P, p.x, .3, p.z, 10, 0xfff0b0, 3, .6, 3, 3); groundMark(p, (h.sanctR || 3.5) * .9, 0xffd24a, .4); }
  if (h.sanct) { const u = h.sanct.userData, f = Math.min(1, h.sanctT / .3); h.sanct.rotation.y += dt; u.rim.material.opacity = (.75 + Math.sin(G.t * 8) * .2) * f; u.hot.material.opacity = .9 * f; u.disc.material.opacity = f; u.wall.material.opacity = (.7 + Math.sin(G.t * 5) * .3) * f; u.halo.material.opacity = (.7 + Math.sin(G.t * 8) * .15) * f; u.halo.position.y = 1.1 + Math.sin(G.t * 3) * .12; }
  if (h.sanctT <= 0 || h.dead > 0) { h.sanctT = 0; if (h.sanct) h.sanct.visible = false; } }
export { css };

function treePierce(from,tp,tg,dmg,range,k,col,maxHits=2,impactMul) {
  const dir=new THREE.Vector3(tp.x-from.x,0,tp.z-from.z), travelled=dir.length();
  if(travelled<.01||travelled>=range)return;dir.normalize();
  const m=makeArrow(col);m.position.copy(tp);m.lookAt(tp.clone().add(dir));scene.add(m);
  G.projs.push({kind:'pierce',m,dir,left:range-travelled,spd:32,dmg:dmg*k,hit:new Set([tg]),maxHits,ap:false,air:true,col,impactMul,h:G.curHero,mk:0});
}
