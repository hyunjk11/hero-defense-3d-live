// 각성 형태 8종 (로봇 2 · 루나 2 · 실바 2 · 서윤 소환 2) — Meshy 리깅 모델 + 코드로 만든 무기 + 연출
import {
  THREE,
  toon,
  neon,
  glowMat,
  outline,
  GEO,
  bladeGeo,
  shapeGeo,
  part,
  grp,
  TEX,
  ease,
  easeOut,
  easeIn,
  backOut,
  seg,
  wait,
} from './common.js';
import { makeActor, runner, reveal, magicCircle, comet } from './kit.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const glowSprite = (col, size, op = 0.7) => {
  const m = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: TEX.dot,
      color: col,
      transparent: true,
      opacity: op,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  m.scale.setScalar(size);
  return m;
};

// ---------- 효과 조각 ----------
// 솟아오르는 얼음 결정
function crystals(fx, p, col, { n = 10, r = 3, h = 1.6, dur = 2, delay = 0 } = {}) {
  const g = new THREE.Group();
  g.position.copy(p).setY(fx.y0);
  const mI = toon(0xe8f8ff, { transparent: true, opacity: 0.92, emissive: 0x3a7aa0 }),
    items = [];
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2,
      rr = Math.sqrt(Math.random()) * r,
      s = rnd(0.5, 1) * h;
    const m = new THREE.Mesh(GEO.cone(0.22, 1, 5), mI);
    m.userData.keepGeo = true;
    m.position.set(Math.cos(a) * rr, 0, Math.sin(a) * rr);
    m.rotation.set(rnd(-0.35, 0.35), rnd(0, 6), rnd(-0.35, 0.35));
    const gl = new THREE.Mesh(GEO.cone(0.3, 1.15, 5), glowMat(col, 0.35));
    gl.userData.keepGeo = true;
    m.add(gl);
    g.add(m);
    items.push({ m, s, d: Math.random() * 0.25 });
  }
  fx.add(
    g,
    dur + delay,
    k => {
      const t = k * (dur + delay) - delay;
      for (const it of items) {
        const u = backOut(seg(t, it.d, it.d + 0.22)) * (1 - easeIn(seg(t, dur * 0.8, dur)));
        it.m.scale.set(u * it.s * 0.7, Math.max(0.001, u * it.s), u * it.s * 0.7);
        it.m.position.y = u * it.s * 0.45;
      }
    },
    () => fx.sparks(p.clone().setY(0.5), 0xffffff, { n: 50, speed: 6, up: 4, dur: 0.8, size: 0.2 }),
  );
}
// 회오리 (위로 갈수록 넓어지는 빛 고리 + 바람 조각)
function tornado(fx, from, to, col, { h = 6, dur = 2.2, r = 1.2 } = {}) {
  const g = new THREE.Group(),
    rings = [];
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Mesh(GEO.tor(1, 0.035, 4, 40, Math.PI * 1.4), glowMat(col, i % 2 ? 0.35 : 0.6));
    m.userData.keepGeo = true;
    m.rotation.x = Math.PI / 2;
    g.add(m);
    rings.push(m);
  }
  const core = new THREE.Mesh(
    new THREE.CylinderGeometry(r * 1.6, r * 0.3, h, 24, 1, true),
    glowMat(col, 0.07, { map: TEX.fadeUp }),
  );
  core.position.y = h / 2;
  g.add(core);
  fx.add(g, dur, (k, dt) => {
    g.position.copy(from).lerp(to, ease(k)).setY(fx.y0);
    const s = easeOut(seg(k, 0, 0.15)) * (1 - easeIn(seg(k, 0.85, 1)));
    rings.forEach((m, i) => {
      const y = (i / 8) * h;
      m.position.y = y;
      m.scale.setScalar(s * r * (0.35 + (i / 8) * 1.3));
      m.rotation.z += dt * (8 - i * 0.4);
    });
    core.scale.set(s, 1, s);
    core.rotation.y += dt * 6;
    if (Math.random() < 0.6)
      fx.sparks(g.position.clone().setY(rnd(0.2, h * 0.7)), col, {
        n: 2,
        speed: 5,
        up: 1,
        dur: 0.5,
        size: 0.15,
        grav: 0,
      });
  });
}
// 빛 깃털이 흩날림
function feathers(fx, p, col, { n = 24, r = 2.5, dur = 1.8 } = {}) {
  const g = new THREE.Group(),
    items = [];
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(bladeGeo(0.1, 0.34, 0.005, 0.6), glowMat(i % 3 ? col : 0xffffff, 0.55));
    m.userData.keepGeo = true;
    g.add(m);
    items.push({ m, v: V(rnd(-1, 1), rnd(0.5, 2), rnd(-1, 1)).multiplyScalar(r), s: rnd(2, 6) });
  }
  g.position.copy(p);
  fx.add(g, dur, (k, dt) => {
    for (const it of items) {
      it.m.position.addScaledVector(it.v, dt);
      it.v.multiplyScalar(Math.pow(0.2, dt));
      it.v.y -= dt * 0.8;
      it.m.rotation.x += dt * it.s;
      it.m.rotation.y += dt * it.s * 0.7;
      it.m.material.opacity = 0.9 * (1 - k);
    }
  });
}

