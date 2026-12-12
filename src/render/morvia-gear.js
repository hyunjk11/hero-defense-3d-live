import * as THREE from 'three';
import { mk, toon, shareGeo, disposeOwned } from './toon.js';
const orb = shareGeo(new THREE.SphereGeometry(1, 10, 8)),
  box = shareGeo(new THREE.BoxGeometry(1, 1, 1)),
  tooth = shareGeo(new THREE.ConeGeometry(1, 1, 5));
export function updateMorviaGear(ch, items) {
  const selected = items.filter(it => it.set === 'morvia'),
    signature = selected.map(it => `${it.s}:${it.h}:${it.id}`).join('|');
  if (ch.morviaGearSignature === signature) return;
  for (const n of ch.morviaGearNodes || []) {
    n.removeFromParent();
    disposeOwned(n);
  }
  ch.mats = ch.mats.filter(m => !m.userData.morviaGear);
  ch.morviaGearNodes = [];
  ch.morviaGearSignature = signature;
  if (!selected.length) return;
  const mat = (color, emissive = 0) => {
    const m = toon(color, { emissive, emissiveIntensity: 0.5 });
    m.userData.e = m.emissive.clone();
    m.userData.morviaGear = true;
    ch.mats.push(m);
    return m;
  };
  const bone = mat(0xd8cddd),
    dark = mat(0x44304f),
    violet = mat(0x9c6cbf),
    soul = mat(0x9bf1d7, 0x347d69);
  const add = (g, m, x, y, z, sx, sy = sx, sz = sx, geo = orb) => {
    const n = mk(geo, m, x, y, z, g, 0.01);
    n.scale.set(sx, sy, sz);
    return n;
  };
  function mount(names, offset, tip = false) {
    const target = tip && ch.tip ? ch.tip : names.map(n => ch.root.getObjectByName(n)).find(Boolean);
    if (!target) return null;
    ch.root.updateMatrixWorld(true);
    const scale = target.getWorldScale(new THREE.Vector3()).x,
      q = target.getWorldQuaternion(new THREE.Quaternion()).invert(),
      g = new THREE.Group();
    g.quaternion.copy(q);
    g.scale.setScalar(0.65 / scale);
    g.position
      .set(...offset)
      .applyQuaternion(q)
      .multiplyScalar(1 / scale);
    target.add(g);
    ch.morviaGearNodes.push(g);
    return g;
  }
  function crown(g, size = 1) {
    add(g, violet, 0, 0, 0, 0.35 * size, 0.09 * size, 0.16 * size, box);
    for (let i = -1; i <= 1; i++)
      add(g, bone, i * 0.13 * size, 0.13 * size, 0, 0.06 * size, (i === 0 ? 0.31 : 0.22) * size, 0.06 * size, tooth);
    add(g, soul, 0, 0.04, 0.13 * size, 0.07 * size);
  }
  for (const it of selected) {
    if (it.s === 'armor')
      for (const side of [-1, 1]) {
        const g = mount(side < 0 ? ['LeftArm', 'LeftShoulder'] : ['RightArm', 'RightShoulder'], [side * 0.02, 0.04, 0]);
        if (!g) continue;
        add(g, dark, 0, 0, 0, 0.25, 0.16, 0.22);
        for (let i = 0; i < 3; i++)
          add(g, bone, side * (0.12 + i * 0.09), 0.09 - i * 0.06, 0, 0.06, 0.32, 0.09, tooth).rotation.z = -side * 0.7;
        add(g, soul, 0, 0.03, 0.18, 0.07);
      }
    else if (it.s === 'acc') {
      const g = mount(['Spine02', 'Spine2', 'Spine01', 'Spine', 'Chest'], [0, 0.03, 0.24]);
      if (g) crown(g, 0.8);
    } else if (it.h === 'mage') {
      const g = mount(['RightHand', 'handslotr'], [0, 0.05, 0], true);
      if (g) {
        crown(g, 1.1);
        add(g, soul, 0, 0.35, 0, 0.12, 0.24, 0.12);
      }
    } else if (it.h === 'archer') {
      const g = mount(['LeftHand', 'handslotl'], [0, 0.04, 0.02]);
      if (!g) continue;
      add(g, violet, 0, 0, 0, 0.1, 0.18, 0.1);
      for (const side of [-1, 1]) {
        add(g, bone, 0.1, side * 0.3, 0, 0.07, 0.5, 0.06, box).rotation.z = side * 0.4;
        add(g, bone, 0.12, side * 0.58, 0, 0.07, 0.26, 0.06, tooth).rotation.z = side < 0 ? Math.PI : 0.2;
      }
      add(g, soul, 0, 0, 0.1, 0.08);
    } else if (it.h === 'gunner' || it.h === 'fighter')
      for (const side of [-1, 1]) {
        const g = mount(side < 0 ? ['LeftHand', 'handslotl'] : ['RightHand', 'handslotr'], [0, 0.03, 0.03]);
        if (!g) continue;
        add(g, dark, 0, 0, 0, 0.13, 0.14, 0.13);
        if (it.h === 'gunner') {
          add(g, bone, 0, 0.09, 0.13, 0.17, 0.1, 0.34, box);
          add(g, soul, 0, 0.09, 0.32, 0.06);
          crown(g, 0.65);
        } else {
          for (let i = -1; i <= 1; i++) add(g, bone, i * 0.09, 0.19, 0.08, 0.045, 0.3, 0.05, tooth);
          add(g, soul, 0, 0, 0.14, 0.08);
        }
      }
    else {
      const g = mount(['RightHand', 'handslotr'], [0, 0.03, 0.02]);
      if (!g) continue;
      add(g, dark, 0, 0, 0, 0.09, 0.18, 0.09);
      crown(g, 0.8);
      add(g, bone, 0, 0.45, 0, 0.12, 0.65, 0.07, box);
      add(g, bone, 0, 0.87, 0, 0.12, 0.3, 0.07, tooth);
      add(g, violet, 0, 0.49, 0.07, 0.03, 0.52, 0.025, box);
    }
  }
}
