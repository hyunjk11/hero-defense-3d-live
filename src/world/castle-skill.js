// 성 스킬 (2026-12-16): 싸우는 동안 성의 힘이 차오르고, 가득 차면 셋 중 하나를 골라 쓴다. 일반·하드 모두.
// 버튼 #castleBtn · G 키 (열린 동안 1~3). AUTO 가 켜져 있으면 알아서 쓴다. 저장·서버와는 관계없음 (판 안에서만).
import * as THREE from 'three';
import { G } from '../core/state.js';
import { $ } from '../core/util.js';
import { STAGE } from '../core/grid.js';
import { castleRank, castleSkillBonus } from '../data/castle-defense.js';
import { hurt } from '../monsters/enemy.js';
import { applyTowerSlow } from '../combat/tower-slow.js';
import { core } from './terrain.js';
import { scene } from '../render/scene.js';
import { glow, mk, disposeObj } from '../render/toon.js';
import { ringFx, emit, P, PB, debris } from '../render/vfx.js';
import { banner } from '../ui/hud.js';
import { typing } from '../ui/keys.js';
import { Snd } from '../audio/audio.js';

// perSec·perKill: 가득(100)까지 채우는 속도 → 보통 한두 웨이브에 한 번
export const CASTLE = {
  enemyHp: 1.05, // 성 스킬로 쉬워진 만큼 적 체력 (자동 플레이로 맞춤)
  perSec: 0.6,
  perKill: 0.6,
  shell: { n: 8, r: 2.7, dmg: 85, boss: 0.6 }, // dmg × 웨이브 체력 배수
  bell: { stun: 2.5, boss: 0.8, slow: 0.4, slowT: 5 },
  repair: { tower: 0.5, core: 2 },
};
const ICON = { shell: '☄', bell: '🔔', repair: '🔧' };
export const CASTLE_SKILLS = [
  ['shell', '성벽 포격'],
  ['bell', '수호의 종'],
  ['repair', '긴급 수리'],
];
const round = x => Math.round(x * 100) / 100;
// 성 강화(하드 연구) 단계만큼 성 스킬이 세지고 빨리 찬다
const bonus = () => castleSkillBonus(castleRank(G));
function describe(id) {
  const b = bonus();
  if (id === 'shell')
    return b.shell > 1
      ? `적이 몰린 곳에 포격 · 피해 +${round(b.shell * 100 - 100)}%`
      : '적이 몰린 곳에 포탄을 퍼부어요';
  if (id === 'bell') return `모든 적을 ${round(CASTLE.bell.stun + b.stun)}초 멈추고 느리게 해요`;
  return `모든 타워 체력 +${round((CASTLE.repair.tower + b.repair) * 100)}% · 코어 +${CASTLE.repair.core}`;
}
const S = { e: 0, wave: 0, kills: 0, shells: [], open: false, seen: -1 };
const usable = () =>
  !!STAGE &&
  !STAGE.hell &&
  !STAGE.inferno &&
  !G.dungeon &&
  !G.spire &&
  !G.classic &&
  !G.practice &&
  !G.practiceSandbox &&
  (G.phase === 'build' || G.phase === 'wave');
const alive = e => !e.dead && !e.dying && e.state !== 'spawn';
const killCount = () => Object.values(G.stats?.kills || {}).reduce((a, b) => a + b, 0);

