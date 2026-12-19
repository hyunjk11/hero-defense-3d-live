// 신화 세트 '구미호 천령' 3세트 효과와 연출. 판정 수치는 data/boss-sets.js GUMIHO_FX, 장착 판정은 data/myth-set.js.
// 백호권성: 영웅의 타격이 같은 적에게 3번 쌓이면 터진다 (monsters/enemy.js hurt → G.gumihoHit).
// 천기권사: 완전 충전 장풍이 처음 맞힌 적 2명을 한 번 더 타격 (heroes/fighter.js wave → G.gumihoWave),
//           약한 장풍은 맞은 적 뒤의 적 2명까지 더 맞힌다 (orb → G.gumihoOrb).
// 세 부위 모두 5초월이면 발밑에 여우불 고리가 돈다.
import * as THREE from 'three';
import { G } from '../core/state.js';
import { scene } from '../render/scene.js';
import { P, PB, emit, ringFx } from '../render/vfx.js';
import { Snd } from '../audio/audio.js';
import { hurt } from '../monsters/enemy.js';
import { GUMIHO_FX } from '../data/boss-sets.js';
import { gumihoMark } from '../data/myth-set.js';
import { stat } from './hero.js';

const COL = 0xff6fae;
const alive = e => e && !e.dead && e.dying === undefined && e.g;
let busy = false;
G.gumihoHit = (own, e, dmg) => {
  if (busy || !(dmg > 0) || !alive(e)) return;
  if (!own.myth?.three || own.adv?.k !== 'tiger') return;
  const p = e.g.position;
  if (!gumihoMark(own, e)) {
    emit(P, p.x, p.y + 1.6, p.z, 2, COL, 1.2, 0.3);
    return;
  }
  busy = true;
  try {
    const k = own.myth.k,
      x = p.x,
      z = p.z;
    for (const o of G.enemies.slice()) {
      if (o === e || !alive(o)) continue;
      if (Math.hypot(o.g.position.x - x, o.g.position.z - z) <= GUMIHO_FX.r)
        hurt(o, dmg * GUMIHO_FX.splash * k, '#ff9ac8', false);
    }
    hurt(e, dmg * GUMIHO_FX.burst * k, '#ff6fae', true);
    ringFx(p, GUMIHO_FX.r, COL, 0.35);
    emit(PB, x, p.y + 1.2, z, 12, COL, 5, 0.4, 0, 1);
    emit(P, x, p.y + 1.2, z, 8, 0xffffff, 3, 0.3);
    Snd.play('glass', { pos: p, vol: 0.18, rate: 1.5 });
  } finally {
    busy = false;
  }
};
G.gumihoOrb = (own, tgt, dmg) => {
  if (busy || !own?.myth?.three || own.adv?.k !== 'dragon' || !tgt?.g) return;
  const x = tgt.g.position.x,
    z = tgt.g.position.z,
    hx = own.g.position.x,
    hz = own.g.position.z,
    d0 = Math.hypot(x - hx, z - hz);
  // 맞은 적보다 뒤(영웅에게서 더 먼 쪽)에 있는 가까운 적부터
  const next = G.enemies
    .filter(o => o !== tgt && alive(o))
    .map(o => ({
      o,
      d: Math.hypot(o.g.position.x - x, o.g.position.z - z),
      far: Math.hypot(o.g.position.x - hx, o.g.position.z - hz),
    }))
    .filter(v => v.d <= GUMIHO_FX.pr && v.far >= d0 - 0.5)
    .sort((a, b) => a.d - b.d)
    .slice(0, GUMIHO_FX.pierce);
  busy = true;
  try {
    for (const { o } of next) {
      const q = o.g.position;
      hurt(o, dmg * own.myth.k, '#ffb0d6', false);
      emit(P, q.x, q.y + 1, q.z, 8, COL, 3.5, 0.3);
      ringFx(q, 0.9, COL, 0.25);
    }
  } finally {
    busy = false;
  }
};
// 천기권사: 완전 충전 장풍이 처음 맞힌 적 pierce 명을 한 번 더 타격 (n = 이 장풍이 맞힌 순서, 1부터)
G.gumihoWave = (own, e, dmg, n) => {
  if (busy || !own?.myth?.three || own.adv?.k !== 'dragon' || n > GUMIHO_FX.pierce || !alive(e)) return;
  busy = true;
  try {
    const q = e.g.position;
    hurt(e, dmg * own.myth.k, '#ffb0d6', true);
    emit(PB, q.x, q.y + 1.2, q.z, 10, COL, 4.5, 0.35, 0, 1);
    ringFx(q, 1.2, COL, 0.3);
  } finally {
    busy = false;
  }
};

