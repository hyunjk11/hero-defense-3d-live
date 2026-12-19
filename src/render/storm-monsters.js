import * as THREE from 'three';
import { G } from '../core/state.js';
import { mk, shareGeo, toon } from './toon.js';
import { bossTick } from './boss-glb.js';
const cache = new Map();
const geo = (kind, ...args) => {
  const k = kind + args.join(',');
  if (!cache.has(k)) cache.set(k, shareGeo(new THREE[kind](...args)));
  return cache.get(k);
};
const orb = geo('SphereGeometry', 1, 10, 8),
  rod = geo('CylinderGeometry', 1, 1, 1, 7),
  cone = geo('ConeGeometry', 1, 1, 5),
  box = geo('BoxGeometry', 1, 1, 1);
const feather = (() => {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(0.3, 0.25);
  s.lineTo(1, 0.1);
  s.lineTo(0.76, -0.12);
  s.lineTo(0.95, -0.22);
  s.lineTo(0.25, -0.25);
  s.closePath();
  return shareGeo(new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false }));
})();

export function makeStormEnemy(E) {
  const g = new THREE.Group(),
    inner = new THREE.Group();
  g.add(inner);
  const mats = [],
    mat = (color, emissive = 0) => {
      const m = toon(color, { emissive, emissiveIntensity: 0.4 });
      m.userData.e = m.emissive.clone();
      mats.push(m);
      return m;
    };
  const M = {
    navy: mat(0x264564),
    blue: mat(0x4c89a3),
    pale: mat(0xd0e8e4),
    gold: mat(0xcab57b),
    dark: mat(0x192837),
    shell: mat(0x8b6f9f),
    eye: mat(0x9efff2, 0x226767),
    light: mat(0xb6efff, 0x347699),
    rust: mat(0xd9742a),
  };
  const group = (p, x = 0, y = 0, z = 0) => {
    const n = new THREE.Group();
    n.position.set(x, y, z);
    p.add(n);
    return n;
  };
  const part = (p, key, x, y, z, sx, sy = sx, sz = sx, geometry = orb) => {
    const n = mk(geometry, M[key], x, y, z, p, 0.014);
    n.scale.set(sx, sy, sz);
    return n;
  };
  const beam = (p, a, b, r, key = 'gold') => {
    const from = new THREE.Vector3(...a),
      d = new THREE.Vector3(...b).sub(from);
    const n = part(p, key, ...from.addScaledVector(d, 0.5).toArray(), r, d.length(), r, rod);
    n.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    return n;
  };
  const eyes = (p, y, z, x = 0.18) => {
    for (const side of [-1, 1]) {
      part(p, 'dark', side * x, y, z, 0.095, 0.07, 0.06);
      part(p, 'eye', side * x, y, z + 0.045, 0.045, 0.04, 0.025);
    }
  };
  const legs = [],
    arms = [],
    wings = [],
    segments = [],
    tentacles = [],
    rings = [],
    plates = [];
  let head, core, tail, tipRef, mastRef, cape, cloud, bolt, spire;
  const sparks = [];
  const wing = (p, side, length = 1.3) => {
    const w = group(p, side * 0.35, 0, 0);
    wings.push(w);
    for (let i = 0; i < 5; i++) {
      const f = part(
        w,
        i % 2 ? 'blue' : 'pale',
        side * (0.1 + i * 0.18),
        0.12 - i * 0.07,
        -i * 0.12,
        length - i * 0.12,
        0.8,
        0.85,
        feather,
      );
      f.rotation.y = side < 0 ? Math.PI : 0;
      f.rotation.z = side * (0.15 + i * 0.09);
    }
    return w;
  };
  const ring = (p, x, y, z, r, key = 'gold') => {
    const n = mk(geo('TorusGeometry', r, 0.04, 6, 28), M[key], x, y, z, p, 0);
    rings.push(n);
    return n;
  };
  function birdHead(p, big = false) {
    const h = group(p, 0, 0, 0);
    part(h, 'pale', 0, 0, 0, 0.27, 0.3, 0.27);
    eyes(h, 0.06, 0.23, 0.17);
    part(h, 'gold', 0, -0.035, 0.46, 0.12, big ? 0.65 : 0.55, 0.12, cone).rotation.x = Math.PI / 2;
    for (let i = 0; i < 3; i++)
      part(h, 'blue', (i - 1) * 0.12, 0.29, -0.13, 0.06, 0.43 + i * 0.08, 0.07, cone).rotation.x = -0.4;
    return h;
  }
  function birdLegs(height = 1) {
    for (const side of [-1, 1]) {
      const l = group(inner, side * 0.23, height, 0);
      legs.push(l);
      beam(l, [0, 0, 0], [0, -height * 0.55, -0.13], 0.075);
      beam(l, [0, -height * 0.55, -0.13], [0, -height + 0.1, 0.02], 0.065);
      for (let i = 0; i < 3; i++) beam(l, [0, -height + 0.1, 0.02], [(i - 1) * 0.12, -height + 0.05, 0.27], 0.035);
    }
  }
  function anchor(p, key = 'navy') {
    beam(p, [0, -0.4, 0], [0, 0.72, 0], 0.075, key);
    beam(p, [-0.35, 0.35, 0], [0.35, 0.35, 0], 0.06, 'gold');
    ring(p, 0, 0.8, 0, 0.13);
    for (const s of [-1, 1]) {
      beam(p, [0, -0.4, 0], [s * 0.44, -0.18, 0], 0.09, key);
      part(p, 'gold', s * 0.43, -0.05, 0, 0.1, 0.35, 0.08, cone).rotation.z = -s * 0.45;
    }
  }
  if (E.form === 'gazelle') {
    part(inner, 'blue', 0, 0.95, -0.14, 0.34, 0.36, 0.65);
    part(inner, 'pale', 0, 0.88, 0.32, 0.26, 0.3, 0.25);
    for (const s of [-1, 1])
      for (const z of [-0.55, 0.4]) {
        const l = group(inner, s * 0.25, 0.85, z);
        legs.push(l);
        beam(l, [0, 0, 0], [s * 0.05, -0.45, -0.12], 0.065, 'blue');
        beam(l, [s * 0.05, -0.45, -0.12], [s * 0.04, -0.8, 0.05], 0.05, 'pale');
        part(l, 'navy', s * 0.04, -0.8, 0.1, 0.09, 0.06, 0.13);
      }
    head = group(inner, 0, 1.39, 0.48);
    part(head, 'pale', 0, 0, 0.1, 0.2, 0.29, 0.28);
    part(head, 'navy', 0, -0.05, 0.34, 0.14, 0.1, 0.18);
    eyes(head, 0.09, 0.26, 0.14);
    for (const s of [-1, 1]) {
      beam(head, [s * 0.13, 0.17, 0], [s * 0.23, 0.64, -0.15], 0.045);
      beam(head, [s * 0.23, 0.64, -0.15], [s * 0.12, 0.98, -0.08], 0.03);
      beam(head, [s * 0.2, 0.54, -0.12], [s * 0.4, 0.72, -0.05], 0.03);
      part(head, 'blue', s * 0.25, 0.18, 0, 0.19, 0.065, 0.09).rotation.z = s * 0.3;
    }
    tail = group(inner, 0, 1.03, -0.65);
    for (let i = 0; i < 3; i++) {
      const f = part(tail, i % 2 ? 'blue' : 'pale', (i - 1) * 0.13, 0.07, -0.2, 0.4, 0.5, 0.7, feather);
      f.rotation.y = Math.PI / 2;
      f.rotation.z = (i - 1) * 0.3;
    }
  } else if (E.form === 'manta') {
    part(inner, 'blue', 0, 0, 0, 0.45, 0.17, 0.73);
    part(inner, 'pale', 0, -0.09, 0.04, 0.36, 0.1, 0.6);
    eyes(inner, 0.08, 0.48, 0.24);
    core = part(inner, 'light', 0, 0.15, 0.04, 0.16, 0.065, 0.22);
    for (const s of [-1, 1]) {
      const w = group(inner, s * 0.28, 0, 0);
      wings.push(w);
      const shape = new THREE.Shape();
      shape.moveTo(0, 0.65);
      shape.quadraticCurveTo(0.6, 0.25, 1.75, -0.35);
      shape.lineTo(0.75, -0.65);
      shape.lineTo(0, -0.4);
      shape.closePath();
      const mesh = mk(
        new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: false }),
        M.blue,
        0,
        0,
        0,
        w,
        0.012,
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.scale.x = s;
      beam(w, [0, 0.07, 0.4], [s * 1.55, 0.07, -0.28], 0.025, 'pale');
      for (let i = 0; i < 3; i++) part(w, 'pale', s * (0.3 + i * 0.32), 0.06, -0.1 - i * 0.12, 0.08, 0.025, 0.1);
    }
    tail = group(inner, 0, 0, -0.6);
    for (let i = 0; i < 4; i++) {
      const s = group(tail, 0, 0, -i * 0.28);
      segments.push(s);
      part(s, i === 3 ? 'light' : 'navy', 0, 0, -0.12, 0.065 - i * 0.01, 0.04, 0.2);
    }
    for (const s of [-1, 1]) beam(inner, [s * 0.25, 0, 0.5], [s * 0.32, 0.05, 0.83], 0.06, 'pale');
  } else if (E.form === 'eel') {
    for (let i = 0; i < 7; i++) {
      const s = group(inner, 0, Math.sin(i * 0.7) * 0.07, 0.5 - i * 0.22);
      segments.push(s);
      part(s, i % 2 ? 'blue' : 'pale', 0, 0, 0, 0.16 - i * 0.016, 0.13 - i * 0.01, 0.16);
      if (i % 2 === 0) part(s, 'light', 0, 0.12, 0, 0.07, 0.18, 0.1, cone);
    }
    head = segments[0];
    eyes(head, 0.035, 0.14, 0.09);
    core = part(head, 'light', 0, 0.09, 0.01, 0.08, 0.04, 0.09);
    for (const s of [-1, 1]) part(segments[6], 'blue', s * 0.09, 0, -0.12, 0.13, 0.035, 0.2).rotation.y = s * 0.5;
  } else if (E.form === 'heron' || E.form === 'thunderlord') {
    const boss = E.form === 'thunderlord';
    birdLegs(1);
    part(inner, 'navy', 0, 1.35, 0, 0.42, 0.52, 0.29);
    part(inner, 'blue', 0, 1.48, 0.17, 0.36, 0.35, 0.19);
    part(inner, 'gold', 0, 1.55, 0.32, 0.27, 0.07, 0.035, box);
    head = birdHead(group(inner, 0, 2.05, 0.04), boss);
    for (const s of [-1, 1]) {
      const a = group(inner, s * 0.42, 1.7, 0);
      arms.push(a);
      beam(a, [0, 0, 0], [s * 0.14, -0.45, 0.16], 0.105, 'blue');
      beam(a, [s * 0.14, -0.45, 0.16], [s * 0.09, -0.6, 0.32], 0.075, 'pale');
      const plate = part(a, 'gold', s * 0.03, 0.04, 0, 0.24, 0.13, 0.23);
      plates.push(plate);
    }
    const spear = group(arms[1], 0.1, -0.5, 0.36);
    beam(spear, [0, -0.8, 0], [0, 1.25, 0], 0.045, 'navy');
    tipRef = part(spear, 'light', 0, 1.45, 0, 0.12, 0.55, 0.08, cone);
    for (const y of [0.6, 0.8, 1]) ring(spear, 0, y, 0, 0.12, 'gold').rotation.x = Math.PI / 2;
    for (let i = 0; i < 3; i++)
      part(inner, i % 2 ? 'pale' : 'blue', (i - 1) * 0.2, 0.88, -0.25, 0.2, 0.65, 0.09, cone).rotation.z = Math.PI;
    if (boss) {
      const mount = group(inner, 0, 1.86, -0.2);
      wing(mount, -1, 1.4);
      wing(mount, 1, 1.4);
      core = part(inner, 'light', 0, 1.38, 0.36, 0.15, 0.24, 0.05);
      const halo = ring(inner, 0, 2.15, -0.35, 0.83, 'light');
      halo.rotation.z = 0.2;
      for (let i = 0; i < 5; i++)
        part(head, 'gold', (i - 2) * 0.11, 0.43 + (2 - Math.abs(i - 2)) * 0.07, 0, 0.065, 0.35, 0.07, cone);
    } else {
      part(inner, 'pale', -0.42, 1.5, -0.07, 0.14, 0.5, 0.32);
      for (let i = 0; i < 3; i++)
        part(inner, 'blue', -0.45, 1.2 - i * 0.1, -0.18 - i * 0.08, 0.16, 0.35, 0.08, cone).rotation.z = Math.PI;
    }
  } else if (E.form === 'conch') {
    part(inner, 'navy', 0, 0.7, 0.05, 0.52, 1.15, 0.42, cone);
    part(inner, 'blue', 0, 1.15, 0.08, 0.37, 0.43, 0.3);
    head = group(inner, 0, 1.68, 0.12);
    part(head, 'pale', 0, 0, 0.03, 0.27, 0.3, 0.25);
    part(head, 'navy', 0, 0.03, 0.24, 0.2, 0.13, 0.05, box);
    eyes(head, 0.05, 0.29, 0.12);
    // A coiled shell backpack gives the caster a recognizable side and rear silhouette.
    const shell = group(inner, 0, 1.28, -0.25);
    for (let i = 0; i < 12; i++) {
      const a = i * 0.65,
        r = 0.52 - i * 0.033;
      part(shell, 'shell', Math.cos(a) * r, Math.sin(a) * r, -i * 0.015, 0.2 - i * 0.008, 0.2 - i * 0.008, 0.26);
    }
    for (const s of [-1, 1]) {
      const arm = group(inner, s * 0.36, 1.3, 0.1);
      arms.push(arm);
      beam(arm, [0, 0, 0], [s * 0.18, -0.25, 0.28], 0.09, 'pale');
    }
    const horn = group(arms[1], 0.24, -0.2, 0.35);
    part(horn, 'gold', 0, 0, 0.12, 0.24, 0.4, 0.23, cone).rotation.x = -Math.PI / 2;
    ring(horn, 0, 0, 0.32, 0.24, 'pale');
    for (let i = 0; i < 3; i++) {
      const r = ring(inner, 0, 2.05 + i * 0.12, -0.05, 0.3 - i * 0.05, 'blue');
      r.rotation.x = Math.PI / 2;
    }
    core = part(inner, 'light', 0, 1.1, 0.38, 0.12, 0.15, 0.06);
  } else if (E.form === 'crab') {
    part(inner, 'navy', 0, 0.75, 0, 0.74, 0.35, 0.7);
    for (const s of [-1, 1]) {
      const p = part(inner, 'blue', s * 0.31, 1, 0, 0.39, 0.28, 0.67);
      plates.push(p);
      for (let i = 0; i < 3; i++) {
        const l = group(inner, s * 0.56, 0.66, 0.45 - i * 0.44);
        legs.push(l);
        beam(l, [0, 0, 0], [s * 0.46, -0.05, -0.12], 0.09, 'navy');
        beam(l, [s * 0.46, -0.05, -0.12], [s * 0.62, -0.55, 0.14], 0.065, 'pale');
      }
      const a = group(inner, s * 0.56, 0.78, 0.42);
      arms.push(a);
      beam(a, [0, 0, 0], [s * 0.3, 0.12, 0.44], 0.13, 'navy');
      part(a, 'blue', s * 0.4, 0.15, 0.6, 0.25, 0.21, 0.3);
      for (const q of [-1, 1]) {
        const claw = part(a, 'pale', s * 0.4 + q * 0.14, 0.16, 0.88, 0.1, 0.42, 0.11, cone);
        claw.rotation.x = Math.PI / 2;
      }
      beam(inner, [s * 0.22, 0.95, 0.46], [s * 0.28, 1.32, 0.63], 0.045, 'gold');
      part(inner, 'eye', s * 0.28, 1.32, 0.65, 0.08);
    }
    const mast = (mastRef = group(inner, 0, 1.3, -0.25));
    anchor(mast, 'rust');
    core = part(inner, 'light', 0, 1.08, 0.13, 0.18, 0.1, 0.3);
  } else if (E.form === 'medusa') {
    part(inner, 'shell', 0, 0.55, 0, 0.85, 0.47, 0.85);
    part(inner, 'blue', 0, 0.38, 0, 0.92, 0.2, 0.92);
    core = part(inner, 'light', 0, 0.27, 0, 0.38, 0.32, 0.38);
    const rim = ring(inner, 0, 0.3, 0, 0.88, 'pale');
    rim.rotation.x = Math.PI / 2;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4,
        t = group(inner, Math.cos(a) * 0.58, 0.25, Math.sin(a) * 0.58);
      tentacles.push(t);
      let p = t;
      for (let j = 0; j < 4; j++) {
        const s = group(p, 0, j ? -0.29 : 0, 0);
        segments.push(s);
        beam(s, [0, 0, 0], [Math.sin(i + j) * 0.08, -0.3, 0], 0.045 - j * 0.007, j === 3 ? 'light' : 'pale');
        p = s;
      }
    }
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      part(inner, 'gold', Math.cos(a) * 0.6, 0.65, Math.sin(a) * 0.6, 0.08, 0.32, 0.08, cone);
    }
    eyes(inner, 0.47, 0.77, 0.28);
  }
  inner.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(inner),
    heightScale = E.h / Math.max(0.1, bounds.max.y - bounds.min.y),
    scale = E.form === 'manta' ? Math.min(heightScale, 4.6 / (bounds.max.x - bounds.min.x)) : heightScale,
    baseY = E.fly ? 3 : -bounds.min.y * scale;
  inner.scale.setScalar(scale);
  inner.position.y = baseY;
  // ---- 개성 (2026-12-19): 종마다 고유 색 + 멀리서 보이는 포인트. 높이를 잰 뒤에 붙여 몸 크기는 그대로 ----
  const tint = (key, color, glow) => {
    M[key].color.setHex(color);
    if (glow !== undefined) {
      M[key].emissive.setHex(glow);
      M[key].userData.e.setHex(glow);
    }
  };
  if (E.form === 'gazelle') {
    tint('blue', 0xf4f7ff);
    tint('gold', 0xffe14a, 0x7a5c00);
  } else if (E.form === 'manta') {
    tint('blue', 0x9a7fe0);
    tint('navy', 0x5b3fa8);
    M.cloud = mat(0xffffff);
    cloud = group(inner, 0, 0.22, -0.12);
    for (const [x, z, r] of [
      [0, 0, 0.26],
      [-0.24, -0.14, 0.19],
      [0.22, -0.2, 0.2],
      [0.05, -0.38, 0.15],
    ])
      part(cloud, 'cloud', x, 0, z, r, r * 0.75, r);
  } else if (E.form === 'heron') {
    tint('navy', 0xb5372e);
    tint('blue', 0xe2604a);
    tint('light', 0xffe14a, 0x8a6a00);
    M.cape = mat(0xc8362e);
    cape = group(inner, 0, 1.78, -0.3);
    part(cape, 'cape', 0, -0.5, -0.02, 0.62, 1, 0.05, box);
    part(cape, 'gold', 0, -0.02, 0, 0.66, 0.07, 0.08, box);
  } else if (E.form === 'conch') {
    tint('shell', 0xff9a6a);
    tint('navy', 0x474c78);
    M.cloud = mat(0x59627a);
    M.bolt = mat(0xffe14a, 0xb89200);
    cloud = group(inner, 0, 2.95, 0.05);
    for (const [x, z, r] of [
      [0, 0, 0.34],
      [-0.33, 0.05, 0.25],
      [0.32, -0.04, 0.27],
      [0.05, -0.25, 0.22],
    ])
      part(cloud, 'cloud', x, 0, z, r, r * 0.7, r);
    bolt = group(cloud, 0.05, -0.2, 0.1);
    beam(bolt, [0, 0, 0], [0.12, -0.25, 0], 0.035, 'bolt');
    beam(bolt, [0.12, -0.25, 0], [-0.04, -0.33, 0], 0.035, 'bolt');
    beam(bolt, [-0.04, -0.33, 0], [0.08, -0.62, 0], 0.03, 'bolt');
  } else if (E.form === 'crab') {
    tint('navy', 0x1f7f6a);
    tint('blue', 0x2fa58c);
    for (const p of plates)
      for (const [x, y, z] of [
        [0.3, 0.85, 0.4],
        [-0.25, 0.9, -0.3],
        [0.45, 0.72, -0.5],
      ])
        part(p, 'pale', x, y, z, 0.2, 0.28, 0.12);
  } else if (E.form === 'thunderlord') {
    // 보스: 먹구름을 타고 다니는 번개의 왕. 금빛 후광, 번개 깃 끝
    tint('light', 0xfff3a0, 0xffc820);
    tint('gold', 0xf2c84b);
    M.cloud = mat(0x4a5578);
    M.cloud2 = mat(0x6a78a0);
    cloud = group(inner, 0, 0.3, -0.05);
    for (const [x, y, z, r] of [
      [0, 0, 0, 0.75],
      [-0.75, -0.05, 0.15, 0.55],
      [0.75, -0.05, 0.1, 0.55],
      [-0.3, 0.05, -0.6, 0.5],
      [0.4, 0, 0.55, 0.5],
      [1.25, -0.1, -0.2, 0.36],
      [-1.25, -0.1, -0.15, 0.36],
    ])
      part(cloud, x * z > 0 ? 'cloud2' : 'cloud', x, y, z, r, r * 0.55, r);
    wings.forEach((w, i) => {
      const sp = part(w, 'light', (i ? 1 : -1) * 1.25, 0.25, -0.1, 0.1, 0.1, 0.1);
      sparks.push(sp);
    });
  } else if (E.form === 'medusa') {
    // 중간 보스: 분홍빛 갓에 빛나는 점, 꼭대기의 피뢰침
    tint('shell', 0xd060c0);
    tint('blue', 0x7a4ad0);
    tint('light', 0xfff3a0, 0xffc820);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.283 + 0.4;
      sparks.push(part(inner, 'light', Math.cos(a) * 0.52, 0.86, Math.sin(a) * 0.52, 0.09, 0.06, 0.09));
    }
    spire = group(inner, 0, 1.0, 0);
    beam(spire, [0, 0, 0], [0, 0.55, 0], 0.035, 'gold');
    sparks.push(part(spire, 'light', 0, 0.65, 0, 0.13, 0.13, 0.13));
  } else if (E.form === 'eel') {
    // 뇌정 군주가 부르는 번개 조각: 노랗게 빛나는 등지느러미
    tint('light', 0xfff3a0, 0xffc820);
    tint('blue', 0x3a5ad0);
  }
  const rest = segments.map(s => s.position.clone()),
    m = {
      g,
      inner,
      mats,
      legs,
      arms,
      wings,
      plates,
      rings,
      core,
      proc: 'storm',
      form: E.form,
      mixer: null,
      acts: null,
      phase: 0,
      speed: 0,
    };
  m.anim = (e, dt) => {
    if (bossTick(m, e, dt, g, inner, mats, 'storm')) return;
    const last = (m.last ||= e.g.position.clone()),
      v = dt ? Math.min(8, e.g.position.distanceTo(last) / dt) : 0;
    last.copy(e.g.position);
    m.speed += (v - m.speed) * Math.min(1, dt * 8);
    m.phase += dt * (3 + m.speed * 2.5);
    if (e.dying !== undefined) {
      inner.rotation.z = Math.min(1, (1.6 - e.dying) / 0.7) * 0.9;
      if (!m.gone) {
        m.gone = true;
        const fx = G.mobFx;
        if (E.form === 'manta') wings.forEach(w => fx?.drop(w, { mode: 'leaf', life: 2.2, ground: 0.15 }));
        if (cape) fx?.drop(cape, { mode: 'leaf', life: 2.2 });
        if (cloud) fx?.drop(cloud, { vx: 0, vz: 0, vy: 1.5, life: 1.2, ground: 2 });
        if (mastRef) fx?.drop(mastRef, { vy: 5, life: 1.8 });
        const q = e.g.position;
        if (E.form === 'thunderlord') {
          wings.forEach(w => fx?.drop(w, { mode: 'leaf', life: 2.6, ground: 0.2 }));
          fx?.drop(rings[rings.length - 1], { vy: 6, life: 2 });
          fx?.puff(q.x, E.h * 0.5, q.z, 40, 0xfff07a, 9, 0.6, -4, 1);
          fx?.puff(q.x, 0.6, q.z, 20, 0x8a96c0, 3, 1.2, 0.6, 1.4);
          fx?.ring(q, 3, 0xfff07a, 0.6);
          cloud.visible = false;
        } else if (E.form === 'medusa') {
          tentacles.forEach(t => fx?.drop(t, { mode: 'wiggle', life: 2.2, ground: 0.15 }));
          fx?.drop(spire, { vy: 5, life: 1.8 });
          fx?.puff(q.x, inner.position.y, q.z, 30, 0xff9ee8, 6, 0.7, -6, 1);
          fx?.ring(q, 2.2, 0xfff07a, 0.5);
        }
      }
      return;
    }
    const c = e.stormCast,
      f = c ? Math.max(0, 1 - c.t / c.duration) : 0,
      a = Math.min(1, m.speed / 2),
      strike = (e.stormStrikeT || 0) / 0.45;
    inner.position.y = baseY + (E.fly ? Math.sin(G.t * 2.5) * 0.2 : Math.abs(Math.sin(m.phase)) * a * 0.035 * scale);
    inner.rotation.x = e.flash > 0 ? -0.07 : 0;
    legs.forEach((l, i) => (l.rotation.x = Math.sin(m.phase + (i % 2) * Math.PI) * a * 0.42));
    arms.forEach((p, i) => {
      p.rotation.x = -f * 0.9 + strike * 0.8;
      p.rotation.z = E.form === 'crab' ? (i ? 1 : -1) * f * 0.45 : 0;
    });
    if (head) head.rotation.x = -f * 0.15 + strike * 0.18;
    if (tail) tail.rotation.y = Math.sin(m.phase * 0.6) * 0.18;
    wings.forEach(
      (w, i) => (w.rotation.z = (i ? 1 : -1) * (Math.sin(G.t * 5) * 0.16 + f * 0.25 + (e.stormAwakened ? 0.25 : 0))),
    );
    segments.forEach((s, i) => {
      s.position.copy(rest[i]);
      if (E.form === 'eel' || E.form === 'manta') s.position.x += Math.sin(G.t * 7 - i * 0.7) * 0.09;
      else s.rotation.z = Math.sin(G.t * 3 - i * 0.6) * 0.17 + f * 0.2;
    });
    tentacles.forEach((p, i) => (p.rotation.z = Math.sin(G.t * 2 + i) * 0.15 + f * 0.3));
    if (E.form === 'crab') plates.forEach((p, i) => (p.rotation.z = e.stormRecover > 0 ? (i ? -0.65 : 0.65) : 0));
    if (E.form === 'thunderlord') {
      plates.forEach(p => (p.visible = !e.stormAwakened));
      rings[rings.length - 1].rotation.z = G.t * (e.stormAwakened ? 1 : 0.35);
    }
    if (E.form === 'conch') rings.slice(1).forEach((p, i) => (p.rotation.z = G.t * (0.5 + i * 0.2)));
    if (core && !e.flash) core.material.emissiveIntensity = 0.4 + f * 0.4 + (e.stormAwakened ? 0.2 : 0);
    const fx = G.mobFx,
      q = e.g.position,
      run = Math.min(1, m.speed / 3);
    if (E.form === 'gazelle') {
      inner.position.y += Math.abs(Math.sin(m.phase)) * a * 0.13 * scale;
      if (!e.flash) M.gold.emissiveIntensity = 0.5 + run * 1.3 + Math.sin(G.t * 18) * 0.25 * run;
      if (run > 0.55 && Math.random() < dt * 10) fx?.puff(q.x, E.h * 0.95, q.z, 1, 0xfff07a, 2.2, 0.25, -2, 0.5);
    } else if (E.form === 'manta') {
      cloud.children.forEach((n, i) => (n.position.y = Math.sin(G.t * 2.2 + i * 1.7) * 0.04));
      if (Math.random() < dt * 6) fx?.puff(q.x, inner.position.y + 0.15, q.z, 1, 0xffffff, 0.4, 0.9, 0.3, 0.8);
    } else if (E.form === 'heron') {
      cape.rotation.x = 0.12 + a * 0.55 + Math.sin(G.t * 6) * 0.08 * (0.4 + a);
      const zap = Math.sin(G.t * 2.1 + m.phase * 0.01) > 0.9 || strike > 0 || f > 0;
      if (!e.flash) M.light.emissiveIntensity = zap ? 2.2 : 0.7;
      if (zap && Math.random() < dt * 20) {
        const w = tipRef.getWorldPosition(m.tmp || (m.tmp = new THREE.Vector3()));
        fx?.puff(w.x, w.y, w.z, 1, 0xfff07a, 1.6, 0.22, -3, 0.2);
      }
    } else if (E.form === 'conch') {
      cloud.position.y = 2.95 + Math.sin(G.t * 1.8) * 0.08;
      cloud.scale.setScalar(1 + f * 0.45);
      bolt.visible = f > 0 ? Math.sin(G.t * 38) > -0.2 : Math.sin(G.t * 1.9) > 0.96;
      if (Math.random() < dt * (5 + f * 25))
        fx?.puff(q.x, inner.position.y + 2.7 * scale, q.z, 1, 0x9fd0ff, 0.25, 0.45, -14, 0.9);
    } else if (E.form === 'crab') {
      if (!c && !strike)
        arms.forEach((p, i) => (p.rotation.y = (i ? 1 : -1) * Math.max(0, Math.sin(G.t * 3.2 + i * 2.1)) ** 4 * 0.55));
      mastRef.rotation.z = Math.sin(m.phase * 0.5) * 0.13 * (0.3 + a);
    } else if (E.form === 'thunderlord') {
      const rage = e.stormAwakened ? 1 : 0,
        zap = Math.sin(G.t * 2.3) > 0.82 || f > 0 || strike > 0 || (rage && Math.sin(G.t * 9) > 0.2);
      cloud.children.forEach((n, i) => (n.position.y += Math.sin(G.t * 2.4 + i * 1.3) * 0.0015));
      cloud.rotation.y = G.t * 0.25;
      cloud.scale.setScalar(1 + rage * 0.3 + f * 0.2);
      if (!e.flash) {
        M.light.emissiveIntensity = zap ? 2.4 : 0.8;
        M.cloud.emissive.setHex(zap ? 0x5a6ad0 : 0);
      }
      sparks.forEach(sp => sp.scale.setScalar(zap ? 0.2 : 0.1));
      if (fx && zap && Math.random() < dt * 26) {
        const sp = sparks[Math.random() < 0.5 ? 0 : 1].getWorldPosition(m.tmp || (m.tmp = new THREE.Vector3()));
        fx.puff(sp.x, sp.y, sp.z, 1, 0xfff07a, 2.4, 0.25, -6, 0.2);
        fx.puff(q.x + (Math.random() - 0.5) * 2, 0.5, q.z + (Math.random() - 0.5) * 2, 1, 0xfff07a, 0.3, 0.3, -16, 0.1);
      }
      if (fx && Math.random() < dt * 5) fx.puff(q.x, 0.45, q.z, 1, 0x8a96c0, 0.5, 1, 0.3, 1.3);
      if (rage && !m.raged) {
        fx?.ring(q, 2.8, 0xfff07a, 0.5);
        fx?.puff(q.x, E.h * 0.5, q.z, 30, 0xfff07a, 8, 0.5, -3, 0.8);
      }
      m.raged = !!rage;
    } else if (E.form === 'medusa') {
      const pulse = Math.max(0, Math.sin(G.t * 2.6)) ** 2;
      inner.scale.set(scale * (1 + pulse * 0.06), scale * (1 - pulse * 0.1 + f * 0.12), scale * (1 + pulse * 0.06));
      const zap = f > 0 || Math.sin(G.t * 1.7) > 0.9;
      if (!e.flash) M.light.emissiveIntensity = zap ? 2.4 : 0.7 + pulse * 0.5;
      spire.rotation.z = Math.sin(G.t * 3) * 0.08;
      if (fx && Math.random() < dt * (zap ? 26 : 3)) {
        const t = tentacles[(Math.random() * tentacles.length) | 0].getWorldPosition(
          m.tmp || (m.tmp = new THREE.Vector3()),
        );
        fx.puff(t.x, t.y - 0.8 * scale, t.z, 1, 0xfff07a, 1.2, 0.3, -4, 0.2);
      }
    } else if (E.form === 'eel') {
      if (!e.flash) M.light.emissiveIntensity = 0.9 + Math.max(0, Math.sin(G.t * 12 + m.phase)) * 1.4;
      if (fx && Math.random() < dt * 4) fx.puff(q.x, inner.position.y, q.z, 1, 0xfff07a, 1.2, 0.25, -3, 0.2);
    }
  };
  return m;
}