// ---------- 무기 · 장비 ----------
const M = {
  white: toon(0xf6f7fb),
  pearl: toon(0xe9ecf5),
  silver: toon(0xb9c0d0),
  gold: toon(0xffcf5a, { emissive: 0x3a2400 }),
  navy: toon(0x2a3150),
  dark: toon(0x2b2d36),
  black: toon(0x17181e),
  red: toon(0xc8202e),
  jade: toon(0x5fe0b0),
  wood: toon(0x8a5a3a),
};
function paladinSword(g, P) {
  // 성기사 대검 (손잡이 원점 · +Z = 칼끝)
  const b = grp(g, [0, 0, 0], [Math.PI / 2, 0, 0]);
  part(b, GEO.cyl(0.06, 0.06, 0.55, 10), M.navy, { p: [0, -0.12, 0], ol: 0.01 });
  part(b, GEO.sph(0.1, 12, 10), M.gold, { p: [0, -0.42, 0], ol: 0.01 });
  part(
    b,
    shapeGeo(
      [
        [-0.6, 0],
        [-0.15, 0.08],
        [0, 0.2],
        [0.15, 0.08],
        [0.6, 0],
        [0.15, -0.06],
        [-0.15, -0.06],
      ],
      0.1,
      0.02,
    ),
    M.gold,
    { p: [0, 0.2, 0], ol: 0.012 },
  );
  part(b, GEO.oct(0.09), neon(P.sub), { p: [0, 0.24, 0.07], ol: 0 });
  part(b, bladeGeo(0.34, 3.2, 0.07, 0.16), M.white, { p: [0, 0.26, 0], ol: 0.014 });
  part(b, bladeGeo(0.12, 2.9, 0.09, 0.12), M.gold, { p: [0, 0.34, 0], ol: 0 });
  const edge = new THREE.Mesh(bladeGeo(0.48, 3.45, 0.02, 0.18), glowMat(P.sub, 0.35));
  edge.position.y = 0.2;
  b.add(edge);
  return edge;
}
function paladinShield(g, P) {
  // 연 모양 탑 방패 (+Z = 앞면)
  part(
    g,
    shapeGeo(
      [
        [-0.75, 0.9],
        [0.75, 0.9],
        [0.8, -0.1],
        [0, -1.35],
        [-0.8, -0.1],
      ],
      0.14,
      0.05,
    ),
    M.white,
    { ol: 0.015 },
  );
  part(
    g,
    shapeGeo(
      [
        [-0.6, 0.78],
        [0.6, 0.78],
        [0.64, -0.08],
        [0, -1.15],
        [-0.64, -0.08],
      ],
      0.1,
      0.03,
    ),
    M.gold,
    { p: [0, 0, 0.06], ol: 0 },
  );
  part(
    g,
    shapeGeo(
      [
        [-0.48, 0.68],
        [0.48, 0.68],
        [0.5, -0.07],
        [0, -0.95],
        [-0.5, -0.07],
      ],
      0.1,
      0.03,
    ),
    M.pearl,
    { p: [0, 0, 0.1], ol: 0 },
  );
  part(g, GEO.box(0.12, 1.3, 0.06), M.gold, { p: [0, -0.08, 0.16], ol: 0 });
  part(g, GEO.box(0.8, 0.12, 0.06), M.gold, { p: [0, 0.22, 0.16], ol: 0 });
  const gem = part(g, GEO.oct(0.16), neon(P.sub), { p: [0, 0.22, 0.22], ol: 0 });
  const halo = new THREE.Mesh(GEO.ring(0.2, 0.34, 32), glowMat(P.sub, 0.35));
  halo.position.set(0, 0.22, 0.23);
  g.add(halo);
  return gem;
}
function busterSaw(g, P) {
  // 팔뚝 회전 톱 + 붉은 날 (+Z = 앞)
  part(g, GEO.rbox(0.42, 0.42, 1.4, 0.08), M.dark, { p: [0, 0, 0.1], ol: 0.012 });
  part(g, GEO.rbox(0.46, 0.2, 0.9, 0.05), M.red, { p: [0, 0.2, 0.1], ol: 0.01 });
  const saw = grp(g, [0, 0, 1.2], [0, Math.PI / 2, 0]);
  part(saw, GEO.cyl(0.95, 0.95, 0.07, 32), M.silver, { r: [Math.PI / 2, 0, 0], ol: 0.012 });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    part(saw, GEO.cone(0.13, 0.3, 3), M.silver, {
      p: [Math.cos(a) * 1.02, Math.sin(a) * 1.02, 0],
      r: [0, 0, a - Math.PI / 2 - 0.4],
      ol: 0.008,
    });
  }
  part(saw, GEO.cyl(0.35, 0.35, 0.12, 24), M.red, { r: [Math.PI / 2, 0, 0], ol: 0.01 });
  const ring = new THREE.Mesh(GEO.ring(0.6, 1.25, 48), glowMat(P.main, 0.3));
  saw.add(ring);
  return { saw, ring };
}
function lightBow(g, P, col2, limbCol = 0x1c8f72, strX = 0) {
  // 빛의 활 (손잡이 원점 · 활대 = ±Z · 줄 = -X 쪽)
  const pts = [];
  for (let i = 0; i <= 24; i++) {
    const u = (i / 24) * 2 - 1;
    pts.push(V(Math.abs(u) ** 1.6 * 0.16 + 0.02, 0, u * 0.62));
  }
  const curve = new THREE.CatmullRomCurve3(pts),
    tube = new THREE.TubeGeometry(curve, 48, 0.042, 6);
  const limb = new THREE.Mesh(tube, toon(limbCol, { emissive: new THREE.Color(limbCol).multiplyScalar(0.25) }));
  g.add(limb);
  outline(limb, 0.014); // 흰 옷 위에서도 활이 보이게 진한 색 + 외곽선
  const glow = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.05, 6), glowMat(P.main, 0.45));
  g.add(glow);
  for (const s of [-1, 1]) {
    part(g, bladeGeo(0.09, 0.3, 0.03, 0.4), M.gold, { p: [0.18, 0, s * 0.62], r: [(s * Math.PI) / 2, 0, 0], ol: 0 });
    part(g, GEO.oct(0.045), neon(col2), { p: [0.2, 0, s * 0.6], ol: 0 });
  }
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(bladeGeo(0.16, 0.55, 0.01, 0.5), glowMat(col2, 0.55));
    w.position.set(0.15, 0, s * 0.32);
    w.rotation.set(0, s * 0.5, -Math.PI / 2);
    g.add(w);
  }
  part(g, GEO.cyl(0.04, 0.04, 0.16, 8), M.gold, { r: [Math.PI / 2, 0, 0], ol: 0 });
  const str = new THREE.Mesh(GEO.cyl(0.006, 0.006, 1.3, 4), glowMat(0xffffff, 0.9));
  str.rotation.x = Math.PI / 2;
  str.position.x = strX; // strX 0.18 = 활 끝과 끝을 잇는 자리 (활 등은 -X, 시위는 +X)
  g.add(str);
  return { glow, str };
}
// 냥냥 기관총 (+Z = 총구): 통통한 흰 몸통 + 분홍 귀·리본·발바닥 + 돌아가는 총열 6개 + 발자국 탄창
function catMinigun(g, P) {
  const pink = toon(0xff9ec4, { emissive: 0x7a2a4a }),
    body = grp(g, [0, 0, 0]);
  part(body, GEO.rbox(0.5, 0.46, 0.66, 0.16), M.white, { p: [0, 0.04, 0.1], ol: 0.012 });
  part(body, GEO.rbox(0.36, 0.12, 0.5, 0.05), pink, { p: [0, -0.2, 0.1], ol: 0.008 });
  // 귀 (겉 흰색 + 안쪽 분홍)
  for (const s of [-1, 1]) {
    part(body, GEO.cone(0.13, 0.24, 3), M.white, { p: [s * 0.16, 0.36, 0.0], r: [0, 0, s * -0.18], ol: 0.01 });
    part(body, GEO.cone(0.075, 0.15, 3), pink, { p: [s * 0.16, 0.345, 0.035], r: [0, 0, s * -0.18], ol: 0 });
  }
  // 뒤쪽 얼굴: 눈 둘 + 분홍 코 + 볼터치
  for (const s of [-1, 1]) {
    part(body, GEO.sph(0.05, 10, 8), M.dark, { p: [s * 0.11, 0.1, -0.235], s: [1, 1.25, 0.35], ol: 0 });
    part(body, GEO.sph(0.045, 8, 6), pink, { p: [s * 0.18, 0.0, -0.23], s: [1.2, 0.7, 0.3], ol: 0 });
  }
  part(body, GEO.sph(0.028, 8, 6), pink, { p: [0, 0.03, -0.24], s: [1.2, 0.9, 0.4], ol: 0 });
  // 리본
  for (const s of [-1, 1])
    part(body, GEO.cone(0.09, 0.16, 4), pink, { p: [s * 0.09, 0.29, 0.3], r: [0, 0, (s * Math.PI) / 2], ol: 0.008 });
  part(body, GEO.sph(0.045, 8, 6), neon(P.main), { p: [0, 0.29, 0.3], ol: 0 });
  // 발자국 탄창 (왼쪽 옆구리)
  const drum = grp(body, [-0.3, 0.0, 0.12]);
  part(drum, GEO.cyl(0.2, 0.2, 0.14, 20), M.pearl, { r: [0, 0, Math.PI / 2], ol: 0.01 });
  const pw = grp(drum, [-0.075, 0, 0]);
  part(pw, GEO.sph(0.07, 10, 8), pink, { p: [0, -0.03, 0], s: [0.3, 1, 1.15], ol: 0 });
  for (let i = 0; i < 3; i++)
    part(pw, GEO.sph(0.032, 8, 6), pink, {
      p: [0, 0.065 - Math.abs(i - 1) * 0.02, (i - 1) * 0.065],
      s: [0.3, 1, 1],
      ol: 0,
    });
  // 손잡이
  part(body, GEO.rbox(0.12, 0.26, 0.16, 0.04), M.dark, { p: [0, -0.32, 0.02], ol: 0.008 });
  // 총열 묶음 (돌아감)
  const spin = grp(g, [0, 0.06, 0.43]);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    part(spin, GEO.cyl(0.04, 0.04, 0.78, 8), M.pearl, {
      p: [Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0.39],
      r: [Math.PI / 2, 0, 0],
      ol: 0.008,
    });
  }
  part(spin, GEO.cyl(0.05, 0.05, 0.82, 8), M.dark, { p: [0, 0, 0.39], r: [Math.PI / 2, 0, 0], ol: 0 });
  for (const z of [0.12, 0.62])
    part(spin, GEO.tor(0.17, 0.03, 6, 24), z > 0.5 ? neon(P.main) : pink, { p: [0, 0, z], ol: 0 });
  const mz = grp(g, [0, 0.06, 1.26]);
  const glow = new THREE.Mesh(GEO.sph(0.14, 12, 10), glowMat(P.main, 0.5));
  mz.add(glow);
  return { mz, glow, spin, body };
}

// 고양이 풍선 다발 (원점 = 줄을 모아 쥔 손): 분홍 고양이 얼굴 풍선 + 형태색 풍선 + 노란 발자국 풍선
function catBalloons(g, P) {
  const pink = toon(0xffa9cc, { emissive: 0x80304f }),
    deep = toon(0xff6fa8, { emissive: 0x6a1f3c }),
    yel = toon(0xffe58a, { emissive: 0x5a4200 }),
    main = toon(P.main, { emissive: new THREE.Color(P.main).multiplyScalar(0.3) });
  const shine = neon(0xffffff, { transparent: true, opacity: 0.8 }),
    line = neon(0xffffff);
  const make = (mat, r, len, tz, tx) => {
    const pv = grp(g, [0, 0, 0], [tx, 0, tz]),
      b = grp(pv, [0, len + r * 1.3, 0]);
    part(pv, GEO.cyl(0.008, 0.008, len, 4), line, { p: [0, len / 2, 0], ol: 0, shadow: false });
    part(b, GEO.sph(r, 20, 16), mat, { s: [1, 1.14, 1], ol: 0.014 });
    part(b, GEO.cone(r * 0.17, r * 0.2, 8), mat, { p: [0, -r * 1.2, 0], ol: 0 });
    for (const z of [-1, 1])
      part(b, GEO.sph(r * 0.15, 8, 6), shine, {
        p: [-r * 0.42, r * 0.55, z * r * 0.68],
        s: [1, 1.6, 0.35],
        r: [0, 0, 0.5],
        ol: 0,
        shadow: false,
      });
    return { pv, b, tz, tx, r };
  };
  const B = [make(pink, 0.5, 1.25, 0, 0), make(main, 0.38, 0.95, 0.5, 0.12), make(yel, 0.34, 0.9, -0.52, -0.1)];
  // 가운데: 고양이 얼굴 풍선 (귀 + 앞뒤 얼굴)
  {
    const { b, r } = B[0];
    for (const x of [-1, 1]) {
      part(b, GEO.cone(r * 0.34, r * 0.5, 3), pink, {
        p: [x * r * 0.52, r * 1.12, 0],
        r: [0, 0, x * -0.38],
        ol: 0.012,
      });
      part(b, GEO.cone(r * 0.19, r * 0.3, 3), deep, {
        p: [x * r * 0.52, r * 1.08, 0],
        r: [0, 0, x * -0.38],
        s: [1, 1, 1.25],
        ol: 0,
      });
    }
    for (const z of [-1, 1]) {
      for (const x of [-1, 1]) {
        part(b, GEO.sph(r * 0.11, 10, 8), M.dark, {
          p: [x * r * 0.34, r * 0.16, z * r * 0.9],
          s: [1, 1.35, 0.4],
          ol: 0,
        });
        part(b, GEO.sph(r * 0.04, 6, 5), shine, {
          p: [x * r * 0.34 - r * 0.03, r * 0.24, z * r * 0.945],
          s: [1, 1, 0.4],
          ol: 0,
          shadow: false,
        });
        part(b, GEO.sph(r * 0.13, 8, 6), deep, {
          p: [x * r * 0.58, -r * 0.1, z * r * 0.78],
          s: [1.2, 0.7, 0.35],
          ol: 0,
        });
      }
      part(b, GEO.sph(r * 0.06, 8, 6), deep, { p: [0, -r * 0.02, z * r * 0.99], s: [1.3, 0.9, 0.5], ol: 0 });
      for (const x of [-1, 1])
        part(b, GEO.tor(r * 0.09, r * 0.018, 5, 10, Math.PI), M.dark, {
          p: [x * r * 0.09, -r * 0.1, z * r * 0.98],
          r: [0, 0, Math.PI],
          ol: 0,
        });
    }
    for (const x of [-1, 1])
      part(b, GEO.cone(r * 0.16, r * 0.3, 4), deep, {
        p: [x * r * 0.17, -r * 1.34, 0],
        r: [0, 0, (x * Math.PI) / 2],
        ol: 0.006,
      });
  }
  // 노란 풍선: 분홍 발자국
  {
    const { b, r } = B[2];
    for (const z of [-1, 1]) {
      part(b, GEO.sph(r * 0.26, 10, 8), deep, { p: [0, -r * 0.1, z * r * 0.93], s: [1.15, 1, 0.3], ol: 0 });
      for (let i = -1; i <= 1; i++)
        part(b, GEO.sph(r * 0.12, 8, 6), deep, {
          p: [i * r * 0.27, r * (0.32 - Math.abs(i) * 0.1), z * r * 0.9],
          s: [1, 1.1, 0.3],
          ol: 0,
        });
    }
  }
  // 형태색 풍선: 흰 별
  {
    const { b, r } = B[1];
    for (const z of [-1, 1])
      part(b, GEO.cone(r * 0.3, r * 0.02, 5), M.white, {
        p: [0, r * 0.05, z * r * 0.97],
        r: [(z * Math.PI) / 2, 0, 0],
        ol: 0,
      });
  }
  // 손에 쥔 매듭 리본
  for (const x of [-1, 1])
    part(g, GEO.cone(0.07, 0.14, 4), deep, { p: [x * 0.075, 0.04, 0], r: [0, 0, (x * Math.PI) / 2], ol: 0.006 });
  part(g, GEO.sph(0.04, 8, 6), yel, { p: [0, 0.04, 0], ol: 0 });
  return B;
}

