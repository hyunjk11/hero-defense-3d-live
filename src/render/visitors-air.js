// 특별한 손님 (하늘): 붉은 비룡 · 불사조 · 별하늘 고래. 앞 = +z. anim(e, dt) 은 monsters/ai.js 가 매 프레임 부른다.
// 행동(monsters/visitors.js)이 e.vis 에 넣는 값: mouth · egg · hatch
import * as THREE from 'three';
import { G } from '../core/state.js';
import { CONE, GEM, ORB, damp, kit, loft, once, sheet } from './visitor-kit.js';

// 높이·선회 기울기. 조준 높이는 inner.position.y 를 쓴다 (world/towers.js enemyAim)
function hover(e, inner, dt, S, y, bob = 0.3) {
  const yaw = e.g.rotation.y,
    d = yaw - (S.yaw ?? yaw),
    turn = Math.atan2(Math.sin(d), Math.cos(d)) / Math.max(dt, 1e-3);
  S.yaw = yaw;
  S.t = (S.t || 0) + dt;
  S.bank = damp(S.bank || 0, Math.max(-0.6, Math.min(0.6, -turn * 0.35)), 3, dt);
  if (e.dying !== undefined) return;
  S.y = damp(S.y ?? y + 4, y, 2.2, dt);
  inner.position.y = S.y + Math.sin(S.t * 2) * bob;
  inner.rotation.z = S.bank;
}