// 5초월 오라: 발밑 고리 + 여우불 아홉 개
const ADD = (c, o) =>
  new THREE.MeshBasicMaterial({
    color: c,
    transparent: true,
    opacity: o,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
const ringGeo = new THREE.RingGeometry(1.05, 1.22, 40).rotateX(-Math.PI / 2),
  fireGeo = new THREE.OctahedronGeometry(0.11);
function aura() {
  const g = new THREE.Group();
  g.name = 'gumiho-aura';
  g.add(new THREE.Mesh(ringGeo, ADD(COL, 0.55)));
  for (let i = 0; i < 9; i++) g.add(new THREE.Mesh(fireGeo, ADD(i % 3 ? COL : 0xffffff, 0.9)));
  scene.add(g);
  return g;
}
let trail = [];
function tick(now) {
  requestAnimationFrame(tick);
  const hs = G.heroes?.length ? G.heroes : G.hero ? [G.hero] : [];
  for (const h of hs) {
    if (!h?.bellArm || h.bellArm > G.t) continue;
    const p = h.g.position,
      e = near(p.x, p.z, 14).sort(
        (a, b) =>
          Math.hypot(a.g.position.x - p.x, a.g.position.z - p.z) -
          Math.hypot(b.g.position.x - p.x, b.g.position.z - p.z),
      )[0];
    bellStun(h, e ? e.g.position.clone() : null);
  }
  for (const h of hs) {
    if (!h?.g) continue;
    const on = !!h.myth?.full && !(h.dead > 0) && !!h.g.parent;
    if (on && !h.gumihoAura) h.gumihoAura = aura();
    const A = h.gumihoAura;
    if (!A) continue;
    A.visible = on && h.g.visible;
    if (!A.visible) continue;
    const p = h.g.position,
      t = now / 1000;
    A.position.set(p.x, p.y + 0.06, p.z);
    A.children[0].material.opacity = 0.4 + 0.15 * Math.sin(t * 3);
    for (let i = 1; i < A.children.length; i++) {
      const a = t * 1.4 + (i / 9) * Math.PI * 2;
      A.children[i].position.set(Math.cos(a) * 1.13, 0.35 + 0.22 * Math.sin(t * 2.6 + i), Math.sin(a) * 1.13);
      A.children[i].rotation.y = t * 3;
    }
  }
  for (const h of trail)
    if (!hs.includes(h) && h.gumihoAura) {
      scene.remove(h.gumihoAura);
      h.gumihoAura.traverse(o => o.material?.dispose());
      h.gumihoAura = null;
    }
  trail = hs.slice();
}
if (typeof requestAnimationFrame === 'function') requestAnimationFrame(tick);

// ---------- 부위별 전용 스킬 (2026-12-19) ----------
// 권갑 '여우구슬 아홉 개'(heroes/fighter.js → G.gumihoTry), 도복 '천령 여우불'(heroes/hero.js heroDamage → G.gumihoWard),
// 목걸이 '방울 울림'(heroes/skills.js castSkill → G.gumihoBell). 시간은 모두 게임 시간 G.t 기준.
const ORB = GUMIHO_FX.orb,
  WARD = GUMIHO_FX.ward,
  BELL = GUMIHO_FX.bell,
  GOLD = 0xffd86a;
const asOwner = (own, fn) => {
  const w0 = G.mWho;
  G.mWho = own;
  try {
    fn();
  } finally {
    G.mWho = w0;
  }
};
const near = (x, z, r) => G.enemies.filter(e => alive(e) && Math.hypot(e.g.position.x - x, e.g.position.z - z) <= r);

// 권갑 '여우구슬 아홉 개': 평타가 맞을 때마다 여우불 구슬이 하나씩 생겨 주인 주위를 돈다 (heroes/fighter.js → G.gumihoTry).
// 아홉 개가 차면 한꺼번에 근처 적에게 날아가 터진다. 맞은 적이 그 타격에 죽어도 쌓인다 — 한 방에 잡는 판에서도 차게.
G.gumihoN = { orb: 0, volley: 0, orbHit: 0, orbDmg: 0, ward: 0, wardBurst: 0, bell: 0, bellStun: 0 };
const ORB_GEO = new THREE.SphereGeometry(1, 12, 10),
  shots = []; // 날아가는 구슬
function orbMesh() {
  const g = new THREE.Group(),
    halo = new THREE.Mesh(ORB_GEO, ADD(0xff4f9e, 0.75)),
    core = new THREE.Mesh(ORB_GEO, new THREE.MeshBasicMaterial({ color: 0xfff2f8 }));
  halo.scale.setScalar(0.42);
  core.scale.setScalar(0.2);
  g.add(halo, core);
  scene.add(g);
  return g;
}
function orbFree(m) {
  scene.remove(m);
  m.children[0].material.dispose();
  m.children[1].material.dispose();
}
const orbsOf = own => (own.gOrbs ||= { list: [], last: -9, run: G.tiles, spin: 0 });
G.gumihoTry = (own, tgt, ranged) => {
  if (!own?.g || own.dead > 0) return;
  const O = orbsOf(own);
  if (O.list.length >= ORB.max) return;
  // 0.4초에 하나까지. 장풍은 한 발이 여럿을 맞히면 맞힌 수만큼, 한 발에 셋까지 (장풍은 쏘는 간격이 길어서)
  if (G.t - O.last >= ORB.gap) {
    O.last = G.t;
    O.cnt = 0;
  }
  if (O.cnt >= (ranged ? ORB.shot : 1)) return;
  O.cnt++;
  const m = orbMesh(),
    p = own.g.position;
  m.position.set(p.x, p.y + 1.2, p.z);
  m.scale.setScalar(0.2);
  O.list.push(m);
  G.gumihoN.orb++;
  emit(P, p.x, p.y + 1.3, p.z, 3, COL, 2, 0.25);
  if (O.list.length === ORB.max) Snd.play('magic', { pos: p, vol: 0.14, rate: 1.5 });
};
// 아홉 개가 찼고 사거리 안에 적이 있으면 발사. 아홉 개가 한 적(체력이 가장 많이 남은 적)에게 몰려가 합쳐져 한 번에 터진다.
// 피해 = 구슬 아홉 개 합 (구슬마다 평타와 같은 보정·치명타를 따로 굴려 더한다), 주변 r 칸에는 그 splash 배
function orbVolley(own, O) {
  const p = own.g.position,
    foes = near(p.x, p.z, ORB.reach);
  if (!foes.length) return;
  const tgt = foes.reduce((a, e) => (e.hp > a.hp ? e : a)),
    t = own.mythGear?.weapon?.t || 0,
    k = ORB.mul + ORB.tMul * t,
    mode = own.adv?.k === 'dragon' ? 'ranged' : 'melee',
    v = { own, tgt, dmg: 0, done: false };
  O.list.forEach((m, i) => {
    v.dmg += stat.dmg(undefined, tgt, mode) * k;
    shots.push({ m, v, wait: i * 0.02, t: 0, run: G.tiles, up: 1.6 + (i % 3) * 0.5 });
  });
  O.list = [];
  G.gumihoN.volley++;
  ringFx(p, 1.8, COL, 0.3);
  Snd.play('zap', { pos: p, vol: 0.16, rate: 1.2 });
}
function orbBoom(s, hit) {
  const q = s.m.position,
    v = s.v;
  orbFree(s.m);
  if (v.done || !hit) {
    emit(P, q.x, q.y, q.z, 4, COL, 3, 0.25);
    return;
  }
  v.done = true;
  asOwner(v.own, () => {
    hurt(hit, v.dmg, '#ff4f9e', true);
    for (const e of near(q.x, q.z, ORB.r)) if (e !== hit) hurt(e, v.dmg * ORB.splash, '#ffc2dd', false);
  });
  G.gumihoN.orbHit++;
  G.gumihoN.orbDmg += v.dmg;
  ringFx(q, ORB.r, COL, 0.45);
  ringFx(q, ORB.r * 1.8, 0xffffff, 0.3);
  emit(PB, q.x, q.y, q.z, 46, COL, 11, 0.6, 0, 1);
  emit(P, q.x, q.y, q.z, 24, 0xffffff, 7, 0.45);
  G.shake = Math.max(G.shake || 0, 0.55);
  Snd.play('meteor', { pos: q, vol: 0.4, rate: 1.25 });
  Snd.play('glass', { pos: q, vol: 0.2, rate: 0.8 });
}
function orbTick(dt, hs, fresh) {
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i];
    if (fresh || s.run !== G.tiles || !['build', 'wave'].includes(G.phase)) {
      orbFree(s.m);
      shots.splice(i, 1);
      continue;
    }
    if ((s.wait -= dt) > 0) continue;
    s.t += dt;
    const v = s.v;
    if (!v.done && (!alive(v.tgt) || !G.enemies.includes(v.tgt))) {
      const q = s.m.position; // 노린 적이 먼저 죽으면 체력이 가장 많은 다른 적으로
      v.tgt = near(q.x, q.z, ORB.reach).reduce((a, e) => (!a || e.hp > a.hp ? e : a), null);
    }
    if (!v.tgt || s.t > 3) {
      orbBoom(s, null);
      shots.splice(i, 1);
      continue;
    }
    s.tgt = v.tgt;
    const q = s.m.position,
      e = s.tgt.g.position,
      ty = e.y + (s.tgt.E.fly ? 0.3 : 1),
      arc = Math.max(0, 0.35 - s.t) * s.up * 14, // 처음에는 위로 솟았다가 꺾여 들어간다
      dx = e.x - q.x,
      dy = ty - q.y,
      dz = e.z - q.z,
      L = Math.hypot(dx, dy, dz),
      step = (ORB.speed + s.t * 30) * dt;
    if (L <= step + 0.4) {
      q.set(e.x, ty, e.z);
      orbBoom(s, s.tgt);
      shots.splice(i, 1);
      continue;
    }
    q.x += (dx / L) * step;
    q.y += (dy / L) * step + arc * dt;
    q.z += (dz / L) * step;
    s.m.scale.setScalar(1.15);
    if (Math.random() < 0.5) emit(P, q.x, q.y, q.z, 1, COL, 0.6, 0.25);
  }
  for (const h of hs) {
    const O = h?.gOrbs;
    if (!O) continue;
    if (fresh || O.run !== G.tiles || !h.g?.parent || h.dead > 0 || !h.mythGear?.weapon) {
      for (const m of O.list) orbFree(m);
      h.gOrbs = null;
      continue;
    }
    const n = O.list.length,
      full = n >= ORB.max,
      p = h.g.position;
    O.spin += dt * (full ? 5.5 : 2.2);
    O.list.forEach((m, i) => {
      const a = O.spin + (i / Math.max(n, 1)) * Math.PI * 2,
        k = Math.min(1, dt * 10);
      m.position.x += (p.x + Math.cos(a) * ORB.ring - m.position.x) * k;
      m.position.z += (p.z + Math.sin(a) * ORB.ring - m.position.z) * k;
      m.position.y += (p.y + 1.25 + 0.22 * Math.sin(a * 2 + G.t * 3) - m.position.y) * k;
      m.scale.setScalar(m.scale.x + ((full ? 1.2 + 0.15 * Math.sin(G.t * 14) : 1) - m.scale.x) * k);
    });
    if (full && G.phase === 'wave') orbVolley(h, O);
  }
}

