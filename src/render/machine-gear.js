import * as THREE from 'three';
import { mk, toon, shareGeo, disposeOwned } from './toon.js';
const box = shareGeo(new THREE.BoxGeometry(1, 1, 1)),
  rod = shareGeo(new THREE.CylinderGeometry(1, 1, 1, 8)),
  cone = shareGeo(new THREE.ConeGeometry(1, 1, 6)),
  ring = shareGeo(new THREE.TorusGeometry(0.19, 0.035, 6, 20)),
  orb = shareGeo(new THREE.SphereGeometry(1, 8, 6));
export function updateMachineGear(ch, items) {
  const chosen = items.filter(it => it.c === 8),
    sig = chosen.map(it => `${it.s}:${it.h}:${it.g}:${it.id}`).join('|');
  if (ch.machineGearSignature === sig) return;
  for (const n of ch.machineGearNodes || []) {
    n.removeFromParent();
    disposeOwned(n);
  }
  ch.mats = ch.mats.filter(m => !m.userData.machineGear);
  ch.machineGearNodes = [];
  ch.machineGearSignature = sig;
  if (!chosen.length) return;
  const material = (color, emissive = 0) => {
    const m = toon(color, { emissive, emissiveIntensity: 0.5 });
    m.userData.e = m.emissive.clone();
    m.userData.machineGear = true;
    ch.mats.push(m);
    return m;
  };
  const steel = material(0x4c6578),
    silver = material(0xc3cdd0),
    brass = material(0xc9914c),
    dark = material(0x21313d),
    core = material(0xffcc75, 0x984a1b);
  const add = (p, m, x, y, z, sx, sy = sx, sz = sx, geo = box) => {
    const n = mk(geo, m, x, y, z, p, 0.012);
    n.scale.set(sx, sy, sz);
    return n;
  };
  function mount(names, offset, tip = false) {
    const t = tip && ch.tip ? ch.tip : names.map(n => ch.root.getObjectByName(n)).find(Boolean);
    if (!t) return null;
    ch.root.updateMatrixWorld(true);
    const scale = t.getWorldScale(new THREE.Vector3()).x,
      q = t.getWorldQuaternion(new THREE.Quaternion()).invert(),
      g = new THREE.Group();
    g.quaternion.copy(q);
    g.scale.setScalar(0.65 / scale);
    g.position
      .set(...offset)
      .applyQuaternion(q)
      .multiplyScalar(1 / scale);
    t.add(g);
    ch.machineGearNodes.push(g);
    return g;
  }
  function cog(p, r = 0.19) {
    mk(ring, brass, 0, 0, 0, p, 0).scale.setScalar(r / 0.19);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4,
        n = add(p, brass, Math.sin(a) * r, Math.cos(a) * r, 0, 0.075, 0.075, 0.065);
      n.rotation.z = -a;
    }
    add(p, core, 0, 0, 0.04, r * 0.45, r * 0.45, 0.04, orb);
  }
  for (const it of chosen) {
    const detail = it.g >= 3 ? 3 : 1;
    if (it.s === 'armor') {
      for (const side of [-1, 1]) {
        const p = mount(side < 0 ? ['LeftArm', 'LeftShoulder'] : ['RightArm', 'RightShoulder'], [
          side * 0.02,
          0.04,
          -0.02,
        ]);
        if (!p) continue;
        add(p, steel, 0, 0, 0, 0.35, 0.22, 0.32);
        add(p, brass, 0, 0.12, 0, 0.38, 0.045, 0.35);
        for (let i = 0; i < detail + 1; i++) add(p, dark, side * 0.18, -0.03 + i * 0.06, 0.05, 0.025, 0.025, 0.23);
        add(p, silver, side * 0.21, -0.13, 0, 0.09, 0.18, 0.3);
      }
      const back = mount(['Spine02', 'Spine2', 'Spine', 'Chest'], [0, 0.05, -0.22]);
      if (back) {
        add(back, steel, 0, 0, 0, 0.44, 0.5, 0.18);
        for (const side of [-1, 1]) add(back, brass, side * 0.18, 0, -0.13, 0.06, 0.55, 0.06, rod);
        add(back, core, 0, 0, -0.12, 0.12, 0.18, 0.04, orb);
      }
    } else if (it.s === 'acc') {
      const p = mount(['Spine02', 'Spine2', 'Spine01', 'Spine', 'Chest'], [0, 0.03, 0.23]);
      if (!p) continue;
      add(p, dark, 0, -0.04, 0, 0.2, 0.25, 0.055);
      cog(p);
      add(p, silver, 0, 0.21, 0, 0.08, 0.1, 0.05);
      if (detail > 1) for (const side of [-1, 1]) add(p, brass, side * 0.22, 0, 0, 0.05, 0.25, 0.05, rod);
    } else if (it.h === 'mage') {
      const p = mount(['RightHand', 'handslotr'], [0, 0.04, 0], true);
      if (!p) continue;
      add(p, steel, 0, 0, 0, 0.09, 0.6, 0.09, rod);
      for (let i = 0; i < detail + 2; i++) {
        const r = mk(ring, brass, 0, 0.02 + i * 0.12, 0, p, 0);
        r.rotation.x = Math.PI / 2;
      }
      add(p, core, 0, 0.45, 0, 0.13, 0.2, 0.13, orb);
      for (const side of [-1, 1]) add(p, silver, side * 0.2, 0.22, 0, 0.055, 0.52, 0.06);
    } else if (it.h === 'archer') {
      const p = mount(['LeftHand', 'handslotl'], [0, 0.02, 0.03]);
      if (!p) continue;
      add(p, steel, 0, 0, 0, 0.13, 0.7, 0.12);
      for (const side of [-1, 1]) {
        add(p, brass, side * 0.25, side * 0.2, 0, 0.5, 0.08, 0.1).rotation.z = -0.35;
        add(p, silver, side * 0.36, side * 0.43, 0, 0.065, 0.4, 0.07).rotation.z = -0.35;
        for (let i = 0; i < detail; i++) add(p, dark, side * 0.17, side * (0.12 + i * 0.1), 0.07, 0.12, 0.04, 0.07);
      }
      cog(p, 0.14);
    } else if (it.h === 'gunner' || it.h === 'fighter') {
      for (const side of [-1, 1]) {
        const p = mount(side < 0 ? ['LeftHand', 'handslotl'] : ['RightHand', 'handslotr'], [0, 0.03, 0.05]);
        if (!p) continue;
        add(p, steel, 0, 0, 0, 0.24, 0.23, 0.25);
        add(p, brass, 0, 0.13, 0.08, 0.28, 0.055, 0.25);
        if (it.h === 'gunner') {
          for (const x of [-0.075, 0.075]) {
            const barrel = add(p, silver, x, 0.08, 0.25, 0.055, 0.45, 0.055, rod);
            barrel.rotation.x = Math.PI / 2;
            add(p, dark, x, 0.08, 0.48, 0.045, 0.045, 0.025);
          }
          for (let i = 0; i < detail; i++) add(p, brass, 0, 0.15, 0.14 + i * 0.09, 0.2, 0.035, 0.04);
        } else {
          for (let i = 0; i < 3; i++) {
            add(p, silver, (i - 1) * 0.095, 0.14, 0.15, 0.07, 0.12, 0.17);
            add(p, brass, (i - 1) * 0.095, -0.02, 0.05, 0.035, 0.29, 0.035, rod);
          }
          add(p, core, 0, 0.1, 0.25, 0.065, 0.05, 0.025);
        }
      }
    } else {
      const p = mount(['RightHand', 'handslotr'], [0, 0.02, 0.02]);
      if (!p) continue;
      add(p, dark, 0, 0.15, 0, 0.12, 0.3, 0.11);
      add(p, brass, 0, 0.25, 0, 0.4, 0.07, 0.12);
      add(p, steel, 0, 0.65, 0, 0.2, 0.83, 0.09);
      add(p, silver, 0, 0.65, 0.05, 0.055, 0.78, 0.03);
      for (let i = 0; i < detail + 3; i++)
        for (const side of [-1, 1])
          add(p, brass, side * 0.14, 0.3 + i * 0.12, 0, 0.11, 0.13, 0.09, cone).rotation.z = -side * 0.7;
      add(p, core, 0, 0.35, 0.07, 0.07, 0.1, 0.035);
    }
  }
}
