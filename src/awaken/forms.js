// 각성 형태 8종 (로봇 2 · 루나 2 · 실바 2 · 서윤 소환 2) — Meshy 리깅 모델 + 코드로 만든 무기 + 연출
import { THREE, toon, neon, glowMat, GEO, bladeGeo, shapeGeo, part, grp, TEX, ease, easeOut, easeIn, backOut, seg, clamp01, lerp, wait } from './common.js';
import { makeActor, runner, reveal, magicCircle, comet } from './kit.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const glowSprite = (col, size, op = .7) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.dot, color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); m.scale.setScalar(size); return m; };

// ---------- 효과 조각 ----------
// 솟아오르는 얼음 결정
function crystals(fx, p, col, { n = 10, r = 3, h = 1.6, dur = 2, delay = 0 } = {}) {
  const g = new THREE.Group(); g.position.copy(p).setY(fx.y0);
  const mI = toon(0xe8f8ff, { transparent: true, opacity: .92, emissive: 0x3a7aa0 }), items = [];
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * r, s = rnd(.5, 1) * h;
    const m = new THREE.Mesh(GEO.cone(.22, 1, 5), mI); m.userData.keepGeo = true; m.position.set(Math.cos(a) * rr, 0, Math.sin(a) * rr); m.rotation.set(rnd(-.35, .35), rnd(0, 6), rnd(-.35, .35));
    const gl = new THREE.Mesh(GEO.cone(.3, 1.15, 5), glowMat(col, .35)); gl.userData.keepGeo = true; m.add(gl);
    g.add(m); items.push({ m, s, d: Math.random() * .25 });
  }
  fx.add(g, dur + delay, k => {
    const t = k * (dur + delay) - delay;
    for (const it of items) { const u = backOut(seg(t, it.d, it.d + .22)) * (1 - easeIn(seg(t, dur * .8, dur))); it.m.scale.set(u * it.s * .7, Math.max(.001, u * it.s), u * it.s * .7); it.m.position.y = u * it.s * .45; }
  }, () => fx.sparks(p.clone().setY(.5), 0xffffff, { n: 50, speed: 6, up: 4, dur: .8, size: .2 }));
}
// 회오리 (위로 갈수록 넓어지는 빛 고리 + 바람 조각)
function tornado(fx, from, to, col, { h = 6, dur = 2.2, r = 1.2 } = {}) {
  const g = new THREE.Group(), rings = [];
  for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(GEO.tor(1, .035, 4, 40, Math.PI * 1.4), glowMat(col, i % 2 ? .35 : .6)); m.userData.keepGeo = true; m.rotation.x = Math.PI / 2; g.add(m); rings.push(m); }
  const core = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.6, r * .3, h, 24, 1, true), glowMat(col, .07, { map: TEX.fadeUp })); core.position.y = h / 2; g.add(core);
  fx.add(g, dur, (k, dt) => {
    g.position.copy(from).lerp(to, ease(k)).setY(fx.y0);
    const s = easeOut(seg(k, 0, .15)) * (1 - easeIn(seg(k, .85, 1)));
    rings.forEach((m, i) => { const y = (i / 8) * h; m.position.y = y; m.scale.setScalar(s * r * (.35 + i / 8 * 1.3)); m.rotation.z += dt * (8 - i * .4); });
    core.scale.set(s, 1, s); core.rotation.y += dt * 6;
    if (Math.random() < .6) fx.sparks(g.position.clone().setY(rnd(.2, h * .7)), col, { n: 2, speed: 5, up: 1, dur: .5, size: .15, grav: 0 });
  });
}
// 육각 보호막 돔
function dome(fx, p, col, { r = 3.5, dur = 2.2 } = {}) {
  const g = new THREE.Group(); g.position.copy(p).setY(fx.y0);
  const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), glowMat(col, .18));
  const wire = new THREE.Mesh(new THREE.IcosahedronGeometry(1.01, 2), glowMat(0xffffff, .55, { wireframe: true }));
  g.add(shell, wire);
  fx.add(g, dur, (k, dt) => { const s = r * backOut(seg(k, 0, .2)) * (1 - easeIn(seg(k, .85, 1))); g.scale.set(s, s * .8, s); wire.rotation.y += dt * .6; shell.material.opacity = .18 + .12 * Math.sin(k * 40); wire.material.opacity = .55 * (1 - seg(k, .85, 1)); });
}
// 빛 깃털이 흩날림
function feathers(fx, p, col, { n = 24, r = 2.5, dur = 1.8 } = {}) {
  const g = new THREE.Group(), items = [];
  for (let i = 0; i < n; i++) { const m = new THREE.Mesh(bladeGeo(.1, .34, .005, .6), glowMat(i % 3 ? col : 0xffffff, .55)); m.userData.keepGeo = true; g.add(m); items.push({ m, v: V(rnd(-1, 1), rnd(.5, 2), rnd(-1, 1)).multiplyScalar(r), s: rnd(2, 6) }); }
  g.position.copy(p);
  fx.add(g, dur, (k, dt) => { for (const it of items) { it.m.position.addScaledVector(it.v, dt); it.v.multiplyScalar(Math.pow(.2, dt)); it.v.y -= dt * .8; it.m.rotation.x += dt * it.s; it.m.rotation.y += dt * it.s * .7; it.m.material.opacity = .9 * (1 - k); } });
}