// ---------- 동작 도우미 ----------
// 배우 i 가 clip 을 재생, 손 속도가 가장 빠른 순간(타격)에 fn
// cut: 타격 뒤 이만큼만 보이고 끝냄 (게임에서 다음 공격이 빨리 이어지게, 회수 동작 생략)
const strike = (c, i, clip, bone, fn, { speed = 1, a = 0, b = 1, tail = 0.25, extra = [], tick, cut } = {}) => {
  const A = c.A[i];
  A.play(clip, { speed, fade: 0.15 });
  const hit = A.peak(clip, bone, a, b) / speed,
    dur = A.dur(clip) / speed;
  return { dur: cut != null ? Math.min(dur + tail, hit + cut) : dur + tail, ev: [[hit, fn], ...extra], tick, hit };
};
const flashHit = (fx, p, col, k = 1) => {
  fx.sparks(p, col, { n: Math.round(40 * k), speed: 7 * k, up: 4, size: 0.2 + 0.05 * k, dur: 0.8 });
  fx.sparks(p, 0xffffff, { n: Math.round(15 * k), speed: 4 * k, up: 3, size: 0.15, dur: 0.5 });
  fx.ring(p, col, { r1: 2.5 * k, dur: 0.5, w: 0.3 });
  fx.disc(p, col, { r: 1.8 * k, dur: 0.35 });
};

const SHOT_AT = 0.15,
  _bx = new THREE.Vector3(),
  _by = new THREE.Vector3(),
  _bz = new THREE.Vector3(),
  _bm = new THREE.Matrix4(),
  _bq = new THREE.Quaternion(),
  _bp = new THREE.Quaternion(),
  _hq = new THREE.Quaternion();

// 활 든 팔을 쏘는 동안 목표 쪽으로 들어 올리고, 활은 늘 세로로 세워 목표를 향하게 한다
// (손에 붙인 그대로면 활대가 창처럼 앞으로 눕는다). 활 등(손잡이)이 목표 쪽, 시위(+X)가 몸 쪽.
function aimBow(c, dt, st) {
  const W = c.W,
    a = c.A[0];
  W.aimW = (W.aimW || 0) + ((st ? 1 : 0) - (W.aimW || 0)) * Math.min(1, dt * 12);
  a.aim('Left', c.ahead(3, 1.3, -0.25), W.aimW * 0.85);
  a.bones.LeftHand.updateMatrixWorld(true);
  const o = c.at(),
    f = c.ahead(1).sub(o).normalize(),
    z = _bz
      .set(0, 1, 0)
      .addScaledVector(f, 0.55 - 0.45 * W.aimW)
      .normalize(),
    x = _bx.copy(f).negate().addScaledVector(z, f.dot(z)).normalize();
  _bq.setFromRotationMatrix(_bm.makeBasis(x, _by.crossVectors(z, x), z));
  W.bow.quaternion.copy(W.bow.parent.getWorldQuaternion(_bp).invert().multiply(_bq));
  // 쏘는 동안(과 쏜 직후) 머리는 목표를 똑바로 본다 — 원본 사격 동작은 고개를 깊이 숙였다 든다
  W.headW = st ? 1 : Math.max(0, (W.headW || 0) - dt * 1.5);
  const head = a.bones.Head;
  if (W.headW > 0 && head) {
    head.updateWorldMatrix(true, false);
    head.getWorldQuaternion(_bq);
    _bz.set(0, 0, 1).applyQuaternion(_bq);
    _bx.copy(f).multiplyScalar(0.968).setY(-0.25).normalize(); // -0.25 = 이 모델들이 가만히 서서 정면을 볼 때의 머리뼈 기울기
    _bp.setFromUnitVectors(_bz, _bx);
    _hq.identity().slerp(_bp, W.headW).multiply(_bq);
    head.quaternion.copy(head.parent.getWorldQuaternion(_bp).invert().multiply(_hq));
  }
}
const stringOf = c => c.W.bow.localToWorld(V(0.18, 0, 0)); // 시위 한가운데

// ---------- 형태 정의 ----------
// 고양이 동작이 상체·고개를 좌우로 크게 비틂(최대 80°) → 척추·목·머리 움직임은 일부만 남김
const CAT_CALM = { Spine: 0.2, Spine01: 0.2, Spine02: 0.3, neck: 0.15, Head: 0.1 };

// 탄환 한 발: 작은 빛줄기 + 맞은 자리에 발자국 톡
const PINK = 0xff9ec4,
  _cq = new THREE.Quaternion();
