// 각성 변신 샘플 — 공용 (게임과 분리된 미리보기 페이지)
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
export { THREE };

// ---------- 재질 (게임과 같은 3단 툰) ----------
const grad = (() => {
  const d = new Uint8Array([90, 90, 90, 255, 165, 165, 165, 255, 235, 235, 235, 255, 255, 255, 255, 255]);
  const t = new THREE.DataTexture(d, 4, 1);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();
export const GRAD = grad;
export const toon = (c, o = {}) => new THREE.MeshToonMaterial({ color: c, gradientMap: grad, ...o });
export const metal = (c, e = 0x000000) => toon(c, { emissive: e });
export const neon = (c, o = {}) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false, ...o });
export const glowMat = (c, op = 0.55, o = {}) =>
  new THREE.MeshBasicMaterial({
    color: c,
    transparent: true,
    opacity: op,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
    ...o,
  });

// ---------- 외곽선 (게임 toon.js 와 같은 방식: 부드러운 법선으로 밀어냄) ----------
const olMats = {};
function outlineMat(th) {
  const k = th.toFixed(4);
  if (olMats[k]) return olMats[k];
  const m = new THREE.MeshBasicMaterial({ color: 0x140f1f, side: THREE.BackSide });
  const u = { value: th };
  m.onBeforeCompile = s => {
    s.uniforms.uTh = u;
    s.vertexShader =
      'uniform float uTh;\n' +
      s.vertexShader.replace(
        '#include <project_vertex>',
        '#ifdef USE_SKINNING\n transformed += normalize(objectNormal) * uTh;\n#else\n transformed += normalize(normal) * uTh;\n#endif\n#include <project_vertex>',
      );
  };
  m.customProgramCacheKey = () => 'ol';
  return (olMats[k] = m);
}
const olGeo = new WeakMap();
function smooth(g) {
  if (olGeo.has(g)) return olGeo.get(g);
  const gf = ['getX', 'getY', 'getZ', 'getW'],
    plain = a => {
      const n = a.itemSize,
        Arr = a.isInterleavedBufferAttribute ? a.data.array.constructor : a.array.constructor,
        arr = new Arr(a.count * n);
      for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) arr[i * n + k] = a[gf[k]](i);
      return new THREE.BufferAttribute(arr, n, a.normalized);
    };
  let o = new THREE.BufferGeometry();
  for (const k of ['position', 'skinIndex', 'skinWeight'])
    if (g.attributes[k]) o.setAttribute(k, plain(g.attributes[k]));
  if (g.index) o.setIndex(g.index.clone());
  o = mergeVertices(o, 1e-3);
  o.computeVertexNormals();
  olGeo.set(g, o);
  return o;
}
export function outline(m, th = 0.03) {
  let o;
  if (m.isSkinnedMesh) {
    o = new THREE.SkinnedMesh(smooth(m.geometry), outlineMat(th));
    o.bind(m.skeleton, m.bindMatrix);
    o.frustumCulled = false;
  } else o = new THREE.Mesh(smooth(m.geometry), outlineMat(th));
  o.raycast = () => {};
  o.userData.ol = true;
  o.castShadow = false;
  m.add(o);
  return o;
}

