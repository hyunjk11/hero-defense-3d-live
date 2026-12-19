// 보스 전용 모델 (2026-12-20). models/boss_*.glb (Meshy, 뼈대 없는 한 덩어리) 를 불러와
// 위치만 보고 가상 뼈대(꼬리·집게 같은 부위)를 만들어 붙인다. 부위 경계는 부드럽게 섞어 이음매가 벌어지지 않는다.
// 모델이 아직 안 왔으면 null 을 돌려주고, 부르는 쪽은 코드로 조립한 옛 모습을 그대로 쓴다.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G } from '../core/state.js';
import { P, emit, ringFx } from './vfx.js';
import { grad } from './toon.js';

const models = new Map();
let loader;
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// 모델 좌표를 -1~1 (가로·깊이) / 0~1 (높이) 로 맞춘 값으로 부위를 정한다: bones = [{ name, parent, pivot:[x,y,z], w:(x,y,z)=>0~1 }]
function prepare(scene, def) {
  const geos = [];
  let map = null;
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    if (!o.isMesh) return;
    // 압축된 모델은 좌표가 정수로 들어 있어, 실수로 풀어 놓고 나서 옮긴다
    const g = new THREE.BufferGeometry();
    for (const [k, size] of [
      ['position', 3],
      ['normal', 3],
      ['uv', 2],
    ]) {
      const a = o.geometry.attributes[k],
        f = new Float32Array(a.count * size);
      for (let i = 0; i < a.count; i++) for (let c = 0; c < size; c++) f[i * size + c] = a.getComponent(i, c);
      g.setAttribute(k, new THREE.BufferAttribute(f, size));
    }
    g.setIndex(o.geometry.index);
    g.applyMatrix4(o.matrixWorld);
    geos.push(g);
    map ||= o.material.map;
  });
  const geo = geos.length > 1 ? mergeGeometries(geos) : geos[0];
  if (def.turn) geo.rotateY(def.turn);
  geo.computeBoundingBox();
  const box = geo.boundingBox,
    size = box.getSize(new THREE.Vector3()),
    mid = box.getCenter(new THREE.Vector3());
  // 바닥 가운데를 원점으로, 높이를 1 로
  geo.translate(-mid.x, -box.min.y, -mid.z);
  geo.scale(1 / size.y, 1 / size.y, 1 / size.y);
  const hx = size.x / size.y / 2,
    hz = size.z / size.y / 2,
    P = geo.attributes.position,
    n = P.count,
    names = ['root', ...def.bones.map(b => b.name)],
    index = new Uint16Array(n * 4),
    weight = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const x = P.getX(i) / hx,
      y = P.getY(i),
      z = P.getZ(i) / hz;
    // 뒤에 적은 부위가 앞 부위를 덮는다 (꼬리 끝이 꼬리 뿌리를 덮는 식)
    const list = [[0, 1]];
    def.bones.forEach((b, k) => {
      const w = Math.min(1, Math.max(0, b.w(x, y, z, smooth)));
      if (w <= 0) return;
      for (const e of list) e[1] *= 1 - w;
      list.push([k + 1, w]);
    });
    list.sort((a, b) => b[1] - a[1]);
    const top = list.slice(0, 4),
      sum = top.reduce((s, e) => s + e[1], 0) || 1;
    top.forEach((e, k) => {
      index[i * 4 + k] = e[0];
      weight[i * 4 + k] = e[1] / sum;
    });
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
  if (map) map.colorSpace = THREE.SRGBColorSpace;
  return { geo, map, hx, hz, names, def };
}

