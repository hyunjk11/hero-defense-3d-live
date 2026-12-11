// 로컬 QA 전용: 무기 꼭짓점이 몸 표면 안으로 파고드는지 측정 (스킨 메시는 뼈 가중치로 무기/몸을 나눔)
import * as THREE from 'three';

const v = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3();
// 스킨 메시 꼭짓점의 주 뼈 이름
function mainBone(mesh, i, wOut) {
  const si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight; let best = 0, bi = 0;
  for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > best) { best = w; bi = si.getComponent(i, k); } }
  if (wOut) wOut.w = best;
  return mesh.skeleton.bones[bi]?.name || '';
}
// 뼈 b 의 가중치
function boneW(mesh, i, name) { const si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight; let w = 0; for (let k = 0; k < 4; k++) if (mesh.skeleton.bones[si.getComponent(i, k)]?.name === name) w += sw.getComponent(i, k); return w; }
const skinned = (mesh, i, out) => { out.fromBufferAttribute(mesh.geometry.attributes.position, i); mesh.applyBoneTransform(i, out); return out.applyMatrix4(mesh.matrixWorld); };
// 준비: 무기 꼭짓점(손뼈에 붙었고 손에서 먼 것)과 몸 꼭짓점(무기 든 손·아래팔 제외) 목록
export function prepare(ch, { hands = ['RightHand', 'LeftHand'], far = .22, rigid = [], step = 3, minW = .9 } = {}) {
  const body = ch.meshes?.find(m => m.isSkinnedMesh) || (() => { let s = null; ch.root.traverse(o => { if (!s && o.isSkinnedMesh) s = o; }); return s; })();
  ch.root.updateMatrixWorld(true);
  const wpn = [], stray = [], bod = [], P = body.geometry.attributes.position, N = body.geometry.attributes.normal;
  const handPos = Object.fromEntries(hands.map(h => [h, body.skeleton.bones.find(b => b.name === h)?.getWorldPosition(new THREE.Vector3())]));
  const scale = body.getWorldScale(new THREE.Vector3()).x;
  const skip = new Set(hands.flatMap(h => [h, h.replace('Hand', 'ForeArm')]));
  for (let i = 0; i < P.count; i++) {
    const ww = {}, b = mainBone(body, i, ww);
    if (hands.includes(b) && handPos[b]) { skinned(body, i, v); if (v.distanceTo(handPos[b]) > far) { if (ww.w >= minW) { wpn.push(i); continue; } stray.push(i); } }
    if (!skip.has(b) && i % step === 0) bod.push(i);
  }
  return { body, wpn, stray, bod, rigid, hasN: !!N, scale, hands };
}
// 측정: 몸 안으로 들어간 무기 꼭짓점 수와 최대 깊이(월드 단위)
export function scan(S, { maxD = .35 } = {}) {
  const { body, wpn, bod, rigid } = S; body.parent.updateMatrixWorld(true); body.skeleton.update();
  const N = body.geometry.attributes.normal;
  const bp = new Float32Array(bod.length * 3), bn = new Float32Array(bod.length * 3);
  bod.forEach((i, k) => {
    skinned(body, i, v); bp.set([v.x, v.y, v.z], k * 3);
    // 법선: (위치 + 법선*ε) 변환 - 위치 변환
    t.fromBufferAttribute(body.geometry.attributes.position, i); n.fromBufferAttribute(N, i).multiplyScalar(.01).add(t); body.applyBoneTransform(i, n); n.applyMatrix4(body.matrixWorld).sub(v).normalize(); bn.set([n.x, n.y, n.z], k * 3);
  });
  const pts = [];
  for (const i of wpn) pts.push(skinned(body, i, new THREE.Vector3()));
  for (const m of rigid) { m.updateMatrixWorld(true); const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i += S.rstep || 2) pts.push(new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld)); }
  let cnt = 0, depth = 0, where = null; const bad = [];
  for (const p of pts) {
    let bd = 1e9, bk = -1;
    for (let k = 0; k < bod.length; k++) { const dx = p.x - bp[k * 3], dy = p.y - bp[k * 3 + 1], dz = p.z - bp[k * 3 + 2], d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; bk = k; } }
    if (bk < 0 || bd > maxD * maxD) continue;
    const dot = (p.x - bp[bk * 3]) * bn[bk * 3] + (p.y - bp[bk * 3 + 1]) * bn[bk * 3 + 1] + (p.z - bp[bk * 3 + 2]) * bn[bk * 3 + 2];
    if (dot < -.02) { cnt++; bad.push(p); if (-dot > depth) { depth = -dot; where = mainBone(body, bod[bk]); } }
  }
  S.bad = bad;
  return { n: cnt, of: pts.length, depth: +depth.toFixed(3), where };
}

