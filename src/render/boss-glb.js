// 보스 전용 모델 (2026-12-20). models/boss_*.glb (Meshy, 뼈대 없는 한 덩어리) 를 불러와
// 위치만 보고 가상 뼈대(꼬리·집게 같은 부위)를 만들어 붙인다. 부위 경계는 부드럽게 섞어 이음매가 벌어지지 않는다.
// 모델이 아직 안 왔으면 null 을 돌려주고, 부르는 쪽은 코드로 조립한 옛 모습을 그대로 쓴다.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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
