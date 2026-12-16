// 특별한 손님 (지상): 대지 웜 · 장수 투구벌레 · 수정 거북. 앞 = +z. anim(e, dt) 은 monsters/ai.js 가 매 프레임 부른다.
// 행동(monsters/visitors.js)이 e.vis 에 넣는 값: sink · rear · mouth · bow · charge · flip · hide · crystals
import * as THREE from 'three';
import { G } from '../core/state.js';
import { CONE, GEM, ORB, UP, damp, geo, kit, loft, once, sheet } from './visitor-kit.js';

const fighting = e => G.t - (e.meleeT ?? -9) < 0.3;

// ---------- 대지 웜: 몸마디가 머리가 지나간 자리를 따라 땅을 들락거린다 ----------
export function makeWorm() {
  const K = kit(),
    { inner, part, group, bar } = K;
  const skin = K.body(),
    plate = K.mat(0x7a4630),
    bone = K.mat(0xf6e6c4),
    flesh = K.mat(0xd8506a, { emissive: 0x50101c, emissiveIntensity: 0.6 }),
    throat = K.lit(0xffa040, 1.6);
  const segs = [],
    N = 13;
  const ring = once('wormSeg', () =>
    loft(
      [
        [-0.62, 0, 0.6, 0.6],
        [-0.45, 0, 0.92, 0.92],
        [0, 0, 1.04, 1.04],
        [0.45, 0, 0.92, 0.92],
        [0.62, 0, 0.6, 0.6],
      ],
      0xc07a4a,
      0xf0cf9a,
      -0.25,
    ),
  );
  for (let i = 0; i < N; i++) {
    const r = i < 3 ? 0.92 + i * 0.05 : 1.05 * (1 - Math.pow((i - 2) / (N - 1.2), 2) * 0.8),
      s = group(inner);
    part(s, skin, 0, 0, 0, r, r, 0.85, ring, 0.03);
    part(s, plate, 0, r * 0.62, 0, r * 0.62, r * 0.46, 0.42, ORB, 0.02);
    part(s, bone, 0, r * 1.2, -0.12, r * 0.16, r * 0.62, r * 0.16, CONE, 0.02).rotation.x = -0.45;
    for (const k of [-1, 1])
      part(s, bone, k * r * 0.95, r * 0.3, -0.05, r * 0.1, r * 0.4, r * 0.1, CONE, 0.015).rotation.set(
        -0.3,
        0,
        -k * 1.15,
      );
    segs.push(s);
  }
  // 머리: 네 갈래로 벌어지는 턱 + 안쪽 이빨 고리
  const head = group(inner);
  part(head, skin, 0, 0, -0.15, 1.08, 1.08, 1, ring, 0.03);
  part(head, plate, 0, 0.5, -0.1, 0.8, 0.68, 0.62, ORB, 0.02);
  part(head, flesh, 0, 0, 0.42, 0.78, 0.78, 0.3, ORB, 0);
  part(head, throat, 0, 0, 0.62, 0.4, 0.4, 0.16, ORB, 0);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2,
      x = Math.cos(a),
      y = Math.sin(a);
    bar(head, bone, [x * 0.66, y * 0.66, 0.55], [x * 0.36, y * 0.36, 0.95], 0.075, CONE);
  }
  const jaws = [];
  for (let i = 0; i < 4; i++) {
    const pivot = group(head, 0, 0, 0.3);
    pivot.rotation.z = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const j = group(pivot, 0, 0.72, 0);
    part(j, skin, 0, 0.02, 0.62, 0.56, 0.22, 0.82, once('wormJaw', jawGeo), 0.03);
    part(j, plate, 0, 0.18, 0.55, 0.3, 0.16, 0.55, ORB, 0.02);
    part(j, flesh, 0, -0.1, 0.6, 0.42, 0.1, 0.66, ORB, 0);
    bar(j, bone, [0, 0, 1.25], [0, -0.28, 1.72], 0.13, CONE);
    for (const k of [-1, 1]) bar(j, bone, [k * 0.32, -0.05, 0.85], [k * 0.22, -0.4, 1], 0.08, CONE);
    jaws.push(j);
  }
  K.eyes(head, 0xffe04a, 0.62, 0.66, 0.2, 0.17, 0.5);
  const trail = [];
  let up = 0,
    jaw = 0.3,
    low = 0;
  const at = d => {
    let left = d;
    for (let i = 0; i < trail.length - 1; i++) {
      const a = trail[i],
        b = trail[i + 1],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6;
      if (left <= l) return [a[0] + ((b[0] - a[0]) * left) / l, a[1] + ((b[1] - a[1]) * left) / l];
      left -= l;
    }
    return trail[trail.length - 1];
  };
  return K.done((e, dt) => {
    const V = e.vis || {},
      p = e.g.position,
      yaw = e.g.rotation.y,
      c = Math.cos(yaw),
      s = Math.sin(yaw),
      dead = e.dying !== undefined,
      moved = trail.length ? Math.hypot(p.x - trail[0][0], p.z - trail[0][1]) : 99;
    if (moved > 6) {
      trail.length = 0; // 처음 나타났을 때: 몸을 뒤로 곧게
      for (let i = 0; i < 40; i++) trail.push([p.x - s * i * 0.3, p.z - c * i * 0.3]);
    } else if (moved > 0.12) {
      trail.unshift([p.x, p.z]);
      if (trail.length > 130) trail.pop();
    }
    up = damp(up, dead ? 0.1 : V.rear || 0, 6, dt);
    low = damp(low, V.sink || 0, V.sink ? 4 : 9, dt);
    jaw = damp(jaw, dead ? 1 : Math.max(V.mouth || 0, fighting(e) ? 0.5 + Math.sin(G.t * 14) * 0.5 : 0.22), 9, dt);
    const drop = low * 6.5;
    const place = (n, d, y, pitch) => {
      const [x, z] = at(d),
        [x2, z2] = at(d + 0.4),
        dx = x - p.x,
        dz = z - p.z,
        ex = x - x2,
        ez = z - z2;
      n.position.set(dx * c - dz * s, y - drop, dx * s + dz * c);
      n.rotation.set(pitch, Math.atan2(ex * c - ez * s, ex * s + ez * c), 0, 'YXZ');
    };
    const lift = 2.1 + up * 1.9 + Math.sin(G.t * 2.2) * 0.12;
    for (let i = 0; i < N; i++) {
      // 앞 세 마디는 목처럼 서고, 뒤는 물결치며 땅을 들락거린다
      const d = 0.5 + i * 0.78,
        neck = Math.max(0, 1 - i / 3.6),
        w = G.t * 3.4 - i * 0.95;
      if (neck > 0) place(segs[i], d * (1 - up * 0.35), lift * (0.35 + neck * 0.62), -0.75 * neck - up * 0.4);
      else place(segs[i], d, 0.28 + Math.sin(w) * (dead ? 0.05 : 0.55), Math.cos(w) * 0.4);
    }
    place(head, 0.02, lift + 0.35, 0.28 - up * 1.35 - (V.mouth || 0) * 0.2);
    head.translateZ(0.35);
    jaws.forEach((j, i) => (j.rotation.x = -(0.12 + jaw * 0.95 + Math.sin(G.t * 5 + i) * 0.04)));
  });
}
const jawGeo = () =>
  loft(
    [
      [-0.8, 0, 0.75, 0.8],
      [-0.2, 0.1, 1, 1],
      [0.4, 0.05, 0.8, 0.85],
      [0.85, -0.15, 0.4, 0.5],
      [1, -0.3, 0.12, 0.2],
    ],
    0xc07a4a,
    0xf0cf9a,
    -0.2,
  );

