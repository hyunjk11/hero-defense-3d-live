// 적 보스 '실비아' 모델 (2026-12-18). 2026-12-20 다시 디자인: 왕좌에 앉은 뿔 달린 여왕.
// models/silvia_throne.glb (Meshy, 뼈대 없는 한 덩어리) 를 통째로 띄우고, 등 뒤 금빛 마법진·발밑 마법진·보석 고리는 코드로 그린다.
// 모델을 받기 전에 나타나면 간단한 대역 모형으로 서 있다가, 받는 대로 바뀐다.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { grad, shareGeo } from './toon.js';
import { CONE, GEM, ORB, damp, geo, kit } from './visitor-kit.js';

const TALL = 5.6,
  HEX = 0xb06aff,
  GREEN = 0x4ae08a,
  GOLD = 0xffd86a;
let loading = null,
  model = null; // { geos: [[geometry, map, matrix]], k, y }
export function preloadSilvia() {
  if (loading) return loading;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  loading = loader
    .loadAsync('models/silvia_throne.glb')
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
  // 발밑 마법진: 금빛 고리 셋 + 육각 별 + 초록 원판 (바닥에 붙어 있고 몸과 따로 돈다)
  const ring = (r0, r1, n, color, o) => {
    const m = new THREE.Mesh(geo('RingGeometry', r0, r1, n), flat(color, o));
    m.userData.o = o;
    return m;
  };
  const circle = group(K.g, 0, 0.14, 0),
    ringA = ring(2.75, 2.95, 56, GOLD, 0.7),
    ringB = ring(1.7, 1.8, 6, GOLD, 0.6),
    ringC = ring(2.2, 2.28, 3, GOLD, 0.55),
    ringD = ring(2.2, 2.28, 3, GOLD, 0.55),
    disc = new THREE.Mesh(geo('CircleGeometry', 2.75, 40), flat(GREEN, 0.16));
  ringD.rotation.z = Math.PI;
  for (const m of [ringA, ringB, ringC, ringD, disc]) {
    const h = new THREE.Group();
    h.rotation.x = -Math.PI / 2;
    h.add(m);
    circle.add(h);
  }
  // 등 뒤 마법진: 왕좌 뒤에 비스듬히 선 큰 금빛 문양. 주문을 외면 커지고 빨리 돌며 주문 색(저주 보라·축복 초록)으로 물든다
  const sigil = group(holder, 0, 4.3, -1.0),
    sigA = ring(2.55, 2.68, 64, GOLD, 0.75),
    sigB = ring(2.05, 2.1, 64, GOLD, 0.5),
    sigC = ring(2.3, 2.37, 3, GOLD, 0.6),
    sigD = ring(2.3, 2.37, 3, GOLD, 0.6),
    sigE = ring(2.8, 2.98, 12, GOLD, 0.35),
    sigF = ring(1.2, 1.25, 4, GOLD, 0.5),
    glow = new THREE.Mesh(geo('CircleGeometry', 2.55, 40), flat(GREEN, 0.06)),
    spin = [sigA, sigB, sigC, sigD, sigE, sigF];
  sigD.rotation.z = Math.PI;
  sigil.rotation.x = -0.42;
  for (const m of [...spin, glow]) sigil.add(m);
  // 왕좌 양옆에 떠 있는 초록 불꽃 보석 둘 + 둘레를 서로 반대로 도는 보석 고리 둘
  const orbit = group(inner, 0, 2.4, 0),
    gem = K.lit(GREEN, 1.4),
    gems = [0, 1, 2, 3, 4, 5].map(() => K.part(orbit, gem, 0, 0, 0, 0.12, 0.22, 0.12, GEM, 0)),
    flames = [-1, 1].map(k => K.part(holder, gem, k * 2.2, 3.4, -0.2, 0.26, 0.5, 0.26, GEM, 0));
  const halo = new THREE.Mesh(ORB, flat(GREEN, 0));
  halo.scale.setScalar(3.2);
  halo.position.y = 2.8;
  inner.add(halo);
  const tint = new THREE.Color(),
    gold = new THREE.Color(GOLD),
    cHex = new THREE.Color(HEX),
    cBoon = new THREE.Color(GREEN);
  let t = Math.random() * 10,
    cast = 0,
    daze = 0,
    side = 0;
  return K.done((e, dt) => {
    const V = e.vis || {};
    t += dt;
    cast = damp(cast, V.cast ? 1 : 0, 6, dt);
    daze = damp(daze, V.daze ? 1 : 0, 8, dt);
    if (V.cast) side = V.cast === 2 ? 2 : 1;
    if (e.hb && ready) e.hb.y = Math.max(e.hb.y, TALL + 1.5);
    holder.position.y = 0.55 + Math.sin(t * 1.3) * 0.14 + cast * 0.6 - daze * 0.4;
    holder.rotation.z = Math.sin(t * 0.9) * 0.025 + daze * Math.sin(t * 9) * 0.1;
    holder.rotation.x = -cast * 0.08 + daze * 0.22;
    holder.scale.setScalar(1 + cast * 0.05 * Math.sin(t * 12));
    circle.rotation.y += dt * (0.5 + cast * 4);
    ringB.rotation.z -= dt * (1 + cast * 5);
    ringC.rotation.z += dt * (0.4 + cast * 3);
    ringD.rotation.z += dt * (0.4 + cast * 3);
    ringA.material.opacity = 0.55 + cast * 0.4;
    disc.material.opacity = 0.14 + cast * 0.3 + 0.04 * Math.sin(t * 3);
    circle.visible = sigil.visible = e.dying === undefined;
    // 등 뒤 마법진
    tint.copy(gold).lerp(side === 2 ? cBoon : cHex, cast * 0.75);
    const pulse = 1 + cast * 0.22 + 0.03 * Math.sin(t * 2.2);
    sigil.scale.setScalar(pulse * (1 - daze * 0.25));
    sigA.rotation.z += dt * (0.25 + cast * 2.5);
    sigB.rotation.z -= dt * (0.4 + cast * 3);
    sigC.rotation.z -= dt * (0.3 + cast * 2);
    sigD.rotation.z -= dt * (0.3 + cast * 2);
    sigE.rotation.z += dt * (0.12 + cast * 1.2);
    sigF.rotation.z += dt * (0.8 + cast * 4);
    for (const m of spin) {
      m.material.color.copy(tint);
      m.material.opacity = m.userData.o * (0.75 + cast * 0.5 - daze * 0.5 + 0.08 * Math.sin(t * 3 + m.userData.o * 9));
    }
    glow.material.color.copy(side === 2 ? cBoon : cast > 0.05 ? cHex : cBoon);
    glow.material.opacity = 0.05 + cast * 0.22;
    halo.material.color.copy(side === 2 ? cBoon : cHex);
    halo.material.opacity = cast * (0.05 + 0.03 * Math.sin(t * 14));
    orbit.position.y = 2.6 + holder.position.y;
    gems.forEach((m, i) => {
      const dir = i % 2 ? -1 : 1,
        a = dir * t * (0.9 + cast * 4) + (i * Math.PI) / 3,
        r = (i % 2 ? 3.1 : 2.5) - cast * 0.5;
      m.position.set(Math.cos(a) * r, (i % 2 ? 0.9 : -0.6) + Math.sin(t * 2 + i) * 0.25, Math.sin(a) * r);
      m.rotation.y = a * 2;
    });
    flames.forEach((m, i) => {
      m.position.y = 3.4 + Math.sin(t * 2.4 + i * 2) * 0.22 + cast * 0.5;
      m.rotation.y = t * 2 * (i ? -1 : 1);
      m.scale.set(0.26 + cast * 0.1, 0.5 + cast * 0.25 + 0.06 * Math.sin(t * 7 + i), 0.26 + cast * 0.1);
    });
  });
}