// 도복 '천령 여우불'
const shellGeo = new THREE.SphereGeometry(1.25, 20, 14);
function wardBurst(own, W) {
  const p = own.g.position;
  asOwner(own, () => {
    for (const e of near(p.x, p.z, WARD.r)) hurt(e, W.dmg, '#ff6fae', true);
  });
  G.gumihoN.wardBurst++;
  ringFx(p, WARD.r, COL, 0.5);
  emit(PB, p.x, p.y + 1.2, p.z, 30, COL, 8, 0.55, 0, 1);
  emit(P, p.x, p.y + 1.2, p.z, 16, 0xffffff, 5, 0.4);
  Snd.play('glass', { pos: p, vol: 0.25, rate: 0.9 });
  if (W.m) {
    scene.remove(W.m);
    W.m.material.dispose();
  }
  own.gWard = null;
}
G.gumihoWard = (own, d) => {
  const g = own.mythGear?.armor;
  if (!g || !(d > 0) || own.dead > 0) return d;
  let W = own.gWard;
  if (!W && !(own.gWardCd > G.t) && own.hp - d < own.max * WARD.hp) {
    const m = new THREE.Mesh(shellGeo, ADD(COL, 0.28));
    scene.add(m);
    W = own.gWard = {
      value: own.max * (WARD.shield + WARD.tShield * g.t),
      until: G.t + WARD.dur,
      dmg: stat.dmg() * WARD.burst,
      m,
    };
    own.gWardCd = G.t + WARD.cd - WARD.tCd * g.t;
    G.gumihoN.ward++;
    ringFx(own.g.position, 1.6, COL, 0.4);
    emit(PB, own.g.position.x, own.g.position.y + 1.2, own.g.position.z, 16, COL, 4, 0.5, 0, 1);
    Snd.play('glass', { pos: own.g.position, vol: 0.2, rate: 1.4 });
  }
  if (!W) return d;
  const used = Math.min(d, W.value);
  W.value -= used;
  if (W.value <= 0) wardBurst(own, W);
  return d - used;
};
G.gumihoWardInfo = own => (own?.gWard ? { value: own.gWard.value, left: own.gWard.until - G.t } : null);