// ---------- 도형 ----------
const cache = new Map();
const key = (k, a, f) => {
  const s = k + a.join(',');
  if (!cache.has(s)) cache.set(s, f());
  return cache.get(s);
};
export const GEO = {
  rbox: (w, h, d, r = 0.07) =>
    key(
      'rb',
      [w, h, d, r],
      () => new RoundedBoxGeometry(w, h, d, 3, Math.max(0.005, Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01))),
    ),
  box: (w, h, d) => key('b', [w, h, d], () => new THREE.BoxGeometry(w, h, d)),
  cyl: (rt, rb, h, s = 16, open = false) =>
    key('c', [rt, rb, h, s, open], () => new THREE.CylinderGeometry(rt, rb, h, s, 1, open)),
  sph: (r, w = 16, h = 12) => key('s', [r, w, h], () => new THREE.SphereGeometry(r, w, h)),
  tor: (r, t, rs = 8, ts = 48, arc = Math.PI * 2) =>
    key('t', [r, t, rs, ts, arc], () => new THREE.TorusGeometry(r, t, rs, ts, arc)),
  oct: r => key('o', [r], () => new THREE.OctahedronGeometry(r, 0)),
  cone: (r, h, s = 4) => key('k', [r, h, s], () => new THREE.ConeGeometry(r, h, s)),
  ring: (a, b, s = 64) => key('r', [a, b, s], () => new THREE.RingGeometry(a, b, s)),
  plane: (w, h) => key('p', [w, h], () => new THREE.PlaneGeometry(w, h)),
};
// 앞이 뾰족한 칼날/깃 모양 (두께 d)
export function bladeGeo(w, h, d, tip = 0.3) {
  return key('bl', [w, h, d, tip], () => {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0);
    s.lineTo(w / 2, 0);
    s.lineTo(w / 2, h * (1 - tip));
    s.lineTo(0, h);
    s.lineTo(-w / 2, h * (1 - tip));
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: d,
      bevelEnabled: true,
      bevelThickness: d * 0.25,
      bevelSize: Math.min(w, d) * 0.2,
      bevelSegments: 1,
    });
    g.translate(0, 0, -d / 2);
    return g;
  });
}
export function shapeGeo(pts, d, bevel = 0.04) {
  return key('sh', [pts.flat().join(':'), d, bevel], () => {
    const s = new THREE.Shape();
    pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: d,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
    });
    g.translate(0, 0, -d / 2);
    return g;
  });
}
export function part(parent, geo, mat, { p = [0, 0, 0], r = [0, 0, 0], s = null, ol = 0.025, shadow = true } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...p);
  m.rotation.set(...r);
  if (s != null) Array.isArray(s) ? m.scale.set(...s) : m.scale.setScalar(s);
  m.castShadow = shadow && !mat.blending;
  m.receiveShadow = !mat.blending;
  if (ol && !mat.transparent && mat.type !== 'MeshBasicMaterial') outline(m, ol);
  parent.add(m);
  return m;
}
export function grp(parent, p = [0, 0, 0], r = [0, 0, 0], name) {
  const g = new THREE.Group();
  g.position.set(...p);
  g.rotation.set(...r);
  if (name) g.name = name;
  parent.add(g);
  return g;
}

// ---------- 텍스처 (세로 그라데이션 · 둥근 점) ----------
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export const TEX = {
  fadeUp: canvasTex(4, 128, (g, w, h) => {
    const l = g.createLinearGradient(0, h, 0, 0);
    l.addColorStop(0, 'rgba(255,255,255,1)');
    l.addColorStop(0.35, 'rgba(255,255,255,.55)');
    l.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = l;
    g.fillRect(0, 0, w, h);
  }),
  dot: canvasTex(64, 64, (g, w) => {
    const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.25, 'rgba(255,255,255,.85)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, w, w);
  }),
  ringSoft: canvasTex(128, 4, (g, w, h) => {
    const l = g.createLinearGradient(0, 0, w, 0);
    l.addColorStop(0, 'rgba(255,255,255,0)');
    l.addColorStop(0.5, 'rgba(255,255,255,1)');
    l.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = l;
    g.fillRect(0, 0, w, h);
  }),
  beam: canvasTex(64, 4, (g, w, h) => {
    const l = g.createLinearGradient(0, 0, w, 0);
    l.addColorStop(0, 'rgba(255,255,255,0)');
    l.addColorStop(0.3, 'rgba(255,255,255,.6)');
    l.addColorStop(0.5, 'rgba(255,255,255,1)');
    l.addColorStop(0.7, 'rgba(255,255,255,.6)');
    l.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = l;
    g.fillRect(0, 0, w, h);
  }),
};

// ---------- 쉬운 보간 ----------
export const clamp01 = x => Math.max(0, Math.min(1, x));
export const ease = x => {
  x = clamp01(x);
  return x * x * (3 - 2 * x);
};
export const easeOut = x => 1 - (1 - clamp01(x)) ** 3;
export const easeIn = x => clamp01(x) ** 3;
export const backOut = x => {
  x = clamp01(x);
  const c = 1.9;
  return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2;
};
export const lerp = (a, b, t) => a + (b - a) * t;
export const seg = (t, a, b) => clamp01((t - a) / (b - a));