export function loadBossGlb(key, def) {
  if (models.has(key)) return models.get(key).data;
  const entry = { data: null };
  models.set(key, entry);
  if (!loader) {
    loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
  loader
    .loadAsync('models/boss_' + key + '.glb')
    .then(g => {
      entry.data = prepare(g.scene, def);
    })
    .catch(() => {});
  return null;
}

// height: 게임에서의 키. 돌려주는 것: { root(Group), bones:{이름:Bone}, mat, rest:{이름:Euler} }
export function makeBossBody(data, height, gradientMap) {
  const { geo, map, hx, hz, names, def } = data,
    bones = {},
    list = [],
    root = new THREE.Bone();
  bones.root = root;
  list.push(root);
  const world = { root: new THREE.Vector3() };
  for (const b of def.bones) {
    const bone = new THREE.Bone(),
      at = new THREE.Vector3(b.pivot[0] * hx, b.pivot[1], b.pivot[2] * hz),
      parent = b.parent || 'root';
    bone.position.copy(at).sub(world[parent]);
    world[b.name] = at;
    bones[parent].add(bone);
    bones[b.name] = bone;
    list.push(bone);
  }
  const mat = new THREE.MeshToonMaterial({
      color: 0xffffff,
      map,
      gradientMap,
      side: THREE.DoubleSide,
      emissiveMap: map,
      emissive: 0x5a5a5a,
    }),
    mesh = new THREE.SkinnedMesh(geo, mat),
    group = new THREE.Group();
  mat.userData.e = mat.emissive.clone();
  mesh.add(root);
  mesh.bind(new THREE.Skeleton(list));
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  group.add(mesh);
  group.scale.setScalar(height);
  return { root: group, mesh, bones, mat, names, hx, hz };
}

// ---- 공통 보스 연출 (2026-12-20) ----
// 종류(form)마다 모델 파일과 가상 뼈대를 적어 두면, 몬스터 파일에서는 bossTick 한 줄로 모델 교체·움직임·각성·처치 연출을 쓴다.
// role: arm(팔·집게), wing(날개), head(머리), tail(옆으로 흔드는 꼬리), sway(천천히 흔들리는 장식). sg: 왼쪽 -1, 오른쪽 1.
const warmed = {};
const ax = Math.abs;
// 좌표: x·z 는 -1~1 (앞이 +z), y 는 0~1. w 의 네 번째 값 s 는 부드러운 경계 함수 s(시작, 끝, 값).
export const BOSS_DEFS = {
  heartwood: {
    file: 'heartwood',
    fam: 'swamp',
    c1: 0xd8ff5a,
    c2: 0xff8a2a,
    rageTint: 0x8a9a40,
    bones: [
      {
        name: 'armL',
        role: 'arm',
        sg: -1,
        pivot: [-0.5, 0.7, 0],
        w: (x, y, z, s) => s(0.42, 0.56, -x) * s(0.05, 0.14, y) * s(0.82, 0.74, y),
      },
      {
        name: 'armR',
        role: 'arm',
        sg: 1,
        pivot: [0.5, 0.7, 0],
        w: (x, y, z, s) => s(0.42, 0.56, x) * s(0.05, 0.14, y) * s(0.82, 0.74, y),
      },
      { name: 'crown', role: 'sway', pivot: [0, 0.78, 0], w: (x, y, z, s) => s(0.76, 0.84, y) },
    ],
  },
  thunderlord: {
    file: 'thunderlord',
    fam: 'storm',
    hover: 0.05,
    c1: 0xfff07a,
    c2: 0x7ac8ff,
    rageTint: 0x8a8ac0,
    bones: [
      {
        name: 'wingL',
        role: 'wing',
        sg: -1,
        pivot: [-0.25, 0.65, -0.35],
        w: (x, y, z, s) => s(0.25, 0.4, -x) * s(-0.2, -0.32, z) * s(0.25, 0.32, y),
      },
      {
        name: 'wingR',
        role: 'wing',
        sg: 1,
        pivot: [0.25, 0.65, -0.35],
        w: (x, y, z, s) => s(0.25, 0.4, x) * s(-0.2, -0.32, z) * s(0.25, 0.32, y),
      },
      {
        name: 'armL',
        role: 'arm',
        sg: -1,
        pivot: [-0.35, 0.7, 0],
        w: (x, y, z, s) => s(0.32, 0.42, -x) * s(-0.3, -0.18, z) * s(0.25, 0.3, y),
      },
      {
        name: 'armR',
        role: 'arm',
        sg: 1,
        pivot: [0.35, 0.7, 0],
        w: (x, y, z, s) => s(0.32, 0.42, x) * s(-0.3, -0.18, z) * s(0.3, 0.36, y) * s(0.8, 0.74, y),
      },
      {
        name: 'head',
        role: 'head',
        amp: 0.6,
        pivot: [0, 0.8, 0],
        w: (x, y, z, s) => s(0.32, 0.24, ax(x)) * s(0.79, 0.84, y),
      },
    ],
  },
  overseer: {
    file: 'overseer',
    fam: 'machine',
    c1: 0xff5a2a,
    c2: 0xffc04a,
    bones: [
      {
        name: 'armL',
        role: 'arm',
        sg: -1,
        pivot: [-0.42, 0.66, 0],
        w: (x, y, z, s) => s(0.36, 0.48, -x) * s(0.2, 0.26, y) * s(0.8, 0.74, y),
      },
      {
        name: 'armR',
        role: 'arm',
        sg: 1,
        pivot: [0.42, 0.66, 0],
        w: (x, y, z, s) => s(0.36, 0.48, x) * s(0.2, 0.26, y) * s(0.8, 0.74, y),
      },
      {
        name: 'head',
        role: 'head',
        amp: 0.6,
        pivot: [0, 0.72, 0],
        w: (x, y, z, s) => s(0.26, 0.18, ax(x)) * s(0.7, 0.76, y),
      },
    ],
  },
  riftking: {
    file: 'riftking',
    fam: 'abyss',
    hover: 0.12,
    c1: 0x3affe0,
    c2: 0xb06aff,
    rageTint: 0x7060b0,
    bones: [
      {
        name: 'armL',
        role: 'arm',
        sg: -1,
        pivot: [-0.5, 0.62, 0],
        w: (x, y, z, s) => s(0.5, 0.64, -x) * s(0.36, 0.42, y),
      },
      {
        name: 'armR',
        role: 'arm',
        sg: 1,
        pivot: [0.5, 0.62, 0],
        w: (x, y, z, s) => s(0.5, 0.64, x) * s(0.36, 0.42, y),
      },
      {
        name: 'head',
        role: 'head',
        amp: 0.7,
        pivot: [0, 0.78, 0],
        w: (x, y, z, s) => s(0.34, 0.24, ax(x)) * s(0.78, 0.84, y),
      },
      { name: 'cloak', role: 'tail', pivot: [0, 0.36, 0], w: (x, y, z, s) => s(0.34, 0.1, y) },
    ],
  },
  dragon: {
    file: 'dragon',
    fam: 'citadel',
    c1: 0xff5a1a,
    c2: 0xffc23a,
    flap: 2.6,
    bones: [
      {
        name: 'wingL',
        role: 'wing',
        sg: -1,
        pivot: [-0.25, 0.6, 0],
        w: (x, y, z, s) => s(0.22, 0.38, -x) * s(0.42, 0.52, y) * s(-0.45, -0.3, z),
      },
      {
        name: 'wingR',
        role: 'wing',
        sg: 1,
        pivot: [0.25, 0.6, 0],
        w: (x, y, z, s) => s(0.22, 0.38, x) * s(0.42, 0.52, y) * s(-0.45, -0.3, z),
      },
      {
        name: 'head',
        role: 'head',
        pivot: [0, 0.6, 0.1],
        w: (x, y, z, s) => s(0.4, 0.3, ax(x)) * s(0.58, 0.66, y) * s(0.05, 0.2, z),
      },
      { name: 'tail', role: 'tail', pivot: [0.15, 0.2, -0.38], w: (x, y, z, s) => s(-0.38, -0.55, z) * s(0.6, 0.5, y) },
    ],
  },
};
const tmp = new THREE.Vector3();
export function bossTick(m, e, dt, g, inner, mats, tag) {
  const E = e.E,
    def = BOSS_DEFS[E.form];
  if (!def) {
    // 같은 장의 일반 몬스터가 보이면 그 장 보스 모델을 미리 받아 둔다 (보스가 나올 때 옛 모습이 잠깐 보이지 않게)
    const fam = tag || E.family;
    if (fam && !warmed[fam]) {
      warmed[fam] = true;
      for (const d of Object.values(BOSS_DEFS)) if (d.fam === fam) loadBossGlb(d.file, d);
    }
    return false;
  }
  if (!m.boss) {
    const data = loadBossGlb(def.file, def);
    if (!data) return false;
    const b = (m.boss = makeBossBody(data, E.h * (def.k || 1.15), grad));
    b.K = E.h * (def.k || 1.15);
    b.ph = 0;
    b.last = e.g.position.clone();
    b.v = 0;
    mats.push(b.mat);
    inner.visible = false;
    g.add(b.root);
    const at = e.g.position;
    ringFx(at, 3.8, def.c1, 0.7);
    emit(P, at.x, b.K * 0.5, at.z, 30, def.c2, 7, 0.8, -6, 1.1);
  }
  const b = m.boss,
    B = b.bones,
    t = G.t || 0,
    q = e.g.position,
    K = b.K,
    hover = (def.hover || 0) * K;
  const speed = dt ? Math.min(8, q.distanceTo(b.last) / dt) : 0;
  b.last.copy(q);
  b.v += (speed - b.v) * Math.min(1, dt * 8);
  b.ph += dt * (2.5 + b.v * 3);
  const a = Math.min(1, b.v / 2);
  if (e.dying !== undefined) {
    const f = Math.min(1, (1.6 - e.dying) / 0.65);
    b.root.rotation.z = f * 0.75;
    b.root.position.y = hover * (1 - f) - f * K * 0.1;
    b.root.scale.set(K, K * (1 - f * 0.3), K);
    for (const d of def.bones) B[d.name].rotation.x = f * (d.role === 'wing' ? 0.3 : 0.8);
    if (!b.gone) {
      b.gone = true;
      emit(P, q.x, K * 0.4, q.z, 46, def.c1, 9, 0.9, -9, 1.3);
      emit(P, q.x, K * 0.6, q.z, 24, def.c2, 6, 0.9, -5, 1);
      ringFx(q, 3.6, def.c1, 0.6);
    }
    return true;
  }
  const cast = e.swampCast || e.desertCast || e.stormCast || e.machineCast || e.endCast,
    f = cast ? Math.min(1, Math.max(0, 1 - cast.t / (cast.duration || cast.windup || 1))) : 0,
    strike = (e.desertStrikeT || e.stormStrikeT || e.machineStrikeT || e.endStrikeT || 0) / 0.4,
    rage = e.swampRuptured || e.desertAwakened || e.stormAwakened || e.machineAwakened || e.endAwakened ? 1 : 0,
    breath = Math.sin(t * 2.2);
  b.root.position.y =
    hover + (hover ? Math.sin(t * 1.6) * K * 0.03 : Math.abs(Math.sin(b.ph)) * a * 0.12) + breath * 0.03;
  b.root.rotation.z = Math.sin(b.ph) * a * (hover ? 0.02 : 0.05);
  b.root.rotation.x = (e.flash > 0 ? -0.07 : 0) - f * 0.1 + strike * 0.16 + (hover ? a * 0.08 : 0);
  b.root.scale.set(K * (1 + breath * 0.012), K * (1 - breath * 0.012), K);
  for (const d of def.bones) {
    const bone = B[d.name],
      sg = d.sg || 0,
      r = bone.rotation,
      amp = d.amp || 1;
    if (d.role === 'arm') {
      r.x =
        (-f * 0.6 + strike * 0.7 + Math.sin(t * 1.7 + sg) * 0.06 + Math.sin(b.ph + (sg > 0 ? Math.PI : 0)) * a * 0.2) *
        amp;
      r.z = sg * (Math.sin(t * 1.3 + sg) * 0.05 - f * 0.3 - rage * 0.08) * amp;
      r.y = sg * (strike * 0.3 - f * 0.2) * amp;
    } else if (d.role === 'wing') {
      const flap = Math.sin(t * (def.flap || 3) * (1 + rage * 0.6));
      r.z = sg * (flap * 0.22 + 0.05 + f * 0.3) * amp;
      r.y = sg * (flap * 0.1 - strike * 0.3) * amp;
    } else if (d.role === 'head') {
      r.x = (Math.sin(t * 1.3) * 0.05 - f * 0.32 + strike * 0.38) * amp;
      r.y = Math.sin(t * 0.7) * 0.1 * amp;
    } else if (d.role === 'tail') {
      r.y = (Math.sin(t * 1.4 + (d.lag || 0)) * 0.22 + Math.sin(b.ph) * a * 0.1) * amp;
      r.x = Math.sin(t * 0.9 + (d.lag || 0)) * 0.06 * amp;
    } else if (d.role === 'sway') {
      r.z = Math.sin(t * 1.1 + (d.lag || 0)) * 0.07 * amp;
      r.x = (Math.sin(t * 0.8 + (d.lag || 0)) * 0.05 - f * 0.2) * amp;
    }
  }
  if (!(e.flash > 0)) {
    b.mat.emissive.setHex(rage ? def.rageTint || 0xa87058 : 0x5a5a5a);
    b.mat.emissiveIntensity = rage ? 0.85 + Math.sin(t * 6) * 0.15 : 1 + f * 0.5;
  }
  {
    if (Math.random() < dt * (2 + rage * 10 + f * 18)) {
      tmp.set(
        (Math.random() - 0.5) * K * 0.7,
        K * (0.3 + Math.random() * 0.6) + hover,
        (Math.random() - 0.5) * K * 0.5,
      );
      emit(P, q.x + tmp.x, tmp.y, q.z + tmp.z, 1, f > 0 || !rage ? def.c2 : def.c1, 1.4, 0.8, 2, 0.9);
    }
    if (rage && !b.raged) {
      ringFx(q, 3.4, def.c1, 0.6);
      emit(P, q.x, K * 0.4, q.z, 40, def.c1, 8, 0.8, -8, 1.2);
    }
    if (f > 0 && !b.casting) ringFx(q, 2.2, def.c2, 0.4);
  }
  b.raged = !!rage;
  b.casting = f > 0;
  return true;
}
// 옛 형식 파일(기계·심연·용의 성채)은 테스트가 글자로 읽어 실행하므로 import 대신 G 로 건넨다
G.bossTick = bossTick;
