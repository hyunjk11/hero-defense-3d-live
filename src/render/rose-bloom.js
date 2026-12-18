// 세라핌 심판의 집행자 E '천 개의 성흔' 연출 (2026-12-16): 바닥 장미 문양 + 거대한 장미 + 꽃잎 회오리 → 만개 폭발.
// 연출만 한다. 판정·피해·정리는 heroes/advance-e.js. 무작위 수를 쓰지 않는다 (게임 난수와 무관).
import * as THREE from 'three';

const TAU = Math.PI * 2;
const clamp = x => Math.max(0, Math.min(1, x));
const ease = k => 1 - (1 - clamp(k)) ** 3;
const frac = x => x - Math.floor(x);
// 겹마다: 꽃잎 수, 크기, 오므린 각, 다 핀 각, 중심에서의 거리, 색(안쪽일수록 진한 진홍) (안쪽 겹이 먼저 서 있고 바깥 겹이 크게 벌어진다)
const LAYERS = [
  { n: 4, size: 0.66, shut: 0.02, open: 0.16, out: 0.04, tint: 0x9c2348 },
  { n: 5, size: 0.8, shut: 0.06, open: 0.42, out: 0.1, tint: 0xc43a66 },
  { n: 7, size: 0.94, shut: 0.1, open: 0.76, out: 0.16, tint: 0xe8709a },
  { n: 9, size: 1.08, shut: 0.16, open: 1.12, out: 0.22, tint: 0xffffff },
];

