import * as THREE from 'three';
import { mk, shareGeo, toon, disposeOwned } from './toon.js';
const ball = shareGeo(new THREE.SphereGeometry(1, 12, 8)),
  fang = shareGeo(new THREE.ConeGeometry(1, 1, 6));
const ring = shareGeo(new THREE.TorusGeometry(0.14, 0.025, 5, 16));
// Bone-mounted set ornaments retain the heroes' existing animated weapons and attack origins.
export function updateSwampGear(ch, items) {
  const selected = items.filter(it => it.c === 5),
    signature = selected.map(it => `${it.s}:${it.g}:${it.id}`).join('|');
  if (ch.swampGearSignature === signature) return;
  for (const node of ch.swampGearNodes || []) {
    node.removeFromParent();
    disposeOwned(node);
  }
  ch.mats = ch.mats.filter(m => !m.userData.swampGear);
  ch.swampGearNodes = [];
  ch.swampGearSignature = signature;
  if (!selected.length) return;
  const mat = (color, emission = 0) => {
    const m = toon(color, { emissive: emission, emissiveIntensity: 0.65 });
    m.userData.e = m.emissive.clone();
    m.userData.swampGear = true;
    ch.mats.push(m);
    return m;
  };
  const moss = mat(0x859759),
    bone = mat(0xd2d8a1),
    jewel = mat(0xa4d978, 0x356b2c);
  const mount = (names, offset) => {
    const target = names.map(n => ch.root.getObjectByName(n)).find(Boolean);
    if (!target) return null;
    const g = new THREE.Group();
    ch.root.updateMatrixWorld(true);
    const scale = target.getWorldScale(new THREE.Vector3()).x;
    const q = target.getWorldQuaternion(new THREE.Quaternion()).invert();
    g.quaternion.copy(q);
    g.scale.setScalar(0.65 / scale);
    g.position
      .set(...offset)
      .applyQuaternion(q)
      .multiplyScalar(1 / scale);
    target.add(g);
    ch.swampGearNodes.push(g);
    return g;
  };
  const oval = (g, m, x, y, z, sx, sy, sz, geometry = ball) => {
    const p = mk(geometry, m, x, y, z, g, 0.012);
    p.scale.set(sx, sy, sz);
    return p;
  };
  for (const it of selected) {
    if (it.s === 'armor') {
      for (const [side, names] of [
        [-1, ['LeftArm', 'LeftShoulder']],
        [1, ['RightArm', 'RightShoulder']],
      ]) {
        const g = mount(names, [side * 0.03, 0.03, 0]);
        if (!g) continue;
        g.scale.multiplyScalar(0.8);
        oval(g, moss, 0, 0.03, 0, 0.26, 0.16, 0.3);
        oval(g, bone, side * 0.1, 0.12, 0.08, 0.17, 0.08, 0.23);
        if (it.g >= 2)
          for (let i = 0; i < 3; i++) {
            const p = oval(g, bone, side * 0.18, 0.18, -0.12 + i * 0.12, 0.045, 0.2, 0.045, fang);
            p.rotation.z = -side * 0.45;
          }
      }
    } else if (it.s === 'acc') {
      const g = mount(['Spine02', 'Spine2', 'Spine01', 'Spine1', 'Spine', 'Chest', 'chest'], [0, 0.1, 0.22]);
      if (!g) continue;
      const chain = mk(ring, bone, 0, 0.07, 0, g, 0);
      chain.scale.set(1, 1.2, 0.7);
      oval(g, moss, 0, -0.1, 0.01, 0.12, 0.17, 0.055);
      oval(g, jewel, 0, -0.1, 0.065, 0.08, 0.12, 0.025);
    } else {
      const names = it.h === 'archer' ? ['LeftHand', 'handslotl'] : ['RightHand', 'handslotr'];
      const g = mount(names, [0, 0.05, 0.04]);
      if (!g) continue;
      oval(g, moss, 0, 0.04, 0, 0.12, 0.18, 0.1);
      for (let i = 0; i < (it.g >= 3 ? 4 : 2); i++) {
        const p = oval(g, bone, (i % 2 ? 1 : -1) * 0.14, 0.1 + Math.floor(i / 2) * 0.16, 0, 0.045, 0.2, 0.045, fang);
        p.rotation.z = (i % 2 ? -1 : 1) * 0.65;
      }
      oval(g, jewel, 0, 0.22, 0.06, 0.07, it.h === 'mage' ? 0.18 : 0.09, 0.055);
    }
  }
}
