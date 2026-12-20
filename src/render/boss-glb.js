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
// 부위 무게 계산은 꼭짓점 수만 번이라, 느린 폰에서 화면이 멈추지 않게 몇 밀리초씩 끊어서 한다 (2026-12-20)
async function prepare(scene, def) {
  const geos = [],
    meshes = [],
    rest = () => new Promise(r => setTimeout(r, 0));
  let map = null;
  scene.updateMatrixWorld(true);
  scene.traverse(o => o.isMesh && meshes.push(o));
  for (const o of meshes) {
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
      await rest();
    }
    g.setIndex(o.geometry.index);
    g.applyMatrix4(o.matrixWorld);
    geos.push(g);
    map ||= o.material.map;
  }
  const geo = geos.length > 1 ? mergeGeometries(geos) : geos[0];
  await rest();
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
  let t0 = performance.now();
  for (let i = 0; i < n; i++) {
    if (!(i & 1023) && performance.now() - t0 > 5) {
      await new Promise(r => setTimeout(r, 0));
      t0 = performance.now();
    }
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
    .then(g => prepare(g.scene, def))
    .then(d => {
      entry.data = d;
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
// 네발 짐승의 다리 뼈 넷. (y0,y1: 다리 높이 경계 · f0,f1: 앞다리 z 경계 · h0,h1,h2,h3: 뒷다리 z 범위 · py: 관절 높이 · pf,ph: 앞·뒤 관절 z)
function quadLegs(y0, y1, f0, f1, h0, h1, h2, h3, py, pf, ph) {
  const out = [];
  for (const [name, sg, front] of [
    ['legFL', -1, 1],
    ['legFR', 1, 1],
    ['legHL', -1, 0],
    ['legHR', 1, 0],
  ])
    out.push({
      name,
      role: 'leg',
      sg,
      off: sg > 0 === !!front ? Math.PI : 0,
      pivot: [sg * 0.35, py, front ? pf : ph],
      w: (x, y, z, s) => s(y0, y1, y) * s(0.02, 0.12, sg * x) * (front ? s(f0, f1, z) : s(h0, h1, z) * s(h2, h3, z)),
    });
  return out;
}
export const BOSS_DEFS = {
  heartwood: {
    file: 'heartwood',
    k: 1.04,
    fam: 'swamp',
    c1: 0xd8ff5a,
    c2: 0xff8a2a,
    rageTint: 0x8a9a40,
    bones: [
      // 다리(뿌리 기둥 둘): 걸을 때 번갈아 내딛는다. 늘어진 손은 뒤에 적은 팔 뼈가 덮는다
      {
        name: 'legL',
        role: 'leg',
        sg: -1,
        pivot: [-0.25, 0.4, 0],
        w: (x, y, z, s) => s(0.42, 0.3, y) * s(0.02, 0.1, -x) * s(0.6, 0.5, -x),
      },
      {
        name: 'legR',
        role: 'leg',
        sg: 1,
        pivot: [0.25, 0.4, 0],
        w: (x, y, z, s) => s(0.42, 0.3, y) * s(0.02, 0.1, x) * s(0.6, 0.5, x),
      },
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
    k: 1.06,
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
    k: 1.02,
    fam: 'machine',
    c1: 0xff5a2a,
    c2: 0xffc04a,
    bones: [
      {
        name: 'legL',
        role: 'leg',
        sg: -1,
        pivot: [-0.3, 0.42, 0],
        w: (x, y, z, s) => s(0.44, 0.34, y) * s(0.02, 0.1, -x) * s(0.68, 0.58, -x),
      },
      {
        name: 'legR',
        role: 'leg',
        sg: 1,
        pivot: [0.3, 0.42, 0],
        w: (x, y, z, s) => s(0.44, 0.34, y) * s(0.02, 0.1, x) * s(0.68, 0.58, x),
      },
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
    k: 0.98,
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
    k: 0.83,
    fam: 'citadel',
    c1: 0xff5a1a,
    c2: 0xffc23a,
    flap: 2.6,
    bones: [
      // 네 다리: 대각선끼리 짝지어 걷는다 (꼬리·날개는 뒤에 적은 뼈가 덮는다)
      ...quadLegs(0.36, 0.24, 0.35, 0.5, 0.32, 0.2, -0.45, -0.3, 0.38, 0.7, 0.05),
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
// ---- 중간 보스 (2026-12-20). 종류(type)로 찾는다. tick: 고유 몸짓, die: 고유 처치 연출 (c = 그때의 값 묶음) ----
const sin = Math.sin;
Object.assign(BOSS_DEFS, {
  // 5장 갑충 수문장: 뿔 들이받기, 갑각이 깨지면 달아올라 떨며 불티가 샘, 죽으면 뒤집혀 다리를 버둥거림
  swamp_guardian: {
    file: 'guardbeetle',
    fam: 'swamp',
    k: 1.03,
    glow: 0xb0b0b0,
    rage: e => e.cracked,
    rageTint: 0xb07a38,
    c1: 0xffb02a,
    c2: 0xb8ff5a,
    bones: [
      {
        name: 'horn',
        pivot: [0, 0.4, 0.5],
        w: (x, y, z, s) => s(0.5, 0.68, z) * s(0.3, 0.42, y) * s(0.5, 0.36, ax(x)),
      },
      { name: 'legsL', pivot: [-0.5, 0.3, 0], w: (x, y, z, s) => s(0.5, 0.64, -x) * s(0.34, 0.24, y) },
      { name: 'legsR', pivot: [0.5, 0.3, 0], w: (x, y, z, s) => s(0.5, 0.64, x) * s(0.34, 0.24, y) },
    ],
    tick(c) {
      const { b, B, e, t, a, q, K } = c,
        open = (b.open = (b.open || 0) + ((e.cracked ? 1 : 0) - (b.open || 0)) * Math.min(1, c.dt * 5)),
        // 걷는 동안 2.6초마다 뿔을 숙였다가 위로 쳐올린다
        per = e.cracked ? 1.2 : 2.6,
        u = (t % per) / per,
        toss =
          u < 0.25 ? u / 0.25 : u < 0.36 ? 1 - ((u - 0.25) / 0.11) * 2.2 : u < 0.6 ? -1.2 * (1 - (u - 0.36) / 0.24) : 0;
      B.horn.rotation.x = toss * 0.42;
      b.root.rotation.x += toss * 0.07;
      if (toss < -0.9 && !b.tossed) {
        ringFx(q, 1.8, 0xffb02a, 0.3);
        emit(P, q.x, K * 0.5, q.z, 8, 0xb8ff5a, 4, 0.5, -4, 0.8);
      }
      b.tossed = toss < -0.9;
      for (const sg of [-1, 1]) {
        const l = B[sg < 0 ? 'legsL' : 'legsR'].rotation;
        l.x = sin(b.ph * 2 + (sg > 0 ? Math.PI : 0)) * a * 0.4 * (1 + open * 0.5);
        l.z = 0;
      }
      // 갑각이 깨지면: 몸이 달아오르고 부들부들 떨며 등에서 불티가 샌다
      b.root.rotation.z += sin(t * 31) * 0.035 * open;
      b.root.scale.y *= 1 + sin(t * 14) * 0.03 * open;
      if (open > 0.5 && Math.random() < c.dt * 26)
        emit(
          P,
          q.x + (Math.random() - 0.5) * K * 0.6,
          K * 0.75,
          q.z + (Math.random() - 0.5) * K * 0.6,
          1,
          0xffa51a,
          3,
          0.5,
          4,
          1,
        );
    },
    die(c, f) {
      const { b, B, t, K } = c;
      b.root.rotation.z = f * Math.PI;
      b.root.position.y = sin(f * Math.PI) * K * 0.5 + f * K * 0.72;
      B.horn.rotation.x = -f * 0.5;
      for (const sg of [-1, 1]) {
        B[sg < 0 ? 'legsL' : 'legsR'].rotation.z = sg * -f * 0.35 + sin(t * 22 + sg) * 0.28 * f * (1.3 - f);
      }
    },
  },
  // 6장 사암 스핑크스: 광선을 모을 때 상체를 세우고 날개를 펴며 머리를 젖힘, 죽으면 모래로 무너져 내림
  sand_sentinel: {
    file: 'sphinx',
    fam: 'desert',
    k: 1.2,
    hover: 0.1,
    fly: 0.04,
    flap: 4.2,
    c1: 0x3ae0d0,
    c2: 0xffd98a,
    // 2026-12-20: 네 다리로 기듯 걷던 모델을, 날개를 활짝 펴고 떠 있는 모델로 다시 만들었다. 걷지 않고 날갯짓하며 낮게 떠서 난다.
    // 날개는 어깨를 축으로 위아래로 치고, 그 박자에 몸이 오르내리며 앞발과 꼬리가 따라 흔들린다
    bones: [
      {
        name: 'tail',
        role: 'tail',
        pivot: [0, 0.36, -0.15],
        w: (x, y, z, s) => s(0.34, 0.22, y) * s(0.32, 0.18, ax(x)),
      },
      {
        name: 'paws',
        pivot: [0, 0.56, 0.1],
        w: (x, y, z, s) => s(0.52, 0.44, y) * s(0.02, 0.14, z) * s(0.3, 0.2, ax(x)),
      },
      {
        name: 'wingL',
        role: 'wing',
        sg: -1,
        amp: 1.25,
        pivot: [-0.13, 0.68, -0.02],
        w: (x, y, z, s) => s(0.13, 0.3, -x) * s(0.4, 0.47, y),
      },
      {
        name: 'wingR',
        role: 'wing',
        sg: 1,
        amp: 1.25,
        pivot: [0.13, 0.68, -0.02],
        w: (x, y, z, s) => s(0.13, 0.3, x) * s(0.4, 0.47, y),
      },
      {
        name: 'head',
        role: 'head',
        pivot: [0, 0.78, 0.05],
        w: (x, y, z, s) => s(0.74, 0.8, y) * s(0.3, 0.2, ax(x)),
      },
    ],
    tick(c) {
      const { b, B, f, strike, q, K, a } = c,
        beat = sin(b.wph);
      // 날개를 내리칠 때 몸이 떠오르고, 나아갈 때는 몸을 앞으로 숙인다 · 시전: 몸을 세우고 날개를 치켜듦
      b.root.position.y -= beat * K * (0.02 + a * 0.02);
      b.root.rotation.x += a * 0.14 - f * 0.2 + strike * 0.1;
      B.paws.rotation.x = beat * 0.1 + a * 0.25 - f * 0.4 + strike * 0.6;
      B.tail.rotation.x += -a * 0.35 + beat * 0.08;
      if (f > 0 && Math.random() < c.dt * 30)
        emit(P, q.x + (Math.random() - 0.5), K * 0.95, q.z + (Math.random() - 0.5), 1, 0x3ae0d0, 2, 0.5, 3, 0.9);
      if (a > 0.5 && Math.random() < c.dt * 6) emit(P, q.x, 0.2, q.z, 1, 0xe9d2a0, 2.2, 0.5, 1, 0.7);
    },
    // 처치: 날개가 꺾이며 떨어져, 땅에 닿아 모래로 무너진다
    die(c, f) {
      const { b, B, q, K, hover } = c,
        fall = Math.min(1, f / 0.45),
        g = Math.max(0, (f - 0.45) / 0.55);
      b.root.position.y = hover * (1 - fall * fall) - g * K * 0.1;
      b.root.rotation.z = sin(f * 40) * 0.04 * (1 - f) + fall * 0.12;
      b.root.rotation.x = fall * 0.25;
      b.root.scale.set(K * (1 + g * 0.22), K * (1 - g * 0.72), K * (1 + g * 0.22));
      B.head.rotation.x = f * 0.9;
      B.wingL.rotation.z = fall * 1.0;
      B.wingR.rotation.z = -fall * 1.0;
      B.paws.rotation.x = fall * 0.6;
      if (Math.random() < 0.5)
        emit(P, q.x + (Math.random() - 0.5) * K * 0.8, K * 0.3 * (1 - g), q.z, 2, 0xe9d2a0, 3, 0.7, -2, 1);
    },
  },
  storm_sentinel: {
    file: 'stormjelly',
    fam: 'storm',
    k: 1.06,
    hover: 0.2,
    glow: 0xe0e0f0,
    c1: 0x5ae0ff,
    c2: 0xfff07a,
    rageTint: 0x8a8ac0,
    bones: [
      { name: 'bell', pivot: [0, 0.62, 0], w: (x, y, z, s) => s(0.56, 0.66, y) },
      { name: 'tentA', pivot: [0, 0.6, 0], w: (x, y, z, s) => s(0.6, 0.5, y) },
      { name: 'tentB', parent: 'tentA', pivot: [0, 0.36, 0], w: (x, y, z, s) => s(0.4, 0.28, y) },
      { name: 'tentC', parent: 'tentB', pivot: [0, 0.18, 0], w: (x, y, z, s) => s(0.22, 0.12, y) },
    ],
    tick(c) {
      const { b, B, t, f, strike, a, K } = c,
        beat = sin(t * 3.2),
        puff = f * 0.3 - strike * 0.35,
        w = 1 + beat * 0.09 + puff;
      B.bell.scale.set(w, 1 - beat * 0.1 + puff * 0.5, w);
      if (!b.halo) {
        b.halo = new THREE.Mesh(
          new THREE.TorusGeometry(0.4, 0.018, 6, 40),
          new THREE.MeshBasicMaterial({
            color: 0x8af0ff,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        b.halo.rotation.x = Math.PI / 2;
        b.halo.position.y = 0.66;
        b.mesh.add(b.halo);
        // 갓을 감싼 전기 기운
        b.aura = new THREE.Mesh(
          new THREE.SphereGeometry(0.4, 18, 12),
          new THREE.MeshBasicMaterial({
            color: 0x4ad8ff,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        b.aura.position.y = 0.8;
        b.aura.scale.y = 0.62;
        b.mesh.add(b.aura);
      }
      b.aura.material.opacity = 0.05 + Math.max(0, sin(t * 13) * sin(t * 4.1)) * 0.22 + f * 0.25;
      b.aura.scale.set(w, 0.62 * (1 + puff * 0.5), w);
      b.halo.scale.setScalar(w * (1 + f * 0.5));
      b.halo.material.opacity = 0.35 + Math.max(0, sin(t * 17) * sin(t * 5.3)) * 0.65 + f * 0.3;
      if (Math.random() < c.dt * (5 + f * 30))
        emit(
          P,
          c.q.x + (Math.random() - 0.5) * K * 0.5,
          c.hover + K * Math.random() * 0.5,
          c.q.z + (Math.random() - 0.5) * K * 0.5,
          1,
          0xfff07a,
          3,
          0.25,
          0,
          0.8,
        );
      b.root.position.y += beat * K * 0.025 + f * K * 0.06;
      b.root.rotation.x = a * 0.12;
      const lag = [0, 0.9, 1.8];
      ['tentA', 'tentB', 'tentC'].forEach((n, k) => {
        const r = B[n].rotation;
        r.x = sin(t * 2 - lag[k]) * (0.07 + k * 0.05) - a * 0.2 - f * 0.12 + strike * 0.3;
        r.z = sin(t * 1.6 - lag[k] + 1) * (0.06 + k * 0.05);
        B[n].scale.set(
          1 - beat * 0.05 + f * 0.35 * (k ? 1 : 0.3),
          1 + beat * 0.05,
          1 - beat * 0.05 + f * 0.35 * (k ? 1 : 0.3),
        );
      });
    },
    die(c, f) {
      const { b, B, t, q, K } = c;
      b.root.rotation.z = f * 0.25;
      b.root.position.y = c.hover * (1 - f) - f * K * 0.45;
      B.bell.scale.set(1 + f * 0.45, 1 - f * 0.6, 1 + f * 0.45);
      B.bell.rotation.x = f * 0.3;
      ['tentA', 'tentB', 'tentC'].forEach((n, k) => {
        B[n].rotation.x = f * (0.5 + k * 0.25);
        B[n].rotation.z = sin(t * 30 + k) * 0.12 * (1 - f);
      });
      if (f < 1 && Math.random() < 0.6)
        emit(
          P,
          q.x + (Math.random() - 0.5) * K,
          K * (0.3 + Math.random() * 0.5) * (1 - f * 0.6),
          q.z + (Math.random() - 0.5) * K,
          1,
          0xfff07a,
          5,
          0.3,
          0,
          0.9,
        );
    },
  },
  // 8장 주조 감시자: 쿵쿵 걷고, 조립 때 도가니를 앞으로 기울여 쇳물을 부음, 죽으면 달아오르며 녹아내림
  foundry_warden: {
    file: 'foundry',
    fam: 'machine',
    k: 1,
    c1: 0xff7a1a,
    c2: 0xffd27a,
    bones: [
      {
        name: 'pot',
        pivot: [-0.1, 0.66, 0.1],
        w: (x, y, z, s) => s(0.64, 0.7, y) * s(0.42, 0.3, x),
      },
      { name: 'stack', pivot: [0.6, 0.6, -0.3], w: (x, y, z, s) => s(0.6, 0.68, y) * s(0.36, 0.46, x) },
      { name: 'legsL', pivot: [-0.55, 0.26, 0], w: (x, y, z, s) => s(0.28, 0.2, y) * s(0.1, 0.3, -x) },
      { name: 'legsR', pivot: [0.55, 0.26, 0], w: (x, y, z, s) => s(0.28, 0.2, y) * s(0.1, 0.3, x) },
    ],
    tick(c) {
      const { b, B, e, t, f, a, q, K, cast } = c,
        pour = cast?.kind === 'forge' ? f : 0,
        open = e.machineRecover > 0 ? 1 : 0,
        tip = (b.tip = (b.tip || 0) + (Math.max(pour, open * 0.6) - (b.tip || 0)) * Math.min(1, c.dt * 6)),
        step = sin(b.ph);
      b.root.rotation.z = step * a * 0.09;
      b.root.position.y = Math.abs(step) * a * K * 0.035 + (pour ? sin(t * 40) * 0.02 : 0);
      B.pot.rotation.x = tip * 0.85 + sin(t * 2) * 0.03;
      B.stack.rotation.z = sin(t * 3) * 0.03 - step * a * 0.08;
      B.stack.scale.y = 1 + Math.max(0, sin(t * 5)) * 0.04;
      B.legsL.rotation.x = step * a * 0.5;
      B.legsR.rotation.x = -step * a * 0.5;
      if (tip > 0.3 && Math.random() < c.dt * 40) {
        const d = e.g.rotation.y;
        emit(P, q.x + sin(d) * K * 0.42, K * 0.72, q.z + Math.cos(d) * K * 0.42, 1, 0xff8a1a, 1.2, 0.6, -9, 1.2);
      }
      if (Math.random() < c.dt * 6) {
        const d = e.g.rotation.y;
        emit(
          P,
          q.x + Math.cos(d) * K * 0.28 - sin(d) * K * 0.1,
          K * 1.0,
          q.z - sin(d) * K * 0.28 - Math.cos(d) * K * 0.1,
          1,
          0x555560,
          0.6,
          1.2,
          3,
          1.6,
        );
      }
    },
    die(c, f) {
      const { b, B, t, q, K } = c;
      b.root.rotation.z = sin(t * 45) * 0.03 * (1 - f);
      b.root.position.y = -f * K * 0.3;
      b.root.scale.set(K * (1 + f * 0.3), K * (1 - f * 0.45), K * (1 + f * 0.3));
      B.pot.rotation.z = -f * 1.3;
      B.pot.rotation.x = f * 0.4;
      B.stack.rotation.z = -f * 1.4;
      b.mat.emissive.setRGB(0.35 + f * 0.9, 0.35 + f * 0.25, 0.35 - f * 0.2);
      b.mat.emissiveIntensity = 1 + f * 1.2;
      if (f < 1 && Math.random() < 0.7)
        emit(
          P,
          q.x + (Math.random() - 0.5) * K,
          K * 0.15,
          q.z + (Math.random() - 0.5) * K,
          2,
          0xff7a1a,
          3,
          0.6,
          -3,
          1.1,
        );
    },
  },
  // 9장 제단지기: 세 토막이 따로 돌고 종이 흔들림, 시전 때 토막이 벌어지며 빠르게 돌고 종을 침, 죽으면 토막이 흩어져 떨어짐
  rift_keeper: {
    file: 'altar',
    fam: 'abyss',
    k: 1.05,
    wide: 1.35,
    hover: 0.06,
    c1: 0x3affe0,
    c2: 0xffd24a,
    rageTint: 0x7060b0,
    bones: [
      { name: 'top', pivot: [0, 0.82, 0], w: (x, y, z, s) => s(0.66, 0.7, y) },
      { name: 'base', pivot: [0, 0.14, 0], w: (x, y, z, s) => s(0.3, 0.26, y) },
      { name: 'ring', pivot: [0, 0.48, 0], w: (x, y, z, s) => s(0.26, 0.3, y) * s(0.7, 0.66, y) },
      {
        name: 'bell',
        parent: 'ring',
        pivot: [0, 0.6, 0],
        w: (x, y, z, s) => s(0.4, 0.34, ax(x)) * s(0.7, 0.55, ax(z)) * s(0.38, 0.42, y) * s(0.64, 0.6, y),
      },
    ],
    tick(c) {
      const { b, B, t, f, strike, q, K } = c,
        spin = (b.spin = (b.spin || 0) + c.dt * (0.5 + f * 9 + c.rage * 1.2));
      b.root.rotation.z = 0;
      b.root.rotation.x = 0;
      B.top.rotation.y = spin;
      B.base.rotation.y = -spin * 0.7;
      B.top.position.y = b.topY ?? (b.topY = B.top.position.y);
      B.top.position.y = b.topY + (sin(t * 1.7) * 0.012 + f * 0.16 + strike * 0.08);
      B.base.position.y = (b.baseY ??= B.base.position.y) - (sin(t * 1.7 + 1) * 0.01 + f * 0.05);
      B.ring.rotation.y = sin(t * 0.8) * 0.3;
      B.ring.rotation.z = sin(t * 1.3) * 0.04;
      const toll = sin(t * (f ? 9 : 2.4)) * (0.16 + f * 0.4);
      B.bell.rotation.z = toll;
      if (f > 0 && toll > 0.5 && !b.rang) {
        ringFx(q, 1.6 + f * 1.6, 0xffd24a, 0.35);
        emit(P, q.x, K * 0.55, q.z, 6, 0xffd24a, 4, 0.5, 0, 0.9);
      }
      b.rang = toll > 0.5;
    },
    die(c, f) {
      const { b, B, t, q, K } = c,
        up = Math.sin(Math.min(1, f * 1.5) * Math.PI) * 0.3,
        fall = Math.max(0, f - 0.5) * 2;
      b.root.rotation.z = 0;
      b.root.position.y = c.hover * (1 - fall);
      b.root.scale.set(K * 1.35, K, K * 1.35);
      B.top.position.y = (b.topY ?? B.top.position.y) + up - fall * fall * 0.55;
      B.top.position.x = f * 0.22;
      B.top.rotation.z = -f * 1.4;
      B.top.rotation.y += 0.2;
      B.base.position.x = -f * 0.16;
      B.base.rotation.z = f * 0.7;
      B.ring.rotation.x = f * 1.2;
      B.ring.position.y = (b.ringY ??= B.ring.position.y) - fall * fall * 0.3;
      B.bell.rotation.z = sin(t * 14) * 0.5 * (1 - f);
      if (f < 1 && Math.random() < 0.6)
        emit(
          P,
          q.x + (Math.random() - 0.5) * K * 0.6,
          K * (0.2 + Math.random() * 0.7),
          q.z + (Math.random() - 0.5) * K * 0.6,
          1,
          0x3affe0,
          4,
          0.5,
          -6,
          1,
        );
    },
  },
  // 10장 용창대장: 찌르기 때 창을 앞으로 겨눴다가 돌진, 베기 때 창을 옆으로 휘두름, 죽으면 창을 짚고 무릎을 꿇음
  drake_captain: {
    file: 'lancer',
    fam: 'citadel',
    k: 1,
    c1: 0xffc04a,
    c2: 0xff5a1a,
    bones: [
      // 두 다리: 걸을 때 번갈아 내딛는다 (창·방패는 뒤에 적은 뼈가 덮는다)
      {
        name: 'legL',
        role: 'leg',
        sg: -1,
        pivot: [-0.2, 0.44, 0],
        w: (x, y, z, s) => s(0.46, 0.36, y) * s(0.02, 0.1, -x) * s(0.52, 0.42, -x),
      },
      {
        name: 'legR',
        role: 'leg',
        sg: 1,
        pivot: [0.2, 0.44, 0],
        w: (x, y, z, s) => s(0.46, 0.36, y) * s(0.02, 0.1, x) * s(0.52, 0.42, x),
      },
      {
        name: 'wingL',
        role: 'wing',
        sg: -1,
        pivot: [-0.25, 0.76, -0.4],
        w: (x, y, z, s) => s(0.3, 0.42, -x) * s(0.62, 0.68, y) * s(0, -0.3, z),
      },
      {
        name: 'wingR',
        role: 'wing',
        sg: 1,
        pivot: [0.25, 0.76, -0.4],
        w: (x, y, z, s) => s(0.3, 0.42, x) * s(0.62, 0.68, y) * s(0, -0.3, z),
      },
      { name: 'lance', pivot: [-0.63, 0.55, 0.7], w: (x, y, z, s) => s(0.46, 0.53, -x) * s(0.25, 0.45, z) },
      {
        name: 'shield',
        pivot: [0.5, 0.7, 0],
        w: (x, y, z, s) => s(0.42, 0.54, x) * s(-0.25, 0.05, z) * s(0.76, 0.7, y) * s(0.14, 0.2, y),
      },
      {
        name: 'head',
        role: 'head',
        amp: 0.6,
        pivot: [0, 0.83, 0],
        w: (x, y, z, s) => s(0.3, 0.2, ax(x)) * s(0.82, 0.86, y),
      },
    ],
    tick(c) {
      const { b, B, t, f, strike, a, K, cast } = c,
        line = cast?.kind === 'line',
        cleave = cast?.kind === 'cleave';
      if (cast) b.kind = cast.kind;
      const hitLine = b.kind !== 'cleave' ? strike : 0,
        hitCleave = b.kind === 'cleave' ? strike : 0,
        aim = Math.max(line ? f : 0, hitLine),
        r = B.lance.rotation;
      r.x = aim * 1.35 + sin(b.ph) * a * 0.06 + (cleave ? f * 0.8 : 0) + hitCleave * 1.1;
      r.y = (cleave ? f * 1.1 : 0) - hitCleave * 1.6;
      r.z = sin(t * 1.4) * 0.03 - aim * 0.25;
      b.root.position.z = (hitLine * 0.3 - (line ? f * 0.08 : 0)) * K;
      b.root.rotation.x = (line ? f * 0.12 : 0) + hitLine * 0.2 + a * 0.05;
      b.root.rotation.y = (cleave ? f * 0.5 : 0) - hitCleave * 0.6 + sin(b.ph) * a * 0.07;
      B.shield.rotation.x = -aim * 0.5 - (cleave ? f * 0.3 : 0);
      B.shield.rotation.z = sin(t * 1.2) * 0.03;
    },
    die(c, f) {
      const { b, B, K } = c,
        k = Math.min(1, f * 1.4);
      b.root.rotation.z = 0;
      b.root.rotation.x = k * 0.55;
      b.root.position.y = -k * K * 0.2;
      b.root.position.z = 0;
      b.root.scale.set(K, K * (1 - k * 0.12), K);
      B.lance.rotation.set(-k * 0.55, 0, 0);
      B.head.rotation.x = k * 0.6;
      B.shield.rotation.x = k * 0.5;
      B.wingL.rotation.z = k * 0.5;
      B.wingR.rotation.z = -k * 0.5;
    },
  },
});
// ---- 장 보스 고유 연출 (2026-12-20). 전용 모델로 바꾸며 빠졌던 보스별 연출을 되살린다 ----
const rnd = (a, b) => a + Math.random() * (b - a);
const glowMat = (color, opacity) =>
  new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
// 보스 몸에 붙여 두는 빛 고리·파편 (좌표: 키가 1). 처음 쓸 때 한 번 만든다
function aura(b, key, make) {
  b.aura ||= {};
  if (!b.aura[key]) b.root.add((b.aura[key] = make()));
  return b.aura[key];
}
// 몸 안 여기저기 (세계 좌표) — 폭발·파편이 터질 자리
function bodySpot(c, spread = 0.6, y0 = 0.2, y1 = 0.9) {
  return [c.q.x + rnd(-0.5, 0.5) * c.K * spread, c.K * rnd(y0, y1) + c.hover, c.q.z + rnd(-0.5, 0.5) * c.K * spread];
}
// 처치 연출 도중 한 번씩만 터지는 단계 (ks: 시점 목록)
function stages(b, f, ks, fn) {
  b.stage ||= 0;
  while (b.stage < ks.length && f >= ks[b.stage]) fn(b.stage++);
}
Object.assign(BOSS_DEFS.heartwood, {
  // 5장 역병의 거목: 늪의 갈색 바닥에 묻히지 않게 몸에 병든 초록빛이 돈다. 시전 때 두 팔을 벌려 가슴을 열고 포자를 쏟는다.
  // 터진 뒤(각성)에는 몸을 떨며 수액이 흐른다. 죽으면 떨다가 앞으로 쓰러지며 껍질과 잎이 흩어진다
  // tint: 모델 색에 곱하는 색. 붉은 기를 눌러 따뜻한 조명에서도 이끼 낀 초록으로 보이게 한다
  tint: 0xa8e08c,
  glow: 0x4f8a3a,
  tick(c) {
    const { b, B, e, t, f, q, K, rage, a } = c,
      fx = sin(e.g.rotation.y),
      fz = Math.cos(e.g.rotation.y);
    B.armL.rotation.z -= f * 0.55;
    B.armR.rotation.z += f * 0.55;
    B.crown.rotation.z += sin(b.ph) * a * 0.1 + sin(t * 26) * f * 0.04;
    b.root.rotation.x -= f * 0.12;
    if (rage) b.root.rotation.z += sin(t * 23) * 0.012;
    if (f > 0 && Math.random() < c.dt * 40)
      emit(P, q.x + fx * K * 0.25, K * rnd(0.45, 0.65), q.z + fz * K * 0.25, 2, 0xd8ff5a, 3.5, 0.8, 1, 0.8);
    if (Math.random() < c.dt * (3 + rage * 9)) {
      const [x, y, z] = bodySpot(c, 0.5, 0.25, 0.8);
      emit(P, x, y, z, 1, rage ? 0xff8a2a : 0xb8e84a, 0.8, 1.1, rage ? -4 : 1.2, 0.5);
    }
  },
  die(c, f) {
    const { b, B, t, q, K } = c,
      shake = Math.max(0, 1 - f * 3),
      fall = Math.max(0, (f - 0.3) / 0.7),
      k = fall * fall;
    b.root.rotation.z = sin(t * 34) * 0.05 * shake;
    b.root.rotation.y = 0;
    b.root.rotation.x = k * 1.38;
    b.root.position.y = -k * K * 0.04;
    b.root.scale.set(K, K, K);
    B.armL.rotation.set(-shake * 0.9 + k * 0.5, 0, -shake * 0.5);
    B.armR.rotation.set(-shake * 0.9 + k * 0.5, 0, shake * 0.5);
    B.crown.rotation.x = k * 0.5;
    B.crown.rotation.z = sin(t * 30) * 0.12 * shake;
    B.legL.rotation.x = B.legR.rotation.x = -k * 0.4;
    if (f < 0.95 && Math.random() < 0.7) {
      const [x, y, z] = bodySpot(c, 0.6, 0.2, 1 - k * 0.7);
      emit(P, x, y, z, 2, Math.random() < 0.5 ? 0x6a4a2a : 0x8fbf3a, 4, 0.8, -9, 0.6);
    }
    stages(b, f, [0.02, 0.93], i => {
      if (!i) return emit(P, q.x, K * 0.6, q.z, 24, 0xd8ff5a, 6, 0.9, -3, 1.2);
      ringFx(q, 4.6, 0xd8ff5a, 0.7);
      emit(P, q.x, 0.4, q.z, 50, 0x6a4a2a, 9, 1, -12, 2.4);
      emit(P, q.x, 0.6, q.z, 40, 0x8fbf3a, 7, 1.2, -4, 2.6);
    });
  },
});
Object.assign(BOSS_DEFS.thunderlord, {
  // 7장 폭풍의 심판자: 몸 둘레에 번개 고리 둘이 엇갈려 돈다. 시전 때 고리가 커지며 빨리 돌고 불꽃이 튄다.
  // 죽으면 고리가 깨져 흩어지고, 날개를 접은 채 구름에서 떨어진다
  tick(c) {
    const { b, t, f, strike, q, K, rage } = c,
      spin = (b.spin = (b.spin || 0) + c.dt * (1.4 + f * 9 + rage * 2));
    for (let i = 0; i < 2; i++) {
      const r = aura(
        b,
        'ring' + i,
        () =>
          new THREE.Mesh(new THREE.TorusGeometry(i ? 0.42 : 0.52, 0.014, 6, 48), glowMat(i ? 0x7ac8ff : 0xfff07a, 0.7)),
      );
      r.position.y = 0.58;
      r.rotation.set(Math.PI / 2 + (i ? -0.5 : 0.35) + sin(t * 0.9 + i) * 0.12, spin * (i ? -1.3 : 1), 0);
      r.scale.setScalar(1 + f * 0.4 + strike * 0.25 + sin(t * 3 + i * 2) * 0.03);
      r.material.opacity = 0.55 + f * 0.4 + rage * 0.2;
      r.material.color.setHex(rage ? (i ? 0xffffff : 0xffd24a) : i ? 0x7ac8ff : 0xfff07a);
    }
    if (Math.random() < c.dt * (4 + f * 40 + rage * 10)) {
      const an = Math.random() * 6.283,
        R = K * 0.52 * (1 + f * 0.4);
      emit(P, q.x + Math.cos(an) * R, K * 0.6 + c.hover, q.z + sin(an) * R, 1, 0xfff07a, 2.5, 0.35, 0, 0.3);
    }
  },
  die(c, f) {
    const { b, B, t, q, K } = c,
      fall = Math.max(0, (f - 0.25) / 0.75),
      k = fall * fall;
    b.root.rotation.z = sin(t * 40) * 0.04 * (1 - f) + k * 0.5;
    b.root.rotation.y = 0;
    b.root.rotation.x = -k * 1.1;
    b.root.position.y = c.hover * (1 - k) + (1 - k) * Math.sin(Math.min(1, f * 4) * Math.PI) * K * 0.08;
    b.root.scale.set(K, K, K);
    B.wingL.rotation.z = f * 0.9;
    B.wingR.rotation.z = -f * 0.9;
    B.armL.rotation.x = B.armR.rotation.x = -f * 1.1;
    B.head.rotation.x = -f * 0.5;
    for (let i = 0; i < 2; i++) {
      const r = b.aura?.['ring' + i];
      if (!r) continue;
      r.scale.setScalar(1 + f * (2.2 + i));
      r.rotation.x += 0.09 * (i ? -1 : 1);
      r.material.opacity = Math.max(0, 0.9 - f * 1.6);
      r.visible = f < 0.6;
    }
    if (f < 0.9 && Math.random() < 0.6) {
      const [x, y, z] = bodySpot(c, 0.9, 0.1, 1);
      emit(P, x, y, z, 2, Math.random() < 0.5 ? 0xfff07a : 0x7ac8ff, 6, 0.3, 0, 0.3);
    }
    stages(b, f, [0.02, 0.3, 0.92], i => {
      if (i === 2) {
        ringFx(q, 4.8, 0x7ac8ff, 0.7);
        return emit(P, q.x, 0.5, q.z, 60, 0xfff07a, 10, 0.8, -6, 2);
      }
      ringFx(q, 2.6 + i * 1.2, 0xfff07a, 0.4);
      emit(P, q.x, K * 0.6, q.z, 26, 0xffffff, 9, 0.4, 0, 1.2);
    });
  },
});
Object.assign(BOSS_DEFS.overseer, {
  // 8장 강철 총감독: 걸을 때 굴뚝에서 연기를 뿜고, 시전 때 가슴 화로가 달아올라 불티를 쏟는다. 각성하면 몸에서 불꽃이 샌다.
  // 죽으면 몸 여기저기가 차례로 터지고, 팔과 머리가 늘어진 채 무릎을 꿇고 앞으로 고꾸라진다
  tick(c) {
    const { b, e, t, f, strike, q, K, rage, a } = c,
      fx = sin(e.g.rotation.y),
      fz = Math.cos(e.g.rotation.y);
    if (Math.random() < c.dt * (2 + a * 7 + rage * 8 + f * 10))
      emit(P, q.x - fx * K * 0.12, K * 1.02, q.z - fz * K * 0.12, 1, rage ? 0x6a5048 : 0x8a8a92, 0.9, 1.3, 2.4, 0.4);
    if (f > 0 && Math.random() < c.dt * 36)
      emit(P, q.x + fx * K * 0.28, K * rnd(0.5, 0.62), q.z + fz * K * 0.28, 2, 0xffc04a, 4, 0.45, -2, 0.5);
    if (strike > 0.6 && !b.vent) {
      emit(P, q.x + fz * K * 0.4, K * 0.5, q.z - fx * K * 0.4, 10, 0xe8e8f0, 5, 0.5, 1, 0.6);
      emit(P, q.x - fz * K * 0.4, K * 0.5, q.z + fx * K * 0.4, 10, 0xe8e8f0, 5, 0.5, 1, 0.6);
    }
    b.vent = strike > 0.6;
    if (rage) {
      b.root.rotation.z += sin(t * 31) * 0.008;
      if (Math.random() < c.dt * 12) {
        const [x, y, z] = bodySpot(c, 0.6, 0.3, 0.9);
        emit(P, x, y, z, 2, 0xff5a2a, 4, 0.3, -6, 0.3);
      }
    }
  },
  die(c, f) {
    const { b, B, t, q, K } = c,
      k = Math.min(1, f / 0.55),
      fall = Math.max(0, (f - 0.55) / 0.45),
      d = fall * fall;
    b.root.rotation.z = sin(t * 45) * 0.03 * (1 - f);
    b.root.rotation.y = 0;
    b.root.rotation.x = k * 0.22 + d * 1.1;
    b.root.position.y = -k * K * 0.17;
    b.root.scale.set(K, K, K);
    B.legL.rotation.x = B.legR.rotation.x = -k * 1.05;
    B.armL.rotation.set(k * 0.5, 0, -k * 0.25);
    B.armR.rotation.set(k * 0.5, 0, k * 0.25);
    B.head.rotation.x = k * 0.7;
    if (f < 0.95 && Math.random() < 0.5) emit(P, q.x, K * (1 - d * 0.7), q.z, 1, 0x4a4a52, 1, 1.4, 2.6, 0.8);
    stages(b, f, [0.02, 0.18, 0.34, 0.5, 0.9], i => {
      if (i === 4) {
        ringFx(q, 5, 0xff5a2a, 0.7);
        emit(P, q.x, 0.5, q.z, 50, 0xffc04a, 10, 0.8, -8, 2.2);
        return emit(P, q.x, 0.5, q.z, 36, 0x2a3a6a, 8, 1.1, -14, 2);
      }
      const [x, y, z] = bodySpot(c, 0.7, 0.3, 0.9);
      emit(P, x, y, z, 22, 0xffc04a, 7, 0.5, -4, 0.5);
      emit(P, x, y, z, 12, i % 2 ? 0x2a3a6a : 0xe8b030, 6, 1, -14, 0.5);
      ringFx({ x, z }, 1.6, 0xff5a2a, 0.3);
    });
  },
});
Object.assign(BOSS_DEFS.riftking, {
  // 9장 네메시스: 몸이 가늘어 보이던 것을 넓히고, 균열 파편 여섯이 몸 둘레를 돈다. 시전 때 파편이 몸으로 모여들며 빨리 돈다.
  // 움직이면 망토가 뒤로 쓸린다. 죽으면 뒤틀리며 한 점으로 빨려 들어가 터진다
  wide: 1.28,
  tick(c) {
    const { b, B, t, f, q, K, rage, a } = c,
      spin = (b.spin = (b.spin || 0) + c.dt * (0.9 + f * 7 + rage * 1.6)),
      R = 0.78 - f * 0.4;
    for (let i = 0; i < 6; i++) {
      const s = aura(b, 'sh' + i, () => {
          const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.05), glowMat(0x3affe0, 0.9));
          m.scale.set(1, 2.2, 1);
          return m;
        }),
        an = spin * (i % 2 ? -0.8 : 1) + (i * Math.PI) / 3;
      s.position.set(Math.cos(an) * R, 0.5 + sin(t * 1.5 + i * 1.7) * 0.1 + (i % 2) * 0.16, sin(an) * R);
      s.rotation.set(t * 2 + i, t * 1.3, 0.4);
      s.material.color.setHex(rage ? 0xd08aff : 0x3affe0);
      s.material.opacity = 0.75 + f * 0.25;
    }
    B.cloak.rotation.x = -a * 0.3 + sin(t * 3.4) * (0.04 + a * 0.05);
    if (f > 0 && Math.random() < c.dt * 30) {
      const an = Math.random() * 6.283;
      emit(P, q.x + Math.cos(an) * K * 0.8, K * rnd(0.3, 0.8), q.z + sin(an) * K * 0.8, 1, 0xb06aff, 1.2, 0.5, 0, 0.2);
    }
  },
  die(c, f) {
    const { b, B, t, q, K } = c,
      k = f * f,
      sc = Math.max(0.02, 1 - k * 0.98);
    b.root.rotation.set(0, k * 12, sin(t * 30) * 0.06 * (1 - f));
    b.root.position.y = c.hover + k * K * 0.35;
    b.root.scale.set(K * 1.28 * sc, K * (1 + f * 0.25) * sc, K * 1.28 * sc);
    B.armL.rotation.set(-f * 1.2, 0, -f * 0.6);
    B.armR.rotation.set(-f * 1.2, 0, f * 0.6);
    B.head.rotation.x = -f * 0.6;
    B.cloak.rotation.x = sin(t * 20) * 0.2 * (1 - f);
    for (let i = 0; i < 6; i++) {
      const s = b.aura?.['sh' + i];
      if (!s) continue;
      const an = t * 5 + (i * Math.PI) / 3,
        R = 0.8 + Math.sin(Math.min(1, f * 2) * Math.PI) * 0.7;
      s.position.set(Math.cos(an) * R, 0.5, sin(an) * R);
      s.visible = f < 0.85;
    }
    if (f < 0.9 && Math.random() < 0.8) {
      const an = Math.random() * 6.283,
        R = K * (1.6 - k);
      emit(P, q.x + Math.cos(an) * R, K * rnd(0.2, 0.9), q.z + sin(an) * R, 1, 0x3affe0, 0.6, 0.4, 0, 0.2);
    }
    stages(b, f, [0.02, 0.9], i => {
      if (!i) return ringFx(q, 3, 0xb06aff, 0.5);
      ringFx(q, 5.2, 0x3affe0, 0.7);
      emit(P, q.x, K * 0.6, q.z, 60, 0x3affe0, 11, 0.8, -2, 0.6);
      emit(P, q.x, K * 0.6, q.z, 40, 0xb06aff, 8, 1, -2, 0.6);
    });
  },
});
Object.assign(BOSS_DEFS.dragon, {
  // 10장 붉은 용: 시전 때 날개를 활짝 펴고 고개를 젖히며 입에서 불티가 샌다. 타격 때 목을 내뻗는다. 각성하면 몸에서 불씨가 날린다.
  // 죽으면 몸을 일으켜 울부짖다가 날개가 꺾이며 옆으로 쓰러지고 불길이 터진다
  tick(c) {
    const { B, e, f, strike, q, K, rage } = c,
      fx = sin(e.g.rotation.y),
      fz = Math.cos(e.g.rotation.y);
    B.wingL.rotation.z -= f * 0.4;
    B.wingR.rotation.z += f * 0.4;
    B.head.rotation.x += strike * 0.25;
    if ((f > 0 || strike > 0) && Math.random() < c.dt * 40)
      emit(P, q.x + fx * K * 0.42, K * 0.72, q.z + fz * K * 0.42, 2, f > 0 ? 0xffc23a : 0xff5a1a, 4, 0.4, 2, 0.3);
    if (rage && Math.random() < c.dt * 14) {
      const [x, y, z] = bodySpot(c, 0.8, 0.2, 0.9);
      emit(P, x, y, z, 1, 0xff7a2a, 1.2, 0.9, 3, 0.3);
    }
  },
  die(c, f) {
    const { b, B, t, q, K } = c,
      rear = Math.sin(Math.min(1, f / 0.4) * Math.PI),
      fall = Math.max(0, (f - 0.4) / 0.6),
      k = fall * fall;
    b.root.rotation.set(-rear * 0.3, 0, k * 1.25 + sin(t * 40) * 0.03 * (1 - f));
    b.root.position.y = rear * K * 0.05 - k * K * 0.05;
    b.root.scale.set(K, K * (1 - k * 0.12), K);
    B.wingL.rotation.z = -rear * 0.5 + k * 1.0;
    B.wingR.rotation.z = rear * 0.5 + k * 0.5;
    B.head.rotation.x = -rear * 0.6 + k * 0.7;
    B.head.rotation.y = sin(t * 18) * 0.2 * rear;
    B.tail.rotation.y = sin(t * 12) * 0.4 * (1 - f);
    for (const n of ['legFL', 'legFR', 'legHL', 'legHR']) B[n].rotation.x = k * 0.5;
    if (f < 0.4 && Math.random() < 0.8) emit(P, q.x, K * 0.85, q.z, 2, 0xffc23a, 6, 0.5, 3, 0.4);
    if (f < 0.95 && Math.random() < 0.5) {
      const [x, y, z] = bodySpot(c, 0.9, 0.1, 0.8);
      emit(P, x, y, z, 2, 0xff5a1a, 4, 0.7, -2, 0.4);
    }
    stages(b, f, [0.02, 0.88], i => {
      if (!i) return ringFx(q, 3.4, 0xffc23a, 0.5);
      ringFx(q, 5.6, 0xff5a1a, 0.8);
      emit(P, q.x, 0.5, q.z, 70, 0xff5a1a, 11, 0.9, -6, 2.4);
      emit(P, q.x, 0.5, q.z, 40, 0xffc23a, 8, 1.1, -3, 2);
    });
  },
});
const tmp = new THREE.Vector3();
export function bossTick(m, e, dt, g, inner, mats, tag) {
  const E = e.E,
    def = BOSS_DEFS[e.type] || BOSS_DEFS[E.form];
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
    if (def.tint) b.mat.color.setHex(def.tint);
    mats.push(b.mat);
    inner.visible = false;
    if (def.tick && def.k && e.hb) e.hb.y = Math.max(e.hb.y, b.K + ((def.hover || 0) + (def.fly || 0)) * b.K + 0.35);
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
    hover = (def.hover || 0) * K,
    W = def.wide || 1;
  const speed = dt ? Math.min(8, q.distanceTo(b.last) / dt) : 0;
  b.last.copy(q);
  b.v += (speed - b.v) * Math.min(1, dt * 8);
  b.ph += dt * (2.5 + b.v * 3);
  const a = Math.min(1, b.v / 0.7); // 걷기만 해도 이동 몸짓이 다 나온다
  if (e.dying !== undefined) {
    const f = Math.min(1, (1.6 - e.dying) / 0.65);
    if (def.die)
      def.die({ b, B, e, t, dt, q, K, hover, def }, Math.min(1, ((E.fly ? 0.7 : 1.6) - e.dying) / (E.fly ? 0.5 : 1.1)));
    else {
      b.root.rotation.z = f * 0.75;
      b.root.position.y = hover * (1 - f) - f * K * 0.1;
      b.root.scale.set(K, K * (1 - f * 0.3), K);
      for (const d of def.bones) B[d.name].rotation.x = d.role === 'leg' ? 0 : f * (d.role === 'wing' ? 0.3 : 0.8);
    }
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
    rage =
      e.swampRuptured || e.desertAwakened || e.stormAwakened || e.machineAwakened || e.endAwakened || def.rage?.(e)
        ? 1
        : 0,
    breath = Math.sin(t * 2.2);
  // 이동 몸짓 (2026-12-20): 땅을 걷는 보스는 발을 구르듯 몸이 오르내리고 좌우로 기우뚱하며 몸통이 틀어진다.
  // fly 가 있는 보스는 움직일 때 날개를 크게 치며 낮게 떠서 난다. 정지 자세 그대로 미끄러지지 않게 한다
  const fly = (def.fly || 0) * a,
    air = hover || def.fly;
  b.wph = (b.wph || 0) + dt * (def.flap || 3) * (1 + rage * 0.6 + (def.fly ? a * 1.4 : 0));
  b.root.position.y =
    hover +
    fly * K +
    (air ? Math.sin(t * 1.6) * K * 0.03 * (hover ? 1 : a) : Math.abs(Math.sin(b.ph)) * a * K * 0.04) +
    breath * 0.03;
  b.root.rotation.z = Math.sin(b.ph) * a * (air ? 0.02 : 0.085);
  b.root.rotation.y = air ? 0 : Math.sin(b.ph) * a * 0.07;
  b.root.rotation.x = (e.flash > 0 ? -0.07 : 0) - f * 0.1 + strike * 0.16 + (air ? a * 0.1 : 0);
  if (!air && a > 0.5) {
    const down = Math.abs(Math.sin(b.ph)) < 0.2;
    if (down && !b.step) emit(P, q.x, 0.15, q.z, 4, 0xcfc4b0, 2.5, 0.45, 1, 0.6);
    b.step = down;
  }
  b.root.scale.set(K * W * (1 + breath * 0.012), K * (1 - breath * 0.012), K * W);
  for (const d of def.bones) {
    const bone = B[d.name],
      sg = d.sg || 0,
      r = bone.rotation,
      amp = d.amp || 1;
    if (d.role === 'arm') {
      r.x =
        (-f * 0.6 + strike * 0.7 + Math.sin(t * 1.7 + sg) * 0.06 + Math.sin(b.ph + (sg > 0 ? Math.PI : 0)) * a * 0.34) *
        amp;
      r.z = sg * (Math.sin(t * 1.3 + sg) * 0.05 - f * 0.3 - rage * 0.08) * amp;
      r.y = sg * (strike * 0.3 - f * 0.2) * amp;
    } else if (d.role === 'wing') {
      const flap = Math.sin(b.wph);
      r.z = sg * (flap * (0.22 + (def.fly ? a * 0.3 : 0)) + 0.05 + f * 0.3) * amp;
      r.y = sg * (flap * 0.1 - strike * 0.3) * amp;
    } else if (d.role === 'leg') {
      r.x = Math.sin(b.ph + (d.off ?? (sg > 0 ? Math.PI : 0))) * a * 0.42 * amp;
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
  if (def.tick) def.tick({ b, B, e, t, dt, q, K, hover, def, f, strike, rage, a, cast });
  if (!(e.flash > 0)) {
    b.mat.emissive.setHex(rage ? def.rageTint || 0xa87058 : def.glow || 0x5a5a5a);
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
