import * as THREE from 'three';
import { G } from '../core/state.js';
import { mk, shareGeo, toon } from './toon.js';
const cache = new Map();
const geo = (kind, ...args) => {
  const k = kind + args.join(',');
  if (!cache.has(k)) cache.set(k, shareGeo(new THREE[kind](...args)));
  return cache.get(k);
};
const orb = geo('SphereGeometry', 1, 10, 8),
  rod = geo('CylinderGeometry', 1, 1, 1, 7),
  cone = geo('ConeGeometry', 1, 1, 5),
  box = geo('BoxGeometry', 1, 1, 1);
const feather = (() => {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(0.3, 0.25);
  s.lineTo(1, 0.1);
  s.lineTo(0.76, -0.12);
  s.lineTo(0.95, -0.22);
  s.lineTo(0.25, -0.25);
  s.closePath();
  return shareGeo(new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false }));
})();

export function makeStormEnemy(E) {
  const g = new THREE.Group(),
    inner = new THREE.Group();
  g.add(inner);
  const mats = [],
    mat = (color, emissive = 0) => {
      const m = toon(color, { emissive, emissiveIntensity: 0.4 });
      m.userData.e = m.emissive.clone();
      mats.push(m);
      return m;
    };
  const M = {
    navy: mat(0x264564),
    blue: mat(0x4c89a3),
    pale: mat(0xd0e8e4),
    gold: mat(0xcab57b),
    dark: mat(0x192837),
    shell: mat(0x8b6f9f),
    eye: mat(0x9efff2, 0x226767),
    light: mat(0xb6efff, 0x347699),
  };
  const group = (p, x = 0, y = 0, z = 0) => {
    const n = new THREE.Group();
    n.position.set(x, y, z);
    p.add(n);
    return n;
  };
  const part = (p, key, x, y, z, sx, sy = sx, sz = sx, geometry = orb) => {
    const n = mk(geometry, M[key], x, y, z, p, 0.014);
    n.scale.set(sx, sy, sz);
    return n;
  };
  const beam = (p, a, b, r, key = 'gold') => {
    const from = new THREE.Vector3(...a),
      d = new THREE.Vector3(...b).sub(from);
    const n = part(p, key, ...from.addScaledVector(d, 0.5).toArray(), r, d.length(), r, rod);
    n.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    return n;
  };
  const eyes = (p, y, z, x = 0.18) => {
    for (const side of [-1, 1]) {
      part(p, 'dark', side * x, y, z, 0.095, 0.07, 0.06);
      part(p, 'eye', side * x, y, z + 0.045, 0.045, 0.04, 0.025);
    }
  };
  const legs = [],
    arms = [],
    wings = [],
    segments = [],
    tentacles = [],
    rings = [],
    plates = [];
  let head, core, tail;
  const wing = (p, side, length = 1.3) => {
    const w = group(p, side * 0.35, 0, 0);
    wings.push(w);
    for (let i = 0; i < 5; i++) {
      const f = part(
        w,
        i % 2 ? 'blue' : 'pale',
        side * (0.1 + i * 0.18),
        0.12 - i * 0.07,
        -i * 0.12,
        length - i * 0.12,
        0.8,
        0.85,
        feather,
      );
      f.rotation.y = side < 0 ? Math.PI : 0;
      f.rotation.z = side * (0.15 + i * 0.09);
    }
    return w;
  };
  const ring = (p, x, y, z, r, key = 'gold') => {
    const n = mk(geo('TorusGeometry', r, 0.04, 6, 28), M[key], x, y, z, p, 0);
    rings.push(n);
    return n;
  };
  function birdHead(p, big = false) {
    const h = group(p, 0, 0, 0);
    part(h, 'pale', 0, 0, 0, 0.27, 0.3, 0.27);
    eyes(h, 0.06, 0.23, 0.17);
    part(h, 'gold', 0, -0.035, 0.46, 0.12, big ? 0.65 : 0.55, 0.12, cone).rotation.x = Math.PI / 2;
    for (let i = 0; i < 3; i++)
      part(h, 'blue', (i - 1) * 0.12, 0.29, -0.13, 0.06, 0.43 + i * 0.08, 0.07, cone).rotation.x = -0.4;
    return h;
  }
  function birdLegs(height = 1) {
    for (const side of [-1, 1]) {
      const l = group(inner, side * 0.23, height, 0);
      legs.push(l);
      beam(l, [0, 0, 0], [0, -height * 0.55, -0.13], 0.075);
      beam(l, [0, -height * 0.55, -0.13], [0, -height + 0.1, 0.02], 0.065);
      for (let i = 0; i < 3; i++) beam(l, [0, -height + 0.1, 0.02], [(i - 1) * 0.12, -height + 0.05, 0.27], 0.035);
    }
  }
  function anchor(p) {
    beam(p, [0, -0.4, 0], [0, 0.72, 0], 0.075, 'navy');
    beam(p, [-0.35, 0.35, 0], [0.35, 0.35, 0], 0.06, 'gold');
    ring(p, 0, 0.8, 0, 0.13);
    for (const s of [-1, 1]) {
      beam(p, [0, -0.4, 0], [s * 0.44, -0.18, 0], 0.09, 'navy');
      part(p, 'gold', s * 0.43, -0.05, 0, 0.1, 0.35, 0.08, cone).rotation.z = -s * 0.45;
    }
  }
  if (E.form === 'gazelle') {
    part(inner, 'blue', 0, 0.95, -0.14, 0.34, 0.36, 0.65);
    part(inner, 'pale', 0, 0.88, 0.32, 0.26, 0.3, 0.25);
    for (const s of [-1, 1])
      for (const z of [-0.55, 0.4]) {
        const l = group(inner, s * 0.25, 0.85, z);
        legs.push(l);
        beam(l, [0, 0, 0], [s * 0.05, -0.45, -0.12], 0.065, 'blue');
        beam(l, [s * 0.05, -0.45, -0.12], [s * 0.04, -0.8, 0.05], 0.05, 'pale');
        part(l, 'navy', s * 0.04, -0.8, 0.1, 0.09, 0.06, 0.13);
      }
    head = group(inner, 0, 1.39, 0.48);
    part(head, 'pale', 0, 0, 0.1, 0.2, 0.29, 0.28);
    part(head, 'navy', 0, -0.05, 0.34, 0.14, 0.1, 0.18);
    eyes(head, 0.09, 0.26, 0.14);
    for (const s of [-1, 1]) {
      beam(head, [s * 0.13, 0.17, 0], [s * 0.23, 0.64, -0.15], 0.045);
      beam(head, [s * 0.23, 0.64, -0.15], [s * 0.12, 0.98, -0.08], 0.03);
      beam(head, [s * 0.2, 0.54, -0.12], [s * 0.4, 0.72, -0.05], 0.03);
      part(head, 'blue', s * 0.25, 0.18, 0, 0.19, 0.065, 0.09).rotation.z = s * 0.3;
    }
    tail = group(inner, 0, 1.03, -0.65);
    for (let i = 0; i < 3; i++) {
      const f = part(tail, i % 2 ? 'blue' : 'pale', (i - 1) * 0.13, 0.07, -0.2, 0.4, 0.5, 0.7, feather);
      f.rotation.y = Math.PI / 2;
      f.rotation.z = (i - 1) * 0.3;
    }
  } else if (E.form === 'manta') {
    part(inner, 'blue', 0, 0, 0, 0.45, 0.17, 0.73);
    part(inner, 'pale', 0, -0.09, 0.04, 0.36, 0.1, 0.6);
    eyes(inner, 0.08, 0.48, 0.24);
    core = part(inner, 'light', 0, 0.15, 0.04, 0.16, 0.065, 0.22);
    for (const s of [-1, 1]) {
      const w = group(inner, s * 0.28, 0, 0);
      wings.push(w);
      const shape = new THREE.Shape();
      shape.moveTo(0, 0.65);
      shape.quadraticCurveTo(0.6, 0.25, 1.75, -0.35);
      shape.lineTo(0.75, -0.65);
      shape.lineTo(0, -0.4);
      shape.closePath();
      const mesh = mk(
        new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: false }),
        M.blue,
        0,
        0,
        0,
        w,
        0.012,
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.scale.x = s;
      beam(w, [0, 0.07, 0.4], [s * 1.55, 0.07, -0.28], 0.025, 'pale');
      for (let i = 0; i < 3; i++) part(w, 'pale', s * (0.3 + i * 0.32), 0.06, -0.1 - i * 0.12, 0.08, 0.025, 0.1);
    }
    tail = group(inner, 0, 0, -0.6);
    for (let i = 0; i < 4; i++) {
      const s = group(tail, 0, 0, -i * 0.28);
      segments.push(s);
      part(s, i === 3 ? 'light' : 'navy', 0, 0, -0.12, 0.065 - i * 0.01, 0.04, 0.2);
    }
    for (const s of [-1, 1]) beam(inner, [s * 0.25, 0, 0.5], [s * 0.32, 0.05, 0.83], 0.06, 'pale');
  } else if (E.form === 'eel') {
    for (let i = 0; i < 7; i++) {
      const s = group(inner, 0, Math.sin(i * 0.7) * 0.07, 0.5 - i * 0.22);
      segments.push(s);
      part(s, i % 2 ? 'blue' : 'pale', 0, 0, 0, 0.16 - i * 0.016, 0.13 - i * 0.01, 0.16);
      if (i % 2 === 0) part(s, 'light', 0, 0.12, 0, 0.07, 0.18, 0.1, cone);
    }
    head = segments[0];
    eyes(head, 0.035, 0.14, 0.09);
    core = part(head, 'light', 0, 0.09, 0.01, 0.08, 0.04, 0.09);
    for (const s of [-1, 1]) part(segments[6], 'blue', s * 0.09, 0, -0.12, 0.13, 0.035, 0.2).rotation.y = s * 0.5;
  } else if (E.form === 'heron' || E.form === 'thunderlord') {
    const boss = E.form === 'thunderlord';
    birdLegs(1);
    part(inner, 'navy', 0, 1.35, 0, 0.42, 0.52, 0.29);
    part(inner, 'blue', 0, 1.48, 0.17, 0.36, 0.35, 0.19);
    part(inner, 'gold', 0, 1.55, 0.32, 0.27, 0.07, 0.035, box);
    head = birdHead(group(inner, 0, 2.05, 0.04), boss);
    for (const s of [-1, 1]) {
      const a = group(inner, s * 0.42, 1.7, 0);
      arms.push(a);
      beam(a, [0, 0, 0], [s * 0.14, -0.45, 0.16], 0.105, 'blue');
      beam(a, [s * 0.14, -0.45, 0.16], [s * 0.09, -0.6, 0.32], 0.075, 'pale');
      const plate = part(a, 'gold', s * 0.03, 0.04, 0, 0.24, 0.13, 0.23);
      plates.push(plate);
    }
    const spear = group(arms[1], 0.1, -0.5, 0.36);
    beam(spear, [0, -0.8, 0], [0, 1.25, 0], 0.045, 'navy');
    part(spear, 'light', 0, 1.45, 0, 0.12, 0.55, 0.08, cone);
    for (const y of [0.6, 0.8, 1]) ring(spear, 0, y, 0, 0.12, 'gold').rotation.x = Math.PI / 2;
    for (let i = 0; i < 3; i++)
      part(inner, i % 2 ? 'pale' : 'blue', (i - 1) * 0.2, 0.88, -0.25, 0.2, 0.65, 0.09, cone).rotation.z = Math.PI;
    if (boss) {
      const mount = group(inner, 0, 1.86, -0.2);
      wing(mount, -1, 1.4);
      wing(mount, 1, 1.4);
      core = part(inner, 'light', 0, 1.38, 0.36, 0.15, 0.24, 0.05);
      const halo = ring(inner, 0, 2.15, -0.35, 0.83, 'light');
      halo.rotation.z = 0.2;
      for (let i = 0; i < 5; i++)
        part(head, 'gold', (i - 2) * 0.11, 0.43 + (2 - Math.abs(i - 2)) * 0.07, 0, 0.065, 0.35, 0.07, cone);
    } else {
      part(inner, 'pale', -0.42, 1.5, -0.07, 0.14, 0.5, 0.32);
      for (let i = 0; i < 3; i++)
        part(inner, 'blue', -0.45, 1.2 - i * 0.1, -0.18 - i * 0.08, 0.16, 0.35, 0.08, cone).rotation.z = Math.PI;
    }
  } else if (E.form === 'conch') {
    part(inner, 'navy', 0, 0.7, 0.05, 0.52, 1.15, 0.42, cone);
    part(inner, 'blue', 0, 1.15, 0.08, 0.37, 0.43, 0.3);
    head = group(inner, 0, 1.68, 0.12);
    part(head, 'pale', 0, 0, 0.03, 0.27, 0.3, 0.25);
    part(head, 'navy', 0, 0.03, 0.24, 0.2, 0.13, 0.05, box);
    eyes(head, 0.05, 0.29, 0.12);
    // A coiled shell backpack gives the caster a recognizable side and rear silhouette.
    const shell = group(inner, 0, 1.28, -0.25);
    for (let i = 0; i < 12; i++) {
      const a = i * 0.65,
        r = 0.52 - i * 0.033;
      part(shell, 'shell', Math.cos(a) * r, Math.sin(a) * r, -i * 0.015, 0.2 - i * 0.008, 0.2 - i * 0.008, 0.26);
    }
    for (const s of [-1, 1]) {
      const arm = group(inner, s * 0.36, 1.3, 0.1);
      arms.push(arm);
      beam(arm, [0, 0, 0], [s * 0.18, -0.25, 0.28], 0.09, 'pale');
    }
    const horn = group(arms[1], 0.24, -0.2, 0.35);
    part(horn, 'gold', 0, 0, 0.12, 0.24, 0.4, 0.23, cone).rotation.x = -Math.PI / 2;
    ring(horn, 0, 0, 0.32, 0.24, 'pale');
    for (let i = 0; i < 3; i++) {
      const r = ring(inner, 0, 2.05 + i * 0.12, -0.05, 0.3 - i * 0.05, 'blue');
      r.rotation.x = Math.PI / 2;
    }
    core = part(inner, 'light', 0, 1.1, 0.38, 0.12, 0.15, 0.06);
  } else if (E.form === 'crab') {
    part(inner, 'navy', 0, 0.75, 0, 0.74, 0.35, 0.7);
    for (const s of [-1, 1]) {
      const p = part(inner, 'blue', s * 0.31, 1, 0, 0.39, 0.28, 0.67);
      plates.push(p);
      for (let i = 0; i < 3; i++) {
        const l = group(inner, s * 0.56, 0.66, 0.45 - i * 0.44);
        legs.push(l);
        beam(l, [0, 0, 0], [s * 0.46, -0.05, -0.12], 0.09, 'navy');
        beam(l, [s * 0.46, -0.05, -0.12], [s * 0.62, -0.55, 0.14], 0.065, 'pale');
      }
      const a = group(inner, s * 0.56, 0.78, 0.42);
      arms.push(a);
      beam(a, [0, 0, 0], [s * 0.3, 0.12, 0.44], 0.13, 'navy');
      part(a, 'blue', s * 0.4, 0.15, 0.6, 0.25, 0.21, 0.3);
      for (const q of [-1, 1]) {
        const claw = part(a, 'pale', s * 0.4 + q * 0.14, 0.16, 0.88, 0.1, 0.42, 0.11, cone);
        claw.rotation.x = Math.PI / 2;
      }
      beam(inner, [s * 0.22, 0.95, 0.46], [s * 0.28, 1.32, 0.63], 0.045, 'gold');
      part(inner, 'eye', s * 0.28, 1.32, 0.65, 0.08);
    }
    const mast = group(inner, 0, 1.3, -0.25);
    anchor(mast);
    core = part(inner, 'light', 0, 1.08, 0.13, 0.18, 0.1, 0.3);
  } else if (E.form === 'medusa') {
    part(inner, 'shell', 0, 0.55, 0, 0.85, 0.47, 0.85);
    part(inner, 'blue', 0, 0.38, 0, 0.92, 0.2, 0.92);
    core = part(inner, 'light', 0, 0.27, 0, 0.38, 0.32, 0.38);
    const rim = ring(inner, 0, 0.3, 0, 0.88, 'pale');
    rim.rotation.x = Math.PI / 2;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4,
        t = group(inner, Math.cos(a) * 0.58, 0.25, Math.sin(a) * 0.58);
      tentacles.push(t);
      let p = t;
      for (let j = 0; j < 4; j++) {
        const s = group(p, 0, j ? -0.29 : 0, 0);
        segments.push(s);
        beam(s, [0, 0, 0], [Math.sin(i + j) * 0.08, -0.3, 0], 0.045 - j * 0.007, j === 3 ? 'light' : 'pale');
        p = s;
      }
    }
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      part(inner, 'gold', Math.cos(a) * 0.6, 0.65, Math.sin(a) * 0.6, 0.08, 0.32, 0.08, cone);
    }
    eyes(inner, 0.47, 0.77, 0.28);
  }
  inner.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(inner),
    heightScale = E.h / Math.max(0.1, bounds.max.y - bounds.min.y),
    scale = E.form === 'manta' ? Math.min(heightScale, 4.6 / (bounds.max.x - bounds.min.x)) : heightScale,
    baseY = E.fly ? 3 : -bounds.min.y * scale;
  inner.scale.setScalar(scale);
  inner.position.y = baseY;
  const rest = segments.map(s => s.position.clone()),
    m = {
      g,
      inner,
      mats,
      legs,
      arms,
      wings,
      plates,
      rings,
      core,
      proc: 'storm',
      form: E.form,
      mixer: null,
      acts: null,
      phase: 0,
      speed: 0,
    };
  m.anim = (e, dt) => {
    const last = (m.last ||= e.g.position.clone()),
      v = dt ? Math.min(8, e.g.position.distanceTo(last) / dt) : 0;
    last.copy(e.g.position);
    m.speed += (v - m.speed) * Math.min(1, dt * 8);
    m.phase += dt * (3 + m.speed * 2.5);
    if (e.dying !== undefined) {
      inner.rotation.z = Math.min(1, (1.6 - e.dying) / 0.7) * 0.9;
      return;
    }
    const c = e.stormCast,
      f = c ? Math.max(0, 1 - c.t / c.duration) : 0,
      a = Math.min(1, m.speed / 2),
      strike = (e.stormStrikeT || 0) / 0.45;
    inner.position.y = baseY + (E.fly ? Math.sin(G.t * 2.5) * 0.2 : Math.abs(Math.sin(m.phase)) * a * 0.035 * scale);
    inner.rotation.x = e.flash > 0 ? -0.07 : 0;
    legs.forEach((l, i) => (l.rotation.x = Math.sin(m.phase + (i % 2) * Math.PI) * a * 0.42));
    arms.forEach((p, i) => {
      p.rotation.x = -f * 0.9 + strike * 0.8;
      p.rotation.z = E.form === 'crab' ? (i ? 1 : -1) * f * 0.45 : 0;
    });
    if (head) head.rotation.x = -f * 0.15 + strike * 0.18;
    if (tail) tail.rotation.y = Math.sin(m.phase * 0.6) * 0.18;
    wings.forEach(
      (w, i) => (w.rotation.z = (i ? 1 : -1) * (Math.sin(G.t * 5) * 0.16 + f * 0.25 + (e.stormAwakened ? 0.25 : 0))),
    );
    segments.forEach((s, i) => {
      s.position.copy(rest[i]);
      if (E.form === 'eel' || E.form === 'manta') s.position.x += Math.sin(G.t * 7 - i * 0.7) * 0.09;
      else s.rotation.z = Math.sin(G.t * 3 - i * 0.6) * 0.17 + f * 0.2;
    });
    tentacles.forEach((p, i) => (p.rotation.z = Math.sin(G.t * 2 + i) * 0.15 + f * 0.3));
    if (E.form === 'crab') plates.forEach((p, i) => (p.rotation.z = e.stormRecover > 0 ? (i ? -0.65 : 0.65) : 0));
    if (E.form === 'thunderlord') {
      plates.forEach(p => (p.visible = !e.stormAwakened));
      rings[rings.length - 1].rotation.z = G.t * (e.stormAwakened ? 1 : 0.35);
    }
    if (E.form === 'conch') rings.slice(1).forEach((p, i) => (p.rotation.z = G.t * (0.5 + i * 0.2)));
    if (core && !e.flash) core.material.emissiveIntensity = 0.4 + f * 0.4 + (e.stormAwakened ? 0.2 : 0);
  };
  return m;
}
