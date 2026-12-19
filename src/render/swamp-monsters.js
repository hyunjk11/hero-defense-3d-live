import * as THREE from 'three';
import { G } from '../core/state.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { grad, mk, shareGeo, toon } from './toon.js';
import { P, emit, ringFx } from './vfx.js';
import { dropBit } from './mob-bits.js';
import { bossTick } from './boss-glb.js';

const cache = {};
const geo = (k, fn) => (cache[k] ||= shareGeo(fn()));
const sphere = () => geo('sphere', () => new THREE.SphereGeometry(1, 14, 10));
const cone = () => geo('cone', () => new THREE.ConeGeometry(1, 1, 7));
const cylinder = () => geo('cylinder', () => new THREE.CylinderGeometry(1, 1, 1, 7));
const up = new THREE.Vector3(0, 1, 0);

// 독낭 두꺼비·갈대 재생술사 전용 모델 (2026-12-20, Meshy, 뼈대 없는 한 덩어리). 받기 전에 나온 개체는 조립 모형으로 있다가 받는 대로 바뀐다.
const GLB = { toad: { url: 'models/swamp_toad.glb' }, mender: { url: 'models/swamp_mender.glb' } };
function loadGlb(form) {
  const S = GLB[form];
  if (S.p) return;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  S.p = loader
    .loadAsync(S.url)
    .then(g => {
      g.scene.updateMatrixWorld(true);
      const parts = [];
      g.scene.traverse(o => {
        if (o.isMesh) parts.push([shareGeo(o.geometry), o.material.map || null, o.matrixWorld.clone()]);
      });
      S.model = { parts, box: new THREE.Box3().setFromObject(g.scene) };
    })
    .catch(e => {
      S.p = null;
      console.warn('swamp model', e);
    });
}

