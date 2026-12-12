import * as THREE from 'three';
import { G } from '../core/state.js';
import { mk, shareGeo, toon } from './toon.js';

const cache = {};
const geo = (k, fn) => (cache[k] ||= shareGeo(fn()));
const sphere = () => geo('sphere', () => new THREE.SphereGeometry(1, 14, 10));
const cone = () => geo('cone', () => new THREE.ConeGeometry(1, 1, 7));
const cylinder = () => geo('cylinder', () => new THREE.CylinderGeometry(1, 1, 1, 7));
const up = new THREE.Vector3(0, 1, 0);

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
  let head, jaw, heart, staff, wings, bloom;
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
    const sac = part(head, amber, 0, -0.33, 0.3, 0.38, 0.24, 0.34);
    sacs.push(sac);
    for (const side of [-1, 1]) {
      part(head, skin, side * 0.43, 0.24, 0.15, 0.22, 0.23, 0.2);
      if (side === 1) eyes(head, 0.43, 0.3, 0.32, 0.1);
      limb(side, 0.38, 0.45);
      const rear = limb(side, -0.55, 0.51);
      part(rear, skin, side * 0.08, -0.03, -0.08, 0.29, 0.28, 0.37);
      for (let i = 0; i < 3; i++)
        part(inner, moss, side * (0.27 + i * 0.11), 1.17 - i * 0.1, -0.1 - i * 0.18, 0.13, 0.09, 0.17);
    }
    for (let i = 0; i < 4; i++)
      part(inner, amber, i % 2 ? -0.25 : 0.25, 1.25, -0.38 + Math.floor(i / 2) * 0.4, 0.11, 0.08, 0.1);
  } else if (E.form === 'beetle') {
    part(inner, dark, 0, 0.7, -0.13, 0.6, 0.4, 0.85);
    for (const side of [-1, 1]) {
      const shell = part(inner, skin, side * 0.27, 0.99, -0.15, 0.37, 0.42, 0.84);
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
    part(inner, amber, 0, 1.1, -0.2, 0.17, 0.16, 0.62); // vulnerable abdomen is revealed when the paired shell breaks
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
    wings = [-1, 1].map(side => {
      const p = group(inner, side * 0.13, 0.05, 0.12);
      const wingGeo = geo('moth-wing', () => {
        const s = new THREE.Shape();
        s.moveTo(0, 0);
        s.bezierCurveTo(0.4, 0.6, 1.4, 0.7, 1.32, -0.2);
        s.bezierCurveTo(1.18, -0.68, 0.55, -0.9, 0, 0);
        return new THREE.ShapeGeometry(s, 10);
      });
      const wing = new THREE.Mesh(wingGeo, material(0xb8c66a));
      wing.material.side = THREE.DoubleSide;
      wing.rotation.x = -Math.PI / 2;
      wing.scale.x = side;
      p.add(wing);
      const rear = wing.clone();
      rear.material = material(0x7b9466);
      rear.position.z = -0.42;
      rear.scale.multiplyScalar(0.68);
      rear.rotation.z = side * 0.25;
      p.add(rear);
      part(p, dark, side * 0.86, 0.02, -0.06, 0.23, 0.018, 0.28);
      part(p, amber, side * 0.86, 0.04, -0.06, 0.13, 0.025, 0.18);
      for (let i = 0; i < 3; i++)
        bone(p, [0, 0.025, 0], [side * (1.08 - i * 0.23), 0.025, -0.4 + i * 0.28], 0.015, pale);
      return p;
    });
    for (const side of [-1, 1]) {
      const p = group(head, side * 0.13, 0.15, 0);
      bone(p, [0, 0, 0], [side * 0.15, 0.3, 0.15], 0.025, bark);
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
  };
  if (E.form === 'beetle') m.iceParts = shells;
  m.anim = (e, dt) => {
    const last = (m.last ||= e.g.position.clone()),
      speed = dt ? Math.min(8, e.g.position.distanceTo(last) / dt) : 0;
    last.copy(e.g.position);
    m.v += (speed - m.v) * Math.min(1, dt * 8);
    m.ph += dt * (2.5 + m.v * 3);
    if (e.dying !== undefined) {
      const d = Math.min(1, (E.fly ? 0.7 - e.dying : 1.6 - e.dying) / 0.6);
      inner.rotation.z = d * (E.form === 'heartwood' ? 0.4 : 1.2);
      inner.scale.y = scale * (1 - d * 0.35);
      sacs.forEach(s => (s.visible = d < 0.65));
      return;
    }
    const casting = e.swampCast,
      f = casting ? Math.max(0, 1 - casting.t / casting.windup) : 0;
    const a = Math.min(1, m.v / 2),
      attack = e.digging || (e.atkCd > 0.55 && m.v < 0.4);
    legs.forEach((l, i) => {
      l.rotation.x = Math.sin(m.ph + (i % 2) * Math.PI) * a * 0.48 + (attack && i < 2 ? Math.sin(G.t * 14) * 0.25 : 0);
    });
    tails.forEach((p, i) => {
      p.rotation.y = Math.sin(m.ph * 0.7 - i * 0.7) * (0.15 + a * 0.15);
    });
    if (!E.fly) inner.position.y = baselineY + Math.abs(Math.sin(m.ph)) * a * 0.07 * scale;
    inner.rotation.x = e.flash > 0 ? -0.13 : attack ? 0.1 + Math.sin(G.t * 13) * 0.07 : casting ? -0.12 * f : 0;
    if (head) head.rotation.x = attack ? Math.sin(G.t * 13) * 0.16 : -f * 0.23;
    if (jaw) jaw.rotation.x = f * 0.5 + (attack ? Math.max(0, Math.sin(G.t * 13)) * 0.3 : 0);
    sacs.forEach((s, i) =>
      s.scale.copy(sacScales[i]).multiplyScalar(1 + f * 0.42 + Math.sin(G.t * (e.swampRuptured ? 7 : 3) + i) * 0.045),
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
    if (E.form === 'heartwood') {
      const opening = e.swampRuptured ? 1 : casting?.kind === 'rupture' ? f : 0;
      for (const { rib, side } of heartRibs) rib.rotation.y = side * opening * 1.25;
    }
  };
  return m;
}
