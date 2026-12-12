// 각성 샘플 공용 도구: Meshy 리깅 모델 배우(동작 재생 · 타격 시점 자동 계산 · 팔 조준) · 동작 진행기 · 홀로그램 등장
import { THREE, loadHero, attachToBone, glowMat, GEO, TEX, easeOut, seg, clamp01 } from './common.js';

const V = () => new THREE.Vector3();

// Meshy 모델 하나를 배우로: 루트 모션 제거, 대기 첫 프레임 기준으로 장비 부착
const _db = new WeakMap();
// 볼터치 제거: 피부 기준색보다 붉은(채도 높은) 피부톤 픽셀을 기준 피부색 쪽으로 당김
export function deblush(tex) {
  if (_db.has(tex)) return _db.get(tex);
  const img = tex.image;
  if (!img || !img.width) return tex;
  const cv = document.createElement('canvas');
  cv.width = img.width;
  cv.height = img.height;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const id = g.getImageData(0, 0, cv.width, cv.height),
    d = id.data;
  let sRG = 0,
    sGB = 0,
    n = 0;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i],
      gg = d[i + 1],
      b = d[i + 2];
    if (r > 200 && gg > 175 && b > 150 && r - gg < 40 && r - gg > 4 && gg - b > -5 && gg - b < 40) {
      sRG += r - gg;
      sGB += gg - b;
      n++;
    }
  }
  if (n < 500) {
    _db.set(tex, tex);
    return tex;
  }
  const bRG = sRG / n,
    bGB = sGB / n;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i],
      gg = d[i + 1],
      b = d[i + 2];
    const rg = r - gg,
      gb = gg - b;
    if (r < 150 || gg < 90 || b < 80 || rg <= bRG + 4 || rg > 120 || gb < -25 || gb > 45) continue;
    const t = Math.min(1, (rg - bRG - 4) / 14) * Math.min(1, (120 - rg) / 25);
    const L = (r + gg + b) / 3,
      r2 = L + (2 * bRG + bGB) / 3,
      g2 = L + (bGB - bRG) / 3,
      b2 = L - (bRG + 2 * bGB) / 3;
    d[i] = r + (r2 - r) * t;
    d[i + 1] = gg + (g2 - gg) * t;
    d[i + 2] = b + (b2 - b) * t;
  }
  g.putImageData(id, 0, 0);
  const t2 = new THREE.CanvasTexture(cv);
  t2.flipY = tex.flipY;
  t2.colorSpace = tex.colorSpace;
  t2.wrapS = tex.wrapS;
  t2.wrapT = tex.wrapT;
  t2.channel = tex.channel;
  t2.anisotropy = 4;
  _db.set(tex, t2);
  return t2;
}

export function applyProp(hero, prop) {
  const doneArr = new Set();
  for (const [bn, k] of Object.entries(prop)) {
    const b = hero.bones[bn];
    if (!b) continue;
    b.scale.multiplyScalar(k);
    for (const c of Object.values(hero.clips))
      for (const tr of c.tracks)
        if (
          tr.name === bn + '.scale' ||
          tr.name.endsWith('.' + bn + '.scale') ||
          tr.name.endsWith('/' + bn + '.scale')
        ) {
          if (doneArr.has(tr.values)) continue;
          doneArr.add(tr.values);
          for (let i = 0; i < tr.values.length; i++) tr.values[i] *= k;
        }
  }
}

// 머리·목 꺾임 줄이기: 동작별 회전을 뼈의 기본(바인드) 자세 쪽으로 당김 (k = 동작을 남길 비율)
// 대기 첫 프레임이 이미 고개가 꺾인 모델이 있어서 기준은 반드시 바인드 자세로 잡음
export function calmBones(hero, calm) {
  const seen = new Set(),
    q = new THREE.Quaternion();
  for (const [bn, k] of Object.entries(calm)) {
    const b = hero.bones[bn];
    if (!b) continue;
    const r = b.quaternion.clone();
    for (const c of Object.values(hero.clips))
      for (const tr of c.tracks)
        if (tr.name === bn + '.quaternion') {
          if (seen.has(tr.values)) continue;
          seen.add(tr.values);
          for (let i = 0; i < tr.values.length; i += 4) {
            q.fromArray(tr.values, i);
            r.clone().slerp(q, k).toArray(tr.values, i);
          }
        }
  }
}

