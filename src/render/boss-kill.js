// 보스 처치 연출 (순수 연출 · 보상·판정·쓰러지는 시간은 그대로). 실제 시간으로 진행해 느린 화면과 겹쳐도 리듬이 일정하다.
// 보통 보스: 섬광 → 빛기둥과 충격파. 장 보스: 몸이 갈라지며 빛이 새어 나옴 → 폭발과 함께 빛으로 흩어짐 → 이름 자막.
import * as THREE from 'three';
import { G } from '../core/state.js';
import { STAGE } from '../core/grid.js';
import { scene } from './scene.js';
import { emit, P, PB, debris } from './vfx.js';
import { bossShot } from './boss-cam.js';
import { Snd } from '../audio/audio.js';
import { mobileApp } from '../ui/mobile-mode.js';

// 장별 빛깔 [바깥, 속]
const TINT = {
  1: [0x7dff6a, 0xeaffb0],
  2: [0x6ad4ff, 0xe8fbff],
  3: [0xff6a1e, 0xffe08a],
  4: [0x9a6aff, 0xe6d8ff],
  5: [0xa6e84a, 0xf2ffc0],
  6: [0xffc24a, 0xfff2c0],
  7: [0x7aa8ff, 0xf0f6ff],
  8: [0xff9a4a, 0xfff0d0],
  9: [0xc05aff, 0xffd0ff],
  10: [0xff4a2a, 0xffe29a],
};
const BURST = 1.3; // 장 보스: 빛이 새다가 터지는 순간
const ringGeo = new THREE.RingGeometry(0.86, 1, 56).rotateX(-Math.PI / 2);
const discGeo = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
const ballGeo = new THREE.IcosahedronGeometry(1, 3);
const pillarGeo = new THREE.CylinderGeometry(1, 1, 1, 28, 1, true).translate(0, 0.5, 0);
const rayGeo = new THREE.ConeGeometry(0.5, 1, 10, 1, true).rotateX(Math.PI).translate(0, 0.5, 0); // 뾰족한 끝이 몸 안쪽
for (const g of [ringGeo, discGeo, ballGeo, pillarGeo, rayGeo]) g.userData.shared = true;
const mat = color =>
  new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
const out = k => 1 - (1 - k) ** 3;
const clamp = k => Math.max(0, Math.min(1, k));
const live = [];
let title = null;

function dom() {
  if (title?.isConnected) return title;
  title = document.createElement('div');
  title.id = 'bossFell';
  title.setAttribute('aria-hidden', 'true');
  title.innerHTML = '<i></i><b></b><span>토벌 완료</span>';
  document.body.appendChild(title);
  return title;
}
function flash(color, strong) {
  const d = dom();
  d.style.setProperty('--bf', '#' + color.toString(16).padStart(6, '0'));
  d.classList.remove('flash', 'strong');
  void d.offsetWidth;
  d.classList.add('flash');
  d.classList.toggle('strong', strong);
}
// parts: [메시, 시작, 길이, (k, 메시) => 투명도]
function add(fx, geo, color, at, dur, draw) {
  const m = new THREE.Mesh(geo, mat(color));
  m.visible = false;
  m.frustumCulled = false;
  fx.root.add(m);
  fx.parts.push({ m, at, dur, draw });
  return m;
}
function ring(fx, color, at, dur, r) {
  add(fx, ringGeo, color, at, dur, (k, m) => {
    m.position.y = 0.16;
    m.scale.setScalar(0.4 + out(k) * r);
    return (1 - k) * 0.95;
  });
}
function pillar(fx, color, at, dur, r, h) {
  add(fx, pillarGeo, color, at, dur, (k, m) => {
    const w = r * (1 - k * 0.85);
    m.scale.set(w, h * out(clamp(k * 3)), w);
    return (1 - k) ** 1.4 * 0.4;
  });
}
function ball(fx, color, at, dur, y, r) {
  add(fx, ballGeo, color, at, dur, (k, m) => {
    m.position.y = y;
    m.scale.setScalar(0.3 + out(k) * r);
    return (1 - k) ** 1.8 * 0.42;
  });
}
function burst(fx) {
  const { p, h, c0, c1, big } = fx;
  const n = mobileApp ? 0.6 : 1;
  emit(PB, p.x, h * 0.5, p.z, Math.round((big ? 110 : 40) * n), c0, big ? 17 : 11, big ? 1.5 : 1, -2, 3);
  emit(P, p.x, h * 0.5, p.z, Math.round((big ? 260 : 90) * n), c1, big ? 15 : 10, big ? 1.6 : 1.1, -5, 3);
  if (big) debris(p.x, 0.6, p.z, Math.round(44 * n), [c0, 0x5a5066, 0x3a3444], 11);
  G.shake = Math.max(G.shake || 0, big ? 1 : 0.5);
}