// ---------- 붉은 비룡 ----------
export function makeRedDragon() {
  const K = kit(),
    { inner, part, group, bar } = K;
  const skin = K.body(),
    red = K.mat(0xc8303a),
    deep = K.mat(0x7a1a2c),
    cream = K.mat(0xffe0a8),
    horn = K.mat(0xf4e8d0),
    web = K.mat(0xff9a4a, { emissive: 0x5a1a00, emissiveIntensity: 0.6, side: THREE.DoubleSide }),
    fire = K.lit(0xffb03a, 1.6);
  const b = group(inner);
  const torso = once('drBody', () =>
    loft(
      [
        [-1.75, 0.05, 0.22, 0.2],
        [-1.2, 0, 0.48, 0.46],
        [-0.5, -0.05, 0.72, 0.7],
        [0.25, 0, 0.85, 0.86],
        [0.85, 0.12, 0.66, 0.7],
        [1.3, 0.35, 0.42, 0.44],
      ],
      0xc8303a,
      0xffe0a8,
      -0.4,
    ),
  );
  part(b, skin, 0, 0, 0, 1, 1, 1, torso, 0.035);
  for (let i = 0; i < 6; i++) {
    const k = Math.abs(i - 2);
    part(b, deep, 0, 0.82 - k * 0.09, 0.75 - i * 0.42, 0.09, 0.4 - k * 0.04, 0.17, CONE, 0.02).rotation.x = -0.5;
  }
  // 목 (마디) + 머리
  const neck = [];
  let at = group(b, 0, 0.35, 1.15);
  for (let i = 0; i < 4; i++) {
    const r = 0.42 - i * 0.045;
    part(at, red, 0, 0, 0.18, r, r, 0.42, ORB, 0.03);
    part(at, cream, 0, -r * 0.42, 0.2, r * 0.72, r * 0.7, 0.36, ORB, 0);
    part(at, deep, 0, r + 0.08, 0.1, 0.07, 0.26, 0.13, CONE, 0.015).rotation.x = -0.5;
    neck.push(at);
    at = group(at, 0, 0, 0.46);
  }
  const head = at;
  part(head, red, 0, 0.06, 0.18, 0.46, 0.4, 0.5, ORB, 0.035);
  part(head, red, 0, 0.02, 0.72, 0.31, 0.21, 0.55, ORB, 0.03);
  for (const k of [-1, 1]) {
    part(head, deep, k * 0.14, 0.2, 1.12, 0.07, 0.06, 0.08, ORB, 0.01);
    bar(head, horn, [k * 0.26, 0.32, 0], [k * 0.42, 0.66, -0.5], 0.13);
    bar(head, horn, [k * 0.42, 0.66, -0.5], [k * 0.4, 0.86, -1.15], 0.13, CONE);
    bar(head, horn, [k * 0.42, 0.02, 0.05], [k * 0.75, 0.08, -0.35], 0.1, CONE);
    part(head, deep, k * 0.28, 0.33, 0.36, 0.19, 0.08, 0.26, ORB, 0.015).rotation.z = -k * 0.4;
    for (let i = 0; i < 3; i++) {
      const x = k * (0.23 - i * 0.03),
        z = 0.6 + i * 0.22;
      bar(head, horn, [x, -0.06, z], [x * 0.9, -0.24, z + 0.02], 0.045, CONE);
    }
  }
  K.eyes(head, 0xffe83a, 0.32, 0.19, 0.42, 0.13, 0.5);
  const jaw = group(head, 0, -0.12, 0.2);
  part(jaw, cream, 0, -0.08, 0.45, 0.26, 0.12, 0.56, ORB, 0.025);
  const maw = part(head, fire, 0, -0.1, 0.5, 0.17, 0.1, 0.4, ORB, 0);
  // 꼬리
  const tail = [];
  at = group(b, 0, 0.05, -1.65);
  for (let i = 0; i < 7; i++) {
    const r = 0.27 - i * 0.032;
    part(at, red, 0, 0, -0.2, r, r, 0.36, ORB, 0.025);
    if (i < 6) part(at, deep, 0, r + 0.05, -0.2, 0.05, 0.2, 0.1, CONE, 0.01).rotation.x = -0.6;
    tail.push(at);
    at = group(at, 0, 0, -0.44);
  }
  const spade = once('drSpade', () =>
    sheet(
      [
        [0, 0.2],
        [0.42, -0.15],
        [0.2, -0.3],
        [0, -0.85],
        [-0.2, -0.3],
        [-0.42, -0.15],
      ],
      0.08,
    ),
  );
  part(at, deep, 0, 0, 0, 1, 1, 1, spade, 0.02);
  // 다리 (접고 남)
  for (const k of [-1, 1])
    for (const z of [0.55, -0.75]) {
      part(b, red, k * 0.55, -0.5, z, 0.27, 0.42, 0.36, ORB, 0.03).rotation.x = 0.5;
      part(b, red, k * 0.58, -0.82, z - 0.35, 0.15, 0.15, 0.36, ORB, 0.025);
      for (let i = -1; i <= 1; i++)
        bar(b, horn, [k * 0.58 + i * 0.1, -0.86, z - 0.6], [k * 0.58 + i * 0.13, -1.02, z - 0.78], 0.05, CONE);
    }
  // 두 마디 날개: 손가락뼈 + 막
  const inMem = once('drWingIn', () =>
      sheet(
        [
          [0, 0.45],
          [1.7, 0.75],
          [1.55, -0.7],
          [0.85, -0.45],
          [0, -0.95],
        ],
        0.04,
      ),
    ),
    outMem = once('drWingOut', () =>
      sheet(
        [
          [0, 0],
          [1.3, 0.1],
          [2.9, -0.75],
          [2.1, -0.9],
          [1.95, -1.6],
          [1.15, -1.25],
          [0.75, -1.95],
          [0.25, -1.4],
          [-0.15, -1.45],
        ],
        0.04,
      ),
    );
  const wings = [-1, 1].map(k => {
    const root = group(b, k * 0.5, 0.45, 0.35);
    root.scale.x = k;
    part(root, web, 0, 0, 0, 1, 1, 1, inMem, 0.02);
    bar(root, deep, [0, 0, 0.45], [1.7, 0.02, 0.75], 0.12);
    const tip = group(root, 1.7, 0.02, 0.75);
    part(tip, deep, 0, 0, 0, 0.15, 0.15, 0.15, ORB, 0.02);
    bar(tip, horn, [0, 0, 0.05], [0.05, 0.08, 0.5], 0.08, CONE);
    part(tip, web, 0, 0, 0, 1, 1, 1, outMem, 0.02);
    for (const [x, z] of [
      [2.9, -0.75],
      [1.95, -1.6],
      [0.75, -1.95],
    ])
      bar(tip, deep, [0, 0, 0], [x, 0, z], 0.065);
    return { root, tip };
  });
  const S = {};
  let open = 0,
    flap = 0;
  return K.done(
    (e, dt) => {
      const V = e.vis || {};
      hover(e, inner, dt, S, e.E.air.y);
      open = damp(open, V.mouth || 0, 10, dt);
      flap += dt * (V.mouth ? 8.5 : 5.2);
      const f = Math.sin(flap);
      for (const w of wings) {
        w.root.rotation.z = w.root.scale.x * (0.2 + f * 0.62);
        w.tip.rotation.z = Math.sin(flap - 0.9) * 0.55 - 0.1;
        w.tip.rotation.y = 0.12 + Math.max(0, -f) * 0.35;
      }
      b.position.y = -f * 0.16;
      b.rotation.x = V.mouth ? -0.28 : 0.03;
      neck.forEach((n, i) => {
        n.rotation.x =
          [-0.55, -0.35, 0.25, 0.4][i] + Math.sin(G.t * 2 + i * 0.6) * 0.06 + open * [-0.1, 0.1, 0.22, 0.25][i];
        n.rotation.y = Math.sin(G.t * 1.3 + i * 0.5) * 0.07 - (S.bank || 0) * 0.2;
      });
      head.rotation.x = 0.35 + open * 0.25;
      jaw.rotation.x = 0.08 + open * 0.6;
      maw.visible = open > 0.08;
      maw.scale.y = 0.06 + open * 0.16;
      tail.forEach((n, i) => {
        n.rotation.y = Math.sin(G.t * 2.4 - i * 0.6) * 0.17 + (S.bank || 0) * 0.16;
        n.rotation.x = Math.sin(G.t * 1.9 - i * 0.5) * 0.08 + 0.03;
      });
    },
    { mouth: maw },
  );
}

