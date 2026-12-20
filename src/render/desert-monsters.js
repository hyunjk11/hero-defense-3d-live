import * as THREE from 'three';
import { G } from '../core/state.js';
import { grad, mk, shareGeo, toon } from './toon.js';
import { bossTick, loadBossGlb, makeBossBody } from './boss-glb.js';

// 보스 전용 모델의 가상 뼈대. 좌표는 가로·깊이 -1~1, 높이 0~1 (앞이 +z). 뒤에 적은 부위가 앞 부위를 덮는다.
const side = (x, s) => s(0.45, 0.34, Math.abs(x));
const BOSS = {
  scorpion: {
    bones: [
      // 다리 묶음 좌우: 걸을 때 번갈아 긁듯 움직인다 (집게는 뒤에 적은 뼈가 덮는다)
      { name: 'legsL', pivot: [-0.3, 0.3, 0], w: (x, y, z, s) => s(0.3, 0.18, y) * s(0.04, 0.2, -x) },
      { name: 'legsR', pivot: [0.3, 0.3, 0], w: (x, y, z, s) => s(0.3, 0.18, y) * s(0.04, 0.2, x) },
      { name: 'clawL', pivot: [-0.45, 0.4, 0.1], w: (x, y, z, s) => s(0.36, 0.5, -x) * s(0.25, 0.34, y) },
      { name: 'clawR', pivot: [0.45, 0.4, 0.1], w: (x, y, z, s) => s(0.36, 0.5, x) * s(0.25, 0.34, y) },
      {
        name: 'tail',
        pivot: [0, 0.48, -0.6],
        w: (x, y, z, s) => side(x, s) * Math.max(s(0.5, 0.62, y) * s(0, -0.25, z), s(0.66, 0.74, y)),
      },
      {
        name: 'tip',
        parent: 'tail',
        pivot: [0, 0.93, -0.35],
        w: (x, y, z, s) => side(x, s) * s(0.6, 0.7, y) * s(-0.15, 0.1, z),
      },
    ],
  },
};

const cache = new Map();
const geometry = (kind, args) => {
  const key = kind + args.join(',');
  if (!cache.has(key)) cache.set(key, shareGeo(new THREE[kind](...args)));
  return cache.get(key);
};
const ball = () => geometry('SphereGeometry', [1, 12, 8]),
  cylinder = () => geometry('CylinderGeometry', [1, 1, 1, 8]);
const cone = () => geometry('ConeGeometry', [1, 1, 6]),
  cube = () => geometry('BoxGeometry', [1, 1, 1]);