// ---------- 포즈 (관절 회전 키프레임) ----------
// poses: {이름: {관절: [x,y,z] | 숫자(위치 y)}} · track: [[시각, 포즈이름, (보간)], ...]
export function poseAt(joints, poses, track, t, base) {
  let i = 0;
  while (i < track.length - 1 && track[i + 1][0] <= t) i++;
  const [t0, p0] = track[i],
    [t1, p1, ez] = track[Math.min(i + 1, track.length - 1)];
  const k = t1 > t0 ? (ez || ease)(seg(t, t0, t1)) : 1;
  const A = poses[p0] || {},
    B = poses[p1] || {};
  for (const j in joints) {
    const a = A[j] ?? base[j] ?? [0, 0, 0],
      b = B[j] ?? base[j] ?? [0, 0, 0],
      o = joints[j];
    if (typeof a === 'number') {
      o.position.y = o.userData.y0 + lerp(a, b, k);
      continue;
    }
    o.rotation.set(lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k));
  }
}

// ---------- 연출 (짧게 살다 사라지는 효과들) ----------
export class FX {
  // yaw · y0: 게임 안에서 쓸 때 영웅 방향·지면 높이 (샘플 무대에서는 0)
  constructor(scene) {
    this.scene = scene;
    this.list = [];
    this.shakeAmt = 0;
    this.flashEl = document.getElementById('flash');
    this.yaw = 0;
    this.y0 = 0;
  }
  add(obj, dur, fn, end) {
    this.scene.add(obj);
    this.list.push({ obj, dur, t: 0, fn, end });
    return obj;
  }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      e.t += dt;
      const k = Math.min(1, e.t / e.dur);
      e.fn?.(k, dt, e);
      if (k >= 1) {
        this.scene.remove(e.obj);
        e.end?.();
        e.obj.traverse(o => {
          if (o.geometry && !o.userData.keepGeo) o.geometry.dispose();
          if (o.material && !o.userData.keepMat) o.material.dispose?.();
        });
        this.list.splice(i, 1);
      }
    }
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 2.2);
  }
  shake(a) {
    this.shakeAmt = Math.max(this.shakeAmt, a);
  }
  flash(color = '#fff', a = 0.8, dur = 0.35) {
    const f = this.flashEl;
    if (!f) return;
    f.style.transition = 'none';
    f.style.background = color;
    f.style.opacity = a;
    requestAnimationFrame(() => {
      f.style.transition = `opacity ${dur}s ease-out`;
      f.style.opacity = 0;
    });
  }
  clear() {
    for (const e of this.list) {
      this.scene.remove(e.obj);
      e.obj.userData.cleanup?.();
    }
    this.list.length = 0;
  }
  // 바닥에서 퍼지는 충격파 고리
  ring(p, col, { r0 = 0.3, r1 = 5, dur = 0.6, w = 0.35, y = 0.06, op = 0.95 } = {}) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64), glowMat(col, op));
    m.rotation.x = -Math.PI / 2;
    m.position.set(p.x, y + this.y0, p.z);
    return this.add(m, dur, k => {
      const r = lerp(r0, r1, easeOut(k));
      m.scale.setScalar(r);
      const inner = Math.max(0.01, 1 - w / Math.max(r, 0.01));
      m.geometry.dispose();
      m.geometry = new THREE.RingGeometry(inner, 1, 64);
      m.material.opacity = op * (1 - k) ** 1.4;
    });
  }
  // 바닥 섬광 원판
  disc(p, col, { r = 3, dur = 0.4, op = 0.7, y = 0.05 } = {}) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(1, 48), glowMat(col, op, { map: TEX.dot }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(p.x, y + this.y0, p.z);
    return this.add(m, dur, k => {
      m.scale.setScalar(r * (0.6 + 0.4 * easeOut(k)));
      m.material.opacity = op * (1 - k);
    });
  }
  // 빛기둥
  pillar(p, col, { r = 0.8, h = 10, dur = 0.7, op = 0.9, grow = 0.15 } = {}) {
    const g = new THREE.Group();
    g.position.set(p.x, this.y0, p.z);
    const outer = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r * 1.15, h, 32, 1, true),
      glowMat(col, op * 0.7, { map: TEX.fadeUp }),
    );
    outer.position.y = h / 2;
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.35, r * 0.45, h, 24, 1, true),
      glowMat(0xffffff, op, { map: TEX.fadeUp }),
    );
    core.position.y = h / 2;
    g.add(outer, core);
    return this.add(g, dur, k => {
      const s = k < grow ? easeOut(k / grow) : 1 - ease((k - grow) / (1 - grow)) * 0.85;
      g.scale.set(s, 1, s);
      outer.material.opacity = op * 0.7 * (1 - easeIn(k));
      core.material.opacity = op * (1 - easeIn(k));
    });
  }
  // 불꽃 튀김 (중력)
  sparks(p, col, { n = 40, speed = 7, up = 4, size = 0.22, dur = 0.9, grav = 14, spread = 1 } = {}) {
    const pos = new Float32Array(n * 3),
      vel = [];
    for (let i = 0; i < n; i++) {
      pos.set([p.x, p.y, p.z], i * 3);
      const a = Math.random() * Math.PI * 2,
        e = Math.random() * spread,
        s = speed * (0.35 + Math.random() * 0.65);
      vel.push([
        Math.cos(a) * s * e + (1 - spread) * (Math.random() - 0.5) * s,
        up * (0.4 + Math.random()),
        Math.sin(a) * s * e + (1 - spread) * (Math.random() - 0.5) * s,
      ]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.Points(
      g,
      new THREE.PointsMaterial({
        color: col,
        size,
        map: TEX.dot,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    return this.add(m, dur, (k, dt) => {
      for (let i = 0; i < n; i++) {
        const v = vel[i];
        v[1] -= grav * dt;
        pos[i * 3] += v[0] * dt;
        pos[i * 3 + 1] = Math.max(0.05, pos[i * 3 + 1] + v[1] * dt);
        pos[i * 3 + 2] += v[2] * dt;
      }
      g.attributes.position.needsUpdate = true;
      m.material.opacity = 1 - k * k;
      m.material.size = size * (1 - k * 0.5);
    });
  }
  // 한 점으로 빨려 드는 입자 (충전)
  converge(p, col, { n = 50, r = 3, dur = 1, size = 0.2 } = {}) {
    const pos = new Float32Array(n * 3),
      from = [];
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(r * (0.6 + Math.random() * 0.6));
      from.push(v);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.Points(
      g,
      new THREE.PointsMaterial({
        color: col,
        size,
        map: TEX.dot,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    const target = p.isVector3 ? p : null;
    return this.add(m, dur, k => {
      const c = typeof p === 'function' ? p() : target;
      for (let i = 0; i < n; i++) {
        const kk = easeIn(clamp01(k * 1.3 - (i % 7) * 0.04));
        pos[i * 3] = c.x + from[i].x * (1 - kk);
        pos[i * 3 + 1] = c.y + from[i].y * (1 - kk);
        pos[i * 3 + 2] = c.z + from[i].z * (1 - kk);
      }
      g.attributes.position.needsUpdate = true;
      m.material.opacity = Math.min(1, k * 4);
    });
  }
  // 레이저 (두 점 사이 · 겉빛 + 흰 심지)
  beam(a, b, col, { w = 0.25, dur = 0.25, core = 0.35 } = {}) {
    const d = b.clone().sub(a),
      len = d.length(),
      g = new THREE.Group();
    g.position.copy(a).add(b).multiplyScalar(0.5);
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    const mk = (r, c, op) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 12, 1, true), glowMat(c, op));
      g.add(m);
      return m;
    };
    const o = mk(w, col, 0.55),
      o2 = mk(w * 1.9, col, 0.18),
      c = mk(w * core, 0xffffff, 1);
    return this.add(g, dur, k => {
      const s = 1 - easeIn(k);
      g.scale.set(s, 1, s);
      o.material.opacity = 0.55 * s;
      o2.material.opacity = 0.18 * s;
      c.material.opacity = s;
    });
  }
  // 날아가는 레이저 탄
  bolt(a, b, col, { w = 0.07, len = 1.4, speed = 45, onHit } = {}) {
    const d = b.clone().sub(a),
      dist = d.length();
    d.normalize();
    const g = new THREE.Group();
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
    const o = new THREE.Mesh(new THREE.CylinderGeometry(w * 2.4, w * 2.4, len, 8, 1, true), glowMat(col, 0.55));
    const c = new THREE.Mesh(new THREE.CylinderGeometry(w, w, len * 0.9, 8), glowMat(0xffffff, 1));
    g.add(o, c);
    const dur = dist / speed;
    let hit = false;
    return this.add(g, dur, k => {
      g.position.copy(a).addScaledVector(d, dist * k);
      if (k >= 1 && !hit) {
        hit = true;
        onHit?.(b);
      }
    });
  }
  // 초승달 베기 (바닥과 평행 · 가운데가 가장 밝음)
  slash(p, ang, R, col, { arc = 2.4, dur = 0.32, y = 1, w = 0.45, tilt = 0, dir = 1, op = 1 } = {}) {
    const N = 48,
      pos = [],
      colr = [],
      idx = [],
      c = new THREE.Color(col),
      white = new THREE.Color(0xffffff);
    for (let i = 0; i <= N; i++) {
      const f = i / N,
        a = (f - 0.5) * arc,
        s = Math.sin(Math.PI * f) ** 0.6,
        wi = w * s;
      for (const [r, cc, al] of [
        [R - wi, c, 0],
        [R - wi * 0.15, white, s],
        [R, c, s * 0.9],
        [R + wi * 0.25, c, 0],
      ]) {
        pos.push(Math.sin(a) * r, 0, Math.cos(a) * r);
        colr.push(cc.r, cc.g, cc.b, al);
      }
    }
    for (let i = 0; i < N; i++)
      for (let j = 0; j < 3; j++) {
        const a = i * 4 + j,
          b = a + 4;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 4));
    g.setIndex(idx);
    const m = new THREE.Mesh(
      g,
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
        blending: THREE.AdditiveBlending,
        opacity: op,
      }),
    );
    const o = new THREE.Group();
    o.position.set(p.x, y + this.y0, p.z);
    o.rotation.set(tilt, ang + this.yaw, 0, 'YXZ');
    o.add(m);
    return this.add(o, dur, k => {
      m.rotation.y = dir * (k - 0.5) * 1.1;
      m.material.opacity = op * Math.sin(Math.PI * Math.min(1, k * 1.25)) ** 0.5;
      m.scale.setScalar(0.85 + k * 0.3);
    });
  }
  // 땅에 남는 빛 금 (직선)
  scar(a, b, col, { w = 0.5, dur = 1.2, op = 0.9 } = {}) {
    const d = b.clone().sub(a);
    const len = d.length();
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, len), glowMat(col, op, { map: TEX.ringSoft }));
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = -Math.atan2(d.x, d.z) + Math.PI;
    m.position.set((a.x + b.x) / 2, 0.07 + this.y0, (a.z + b.z) / 2);
    const o = new THREE.Group();
    o.add(m);
    return this.add(o, dur, k => {
      m.material.opacity = op * (1 - easeIn(k));
      m.scale.x = 1 + k * 0.6;
    });
  }
}

