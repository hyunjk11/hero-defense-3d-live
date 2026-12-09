// 세라 각성 — 거대 기사 로봇 (성기사: 아이언 세라프 · 광전사: 블러드 버스터)
import { THREE, toon, neon, glowMat, GEO, bladeGeo, shapeGeo, part, grp, poseAt, ease, easeOut, easeIn, backOut, seg, lerp, clamp01, TEX } from './common.js';

const PAL = {
  paladin: { A: 0xeef1f6, B: 0x58627a, C: 0x2a4596, T: 0xf2c14e, glow: 0xffd45a, eye: 0x8ff6ff, flame: 0x7fdcff, aura: 0xffe08a },
  berserk: { A: 0x4a4e5c, B: 0x1d1f27, C: 0xb3122a, T: 0x8c1020, glow: 0xff4a1a, eye: 0xff2a2a, flame: 0xff6a1a, aura: 0xff3a2a },
};

export function buildMech(variant, fx) {
  const P = PAL[variant], pal = variant === 'paladin';
  const mA = toon(P.A), mB = toon(P.B), mC = toon(P.C), mT = toon(P.T, { emissive: P.T, emissiveIntensity: pal ? .18 : .1 });
  const mGlow = neon(P.glow), mEye = neon(P.eye), mDark = toon(0x15161c);
  const root = new THREE.Group(); root.name = 'mech-' + variant;
  const joints = {}, asm = [], glows = [], flames = [];
  const J = (parent, name, p, dir) => { const j = grp(parent.userData.shell || parent, p, [0, 0, 0], name); j.userData.y0 = p[1]; joints[name] = j; const s = grp(j); j.userData.shell = s; s.userData.base = s.position.clone(); asm.push({ obj: s, dir: new THREE.Vector3(...dir).normalize(), name }); return s; };
  const trim = (par, w, h, d, p, r) => part(par, GEO.rbox(w, h, d, .02), mT, { p, r, ol: .015 });
  const line = (par, w, h, d, p, r) => { const m = part(par, GEO.box(w, h, d), mGlow, { p, r, ol: 0 }); glows.push(m); return m; };

  // ---------- 허리 · 다리 ----------
  const hips = J(root, 'hips', [0, 2.75, 0], [0, -1, 0]);
  part(hips, GEO.rbox(1.35, .55, .95, .12), mB, { p: [0, 0, 0] });
  part(hips, GEO.rbox(.55, .5, .4, .1), mA, { p: [0, -.22, .38] });
  trim(hips, .3, .1, .05, [0, -.1, .6]);
  for (const s of [-1, 1]) {
    part(hips, GEO.rbox(.2, .78, .78, .06), mA, { p: [s * .76, -.28, 0], r: [0, 0, s * .16] });
    part(hips, GEO.rbox(.45, .62, .1, .05), mC, { p: [s * .3, -.42, .52], r: [-.18, 0, s * -.05] });
    trim(hips, .06, .5, .02, [s * .86, -.3, .02], [0, 0, s * .16]);
  }
  const tabards = [];
  for (const [z, side] of [[.64, 1], [-.56, -1]]) {
    const hg = grp(hips, [0, -.22, z]); const L1 = side > 0 ? 1.0 : 1.15, L2 = side > 0 ? .85 : 1.0;
    part(hg, GEO.rbox(.62, L1, .07, .03), pal ? mC : toon(0x5a0d18), { p: [0, -L1 / 2, 0] });
    trim(hg, .7, .09, .09, [0, -.02, side * .02]);
    for (const x of [-1, 1]) part(hg, GEO.box(.05, L1, .09), mT, { p: [x * .31, -L1 / 2, 0], ol: 0 });
    const h2 = grp(hg, [0, -L1, 0]);
    if (pal) {
      part(h2, shapeGeo([[-.31, 0], [.31, 0], [.31, -L2 + .25], [0, -L2], [-.31, -L2 + .25]], .06, .02), mC, { p: [0, 0, -.03] });
      part(h2, shapeGeo([[-.36, .02], [.36, .02], [.36, -L2 + .22], [0, -L2 - .07], [-.36, -L2 + .22]], .03, .01), mT, { p: [0, 0, -side * .045] });
      if (side > 0) { const em = part(hg, GEO.oct(.13), mGlow, { p: [0, -.45, .06], s: [1, 1.5, .5], ol: 0 }); glows.push(em); line(hg, .04, .5, .04, [0, -.45, .05]); line(hg, .32, .04, .04, [0, -.32, .05]); }
    } else {
      for (let k = 0; k < 3; k++) part(h2, shapeGeo([[-.1, 0], [.1, 0], [.06, -L2 + k * .2], [0, -L2 - .1 + k * .25], [-.07, -L2 + .1 + k * .2]], .06, .015), toon(0x5a0d18), { p: [(k - 1) * .2, 0, 0] });
      if (side > 0) for (let k = 0; k < 3; k++) part(hg, GEO.cone(.06, .22, 4), mDark, { p: [(k - 1) * .2, -.25, .07], r: [Math.PI / 2, 0, 0], ol: .008 });
    }
    tabards.push({ g: hg, g2: h2, side });
  }
  for (const s of [-1, 1]) {
    const n = s < 0 ? 'l' : 'r';
    const th = J(joints.hips, n + 'Thigh', [s * .52, -.15, 0], [s, -.4, .2]);
    part(th, GEO.rbox(.5, 1.15, .6, .1), mB, { p: [0, -.55, 0] });
    part(th, GEO.rbox(.72, .78, .8, .14), mA, { p: [0, -.42, .03] });
    part(th, GEO.rbox(.12, .55, .5, .04), mC, { p: [s * .38, -.45, 0] });
    line(th, .04, .5, .04, [s * .44, -.45, .22]);
    const kn = J(joints[n + 'Thigh'], n + 'Knee', [0, -1.12, 0], [s, -.2, .6]);
    part(kn, GEO.sph(.3), mB, { p: [0, 0, 0] });
    part(kn, GEO.rbox(.52, .5, .32, .1), mT, { p: [0, .04, .36], r: [-.2, 0, 0] });
    part(kn, GEO.rbox(.8, 1.2, .9, .16), mA, { p: [0, -.62, -.02] });
    part(kn, GEO.rbox(.62, .92, .18, .06), mC, { p: [0, -.55, .45], r: [.06, 0, 0] });
    line(kn, .3, .05, .05, [0, -.2, .56]);
    if (pal) part(kn, bladeGeo(.14, .5, .05, .6), mT, { p: [s * .3, .12, .3], r: [-.4, 0, s * -.7], ol: .01 });
    else part(kn, GEO.cone(.1, .42, 4), mDark, { p: [0, .1, .5], r: [.9, 0, 0], ol: .01 });
    part(kn, GEO.cyl(.2, .26, .5, 12), mB, { p: [0, -.75, -.5], r: [.3, 0, 0] });
    const nz = part(kn, GEO.cyl(.15, .15, .05, 16), neon(P.flame), { p: [0, -.98, -.58], r: [.3, 0, 0], ol: 0 }); glows.push(nz);
    const ft = J(joints[n + 'Knee'], n + 'Ankle', [0, -1.18, 0], [s * .5, -1, .5]);
    part(ft, GEO.rbox(.82, .38, 1.35, .12), mB, { p: [0, -.13, .16] });
    part(ft, GEO.rbox(.7, .25, .55, .08), mA, { p: [0, .02, .52], r: [-.25, 0, 0] });
    if (pal) part(ft, bladeGeo(.12, .55, .05, .6), mT, { p: [s * .42, .05, -.15], r: [-1.3, 0, s * -.5], ol: .01 });
    else part(ft, GEO.cone(.1, .4, 4), mDark, { p: [s * .2, .0, -.6], r: [-1.9, 0, 0], ol: .01 });
    trim(ft, .5, .08, .1, [0, -.18, .85]);
  }
  // ---------- 몸통 ----------
  const torso = J(joints.hips, 'torso', [0, .35, 0], [0, .3, -1]);
  part(torso, GEO.rbox(1.0, .62, .72, .12), mB, { p: [0, .3, 0] });
  for (const [x, y] of [[-.22, .2], [.22, .2], [-.22, .44], [.22, .44]]) part(torso, GEO.rbox(.38, .2, .12, .05), mA, { p: [x, y, .35] });
  const chest = J(joints.torso, 'chest', [0, .65, 0], [0, 1, .3]);
  part(chest, GEO.rbox(2.05, 1.28, 1.28, .2), mA, { p: [0, .55, 0] });
  part(chest, GEO.rbox(1.2, .35, .95, .1), mB, { p: [0, 1.2, -.05] });
  for (const s of [-1, 1]) {
    part(chest, GEO.rbox(.9, .8, .26, .12), mA, { p: [s * .5, .62, .6], r: [-.08, s * .2, 0] });
    part(chest, GEO.rbox(.82, .14, .26, .05), mC, { p: [s * .52, .22, .6], r: [0, s * .2, 0] });
    line(chest, .55, .04, .04, [s * .55, .34, .73], [0, s * .2, 0]);
    part(chest, GEO.rbox(.12, .9, 1.1, .05), mC, { p: [s * 1.02, .5, 0] });
    for (let i = 0; i < 3; i++) line(chest, .04, .04, .6, [s * 1.09, .3 + i * .18, 0]);
  }
  // 가슴 코어 (반응로)
  part(chest, GEO.cyl(.36, .36, .22, 8), mT, { p: [0, .6, .66], r: [Math.PI / 2, 0, Math.PI / 8] });
  const core = part(chest, GEO.cyl(.25, .25, .1, 24), mGlow, { p: [0, .6, .77], r: [Math.PI / 2, 0, 0], ol: 0 }); glows.push(core);
  const coreGlow = part(chest, GEO.plane(1.6, 1.6), glowMat(P.glow, .7, { map: TEX.dot }), { p: [0, .6, .82], ol: 0 });
  if (pal) { // 성기사: 금빛 날개 문장
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) part(chest, bladeGeo(.13, .62 - i * .12, .05, .5), mT, { p: [s * (.36 + i * .1), .78 - i * .05, .74], r: [0, 0, s * (-1.15 + i * .28)], ol: .012 });
  } else { // 광전사: 송곳니 흡기구
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { part(chest, GEO.cone(.07, .3, 4), mDark, { p: [s * (.16 + i * .12), .3, .74], r: [Math.PI, 0, 0], ol: .01 }); }
    for (const s of [-1, 1]) line(chest, .3, .05, .05, [s * .3, .95, .74], [0, 0, s * .3]);
  }
  // ---------- 머리 ----------
  const head = J(joints.chest, 'head', [0, 1.42, .08], [0, 1, 0]);
  part(head, GEO.cyl(.2, .26, .3, 12), mB, { p: [0, -.08, 0] });
  part(head, GEO.rbox(.64, .6, .68, .16), mA, { p: [0, .24, 0] });
  part(head, GEO.rbox(.46, .22, .14, .05), mB, { p: [0, .06, .32] });
  const visor = part(head, GEO.rbox(.52, .13, .1, .04), mEye, { p: [0, .25, .33], ol: 0 }); glows.push(visor);
  part(head, GEO.plane(1.2, .5), glowMat(P.eye, .5, { map: TEX.dot }), { p: [0, .25, .4], ol: 0 });
  part(head, GEO.rbox(.7, .1, .2, .04), mC, { p: [0, .38, .25] });
  for (const s of [-1, 1]) part(head, GEO.rbox(.12, .34, .5, .04), mC, { p: [s * .36, .12, .08], r: [0, s * .25, 0], ol: .01 });
  part(head, GEO.rbox(.3, .1, .12, .03), mT, { p: [0, -.04, .36], ol: .008 });
  for (const s of [-1, 1]) part(head, GEO.box(.03, .1, .03), mB, { p: [s * .06, -.02, .42], ol: 0 });
  if (pal) { // V 뿔 + 이마 보석
    for (const s of [-1, 1]) part(head, bladeGeo(.1, .95, .05, .7), mT, { p: [s * .05, .46, .32], r: [-.15, 0, s * -.95], ol: .012 });
    part(head, GEO.oct(.09), mEye, { p: [0, .47, .35], ol: 0 });
    for (const s of [-1, 1]) part(head, bladeGeo(.14, .55, .05, .6), mA, { p: [s * .34, .3, -.05], r: [-1.2, s * .3, s * -.3], ol: .012 });
    part(head, shapeGeo([[0, 0], [.12, .05], [.05, .55], [-.08, .75], [-.1, .1]], .05, .015), mT, { p: [0, .52, .15], r: [0, Math.PI / 2, -.5], ol: .012 });
  } else { // 뿔 두 개 (뒤로 휘어짐)
    for (const s of [-1, 1]) { const h1 = grp(head, [s * .3, .5, .05], [-.6, 0, s * -.5]); part(h1, GEO.cone(.11, .55, 6), mDark, { p: [0, .25, 0], ol: .012 }); part(h1, GEO.cone(.07, .4, 6), mC, { p: [0, .62, -.1], r: [-.6, 0, 0], ol: .012 }); }
    part(head, GEO.rbox(.12, .3, .5, .04), mC, { p: [0, .58, 0] });
  }
  // ---------- 어깨 · 팔 ----------
  for (const s of [-1, 1]) {
    const n = s < 0 ? 'l' : 'r';
    const sh = J(joints.chest, n + 'Shoulder', [s * 1.3, 1.0, 0], [s, .5, 0]);
    part(sh, GEO.sph(.34), mB);
    const pd = grp(sh, [s * .12, .2, 0], [0, 0, s * -.28]);
    part(pd, GEO.rbox(1.0, .62, 1.1, .18), mA, { p: [0, 0, 0] });
    part(pd, GEO.rbox(1.04, .14, 1.14, .05), mT, { p: [0, -.24, 0] });
    part(pd, GEO.rbox(.8, .42, .9, .12), mC, { p: [s * .05, .34, 0] });
    line(pd, .04, .04, .95, [s * .5, .05, 0]);
    // 아래로 겹치는 장갑판 두 장
    for (let k = 0; k < 2; k++) { part(pd, GEO.rbox(.9 - k * .1, .3, 1.0 - k * .08, .08), k ? mC : mA, { p: [s * (.12 + k * .08), -.48 - k * .24, 0], r: [0, 0, s * .12], ol: .012 }); part(pd, GEO.box(.92 - k * .1, .05, 1.02 - k * .08), mT, { p: [s * (.12 + k * .08), -.62 - k * .24, 0], r: [0, 0, s * .12], ol: 0 }); }
    if (pal) for (let k = 0; k < 2; k++) part(pd, bladeGeo(.13, .55 - k * .12, .05, .6), mT, { p: [s * (.32 + k * .1), .42, .1 - k * .3], r: [-.3 - k * .3, 0, s * (-.75 - k * .25)], ol: .012 });
    if (pal) part(pd, bladeGeo(.16, .7, .06, .6), mT, { p: [s * .2, .5, -.15], r: [-.5, 0, s * -.5], ol: .012 });
    else for (let i = 0; i < 3; i++) part(pd, GEO.cone(.09, .45, 4), mDark, { p: [s * (.1 + i * .02), .55, -.3 + i * .28], r: [0, 0, s * -.35], ol: .012 });
    const ua = J(joints[n + 'Shoulder'], n + 'Arm', [0, -.25, 0], [s, 0, .5]);
    part(ua, GEO.rbox(.46, .9, .52, .1), mB, { p: [0, -.45, 0] });
    part(ua, GEO.rbox(.52, .45, .58, .1), mA, { p: [0, -.3, 0] });
    const el = J(joints[n + 'Arm'], n + 'Elbow', [0, -.95, 0], [s, -.3, .6]);
    part(el, GEO.sph(.27), mB);
    part(el, GEO.rbox(.72, 1.08, .76, .14), mA, { p: [0, -.58, 0] });
    part(el, GEO.rbox(.76, .16, .8, .05), mT, { p: [0, -.12, 0] });
    part(el, GEO.rbox(.2, .8, .6, .05), mC, { p: [s * .38, -.6, 0] });
    for (let i = 0; i < 2; i++) line(el, .78, .04, .04, [0, -.45 - i * .3, .39]);
    const fist = J(joints[n + 'Elbow'], n + 'Hand', [0, -1.18, 0], [s, -1, .3]);
    part(fist, GEO.rbox(.52, .46, .52, .12), mB, { p: [0, -.08, 0] });
    part(fist, GEO.rbox(.54, .18, .3, .06), mA, { p: [0, -.02, .22] });
  }
  // ---------- 등 (추진기 · 날개 · 후광) ----------
  const back = J(joints.chest, 'back', [0, .65, -.66], [0, .4, -1]);
  part(back, GEO.rbox(1.35, 1.15, .55, .14), mB, { p: [0, 0, -.1] });
  part(back, GEO.rbox(1.0, .8, .2, .08), mA, { p: [0, .05, -.42] });
  for (const s of [-1, 1]) {
    const tg = grp(back, [s * .4, -.45, -.38], [.55, 0, 0]);
    part(tg, GEO.cyl(.22, .3, .55, 16), mC, { p: [0, -.2, 0] });
    part(tg, GEO.cyl(.24, .24, .08, 16), mT, { p: [0, -.48, 0] });
    const inner = part(tg, GEO.cyl(.2, .2, .03, 16), neon(P.flame), { p: [0, -.52, 0], ol: 0 }); glows.push(inner);
    const fl = new THREE.Mesh(GEO.cone(.2, 1.6, 16), glowMat(P.flame, .75, { map: TEX.fadeUp })); fl.position.y = -1.3; fl.rotation.x = Math.PI; tg.add(fl); flames.push(fl);
    const fl2 = new THREE.Mesh(GEO.cone(.09, 1.0, 12), glowMat(0xffffff, .9)); fl2.position.y = -1.0; fl2.rotation.x = Math.PI; tg.add(fl2); flames.push(fl2);
  }
  const wings = [];
  for (const s of [-1, 1]) for (let i = 0; i < (pal ? 4 : 2); i++) {
    const wg = grp(back, [s * .5, .35, -.2], [0, s * (pal ? -.3 : -.45), s * -(pal ? .6 + i * .38 : .45 + i * .42)]);
    const wl = grp(wg);
    if (pal) {
      const L = 2.6 - i * .38;
      part(wl, bladeGeo(.32 - i * .04, L, .07, .35), mA, { p: [0, .05, 0], ol: .015 });
      part(wl, bladeGeo(.1, L - .2, .08, .4), mT, { p: [s * -.12, .1, .03], ol: .01 });
      const e = part(wl, GEO.box(.04, L - .4, .09), mGlow, { p: [s * .17, (L - .4) / 2 + .05, 0], ol: 0 }); glows.push(e);
      const hf = part(wl, bladeGeo(.55, L * 1.15, .01, .4), glowMat(P.glow, .22), { p: [s * .25, .1, -.04], ol: 0 }); glows.push(hf);
    } else {
      part(wl, bladeGeo(.35, 1.6 - i * .3, .08, .5), mDark, { p: [0, .05, 0], ol: .015 });
      const e = part(wl, GEO.box(.05, 1.2, .1), mGlow, { p: [s * .18, .65, 0], ol: 0 }); glows.push(e);
      for (let k = 0; k < 2; k++) part(wl, GEO.cone(.08, .35, 4), mC, { p: [s * .25, .4 + k * .45, 0], r: [0, 0, s * -1.2], ol: .01 });
    }
    wings.push({ g: wg, s, i, base: wg.rotation.z });
  }
  let halo = null; const pipes = [];
  if (pal) {
    halo = grp(back, [0, 1.55, -.25]);
    const h1 = part(halo, GEO.tor(1.15, .045, 6, 96), mGlow, { ol: 0 }); glows.push(h1);
    part(halo, GEO.tor(1.15, .16, 8, 96), glowMat(P.glow, .25), { ol: 0 });
    const h2 = grp(halo); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; part(h2, bladeGeo(.08, .32, .03, .6), mGlow, { p: [Math.cos(a) * 1.32, Math.sin(a) * 1.32, 0], r: [0, 0, a - Math.PI / 2], ol: 0 }); }
    halo.userData.spin = h2;
    part(halo, GEO.tor(.85, .02, 6, 64), mGlow, { ol: 0 });
  } else {
    for (const s of [-1, 1]) for (const k of [0, 1]) {
      const pg = grp(back, [s * (.22 + k * .3), .55, -.25], [-.45, 0, s * .15]);
      part(pg, GEO.cyl(.13, .15, 1.0, 12), mB, { p: [0, .5, 0] });
      part(pg, GEO.cyl(.16, .16, .12, 12), mC, { p: [0, 1.0, 0] });
      const f = new THREE.Mesh(GEO.cone(.16, .9, 12), glowMat(P.flame, .8, { map: TEX.fadeUp })); f.position.y = 1.5; pg.add(f); flames.push(f); pipes.push(f);
    }
  }

  // ---------- 무기 ----------
  const W = {};
  if (pal) {
    // 왼팔: 탑 방패
    const sg = grp(joints.lElbow.children[0], [-.2, -1.55, .05], [Math.PI / 2, 0, -.25]);
    const kite = [[0, 1.55], [.9, 1.05], [.8, -.55], [0, -1.7], [-.8, -.55], [-.9, 1.05]];
    part(sg, shapeGeo(kite.map(([x, y]) => [x * 1.08, y * 1.06]), .1, .05), mT, { p: [0, 0, -.06] });
    part(sg, shapeGeo(kite, .14, .05), mA, { p: [0, 0, .02] });
    part(sg, shapeGeo(kite.map(([x, y]) => [x * .72, y * .72]), .05, .03), mC, { p: [0, 0, .12] });
    const cr1 = part(sg, GEO.box(.16, 1.9, .06), mGlow, { p: [0, -.05, .18], ol: 0 }), cr2 = part(sg, GEO.box(1.1, .16, .06), mGlow, { p: [0, .45, .18], ol: 0 }); glows.push(cr1, cr2);
    part(sg, GEO.plane(2.4, 2.8), glowMat(P.glow, .3, { map: TEX.dot }), { p: [0, .2, .24], ol: 0 });
    W.shield = sg;
    joints.lHand.children[0].traverse(o => { if (o.isMesh) o.visible = false; }); // 방패 뒤에서 쥔 주먹은 숨김 (방패 앞으로 튀어나옴)
    // 오른손: 빛의 대검
    const sw = grp(joints.rHand.children[0], [0, -.1, .05], [Math.PI, 0, 0]);
    part(sw, GEO.cyl(.08, .08, .7, 10), mB, { p: [0, -.25, 0] });
    part(sw, GEO.oct(.13), mT, { p: [0, -.65, 0] });
    part(sw, GEO.rbox(1.05, .16, .26, .05), mT, { p: [0, .15, 0] });
    for (const s of [-1, 1]) part(sw, bladeGeo(.16, .45, .06, .6), mT, { p: [s * .5, .15, 0], r: [0, 0, s * -1.9], ol: .01 });
    part(sw, GEO.oct(.12), mEye, { p: [0, .15, .14], ol: 0 });
    const bladeHolder = grp(sw, [0, .22, 0]);
    part(bladeHolder, bladeGeo(.42, 3.4, .1, .14), mA, { p: [0, 0, 0], ol: .015 });
    const edge = part(bladeHolder, bladeGeo(.16, 3.25, .14, .12), mGlow, { p: [0, .05, 0], ol: 0 }); glows.push(edge);
    const energy = grp(bladeHolder);
    for (const ry of [0, Math.PI / 2]) part(energy, GEO.plane(1.1, 3.9), glowMat(P.glow, .32, { map: TEX.beam }), { p: [0, 1.85, 0], r: [0, ry, 0], ol: 0 });
    W.sword = sw; W.blade = bladeHolder; W.energy = energy;
    // 필살기용 거대 빛의 검 (평소엔 숨김)
    const giant = grp(sw, [0, .3, 0]); giant.visible = false;
    for (const ry of [0, Math.PI / 2]) part(giant, GEO.plane(1.6, 1), glowMat(P.glow, .6, { map: TEX.beam }), { p: [0, .5, 0], r: [0, ry, 0], ol: 0 });
    part(giant, GEO.box(.22, 1, .22), glowMat(0xffffff, .95), { p: [0, .5, 0], ol: 0 });
    W.giant = giant;
  } else {
    // 오른팔: 거대 회전 톱날
    const sawMount = grp(joints.rElbow.children[0], [.15, -.75, .2], [0, 0, 0]);
    part(sawMount, GEO.rbox(.4, .9, .5, .08), mDark, { p: [.25, 0, 0] });
    const saw = grp(sawMount, [.62, -.25, .35], [0, Math.PI / 2, 0]);
    const disc = grp(saw);
    part(disc, GEO.cyl(1.12, 1.12, .07, 48), toon(0xb4bac6), { r: [Math.PI / 2, 0, 0], ol: .015 });
    part(disc, GEO.cyl(.78, .78, .09, 40), toon(0x6d7280), { r: [Math.PI / 2, 0, 0], ol: 0 });
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; part(disc, GEO.cyl(.17, .17, .11, 14), mDark, { p: [Math.cos(a) * .5, Math.sin(a) * .5, 0], r: [Math.PI / 2, 0, 0], ol: 0 }); }
    part(disc, GEO.cyl(.26, .26, .2, 8), mC, { r: [Math.PI / 2, 0, 0], ol: .01 });
    part(disc, GEO.cyl(.12, .12, .24, 8), mDark, { r: [Math.PI / 2, 0, 0], ol: 0 });
    for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2; part(disc, GEO.cone(.1, .26, 3), toon(0xe6e9f0), { p: [Math.cos(a) * 1.18, Math.sin(a) * 1.18, 0], r: [0, 0, a - Math.PI / 2 - .5], s: [1, 1, .4], ol: 0 }); }
    const sr = part(disc, GEO.tor(.96, .025, 6, 64), mGlow, { ol: 0 }); glows.push(sr);
    part(saw, GEO.tor(1.2, .12, 8, 64), glowMat(P.glow, .25), { ol: 0 });
    W.saw = disc; W.sawGlow = saw.children[saw.children.length - 1];
    // 왼팔: 발톱 건틀릿
    const claw = grp(joints.lHand.children[0], [0, -.25, .05]);
    for (let i = -1; i <= 1; i++) { const c = part(claw, bladeGeo(.14, .95, .06, .5), mDark, { p: [i * .17, 0, .1], r: [Math.PI, 0, i * .12], ol: .012 }); part(c, bladeGeo(.05, .85, .08, .5), mGlow, { p: [0, .05, 0], ol: 0 }); }
    W.claw = claw;
  }

  // ---------- 오라 (발밑) ----------
  const aura = new THREE.Group(); root.add(aura);
  const auraRing = part(aura, GEO.ring(2.2, 2.35, 96), glowMat(P.aura, .7), { r: [-Math.PI / 2, 0, 0], p: [0, .04, 0], ol: 0 });
  const auraRing2 = part(aura, GEO.ring(2.7, 2.74, 96), glowMat(P.aura, .45), { r: [-Math.PI / 2, 0, 0], p: [0, .04, 0], ol: 0 });
  const auraDisc = part(aura, GEO.plane(6, 6), glowMat(P.aura, .25, { map: TEX.dot }), { r: [-Math.PI / 2, 0, 0], p: [0, .03, 0], ol: 0 });

  // ---------- 포즈 ----------
  const S = .18;
  const base = {
    hips: 0, torso: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0],
    lShoulder: [0, 0, 0], rShoulder: [0, 0, 0],
    lArm: [-.15, 0, -S], lElbow: [-.35, 0, 0], lHand: [0, 0, 0],
    rArm: [-.25, 0, S], rElbow: [-.9, 0, 0], rHand: [0, 0, 0],
    lThigh: [-.05, 0, -.17], lKnee: [.12, 0, 0], lAnkle: [-.07, 0, .17],
    rThigh: [-.2, 0, .15], rKnee: [.18, 0, 0], rAnkle: [.02, 0, -.15], back: [0, 0, 0], chest: [-.06, 0, 0], head: [.06, 0, 0],
  };
  if (pal) Object.assign(base, { lArm: [-.55, .3, -.35], lElbow: [-1.1, .2, 0], rArm: [-.1, -.35, .5], rElbow: [-.55, 0, 0], rHand: [.35, 0, 0] });
  else Object.assign(base, { lArm: [-.35, 0, -.3], lElbow: [-.9, 0, 0], rArm: [-.2, 0, .35], rElbow: [-.7, 0, 0] });
  const crouch = { hips: -.45, lThigh: [-.6, 0, -.12], lKnee: [1.0, 0, 0], lAnkle: [-.4, 0, .1], rThigh: [-.6, 0, .12], rKnee: [1.0, 0, 0], rAnkle: [-.4, 0, -.1] };
  const poses = { idle: {} };
  if (pal) Object.assign(poses, {
    wind: { torso: [0, .55, 0], chest: [-.1, .2, 0], rArm: [-2.6, .3, .55], rElbow: [-.6, 0, 0], lArm: [-.9, .6, -.5], lElbow: [-1.2, 0, 0], hips: -.1, lThigh: [-.25, 0, -.1], rThigh: [.25, 0, .1] },
    strike: { torso: [.15, -.5, 0], chest: [.2, -.2, 0], rArm: [-.75, -.3, -.35], rElbow: [-.25, 0, 0], lArm: [-.3, .5, -1.15], lElbow: [-.9, 0, 0], hips: -.3, lThigh: [-.55, 0, -.1], lKnee: [.8, 0, 0], lAnkle: [-.3, 0, 0], rThigh: [.3, 0, .1], rKnee: [.2, 0, 0] },
    raise: { torso: [-.15, 0, 0], chest: [-.2, 0, 0], head: [-.3, 0, 0], rArm: [-3.0, 0, .1], rElbow: [-.05, 0, 0], lArm: [-.4, 0, -.9], lElbow: [-.4, 0, 0], hips: .15 },
    slam: { ...crouch, torso: [.45, 0, 0], chest: [.35, 0, 0], head: [-.2, 0, 0], rArm: [-.75, 0, .1], rElbow: [-.05, 0, 0], lArm: [-.3, 0, -.9], lElbow: [-.4, 0, 0] },
    flex: { ...crouch, hips: -.25, torso: [.1, 0, 0], chest: [-.15, 0, 0], head: [-.25, 0, 0], rArm: [-1.5, 0, .35], rElbow: [-.4, 0, 0], lArm: [-.9, .5, -.55], lElbow: [-1.3, 0, 0] },
  });
  else Object.assign(poses, {
    wind: { torso: [0, .7, 0], chest: [0, .3, 0], rArm: [-.6, .4, .9], rElbow: [-1.6, 0, 0], lArm: [-1.1, 0, -.3], lElbow: [-.6, 0, 0], hips: -.15 },
    strike: { torso: [.2, -.6, 0], chest: [.15, -.3, 0], rArm: [-1.55, -.2, .05], rElbow: [-.05, 0, 0], lArm: [-.2, 0, -.5], lElbow: [-1.2, 0, 0], hips: -.3, lThigh: [-.6, 0, -.1], lKnee: [.8, 0, 0], lAnkle: [-.3, 0, 0], rThigh: [.35, 0, .1] },
    spin: { torso: [0, 0, 0], chest: [.1, 0, 0], rArm: [-.3, 0, 1.45], rElbow: [-.1, 0, 0], lArm: [-.3, 0, -1.45], lElbow: [-.1, 0, 0], hips: -.2, lThigh: [-.3, 0, -.25], lKnee: [.4, 0, 0], rThigh: [-.3, 0, .25], rKnee: [.4, 0, 0] },
    jump: { hips: .1, torso: [-.2, 0, 0], chest: [-.25, 0, 0], head: [-.3, 0, 0], rArm: [-2.9, 0, .4], rElbow: [-.3, 0, 0], lArm: [-2.9, 0, -.4], lElbow: [-.3, 0, 0], lThigh: [-.9, 0, -.1], lKnee: [1.6, 0, 0], rThigh: [-.9, 0, .1], rKnee: [1.6, 0, 0] },
    slam: { ...crouch, hips: -.7, torso: [.6, 0, 0], chest: [.4, 0, 0], head: [-.4, 0, 0], rArm: [-1.25, 0, .45], rElbow: [-.05, 0, 0], lArm: [-1.25, 0, -.45], lElbow: [-.05, 0, 0] },
    flex: { ...crouch, hips: -.25, torso: [.1, 0, 0], chest: [-.2, 0, 0], head: [-.3, 0, 0], rArm: [-.4, 0, 1.0], rElbow: [-1.7, 0, 0], lArm: [-.4, 0, -1.0], lElbow: [-1.7, 0, 0] },
  });

  // ---------- 동작 상태 ----------
  let act = null, t = 0, time = 0, power = 0, lit = 1;
  const wp = (o, v = new THREE.Vector3()) => o.getWorldPosition(v);
  const tip = () => { if (W.blade) { const v = new THREE.Vector3(0, 3.3, 0); return W.blade.localToWorld(v); } return wp(W.saw); };
  const front = (d, y = 0) => { const v = new THREE.Vector3(0, y, d).applyQuaternion(root.quaternion); return v.add(root.position); };
  const ACTS = {
    attack: pal ? {
      dur: 1.25, track: [[0, 'idle'], [.38, 'wind'], [.52, 'strike', easeOut], [.85, 'strike'], [1.25, 'idle']],
      ev: [[.42, () => fx.slash(front(0), root.rotation.y, 4.6, P.glow, { arc: 2.6, y: 2.4, w: .9, tilt: .35, dir: -1, dur: .3 })],
        [.52, () => { const p = front(4.2); fx.ring(p, P.glow, { r1: 5, dur: .55 }); fx.disc(p, P.glow, { r: 3 }); fx.sparks(p.setY(.3), P.glow, { n: 50, speed: 8 }); fx.shake(.35); }]],
    } : {
      dur: 1.1, track: [[0, 'idle'], [.32, 'wind'], [.46, 'strike', easeOut], [.8, 'strike'], [1.1, 'idle']],
      ev: [[.44, () => { const p = front(3.6, 2.4); fx.sparks(p, 0xffb040, { n: 70, speed: 9, up: 3 }); fx.slash(front(0), root.rotation.y, 3.8, P.glow, { arc: 1.6, y: 2.3, w: 1.0, tilt: Math.PI / 2, dur: .28 }); fx.shake(.3); fx.ring(front(3.6), P.glow, { r1: 3.5, dur: .45 }); }]],
    },
    special: pal ? {
      dur: 3.6, track: [[0, 'idle'], [.55, 'raise'], [1.75, 'raise'], [1.98, 'slam', easeIn], [2.7, 'slam'], [3.6, 'idle']],
      ev: [[.3, () => fx.pillar(root.position, P.glow, { r: 2.2, h: 14, dur: 1.6, op: .5 })],
        [.55, () => { W.giant.visible = true; fx.converge(() => tip(), P.glow, { n: 80, r: 5, dur: 1.2, size: .3 }); }],
        [.6, () => fx.pillar(tip(), 0xffffff, { r: .4, h: 30, dur: 1.2, op: .6 })],
        [1.98, () => {
          const c = front(5.5); fx.flash('#fff6d0', .85, .5); fx.shake(1.1);
          for (let i = 0; i < 3; i++) setTimeout(() => fx.ring(c, P.glow, { r1: 9 + i * 3, dur: .8, w: .6 }), i * 110);
          fx.disc(c, 0xffffff, { r: 7, dur: .5, op: .9 }); fx.sparks(c.clone().setY(.5), P.glow, { n: 120, speed: 12, up: 7, size: .3, dur: 1.4 });
          fx.scar(front(1), front(16), P.glow, { w: 1.4, dur: 1.8 });
          for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, r = 5 + (i % 2) * 2; setTimeout(() => fx.pillar(c.clone().add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)), P.glow, { r: .7, h: 9, dur: .8 }), 80 + i * 40); }
        }],
        [2.9, () => { W.giant.visible = false; }]],
    } : {
      dur: 3.6, track: [[0, 'idle'], [.35, 'spin'], [1.55, 'spin'], [1.9, 'jump', easeOut], [2.18, 'slam', easeIn], [2.9, 'slam'], [3.6, 'idle']],
      ev: [[.35, () => fx.ring(root.position, P.glow, { r1: 6, dur: .6 })],
        [2.18, () => {
          const c = root.position.clone(); fx.flash('#ffb090', .7, .45); fx.shake(1.2);
          for (let i = 0; i < 3; i++) setTimeout(() => fx.ring(c, i % 2 ? 0xffa030 : P.glow, { r1: 8 + i * 3, dur: .8, w: .7 }), i * 100);
          fx.disc(c, P.glow, { r: 8, dur: .6 }); fx.sparks(c.clone().setY(.5), 0xff7a20, { n: 150, speed: 13, up: 8, size: .32, dur: 1.5 });
          for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; setTimeout(() => fx.pillar(c.clone().add(new THREE.Vector3(Math.cos(a) * 5.5, 0, Math.sin(a) * 5.5)), i % 2 ? 0xff9a30 : P.glow, { r: .6, h: 7, dur: .7 }), i * 35); }
        }]],
    },
  };
  function play(name) { act = { name, ...ACTS[name], fired: 0 }; t = 0; }

  // 변신 조립: 부품이 사방에서 날아와 맞물림
  let build = null;
  function assemble() { build = { t: 0 }; act = null; for (const a of asm) { a.obj.position.copy(a.obj.userData.base); a.obj.visible = false; } lit = 0; }
  const ORDER = ['lAnkle', 'rAnkle', 'lKnee', 'rKnee', 'lThigh', 'rThigh', 'hips', 'torso', 'chest', 'back', 'lShoulder', 'rShoulder', 'lArm', 'rArm', 'lElbow', 'rElbow', 'lHand', 'rHand', 'head'];
  asm.sort((a, b) => ORDER.indexOf(a.name) - ORDER.indexOf(b.name));

  function update(dt) {
    time += dt;
    // 기본 자세 + 숨쉬기
    let pose = 'idle', track = [[0, 'idle'], [1, 'idle']], tt = 0;
    if (act) { t += dt; tt = t; track = act.track; while (act.fired < act.ev.length && t >= act.ev[act.fired][0]) act.ev[act.fired++][1](); if (t >= act.dur) act = null; }
    poseAt(joints, poses, track, tt, base);
    const br = Math.sin(time * 1.8);
    joints.hips.position.y += br * .04; joints.chest.rotation.x += br * .02; joints.head.rotation.y += Math.sin(time * .7) * .12;
    joints.lArm.rotation.z += br * .03; joints.rArm.rotation.z -= br * .03;
    // 광전사 필살기: 회전
    root.position.y = 0;
    if (act?.name === 'special' && !pal) {
      const k = seg(t, .35, 1.55); root.rotation.y = act.spin0 + easeOut(k) * Math.PI * 4;
      if (k > 0 && k < 1 && Math.random() < .5) { const p = wp(W.saw); fx.sparks(p, 0xffa030, { n: 6, speed: 6, up: 2, dur: .5 }); }
      if (k > 0 && k < 1 && Math.floor(t * 10) !== Math.floor((t - dt) * 10)) fx.slash(root.position, root.rotation.y + Math.PI / 2, 3.8, P.glow, { arc: 2.2, y: 2.2, w: .8, dur: .25 });
      root.position.y = Math.sin(Math.PI * seg(t, 1.55, 2.18)) * 2.2;
    } else if (act?.name === 'special' && pal) root.position.y = Math.sin(Math.PI * seg(t, .3, 2.0)) * .9;
    if (act && act.name === 'special' && act.spin0 === undefined) act.spin0 = root.rotation.y;
    // 허리 천: 앞으로 내딛는 다리를 따라 밀려나고 바람에 살랑
    const lx = joints.lThigh.rotation.x, rx = joints.rThigh.rotation.x;
    for (const tb of tabards) {
      const leg = tb.side > 0 ? Math.min(lx, rx, 0) * 1.05 : Math.max(lx, rx, 0) * .8;
      const wind = Math.sin(time * 2.2 + tb.side) * .05 + (act?.name === 'special' ? Math.sin(time * 14) * .12 : 0);
      tb.g.rotation.x = leg + tb.side * -.02 + wind; tb.g2.rotation.x = (leg * .35) + wind * 1.6 + tb.side * -.05;
    }
    // 무기
    if (W.saw) { const fast = act ? 34 : 9; W.saw.rotation.z -= dt * fast; W.sawGlow.material.opacity = act ? .5 : .25; }
    if (W.giant) {
      const g = act?.name === 'special' ? easeOut(seg(t, .55, 1.4)) * (1 - seg(t, 2.6, 2.9)) : 0;
      W.giant.scale.set(1 + g * 1.4, .01 + g * 9, 1 + g * 1.4); W.giant.children.forEach(c => c.material.opacity = (c.geometry.type === 'BoxGeometry' ? .95 : .6) * (.4 + .6 * g + .2 * Math.sin(time * 30)));
      W.energy.children.forEach(c => c.material.opacity = .32 + .12 * Math.sin(time * 6));
    }
    // 빛 · 불꽃 · 날개 · 후광
    const pulse = .75 + .25 * Math.sin(time * 4);
    coreGlow.material.opacity = (.4 + .25 * pulse) * lit; coreGlow.scale.setScalar(.8 + (act?.name === 'special' ? .25 : 0));
    for (const g of glows) g.visible = lit > .05;
    const boost = act?.name === 'special' ? 1.8 : act ? 1.25 : 1;
    for (const f of flames) { const s = (.75 + .25 * Math.random()) * boost * lit; f.scale.set(1, s, 1); }
    const spread = act?.name === 'special' ? .35 : .05 * Math.sin(time * 1.3);
    for (const w of wings) w.g.rotation.z = w.base + w.s * -spread;
    if (halo) { halo.userData.spin.rotation.z += dt * (act?.name === 'special' ? 3 : .6); halo.scale.setScalar(lit * (1 + .03 * Math.sin(time * 3))); }
    auraRing.rotation.z += dt * .4; auraRing2.rotation.z -= dt * .25; auraDisc.material.opacity = .22 * lit * pulse; auraRing.material.opacity = .7 * lit; auraRing2.material.opacity = .45 * lit;
    // 조립 연출
    if (build) {
      build.t += dt; const bt = build.t, n = asm.length;
      asm.forEach((a, i) => {
        const st = .15 + i * .07, k = seg(bt, st, st + .45);
        a.obj.visible = bt >= st;
        const d = (1 - backOut(k)) * 7;
        a.obj.position.copy(a.obj.userData.base).addScaledVector(a.dir, d);
        a.obj.rotation.set((1 - k) * 2.5 * a.dir.z, (1 - k) * 3 * a.dir.x, (1 - k) * 2 * a.dir.y);
        if (k >= 1 && !a.landed) { a.landed = true; const p = wp(a.obj); fx.sparks(p, P.glow, { n: 14, speed: 4, up: 2, dur: .45, size: .18 }); }
      });
      const end = .15 + n * .07 + .45;
      lit = easeOut(seg(bt, end, end + .5));
      if (bt >= end && !build.ignite) { build.ignite = true; fx.ring(root.position, P.glow, { r1: 7, dur: .7 }); fx.pillar(root.position, P.glow, { r: 2.6, h: 12, dur: .9, op: .6 }); fx.flash(pal ? '#fff3c8' : '#ffb0a0', .6, .45); fx.shake(.7); play('flex'); }
      if (bt > end + .5) { build = null; for (const a of asm) { a.landed = false; a.obj.position.copy(a.obj.userData.base); a.obj.rotation.set(0, 0, 0); } }
    }
  }
  ACTS.flex = { dur: 1.6, track: [[0, 'idle'], [.25, 'flex', easeOut], [1.1, 'flex'], [1.6, 'idle']], ev: [[.25, () => { fx.sparks(root.position.clone().setY(.3), P.glow, { n: 60, speed: 9, up: 3 }); fx.shake(.5); }]] };

  return { root, W, update, play, assemble, height: 6.8, center: 3.3, name: pal ? '아이언 세라프' : '블러드 버스터', color: P.glow, busy: () => !!(act || build) };
}