// 리깅이 틀어진 뼈 보정: 각 동작의 평균 회전을 바인드 자세로 옮김 (늘 꺾여 있는 상체·목을 바로 세우고 움직임은 유지)
export function rebaseBones(hero, names) {
  const seen = new Set(),
    q = new THREE.Quaternion();
  for (const bn of names) {
    const b = hero.bones[bn];
    if (!b) continue;
    const r = b.quaternion.clone();
    for (const c of Object.values(hero.clips))
      for (const tr of c.tracks)
        if (tr.name === bn + '.quaternion') {
          if (seen.has(tr.values)) continue;
          seen.add(tr.values);
          const v = tr.values,
            m = new THREE.Vector4(),
            f = new THREE.Quaternion().fromArray(v, 0);
          for (let i = 0; i < v.length; i += 4) {
            const sg = v[i] * f.x + v[i + 1] * f.y + v[i + 2] * f.z + v[i + 3] * f.w < 0 ? -1 : 1;
            m.x += v[i] * sg;
            m.y += v[i + 1] * sg;
            m.z += v[i + 2] * sg;
            m.w += v[i + 3] * sg;
          }
          const mean = new THREE.Quaternion(m.x, m.y, m.z, m.w).normalize(),
            fix = r.clone().multiply(mean.invert());
          for (let i = 0; i < v.length; i += 4) {
            q.fromArray(v, i);
            fix.clone().multiply(q).toArray(v, i);
          }
        }
  }
}

