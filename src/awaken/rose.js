// 세라핌 각성 — 미래 여전사 (결투가: 트윈 블래스터 · 저격수: 네온 레일건)
import {
  THREE,
  toon,
  neon,
  glowMat,
  GEO,
  bladeGeo,
  part,
  grp,
  loadHero,
  attachToBone,
  ease,
  easeOut,
  easeIn,
  backOut,
  seg,
  clamp01,
  TEX,
  wait,
} from './common.js';
import { deblush, applyProp } from './kit.js';

const PAL = {
  // 화이트 테마: 순백 장갑 + 은색 프레임, 빛은 연분홍 · 얼음빛
  duel: { main: 0xffd36a, sub: 0xffffff, armor: 0xfbfbfe, dark: 0xaeb6c8, flame: 0xfff0c4 },
  thorn: { main: 0xffc94a, sub: 0xffffff, armor: 0xfbfbfe, dark: 0xb4bccd, flame: 0xfff0c4 },
};

export async function buildRose(variant, fx) {
  const P = PAL[variant],
    duel = variant === 'duel';
  // Meshy로 새로 만든 미래 여전사 세라핌 (헤드셋 · 아머 슈트 · 제트팩은 모델에 포함)
  const hero = await loadHero(duel ? 'rose_white' : 'rose_reaper', 2.2); // 집행자 = 권총 든 갑옷 몸 · 사신 수녀 = 빈손 갑옷 몸(큰 낫은 아래에서 만든다)
  hero.root.traverse(m => {
    if (m.isMesh && m.material?.map && !m.userData.ol) {
      m.material.map = deblush(m.material.map);
      // 각성 중에는 주변이 어두워져 흰 갑옷이 회색으로 보인다 → 제 색을 조금 스스로 낸다
      if (m.material.emissive) {
        m.material.emissive.set(0xffffff);
        m.material.emissiveMap = m.material.map;
        m.material.emissiveIntensity = 0.42;
      }
    }
  });
  applyProp(hero, { Head: 1.25 }); // 서윤과 같은 3등신 비율로 머리 키움
  {
    const { clips } = hero;
    // 골반 이동(루트 모션) 중 앞뒤·좌우는 제자리로
    const h0 = hero.bones.Hips.position.clone();
    for (const c of Object.values(clips))
      for (const tr of c.tracks)
        if (tr.name.endsWith('Hips.position') || tr.name === 'Hips.position')
          for (let i = 0; i < tr.values.length; i += 3) {
            tr.values[i] = h0.x;
            tr.values[i + 2] = h0.z;
          }
    // 장비는 기본 대기 자세 첫 프레임 기준으로 붙임 (이 모델은 뼈 기본 자세와 동작 자세의 축이 다름)
    hero.mixer.clipAction(clips.Idle).play();
    hero.mixer.update(0);
    hero.holder.updateMatrixWorld(true);
  }
  const root = new THREE.Group();
  root.add(hero.holder);
  const mArmor = toon(P.armor),
    mDark = toon(P.dark),
    mMain = neon(P.main),
    mSub = neon(P.sub);
  const gear = [],
    glows = [],
    flames = [];
  const add = (bone, pos, rot, y, build, dir, up) => {
    const g = new THREE.Group();
    build(g);
    const w = attachToBone(hero, bone, g, { pos, rot, dir, up });
    gear.push({ g, y, w });
    return g;
  };
  // 쉬는 자세(A포즈)에서 아래팔 → 손 방향 = 총신 방향
  hero.holder.updateMatrixWorld(true);
  const restDir = side => {
    const a = hero.bones[side + 'ForeArm'].getWorldPosition(new THREE.Vector3()),
      b = hero.bones[side + 'Hand'].getWorldPosition(new THREE.Vector3());
    return b.sub(a).normalize().toArray();
  };

  // (예전 홀로 바이저는 화이트 테마에서 이마의 흰 띠처럼 보여서 뺌)
  // 등: 제트팩 + 빛의 날개
  const wingGroups = [];
  add('Spine02', [0, 0.08, -0.22], [0, 0, 0], 1.2, g => {
    for (const s of [-1, 1]) {
      const tg = grp(g, [s * 0.14, -0.2, -0.04], [0.25, 0, 0]);
      tg.scale.setScalar(0.0001);
      part(tg, GEO.cyl(0.06, 0.08, 0.16, 14), mArmor, { ol: 0.006 });
      const fl = new THREE.Mesh(GEO.cone(0.065, 0.55, 14), glowMat(P.flame, 0.8, { map: TEX.fadeUp }));
      fl.position.y = -0.35;
      fl.rotation.x = Math.PI;
      tg.add(fl);
      flames.push(fl);
      const w = grp(g, [s * 0.14, 0.1, -0.06]);
      wingGroups.push({ g: w, s });
      w.scale.setScalar(0.0001);
      for (let i = 0; i < 4; i++) {
        const fg = grp(w, [0, 0, 0], [-0.25, s * 0.5, s * -(0.55 + i * 0.33)]);
        const L = 1.55 - i * 0.22,
          col = i % 2 ? P.sub : P.main;
        part(fg, bladeGeo(0.3, L, 0.01, 0.45), glowMat(col, 0.38), { p: [0, 0.05, 0], ol: 0 });
        const e = part(fg, bladeGeo(0.05, L * 0.97, 0.03, 0.5), neon(col), { p: [s * -0.1, 0.06, 0], ol: 0 });
        glows.push(e);
        part(fg, GEO.oct(0.04), mSub, { p: [0, L + 0.08, 0], ol: 0 });
      }
      part(w, GEO.sph(0.07, 12, 10), mSub, { ol: 0 });
    }
  });
  // 허리 홀로그램 고리
  const hipRing = add('Hips', [0, -0.22, -0.02], [0, 0, 0], 0.8, g => {
    const r = part(g, GEO.tor(0.46, 0.012, 4, 64), mSub, { r: [Math.PI / 2, 0, 0], ol: 0 });
    glows.push(r);
    part(g, GEO.tor(0.46, 0.04, 6, 64), glowMat(P.sub, 0.14), { r: [Math.PI / 2, 0, 0], ol: 0 });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const b = part(g, GEO.box(0.06, 0.06, 0.06), mMain, { p: [Math.cos(a) * 0.46, 0, Math.sin(a) * 0.46], ol: 0 });
      glows.push(b);
    }
  });
  // 정강이 · 발 부스터
  for (const b of ['LeftFoot', 'RightFoot'])
    add(b, [0, -0.1, -0.02], [0, 0, 0], 0.1, g => {
      const d = part(g, GEO.cyl(0.09, 0.09, 0.02, 18), mSub, { ol: 0 });
      glows.push(d);
      const f = new THREE.Mesh(GEO.cone(0.09, 0.3, 14), glowMat(P.sub, 0.6, { map: TEX.fadeUp }));
      f.position.y = -0.16;
      f.rotation.x = Math.PI;
      g.add(f);
      flames.push(f);
    });

  // ---------- 무기 ----------
  const muzzles = [],
    W = { cores: [], coils: [] };
  let deploy = 0;
  if (duel) {
    // 쉬는 자세에서 권총이 가리키던 방향 (손뼈 → 총구) 그대로
    for (const [b, s] of [
      ['LeftHand', 1],
      ['RightHand', -1],
    ])
      add(
        b,
        [0, 0, 0],
        [0, 0, 0],
        0.75,
        g0 => {
          const g = grp(g0);
          g.scale.setScalar(0.5);
          part(g, GEO.rbox(0.11, 0.2, 0.14, 0.03), mDark, { p: [0, -0.06, 0.02], ol: 0.008 });
          part(g, GEO.rbox(0.15, 0.16, 0.46, 0.04), mArmor, { p: [0, 0.04, 0.2], ol: 0.008 });
          part(g, GEO.rbox(0.1, 0.07, 0.36, 0.02), mDark, { p: [0, 0.14, 0.18], ol: 0.006 });
          part(g, GEO.rbox(0.17, 0.05, 0.2, 0.02), mDark, { p: [0, -0.02, 0.32], ol: 0.006 });
          const ln = part(g, GEO.box(0.02, 0.02, 0.4), mMain, { p: [s * 0.08, 0.05, 0.2], ol: 0 });
          glows.push(ln);
          part(g, GEO.cyl(0.04, 0.04, 0.34, 12), mDark, { p: [0, 0.04, 0.52], r: [Math.PI / 2, 0, 0], ol: 0.006 });
          for (let i = 0; i < 3; i++) {
            const c = part(g, GEO.tor(0.058, 0.014, 6, 20), i % 2 ? mSub : mMain, {
              p: [0, 0.04, 0.42 + i * 0.09],
              ol: 0,
            });
            glows.push(c);
          }
          // 새 각성 몸은 권총을 손에 들고 있다 → 덧씌우던 큰 총 장비는 그리지 않고 총구 위치만 쓴다
          g.traverse(o => {
            if (o.isMesh) o.visible = false;
          });
          const m = grp(g, [0, 0.04, 0.72]);
          muzzles.push(m);
          part(m, GEO.plane(0.4, 0.4), glowMat(P.main, 0.7, { map: TEX.dot }), { ol: 0 });
        },
        restDir(b.replace('Hand', '')),
        [0, 0, 1],
      );
  } else {
    // 어깨 거치 레일캐논: 평소엔 등 뒤로 곧추 접혀 있다가 공격 때 어깨 위로 내려와 정면 조준
    add('Spine02', [-0.2, 0.3, -0.22], [0, 0, 0], 1.5, g => {
      // 제트팩에서 뻗은 관절 팔
      part(g, GEO.sph(0.09, 14, 10), mDark, { ol: 0.008 });
      const arm = grp(g, [0, 0, 0]);
      W.pivot = arm;
      part(arm, GEO.rbox(0.09, 0.09, 0.3, 0.03), mArmor, { p: [-0.08, 0.06, 0.02], r: [0, 0, 0.6], ol: 0.008 });
      const gun0 = grp(arm, [-0.24, 0.24, 0.05]);
      gun0.scale.setScalar(0.8);
      const gun = grp(gun0);
      W.gun = gun;
      // 뒤쪽 동력부
      part(gun, GEO.rbox(0.27, 0.3, 0.6, 0.06), mArmor, { p: [0, 0, -0.12], ol: 0.01 });
      part(gun, GEO.rbox(0.3, 0.16, 0.44, 0.04), mDark, { p: [0, -0.08, -0.1], ol: 0.008 });
      part(gun, GEO.rbox(0.2, 0.12, 0.2, 0.04), mDark, { p: [0, 0.02, -0.47], ol: 0.008 });
      for (const sx of [-1, 1]) {
        const win = part(gun, GEO.box(0.02, 0.1, 0.3), mMain, { p: [sx * 0.14, 0.04, -0.12], ol: 0 });
        glows.push(win);
        part(gun, GEO.box(0.012, 0.03, 0.5), mSub, { p: [sx * 0.14, -0.07, -0.1], ol: 0 });
        W.cores.push(
          part(gun, GEO.plane(0.5, 0.3), glowMat(P.main, 0.35, { map: TEX.dot }), {
            p: [sx * 0.16, 0.04, -0.12],
            r: [0, (sx * Math.PI) / 2, 0],
            ol: 0,
          }),
        );
      }
      for (let i = 0; i < 4; i++)
        part(gun, GEO.rbox(0.22, 0.1, 0.035, 0.01), mDark, { p: [0, 0.19, -0.32 + i * 0.08], ol: 0.006 });
      // 조준경
      part(gun, GEO.rbox(0.07, 0.07, 0.12, 0.02), mDark, { p: [0, 0.2, 0.06], ol: 0.006 });
      part(gun, GEO.cyl(0.045, 0.045, 0.36, 12), mArmor, { p: [0, 0.26, 0.12], r: [Math.PI / 2, 0, 0], ol: 0.006 });
      const lens = part(gun, GEO.cyl(0.04, 0.04, 0.01, 12), mSub, {
        p: [0, 0.26, 0.305],
        r: [Math.PI / 2, 0, 0],
        ol: 0,
      });
      glows.push(lens);
      // 손잡이 · 탄창 드럼
      part(gun, GEO.rbox(0.08, 0.2, 0.1, 0.02), mDark, { p: [0, -0.24, -0.02], r: [0.3, 0, 0], ol: 0.006 });
      part(gun, GEO.cyl(0.08, 0.08, 0.16, 12), mArmor, { p: [0, -0.2, 0.16], r: [0, 0, Math.PI / 2], ol: 0.006 });
      // 두 갈래 레일 (사이에 에너지)
      W.rails = [];
      for (const sx of [-1, 1]) {
        const rg = grp(gun, [sx * 0.085, 0, 0]);
        W.rails.push({ g: rg, sx });
        part(rg, GEO.rbox(0.065, 0.13, 1.45, 0.02), mArmor, { p: [0, 0, 0.88], ol: 0.008 });
        part(rg, GEO.box(0.02, 0.05, 1.4), mDark, { p: [sx * -0.035, 0, 0.88], ol: 0 });
        const st = part(rg, GEO.box(0.012, 0.012, 1.3), mMain, { p: [sx * 0.035, 0.04, 0.86], ol: 0 });
        glows.push(st);
        part(rg, bladeGeo(0.05, 0.26, 0.04, 0.6), mArmor, {
          p: [0, 0, 1.62],
          r: [Math.PI / 2, 0, sx * -0.2],
          ol: 0.006,
        });
        // 레일 겉 장갑 (뒤쪽 절반) + 측면 핀
        part(rg, GEO.rbox(0.1, 0.18, 0.62, 0.04), mArmor, { p: [sx * 0.02, 0, 0.45], ol: 0.008 });
        part(rg, GEO.box(0.012, 0.025, 0.5), mMain, { p: [sx * 0.075, 0.05, 0.45], ol: 0 });
        part(rg, bladeGeo(0.06, 0.3, 0.025, 0.6), mDark, {
          p: [sx * 0.08, -0.02, 0.62],
          r: [Math.PI / 2 + 0.25, 0, sx * -1.3],
          ol: 0.006,
        });
        for (let i = 0; i < 3; i++) {
          const n = part(rg, GEO.box(0.03, 0.03, 0.03), mSub, { p: [sx * 0.04, 0.075, 1.0 + i * 0.18], ol: 0 });
          glows.push(n);
        }
      }
      // 뒤쪽 배기구 · 배터리
      for (const sx of [-1, 1]) {
        part(gun, GEO.cyl(0.045, 0.06, 0.14, 10), mDark, {
          p: [sx * 0.09, 0.06, -0.5],
          r: [Math.PI / 2, 0, 0],
          ol: 0.006,
        });
        const v = part(gun, GEO.cyl(0.035, 0.035, 0.01, 10), mMain, {
          p: [sx * 0.09, 0.06, -0.575],
          r: [Math.PI / 2, 0, 0],
          ol: 0,
        });
        glows.push(v);
      }
      part(gun, GEO.rbox(0.34, 0.1, 0.26, 0.03), mArmor, { p: [0, 0.15, -0.2], ol: 0.008 });
      W.vents = [grp(gun, [-0.09, 0.06, -0.6]), grp(gun, [0.09, 0.06, -0.6])];
      const arc = part(gun, GEO.plane(0.06, 1.42), glowMat(P.main, 0.8, { map: TEX.beam }), {
        p: [0, 0, 0.88],
        r: [Math.PI / 2, 0, 0],
        ol: 0,
      });
      W.arc = arc;
      const arc2 = part(gun, GEO.plane(0.06, 1.42), glowMat(P.sub, 0.5, { map: TEX.beam }), {
        p: [0, 0, 0.88],
        r: [Math.PI / 2, Math.PI / 2, 0],
        ol: 0,
      });
      W.arc2 = arc2;
      // 가속 코일 (충전 때 회전)
      for (let i = 0; i < 4; i++) {
        const c = grp(gun, [0, 0, 0.32 + i * 0.3]);
        part(c, GEO.tor(0.17, 0.025, 6, 6), mArmor, { ol: 0.006 });
        const ln = part(c, GEO.tor(0.17, 0.012, 4, 24), i % 2 ? mSub : mMain, { ol: 0 });
        glows.push(ln);
        W.coils.push(c);
      }
      // 사신 수녀 각성(2026-12-18): 어깨 대포는 그리지 않고 같은 자리에 큰 낫을 단다.
      // 접히고 펴지는 움직임·총구 위치·반동 계산은 대포 것을 그대로 쓴다 (평소엔 등 뒤에 세워 메고, 공격 때 앞으로 내려와 휘두른다)
      g.traverse(o => {
        if (o.isMesh) o.scale.setScalar(0.0001);
      });
      const sc = grp(gun, [0, 0, 0]);
      W.scythe = sc;
      part(sc, GEO.cyl(0.035, 0.045, 3.1, 10), mDark, { p: [0, 0, 0.25], r: [Math.PI / 2, 0, 0], ol: 0.008 });
      part(sc, GEO.oct(0.09), mMain, { p: [0, 0, -1.34], ol: 0 });
      for (let i = 0; i < 3; i++) part(sc, GEO.tor(0.06, 0.016, 6, 16), mMain, { p: [0, 0, -0.6 + i * 0.9], ol: 0 });
      const bs = new THREE.Shape();
      bs.moveTo(0.14, 0.08);
      bs.quadraticCurveTo(0.3, -1.0, -0.7, -1.75);
      bs.quadraticCurveTo(-0.12, -0.9, -0.14, 0.02);
      bs.closePath();
      const bladeG = new THREE.ExtrudeGeometry(bs, {
        depth: 0.04,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.02,
        bevelSegments: 1,
      });
      bladeG.translate(0, 0, -0.02);
      const blade = part(sc, bladeG, mArmor, { p: [0, 0, 1.72], r: [0, -Math.PI / 2, 0], ol: 0.01 });
      const edge = part(sc, bladeG, glowMat(P.main, 0.45), { p: [0, -0.03, 1.74], r: [0, -Math.PI / 2, 0], ol: 0 });
      edge.scale.set(1.06, 1.04, 2.2);
      glows.push(edge);
      W.blade = blade;
      W.gripR = grp(sc, [0, 0, -0.85]); // 오른손이 잡는 자리 (평소엔 자루 아래쪽, 벨 때는 가운데로)
      W.gripL = grp(sc, [0, 0, 0.75]); // 벨 때 왼손이 받치는 자리
      part(sc, GEO.box(0.1, 0.42, 0.07), mMain, { p: [0, 0.02, 1.72], ol: 0 });
      part(sc, GEO.box(0.1, 0.1, 0.3), mMain, { p: [0, 0.08, 1.72], ol: 0 });
      const m = grp(gun, [0, 0, 1.72]);
      muzzles.push(m);
      part(m, GEO.plane(0.35, 0.35), glowMat(P.main, 0.5, { map: TEX.dot }), { ol: 0 });
      // 총구 섬광 (발사 순간 십자 빛)
      const fl = grp(m);
      W.flash = fl;
      fl.scale.setScalar(0.0001);
      part(fl, GEO.plane(1.6, 0.22), glowMat(0xffffff, 0.9, { map: TEX.dot }), { ol: 0 });
      part(fl, GEO.plane(0.22, 1.6), glowMat(0xffffff, 0.9, { map: TEX.dot }), { ol: 0 });
      part(fl, GEO.plane(1.4, 1.4), glowMat(P.main, 0.8, { map: TEX.dot }), { ol: 0 });
    });
  }
  // 드론
  const drones = [];
  for (let i = 0; i < 4; i++) {
    const d = new THREE.Group();
    root.add(d);
    d.scale.setScalar(0.6);
    part(d, GEO.box(0.11, 0.62, 0.07), mArmor, { ol: 0.01 });
    part(d, GEO.box(0.4, 0.11, 0.07), mArmor, { p: [0, 0.1, 0], ol: 0.01 });
    const r = part(d, GEO.tor(0.3, 0.012, 6, 32), mMain, { p: [0, 0.1, 0], ol: 0 });
    glows.push(r);
    const eye = part(d, GEO.sph(0.05, 10, 8), mMain, { p: [0, 0.1, 0.07], ol: 0 });
    glows.push(eye);
    part(d, GEO.plane(0.6, 0.6), glowMat(P.main, 0.35, { map: TEX.dot }), { ol: 0 });
    drones.push({ g: d, a: (i / 4) * Math.PI * 2, eye });
  }
  // 발밑 오라
  const aura = part(root, GEO.ring(1.05, 1.12, 96), glowMat(P.main, 0.7), {
    r: [-Math.PI / 2, 0, 0],
    p: [0, 0.03, 0],
    ol: 0,
  });
  const auraDisc = part(root, GEO.plane(3, 3), glowMat(P.main, 0.22, { map: TEX.dot }), {
    r: [-Math.PI / 2, 0, 0],
    p: [0, 0.02, 0],
    ol: 0,
  });

  // ---------- 애니메이션 ----------
  const { mixer, clips } = hero,
    A = {};
  const act = (c, loop = true) => {
    const a = mixer.clipAction(c);
    a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce);
    a.clampWhenFinished = !loop;
    return a;
  };
  A.idle = act(clips.Idle);
  A.shoot = act(clips.Shoot, false);
  A.charged = act(duel ? clips.SpinJump : clips.Charge, false);
  // 사신 수녀: 온몸으로 베는 동작(Meshy 99 Reaping Swing · 237 Charged Axe Chop)에서 내리치는 순간이 발사 시각(0.7초 · 1.75초)에 오도록 잘라 쓴다
  if (!duel && clips.Reap && clips.Chop) {
    A.reap = act(
      THREE.AnimationUtils.subclip(clips.Reap, 'ReapHit', Math.round(3.43 * 30), Math.round(4.95 * 30), 30),
      false,
    );
    A.charged = act(
      THREE.AnimationUtils.subclip(clips.Chop, 'ChopHit', Math.round(2.7 * 30), Math.round(6.3 * 30), 30),
      false,
    );
  }
  A.flourish = act(clips.Victory, false);
  A.walk = clips.Walk ? act(clips.Walk) : null;
  if (A.walk) A.walk.timeScale = 1.8; // 영웅 이동 속도에 맞춘 빠른 걸음
  let cur = A.idle;
  cur.play();
  const to = (a, f = 0.18) => {
    if (a === cur) {
      a.reset().play();
      return;
    }
    a.reset().play();
    cur.crossFadeTo(a, f, false);
    cur = a;
  };

  const wp = (o, v = new THREE.Vector3()) => o.getWorldPosition(v);
  const fwd = () => new THREE.Vector3(0, 0, 1).applyQuaternion(root.quaternion);
  const ahead = (d, y = 1.2) =>
    wp(root)
      .add(fwd().multiplyScalar(d))
      .setY(y + fx.y0);
  // 낫 참격: 초승달이 앞으로 차례로 뻗어 나간다 (len = 닿는 거리 · R = 초승달 크기 · n = 개수)
  const cutWave = (len, R, n) => {
    const o = wp(root),
      f = fwd();
    for (let i = 0; i < n; i++)
      wait(
        () =>
          fx.slash(o.clone().addScaledVector(f, 1 + (i * (len - R - 1)) / (n - 1)), 0, R, i % 2 ? P.sub : P.main, {
            arc: 1.9,
            dur: 0.22,
            y: 1.1,
            w: R * 0.28,
            tilt: i % 2 ? -0.3 : 0.3,
          }),
        i * 40,
      );
  };
  let state = null,
    time = 0,
    lit = 1,
    hover = 0,
    transform = null,
    moving = false;
  const canWalk = () => !!A.walk && moving;
  const base = () => (canWalk() ? A.walk : A.idle);
  function move(on) {
    moving = !!on;
    if (canWalk()) {
      if (cur !== A.walk) to(A.walk, 0.2);
    } else if (cur === A.walk) to(state?.name === 'special' ? A.charged : A.idle, 0.25);
  }
  const fireBolt = (from, to, col) =>
    fx.bolt(from, to, col, {
      onHit: p => {
        fx.sparks(p, col, { n: 10, speed: 4, up: 2, dur: 0.4, size: 0.15 });
        fx.disc(p.clone().setY(0), col, { r: 0.7, dur: 0.25 });
      },
    });

  const hooks = {}; // 게임 변신이 발사 소리를 붙임 (render/awaken-form.js)
  function play(name) {
    if (name === 'attack') {
      if (duel) state = { name, t: 0, dur: 1.4, next: 0, k: 0 };
      else {
        state = { name, t: 0, dur: 1.5, fired: false };
        if (A.reap && !moving) to(A.reap, 0.12);
      }
    } else if (name === 'special') {
      if (duel) {
        if (!moving) to(A.charged);
        state = { name, t: 0, dur: Math.min(3.2, clips.SpinJump.duration + 0.1), next: 0, k: 0 };
      } else {
        if (!moving) to(A.charged);
        state = { name, t: 0, dur: 3.6, fired: false };
      }
    }
    return state; // 게임 변신(render/awaken-form.js)이 시작 여부를 봄
  }
  function startTransform() {
    transform = { t: 0 };
    state = null;
    lit = 0;
    to(A.flourish);
    for (const g of gear) {
      g.g.scale.setScalar(0.0001);
      g.done = false;
    }
    for (const d of drones) d.g.visible = false;
    const ring = new THREE.Mesh(GEO.tor(0.85, 0.03, 6, 64), glowMat(P.sub, 0.9));
    ring.rotation.x = Math.PI / 2;
    ring.userData.keepGeo = true;
    const ring2 = new THREE.Mesh(GEO.ring(0.6, 0.95, 64), glowMat(P.main, 0.35));
    ring2.rotation.x = -Math.PI / 2;
    ring2.userData.keepGeo = true;
    const grpR = new THREE.Group();
    grpR.add(ring, ring2);
    fx.add(grpR, 1.5, k => {
      const y = 0.05 + easeOut(k) * 2.1;
      grpR.position.copy(wp(root)).setY(y + fx.y0);
      ring.material.opacity = 0.9 * (1 - k * k);
      ring2.material.opacity = 0.35 * (1 - k);
      transform.scanY = y;
    });
    fx.pillar(wp(root), P.main, { r: 0.9, h: 6, dur: 1.4, op: 0.45 });
  }

  // 팔을 목표 방향으로 쭉 뻗어 조준 (애니메이션 위에 덮어씀)
  const qa = new THREE.Quaternion(),
    qb = new THREE.Quaternion(),
    va = new THREE.Vector3(),
    vb = new THREE.Vector3();
  function aimArm(side, target, w) {
    if (w <= 0) return;
    const arm = hero.bones[side + 'Arm'],
      fore = hero.bones[side + 'ForeArm'],
      hand = hero.bones[side + 'Hand'];
    fore.quaternion.slerp(qa.identity(), w * 0.85);
    fore.updateMatrixWorld(true);
    arm.updateMatrixWorld(true);
    hand.updateMatrixWorld(true);
    const s0 = arm.getWorldPosition(va),
      cur = hand.getWorldPosition(vb).sub(s0).normalize(),
      want = target.clone().sub(s0).normalize();
    const turn = qa.setFromUnitVectors(cur, want);
    const armW = arm.getWorldQuaternion(qb),
      parW = arm.parent.getWorldQuaternion(new THREE.Quaternion());
    const goal = parW.invert().multiply(turn.multiply(armW));
    arm.quaternion.slerp(goal, w);
    arm.updateMatrixWorld(true);
  }
  // 뼈를 자식 뼈 방향이 목표를 향하게 돌림
  function pointBone(bone, child, target, w) {
    bone.updateMatrixWorld(true);
    const s0 = bone.getWorldPosition(va),
      cur = child.getWorldPosition(vb).sub(s0).normalize(),
      want = target.clone().sub(s0).normalize();
    const turn = qa.setFromUnitVectors(cur, want);
    const goal = bone.parent
      .getWorldQuaternion(new THREE.Quaternion())
      .invert()
      .multiply(turn.multiply(bone.getWorldQuaternion(qb)));
    bone.quaternion.slerp(goal, w);
    bone.updateMatrixWorld(true);
  }
  // 허리춤 사격: 위팔은 아래로 늘어뜨리고 팔꿈치를 굽혀 아래팔(=총)만 정면 수평으로
  function hipAim(side, w) {
    const arm = hero.bones[side + 'Arm'],
      fore = hero.bones[side + 'ForeArm'],
      hand = hero.bones[side + 'Hand'];
    hero.holder.updateMatrixWorld(true);
    const sh = arm.getWorldPosition(new THREE.Vector3()),
      up = fore.getWorldPosition(new THREE.Vector3()).distanceTo(sh);
    const f = fwd(),
      out = new THREE.Vector3(side === 'Left' ? 1 : -1, 0, 0).applyQuaternion(root.quaternion);
    const elbow = sh
      .clone()
      .add(
        new THREE.Vector3(0, -1, 0).addScaledVector(f, 0.3).addScaledVector(out, 0.3).normalize().multiplyScalar(up),
      );
    pointBone(arm, fore, elbow, w);
    const e = fore.getWorldPosition(new THREE.Vector3());
    pointBone(
      fore,
      hand,
      e
        .clone()
        .addScaledVector(f, 8)
        .addScaledVector(out, 0.4)
        .add(new THREE.Vector3(0, 0.1 + rk[side] * 2.6, 0)),
      w,
    );
  }
  let aimW = 0;
  const rk = { Left: 0, Right: 0 };
  function update(dt) {
    time += dt;
    mixer.update(dt);
    rk.Left *= Math.pow(0.0008, dt);
    rk.Right *= Math.pow(0.0008, dt);
    // 결투가: 허리춤 사격 · 저격수: 총이 어깨에 있으니 팔은 들지 않음
    const wantAim =
      duel &&
      state &&
      (state.name === 'attack' || (state.name === 'special' && state.t > 0.25 && state.t < state.dur - 0.5))
        ? 1
        : 0;
    aimW += (wantAim - aimW) * Math.min(1, dt * 12);
    if (aimW > 0.01) {
      hero.holder.updateMatrixWorld(true);
      const base = wp(root),
        f = fwd();
      if (duel && state?.name === 'special') {
        const a = time * 9;
        for (const [sd, o] of [
          ['Left', 0],
          ['Right', Math.PI],
        ])
          aimArm(sd, base.clone().add(new THREE.Vector3(Math.cos(a + o) * 5, 1.4, Math.sin(a + o) * 5)), aimW);
      } else {
        hipAim('Right', aimW);
        hipAim('Left', aimW);
      }
    }
    const p = wp(root);
    // 공중 부양 (필살기)
    const hv = state?.name === 'special' && !duel && !moving ? Math.sin(Math.PI * seg(state.t, 0, state.dur)) * 0.5 : 0;
    hover += (hv - hover) * Math.min(1, dt * 6);
    hero.holder.position.y = hover + Math.sin(time * 2) * 0.015;
    if (state) {
      state.t += dt;
      const t = state.t;
      if (state.name === 'attack' && duel) {
        state.next -= dt;
        if (state.next <= 0 && t < 1.25) {
          state.next = 0.1;
          if (state.k % 2 === 0) hooks.shot?.(false);
          rk[state.k % 2 ? 'Left' : 'Right'] = 1;
          const m = muzzles[state.k++ % 2];
          const from = wp(m);
          const tgt = ahead(9 + Math.random() * 3, 0.6 + Math.random() * 1.2);
          tgt.x += (Math.random() - 0.5) * 2.2;
          fireBolt(from, tgt, state.k % 2 ? P.main : P.sub);
        }
        if (Math.floor(t * 4) !== Math.floor((t - dt) * 4) && t < 1.2)
          for (const d of drones)
            fx.beam(wp(d.g), ahead(10, 0.5).add(new THREE.Vector3((Math.random() - 0.5) * 3, 0, 0)), P.sub, {
              w: 0.03,
              dur: 0.15,
            });
      } else if (state.name === 'special' && duel) {
        state.next -= dt;
        if (state.next <= 0 && t > 0.2 && t < state.dur - 0.4) {
          state.next = 0.045;
          const m = muzzles[state.k++ % 2],
            from = wp(m),
            a = Math.random() * Math.PI * 2,
            r = 6 + Math.random() * 5;
          fireBolt(
            from,
            p.clone().add(new THREE.Vector3(Math.cos(a) * r, 0.3 + Math.random(), Math.sin(a) * r)),
            state.k % 3 ? P.main : P.sub,
          );
        }
        if (t > state.dur - 0.45 && !state.burst) {
          state.burst = true;
          fx.ring(p, P.main, { r1: 9, dur: 0.7, w: 0.5 });
          fx.ring(p, P.sub, { r1: 6, dur: 0.55 });
          fx.flash('#ffd0ec', 0.45, 0.35);
          fx.shake(0.5);
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2;
            fx.beam(
              p.clone().setY(1.2),
              p.clone().add(new THREE.Vector3(Math.cos(a) * 12, 0.4, Math.sin(a) * 12)),
              i % 2 ? P.main : P.sub,
              { w: 0.12, dur: 0.35 },
            );
          }
        }
      } else if (state.name === 'attack') {
        // 사신 수녀: 힘을 모아 → 낫으로 벤다 (참격이 앞으로 뻗어 나감 · 총알·빛줄기 없음)
        const m = muzzles[0];
        if (t < 0.05 && !state.cv) {
          state.cv = true;
          fx.converge(() => wp(m), P.main, { n: 40, r: 1.6, dur: 0.7, size: 0.14 });
        }
        if (t >= 0.7 && !state.fired) {
          state.fired = true;
          hooks.shot?.(true);
          const a = wp(m),
            b = a
              .clone()
              .add(fwd().multiplyScalar(26))
              .setY(0.8 + fx.y0);
          fx.slash(p, 0, 3.4, P.main, { arc: 2.8, y: 1.3, w: 0.9, tilt: -0.4, dur: 0.3 });
          fx.slash(p, 0, 3.0, 0xffffff, { arc: 2.4, y: 1.3, w: 0.4, tilt: -0.4, dur: 0.24 });
          cutWave(26, 2.2, 6);
          fx.scar(p.clone().add(fwd().multiplyScalar(2)), b, P.main, { w: 0.35, dur: 0.7 });
          fx.sparks(b, P.main, { n: 40, speed: 7 });
          fx.ring(b, P.main, { r1: 3, dur: 0.5 });
          fx.shake(0.35);
          hero.holder.position.z = -0.18;
          W.kick = 1;
        }
      } else if (state.name === 'special') {
        // 사신 수녀 강한 공격: 오래 힘을 모아 크게 내려벤다
        const m = muzzles[0];
        if (!state.rings) {
          state.rings = [];
          fx.converge(() => wp(m), P.main, { n: 90, r: 3, dur: 1.6, size: 0.2 });
          for (let i = 0; i < 0; i++) {
            const r = new THREE.Mesh(GEO.tor(0.35 + i * 0.12, 0.025, 6, 48), glowMat(i % 2 ? P.sub : P.main, 0.9));
            r.userData.keepGeo = true;
            const i0 = i;
            fx.add(r, 2.0, k => {
              const a = wp(m),
                f = fwd();
              r.position.copy(a).addScaledVector(f, 0.5 + i0 * 0.55);
              r.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), f);
              r.rotateZ(time * (i0 % 2 ? -6 : 6));
              r.scale.setScalar(easeOut(clamp01(k * 3 - i0 * 0.3)) * (1 + 0.15 * Math.sin(time * 20)));
              r.material.opacity = k < 0.85 ? 0.9 : ((1 - k) / 0.15) * 0.9;
            });
            state.rings.push(r);
          }
        }
        if (t >= 1.75 && !state.fired) {
          state.fired = true;
          const a = wp(m),
            b = a
              .clone()
              .add(fwd().multiplyScalar(30))
              .setY(0.6 + fx.y0);
          fx.flash('#ffc0d0', 0.55, 0.45);
          fx.shake(1.0);
          W.kick = 1.6;
          fx.slash(p, 0, 5.2, P.main, { arc: 3, y: 1.5, w: 1.6, tilt: -0.5, dur: 0.42 });
          fx.slash(p, 0, 4.6, 0xffffff, { arc: 2.6, y: 1.5, w: 0.7, tilt: -0.5, dur: 0.34 });
          fx.slash(p, 0, 4.4, P.sub, { arc: 2.8, y: 1.1, w: 1.2, tilt: 0.45, dur: 0.5, dir: -1 });
          cutWave(30, 3.6, 8);
          for (let i = 0; i < 4; i++)
            wait(() => fx.ring(a.clone().lerp(b, 0.2 + i * 0.2), P.main, { r1: 2.5, dur: 0.5, y: 0.1 }), i * 70);
          fx.scar(p.clone().add(fwd().multiplyScalar(2)), p.clone().add(fwd().multiplyScalar(30)), P.main, {
            w: 1.2,
            dur: 2,
          });
          fx.sparks(b, P.main, { n: 120, speed: 12, up: 6, size: 0.3, dur: 1.4 });
          fx.ring(b, P.main, { r1: 7, dur: 0.8, w: 0.6 });
          fx.pillar(b, P.main, { r: 1.6, h: 10, dur: 0.9 });
        }
        if (state.fired && t < 2.8) hero.holder.position.z = -0.25 * (1 - seg(t, 1.75, 2.8));
      }
      if (t >= state.dur) {
        state = null;
        if (cur !== base()) to(base(), 0.3);
      }
    }
    hero.holder.position.z *= Math.pow(0.02, dt);
    if (!state && cur !== A.idle && cur !== A.walk && !transform && !cur.isRunning()) to(base(), 0.3);
    // 변신: 스캔 고리가 지나가는 높이부터 장비가 생김
    if (transform) {
      transform.t += dt;
      const tt = transform.t;
      for (const g of gear) {
        if (!g.done && (transform.scanY ?? 0) >= g.y * 0.95) {
          g.done = true;
          g.born = tt;
          const q = wp(g.g);
          fx.sparks(q, P.sub, { n: 8, speed: 2, up: 1, dur: 0.35, size: 0.1 });
        }
        if (g.done) g.g.scale.setScalar(Math.max(0.0001, backOut(seg(tt, g.born, g.born + 0.3))));
      }
      for (const d of drones) d.g.visible = tt > 1.6;
      lit = easeOut(seg(tt, 1.4, 2.1));
      if (tt > 2.1 && !transform.boom) {
        transform.boom = true;
        for (const g of gear) g.g.scale.setScalar(1);
        fx.flash('#ffe0f4', 0.55, 0.4);
        fx.ring(p, P.main, { r1: 5, dur: 0.6 });
        fx.pillar(p, P.main, { r: 1.2, h: 8, dur: 0.7, op: 0.6 });
        fx.shake(0.4);
      }
      if (tt > 2.6) {
        transform = null;
        if (cur !== base()) to(base(), 0.4);
      }
    }
    // 날개 · 드론 · 빛
    const spread = state?.name === 'special' ? 0.25 : 0.06 * Math.sin(time * 2.2);
    for (const w of wingGroups) {
      w.g.rotation.z = w.s * -spread;
      w.g.scale.setScalar(0.0001);
    }
    const R = duel ? 1.4 : 1.3;
    drones.forEach((d, i) => {
      const fast = state ? 2.6 : 0.9,
        a = d.a + time * fast,
        y = 2.45 + Math.sin(time * 2 + i) * 0.1 + hover;
      let pos = p.clone().add(new THREE.Vector3(Math.cos(a) * R, y, Math.sin(a) * R * 0.7 - 0.45));
      if (transform) {
        const k = easeOut(seg(transform.t, 1.6 + i * 0.12, 2.3 + i * 0.12));
        pos.lerp(p.clone().add(new THREE.Vector3(Math.cos(a) * 6, 4, Math.sin(a) * 6)), 1 - k);
      }
      d.g.position.copy(root.worldToLocal(pos));
      d.g.lookAt(
        p
          .clone()
          .add(fwd().multiplyScalar(8))
          .setY(0.8 + fx.y0),
      );
    });
    hipRing.rotation.y += dt * 1.5;
    if (W.pivot) {
      const want = state ? 1 : 0;
      deploy += (want - deploy) * Math.min(1, dt * (want ? 9 : 3));
      const k = easeOut(deploy);
      W.pivot.rotation.set(-1.45 * (1 - k), 0, 0.35 * (1 - k));
      const charging = state ? (state.name === 'special' ? clamp01(state.t / 1.75) : clamp01(state.t / 0.7)) : 0;
      if (W.scythe) {
        // 손에 쥔 큰 낫: 공격 때 가슴 높이로 내려 두 손으로 잡고, 힘을 모으는 동안 날을 뒤로 들어 올렸다가 내리친다
        W.pivot.rotation.x -= 0.55 * charging * k;
        W.pivot.position.set(0, -0.32 * k, 0.12 * k);
        W.gripR.position.z = -0.85 + 0.85 * k;
      }
      W.coils.forEach((c, i) => {
        c.rotation.z += dt * (1.5 + charging * 30) * (i % 2 ? -1 : 1);
        c.scale.setScalar(1 + charging * 0.15 * Math.sin(time * 30 + i));
      });
      const fl = 0.55 + 0.3 * Math.sin(time * 9) + charging * 0.6;
      W.arc.material.opacity = Math.min(1, fl) * lit;
      W.arc2.material.opacity = Math.min(1, fl * 0.6) * lit;
      W.arc.scale.x = 1 + charging * 2.5;
      W.arc2.scale.x = 1 + charging * 2;
      for (const c of W.cores) c.material.opacity = (0.25 + charging * 0.6 + 0.1 * Math.sin(time * 6)) * lit;
      // 필살기: 레일이 양옆으로 벌어짐
      const open = state?.name === 'special' ? easeOut(seg(state.t, 0.3, 1.0)) * (1 - seg(state.t, 2.6, 3.2)) : 0;
      for (const r of W.rails) r.g.position.x = r.sx * (0.085 + open * 0.09);
      W.arc.scale.x *= 1 + open * 2;
      W.arc2.scale.x *= 1 + open * 2;
      // 충전 중 레일 사이 전기 방전
      if (!W.scythe && charging > 0.1 && charging < 1 && Math.random() < 0.25 + open * 0.5) {
        const z = 0.3 + Math.random() * 1.3,
          a = W.rails[0].g.localToWorld(new THREE.Vector3(0, (Math.random() - 0.5) * 0.1, z)),
          b = W.rails[1].g.localToWorld(
            new THREE.Vector3(0, (Math.random() - 0.5) * 0.1, z + (Math.random() - 0.5) * 0.3),
          );
        fx.beam(a, b, Math.random() < 0.5 ? P.sub : 0xffffff, { w: 0.02 + open * 0.03, dur: 0.07 });
      }
      // 반동 · 섬광
      W.kick = (W.kick || 0) * Math.pow(0.004, dt);
      W.gun.position.z = -W.kick * 0.35;
      W.gun.rotation.x = -W.kick * 0.25;
      if (W.scythe) {
        W.gun.rotation.z = Math.min(1.6, W.kick) * 2.2; // 벨 때 낫이 자루를 축으로 크게 돈다
        hero.holder.updateMatrixWorld(true);
        aimArm('Right', wp(W.gripR), 1);
        aimArm('Left', wp(W.gripL), k);
      }
      W.flashK = (W.flashK || 0) * Math.pow(0.0005, dt);
      W.flash.scale.setScalar(W.scythe ? 0.0001 : Math.max(0.0001, W.flashK * (W.big ? 3 : 1.4)));
      W.flash.rotation.z += dt * 4;
    }
    for (const f of flames) f.scale.set(1, (0.7 + 0.3 * Math.random()) * (state ? 1.5 : 1) * lit, 1);
    for (const g of glows) g.visible = lit > 0.05;
    aura.rotation.z += dt * 0.6;
    aura.material.opacity = 0.7 * lit;
    auraDisc.material.opacity = (0.18 + 0.06 * Math.sin(time * 4)) * lit;
    for (const m of muzzles)
      m.children.forEach(c => {
        if (c.material) c.material.opacity = (state ? 0.9 : 0.45) * lit;
      });
  }
  return {
    root,
    update,
    play,
    hooks,
    dbg: {
      W,
      muzzles,
      hero,
      get clip() {
        return cur.getClip().name;
      },
    },
    move,
    assemble: startTransform,
    height: 2.4,
    center: 1.2,
    name: duel ? '성총 집행' : '사신의 대낫',
    color: P.main,
    busy: () => !!(state || transform),
  };
}