function catShot(c, x, { dist = 7, big = false } = {}) {
  const { fx, P, W } = c,
    a = c.obj(W.mz),
    b = c.ahead(dist, rnd(0.45, 1.15), x),
    col = W.n++ % 3 === 2 ? PINK : W.n % 2 ? 0xffffff : P.main;
  fx.bolt(a, b, col, {
    w: big ? 0.11 : 0.055,
    len: big ? 1.3 : 0.8,
    speed: 60,
    onHit: q => {
      fx.sparks(q, col, { n: big ? 16 : 6, speed: big ? 5 : 3, up: 2.5, size: big ? 0.2 : 0.13, dur: 0.4 });
      fx.ring(q, col, { r1: big ? 1.4 : 0.6, dur: 0.25, w: 0.12, y: q.y });
    },
  });
  fx.sparks(a, big ? 0xffffff : P.main, { n: big ? 8 : 3, speed: 2.5, up: 1, size: 0.1, dur: 0.2 });
  W.kick = big ? 1.4 : 0.7;
  W.rev = 1;
  c.hooks.shot?.(false, { rate: (big ? 1.25 : 1.7) + Math.random() * 0.12, vol: big ? 0.55 : 0.34 });
}
function catGunner({ name, color, model, punch }) {
  return {
    name,
    color,
    P: { main: color, sub: 0xffffff },
    height: 2.4,
    center: 1.1,
    // 고양이: 서윤보다 조금 작게(예전 3.8 → 1.9) · 머리는 더 크게 · 서윤 바로 옆 뒤
    actors: [
      { model: 'seoyun_meshy', h: 2.05 },
      {
        model,
        h: 1.75,
        prop: { Head: 1.16 },
        pos: [1.55, 0, -1.0],
        rot: -0.18,
        delay: 0.5,
        calm: CAT_CALM,
        follow: true,
        float: true,
        gap: 1.45,
      },
    ],
    gear(c) {
      const cat = c.A[1],
        W = c.W;
      W.gun = cat.add(
        'RightHand',
        g => {
          Object.assign(W, catMinigun(g, c.P));
          g.scale.setScalar(0.85);
        },
        { pos: [0, 0, 0.05], dir: cat.restDir('RightForeArm', 'RightHand'), up: [0, 0, 1] },
      );
      W.aimW = 0;
      W.rev = 0;
      W.kick = 0;
      W.n = 0;
      W.hop = 0;
      // 풍선 다발: 왼손으로 줄을 쥐고 매달림 (걷지 않고 둥실둥실)
      W.bal = grp(cat.holder, [0, 0, 0]);
      W.B = catBalloons(W.bal, c.P);
      W.legs = ['LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg'].map(n => cat.bones[n]).filter(Boolean);
      W.vx = 0;
      W.vz = 0;
      W.prev = null;
    },
    update(c, dt, st) {
      const W = c.W,
        cat = c.A[1];
      W.aimW += ((st ? 1 : 0) - W.aimW) * Math.min(1, dt * 9);
      const t = c.time,
        H = cat.holder,
        R = cat.hero.root;
      // 이동 속도(고양이 기준) → 몸은 뒤로 끌리고 풍선은 더 뒤로 기움
      const now = H.getWorldPosition(V());
      if (W.prev && dt > 0) {
        const v = now.clone().sub(W.prev).divideScalar(dt).applyQuaternion(H.getWorldQuaternion(_cq).invert());
        const k = Math.min(1, dt * 4);
        W.vx += (Math.max(-6, Math.min(6, v.x)) - W.vx) * k;
        W.vz += (Math.max(-6, Math.min(6, v.z)) - W.vz) * k;
      }
      W.prev = now;
      // 손(줄 쥔 곳)을 축으로 흔들리는 진자 + 위아래 둥실
      const Hh = 1.45,
        a = Math.sin(t * 1.25) * 0.07 - W.vx * 0.035,
        b = Math.sin(t * 0.9 + 1) * 0.05 + W.vz * 0.035 - W.kick * 0.06;
      R.rotation.z = a;
      R.rotation.x = b;
      R.position.set(
        Hh * Math.sin(a),
        1.0 + Math.sin(t * 1.7) * 0.09 + Math.abs(Math.sin(t * 26)) * 0.03 * Math.min(1, W.rev * 1.5),
        -Hh * Math.sin(b) - W.kick * 0.08,
      );
      R.updateMatrixWorld(true);
      // 다리는 대롱대롱
      W.legs.forEach((l, i) =>
        l.rotateX((i < 2 ? 0.3 : -0.2) * Math.sin(t * 2.3 + (i % 2) * Math.PI) + (i < 2 ? -0.12 : 0.25)),
      );
      // 왼손은 머리 위로 줄을 쥐고, 오른손은 늘 총을 앞으로
      cat.aim(
        'Left',
        cat.bones.LeftArm.getWorldPosition(V()).add(
          c
            .at(0, 0, 0)
            .sub(c.at(0.12, -1, 0))
            .normalize()
            .multiplyScalar(2),
        ),
        1,
      );
      cat.aim('Right', c.ahead(9, 1.0, 0.5), Math.max(0.6, W.aimW));
      R.updateMatrixWorld(true);
      W.bal.position.copy(H.worldToLocal(cat.bones.LeftHand.getWorldPosition(V())));
      W.bal.rotation.set(-W.vz * 0.05, 0, W.vx * 0.05);
      W.B.forEach((o, i) =>
        o.pv.rotation.set(
          o.tx + Math.sin(t * 1.1 + i * 2.1) * 0.06,
          0,
          o.tz + Math.sin(t * 1.4 + i * 1.7) * 0.07 + W.kick * 0.03 * (i - 1),
        ),
      );
      W.rev *= Math.pow(0.08, dt);
      W.kick *= Math.pow(0.0005, dt);
      W.spin.rotation.z += dt * (2 + W.rev * 38);
      W.body.position.z = -W.kick * 0.1;
      W.spin.position.z = 0.43 - W.kick * 0.06;
      // 쏠 때마다 몸이 통통 튐 (반동) · 평소엔 총구 불빛만 깜빡
      W.glow.material.opacity = 0.25 + 0.2 * Math.sin(c.time * 6) + W.kick * 0.5;
      W.glow.scale.setScalar(0.8 + W.kick * 1.6);
    },
    attack(c) {
      const { fx, P } = c,
        sy = c.A[0],
        [clip, bone] = punch;
      sy.play(clip, { fade: 0.1 });
      const jh = sy.peak(clip, bone);
      const ev = [
        [
          jh,
          () => {
            const p = c.bone(0, bone);
            fx.ring(p, P.main, { r1: 1.1, dur: 0.3, y: p.y });
            flashHit(fx, c.ahead(1.8, p.y - fx.y0, 0), P.main, 0.55);
          },
        ],
      ];
      for (let i = 0; i < 9; i++)
        ev.push([0.18 + i * 0.075, () => catShot(c, ((i % 3) - 1) * 0.45 + rnd(-0.15, 0.15))]);
      return { dur: Math.max(1.0, sy.dur(clip)), ev, hit: jh };
    },
    special(c) {
      const { fx, P, W } = c,
        sy = c.A[0],
        cat = c.A[1];
      sy.play('Charge', { fade: 0.15 });
      const ch = 0.7,
        n = 30,
        span = 1.5;
      const ev = [
        [
          0.05,
          () => {
            magicCircle(fx, c.obj(cat.holder), PINK, { r: 1.6, dur: 2.6 });
            fx.converge(() => c.obj(W.mz), 0xffffff, { n: 40, r: 2, dur: ch });
            W.rev = 1;
          },
        ],
        [
          ch,
          () => {
            sy.play('Palm', { fade: 0.1 });
            fx.shake(0.3);
          },
        ],
        [
          ch + span + 0.25,
          () => {
            const b = c.ahead(7, 0.8, 0);
            for (let i = -1; i <= 1; i++) catShot(c, i * 1.1, { big: true });
            fx.ring(b, P.main, { r1: 4.5, dur: 0.5, w: 0.4 });
            fx.ring(b, PINK, { r1: 3, dur: 0.4, w: 0.3 });
            fx.sparks(b, 0xffffff, { n: 50, speed: 8, up: 5, dur: 0.8, size: 0.22 });
            fx.shake(0.7);
          },
        ],
      ];
      // 좌우로 쓸어 쏘기
      for (let i = 0; i < n; i++)
        ev.push([ch + (i * span) / n, () => catShot(c, Math.sin((i / n) * Math.PI * 3) * 2.6 + rnd(-0.2, 0.2))]);
      return {
        dur: ch + span + 1.0,
        ev,
        tick: t => {
          if (t < ch) W.rev = Math.max(W.rev, t / ch);
        },
      };
    },
  };
}

