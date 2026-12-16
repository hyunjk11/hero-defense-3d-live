// 특별한 손님 모델용 공통 도구 (render/visitors-ground.js · visitors-air.js)
import * as THREE from 'three';
import { mk, shareGeo, toon } from './toon.js';

const cache = new Map();
export const once = (k, make) => {
  if (!cache.has(k)) cache.set(k, shareGeo(make()));
  return cache.get(k);
};
export const geo = (kind, ...args) => once(kind + args.join(','), () => new THREE[kind](...args));
export const ORB = geo('SphereGeometry', 1, 18, 14),
  CONE = geo('ConeGeometry', 1, 1, 8),
  ROD = geo('CylinderGeometry', 1, 1, 1, 8),
  GEM = geo('OctahedronGeometry', 1),
  UP = new THREE.Vector3(0, 1, 0);
export const damp = (a, b, k, dt) => a + (b - a) * Math.min(1, k * dt);

// 고리를 이어 만든 매끈한 몸통. ring = [z, y, 가로 반지름, 세로 반지름] (z 오름차순) · 아래쪽은 배 색
export function loft(rings, back, belly, cut = -0.35, sides = 16) {
  const pos = [],
    col = [],
    idx = [],
    cb = new THREE.Color(back),
    cl = new THREE.Color(belly),
    last = rings.length - 1;
  rings.forEach(([z, y, rx, ry], i) => {
    const a = rings[Math.max(0, i - 1)],
      b = rings[Math.min(last, i + 1)],
      t = Math.atan2(b[1] - a[1], b[0] - a[0]);
    for (let s = 0; s < sides; s++) {
      const w = (s / sides) * Math.PI * 2,
        u = Math.sin(w) * ry,
        c = Math.sin(w) < cut ? cl : cb;
      pos.push(Math.cos(w) * rx, y + u * Math.cos(t), z - u * Math.sin(t));
      col.push(c.r, c.g, c.b);
    }
  });
  for (let i = 0; i < last; i++)
    for (let s = 0; s < sides; s++) {
      const a = i * sides + s,
        b = i * sides + ((s + 1) % sides);
      idx.push(a, b, a + sides, b, b + sides, a + sides);
    }
  for (const i of [0, last]) {
    const c = pos.length / 3;
    pos.push(0, rings[i][1], rings[i][0]);
    col.push(cb.r, cb.g, cb.b);
    for (let s = 0; s < sides; s++) {
      const a = i * sides + s,
        b = i * sides + ((s + 1) % sides);
      idx.push(c, i ? a : b, i ? b : a);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
// 납작한 날개막·지느러미·깃털. 점 = [옆으로, 앞으로]
export const sheet = (pts, th = 0.05) => {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))), {
    depth: th,
    bevelEnabled: false,
  });
  g.rotateX(Math.PI / 2);
  g.translate(0, th / 2, 0);
  return g;
};

export function kit() {
  const g = new THREE.Group(),
    inner = new THREE.Group(),
    mats = [];
  g.add(inner);
  const mat = (color, o = {}) => {
    const m = toon(color, o);
    m.userData.e = m.emissive.clone();
    mats.push(m);
    return m;
  };
  const K = {
    g,
    inner,
    mats,
    mat,
    lit: (color, i = 1) => mat(color, { emissive: color, emissiveIntensity: i }),
    body: () => mat(0xffffff, { vertexColors: true }),
    group(p, x = 0, y = 0, z = 0) {
      const n = new THREE.Group();
      n.position.set(x, y, z);
      p.add(n);
      return n;
    },
    part(p, m, x, y, z, sx, sy = sx, sz = sx, ge = ORB, ol = 0.02) {
      const n = mk(ge, m, x, y, z, p, ol ? ol / Math.max(0.05, Math.min(Math.abs(sx), sy, sz)) : 0);
      n.scale.set(sx, sy, sz);
      return n;
    },
    // 두 점을 잇는 막대·뿔
    bar(p, m, a, b, r, ge = ROD) {
      const A = new THREE.Vector3(...a),
        d = new THREE.Vector3(...b).sub(A),
        len = d.length(),
        n = mk(ge, m, A.x + d.x / 2, A.y + d.y / 2, A.z + d.z / 2, p, 0);
      n.scale.set(r, len, r);
      n.quaternion.setFromUnitVectors(UP, d.normalize());
      return n;
    },
    eyes(p, col, x, y, z, s, tilt = 0) {
      const white = K.lit(col, 0.18),
        pupil = mat(0x140c18);
      for (const k of [-1, 1]) {
        K.part(p, white, k * x, y, z, s, s * 0.95, s * 0.7, ORB, 0.015).rotation.z = -k * tilt;
        K.part(p, pupil, k * (x + s * 0.2), y, z + s * 0.5, s * 0.34, s * 0.7, s * 0.4, ORB, 0);
      }
    },
    done: (anim, extra = {}) => ({
      g,
      inner,
      mats,
      wings: [],
      acts: null,
      mixer: null,
      proc: 'visitor',
      anim,
      ...extra,
    }),
  };
  return K;
}