// ---------- 불사조 + 알 ----------
export function makePhoenix() {
  const K = kit(),
    { inner, part, group, bar } = K;
  const body = K.mat(0xff7a2a, { emissive: 0xa02a00, emissiveIntensity: 0.55 }),
    gold = K.mat(0xffd24a, { emissive: 0xb06a00, emissiveIntensity: 0.6 }),
    red = K.mat(0xe83a2a, { emissive: 0x7a0a00, emissiveIntensity: 0.6 }),
    pale = K.mat(0xfff0b0, { emissive: 0xc08a20, emissiveIntensity: 0.6 }),
    beak = K.mat(0xffe9a0),
    egg = K.mat(0xffcf5a, { emissive: 0xff7a10, emissiveIntensity: 0.45 }),
    crack = K.lit(0xffffff, 1.5);
  const b = group(inner);
  part(b, body, 0, 0, 0, 0.62, 0.6, 1, ORB, 0.035);
  part(b, gold, 0, -0.16, 0.25, 0.5, 0.48, 0.72, ORB, 0.02);
  const neck = group(b, 0, 0.25, 0.75);
  part(neck, body, 0, 0.3, 0.12, 0.3, 0.55, 0.32, ORB, 0.03).rotation.x = 0.35;
  const head = group(neck, 0, 0.82, 0.38);
  part(head, body, 0, 0, 0, 0.36, 0.34, 0.4, ORB, 0.03);
  bar(head, beak, [0, 0.02, 0.28], [0, -0.16, 0.86], 0.15, CONE);
  K.eyes(head, 0xffffff, 0.24, 0.07, 0.2, 0.1, 0.3);
  const plume = once('phPlume', () =>
    sheet(
      [
        [0, 0.1],
        [0.13, -0.35],
        [0.2, -0.85],
        [0, -1.35],
        [-0.2, -0.85],
        [-0.13, -0.35],
      ],
      0.05,
    ),
  );
  const crest = [-0.5, 0, 0.5].map((a, i) => {
    const c = part(head, i === 1 ? gold : red, a * 0.16, 0.26, -0.12, 0.8, 1, 0.62, plume, 0.02);
    c.rotation.set(0.9, 0, a);
    return c;
  });
  // 깃털 날개: 세 겹 부채꼴
  const feather = once('phFeather', () =>
    sheet(
      [
        [0, 0.14],
        [0.6, 0.2],
        [1.3, 0.1],
        [1.62, -0.06],
        [1.2, -0.2],
        [0.5, -0.2],
        [0, -0.14],
      ],
      0.05,
    ),
  );
  const wings = [-1, 1].map(k => {
    const root = group(b, k * 0.42, 0.25, 0.2);
    root.scale.x = k;
    part(root, body, 0.45, 0, 0.05, 0.62, 0.17, 0.3, ORB, 0.025);
    const tip = group(root, 0.95, 0, 0.08);
    for (let i = 0; i < 7; i++)
      part(
        tip,
        i % 2 ? red : body,
        0.02 * i,
        -0.02 * i,
        -0.04 * i,
        1.35 - i * 0.07,
        1,
        1.15,
        feather,
        0.02,
      ).rotation.y = 0.12 + i * 0.22;
    for (let i = 0; i < 5; i++)
      part(tip, gold, 0, 0.07, -0.02 * i, 0.82 - i * 0.05, 1, 1, feather, 0.02).rotation.y = 0.1 + i * 0.3;
    for (let i = 0; i < 5; i++)
      part(root, i % 2 ? body : red, 0.15 + i * 0.16, -0.03, -0.05, 0.72, 1, 1, feather, 0.02).rotation.y =
        1.2 + i * 0.06;
    part(root, pale, 0.5, 0.12, 0.08, 0.5, 0.08, 0.2, ORB, 0);
    return { root, tip };
  });
  // 긴 꼬리깃 다섯 줄
  const tails = [-2, -1, 0, 1, 2].map(a => {
    const list = [],
      base = -a * 0.17;
    let at = group(b, a * 0.12, 0.02, -0.85);
    for (let i = 0; i < 4; i++) {
      part(at, i % 2 ? gold : red, 0, 0, -0.1, 0.8 - i * 0.08, 1, 0.62, plume, 0.015);
      list.push(at);
      at = group(at, 0, 0, -0.62);
    }
    part(at, gold, 0, 0, -0.12, 0.2, 0.07, 0.27, ORB, 0.015);
    part(at, red, 0, 0.05, -0.12, 0.1, 0.06, 0.14, ORB, 0);
    return { list, base };
  });
  const shell = group(inner);
  part(shell, egg, 0, 0, 0, 0.95, 1.22, 0.95, ORB, 0.045);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 6.283;
    part(shell, red, Math.cos(a) * 0.8, -0.45 + (i % 2) * 0.2, Math.sin(a) * 0.8, 0.24, 0.34, 0.24, GEM, 0.015);
  }
  const more = [],
    cracks = [
      [0.2, 0.5],
      [-0.25, 0.75],
      [0.1, 0.15],
      [-0.35, 0.3],
      [0.4, 0.8],
    ].map(([x, y], i) => {
      const z = Math.sqrt(Math.max(0.05, 1 - x * x - (y / 1.22) ** 2)) * 0.95,
        c = part(shell, crack, x, y, z, 0.045, 0.28, 0.04, GEM, 0);
      c.rotation.z = i * 1.1;
      for (const a of [2.1, 4.2]) {
        const q = group(shell);
        q.rotation.y = a;
        q.add(c.clone());
        more.push([q, i]);
      }
      return c;
    });
  const S = {};
  let eg = 0,
    flap = 0;
  return K.done((e, dt) => {
    const V = e.vis || {},
      h = V.hatch || 0;
    eg = damp(eg, V.egg ? 1 : 0, 9, dt);
    hover(e, inner, dt, S, V.egg ? 1.25 : e.E.air.y, V.egg ? 0 : 0.25);
    b.visible = eg < 0.5;
    shell.visible = eg >= 0.5;
    b.scale.setScalar(Math.max(0.05, 1 - eg));
    shell.scale.setScalar(Math.max(0.05, eg) * (1.15 + h * 0.06 * Math.sin(G.t * 30)));
    shell.rotation.z = Math.sin(G.t * (8 + h * 22)) * 0.1 * (0.3 + h);
    cracks.forEach((c, i) => (c.visible = h > (i + 0.5) / 5.5));
    for (const [q, i] of more) q.visible = cracks[i].visible;
    if (V.egg && e.dying === undefined) inner.rotation.z = 0;
    flap += dt * 6.4;
    const f = Math.sin(flap);
    for (const w of wings) {
      w.root.rotation.z = w.root.scale.x * (0.22 + f * 0.55);
      w.tip.rotation.z = Math.sin(flap - 0.8) * 0.5;
    }
    b.position.y = -f * 0.14;
    head.rotation.x = Math.sin(G.t * 2) * 0.1;
    crest.forEach((c, i) => (c.rotation.x = 0.9 + Math.sin(G.t * 5 + i) * 0.12));
    for (const { list, base } of tails)
      list.forEach((n, i) => {
        n.rotation.y = (i ? 0 : base) + Math.sin(G.t * 2.6 - i * 0.7 + base * 4) * 0.14;
        n.rotation.x = -0.1 + Math.sin(G.t * 2.1 - i * 0.6) * 0.11;
      });
  });
}

