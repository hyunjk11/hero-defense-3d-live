// 로즈 각성 — 미래 여전사 (결투가: 트윈 블래스터 · 저격수: 네온 레일건)
import { THREE, toon, neon, glowMat, GEO, bladeGeo, part, grp, loadHero, attachToBone, ease, easeOut, easeIn, backOut, seg, clamp01, TEX, wait } from './common.js';
import { deblush, applyProp } from './kit.js';

const PAL = {
  // 화이트 테마: 순백 장갑 + 은색 프레임, 빛은 연분홍 · 얼음빛
  duel: { main: 0xffa8d0, sub: 0xbfeeff, armor: 0xfbfbfe, dark: 0xaeb6c8, flame: 0xffd8ea },
  thorn: { main: 0xff9ab8, sub: 0xffffff, armor: 0xfbfbfe, dark: 0xb4bccd, flame: 0xffe0ea },
};

export async function buildRose(variant, fx) {
  const P = PAL[variant], duel = variant === 'duel';
  // Meshy로 새로 만든 미래 여전사 로즈 (헤드셋 · 아머 슈트 · 제트팩은 모델에 포함)
  const hero = await loadHero('rose_white', 2.2);
  hero.root.traverse(m => { if (m.isMesh && m.material?.map && !m.userData.ol) m.material.map = deblush(m.material.map); });
  applyProp(hero, { Head: 1.32 }); // 서윤과 같은 3등신 비율로 머리 키움
  {
    const { clips } = hero;
    // 골반 이동(루트 모션) 중 앞뒤·좌우는 제자리로
    const h0 = hero.bones.Hips.position.clone();
    for (const c of Object.values(clips)) for (const tr of c.tracks) if (tr.name.endsWith('Hips.position') || tr.name === 'Hips.position') for (let i = 0; i < tr.values.length; i += 3) { tr.values[i] = h0.x; tr.values[i + 2] = h0.z; }
    // 장비는 기본 대기 자세 첫 프레임 기준으로 붙임 (이 모델은 뼈 기본 자세와 동작 자세의 축이 다름)
    hero.mixer.clipAction(clips.Idle).play(); hero.mixer.update(0); hero.holder.updateMatrixWorld(true);
  }
  const root = new THREE.Group(); root.add(hero.holder);
  const mArmor = toon(P.armor), mDark = toon(P.dark), mMain = neon(P.main), mSub = neon(P.sub);
  const gear = [], glows = [], flames = [];
  const add = (bone, pos, rot, y, build, dir, up) => { const g = new THREE.Group(); build(g); const w = attachToBone(hero, bone, g, { pos, rot, dir, up }); gear.push({ g, y, w }); return g; };
  // 쉬는 자세(A포즈)에서 아래팔 → 손 방향 = 총신 방향
  hero.holder.updateMatrixWorld(true);
  const restDir = side => { const a = hero.bones[side + 'ForeArm'].getWorldPosition(new THREE.Vector3()), b = hero.bones[side + 'Hand'].getWorldPosition(new THREE.Vector3()); return b.sub(a).normalize().toArray(); };

  // (예전 홀로 바이저는 화이트 테마에서 이마의 흰 띠처럼 보여서 뺌)
  // 등: 제트팩 + 빛의 날개
  const wingGroups = [];
  add('Spine02', [0, .08, -.22], [0, 0, 0], 1.2, g => {
    for (const s of [-1, 1]) {
      const tg = grp(g, [s * .14, -.2, -.04], [.25, 0, 0]);
      part(tg, GEO.cyl(.06, .08, .16, 14), mArmor, { ol: .006 });
      const fl = new THREE.Mesh(GEO.cone(.065, .55, 14), glowMat(P.flame, .8, { map: TEX.fadeUp })); fl.position.y = -.35; fl.rotation.x = Math.PI; tg.add(fl); flames.push(fl);
      const w = grp(g, [s * .14, .1, -.06]); wingGroups.push({ g: w, s });
      for (let i = 0; i < 4; i++) {
        const fg = grp(w, [0, 0, 0], [-.25, s * .5, s * -(.55 + i * .33)]);
        const L = 1.55 - i * .22, col = i % 2 ? P.sub : P.main;
        part(fg, bladeGeo(.3, L, .01, .45), glowMat(col, .38), { p: [0, .05, 0], ol: 0 });
        const e = part(fg, bladeGeo(.05, L * .97, .03, .5), neon(col), { p: [s * -.1, .06, 0], ol: 0 }); glows.push(e);
        part(fg, GEO.oct(.04), mSub, { p: [0, L + .08, 0], ol: 0 });
      }
      part(w, GEO.sph(.07, 12, 10), mSub, { ol: 0 });
    }
  });
  // 허리 홀로그램 고리
  const hipRing = add('Hips', [0, -.22, -.02], [0, 0, 0], .8, g => {
    const r = part(g, GEO.tor(.46, .012, 4, 64), mSub, { r: [Math.PI / 2, 0, 0], ol: 0 }); glows.push(r);
    part(g, GEO.tor(.46, .04, 6, 64), glowMat(P.sub, .14), { r: [Math.PI / 2, 0, 0], ol: 0 });
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; const b = part(g, GEO.box(.06, .06, .06), mMain, { p: [Math.cos(a) * .46, 0, Math.sin(a) * .46], ol: 0 }); glows.push(b); }
  });
  // 정강이 · 발 부스터
  for (const b of ['LeftFoot', 'RightFoot']) add(b, [0, -.1, -.02], [0, 0, 0], .1, g => {
    const d = part(g, GEO.cyl(.09, .09, .02, 18), mSub, { ol: 0 }); glows.push(d);
    const f = new THREE.Mesh(GEO.cone(.09, .3, 14), glowMat(P.sub, .6, { map: TEX.fadeUp })); f.position.y = -.16; f.rotation.x = Math.PI; g.add(f); flames.push(f);
  });

  // ---------- 무기 ----------
  const muzzles = [], W = { cores: [], coils: [] }; let deploy = 0;
  if (duel) {
    // 쉬는 자세에서 권총이 가리키던 방향 (손뼈 → 총구) 그대로
    for (const [b, s] of [['LeftHand', 1], ['RightHand', -1]]) add(b, [0, 0, 0], [0, 0, 0], .75, g => {
      part(g, GEO.rbox(.11, .2, .14, .03), mDark, { p: [0, -.06, .02], ol: .008 });
      part(g, GEO.rbox(.15, .16, .46, .04), mArmor, { p: [0, .04, .2], ol: .008 });
      part(g, GEO.rbox(.1, .07, .36, .02), mDark, { p: [0, .14, .18], ol: .006 });
      part(g, GEO.rbox(.17, .05, .2, .02), mDark, { p: [0, -.02, .32], ol: .006 });
      const ln = part(g, GEO.box(.02, .02, .4), mMain, { p: [s * .08, .05, .2], ol: 0 }); glows.push(ln);
      part(g, GEO.cyl(.04, .04, .34, 12), mDark, { p: [0, .04, .52], r: [Math.PI / 2, 0, 0], ol: .006 });
      for (let i = 0; i < 3; i++) { const c = part(g, GEO.tor(.058, .014, 6, 20), i % 2 ? mSub : mMain, { p: [0, .04, .42 + i * .09], ol: 0 }); glows.push(c); }
      const m = grp(g, [0, .04, .72]); muzzles.push(m);
      part(m, GEO.plane(.4, .4), glowMat(P.main, .7, { map: TEX.dot }), { ol: 0 });
    }, restDir(b.replace('Hand', '')), [0, 0, 1]);
  } else {
    // 어깨 거치 레일캐논: 평소엔 등 뒤로 곧추 접혀 있다가 공격 때 어깨 위로 내려와 정면 조준
    add('Spine02', [-.2, .3, -.22], [0, 0, 0], 1.5, g => {
      // 제트팩에서 뻗은 관절 팔
      part(g, GEO.sph(.09, 14, 10), mDark, { ol: .008 });
      const arm = grp(g, [0, 0, 0]); W.pivot = arm;
      part(arm, GEO.rbox(.09, .09, .3, .03), mArmor, { p: [-.08, .06, .02], r: [0, 0, .6], ol: .008 });
      const gun0 = grp(arm, [-.24, .24, .05]); gun0.scale.setScalar(1.3); const gun = grp(gun0); W.gun = gun;
      // 뒤쪽 동력부
      part(gun, GEO.rbox(.27, .3, .6, .06), mArmor, { p: [0, 0, -.12], ol: .01 });
      part(gun, GEO.rbox(.3, .16, .44, .04), mDark, { p: [0, -.08, -.1], ol: .008 });
      part(gun, GEO.rbox(.2, .12, .2, .04), mDark, { p: [0, .02, -.47], ol: .008 });
      for (const sx of [-1, 1]) {
        const win = part(gun, GEO.box(.02, .1, .3), mMain, { p: [sx * .14, .04, -.12], ol: 0 }); glows.push(win);
        part(gun, GEO.box(.012, .03, .5), mSub, { p: [sx * .14, -.07, -.1], ol: 0 });
        W.cores.push(part(gun, GEO.plane(.5, .3), glowMat(P.main, .35, { map: TEX.dot }), { p: [sx * .16, .04, -.12], r: [0, sx * Math.PI / 2, 0], ol: 0 }));
      }
      for (let i = 0; i < 4; i++) part(gun, GEO.rbox(.22, .1, .035, .01), mDark, { p: [0, .19, -.32 + i * .08], ol: .006 });
      // 조준경
      part(gun, GEO.rbox(.07, .07, .12, .02), mDark, { p: [0, .2, .06], ol: .006 });
      part(gun, GEO.cyl(.045, .045, .36, 12), mArmor, { p: [0, .26, .12], r: [Math.PI / 2, 0, 0], ol: .006 });
      const lens = part(gun, GEO.cyl(.04, .04, .01, 12), mSub, { p: [0, .26, .305], r: [Math.PI / 2, 0, 0], ol: 0 }); glows.push(lens);
      // 손잡이 · 탄창 드럼
      part(gun, GEO.rbox(.08, .2, .1, .02), mDark, { p: [0, -.24, -.02], r: [.3, 0, 0], ol: .006 });
      part(gun, GEO.cyl(.08, .08, .16, 12), mArmor, { p: [0, -.2, .16], r: [0, 0, Math.PI / 2], ol: .006 });
      // 두 갈래 레일 (사이에 에너지)
      W.rails = [];
      for (const sx of [-1, 1]) {
        const rg = grp(gun, [sx * .085, 0, 0]); W.rails.push({ g: rg, sx });
        part(rg, GEO.rbox(.065, .13, 1.45, .02), mArmor, { p: [0, 0, .88], ol: .008 });
        part(rg, GEO.box(.02, .05, 1.4), mDark, { p: [sx * -.035, 0, .88], ol: 0 });
        const st = part(rg, GEO.box(.012, .012, 1.3), mMain, { p: [sx * .035, .04, .86], ol: 0 }); glows.push(st);
        part(rg, bladeGeo(.05, .26, .04, .6), mArmor, { p: [0, 0, 1.62], r: [Math.PI / 2, 0, sx * -.2], ol: .006 });
        // 레일 겉 장갑 (뒤쪽 절반) + 측면 핀
        part(rg, GEO.rbox(.1, .18, .62, .04), mArmor, { p: [sx * .02, 0, .45], ol: .008 });
        part(rg, GEO.box(.012, .025, .5), mMain, { p: [sx * .075, .05, .45], ol: 0 });
        part(rg, bladeGeo(.06, .3, .025, .6), mDark, { p: [sx * .08, -.02, .62], r: [Math.PI / 2 + .25, 0, sx * -1.3], ol: .006 });
        for (let i = 0; i < 3; i++) { const n = part(rg, GEO.box(.03, .03, .03), mSub, { p: [sx * .04, .075, 1.0 + i * .18], ol: 0 }); glows.push(n); }
      }
      // 뒤쪽 배기구 · 배터리
      for (const sx of [-1, 1]) { part(gun, GEO.cyl(.045, .06, .14, 10), mDark, { p: [sx * .09, .06, -.5], r: [Math.PI / 2, 0, 0], ol: .006 }); const v = part(gun, GEO.cyl(.035, .035, .01, 10), mMain, { p: [sx * .09, .06, -.575], r: [Math.PI / 2, 0, 0], ol: 0 }); glows.push(v); }
      part(gun, GEO.rbox(.34, .1, .26, .03), mArmor, { p: [0, .15, -.2], ol: .008 });
      W.vents = [grp(gun, [-.09, .06, -.6]), grp(gun, [.09, .06, -.6])];
      const arc = part(gun, GEO.plane(.06, 1.42), glowMat(P.main, .8, { map: TEX.beam }), { p: [0, 0, .88], r: [Math.PI / 2, 0, 0], ol: 0 }); W.arc = arc;
      const arc2 = part(gun, GEO.plane(.06, 1.42), glowMat(P.sub, .5, { map: TEX.beam }), { p: [0, 0, .88], r: [Math.PI / 2, Math.PI / 2, 0], ol: 0 }); W.arc2 = arc2;
      // 가속 코일 (충전 때 회전)
      for (let i = 0; i < 4; i++) {
        const c = grp(gun, [0, 0, .32 + i * .3]);
        part(c, GEO.tor(.17, .025, 6, 6), mArmor, { ol: .006 });
        const ln = part(c, GEO.tor(.17, .012, 4, 24), i % 2 ? mSub : mMain, { ol: 0 }); glows.push(ln);
        W.coils.push(c);
      }
      const m = grp(gun, [0, 0, 1.72]); muzzles.push(m);
      part(m, GEO.plane(.35, .35), glowMat(P.main, .5, { map: TEX.dot }), { ol: 0 });
      // 총구 섬광 (발사 순간 십자 빛)
      const fl = grp(m); W.flash = fl; fl.scale.setScalar(.0001);
      part(fl, GEO.plane(1.6, .22), glowMat(0xffffff, .9, { map: TEX.dot }), { ol: 0 });
      part(fl, GEO.plane(.22, 1.6), glowMat(0xffffff, .9, { map: TEX.dot }), { ol: 0 });
      part(fl, GEO.plane(1.4, 1.4), glowMat(P.main, .8, { map: TEX.dot }), { ol: 0 });
    });
  }
  // 드론
  const drones = [];
  for (let i = 0; i < (duel ? 3 : 2); i++) {
    const d = new THREE.Group(); root.add(d);
    part(d, GEO.oct(.14), mDark, { s: [1, .55, 1], ol: .01 });
    const r = part(d, GEO.tor(.19, .02, 6, 32), mMain, { r: [Math.PI / 2, 0, 0], ol: 0 }); glows.push(r);
    const eye = part(d, GEO.sph(.045, 10, 8), mSub, { p: [0, 0, .12], ol: 0 }); glows.push(eye);
    part(d, GEO.plane(.6, .6), glowMat(P.main, .35, { map: TEX.dot }), { ol: 0 });
    drones.push({ g: d, a: i / (duel ? 3 : 2) * Math.PI * 2, eye });
  }
  // 발밑 오라
  const aura = part(root, GEO.ring(1.05, 1.12, 96), glowMat(P.main, .7), { r: [-Math.PI / 2, 0, 0], p: [0, .03, 0], ol: 0 });
  const auraDisc = part(root, GEO.plane(3, 3), glowMat(P.main, .22, { map: TEX.dot }), { r: [-Math.PI / 2, 0, 0], p: [0, .02, 0], ol: 0 });

  // ---------- 애니메이션 ----------
  const { mixer, clips } = hero, A = {};
  const act = (c, loop = true) => { const a = mixer.clipAction(c); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce); a.clampWhenFinished = !loop; return a; };
  A.idle = act(clips.Idle); A.shoot = act(clips.Shoot, false); A.charged = act(duel ? clips.SpinJump : clips.Charge, false); A.flourish = act(clips.Victory, false); A.walk = clips.Walk ? act(clips.Walk) : null; if (A.walk) A.walk.timeScale = 1.8; // 영웅 이동 속도에 맞춘 빠른 걸음
  let cur = A.idle; cur.play();
  const to = (a, f = .18) => { if (a === cur) { a.reset().play(); return; } a.reset().play(); cur.crossFadeTo(a, f, false); cur = a; };

  const wp = (o, v = new THREE.Vector3()) => o.getWorldPosition(v);
  const fwd = () => new THREE.Vector3(0, 0, 1).applyQuaternion(root.quaternion);
  const ahead = (d, y = 1.2) => wp(root).add(fwd().multiplyScalar(d)).setY(y + fx.y0);
  let state = null, time = 0, lit = 1, hover = 0, transform = null, moving = false;
  const canWalk = () => !!A.walk && moving;
  const base = () => canWalk() ? A.walk : A.idle;
  function move(on) { moving = !!on; if (canWalk()) { if (cur !== A.walk) to(A.walk, .2); } else if (cur === A.walk) to(state?.name === 'special' ? A.charged : A.idle, .25); }
  const fireBolt = (from, to, col) => fx.bolt(from, to, col, { onHit: p => { fx.sparks(p, col, { n: 10, speed: 4, up: 2, dur: .4, size: .15 }); fx.disc(p.clone().setY(0), col, { r: .7, dur: .25 }); } });

  const hooks = {}; // 게임 변신이 발사 소리를 붙임 (render/awaken-form.js)
  function play(name) {
    if (name === 'attack') {
      if (duel) state = { name, t: 0, dur: 1.4, next: 0, k: 0 };
      else state = { name, t: 0, dur: 1.5, fired: false };
    } else if (name === 'special') {
      if (duel) { if (!moving) to(A.charged); state = { name, t: 0, dur: Math.min(3.2, clips.SpinJump.duration + .1), next: 0, k: 0 }; }
      else { if (!moving) to(A.charged); state = { name, t: 0, dur: 3.6, fired: false }; }
    }
    return state; // 게임 변신(render/awaken-form.js)이 시작 여부를 봄
  }
  function startTransform() {
    transform = { t: 0 }; state = null; lit = 0; to(A.flourish);
    for (const g of gear) { g.g.scale.setScalar(0.0001); g.done = false; }
    for (const d of drones) d.g.visible = false;
    const ring = new THREE.Mesh(GEO.tor(.85, .03, 6, 64), glowMat(P.sub, .9)); ring.rotation.x = Math.PI / 2; ring.userData.keepGeo = true;
    const ring2 = new THREE.Mesh(GEO.ring(.6, .95, 64), glowMat(P.main, .35)); ring2.rotation.x = -Math.PI / 2; ring2.userData.keepGeo = true;
    const grpR = new THREE.Group(); grpR.add(ring, ring2);
    fx.add(grpR, 1.5, k => { const y = .05 + easeOut(k) * 2.1; grpR.position.copy(wp(root)).setY(y + fx.y0); ring.material.opacity = .9 * (1 - k * k); ring2.material.opacity = .35 * (1 - k); transform.scanY = y; });
    fx.pillar(wp(root), P.main, { r: .9, h: 6, dur: 1.4, op: .45 });
  }

  // 팔을 목표 방향으로 쭉 뻗어 조준 (애니메이션 위에 덮어씀)
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), va = new THREE.Vector3(), vb = new THREE.Vector3();
  function aimArm(side, target, w) {
    if (w <= 0) return;
    const arm = hero.bones[side + 'Arm'], fore = hero.bones[side + 'ForeArm'], hand = hero.bones[side + 'Hand'];
    fore.quaternion.slerp(qa.identity(), w * .85); fore.updateMatrixWorld(true);
    arm.updateMatrixWorld(true); hand.updateMatrixWorld(true);
    const s0 = arm.getWorldPosition(va), cur = hand.getWorldPosition(vb).sub(s0).normalize(), want = target.clone().sub(s0).normalize();
    const turn = qa.setFromUnitVectors(cur, want);
    const armW = arm.getWorldQuaternion(qb), parW = arm.parent.getWorldQuaternion(new THREE.Quaternion());
    const goal = parW.invert().multiply(turn.multiply(armW));
    arm.quaternion.slerp(goal, w); arm.updateMatrixWorld(true);
  }
  // 뼈를 자식 뼈 방향이 목표를 향하게 돌림
  function pointBone(bone, child, target, w) {
    bone.updateMatrixWorld(true);
    const s0 = bone.getWorldPosition(va), cur = child.getWorldPosition(vb).sub(s0).normalize(), want = target.clone().sub(s0).normalize();
    const turn = qa.setFromUnitVectors(cur, want);
    const goal = bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(turn.multiply(bone.getWorldQuaternion(qb)));
    bone.quaternion.slerp(goal, w); bone.updateMatrixWorld(true);
  }
  // 허리춤 사격: 위팔은 아래로 늘어뜨리고 팔꿈치를 굽혀 아래팔(=총)만 정면 수평으로
  function hipAim(side, w) {
    const arm = hero.bones[side + 'Arm'], fore = hero.bones[side + 'ForeArm'], hand = hero.bones[side + 'Hand'];
    hero.holder.updateMatrixWorld(true);
    const sh = arm.getWorldPosition(new THREE.Vector3()), up = fore.getWorldPosition(new THREE.Vector3()).distanceTo(sh);
    const f = fwd(), out = new THREE.Vector3(side === 'Left' ? 1 : -1, 0, 0).applyQuaternion(root.quaternion);
    const elbow = sh.clone().add(new THREE.Vector3(0, -1, 0).addScaledVector(f, .3).addScaledVector(out, .3).normalize().multiplyScalar(up));
    pointBone(arm, fore, elbow, w);
    const e = fore.getWorldPosition(new THREE.Vector3());
    pointBone(fore, hand, e.clone().addScaledVector(f, 8).addScaledVector(out, .4).add(new THREE.Vector3(0, .1 + rk[side] * 2.6, 0)), w);
  }
  let aimW = 0; const rk = { Left: 0, Right: 0 };
  function update(dt) {
    time += dt; mixer.update(dt); rk.Left *= Math.pow(.0008, dt); rk.Right *= Math.pow(.0008, dt);
    // 결투가: 허리춤 사격 · 저격수: 총이 어깨에 있으니 팔은 들지 않음
    const wantAim = duel && state && (state.name === 'attack' || (state.name === 'special' && state.t > .25 && state.t < state.dur - .5)) ? 1 : 0;
    aimW += (wantAim - aimW) * Math.min(1, dt * 12);
    if (aimW > .01) {
      hero.holder.updateMatrixWorld(true);
      const base = wp(root), f = fwd();
      if (duel && state?.name === 'special') { const a = time * 9; for (const [sd, o] of [['Left', 0], ['Right', Math.PI]]) aimArm(sd, base.clone().add(new THREE.Vector3(Math.cos(a + o) * 5, 1.4, Math.sin(a + o) * 5)), aimW); }
      else { hipAim('Right', aimW); hipAim('Left', aimW); }
    }
    const p = wp(root);
    // 공중 부양 (필살기)
    const hv = state?.name === 'special' && !duel && !moving ? Math.sin(Math.PI * seg(state.t, 0, state.dur)) * .5 : 0;
    hover += (hv - hover) * Math.min(1, dt * 6); hero.holder.position.y = hover + Math.sin(time * 2) * .015;
    if (state) {
      state.t += dt; const t = state.t;
      if (state.name === 'attack' && duel) {
        state.next -= dt;
        if (state.next <= 0 && t < 1.25) { state.next = .1; if (state.k % 2 === 0) hooks.shot?.(false); rk[state.k % 2 ? 'Left' : 'Right'] = 1; const m = muzzles[state.k++ % 2]; const from = wp(m); const tgt = ahead(9 + Math.random() * 3, .6 + Math.random() * 1.2); tgt.x += (Math.random() - .5) * 2.2; fireBolt(from, tgt, state.k % 2 ? P.main : P.sub); }
        if (Math.floor(t * 4) !== Math.floor((t - dt) * 4) && t < 1.2) for (const d of drones) fx.beam(wp(d.g), ahead(10, .5).add(new THREE.Vector3((Math.random() - .5) * 3, 0, 0)), P.sub, { w: .03, dur: .15 });
      } else if (state.name === 'special' && duel) {
        state.next -= dt;
        if (state.next <= 0 && t > .2 && t < state.dur - .4) { state.next = .045; const m = muzzles[state.k++ % 2], from = wp(m), a = Math.random() * Math.PI * 2, r = 6 + Math.random() * 5; fireBolt(from, p.clone().add(new THREE.Vector3(Math.cos(a) * r, .3 + Math.random(), Math.sin(a) * r)), state.k % 3 ? P.main : P.sub); }
        if (t > state.dur - .45 && !state.burst) { state.burst = true; fx.ring(p, P.main, { r1: 9, dur: .7, w: .5 }); fx.ring(p, P.sub, { r1: 6, dur: .55 }); fx.flash('#ffd0ec', .45, .35); fx.shake(.5); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; fx.beam(p.clone().setY(1.2), p.clone().add(new THREE.Vector3(Math.cos(a) * 12, .4, Math.sin(a) * 12)), i % 2 ? P.main : P.sub, { w: .12, dur: .35 }); } }
      } else if (state.name === 'attack') { // 저격: 충전 → 레일건
        const m = muzzles[0];
        if (t < .05 && !state.cv) { state.cv = true; fx.converge(() => wp(m), P.main, { n: 40, r: 1.6, dur: .7, size: .14 }); }
        if (t >= .7 && !state.fired) { state.fired = true; hooks.shot?.(true); const a = wp(m), b = a.clone().add(fwd().multiplyScalar(26)).setY(.8 + fx.y0); fx.beam(a, b, P.main, { w: .22, dur: .45 }); fx.ring(a, P.sub, { r0: .1, r1: 1.4, dur: .3, y: a.y }); fx.sparks(b, P.main, { n: 40, speed: 7 }); fx.ring(b, P.main, { r1: 3, dur: .5 }); fx.shake(.35); hero.holder.position.z = -.18; W.kick = 1; W.flashK = 1; W.big = false; for (const v of W.vents) fx.sparks(wp(v), P.main, { n: 14, speed: 3, up: 1, dur: .4, size: .12 }); }
      } else if (state.name === 'special') { // 오버차지 레일캐논
        const m = muzzles[0];
        if (!state.rings) { state.rings = []; fx.converge(() => wp(m), P.main, { n: 90, r: 3, dur: 1.6, size: .2 }); for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(GEO.tor(.35 + i * .12, .025, 6, 48), glowMat(i % 2 ? P.sub : P.main, .9)); r.userData.keepGeo = true; const i0 = i; fx.add(r, 2.0, k => { const a = wp(m), f = fwd(); r.position.copy(a).addScaledVector(f, .5 + i0 * .55); r.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), f); r.rotateZ(time * (i0 % 2 ? -6 : 6)); r.scale.setScalar(easeOut(clamp01(k * 3 - i0 * .3)) * (1 + .15 * Math.sin(time * 20))); r.material.opacity = k < .85 ? .9 : (1 - k) / .15 * .9; }); state.rings.push(r); } }
        if (t >= 1.75 && !state.fired) {
          state.fired = true; const a = wp(m), b = a.clone().add(fwd().multiplyScalar(30)).setY(.6 + fx.y0);
          fx.flash('#ffc0d0', .55, .45); fx.shake(1.0); W.kick = 1.6; W.flashK = 1; W.big = true; for (const v of W.vents) { fx.sparks(wp(v), P.main, { n: 40, speed: 5, up: 2, dur: .8, size: .18 }); fx.pillar(wp(v), P.sub, { r: .15, h: 1.2, dur: .5 }); } fx.beam(a, b, P.main, { w: .75, dur: 1.1, core: .4 }); fx.beam(a, b, P.sub, { w: .25, dur: 1.2, core: .5 });
          for (let i = 0; i < 4; i++) wait(() => fx.ring(a.clone().lerp(b, .2 + i * .2), P.main, { r1: 2.5, dur: .5, y: .1 }), i * 70);
          fx.scar(p.clone().add(fwd().multiplyScalar(2)), p.clone().add(fwd().multiplyScalar(30)), P.main, { w: 1.2, dur: 2 });
          fx.sparks(b, P.main, { n: 120, speed: 12, up: 6, size: .3, dur: 1.4 }); fx.ring(b, P.main, { r1: 7, dur: .8, w: .6 }); fx.pillar(b, P.main, { r: 1.6, h: 10, dur: .9 });
        }
        if (state.fired && t < 2.8) hero.holder.position.z = -.25 * (1 - seg(t, 1.75, 2.8));
      }
      if (t >= state.dur) { state = null; if (cur !== base()) to(base(), .3); }
    }
    hero.holder.position.z *= Math.pow(.02, dt);
    if (!state && cur !== A.idle && cur !== A.walk && !transform && !cur.isRunning()) to(base(), .3);
    // 변신: 스캔 고리가 지나가는 높이부터 장비가 생김
    if (transform) {
      transform.t += dt; const tt = transform.t;
      for (const g of gear) { if (!g.done && (transform.scanY ?? 0) >= g.y * .95) { g.done = true; g.born = tt; const q = wp(g.g); fx.sparks(q, P.sub, { n: 8, speed: 2, up: 1, dur: .35, size: .1 }); } if (g.done) g.g.scale.setScalar(Math.max(.0001, backOut(seg(tt, g.born, g.born + .3)))); }
      for (const d of drones) d.g.visible = tt > 1.6;
      lit = easeOut(seg(tt, 1.4, 2.1));
      if (tt > 2.1 && !transform.boom) { transform.boom = true; for (const g of gear) g.g.scale.setScalar(1); fx.flash('#ffe0f4', .55, .4); fx.ring(p, P.main, { r1: 5, dur: .6 }); fx.pillar(p, P.main, { r: 1.2, h: 8, dur: .7, op: .6 }); fx.shake(.4); }
      if (tt > 2.6) { transform = null; if (cur !== base()) to(base(), .4); }
    }
    // 날개 · 드론 · 빛
    const spread = state?.name === 'special' ? .25 : .06 * Math.sin(time * 2.2);
    for (const w of wingGroups) { w.g.rotation.z = w.s * -spread; w.g.scale.setScalar(lit < 1 ? Math.max(.0001, lit) : 1); }
    const R = duel ? .95 : .85;
    drones.forEach((d, i) => {
      const fast = state ? 2.6 : .9, a = d.a + time * fast, y = 1.85 + Math.sin(time * 2 + i) * .1 + hover;
      let pos = p.clone().add(new THREE.Vector3(Math.cos(a) * R, y, Math.sin(a) * R * .7 - .25));
      if (transform) { const k = easeOut(seg(transform.t, 1.6 + i * .12, 2.3 + i * .12)); pos.lerp(p.clone().add(new THREE.Vector3(Math.cos(a) * 6, 4, Math.sin(a) * 6)), 1 - k); }
      d.g.position.copy(pos); d.g.lookAt(p.clone().add(fwd().multiplyScalar(8)).setY(.8 + fx.y0));
    });
    hipRing.rotation.y += dt * 1.5;
    if (W.pivot) {
      const want = state ? 1 : 0; deploy += (want - deploy) * Math.min(1, dt * (want ? 9 : 3));
      const k = easeOut(deploy);
      W.pivot.rotation.set(-1.45 * (1 - k), 0, .35 * (1 - k));
      const charging = state ? (state.name === 'special' ? clamp01(state.t / 1.75) : clamp01(state.t / .7)) : 0;
      W.coils.forEach((c, i) => { c.rotation.z += dt * (1.5 + charging * 30) * (i % 2 ? -1 : 1); c.scale.setScalar(1 + charging * .15 * Math.sin(time * 30 + i)); });
      const fl = .55 + .3 * Math.sin(time * 9) + charging * .6;
      W.arc.material.opacity = Math.min(1, fl) * lit; W.arc2.material.opacity = Math.min(1, fl * .6) * lit; W.arc.scale.x = 1 + charging * 2.5; W.arc2.scale.x = 1 + charging * 2;
      for (const c of W.cores) c.material.opacity = (.25 + charging * .6 + .1 * Math.sin(time * 6)) * lit;
      // 필살기: 레일이 양옆으로 벌어짐
      const open = state?.name === 'special' ? easeOut(seg(state.t, .3, 1.0)) * (1 - seg(state.t, 2.6, 3.2)) : 0;
      for (const r of W.rails) r.g.position.x = r.sx * (.085 + open * .09);
      W.arc.scale.x *= 1 + open * 2; W.arc2.scale.x *= 1 + open * 2;
      // 충전 중 레일 사이 전기 방전
      if (charging > .1 && charging < 1 && Math.random() < .25 + open * .5) {
        const z = .3 + Math.random() * 1.3, a = W.rails[0].g.localToWorld(new THREE.Vector3(0, (Math.random() - .5) * .1, z)), b = W.rails[1].g.localToWorld(new THREE.Vector3(0, (Math.random() - .5) * .1, z + (Math.random() - .5) * .3));
        fx.beam(a, b, Math.random() < .5 ? P.sub : 0xffffff, { w: .02 + open * .03, dur: .07 });
      }
      // 반동 · 섬광
      W.kick = (W.kick || 0) * Math.pow(.004, dt); W.gun.position.z = -W.kick * .35; W.gun.rotation.x = -W.kick * .25;
      W.flashK = (W.flashK || 0) * Math.pow(.0005, dt); W.flash.scale.setScalar(Math.max(.0001, W.flashK * (W.big ? 3 : 1.4))); W.flash.rotation.z += dt * 4;
    }
    for (const f of flames) f.scale.set(1, (.7 + .3 * Math.random()) * (state ? 1.5 : 1) * lit, 1);
    for (const g of glows) g.visible = lit > .05;
    aura.rotation.z += dt * .6; aura.material.opacity = .7 * lit; auraDisc.material.opacity = (.18 + .06 * Math.sin(time * 4)) * lit;
    for (const m of muzzles) m.children.forEach(c => { if (c.material) c.material.opacity = (state ? .9 : .45) * lit; });
  }
  return { root, update, play, hooks, dbg: { W, muzzles, hero, get clip() { return cur.getClip().name; } }, move, assemble: startTransform, height: 2.4, center: 1.2, name: duel ? '트윈 블래스터' : '네온 레일건', color: P.main, busy: () => !!(state || transform) };
}