// 걸린 지점을 빨간 점으로 표시 (scene 에 추가, 다시 부르면 교체)
let dots = null;
export function mark(S, scene) {
  if (dots) { dots.parent?.remove(dots); dots.geometry.dispose(); }
  const g = new THREE.BufferGeometry().setFromPoints(S.bad || []);
  dots = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xff0000, size: 6, sizeAttenuation: false, depthTest: false }));
  dots.renderOrder = 999; scene.add(dots); return dots;
}

// 클립 전체 훑기: 각 클립을 dt 간격으로 멈춰 측정 → 겹친 구간 목록
export function sweep(ch, S, { dt = .05, minN = 15, minD = .05, only } = {}) {
  const seen = new Set(), out = {};
  for (const [name, a] of Object.entries(ch.acts)) {
    const clip = a.getClip(); if (seen.has(clip) || (only && !only.includes(clip.name))) continue; seen.add(clip);
    ch.mixer.stopAllAction(); a.reset(); a.setEffectiveWeight(1); a.play(); a.paused = true;
    const bad = [];
    for (let t = 0; t <= clip.duration + 1e-6; t += dt) { a.time = t; ch.mixer.update(0); ch.root.updateMatrixWorld(true); const r = scan(S); if (r.n >= minN && r.depth >= minD) bad.push(`${t.toFixed(2)}:${r.n}/${r.depth}/${r.where}`); }
    a.paused = false; a.stop();
    out[clip.name] = { dur: +clip.duration.toFixed(2), bad };
  }
  ch.cur = null;
  return out;
}
// 특정 클립 시점으로 자세 고정 (사진용). 고정 해제는 release()
export function pose(ch, clipName, t) {
  const a = Object.values(ch.acts).find(x => x.getClip().name === clipName); ch.mixer.stopAllAction(); a.reset(); a.setEffectiveWeight(1); a.play(); a.time = t; a.paused = true; ch.mixer.update(0); ch.root.updateMatrixWorld(true); ch.cur = a; return a;
}
// 겹침 점수 = Σ(겹친 꼭짓점 수 × 깊이) (구간 t0~t1, dt 간격). 머리·목·몸통은 2배 가중
export function score(ch, S, clipName, { t0 = 0, t1 = null, dt = .05 } = {}) {
  const a = Object.values(ch.acts).find(x => x.getClip().name === clipName), clip = a.getClip(); let s = 0, worst = 0;
  ch.mixer.stopAllAction(); a.reset(); a.setEffectiveWeight(1); a.play(); a.paused = true;
  for (let t = t0; t <= (t1 ?? clip.duration) + 1e-6; t += dt) { a.time = t; ch.mixer.update(0); ch.root.updateMatrixWorld(true); const r = scan(S); const w = /Head|Neck|Spine/.test(r.where || '') ? 2 : 1; const v = r.n * r.depth * w; s += v; worst = Math.max(worst, v); }
  a.paused = false; a.stop(); ch.cur = null; return { s: +s.toFixed(1), worst: +worst.toFixed(1) };
}
// 클립의 뼈 회전에 국소 회전을 곱함 (w(t) 가중: 구간 [a,b] 에서 ramp 초 동안 서서히). 되돌리기 함수를 돌려줌
export function tilt(clip, bone, axis, deg, { a = -1, b = 1e9, ramp = .12 } = {}) {
  const tr = clip.tracks.find(t => t.name === bone + '.quaternion'); if (!tr) return () => {};
  const old = tr.values.slice(), q = new THREE.Quaternion(), d = new THREE.Quaternion(), ax = new THREE.Vector3(...axis).normalize();
  const w = t => t < a - ramp || t > b + ramp ? 0 : t < a ? (t - a + ramp) / ramp : t > b ? (b + ramp - t) / ramp : 1;
  for (let i = 0; i < tr.times.length; i++) { const k = w(tr.times[i]); if (!k) continue; d.setFromAxisAngle(ax, deg * Math.PI / 180 * k); q.fromArray(tr.values, i * 4).multiply(d); q.toArray(tr.values, i * 4); }
  return () => { tr.values.set(old); };
}
// 후보 탐색: 각 (뼈, 축, 각도) 조합의 점수 → 낮은 순
export function search(ch, S, clipName, { bones = ['RightArm', 'RightForeArm', 'RightHand'], degs = [-30, -20, -10, 10, 20, 30], win = {}, t0 = 0, t1 = null } = {}) {
  const clip = Object.values(ch.acts).find(x => x.getClip().name === clipName).getClip();
  const base = score(ch, S, clipName, { t0, t1 }), res = [];
  for (const bn of bones) for (const axis of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) for (const deg of degs) {
    const undo = tilt(clip, bn, axis, deg, win); const r = score(ch, S, clipName, { t0, t1 }); undo();
    res.push({ bn, axis: axis.join(''), deg, ...r });
  }
  res.sort((x, y) => x.s - y.s || Math.abs(x.deg) - Math.abs(y.deg));
  return { base, best: res.slice(0, 6) };
}