// ---------- GLB 캐릭터 (게임 모델을 툰 재질로) ----------
let loaderP = null;
export async function loadHero(name, height = 2, prep) {
  if (!loaderP)
    loaderP = (async () => {
      const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
        import('three/addons/loaders/GLTFLoader.js'),
        import('three/addons/libs/meshopt_decoder.module.js'),
      ]);
      const l = new GLTFLoader();
      l.setMeshoptDecoder(MeshoptDecoder);
      return l;
    })();
  const L = await loaderP,
    gltf = await L.loadAsync(new URL('../../models/' + name + '.glb', import.meta.url).href);
  const root = gltf.scene;
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root),
    sc = height / (box.max.y - box.min.y);
  root.scale.setScalar(sc);
  root.position.y = -box.min.y * sc;
  const holder = new THREE.Group();
  holder.add(root);
  root.updateMatrixWorld(true);
  prep?.(root);
  root.traverse(o => {
    if (o.isSkinnedMesh || o.isMesh) {
      const old = o.material;
      o.material = toon(old.color?.getHex?.() ?? 0xffffff, { map: old.map || null });
      o.castShadow = true;
      o.frustumCulled = false;
      if (!o.userData.ol) outline(o, 0.024 / sc);
    }
  });
  const bones = {};
  root.traverse(o => {
    if (o.isBone) bones[o.name] = o;
  });
  const mixer = new THREE.AnimationMixer(root),
    clips = {};
  for (const c of gltf.animations) clips[c.name] = c;
  return { holder, root, bones, mixer, clips, scale: sc };
}
// 뼈에 장비 달기: 쉬는 자세(model space, 앞 = +Z)에서 원하는 위치·회전을 주면 뼈를 따라 움직이게 붙임
export function attachToBone(
  hero,
  boneName,
  obj,
  { pos, rot = [0, 0, 0], relative = true, dir = null, up = null } = {},
) {
  const bone = hero.bones[boneName];
  hero.holder.updateMatrixWorld(true);
  const bp = bone.getWorldPosition(new THREE.Vector3());
  hero.holder.worldToLocal(bp);
  const basis =
    dir && up
      ? (() => {
          const z = new THREE.Vector3(...dir).normalize(),
            y = new THREE.Vector3(...up).addScaledVector(z, -new THREE.Vector3(...up).dot(z)).normalize(),
            x = new THREE.Vector3().crossVectors(y, z);
          return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
        })()
      : null;
  const q = basis
    ? basis.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)))
    : dir
      ? new THREE.Quaternion()
          .setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...dir).normalize())
          .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)))
      : new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot));
  const want = new THREE.Matrix4().compose(
    relative ? bp.clone().add(new THREE.Vector3(...pos)) : new THREE.Vector3(...pos),
    q,
    new THREE.Vector3(1, 1, 1),
  );
  want.premultiply(hero.holder.matrixWorld);
  const local = bone.matrixWorld.clone().invert().multiply(want);
  const w = new THREE.Group();
  w.matrixAutoUpdate = false;
  w.matrix.copy(local);
  w.add(obj);
  bone.add(w);
  return w;
}