// ---------- 무기 · 장비 ----------
const M = {
  white: toon(0xf6f7fb), pearl: toon(0xe9ecf5), silver: toon(0xb9c0d0), gold: toon(0xffcf5a, { emissive: 0x3a2400 }), navy: toon(0x2a3150),
  dark: toon(0x2b2d36), black: toon(0x17181e), red: toon(0xc8202e), jade: toon(0x5fe0b0), wood: toon(0x8a5a3a),
};
function paladinSword(g, P) { // 성기사 대검 (손잡이 원점 · +Z = 칼끝)
  const b = grp(g, [0, 0, 0], [Math.PI / 2, 0, 0]);
  part(b, GEO.cyl(.06, .06, .55, 10), M.navy, { p: [0, -.12, 0], ol: .01 });
  part(b, GEO.sph(.1, 12, 10), M.gold, { p: [0, -.42, 0], ol: .01 });
  part(b, shapeGeo([[-.6, 0], [-.15, .08], [0, .2], [.15, .08], [.6, 0], [.15, -.06], [-.15, -.06]], .1, .02), M.gold, { p: [0, .2, 0], ol: .012 });
  part(b, GEO.oct(.09), neon(P.sub), { p: [0, .24, .07], ol: 0 });
  part(b, bladeGeo(.34, 3.2, .07, .16), M.white, { p: [0, .26, 0], ol: .014 });
  part(b, bladeGeo(.12, 2.9, .09, .12), M.gold, { p: [0, .34, 0], ol: 0 });
  const edge = new THREE.Mesh(bladeGeo(.48, 3.45, .02, .18), glowMat(P.sub, .35)); edge.position.y = .2; b.add(edge);
  return edge;
}
function paladinShield(g, P) { // 연 모양 탑 방패 (+Z = 앞면)
  part(g, shapeGeo([[-.75, .9], [.75, .9], [.8, -.1], [0, -1.35], [-.8, -.1]], .14, .05), M.white, { ol: .015 });
  part(g, shapeGeo([[-.6, .78], [.6, .78], [.64, -.08], [0, -1.15], [-.64, -.08]], .1, .03), M.gold, { p: [0, 0, .06], ol: 0 });
  part(g, shapeGeo([[-.48, .68], [.48, .68], [.5, -.07], [0, -.95], [-.5, -.07]], .1, .03), M.pearl, { p: [0, 0, .1], ol: 0 });
  part(g, GEO.box(.12, 1.3, .06), M.gold, { p: [0, -.08, .16], ol: 0 }); part(g, GEO.box(.8, .12, .06), M.gold, { p: [0, .22, .16], ol: 0 });
  const gem = part(g, GEO.oct(.16), neon(P.sub), { p: [0, .22, .22], ol: 0 });
  const halo = new THREE.Mesh(GEO.ring(.2, .34, 32), glowMat(P.sub, .35)); halo.position.set(0, .22, .23); g.add(halo);
  return gem;
}
function busterSaw(g, P) { // 팔뚝 회전 톱 + 붉은 날 (+Z = 앞)
  part(g, GEO.rbox(.42, .42, 1.4, .08), M.dark, { p: [0, 0, .1], ol: .012 });
  part(g, GEO.rbox(.46, .2, .9, .05), M.red, { p: [0, .2, .1], ol: .01 });
  const saw = grp(g, [0, 0, 1.2], [0, Math.PI / 2, 0]);
  part(saw, GEO.cyl(.95, .95, .07, 32), M.silver, { r: [Math.PI / 2, 0, 0], ol: .012 });
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; part(saw, GEO.cone(.13, .3, 3), M.silver, { p: [Math.cos(a) * 1.02, Math.sin(a) * 1.02, 0], r: [0, 0, a - Math.PI / 2 - .4], ol: .008 }); }
  part(saw, GEO.cyl(.35, .35, .12, 24), M.red, { r: [Math.PI / 2, 0, 0], ol: .01 });
  const ring = new THREE.Mesh(GEO.ring(.6, 1.25, 48), glowMat(P.main, .3)); saw.add(ring);
  return { saw, ring };
}
function lightBow(g, P, col2) { // 빛의 활 (손잡이 원점 · 활대 = ±Z · 줄 = -X 쪽)
  const pts = []; for (let i = 0; i <= 24; i++) { const u = i / 24 * 2 - 1; pts.push(V(Math.abs(u) ** 1.6 * .16 + .02, 0, u * .62)); }
  const curve = new THREE.CatmullRomCurve3(pts), tube = new THREE.TubeGeometry(curve, 48, .028, 6);
  const limb = new THREE.Mesh(tube, M.white); g.add(limb);
  const glow = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, .05, 6), glowMat(P.main, .45)); g.add(glow);
  for (const s of [-1, 1]) { part(g, bladeGeo(.09, .3, .03, .4), M.gold, { p: [.18, 0, s * .62], r: [s * Math.PI / 2, 0, 0], ol: 0 }); part(g, GEO.oct(.045), neon(col2), { p: [.2, 0, s * .6], ol: 0 }); }
  for (const s of [-1, 1]) { const w = new THREE.Mesh(bladeGeo(.16, .55, .01, .5), glowMat(col2, .55)); w.position.set(.15, 0, s * .32); w.rotation.set(0, s * .5, -Math.PI / 2); g.add(w); }
  part(g, GEO.cyl(.04, .04, .16, 8), M.gold, { r: [Math.PI / 2, 0, 0], ol: 0 });
  const str = new THREE.Mesh(GEO.cyl(.006, .006, 1.3, 4), glowMat(0xffffff, .9)); str.rotation.x = Math.PI / 2; str.position.x = .0; g.add(str);
  return { glow, str };
}
function catCannon(g, P) { // 고양이 대포 (+Z = 총구)
  part(g, GEO.rbox(.55, .5, 1.1, .12), M.white, { p: [0, .05, .2], ol: .012 });
  part(g, GEO.cyl(.2, .22, 1.2, 20), M.pearl, { p: [0, .08, 1.15], r: [Math.PI / 2, 0, 0], ol: .012 });
  for (let i = 0; i < 3; i++) part(g, GEO.tor(.23, .035, 6, 24), neon(P.main), { p: [0, .08, .8 + i * .25], ol: 0 });
  part(g, GEO.cyl(.27, .24, .2, 20), M.white, { p: [0, .08, 1.8], r: [Math.PI / 2, 0, 0], ol: .012 });
  // 고양이 귀 장식 + 발바닥 문양
  for (const s of [-1, 1]) part(g, GEO.cone(.12, .22, 3), M.pearl, { p: [s * .18, .38, -.05], ol: .01 });
  const paw = new THREE.Mesh(GEO.sph(.1, 10, 8), neon(P.main)); paw.scale.set(1, 1, .3); paw.position.set(0, .06, -.36); g.add(paw);
  for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(GEO.sph(.045, 8, 6), neon(P.main)); t.scale.set(1, 1, .3); t.position.set((i - 1) * .08, .17 - Math.abs(i - 1) * .02, -.36); g.add(t); }
  part(g, GEO.rbox(.14, .35, .2, .04), M.dark, { p: [0, -.3, .2], ol: .01 });
  const mz = grp(g, [0, .08, 1.95]);
  const glow = new THREE.Mesh(GEO.sph(.2, 12, 10), glowMat(P.main, .6)); mz.add(glow);
  return { mz, glow };
}
function catShield(g, P) { // 고양이 얼굴 대방패 (+Z = 앞면)
  part(g, GEO.cyl(1.05, 1.05, .18, 40), M.white, { r: [Math.PI / 2, 0, 0], ol: .015 });
  part(g, GEO.tor(1.0, .07, 8, 48), M.gold, { p: [0, 0, .06], ol: 0 });
  for (const s of [-1, 1]) part(g, shapeGeo([[0, 0], [.32, 0], [.12, .45]], .14, .03), M.white, { p: [s * .62 - (s > 0 ? .3 : 0), .72, 0], r: [0, 0, s * -.25], ol: .012 });
  part(g, GEO.cyl(.75, .75, .06, 40), M.pearl, { p: [0, 0, .11], r: [Math.PI / 2, 0, 0], ol: 0 });
  const face = grp(g, [0, 0, .16]);
  for (const s of [-1, 1]) { part(face, GEO.sph(.12, 12, 8), neon(P.main), { p: [s * .3, .15, 0], s: [1, 1.2, .3], ol: 0 }); for (let i = 0; i < 2; i++) part(face, GEO.box(.36, .025, .02), M.gold, { p: [s * .55, -.08 - i * .1, 0], r: [0, 0, s * (i ? .15 : -.08)], ol: 0 }); }
  part(face, GEO.sph(.06, 8, 6), M.gold, { p: [0, -.05, 0], s: [1.3, 1, .4], ol: 0 });
  const halo = new THREE.Mesh(GEO.ring(1.08, 1.35, 48), glowMat(P.main, .35)); g.add(halo);
  return { halo };
}


