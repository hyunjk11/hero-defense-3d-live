// 세라핌 사신 수녀: 낫으로 베는 연출 (총알 궤적·총구 섬광 대신). 판정은 heroes/advfx.js 가 그대로 하고 여기는 그림만 그린다.
// 두 함수 모두 매 프레임 부를 갱신 함수(dt => 계속 여부)를 돌려준다 → 부른 쪽의 연출 목록에 넣는다.
import * as THREE from 'three';
import { scene } from './scene.js';

// 초승달 띠: 반지름 R 의 호(가운데가 +Z), 안쪽은 투명 · 바깥 가장자리가 밝다
function arcMesh(R, w, arc, col) {
  const N = 28,
    pos = [],
    colr = [],
    idx = [],
    c = new THREE.Color(col),
    white = new THREE.Color(0xffffff);
  for (let i = 0; i <= N; i++) {
    const f = i / N,
      a = (f - 0.5) * arc,
      s = Math.sin(Math.PI * f) ** 0.6,
      wi = w * s;
    for (const [r, cc, al] of [
      [R - wi, c, 0],
      [R - wi * 0.2, white, s],
      [R, c, s * 0.9],
      [R + wi * 0.25, c, 0],
    ]) {
      pos.push(Math.sin(a) * r, 0, Math.cos(a) * r - R);
      colr.push(cc.r, cc.g, cc.b, al);
    }
  }
  for (let i = 0; i < N; i++)
    for (let j = 0; j < 3; j++) {
      const a = i * 4 + j,
        b = a + 4;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 4));
  g.setIndex(idx);
  return new THREE.Mesh(
    g,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
    }),
  );
}
const drop = m => {
  scene.remove(m);
  m.traverse(o => {
    if (o.isMesh) {
      o.geometry.dispose();
      o.material.dispose();
    }
  });
};

// 날아가는 참격: from → to 로 초승달이 날아가며 커지고 사라진다
export function slashWave(from, to, col, { r = 1.5, w = 0.55, dur = 0.22, tilt = 0.35, op = 1 } = {}) {
  const g = new THREE.Group(),
    a = arcMesh(r, w, 2.3, col),
    b = arcMesh(r * 0.8, w * 0.5, 2.0, 0xffffff);
  g.add(a, b);
  const d = to.clone().sub(from);
  g.position.copy(from);
  g.rotation.set(0, Math.atan2(d.x, d.z), tilt, 'YXZ');
  scene.add(g);
  let t = 0;
  return dt => {
    t += dt;
    const k = Math.min(1, t / dur);
    g.position.copy(from).addScaledVector(d, 1 - (1 - k) ** 2);
    g.scale.setScalar(0.7 + k * 0.6);
    a.material.opacity = b.material.opacity = op * (k < 0.7 ? 1 : (1 - k) / 0.3);
    if (k < 1) return true;
    drop(g);
    return false;
  };
}

// 제자리 베기: 영웅 앞에서 낫이 지나간 자리를 따라 호가 한 번 훑고 사라진다
export function slashSweep(
  pos,
  face,
  col,
  { r = 2.6, w = 0.7, dur = 0.26, y = 1.2, tilt = -0.35, dir = 1, arc = 2.6 } = {},
) {
  const g = new THREE.Group(),
    m = arcMesh(r, w, arc, col);
  m.position.z = r;
  g.add(m);
  g.position.set(pos.x, y, pos.z);
  g.rotation.set(tilt, face, 0, 'YXZ');
  scene.add(g);
  let t = 0;
  return dt => {
    t += dt;
    const k = Math.min(1, t / dur);
    g.rotation.y = face + dir * (k - 0.5) * 1.2;
    g.scale.setScalar(0.85 + k * 0.3);
    m.material.opacity = Math.sin(Math.PI * Math.min(1, k * 1.25)) ** 0.5;
    if (k < 1) return true;
    drop(g);
    return false;
  };
}