// 적이 가장 많이 모인 자리 (보스는 5마리로 침)
function crowd() {
  const list = G.enemies.filter(alive);
  let best = null,
    score = 0;
  for (const a of list) {
    let n = 0;
    for (const b of list) if (a.g.position.distanceToSquared(b.g.position) < 12) n += b.E.boss ? 5 : 1;
    if (n > score) {
      score = n;
      best = a;
    }
  }
  return { at: best, score };
}
function shell() {
  const { at } = crowd();
  if (!at) return false;
  const c = at.g.position;
  for (let i = 0; i < CASTLE.shell.n; i++) {
    const a = i * 2.4,
      r = i ? 0.8 + (i % 3) * 0.9 : 0;
    const ball = new THREE.Group();
    mk(new THREE.SphereGeometry(0.42, 10, 8), glow(0xff9a3a, 1.6), 0, 0, 0, ball, 0.03);
    ball.visible = false;
    scene.add(ball);
    S.shells.push({ ball, target: at, dx: Math.cos(a) * r, dz: Math.sin(a) * r, x: c.x, z: c.z, t: -i * 0.17 });
  }
  ringFx(c, 4.6, 0xff8a3a, 1.2);
  Snd.play('cannon', { pos: core.position, rate: 0.7 });
  return true;
}
function updShells(dt) {
  for (let i = S.shells.length - 1; i >= 0; i--) {
    const o = S.shells[i];
    const was = o.t;
    o.t += dt / 0.85;
    if (o.t < 0) continue;
    if (was <= 0) {
      o.ball.visible = true;
      emit(P, core.position.x, 5, core.position.z, 10, 0xffc07a, 4, 0.4, 1, 1.2);
    }
    // 쏜 뒤 조금은 따라간다
    if (o.t < 0.6 && alive(o.target)) {
      o.x = o.target.g.position.x;
      o.z = o.target.g.position.z;
    }
    const f = Math.min(1, o.t),
      x = core.position.x + (o.x + o.dx - core.position.x) * f,
      z = core.position.z + (o.z + o.dz - core.position.z) * f,
      y = 5 * (1 - f) + Math.sin(f * Math.PI) * 8 + 0.3;
    o.ball.position.set(x, y, z);
    emit(P, x, y, z, 2, 0xff8a3a, 0.8, 0.35, 0, 1.2);
    if (f < 1) continue;
    scene.remove(o.ball);
    disposeObj(o.ball);
    S.shells.splice(i, 1);
    const p = new THREE.Vector3(x, 0, z),
      C = CASTLE.shell,
      dmg = C.dmg * bonus().shell * G.hpMul;
    ringFx(p, C.r, 0xffb04a, 0.35);
    emit(PB, x, 0.8, z, 18, 0xff7a3a, 7, 0.6, -3, 2);
    debris(x, 0.4, z, 6, [0x8a7a6a, 0x5a4a44], 6);
    G.shake = Math.max(G.shake || 0, 0.32);
    Snd.play('boom', { pos: p, vol: 0.7 });
    const who = G.mWho;
    G.mWho = null; // 피해 기록은 영웅이 아니라 공용 칸
    for (const e of [...G.enemies])
      if (alive(e) && Math.hypot(e.g.position.x - x, e.g.position.z - z) < C.r)
        hurt(e, dmg * (e.E.boss ? C.boss : 1), '#ffc07a', true);
    G.mWho = who;
  }
}
function bell() {
  const list = G.enemies.filter(alive);
  if (!list.length) return false;
  const more = bonus().stun;
  for (const e of list) {
    e.stunT = Math.max(e.stunT || 0, e.E.boss ? CASTLE.bell.boss + more / 2 : CASTLE.bell.stun + more);
    applyTowerSlow(e, CASTLE.bell.slow, CASTLE.bell.slowT);
    emit(P, e.g.position.x, 1.4, e.g.position.z, 6, 0xffe9a0, 3, 0.6);
  }
  for (const [r, t] of [
    [8, 0.6],
    [16, 0.9],
    [26, 1.3],
  ])
    ringFx(core.position, r, 0xffe08a, t);
  Snd.play('magic', { force: true, rate: 0.6 });
  Snd.play('levelUp', { force: true, rate: 0.7 });
  return true;
}
function repair() {
  const hurtTowers = G.towers.filter(t => !t.dead && (t.hp < t.max || t.rootT > 0 || t.meltT > 0 || t.frostT > 0));
  if (!hurtTowers.length && G.coreHp >= G.coreMax) return false;
  const share = CASTLE.repair.tower + bonus().repair;
  for (const tw of hurtTowers) {
    tw.hp = Math.min(tw.max, tw.hp + tw.max * share);
    tw.hb.set(tw.hp / tw.max);
    tw.rootT = tw.meltT = tw.frostT = tw.poisonT = 0;
    const p = tw.anchor.position;
    emit(P, p.x, 1.5, p.z, 20, 0x7aff9a, 4, 0.8, -2, 1.5);
    ringFx(p, 1.8, 0x7aff9a, 0.5);
  }
  G.coreHp = Math.min(G.coreMax, G.coreHp + CASTLE.repair.core);
  ringFx(core.position, 5, 0x7aff9a, 0.8);
  Snd.play('repair', { force: true });
  return true;
}
const CAST = { shell, bell, repair };
export function castCastle(id) {
  if (!usable() || G.paused || S.e < 100 || !CAST[id]) return false;
  if (!CAST[id]()) {
    banner(id === 'repair' ? '수리할 곳이 없어요' : '아직 적이 없어요', '#ffd0a0', 900);
    Snd.play('error');
    return false;
  }
  S.e = 0;
  G.stats.castleCasts = (G.stats.castleCasts || 0) + 1;
  banner(`${ICON[id]} ${CASTLE_SKILLS.find(s => s[0] === id)[1]}!`, '#ffe9a8', 1200);
  toggle(false);
  return true;
}

