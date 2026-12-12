// 잘 보이는 스킬 연출 도우미 (2026-12-09)
// 가산 혼합 + 옅은 색은 밝은 바닥(풀·눈)에서 거의 안 보여서 → 일반 혼합 + 진한 색 + 흰 심지.
// 연출만: 판정·피해는 각 스킬 코드 그대로. 매 프레임 tickSkillFx (legend.js updLegend) 로 움직이고 끝나면 스스로 정리.
import * as THREE from 'three';
import { scene } from './scene.js';
import { disposeOwned } from './toon.js';
import { G } from '../core/state.js';

const L = [];
export function tickSkillFx(dt) {
  for (let i = L.length - 1; i >= 0; i--) if (!L[i](dt)) L.splice(i, 1);
}
export const skillFxCount = () => L.length;
const mat = (col, o = 1, vc = false) =>
  new THREE.MeshBasicMaterial({
    color: vc ? 0xffffff : col,
    vertexColors: vc,
    transparent: true,
    opacity: o,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
const ease = k => 1 - (1 - k) ** 3;
function run(obj, dur, fn) {
  scene.add(obj);
  obj.renderOrder = 12;
  const map = G.tiles;
  let t = 0;
  fn(0);
  L.push(dt => {
    t += dt;
    const k = Math.min(1, t / dur);
    if (G.tiles !== map) {
      obj.removeFromParent();
      disposeOwned(obj);
      return false;
    }
    fn(k);
    if (k < 1) return true;
    obj.removeFromParent();
    disposeOwned(obj);
    return false;
  });
  return obj;
}
// 정점 색+알파 칠하기 fn(x, y, z) → [r, g, b, a]
function paint(g, fn) {
  const p = g.attributes.position,
    c = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) c.set(fn(p.getX(i), p.getY(i), p.getZ(i)), i * 4);
  g.setAttribute('color', new THREE.BufferAttribute(c, 4));
  return g;
}
const setOp = (o, a) =>
  o.traverse(m => {
    if (m.material) m.material.opacity = a * (m.userData.base ?? 1);
  });
const base = (m, b) => {
  m.userData.base = b;
  return m;
};

// 직선 광선: a → b. 바닥과 평행한 띠 + 세로 띠(옆에서도 보이게) + 흰 심지
export function streak(a, b, col, { w = 0.5, dur = 0.4, y = null } = {}) {
  const A = new THREE.Vector3(a.x, y ?? a.y ?? 1.2, a.z),
    B = new THREE.Vector3(b.x, A.y, b.z),
    len = Math.max(0.1, A.distanceTo(B));
  const g = new THREE.Group();
  g.position.copy(A);
  g.lookAt(B);
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5),
    side = new THREE.PlaneGeometry(1, 1)
      .rotateX(-Math.PI / 2)
      .rotateZ(Math.PI / 2)
      .translate(0, 0, 0.5);
  const o1 = base(new THREE.Mesh(flat, mat(col, 1)), 0.8),
    o2 = base(new THREE.Mesh(side, mat(col, 1)), 0.55),
    core = base(new THREE.Mesh(flat.clone(), mat(0xffffff, 1)), 1);
  o1.scale.set(w, 1, len);
  o2.scale.set(1, w, len);
  core.scale.set(w * 0.3, 1, len);
  core.position.y = 0.02;
  g.add(o1, o2, core);
  return run(g, dur, k => {
    const s = 1 + k * 0.8;
    o1.scale.x = w * s;
    o2.scale.y = w * s;
    core.scale.x = w * 0.3 * (1 - k);
    setOp(g, (1 - k) ** 1.4);
  });
}
// 바닥 충격파: 가운데 옅고 가장자리 진한 원 + 테두리. R 까지 퍼지며 사라짐
export function groundMark(p, R, col, dur = 0.45, y = 0.14) {
  const C = new THREE.Color(col),
    g = new THREE.Group();
  g.position.set(p.x, (p.y || 0) + y, p.z);
  const disc = new THREE.Mesh(
    paint(new THREE.RingGeometry(0.05, 1, 40, 3).rotateX(-Math.PI / 2), (x, _, z) => [
      C.r,
      C.g,
      C.b,
      Math.hypot(x, z) ** 2 * 0.6,
    ]),
    mat(0xffffff, 1, true),
  );
  const rim = base(new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 56).rotateX(-Math.PI / 2), mat(col, 1)), 0.95);
  const hot = base(new THREE.Mesh(new THREE.RingGeometry(0.955, 1, 56).rotateX(-Math.PI / 2), mat(0xffffff, 1)), 0.9);
  hot.position.y = 0.01;
  g.add(disc, rim, hot);
  return run(g, dur, k => {
    g.scale.setScalar(R * (0.35 + 0.65 * ease(k)));
    setOp(g, 1 - k * k);
  });
}
// 초승달 베기: 중심 p, 방향 ang(라디안, hero.face 와 같은 기준), 반경 R, 호 arc. 짧게 휩쓸고 사라짐
export function fanSlash(p, ang, R, arc, col, { dur = 0.3, y = 1, sweep = 0.7, dir = 1, inner = 0.3 } = {}) {
  // 가운데가 가장 진하고 양 끝이 옅어지는 초승달 (회오리용 slash 는 꼬리가 투명해서 한쪽으로 치우쳐 보임)
  const C = new THREE.Color(col),
    W = new THREE.Color(0xffffff),
    r0 = R * inner,
    tmp = new THREE.Color();
  const m = new THREE.Mesh(
    paint(new THREE.RingGeometry(r0, R, 40, 3, 0, arc).rotateX(-Math.PI / 2), (x, _, z) => {
      const f = Math.max(0, Math.min(1, Math.atan2(-z, x) / arc)),
        e = Math.min(1, (Math.hypot(x, z) - r0) / (R - r0)),
        mid = Math.sin(Math.PI * f) ** 0.6;
      tmp.copy(C).lerp(W, e ** 6 * 0.85 * mid);
      return [tmp.r, tmp.g, tmp.b, Math.min(1, mid * (0.35 + 0.65 * e) * 1.25)];
    }),
    mat(0xffffff, 1, true),
  );
  const g = new THREE.Group();
  g.position.set(p.x, (p.y || 0) + y, p.z);
  g.add(m);
  const mid = ang - Math.PI / 2 - arc / 2; // spin-fx 각도 기준 → hero.face 기준
  return run(g, dur, k => {
    m.rotation.y = mid + (ease(k) - 0.5) * sweep * dir;
    g.scale.setScalar(0.75 + 0.25 * ease(Math.min(1, k * 2)));
    m.material.opacity = k < 0.5 ? 1 : 1 - ((k - 0.5) / 0.5) ** 2;
  });
}
// 빛기둥: 바닥에서 위로 옅어지는 원통
export function pillar(p, R, h, col, dur = 0.5) {
  const C = new THREE.Color(col),
    g = new THREE.Group();
  g.position.set(p.x, (p.y || 0) + 0.05, p.z);
  const m = new THREE.Mesh(
    paint(new THREE.CylinderGeometry(R, R * 0.85, h, 28, 4, true).translate(0, h / 2, 0), (x, y) => [
      C.r + (1 - C.r) * 0.35,
      C.g + (1 - C.g) * 0.35,
      C.b + (1 - C.b) * 0.35,
      Math.max(0, 1 - y / h) ** 1.5 * 0.7,
    ]),
    mat(0xffffff, 1, true),
  );
  g.add(m);
  return run(g, dur, k => {
    g.scale.set(1 + k * 0.25, 0.4 + 0.6 * ease(Math.min(1, k * 2.5)), 1 + k * 0.25);
    m.material.opacity = 1 - k * k;
  });
}
// 계속 붙어 있는 바닥 원 (성역 등): update(opacity) 를 부르는 쪽이 직접 관리
export function stickyZone(R, col) {
  const C = new THREE.Color(col),
    g = new THREE.Group();
  const disc = new THREE.Mesh(
    paint(new THREE.RingGeometry(0.05, R, 48, 4).rotateX(-Math.PI / 2), (x, _, z) => [
      C.r,
      C.g,
      C.b,
      (Math.hypot(x, z) / R) ** 2 * 0.45 + 0.08,
    ]),
    mat(0xffffff, 1, true),
  );
  const rim = new THREE.Mesh(new THREE.RingGeometry(R - 0.22, R, 64).rotateX(-Math.PI / 2), mat(col, 0.95));
  const hot = new THREE.Mesh(new THREE.RingGeometry(R - 0.08, R, 64).rotateX(-Math.PI / 2), mat(0xffffff, 0.9));
  hot.position.y = 0.01;
  const wall = new THREE.Mesh(
    paint(new THREE.CylinderGeometry(R, R, 2.2, 40, 3, true).translate(0, 1.1, 0), (x, y) => [
      C.r + (1 - C.r) * 0.3,
      C.g + (1 - C.g) * 0.3,
      C.b + (1 - C.b) * 0.3,
      Math.max(0, 1 - y / 2.2) ** 1.5 * 0.65,
    ]),
    mat(0xffffff, 1, true),
  );
  const halo = new THREE.Mesh(new THREE.RingGeometry(R - 0.3, R, 64).rotateX(-Math.PI / 2), mat(col, 0.85));
  halo.position.y = 1.15; // 둘레 블록에 바닥이 가려져도 보이는 떠 있는 고리
  g.add(disc, rim, hot, wall, halo);
  g.position.y = 0.1;
  g.renderOrder = 11;
  g.userData = { disc, rim, hot, wall, halo };
  return g;
}