export async function makeActor(model, height, prop = null, opts = {}) {
  const hero = await loadHero(model, height);
  // 신체 비율 보정: prop = { Head: 1.4, ... } 뼈 크기 배율 (동작의 크기 트랙에도 곱함)
  if (prop) applyProp(hero, prop);
  if (opts.rebase) rebaseBones(hero, opts.rebase);
  if (opts.calm) calmBones(hero, opts.calm);
  const { mixer, clips, bones, holder } = hero;
  // 얼굴 굴곡에 생기는 얼룩 그림자를 줄이려고 텍스처를 조금 스스로 빛나게 (애니 느낌)
  if (opts.deblush)
    hero.root.traverse(m => {
      if (m.isMesh && m.material?.map && !m.userData.ol) m.material.map = deblush(m.material.map);
    });
  hero.root.traverse(m => {
    if (m.isMesh && m.material?.map && !m.userData.ol) {
      m.material.emissiveMap = m.material.map;
      m.material.emissive = new THREE.Color(0x5a5a5a);
      m.material.needsUpdate = true;
    }
  });
  const h0 = bones.Hips?.position.clone();
  if (h0)
    for (const c of Object.values(clips))
      for (const tr of c.tracks)
        if (/(^|\.)Hips\.position$/.test(tr.name))
          for (let i = 0; i < tr.values.length; i += 3) {
            tr.values[i] = h0.x;
            tr.values[i + 2] = h0.z;
          }
  // 골반이 옆·뒤로 도는 동작(대기 중 몸을 돌리는 등)은 Y축 회전만 대기 첫 자세로 고정 → 항상 앞을 봄
  {
    const twist = q => new THREE.Quaternion(0, q.y, 0, q.w).normalize();
    const it = Object.values(clips)
      .flatMap(c => c.tracks)
      .find(t => /(^|\.)Hips\.quaternion$/.test(t.name) && clips.Idle?.tracks.includes(t));
    if (it) {
      const t0 = twist(new THREE.Quaternion().fromArray(it.values, 0)),
        q = new THREE.Quaternion();
      for (const c of Object.values(clips))
        for (const tr of c.tracks)
          if (/(^|\.)Hips\.quaternion$/.test(tr.name))
            for (let i = 0; i < tr.values.length; i += 4) {
              q.fromArray(tr.values, i);
              const tw = twist(q).invert();
              q.premultiply(tw).premultiply(t0);
              q.toArray(tr.values, i);
            }
    }
  }
  // 동작별로 손 속도가 가장 빠른 순간 = 타격·발사 시점 (뼈 기준)
  const peaks = {};
  const sample = (name, bone, a = 0, b = 1) => {
    const c = clips[name];
    if (!c || !bones[bone]) return (c?.duration || 1) * 0.5;
    const key = name + bone + a + b;
    if (peaks[key] != null) return peaks[key];
    const m = new THREE.AnimationMixer(hero.root),
      act = m.clipAction(c);
    act.play();
    let best = 0,
      bt = c.duration * 0.5,
      prev = null;
    for (let t = c.duration * a; t <= c.duration * b; t += 1 / 30) {
      act.time = t;
      m.update(0);
      hero.root.updateMatrixWorld(true);
      const p = bones[bone].getWorldPosition(V());
      if (prev) {
        const s = p.distanceTo(prev);
        if (s > best) {
          best = s;
          bt = t;
        }
      }
      prev = p;
    }
    act.stop();
    m.uncacheRoot(hero.root);
    return (peaks[key] = bt);
  };
  const idleClip = clips.Idle || Object.values(clips)[0];
  // 걸으면서 공격: 동작을 '다리(골반 포함)'와 '상체'로 나눠, 이동 중 공격·필살은 상체만 재생하고 다리는 걷기를 계속함 (미끄러지듯 끌려가지 않게)
  const LEG = /^(Hips|(Left|Right)(UpLeg|Leg|Foot|Toe))/,
    boneOf = t => t.name.split('.').slice(-2)[0];
  // 골반 회전은 상체 쪽에 둠 (회전베기·내려찍기처럼 몸통을 돌리는 동작이 걷는 중에도 살아 있게) · 골반 높이(걸음 출렁임)는 다리 쪽
  const hipRot = t => /(^|\.)Hips\.quaternion$/.test(t.name),
    isLeg = t => LEG.test(boneOf(t)) && !hipRot(t);
  const legClip = clips.Walk
      ? new THREE.AnimationClip('Walk@legs', clips.Walk.duration, clips.Walk.tracks.filter(isLeg))
      : null,
    upClips = {};
  const clipOf = name =>
    name === 'Walk@legs'
      ? legClip
      : name.endsWith('@up')
        ? (upClips[name] ||= new THREE.AnimationClip(
            name,
            clips[name.slice(0, -3)].duration,
            clips[name.slice(0, -3)].tracks.filter(t => !isLeg(t)),
          ))
        : clips[name];
  const actions = new Map();
  let cur = null,
    curName = '',
    curOnce = false,
    curUp = false,
    legsOn = false,
    legW = 0,
    walkRate = 1;
  const action = name => {
    if (!actions.has(name)) actions.set(name, mixer.clipAction(clipOf(name)));
    return actions.get(name);
  };
  const legAct = legClip ? action('Walk@legs') : null;
  const play = (name, { loop = false, fade = 0.2, speed = 1 } = {}) => {
    if (!clips[name]) return null;
    const up = !loop && legsOn && !!legClip && name !== 'Walk',
      a = action(up ? name + '@up' : name);
    a.reset();
    a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce);
    a.clampWhenFinished = !loop;
    a.timeScale = name === 'Walk' ? walkRate : speed;
    a.play();
    if (name === 'Walk' && legAct && legW > 0.05) a.time = legAct.time % clips.Walk.duration; // 다리 걸음이 끊기지 않게 이어 받음
    if (cur && cur !== a) cur.crossFadeTo(a, fade, false);
    cur = a;
    curName = name;
    curOnce = !loop;
    curUp = up;
    return a;
  };
  // 이동 여부: 한 번짜리 동작(공격·필살) 도중에 바뀌면 같은 시점의 전신 ↔ 상체 판으로 갈아탐
  const setLegs = on => {
    on = !!on && !!legClip;
    if (on === legsOn) return;
    legsOn = on;
    if (!curOnce || !cur || curName === 'Walk' || curUp === on) return;
    const b = action(on ? curName + '@up' : curName),
      t = cur.time;
    b.reset();
    b.setLoop(THREE.LoopOnce);
    b.clampWhenFinished = true;
    b.timeScale = cur.timeScale;
    b.play();
    b.time = Math.min(t, b.getClip().duration - 1e-3);
    cur.crossFadeTo(b, 0.15, false);
    cur = b;
    curUp = on;
  };
  // 걷기 빠르기를 실제 이동 속도에 맞춤 (발이 바닥에서 미끄러지는 정도를 줄임)
  const setWalkRate = r => {
    walkRate = r;
    if (legAct) legAct.timeScale = r;
    if (curName === 'Walk' && cur) cur.timeScale = r;
  };
  const tickLegs = dt => {
    if (!legAct) return;
    const want = legsOn && curUp ? 1 : 0;
    legW += (want - legW) * Math.min(1, dt * 12);
    if (legW > 0.01) {
      if (!legAct.isRunning()) {
        legAct.reset();
        legAct.timeScale = walkRate;
        legAct.play();
      }
      legAct.setEffectiveWeight(legW);
    } else if (legAct.isRunning()) legAct.stop();
  };
  // 걷기 한 바퀴에 나아가는 거리 (모델 높이 단위 기준) — 발이 앞뒤로 움직이는 폭의 두 배
  let stride = 0;
  if (clips.Walk && (bones.LeftFoot || bones.RightFoot)) {
    const m = new THREE.AnimationMixer(hero.root),
      ac = m.clipAction(clips.Walk),
      ft = bones.LeftFoot || bones.RightFoot;
    ac.play();
    let lo = 1e9,
      hi = -1e9;
    for (let t = 0; t < clips.Walk.duration; t += 1 / 30) {
      ac.time = t;
      m.update(0);
      holder.updateMatrixWorld(true);
      const z = holder.worldToLocal(ft.getWorldPosition(V())).z;
      lo = Math.min(lo, z);
      hi = Math.max(hi, z);
    }
    ac.stop();
    m.uncacheRoot(hero.root);
    stride = Math.max(0, hi - lo) * 2;
  }
  const idle = (fade = 0.3) => {
    if (cur !== action(idleClip.name) || !cur.isRunning()) play(idleClip.name, { loop: true, fade });
  };
  action(idleClip.name).play();
  mixer.update(0);
  holder.updateMatrixWorld(true);
  cur = action(idleClip.name);
  // 장비: 위치는 모델 공간(앞 +Z, 높이 = 키 단위), dir = 장비 +Z 축, up = 장비 +Y 쪽
  const add = (bone, build, { pos = [0, 0, 0], rot = [0, 0, 0], dir = null, up = null } = {}) => {
    const g = new THREE.Group();
    build(g);
    attachToBone(hero, bone, g, { pos, rot, dir, up });
    return g;
  };
  const restDir = (from, to) =>
    bones[to].getWorldPosition(V()).sub(bones[from].getWorldPosition(V())).normalize().toArray();
  // 팔을 목표 지점으로 쭉 뻗기 (애니메이션 위에 덮어씀)
  const qa = new THREE.Quaternion(),
    qb = new THREE.Quaternion(),
    qc = new THREE.Quaternion();
  const aim = (side, target, w) => {
    if (w <= 0.01) return;
    const arm = bones[side + 'Arm'],
      fore = bones[side + 'ForeArm'],
      hand = bones[side + 'Hand'];
    fore.quaternion.slerp(qa.identity(), w * 0.85);
    arm.updateMatrixWorld(true);
    const s0 = arm.getWorldPosition(V()),
      curv = hand.getWorldPosition(V()).sub(s0).normalize(),
      want = target.clone().sub(s0).normalize();
    const turn = qa.setFromUnitVectors(curv, want),
      armW = arm.getWorldQuaternion(qb),
      parW = arm.parent.getWorldQuaternion(qc).invert();
    arm.quaternion.slerp(parW.multiply(turn.multiply(armW)), w);
    arm.updateMatrixWorld(true);
  };
  const wp = (o, v = V()) => o.getWorldPosition(v);
  return {
    hero,
    holder,
    mixer,
    clips,
    bones,
    play,
    idle,
    add,
    restDir,
    aim,
    peak: sample,
    wp,
    has: n => !!clips[n],
    dur: n => clips[n]?.duration || 1,
    update: dt => {
      tickLegs(dt);
      mixer.update(dt);
    },
    isPlaying: () => cur?.isRunning(),
    setLegs,
    setWalkRate,
    stride,
    walkDur: clips.Walk?.duration || 1,
    get clipName() {
      return curName + (curUp ? '@up' : '');
    },
    get legW() {
      return legW;
    },
  };
}