// ---------- 버튼 ----------
let box = null;
function toggle(on) {
  S.open = on;
  if (on)
    for (const b of box?.querySelectorAll('[data-c]') || [])
      b.querySelector('span').textContent = describe(b.dataset.c);
  box?.classList.toggle('open', on);
  box?.querySelector('#castleBtn').setAttribute('aria-expanded', String(on));
}
function mount() {
  const hud = $('hud');
  if (box || !hud) return;
  box = document.createElement('div');
  box.id = 'castleBox';
  box.innerHTML = `<button type="button" id="castleBtn" aria-label="성 스킬" aria-expanded="false" title="성 스킬 (G)"><i></i><span>🏰</span><small>G</small></button><div id="castleMenu" role="group" aria-label="성 스킬 고르기">${CASTLE_SKILLS.map(([id, n], i) => `<button type="button" data-c="${id}"><b>${ICON[id]} ${n}</b><span></span><small>${i + 1}</small></button>`).join('')}</div>`;
  box.addEventListener('pointerdown', e => e.stopPropagation());
  box.addEventListener('click', e => {
    e.stopPropagation();
    const b = e.target.closest('button');
    if (!b) return;
    b.blur();
    if (b.dataset.c) castCastle(b.dataset.c);
    else press();
  });
  hud.appendChild(box);
}
function press() {
  if (S.open) return toggle(false);
  if (S.e < 100) {
    banner(`성의 힘을 모으는 중 ${Math.floor(S.e)}%`, '#ffe9a8', 800);
    return;
  }
  toggle(true);
}
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', () => S.open && toggle(false));
  addEventListener(
    'keydown',
    e => {
      if (e.repeat || typing(e) || e.ctrlKey || e.metaKey || e.altKey || G.paused || !usable()) return;
      if (e.key.toLowerCase() === 'g') press();
      else if (S.open && /^[1-3]$/.test(e.key)) {
        // 열린 동안 1~3 은 도구 대신 성 스킬
        e.stopImmediatePropagation();
        castCastle(CASTLE_SKILLS[e.key - 1][0]);
      } else if (S.open && e.key === 'Escape') toggle(false);
    },
    true,
  );
}

// AUTO: 위급하면(코어 가까이 몰림) 종, 많이 모이거나 보스면 포격
function auto() {
  const { at, score } = crowd();
  if (!at) return;
  const close = G.enemies.filter(e => alive(e) && e.g.position.distanceTo(core.position) < 7).length;
  if (close >= 5) castCastle('bell');
  else if (score >= 5) castCastle('shell');
}
let autoT = 0;
export function updCastleSkill(dt) {
  const on = usable();
  if (!on) {
    if (box) box.hidden = true;
    for (const o of S.shells) {
      scene.remove(o.ball);
      disposeObj(o.ball);
    }
    S.shells.length = 0;
    return;
  }
  mount();
  if (G.wave < S.wave) ((S.e = 0), (S.kills = 0)); // 새 판
  S.wave = G.wave;
  const k = killCount();
  if (G.phase === 'wave')
    S.e = Math.min(100, S.e + (dt * CASTLE.perSec + Math.max(0, k - S.kills) * CASTLE.perKill) * bonus().charge);
  S.kills = k;
  updShells(dt);
  if (G.autoSkill && S.e >= 100 && G.phase === 'wave' && (autoT -= dt) <= 0) {
    autoT = 0.5;
    auto();
  }
  if (!box) return;
  box.hidden = false;
  const pct = Math.floor(S.e);
  if (pct === S.seen) return;
  if (pct === 100 && S.seen >= 0 && S.seen < 100) Snd.play('ui');
  S.seen = pct;
  const btn = box.querySelector('#castleBtn');
  btn.style.setProperty('--p', pct + '%');
  btn.classList.toggle('full', pct >= 100);
  btn.setAttribute('aria-label', pct >= 100 ? '성 스킬 사용' : `성 스킬 ${pct}%`);
}
G.castleHpK = () => (usable() && CASTLE.perSec ? CASTLE.enemyHp : 1); // waves.js 끝의 waveTune 이 곱한다
G.castleSkill = () => S; // 점검용