function bossFinish(e, aim) {
  if (!e?.g || G.dungeon || G.practice || G.practiceSandbox) return;
  const S = STAGE,
    fell = !!(S?.boss && G.wave === S.waves && !G.enemies.some(o => o !== e && !o.dead && o.E.boss));
  bossShot(e, fell ? 'fall' : 'kill');
  const [c0, c1] = TINT[S?.ch] || [0xffb04a, 0xfff0c0],
    h = e.E.h,
    root = new THREE.Group(),
    p = e.g.position.clone(),
    fx = { e, p, h, c0, c1, big: fell, root, parts: [], t: 0, done: false, at: fell ? BURST : 0.12, aim };
  root.position.copy(p);
  scene.add(root);
  if (fell) {
    const n = mobileApp ? 7 : 11;
    // 몸 곳곳에서 빛줄기가 하나씩 새어 나옴
    for (let i = 0; i < n; i++) {
      const at = 0.2 + (i / n) * 0.85,
        yaw = i * 2.4,
        tilt = 0.35 + ((i * 0.37) % 1) * 1.15,
        len = 5 + ((i * 0.61) % 1) * 5,
        y = h * (0.3 + ((i * 0.43) % 1) * 0.4);
      const ray = add(fx, rayGeo, i % 3 ? c0 : c1, at, BURST + 0.22 - at, (k, m) => {
        const w = 0.5 + k * 1.1;
        m.scale.set(w, len * out(clamp(k * 2.5)), w);
        return k < 0.82 ? 0.34 + Math.sin(fx.t * 40 + i) * 0.08 : (1 - k) * 2;
      });
      ray.position.y = y;
      ray.rotation.set(tilt, yaw, 0, 'YXZ');
    }
    add(fx, discGeo, c0, 0.1, BURST, (k, m) => {
      m.position.y = 0.1;
      m.scale.setScalar(1 + out(k) * 3.6);
      return k * 0.5;
    });
    ball(fx, c1, BURST, 0.4, h * 0.5, 4);
    ball(fx, c0, BURST + 0.04, 0.6, h * 0.5, 6.5);
    pillar(fx, c1, BURST, 1.1, 1.3, 34);
    pillar(fx, c0, BURST, 1.4, 2.6, 34);
    ring(fx, c1, BURST, 0.8, 11);
    ring(fx, c0, BURST + 0.1, 1.05, 17);
    ring(fx, c0, BURST + 0.24, 1.2, 23);
    flash(c1, false);
  } else {
    ball(fx, c1, 0.1, 0.4, h * 0.5, 3.6);
    pillar(fx, c0, 0.1, 0.75, 1.5, 20);
    ring(fx, c1, 0.1, 0.55, 6.5);
    ring(fx, c0, 0.2, 0.75, 10);
    flash(c1, false);
  }
  live.push(fx);
}
G.bossFinish = bossFinish;

function finish(fx) {
  fx.done = true;
  burst(fx);
  if (!fx.big) return;
  if (fx.e.g) fx.e.g.visible = false; // 빛으로 흩어짐 (목록에서는 원래 시간에 빠짐)
  flash(fx.c1, true);
  Snd.play('boom', { pos: fx.aim, force: true, rate: 0.7 });
  Snd.play('breakRock', { pos: fx.aim, force: true, rate: 0.7 });
  const d = dom();
  d.querySelector('b').textContent = fx.e.E.n;
  d.classList.remove('name');
  void d.offsetWidth;
  d.classList.add('name');
  document.getElementById('banner')?.classList.remove('show');
}
function drop(fx) {
  fx.root.removeFromParent();
  for (const o of fx.parts) o.m.material.dispose();
}
// main.js loop: 실제 시간
export function updBossKill(raw) {
  if (!live.length) return;
  const dt = Math.min(raw, 0.1);
  for (let i = live.length - 1; i >= 0; i--) {
    const fx = live[i];
    fx.t += dt;
    if (fx.big && !fx.done && fx.e.g?.parent) {
      const j = 0.05 + (fx.t / fx.at) * 0.16; // 터지기 직전까지 떨림이 커짐
      fx.e.g.position.x = fx.p.x + (Math.random() - 0.5) * j;
      fx.e.g.position.z = fx.p.z + (Math.random() - 0.5) * j;
    }
    if (!fx.done && fx.t >= fx.at) finish(fx);
    let left = false;
    for (const o of fx.parts) {
      const k = (fx.t - o.at) / o.dur;
      if (k < 1) left = true;
      o.m.visible = k >= 0 && k < 1;
      if (o.m.visible) o.m.material.opacity = Math.max(0, o.draw(k, o.m));
    }
    if (!left && fx.done) {
      drop(fx);
      live.splice(i, 1);
    }
  }
}