// 동작 진행기: { dur, ev: [[t, fn]], tick(t, dt) }
export function runner() {
  let st = null;
  return {
    start(a) {
      st = { ...a, t: 0, i: 0, ev: [...(a.ev || [])].sort((x, y) => x[0] - y[0]) };
    },
    update(dt) {
      if (!st) return;
      st.t += dt;
      while (st.i < st.ev.length && st.t >= st.ev[st.i][0]) st.ev[st.i++][1](st);
      st.tick?.(st.t, dt, st);
      if (st.t >= st.dur) {
        const d = st.done;
        st = null;
        d?.();
      }
    },
    get cur() {
      return st;
    },
    get busy() {
      return !!st;
    },
    stop() {
      st = null;
    },
  };
}

// 홀로그램 등장: 발끝부터 머리까지 잘린 면이 올라가며 모습이 나타남 (빛 고리 + 불꽃)
export function reveal(objs, fx, col, { h = 2, dur = 1.4, base = V(), onDone } = {}) {
  const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0),
    mats = new Set();
  for (const o of objs)
    o.traverse(m => {
      if (m.material) for (const x of [].concat(m.material)) mats.add(x);
    });
  for (const m of mats) {
    m.clippingPlanes = [plane];
    m.needsUpdate = true;
  }
  const ringG = new THREE.Group();
  const r1 = new THREE.Mesh(GEO.tor(1, 0.03, 6, 64), glowMat(col, 0.95));
  r1.rotation.x = Math.PI / 2;
  r1.userData.keepGeo = true;
  const r2 = new THREE.Mesh(GEO.ring(0.2, 1.15, 64), glowMat(col, 0.35, { map: TEX.ringSoft }));
  r2.rotation.x = -Math.PI / 2;
  r2.userData.keepGeo = true;
  ringG.add(r1, r2);
  const restore = () => {
    plane.constant = 1e4;
    for (const m of mats) {
      m.clippingPlanes = null;
      m.needsUpdate = true;
    }
  };
  ringG.userData.cleanup = restore;
  const R = Math.max(0.9, h * 0.38);
  fx.add(
    ringG,
    dur + 0.25,
    k => {
      const y = -0.05 + easeOut(seg(k * (dur + 0.25), 0, dur)) * (h + 0.1);
      plane.constant = y;
      ringG.position.set(base.x, base.y + y, base.z);
      ringG.scale.setScalar(R * (1 + 0.08 * Math.sin(k * 40)));
      r1.material.opacity = 0.95 * (1 - seg(k, 0.85, 1));
      r2.material.opacity = 0.35 * (1 - seg(k, 0.85, 1));
      if (Math.random() < 0.5)
        fx.sparks(
          new THREE.Vector3(
            base.x + (Math.random() - 0.5) * R * 1.6,
            base.y + y,
            base.z + (Math.random() - 0.5) * R * 1.6,
          ),
          col,
          { n: 3, speed: 1.5, up: 1.5, dur: 0.4, size: h * 0.03 + 0.06, grav: 2 },
        );
    },
    () => {
      restore();
      onDone?.();
    },
  );
  plane.constant = -0.05;
}