// ---------- 동작 도우미 ----------
// 배우 i 가 clip 을 재생, 손 속도가 가장 빠른 순간(타격)에 fn
// cut: 타격 뒤 이만큼만 보이고 끝냄 (게임에서 다음 공격이 빨리 이어지게, 회수 동작 생략)
const strike = (c, i, clip, bone, fn, { speed = 1, a = 0, b = 1, tail = .25, extra = [], tick, cut } = {}) => {
  const A = c.A[i]; A.play(clip, { speed, fade: .15 });
  const hit = A.peak(clip, bone, a, b) / speed, dur = A.dur(clip) / speed;
  return { dur: cut != null ? Math.min(dur + tail, hit + cut) : dur + tail, ev: [[hit, fn], ...extra], tick, hit };
};
const flashHit = (fx, p, col, k = 1) => { fx.sparks(p, col, { n: Math.round(40 * k), speed: 7 * k, up: 4, size: .2 + .05 * k, dur: .8 }); fx.sparks(p, 0xffffff, { n: Math.round(15 * k), speed: 4 * k, up: 3, size: .15, dur: .5 }); fx.ring(p, col, { r1: 2.5 * k, dur: .5, w: .3 }); fx.disc(p, col, { r: 1.8 * k, dur: .35 }); };

// ---------- 형태 정의 ----------
// 고양이 동작이 상체·고개를 좌우로 크게 비틂(최대 80°) → 척추·목·머리 움직임은 일부만 남김
const CAT_CALM = { Spine: .2, Spine01: .2, Spine02: .3, neck: .15, Head: .1 };

