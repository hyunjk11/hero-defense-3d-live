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