// 목걸이 '방울 울림'
G.gumihoBell = own => {
  const g = own.mythGear?.acc;
  if (!g || !own.g) return;
  const p = own.g.position;
  own.bellK = 1 + BELL.rate + BELL.tRate * g.t;
  own.bellUntil = G.t + BELL.dur;
  own.bellN = (own.bellN || 0) + 1;
  G.gumihoN.bell++;
  ringFx(p, 1.4, GOLD, 0.35);
  emit(P, p.x, p.y + 2.4, p.z, 8, GOLD, 2.5, 0.5, 0, 1);
  Snd.play('glass', { pos: p, vol: 0.2, rate: 1.9 });
  if (own.bellN % BELL.every) return;
  // 5번째 울림: 이 스킬이 처음 맞은 적 자리에서 터진다 (monsters/enemy.js hurt → G.gumihoSkillHit). 2.5초 안에 아무도 안 맞으면 가장 가까운 적 자리
  own.bellArm = G.t + 2.5;
  G.gumihoArmed = (G.gumihoArmed || 0) + 1;
};
function bellStun(own, q) {
  own.bellArm = 0;
  G.gumihoArmed = Math.max(0, (G.gumihoArmed || 0) - 1);
  if (!q) return;
  for (const e of near(q.x, q.z, BELL.r)) {
    if (e.E.fly) continue;
    e.stunT = Math.max(e.stunT || 0, e.E.boss ? BELL.stunBoss : BELL.stun);
    e.frozen = false;
    G.gumihoN.bellStun++;
    emit(P, e.g.position.x, e.g.position.y + 1.6, e.g.position.z, 6, GOLD, 2, 0.5);
  }
  ringFx(q, BELL.r, GOLD, 0.5);
  ringFx(q, BELL.r * 0.6, 0xffffff, 0.4);
  emit(PB, q.x, q.y + 1.5, q.z, 14, GOLD, 5, 0.5, 0, 1);
  Snd.play('glass', { pos: q, vol: 0.3, rate: 0.6 });
}
G.gumihoSkillHit = e => {
  const own = G.mWho === undefined ? G.curHero : G.mWho;
  if (own?.bellArm > G.t && e?.g) bellStun(own, e.g.position.clone());
};

let skT = 0;
// 게임 한 걸음마다 (main.js step). 시간 수동 진행(G.sim)에서도 같이 간다.
G.gumihoTick = dt => {
  const now = G.t * 1000,
    fresh = G.t < skT, // 새 판
    hs = G.heroes?.length ? G.heroes : G.hero ? [G.hero] : [];
  if (fresh) G.gumihoArmed = 0;
  skT = G.t;
  orbTick(dt, hs, fresh);
  for (const h of hs) {
    const W = h?.gWard;
    if (!W) continue;
    if (!h.g?.parent || h.dead > 0) {
      scene.remove(W.m);
      W.m.material.dispose();
      h.gWard = null;
    } else if (G.t >= W.until) wardBurst(h, W);
    else {
      W.m.position.set(h.g.position.x, h.g.position.y + 1.2, h.g.position.z);
      W.m.rotation.y = now / 700;
      W.m.material.opacity = 0.2 + 0.1 * Math.sin(now / 120);
    }
  }
};