// ---------- 별하늘 고래 ----------
export function makeWhale() {
  const K = kit(),
    { inner, part, group } = K;
  const skin = K.body(),
    navy = K.mat(0x4a6cb8),
    pale = K.mat(0xd8ecff),
    line = K.mat(0x9fbfe6),
    star = K.lit(0xfff2a8, 0.8),
    gem = K.lit(0x8ad8ff, 0.9);
  const b = group(inner);
  const torso = once('whBody', () =>
    loft(
      [
        [-2.5, 0.28, 0.36, 0.32],
        [-1.9, 0.2, 0.65, 0.56],
        [-1, 0.1, 1.1, 0.95],
        [0, 0.05, 1.45, 1.25],
        [1, 0.05, 1.55, 1.32],
        [1.75, 0.02, 1.42, 1.18],
        [2.3, -0.02, 1.16, 0.92],
        [2.75, -0.06, 0.78, 0.58],
        [3.0, -0.1, 0.3, 0.22],
      ],
      0x4a6cb8,
      0xeaf4ff,
      -0.22,
      22,
    ),
  );
  part(b, skin, 0, 0, 0, 1, 1, 1, torso, 0.045);
  for (let i = -3; i <= 3; i++)
    part(b, line, i * 0.3, -1.2 + Math.abs(i) * 0.07, 1, 0.035, 0.06, 1.05, ORB, 0).rotation.x = -0.1;
  K.eyes(b, 0xffffff, 1.24, 0.02, 1.85, 0.17, 0);
  for (const k of [-1, 1]) part(b, line, k * 1.02, -0.3, 2.1, 0.06, 0.05, 0.42, ORB, 0).rotation.y = -k * 0.55;
  // 별자리 무늬와 등의 수정
  const stars = [];
  for (let i = 0; i < 26; i++) {
    const a = 0.35 + ((i * 0.7549) % 1) * (Math.PI - 0.7),
      z = -1.7 + ((i * 0.5698) % 1) * 4,
      t = Math.max(0, 1 - ((z - 0.8) / 3.4) ** 2);
    stars.push(
      part(b, star, Math.cos(a) * (0.35 + 1.2 * t), 0.06 + Math.sin(a) * (0.3 + 1.02 * t), z, 0.06, 0.06, 0.06, GEM, 0),
    );
  }
  for (const [x, z, s] of [
    [0.18, 0.5, 0.34],
    [-0.28, 0.15, 0.26],
    [0.1, -0.25, 0.22],
  ])
    part(b, gem, x, 1.28, z, s * 0.55, s * 1.5, s * 0.55, GEM, 0.02).rotation.z = -x;
  const fin = once('whFin', () =>
    sheet(
      [
        [0, 0.45],
        [0.9, 0.25],
        [1.9, -0.45],
        [2.2, -1.05],
        [1.5, -0.95],
        [0.6, -0.6],
        [0, -0.45],
      ],
      0.14,
    ),
  );
  const fins = [-1, 1].map(k => {
    const f = group(b, k * 1.15, -0.45, 1);
    f.scale.x = k;
    part(f, navy, 0, 0, 0, 1, 1, 1, fin, 0.035);
    part(f, pale, 0.15, -0.09, -0.08, 0.8, 0.6, 0.7, fin, 0);
    return f;
  });
  const stem = group(b, 0, 0.28, -2.4);
  part(stem, navy, 0, 0, -0.35, 0.33, 0.28, 0.6, ORB, 0.035);
  const fluke = group(stem, 0, 0.02, -0.8);
  const lobe = once('whFluke', () =>
    sheet(
      [
        [0, 0.3],
        [0.7, 0.1],
        [1.5, -0.5],
        [1.75, -1.05],
        [0.95, -0.85],
        [0, -0.5],
        [-0.95, -0.85],
        [-1.75, -1.05],
        [-1.5, -0.5],
        [-0.7, 0.1],
      ],
      0.14,
    ),
  );
  part(fluke, navy, 0, 0, 0, 1, 1, 1, lobe, 0.035);
  const S = {};
  return K.done((e, dt) => {
    const m = e.vis?.mouth || 0,
      a = G.t * 1.7;
    hover(e, inner, dt, S, e.E.air.y, 0.35);
    b.rotation.x = Math.sin(a) * 0.07 - m * 0.16;
    stem.rotation.x = Math.sin(a - 0.8) * 0.3;
    fluke.rotation.x = Math.sin(a - 1.5) * 0.45;
    for (const f of fins) f.rotation.z = (f.scale.x > 0 ? 1 : -1) * (-0.28 + Math.sin(a + 0.6) * 0.32);
    stars.forEach((s, i) =>
      s.scale.setScalar((0.05 + (i % 4) * 0.022) * (1 + Math.sin(G.t * 3 + i * 1.7) * 0.45 + m * 0.6)),
    );
  });
}