export const SPEC = {
  // ===== 세라 · 성기사: 순백 · 금빛 거대 기사 로봇 =====
  seraph: {
    name: '아이언 세라프',
    color: 0xffd76a,
    P: { main: 0xffd76a, sub: 0x9fe8ff },
    height: 4.4,
    center: 2.2,
    actors: [{ model: 'mech_paladin_sd', h: 4.4 }],
    skill: ['Shout', 1.3, 0.35, 0.85], // 성역: 검을 치켜들고 두 팔을 벌려 외침
    gear(c) {
      const a = c.A[0],
        P = c.P,
        W = c.W;
      W.swordG = a.add(
        'RightHand',
        g => {
          W.edge = paladinSword(g, P);
        },
        { pos: [0, -0.05, 0.12], dir: [0.1, -0.75, 1], up: a.restDir('RightForeArm', 'RightHand') },
      );
      a.add(
        'LeftForeArm',
        g => {
          W.gem = paladinShield(g, P);
          g.scale.setScalar(0.55);
        },
        { pos: [0.36, -0.2, 0.12], dir: [1, 0, 0.75], up: [0, 1, 0] },
      );
      a.add(
        'Head',
        g => {
          const halo = new THREE.Group();
          g.add(halo);
          W.halo = halo;
          halo.scale.setScalar(1.3);
          halo.add(
            new THREE.Mesh(GEO.tor(0.7, 0.035, 6, 64), glowMat(P.main, 0.95)),
            new THREE.Mesh(GEO.ring(0.55, 0.95, 64), glowMat(P.main, 0.18)),
          );
          for (let i = 0; i < 12; i++) {
            const s = new THREE.Mesh(bladeGeo(0.07, 0.3, 0.01, 0.5), glowMat(0xffffff, 0.8));
            const an = (i / 12) * Math.PI * 2;
            s.position.set(Math.cos(an) * 0.82, Math.sin(an) * 0.82, 0);
            s.rotation.z = an - Math.PI / 2;
            halo.add(s);
          }
        },
        { pos: [0, 0.9, -0.95], dir: [0, 0, 1], up: [0, 1, 0] },
      );
      a.add(
        'Spine02',
        g => {
          const core = new THREE.Mesh(GEO.oct(0.22), neon(P.sub));
          g.add(core);
          const gl = glowSprite(P.sub, 1.6, 0.45);
          g.add(gl);
          W.core = gl;
        },
        { pos: [0, 0.25, 0.42], dir: [0, 0, 1], up: [0, 1, 0] },
      );
    },
    update(c, dt, st) {
      const W = c.W,
        t = c.time;
      W.halo.rotation.z += dt * 0.4;
      W.edge.material.opacity = 0.3 + 0.12 * Math.sin(t * 5) + (st ? 0.3 : 0);
      W.core.material.opacity = 0.35 + 0.15 * Math.sin(t * 3);
      W.swordG.children[0].scale.setScalar(W.big ? 1 + W.big * 1.4 : 1);
    },
    attack(c) {
      const { fx, P } = c;
      return strike(
        c,
        0,
        'Slash',
        'RightHand',
        () => {
          const p = c.ahead(4.2, 0);
          fx.slash(c.ahead(0, 0), 0, 5.2, P.main, { y: 2.4, w: 1.6, arc: 2.8, tilt: 0.35, dur: 0.4 });
          fx.slash(c.ahead(0, 0), 0, 4.6, 0xffffff, { y: 2.2, w: 0.6, arc: 2.4, tilt: 0.35, dur: 0.3 });
          flashHit(fx, p, P.main, 1.6);
          fx.scar(c.ahead(1.5), c.ahead(7), P.main, { w: 0.9, dur: 1 });
          fx.shake(0.55);
          feathers(fx, p.clone().setY(p.y + 2), P.main, { n: 14 });
        },
        { speed: 1.6, cut: 0.4 },
      );
    },
    special(c) {
      const { fx, P, W } = c;
      const s = strike(
        c,
        0,
        'Judgment',
        'RightHand',
        () => {
          fx.flash('#fff6d8', 0.7, 0.6);
          fx.shake(1.4);
          for (let i = 0; i < 9; i++)
            wait(() => {
              const p = c.ahead(2.5 + i * 1.6);
              fx.pillar(p, i % 2 ? P.main : 0xffffff, { r: 1.1, h: 22, dur: 0.9 });
              fx.ring(p, P.main, { r1: 3.2, dur: 0.55 });
              fx.sparks(p, P.main, { n: 30, speed: 7, up: 6, dur: 1 });
            }, i * 55);
          fx.scar(c.ahead(1.5), c.ahead(17), P.main, { w: 2.2, dur: 2.4 });
          fx.scar(c.ahead(1.5), c.ahead(17), 0xffffff, { w: 0.6, dur: 2.4 });
          feathers(fx, c.ahead(1, 4), P.main, { n: 40, r: 5, dur: 2.4 });
        },
        {
          tail: 0.6,
          tick: t => {
            W.big = easeOut(seg(t, 0.1, 0.9)) * (1 - seg(t, 2.4, 3));
          },
        },
      );
      const pre = Math.max(0.3, s.hit - 1.2);
      s.ev.push(
        [
          0.05,
          () => {
            magicCircle(fx, c.at(), P.main, { r: 5.5, dur: s.hit + 1 });
            fx.converge(() => c.obj(W.swordG).add(V(0, 1.5, 0)), 0xffffff, { n: 90, r: 5, dur: s.hit });
          },
        ],
        [pre, () => fx.pillar(c.at(), P.main, { r: 1.8, h: 26, dur: 1.2, op: 0.16 })],
      );
      s.done = () => {
        W.big = 0;
      };
      return s;
    },
  },
  // ===== 세라 · 광전사: 건메탈 폭주 로봇 + 회전 톱 =====
  buster: {
    name: '블러드 버스터',
    color: 0xff3a3a,
    P: { main: 0xff3a3a, sub: 0xffb36a },
    height: 4.4,
    center: 2.2,
    actors: [{ model: 'mech_berserk_sd', h: 4.4, tint: 2, emis: 0x2a1418 }],
    gear(c) {
      const a = c.A[0],
        P = c.P,
        W = c.W;
      a.add(
        'RightForeArm',
        g => {
          Object.assign(W, busterSaw(g, P));
        },
        { pos: [0, 0, 0], dir: a.restDir('RightForeArm', 'RightHand'), up: [0, 0, 1] },
      );
      W.flames = [];
      a.add(
        'Spine02',
        g => {
          for (const s of [-1, 1]) {
            const f = new THREE.Mesh(GEO.cone(0.2, 1.4, 12), glowMat(P.sub, 0.8, { map: TEX.fadeUp }));
            f.position.set(s * 0.45, 0.9, 0);
            g.add(f);
            W.flames.push(f);
            const f2 = new THREE.Mesh(GEO.cone(0.1, 0.9, 10), glowMat(0xffffff, 0.9, { map: TEX.fadeUp }));
            f2.position.set(s * 0.45, 0.75, 0);
            g.add(f2);
            W.flames.push(f2);
          }
        },
        { pos: [0, 0.55, -1.0], dir: [0, 0, 1], up: [0, 1, 0] },
      );
      a.add(
        'Head',
        g => {
          const e = new THREE.Mesh(GEO.plane(1.3, 0.5), glowMat(P.main, 0.6, { map: TEX.dot }));
          g.add(e);
          W.eye = e;
        },
        { pos: [0, 0.7, 0.85], dir: [0, 0, 1], up: [0, 1, 0] },
      );
    },
    update(c, dt, st) {
      const W = c.W,
        rage = st ? 1 : 0;
      W.saw.rotation.z += dt * (4 + rage * 30);
      W.ring.material.opacity = 0.25 + rage * 0.4;
      for (const f of W.flames) f.scale.set(1, (0.7 + 0.5 * Math.random()) * (1 + rage), 1);
      W.eye.material.opacity = 0.45 + 0.3 * Math.random() * (1 + rage);
    },
    attack(c) {
      const { fx, P } = c;
      return strike(
        c,
        0,
        'Hammer',
        'RightHand',
        () => {
          const p = c.ahead(3.8);
          fx.slash(c.ahead(0), 0, 4.8, P.main, { y: 1.6, w: 1.4, arc: 2.6, tilt: -0.25, dur: 0.35, dir: -1 });
          flashHit(fx, p, P.sub, 1.8);
          fx.pillar(p, P.main, { r: 1, h: 4, dur: 0.5 });
          for (let i = 0; i < 5; i++) {
            const an = (i - 2) * 0.35;
            fx.scar(p, p.clone().add(V(Math.sin(an) * 4, 0, Math.cos(an) * 4)), P.main, { w: 0.4, dur: 1.4 });
          }
          fx.shake(0.8);
        },
        { speed: 1.6, cut: 0.4 },
      );
    },
    special(c) {
      const { fx, P } = c,
        a = c.A[0];
      a.play('Spin', { fade: 0.15 });
      const d1 = a.dur('Spin');
      const ev = [];
      for (let i = 0; i < 6; i++)
        ev.push([
          0.25 + (i * (d1 - 0.5)) / 6,
          () => {
            fx.slash(c.at(), i * 1.05, 4.5 + i * 0.3, i % 2 ? P.sub : P.main, {
              y: 1 + i * 0.5,
              w: 1.3,
              arc: 3,
              dur: 0.3,
            });
            fx.sparks(c.at(0, 2, 0), P.sub, { n: 25, speed: 9, up: 3, dur: 0.5 });
            fx.shake(0.3);
          },
        ]);
      const slamHit = a.peak('Slam', 'RightHand', 0.3, 1);
      ev.push([
        d1,
        () => {
          a.play('Slam', { fade: 0.15 });
          fx.converge(c.at(0, 3, 0), P.main, { n: 80, r: 6, dur: slamHit });
        },
      ]);
      ev.push([
        d1 + slamHit,
        () => {
          fx.flash('#ff7a6a', 0.6, 0.5);
          fx.shake(1.8);
          const p = c.ahead(2.5);
          fx.ring(p, P.main, { r1: 12, dur: 1, w: 1 });
          fx.ring(p, P.sub, { r1: 8, dur: 0.8, w: 0.5 });
          fx.disc(p, P.sub, { r: 6, dur: 0.5 });
          for (let i = 0; i < 10; i++) {
            const an = (i / 10) * Math.PI * 2;
            const q = p.clone().add(V(Math.cos(an) * 6, 0, Math.sin(an) * 6));
            fx.scar(p, q, P.main, { w: 0.6, dur: 2 });
            wait(
              () => {
                fx.pillar(q, i % 2 ? P.sub : P.main, { r: 0.8, h: 9, dur: 0.8 });
                fx.sparks(q, P.sub, { n: 25, speed: 6, up: 7 });
              },
              80 + i * 40,
            );
          }
          fx.sparks(p, 0xffffff, { n: 120, speed: 14, up: 9, size: 0.3, dur: 1.4 });
        },
      ]);
      return { dur: d1 + a.dur('Slam') + 0.3, ev };
    },
  },
  // ===== 루나 · 서리 마녀: 얼음 여왕 =====
  frost: {
    name: '서리 여왕',
    color: 0x58c4ff,
    P: { main: 0x58c4ff, sub: 0xffffff },
    height: 2.3,
    center: 1.3,
    actors: [
      { model: 'luna_frost', h: 2.3, rebase: ['Spine02', 'neck'], calm: { Head: 0.5 }, tint: 0.86, emis: 0x2a2a2a },
    ],
    gear(c) {
      const a = c.A[0],
        P = c.P,
        W = c.W;
      c.root.userData.shotFrom = () => c.bone(0, 'RightHand'); // 실제 구슬도 시전하는 손에서 (heroes/hero.js heroTip)
      W.orbit = [];
      a.add(
        'Spine02',
        g => {
          for (const s of [-1, 1])
            for (let i = 0; i < 4; i++) {
              const w = new THREE.Mesh(
                bladeGeo(0.22 - i * 0.03, 1.0 - i * 0.15, 0.015, 0.5),
                glowMat(i ? P.main : 0xffffff, 0.55 - i * 0.07),
              );
              w.position.set(s * 0.12, 0.05, -0.05);
              w.rotation.set(-0.2, s * 0.4, s * -(0.6 + i * 0.42));
              g.add(w);
            }
        },
        { pos: [0, 0.05, -0.18], dir: [0, 0, 1], up: [0, 1, 0] },
      );
      a.add(
        'RightHand',
        g => {
          const o = new THREE.Mesh(GEO.oct(0.1), toon(0xeaf8ff, { emissive: 0x4aa0d0 }));
          g.add(o);
          const gl = glowSprite(P.main, 0.6, 0.6);
          g.add(gl);
          W.orb = gl;
        },
        { pos: [0, 0.02, 0.14], dir: [0, 0, 1], up: [0, 1, 0] },
      );
      const crown = new THREE.Group();
      c.root.add(crown);
      W.crown = crown;
      for (let i = 0; i < 8; i++) {
        const m = new THREE.Mesh(GEO.oct(0.07), toon(0xeaf8ff, { emissive: 0x3a8ac0 }));
        m.scale.set(0.7, 1.8, 0.7);
        crown.add(m);
        W.orbit.push(m);
      }
    },
    update(c, dt, st) {
      const W = c.W,
        t = c.time,
        h = c.bone(0, 'Head');
      c.root.worldToLocal(h);
      W.crown.position.copy(h).setY(h.y + 0.55);
      W.orbit.forEach((m, i) => {
        const an = t * (st ? 3 : 1) + (i / 8) * Math.PI * 2;
        m.position.set(Math.cos(an) * 0.5, Math.sin(t * 2 + i) * 0.06, Math.sin(an) * 0.5);
        m.rotation.y = an;
      });
      W.orb.material.opacity = 0.45 + 0.2 * Math.sin(t * 4) + (st ? 0.3 : 0);
    },
    attack(c) {
      const { fx, P } = c;
      return strike(
        c,
        0,
        'Cast',
        'RightHand',
        () => {
          const from = c.bone(0, 'RightHand');
          for (let i = 0; i < 3; i++) {
            const to = c.ahead(8 + i, 0.4, (i - 1) * 1.4);
            wait(
              () =>
                comet(fx, from.clone().add(V(0, i * 0.2, 0)), to, P.main, {
                  w: 0.14,
                  speed: 30,
                  onHit: p => {
                    flashHit(fx, p, P.main, 0.8);
                    crystals(fx, p, P.main, { n: 4, r: 0.7, h: 1, dur: 1.1 });
                  },
                }),
              i * 70,
            );
          }
          fx.sparks(from, 0xffffff, { n: 20, speed: 3, up: 1, dur: 0.4, size: 0.12 });
        },
        { speed: 1.3, cut: 0.45 },
      );
    },
    special(c) {
      const { fx, P } = c;
      const tgt = c.ahead(5.5);
      const s = strike(
        c,
        0,
        'Big',
        'RightHand',
        () => {
          fx.flash('#e8f8ff', 0.25, 0.4);
          fx.shake(0.8);
          for (let i = 0; i < 14; i++)
            wait(() => {
              const to = tgt.clone().add(V(rnd(-3.5, 3.5), 0, rnd(-3, 3)));
              comet(fx, to.clone().add(V(rnd(-3, -1), 14, rnd(-4, -2))), to, P.main, {
                w: 0.22,
                speed: 34,
                core: 0xc8f0ff,
                onHit: p => {
                  flashHit(fx, p, P.main, 1.1);
                  fx.shake(0.25);
                },
              });
            }, i * 70);
          wait(() => {
            crystals(fx, tgt, P.main, { n: 22, r: 4.5, h: 2.6, dur: 2.2 });
            fx.ring(tgt, P.main, { r1: 7, dur: 0.9, w: 0.6 });
            fx.flash('#ffffff', 0.2, 0.4);
          }, 1150);
        },
        { tail: 2.0 },
      );
      s.ev.push([
        0.05,
        () => {
          magicCircle(fx, c.at(), P.main, { r: 2.2, dur: s.hit + 0.5 });
          magicCircle(fx, tgt, P.main, { r: 4.8, dur: s.hit + 3, spin: -1 });
          fx.converge(() => c.bone(0, 'RightHand'), 0xffffff, { n: 70, r: 3, dur: s.hit });
        },
      ]);
      return s;
    },
  },
  // ===== 루나 · 업화의 대마도사 =====
  flame: {
    name: '업화의 대현자',
    color: 0xffa04a,
    P: { main: 0xffa04a, sub: 0xfff0c8 },
    height: 2.3,
    center: 1.3,
    actors: [{ model: 'luna_flame', h: 2.3, prop: { Head: 1.05 }, tint: 0.86, emis: 0x2a2a2a }],
    gear(c) {
      const a = c.A[0],
        P = c.P,
        W = c.W;
      c.root.userData.shotFrom = () => c.bone(0, 'RightHand'); // 실제 구슬도 시전하는 손에서 (heroes/hero.js heroTip)
      W.suns = [];
      a.add(
        'Spine02',
        g => {
          for (const s of [-1, 1])
            for (let i = 0; i < 3; i++) {
              const w = new THREE.Mesh(
                GEO.sph(0.5, 16, 8),
                glowMat(i ? P.main : 0xffffff, 0.38 - i * 0.08, { map: TEX.dot }),
              );
              w.scale.set(0.5 - i * 0.08, 1.2 - i * 0.2, 0.05);
              w.position.set(s * (0.45 + i * 0.18), 0.25 - i * 0.35, -0.08);
              w.rotation.z = s * -(0.5 + i * 0.35);
              g.add(w);
            }
        },
        { pos: [0, 0.05, -0.2], dir: [0, 0, 1], up: [0, 1, 0] },
      );
      for (let i = 0; i < 3; i++) {
        const sun = new THREE.Group();
        const core = new THREE.Mesh(GEO.sph(0.09, 12, 10), neon(0xffffff));
        const halo = glowSprite(P.main, 0.8, 0.8);
        sun.add(core, halo);
        c.root.add(sun);
        W.suns.push({ sun, halo });
      }
    },
    update(c, dt, st) {
      const W = c.W,
        t = c.time;
      W.suns.forEach(({ sun, halo }, i) => {
        const an = t * (st ? 4 : 1.2) + (i / 3) * Math.PI * 2;
        sun.position.set(Math.cos(an) * 0.9, 1.4 + Math.sin(t * 2 + i) * 0.25, Math.sin(an) * 0.9);
        halo.scale.setScalar(0.8 * (1 + 0.2 * Math.sin(t * 9 + i)));
      });
    },
    attack(c) {
      const { fx, P } = c;
      return strike(
        c,
        0,
        'Cast',
        'RightHand',
        () => {
          const from = c.bone(0, 'RightHand'),
            to = c.ahead(8.5);
          comet(fx, from, to, P.main, {
            w: 0.35,
            speed: 22,
            onHit: p => {
              flashHit(fx, p, P.main, 1.3);
              fx.pillar(p, P.main, { r: 0.9, h: 4, dur: 0.6 });
              fx.disc(p, 0xff5a2a, { r: 2.4, dur: 0.8 });
              fx.shake(0.4);
            },
          });
        },
        { speed: 1.3, cut: 0.45 },
      );
    },
    special(c) {
      const { fx, P } = c,
        tgt = c.ahead(6);
      const s = strike(
        c,
        0,
        'Big',
        'RightHand',
        () => {
          const from = tgt.clone().add(V(-6, 22, -10));
          comet(fx, from, tgt, P.main, {
            w: 1.9,
            speed: 26,
            core: 0xfff4d0,
            onHit: p => {
              fx.flash('#ffd0a0', 0.8, 0.7);
              fx.shake(2);
              fx.ring(p, P.main, { r1: 12, dur: 1.1, w: 1.2 });
              fx.ring(p, 0xffffff, { r1: 7, dur: 0.7, w: 0.5 });
              fx.disc(p, 0xff6a2a, { r: 7, dur: 1.2, op: 0.8 });
              fx.sparks(p, P.main, { n: 160, speed: 16, up: 12, size: 0.35, dur: 1.6 });
              fx.pillar(p, P.main, { r: 1.6, h: 16, dur: 1, op: 0.6 });
              for (let i = 0; i < 8; i++) {
                const an = (i / 8) * Math.PI * 2,
                  q = p.clone().add(V(Math.cos(an) * 4.5, 0, Math.sin(an) * 4.5));
                wait(
                  () => {
                    fx.pillar(q, P.main, { r: 0.9, h: 7, dur: 1.1 });
                    fx.sparks(q, 0xff5a2a, { n: 20, speed: 4, up: 8, dur: 1 });
                  },
                  120 + i * 50,
                );
              }
            },
          });
        },
        { tail: 1.6 },
      );
      s.ev.push([
        0.05,
        () => {
          magicCircle(fx, c.at(), P.main, { r: 2.2, dur: s.hit + 0.5 });
          magicCircle(fx, tgt, P.main, { r: 6, dur: s.hit + 2.2 });
          fx.converge(() => c.bone(0, 'RightHand'), P.main, { n: 70, r: 3, dur: s.hit });
        },
      ]);
      return s;
    },
  },
  // ===== 실바 · 매의 눈: 백금 천공 사수 =====
  // (SHOT_AT = 기본 공격에서 실제 화살이 나가는 시점: heroes/hero.js 의 hitAt 0.27 ÷ 동작 속도 1.8)
  hawk: {
    name: '천공의 매',
    color: 0xffe08a,
    P: { main: 0xffe08a, sub: 0xbfe6ff },
    height: 2.3,
    center: 1.3,
    actors: [{ model: 'silva_hawk', h: 2.3, tint: 0.86, emis: 0x2a2a2a }],
    gear(c) {
      const a = c.A[0],
        P = c.P,
        W = c.W;
      a.add(
        'LeftHand',
        g => {
          Object.assign(W, lightBow(g, P, P.sub, 0xb5791f, 0.18));
          W.bow = g;
          c.root.userData.shotFrom = () => stringOf(c); // 실제 화살도 시위에서 나가게 (heroes/hero.js heroTip)
          // 시위에 메긴 빛 화살: 겨누는 동안만 보이고, 쏘는 순간 사라지며 같은 자리에서 빛 화살이 날아간다
          W.nock = new THREE.Group();
          const shaft = new THREE.Mesh(GEO.cyl(0.018, 0.018, 0.95, 6), glowMat(0xffffff, 0.95)),
            tip = new THREE.Mesh(bladeGeo(0.09, 0.22, 0.03, 0.5), glowMat(P.main, 0.95));
          shaft.rotation.z = Math.PI / 2;
          shaft.position.x = 0.18 - 0.475;
          tip.rotation.z = Math.PI / 2;
          tip.position.x = 0.18 - 0.95;
          W.nock.add(shaft, tip);
          W.nock.visible = false;
          g.add(W.nock);
        },
        { pos: [0, 0, 0.05], dir: [0, 0.3, 1], up: a.restDir('LeftForeArm', 'LeftHand') },
      );
      a.add(
        'Spine02',
        g => {
          for (const s of [-1, 1])
            for (let i = 0; i < 5; i++) {
              const w = new THREE.Mesh(
                bladeGeo(0.13, 0.85 - i * 0.1, 0.012, 0.55),
                glowMat(i % 2 ? P.main : 0xffffff, 0.6),
              );
              w.position.set(s * 0.1, 0.1, -0.04);
              w.rotation.set(-0.25, s * 0.3, s * -(0.75 + i * 0.3));
              g.add(w);
            }
        },
        { pos: [0, 0.05, -0.18], dir: [0, 0, 1], up: [0, 1, 0] },
      );
    },
    update(c, dt, st) {
      const W = c.W;
      W.glow.material.opacity = 0.4 + 0.2 * Math.sin(c.time * 4) + (st ? 0.35 : 0);
      aimBow(c, dt, st);
      if (!st) W.nock.visible = false;
    },
    attack(c) {
      const { fx, P } = c,
        A = c.A[0],
        speed = 1.5,
        act = A.play('Shot', { speed, fade: 0.12 }),
        pk = A.peak('Shot', 'RightHand', 0.18, 0.32),
        hit = Math.min(SHOT_AT, pk / speed);
      c.W.nock.visible = true;
      if (act) act.time = Math.max(0, pk - hit * speed); // 시위를 놓는 순간이 실제 화살이 나가는 때(공격 시작 0.15초 뒤)와 맞게 동작을 중간부터 재생
      return {
        dur: hit + 0.45,
        hit,
        ev: [
          [
            hit,
            () => {
              c.W.nock.visible = false;
              const from = stringOf(c),
                to = c.ahead(13, from.y - c.at().y);
              fx.bolt(from, to, P.main, {
                w: 0.07,
                len: 2,
                speed: 60,
                onHit: p => {
                  flashHit(fx, p, P.main, 1);
                  feathers(fx, p, P.main, { n: 8, r: 2, dur: 0.9 });
                },
              });
              fx.beam(from, to, P.main, { w: 0.05, dur: 0.2 });
              fx.ring(from, P.main, { r1: 1, dur: 0.3, y: from.y });
              fx.shake(0.2);
            },
          ],
        ],
      };
    },
    special(c) {
      const { fx, P } = c,
        tgt = c.ahead(6.5);
      const s = strike(
        c,
        0,
        'Shot',
        'RightHand',
        () => {
          const from = c.bone(0, 'LeftHand');
          // 빛의 매가 솟아올라 내리꽂힘
          const hawk = new THREE.Group();
          const body = new THREE.Mesh(GEO.oct(0.5), glowMat(0xffffff, 1));
          body.scale.set(0.6, 0.6, 1.8);
          hawk.add(body);
          const wings = [];
          for (const sd of [-1, 1]) {
            const wg = new THREE.Group();
            for (let i = 0; i < 5; i++) {
              const f = new THREE.Mesh(
                bladeGeo(0.45, 2.6 - i * 0.35, 0.02, 0.5),
                glowMat(i % 2 ? P.main : 0xffffff, 0.7),
              );
              f.position.z = -i * 0.25;
              f.rotation.set(Math.PI / 2, 0, (sd * -Math.PI) / 2 + sd * i * 0.12);
              wg.add(f);
            }
            hawk.add(wg);
            wings.push({ wg, sd });
          }
          const trail = new THREE.Mesh(GEO.cone(0.9, 7, 12), glowMat(P.main, 0.45, { map: TEX.fadeUp }));
          trail.rotation.x = -Math.PI / 2;
          trail.position.z = -3.6;
          hawk.add(trail);
          const p0 = from.clone(),
            p1 = from
              .clone()
              .add(V(0, 9, -2))
              .add(c.fwd().multiplyScalar(2)),
            p2 = tgt.clone();
          const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
          fx.add(
            hawk,
            1.1,
            k => {
              const u = easeIn(k) * 0.7 + k * 0.3,
                p = curve.getPoint(u),
                q = curve.getPoint(Math.min(1, u + 0.02));
              hawk.position.copy(p);
              hawk.lookAt(q);
              hawk.scale.setScalar(1 + k);
              for (const { wg, sd } of wings) wg.rotation.z = sd * Math.sin(k * 30) * 0.35;
              if (Math.random() < 0.7) fx.sparks(p, P.main, { n: 3, speed: 2, up: 0, dur: 0.5, grav: 0 });
            },
            () => {
              fx.flash('#fff6d0', 0.7, 0.6);
              fx.shake(1.5);
              fx.ring(p2, P.main, { r1: 10, dur: 1, w: 1 });
              fx.pillar(p2, P.main, { r: 1.1, h: 20, dur: 1.1, op: 0.55 });
              fx.sparks(p2, P.main, { n: 140, speed: 13, up: 10, size: 0.3, dur: 1.5 });
              feathers(fx, p2.clone().setY(p2.y + 1.5), P.main, { n: 50, r: 6, dur: 2.2 });
              for (let i = 0; i < 7; i++)
                wait(
                  () => {
                    const q = p2.clone().add(V(rnd(-4, 4), 0, rnd(-4, 4)));
                    fx.beam(q.clone().setY(18), q, i % 2 ? P.sub : P.main, { w: 0.16, dur: 0.4, core: 0.3 });
                    flashHit(fx, q, P.main, 0.9);
                  },
                  200 + i * 90,
                );
            },
          );
        },
        { speed: 0.8, a: 0.18, b: 0.32, tail: 1.8 },
      );
      s.ev.push([
        0.05,
        () => {
          fx.converge(() => c.bone(0, 'LeftHand'), P.main, { n: 70, r: 3, dur: s.hit });
          magicCircle(fx, c.at(), P.main, { r: 2.2, dur: s.hit + 0.4 });
          feathers(fx, c.at(0, 1, 0), P.main, { n: 18, r: 1.5 });
        },
      ]);
      return s;
    },
  },
  // ===== 실바 · 바람의 순찰자: 비취 질풍 =====
  wind: {
    name: '질풍의 무희',
    color: 0x7affc8,
    P: { main: 0x7affc8, sub: 0xffffff },
    height: 2.3,
    center: 1.3,
    actors: [{ model: 'silva_wind', h: 2.3, prop: { Head: 1.12 }, tint: 0.84, emis: 0x262626 }],
    gear(c) {
      const a = c.A[0],
        P = c.P,
        W = c.W;
      a.add(
        'LeftHand',
        g => {
          Object.assign(W, lightBow(g, P, 0xffffff, undefined, 0.18));
          W.bow = g;
          c.root.userData.shotFrom = () => stringOf(c); // 실제 화살도 시위에서 (heroes/hero.js heroTip)
          // 시위에 메긴 바람 빛 화살 세 대 (천공의 매와 같은 방식 · 쏘는 화살이 셋이라 부채꼴로): 겨누는 동안만 보이고 쏘는 순간 사라짐
          W.nock = new THREE.Group();
          for (let i = -1; i <= 1; i++) {
            const one = new THREE.Group(),
              shaft = new THREE.Mesh(
                GEO.cyl(0.022, 0.022, 0.9, 6),
                new THREE.MeshBasicMaterial({ color: i ? 0x35e0b0 : 0xc8fff0 }),
              ),
              tip = new THREE.Mesh(bladeGeo(0.1, 0.24, 0.03, 0.5), new THREE.MeshBasicMaterial({ color: 0x18c896 }));
            shaft.rotation.z = Math.PI / 2;
            shaft.position.x = -0.45;
            tip.rotation.z = Math.PI / 2;
            tip.position.x = -0.9;
            one.add(shaft, tip);
            one.position.x = 0.18;
            one.rotation.y = i * 0.16;
            W.nock.add(one);
          }
          W.nock.visible = false;
          g.add(W.nock);
        },
        { pos: [0, 0, 0.05], dir: [0, 0.3, 1], up: a.restDir('LeftForeArm', 'LeftHand') },
      );
      W.ribbons = [];
      for (let i = 0; i < 3; i++) {
        const r = new THREE.Mesh(
          GEO.tor(0.75 + i * 0.12, 0.018, 4, 48, Math.PI * 1.2),
          glowMat(i === 1 ? 0xffffff : P.main, 0.6),
        );
        c.root.add(r);
        W.ribbons.push(r);
      }
    },
    update(c, dt, st) {
      const W = c.W,
        t = c.time;
      W.glow.material.opacity = 0.4 + 0.2 * Math.sin(t * 4) + (st ? 0.35 : 0);
      aimBow(c, dt, st);
      W.nockT = Math.max(0, (W.nockT || 0) - dt);
      W.nock.visible = W.headW > 0.6 && !W.nockT; // 겨누는 동안 내내 메겨져 있고, 쏜 직후 잠깐만 비었다가 다시 메김
      W.ribbons.forEach((r, i) => {
        r.position.y = 0.5 + i * 0.45 + Math.sin(t * 1.5 + i) * 0.1;
        r.rotation.set(
          Math.PI / 2 + Math.sin(t + i) * 0.25,
          Math.cos(t * 0.8 + i) * 0.2,
          t * (st ? 7 : 2) * (i % 2 ? -1 : 1),
        );
      });
    },
    attack(c) {
      const { fx, P } = c;

      return strike(
        c,
        0,
        'Shot',
        'RightHand',
        () => {
          c.W.nockT = 0.12;
          const from = stringOf(c);
          for (let i = 0; i < 3; i++) {
            const to = c.ahead(12, 1, (i - 1) * 2.4);
            fx.bolt(from, to, i === 1 ? 0xffffff : P.main, {
              w: 0.06,
              len: 1.6,
              speed: 55,
              onHit: p => {
                flashHit(fx, p, P.main, 0.8);
                tornado(fx, p, p, P.main, { h: 2.2, dur: 0.7, r: 0.5 });
              },
            });
          }
          fx.ring(from, P.main, { r1: 1.4, dur: 0.35, y: from.y });
          fx.shake(0.2);
        },
        { speed: 1.9, a: 0.18, b: 0.32, cut: 0.4 },
      );
    },
    special(c) {
      const { fx, P } = c;

      const s = strike(
        c,
        0,
        'Shot',
        'RightHand',
        () => {
          c.W.nockT = 0.12;
          fx.flash('#e0fff4', 0.5, 0.5);
          fx.shake(1);
          tornado(fx, c.ahead(1.5), c.ahead(12), P.main, { h: 9, dur: 2.6, r: 1.6 });
          wait(() => tornado(fx, c.ahead(1.5, 0, -2.5), c.ahead(11, 0, -4), P.main, { h: 6, dur: 2.2, r: 1.1 }), 150);
          wait(() => tornado(fx, c.ahead(1.5, 0, 2.5), c.ahead(11, 0, 4), P.main, { h: 6, dur: 2.2, r: 1.1 }), 300);
          const from = stringOf(c);
          for (let i = 0; i < 14; i++)
            wait(() => {
              const an = i * 0.9;
              fx.bolt(from, c.ahead(13, 1 + Math.sin(an) * 1.5, Math.cos(an) * 3), i % 2 ? P.main : 0xffffff, {
                w: 0.05,
                len: 1.4,
                speed: 50,
                onHit: p => fx.sparks(p, P.main, { n: 12, speed: 4, dur: 0.5 }),
              });
            }, i * 60);
        },
        { a: 0.18, b: 0.32, tail: 2.2 },
      );
      s.ev.push([
        0.05,
        () => {
          fx.converge(() => c.bone(0, 'LeftHand'), P.main, { n: 70, r: 3, dur: s.hit });
          tornado(fx, c.at(), c.at(), P.main, { h: 3.5, dur: s.hit + 0.2, r: 0.9 });
        },
      ]);
      return s;
    },
  },
  // ===== 서윤 · 천기권사 / 백호권성: 기관총 아기 고양이 소환 (두 분기 모두 같은 고양이 동작 · 고양이 모델과 색만 다름) =====
  catgun: catGunner({ name: '냥냥 기관총 (용)', color: 0x6ae4ff, model: 'cat_dragon', punch: ['JabR', 'RightHand'] }),
  catshield: catGunner({
    name: '냥냥 기관총 (호)',
    color: 0xffa24a,
    model: 'cat_tiger',
    punch: ['SpinKick', 'RightFoot'],
  }),
};