// 뼈 하나에만 붙은 정점 중 뼈에서 먼 것(손에 든 총 등)을 뼈 위치로 접어 숨김
export function stripBoneProp(root, boneName, minDist) {
  root.updateMatrixWorld(true);
  root.traverse(m => {
    if (!m.isSkinnedMesh) return;
    const bi = m.skeleton.bones.findIndex(b => b.name === boneName);
    if (bi < 0) return;
    const bw = m.skeleton.bones[bi].getWorldPosition(new THREE.Vector3());
    const pos = m.geometry.attributes.position,
      si = m.geometry.attributes.skinIndex,
      sw = m.geometry.attributes.skinWeight,
      v = new THREE.Vector3();
    const own = [],
      far = [];
    let near = -1,
      nd = Infinity;
    for (let i = 0; i < pos.count; i++) {
      let w = 0;
      for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === bi) w += sw.getComponent(i, k);
      if (w < 0.95) continue;
      m.getVertexPosition(i, v);
      m.localToWorld(v);
      const d = v.distanceTo(bw);
      if (d > minDist) far.push(i);
      else if (d < nd) {
        nd = d;
        near = i;
      }
    }
    if (near < 0) return;
    // 손에 남는 가장 가까운 정점(원래 좌표계 그대로)으로 접음
    const x = pos.getX(near),
      y = pos.getY(near),
      z = pos.getZ(near);
    for (const i of far) pos.setXYZ(i, x, y, z);
    pos.needsUpdate = true;
    m.geometry.computeBoundingSphere();
  });
}

// 지연 실행: 샘플 페이지는 실제 시간(setTimeout), 게임은 게임 시간(배속·히트스톱 반영)으로 바꿔 끼움
let gameClock = false,
  clockT = 0;
const waits = [];
export const wait = (fn, ms = 0) => {
  if (!gameClock) return setTimeout(fn, ms);
  waits.push({ at: clockT + ms / 1000, fn });
};
export function useGameClock() {
  gameClock = true;
}
export function tickWait(dt) {
  if (!gameClock) return;
  clockT += dt;
  for (let i = 0; i < waits.length;) {
    if (waits[i].at <= clockT) {
      const { fn } = waits.splice(i, 1)[0];
      try {
        fn();
      } catch (err) {
        console.warn('awaken wait', err);
      }
    } else i++;
  }
}