function material(opacity, extra = {}) {
  return new THREE.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    ...extra,
  });
}
// 꽃잎 한 장: 밑동이 좁고 위가 둥글며 안쪽으로 오목하다. 밑동 진홍 → 가운데 분홍 → 끝 흰 분홍
function petalGeometry(cols, rows) {
  const pos = [],
    col = [],
    index = [],
    deep = new THREE.Color(0x8c0030),
    mid = new THREE.Color(0xf0206f),
    tip = new THREE.Color(0xfff0c4),
    c = new THREE.Color();
  for (let j = 0; j <= rows; j++) {
    const v = j / rows,
      half = 0.5 * Math.sin(Math.PI * (0.12 + 0.76 * v)) ** 0.8;
    for (let i = 0; i <= cols; i++) {
      const u = (i / cols) * 2 - 1;
      pos.push(u * half, v - 0.12 * u * u * v, -0.3 * (1 - u * u) * Math.sin(Math.PI * v) + 0.24 * v ** 3);
      c.copy(deep).lerp(mid, clamp(v * 1.7));
      c.lerp(tip, clamp((v - 0.62) / 0.38) * 0.85);
      col.push(c.r, c.g, c.b);
      if (i < cols && j < rows) {
        const a = j * (cols + 1) + i,
          b = a + cols + 1;
        index.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index);
  return g;
}
// 폭이 있는 띠. at(k) → [x, y, z, 폭 방향 x, y, z, 알파]
function ribbon(steps, width, color, at) {
  const pos = [],
    col = [],
    index = [];
  for (let i = 0; i <= steps; i++) {
    const [x, y, z, wx, wy, wz, a] = at(i / steps);
    pos.push(x - wx * width, y - wy * width, z - wz * width, x + wx * width, y + wy * width, z + wz * width);
    for (let n = 0; n < 2; n++) col.push(color.r, color.g, color.b, a);
    if (i < steps) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(index);
  return g;
}
// 다섯 잎 장미 곡선 (바닥 문양)
const roseCurve = (phase, depth) => k => {
  const a = k * TAU,
    r = 1 - depth + depth * Math.abs(Math.cos(2.5 * a + phase));
  return [Math.sin(a) * r, 0, Math.cos(a) * r, Math.sin(a), 0, Math.cos(a), 1];
};

// root 아래에 붙는다. radius = 실제 피해 반경, time = 꽃이 피기 시작한 뒤 흐른 시간, end = 만개 폭발 시각
export function createRoseBloom(root, p, radius, end, mobile = false) {
  const g = new THREE.Group();
  g.name = 'rose-bloom';
  g.position.set(p.x, p.y, p.z);
  root.add(g);

  const floor = new THREE.Group();
  floor.position.y = 0.16;
  const hot = new THREE.Color(0xffd36a),
    white = new THREE.Color(0xffffff);
  const marks = [
    new THREE.Mesh(ribbon(100, 0.035, hot, roseCurve(0, 0.34)), material(0.95)),
    new THREE.Mesh(ribbon(100, 0.016, white, roseCurve(Math.PI / 2, 0.34)), material(0.95)),
    new THREE.Mesh(ribbon(64, 0.022, hot, roseCurve(0, 0)), material(0.95)),
  ];
  floor.add(...marks);
  g.add(floor);

  const petal = petalGeometry(6, 7),
    roseSize = radius * 0.68;
  const roseMat = material(1, { depthWrite: true }); // 꽃잎끼리 앞뒤가 맞게 깊이를 쓴다
  const layers = LAYERS.map(spec => {
    const m = new THREE.InstancedMesh(petal, roseMat, spec.n);
    const tint = new THREE.Color(spec.tint);
    for (let i = 0; i < spec.n; i++) m.setColorAt(i, tint);
    m.frustumCulled = false;
    m.renderOrder = 13;
    g.add(m);
    return { m, spec };
  });

  const swirlMat = material(0.8);
  const swirl = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const color = i === 1 ? white : hot;
    const geo = ribbon(48, i === 1 ? 0.07 : 0.16, color, k => {
      const a = (i / 3) * TAU + k * TAU * 1.15,
        r = radius * (0.95 - 0.5 * k);
      return [Math.sin(a) * r, 0.3 + k * radius * 1.15, Math.cos(a) * r, 0, 1, 0, Math.sin(Math.PI * k) ** 0.7];
    });
    const m = new THREE.Mesh(geo, swirlMat);
    m.renderOrder = 14;
    swirl.add(m);
  }
  g.add(swirl);

  const count = mobile ? 70 : 150,
    stormMat = material(1);
  const storm = new THREE.InstancedMesh(petalGeometry(2, 2), stormMat, count);
  storm.frustumCulled = false;
  storm.renderOrder = 15;
  g.add(storm);

  const o = new THREE.Object3D(),
    tilt = new THREE.Object3D();
  o.add(tilt);
  o.rotation.order = 'YXZ';
  const matrix = new THREE.Matrix4();

  return {
    group: g,
    update(time) {
      const grow = ease(time / 0.45),
        after = Math.max(0, time - end),
        burst = ease(after / 0.5),
        fade = 1 - clamp((after - 0.12) / 0.48);
      // 바닥 문양: 서로 반대로 돌고 폭발 때 밖으로 번진다
      floor.scale.setScalar(Math.max(0.001, radius * grow * (1 + 0.12 * burst)));
      marks[0].rotation.y = time * 0.9;
      marks[1].rotation.y = -time * 1.3;
      for (const m of marks) m.material.opacity = 0.95 * fade;
      // 거대한 장미: 봉오리에서 서서히 피다가 폭발 순간 활짝
      const open = 0.45 * ease(time / Math.max(0.1, end)) + 0.55 * burst,
        pulse = 1 + 0.05 * Math.sin(time * 22) * (after ? 0 : 1);
      roseMat.opacity = fade;
      for (const { m, spec } of layers) {
        for (let i = 0; i < spec.n; i++) {
          const a = (i / spec.n) * TAU + spec.size * 5 + time * 0.8;
          o.position.set(Math.sin(a) * spec.out * roseSize, 0.15, Math.cos(a) * spec.out * roseSize);
          o.rotation.set(0, a, 0);
          o.scale.setScalar(Math.max(0.001, spec.size * roseSize * grow * pulse * (1 + 0.45 * burst)));
          tilt.rotation.set(spec.shut + (spec.open - spec.shut) * open * 1.25, 0, 0);
          o.updateMatrixWorld(true);
          m.setMatrixAt(i, matrix.copy(tilt.matrixWorld));
        }
        m.instanceMatrix.needsUpdate = true;
      }
      // 회오리 띠
      swirl.rotation.y = -time * 7;
      swirl.scale.set(grow * (1 + 0.5 * burst), Math.max(0.001, grow * (1 - 0.5 * burst)), grow * (1 + 0.5 * burst));
      swirlMat.opacity = 0.8 * grow * (1 - clamp(after / 0.3));
      // 꽃잎: 돌며 솟구치다가 폭발 때 사방으로 날아간다
      stormMat.opacity = fade;
      for (let i = 0; i < count; i++) {
        const lane = frac(i * 0.569841),
          lift = frac(i * 0.438579 + Math.min(time, end) * (0.5 + lane * 0.4)),
          a = frac(i * 0.754878 + 0.2) * TAU - Math.min(time, end) * (5.5 - 2.4 * lane) - after * 1.2,
          r = radius * (0.25 + 0.75 * lane) * (1 - 0.35 * lift) + burst * radius * (0.45 + 0.55 * lane),
          y = 0.2 + lift * radius * 1.25 + burst * (0.8 - 1.6 * lift);
        o.position.set(Math.sin(a) * r, Math.max(0.15, y), Math.cos(a) * r);
        o.rotation.set(time * (3 + lane * 4) + i, a, i);
        o.scale.setScalar(Math.max(0.001, (0.26 + 0.26 * frac(i * 0.3247)) * grow));
        tilt.rotation.set(0, 0, 0);
        o.updateMatrixWorld(true);
        storm.setMatrixAt(i, matrix.copy(tilt.matrixWorld));
      }
      storm.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      for (const { m } of layers) m.dispose();
      storm.dispose();
    },
  };
}
