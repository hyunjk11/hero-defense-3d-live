// 세라핌 심판의 집행자 E '천 개의 성흔' 연출 (2026-12-18 장미에서 교체): 바닥 성흔 문양 + 솟아오르는 거대한 빛의 십자가
// + 둘레를 도는 작은 십자가들 + 깃털 폭풍 → 성광 폭발. 파일·함수 이름은 예전 그대로 둔다(불러 쓰는 곳과 테스트가 이 이름을 쓴다).
// 연출만 한다. 판정·피해·정리는 heroes/advance-e.js. 무작위 수를 쓰지 않는다 (게임 난수와 무관).
import * as THREE from 'three';

const TAU = Math.PI * 2;
const clamp = x => Math.max(0, Math.min(1, x));
const ease = k => 1 - (1 - clamp(k)) ** 3;
const frac = x => x - Math.floor(x);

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
// 깃털 한 장: 가운데가 넓고 양 끝이 뾰족하다. 밑동 금빛 → 끝 흰색
function featherGeometry(cols, rows) {
  const pos = [],
    col = [],
    index = [],
    base = new THREE.Color(0xffd36a),
    tip = new THREE.Color(0xffffff),
    c = new THREE.Color();
  for (let j = 0; j <= rows; j++) {
    const v = j / rows,
      half = 0.2 * Math.sin(Math.PI * (0.06 + 0.9 * v)) ** 0.7;
    for (let i = 0; i <= cols; i++) {
      const u = (i / cols) * 2 - 1;
      pos.push(u * half, v, -0.12 * (1 - u * u) * Math.sin(Math.PI * v));
      c.copy(base).lerp(tip, clamp(v * 1.6));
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
// 십자가 한 개(세로 기둥 + 가로대), 발밑이 원점. 높이 1. 아래 금빛 → 위 흰색
function crossGeometry(thick) {
  const pos = [],
    col = [],
    index = [],
    low = new THREE.Color(0xe89a1c),
    high = new THREE.Color(0xffe9a8),
    c = new THREE.Color();
  const box = (x0, x1, y0, y1) => {
    for (const z of [-thick, thick]) {
      const n = pos.length / 3;
      for (const [x, y] of [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
      ]) {
        pos.push(x, y, z);
        c.copy(low).lerp(high, clamp(y * 1.2));
        col.push(c.r, c.g, c.b);
      }
      index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
  };
  box(-0.07, 0.07, 0, 1);
  box(-0.3, 0.3, 0.62, 0.76);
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
// 바닥 원
const circle = r => k => {
  const a = k * TAU;
  return [Math.sin(a) * r, 0, Math.cos(a) * r, Math.sin(a), 0, Math.cos(a), 1];
};
// 바닥 십자의 한 획: 중심을 지나는 곧은 띠 (끝으로 갈수록 흐려진다)
const stroke = (angle, len) => k => {
  const d = (k * 2 - 1) * len;
  return [
    Math.sin(angle) * d,
    0,
    Math.cos(angle) * d,
    Math.cos(angle),
    0,
    -Math.sin(angle),
    1 - Math.abs(k * 2 - 1) ** 3,
  ];
};

// root 아래에 붙는다. radius = 실제 피해 반경, time = 연출이 시작된 뒤 흐른 시간, end = 성광 폭발 시각
export function createRoseBloom(root, p, radius, end, mobile = false) {
  const g = new THREE.Group();
  g.name = 'stigmata-bloom';
  g.position.set(p.x, p.y, p.z);
  root.add(g);

  const floor = new THREE.Group();
  floor.position.y = 0.16;
  const hot = new THREE.Color(0xffd36a),
    white = new THREE.Color(0xffffff);
  const marks = [
    new THREE.Mesh(ribbon(96, 0.03, hot, circle(1)), material(0.95)),
    new THREE.Mesh(ribbon(96, 0.014, white, circle(0.86)), material(0.95)),
    new THREE.Mesh(ribbon(64, 0.02, hot, circle(0.42)), material(0.95)),
  ];
  const sign = new THREE.Group();
  sign.add(
    new THREE.Mesh(ribbon(24, 0.05, white, stroke(0, 0.84)), material(0.95)),
    new THREE.Mesh(ribbon(24, 0.05, white, stroke(Math.PI / 2, 0.5)), material(0.95)),
    new THREE.Mesh(ribbon(24, 0.02, hot, stroke(Math.PI / 4, 0.84)), material(0.95)),
    new THREE.Mesh(ribbon(24, 0.02, hot, stroke(-Math.PI / 4, 0.84)), material(0.95)),
  );
  sign.children[1].position.z = -0.22;
  floor.add(...marks, sign);
  g.add(floor);

  // 가운데 거대한 십자가: 서로 직각인 두 장이라 어느 쪽에서 봐도 십자로 보인다
  const crossGeo = crossGeometry(0.02),
    crossMat = material(1),
    haloMat = material(0.18);
  const big = new THREE.Group();
  for (let i = 0; i < 2; i++) {
    const m = new THREE.Mesh(crossGeo, crossMat);
    m.rotation.y = (i * Math.PI) / 2;
    m.renderOrder = 13;
    const h = new THREE.Mesh(crossGeo, haloMat);
    h.rotation.y = (i * Math.PI) / 2;
    h.scale.set(1.35, 1.02, 1.35);
    h.renderOrder = 12;
    big.add(m, h);
  }
  g.add(big);

  // 둘레를 도는 작은 십자가들 (성흔): 하늘에서 내려와 바닥에 꽂힌다
  const ringN = mobile ? 8 : 12;
  const small = new THREE.InstancedMesh(crossGeo, crossMat, ringN * 2);
  small.frustumCulled = false;
  small.renderOrder = 13;
  g.add(small);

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
  const storm = new THREE.InstancedMesh(featherGeometry(2, 4), stormMat, count);
  storm.frustumCulled = false;
  storm.renderOrder = 15;
  g.add(storm);

  const o = new THREE.Object3D();
  o.rotation.order = 'YXZ';

  return {
    group: g,
    update(time) {
      const grow = ease(time / 0.45),
        after = Math.max(0, time - end),
        burst = ease(after / 0.5),
        fade = 1 - clamp((after - 0.12) / 0.48);
      // 바닥 문양: 고리는 서로 반대로 돌고 폭발 때 밖으로 번진다
      floor.scale.setScalar(Math.max(0.001, radius * grow * (1 + 0.12 * burst)));
      marks[0].rotation.y = time * 0.9;
      marks[1].rotation.y = -time * 1.3;
      sign.rotation.y = time * 0.35;
      for (const m of [...marks, ...sign.children]) m.material.opacity = 0.95 * fade;
      // 거대한 십자가: 땅에서 솟아오르다가 폭발 순간 하늘로 치솟으며 굵어진다
      const rise = 0.35 + 0.65 * ease(time / Math.max(0.1, end)),
        pulse = 1 + 0.05 * Math.sin(time * 22) * (after ? 0 : 1),
        h = radius * 1.15 * grow * rise * (1 + 0.45 * burst);
      big.scale.set(h * pulse * (1 + 0.25 * burst), Math.max(0.001, h), h * pulse * (1 + 0.25 * burst));
      big.rotation.y = time * 0.8;
      crossMat.opacity = 0.92 * fade;
      haloMat.opacity = 0.18 * fade * (1 + burst);
      // 작은 십자가: 안쪽·바깥쪽 두 줄. 차례로 내려와 꽂히고 폭발 때 밖으로 밀려난다
      for (let i = 0; i < ringN * 2; i++) {
        const outer = i >= ringN,
          k = (i % ringN) / ringN,
          drop = ease((time - 0.1 - k * 0.5 - (outer ? 0.25 : 0)) / 0.3),
          a = k * TAU + (outer ? 0.26 : 0) + time * (outer ? -0.5 : 0.7),
          r = radius * (outer ? 0.92 : 0.58) * (1 + 0.35 * burst),
          size = radius * (outer ? 0.34 : 0.26) * drop;
        o.position.set(Math.sin(a) * r, 0.15 + (1 - drop) * radius * 1.4, Math.cos(a) * r);
        o.rotation.set(0, a, 0);
        o.scale.setScalar(Math.max(0.001, size));
        o.updateMatrix();
        small.setMatrixAt(i, o.matrix);
      }
      small.instanceMatrix.needsUpdate = true;
      // 회오리 띠
      swirl.rotation.y = -time * 7;
      swirl.scale.set(grow * (1 + 0.5 * burst), Math.max(0.001, grow * (1 - 0.5 * burst)), grow * (1 + 0.5 * burst));
      swirlMat.opacity = 0.8 * grow * (1 - clamp(after / 0.3));
      // 깃털: 돌며 솟구치다가 폭발 때 사방으로 날아간다
      stormMat.opacity = fade;
      for (let i = 0; i < count; i++) {
        const lane = frac(i * 0.569841),
          lift = frac(i * 0.438579 + Math.min(time, end) * (0.5 + lane * 0.4)),
          a = frac(i * 0.754878 + 0.2) * TAU - Math.min(time, end) * (5.5 - 2.4 * lane) - after * 1.2,
          r = radius * (0.25 + 0.75 * lane) * (1 - 0.35 * lift) + burst * radius * (0.45 + 0.55 * lane),
          y = 0.2 + lift * radius * 1.25 + burst * (0.8 - 1.6 * lift);
        o.position.set(Math.sin(a) * r, Math.max(0.15, y), Math.cos(a) * r);
        o.rotation.set(time * (2 + lane * 3) + i, a, i);
        o.scale.setScalar(Math.max(0.001, (0.5 + 0.4 * frac(i * 0.3247)) * grow));
        o.updateMatrix();
        storm.setMatrixAt(i, o.matrix);
      }
      storm.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      small.dispose();
      storm.dispose();
    },
  };
}