export const SPEC = {
  // ===== 세라 · 성기사: 순백 · 금빛 거대 기사 로봇 =====
  seraph: {
    name: '아이언 세라프', color: 0xffd76a, P: { main: 0xffd76a, sub: 0x9fe8ff }, height: 4.4, center: 2.2,
    actors: [{ model: 'mech_paladin_sd', h: 4.4 }],
    gear(c) {
      const a = c.A[0], P = c.P, W = c.W;
      W.swordG = a.add('RightHand', g => { W.edge = paladinSword(g, P); }, { pos: [0, -.05, .12], dir: [.1, -.75, 1], up: a.restDir('RightForeArm', 'RightHand') });
      a.add('LeftForeArm', g => { W.gem = paladinShield(g, P); g.scale.setScalar(.55); }, { pos: [.36, -.2, .12], dir: [1, 0, .75], up: [0, 1, 0] });
      a.add('Head', g => {
        const halo = new THREE.Group(); g.add(halo); W.halo = halo; halo.scale.setScalar(1.3);
        halo.add(new THREE.Mesh(GEO.tor(.7, .035, 6, 64), glowMat(P.main, .95)), new THREE.Mesh(GEO.ring(.55, .95, 64), glowMat(P.main, .18)));
        for (let i = 0; i < 12; i++) { const s = new THREE.Mesh(bladeGeo(.07, .3, .01, .5), glowMat(0xffffff, .8)); const an = i / 12 * Math.PI * 2; s.position.set(Math.cos(an) * .82, Math.sin(an) * .82, 0); s.rotation.z = an - Math.PI / 2; halo.add(s); }
      }, { pos: [0, .9, -.95], dir: [0, 0, 1], up: [0, 1, 0] });
      a.add('Spine02', g => { const core = new THREE.Mesh(GEO.oct(.22), neon(P.sub)); g.add(core); const gl = glowSprite(P.sub, 1.6, .45); g.add(gl); W.core = gl; }, { pos: [0, .25, .42], dir: [0, 0, 1], up: [0, 1, 0] });
    },
    update(c, dt, st) { const W = c.W, t = c.time; W.halo.rotation.z += dt * .4; W.edge.material.opacity = .3 + .12 * Math.sin(t * 5) + (st ? .3 : 0); W.core.material.opacity = .35 + .15 * Math.sin(t * 3); W.swordG.children[0].scale.setScalar(W.big ? 1 + W.big * 1.4 : 1); },
    attack(c) {
      const { fx, P } = c;
      return strike(c, 0, 'Slash', 'RightHand', () => {
        const p = c.ahead(4.2, 0); fx.slash(c.ahead(0, 0), 0, 5.2, P.main, { y: 2.4, w: 1.6, arc: 2.8, tilt: .35, dur: .4 }); fx.slash(c.ahead(0, 0), 0, 4.6, 0xffffff, { y: 2.2, w: .6, arc: 2.4, tilt: .35, dur: .3 });
        flashHit(fx, p, P.main, 1.6); fx.scar(c.ahead(1.5), c.ahead(7), P.main, { w: .9, dur: 1 }); fx.shake(.55); feathers(fx, p.clone().setY(p.y + 2), P.main, { n: 14 });
      }, { speed: 1.6, cut: .4 });
    },
    special(c) {
      const { fx, P, W } = c, a = c.A[0];
      const s = strike(c, 0, 'Judgment', 'RightHand', () => {
        fx.flash('#fff6d8', .7, .6); fx.shake(1.4);
        for (let i = 0; i < 9; i++) wait(() => { const p = c.ahead(2.5 + i * 1.6); fx.pillar(p, i % 2 ? P.main : 0xffffff, { r: 1.1, h: 22, dur: .9 }); fx.ring(p, P.main, { r1: 3.2, dur: .55 }); fx.sparks(p, P.main, { n: 30, speed: 7, up: 6, dur: 1 }); }, i * 55);
        fx.scar(c.ahead(1.5), c.ahead(17), P.main, { w: 2.2, dur: 2.4 }); fx.scar(c.ahead(1.5), c.ahead(17), 0xffffff, { w: .6, dur: 2.4 });
        feathers(fx, c.ahead(1, 4), P.main, { n: 40, r: 5, dur: 2.4 });
      }, { tail: .6, tick: t => { W.big = easeOut(seg(t, .1, .9)) * (1 - seg(t, 2.4, 3)); } });
      const pre = Math.max(.3, s.hit - 1.2);
      s.ev.push([.05, () => { magicCircle(fx, c.at(), P.main, { r: 5.5, dur: s.hit + 1 }); fx.converge(() => c.obj(W.swordG).add(V(0, 1.5, 0)), 0xffffff, { n: 90, r: 5, dur: s.hit }); }], [pre, () => fx.pillar(c.at(), P.main, { r: 1.8, h: 26, dur: 1.2, op: .16 })]);
      s.done = () => { W.big = 0; };
      return s;
    },
  },
  // ===== 세라 · 광전사: 건메탈 폭주 로봇 + 회전 톱 =====
  buster: {
    name: '블러드 버스터', color: 0xff3a3a, P: { main: 0xff3a3a, sub: 0xffb36a }, height: 4.4, center: 2.2,
    actors: [{ model: 'mech_berserk_sd', h: 4.4, tint: 2, emis: 0x2a1418 }],
    gear(c) {
      const a = c.A[0], P = c.P, W = c.W;
      a.add('RightForeArm', g => { Object.assign(W, busterSaw(g, P)); }, { pos: [0, 0, 0], dir: a.restDir('RightForeArm', 'RightHand'), up: [0, 0, 1] });
      W.flames = [];
      a.add('Spine02', g => { for (const s of [-1, 1]) { const f = new THREE.Mesh(GEO.cone(.2, 1.4, 12), glowMat(P.sub, .8, { map: TEX.fadeUp })); f.position.set(s * .45, .9, 0); g.add(f); W.flames.push(f); const f2 = new THREE.Mesh(GEO.cone(.1, .9, 10), glowMat(0xffffff, .9, { map: TEX.fadeUp })); f2.position.set(s * .45, .75, 0); g.add(f2); W.flames.push(f2); } }, { pos: [0, .55, -1.0], dir: [0, 0, 1], up: [0, 1, 0] });
      a.add('Head', g => { const e = new THREE.Mesh(GEO.plane(1.3, .5), glowMat(P.main, .6, { map: TEX.dot })); g.add(e); W.eye = e; }, { pos: [0, .7, .85], dir: [0, 0, 1], up: [0, 1, 0] });
    },
    update(c, dt, st) { const W = c.W, rage = st ? 1 : 0; W.saw.rotation.z += dt * (4 + rage * 30); W.ring.material.opacity = .25 + rage * .4; for (const f of W.flames) f.scale.set(1, (.7 + .5 * Math.random()) * (1 + rage), 1); W.eye.material.opacity = .45 + .3 * Math.random() * (1 + rage); },
    attack(c) {
      const { fx, P } = c;
      return strike(c, 0, 'Hammer', 'RightHand', () => {
        const p = c.ahead(3.8); fx.slash(c.ahead(0), 0, 4.8, P.main, { y: 1.6, w: 1.4, arc: 2.6, tilt: -.25, dur: .35, dir: -1 });
        flashHit(fx, p, P.sub, 1.8); fx.pillar(p, P.main, { r: 1, h: 4, dur: .5 }); for (let i = 0; i < 5; i++) { const an = (i - 2) * .35; fx.scar(p, p.clone().add(V(Math.sin(an) * 4, 0, Math.cos(an) * 4)), P.main, { w: .4, dur: 1.4 }); } fx.shake(.8);
      }, { speed: 1.6, cut: .4 });
    },
    special(c) {
      const { fx, P } = c, a = c.A[0];
      a.play('Spin', { fade: .15 }); const d1 = a.dur('Spin');
      const ev = [];
      for (let i = 0; i < 6; i++) ev.push([.25 + i * (d1 - .5) / 6, () => { fx.slash(c.at(), i * 1.05, 4.5 + i * .3, i % 2 ? P.sub : P.main, { y: 1 + i * .5, w: 1.3, arc: 3, dur: .3 }); fx.sparks(c.at(0, 2, 0), P.sub, { n: 25, speed: 9, up: 3, dur: .5 }); fx.shake(.3); }]);
      const slamHit = a.peak('Slam', 'RightHand', .3, 1);
      ev.push([d1, () => { a.play('Slam', { fade: .15 }); fx.converge(c.at(0, 3, 0), P.main, { n: 80, r: 6, dur: slamHit }); }]);
      ev.push([d1 + slamHit, () => {
        fx.flash('#ff7a6a', .6, .5); fx.shake(1.8); const p = c.ahead(2.5);
        fx.ring(p, P.main, { r1: 12, dur: 1, w: 1 }); fx.ring(p, P.sub, { r1: 8, dur: .8, w: .5 }); fx.disc(p, P.sub, { r: 6, dur: .5 });
        for (let i = 0; i < 10; i++) { const an = i / 10 * Math.PI * 2; const q = p.clone().add(V(Math.cos(an) * 6, 0, Math.sin(an) * 6)); fx.scar(p, q, P.main, { w: .6, dur: 2 }); wait(() => { fx.pillar(q, i % 2 ? P.sub : P.main, { r: .8, h: 9, dur: .8 }); fx.sparks(q, P.sub, { n: 25, speed: 6, up: 7 }); }, 80 + i * 40); }
        fx.sparks(p, 0xffffff, { n: 120, speed: 14, up: 9, size: .3, dur: 1.4 });
      }]);
      return { dur: d1 + a.dur('Slam') + .3, ev };
    },
  },
  // ===== 루나 · 서리 마녀: 얼음 여왕 =====
  frost: {
    name: '서리 여왕', color: 0x58c4ff, P: { main: 0x58c4ff, sub: 0xffffff }, height: 2.3, center: 1.3,
    actors: [{ model: 'luna_frost', h: 2.3, rebase: ['Spine02', 'neck'], calm: { Head: .5 } }],
    gear(c) {
      const a = c.A[0], P = c.P, W = c.W; W.orbit = [];
      a.add('Spine02', g => {
        for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const w = new THREE.Mesh(bladeGeo(.22 - i * .03, 1.0 - i * .15, .015, .5), glowMat(i ? P.main : 0xffffff, .55 - i * .07)); w.position.set(s * .12, .05, -.05); w.rotation.set(-.2, s * .4, s * -(.6 + i * .42)); g.add(w); }
      }, { pos: [0, .05, -.18], dir: [0, 0, 1], up: [0, 1, 0] });
      a.add('RightHand', g => { const o = new THREE.Mesh(GEO.oct(.1), toon(0xeaf8ff, { emissive: 0x4aa0d0 })); g.add(o); const gl = glowSprite(P.main, .6, .6); g.add(gl); W.orb = gl; }, { pos: [0, .02, .14], dir: [0, 0, 1], up: [0, 1, 0] });
      const crown = new THREE.Group(); c.root.add(crown); W.crown = crown;
      for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(GEO.oct(.07), toon(0xeaf8ff, { emissive: 0x3a8ac0 })); m.scale.set(.7, 1.8, .7); crown.add(m); W.orbit.push(m); }
    },
    update(c, dt, st) { const W = c.W, t = c.time, h = c.bone(0, 'Head'); c.root.worldToLocal(h); W.crown.position.copy(h).setY(h.y + .55); W.orbit.forEach((m, i) => { const an = t * (st ? 3 : 1) + i / 8 * Math.PI * 2; m.position.set(Math.cos(an) * .5, Math.sin(t * 2 + i) * .06, Math.sin(an) * .5); m.rotation.y = an; }); W.orb.material.opacity = .45 + .2 * Math.sin(t * 4) + (st ? .3 : 0); },
    attack(c) {
      const { fx, P } = c;
      return strike(c, 0, 'Cast', 'RightHand', () => {
        const from = c.bone(0, 'RightHand');
        for (let i = 0; i < 3; i++) { const to = c.ahead(8 + i, .4, (i - 1) * 1.4); wait(() => comet(fx, from.clone().add(V(0, i * .2, 0)), to, P.main, { w: .14, speed: 30, onHit: p => { flashHit(fx, p, P.main, .8); crystals(fx, p, P.main, { n: 4, r: .7, h: 1, dur: 1.1 }); } }), i * 70); }
        fx.sparks(from, 0xffffff, { n: 20, speed: 3, up: 1, dur: .4, size: .12 });
      }, { speed: 1.3, cut: .45 });
    },
    special(c) {
      const { fx, P } = c;
      const tgt = c.ahead(5.5);
      const s = strike(c, 0, 'Big', 'RightHand', () => {
        fx.flash('#e8f8ff', .25, .4); fx.shake(.8);
        for (let i = 0; i < 14; i++) wait(() => { const to = tgt.clone().add(V(rnd(-3.5, 3.5), 0, rnd(-3, 3))); comet(fx, to.clone().add(V(rnd(-3, -1), 14, rnd(-4, -2))), to, P.main, { w: .22, speed: 34, core: 0xc8f0ff, onHit: p => { flashHit(fx, p, P.main, 1.1); fx.shake(.25); } }); }, i * 70);
        wait(() => { crystals(fx, tgt, P.main, { n: 22, r: 4.5, h: 2.6, dur: 2.2 }); fx.ring(tgt, P.main, { r1: 7, dur: .9, w: .6 }); fx.flash('#ffffff', .2, .4); }, 1150);
      }, { tail: 2.0 });
      s.ev.push([.05, () => { magicCircle(fx, c.at(), P.main, { r: 2.2, dur: s.hit + .5 }); magicCircle(fx, tgt, P.main, { r: 4.8, dur: s.hit + 3, spin: -1 }); fx.converge(() => c.bone(0, 'RightHand'), 0xffffff, { n: 70, r: 3, dur: s.hit }); }]);
      return s;
    },
  },
  // ===== 루나 · 업화의 대마도사 =====
  flame: {
    name: '업화의 대현자', color: 0xffa04a, P: { main: 0xffa04a, sub: 0xfff0c8 }, height: 2.3, center: 1.3,
    actors: [{ model: 'luna_flame', h: 2.3, prop: { Head: 1.05 } }],
    gear(c) {
      const a = c.A[0], P = c.P, W = c.W; W.suns = [];
      a.add('Spine02', g => {
        for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const w = new THREE.Mesh(GEO.sph(.5, 16, 8), glowMat(i ? P.main : 0xffffff, .38 - i * .08, { map: TEX.dot })); w.scale.set(.5 - i * .08, 1.2 - i * .2, .05); w.position.set(s * (.45 + i * .18), .25 - i * .35, -.08); w.rotation.z = s * -(.5 + i * .35); g.add(w); }
      }, { pos: [0, .05, -.2], dir: [0, 0, 1], up: [0, 1, 0] });
      for (let i = 0; i < 3; i++) { const sun = new THREE.Group(); const core = new THREE.Mesh(GEO.sph(.09, 12, 10), neon(0xffffff)); const halo = glowSprite(P.main, .8, .8); sun.add(core, halo); c.root.add(sun); W.suns.push({ sun, halo }); }
    },
    update(c, dt, st) { const W = c.W, t = c.time; W.suns.forEach(({ sun, halo }, i) => { const an = t * (st ? 4 : 1.2) + i / 3 * Math.PI * 2; sun.position.set(Math.cos(an) * .9, 1.4 + Math.sin(t * 2 + i) * .25, Math.sin(an) * .9); halo.scale.setScalar(.8 * (1 + .2 * Math.sin(t * 9 + i))); }); },
    attack(c) {
      const { fx, P } = c;
      return strike(c, 0, 'Cast', 'RightHand', () => {
        const from = c.bone(0, 'RightHand'), to = c.ahead(8.5);
        comet(fx, from, to, P.main, { w: .35, speed: 22, onHit: p => { flashHit(fx, p, P.main, 1.3); fx.pillar(p, P.main, { r: .9, h: 4, dur: .6 }); fx.disc(p, 0xff5a2a, { r: 2.4, dur: .8 }); fx.shake(.4); } });
      }, { speed: 1.3, cut: .45 });
    },
    special(c) {
      const { fx, P } = c, tgt = c.ahead(6);
      const s = strike(c, 0, 'Big', 'RightHand', () => {
        const from = tgt.clone().add(V(-6, 22, -10));
        comet(fx, from, tgt, P.main, { w: 1.9, speed: 26, core: 0xfff4d0, onHit: p => {
          fx.flash('#ffd0a0', .8, .7); fx.shake(2);
          fx.ring(p, P.main, { r1: 12, dur: 1.1, w: 1.2 }); fx.ring(p, 0xffffff, { r1: 7, dur: .7, w: .5 }); fx.disc(p, 0xff6a2a, { r: 7, dur: 1.2, op: .8 });
          fx.sparks(p, P.main, { n: 160, speed: 16, up: 12, size: .35, dur: 1.6 }); fx.pillar(p, P.main, { r: 1.6, h: 16, dur: 1, op: .6 });
          for (let i = 0; i < 8; i++) { const an = i / 8 * Math.PI * 2, q = p.clone().add(V(Math.cos(an) * 4.5, 0, Math.sin(an) * 4.5)); wait(() => { fx.pillar(q, P.main, { r: .9, h: 7, dur: 1.1 }); fx.sparks(q, 0xff5a2a, { n: 20, speed: 4, up: 8, dur: 1 }); }, 120 + i * 50); }
        } });
      }, { tail: 1.6 });
      s.ev.push([.05, () => { magicCircle(fx, c.at(), P.main, { r: 2.2, dur: s.hit + .5 }); magicCircle(fx, tgt, P.main, { r: 6, dur: s.hit + 2.2 }); fx.converge(() => c.bone(0, 'RightHand'), P.main, { n: 70, r: 3, dur: s.hit }); }]);
      return s;
    },
  },
  // ===== 실바 · 매의 눈: 백금 천공 사수 =====
  hawk: {
    name: '천공의 매', color: 0xffe08a, P: { main: 0xffe08a, sub: 0xbfe6ff }, height: 2.3, center: 1.3,
    actors: [{ model: 'silva_hawk', h: 2.3 }],
    gear(c) {
      const a = c.A[0], P = c.P, W = c.W;
      a.add('LeftHand', g => { Object.assign(W, lightBow(g, P, P.sub)); }, { pos: [0, 0, .05], dir: [0, .3, 1], up: a.restDir('LeftForeArm', 'LeftHand') });
      a.add('Spine02', g => { for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const w = new THREE.Mesh(bladeGeo(.13, .85 - i * .1, .012, .55), glowMat(i % 2 ? P.main : 0xffffff, .6)); w.position.set(s * .1, .1, -.04); w.rotation.set(-.25, s * .3, s * -(.75 + i * .3)); g.add(w); } }, { pos: [0, .05, -.18], dir: [0, 0, 1], up: [0, 1, 0] });
    },
    update(c, dt, st) { c.W.glow.material.opacity = .4 + .2 * Math.sin(c.time * 4) + (st ? .35 : 0); },
    attack(c) {
      const { fx, P } = c;
      return strike(c, 0, 'Shot', 'RightHand', () => {
        const from = c.bone(0, 'LeftHand'), to = c.ahead(13, 1);
        fx.bolt(from, to, P.main, { w: .07, len: 2, speed: 60, onHit: p => { flashHit(fx, p, P.main, 1); feathers(fx, p, P.main, { n: 8, r: 2, dur: .9 }); } }); fx.beam(from, to, P.main, { w: .05, dur: .2 });
        fx.ring(from, P.main, { r1: 1, dur: .3, y: from.y }); fx.shake(.2);
      }, { speed: 1.3, cut: .45 });
    },
    special(c) {
      const { fx, P } = c, tgt = c.ahead(6.5);
      const s = strike(c, 0, 'Shot2', 'RightHand', () => {
        const from = c.bone(0, 'LeftHand');
        // 빛의 매가 솟아올라 내리꽂힘
        const hawk = new THREE.Group();
        const body = new THREE.Mesh(GEO.oct(.5), glowMat(0xffffff, 1)); body.scale.set(.6, .6, 1.8); hawk.add(body);
        const wings = []; for (const sd of [-1, 1]) { const wg = new THREE.Group(); for (let i = 0; i < 5; i++) { const f = new THREE.Mesh(bladeGeo(.45, 2.6 - i * .35, .02, .5), glowMat(i % 2 ? P.main : 0xffffff, .7)); f.position.z = -i * .25; f.rotation.set(Math.PI / 2, 0, sd * -Math.PI / 2 + sd * i * .12); wg.add(f); } hawk.add(wg); wings.push({ wg, sd }); }
        const trail = new THREE.Mesh(GEO.cone(.9, 7, 12), glowMat(P.main, .45, { map: TEX.fadeUp })); trail.rotation.x = -Math.PI / 2; trail.position.z = -3.6; hawk.add(trail);
        const p0 = from.clone(), p1 = from.clone().add(V(0, 9, -2)).add(c.fwd().multiplyScalar(2)), p2 = tgt.clone();
        const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
        fx.add(hawk, 1.1, k => { const u = easeIn(k) * .7 + k * .3, p = curve.getPoint(u), q = curve.getPoint(Math.min(1, u + .02)); hawk.position.copy(p); hawk.lookAt(q); hawk.scale.setScalar(1 + k); for (const { wg, sd } of wings) wg.rotation.z = sd * Math.sin(k * 30) * .35; if (Math.random() < .7) fx.sparks(p, P.main, { n: 3, speed: 2, up: 0, dur: .5, grav: 0 }); }, () => {
          fx.flash('#fff6d0', .7, .6); fx.shake(1.5);
          fx.ring(p2, P.main, { r1: 10, dur: 1, w: 1 }); fx.pillar(p2, P.main, { r: 1.1, h: 20, dur: 1.1, op: .55 }); fx.sparks(p2, P.main, { n: 140, speed: 13, up: 10, size: .3, dur: 1.5 });
          feathers(fx, p2.clone().setY(p2.y + 1.5), P.main, { n: 50, r: 6, dur: 2.2 });
          for (let i = 0; i < 7; i++) wait(() => { const q = p2.clone().add(V(rnd(-4, 4), 0, rnd(-4, 4))); fx.beam(q.clone().setY(18), q, i % 2 ? P.sub : P.main, { w: .16, dur: .4, core: .3 }); flashHit(fx, q, P.main, .9); }, 200 + i * 90);
        });
      }, { tail: 1.8 });
      s.ev.push([.05, () => { fx.converge(() => c.bone(0, 'LeftHand'), P.main, { n: 70, r: 3, dur: s.hit }); magicCircle(fx, c.at(), P.main, { r: 2.2, dur: s.hit + .4 }); feathers(fx, c.at(0, 1, 0), P.main, { n: 18, r: 1.5 }); }]);
      return s;
    },
  },
  // ===== 실바 · 바람의 순찰자: 비취 질풍 =====
  wind: {
    name: '질풍의 무희', color: 0x7affc8, P: { main: 0x7affc8, sub: 0xffffff }, height: 2.3, center: 1.3,
    actors: [{ model: 'silva_wind', h: 2.3, prop: { Head: 1.12 } }],
    gear(c) {
      const a = c.A[0], P = c.P, W = c.W;
      a.add('LeftHand', g => { Object.assign(W, lightBow(g, P, 0xffffff)); }, { pos: [0, 0, .05], dir: [0, .3, 1], up: a.restDir('LeftForeArm', 'LeftHand') });
      W.ribbons = [];
      for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(GEO.tor(.75 + i * .12, .018, 4, 48, Math.PI * 1.2), glowMat(i === 1 ? 0xffffff : P.main, .6)); c.root.add(r); W.ribbons.push(r); }
    },
    update(c, dt, st) { const W = c.W, t = c.time; W.glow.material.opacity = .4 + .2 * Math.sin(t * 4) + (st ? .35 : 0); W.ribbons.forEach((r, i) => { r.position.y = .5 + i * .45 + Math.sin(t * 1.5 + i) * .1; r.rotation.set(Math.PI / 2 + Math.sin(t + i) * .25, Math.cos(t * .8 + i) * .2, t * (st ? 7 : 2) * (i % 2 ? -1 : 1)); }); },
    attack(c) {
      const { fx, P } = c;
      return strike(c, 0, 'Shot2', 'RightHand', () => {
        const from = c.bone(0, 'LeftHand');
        for (let i = 0; i < 3; i++) { const to = c.ahead(12, 1, (i - 1) * 2.4); fx.bolt(from, to, i === 1 ? 0xffffff : P.main, { w: .06, len: 1.6, speed: 55, onHit: p => { flashHit(fx, p, P.main, .8); tornado(fx, p, p, P.main, { h: 2.2, dur: .7, r: .5 }); } }); }
        fx.ring(from, P.main, { r1: 1.4, dur: .35, y: from.y }); fx.shake(.2);
      }, { speed: 1.3, cut: .45 });
    },
    special(c) {
      const { fx, P } = c;
      const s = strike(c, 0, 'Shot', 'RightHand', () => {
        fx.flash('#e0fff4', .5, .5); fx.shake(1);
        tornado(fx, c.ahead(1.5), c.ahead(12), P.main, { h: 9, dur: 2.6, r: 1.6 });
        wait(() => tornado(fx, c.ahead(1.5, 0, -2.5), c.ahead(11, 0, -4), P.main, { h: 6, dur: 2.2, r: 1.1 }), 150);
        wait(() => tornado(fx, c.ahead(1.5, 0, 2.5), c.ahead(11, 0, 4), P.main, { h: 6, dur: 2.2, r: 1.1 }), 300);
        const from = c.bone(0, 'LeftHand');
        for (let i = 0; i < 14; i++) wait(() => { const an = i * .9; fx.bolt(from, c.ahead(13, 1 + Math.sin(an) * 1.5, Math.cos(an) * 3), i % 2 ? P.main : 0xffffff, { w: .05, len: 1.4, speed: 50, onHit: p => fx.sparks(p, P.main, { n: 12, speed: 4, dur: .5 }) }); }, i * 60);
      }, { tail: 2.2 });
      s.ev.push([.05, () => { fx.converge(() => c.bone(0, 'LeftHand'), P.main, { n: 70, r: 3, dur: s.hit }); tornado(fx, c.at(), c.at(), P.main, { h: 3.5, dur: s.hit + .2, r: .9 }); }]);
      return s;
    },
  },
  // ===== 서윤 · 천기권사: 대포 고양이 소환 =====
  catgun: {
    name: '냥포 소환사', color: 0x6ae4ff, P: { main: 0x6ae4ff, sub: 0xffffff }, height: 3.8, center: 1.8,
    actors: [{ model: 'seoyun_meshy', h: 2.05 }, { model: 'cat_dragon', h: 3.8, pos: [2.8, 0, -2.6], rot: -.25, delay: .9, calm: CAT_CALM, follow: true }],
    gear(c) {
      const cat = c.A[1], P = c.P, W = c.W;
      W.cannon = cat.add('RightHand', g => { Object.assign(W, catCannon(g, P)); g.scale.setScalar(1.25); }, { pos: [0, 0, .1], dir: cat.restDir('RightForeArm', 'RightHand'), up: [0, 0, -1] });
      cat.add('Head', g => { const v = new THREE.Mesh(GEO.plane(.9, .3), glowMat(P.main, .5, { map: TEX.dot })); g.add(v); }, { pos: [0, .25, .45], dir: [0, 0, 1], up: [0, 1, 0] });
      W.aimW = 0;
    },
    update(c, dt, st) {
      const W = c.W, cat = c.A[1]; W.aimW += ((st ? 1 : 0) - W.aimW) * Math.min(1, dt * 8);
      cat.aim('Right', c.ahead(14, 2.2, .9), W.aimW); cat.aim('Left', c.ahead(3, 2.0, .9), W.aimW * .8);
      W.glow.material.opacity = .4 + .3 * Math.sin(c.time * 6) + (W.charge || 0); W.glow.scale.setScalar(1 + (W.charge || 0) * 3);
      W.kick = (W.kick || 0) * Math.pow(.01, dt); W.cannon.children[0].position.z = -W.kick * .4;
    },
    attack(c) {
      const { fx, P, W } = c, sy = c.A[0];
      sy.play('JabR', { fade: .1 }); const jh = sy.peak('JabR', 'RightHand');
      const ev = [[jh, () => { const p = c.bone(0, 'RightHand'); fx.ring(p, P.main, { r1: 1.2, dur: .3, y: p.y }); fx.bolt(p, c.ahead(10, 1, -1.6), P.main, { w: .12, len: 1, speed: 40, onHit: q => flashHit(fx, q, P.main, .8) }); }]];
      for (let i = 0; i < 4; i++) ev.push([.35 + i * .16, () => { const a = c.obj(W.mz), b = c.ahead(13, .8, .9 + (i - 1.5) * .9); fx.bolt(a, b, i % 2 ? 0xffffff : P.main, { w: .16, len: 1.8, speed: 55, onHit: p => { flashHit(fx, p, P.main, 1.1); fx.shake(.25); } }); fx.sparks(a, P.main, { n: 12, speed: 4, up: 1, dur: .3 }); W.kick = 1; }]);
      return { dur: Math.max(1.3, sy.dur('JabR')), ev };
    },
    special(c) {
      const { fx, P, W } = c, sy = c.A[0];
      sy.play('Charge', { fade: .15 }); const ch = 1.3;
      return { dur: 3.2, ev: [
        [.05, () => { magicCircle(fx, c.ahead(0, 0, .9), P.main, { r: 3, dur: 3 }); fx.converge(() => c.obj(W.mz), 0xffffff, { n: 90, r: 4, dur: ch }); fx.converge(() => c.bone(0, 'RightHand'), P.main, { n: 40, r: 2, dur: ch }); }],
        [ch, () => { sy.play('Palm', { fade: .1 }); }],
        [ch + .25, () => {
          const a = c.obj(W.mz), b = c.ahead(26, .8, .9), h = c.bone(0, 'RightHand'), hb = c.ahead(24, 1, -1.6);
          fx.flash('#d8f8ff', .3, .4); fx.shake(1.4); W.kick = 2; W.charge = 0;
          fx.beam(a, b, P.main, { w: .7, dur: 1.2, core: .4 }); fx.beam(a, b, 0xffffff, { w: .25, dur: 1.3, core: .6 }); fx.beam(h, hb, P.main, { w: .45, dur: 1, core: .5 });
          for (let i = 0; i < 6; i++) wait(() => fx.ring(a.clone().lerp(b, .1 + i * .15), P.main, { r1: 3, dur: .5, y: .2 }), i * 50);
          fx.scar(c.ahead(2, 0, .9), c.ahead(24, 0, .9), P.main, { w: 1.6, dur: 2 }); fx.sparks(b, P.main, { n: 120, speed: 12, up: 6, dur: 1.4, size: .3 }); fx.pillar(b, 0xffffff, { r: 2, h: 10, dur: .9 });
        }],
      ], tick: t => { W.charge = t < ch + .25 ? easeIn(seg(t, 0, ch)) * .6 : 0; } };
    },
  },
  // ===== 서윤 · 백호권성: 방패 고양이 소환 =====
  catshield: {
    name: '냥방패 소환사', color: 0xffa24a, P: { main: 0xffa24a, sub: 0xffffff }, height: 3.8, center: 1.8,
    actors: [{ model: 'seoyun_meshy', h: 2.05 }, { model: 'cat_tiger', h: 3.8, pos: [2.8, 0, -2.6], rot: -.25, delay: .9, calm: CAT_CALM, follow: true }],
    gear(c) {
      const cat = c.A[1], P = c.P, W = c.W;
      const sg = new THREE.Group(); Object.assign(W, catShield(sg, P)); sg.scale.setScalar(.95); c.root.add(sg); W.sh = sg; W.shP = V();
      W.guard = 0;
    },
    update(c, dt, st) {
      const W = c.W, cat = c.A[1]; W.guard += ((W.guardOn ? 1 : 0) - W.guard) * Math.min(1, dt * 8);
      cat.aim('Left', c.ahead(6, 2.2, .3), W.guard);
      // 방패는 왼손을 따라가되 항상 앞을 봄 (막기 때는 가슴 앞 중앙으로)
      const h = c.root.worldToLocal(c.bone(1, 'LeftHand')).add(V(.45, .2, .4)), gp = V(.55, 2.1, 1.3);
      W.shP.lerpVectors(h, gp, W.guard); W.sh.position.copy(W.shP); W.sh.rotation.set(-.1 * (1 - W.guard), .35 * (1 - W.guard), 0); W.sh.scale.setScalar(.75 + W.guard * .4);
      W.halo.material.opacity = .3 + .2 * Math.sin(c.time * 5) + W.guard * .4; W.halo.rotation.z += dt;
    },
    attack(c) {
      const { fx, P, W } = c, sy = c.A[0], cat = c.A[1];
      sy.play('SpinKick', { fade: .1 }); const kh = sy.peak('SpinKick', 'RightFoot');
      cat.play('Push', { fade: .15 }); const ph = cat.peak('Push', 'LeftHand');
      return { dur: Math.max(sy.dur('SpinKick'), cat.dur('Push')) + .1, ev: [
        [kh, () => { const p = c.bone(0, 'RightFoot'); fx.slash(c.A[0].holder.getWorldPosition(V()), 0, 1.6, P.main, { y: .9, w: .5, arc: 5, dur: .3 }); flashHit(fx, p, P.main, .7); }],
        [ph, () => { const p = c.ahead(3.5, 0, .9); for (let i = 0; i < 3; i++) wait(() => fx.slash(c.ahead(0, 0, .9), 0, 2.8 + i * 1.2, i ? P.main : 0xffffff, { y: 1.8, w: 1, arc: 1.8, tilt: Math.PI / 2 - .2, dur: .35 }), i * 60); flashHit(fx, p, P.main, 1.5); fx.shake(.6); }],
      ] };
    },
    special(c) {
      const { fx, P, W } = c, sy = c.A[0], cat = c.A[1];
      cat.play('Block', { fade: .15 }); sy.play('Charge', { fade: .15 });
      const sh = cat.peak('Slam', 'RightHand', .3, 1), d0 = 1.6;
      return { dur: d0 + cat.dur('Slam') + .3, ev: [
        [.1, () => { W.guardOn = true; dome(fx, c.at(-.3, 0, .1), P.main, { r: 3.6, dur: d0 + .3 }); fx.ring(c.at(), P.main, { r1: 4, dur: .5 }); fx.shake(.4); }],
        [.4, () => { for (let i = 0; i < 8; i++) wait(() => { const p = c.ahead(4, rnd(.5, 3), rnd(-2, 2)); fx.bolt(c.ahead(14, rnd(.5, 3), rnd(-3, 3)), p, 0xff5a5a, { w: .08, speed: 40, onHit: q => fx.sparks(q, P.main, { n: 12, speed: 4, dur: .4 }) }); }, i * 110); }],
        [d0, () => { W.guardOn = false; cat.play('Slam', { fade: .15 }); sy.play('GroundSlam', { fade: .15, speed: 1.4 }); fx.converge(c.at(.9, 2, 0), P.main, { n: 70, r: 5, dur: sh }); }],
        [d0 + sh, () => {
          fx.flash('#fff0d8', .6, .5); fx.shake(1.7); const p = c.ahead(2.2, 0, .5);
          fx.ring(p, P.main, { r1: 11, dur: 1, w: 1 }); fx.ring(p, 0xffffff, { r1: 6, dur: .6, w: .5 }); fx.disc(p, P.main, { r: 5, dur: .5 });
          for (let i = 0; i < 12; i++) { const an = i / 12 * Math.PI * 2, q = p.clone().add(V(Math.cos(an) * 5.5, 0, Math.sin(an) * 5.5)); wait(() => { fx.pillar(q, i % 2 ? P.main : 0xffffff, { r: .7, h: 6, dur: .7 }); fx.sparks(q, P.main, { n: 18, speed: 5, up: 7 }); }, 60 + i * 30); }
          fx.sparks(p, 0xffffff, { n: 100, speed: 12, up: 9, size: .3, dur: 1.3 });
        }],
      ], done: () => { W.guardOn = false; } };
    },
  },
};