// 바닥 마법진 (고리 + 문양) — 소환 · 각성 연출용
export function magicCircle(fx, p, col, { r = 2, dur = 2, y = 0.06, spin = 1.2 } = {}) {
  const g = new THREE.Group();
  const mk = (geo, op, map) => {
    const m = new THREE.Mesh(geo, glowMat(col, op, map ? { map } : {}));
    m.rotation.x = -Math.PI / 2;
    m.userData.keepGeo = true;
    g.add(m);
    return m;
  };
  const a = mk(GEO.ring(0.93, 1, 96), 0.9),
    b = mk(GEO.ring(0.62, 0.66, 96), 0.8),
    c = mk(GEO.ring(0.3, 1.05, 6), 0.25),
    d = mk(GEO.plane(2.6, 2.6), 0.1, TEX.dot);
  const spokes = new THREE.Group();
  g.add(spokes);
  for (let i = 0; i < 12; i++) {
    const s = new THREE.Mesh(GEO.box(0.02, 0.002, 0.3), glowMat(col, 0.9));
    s.userData.keepGeo = true;
    const an = (i / 12) * Math.PI * 2;
    s.position.set(Math.cos(an) * 0.8, 0, Math.sin(an) * 0.8);
    s.rotation.y = -an;
    spokes.add(s);
  }
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Mesh(GEO.oct(0.05), glowMat(col, 1));
    s.userData.keepGeo = true;
    const an = (i / 6) * Math.PI * 2;
    s.position.set(Math.cos(an) * 0.64, 0.02, Math.sin(an) * 0.64);
    spokes.add(s);
  }
  fx.add(g, dur, k => {
    g.position.copy(p).setY(p.y + y);
    const s = r * easeOut(seg(k, 0, 0.15)) * (1 + 0.03 * Math.sin(k * 30));
    g.scale.setScalar(s);
    g.rotation.y += 0.016 * spin;
    c.rotation.z -= 0.03 * spin;
    const o = 1 - seg(k, 0.8, 1);
    a.material.opacity = 0.9 * o;
    b.material.opacity = 0.8 * o;
    c.material.opacity = 0.15 * o;
    d.material.opacity = 0.1 * o;
    spokes.children.forEach(m => (m.material.opacity = 0.9 * o));
  });
  return g;
}

