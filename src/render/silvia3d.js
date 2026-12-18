// 적 보스 '실비아' 모델 (2026-12-18). models/silvia_boss.glb (Meshy, 뼈대 없는 한 덩어리) 를 띄우고 흔들어 움직인다.
// 모델을 받기 전에 나타나면 간단한 대역 모형으로 서 있다가, 받는 대로 바뀐다.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { grad, shareGeo } from './toon.js';
import { CONE, GEM, ORB, damp, geo, kit } from './visitor-kit.js';

const TALL = 4.1,
  GREEN = 0x4ae08a,
  GOLD = 0xffd86a;
let loading = null,
  model = null; // { geos: [[geometry, map, matrix]], k, y }
export function preloadSilvia() {
  if (loading) return loading;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  loading = loader
    .loadAsync('models/silvia_boss.glb')
    .then(g => {
      g.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(g.scene),
        parts = [];
      g.scene.traverse(o => {
        if (o.isMesh) parts.push([shareGeo(o.geometry), o.material.map || null, o.matrixWorld.clone()]);
      });
      model = { parts, k: TALL / (box.max.y - box.min.y || 1), y: -box.min.y, x: -(box.min.x + box.max.x) / 2 };
      return model;
    })
    .catch(e => {
      loading = null;
      console.warn('silvia model', e);
      return null;
    });
  return loading;
}
const flat = (color, opacity) =>
  new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
function body(K, holder) {
  const g = new THREE.Group();
  for (const [ge, map, mx] of model.parts) {
    const m = new THREE.MeshToonMaterial({ color: 0xffffff, map, gradientMap: grad });
    m.userData.e = m.emissive.clone();
    K.mats.push(m);
    const mesh = new THREE.Mesh(ge, m);
    mesh.applyMatrix4(mx);
    mesh.castShadow = true;
    g.add(mesh);
  }
  g.position.set(model.x * model.k, model.y * model.k, 0);
  g.scale.setScalar(model.k);
  holder.add(g);
}
function standIn(K, p) {
  const dress = K.mat(0x1c5a3a),
    skin = K.mat(0xf2d8c8),
    hair = K.mat(0xe8e8f2),
    horn = K.mat(0x1a1a1e);
  K.part(p, dress, 0, 0.9, 0, 0.75, 1.8, 0.75, CONE);
  K.part(p, skin, 0, 2.3, 0, 0.55);
  K.part(p, hair, 0, 2.4, -0.12, 0.62, 0.6, 0.6);
  for (const k of [-1, 1]) K.part(p, horn, k * 0.5, 2.9, 0, 0.16, 0.5, 0.16, CONE).rotation.z = -k * 0.6;
}
export function makeSilvia() {
  const K = kit(),
    { inner, group } = K,
    holder = group(inner),
    temp = group(holder);
  let ready = false;
  const swap = () => {
    if (ready || !model) return;
    ready = true;
    holder.remove(temp);
    body(K, holder);
  };
  if (model) swap();
  else {
    standIn(K, temp);
    preloadSilvia().then(swap);
  }
  // 발밑 마법진: 금빛 고리 둘 + 초록 원판 (바닥에 붙어 있고 몸과 따로 돈다)
  const circle = group(K.g, 0, 0.14, 0),
    ringA = new THREE.Mesh(geo('RingGeometry', 2.1, 2.28, 48), flat(GOLD, 0.7)),
    ringB = new THREE.Mesh(geo('RingGeometry', 1.35, 1.45, 6), flat(GOLD, 0.6)),
    disc = new THREE.Mesh(geo('CircleGeometry', 2.1, 40), flat(GREEN, 0.16));
  for (const m of [ringA, ringB, disc]) {
    m.rotation.x = -Math.PI / 2;
    circle.add(m);
  }
  // 둘레를 도는 초록 보석 셋
  const orbit = group(inner, 0, 2.4, 0),
    gem = K.lit(GREEN, 1.2),
    gems = [0, 1, 2].map(() => K.part(orbit, gem, 0, 0, 0, 0.13, 0.2, 0.13, GEM, 0));
  const halo = new THREE.Mesh(ORB, flat(GREEN, 0));
  halo.scale.setScalar(2.3);
  halo.position.y = 2.3;
  inner.add(halo);
  let t = Math.random() * 10,
    cast = 0,
    daze = 0;
  return K.done((e, dt) => {
    const V = e.vis || {};
    t += dt;
    cast = damp(cast, V.cast ? 1 : 0, 6, dt);
    daze = damp(daze, V.daze ? 1 : 0, 8, dt);
    holder.position.y = 0.45 + Math.sin(t * 1.7) * 0.12 + cast * 0.55 - daze * 0.35;
    holder.rotation.z = Math.sin(t * 1.1) * 0.03 + daze * Math.sin(t * 9) * 0.12;
    holder.rotation.x = -cast * 0.1 + daze * 0.25;
    holder.scale.setScalar(1 + cast * 0.06 * Math.sin(t * 12));
    circle.rotation.y += dt * (0.5 + cast * 4);
    ringB.rotation.z -= dt * (1 + cast * 5);
    ringA.material.opacity = 0.55 + cast * 0.4;
    disc.material.opacity = 0.14 + cast * 0.3 + 0.04 * Math.sin(t * 3);
    circle.visible = e.dying === undefined;
    halo.material.opacity = cast * (0.16 + 0.06 * Math.sin(t * 14));
    orbit.position.y = 2.4 + holder.position.y;
    gems.forEach((m, i) => {
      const a = t * (1.2 + cast * 4) + (i * Math.PI * 2) / 3,
        r = 1.5 - cast * 0.3;
      m.position.set(Math.cos(a) * r, Math.sin(t * 2 + i) * 0.25, Math.sin(a) * r);
      m.rotation.y = a * 2;
    });
  });
}