// ---------- 배우 · 무기 · 동작을 묶어 화면용 형태로 ----------
export async function buildForm(id, fx) {
  const D = SPEC[id];
  const root = new THREE.Group(), A = [];
  for (const s of D.actors) { const a = await makeActor(s.model, s.h, s.prop, { deblush: !/^(mech|cat)_/.test(s.model), calm: s.calm, rebase: s.rebase }); if (s.tint) a.hero.root.traverse(m => { if (m.isMesh && m.material?.map) { m.material.color.setScalar(s.tint); if (s.emis) m.material.emissive.setHex(s.emis); } }); a.holder.position.set(...(s.pos || [0, 0, 0])); a.holder.rotation.y = s.rot || 0; a.holder.updateMatrixWorld(true); a.spec = s; root.add(a.holder); A.push(a); }
  root.updateMatrixWorld(true);
  let time = 0;
  const run = runner(), W = {};
  const c = {
    fx, A, P: D.P, root, W, get time() { return time; },
    fwd: () => V(0, 0, 1).transformDirection(root.matrixWorld),
    bone: (i, b) => A[i].bones[b].getWorldPosition(V()),
    obj: o => o.getWorldPosition(V()),
    ahead: (d, y = 0, x = 0) => root.localToWorld(V(x, y, d)),
    at: (x = 0, y = 0, z = 0) => root.localToWorld(V(x, y, z)), // 형태 기준 위치 (게임 안에서는 영웅 위치)
  };
  D.gear?.(c);
  let transform = null;
  let walking = false;
  // 게임 안 이동: 동작 중이 아니면 걷기 ↔ 대기
  function move(on) {
    if (run.busy || transform) { walking = false; return; }
    if (on === walking) return; walking = on;
    for (const a of A) { if (a.spec.follow) continue; if (on && a.has('Walk')) a.play('Walk', { loop: true, fade: .2 }); else a.idle(.25); }
  }
  function play(name) {
    if (run.busy || transform) return;
    walking = false;
    const act = D[name]?.(c); if (!act) return;
    const done = act.done;
    run.start({ ...act, done: () => { done?.(); for (const a of A) a.idle(.35); } });
    return act;
  }
  function assemble() {
    run.stop(); for (const a of A) a.idle(0);
    for (const a of A) if (a.spec.follow) { a.fw = null; a.yawW = null; a.walking = false; a.holder.position.set(...a.spec.pos); a.holder.rotation.y = a.spec.rot || 0; } // 변신 때마다 서윤 옆에서 시작
    root.updateMatrixWorld(true);
    for (const a of A) { a.holder.visible = false; wait(() => { a.holder.visible = true; const b = a.holder.getWorldPosition(V()); reveal([a.holder], fx, D.color, { h: a.spec.h * 1.05, dur: .9 + a.spec.h * .15, base: b }); magicCircle(fx, b, D.color, { r: a.spec.h * .45 + .6, dur: 2.2 }); fx.pillar(b, D.color, { r: a.spec.h * .12 + .2, h: a.spec.h * 3, dur: 1.2, op: .22 }); }, (a.spec.delay || 0) * 1000); }
    fx.converge(V(0, D.center, 0).applyMatrix4(root.matrixWorld), 0xffffff, { n: 60, r: D.height * .8, dur: 1 });
    const end = Math.max(...A.map(a => (a.spec.delay || 0) + .9 + a.spec.h * .15)) + .3;
    transform = { t: 0, dur: end };
  }
  // 따라오는 배우(고양이): 서윤(배우 0 = 영웅 자리) 옆 뒤의 자리로 걸어서 따라감. 동작 중엔 그 자리에서 공격
  const _q = V(), _d = V();
  function follow(dt) {
    const lead = A[0].holder.getWorldPosition(_q), yaw = root.rotation.y;
    for (const a of A) {
      if (!a.spec.follow) continue;
      const [ox, , oz] = a.spec.pos, s = root.scale.x;
      const want = V(lead.x + (Math.cos(yaw) * ox + Math.sin(yaw) * oz) * s, lead.y, lead.z + (-Math.sin(yaw) * ox + Math.cos(yaw) * oz) * s);
      if (!a.fw) a.fw = a.holder.getWorldPosition(V());
      a.fw.y = lead.y;
      _d.subVectors(want, a.fw).setY(0); const dist = _d.length();
      if (dist > 14 * s) a.fw.copy(want); // 순간이동 등으로 너무 멀어지면 바로 옆으로
      const go = !transform && dist > .35 * s && (!run.busy || dist > 6 * s);
      if (go) {
        const step = Math.min(dist, Math.max(2.2, dist * 2.2) * s * dt); a.fw.addScaledVector(_d.normalize(), step);
        a.moveYaw = Math.atan2(_d.x, _d.z);
        if (!a.walking && !run.busy && a.has('Walk')) { a.walking = true; a.play('Walk', { loop: true, fade: .2 }); }
      } else if (a.walking) { a.walking = false; if (!run.busy) a.idle(.3); }
      // 서윤이 가까이 오면 겹치지 않게 비켜섬
      _d.subVectors(a.fw, lead).setY(0); const near = _d.length(), minG = 2.4 * s;
      if (near < minG) { if (near < 1e-3) _d.set(1, 0, 0); a.fw.addScaledVector(_d.normalize(), Math.min(minG - near, 7 * s * dt)); }
      // 걸을 땐 가는 방향, 서 있거나 공격할 땐 서윤과 같은 방향(+약간 안쪽)
      const face = go && !run.busy ? a.moveYaw : yaw + (a.spec.rot || 0);
      let dy = face - (a.yawW ?? face); dy = Math.atan2(Math.sin(dy), Math.cos(dy)); a.yawW = (a.yawW ?? face) + dy * Math.min(1, dt * 8);
      a.holder.position.copy(root.worldToLocal(a.fw.clone())); a.holder.rotation.y = a.yawW - yaw;
    }
  }
  function update(dt) {
    time += dt;
    for (const a of A) a.update(dt);
    run.update(dt);
    follow(dt);
    if (transform) { transform.t += dt; if (transform.t >= transform.dur) { transform = null; fx.ring(root.getWorldPosition(V()), D.color, { r1: D.height + 2, dur: .6 }); fx.flash('#ffffff', .35, .4); } }
    root.updateMatrixWorld(true);
    D.update?.(c, dt, run.cur);
  }
  return { root, update, play, move, assemble, midX: (D.actors.find(s => s.follow)?.pos[0] || 0) / 2, reach: D.reach ?? (D.height > 4 ? 4 : 3), get acting() { return run.busy; }, height: D.height, center: D.center, name: D.name, color: D.color, busy: () => run.busy || !!transform };
}
