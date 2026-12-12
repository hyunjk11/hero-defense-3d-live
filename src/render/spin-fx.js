// 세라 회오리 베기 / 피의 회오리 연출 (2026-12-09)
// 예전: 주황 도넛 1개 → 칼날 궤적 3겹(앞끝 흰빛 → 꼬리 사라짐) + 실제 타격 반경을 보여 주는 바닥 원
// hero.g 의 자식 · 영웅이 이미 초당 9rad 회전하므로 궤적은 그 위에 더 돈다. 피해·판정은 hero.js 그대로
import * as THREE from 'three';
import { G } from '../core/state.js';
import { P, PB, emit, ringFx } from './vfx.js';

// 가산 혼합은 눈 맵(밝은 바닥)에서 안 보여서 → 일반 혼합 + 정점 알파 (어느 바닥에서도 보이게)
const mat = () =>
  new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
const WHITE = new THREE.Color(0xffffff);
function paint(g, fn) {
  // fn(x, z) → [r, g, b, a]
  const p = g.attributes.position,
    c = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) c.set(fn(p.getX(i), p.getZ(i)), i * 4);
  g.setAttribute('color', new THREE.BufferAttribute(c, 4));
  return new THREE.Mesh(g, mat());
}
// 칼날 궤적: 고리 조각. 각도가 클수록(= 회전 앞쪽) 진하고 흰빛, 꼬리는 투명
export function slash(r0, r1, len, col, k) {
  const g = new THREE.RingGeometry(r0, r1, 40, 3, 0, len);
  g.rotateX(-Math.PI / 2);
  const tmp = new THREE.Color();
  return paint(g, (x, z) => {
    const f = Math.max(0, Math.min(1, Math.atan2(-z, x) / len)),
      e = Math.min(1, (Math.hypot(x, z) - r0) / (r1 - r0));
    tmp.copy(col).lerp(WHITE, f ** 4 * 0.8 * e);
    return [tmp.r, tmp.g, tmp.b, Math.min(1, f ** 0.9 * (0.45 + 0.55 * e) * k * 1.5)]; // 바깥(칼끝)이 더 진하게
  });
}
// 바닥 원: 가운데 투명 → 가장자리 색 (타격 범위)
function floor(R, col) {
  const g = new THREE.RingGeometry(0.2, R, 48, 4);
  g.rotateX(-Math.PI / 2);
  return paint(g, (x, z) => [col.r, col.g, col.b, (Math.hypot(x, z) / R) ** 2.5 * 0.5]);
}
function rim(R, col) {
  const g = new THREE.RingGeometry(R - 0.2, R, 64);
  g.rotateX(-Math.PI / 2);
  return paint(g, () => [col.r, col.g, col.b, 1]);
}

// col: 궤적 색 · R: 타격 반경(바닥 원)
export function makeSpinFx(col, R) {
  const C = new THREE.Color(col),
    root = new THREE.Group(),
    spin = new THREE.Group();
  root.name = 'spinFx';
  root.add(spin);
  const lay = [
    [0.75, 0.1, 0.85],
    [1.2, -0.06, 1],
    [1.7, 0.14, 0.75],
  ]; // [높이, 기울기, 밝기] · 메시 5개뿐이라 성능 모드도 같게
  lay.forEach(([y, tilt, k], i) => {
    const s = slash(R * (0.42 + i * 0.06), R * (0.98 - i * 0.05), 2.4, C, k);
    s.position.y = y;
    s.rotation.z = tilt;
    s.rotation.y = i * 2.1;
    spin.add(s);
  });
  const fl = floor(R, C),
    rm = rim(R, C);
  if (fl) {
    fl.position.y = 0.06;
    root.add(fl);
  }
  rm.position.y = 0.08;
  root.add(rm);
  root.userData = { spin, rm, fl, t: 0 };
  root.visible = false;
  return root;
}
export function startSpinFx(fx) {
  if (!fx) return;
  fx.visible = true;
  fx.userData.t = 0;
  fx.scale.setScalar(0.35);
}
// left: 남은 시간(초). 처음 0.15초 펼쳐지고 마지막 0.3초 흐려진다
export function tickSpinFx(fx, dt, left) {
  if (!fx) return;
  const u = fx.userData;
  u.t += dt;
  const grow = Math.min(1, u.t / 0.15),
    fade = Math.max(0, Math.min(1, left / 0.3));
  fx.scale.setScalar(0.35 + 0.65 * (1 - (1 - grow) ** 3));
  u.spin.rotation.y += dt * 5; // 영웅 회전(9) 위에 조금만 더 — 너무 빠르면 궤적이 원판으로 뭉개짐
  const a = fade * grow;
  for (const s of u.spin.children) s.material.opacity = a;
  u.rm.material.opacity = a * (0.75 + Math.sin(u.t * 22) * 0.25);
  if (u.fl) u.fl.material.opacity = a;
}
// 회오리 시작 순간: 바닥 충격파 + 불꽃 + 살짝 흔들림 (세라 · 피의 회오리 공용)
export function spinBurst(p, R, col) {
  ringFx(p, R * 1.15, col, 0.45);
  ringFx(p, R * 0.6, 0xffffff, 0.25);
  emit(PB, p.x, 0.8, p.z, 14, col, 6, 0.45, -2, 2);
  emit(P, p.x, 1, p.z, 40, col, 9, 0.5, -6, 2);
  G.shake = Math.max(G.shake || 0, 0.18);
}