// 손뼈 영향을 일부 받는 몸 꼭짓점(머리카락·장식 등)이 손을 따라 얼마나 늘어나는지: 바인드 자세 대비 이웃 몸 꼭짓점과의 거리 변화 최대값
export function strayStretch(ch, S) {
  const { body, stray } = S; if (!stray.length) return { n: 0 };
  let worst = 0, hb = 0;
  const P = body.geometry.attributes.position, ref = new THREE.Vector3(), cur = new THREE.Vector3();
  for (const i of stray) {
    const w = S.hands.reduce((a, h) => a + boneW(body, i, h), 0);
    // 같은 꼭짓점의 '손 영향 없는' 위치와 비교하기는 어렵기 때문에 손 가중치 × 손 이동량으로 근사: 늘어남 = w * |손 위치 - 바인드 손 위치|
    hb = Math.max(hb, w);
  }
  return { n: stray.length, maxHandW: +hb.toFixed(2) };
}
// 팔 뼈에서 멀리 떨어진 꼭짓점(망토 깃·가슴·머리카락)이 팔을 따라 끌려가지 않게: 위팔·아래팔 가중치를 몸통/머리 뼈로 옮김
// k = 팔 축에서의 거리 한계(위팔 길이 배수). 템플릿 지오메트리를 직접 고침 → 되돌리기 함수 반환
export function detachArms(mesh, { k = .45, sides = ['Left', 'Right'], parts = ['Arm', 'ForeArm'], body = 'Spine02', head = 'Head', neck = 'neck' } = {}) {
  const sk = mesh.skeleton, names = sk.bones.map(b => b.name), idx = n => names.findIndex(x => x.toLowerCase() === n.toLowerCase());
  const bp = i => new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[i].clone().invert());
  const P = mesh.geometry.attributes.position, SI = mesh.geometry.attributes.skinIndex, SW = mesh.geometry.attributes.skinWeight;
  const oldI = SI.array.slice(), oldW = SW.array.slice();
  const iBody = idx(body), iHead = idx(head), yNeck = bp(idx(neck) >= 0 ? idx(neck) : iHead).y;
  const segD = (p, a, b) => { const ab = b.clone().sub(a), t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / ab.lengthSq())); return p.distanceTo(a.clone().addScaledVector(ab, t)); };
  const bindM = mesh.bindMatrix, v = new THREE.Vector3(); let moved = 0;
  for (const s of sides) {
    const A = bp(idx(s + 'Arm')), F = bp(idx(s + 'ForeArm')), H = bp(idx(s + 'Hand')), L = A.distanceTo(F), lim = k * L;
    const ids = parts.map(p => idx(s + p));
    for (let i = 0; i < P.count; i++) {
      let wa = 0; for (let c = 0; c < 4; c++) if (ids.includes(SI.getComponent(i, c))) wa += SW.getComponent(i, c);
      if (wa <= 0) continue;
      v.fromBufferAttribute(P, i).applyMatrix4(bindM);
      const d = Math.min(segD(v, A, F), segD(v, F, H));
      if (d <= lim) continue;
      const to = v.y > yNeck ? iHead : iBody;
      // 팔 가중치를 'to' 뼈로 합침 (같은 슬롯에 to 가 있으면 더하고 아니면 팔 슬롯을 to 로 바꿈)
      let slotTo = -1; for (let c = 0; c < 4; c++) if (SI.getComponent(i, c) === to && SW.getComponent(i, c) > 0) slotTo = c;
      for (let c = 0; c < 4; c++) { if (!ids.includes(SI.getComponent(i, c))) continue; const w = SW.getComponent(i, c); if (slotTo < 0) { SI.setComponent(i, c, to); slotTo = c; } else { SW.setComponent(i, slotTo, SW.getComponent(i, slotTo) + w); SW.setComponent(i, c, 0); } }
      moved++;
    }
  }
  SI.needsUpdate = SW.needsUpdate = true;
  return { moved, undo: () => { SI.array.set(oldI); SW.array.set(oldW); SI.needsUpdate = SW.needsUpdate = true; } };
}