// Models are built independently of the skeleton/wolf/slime assets used in earlier chapters.
export function makeSwampEnemy(E) {
  const g = new THREE.Group(),
    inner = new THREE.Group();
  g.add(inner);
  const mats = [],
    material = (color, light = 0) => {
      const m = toon(color, { emissive: light, emissiveIntensity: 0.65 });
      m.userData.e = m.emissive.clone();
      mats.push(m);
      return m;
    };
  const skin = material(0x677b49),
    dark = material(0x293d37),
    pale = material(0xc5cb91),
    bark = material(0x6c4c37);
  const moss = material(0x809442),
    amber = material(0xe7b045, 0x68430a),
    teal = material(0x62d9b1, 0x1e9a71),
    eye = material(0xf6e7ad, 0x856a25);
  const part = (parent, m, x, y, z, sx, sy = sx, sz = sx, shape = sphere()) => {
    const p = mk(shape, m, x, y, z, parent, 0.018);
    p.scale.set(sx, sy, sz);
    return p;
  };
  const group = (parent, x, y, z) => {
    const p = new THREE.Group();
    p.position.set(x, y, z);
    parent.add(p);
    return p;
  };
  const bone = (parent, a, b, radius, mat = bark) => {
    const av = new THREE.Vector3(...a),
      bv = new THREE.Vector3(...b),
      delta = bv.sub(av);
    const p = part(
      parent,
      mat,
      ...av.addScaledVector(delta, 0.5).toArray(),
      radius,
      delta.length(),
      radius,
      cylinder(),
    );
    p.quaternion.setFromUnitVectors(up, delta.normalize());
    return p;
  };
  const eyes = (parent, width, y, z, r = 0.09) => {
    for (const side of [-1, 1]) {
      part(parent, dark, side * width, y, z, r * 1.45, r * 1.15, r * 0.7);
      part(parent, eye, side * width, y, z + r * 0.6, r * 0.72, r * 0.8, r * 0.45);
    }
  };
  const legs = [],
    antennae = [],
    sacs = [],
    shells = [],
    tails = [];
  let head, jaw, heart, staff, wings, bloom, belly, lampGlow;
  const heartRibs = [];
  const limb = (side, z, wide = 0.7, mat = skin) => {
    const p = group(inner, side * wide, 0.62, z);
    legs.push(p);
    bone(p, [0, 0, 0], [side * 0.35, -0.25, -0.12], 0.12, mat);
    bone(p, [side * 0.35, -0.25, -0.12], [side * 0.49, -0.57, 0.05], 0.07, mat);
    part(p, pale, side * 0.5, -0.58, 0.14, 0.17, 0.055, 0.2);
    return p;
  };
  if (E.form === 'newt' || E.form === 'larva') {
    part(inner, skin, 0, 0.6, -0.12, 0.37, 0.29, 0.85);
    head = group(inner, 0, 0.7, 0.7);
    part(head, skin, 0, 0, 0.13, 0.36, 0.21, 0.44);
    eyes(head, 0.23, 0.14, 0.41, 0.07);
    jaw = part(head, pale, 0, -0.16, 0.22, 0.31, 0.045, 0.34);
    for (const side of [-1, 1]) for (const z of [-0.55, 0.35]) limb(side, z, 0.29);
    let tail = group(inner, 0, 0.57, -0.8);
    for (let i = 0; i < 4; i++) {
      const p = group(tail, 0, 0, -0.25);
      part(p, skin, 0, 0, -0.2, 0.21 - i * 0.04, 0.15 - i * 0.025, 0.35);
      tails.push(p);
      tail = p;
    }
    for (let i = 0; i < 6; i++) part(inner, amber, 0, 0.9, 0.42 - i * 0.21, 0.09, 0.16, 0.12, cone());
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) part(inner, teal, side * 0.3, 0.72, 0.4 - i * 0.3, 0.045);
    if (E.form === 'larva') {
      skin.color.setHex(0xc3aa58);
      legs.forEach(l => l.scale.setScalar(0.65));
    }
  } else if (E.form === 'toad') {
    part(inner, skin, 0, 0.78, -0.12, 0.68, 0.57, 0.72);
    head = group(inner, 0, 0.95, 0.43);
    part(head, skin, 0, 0, 0.1, 0.65, 0.29, 0.45);
    jaw = part(head, pale, 0, -0.22, 0.22, 0.58, 0.1, 0.37);
    const wart = material(0x9a62cf),
      sac = part(head, material(0xf4ee3a, 0x7d7a08), 0, -0.36, 0.34, 0.46, 0.3, 0.4);
    sacs.push(sac);
    for (const side of [-1, 1]) {
      part(head, skin, side * 0.43, 0.24, 0.15, 0.22, 0.23, 0.2);
      if (side === 1) eyes(head, 0.43, 0.3, 0.32, 0.1);
      limb(side, 0.38, 0.45);
      const rear = limb(side, -0.55, 0.51);
      part(rear, skin, side * 0.08, -0.03, -0.08, 0.29, 0.28, 0.37);
      for (let i = 0; i < 3; i++)
        part(inner, wart, side * (0.27 + i * 0.11), 1.19 - i * 0.1, -0.1 - i * 0.18, 0.15, 0.12, 0.17);
    }
    for (let i = 0; i < 4; i++)
      part(inner, wart, i % 2 ? -0.25 : 0.25, 1.27, -0.38 + Math.floor(i / 2) * 0.4, 0.14, 0.12, 0.14);
  } else if (E.form === 'beetle') {
    part(inner, dark, 0, 0.7, -0.13, 0.6, 0.4, 0.85);
    for (const side of [-1, 1]) {
      const shell = part(inner, skin, side * 0.27, 0.99, -0.15, 0.37, 0.42, 0.84);
      shell.userData.side = side;
      shell.rotation.z = -side * 0.17;
      shells.push(shell);
      for (let i = 0; i < 3; i++) limb(side, 0.45 - i * 0.6, 0.49, bark);
      for (let i = 0; i < 3; i++) {
        const p = part(shell, moss, 0, 0.86, -0.5 + i * 0.5, 0.55, 0.13, 0.22);
        p.rotation.y = side * 0.3;
      }
    }
    head = group(inner, 0, 0.74, 0.85);
    part(head, bark, 0, 0, 0, 0.35, 0.3, 0.35);
    eyes(head, 0.21, 0.1, 0.28, 0.07);
    for (const side of [-1, 1]) {
      const fang = part(head, pale, side * 0.28, -0.06, 0.4, 0.11, 0.48, 0.11, cone());
      fang.rotation.set(Math.PI / 2, 0, side * 0.3);
    }
    belly = part(inner, material(0xff8fb0, 0x5a1c30), 0, 1.02, -0.2, 0.34, 0.3, 0.7); // vulnerable abdomen is revealed when the paired shell breaks
  } else if (E.form === 'mender') {
    const robe = part(inner, moss, 0, 1.06, 0, 0.55, 1.2, 0.45, cone());
    robe.rotation.z = 0.08;
    for (const side of [-1, 1]) {
      const p = group(inner, side * 0.24, 0.65, 0);
      legs.push(p);
      bone(p, [0, 0, 0], [side * 0.13, -0.6, 0.12], 0.09);
    }
    head = group(inner, 0, 1.93, 0.08);
    part(head, bark, 0, 0, 0, 0.34, 0.38, 0.23);
    part(head, pale, 0, 0.02, 0.19, 0.28, 0.3, 0.05);
    eyes(head, 0.14, 0.08, 0.25, 0.06);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * 6.28;
      const p = part(
        head,
        moss,
        Math.cos(a) * 0.32,
        0.28,
        Math.sin(a) * 0.25,
        0.07,
        0.7 + (i % 3) * 0.13,
        0.05,
        cone(),
      );
      p.rotation.z = -Math.cos(a) * 0.3;
    }
    staff = group(inner, 0.63, 0.4, 0.14);
    bone(staff, [0, -0.3, 0], [0.05, 1.7, 0], 0.06);
    bone(staff, [0.05, 1.7, 0], [-0.18, 1.9, 0.02], 0.065);
    bone(staff, [-0.18, 1.9, 0.02], [-0.36, 1.65, 0.02], 0.06);
    bloom = part(staff, teal, -0.3, 1.37, 0.02, 0.19, 0.26, 0.19);
    sacs.push(bloom);
    for (const side of [-1, 1]) {
      bone(inner, [side * 0.32, 1.5, 0], [side * 0.65, 1.03, 0.15], 0.09);
    }
    part(inner, amber, -0.42, 1.0, 0.18, 0.16, 0.2, 0.14);
  } else if (E.form === 'moth') {
    part(inner, dark, 0, 0, 0, 0.16, 0.24, 0.54);
    part(inner, moss, 0, -0.02, -0.43, 0.2, 0.2, 0.38);
    head = group(inner, 0, 0.08, 0.48);
    part(head, pale, 0, 0, 0, 0.22);
    eyes(head, 0.12, 0.05, 0.18, 0.07);
    const glowPink = material(0xff9be0, 0xa02c80);
    wings = [-1, 1].map(side => {
      const p = group(inner, side * 0.13, 0.05, 0.12);
      const wingGeo = geo('moth-wing', () => {
        const s = new THREE.Shape();
        s.moveTo(0, 0);
        s.bezierCurveTo(0.4, 0.6, 1.4, 0.7, 1.32, -0.2);
        s.bezierCurveTo(1.18, -0.68, 0.55, -0.9, 0, 0);
        return new THREE.ShapeGeometry(s, 10);
      });
      const wing = new THREE.Mesh(wingGeo, material(0xd58be0));
      wing.material.side = THREE.DoubleSide;
      wing.rotation.x = -Math.PI / 2;
      wing.scale.x = side;
      p.add(wing);
      const rear = wing.clone();
      rear.material = material(0x8a63c9);
      rear.position.z = -0.42;
      rear.scale.multiplyScalar(0.68);
      rear.rotation.z = side * 0.25;
      p.add(rear);
      part(p, pale, side * 0.84, 0.02, -0.06, 0.33, 0.016, 0.36);
      part(p, dark, side * 0.84, 0.035, -0.06, 0.25, 0.018, 0.28);
      part(p, glowPink, side * 0.84, 0.05, -0.06, 0.13, 0.022, 0.15);
      for (let i = 0; i < 3; i++)
        bone(p, [0, 0.025, 0], [side * (1.08 - i * 0.23), 0.025, -0.4 + i * 0.28], 0.015, pale);
      return p;
    });
    for (const side of [-1, 1]) {
      const p = group(head, side * 0.13, 0.15, 0);
      bone(p, [0, 0, 0], [side * 0.15, 0.3, 0.15], 0.025, bark);
      part(p, glowPink, side * 0.15, 0.32, 0.15, 0.06);
      antennae.push(p);
    }
    sacs.push(part(inner, amber, 0, -0.2, -0.35, 0.13, 0.17, 0.22));
  } else {
    // Heartwood: hollow trunk, exposed beating heart, root claws and shelf fungi.
    part(inner, dark, 0, 1.9, 0, 0.82, 1.38, 0.72);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.28;
      if (Math.cos(a) > 0.7) continue;
      const p = part(
        inner,
        bark,
        Math.sin(a) * 0.75,
        1.94,
        Math.cos(a) * 0.62,
        0.22,
        2.8 + (i % 3) * 0.16,
        0.24,
        cylinder(),
      );
      p.rotation.z = Math.sin(a) * 0.1;
      shells.push(p);
    }
    heart = part(inner, amber, 0, 1.88, 0.68, 0.42, 0.64, 0.23);
    sacs.push(heart);
    for (const side of [-1, 1]) {
      const rib = group(inner, side * 0.63, 1.3, 0.65);
      heartRibs.push({ rib, side });
      bone(rib, [0, 0, 0], [-side * 0.45, 0.55, 0.2], 0.12);
      bone(rib, [-side * 0.45, 0.55, 0.2], [-side * 0.15, 1.15, 0], 0.1);
      bone(inner, [side * 0.6, 2.6, -0.15], [side * 1.1, 3.2, -0.5], 0.1);
      bone(inner, [side * 1.1, 3.2, -0.5], [side * 1.45, 3.35, -0.65], 0.05);
    }
    for (const side of [-1, 1]) {
      const p = group(inner, side * 0.61, 1.12, 0.12);
      legs.push(p);
      bone(p, [0, 0, 0], [side * 0.68, -0.35, 0.2], 0.2);
      bone(p, [side * 0.68, -0.35, 0.2], [side * 0.9, -1.05, 0.65], 0.14);
      for (let i = 0; i < 3; i++)
        bone(p, [side * 0.9, -1.05, 0.65], [side * (1.1 + i * 0.14), -1.08, 0.92 - i * 0.15], 0.075);
      const arm = group(inner, side * 0.77, 2.53, -0.1);
      antennae.push(arm);
      bone(arm, [0, 0, 0], [side * 0.74, -0.3, 0.2], 0.19);
      bone(arm, [side * 0.74, -0.3, 0.2], [side * 0.92, -1.13, 0.45], 0.14);
      for (let i = 0; i < 3; i++) bone(arm, [side * 0.92, -1.13, 0.45], [side * (1 + i * 0.16), -1.42, 0.7], 0.06);
      bone(inner, [side * 0.4, 3, 0], [side * 0.78, 3.76, -0.2], 0.13);
      bone(inner, [side * 0.78, 3.76, -0.2], [side * 1.08, 3.93, -0.17], 0.07);
      for (let i = 0; i < 3; i++) {
        const cap = part(inner, moss, side * 0.8, 1.2 + i * 0.6, -0.15, 0.46 - i * 0.07, 0.13, 0.4);
        cap.rotation.z = side * -0.12;
      }
    }
    head = group(inner, 0, 2.95, 0.46);
    part(head, bark, 0, 0.05, 0, 0.52, 0.4, 0.25);
    eyes(head, 0.25, 0.08, 0.24, 0.11);
    jaw = part(head, dark, 0, -0.2, 0.21, 0.33, 0.09, 0.08);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * 6.28;
      sacs.push(
        part(inner, amber, Math.sin(a) * 0.67, 2.65 + (i % 2) * 0.4, -0.38 + Math.cos(a) * 0.4, 0.22, 0.3, 0.22),
      );
    }
    for (let i = 0; i < 4; i++)
      bone(
        inner,
        [Math.sin(i * 1.7) * 0.6, 0.6, -0.2],
        [Math.sin(i * 1.7) * 1.4, 0.04, -0.7 - Math.cos(i) * 0.4],
        0.12,
      );
  }
  inner.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(inner),
    height = Math.max(0.1, bounds.max.y - bounds.min.y),
    scale = E.h / height;
  inner.scale.setScalar(scale);
  // ---- 개성 (2026-12-19): 종마다 고유 색 + 멀리서 보이는 포인트. 높이를 잰 뒤에 붙여 몸 크기는 그대로 ----
  if (E.form === 'newt') {
    skin.color.setHex(0x25b592);
    const stripe = material(0x17485a),
      glowTip = material(0x8ffcff, 0x2fd6e6);
    for (let i = 0; i < 4; i++) {
      const z = 0.4 - i * 0.3,
        k = Math.sqrt(Math.max(0.1, 1 - ((z + 0.12) / 0.85) ** 2));
      part(inner, stripe, 0, 0.63, z, 0.39 * k, 0.28 * k, 0.06);
    }
    const claw = part(tails[3], glowTip, 0, 0.02, -0.62, 0.1, 0.5, 0.1, cone());
    claw.rotation.x = -Math.PI / 2;
    part(tails[3], glowTip, 0, 0.02, -0.38, 0.12);
  } else if (E.form === 'toad') {
    skin.color.setHex(0x4e8a4a);
  } else if (E.form === 'beetle') {
    skin.color.setHex(0x4f9a3e);
    moss.color.setHex(0x9fd060);
    const cap = material(0xe2483d),
      petal = material(0xff9ed0);
    for (const side of [-1, 1]) {
      const deco = group(inner, 0, 0, 0);
      deco.userData.side = side;
      shells.push(deco);
      for (const [x, y, z, r] of [
        [0.3, 1.4, 0.22, 1],
        [0.2, 1.4, -0.6, 0.75],
      ]) {
        part(deco, pale, side * x, y + 0.07 * r, z, 0.045 * r, 0.16 * r, 0.045 * r, cylinder());
        part(deco, cap, side * x, y + 0.17 * r, z, 0.15 * r, 0.1 * r, 0.15 * r);
        part(deco, pale, side * x + 0.06 * r, y + 0.23 * r, z + 0.05 * r, 0.035 * r);
      }
      for (let i = 0; i < 5; i++)
        part(
          deco,
          petal,
          side * 0.38 + Math.cos(i * 1.257) * 0.08,
          1.37,
          -0.2 + Math.sin(i * 1.257) * 0.08,
          0.06,
          0.03,
          0.06,
        );
      part(deco, amber, side * 0.38, 1.39, -0.2, 0.045);
    }
  } else if (E.form === 'mender') {
    const straw = material(0xe0c65a);
    part(head, straw, 0, 0.5, 0, 0.74, 0.36, 0.74, cone());
    part(head, straw, 0, 0.33, 0, 0.8, 0.03, 0.8, cylinder());
    bloom.material = material(0x7dffd9, 0x2fd6a8);
    bloom.scale.multiplyScalar(1.5);
    lampGlow = new THREE.Mesh(
      sphere(),
      new THREE.MeshBasicMaterial({
        color: 0x7dffd9,
        transparent: true,
        opacity: 0.2,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    lampGlow.scale.setScalar(1.5);
    bloom.add(lampGlow);
  }
  if (E.fly) inner.position.y = 3;
  const baselineY = E.fly ? 3 : -bounds.min.y * scale,
    sacScales = sacs.map(s => s.scale.clone());
  inner.position.y = baselineY;
  const m = {
    g,
    inner,
    mats,
    head,
    wings,
    legs,
    shells,
    heart,
    mixer: null,
    acts: null,
    proc: 'swamp',
    form: E.form,
    ph: 0,
    v: 0,
    seed: Math.random() * 6,
  };
  const staffY = staff ? staff.position.y : 0;
  // ---- 보스 개성 (2026-12-20) ----
  let crown, heartCore, antlers;
  const pods = [],
    strands = [];
  if (E.form === 'heartwood') {
    bark.color.setHex(0x4d3145);
    moss.color.setHex(0x8fd04a);
    const leaf = material(0x7a44a8),
      leaf2 = material(0x9a5fd0),
      glow = material(0xd8ff5a, 0xa8e020),
      ember = material(0xff6a2a, 0xff4a10);
    crown = group(inner, 0, 3.75, -0.2);
    for (const [x, y, z, r] of [
      [0, 0.25, 0, 0.95],
      [-0.85, 0, 0.1, 0.7],
      [0.85, 0.05, -0.05, 0.72],
      [-0.35, 0.1, -0.7, 0.66],
      [0.4, -0.05, 0.6, 0.6],
      [1.35, -0.35, -0.5, 0.45],
      [-1.4, -0.3, -0.45, 0.48],
    ])
      part(crown, x * z > 0 ? leaf2 : leaf, x, y, z, r, r * 0.62, r);
    for (const [x, y, z] of [
      [-0.9, -0.55, 0.45],
      [0.95, -0.5, 0.35],
      [0.1, -0.5, -0.9],
      [-1.4, -0.75, -0.4],
      [1.35, -0.8, -0.45],
    ]) {
      const pod = group(crown, x, y, z);
      part(pod, bark, 0, 0.18, 0, 0.025, 0.36, 0.025, cylinder());
      part(pod, glow, 0, -0.08, 0, 0.2, 0.26, 0.2);
      pods.push(pod);
    }
    heartCore = part(inner, glow, 0, 1.88, 0.74, 0.3, 0.46, 0.16);
    for (const side of [-1, 1]) part(head, ember, side * 0.25, 0.08, 0.3, 0.075, 0.085, 0.04);
    antennae.forEach((arm, i) => {
      const side = i ? 1 : -1;
      for (let k = 0; k < 3; k++) {
        const st = group(arm, side * (0.25 + k * 0.28), -0.2 - k * 0.3, 0.2);
        part(st, moss, 0, -0.3, 0, 0.035, 0.6 - k * 0.1, 0.035, cylinder());
        strands.push(st);
      }
    });
  } else if (E.form === 'larva') {
    // 거목의 포자낭에서 나온 벌레: 등에 빛나는 포자낭
    skin.color.setHex(0xe6d98a);
    const pod = group(inner, 0, 0.95, -0.2);
    part(pod, material(0xd8ff5a, 0xa8e020), 0, 0.05, 0, 0.3, 0.26, 0.36);
    pods.push(pod);
  } else if (E.form === 'beetle' && E.boss) {
    // 수문장: 나뭇가지 뿔에 등불 버섯이 매달려 있다
    const glow = material(0xfff09a, 0xe0b020);
    antlers = group(head, 0, 0.12, 0);
    for (const side of [-1, 1]) {
      bone(antlers, [side * 0.14, 0, 0], [side * 0.5, 0.55, 0.1], 0.07);
      bone(antlers, [side * 0.5, 0.55, 0.1], [side * 0.42, 1.0, 0.25], 0.05);
      bone(antlers, [side * 0.5, 0.55, 0.1], [side * 0.85, 0.8, 0.05], 0.045);
      const pod = group(antlers, side * 0.85, 0.8, 0.05);
      part(pod, bark, 0, -0.12, 0, 0.02, 0.24, 0.02, cylinder());
      part(pod, glow, 0, -0.3, 0, 0.13, 0.16, 0.13);
      pods.push(pod);
    }
    part(antlers, moss, 0, 0.14, -0.05, 0.3, 0.1, 0.26);
  }
  const useGlb = () => {
    const md = GLB[E.form]?.model;
    if (!md || m.glb) return;
    for (const c of inner.children) c.visible = false;
    const k = height / (md.box.max.y - md.box.min.y),
      body = new THREE.Group();
    for (const [ge, map, mx] of md.parts) {
      const mt = new THREE.MeshToonMaterial({ color: 0xffffff, map, gradientMap: grad });
      mt.userData.e = mt.emissive.clone();
      mats.push(mt);
      const mesh = new THREE.Mesh(ge, mt);
      mesh.applyMatrix4(mx);
      mesh.castShadow = true;
      body.add(mesh);
    }
    body.scale.setScalar(k);
    body.position.set(
      (-(md.box.min.x + md.box.max.x) / 2) * k,
      bounds.min.y - md.box.min.y * k,
      (-(md.box.min.z + md.box.max.z) / 2) * k,
    );
    inner.add(body);
    m.glb = body;
    m.glbK = k;
    m.glbY = body.position.y;
    const top = bounds.min.y + height,
      front = ((md.box.max.z - md.box.min.z) / 2) * k;
    if (E.form === 'toad') {
      const sac = part(inner, material(0xf4ee3a, 0x7d7a08), 0, bounds.min.y + height * 0.5, front * 0.72, 1, 1, 1);
      sac.scale.set(height * 0.2, height * 0.15, height * 0.16);
      sacs.length = 0;
      sacs.push(sac);
      sacScales.length = 0;
      sacScales.push(sac.scale.clone());
    } else {
      // 등불을 삿갓 꼭대기 위에 달아, 위에서 내려다봐도 보이게
      const hook = group(inner, 0, top, 0);
      bone(hook, [0, -0.05, 0], [0, 0.3, 0], 0.03);
      inner.add(bloom);
      bloom.visible = true;
      m.lampY = top + 0.45;
      bloom.position.set(0, m.lampY, 0);
      bloom.scale.multiplyScalar(0.7);
      sacScales[sacs.indexOf(bloom)].copy(bloom.scale);
    }
  };
  if (GLB[E.form]) {
    loadGlb(E.form);
    useGlb();
  }
  if (E.form === 'beetle') m.iceParts = shells;
  const shed = () => {
    m.shed = true;
    for (const s of shells) dropBit(s, { vx: (s.userData.side || 0) * 2.6, vy: 4.2, vz: -0.8, life: 1.7 });
  };
  const cutTail = () => {
    m.cut = true;
    dropBit(tails[1], { mode: 'wiggle', vx: 0, vz: 0, vy: 2.6, life: 3.2, ground: 0.16 });
  };
  m.anim = (e, dt) => {
    if (bossTick(m, e, dt, g, inner, mats, 'swamp')) return;
    const last = (m.last ||= e.g.position.clone()),
      speed = dt ? Math.min(8, e.g.position.distanceTo(last) / dt) : 0;
    last.copy(e.g.position);
    m.v += (speed - m.v) * Math.min(1, dt * 8);
    if (GLB[E.form] && !m.glb) useGlb();
    const frantic = E.form === 'beetle' && e.cracked;
    m.ph += dt * (2.5 + m.v * 3) * (frantic ? 2.2 : 1);
    if (e.dying !== undefined) {
      const d = Math.min(1, (E.fly ? 0.7 - e.dying : 1.6 - e.dying) / 0.6);
      inner.rotation.z = d * (E.form === 'heartwood' ? 0.4 : 1.2);
      inner.scale.y = scale * (1 - d * 0.35);
      sacs.forEach(s => (s.visible = d < 0.65));
      if (!m.gone) {
        m.gone = true;
        const q = e.g.position;
        if (E.form === 'toad') {
          sacs.forEach(s => (s.visible = false));
          emit(P, q.x, E.h * 0.6, q.z, 26, 0xf4ee3a, 5, 0.7, -9, 0.8);
          ringFx(q, 1.3, 0xf4ee3a, 0.4);
        } else if (E.form === 'moth') wings.forEach(w => dropBit(w, { mode: 'leaf', life: 2.4, ground: 0.15 }));
        else if (E.form === 'heartwood') {
          emit(P, q.x, E.h * 0.35, q.z, 40, 0xd8ff5a, 7, 0.9, -8, 1);
          ringFx(q, 2.6, 0xd8ff5a, 0.6);
          heartCore.visible = false;
          [...crown.children].forEach(c => dropBit(c, { mode: 'leaf', life: 2.8, ground: 0.2 }));
        } else if (E.form === 'beetle' && !m.shed) shed();
        if (antlers) dropBit(antlers, { mode: 'fall', life: 2.2, vy: 3, ground: 0.2 });
        else if (E.form === 'newt' && !m.cut) cutTail();
      }
      if (E.form === 'toad') sacs.forEach(s => (s.visible = false));
      return;
    }
    if (E.form === 'newt' && !m.cut && e.flash > 0) cutTail();
    if (frantic && !m.shed) shed();
    const casting = e.swampCast,
      f = casting ? Math.max(0, 1 - casting.t / casting.windup) : 0;
    const a = Math.min(1, m.v / 2),
      attack = e.digging || (e.atkCd > 0.55 && m.v < 0.4);
    legs.forEach((l, i) => {
      l.rotation.x = Math.sin(m.ph + (i % 2) * Math.PI) * a * 0.48 + (attack && i < 2 ? Math.sin(G.t * 14) * 0.25 : 0);
    });
    tails.forEach((p, i) => {
      p.rotation.y = Math.sin(m.ph * 0.7 - i * 0.7) * (0.15 + a * (E.form === 'newt' ? 0.4 : 0.15));
    });
    inner.rotation.y = E.form === 'newt' ? Math.sin(m.ph * 0.7) * a * 0.3 : 0;
    inner.rotation.z = frantic ? Math.sin(G.t * 23) * 0.1 : 0;
    if (belly) belly.scale.set(0.34, 0.3 + (frantic ? Math.sin(G.t * 16) * 0.05 : 0), 0.7);
    if (!E.fly) inner.position.y = baselineY + Math.abs(Math.sin(m.ph)) * a * 0.07 * scale;
    inner.rotation.x = e.flash > 0 ? -0.13 : attack ? 0.1 + Math.sin(G.t * 13) * 0.07 : casting ? -0.12 * f : 0;
    if (head) head.rotation.x = attack ? Math.sin(G.t * 13) * 0.16 : -f * 0.23;
    if (jaw) jaw.rotation.x = f * 0.5 + (attack ? Math.max(0, Math.sin(G.t * 13)) * 0.3 : 0);
    const toad = E.form === 'toad',
      croak = toad && !casting ? Math.max(0, Math.sin(G.t * 2.4 + m.seed)) ** 6 * 0.4 : 0;
    if (E.form === 'mender') {
      if (m.wasCast && !casting && m.wasF < 0.93) m.sag = 1.4;
      m.wasCast = casting?.kind === 'mend';
      m.wasF = f;
      if (m.sag > 0) m.sag -= dt;
    }
    const sag = m.sag > 0 ? Math.min(1, m.sag / 0.3) : 0;
    if (m.glb) {
      const sq = Math.sin(m.ph * (toad ? 1 : 2)) * a * (toad ? 0.09 : 0.035) + croak * 0.06 - f * (toad ? 0.08 : 0);
      m.glb.scale.set(m.glbK * (1 + sq), m.glbK * (1 - sq), m.glbK * (1 + sq));
      m.glb.rotation.z = toad ? 0 : Math.sin(m.ph) * a * 0.07;
      if (toad) inner.position.y = baselineY + Math.max(0, Math.sin(m.ph)) * a * 0.22 * scale;
      if (m.lampY) bloom.position.y = m.lampY + f * 0.5 + Math.sin(G.t * 2.6 + m.seed) * 0.05 - sag * 0.35;
    }
    if (E.form === 'mender') {
      inner.scale.y = scale * (1 - sag * 0.22);
      if (head) head.rotation.x = sag ? 0.45 * sag : -f * 0.23;
      staff.position.y = staffY + f * 0.55;
      if (!e.flash) bloom.material.emissiveIntensity = sag ? 0 : 1.1 + f * 2.2 + Math.sin(G.t * 4) * 0.15;
      lampGlow.visible = !sag;
      lampGlow.scale.setScalar(1.5 + f * 1.3);
    }
    if (E.form === 'moth' && Math.random() < dt * 7)
      emit(P, e.g.position.x, inner.position.y - 0.1, e.g.position.z, 1, 0xf0b8ff, 0.5, 0.9, -1.6, 0.6);
    sacs.forEach((s, i) =>
      s.scale
        .copy(sacScales[i])
        .multiplyScalar(
          1 + f * (toad ? 1.15 : 0.42) + croak + Math.sin(G.t * (e.swampRuptured ? 7 : 3) + i) * 0.045 - sag * 0.35,
        ),
    );
    antennae.forEach((p, i) => {
      p.rotation.x = casting ? -f * 0.55 : Math.sin(m.ph + i) * 0.08;
    });
    if (staff) staff.rotation.z = -0.08 - f * 0.45;
    if (bloom && casting) bloom.rotation.y += dt * 5;
    if (heart) {
      heart.material.color.setHex(e.swampRuptured ? 0xf5cf6c : 0xd08c2a);
      if (!e.flash) heart.material.emissiveIntensity = e.swampRuptured ? 1.4 : 0.65;
    }
    if (pods.length) {
      pods.forEach((pod, i) => {
        pod.rotation.z = Math.sin(G.t * 2.2 + i * 1.7) * (0.18 + a * 0.3);
        pod.scale.setScalar(1 + Math.sin(G.t * 3 + i) * 0.1 + f * 0.5);
      });
      if (antlers && a > 0.3 && Math.random() < dt * 5)
        emit(P, e.g.position.x, 0.15, e.g.position.z, 2, 0x9a8a6a, 1.4, 0.5, -1, 0.5);
    }
    if (E.form === 'heartwood') {
      const rupt = e.swampRuptured ? 1 : 0,
        beat = Math.max(0, Math.sin(G.t * (rupt ? 11 : 3.2))) ** 3;
      heartCore.scale.set(0.3 * (1 + beat * 0.3), 0.46 * (1 + beat * 0.22), 0.16 + beat * 0.12 + rupt * 0.1);
      crown.rotation.z = Math.sin(G.t * 1.1) * 0.04 + Math.sin(m.ph) * a * 0.06;
      crown.rotation.x = -f * 0.22;
      strands.forEach((st, i) => (st.rotation.z = Math.sin(G.t * 1.8 + i) * 0.2 + Math.sin(m.ph + i) * a * 0.3));
      const q = e.g.position;
      if (Math.random() < dt * (3 + f * 26 + rupt * 8))
        emit(
          P,
          q.x + (Math.random() - 0.5) * 2.2,
          E.h * 0.82,
          q.z + (Math.random() - 0.5) * 2.2,
          1,
          0xd8ff5a,
          0.5,
          1.4,
          1.6,
          0.3,
        );
      if (rupt && !m.burst) {
        m.burst = true;
        ringFx(q, 2, 0xd8ff5a, 0.45);
        emit(P, q.x, E.h * 0.4, q.z, 22, 0xd8ff5a, 6, 0.6, -6, 0.6);
      }
      if (!rupt) m.burst = false;
      const opening = e.swampRuptured ? 1 : casting?.kind === 'rupture' ? f : 0;
      for (const { rib, side } of heartRibs) rib.rotation.y = side * opening * 1.25;
    }
  };
  return m;
}
