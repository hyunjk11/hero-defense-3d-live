import { makeReactiveEnemy } from './reactive-monsters.js';
import { makeVisitorEnemy } from './visitors3d.js';
import { gunPose } from './gunner-pose.js';
import { makeEndgameEnemy } from './endgame-monsters.js';
import { makeMachineEnemy } from './machine-monsters.js';
import { makeStormEnemy } from './storm-monsters.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadStartupModel } from './startup-model.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { $ } from '../core/util.js';
import { CLASSES, HERO_KEYS, HIDDEN_HEROES, isHidden } from '../data/heroes.js';
import { ETYPES } from '../data/monsters.js';
import { addOutline, disposeOwned, glow, grad, mk, shareGeo, toon } from './toon.js';
import { makeDesertEnemy } from './desert-monsters.js';
import { makeSwampEnemy } from './swamp-monsters.js';
import { makeDragon, makeWolf, makeSlime, makeWisp, extraProp } from './monsters3d.js';

// ================= 캐릭터 (KayKit glTF, 스켈레탈 애니메이션) =================
const GL = {}; const ALL_ASSETS = ['archer_meshy', 'mage_meshy', 'warrior_meshy', 'gunner_meshy', 'sk_minion', 'sk_warrior', 'sk_rogue', 'w_axe', 'w_blade', 'w_shield_large_a', 'sk_mage', 'w_shield_large_b', 'rose_rifle_meshy', 'rose_rifle_gun', 'seoyun_meshy'];
// 지연 로딩 (P-2): 모델은 키마다 한 번만 불러옴(LOADING 에 promise 캐시). 필요한 것만 먼저(loadAssets(keys)) → 나머지는 loadBackground 로 하나씩 (판 중 버벅임 방지)
// 몬스터: 모든 챕터가 같은 해골 모델 4개 + 무기 4개(약 1.9MB)를 공유 → '현재 챕터 몬스터' = MON_ASSETS 전체
const MON_ASSETS = [...new Set(Object.values(ETYPES).flatMap(E => [E.model, E.w, E.sh]).filter(k => k && ALL_ASSETS.includes(k)))];
const heroAssets = cls => CLASSES[cls]?.model ? [CLASSES[cls].model] : [];
// 숨긴 영웅(data/heroes.js hidden)의 모델은 불러오지 않음 — ASSETS = 실제로 불러올 수 있는 전체 목록
const HIDDEN_ASSETS = [...HIDDEN_HEROES].flatMap(c => heroAssets(c, true)).filter(k => !HERO_KEYS.some(h => !isHidden(h) && heroAssets(h, true).includes(k)));
const ASSETS = ALL_ASSETS.filter(k => !HIDDEN_ASSETS.includes(k));
const LOADING = {}, MODEL_ERRORS = {}; let loader = null;
function loadModel(k, startup = false) {
  if (LOADING[k]) return LOADING[k]; if (HIDDEN_ASSETS.includes(k)) return Promise.reject(new Error('숨긴 영웅 모델: ' + k)); if (!loader) { loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder); }
  delete MODEL_ERRORS[k];
  const path = `models/${k}.glb`;
  const model = startup ? loadStartupModel(loader, path) : loader.loadAsync(path);
  return (LOADING[k] = model.then(g => { prep(g); if (MESHY[k]) lockRoot(g.animations); if (MESHY[k]) extraClips(g.animations, MESHY[k]); GL[k] = g; notifyModels(k); return g; })
    .catch(e => { delete LOADING[k]; if (!FALLBACK[k]) { MODEL_ERRORS[k]=e;notifyModels(k,e);throw e; } // 대체 모델 (안정성 우선): 격투가 몸을 못 받으면 세라 몸 + 절차적 고양이 귀 후드·주황 색조 (makeHeroModel)
      console.warn('model fallback', k, '→', FALLBACK[k], e); return loadModel(FALLBACK[k], startup).then(g => { FB[k] = FALLBACK[k]; GL[k] = g; G_FB.push(k);notifyModels(k); return g; }).catch(error=>{MODEL_ERRORS[k]=error;notifyModels(k,error);throw error;}); }));
}
// 대체 모델 표 (지연 로딩 실패 시). FB[k] = 실제로 쓰인 대체 키, G_FB = 테스트용 목록
const FALLBACK = { seoyun_meshy: 'warrior_meshy' }, FB = {}, G_FB = (globalThis.__hd3dModelFallback = []);
const modelsReady = keys => keys.every(k => GL[k]);
// 불러오기를 새로 시작하지 않고, (백그라운드 등으로) 다 도착하면 resolve — 영웅 단상처럼 '있으면 보여 주기'용
const WAIT = new Set();
const abortWait = () => Object.assign(new Error('Model wait cancelled'),{name:'AbortError'});
function notifyModels(key,error) {
  for(const wait of [...WAIT]){if(error&&wait.keys.includes(key))wait.finish(error);else if(modelsReady(wait.keys))wait.finish();}
}
function whenModels(keys,{signal}={}) {
  if(signal?.aborted)return Promise.reject(abortWait());
  if(modelsReady(keys))return Promise.resolve();
  const failed=keys.find(k=>MODEL_ERRORS[k]);if(failed)return Promise.reject(MODEL_ERRORS[failed]);
  return new Promise((resolve,reject)=>{
    const cancel=()=>wait.finish(abortWait());
    const wait={keys:[...keys],finish(error){if(!WAIT.delete(wait))return;signal?.removeEventListener('abort',cancel);error?reject(error):resolve();}};
    WAIT.add(wait);signal?.addEventListener('abort',cancel,{once:true});
  });
}
const ensureModels = keys => Promise.all([...new Set(keys)].map(k => loadModel(k)));
async function loadAssets(keys = ASSETS, startup = false) {
  keys = [...new Set(keys)]; let n = 0, active = true; const tx = $('loadTxt');
  try {
    await Promise.all(keys.map(k => loadModel(k, startup).then(() => {
      if (tx && (!startup || active)) tx.textContent = `모델 불러오는 중… ${++n}/${keys.length}`;
    })));
  } finally { active = false; }
}
// 백그라운드: 순서대로 하나씩 (실패해도 계속, 필요할 때 ensureModels 가 다시 시도)
async function loadBackground(keys) { for (const k of keys) { if (GL[k]) continue; try { await loadModel(k); } catch (e) { console.warn('bg model', k, e); } } return true; }
function prep(g) {
  g.scene.traverse(o => { if (o.isMesh) { const om = o.material; o.material = new THREE.MeshToonMaterial({ color: om.color ? om.color.clone() : 0xffffff, map: om.map || null, gradientMap: grad }); o.castShadow = true; shareGeo(o.geometry); } });
  g.scene.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(g.scene); g.userData.h = box.max.y - box.min.y || 1;
}
// Meshy 마법사: 루트 모션 잠금 (Hips 위치 트랙의 X/Z를 첫 프레임 값으로 고정, Y는 유지 → 쓰러짐/피격이 제자리에서)
function lockRoot(clips) { for (const c of clips) for (const t of c.tracks) { if (!/Hips\.position$/.test(t.name)) continue; const v = t.values, x0 = v[0], z0 = v[2]; for (let i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 2] = z0; } } }
// 파생 클립: sub = [이름, 원본, 시작초, 끝초] 구간 잘라내기 · mix = [이름, 상체 원본, 하체 원본] (하체=Hips·다리 트랙을 하체 원본에서 가져와 상체 길이에 맞춰 늘림 → 제자리 사격)
const LEG_RE = /^(Hips|.*(UpLeg|Leg|Foot|Toe).*)$/;
function extraClips(list, M) {
  const by = n => list.find(x => x.name === n);
  // yaw: 몸 전체가 옆으로 서 있는 클립 → Hips 회전 키 전체에 Y축 회전(도)을 미리 곱해 정면으로 (루트를 돌리는 방식이 아니라 데이터 보정)
  for (const [n, deg] of Object.entries(M.yaw || {})) { const c = by(n); if (!c) continue; const qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), deg * Math.PI / 180), q = new THREE.Quaternion();
    for (const t of c.tracks) if (t.name === 'Hips.quaternion') { const v = t.values; for (let i = 0; i < v.length; i += 4) { q.fromArray(v, i).premultiply(qy); q.toArray(v, i); } } }
  // tilt = [클립, 뼈, 축[x,y,z], 각도(도), 시작초, 끝초, 램프초]: 그 뼈 회전에 국소 회전을 곱함 (무기가 몸·머리를 뚫는 구간 보정, 시작/끝 없으면 전체)
  for (const [n, bn, axis, deg, a = -1, b = 1e9, ramp = .12] of M.tilt || []) { const c = by(n), tr = c && c.tracks.find(t => t.name === bn + '.quaternion'); if (!tr) continue;
    const q = new THREE.Quaternion(), d = new THREE.Quaternion(), ax = new THREE.Vector3(...axis).normalize(), w = t => t < a - ramp || t > b + ramp ? 0 : t < a ? (t - a + ramp) / ramp : t > b ? (b + ramp - t) / ramp : 1;
    for (let i = 0; i < tr.times.length; i++) { const k = w(tr.times[i]); if (!k) continue; d.setFromAxisAngle(ax, deg * Math.PI / 180 * k); q.fromArray(tr.values, i * 4).multiply(d); q.toArray(tr.values, i * 4); } }
  for (const [n, src, a, b] of M.sub || []) { const c = by(src); if (c) list.push(THREE.AnimationUtils.subclip(c, n, Math.round(a * 30), Math.round(b * 30), 30)); }
  for (const [n, up, lo] of M.mix || []) { const u = by(up), l = by(lo); if (!u || !l) continue; const k = u.duration / l.duration, bone = t => t.name.split('.')[0];
    const tr = [...u.tracks.filter(t => !LEG_RE.test(bone(t))).map(t => t.clone()), ...l.tracks.filter(t => LEG_RE.test(bone(t))).map(t => { const c = t.clone(); c.times = c.times.map(x => x * k); return c; })];
    list.push(new THREE.AnimationClip(n, u.duration, tr)); }
  // graft = [이름, 바탕 클립, 자세 클립, 뼈 정규식]: 바탕 클립을 복제하고 정규식에 맞는 뼈의 회전을 자세 클립 첫 프레임 값으로 고정 (소총 로즈: 숨쉬는 대기/달리기 몸 + 소총 든 팔)
  for (const [n, base, src, re] of M.graft || []) { const b = by(base), sc = by(src); if (!b || !sc) continue; const R = new RegExp(re);
    list.push(new THREE.AnimationClip(n, b.duration, b.tracks.map(t => { const bn = t.name.split('.')[0]; if (!R.test(bn) || !/quaternion$/.test(t.name)) return t.clone(); const st = sc.tracks.find(x => x.name === t.name); if (!st) return t.clone();
      const v = st.values.slice(0, 4); return new THREE.QuaternionKeyframeTrack(t.name, [0, b.duration], [...v, ...v]); }))); }
  // calm: 지정 클립의 지정 뼈 회전을 기준 자세(ref 클립 첫 프레임, 없으면 자기 첫 프레임) 쪽으로 k만큼 당김
  for (const C of M.calm || []) { const q = new THREE.Quaternion(), q0 = new THREE.Quaternion(), K = C.k, R = C.ref && by(C.ref);
    for (const c of list) { if (!C.clips.includes(c.name)) continue; c.tracks = c.tracks.map(t => { const bn = t.name.split('.')[0]; if (!C.bones.includes(bn) || !/quaternion$/.test(t.name)) return t;
      const rt = R && R.tracks.find(x => x.name === t.name), v = t.values.slice(); q0.fromArray(rt ? rt.values : v, 0); for (let i = 0; i < v.length; i += 4) { q.fromArray(v, i).slerp(q0, K); q.toArray(v, i); } const nt = t.clone(); nt.values = v; return nt; }); } }
}
// 바인드 포즈에서 오른손 근처(수평 0.35 이내) 정점 중 가장 높은 곳 = 지팡이 끝 수정 → 조금 아래를 발사 지점으로
function staffTop(ch, hp) { let best = null; const v = new THREE.Vector3();
  ch.root.traverse(o => { if (!o.isSkinnedMesh || o.userData.ol) return; const n = o.geometry.attributes.position.count;
    for (let i = 0; i < n; i += 2) { o.getVertexPosition(i, v); o.localToWorld(v); if (Math.hypot(v.x - hp.x, v.z - hp.z) < .35 && v.y > hp.y && (!best || v.y > best.y)) best = v.clone(); } });
  return best ? best.add(new THREE.Vector3(0, -.12, 0)) : hp.clone().add(new THREE.Vector3(0, .9, 0)); }
