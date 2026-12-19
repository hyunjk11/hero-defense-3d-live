// 5~10장 반응형 몬스터의 모델 (2026-12-13). 데이터: data/chapters/reactive.js
// 다른 5장 이후 몬스터처럼 기본 도형을 조립해 만든다 (모델 파일 없음). 색은 장(theme)에서, 모양은 form 에서.
// 능력 상태는 e.reactGlow (0~1: 충전·과열·분노 정도)와 e.cracked / e.scrap / e.packOn 으로 받는다.
import * as THREE from 'three';
import { G } from '../core/state.js';
import { mk, toon, shareGeo } from './toon.js';
import { P, emit } from './vfx.js';
import { dropBit } from './mob-bits.js';

const box = shareGeo(new THREE.BoxGeometry(1, 1, 1));
const orb = shareGeo(new THREE.SphereGeometry(1, 12, 9));
const rod = shareGeo(new THREE.CylinderGeometry(1, 1, 1, 10));
const cone = shareGeo(new THREE.ConeGeometry(1, 1, 6));
const gem = shareGeo(new THREE.OctahedronGeometry(1));
const hoop = shareGeo(new THREE.TorusGeometry(1, 0.09, 6, 24));
const disc = shareGeo(new THREE.RingGeometry(0.86, 1, 40));

// [몸, 어두운 부분, 갑주, 뼈·밝은 부분, 빛, 빛의 발광색]
const THEMES = {
  swamp: [0x6f8a4e, 0x39472f, 0x9bb866, 0xd9e2a8, 0xc8f06a, 0x4f7a1c],
  desert: [0xc79a55, 0x6b4a2c, 0xe3c27c, 0xf6e7c0, 0x6fd2e0, 0x1f6f7a],
  storm: [0x55789c, 0x2b3c55, 0x8fb7d6, 0xe6f2fa, 0x9be8ff, 0x2a7fa8],
  machine: [0x8a7560, 0x3f3833, 0xc98a45, 0xe9d9b8, 0xffb04a, 0x9a4a12],
  abyss: [0x5c487c, 0x27283f, 0x9b80bb, 0xd7c7e5, 0x83f1e0, 0x237967],
  citadel: [0x973e35, 0x492c31, 0xc46b46, 0xf1c997, 0xffb752, 0x9a3f12],
};

let twinN = 0;
const CALM = new THREE.Color(0xeadfce);
const RAGE = new THREE.Color(0xd82a1e);