// ---------- 배우 · 무기 · 동작을 묶어 화면용 형태로 ----------
export async function buildForm(id, fx) {
  const D = SPEC[id];
  const root = new THREE.Group(),
    A = [];
  for (const s of D.actors) {
    const a = await makeActor(s.model, s.h, s.prop, {
      deblush: !/^(mech|cat)_/.test(s.model),
      calm: s.calm,
      rebase: s.rebase,
    });
    if (s.tint)
      a.hero.root.traverse(m => {
        if (m.isMesh && m.material?.map) {
          m.material.color.setScalar(s.tint);
          if (s.emis) m.material.emissive.setHex(s.emis);
        }
      });
    a.holder.position.set(...(s.pos || [0, 0, 0]));
    a.holder.rotation.y = s.rot || 0;
    a.holder.updateMatrixWorld(true);
    a.spec = s;
    root.add(a.holder);
    A.push(a);
  }
  root.updateMatrixWorld(true);
  let time = 0;
  const run = runner(),
    W = {},
    hooks = {};
  const c = {
    fx,
    A,
    P: D.P,
    root,
    W,
    hooks,
    get time() {
      return time;
    },
    fwd: () => V(0, 0, 1).transformDirection(root.matrixWorld),
    bone: (i, b) => A[i].bones[b].getWorldPosition(V()),
    obj: o => o.getWorldPosition(V()),
    ahead: (d, y = 0, x = 0) => root.localToWorld(V(x, y, d)),
    at: (x = 0, y = 0, z = 0) => root.localToWorld(V(x, y, z)), // 형태 기준 위치 (게임 안에서는 영웅 위치)
  };
  D.gear?.(c);
  let transform = null;
  let walking = false,
    moving = false;
  // 게임 안 이동: 동작 중이 아니면 걷기 ↔ 대기 · 공격·필살 동작 중이면 상체는 동작, 다리는 걷기 (kit.js setLegs)
  function move(on) {
    moving = !!on;
    for (const a of A) if (!a.spec.follow) a.setLegs(moving && run.busy);
    if (run.busy) {
      walking = false;
      return;
    }
    if (moving === walking) return;
    walking = moving;
    for (const a of A) {
      if (a.spec.follow) continue;
      if (on && a.has('Walk')) a.play('Walk', { loop: true, fade: 0.2 });
      else a.idle(0.25);
    }
  }
  function play(name) {
    if (run.busy || transform) return;
    walking = false;
    for (const a of A) if (!a.spec.follow) a.setLegs(moving); // 걷는 중에 시작한 동작은 처음부터 상체만
    const act = D[name]?.(c);
    if (!act) {
      for (const a of A) a.setLegs(false);
      return;
    }
    const done = act.done;
    run.start({
      ...act,
      done: () => {
        done?.();
        for (const a of A) {
          a.setLegs(false);
          if (moving && !a.spec.follow && a.has('Walk')) a.play('Walk', { loop: true, fade: 0.25 });
          else a.idle(0.35);
        }
        walking = moving;
      },
    });
    return act;
  }
  // 스킬 몸짓: 평소 모습에 따로 동작이 없는 스킬을 쓸 때 (render/awaken-form.js mirrorSkill) — [클립, 빠르기, 시작 초, 길이 초]
  function skill() {
    const s = D.skill,
      a = A[0];
    if (transform || !s || !a.has(s[0])) return;
    run.stop(); // 평타 동작 중이면 끊고 스킬 몸짓을 먼저
    for (const x of A) x.setLegs(false);
    const act = a.play(s[0], { fade: 0.12, speed: s[1] });
    if (act) act.time = s[2];
    walking = false;
    run.start({
      dur: s[3],
      done: () => {
        if (moving && a.has('Walk')) a.play('Walk', { loop: true, fade: 0.25 });
        else a.idle(0.3);
        walking = moving;
      },
    });
  }
  function assemble() {
    run.stop();
    walking = false;
    for (const a of A) {
      a.setLegs(false);
      a.idle(0);
    }
    for (const a of A)
      if (a.spec.follow) {
        a.fw = null;
        a.yawW = null;
        a.walking = false;
        a.holder.position.set(...a.spec.pos);
        a.holder.rotation.y = a.spec.rot || 0;
      } // 변신 때마다 서윤 옆에서 시작
    root.updateMatrixWorld(true);
    for (const a of A) {
      a.holder.visible = false;
      wait(
        () => {
          a.holder.visible = true;
          const b = a.holder.getWorldPosition(V());
          reveal([a.holder], fx, D.color, { h: a.spec.h * 1.05, dur: 0.9 + a.spec.h * 0.15, base: b });
          magicCircle(fx, b, D.color, { r: a.spec.h * 0.45 + 0.6, dur: 2.2 });
          fx.pillar(b, D.color, { r: a.spec.h * 0.12 + 0.2, h: a.spec.h * 3, dur: 1.2, op: 0.22 });
        },
        (a.spec.delay || 0) * 1000,
      );
    }
    fx.converge(V(0, D.center, 0).applyMatrix4(root.matrixWorld), 0xffffff, { n: 60, r: D.height * 0.8, dur: 1 });
    const end = Math.max(...A.map(a => (a.spec.delay || 0) + 0.9 + a.spec.h * 0.15)) + 0.3;
    transform = { t: 0, dur: end };
  }
  // 따라오는 배우(고양이): 서윤(배우 0 = 영웅 자리) 옆 뒤의 자리로 걸어서 따라감. 동작 중엔 그 자리에서 공격
  const _q = V(),
    _d = V();
  function follow(dt) {
    const lead = A[0].holder.getWorldPosition(_q),
      yaw = root.rotation.y;
    for (const a of A) {
      if (!a.spec.follow) continue;
      const [ox, , oz] = a.spec.pos,
        s = root.scale.x;
      const want = V(
        lead.x + (Math.cos(yaw) * ox + Math.sin(yaw) * oz) * s,
        lead.y,
        lead.z + (-Math.sin(yaw) * ox + Math.cos(yaw) * oz) * s,
      );
      if (!a.fw) a.fw = a.holder.getWorldPosition(V());
      a.fw.y = lead.y;
      _d.subVectors(want, a.fw).setY(0);
      const dist = _d.length();
      if (dist > 14 * s) a.fw.copy(want); // 순간이동 등으로 너무 멀어지면 바로 옆으로
      const go =
        (a.spec.float || !transform) &&
        dist > (a.spec.float ? 0.12 : 0.35) * s &&
        (a.spec.float || !run.busy || dist > 6 * s); // 떠 있는 배우는 공격 중에도 계속 따라옴
      if (go) {
        const step = Math.min(dist, (a.spec.float ? Math.max(0.8, dist * 5.5) : Math.max(2.2, dist * 2.2)) * s * dt);
        a.fw.addScaledVector(_d.normalize(), step);
        a.moveYaw = Math.atan2(_d.x, _d.z);
        if (!a.spec.float && !a.walking && !run.busy && a.has('Walk')) {
          a.walking = true;
          a.play('Walk', { loop: true, fade: 0.2 });
        }
      } else if (a.walking) {
        a.walking = false;
        if (!run.busy) a.idle(0.3);
      }
      // 서윤이 가까이 오면 겹치지 않게 비켜섬
      _d.subVectors(a.fw, lead).setY(0);
      const near = _d.length(),
        minG = (a.spec.gap ?? 2.4) * s;
      if (near < minG) {
        if (near < 1e-3) _d.set(1, 0, 0);
        a.fw.addScaledVector(_d.normalize(), Math.min(minG - near, 7 * s * dt));
      }
      // 걸을 땐 가는 방향, 서 있거나 공격할 땐 서윤과 같은 방향(+약간 안쪽)
      const face = go && !run.busy && !a.spec.float ? a.moveYaw : yaw + (a.spec.rot || 0);
      let dy = face - (a.yawW ?? face);
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      a.yawW = (a.yawW ?? face) + dy * Math.min(1, dt * 8);
      a.holder.position.copy(root.worldToLocal(a.fw.clone()));
      a.holder.rotation.y = a.yawW - yaw;
    }
  }
  const _lp = V();
  let spd = 0,
    hadLp = false;
  function update(dt) {
    time += dt;
    // 실제 이동 속도 → 걷기 빠르기 (1~2.1배)
    {
      const p = root.position;
      if (hadLp && dt > 0) {
        const v = Math.hypot(p.x - _lp.x, p.z - _lp.z) / dt;
        spd += (Math.min(v, 12) - spd) * Math.min(1, dt * 8);
      }
      _lp.copy(p);
      hadLp = true;
      for (const a of A)
        if (!a.spec.follow && a.stride > 0.05)
          a.setWalkRate(Math.max(1, Math.min(2.1, spd / ((a.stride * root.scale.x) / a.walkDur))));
    }
    for (const a of A) a.update(dt);
    run.update(dt);
    follow(dt);
    if (transform) {
      transform.t += dt;
      if (transform.t >= transform.dur) {
        transform = null;
        fx.ring(root.getWorldPosition(V()), D.color, { r1: D.height + 2, dur: 0.6 });
        fx.flash('#ffffff', 0.35, 0.4);
      }
    }
    root.updateMatrixWorld(true);
    D.update?.(c, dt, run.cur);
  }
  return {
    root,
    hooks,
    update,
    play,
    skill,
    move,
    assemble,
    dbg: { A },
    midX: (D.actors.find(s => s.follow)?.pos[0] || 0) / 2,
    reach: D.reach ?? (D.height > 4 ? 4 : 3),
    get acting() {
      return run.busy;
    },
    height: D.height,
    center: D.center,
    name: D.name,
    color: D.color,
    busy: () => run.busy || !!transform,
  };
}