// 하늘에서 떨어지는 혜성 · 운석 (꼬리 + 착탄 폭발)
export function comet(fx, from, to, col, { w = 0.35, speed = 28, onHit, core = 0xffffff } = {}) {
  const dir = to.clone().sub(from),
    len = dir.length();
  dir.normalize();
  const g = new THREE.Group();
  const head = new THREE.Mesh(GEO.sph(w * 0.7, 12, 10), glowMat(core, 1));
  head.userData.keepGeo = true;
  const halo = new THREE.Mesh(GEO.plane(w * 5, w * 5), glowMat(col, 0.8, { map: TEX.dot }));
  halo.userData.keepGeo = true;
  const tail = new THREE.Mesh(GEO.cone(w * 0.8, w * 14, 12, 1, true), glowMat(col, 0.7, { map: TEX.fadeUp }));
  tail.userData.keepGeo = true;
  tail.rotation.x = -Math.PI / 2;
  tail.position.z = -w * 7;
  const tg = new THREE.Group();
  tg.add(tail);
  g.add(head, halo, tg);
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
  const T = len / speed;
  fx.add(
    g,
    T,
    k => {
      g.position.copy(from).addScaledVector(dir, len * k);
      halo.quaternion.copy(g.quaternion).invert();
    },
    () => onHit?.(to.clone()),
  );
}