export function makeReactiveEnemy(E) {
  const g = new THREE.Group();
  const inner = new THREE.Group();
  g.add(inner);
  const T = THEMES[E.theme] || THEMES.swamp;
  const mats = [];
  const mat = (color, emissive = 0) => {
    const m = toon(color, { emissive, emissiveIntensity: 0.5 });
    m.userData.e = m.emissive.clone();
    mats.push(m);
    return m;
  };
  const M = { body: mat(T[0]), dark: mat(T[1]), plate: mat(T[2]), bone: mat(T[3]), light: mat(T[4], T[5]) };
  const group = (parent, x = 0, y = 0, z = 0) => {
    const n = new THREE.Group();
    n.position.set(x, y, z);
    parent.add(n);
    return n;
  };
  const part = (parent, key, x, y, z, sx, sy = sx, sz = sx, geo = box) => {
    const n = mk(geo, M[key], x, y, z, parent, 0.012);
    n.scale.set(sx, sy, sz);
    return n;
  };
  const beam = (parent, a, b, r, key = 'bone') => {
    const v = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
    const mid = new THREE.Vector3(...a).addScaledVector(v, 0.5);
    const n = part(parent, key, mid.x, mid.y, mid.z, r, v.length(), r, rod);
    n.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize());
    return n;
  };
  const legs = [];
  const arms = [];
  const wings = [];
  const orbit = [];
  const tails = [];
  const shell = []; // 껍질이 깨지면 숨김
  const scraps = []; // 고철을 주울 때마다 하나씩 보임
  let head = null;
  let squash = null; // 통통 튀는 몸 (진흙·개구리·알)
  const stuck = []; // 몸에 박힌 것·들고 있는 것 (죽거나 놀라면 떨어짐)
  const bigEyes = [];
  let umbrella = null;
  let needle = null;
  let junk = null;
  let eggPack = null;
  let ribbon = null;
  let ringBase = null;
  let tuft = null;

  const eye = (parent, x, y, z, size = 0.1) => {
    part(parent, 'bone', x, y, z, size, size, size * 0.6, orb);
    part(parent, 'dark', x, y, z + size * 0.5, size * 0.5, size * 0.5, size * 0.3, orb);
  };
  const leg = (parent, side, z, height = 0.9, key = 'body') => {
    const n = group(parent, side * 0.3, height, z);
    legs.push(n);
    beam(n, [0, 0, 0], [side * 0.05, -height + 0.1, 0.05], 0.1, key);
    part(n, 'dark', side * 0.05, -height + 0.07, 0.12, 0.2, 0.13, 0.32);
    return n;
  };
  const arm = (parent, side, y, length = 0.7, key = 'body') => {
    const n = group(parent, side * 0.5, y, 0);
    arms.push(n);
    part(n, 'plate', 0, 0, 0, 0.2, 0.18, 0.22, orb);
    beam(n, [0, 0, 0], [side * 0.08, -length, 0.1], 0.09, key);
    return n;
  };
  const humanoid = (torso = 'body') => {
    leg(inner, -1, 0, 1);
    leg(inner, 1, 0, 1);
    part(inner, torso, 0, 1.4, 0, 0.66, 0.8, 0.44);
    arm(inner, -1, 1.75);
    arm(inner, 1, 1.75);
    head = group(inner, 0, 2.05, 0.04);
    part(head, 'body', 0, 0, 0, 0.3, 0.28, 0.28, orb);
    eye(head, -0.13, 0.04, 0.22, 0.07);
    eye(head, 0.13, 0.04, 0.22, 0.07);
  };
  const quadruped = (length = 0.7, height = 0.75) => {
    part(inner, 'body', 0, height + 0.15, 0, 0.36, 0.34, length, orb);
    for (const side of [-1, 1]) for (const z of [-length * 0.6, length * 0.6]) leg(inner, side, z, height);
    head = group(inner, 0, height + 0.35, length + 0.12);
    part(head, 'body', 0, 0, 0, 0.27, 0.24, 0.3, orb);
    part(head, 'plate', 0, -0.06, 0.28, 0.15, 0.12, 0.2, orb);
    eye(head, -0.15, 0.08, 0.2, 0.06);
    eye(head, 0.15, 0.08, 0.2, 0.06);
    const tail = group(inner, 0, height + 0.25, -length);
    tails.push(tail);
    beam(tail, [0, 0, 0], [0, 0.15, -0.55], 0.07, 'body');
  };

  const form = E.form;
  if (form === 'blob') {
    squash = group(inner, 0, 0, 0);
    part(squash, 'body', 0, 0.55, 0, 0.75, 0.55, 0.75, orb);
    part(squash, 'plate', 0.15, 0.95, -0.1, 0.42, 0.34, 0.42, orb);
    part(squash, 'dark', -0.3, 0.3, 0.35, 0.3, 0.2, 0.3, orb);
    part(squash, 'light', 0.32, 0.5, 0.5, 0.09, 0.09, 0.09, orb);
    eye(squash, -0.2, 0.75, 0.6, 0.12);
    eye(squash, 0.2, 0.75, 0.6, 0.12);
  } else if (form === 'frog') {
    squash = group(inner, 0, 0, 0);
    part(squash, 'body', 0, 0.55, 0, 0.6, 0.42, 0.7, orb);
    part(squash, 'bone', 0, 0.42, 0.25, 0.48, 0.3, 0.5, orb);
    for (const side of [-1, 1]) {
      part(squash, 'body', side * 0.28, 0.95, 0.3, 0.24, 0.24, 0.24, orb);
      const eg = group(squash, side * 0.28, 1.02, 0.44);
      bigEyes.push(eg);
      eye(eg, 0, 0, 0, 0.19);
      const back = group(inner, side * 0.5, 0.4, -0.35);
      legs.push(back);
      beam(back, [0, 0, 0], [side * 0.25, 0.15, -0.2], 0.12, 'body');
      beam(back, [side * 0.25, 0.15, -0.2], [side * 0.2, -0.35, 0.2], 0.08, 'plate');
      const front = group(inner, side * 0.42, 0.4, 0.4);
      legs.push(front);
      beam(front, [0, 0, 0], [side * 0.1, -0.35, 0.12], 0.07, 'plate');
    }
  } else if (form === 'jackal') {
    quadruped(0.6, 0.7);
    for (const side of [-1, 1]) part(head, 'plate', side * 0.14, 0.32, -0.05, 0.09, 0.4, 0.06, cone);
    part(inner, 'bone', 0, 0.72, 0.1, 0.24, 0.16, 0.5, orb);
  } else if (form === 'thief') {
    humanoid('dark');
    part(head, 'dark', 0, 0.2, -0.05, 0.36, 0.5, 0.36, cone);
    part(head, 'plate', 0, -0.1, 0.2, 0.26, 0.12, 0.1);
    const cape = part(inner, 'plate', 0, 1.25, -0.28, 0.62, 1.1, 0.06);
    cape.rotation.x = 0.18;
    beam(arms[1], [0.08, -0.7, 0.1], [0.08, -0.7, 0.7], 0.035);
    part(arms[1], 'light', 0.08, -0.7, 0.75, 0.05, 0.05, 0.12, gem);
  } else if (form === 'beast') {
    quadruped(0.85, 0.85);
    for (let i = 0; i < 4; i++) {
      const spike = part(inner, 'light', 0, 1.42 - i * 0.03, 0.55 - i * 0.38, 0.11, 0.5 - i * 0.05, 0.11, cone);
      orbit.push(spike);
    }
    for (const side of [-1, 1]) part(head, 'bone', side * 0.2, 0.25, 0, 0.06, 0.4, 0.06, cone).rotation.z = -side * 0.5;
    part(inner, 'plate', 0, 1.05, 0.5, 0.4, 0.3, 0.4, orb);
  } else if (form === 'crab') {
    part(inner, 'body', 0, 0.55, 0, 0.75, 0.3, 0.55, orb);
    for (const side of [-1, 1]) {
      for (const z of [-0.3, 0, 0.3]) {
        const n = group(inner, side * 0.6, 0.5, z);
        legs.push(n);
        beam(n, [0, 0, 0], [side * 0.4, 0.15, 0], 0.05, 'plate');
        beam(n, [side * 0.4, 0.15, 0], [side * 0.5, -0.45, 0.05], 0.04, 'plate');
      }
      const claw = group(inner, side * 0.55, 0.65, 0.45);
      arms.push(claw);
      beam(claw, [0, 0, 0], [side * 0.25, 0.1, 0.35], 0.09, 'body');
      part(claw, 'plate', side * 0.3, 0.15, 0.55, 0.22, 0.18, 0.28, orb);
      eye(inner, side * 0.18, 0.92, 0.42, 0.08);
      beam(inner, [side * 0.18, 0.6, 0.4], [side * 0.18, 0.9, 0.42], 0.03, 'body');
    }
    M.cloud = mat(0x6b7388);
    shell.push(part(inner, 'cloud', 0, 0.85, -0.05, 0.7, 0.42, 0.55, orb));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      shell.push(part(inner, 'light', Math.sin(a) * 0.4, 1.2, Math.cos(a) * 0.3 - 0.05, 0.09, 0.34, 0.09, cone));
    }
  } else if (form === 'boiler') {
    leg(inner, -1, 0, 0.75, 'dark');
    leg(inner, 1, 0, 0.75, 'dark');
    part(inner, 'body', 0, 1.25, 0, 0.5, 0.95, 0.5, rod);
    part(inner, 'plate', 0, 1.25, 0, 0.53, 0.1, 0.53, rod);
    part(inner, 'plate', 0, 0.9, 0, 0.53, 0.07, 0.53, rod);
    const furnace = part(inner, 'light', 0, 1.2, 0.47, 0.22, 0.22, 0.08, orb);
    orbit.push(furnace);
    part(inner, 'dark', -0.22, 2.0, -0.12, 0.11, 0.55, 0.11, rod);
    part(inner, 'dark', -0.22, 2.3, -0.12, 0.16, 0.08, 0.16, rod);
    arm(inner, -1, 1.5, 0.6, 'dark');
    arm(inner, 1, 1.5, 0.6, 'dark');
    head = group(inner, 0.08, 1.9, 0.1);
    part(head, 'plate', 0, 0, 0, 0.26, 0.2, 0.26, orb);
    part(head, 'light', 0, 0, 0.22, 0.2, 0.05, 0.06);
  } else if (form === 'scavenger') {
    humanoid('body');
    part(inner, 'dark', 0, 1.45, -0.38, 0.6, 0.75, 0.36);
    part(head, 'plate', 0, 0.16, 0, 0.33, 0.14, 0.33, rod);
    part(head, 'light', 0, 0.02, 0.24, 0.24, 0.07, 0.05);
    beam(arms[1], [0.08, -0.7, 0.1], [0.08, -0.25, 0.65], 0.04);
    part(arms[1], 'plate', 0.08, -0.2, 0.72, 0.2, 0.08, 0.2, rod);
    for (let i = 0; i < 5; i++) {
      const plate = part(inner, 'plate', (i - 2) * 0.17, 1.5 + (i % 2) * 0.14, 0.26, 0.2, 0.26, 0.06, gem);
      plate.visible = false;
      scraps.push(plate);
    }
  } else if (form === 'echo') {
    part(inner, 'body', 0, 1.25, 0, 0.42, 0.85, 0.42, gem);
    part(inner, 'light', 0, 1.25, 0, 0.2, 0.45, 0.2, gem);
    part(inner, 'dark', 0, 0.25, 0, 0.3, 0.25, 0.3, cone).rotation.x = Math.PI;
    for (let i = 0; i < 2; i++) {
      const ring = part(inner, 'plate', 0, 1.25, 0, 0.8 + i * 0.25, 0.8 + i * 0.25, 0.7, hoop);
      ring.rotation.x = Math.PI / 2 + (i ? 0.5 : -0.4);
      orbit.push(ring);
    }
    head = group(inner, 0, 2.3, 0);
    part(head, 'bone', 0, 0, 0, 0.16, 0.22, 0.16, gem);
  } else if (form === 'twin') {
    humanoid('dark');
    part(head, 'bone', -0.08, 0, 0.16, 0.2, 0.3, 0.16, orb);
    part(head, 'light', 0.14, 0.04, 0.24, 0.07, 0.07, 0.05, orb);
    part(inner, 'light', 0, 1.45, 0.24, 0.12, 0.2, 0.06, gem);
    for (const side of [-1, 1])
      part(arms[side < 0 ? 0 : 1], 'bone', side * 0.08, -0.85, 0.12, 0.05, 0.4, 0.05, cone).rotation.x = Math.PI;
  } else if (form === 'berserker') {
    humanoid('body');
    part(inner, 'plate', 0, 1.5, 0.24, 0.6, 0.5, 0.1, gem);
    for (const side of [-1, 1]) {
      part(head, 'bone', side * 0.24, 0.3, 0, 0.07, 0.45, 0.07, cone).rotation.z = -side * 0.45;
      const a = arms[side < 0 ? 0 : 1];
      beam(a, [side * 0.08, -0.7, 0.1], [side * 0.08, -0.1, 0.5], 0.04);
      part(a, 'plate', side * 0.08, -0.02, 0.6, 0.06, 0.4, 0.3, gem);
    }
    part(inner, 'light', 0, 1.5, 0.31, 0.1, 0.16, 0.05, gem);
  } else if (form === 'keeper') {
    humanoid('body');
    part(head, 'plate', 0, 0.2, 0, 0.3, 0.16, 0.3, cone);
    const pack = (eggPack = group(inner, 0, 1.55, -0.42));
    part(pack, 'dark', 0, -0.25, 0, 0.42, 0.12, 0.42, rod);
    part(pack, 'bone', 0, 0.12, 0, 0.3, 0.42, 0.3, orb);
    part(pack, 'light', 0.12, 0.2, 0.22, 0.07, 0.12, 0.05, gem);
    beam(arms[0], [-0.08, -0.7, 0.1], [-0.08, 0.9, 0.2], 0.04);
    part(arms[0], 'plate', -0.08, 1.05, 0.2, 0.1, 0.34, 0.1, cone);
  } else if (form === 'egg') {
    squash = group(inner, 0, 0, 0);
    part(squash, 'bone', 0, 0.6, 0, 0.42, 0.6, 0.42, orb);
    part(squash, 'plate', 0, 0.3, 0, 0.44, 0.3, 0.44, orb);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const crack = part(
        squash,
        'light',
        Math.sin(a) * 0.36,
        0.65 + (i % 2) * 0.2,
        Math.cos(a) * 0.36,
        0.04,
        0.3,
        0.04,
      );
      crack.rotation.z = (i % 2 ? 1 : -1) * 0.5;
      orbit.push(crack);
    }
    part(inner, 'dark', 0, 0.06, 0, 0.6, 0.06, 0.6, rod);
  } else if (form === 'whelp') {
    part(inner, 'body', 0, 0.6, 0, 0.26, 0.28, 0.45, orb);
    leg(inner, -1, -0.05, 0.5);
    leg(inner, 1, -0.05, 0.5);
    head = group(inner, 0, 0.95, 0.42);
    part(head, 'body', 0, 0, 0, 0.24, 0.22, 0.28, orb);
    part(head, 'plate', 0, -0.05, 0.25, 0.13, 0.1, 0.18, orb);
    eye(head, -0.14, 0.08, 0.16, 0.08);
    eye(head, 0.14, 0.08, 0.16, 0.08);
    for (const side of [-1, 1]) {
      part(head, 'bone', side * 0.12, 0.25, -0.05, 0.04, 0.2, 0.04, cone);
      const wing = group(inner, side * 0.22, 0.85, -0.05);
      wings.push(wing);
      part(wing, 'plate', side * 0.3, 0.1, 0, 0.5, 0.04, 0.3);
    }
    const tail = group(inner, 0, 0.55, -0.4);
    tails.push(tail);
    beam(tail, [0, 0, 0], [0, 0.05, -0.5], 0.06, 'body');
  }

  // 높이를 데이터의 h 에 맞춘다
  inner.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(inner);
  const scale = E.h / Math.max(0.1, bounds.max.y - bounds.min.y);
  inner.scale.setScalar(scale);
  const y0 = -bounds.min.y * scale;
  inner.position.y = y0;

  // ---- 개성 (2026-12-19): 높이를 잰 뒤에 붙여 몸 크기는 그대로 ----
  if (form === 'blob') {
    M.body.color.setHex(0x7a5a3c);
    M.plate.color.setHex(0x93704a);
    M.dark.color.setHex(0x4a3626);
    M.leaf = mat(0x5fbf4a);
    M.petal = mat(0xff9ed0);
    M.twig = mat(0x4f3a26);
    const a = group(squash, 0, 0, 0);
    beam(a, [-0.5, 0.7, 0.1], [-0.95, 1.05, 0.0], 0.05, 'bone');
    part(a, 'bone', -0.97, 1.07, 0.04, 0.08, 0.08, 0.08, orb);
    part(a, 'bone', -0.93, 1.1, -0.05, 0.08, 0.08, 0.08, orb);
    stuck.push(a);
    const b = group(squash, 0, 0, 0);
    beam(b, [0.35, 0.9, -0.35], [0.7, 1.5, -0.6], 0.045, 'twig');
    beam(b, [0.55, 1.25, -0.5], [0.8, 1.3, -0.35], 0.03, 'twig');
    stuck.push(b);
    if (!E.small) {
      const c = group(squash, 0.12, 1.3, -0.08);
      c.rotation.z = -0.18;
      part(c, 'leaf', 0, 0, 0, 0.5, 0.035, 0.5, rod);
      part(c, 'body', 0.3, 0.01, 0.3, 0.16, 0.04, 0.16, rod);
      for (let i = 0; i < 5; i++)
        part(
          c,
          'petal',
          -0.12 + Math.cos(i * 1.257) * 0.1,
          0.07,
          0.05 + Math.sin(i * 1.257) * 0.1,
          0.08,
          0.04,
          0.08,
          orb,
        );
      part(c, 'light', -0.12, 0.1, 0.05, 0.055, 0.055, 0.055, orb);
      stuck.push(c);
    }
  } else if (form === 'echo') {
    M.body.color.setHex(0xb8c4dc);
    M.plate.color.setHex(0x4fd6c9);
    M.bone.color.setHex(0xffffff);
    ringBase = orbit.map(n => n.scale.clone());
  } else if (form === 'twin') {
    const pink = twinN++ % 2 === 0;
    M.dark.color.setHex(0x14141c);
    M.bone.color.setHex(0xffffff);
    M.light.color.setHex(pink ? 0xff5fa8 : 0x5fd0ff);
    M.light.emissive.setHex(pink ? 0x8a1c50 : 0x1c5c8a);
    M.light.userData.e.copy(M.light.emissive);
    ribbon = group(inner, 0, 1.82, -0.2);
    for (const x of [-0.1, 0.1]) part(ribbon, 'light', x, -0.02, -0.38, 0.09, 0.025, 0.7);
    part(inner, 'light', 0, 1.84, 0, 0.36, 0.09, 0.3, orb);
  } else if (form === 'berserker') {
    M.body.color.copy(CALM);
    M.plate.color.setHex(0x5a3a2e);
  } else if (form === 'keeper') {
    M.body.color.setHex(0x3a6fd8);
    M.plate.color.setHex(0xe0c65a);
    M.bone.color.setHex(0xfbf6e6);
    part(eggPack, 'plate', 0, -0.12, 0, 0.36, 0.36, 0.9, hoop).rotation.x = Math.PI / 2;
    for (const [x, y, z] of [
      [-0.16, 0.3, 0.2],
      [0.2, 0.02, 0.21],
      [-0.05, 0.42, -0.14],
    ])
      part(eggPack, 'light', x, y, z, 0.05, 0.05, 0.03, orb);
  } else if (form === 'egg') {
    // 용알: 점박이 크림색 알, 나뭇가지 둥지, 금 간 틈으로 새는 불빛
    M.bone.color.setHex(0xfff3d6);
    M.plate.color.setHex(0xf0a050);
    M.spot = mat(0xe0503a);
    M.twig = mat(0x8a6038);
    for (let i = 0; i < 6; i++) {
      const a = i * 1.047 + 0.3,
        yy = 0.42 + (i % 3) * 0.22,
        r = 0.42 * Math.sqrt(Math.max(0.1, 1 - ((yy - 0.6) / 0.6) ** 2));
      part(squash, 'spot', Math.sin(a) * r, yy, Math.cos(a) * r, 0.085, 0.085, 0.05, orb);
    }
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9;
      beam(
        inner,
        [Math.sin(a) * 0.6, 0.1, Math.cos(a) * 0.6],
        [Math.sin(a + 1.2) * 0.62, 0.2, Math.cos(a + 1.2) * 0.62],
        0.04,
        'twig',
      );
    }
  } else if (form === 'whelp') {
    // 새끼룡: 주황 몸, 노란 배와 날개, 꼬리 끝 불씨
    M.body.color.setHex(0xff7a3a);
    M.plate.color.setHex(0xffd24a);
    tuft = group(tails[0], 0, 0.07, -0.52);
    part(tuft, 'light', 0, 0.1, 0, 0.09, 0.24, 0.09, cone);
  } else if (form === 'boiler') {
    M.body.color.setHex(0x3f8f86);
    M.plate.color.setHex(0xd98b3a);
    const dial = group(inner, 0.26, 1.62, 0.44);
    dial.rotation.y = 0.5;
    part(dial, 'bone', 0, 0, 0, 0.16, 0.16, 0.03, orb);
    needle = group(dial, 0, 0, 0.035);
    part(needle, 'dark', 0, 0.06, 0, 0.025, 0.13, 0.02);
    needle.rotation.z = 1.2;
  } else if (form === 'scavenger') {
    M.body.color.setHex(0x6a8f3a);
    M.dark.color.setHex(0x4a3a2a);
    M.magnet = mat(0xe0352b);
    junk = group(inner, 0, 1.85, -0.4);
    part(junk, 'plate', -0.18, 0.12, 0, 0.2, 0.05, 0.2, rod).rotation.z = 0.9;
    beam(junk, [0.1, -0.1, 0], [0.3, 0.5, 0.05], 0.05, 'bone');
    beam(junk, [0.0, -0.1, 0.1], [-0.05, 0.38, 0.12], 0.035, 'light');
    part(junk, 'plate', 0.05, 0.2, -0.12, 0.13, 0.13, 0.13, gem);
    stuck.push(junk);
    for (const x of [-0.1, 0.1]) {
      part(arms[1], 'magnet', 0.08 + x, -0.1, 0.72, 0.07, 0.2, 0.08);
      part(arms[1], 'bone', 0.08 + x, 0.03, 0.72, 0.07, 0.06, 0.08);
    }
  } else if (form === 'beast') {
    M.body.color.setHex(0x3b3f6e);
    M.plate.color.setHex(0x6268b8);
    M.light.color.setHex(0xfff07a);
    M.light.emissive.setHex(0x8a7a10);
    M.light.userData.e.setHex(0x8a7a10);
  } else if (form === 'crab') {
    M.body.color.setHex(0xe2604f);
    M.plate.color.setHex(0xf59a78);
  } else if (form === 'jackal') {
    M.body.color.setHex(0x2b2b38);
    M.dark.color.setHex(0x15151c);
    M.plate.color.setHex(0xe9b749);
    M.bone.color.setHex(0xe9b749);
    part(inner, 'light', 0, 0.98, 0.62, 0.3, 0.09, 0.3, hoop).rotation.x = Math.PI / 2;
    part(inner, 'light', 0, 0.82, 0.78, 0.07, 0.1, 0.05, gem);
    part(tails[0], 'plate', 0, 0.17, -0.6, 0.1, 0.1, 0.14, orb);
  } else if (form === 'thief') {
    M.dark.color.setHex(0x1f6f78);
    M.turban = mat(0xf5f1e6);
    M.feather = mat(0xe0453a);
    part(head, 'turban', 0, 0.2, -0.02, 0.4, 0.22, 0.4, orb);
    part(head, 'turban', 0.1, 0.36, -0.04, 0.26, 0.16, 0.26, orb);
    part(head, 'light', 0, 0.22, 0.36, 0.08, 0.1, 0.05, gem);
    part(head, 'feather', 0.02, 0.6, 0.2, 0.05, 0.4, 0.1, cone);
    umbrella = group(inner, 0, 1.75, -0.22);
    for (const x of [-0.12, 0.12]) part(umbrella, 'turban', x, -0.05, -0.4, 0.1, 0.025, 0.75);
  } else if (form === 'frog') {
    M.body.color.setHex(0x9be03a);
    M.plate.color.setHex(0x6fbf2e);
    M.bone.color.setHex(0xf6f3c8);
    M.dark.color.setHex(0x23331f);
    M.leaf = mat(0x3fa24a);
    M.twig = mat(0x7dc24a);
    umbrella = group(squash, 0.05, 0.75, -0.25);
    umbrella.rotation.x = -0.22;
    beam(umbrella, [0, 0, 0], [0, 0.95, 0], 0.035, 'twig');
    part(umbrella, 'leaf', 0, 0.97, 0, 0.72, 0.04, 0.72, rod);
    part(umbrella, 'twig', 0, 1.0, 0, 0.12, 0.025, 0.12, rod);
  }

  // 무리 고리 (자칼)
  let packRing = null;
  if (E.ab?.pack) {
    packRing = new THREE.Mesh(
      disc,
      new THREE.MeshBasicMaterial({
        color: T[4],
        transparent: true,
        opacity: 0.8,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    packRing.rotation.x = -Math.PI / 2;
    packRing.position.y = 0.08;
    packRing.scale.setScalar(E.h * 0.55);
    packRing.visible = false;
    g.add(packRing);
    mats.push(packRing.material);
  }

  const m = {
    g,
    inner,
    mats,
    legs,
    arms,
    wings,
    proc: 'react',
    form,
    mixer: null,
    acts: null,
    phase: Math.random() * 6,
    speed: 0,
    iceParts: shell,
    iceMat: null,
  };
  m.anim = (e, dt) => {
    const last = (m.last ||= e.g.position.clone());
    const v = dt ? Math.min(8, e.g.position.distanceTo(last) / dt) : 0;
    last.copy(e.g.position);
    m.speed += (v - m.speed) * Math.min(1, dt * 8);
    m.phase += dt * (2 + m.speed * 3);
    if (e.dying !== undefined) {
      inner.rotation.z = Math.min(1, (1.6 - e.dying) / 0.8) * 0.8;
      if (!m.gone) {
        m.gone = true;
        stuck.forEach((n, i) => dropBit(n, { vx: (i - 1) * 2.4, vy: 4 + i * 0.6, life: 1.6 }));
        if (umbrella && !m.dropped) dropBit(umbrella, { mode: 'leaf', life: 2.2 });
        const q = e.g.position;
        if (form === 'egg') emit(P, q.x, E.h * 0.5, q.z, 16, 0xfff3d6, 4, 0.7, -10, 0.5);
        if (form === 'whelp') emit(P, q.x, E.h * 0.6, q.z, 10, 0xff8a2a, 3, 0.5, -3, 0.4);
      }
      return;
    }
    const walk = Math.min(1, m.speed / 2);
    const glow = Math.max(0, Math.min(1, e.reactGlow || 0));
    const swing = Math.sin(m.phase);
    inner.position.y = y0 + Math.abs(swing) * walk * 0.03 * scale;
    inner.rotation.x = e.flash > 0 ? -0.05 : 0;
    legs.forEach((n, i) => (n.rotation.x = Math.sin(m.phase + (i % 2) * Math.PI) * walk * 0.45));
    arms.forEach((n, i) => (n.rotation.x = Math.sin(m.phase + ((i + 1) % 2) * Math.PI) * walk * 0.35 - glow * 0.3));
    wings.forEach((n, i) => (n.rotation.z = (i % 2 ? -1 : 1) * (0.3 + Math.sin(G.t * 9) * 0.35)));
    tails.forEach(n => (n.rotation.y = swing * 0.3));
    if (head) head.rotation.y = swing * walk * 0.08;
    if (squash) {
      const s =
        form === 'egg'
          ? 1 + Math.sin(G.t * (6 + glow * 20)) * 0.04 * (0.3 + glow)
          : form === 'blob'
            ? 1 + swing * walk * 0.15 + Math.sin(G.t * 5 + m.phase) * 0.04
            : 1 + swing * walk * 0.08;
      squash.scale.set(2 - s, s, 2 - s);
      if (form === 'egg') squash.rotation.z = Math.sin(G.t * (8 + glow * 24)) * 0.06 * glow;
    }
    if (form === 'blob' && walk > 0.3 && Math.random() < dt * 6)
      emit(P, e.g.position.x, 0.12, e.g.position.z, 1, 0x5a4230, 0.5, 0.8, -2, 0.6);
    if (form === 'echo') {
      const k = glow > 0 ? 1 + Math.abs(Math.sin(G.t * 9)) * 0.7 : 1 + Math.sin(G.t * 2 + m.phase) * 0.04;
      orbit.forEach((n, i) => n.scale.copy(ringBase[i]).multiplyScalar(k));
      inner.position.y = y0 + (0.12 + Math.sin(G.t * 2.4 + m.phase) * 0.08) * scale;
      inner.rotation.y += dt * (0.6 + glow * 9);
    }
    if (form === 'twin') {
      ribbon.rotation.x = 0.6 - walk * 0.55 - glow * 0.3;
      ribbon.rotation.y = Math.sin(G.t * (6 + glow * 16)) * (0.3 + glow * 0.5);
      if (glow > 0.5 && Math.random() < dt * 16)
        emit(P, e.g.position.x, E.h * 0.9, e.g.position.z, 1, 0xff4a3a, 1.6, 0.4, 2, 0.5);
    }
    if (form === 'berserker') {
      M.body.color.copy(CALM).lerp(RAGE, glow);
      inner.rotation.z = glow > 0.5 ? Math.sin(G.t * 34) * 0.035 : 0;
      if (glow > 0.45 && Math.random() < dt * 24 * glow)
        emit(P, e.g.position.x, E.h, e.g.position.z, 1, 0xffd0c0, 0.6, 0.6, 2.4, 0.5);
    }
    if (form === 'egg') {
      squash.rotation.x = Math.sin(G.t * 2.1 + m.phase) * 0.05;
      if (Math.random() < dt * (1.5 + glow * 20))
        emit(P, e.g.position.x, E.h * 0.7, e.g.position.z, 1, 0xffb040, 0.6, 0.6, 1.8, 0.3);
    }
    if (form === 'whelp') {
      const hic = Math.max(0, Math.sin(G.t * 2.4 + m.phase * 0.1)) ** 24;
      inner.position.y += Math.abs(Math.sin(m.phase * 1.5)) * walk * 0.14 * scale;
      wings.forEach((n, i) => (n.rotation.z = (i ? -1 : 1) * (0.2 + Math.sin(G.t * 22) * 0.5)));
      if (head) head.rotation.x = -hic * 0.5;
      tuft.scale.setScalar(1 + Math.sin(G.t * 19) * 0.25 + hic);
      if (hic > 0.6 && Math.random() < dt * 40)
        emit(
          P,
          e.g.position.x,
          E.h * 0.85,
          e.g.position.z,
          1,
          Math.random() < 0.6 ? 0xff8a2a : 0xffd24a,
          1.6,
          0.35,
          1.5,
          0.15,
        );
    }
    if (form === 'keeper') {
      eggPack.rotation.z = Math.sin(m.phase) * 0.13 * (0.3 + walk);
      eggPack.rotation.x = Math.sin(G.t * 9) * 0.05 + (e.flash > 0 ? 0.3 : 0);
      if (head) head.rotation.y = Math.max(0, Math.sin(G.t * 0.9 + m.phase)) ** 8 * 1.1;
    }
    if (form === 'boiler') {
      needle.rotation.z = 1.2 - glow * 2.4 + (glow > 0.5 ? Math.sin(G.t * 40) * 0.15 : 0);
      head.position.y = 1.9 + Math.abs(Math.sin(G.t * (6 + glow * 22))) * (0.02 + glow * 0.1);
      inner.rotation.z = Math.sin(G.t * 45) * 0.04 * glow;
      if (Math.random() < dt * (3 + glow * 26))
        emit(P, e.g.position.x - 0.2 * scale, E.h * 1.02, e.g.position.z, 1, 0xf4f4f4, 0.5, 0.8, 2.2, 0.25);
    }
    if (form === 'scavenger') {
      junk.rotation.z = Math.sin(m.phase) * 0.16 * (0.3 + walk);
      junk.position.y = 1.85 + Math.abs(swing) * walk * 0.07;
      if (!(e.flash > 0)) M.magnet.emissive.setHex(glow > 0 && Math.sin(G.t * 8) > 0.6 ? 0x7a1208 : 0);
    }
    if (form === 'beast') {
      orbit.forEach((n, i) => {
        n.scale.y = (0.5 - i * 0.05) * (1 + glow * 0.9 + (glow > 0.5 ? Math.sin(G.t * 30 + i) * 0.12 : 0));
      });
      if (glow > 0.3 && Math.random() < dt * 30 * glow)
        emit(P, e.g.position.x, E.h * 0.85, e.g.position.z, 1, 0xfff07a, 2.5, 0.25, -2, 0.7);
      inner.rotation.z = glow > 0.6 ? Math.sin(G.t * 40) * 0.03 : 0;
    }
    if (form === 'crab') {
      if (e.cracked && !m.shed) {
        m.shed = true;
        shell.forEach((n, i) => dropBit(n, { vx: (i % 2 ? 1 : -1) * (1 + i * 0.4), vy: 4.5, life: 1.6 }));
      }
      const bare = e.cracked ? 1 : 0;
      inner.rotation.y = bare * 1.35;
      if (bare) legs.forEach((n, i) => (n.rotation.x = Math.sin(G.t * 26 + (i % 2) * Math.PI) * 0.5));
      arms.forEach((n, i) => (n.rotation.x = bare ? -0.9 + Math.sin(G.t * 20 + i * 3) * 0.2 : -glow * 0.3));
    }
    if (form === 'jackal') {
      head.rotation.x = e.packOn ? -0.45 + Math.sin(G.t * 9) * 0.05 : 0;
      tails.forEach(n => (n.rotation.x = e.packOn ? 0.7 : walk * 0.3));
    }
    if (form === 'thief') {
      const ghost = e.phaseT > 0;
      umbrella.rotation.x = 0.55 - walk * 0.5 + (ghost ? -0.5 : 0);
      umbrella.rotation.y = Math.sin(G.t * (ghost ? 22 : 7)) * (ghost ? 0.7 : 0.3);
      inner.position.x = ghost ? Math.sin(G.t * 31) * 0.07 : 0;
      if (ghost && Math.random() < dt * 14)
        emit(P, e.g.position.x, E.h * 0.6, e.g.position.z, 1, 0x9ff0ea, 0.8, 0.5, 1.5, 0.7);
    }
    if (form === 'frog') {
      const scared = e.panicT > 0;
      bigEyes.forEach(n =>
        n.scale.setScalar(scared ? 1.6 : 1 + Math.max(0, Math.sin(G.t * 1.7 + m.phase)) ** 20 * -0.7),
      );
      if (scared && !m.dropped) {
        m.dropped = true;
        dropBit(umbrella, { mode: 'leaf', life: 2.4 });
      }
      inner.position.y = y0 + Math.abs(Math.sin(scared ? G.t * 13 : m.phase)) * (scared ? 0.5 : walk * 0.2) * scale;
      if (umbrella && !m.dropped) umbrella.rotation.z = Math.sin(m.phase * 0.5) * 0.12;
    }
    if (form === 'echo') orbit.forEach((n, i) => (n.rotation.z += dt * (i ? -1.1 : 0.8) * (1 + glow * 4)));
    if (!(e.flash > 0)) M.light.emissiveIntensity = 0.5 + glow * 1.6 + (glow > 0.6 ? Math.sin(G.t * 18) * 0.3 : 0);
    if (scraps.length) scraps.forEach((n, i) => (n.visible = i < (e.scrap || 0)));
    if (packRing) packRing.visible = !!e.packOn;
  };
  return m;
}