export function makeDesertEnemy(E) {
  const g = new THREE.Group(),
    inner = new THREE.Group();
  g.add(inner);
  const mats = [],
    mat = (color, emission = 0) => {
      const m = toon(color, { emissive: emission, emissiveIntensity: 0.45 });
      m.userData.e = m.emissive.clone();
      mats.push(m);
      return m;
    };
  const M = {
    sand: mat(0xc69a57),
    pale: mat(0xf0d79d),
    dark: mat(0x443c38),
    blue: mat(0x345c79),
    gold: mat(0xe9b749),
    bronze: mat(0x967044),
    cloth: mat(0x786294),
    eye: mat(0x71e2df, 0x226c85),
    sun: mat(0xffbc50, 0xa05115),
  };
  const group = (p, x = 0, y = 0, z = 0) => {
    const o = new THREE.Group();
    o.position.set(x, y, z);
    p.add(o);
    return o;
  };
  const part = (p, key, x, y, z, sx, sy = sx, sz = sx, geo = ball()) => {
    const o = mk(geo, M[key], x, y, z, p, 0.018);
    o.scale.set(sx, sy, sz);
    return o;
  };
  const beam = (p, a, b, r, key) => {
    const from = new THREE.Vector3(...a),
      to = new THREE.Vector3(...b),
      d = to.sub(from),
      m = part(p, key, ...from.addScaledVector(d, 0.5).toArray(), r, d.length(), r, cylinder());
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    return m;
  };
  const eyes = (p, x, y, z, radius = 0.07) => {
    for (const side of [-1, 1]) {
      part(p, 'dark', x * side, y, z, radius * 1.5, radius * 0.9, radius);
      part(p, 'eye', x * side, y, z + radius * 0.7, radius, radius * 0.5, radius * 0.5);
    }
  };
  const legs = [],
    arms = [],
    tails = [],
    wings = [],
    plates = [],
    ornaments = [],
    segments = [];
  let head, shield, staff, core, scarf, lure, hourglass, disc, stinger;
  const ears = [];
  function headdress(p, height = 0.65) {
    part(p, 'gold', 0, 0.3, -0.05, 0.47, 0.23, 0.31, cube());
    for (const side of [-1, 1]) {
      part(p, 'blue', side * 0.38, -0.03, -0.05, 0.19, height, 0.35, cube()).rotation.z = side * -0.13;
      for (let i = 0; i < 3; i++) part(p, 'gold', side * 0.4, 0.2 - i * 0.2, 0.14, 0.2, 0.045, 0.04, cube());
    }
    const disk = part(p, 'gold', 0, 0.5, -0.03, 0.2, 0.05, 0.2, cylinder());
    disk.rotation.x = Math.PI / 2;
    part(p, 'sun', 0, 0.5, 0.04, 0.11);
  }
  function quadrupedLeg(side, z, y = 0.75, length = 0.7, r = 0.12) {
    const l = group(inner, side * 0.43, y, z);
    legs.push(l);
    beam(l, [0, 0, 0], [side * 0.1, -length * 0.55, -0.15], r, 'sand');
    beam(l, [side * 0.1, -length * 0.55, -0.15], [side * 0.14, -length, 0.04], r * 0.8, 'sand');
    part(l, 'pale', side * 0.14, -length, 0.16, r * 1.25, 0.08, r * 1.8);
    return l;
  }
  if (E.form === 'fennec') {
    part(inner, 'sand', 0, 0.78, -0.16, 0.38, 0.32, 0.65);
    part(inner, 'pale', 0, 0.67, 0.29, 0.29, 0.26, 0.26);
    head = group(inner, 0, 1.05, 0.53);
    part(head, 'sand', 0, 0, 0.06, 0.32, 0.28, 0.29);
    part(head, 'pale', 0, -0.08, 0.34, 0.21, 0.12, 0.28);
    part(head, 'dark', 0, -0.02, 0.58, 0.09, 0.065, 0.07);
    eyes(head, 0.2, 0.07, 0.27, 0.055);
    for (const side of [-1, 1]) {
      const earG = group(head, side * 0.23, 0.08, -0.06);
      ears.push(earG);
      const ear = part(earG, 'sand', 0, 0.32, 0, 0.22, 0.75, 0.13, cone());
      ear.rotation.z = -side * 0.18;
      part(ear, 'cloth', 0, -0.03, 0.84, 0.55, 0.78, 0.06, cone());
      quadrupedLeg(side, 0.36, 0.65, 0.58, 0.085);
      quadrupedLeg(side, -0.59, 0.65, 0.58, 0.085);
    }
    const tail = group(inner, 0, 0.76, -0.64);
    tail.rotation.x = -0.55;
    tails.push(tail);
    part(tail, 'sand', 0, 0.06, -0.37, 0.22, 0.2, 0.48);
    part(tail, 'pale', 0, 0.13, -0.75, 0.17, 0.16, 0.2);
  } else if (E.form === 'worm') {
    for (let i = 0; i < 6; i++) {
      const s = group(inner, 0, 0.42 + Math.sin(i * 0.5) * 0.12, 0.7 - i * 0.36);
      segments.push(s);
      part(s, i % 2 ? 'sand' : 'bronze', 0, 0, 0, 0.35 - i * 0.025, 0.35 - i * 0.025, 0.24);
      part(s, 'pale', 0, -0.12, 0.04, 0.24, 0.14, 0.23);
      for (const side of [-1, 1])
        part(s, 'gold', side * 0.32, 0.02, 0, 0.065, 0.26, 0.08, cone()).rotation.z = side * -0.8;
    }
    head = group(segments[0], 0, 0.18, 0.25);
    part(head, 'bronze', 0, 0, 0, 0.4, 0.33, 0.3);
    eyes(head, 0.22, 0.08, 0.26);
    for (const side of [-1, 1]) {
      const jaw = group(head, side * 0.3, -0.08, 0.15);
      arms.push(jaw);
      part(jaw, 'pale', side * 0.02, 0, 0.25, 0.11, 0.55, 0.1, cone()).rotation.x = Math.PI / 2;
    }
    part(head, 'gold', 0, 0.3, 0, 0.2, 0.44, 0.15, cone());
  } else if (E.form === 'guard' || E.form === 'priest') {
    const priest = E.form === 'priest';
    for (const side of [-1, 1]) {
      const l = group(inner, side * 0.23, 0.86, 0);
      legs.push(l);
      beam(l, [0, 0, 0], [0, -0.74, 0], 0.115, 'sand');
      part(l, 'blue', 0, -0.73, 0.13, 0.17, 0.1, 0.27);
    }
    part(inner, priest ? 'cloth' : 'blue', 0, 0.93, 0, 0.48, 0.9, 0.34, cone());
    part(inner, priest ? 'pale' : 'bronze', 0, 1.5, 0, 0.67, 0.66, 0.42, cube());
    part(inner, 'gold', 0, 1.58, 0.24, 0.45, 0.16, 0.06, cube());
    head = group(inner, 0, 2.05, 0.02);
    part(head, 'sand', 0, 0, 0, 0.3, 0.36, 0.26);
    headdress(head, priest ? 0.8 : 0.6);
    if (priest) {
      part(head, 'dark', 0, 0.02, 0.26, 0.23, 0.12, 0.035, cube());
      eyes(head, 0.13, 0.05, 0.3, 0.055);
    } else {
      part(head, 'bronze', 0, 0.02, 0.3, 0.2, 0.13, 0.27, cone()).rotation.x = Math.PI / 2;
      eyes(head, 0.19, 0.13, 0.25);
    }
    for (const side of [-1, 1]) {
      const arm = group(inner, side * 0.43, 1.75, 0);
      arms.push(arm);
      beam(arm, [0, 0, 0], [side * 0.14, -0.43, 0.1], 0.11, 'sand');
      beam(arm, [side * 0.14, -0.43, 0.1], [side * 0.08, -0.65, 0.34], 0.09, 'sand');
      part(arm, 'gold', 0, 0.02, 0, 0.24, 0.14, 0.24);
    }
    if (!priest) {
      shield = group(arms[0], -0.13, -0.46, 0.45);
      const disk = part(shield, 'bronze', 0, 0, 0, 0.48, 0.09, 0.6, cylinder());
      disk.rotation.x = Math.PI / 2;
      const face = part(shield, 'gold', 0, 0, 0.08, 0.4, 0.045, 0.51, cylinder());
      face.rotation.x = Math.PI / 2;
      part(shield, 'blue', 0, 0, 0.14, 0.25, 0.36, 0.04);
      part(shield, 'sun', 0, 0, 0.2, 0.16);
      const sword = group(arms[1], 0.08, -0.5, 0.36);
      beam(sword, [0, -0.2, 0], [0, 0.55, 0], 0.06, 'gold');
      beam(sword, [0, 0.5, 0], [0.24, 0.76, 0], 0.11, 'pale');
      beam(sword, [0.24, 0.76, 0], [0.2, 1.05, 0], 0.1, 'pale');
    } else {
      staff = group(arms[1], 0.2, -0.6, 0.3);
      beam(staff, [0, -0.55, 0], [0, 1.2, 0], 0.055, 'bronze');
      for (const x of [-0.21, 0.21]) beam(staff, [x, 0.83, 0], [x, 1.47, 0], 0.035, 'gold');
      for (const y of [0.81, 1.49]) part(staff, 'gold', 0, y, 0, 0.29, 0.08, 0.2, cube());
      part(staff, 'eye', 0, 1.02, 0, 0.15, 0.25, 0.15, cone());
      part(staff, 'sun', 0, 1.28, 0, 0.15, 0.25, 0.15, cone()).rotation.z = Math.PI;
    }
  } else if (E.form === 'vulture') {
    part(inner, 'bronze', 0, 0.1, -0.1, 0.3, 0.36, 0.55);
    part(inner, 'pale', 0, 0.29, 0.36, 0.22, 0.22, 0.26);
    head = group(inner, 0, 0.5, 0.5);
    part(head, 'pale', 0, 0, 0, 0.23);
    eyes(head, 0.14, 0.03, 0.17, 0.05);
    part(head, 'gold', 0, -0.04, 0.24, 0.12, 0.34, 0.12, cone()).rotation.x = Math.PI / 2;
    for (const side of [-1, 1]) {
      const w = group(inner, side * 0.2, 0.21, 0.05);
      wings.push(w);
      beam(w, [0, 0, 0], [side * 0.9, 0.05, 0.05], 0.13, 'bronze');
      for (let i = 0; i < 6; i++) {
        const feather = part(
          w,
          i % 2 ? 'bronze' : 'gold',
          side * (0.35 + i * 0.19),
          -0.04,
          -0.18 - i * 0.07,
          0.13,
          0.075,
          0.55 - i * 0.035,
        );
        feather.rotation.y = -side * (0.12 + i * 0.1);
      }
      const leg = group(inner, side * 0.15, -0.17, 0.13);
      legs.push(leg);
      beam(leg, [0, 0, 0], [0, -0.38, 0.08], 0.045, 'gold');
      for (let i = 0; i < 2; i++) beam(leg, [0, -0.38, 0.08], [(i - 0.5) * 0.14, -0.42, 0.23], 0.025, 'dark');
    }
    for (let i = 0; i < 3; i++)
      part(inner, 'bronze', (i - 1) * 0.16, 0, -0.67, 0.12, 0.07, 0.4).rotation.y = (i - 1) * 0.25;
    part(inner, 'blue', 0, 0.36, -0.05, 0.14, 0.08, 0.22);
  } else if (E.form === 'sphinx') {
    part(inner, 'sand', 0, 1, -0.2, 0.66, 0.55, 1.1);
    for (const side of [-1, 1]) {
      quadrupedLeg(side, 0.68, 0.86, 0.75, 0.19);
      quadrupedLeg(side, -0.86, 0.82, 0.71, 0.2);
    }
    head = group(inner, 0, 1.86, 0.7);
    part(head, 'pale', 0, 0, 0, 0.4, 0.5, 0.36);
    headdress(head, 0.92);
    eyes(head, 0.19, 0.06, 0.35, 0.075);
    part(head, 'bronze', 0, -0.3, 0.34, 0.09, 0.42, 0.08, cone()).rotation.z = Math.PI;
    core = part(inner, 'eye', 0, 1.2, 0.88, 0.2, 0.26, 0.08);
    for (const side of [-1, 1]) {
      const w = group(inner, side * 0.5, 1.25, -0.36);
      ornaments.push(w);
      for (let i = 0; i < 4; i++) {
        const feather = part(
          w,
          i % 2 ? 'sand' : 'pale',
          side * (0.13 + i * 0.13),
          0.25 + i * 0.12,
          -i * 0.12,
          0.16,
          0.65,
          0.19,
          cube(),
        );
        feather.rotation.z = -side * 0.4;
      }
    }
    const tail = group(inner, 0, 1, -1.1);
    tails.push(tail);
    beam(tail, [0, 0, 0], [0.35, 0.15, -0.65], 0.1, 'sand');
    beam(tail, [0.35, 0.15, -0.65], [0.48, 0.6, -0.72], 0.08, 'sand');
  } else {
    const scorpion = E.form === 'scorpion';
    part(inner, 'dark', 0, 0.65, -0.13, 0.65, 0.38, 0.95);
    part(inner, 'sand', 0, 0.88, -0.2, 0.64, 0.36, 0.83);
    for (const side of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const l = group(inner, side * 0.5, 0.68, 0.45 - i * 0.5);
        legs.push(l);
        beam(l, [0, 0, 0], [side * 0.44, -0.08, -0.12], 0.09, 'bronze');
        beam(l, [side * 0.44, -0.08, -0.12], [side * 0.65, -0.62, 0.12], 0.07, 'bronze');
      }
    head = group(inner, 0, 0.68, 0.75);
    part(head, 'bronze', 0, 0, 0, 0.39, 0.26, 0.35);
    eyes(head, 0.21, 0.1, 0.3);
    for (const side of [-1, 1]) {
      const plate = part(inner, 'gold', side * 0.3, 1.04, -0.2, 0.32, 0.21, 0.75);
      plates.push(plate);
      if (scorpion) {
        const arm = group(inner, side * 0.48, 0.76, 0.55);
        arms.push(arm);
        beam(arm, [0, 0, 0], [side * 0.55, -0.07, 0.53], 0.14, 'bronze');
        part(arm, 'sand', side * 0.62, -0.06, 0.73, 0.27, 0.21, 0.36);
        for (const z of [-1, 1])
          part(arm, 'gold', side * (0.62 + z * 0.17), -0.04, 1.05, 0.13, 0.62, 0.13, cone()).rotation.x = Math.PI / 2;
      } else part(head, 'gold', side * 0.21, -0.03, 0.38, 0.07, 0.3, 0.07, cone()).rotation.x = Math.PI / 2;
    }
    core = part(inner, 'sun', 0, 1.1, -0.15, 0.21, 0.12, 0.44);
    if (scorpion) {
      let parent = group(inner, 0, 0.76, -0.92);
      for (let i = 0; i < 5; i++) {
        const t = group(parent, 0, i ? 0.39 : 0, i ? -0.18 : 0);
        tails.push(t);
        part(t, i % 2 ? 'gold' : 'bronze', 0, 0.15, -0.06, 0.23 - i * 0.02, 0.32, 0.24 - i * 0.02);
        parent = t;
      }
      part(parent, 'dark', 0, 0.35, 0.17, 0.12, 0.56, 0.12, cone()).rotation.x = Math.PI * 0.7;
      const crown = group(head, 0, 0.22, -0.04);
      for (let i = 0; i < 3; i++)
        part(crown, 'gold', (i - 1) * 0.19, 0.2 + (i === 1 ? 0.1 : 0), 0, 0.1, 0.45, 0.08, cone());
      part(inner, 'blue', 0, 0.96, 0.63, 0.5, 0.23, 0.16, cube());
    }
  }
  inner.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(inner),
    scale = E.h / Math.max(0.1, bounds.max.y - bounds.min.y),
    baseY = E.fly ? 3 : -bounds.min.y * scale;
  inner.scale.setScalar(scale);
  inner.position.y = baseY;
  // ---- 개성 (2026-12-19): 종마다 고유 색 + 멀리서 보이는 포인트. 높이를 잰 뒤에 붙여 몸 크기는 그대로 ----
  if (E.form === 'fennec') {
    M.sand.color.setHex(0xf08a3c);
    M.cloth.color.setHex(0xffb7c8);
    M.scarf = mat(0x2fc4c4);
    part(inner, 'scarf', 0, 0.98, 0.4, 0.27, 0.11, 0.25);
    scarf = group(inner, 0, 1.02, 0.28);
    for (const x of [-0.09, 0.09]) part(scarf, 'scarf', x, 0, -0.34, 0.075, 0.02, 0.36, cube());
  } else if (E.form === 'worm') {
    M.sand.color.setHex(0xc4533a);
    M.bronze.color.setHex(0x8a3324);
    lure = group(head, 0, 0.3, 0.1);
    beam(lure, [0, 0, 0], [0, 0.45, 0.3], 0.03, 'gold');
    part(lure, 'sun', 0, 0.5, 0.34, 0.13);
  } else if (E.form === 'guard') {
    M.blue.color.setHex(0x2459c9);
    M.crest = mat(0xd8343a);
    for (let i = 0; i < 5; i++) {
      const c = part(
        head,
        'crest',
        0,
        0.72 + Math.sin((i / 4) * Math.PI) * 0.14,
        0.24 - i * 0.13,
        0.07,
        0.34,
        0.1,
        cone(),
      );
      c.rotation.x = (i - 2) * -0.3;
    }
  } else if (E.form === 'priest') {
    M.cloth.color.setHex(0x8b46c8);
    M.glass = mat(0xd9f4ff, 0x2a5a6a);
    hourglass = group(head, 0, 1.15, 0);
    part(hourglass, 'glass', 0, 0.17, 0, 0.17, 0.3, 0.17, cone()).rotation.z = Math.PI;
    part(hourglass, 'glass', 0, -0.17, 0, 0.17, 0.3, 0.17, cone());
    for (const y of [-0.34, 0.34]) part(hourglass, 'gold', 0, y, 0, 0.23, 0.035, 0.23, cylinder());
    part(hourglass, 'sun', 0, -0.22, 0, 0.1, 0.07, 0.1);
  } else if (E.form === 'vulture') {
    M.bronze.color.setHex(0x2fa893);
    M.pale.color.setHex(0xf2b3a6);
    M.ruff = mat(0xc8362e);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * 6.283;
      part(inner, 'ruff', Math.cos(a) * 0.2, 0.3 + Math.sin(a) * 0.17, 0.33, 0.09, 0.09, 0.07);
    }
  } else if (E.form === 'scorpion') {
    // 보스: 흑요석 몸 · 금 갑주 · 청록 보석 · 빛나는 독침 · 등 위의 태양 원반
    M.sand.color.setHex(0x2d2944);
    M.bronze.color.setHex(0x5b4a78);
    M.blue.color.setHex(0x2fd0c8);
    M.venom = mat(0x8dffd8, 0x25d0a0);
    M.ruby = mat(0xff4a3a, 0xd01a10);
    tails.forEach((t, i) => part(t, 'blue', 0, 0.16, 0.19 - i * 0.02, 0.075, 0.1, 0.05));
    stinger = group(tails[4], 0, 0.52, 0.38);
    part(stinger, 'venom', 0, 0, 0, 0.13, 0.13, 0.16);
    part(stinger, 'venom', 0, -0.12, 0.2, 0.06, 0.06, 0.06);
    for (const side of [-1, 1]) part(head, 'ruby', side * 0.21, 0.1, 0.34, 0.075, 0.06, 0.04);
    disc = group(inner, 0, 1.52, -0.2);
    disc.rotation.x = -1.15;
    part(disc, 'gold', 0, 0, 0, 0.36, 0.36, 0.035);
    part(disc, 'sun', 0, 0, 0, 0.25, 0.25, 0.06);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.283,
        ray = part(disc, 'gold', Math.cos(a) * 0.45, Math.sin(a) * 0.45, 0, 0.05, 0.2, 0.03, cone());
      ray.rotation.z = a - Math.PI / 2;
    }
  } else if (E.form === 'sphinx') {
    // 중간 보스: 머리 위에 떠 있는 태양 원반과 금 뿔, 청록 가슴 장식
    M.cloth.color.setHex(0x2fd0c8);
    M.sand.color.setHex(0xd8a05a);
    part(inner, 'cloth', 0, 1.32, 0.62, 0.42, 0.2, 0.16);
    for (let i = 0; i < 3; i++) part(inner, 'gold', (i - 1) * 0.2, 1.2, 0.76, 0.07, 0.09, 0.04);
    disc = group(inner, 0, 2.75, 0.62);
    part(disc, 'sun', 0, 0, 0, 0.26, 0.26, 0.07);
    for (const side of [-1, 1]) {
      const horn = part(disc, 'gold', side * 0.3, -0.02, 0, 0.06, 0.5, 0.06, cone());
      horn.rotation.z = -side * 0.5;
    }
  }
  const rest = segments.map(p => p.position.clone()),
    tmp = new THREE.Vector3();
  const m = {
    g,
    inner,
    mats,
    legs,
    wings,
    plates,
    head,
    shield,
    core,
    proc: 'desert',
    form: E.form,
    mixer: null,
    acts: null,
    phase: 0,
    speed: 0,
  };
  // 보스 전용 모델이 오면 코드로 조립한 몸을 숨기고 그 모델로 바꾼다
  if (BOSS[E.form]) loadBossGlb(E.form, BOSS[E.form]);
  const K = E.h * 0.98; // 전용 모델의 키 (판정 크기는 그대로)
  const useBoss = () => {
    const data = loadBossGlb(E.form, BOSS[E.form]);
    if (!data) return;
    const b = (m.boss = makeBossBody(data, K, grad));
    mats.push(b.mat);
    inner.visible = false;
    g.add(b.root);
    // 독침 끝의 빛 (꼬리 끝 뼈에 달아 같이 움직인다)
    b.glow = part(b.bones.tip, 'venom', 0, -0.2, 0.27, 0.02);
    b.glow.visible = false; // 독 방울이 떨어지는 자리 표시로만 쓴다 (독침 빛은 모델 자체에 있음)
    b.halo = disc;
    b.root.add(disc);
    disc.position.set(0, 0.8, -0.42);
    disc.rotation.x = 0;
    disc.scale.setScalar(0.42);
    disc.visible = false;
  };
  const animBoss = (e, dt, f, strike, a) => {
    const b = m.boss,
      B = b.bones,
      rage = e.desertAwakened ? 1 : 0,
      t = G.t,
      snap = Math.max(0, Math.sin(t * (2.4 + rage * 4))) ** 6,
      fx = G.mobFx,
      q = e.g.position;
    // 이동: 다리 묶음이 번갈아 앞뒤로 긁고 몸이 좌우로 흔들린다
    b.root.position.y = Math.abs(Math.sin(m.phase * 2)) * a * K * 0.025 + Math.sin(t * 2.2) * 0.04;
    b.root.rotation.z = Math.sin(m.phase) * a * 0.07;
    b.root.rotation.y = Math.sin(m.phase) * a * 0.08;
    B.legsL.rotation.x = Math.sin(m.phase * 2) * a * 0.5;
    B.legsR.rotation.x = -Math.sin(m.phase * 2) * a * 0.5;
    B.legsL.rotation.z = -Math.max(0, Math.cos(m.phase * 2)) * a * 0.14;
    B.legsR.rotation.z = Math.max(0, -Math.cos(m.phase * 2)) * a * 0.14;
    b.root.rotation.x = (e.flash > 0 ? -0.07 : 0) - f * 0.1 + strike * 0.16;
    b.root.scale.set(K * (1 + Math.sin(t * 2.2) * 0.012), K * (1 - Math.sin(t * 2.2) * 0.012), K);
    B.tail.rotation.x = Math.sin(t * (1.5 + rage * 2)) * 0.07 - f * 0.22 + strike * 0.45;
    B.tail.rotation.z = Math.sin(t * 0.9) * 0.09;
    B.tip.rotation.x = Math.sin(t * (1.5 + rage * 2) - 0.9) * 0.14 - f * 0.35 + strike * 0.7;
    for (const [bone, sg] of [
      [B.clawL, -1],
      [B.clawR, 1],
    ]) {
      bone.rotation.y = sg * (snap * 0.28 - f * 0.35 + strike * 0.3);
      bone.rotation.x = -f * 0.45 + strike * 0.35 + Math.sin(t * 1.7 + sg) * 0.05;
      bone.rotation.z = sg * (Math.sin(t * 1.3 + sg) * 0.05 - f * 0.25);
    }
    b.glow.scale.setScalar(0.02 * (1 + Math.sin(t * 5) * 0.2 + f * 0.9 + strike * 0.6));
    if (!e.flash) {
      M.venom.emissiveIntensity = 1 + Math.sin(t * 5) * 0.4 + f * 1.4;
      b.mat.emissive.setHex(rage ? 0xa87058 : 0x5a5a5a);
      b.mat.emissiveIntensity = rage ? 0.75 + Math.sin(t * 6) * 0.2 : 1;
    }
    b.halo.visible = !!rage || f > 0;
    b.halo.rotation.z = t * (0.8 + rage * 2.4 + f * 5);
    b.halo.scale.setScalar(0.55 * (1 + rage * 0.25 + f * 0.3 + Math.sin(t * 3) * 0.04));
    if (fx && Math.random() < dt * (3 + rage * 6 + f * 16)) {
      b.glow.getWorldPosition(tmp);
      fx.puff(tmp.x, tmp.y, tmp.z, 1, 0x8dffd8, 0.5, 1, -5, 0.14);
    }
    if (fx && rage && Math.random() < dt * 14) fx.puff(q.x, E.h * 0.3, q.z, 1, 0xffb040, 2.2, 0.7, 3, 1.2);
    if (rage && !m.raged) {
      fx?.ring(q, 3.4, 0xffb040, 0.6);
      fx?.puff(q.x, E.h * 0.35, q.z, 40, 0xe9b749, 8, 0.8, -8, 1.2);
    }
    m.raged = !!rage;
  };
  m.anim = (e, dt) => {
    if (bossTick(m, e, dt, g, inner, mats, 'desert')) return;
    if (BOSS[E.form] && !m.boss) useBoss();
    const last = (m.last ||= e.g.position.clone()),
      speed = dt ? Math.min(8, e.g.position.distanceTo(last) / dt) : 0;
    last.copy(e.g.position);
    m.speed += (speed - m.speed) * Math.min(1, dt * 8);
    m.phase += dt * (2.5 + m.speed * 3);
    if (e.dying !== undefined) {
      const f = Math.min(1, ((E.fly ? 0.7 : 1.6) - e.dying) / 0.65);
      inner.rotation.z = f * 0.95;
      inner.scale.y = scale * (1 - f * 0.4);
      if (m.boss) {
        // 전용 모델: 꼬리와 집게가 힘없이 처지며 옆으로 쓰러진다
        const b = m.boss,
          B = b.bones;
        b.root.rotation.z = f * 0.7;
        b.root.position.y = -f * E.h * 0.12;
        b.root.scale.set(K, K * (1 - f * 0.3), K);
        B.tail.rotation.x = f * 0.9;
        B.tip.rotation.x = f * 1.1;
        B.clawL.rotation.x = B.clawR.rotation.x = f * 0.8;
        b.halo.visible = false;
        if (!m.gone) {
          m.gone = true;
          const fx = G.mobFx,
            q = e.g.position;
          fx?.puff(q.x, E.h * 0.4, q.z, 44, 0xe9b749, 9, 0.9, -9, 1.3);
          fx?.puff(q.x, E.h * 0.6, q.z, 22, 0x8dffd8, 6, 0.9, -5, 1);
          fx?.ring(q, 3.6, 0xffd36a, 0.6);
        }
        return;
      }
      if (!m.gone) {
        m.gone = true;
        const fx = G.mobFx;
        if (E.form === 'vulture') wings.forEach(w => fx?.drop(w, { mode: 'leaf', life: 2.4, ground: 0.15 }));
        if (scarf) fx?.drop(scarf, { mode: 'leaf', life: 2.2 });
        if (hourglass) fx?.drop(hourglass, { vx: 0, vz: 0, vy: 3.5, life: 1.6 });
        if (lure) fx?.drop(lure, { life: 1.5 });
        if (disc) fx?.drop(disc, { vx: 0, vz: 0, vy: 5, life: 2.2, ground: 0.25 });
        if (E.form === 'scorpion') {
          const q = e.g.position;
          arms.forEach(a => fx?.drop(a, { life: 2.2, ground: 0.2 }));
          fx?.drop(tails[2], { life: 2.4, vy: 4, ground: 0.25 });
          fx?.puff(q.x, E.h * 0.35, q.z, 34, 0xe9b749, 7, 0.8, -9, 1.1);
          fx?.puff(q.x, E.h * 0.5, q.z, 16, 0x8dffd8, 5, 0.8, -5, 0.8);
          fx?.ring(q, 2.6, 0xffd36a, 0.55);
        } else if (E.form === 'sphinx') {
          ornaments.forEach(w => fx?.drop(w, { mode: 'leaf', life: 2.4, ground: 0.2 }));
          fx?.ring(e.g.position, 1.8, 0xffd36a, 0.45);
        }
      }
      return;
    }
    const c = e.desertCast,
      f = c ? Math.max(0, 1 - c.t / c.duration) : 0,
      a = Math.min(1, m.speed / 2),
      strike = (e.desertStrikeT || 0) / 0.4;
    inner.rotation.x = e.flash > 0 ? -0.08 : e.digging ? 0.1 : 0;
    inner.rotation.z = 0;
    inner.scale.y = scale * (e.desertTravel ? 0.08 : 1);
    inner.position.y = e.desertTravel ? -0.45 : baseY + Math.abs(Math.sin(m.phase)) * a * 0.045 * scale;
    legs.forEach((l, i) => (l.rotation.x = Math.sin(m.phase + (i % 2) * Math.PI) * a * 0.48));
    if (head) head.rotation.x = -f * 0.24 + strike * 0.3;
    arms.forEach((arm, i) => {
      arm.rotation.x = -f * 0.65 + strike * 0.85;
      arm.rotation.y = E.form === 'scorpion' ? (i ? 1 : -1) * (f * 0.55 - strike * 0.6) : 0;
    });
    if (shield) shield.rotation.y = e.guardOpenT > 0 ? -1.5 : 0;
    if (staff) staff.rotation.z = -f * 0.4;
    tails.forEach((tail, i) => {
      tail.rotation.y = Math.sin(m.phase * 0.55 - i * 0.5) * 0.12;
      tail.rotation.x = E.form === 'scorpion' ? f * 0.34 + strike * 0.5 : 0;
    });
    segments.forEach((s, i) => {
      s.position.copy(rest[i]);
      s.position.x += Math.sin(m.phase - i * 0.8) * a * 0.13;
      s.position.y += Math.sin(m.phase - i * 0.8) * a * 0.06;
    });
    wings.forEach((w, i) => (w.rotation.z = (i ? 1 : -1) * (Math.sin(G.t * 7) * 0.3 + f * 0.6)));
    if (E.form === 'vulture' && c) inner.position.y = 3 - Math.sin(f * Math.PI) * 1.3;
    if (E.form === 'scorpion') {
      plates.forEach(p => (p.visible = !e.desertAwakened));
      if (core) core.scale.y = e.desertAwakened ? 0.27 : 0.12;
    }
    if (core && !e.flash) core.material.emissiveIntensity = 0.45 + f * 0.45 + (e.desertAwakened ? 0.25 : 0);
    const fx = G.mobFx,
      q = e.g.position;
    if (E.form === 'fennec') {
      const run = Math.min(1, m.speed / 3);
      ears.forEach(
        (n, i) => (n.rotation.x = -run * 0.75 + (e.flash > 0 ? -0.5 : 0) + Math.sin(G.t * 3 + i * 2) * 0.05),
      );
      scarf.rotation.x = 0.5 - run * 0.75;
      scarf.rotation.y = Math.sin(G.t * (6 + run * 10)) * 0.3;
      if (run > 0.6 && Math.random() < dt * 9) fx?.puff(q.x, 0.15, q.z, 1, 0xe8cf9a, 0.8, 0.5, -1.5, 0.5);
    } else if (E.form === 'worm') {
      lure.rotation.x = Math.sin(G.t * 5) * 0.25;
      lure.rotation.z = Math.sin(G.t * 3.3) * 0.3;
      if (!e.flash) M.sun.emissiveIntensity = 0.7 + Math.sin(G.t * 6) * 0.35;
      if (e.desertTravel && Math.random() < dt * 22) fx?.puff(q.x, 0.2, q.z, 2, 0xd9b877, 2.2, 0.55, -6, 1);
      if (m.under && !e.desertTravel) {
        m.pop = 0.35;
        fx?.puff(q.x, 0.3, q.z, 18, 0xd9b877, 5, 0.7, -9, 1.2);
        fx?.ring(q, 1.4, 0xe9c98a, 0.35);
      }
      m.under = !!e.desertTravel;
      if (m.pop > 0) {
        m.pop -= dt;
        inner.scale.y = scale * (1 + Math.sin((m.pop / 0.35) * Math.PI) * 0.35);
      }
    } else if (E.form === 'guard') {
      if (!e.flash) M.sun.emissiveIntensity = 0.6 + Math.sin(G.t * 3) * 0.3 + (e.guardOpenT > 0 ? -0.5 : 0);
      if (e.guardOpenT > 0) inner.rotation.x = -0.22 + Math.sin(G.t * 30) * 0.03;
    } else if (E.form === 'priest') {
      hourglass.position.y = 1.15 + Math.sin(G.t * 2.2) * 0.07 + f * 0.25;
      hourglass.rotation.y = G.t * 0.8;
      hourglass.rotation.z = c ? f * Math.PI * 3 : 0;
      if (!e.flash) M.glass.emissiveIntensity = 0.45 + f * 1.6;
    } else if (E.form === 'vulture') {
      if (head) head.rotation.y = Math.sin(G.t * 1.3) * 0.5;
    } else if (E.form === 'scorpion' && m.boss) {
      animBoss(e, dt, f, strike, Math.min(1, m.speed / 0.7));
    } else if (E.form === 'scorpion') {
      const rage = e.desertAwakened ? 1 : 0,
        snap = Math.max(0, Math.sin(G.t * (2.4 + rage * 4))) ** 6;
      arms.forEach((arm, i) => {
        arm.rotation.y += (i ? -1 : 1) * snap * 0.35;
        arm.rotation.x += Math.sin(G.t * 1.7 + i * 2) * 0.08;
      });
      tails.forEach((tail, i) => (tail.rotation.x += Math.sin(G.t * (1.6 + rage * 2.4) - i * 0.5) * 0.06));
      disc.rotation.z = G.t * (0.6 + rage * 2.2 + f * 5);
      disc.position.y = 1.52 + Math.sin(G.t * 2) * 0.05 + rage * 0.25;
      disc.scale.setScalar(1 + rage * 0.3 + f * 0.25);
      stinger.scale.setScalar(1 + Math.sin(G.t * 5) * 0.14 + f * 0.6 + strike * 0.5);
      if (!e.flash) M.venom.emissiveIntensity = 0.7 + Math.sin(G.t * 5) * 0.3 + f * 1.2;
      if (fx && Math.random() < dt * (2.5 + rage * 5 + f * 14)) {
        stinger.getWorldPosition(tmp);
        fx.puff(tmp.x, tmp.y, tmp.z, 1, 0x8dffd8, 0.4, 0.9, -5, 0.1);
      }
      if (fx && rage && Math.random() < dt * 12) fx.puff(q.x, E.h * 0.3, q.z, 1, 0xffb040, 1.6, 0.6, 3, 0.9);
      if (rage && !m.raged) {
        fx?.ring(q, 2.4, 0xffb040, 0.5);
        fx?.puff(q.x, E.h * 0.35, q.z, 26, 0xe9b749, 7, 0.7, -8, 1);
      }
      m.raged = !!rage;
    } else if (E.form === 'sphinx') {
      disc.position.y = 2.75 + Math.sin(G.t * 1.8) * 0.08 + f * 0.45;
      disc.rotation.y = G.t * (0.9 + f * 6);
      disc.scale.setScalar(1 + f * 0.7);
      ornaments.forEach((w, i) => (w.rotation.z = (i ? -1 : 1) * (Math.sin(G.t * 1.6) * 0.08 + f * 0.5)));
      if (!e.flash) M.sun.emissiveIntensity = 0.6 + Math.sin(G.t * 3) * 0.2 + f * 1.6;
      if (fx && f > 0 && Math.random() < dt * 22) {
        disc.getWorldPosition(tmp);
        fx.puff(tmp.x, tmp.y, tmp.z, 1, 0xffd36a, 2.4, 0.45, 0, 0.2);
      }
    }
  };
  return m;
}