// 바인드 포즈에서 왼손 주변(0.45 이내) 정점들의 중심 = 활 손잡이 근처 → 화살 발사 지점
function bowGrip(ch, hp) { const v = new THREE.Vector3(), c = new THREE.Vector3(); let n = 0;
  ch.root.traverse(o => { if (!o.isSkinnedMesh || o.userData.ol) return; const cnt = o.geometry.attributes.position.count;
    for (let i = 0; i < cnt; i += 2) { o.getVertexPosition(i, v); o.localToWorld(v); if (v.distanceTo(hp) < .45) { c.add(v); n++; } } });
  return n ? c.divideScalar(n) : hp.clone(); }
const MAGE_ALIAS = { Running_A: 'Run', Death_A: 'Death', Cheer: 'IdleLookAround', Spellcast_Shoot: 'Cast', Spellcast_Long: 'CastCharged' };
// Meshy 궁수/전사: 기존 KayKit 동작 이름 → 새 클립. hitAt = 클립 내 타격 시점(초, 오른손 속도 최대 = 칼 휘두름 정점)
const MESHY = {
  // 루나: 큰 모자와 긴 지팡이가 겹치는 구간 보정 (tests/clip-check.browser.mjs 로 지팡이 꼭짓점이 몸·모자 안으로 들어간 정도를 재서 고른 값)
  // 기본 공격 CastT = Cast 0–0.7초(지팡이를 앞으로 내지른 뒤 머리 위로 되돌리는 부분은 모자를 뚫어서 자름) · hitAt 0.6 = 지팡이를 내지르는 순간에 구슬 발사
  mage_meshy: { alias: { ...MAGE_ALIAS, Spellcast_Shoot: 'CastT' }, hitAt: .6, sub: [['CastT', 'Cast', 0, .7]], strike: { Spellcast_Long: .6 }, fidget: ['IdleLookAround', '@doze', 'Sway'], // fidget = 대기 중 가끔 하는 딴짓 · CastCharged 0.6초 = 지팡이로 땅을 내리찍는 순간
    tilt: [['Cast', 'RightArm', [0, 1, 0], -25, .5, .95, .15], ['Cast', 'RightForeArm', [0, 1, 0], -25, .5, .95, .15], ['Run', 'RightHand', [0, 1, 0], 20], ['Run', 'RightArm', [0, 0, 1], 15],
      ['CastCharged', 'RightForeArm', [1, 0, 0], 30, .1, .45, .1], ['CastCharged', 'RightHand', [1, 0, 0], 30, .6, 2.2, .15]] },
  archer_meshy: { alias: { Running_A: 'Run', Death_A: 'Death', Cheer: 'IdleLookAround', '2H_Ranged_Shoot': 'Shoot', Ranged_Skill: 'ShootQuick' },
    aim: { Shoot: -2.15, ShootQuick: -1.7, ShootCharged: -1.75 }, hitAt: .27, slowShot: ['2H_Ranged_Shoot', .9], strike: { '2H_Ranged_Shoot': .27 }, fidget: ['IdleLookAround', 'Sway'] }, // hitAt = 활을 끝까지 당겼다 놓는 순간(두 손 거리 최대 직후) // 사격 클립은 몸이 옆으로 서서 활이 왼쪽(+X)을 겨눔 → 활 방향이 정면(목표)이 되게 모델 회전
  // Meshy 총사 로즈: 쌍권총(왼손·오른손 뼈에 스킨). ShootLoop = Shoot 1.1–2.7초(뽑기 동작 제외) 반복, ShootCharged = 회전 사격(스킬), Flourish = 총 돌리기(선택 화면·승리)
  gunner_meshy: { alias: { Running_A: 'Run', Death_A: 'Death', Cheer: 'Flourish', Melee_Show: 'Flourish' }, sub: [['ShootLoop', 'Shoot', 1.1, 2.7]], mix: [['ShootStand', 'ShootWalk', 'Idle']], fidget: ['Flourish', 'Tuck', 'IdleLookAround'] }, // Tuck = 총 든 손을 모자챙 옆으로 척 (Meshy 동작 315) // 각 팔과 손이 같은 사격 방향을 겨누게 gunPose 에서 보정
  // 로즈 2차 전직 '장미 저격수' 전용 몸 (총 없는 로즈 + Meshy 소총 동작). 소총은 별도 강체 모델 rose_rifle_gun → 오른손 손잡이·왼손 받침을 각 팔 관절로 맞춤 (늘어남 없음)
  // Ready 팔 + 원래 대기/달리기 몸. AimR/AimRun 은 팔 IK로 조준하며 원본 Aim의 큰 상체 비틀림을 재사용하지 않음.
  rose_rifle_meshy: { fidget: ['Tuck', '@doze'], /* 대기 딴짓: 총을 한 손으로 내리고 왼손으로 모자챙 고쳐쓰기(Tuck = Meshy 동작 315, 왼팔을 챙까지 올림) · 서서 꾸벅 졸기 */ tilt: [['Tuck', 'LeftArm', [1, 0, 0], -110, 1.5, 3.1, .5]], alias: { Idle: 'IdleR', Running_A: 'Run', Death_A: 'Death', Cheer: 'Flourish', Melee_Show: 'Flourish', ShootStand: 'AimR', ShootWalk: 'AimRun', ShootLoop: 'AimR', ShootCharged: 'AimR', IdleLookAround: 'IdleR', Walk: 'Run' },
    graft: [['IdleR', 'IdleBase', 'Ready', '(Shoulder|Arm|ForeArm|Hand)$'], ['AimR', 'IdleBase', 'Ready', '(Shoulder|Arm|ForeArm|Hand)$'], ['AimRun', 'Run', 'Ready', '(Shoulder|Arm|ForeArm|Hand)$']],
    calm: [{ clips: ['Hit'], bones: ['LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand'], k: .85, ref: 'Ready' }],
    rifle: { s: .85, anchor: [-.24, 1.38, .12], grip: [.44, -.01, 0], fore: [-.10, .06, 0], muz: [-.95, .085, .008], aim: ['AimR', 'AimRun'], one: ['Death', 'Flourish', 'Tuck'], pitch: .05 } },
  // Meshy 격투가 진서윤 (고양이 귀 후드 = 몸 메시 일부, 무기·부착물 없음). 클립: /workspace/seoyun3d (merge.json · build.mjs), 타격 시점은 heroes/fighter.js HIT
  // JabLs/JabRs = 가드에서 왼/오른 잽 · SpinK = 회전 돌려차기 · ChargeIn/ChargeHold = 장풍 기 모으기(두 손 가슴 앞) · PalmS = 두 손 장풍 내지르기 · SlamS = 뛰어올라 내려찍기 · QuakeS = 제자리 땅 내려치기(백호진천권, 주먹을 머리 위로 → 1.15초에 땅)
  seoyun_meshy: { fidget: ['Sway', '@doze', 'ScratchS'], /* 대기 딴짓: 서서 꾸벅 졸기(@doze = 머리만 끄덕, hero.js) · 머리 긁적이기(Meshy 동작 36을 2026-12-11 재리깅 뼈대에서 옮겨 붙임 · 머리가 커서 손이 파묻히므로 아래팔을 35° 바깥으로) */ tilt: [['Scratch', 'RightForeArm', [1, 0, 0], -35, .5, 3.4, .3]], alias: { Running_A: 'Run', Death_A: 'Death', Cheer: 'CheerJ', Melee_Show: 'SpinK', IdleLookAround: 'Combat' },
    sub: [['JabLs', 'JabL', .25, .95], ['JabRs', 'JabR', .3, 1.0], ['SpinK', 'SpinKick', .55, 1.55], ['PalmS', 'Palm', 1.2, 2.3], ['ChargeIn', 'Charge', .27, .75], ['ChargeHold', 'Charge', .75, 1.45], ['SlamS', 'Slam', .25, 1.9], ['QuakeS', 'GroundSlam', .55, 2.45], ['CheerJ', 'Cheer', 0, 3.2], ['ScratchS', 'Scratch', .15, 3.4]], strike: { JabLs: .30, JabRs: .34, PalmS: .40 } },
  lich_meshy: {}, // 던전 5층 보스 '망령 여왕 모르비아' (몬스터, 지연 로딩 · 클립 이름은 makeLich 에서 해골 클립 이름으로도 연결)
  // SlashT = Slash 0–0.72초 (휘두른 뒤 칼을 얼굴 앞으로 세우는 마무리 동작은 칼날이 얼굴·머리를 뚫어서 잘라냄 → 마지막 자세를 잡은 채 대기로 넘어감)
  // tilt: 달리기 중 칼날이 오른쪽 허벅지를 뚫음 → 오른손목을 z축 20° 바깥으로
  warrior_meshy: { alias: { Running_A: 'Run', Death_A: 'Death', Cheer: 'IdleLookAround', '1H_Melee_Attack_Chop': 'SlashT', '1H_Melee_Attack_Slice_Horizontal': 'SlashT', '2H_Melee_Attack_Spinning': 'Spin', Melee_Show: 'SlashHeavy' }, hitAt: .53,
    sub: [['SlashT', 'Slash', 0, .72]], tilt: [['Run', 'RightHand', [0, 0, 1], 20]], strike: { '1H_Melee_Attack_Chop': .53, '1H_Melee_Attack_Slice_Horizontal': .53 }, fidget: ['IdleLookAround', '@doze', 'Sway'] }, // Sway = 몸을 좌우로 흔들흔들 (Meshy 동작 415)
};
const wsV = new THREE.Vector3();
// shared: 같은 종류 몬스터끼리 공유하는 몸 머티리얼 배열(메시 순서대로). 주면 복제하지 않고 그대로 씀 (피격 플래시는 flashCh 가 메시별로 플래시 머티리얼로 교체)
function makeChar(key, height, clips, olW = .03, shared = null) {
  const tpl = GL[key], root = SkeletonUtils.clone(tpl.scene), k = height / tpl.userData.h; root.scale.setScalar(k);
  const g = new THREE.Group(); g.add(root); const mats = [], meshes = [];
  root.traverse(o => { if (o.isMesh) { if (shared) o.material = shared[meshes.length]; else { o.material = o.material.clone(); o.material.userData.e = o.material.emissive.clone(); mats.push(o.material); } o.castShadow = true; o.frustumCulled = false; meshes.push(o); } });
  root.updateMatrixWorld(true); for (const m of meshes) addOutline(m, olW / m.getWorldScale(wsV).x);
  const mixer = new THREE.AnimationMixer(root), acts = {}; for (const c of clips) acts[c.name] = mixer.clipAction(c);
  return { g, root, mixer, acts, mats, meshes, cur: null, k };
}
function attach(ch, key, bone) {
  const b = ch.root.getObjectByName(bone); if (!b || !GL[key]) return null; const w = GL[key].scene.clone(true); b.add(w); ch.root.updateMatrixWorld(true);
  const ms = []; w.traverse(o => { if (o.isMesh) ms.push(o); }); for (const o of ms) { o.castShadow = true; addOutline(o, .03 / o.getWorldScale(wsV).x); } return w;
}
function play(ch, name, o = {}) {
  const a = ch.acts && ch.acts[name]; if (!a) return null; const { fade = .18, once = false, speed = 1, force = false } = o;
  if (ch.cur === a) { if (force) { a.reset(); a.timeScale = speed; a.play(); } else a.timeScale = speed; return a; }
  a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = once; a.timeScale = speed; a.setEffectiveWeight(1); a.fadeIn(fade).play();
  if (ch.cur) ch.cur.fadeOut(fade); ch.cur = a; if (ch.aim) ch.yawT = ch.aim[a.getClip().name] || 0; return a;
}
// strike = 클립별 '때리는 순간'(클립 초). strikeAt: 그 순간이 lead 초 뒤에 오도록 재생 (빠르면 중간부터, 느리면 속도를 낮춰 천천히 당김 — 스킬의 실제 타격 시점에 동작 정점을 맞춤)
function strikeAt(ch, name, lead, { speed = 1.3, min = .4 } = {}) {
  const rel = ch.strike && ch.strike[name]; if (!rel || !(lead > 0)) return play(ch, name, { once: true, force: true, speed });
  let spd = speed, t0 = rel - lead * spd; if (t0 < 0) { spd = Math.max(min, rel / lead); t0 = Math.max(0, rel - lead * spd); }
  const a = play(ch, name, { once: true, force: true, speed: spd }); if (a) a.time = t0; return a;
}
// 머리가 목표를 바라봄 (Meshy 영웅): ch.lookYaw = 바라볼 방향(월드 Y각, 라디안) · null 이면 동작 그대로.
// 동작이 끝난 뒤 Head 뼈만 월드 Y축으로 돌림. 가슴 기준 좌우 LOOK_MAX 까지만, 목표가 등 뒤(가슴 기준 125° 밖)면 풀고, 누웠거나 숙인 자세(머리 앞축이 위/아래)도 풀어 줌.
// 왜: 활쏘기(몸을 옆으로 세움)·지팡이 시전·왼손 잽은 원본 동작에서 얼굴이 표적의 45~90° 옆을 봄
const LOOK_MAX = 1.3, LOOK_AIM = 1.75, LOOK_OFF = /Death|Cheer|IdleLookAround|Flourish|Spin$/, _lq = new THREE.Quaternion(), _lp = new THREE.Quaternion(), _lf = new THREE.Vector3(), _ly = new THREE.Vector3(0, 1, 0), _lx = new THREE.Vector3(1, 0, 0), _la = new THREE.Vector3(), _lr = new THREE.Quaternion();
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
function headLook(ch) {
  const head = ch.root.getObjectByName('Head'), chest = ch.root.getObjectByName('Spine02') || ch.root.getObjectByName('Spine01'); if (!head || !chest || !head.parent) return;
  const yaw = b => { _lf.set(0, 0, 1).applyQuaternion(b.getWorldQuaternion(_lq)); return Math.hypot(_lf.x, _lf.z) > .6 ? Math.atan2(_lf.x, _lf.z) : null; };
  const up = ch.mixer.update.bind(ch.mixer); let a = 0, nod = 0, pit = 0; ch.g.updateWorldMatrix(true, true); const pit0 = Math.asin(Math.max(-1, Math.min(1, _lf.set(0, 0, 1).applyQuaternion(head.getWorldQuaternion(_lq)).y))); ch.lookYaw = null; ch.nod = 0; // nod = 고개 숙임(라디안, 꾸벅 졸기)
  ch.mixer.update = dt => { const r = up(dt); let need = 0;
    if (ch.lookYaw != null || Math.abs(a) > .01) { ch.g.updateWorldMatrix(true, true); // 뼈 월드 행렬 (영웅 한두 명뿐이라 비용 작음)
      const nm = ch.cur ? ch.cur.getClip().name : '', hy = yaw(head), cy = yaw(chest);
      if (ch.lookYaw != null && hy != null && cy != null && !LOOK_OFF.test(nm) && Math.abs(wrapA(ch.lookYaw - cy)) < 2.2) { const lm = ch.aim && /^Shoot/.test(nm) ? LOOK_AIM : LOOK_MAX, rel = Math.max(-lm, Math.min(lm, wrapA(ch.lookYaw - cy))); need = wrapA(cy + rel - hy); }
      a += (need - a) * Math.min(1, dt * 12); if (Math.abs(a) < .002) a = 0;
      if (a) { head.getWorldQuaternion(_lq); head.parent.getWorldQuaternion(_lp).invert(); head.quaternion.copy(_lp).multiply(_lr.setFromAxisAngle(_ly, a)).multiply(_lq); head.updateWorldMatrix(false, true); } }
    /* 궁수 사격: 원본 동작은 겨누는 내내 고개를 숙여 땅을 봄 → 목표를 보는 동안 머리의 위아래 기울기를 지워 정면(목표)을 똑바로 보게 함 (연출만) */
    let pn = 0, shooting = false; if (ch.aim && ch.lookYaw != null && /^Shoot/.test(ch.cur ? ch.cur.getClip().name : '')) { _lf.set(0, 0, 1).applyQuaternion(head.getWorldQuaternion(_lq)); pn = Math.asin(Math.max(-1, Math.min(1, _lf.y))) - pit0; shooting = true; }
    pit = shooting ? pn : pit + (pn - pit) * Math.min(1, dt * 14);
    if (Math.abs(pit) > .003) { _lf.set(0, 0, 1).applyQuaternion(head.getWorldQuaternion(_lq)); _la.set(_lf.z, 0, -_lf.x); if (_la.lengthSq() > .04) { head.parent.getWorldQuaternion(_lp).invert(); head.quaternion.copy(_lp).multiply(_lr.setFromAxisAngle(_la.normalize(), pit)).multiply(_lq); head.updateWorldMatrix(false, true); } }
    const nt = ch.nod || 0; if (nt || Math.abs(nod) > .003) { nod += (nt - nod) * Math.min(1, dt * 16); head.quaternion.multiply(_lr.setFromAxisAngle(_lx, nod)); chest.quaternion.multiply(_lr.setFromAxisAngle(_lx, nod * .25)); }
    return r; };
}
function flashMats(mats, on, col = 0xffffff) { for (const m of mats) { if (!m.emissive) continue; if (on) m.emissive.setHex(col); else if (m.userData.e) m.emissive.copy(m.userData.e); else m.emissive.setHex(0); } }
// 몬스터 피격 플래시: 개체별 머티리얼(ch.mats)은 emissive 변경, 종류별 공유 몸 머티리얼(ch.shMeshes)은 (공유 머티리얼, 색)별 플래시 복제본으로 메시의 material 을 잠시 교체
const FLASH_V = new WeakMap();
function flashVar(base, col) { let t = FLASH_V.get(base); if (!t) FLASH_V.set(base, t = {}); if (!t[col]) { const m = base.clone(); m.emissive.setHex(col); t[col] = m; } return t[col]; }
function flashCh(ch, on, col = 0xffffff) {
  if (ch.mats) flashMats(ch.mats, on, col);
  // Preserve the procedural creatures' silhouettes under rapid fire and overlapping slows.
  if ((ch.proc === 'swamp' || ch.proc === 'desert' || ch.proc === 'storm' || ch.proc === 'machine' || ch.proc === 'react' || ch.proc === 'visitor') && on) for (const m of ch.mats) if (m.emissive) m.emissive.multiplyScalar(col === 0xffffff ? .22 : .5);
  const M = ch.shMeshes; if (!M) return;
  const k = on ? col : -1; if (ch.flK === k) return; ch.flK = k;
  for (let i = 0; i < M.length; i++) M[i].material = on ? flashVar(ch.shBase[i], col) : ch.shBase[i];
}
const heroClips = () => GL.warrior_meshy.animations, skClips = () => GL.sk_minion.animations;
// alt = 전직 전용 몸 모델 (로즈 장미 저격수 소총 몸). 모델이 아직 없거나 소품이 없으면 기본 모델 (안정성 우선)
const altOk = alt => !!(alt && GL[alt] && MESHY[alt] && (!MESHY[alt].rifle || GL.rose_rifle_gun));
function makeHeroModel(cls, key0, alt) {
  const want = key0 || (altOk(alt) ? alt : CLASSES[cls].model), key = FB[want] || want, M = MESHY[key], ch = makeChar(key, M ? M.h || 2.8 : 2.5, M ? GL[key].animations : heroClips(), .032);
  if (M) { for (const [a, b] of Object.entries(M.alias)) if (ch.acts[b]) ch.acts[a] = ch.acts[b]; // 기존 동작 이름 → 새 클립
    ch.hitAt = M.hitAt || 0; ch.shotAt = M.slowShot ? M.slowShot[1] : 0; ch.shotDur = (M.slowShot && ch.acts[M.slowShot[0]] && ch.acts[M.slowShot[0]].getClip().duration) || 0; ch.strike = M.strike || null; ch.fidget = M.fidget === false ? null : (M.fidget || []).filter(n => n[0] === '@' || ch.acts[n]); ch.strikeAt = (n, lead, o) => strikeAt(ch, n, lead, o); ch.root.updateMatrixWorld(true);
    if (M.aim) { ch.aim = M.aim; ch.yawT = 0; const up = ch.mixer.update.bind(ch.mixer); ch.mixer.update = dt => { ch.root.rotation.y += (ch.yawT - ch.root.rotation.y) * Math.min(1, dt * 16); return up(dt); }; }
    if (key === 'mage_meshy') { const hand = ch.root.getObjectByName('RightHand'), st = ch.root.getObjectByName('StaffTip'); if (st) ch.tip = st; /* 새 루나(2026-12-09): 손에 붙인 지팡이 모델의 수정 위치 */ else if (hand) { const hp = hand.getWorldPosition(new THREE.Vector3()), tip = new THREE.Object3D();
      tip.position.copy(hand.worldToLocal(staffTop(ch, hp))); hand.add(tip); ch.tip = tip; } } // 지팡이 수정 위치
    else if (key === 'gunner_meshy') { gunMuzzles(ch); gunPose(ch); }
    else if (M.rifle) rifleRig(ch, M.rifle);
    else if (key === 'archer_meshy') { const hand = ch.root.getObjectByName('LeftHand'); if (hand) { const tip = new THREE.Object3D(); tip.position.copy(hand.worldToLocal(bowGrip(ch, hand.getWorldPosition(new THREE.Vector3())))); hand.add(tip); ch.tip = tip; } } } // 활 손잡이(왼손에 스킨된 활) = 화살 발사 지점
  if (FB[want]) fallbackLook(ch, cls); // 대체 모델: 색조 + 고양이 귀 후드 (절차적)
  ch.key = key; if (key0) return ch; // 변신 로봇: 링/색은 본체 것을 사용
  if (M) headLook(ch);
  const ring = new THREE.Mesh(new THREE.RingGeometry(.75, .95, 32), new THREE.MeshBasicMaterial({ color: CLASSES[cls].color, transparent: true, opacity: .7, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = .06; ch.g.add(ring); ch.ring = ring;
  return ch;
}
// Hero materials and skeletons belong to the instance; template geometry and textures remain shared.
function disposeHeroModel(ch) {
  if (!ch) return;
  ch.g.removeFromParent();
  ch.mixer.stopAllAction();
  ch.mixer.uncacheRoot(ch.root);
  disposeOwned(ch.g);
}
// 대체 모델 꾸미기 (격투가 몸을 못 받았을 때 세라 몸 위에): 주황 색조 + 머리에 고양이 귀 2개 (원뿔, 안쪽 분홍)
function fallbackLook(ch, cls) { const col = new THREE.Color(CLASSES[cls].color); ch.mats.forEach(m => m.color.lerp(col, .45)); ch.fallback = true;
  const head = ch.root.getObjectByName('Head') || ch.root.getObjectByName('head'); if (!head) return; const g = new THREE.Group(), out = toon(CLASSES[cls].color), inn = toon(0xffb0c0);
  for (const s of [-1, 1]) { const e = mk(new THREE.ConeGeometry(.16, .34, 4), out, s * .2, .42, 0, g, .02); e.rotation.z = -s * .35; const i = mk(new THREE.ConeGeometry(.09, .2, 4), inn, s * .19, .4, .05, g, 0); i.rotation.z = -s * .35; }
  attachProp(ch, head.name, g, [0, .05, 0]); }
// 총구: 각 손 뼈 로컬 (0, 26, -3) (뼈 월드 스케일 0.01, 총열 = 로컬 +Y) + 총구 섬광(가산 별 모양, 평소엔 숨김)
let flashTex = null;
function starTex() { if (flashTex) return flashTex; const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d'), c = 64;
  const gr = x.createRadialGradient(c, c, 0, c, c, c); gr.addColorStop(0, '#fff'); gr.addColorStop(.18, 'rgba(255,240,190,.95)'); gr.addColorStop(.45, 'rgba(255,150,80,.35)'); gr.addColorStop(1, 'rgba(255,90,60,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  x.globalCompositeOperation = 'lighter'; x.fillStyle = 'rgba(255,230,160,.9)'; for (let k = 0; k < 6; k++) { x.save(); x.translate(c, c); x.rotate(k / 6 * Math.PI * 2); x.beginPath(); x.moveTo(-5, 0); x.lineTo(0, -62); x.lineTo(5, 0); x.fill(); x.restore(); }
  return (flashTex = new THREE.CanvasTexture(cv)); }
function gunMuzzles(ch) {
  ch.muz = []; ch.flashes = [];
  for (const bn of ['LeftHand', 'RightHand']) { const hand = ch.root.getObjectByName(bn); if (!hand) continue; const m = new THREE.Object3D(); m.position.set(0, 26, -3); hand.add(m); ch.muz.push(m);
    const ws = hand.getWorldScale(wsV).x || .01, f = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ map: starTex(), color: 0xffd8a0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    for (const r of [0, Math.PI / 2]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(.55, .55), mat); p.rotation.y = r; p.position.y = .12; f.add(p); }
    const disk = new THREE.Mesh(new THREE.PlaneGeometry(.42, .42), mat); disk.rotation.x = Math.PI / 2; f.add(disk); f.scale.setScalar(1 / ws); f.visible = false; m.add(f); ch.flashes.push({ g: f, t: 0, s: 1 / ws, mat }); }
}
// ---- 소총 (장미 저격수): 강체 무기의 손잡이와 전방 받침에 두 손을 맞춤.
// 사격 중에는 상체 회전 피드백 대신 각 팔 관절을 보정하며, 사망/환호 때는 오른손을 따라감.
function rifleRig(ch, R) {
  const src = GL.rose_rifle_gun && GL.rose_rifle_gun.scene; if (!src) return; const gun = new THREE.Group(), body = src.clone(true); body.scale.setScalar(R.s); gun.add(body); ch.g.add(gun);
  const mats = []; body.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.userData.e = o.material.emissive.clone(); mats.push(o.material); ch.mats.push(o.material); o.castShadow = true; o.frustumCulled = false; } });
  ch.g.updateMatrixWorld(true); body.traverse(o => { if (o.isMesh && !o.userData.ol) addOutline(o, .028 / o.getWorldScale(wsV).x); });
  // 총구 + 섬광 (총열 = 소총 로컬 -X → 섬광 그룹 +Y 를 -X 로)
  const m = new THREE.Object3D(); m.position.fromArray(R.muz).multiplyScalar(R.s); gun.add(m);
  const mat = new THREE.MeshBasicMaterial({ map: starTex(), color: 0xffd8a0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }), f = new THREE.Group();
  for (const r of [0, Math.PI / 2]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(.7, .9), mat); p.rotation.y = r; p.position.y = .2; f.add(p); }
  const disk = new THREE.Mesh(new THREE.PlaneGeometry(.55, .55), mat); disk.rotation.x = Math.PI / 2; f.add(disk); f.visible = false; const fo = new THREE.Group(); fo.rotation.z = Math.PI / 2; fo.add(f); m.add(fo); // flash() 는 f.rotation.y(총열 축)만 돌림
  ch.muz = [m, m]; const fl = { g: f, t: 0, s: 1, mat }; ch.flashes = [fl, fl];
  const st = { gun, R, dir: new THREE.Vector3(0,0,1) }; ch.rifle=st;ch.recoil=0;
  const up=ch.mixer.update.bind(ch.mixer);ch.mixer.update=dt=>{ch.recoil=Math.max(0,ch.recoil-dt*5);return up(dt);};
  gunPose(ch,st);

}
// 귀여운 유령 박쥐 (절차적 모델)
function makeBat() {
  const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner); inner.position.y = 3; const mats = [];
  const tm = c => { const m = toon(c); m.userData.e = new THREE.Color(0); mats.push(m); return m; };
  const bodyM = tm(0x8a5ad8), bellyM = tm(0xe0c4ff), dark = tm(0x5a3a9a);
  mk(new THREE.SphereGeometry(.6, 24, 16), bodyM, 0, 0, 0, inner, .045).scale.set(1, .95, .95);
  mk(new THREE.SphereGeometry(.4, 20, 14), bellyM, 0, -.12, .28, inner, 0).scale.set(1, .9, .6);
  for (const s of [-1, 1]) { const e = mk(new THREE.ConeGeometry(.17, .45, 12), bodyM, s * .3, .6, 0, inner, .035); e.rotation.z = -s * .35;
    mk(new THREE.SphereGeometry(.17, 16, 12), toon(0xffffff), s * .21, .12, .48, inner, .02); mk(new THREE.SphereGeometry(.095, 12, 10), toon(0x1a1028), s * .21, .12, .62, inner, 0);
    mk(new THREE.SphereGeometry(.035, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), s * .18, .17, .69, inner, 0);
    mk(new THREE.ConeGeometry(.04, .12, 6), toon(0xffffff), s * .08, -.12, .56, inner, 0).rotation.x = Math.PI;
    mk(new THREE.SphereGeometry(.08, 10, 8), toon(0xff8ab0, { emissive: 0x401020 }), s * .38, -.03, .45, inner, 0).scale.set(1, .6, .4); }
  const sh = new THREE.Shape(); sh.moveTo(0, .1); sh.quadraticCurveTo(.6, .55, 1.45, .45); sh.quadraticCurveTo(1.3, .1, 1.35, -.2); sh.quadraticCurveTo(1.1, -.05, .95, -.25); sh.quadraticCurveTo(.75, -.05, .55, -.25); sh.quadraticCurveTo(.35, -.05, 0, -.15); sh.lineTo(0, .1);
  const wg = new THREE.ExtrudeGeometry(sh, { depth: .05, bevelEnabled: false }); wg.translate(0, 0, -.025);
  const wings = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * .45, .05, -.05); p.scale.x = s; inner.add(p); mk(wg, dark, 0, 0, 0, p, .03); return p; });
  return { g, inner, mats, wings, acts: null, mixer: null };
}
const SHARED_BODY = {};
// Meshy 보스 몸 (E.mesh 가 불러와졌을 때만). 해골 몬스터용 이름으로 부르는 동작(걷기·공격·죽음·출현)을 전용 클립에 연결
const LICH_ALIAS = { Walking_D_Skeletons: 'Walk', Unarmed_Melee_Attack_Punch_A: 'Attack', Death_A: 'Death', Spawn_Ground_Skeletons: 'Scream', Hit_A: 'Hit', Idle_Combat: 'Idle' };
function makeLich(E) { const ch = makeChar(E.mesh, E.h, GL[E.mesh].animations, .05); for (const [a, b] of Object.entries(LICH_ALIAS)) if (ch.acts[b] && !ch.acts[a]) ch.acts[a] = ch.acts[b]; ch.lich = true; const tc = new THREE.Color(0xe4d8ff); for (const m of ch.mats) { m.emissiveIntensity = .3; m.color.multiply(tc); } /* 피격 플래시를 약하게 (영웅 4명이 계속 때려도 하얗게 뜨지 않게) · 살짝 보라 */
  // 밝은 바닥에서 잘 보이게: 발밑 어두운 보라 장판 + 바깥 고리 (몸 크기 기준)
  const r = E.h * .34, sh = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshBasicMaterial({ color: 0x2a0a40, transparent: true, opacity: .5, depthWrite: false })), rg = new THREE.Mesh(new THREE.RingGeometry(r * .92, r * 1.05, 48), new THREE.MeshBasicMaterial({ color: 0xb04aff, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  sh.rotation.x = rg.rotation.x = -Math.PI / 2; sh.position.y = .05; rg.position.y = .07; ch.g.add(sh, rg); ch.mats.push(sh.material, rg.material); ch.aura = rg; return ch; }
function makeEnemyModel(type) {
  const E = ETYPES[type]; if (E.proc === 'visitor') return makeVisitorEnemy(E); if (E.proc === 'react') return makeReactiveEnemy(E); if (E.proc === 'endgame') return makeEndgameEnemy(E); if (E.proc === 'machine') return makeMachineEnemy(E); if (E.proc === 'storm') return makeStormEnemy(E); if (E.proc === 'desert') return makeDesertEnemy(E); if (E.proc === 'swamp') return makeSwampEnemy(E); if (E.mesh && GL[E.mesh]) return makeLich(E); if (E.proc === 'dragon') return makeDragon(E); if (E.proc === 'wisp') return makeWisp(E); if (E.proc === 'wolf') return makeWolf(E); if (E.proc === 'slime') return makeSlime(E); if (E.fly) return makeBat();
  // 몸 머티리얼은 종류별로 한 벌만 (첫 개체가 색조·눈 발광을 정한 뒤 공유) → 개체마다 clone 하던 머티리얼 수·GPU 유니폼 업로드 감소. 소품 머티리얼(버섯 갓·얼음 등 개체별 변화)은 그대로 개체별
  const sh = SHARED_BODY[type] || null, ch = makeChar(E.model, E.h, skClips(), E.boss ? .05 : .03, sh); attach(ch, E.w, 'handslotr'); if (E.sh) attach(ch, E.sh, 'handslotl');
  if (!sh && E.tint) { const tc = new THREE.Color(E.tint); ch.mats.forEach(m => m.color.multiply(tc)); }
  const body = sh || ch.mats.slice();
  if (E.prop) { addProp(ch, E.prop, E); extraProp(ch, E.prop, E, attachProp); }
  if (!sh) ch.root.traverse(o => { if (o.isMesh && !o.userData.ol && /Eyes/.test(o.name)) { o.material.emissive.setHex(E.boss ? 0xff2020 : E.eye || 0x40d0ff); o.material.emissiveIntensity = E.boss ? 3 : 1.6; o.material.userData.e = o.material.emissive.clone(); } });
  if (!sh) SHARED_BODY[type] = body; ch.mats = ch.mats.filter(m => !body.includes(m)); ch.shMeshes = ch.meshes; ch.shBase = body; // 공유 머티리얼은 개체 제거 때 dispose 하지 않음
  if (E.boss) { const head = ch.root.getObjectByName('head'); if (head) { const cr = new THREE.Group(), gm = glow(0xffc828, .7);
    const band = mk(new THREE.CylinderGeometry(.42, .38, .28, 12, 1, true), gm, 0, 0, 0, cr, .02); band.material.side = THREE.DoubleSide;
    for (let k = 0; k < 6; k++) { const a = k / 6 * 6.28; mk(new THREE.ConeGeometry(.09, .3, 6), gm, Math.cos(a) * .4, .25, Math.sin(a) * .4, cr, .015); mk(new THREE.OctahedronGeometry(.06), glow(0xff3a5a, 2), Math.cos(a) * .41, 0, Math.sin(a) * .41, cr, 0); }
    head.add(cr); ch.crown = cr; ch.root.updateMatrixWorld(true); const ws = head.getWorldScale(wsV).x; cr.scale.setScalar(1.25 / ws); cr.position.y = 1.15 / ws; } }
  return ch;
}

// ---- 신규 몬스터 소품 (절차적, 뼈에 부착; 크기/방향은 월드 기준으로 지정) ----
const _q = new THREE.Quaternion(), _v = new THREE.Vector3();
function attachProp(ch, bone, obj, off = [0, 0, 0]) {
  const b = ch.root.getObjectByName(bone); if (!b) return null; ch.root.updateMatrixWorld(true);
  const ws = b.getWorldScale(_v).x; b.getWorldQuaternion(_q).invert(); obj.quaternion.copy(_q); obj.scale.setScalar(1 / ws);
  obj.position.set(off[0], off[1], off[2]).applyQuaternion(_q).multiplyScalar(1 / ws); b.add(obj); return obj;
}
const propMats = {}; const pm = (k, f) => propMats[k] || (propMats[k] = f());
function addProp(ch, kind, E) {
  const s = E.h / 2;
  if (kind === 'pickaxe') { // 곡괭이 + 광부 헬멧(램프)
    const g = new THREE.Group(), wood = pm('wood', () => toon(0x9a6a3a)), iron = pm('iron', () => toon(0x8a94a8));
    mk(new THREE.CylinderGeometry(.05, .06, 1.2, 8), wood, 0, .5, 0, g, .02);
    const head = new THREE.Group(); head.position.y = 1.08; g.add(head);
    for (const sx of [-1, 1]) { const c = mk(new THREE.ConeGeometry(.08, .55, 8), iron, sx * .27, -.04, 0, head, .02); c.rotation.z = sx * -1.75; }
    mk(new THREE.BoxGeometry(.16, .16, .14), iron, 0, 0, 0, head, .02);
    attachProp(ch, 'handslotr', g, [0, 0, 0]); g.scale.multiplyScalar(s * .9); ch.pick = g;
    const hel = new THREE.Group(); mk(new THREE.SphereGeometry(.42, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), pm('hel', () => toon(0xffc020)), 0, 0, 0, hel, .02);
    mk(new THREE.CylinderGeometry(.47, .47, .05, 16), pm('hel', () => toon(0xffc020)), 0, 0, 0, hel, .015);
    const lamp = mk(new THREE.CylinderGeometry(.09, .11, .1, 10), glow(0xfff2a0, 2.5), 0, .17, .4, hel, .01); lamp.rotation.x = Math.PI / 2;
    attachProp(ch, 'head', hel, [0, .55 * s, .02]); hel.scale.multiplyScalar(s * 1.05); }
  if (kind === 'horns') { // 돌격병: 붉은 뿔
    const g = new THREE.Group(), hm = pm('horn', () => toon(0xff5a3a, { emissive: 0x401008 }));
    for (const sx of [-1, 1]) { const c = mk(new THREE.ConeGeometry(.09, .5, 8), hm, sx * .3, .25, .1, g, .02); c.rotation.set(.6, 0, -sx * .7); }
    attachProp(ch, 'head', g, [0, .35 * s, 0]); g.scale.multiplyScalar(s * 1.1); }
  if (kind === 'plume') { // 방패병: 파란 깃털 장식
    const g = new THREE.Group(); const p = mk(new THREE.SphereGeometry(.16, 12, 10), pm('plume', () => toon(0x3a7aff, { emissive: 0x0a1a50 })), 0, .25, -.05, g, .02); p.scale.set(.6, 1.6, 1.8);
    attachProp(ch, 'head', g, [0, .5 * s, 0]); g.scale.multiplyScalar(s * 1.1); }
  if (kind === 'bomb') { // 자폭병: 등에 큰 폭탄, 손에 작은 폭탄, 깜빡이는 심지
    const mk1 = (r) => { const g = new THREE.Group(); mk(new THREE.SphereGeometry(r, 18, 14), pm('bomb', () => toon(0x26262e)), 0, 0, 0, g, .03);
      mk(new THREE.CylinderGeometry(r * .3, r * .3, r * .25, 10), pm('cap', () => toon(0x8a8a9a)), 0, r * .95, 0, g, .015);
      const fuse = mk(new THREE.CylinderGeometry(.025, .025, r * .5, 6), pm('wood', () => toon(0x9a6a3a)), 0, r * 1.25, 0, g, 0);
      const spark = mk(new THREE.SphereGeometry(r * .18, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc040).multiplyScalar(3), toneMapped: false }), 0, r * 1.55, 0, g, 0); return [g, spark]; };
    const [back, sp1] = mk1(.42); attachProp(ch, 'chest', back, [0, .1 * s, -.42 * s]); back.scale.multiplyScalar(s);
    const [hand, sp2] = mk1(.2); attachProp(ch, 'handslotr', hand, [0, .1, 0]); hand.scale.multiplyScalar(s); ch.sparks = [sp1, sp2]; }
  if (kind === 'ram') { // 공성병: 쇠 머리가 달린 공성 망치 (가슴 앞, 몸 방향으로)
    const g = new THREE.Group(), wood = pm('logw', () => toon(0x8a5a2a)), iron = pm('iron', () => toon(0x8a94a8));
    const log = mk(new THREE.CylinderGeometry(.2, .22, 2.0, 12), wood, 0, 0, 0, g, .025); log.rotation.x = Math.PI / 2;
    for (const z of [-.6, .3]) { const b = mk(new THREE.TorusGeometry(.22, .05, 6, 16), iron, 0, 0, z, g, .015); }
    const hd = mk(new THREE.CylinderGeometry(.3, .25, .35, 12), iron, 0, 0, 1.1, g, .025); hd.rotation.x = Math.PI / 2;
    for (let k = 0; k < 4; k++) { const a = k / 4 * 6.28, c = mk(new THREE.ConeGeometry(.07, .25, 6), iron, Math.cos(a) * .18, Math.sin(a) * .18, 1.35, g, .01); c.rotation.x = Math.PI / 2; }
    attachProp(ch, 'chest', g, [0, -.15 * s, .55 * s]); g.scale.multiplyScalar(s * .75); ch.ram = g; }
}

export { altOk, GL, MESHY, ASSETS, MON_ASSETS, heroAssets, loadAssets, loadModel, loadBackground, ensureModels, modelsReady, whenModels, play, flashMats, flashCh, makeHeroModel, disposeHeroModel, makeEnemyModel };
