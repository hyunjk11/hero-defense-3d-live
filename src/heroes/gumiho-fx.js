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
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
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
// 권갑 '구미호 강림'(heroes/legend.js → G.gumihoCall), 도복 '천령 여우불'(heroes/hero.js heroDamage → G.gumihoWard),
// 목걸이 '방울 울림'(heroes/skills.js castSkill → G.gumihoBell). 시간은 모두 게임 시간 G.t 기준.
const FOX = GUMIHO_FX.fox,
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

// 구미호 모델: models/gumiho_fox.glb (Meshy, 뼈대 없음). 받기 전에는 간단한 대역 모형.
let foxLoad = null,
  foxProto = null;
function loadFox() {
  if (foxLoad) return foxLoad;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  foxLoad = loader
    .loadAsync('models/gumiho_fox.glb')
    .then(g => {
      g.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(g.scene),
        k = 2.3 / (box.max.y - box.min.y || 1);
      g.scene.traverse(o => {
        if (o.isMesh) o.material = new THREE.MeshBasicMaterial({ map: o.material.map || null, color: 0xffffff });
      });
      const inner = new THREE.Group();
      g.scene.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
      inner.add(g.scene);
      inner.scale.setScalar(k);
      foxProto = inner;
      return inner;
    })
    .catch(e => {
      foxLoad = null;
      console.warn('gumiho fox model', e);
      return null;
    });
  return foxLoad;
}
function standIn() {
  const g = new THREE.Group(),
    white = new THREE.MeshBasicMaterial({ color: 0xffffff }),
    pink = new THREE.MeshBasicMaterial({ color: COL });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10), white);
  body.scale.set(0.8, 0.8, 1.3);
  body.position.y = 0.6;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.33, 12, 10), white);
  head.position.set(0, 1.0, 0.55);
  g.add(body, head);
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 6), pink);
    ear.position.set(sx * 0.18, 1.38, 0.5);
    g.add(ear);
  }
  for (let i = 0; i < 9; i++) {
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.8, 6), i % 2 ? white : pink),
      a = ((i - 4) / 4) * 1.1;
    tail.position.set(Math.sin(a) * 0.5, 0.9 + Math.cos(a) * 0.35, -0.6);
    tail.rotation.set(-0.9, 0, -a);
    g.add(tail);
  }
  return g;
}
function foxBody() {
  const g = new THREE.Group();
  g.name = 'gumiho-fox';
  g.add(foxProto ? foxProto.clone(true) : standIn());
  const glow = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.95, 28).rotateX(-Math.PI / 2), ADD(COL, 0.6));
  glow.position.y = 0.05;
  g.add(glow);
  g.userData.real = !!foxProto;
  scene.add(g);
  return g;
}
const foxes = [];
function foxGone(f) {
  scene.remove(f.m);
  f.m.traverse(o => {
    if (o.isMesh && !f.m.userData.real) o.geometry?.dispose();
  });
  const i = foxes.indexOf(f);
  if (i >= 0) foxes.splice(i, 1);
  if (f.own.gFox === f) f.own.gFox = null;
}
G.gumihoN = { call: 0, bite: 0, end: 0, ward: 0, wardBurst: 0, bell: 0, bellStun: 0 };
G.gumihoCall = (own, tgt, dmg) => {
  if (!own?.g || !(dmg > 0)) return;
  const t = own.mythGear?.weapon?.t || 0,
    d = dmg * (FOX.mul + FOX.tMul * t);
  G.gumihoN.call++;
  loadFox();
  let f = own.gFox;
  if (f) {
    f.until = G.t + FOX.dur;
    f.dmg = d;
  } else {
    const p = own.g.position;
    f = own.gFox = {
      own,
      until: G.t + FOX.dur,
      next: G.t + 0.25,
      dmg: d,
      m: foxBody(),
      run: G.tiles,
      lunge: 0,
      to: null,
    };
    f.m.position.set(p.x + 1.2, p.y, p.z + 0.6);
    foxes.push(f);
    ringFx(f.m.position, 1.6, COL, 0.45);
    emit(PB, f.m.position.x, p.y + 1, f.m.position.z, 18, COL, 5, 0.5, 0, 1);
    emit(P, f.m.position.x, p.y + 1, f.m.position.z, 10, 0xffffff, 3, 0.4);
    Snd.play('glass', { pos: p, vol: 0.22, rate: 0.8 });
  }
};
function foxTick(f, dt, now) {
  const own = f.own,
    hp = own.g.position;
  if (!own.g.parent || own.dead > 0 || f.run !== G.tiles || !['build', 'wave'].includes(G.phase)) return foxGone(f);
  if (!f.m.userData.real && foxProto) {
    f.m.remove(f.m.children[0]);
    f.m.add(foxProto.clone(true));
    f.m.userData.real = true;
  }
  if (G.t >= f.until) {
    const p = f.m.position;
    asOwner(own, () => {
      for (const e of near(p.x, p.z, FOX.endR)) hurt(e, f.dmg * FOX.end, '#ff6fae', true);
    });
    G.gumihoN.end++;
    ringFx(p, FOX.endR, COL, 0.45);
    emit(PB, p.x, p.y + 1, p.z, 26, COL, 7, 0.55, 0, 1);
    emit(P, p.x, p.y + 1, p.z, 14, 0xffffff, 4, 0.4);
    Snd.play('glass', { pos: p, vol: 0.22, rate: 1.2 });
    return foxGone(f);
  }
  if (G.t >= f.next) {
    f.next = G.t + FOX.tick;
    const e = near(hp.x, hp.z, FOX.reach).sort(
      (a, b) =>
        Math.hypot(a.g.position.x - f.m.position.x, a.g.position.z - f.m.position.z) -
        Math.hypot(b.g.position.x - f.m.position.x, b.g.position.z - f.m.position.z),
    )[0];
    if (e) {
      const q = e.g.position;
      f.to = new THREE.Vector3(q.x, q.y, q.z);
      f.lunge = 0.22;
      asOwner(own, () => hurt(e, f.dmg, '#ff9ac8', false));
      G.gumihoN.bite++;
      emit(P, q.x, q.y + 1, q.z, 6, COL, 3.5, 0.3);
    }
  }
  // 움직임: 물 때는 목표로 뛰어들고, 아니면 주인 곁을 돈다
  const m = f.m,
    a = now / 1000,
    home = new THREE.Vector3(hp.x + Math.cos(a * 0.9) * 1.5, hp.y, hp.z + Math.sin(a * 0.9) * 1.5),
    goal = f.lunge > 0 && f.to ? f.to : home,
    k = Math.min(1, dt * (f.lunge > 0 ? 16 : 6)),
    dx = goal.x - m.position.x,
    dz = goal.z - m.position.z;
  if (Math.hypot(dx, dz) > 0.05) m.rotation.y = Math.atan2(dx, dz);
  m.position.x += dx * k;
  m.position.z += dz * k;
  m.position.y = hp.y + (f.lunge > 0 ? 0.35 : 0.08 + 0.06 * Math.sin(a * 5));
  m.children[0].rotation.x = f.lunge > 0 ? 0.25 : 0;
  if (f.lunge > 0) f.lunge -= dt;
  const left = f.until - G.t;
  m.visible = left > 1 || Math.floor(a * 10) % 2 === 0; // 사라지기 1초 전부터 깜빡임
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
  for (const e of near(p.x, p.z, BELL.r)) {
    if (e.E.fly) continue;
    e.stunT = Math.max(e.stunT || 0, e.E.boss ? BELL.stunBoss : BELL.stun);
    e.frozen = false;
    G.gumihoN.bellStun++;
    emit(P, e.g.position.x, e.g.position.y + 1.6, e.g.position.z, 6, GOLD, 2, 0.5);
  }
  ringFx(p, BELL.r, GOLD, 0.5);
  ringFx(p, BELL.r * 0.6, 0xffffff, 0.4);
  Snd.play('glass', { pos: p, vol: 0.3, rate: 0.6 });
};

let skT = 0;
// 게임 한 걸음마다 (main.js step). 시간 수동 진행(G.sim)에서도 같이 간다.
G.gumihoTick = dt => {
  const now = G.t * 1000;
  if (G.t < skT) for (const f of foxes.slice()) foxGone(f); // 새 판
  skT = G.t;
  for (const f of foxes.slice()) foxTick(f, dt, now);
  const hs = G.heroes?.length ? G.heroes : G.hero ? [G.hero] : [];
  if (!foxLoad && hs.some(h => h?.mythGear?.weapon)) loadFox(); // 권갑을 낀 판이면 모델을 미리 받는다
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
