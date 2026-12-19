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

// 구미호 모델: models/gumiho_fox.glb (Meshy, 뼈대 없음). Meshy 자동 리깅은 사람형 뼈대뿐이라 네발 모델이 망가진다.
// 그래서 받을 때 다리 네 개와 꼬리 영역을 정점 위치로 찾아 두고, 정점 셰이더에서 다리를 번갈아 젓고 꼬리를 흔든다.
let foxLoad = null,
  foxProto = null;
const TAIL0 = new THREE.Vector3(-0.1, -0.1, -0.1); // 꼬리가 모이는 자리 (모델 좌표)
function rigFox(mesh) {
  const src = mesh.geometry,
    pa = src.attributes.position,
    n = pa.count,
    pos = new Float32Array(n * 3),
    v = new THREE.Vector3();
  let minY = Infinity;
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pa, i).applyMatrix4(mesh.matrixWorld);
    pos.set([v.x, v.y, v.z], i * 3);
    minY = Math.min(minY, v.y);
  }
  // 발바닥 정점을 네 무리로 묶어 다리 위치를 찾는다
  const feet = [];
  for (let i = 0; i < n; i++) if (pos[i * 3 + 1] < minY + 0.07) feet.push([pos[i * 3], pos[i * 3 + 2]]);
  const d2 = (p, c) => (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2,
    cs = [feet[0]];
  while (cs.length < 4 && feet.length)
    cs.push(
      feet.reduce((best, p) => (Math.min(...cs.map(c => d2(p, c))) > Math.min(...cs.map(c => d2(best, c))) ? p : best)),
    );
  for (let k = 0; k < 8; k++) {
    const sum = cs.map(() => [0, 0, 0]);
    for (const p of feet) {
      const j = cs.reduce((b, c, i) => (d2(p, c) < d2(p, cs[b]) ? i : b), 0);
      sum[j][0] += p[0];
      sum[j][1] += p[1];
      sum[j][2]++;
    }
    sum.forEach((q, j) => q[2] && (cs[j] = [q[0] / q[2], q[1] / q[2]]));
  }
  const byZ = cs.slice().sort((p, q) => q[1] - p[1]),
    front = byZ.slice(0, 2).sort((p, q) => p[0] - q[0]),
    hind = byZ.slice(2).sort((p, q) => p[0] - q[0]),
    legs = [
      [front[0], 0],
      [front[1], Math.PI],
      [hind[0], Math.PI],
      [hind[1], 0],
    ].filter(l => l[0]),
    hipY = minY + 0.46,
    ss = (e0, e1, x) => {
      const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    },
    aLeg = new Float32Array(n * 4),
    aTail = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3],
      y = pos[i * 3 + 1],
      z = pos[i * 3 + 2];
    let leg = null;
    if (y < hipY) {
      // 발끝에 가까울수록 좁게, 엉덩이 쪽은 넓게 잡는다 (낮게 늘어진 꼬리가 섞이지 않게)
      const reach = 0.13 + 0.1 * ss(minY, hipY, y);
      for (const l of legs)
        if (Math.sqrt(d2([x, z], l[0])) < reach && (!leg || d2([x, z], l[0]) < d2([x, z], leg[0]))) leg = l;
    }
    if (leg) aLeg.set([leg[1], ss(hipY, hipY - 0.22, y), hipY, leg[0][1]], i * 4);
    else if (z < 0.05) aTail[i] = ss(0.3, 0.9, v.set(x, y, z).distanceTo(TAIL0));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', src.attributes.uv);
  geo.setAttribute('aLeg', new THREE.BufferAttribute(aLeg, 4));
  geo.setAttribute('aTail', new THREE.BufferAttribute(aTail, 1));
  geo.setIndex(src.index);
  geo.computeBoundingBox();
  return { geo, map: mesh.material.map || null, legs: legs.length };
}
function foxModel() {
  const U = { uGait: { value: 0 }, uAmp: { value: 0.3 }, uTime: { value: 0 } },
    mat = new THREE.MeshBasicMaterial({ map: foxProto.map, color: 0xffffff });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec4 aLeg;\nattribute float aTail;\nuniform float uGait, uAmp, uTime;',
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float ga = sin(uGait + aLeg.x) * uAmp * aLeg.y;
        vec2 gq = transformed.yz - aLeg.zw;
        transformed.yz = aLeg.zw + vec2(gq.x * cos(ga) - gq.y * sin(ga), gq.x * sin(ga) + gq.y * cos(ga));
        float gb = sin(uTime * 3.2 - transformed.y * 3.0 + transformed.x * 2.0) * 0.16 * aTail;
        vec2 gp = transformed.xz - vec2(${TAIL0.x.toFixed(2)}, ${TAIL0.z.toFixed(2)});
        transformed.xz = vec2(${TAIL0.x.toFixed(2)}, ${TAIL0.z.toFixed(2)}) + vec2(gp.x * cos(gb) - gp.y * sin(gb), gp.x * sin(gb) + gp.y * cos(gb));`,
      );
  };
  const mesh = new THREE.Mesh(foxProto.geo, mat),
    g = new THREE.Group(),
    box = foxProto.geo.boundingBox;
  mesh.frustumCulled = false;
  mesh.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  g.add(mesh);
  g.scale.setScalar(2.3 / (box.max.y - box.min.y || 1));
  g.userData.U = U;
  g.userData.mat = mat;
  return g;
}
function loadFox() {
  if (foxLoad) return foxLoad;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  foxLoad = loader
    .loadAsync('models/gumiho_fox.glb')
    .then(g => {
      g.scene.updateMatrixWorld(true);
      let mesh = null;
      g.scene.traverse(o => {
        if (o.isMesh && !mesh) mesh = o;
      });
      foxProto = rigFox(mesh);
      G.gumihoRig = { legs: foxProto.legs };
      return foxProto;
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
  g.userData.body = foxProto ? foxModel() : standIn();
  g.add(g.userData.body);
  const glow = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.95, 28).rotateX(-Math.PI / 2), ADD(COL, 0.6));
  glow.position.y = 0.05;
  g.add(glow);
  const shade = new THREE.Mesh(
    new THREE.CircleGeometry(0.7, 24).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }),
  );
  glow.add(shade);
  g.userData.glow = glow;
  g.userData.real = !!foxProto;
  scene.add(g);
  return g;
}
const foxes = [];
// 입에서 쏘는 기파: 굵은 속심 + 옅은 겉빛, 0.2초 동안 가늘어지며 사라진다
const beams = [],
  BEAM_GEO = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true).rotateX(Math.PI / 2);
function beamFx(x0, y0, z0, x1, y1, z1) {
  const g = new THREE.Group(),
    len = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
  for (const [r, c, o] of [
    [0.34, COL, 0.45],
    [0.15, 0xffffff, 0.9],
  ]) {
    const b = new THREE.Mesh(BEAM_GEO, ADD(c, o));
    b.scale.set(r, r, len);
    b.userData.o = o;
    g.add(b);
  }
  g.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  g.lookAt(x1, y1, z1);
  scene.add(g);
  beams.push({ g, t: 0 });
}
function beamTick(dt, clear) {
  for (let i = beams.length - 1; i >= 0; i--) {
    const b = beams[i],
      k = 1 - (b.t += dt) / 0.2;
    if (k <= 0 || clear) {
      scene.remove(b.g);
      for (const c of b.g.children) c.material.dispose();
      beams.splice(i, 1);
      continue;
    }
    for (const c of b.g.children) {
      c.scale.x = c.scale.y = (c.scale.x / Math.max(0.05, b.k || 1)) * k;
      c.material.opacity = c.userData.o * k;
    }
    b.k = k;
  }
}

function foxGone(f) {
  scene.remove(f.m);
  f.m.traverse(o => {
    if (o.isMesh && !f.m.userData.real) o.geometry?.dispose();
  });
  f.m.userData.body?.userData.mat?.dispose();
  const i = foxes.indexOf(f);
  if (i >= 0) foxes.splice(i, 1);
  if (f.own.gFox === f) f.own.gFox = null;
}
G.gumihoN = { call: 0, bite: 0, beam: 0, paw: 0, end: 0, ward: 0, wardBurst: 0, bell: 0, bellStun: 0 };
// 평타가 맞을 때마다 (heroes/fighter.js). 다른 전설 효과와 달리 맞은 적이 그 타격에 죽어도 굴린다 — 한 방에 잡는 판에서도 구미호가 나오게.
const FOX_RANGED = 0.2, // 천기권사 장풍 적중
  FOX_SPEED = 13, // 날아가는 빠르기 (칸/초)
  FOX_BITE = 2.4, // 이 거리 안이면 앞발로 친다
  FOX_BEAM = 15, // 이 거리 안이면 입에서 기파를 쏜다
  FOX_SHOT = 0.7, // 기파 한 발 = 구미호 피해의 70% (0.5초마다)
  FOX_PAW = 0.5, // 앞발 한 대 = 구미호 피해의 50% (0.25초마다)
  FOX_SEE = 12, // 주인에게서 이 거리 안의 적만 노린다
  FOX_LEASH = 5, // 주인에게서 이 거리 안에 온 적에게는 달려들어 앞발로 친다
  FOX_ALT = 1.7; // 떠 있는 높이
G.gumihoTry = (own, tgt, ranged) => {
  const ch = ranged && own.adv?.k === 'dragon' ? FOX_RANGED : FOX.chance;
  if (!G.legendForce && Math.random() >= ch) return;
  G.gumihoCall(own, tgt, stat.dmg());
};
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
      paw: 0,
      shot: 0,
      beams: 0,
      to: null,
    };
    f.m.position.set(p.x + 1.2, p.y + FOX_ALT, p.z + 0.6);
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
    f.m.remove(f.m.userData.body);
    f.m.userData.body = foxModel();
    f.m.add(f.m.userData.body);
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
  // 주인 곁에 떠서 따라다닌다 (길·벽·지형과 상관없이 날아서). 목표는 주인에게 가장 가까운 적(비행·실비아 포함)이고,
  // 주인에게서 FOX_SEE 칸 안의 적만 본다. 잡던 적이 그 안에 살아 있으면 끝까지 노린다. 적이 없으면 주인 곁을 맴돈다.
  const m = f.m,
    a = now / 1000,
    dist = e => Math.hypot(e.g.position.x - m.position.x, e.g.position.z - m.position.z),
    far = e => Math.hypot(e.g.position.x - hp.x, e.g.position.z - hp.z);
  if (!alive(f.tgt) || !G.enemies.includes(f.tgt) || far(f.tgt) > FOX_SEE)
    f.tgt = G.enemies
      .filter(e => alive(e) && far(e) <= FOX_SEE)
      .reduce((best, e) => (!best || far(e) < far(best) ? e : best), null);
  if (f.tgt !== f.last) {
    f.last = f.tgt;
    f.beams = 0;
  }
  const tgt = f.tgt,
    q = tgt ? tgt.g.position : null,
    D = tgt ? dist(tgt) : 0,
    inPaw = tgt && D <= FOX_BITE,
    rush = tgt && far(tgt) <= FOX_LEASH; // 주인 가까이 온 적에게만 달려들어 앞발로 친다
  if (tgt && G.t >= f.next) {
    if (inPaw) {
      // 근접: 앞발 연타. 0.25초마다 절반 피해씩 (0.5초에 구미호 피해 100% — 전과 같음)
      f.next = G.t + FOX.tick / 2;
      f.paw = 0.3;
      f.side = -(f.side || 1);
      asOwner(own, () => hurt(tgt, f.dmg * FOX_PAW, '#ff9ac8', false));
      G.gumihoN.bite++;
      G.gumihoN.paw++;
      const sx = Math.cos(m.rotation.y) * 0.45 * f.side,
        sz = -Math.sin(m.rotation.y) * 0.45 * f.side;
      emit(P, q.x + sx, q.y + 1, q.z + sz, 5, COL, 4, 0.22);
      emit(P, q.x + sx, q.y + 1, q.z + sz, 2, 0xffffff, 2.5, 0.18);
      Snd.play('hit', { pos: q, vol: 0.12, rate: 1.5 + 0.2 * f.side });
    } else if (D <= FOX_BEAM) {
      // 원거리: 입에서 기파. 0.5초마다 구미호 피해의 70%
      f.next = G.t + FOX.tick;
      f.shot = 0.22;
      f.beams++;
      const mx = m.position.x + Math.sin(m.rotation.y) * 1.1,
        mz = m.position.z + Math.cos(m.rotation.y) * 1.1,
        my = m.position.y + 0.95,
        ty = q.y + (tgt.E.fly ? 0.3 : 1);
      beamFx(mx, my, mz, q.x, ty, q.z);
      asOwner(own, () => hurt(tgt, f.dmg * FOX_SHOT, '#ffc2dd', false));
      G.gumihoN.bite++;
      G.gumihoN.beam++;
      emit(PB, q.x, ty, q.z, 8, COL, 4.5, 0.3);
      emit(P, mx, my, mz, 4, 0xffffff, 2, 0.2);
      Snd.play('zap', { pos: m.position, vol: 0.1, rate: 1.4 });
    }
  }
  // 움직임: 주인 곁을 맴돌며 쏘고, 적이 주인 가까이 오면 그 적에게 붙어 앞발로 친다
  const near1 = rush || inPaw,
    stopAt = near1 ? FOX_BITE * 0.6 : 0.1,
    goalX = near1 ? q.x : hp.x + Math.cos(a * 0.9) * 2.5,
    goalZ = near1 ? q.z : hp.z + Math.sin(a * 0.9) * 2.5,
    dx = goalX - m.position.x,
    dz = goalZ - m.position.z,
    L = Math.hypot(dx, dz),
    step = Math.min(Math.max(0, L - stopAt), FOX_SPEED * dt);
  if (L > 0.05 || q) {
    let d = (q ? Math.atan2(q.x - m.position.x, q.z - m.position.z) : Math.atan2(dx, dz)) - m.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    m.rotation.y += d * Math.min(1, dt * 12);
    if (L > 0.05) {
      m.position.x += (dx / L) * step;
      m.position.z += (dz / L) * step;
    }
  }
  // 떠 있는 높이: 앞발로 칠 때만 적 높이로 내려온다 (비행 적은 그 높이로 올라간다)
  const fly = hp.y + FOX_ALT + 0.18 * Math.sin(a * 3),
    low = (inPaw || f.paw > 0) && q,
    wantY = low ? q.y + (tgt.E.fly ? 0 : 0.25) : fly;
  m.position.y += (wantY - m.position.y) * Math.min(1, dt * (low ? 14 : 5));
  // 앞발로 칠 때는 몸을 세우고, 기파를 쏠 때는 반동으로 살짝 젖힌다
  m.userData.body.rotation.x = f.paw > 0 ? -0.5 : f.shot > 0 ? -0.22 * (f.shot / 0.22) : step > 0.01 ? 0.12 : 0;
  m.userData.body.rotation.z = f.paw > 0 ? 0.18 * (f.side || 1) : 0;
  m.userData.glow.position.y = hp.y + 0.06 - m.position.y; // 그림자 고리는 땅에 남는다
  const U = m.userData.body.userData.U;
  if (U) {
    const sp = step / Math.max(dt, 1e-3); // 실제로 움직인 빠르기에 발을 맞춘다
    U.uGait.value += dt * (f.paw > 0 ? 34 : Math.min(22, 5 + sp * 3.2));
    U.uAmp.value = f.paw > 0 ? 0.95 : Math.min(0.5, 0.12 + sp * 0.12);
    U.uTime.value = a;
  }
  if (f.paw > 0) f.paw -= dt;
  if (f.shot > 0) f.shot -= dt;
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
  const now = G.t * 1000;
  if (G.t < skT) {
    for (const f of foxes.slice()) foxGone(f); // 새 판
    G.gumihoArmed = 0;
  }
  beamTick(dt, G.t < skT);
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