// ---------- 장수 투구벌레 ----------
export function makeBeetle() {
  const K = kit(),
    { inner, part, group, bar } = K;
  const shell = K.mat(0x3fae62, { emissive: 0x0a4022, emissiveIntensity: 0.5 }),
    rim = K.mat(0xe0b64a, { emissive: 0x4a3000, emissiveIntensity: 0.5 }),
    dark = K.mat(0x1e3226),
    belly = K.mat(0x6a4a34),
    horn = K.mat(0x3a2c40),
    glass = K.mat(0xd8fff0, { transparent: true, opacity: 0.5, side: THREE.DoubleSide });
  const b = group(inner, 0, 1.35, 0);
  part(b, belly, 0, -0.18, -0.35, 1.25, 0.62, 1.65, ORB, 0.03);
  // 딱지날개 두 장 (돌진 때 벌어짐) + 안쪽 속날개
  const elytra = [],
    fans = [];
  for (const k of [-1, 1]) {
    const w = group(b, 0, 0.5, 0.75),
      half = once(
        'beetleShell' + k,
        () => new THREE.SphereGeometry(1, 16, 14, k < 0 ? -Math.PI / 2 : Math.PI / 2, Math.PI, 0, Math.PI * 0.56),
      );
    part(w, shell, k * 0.02, -0.5, -1.2, 1.42, 1.28, 1.95, half, 0.035);
    part(w, rim, k * 0.06, 0.74, -1.15, 0.06, 0.07, 1.1, ORB, 0);
    for (let i = 0; i < 3; i++)
      part(w, rim, k * (0.6 + i * 0.12), 0.56 - i * 0.16, -0.65 - i * 0.6, 0.18 - i * 0.02, 0.1, 0.27, ORB, 0);
    elytra.push(w);
    const f = group(b, k * 0.3, 0.62, 0.1),
      wing = once('beetleWing', () =>
        sheet(
          [
            [0, 0.3],
            [1.9, 0.1],
            [2.7, -0.9],
            [2.2, -1.9],
            [0.9, -1.6],
            [0, -0.5],
          ],
          0.03,
        ),
      );
    f.scale.x = k;
    part(f, glass, 0, 0, 0, 1, 1, 1, wing, 0).castShadow = false;
    fans.push(f);
  }
  // 앞가슴 + 머리 + 위·아래 큰 뿔
  part(b, shell, 0, 0.12, 1.15, 1.12, 0.86, 0.72, ORB, 0.035);
  part(b, rim, 0, 0.12, 0.78, 1.16, 0.9, 0.12, ORB, 0);
  const head = group(b, 0, -0.02, 1.7);
  part(head, dark, 0, 0, 0.12, 0.62, 0.5, 0.58, ORB, 0.03);
  const curve = (p, pts, r0, r1) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const r = r0 + ((r1 - r0) * i) / (pts.length - 1);
      bar(p, horn, pts[i], pts[i + 1], r, i === pts.length - 2 ? CONE : undefined);
      part(p, horn, ...pts[i], r * 1.04, r * 1.04, r * 1.04, ORB, 0.025);
    }
  };
  const main = [
    [0, 0.2, 0.4],
    [0, 0.35, 1],
    [0, 0.75, 1.55],
    [0, 1.4, 1.9],
    [0, 2, 1.95],
    [0, 2.3, 1.9],
  ];
  curve(head, main, 0.27, 0.15);
  for (const k of [-1, 1]) {
    const fork = [
      [0, 1.9, 1.95],
      [k * 0.32, 2.25, 1.98],
      [k * 0.52, 2.62, 1.8],
      [k * 0.46, 2.95, 1.6],
    ];
    curve(head, fork, 0.16, 0.09);
  }
  const top = [
    [0, 0.85, 1.2],
    [0, 1.45, 1.55],
    [0, 1.7, 2.15],
    [0, 1.62, 2.6],
    [0, 1.42, 3],
  ];
  curve(b, top, 0.22, 0.1);
  K.eyes(head, 0xffd84a, 0.46, 0.14, 0.46, 0.17, 0.3);
  for (const k of [-1, 1]) {
    bar(head, dark, [k * 0.3, -0.05, 0.6], [k * 0.75, 0.15, 1.05], 0.035);
    part(head, rim, k * 0.8, 0.17, 1.1, 0.12, 0.09, 0.16, ORB, 0);
  }
  const legs = [];
  for (const k of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const l = group(b, k * 0.85, -0.3, 0.95 - i * 0.95);
      l.rotation.y = k * (i - 1) * 0.42;
      const swing = group(l);
      bar(swing, dark, [0, 0, 0], [k * 0.85, 0.42, 0], 0.15);
      part(swing, rim, k * 0.85, 0.42, 0, 0.17, 0.17, 0.17, ORB, 0.02);
      bar(swing, dark, [k * 0.85, 0.42, 0], [k * 1.3, -0.72, 0], 0.11);
      bar(swing, horn, [k * 1.3, -0.72, 0], [k * 1.62, -1, 0.1], 0.07);
      legs.push([swing, k, i]);
    }
  let flip = 0,
    open = 0,
    bow = 0;
  return K.done((e, dt) => {
    const V = e.vis || {},
      over = V.flip || e.dying !== undefined;
    flip = damp(flip, over ? 1 : 0, over ? 9 : 6, dt);
    open = damp(open, V.charge ? 1 : V.flip ? 0.25 : 0, 8, dt);
    bow = damp(bow, V.bow || V.charge ? 1 : 0, 8, dt);
    b.rotation.z = flip * Math.PI + (V.flip ? Math.sin(G.t * 9) * 0.12 : 0);
    b.position.y =
      1.35 +
      Math.sin(flip * Math.PI) * 1.6 +
      flip * 0.1 +
      (V.charge ? Math.abs(Math.sin(G.t * 20)) * 0.12 : Math.sin(G.t * 4) * 0.04);
    b.rotation.x = bow * 0.1;
    b.position.z = V.bow ? -0.35 + Math.sin(G.t * 40) * 0.05 : 0;
    head.rotation.x = bow * 0.16 - (fighting(e) ? Math.max(0, Math.sin(G.t * 7.4)) * 0.7 : 0);
    elytra.forEach((w, i) => w.rotation.set(0, (i ? 1 : -1) * open * -0.55, (i ? 1 : -1) * open * 0.5));
    fans.forEach((f, i) => {
      f.visible = open > 0.15;
      f.rotation.z = (i ? 1 : -1) * (0.25 + Math.sin(G.t * 60) * 0.5) * open;
    });
    const run = V.flip ? 16 : V.charge ? 24 : 9;
    for (const [l, k, i] of legs) {
      const a = G.t * run + i * 2.1 + (k > 0 ? Math.PI : 0);
      l.rotation.y = Math.sin(a) * (V.flip ? 0.5 : 0.3);
      l.rotation.z = k * Math.max(0, Math.cos(a)) * (V.flip ? 0.6 : 0.28);
    }
  });
}

// ---------- 수정 거북 ----------
export function makeTurtle() {
  const K = kit(),
    { inner, part, group, bar } = K;
  const skin = K.mat(0x7fb08a),
    soft = K.mat(0xd8e6b8),
    shell = K.mat(0x4a6a78),
    plate = K.mat(0x6f95a0),
    rim = K.mat(0xc9b48a),
    moss = K.mat(0x6ab04a),
    claw = K.mat(0xf2ead2);
  const b = group(inner, 0, 1.15, 0);
  part(b, soft, 0, -0.32, 0, 1.55, 0.4, 1.8, ORB, 0.03);
  const dome = once('turtleDome', () => new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.5));
  part(b, shell, 0, -0.2, -0.05, 1.85, 1.5, 2.1, dome, 0.04);
  part(b, rim, 0, -0.2, -0.05, 1.85, 2.1, 1.3, geo('TorusGeometry', 1, 0.1, 8, 28), 0.02).rotation.x = Math.PI / 2;
  // 육각 등딱지판과 이끼: 껍질 면을 따라 눕힌다
  const hex = geo('CylinderGeometry', 1, 1.18, 0.5, 6);
  const lay = (m, a, t, sx, sy, ge, ol) => {
    const r = Math.sin(t),
      n = part(
        b,
        m,
        Math.cos(a) * r * 1.85,
        -0.2 + Math.cos(t) * 1.5,
        -0.05 + Math.sin(a) * r * 2.1,
        sx,
        sy,
        sx,
        ge,
        ol,
      );
    n.quaternion.setFromUnitVectors(
      UP,
      new THREE.Vector3((Math.cos(a) * r) / 1.85, Math.cos(t) / 1.5, (Math.sin(a) * r) / 2.1).normalize(),
    );
  };
  lay(plate, 0, 0, 0.5, 0.3, hex, 0.03);
  for (let i = 0; i < 6; i++) lay(plate, (i / 6) * 6.283 + 0.52, 0.68, 0.46, 0.3, hex, 0.03);
  for (let i = 0; i < 11; i++) lay(plate, (i / 11) * 6.283, 1.22, 0.38, 0.26, hex, 0.025);
  for (const [a, t, s] of [
    [0.4, 0.95, 0.38],
    [2.5, 0.9, 0.44],
    [4.4, 1, 0.4],
    [5.4, 0.4, 0.3],
  ])
    lay(moss, a, t, s, s * 0.4, ORB, 0.02);
  // 등의 수정 세 무더기 (하나씩 깨짐)
  const crystals = [];
  for (const [x, y, z, s, c] of [
    [0, 1.2, -0.15, 1.25, 0x6ae8ff],
    [-0.85, 0.85, 0.55, 0.85, 0xc48aff],
    [0.85, 0.8, -0.95, 0.95, 0x7affc8],
  ]) {
    const q = group(b, x, y, z),
      m = K.lit(c, 0.55);
    for (const [dx, dz, h, tz, tx] of [
      [0, 0, 1, 0, 0],
      [0.3, 0.1, 0.62, -0.5, 0.15],
      [-0.28, 0.12, 0.7, 0.48, 0.2],
      [0.05, -0.3, 0.58, 0, -0.55],
    ])
      part(q, m, dx * s, h * s * 0.55, dz * s, 0.2 * s, h * s * 0.85, 0.2 * s, GEM, 0.025).rotation.set(tx, 0.4, tz);
    crystals.push(q);
  }
  // 머리·다리·꼬리 (숨을 때 들어감)
  const neck = group(b, 0, -0.1, 1.5);
  part(neck, skin, 0, 0.02, 0.35, 0.42, 0.4, 0.75, ORB, 0.03);
  const head = group(neck, 0, 0.3, 1.05);
  part(head, skin, 0, 0, 0, 0.62, 0.54, 0.68, ORB, 0.035);
  part(head, soft, 0, -0.2, 0.22, 0.5, 0.3, 0.52, ORB, 0.02);
  part(head, rim, 0, 0, 0.62, 0.22, 0.16, 0.2, ORB, 0.02);
  K.eyes(head, 0xfff0a0, 0.42, 0.16, 0.34, 0.17, -0.2);
  for (const k of [-1, 1]) part(head, moss, k * 0.42, 0.33, 0.32, 0.22, 0.09, 0.2, ORB, 0.015).rotation.z = -k * 0.35;
  const legs = [];
  for (const [x, z] of [
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ]) {
    const l = group(b, x * 1.3, -0.35, z * 1.15);
    part(l, skin, x * 0.18, -0.22, z * 0.12, 0.46, 0.6, 0.48, ORB, 0.03);
    for (let i = -1; i <= 1; i++) part(l, claw, x * 0.18 + i * 0.2, -0.68, z * 0.12 + 0.4, 0.1, 0.1, 0.16, ORB, 0.01);
    legs.push([l, x, z]);
  }
  const tail = group(b, 0, -0.25, -1.85);
  bar(tail, skin, [0, 0, 0.2], [0, -0.1, -0.85], 0.24, CONE);
  let hide = 0;
  return K.done(
    (e, dt) => {
      const V = e.vis || {};
      hide = damp(hide, V.hide || e.dying !== undefined ? 1 : 0, 9, dt);
      const s = 1 - hide * 0.92,
        a = G.t * 4.2;
      b.position.y = 1.15 - hide * 0.52 + Math.sin(a * 2) * 0.04 * s;
      b.rotation.z = Math.sin(a) * 0.05 * s + (V.hide ? Math.sin(G.t * 30) * 0.015 : 0);
      neck.scale.setScalar(s);
      neck.position.z = 1.5 - hide * 0.7;
      head.rotation.x = fighting(e) ? Math.sin(G.t * 7.4) * 0.5 : Math.sin(G.t * 1.6) * 0.1;
      tail.scale.setScalar(s);
      tail.rotation.y = Math.sin(G.t * 3) * 0.35;
      for (const [l, x, z] of legs) {
        const w = a + (x * z > 0 ? 0 : Math.PI);
        l.scale.setScalar(s);
        l.position.x = x * (1.3 - hide * 0.6);
        l.position.y = -0.35 + Math.max(0, Math.cos(w)) * 0.16 * s;
        l.rotation.x = Math.sin(w) * 0.4 * s;
      }
      const left = V.crystals ?? 3;
      crystals.forEach((q, i) => {
        q.visible = i < left;
        q.scale.setScalar(1 + Math.sin(G.t * 3 + i * 2) * 0.03 + hide * 0.12);
      });
    },
    { crystals },
  );
}
