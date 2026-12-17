// 서윤 수인 각성 (2026-12-16): 빛나는 기운의 귀·꼬리 + 근거리(백호권성) 순간이동 대시 / 원거리(천기권사) 공중 포탑
// 전부 겉모습. 실제 위치·이동 속도·피해·판정·쿨다운은 heroes/fighter.js 와 hero.js 가 그대로 처리한다.
// 발열: 귀·꼬리는 그리기 1번, 베인 자국·기탄은 모두 합쳐 그리기 1번. 각성 중에만 장면에 들어가고 끝나면 빠진다.
import { THREE, TEX, glowMat, clamp01, ease, easeOut, backOut, lerp } from './common.js';
import { makeActor, runner } from './kit.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const UP = V(0, 1, 0);

export const BEAST = {
  beasttiger: {
    name: '수인 각성 · 백호',
    color: 0xff2a30,
    ghost: 0xc4001c,
    colors: [0x6a0012, 0xe80a26, 0xff9a70],
    ranged: false,
  },
  beastdragon: {
    name: '수인 각성 · 천기',
    model: 'seoyun_hoodoff', // 후드를 뒤로 젖힌 몸 (뼈대·동작은 seoyun_meshy 와 같음)
    color: 0x2a9cff,
    ghost: 0x0a50e0,
    colors: [0x0416a0, 0x0660f4, 0x8fdcff],
    ranged: true,
  },
};

// 알파와 가산을 함께 쓰는 섞기: 밝은 잔디 위에서도 색이 묻히지 않고, 심지는 빛나 보임
const PREMUL = {
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  toneMapped: false,
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
};
const colorUniforms = colors => ({
  uC0: { value: new THREE.Color(colors[0]) },
  uC1: { value: new THREE.Color(colors[1]) },
  uC2: { value: new THREE.Color(colors[2]) },
});

// ---------- 귀·꼬리 오라: 카메라를 향하는 불꽃 리본 묶음 ----------
const AURA_VS = `
attribute vec3 aT; attribute vec4 aS;
varying vec2 vU; varying float vSeed;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.);
  vec3 t = normalize((modelViewMatrix * vec4(aT, 0.)).xyz + vec3(1e-4));
  vec3 s = normalize(cross(t, normalize(mv.xyz)) + vec3(1e-5));
  mv.xyz += s * aS.x * aS.w;
  vU = vec2(aS.x, aS.y); vSeed = aS.z;
  gl_Position = projectionMatrix * mv;
}`;
const AURA_FS = `
uniform vec3 uC0, uC1, uC2; uniform float uT, uOn, uHeat, uWing, uPulse, uPk;
varying vec2 vU; varying float vSeed;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
void main(){
  float v = vU.y, d = 1. - abs(vU.x);
  float n = n2(vec2(vU.x*1.5 + vSeed*7., v*4. - uT*3.2))*.62 + n2(vec2(vU.x*3.2 - vSeed*3., v*9. - uT*6.))*.38;
  float body = d + (n - .5)*(.5 + v*.95) - v*.12;
  float tail = step(.73, vSeed);
  body -= uWing*tail*smoothstep(.15, .5, v)*smoothstep(.25, .95, abs(vU.x))*fract(v*8. - abs(vU.x)*1.1)*.5;
  float run = exp(-pow((v - uPulse)*5., 2.))*uPk*tail;
  float cut = 1. - smoothstep(uOn*1.35 - .35, uOn*1.35, v);
  float a = smoothstep(.16, .44, body) * cut * smoothstep(0., .04, v);
  float halo = smoothstep(-.35, .5, body) * cut * d * .3;
  vec3 c = mix(uC0, uC1, smoothstep(.22, .6, body));
  c = mix(c, uC2, smoothstep(.72, 1.12, body + uHeat*.15 + run*.4));
  gl_FragColor = vec4(c*a*(1.05 + uHeat*.45 + run*.7) + uC1*halo*(.7 + uHeat*.8 + run), a*.86);
}`;
class Aura {
  // strands: [{ n: 마디 수, w: 폭, shape: v → 폭 배율 }]
  constructor(colors, strands) {
    let nv = 0;
    this.S = strands.map(s => {
      const o = { ...s, start: nv, pts: Array.from({ length: s.n }, () => V()) };
      nv += s.n * 2;
      return o;
    });
    this.pos = new Float32Array(nv * 3);
    this.tan = new Float32Array(nv * 3);
    const st = new Float32Array(nv * 4),
      idx = [];
    this.S.forEach((s, i) => {
      for (let k = 0; k < s.n; k++) {
        const v = k / (s.n - 1),
          j = s.start + k * 2;
        st.set([-1, v, i * 0.37, s.w * s.shape(v), 1, v, i * 0.37, s.w * s.shape(v)], j * 4);
        if (k < s.n - 1) idx.push(j, j + 1, j + 2, j + 2, j + 1, j + 3);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aT', new THREE.BufferAttribute(this.tan, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aS', new THREE.BufferAttribute(st, 4));
    g.setIndex(idx);
    this.u = { ...colorUniforms(colors), uT: { value: 0 }, uOn: { value: 0 }, uHeat: { value: 0 } };
    for (const k of ['uWing', 'uPulse', 'uPk']) this.u[k] = { value: 0 };
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({ ...PREMUL, uniforms: this.u, vertexShader: AURA_VS, fragmentShader: AURA_FS }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.mesh.name = 'beast-aura';
  }
  flush() {
    const { pos, tan } = this;
    for (const s of this.S) {
      const P = s.pts,
        last = s.n - 1;
      for (let k = 0; k <= last; k++) {
        const a = P[Math.max(0, k - 1)],
          b = P[Math.min(last, k + 1)],
          p = P[k];
        for (let e = 0; e < 2; e++) {
          const o = (s.start + k * 2 + e) * 3;
          pos[o] = p.x;
          pos[o + 1] = p.y;
          pos[o + 2] = p.z;
          tan[o] = b.x - a.x;
          tan[o + 1] = b.y - a.y;
          tan[o + 2] = b.z - a.z;
        }
      }
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.aT.needsUpdate = true;
  }
}

// ---------- 빛줄기: 베인 자국 · 기탄 · 충격파 살 (인스턴스 하나로 전부) ----------
const STREAK_VS = `
attribute vec3 iA, iB, iC; attribute vec4 iP, iQ;
varying vec2 vU; varying vec2 vW; varying vec3 vQ;
void main(){
  float v = position.y;
  vec3 d = iB - iA + iC*cos(v*3.14159)*3.14159, p = mix(iA, iB, v) + iC*sin(v*3.14159);
  vec4 mv = viewMatrix * vec4(p, 1.);
  vec3 t = normalize((viewMatrix * vec4(d, 0.)).xyz + vec3(1e-4));
  vec3 s = normalize(cross(t, normalize(mv.xyz)) + vec3(1e-5));
  mv.xyz += s * (position.x * iP.x + sin(v*3.14159)*iQ.x);
  vU = vec2(position.x, v); vW = iP.zw; vQ = vec3(iP.y, iQ.y, iQ.z);
  gl_Position = projectionMatrix * mv;
}`;
const STREAK_FS = `
uniform vec3 uC0, uC1, uC2;
varying vec2 vU; varying vec2 vW; varying vec3 vQ;
void main(){
  float u = (vU.y - vW.x) / max(1e-3, vW.y - vW.x);
  if (u <= 0. || u >= 1.) discard;
  float w = mix(pow(sin(u*3.14159), .7), pow(u, 1.3)*sqrt(1. - u)*2.5, vQ.z), d = 1. - abs(vU.x)/max(w, 1e-3);
  if (d <= 0.) discard;
  vec3 c = mix(uC0, uC1, smoothstep(0., .45, d));
  c = mix(c, uC2*1.25, smoothstep(.5, .85, d)*vQ.y*mix(1., u, vQ.z));
  float a = smoothstep(0., .35, d)*vQ.x;
  gl_FragColor = vec4(c*a*1.15, a*.8);
}`;
class Streaks {
  constructor(colors, max = 72) {
    this.max = max;
    this.list = [];
    const g = new THREE.InstancedBufferGeometry(),
      N = 16,
      p = [],
      idx = [];
    for (let i = 0; i <= N; i++) p.push(-1, i / N, 0, 1, i / N, 0);
    for (let i = 0; i < N; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setIndex(idx);
    this.at = {};
    for (const [k, n] of [
      ['iA', 3],
      ['iB', 3],
      ['iC', 3],
      ['iP', 4],
      ['iQ', 4],
    ]) {
      this.at[k] = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(k, this.at[k]);
    }
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        ...PREMUL,
        uniforms: colorUniforms(colors),
        vertexShader: STREAK_VS,
        fragmentShader: STREAK_FS,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.visible = false;
    this.mesh.name = 'beast-streaks';
  }
  add(o) {
    if (this.list.length >= this.max) this.list.shift();
    this.list.push({ t: 0, bow: 0, white: 1, ...o, a: o.a.clone(), b: o.b.clone() });
  }
  // 베인 자국: 가는 금이 먼저 남고(delay) 한 박자 뒤 터짐
  cut(a, b, { w = 0.34, delay = 0.28, dur = 0.26, bow = 0, onBurst } = {}) {
    this.add({ kind: 'cut', a, b, w, delay, dur, bow, onBurst });
  }
  // 기탄: 머리에서 목표까지 빛줄기가 달려감
  shot(a, b, { w = 0.16, speed = 46, len = 0.4, onHit } = {}) {
    this.add({ kind: 'shot', a, b, w, dur: Math.max(0.05, a.distanceTo(b) / speed), len, onHit });
  }
  // 휘어 날아가는 기탄: 혜성처럼 꼬리가 길고, 맞은 뒤 꼬리가 목표로 빨려 들어감
  comet(a, b, c, { w = 0.3, dur = 0.16, len = 0.75, onHit } = {}) {
    this.add({ kind: 'comet', a, b, c: c.clone(), w, dur, len, onHit });
  }
  // 흩날리는 깃
  feather(p, v, { w = 0.1, dur = 0.9, size = 0.4 } = {}) {
    this.add({ kind: 'flash', a: p, b: p.clone().addScaledVector(v, size / Math.max(0.1, v.length())), w, dur, vel: v.clone() });
  }
  // 번쩍하고 가늘어지며 사라지는 줄
  flash(a, b, { w = 0.3, dur = 0.25, bow = 0 } = {}) {
    this.add({ kind: 'flash', a, b, w, dur, bow });
  }
  update(dt) {
    const L = this.list,
      { iA, iB, iC, iP, iQ } = this.at;
    if (!L.length) {
      this.mesh.visible = false;
      return;
    }
    let n = 0;
    for (let i = 0; i < L.length; i++) {
      const s = L[i];
      s.t += dt;
      let w = s.w,
        al = 1,
        v0 = 0,
        v1 = 1,
        white = 1;
      if (s.vel) {
        s.a.addScaledVector(s.vel, dt);
        s.b.addScaledVector(s.vel, dt);
        s.vel.multiplyScalar(Math.exp(-dt * 2.6));
        s.vel.y -= dt * 1.6;
      }
      if (s.kind === 'comet') {
        const k = s.t / s.dur;
        if (k >= 1 && !s.done) {
          s.done = true;
          s.onHit?.(s.b);
        }
        if (k >= 1 + s.len) {
          L.splice(i--, 1);
          continue;
        }
        v0 = k - s.len;
        v1 = k + 0.05;
      } else if (s.kind === 'cut') {
        if (s.t < s.delay) {
          w = s.w * 0.16;
          al = 0.75;
          v1 = easeOut(s.t / 0.07);
          white = 0.35;
        } else {
          if (!s.done) {
            s.done = true;
            s.onBurst?.();
          }
          const k = (s.t - s.delay) / s.dur;
          if (k >= 1) {
            L.splice(i--, 1);
            continue;
          }
          w = s.w * (k < 0.18 ? 0.4 + (k / 0.18) * 0.9 : 1.3 * (1 - (k - 0.18) / 0.82));
          al = 1 - k * k;
        }
      } else {
        const k = s.t / s.dur;
        if (k >= 1) {
          L.splice(i--, 1);
          s.onHit?.(s.b);
          continue;
        }
        if (s.kind === 'shot') {
          v1 = k + s.len * 0.5;
          v0 = k - s.len * 0.5;
        } else {
          w = s.w * (1 - k);
          al = 1 - k * k;
        }
      }
      iA.setXYZ(n, s.a.x, s.a.y, s.a.z);
      iB.setXYZ(n, s.b.x, s.b.y, s.b.z);
      iP.setXYZW(n, w, al, v0, v1);
      iC.setXYZ(n, s.c?.x || 0, s.c?.y || 0, s.c?.z || 0);
      iQ.setXYZW(n, s.bow, white, s.kind === 'comet' ? 1 : 0, 0);
      n++;
    }
    for (const a of [iA, iB, iC, iP, iQ]) a.needsUpdate = true;
    this.mesh.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
  }
  clear() {
    this.list.length = 0;
    this.mesh.visible = false;
  }
}

// ---------- 문양: 착탄 고리 · 섬광 · 등 뒤 문양 · 조준 표식 · 발바닥 (인스턴스 하나로 전부) ----------
const KIND = { glow: 0, ring: 1, sigil: 2, lock: 3, paw: 4 };
const DECAL_VS = `
attribute vec3 dP; attribute vec4 dX; attribute vec3 dA;
varying vec2 vU; varying vec3 vA;
void main(){
  vec2 q = position.xy*dX.x;
  vec3 r = vec3(cos(dX.y), 0., -sin(dX.y)), f = vec3(sin(dX.y), 0., cos(dX.y));
  vec4 mv;
  if (dX.z < .5) mv = viewMatrix*vec4(dP + r*q.x + f*q.y, 1.);
  else if (dX.z < 1.5) { mv = viewMatrix*vec4(dP, 1.); mv.xy += q; }
  else mv = viewMatrix*vec4(dP + r*q.x + vec3(0., 1., 0.)*q.y, 1.);
  vU = position.xy; vA = vec3(dA.x, dA.y, dX.w);
  gl_Position = projectionMatrix*mv;
}`;
const DECAL_FS = `
uniform vec3 uC0, uC1, uC2;
varying vec2 vU; varying vec3 vA;
float band(float r, float c, float w){ return smoothstep(w, w*.25, abs(r - c)); }
vec2 blob(vec2 p, vec2 c, vec2 s){ float d = length((p - c)/s); return vec2(smoothstep(1.08, .94, d), smoothstep(.55, .95, d)*smoothstep(1.08, .98, d)); }
void main(){
  float r = length(vU), k = vA.y, a = 0., hot = 0.;
  if (r > 1.) discard;
  if (vA.z < .5) { a = pow(1. - r, 2.); hot = smoothstep(.62, 1.1, a); a *= .8; }
  else if (vA.z < 1.5) { float c = k*.9; a = band(r, c, .05 + .13*(1. - k)) + smoothstep(c - .5, c, r)*step(r, c)*.28; hot = band(r, c, .04)*.8; }
  else if (vA.z < 2.5) {
    float g = atan(vU.y, vU.x);
    a = band(r, .93, .035) + band(r, .62, .025) + band(r, .34, .03)*.8;
    float t1 = abs(fract((g + k)/6.28318*8.) - .5), t2 = abs(fract((g - k*1.7)/6.28318*24.) - .5);
    a += smoothstep(.1*(1.1 - r), 0., t1 - .02)*step(.34, r)*step(r, .93);
    a += smoothstep(.16, .1, t2)*step(.7, r)*step(r, .82)*.8;
    hot = clamp(a - .35, 0., 1.)*.75; a += (1. - r)*.18;
  } else if (vA.z < 3.5) {
    float g = atan(vU.y, vU.x) + k*2.;
    a = band(r, .8, .06)*step(.18, abs(fract(g/6.28318*4.) - .5)) + step(abs(fract(g/6.28318*4.) - .5), .035)*step(.5, r)*step(r, .98) + smoothstep(.12, .05, r);
    hot = a*.5;
  } else {
    vec2 b = blob(vU, vec2(0., -.22), vec2(.42, .34)) + blob(vU, vec2(-.56, .2), vec2(.17, .22)) + blob(vU, vec2(-.2, .5), vec2(.17, .24)) + blob(vU, vec2(.2, .5), vec2(.17, .24)) + blob(vU, vec2(.56, .2), vec2(.17, .22));
    hot = clamp(b.y*(1. - k*.5) + b.x*pow(1. - k, 3.), 0., 1.); a = min(b.x, 1.)*(.62 + .38*b.y) + (1. - r)*.35*(1. - k);
  }
  a = clamp(a, 0., 1.)*vA.x;
  vec3 c = mix(mix(uC0, uC1, clamp(a*1.15 - .1, 0., 1.)), uC2*1.1, hot*.8);
  gl_FragColor = vec4(c*a*1.15, a*(vA.z < .5 ? .55 : .94));
}`;
class Decals {
  constructor(colors, max = 48) {
    this.max = max;
    this.list = [];
    this.still = []; // 매 프레임 새로 채우는 것 (등 뒤 문양, 발밑 빛)
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.at = [3, 4, 3].map((n, i) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(['dP', 'dX', 'dA'][i], a);
      return a;
    });
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        ...PREMUL,
        uniforms: colorUniforms(colors),
        vertexShader: DECAL_VS,
        fragmentShader: DECAL_FS,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
    this.mesh.name = 'beast-decals';
  }
  // face: 0 바닥 · 1 화면 · 2 세로(yaw 방향을 바라봄) · size(k) 로 크기 변화
  add(kind, p, { r = 1, r1 = r, dur = 0.3, op = 1, face = 0, yaw = 0, spin = 0, hold = 0 } = {}) {
    if (this.list.length > this.max - 6) this.list.shift();
    this.list.push({ kind: KIND[kind], p: p.clone(), r, r1, dur, op, face, yaw, spin, hold, t: 0 });
  }
  update(dt) {
    let n = 0;
    const [P, X, A] = this.at,
      put = (o, r, op, prog) => {
        if (n >= this.max) return;
        P.setXYZ(n, o.p.x, o.p.y, o.p.z);
        X.setXYZW(n, r, o.yaw, o.face, o.kind);
        A.setXYZ(n++, op, prog, 0);
      };
    for (const o of this.still) put(o, o.r, o.op, o.spin);
    this.still.length = 0;
    for (let i = 0; i < this.list.length; i++) {
      const o = this.list[i];
      o.t += dt;
      const k = o.t / o.dur;
      if (k >= 1) {
        this.list.splice(i--, 1);
        continue;
      }
      const fade = k < o.hold ? 1 : 1 - ((k - o.hold) / (1 - o.hold)) ** 1.5;
      put(o, lerp(o.r, o.r1, easeOut(k)), o.op * fade, o.kind === 1 ? easeOut(k) : o.spin ? o.t * o.spin : k);
    }
    for (const a of this.at) a.needsUpdate = true;
    this.mesh.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
  }
  clear() {
    this.list.length = this.still.length = 0;
    this.mesh.visible = false;
  }
}

// ---------- 잔상: 그 순간의 뼈 자세를 그대로 얼린 실루엣 ----------
class Ghosts {
  constructor(src, color, n) {
    this.src = src;
    this.i = 0;
    this.G = Array.from({ length: n }, () => {
      const sk = new THREE.Skeleton(
        src.skeleton.bones,
        src.skeleton.boneInverses.map(m => m.clone()),
      );
      sk.computeBoneTexture();
      sk.update = () => {}; // 그리는 쪽이 매 프레임 지금 자세로 바꾸지 못하게
      const m = new THREE.SkinnedMesh(
        src.geometry,
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }),
      );
      m.bind(sk, src.bindMatrix);
      m.matrixAutoUpdate = false;
      m.frustumCulled = false;
      m.castShadow = false;
      m.raycast = () => {};
      m.visible = false;
      m.name = 'beast-ghost';
      return { m, sk, t: 0, dur: 0, op: 0 };
    });
  }
  snap(op = 0.6, dur = 0.3) {
    const g = this.G[this.i++ % this.G.length],
      s = this.src;
    s.skeleton.update();
    g.sk.boneMatrices.set(s.skeleton.boneMatrices.subarray(0, g.sk.boneMatrices.length));
    if (g.sk.boneTexture) g.sk.boneTexture.needsUpdate = true;
    g.m.matrix.copy(s.matrixWorld);
    g.m.matrixWorldNeedsUpdate = true;
    Object.assign(g, { t: 0, dur, op });
    g.m.visible = true;
  }
  update(dt) {
    for (const g of this.G) {
      if (!g.m.visible) continue;
      g.t += dt;
      const k = g.t / g.dur;
      if (k >= 1) g.m.visible = false;
      else g.m.material.opacity = g.op * (1 - k * k);
    }
  }
  clear() {
    for (const g of this.G) g.m.visible = false;
  }
}

const earShape = v => (1 - v) ** 0.75;
const tailShape = v => (0.3 + 0.85 * Math.sin(Math.PI * Math.min(1, v * 1.08) ** 0.85)) * (1 - v ** 4);
const wingShape = v => (0.35 + 0.8 * Math.sin(Math.PI * Math.min(1, v * 1.05) ** 0.7)) * (1 - v ** 5);

// lite: 폰에서는 잔상 개수만 줄임 (해상도·그림자·블룸은 건드리지 않음)
export async function buildBeast(id, fx, { lite = false } = {}) {
  const D = BEAST[id],
    R = D.ranged,
    H = 2.05;
  const actor = await makeActor(D.model || 'seoyun_meshy', H, null, { deblush: true });
  const root = new THREE.Group(),
    body = actor.holder; // 몸은 영웅 자리(root)에서 떨어져 순간이동·부양
  root.add(body);
  root.updateMatrixWorld(true);
  let skin = null;
  actor.hero.root.traverse(m => {
    if (m.isSkinnedMesh && !m.userData.ol) skin ||= m;
  });
  // 외곽선을 기운 색으로 (그리기 횟수 그대로)
  actor.hero.root.traverse(m => {
    if (!m.userData.ol) return;
    const old = m.material,
      nm = new THREE.MeshBasicMaterial({ color: D.colors[0], side: THREE.BackSide });
    nm.onBeforeCompile = old.onBeforeCompile;
    nm.customProgramCacheKey = old.customProgramCacheKey;
    m.material = nm;
  });

  const ears = [0, 1].map(() => ({ n: 7, w: 0.27, shape: earShape }));
  const tails = R
    ? [3.9, 3.9, 3.5, 3.5, 2.6, 2.6].map(len => ({ n: 18, w: 0.46, shape: wingShape, len }))
    : [2.5, 2.9, 2.5].map(len => ({ n: 18, w: 0.4, shape: tailShape, len }));
  const aura = new Aura(D.colors, [...ears, ...tails]),
    streaks = new Streaks(D.colors, R ? 128 : 72),
    decals = R ? new Decals(D.colors) : null,
    ghosts = new Ghosts(skin, D.ghost, lite ? 3 : 6);
  if (R) aura.u.uWing.value = 1;
  const orb = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: TEX.dot,
      color: D.color,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
  );
  orb.visible = false;
  orb.name = 'beast-orb';
  const extras = [aura.mesh, streaks.mesh, ...(R ? [decals.mesh] : []), orb, ...ghosts.G.map(g => g.m)];

  const run = runner(),
    hooks = {};
  const node = n => actor.bones[n] || actor.hero.root.getObjectByName(n);
  const at = (n, v = V()) => node(n).getWorldPosition(v);
  const pos = V(), // 몸의 월드 위치 (부양 높이 제외)
    home = V(),
    last = V(),
    from = V();
  let time = 0,
    transform = null,
    moving = false,
    walking = false,
    fresh = true,
    snapTails = true,
    hopT = 0,
    zip = 1,
    hover = 0,
    spread = 0,
    hoverV = 0,
    lift = 0, // 동작이 더 끌어올리는 높이
    raise = 0, // 날개를 위로 치켜듦 0~1
    raiseTo = 0,
    recoil = 0,
    spin = 0,
    sigil = 0, // 등 뒤 문양 크기
    sigilTo = 1,
    rows = [0, 0, 0], // 날개 줄마다 따로 펴짐 (스프링 → 활짝 폈다가 되튐)
    rowsV = [0, 0, 0],
    heat = 0,
    kick = 0,
    charge = 0,
    lean = 0,
    side = 1,
    combo = 0,
    aimP = null,
    aimW = 0,
    aimSide = 0,
    post = null; // 동작이 몸 위치를 직접 정할 때

  const dirYaw = () => V(Math.sin(root.rotation.y), 0, Math.cos(root.rotation.y));
  const mid = (p, y = 1) => V(p.x, fx.y0 + y, p.z);
  // 순간이동: 떠난 자리에 잔상, 지나간 자리에 베인 자국(한 박자 뒤 터짐)
  function blink(to, { cut = 0, op = 0.62 } = {}) {
    const d = Math.hypot(to.x - pos.x, to.z - pos.z);
    if (d > 0.25) ghosts.snap(op, 0.55);
    if (cut && d > 0.7) {
      const a = mid(pos, 0.95),
        b = mid(to, 0.95);
      streaks.flash(a, b, { w: 0.42, dur: 0.12 });
      const c = a.clone().lerp(b, 0.5);
      for (let i = -1; i <= 1; i += 2)
        streaks.cut(a.clone().setY(fx.y0 + 0.85 - i * 0.5), b.clone().setY(fx.y0 + 0.85 + i * 0.5), {
          w: 0.46,
          delay: cut,
          dur: 0.32,
          bow: i * rnd(0.1, 0.3),
          onBurst: i < 0 ? null : () => hooks.burst?.(c, 9),
        });
    }
    from.copy(pos);
    pos.copy(to);
    zip = 0;
  }
  // 발톱 자국 3줄
  function claw(p, yaw, { s = 1, delay = 0.14, w = 0.26, burst = 8, tilt = rnd(-0.7, 0.7) } = {}) {
    const r = V(Math.cos(yaw), 0, -Math.sin(yaw));
    for (let i = -1; i <= 1; i++) {
      const c = p.clone().addScaledVector(r, i * 0.42 * s),
        dx = Math.sin(tilt) * 0.95 * s,
        dy = Math.cos(tilt) * 0.95 * s;
      const a = c.clone().addScaledVector(r, dx).setY(c.y + dy),
        b = c.clone().addScaledVector(r, -dx).setY(c.y - dy * 0.75);
      streaks.cut(a, b, { w: w * s, delay, dur: 0.24, bow: 0.18 * s, onBurst: i ? null : () => hooks.burst?.(p, burst) });
    }
  }
  const strike = (clip, bone, lead, speed) => {
    const a = actor.play(clip, { fade: 0.05, speed });
    if (a) a.time = Math.max(0, actor.peak(clip, bone) - lead * speed);
  };
  function ringBurst(p, r, n, w) {
    const o = Math.random() * 6.28;
    for (let i = 0; i < n; i++) {
      const a = o + (i / n) * 6.283 + rnd(-0.12, 0.12),
        d = V(Math.sin(a), 0, Math.cos(a)),
        k = rnd(0.75, 1.15);
      streaks.flash(
        p.clone().addScaledVector(d, r * 0.18).setY(p.y + 0.12),
        p.clone().addScaledVector(d, r * k).setY(p.y + 0.12),
        { w, dur: rnd(0.28, 0.42) },
      );
    }
  }

  // ----- 근거리 (백호권성) -----
  function tigerAttack(t) {
    const clips = [
        ['JabL', 'LeftHand'],
        ['JabR', 'RightHand'],
        ['SpinKick', 'RightFoot'],
      ],
      n = combo++ % 3,
      [clip, bone] = clips[n],
      d = V(t.x - home.x, 0, t.z - home.z),
      dist = d.length() || 1,
      near = dist < 4.2,
      yaw = Math.atan2(d.x, d.z),
      hit = 0.1;
    side = -side;
    return {
      dur: n === 2 ? 0.36 : 0.27,
      hit,
      ev: [
        [
          0,
          () => {
            if (near) {
              const a = yaw + Math.PI + side * (n === 2 ? 0.25 : 0.95);
              post = V(t.x + Math.sin(a) * 1.35, 0, t.z + Math.cos(a) * 1.35);
              blink(post);
            }
            strike(clip, bone, hit, 2.1);
          },
        ],
        [
          hit,
          () => {
            const p = near ? mid(t, 1.1) : mid(home.clone().addScaledVector(d, 1.8 / dist), 1.1);
            claw(p, yaw, { s: n === 2 ? 1.35 : 0.95, tilt: side * (n === 2 ? 1.25 : 0.55), burst: n === 2 ? 12 : 6 });
            heat = 1;
          },
        ],
      ],
      done: () => (post = null),
    };
  }
  function tigerSpecial(t0) {
    const d = V(t0.x - home.x, 0, t0.z - home.z),
      L = d.length();
    if (L > 4) d.multiplyScalar(4 / L);
    const c = home.clone().add(d),
      N = 7,
      end = 0.98,
      ev = [];
    const a0 = Math.atan2(-d.x, -d.z);
    for (let i = 0; i < N; i++) {
      const tt = 0.04 + i * 0.085;
      ev.push([
        tt,
        () => {
          const a = a0 + i * 2.51; // 별 모양으로 가로지름
          const to = V(c.x + Math.sin(a) * 2.5, 0, c.z + Math.cos(a) * 2.5),
            p0 = mid(pos, rnd(0.7, 1.6)),
            p1 = mid(to, rnd(0.7, 1.6));
          blink(to, { op: 0.75 });
          post = to;
          strike(i % 2 ? 'JabL' : 'JabR', i % 2 ? 'LeftHand' : 'RightHand', 0.04, 2.2);
          streaks.flash(p0, p1, { w: 0.4, dur: 0.1 });
          streaks.cut(p0, p1, { w: 0.5, delay: end - tt, dur: 0.34, bow: rnd(-0.4, 0.4) });
          heat = 1;
          hooks.whoosh?.();
        },
      ]);
    }
    ev.push([
      0.04 + N * 0.085,
      () => {
        post = null;
        blink(home, { op: 0.75 });
        strike('Slam', 'RightHand', 0.02, 0.9);
      },
    ]);
    // 멈춤 → 그어 둔 자국이 한꺼번에 터짐
    ev.push([
      end,
      () => {
        const p = V(c.x, fx.y0, c.z);
        claw(mid(c, 1.3), root.rotation.y, { s: 2.6, delay: 0, w: 0.3, burst: 34, tilt: 0.5 });
        ringBurst(p, 4.2, lite ? 8 : 12, 0.2);
        fx.ring(p, D.color, { r1: 4.6, dur: 0.45, w: 0.5 });
        hooks.boom?.(p, 0.42);
        heat = 1.4;
      },
    ]);
    return { dur: end + 0.22, hit: end, ev, done: () => (post = null) };
  }

  // ----- 원거리 (천기권사): 공중에서 아래로 손바닥 기탄 -----
  const tip = k => {
    const s = aura.S[2 + (k % tails.length)];
    return s.pts[Math.round(s.n * 0.8)].clone();
  };
  const pulse = k => {
    aura.u.uPulse.value = 0;
    aura.u.uPk.value = Math.max(aura.u.uPk.value, k);
  };
  function feathers(p, n, sp, up = 1) {
    for (let i = 0; i < (lite ? Math.ceil(n * 0.6) : n); i++) {
      const a = Math.random() * 6.283,
        v = rnd(0.4, 1) * sp;
      streaks.feather(p, V(Math.sin(a) * v, rnd(-0.2, 0.9) * up * sp * 0.5, Math.cos(a) * v), {
        w: rnd(0.07, 0.13),
        size: rnd(0.35, 0.7),
        dur: rnd(0.6, 1.1),
      });
    }
  }
  function impact(q, big) {
    const g = V(q.x, fx.y0 + 0.16, q.z),
      air = q.y > fx.y0 + 1.5;
    decals.add('glow', q, { r: big ? 1.9 : 0.85, r1: big ? 2.6 : 1.1, dur: big ? 0.22 : 0.13, face: 1, op: big ? 1 : 0.85 });
    decals.add('ring', air ? q : g, { r: big ? 3 : 1.25, dur: big ? 0.42 : 0.26, face: air ? 1 : 0 });
    if (air) return;
    // 땅에서 치솟는 빛 살
    for (let i = 0; i < (big ? 7 : 3); i++) {
      const a = Math.random() * 6.283,
        o = big ? rnd(0.2, 1.1) : rnd(0.05, 0.4),
        f = g.clone().add(V(Math.sin(a) * o, -0.1, Math.cos(a) * o));
      streaks.flash(f, f.clone().add(V(Math.sin(a) * o * 0.9, rnd(0.8, 1.5) * (big ? 2 : 0.9), Math.cos(a) * o * 0.9)), {
        w: big ? 0.24 : 0.14,
        dur: rnd(0.16, 0.3),
      });
    }
    if (big) ringBurst(g, 2.3, lite ? 6 : 9, 0.15);
  }
  // 날개 끝 기탄: 바깥으로 크게 휘었다가 목표로 빨려 들어감
  function feather(t, k, { jit = 0.5, i = 0, arc = 1, dur = 0.17 } = {}) {
    const a = tip(k),
      b = V(t.x + rnd(-jit, jit), fx.y0 + (t.fly ? 3 : 0.3), t.z + rnd(-jit, jit)),
      c = a.clone().sub(at('Spine02'));
    c.setLength(a.distanceTo(b) * 0.24 * arc).add(V(0, rnd(0.2, 0.9) * arc, 0));
    decals.add('glow', a, { r: 0.55, r1: 0.25, dur: 0.09, face: 1, op: 0.75 });
    streaks.comet(a, b, c, {
      w: 0.3,
      dur,
      onHit: q => {
        impact(q, false);
        hooks.burst?.(q, 3);
      },
    });
    kick = Math.max(kick, 0.35);
    heat = Math.max(heat, 0.75);
    pulse(0.4);
    hooks.shot?.(false, i);
  }
  // 두 손 강타: 굵은 빛이 내리꽂히고 몸이 뒤로 밀림. 실제 장풍이 나가는 순간과 맞물림
  function slam(t) {
    aimP = mid(t, t.fly ? 3 : 0.4);
    aimSide = 0;
    const a = at('LeftHand').lerp(at('RightHand'), 0.5),
      b = V(t.x, fx.y0 + (t.fly ? 3 : 0.25), t.z);
    streaks.flash(a, b, { w: 0.62, dur: 0.2 });
    for (const s of [-1, 1])
      streaks.comet(a, b, V(Math.cos(root.rotation.y) * s * 0.9, 0.5, -Math.sin(root.rotation.y) * s * 0.9), {
        w: 0.34,
        dur: 0.1,
      });
    decals.add('glow', a, { r: 1.5, r1: 0.6, dur: 0.16, face: 1 });
    decals.add('ring', a, { r: 1.7, dur: 0.24, face: 2, yaw: root.rotation.y });
    impact(b, true);
    hooks.burst?.(b, 14);
    feathers(at('Spine02'), 5, 4);
    recoil = 1;
    kick = 1.2;
    heat = Math.max(heat, 1.3);
    pulse(1.4);
    hooks.shot?.(true, 0);
  }
  const live = t => hooks.live?.(t) || t;
  // 묘왕파: 보이지 않는 거대한 맹수가 달려 나감 — 발자국이 번갈아 찍히고 푸른 파도가 밀려감 (p = 실제 판정 위치)
  function rush(p, yaw, w) {
    if (!w.p) Object.assign(w, { p: p.clone(), d: 0, n: 0 });
    const r = V(Math.cos(yaw), 0, -Math.sin(yaw)),
      f = V(Math.sin(yaw), 0, Math.cos(yaw)),
      y = fx.y0;
    w.d += Math.hypot(p.x - w.p.x, p.z - w.p.z);
    w.p.copy(p);
    const c = V(p.x, y + 1.5, p.z);
    decals.still.push({ kind: KIND.ring, p: c, r: 2.7, yaw, face: 2, op: 0.95, spin: 0.82 });
    decals.still.push({ kind: KIND.glow, p: c, r: 2.1, yaw: 0, face: 1, op: 0.55, spin: 0 });
    while (w.d >= w.n * 2.1) {
      const s = w.n++ % 2 ? -1 : 1,
        q = V(p.x, y + 0.18, p.z).addScaledVector(r, s * 0.95);
      decals.add('paw', q, { r: 1.35, r1: 1.6, dur: 1.1, hold: 0.5, yaw: yaw + Math.PI + s * 0.12 });
      decals.add('ring', q, { r: 2.4, dur: 0.32 });
      for (let i = 0; i < (lite ? 3 : 5); i++) {
        const a = q.clone().addScaledVector(r, s * rnd(-0.3, 1.1)).addScaledVector(f, rnd(-0.8, 0.8));
        streaks.flash(a, a.clone().addScaledVector(r, s * rnd(0.4, 1.2)).addScaledVector(f, 0.7).setY(y + rnd(1.4, 3)), {
          w: 0.26,
          dur: rnd(0.22, 0.4),
        });
      }
      // 옆으로 갈라지는 물살
      for (const k of [-1, 1])
        streaks.flash(c.clone().addScaledVector(r, k * 1.5).addScaledVector(f, -3.2).setY(y + 0.5), c.clone().addScaledVector(r, k * 0.5).addScaledVector(f, 1.4), { w: 0.4, dur: 0.22, bow: k * 0.2 });
      hooks.burst?.(q, 6);
      hooks.quake?.(0.2);
    }
  }
  // 두두두두두두 — 쾅: 좌우 날개가 번갈아 점점 빠르게, 마지막은 두 손으로
  function dragonAttack(t) {
    const T = [0, 0.05, 0.095, 0.133, 0.165, 0.192],
      ev = T.map((x, i) => [x, () => feather(live(t), [0, 1, 2, 3, 4, 5][i], { jit: 0.55, i })]);
    ev.unshift([0, () => ((aimP = mid(t, 0.6)), (aimSide = 0), (raiseTo = 0.35))]);
    ev.push([0.235, () => ((raiseTo = 0), slam(live(t)))]);
    return { dur: 0.5, hit: 0.235, ev };
  }
  // 필살: 솟구쳐 조준 → 깃 폭격 → 한 박자 정적 → 내려꽂기
  function dragonSpecial(t0) {
    const ev = [],
      n = lite ? 20 : 28,
      rain = 0.34,
      still = 1.16,
      boom = 1.44;
    let c = null;
    const list = () => {
      const F = hooks.foes?.(15) || [];
      return F.length ? F : [live(t0)];
    };
    ev.push([
      0,
      () => {
        actor.play('Charge', { fade: 0.1, speed: 1.4 });
        lift = 1.3;
        raiseTo = 1;
        sigilTo = 1.75;
        aimP = null;
        for (const f of list().slice(0, 6))
          decals.add('lock', mid(f, 0.2), { r: 2.2, r1: 0.95, dur: 1.4, hold: 0.8, spin: 1.6 });
        fx.converge(() => at('Spine02'), D.color, { n: lite ? 24 : 40, r: 3.4, dur: 0.32 });
        streaks.flash(mid(home, 0), mid(home, 6.5), { w: 0.9, dur: 0.3 });
      },
    ]);
    for (let i = 0; i < n; i++) {
      const k = i / n; // 뒤로 갈수록 촘촘하게
      ev.push([
        rain + (still - 0.06 - rain) * (1 - (1 - k) ** 1.5),
        () => {
          raiseTo = 0.25;
          const F = list();
          feather(F[i % F.length], i, { jit: 0.9, i: i % 8, arc: rnd(0.9, 1.7), dur: 0.2 });
        },
      ]);
    }
    // 정적: 날개를 다 치켜들고 두 손 위로 기운이 응축
    ev.push([
      still,
      () => {
        const F = list(),
          L = live(t0);
        c = V(L.x, 0, L.z);
        if (F.length > 1) c.lerp(V(F.reduce((a, f) => a + f.x, 0) / F.length, 0, F.reduce((a, f) => a + f.z, 0) / F.length), 0.5);
        raiseTo = 1.25;
        lift = 1.9;
        aimP = null;
        const o = at('Head');
        o.y += 1.1;
        decals.add('glow', o, { r: 0.3, r1: 2.3, dur: boom - still + 0.04, hold: 0.9, face: 1 });
        decals.add('ring', o, { r: 2.6, r1: 0.3, dur: boom - still, hold: 0.7, face: 1 });
        fx.converge(() => at('Head').setY(at('Head').y + 1.1), 0xffffff, { n: lite ? 26 : 44, r: 3.6, dur: boom - still });
        decals.add('lock', mid(c, 0.2), { r: 5, r1: 3, dur: boom - still, hold: 0.95, spin: 3 });
        hooks.hush?.();
      },
    ]);
    ev.push([
      boom,
      () => {
        const g = V(c.x, fx.y0 + 0.18, c.z),
          o = at('Head').add(V(0, 0.9, 0)),
          yaw = root.rotation.y;
        raiseTo = -0.5; // 날개를 힘껏 내리침
        lift = 0.5;
        aimP = mid(c, 0.2);
        aimSide = 0;
        streaks.flash(o, g, { w: 1.5, dur: 0.42 });
        streaks.flash(o, g, { w: 0.8, dur: 0.6 });
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * 6.283;
          streaks.comet(o, g, V(Math.sin(a) * 1.7, 0.2, Math.cos(a) * 1.7), { w: 0.4, dur: 0.12, len: 0.9 });
        }
        decals.add('glow', g.clone().setY(g.y + 0.8), { r: 2.8, r1: 3.8, dur: 0.22, face: 1, op: 0.85 });
        decals.add('ring', g, { r: 7, dur: 0.6 });
        decals.add('paw', g, { r: 2.4, r1: 3.3, dur: 1.5, hold: 0.55, yaw: yaw + Math.PI });
        ringBurst(g, 6, lite ? 12 : 18, 0.28);
        feathers(at('Spine02'), 16, 7);
        hooks.burst?.(g, 40);
        hooks.boom?.(g, 0.62);
        recoil = 2;
        kick = 2;
        heat = 1.8;
        pulse(2);
      },
    ]);
    // 여진: 빛기둥이 바깥으로 번져 나감
    [0.09, 0.18, 0.27].forEach((x, j) =>
      ev.push([
        boom + x,
        () => {
          const N = lite ? 6 : 7 + j * 2,
            R0 = 1.5 + j * 1.45;
          for (let i = 0; i < N; i++) {
            const a = (i / N) * 6.283 + j * 0.4,
              f = V(c.x + Math.sin(a) * R0, fx.y0, c.z + Math.cos(a) * R0);
            streaks.flash(f, f.clone().add(V(Math.sin(a) * 0.5, rnd(2, 3.4) - j * 0.5, Math.cos(a) * 0.5)), { w: 0.36 - j * 0.06, dur: 0.32 });
          }
          decals.add('ring', V(c.x, fx.y0 + 0.17, c.z), { r: 3.5 + j * 2, dur: 0.4, op: 0.7 });
          hooks.quake?.(0.3 - j * 0.07);
        },
      ]),
    );
    return { dur: 1.95, hit: rain, ev, done: () => ((lift = raiseTo = 0), (sigilTo = 1)) };
  }

  function play(name) {
    if (run.busy || transform) return null;
    const t = hooks.target || mid(home.clone().addScaledVector(dirYaw(), R ? 6 : 2));
    const act = R
      ? name === 'special'
        ? dragonSpecial(t)
        : dragonAttack(t)
      : name === 'special'
        ? tigerSpecial(t)
        : tigerAttack(t);
    const done = act.done;
    run.start({
      ...act,
      done: () => {
        done?.();
        walking = null;
      },
    });
    return act;
  }
  function loopClip() {
    const want = moving && !R;
    if (run.busy || transform || walking === want) return;
    walking = want;
    if (want) actor.play('Run', { loop: true, fade: 0.08, speed: 1.3 });
    else actor.idle(0.2);
  }
  function assemble() {
    run.stop();
    post = null;
    fresh = snapTails = true;
    hover = spread = kick = charge = lean = aimW = 0;
    hoverV = lift = raise = raiseTo = recoil = spin = sigil = 0;
    sigilTo = 1;
    rows.fill(0);
    rowsV.fill(0);
    heat = 1.6;
    aura.u.uOn.value = 0;
    walking = null;
    transform = { t: 0, lit: false, open: false };
    actor.play('Charge', { fade: 0, speed: 1.6 });
  }
  // 변신: 0.08초 웅크림 → 충격파와 함께 귀 → 꼬리 순서로 점화
  function ignite() {
    const p = V(home.x, fx.y0, home.z);
    fx.ring(p, 0xffffff, { r1: 3.2, dur: 0.3, w: 0.5 });
    fx.ring(p, D.color, { r1: 6.4, dur: 0.5, w: 1 });
    fx.disc(p, D.color, { r: 5, dur: 0.4, op: 0.9 });
    ringBurst(p, 6, lite ? 12 : 20, 0.26);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.28 + rnd(-0.2, 0.2),
        q = p.clone().add(V(Math.sin(a) * rnd(0.8, 1.5), 0, Math.cos(a) * rnd(0.8, 1.5)));
      streaks.flash(q, q.clone().setY(q.y + rnd(2.4, 5)), { w: 0.22, dur: rnd(0.25, 0.4), bow: rnd(-0.3, 0.3) });
    }
    ghosts.snap(0.8, 0.3);
    if (R) {
      // 나선으로 감아 오르는 기운
      for (let i = 0; i < 12; i++) {
        const a = i * 0.9,
          y = i * 0.42,
          q = e => V(p.x + Math.sin(e) * 1.25, p.y + y + (e - a) * 0.5, p.z + Math.cos(e) * 1.25),
          m = q(a + 0.65),
          u = q(a),
          w = q(a + 1.3);
        streaks.add({ kind: 'flash', a: u, b: w, c: m.sub(u.clone().lerp(w, 0.5)), w: 0.26, dur: 0.16 + i * 0.018 });
      }
      streaks.flash(p, p.clone().setY(p.y + 8), { w: 0.85, dur: 0.16 });
      decals.add('sigil', p.clone().setY(p.y + 0.17), { r: 1.5, r1: 4.2, dur: 0.7, hold: 0.5, spin: 3 });
    }
    hooks.ignite?.(p);
  }
  // 정점: 날개가 튕기듯 펴지며 공중 충격파
  function unfurl() {
    const b = at('Spine02'),
      yaw = root.rotation.y;
    decals.add('glow', b, { r: 2.6, r1: 1.2, dur: 0.1, face: 1, op: 0.7 });
    decals.add('ring', b, { r: 5.4, dur: 0.2, face: 2, yaw });
    decals.add('ring', b, { r: 3.6, dur: 0.15, face: 1 });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * 6.283,
        d = V(Math.cos(yaw) * Math.cos(a), Math.sin(a), -Math.sin(yaw) * Math.cos(a));
      streaks.flash(b.clone().addScaledVector(d, 0.9), b.clone().addScaledVector(d, rnd(2.6, 4.6)), { w: 0.2, dur: rnd(0.1, 0.2) });
    }
    feathers(b, 18, 6);
    heat = 2;
    pulse(2.2);
    hooks.unfurl?.(b);
  }

  // ----- 귀·꼬리 모양 -----
  const _f = V(),
    _r = V(),
    _t = V(),
    _o = V();
  function shapeAura(dt) {
    const yaw = body.rotation.y + root.rotation.y;
    _f.set(Math.sin(yaw), 0, Math.cos(yaw));
    _r.set(Math.cos(yaw), 0, -Math.sin(yaw));
    const S = aura.S,
      pop = transform?.lit ? 1 + 0.55 * Math.sin(Math.PI * clamp01((transform.t - 0.08) / 0.42)) : 1,
      scale = root.scale.x;
    // 귀: 머리 방향을 따라감
    const head = at('Head'),
      top = node('head_end') ? at('head_end') : head.clone().setY(head.y + 0.6),
      up = top.clone().sub(head).normalize(),
      front = node('headfront') ? at('headfront').sub(head).normalize() : _f.clone(),
      right = V().crossVectors(up, front).normalize(),
      hh = top.distanceTo(head);
    for (let e = 0; e < 2; e++) {
      const s = e ? -1 : 1,
        E = S[e],
        tw = Math.sin(time * 7 + e * 2) * 0.05 + heat * 0.08;
      _o.copy(head).addScaledVector(up, hh * 0.8).addScaledVector(right, s * hh * 0.42);
      for (let k = 0; k < E.n; k++) {
        const v = k / (E.n - 1),
          L = 0.85 * scale * pop * v;
        E.pts[k]
          .copy(_o)
          .addScaledVector(up, L)
          .addScaledVector(right, s * L * (0.34 + tw))
          .addScaledVector(front, -L * v * 0.3);
      }
    }
    // 꼬리: 엉덩이에서 나와 늦게 따라옴 → 순간이동하면 궤적이 그대로 잔상 꼬리가 됨. 원거리는 날개로 펴짐
    const hip = at('Hips').addScaledVector(_f, -0.14 * scale),
      back = at('Spine02').addScaledVector(_f, -0.16 * scale);
    tails.forEach((T, i) => {
      const E = S[2 + i],
        L = T.len * pop * (1 + heat * 0.06);
      for (let k = 0; k < E.n; k++) {
        const v = k / (E.n - 1),
          wave = Math.sin(time * 3.4 - v * 3.8 + i * 1.7);
        if (!R) {
          const a = (i - 1) * 0.78 + wave * 0.16 * v,
            out = L * (0.62 * Math.sin(v * 1.75)),
            y = L * (0.05 + 0.86 * v ** 1.7) - 0.12 * Math.sin(v * Math.PI);
          _t.copy(hip)
            .addScaledVector(_f, -Math.cos(a) * out)
            .addScaledVector(_r, Math.sin(a) * out + wave * 0.2 * v)
            .addScaledVector(UP, y);
        } else {
          const s = i % 2 ? -1 : 1,
            row = i >> 1,
            flap = Math.sin(time * 2.4 - v * 1.4) * 0.1 - kick * 0.16,
            el = [0.95, 0.38, -0.2][row] + flap * (0.4 + v) + raise * [0.45, 0.75, 1][row] * (0.5 + 0.5 * v),
            o = rows[row],
            side1 = s * Math.cos(el) * L * v,
            up1 = Math.sin(el) * L * v + Math.sin(v * Math.PI) * 0.55,
            back1 = L * (0.1 + 0.3 * v) * v,
            fa = s * (0.2 + row * 0.22),
            side0 = Math.sin(fa) * L * v * 0.8 + wave * 0.12 * v,
            up0 = -L * v * (0.25 + row * 0.12) + 0.2 * Math.sin(v * 3),
            back0 = L * v * 0.85;
          _t.copy(hip)
            .lerp(back, o)
            .addScaledVector(_r, lerp(side0, side1, o))
            .addScaledVector(UP, lerp(up0, up1, o))
            .addScaledVector(_f, -lerp(back0, back1, o));
        }
        const P = E.pts[k];
        if (snapTails || k === 0) P.copy(_t);
        else P.lerp(_t, 1 - Math.exp(-dt * (R ? 30 - 17 * v : 26 - 18 * v)));
      }
    });
    snapTails = false;
    aura.flush();
  }

  // rdt: 슬로우를 벗긴 시간 (변신 점화·오라는 슬로우 중에도 제 속도로 타오름)
  function update(dt, rdt = dt) {
    time += rdt;
    home.copy(root.position);
    home.y = 0;
    if (fresh) {
      pos.copy(home);
      last.copy(home);
      fresh = false;
      zip = 1;
    }
    if (transform) {
      const T = transform;
      T.t += rdt;
      if (!T.lit && T.t >= 0.08) {
        T.lit = true;
        ignite();
      }
      aura.u.uOn.value = T.lit ? easeOut((T.t - 0.08) / 0.3) : 0;
      if (R && !T.open && T.t >= 0.34) {
        T.open = true;
        unfurl();
      }
      if (T.t >= 0.56) {
        transform = null;
        walking = null;
        aura.u.uOn.value = 1;
        streaks.flash(mid(home, 0.2), mid(home, 6), { w: 0.6, dur: 0.22 });
        fx.ring(V(home.x, fx.y0, home.z), D.color, { r1: 4, dur: 0.4, w: 0.4 });
      }
    }
    run.update(dt);
    loopClip();

    // 몸 위치: 동작 중이면 동작이 정한 곳, 이동 중 근거리는 끊어서 순간이동, 나머지는 영웅 자리
    const gap = Math.hypot(home.x - pos.x, home.z - pos.z);
    if (post) {
      if (Math.hypot(home.x - post.x, home.z - post.z) > 8) post = null;
    } else if (gap > 9) {
      pos.copy(home); // 워프 등
      snapTails = true;
      zip = 1;
    } else if (R || transform) {
      pos.copy(home);
    } else if (moving) {
      hopT -= dt;
      if (hopT <= 0 && gap > 0.3) {
        blink(home, { cut: 0.3, op: 0.9 });
        hopT = 0.2;
      }
    } else if (gap > 0.02) {
      if (gap > 0.6) blink(home, { cut: 0.3, op: 0.9 });
      else pos.copy(home);
    }
    if (!moving) hopT = 0.03;
    zip = Math.min(1, zip + dt / 0.05);
    const z = ease(zip),
      bx = lerp(from.x, pos.x, z),
      bz = lerp(from.z, pos.z, z);

    // 부양: 서서 쏠 때 높고 날개 활짝, 움직이면 낮게 날며 반쯤 접음
    const k = Math.min(1, rdt * 7),
      lit = !transform || transform.t > 0.22;
    if (R) {
      // 떠오름: 변신 때는 회전하며 솟구쳤다가 제 높이로 내려앉음
      const rise = transform && transform.lit,
        want = rise ? 3.5 : lit ? (moving ? 1.35 : 1.95) + lift : 0,
        h = Math.min(0.033, rdt);
      hoverV += ((want - hover) * (rise ? 260 : 60) - hoverV * (rise ? 24 : 13)) * h;
      hover = Math.max(0, hover + hoverV * h);
      spin = rise ? (1 - easeOut((transform.t - 0.08) / 0.3)) * -6.283 : 0;
      const open = transform ? (transform.open ? 1 : 0) : moving && !run.busy ? 0.55 : 1;
      spread += (open - spread) * k;
      for (let j = 0; j < 3; j++) {
        const go = transform && transform.t < 0.34 + j * 0.035 ? 0 : open;
        rowsV[j] += ((go - rows[j]) * 340 - rowsV[j] * 17) * h;
        rows[j] += rowsV[j] * h;
      }
      raise += (raiseTo - raise) * Math.min(1, dt * (raiseTo < raise ? 26 : 11));
      recoil *= Math.exp(-dt * 7);
      sigil += ((transform && !transform.open ? 0 : sigilTo * (moving && !run.busy ? 0.75 : 1)) - sigil) * Math.min(1, rdt * 12);
      lean += ((moving ? 0.42 : run.busy || charge > 0 ? 0.2 : 0.05) - lean) * k;
    } else lean += ((moving ? 0.25 : 0) - lean) * k;
    const y = R ? hover + Math.sin(time * 2.4) * 0.09 * spread + kick * 0.1 : 0;
    root.updateMatrixWorld(true);
    body.position.set(zip < 1 || !R ? bx : pos.x, root.position.y + y, zip < 1 || !R ? bz : pos.z);
    if (R && recoil > 0.01) {
      const d = dirYaw();
      body.position.addScaledVector(d, -recoil * 0.4);
      body.position.y += recoil * 0.12;
    }
    root.worldToLocal(body.position);
    body.rotation.y = spin;
    if (post && hooks.target) {
      const g = hooks.target;
      body.rotation.y = Math.atan2(g.x - pos.x, g.z - pos.z) - root.rotation.y;
    }
    actor.hero.root.rotation.x = lean;
    actor.update(dt);
    // 원거리: 쏘는 팔을 목표로 뻗고, 떠 있는 동안 다리는 뒤로 살짝
    aimW += ((R && (run.busy || charge > 0) && aimP ? 1 : 0) - aimW) * Math.min(1, dt * 14);
    body.updateMatrixWorld(true);
    if (R && aimP && aimW > 0.02) {
      const both = charge > 0 && !run.busy;
      actor.aim('Right', aimP, aimW * (both || aimSide > 0 ? 1 : 0.55));
      actor.aim('Left', aimP, aimW * (both || aimSide < 0 ? 1 : 0.55));
    }
    if (R && hover > 0.1) {
      const w = Math.min(1, hover);
      node('LeftUpLeg').rotateX(0.35 * w + Math.sin(time * 2.1) * 0.08);
      node('RightUpLeg').rotateX(-0.12 * w + Math.sin(time * 2.1 + 1.4) * 0.08);
      node('LeftLeg').rotateX(-0.75 * w);
      node('RightLeg').rotateX(-0.4 * w);
    }
    body.updateMatrixWorld(true);

    // 장풍 충전: 두 손 앞에 기운이 뭉치고 오라가 밝아짐
    orb.visible = charge > 0.02 && !run.busy;
    if (orb.visible) {
      orb.position.copy(at('LeftHand')).lerp(at('RightHand'), 0.5);
      orb.scale.setScalar((0.5 + charge * 1.5) * (1 + Math.sin(time * 40) * 0.07));
      heat = Math.max(heat, charge * 0.9);
    }
    heat *= Math.exp(-rdt * 4.5);
    kick *= Math.exp(-dt * 11);
    aura.u.uT.value = time;
    aura.u.uHeat.value = R ? Math.min(heat, 1) : heat;
    shapeAura(rdt);
    if (R) {
      aura.u.uPulse.value += rdt * 5;
      aura.u.uPk.value *= Math.exp(-rdt * 5);
      // 늘 켜진 것: 등 뒤 문양, 발밑에 비치는 빛
      const bk = at('Spine02').addScaledVector(_f, -0.55);
      if (sigil > 0.03)
        decals.still.push({ kind: KIND.sigil, p: bk, r: sigil * (1.45 + kick * 0.12), yaw: root.rotation.y, face: 2, op: Math.min(1, 0.5 + heat * 0.35), spin: time * 0.9 });
      decals.still.push({ kind: KIND.glow, p: mid(home, 0.15), r: 1.7 + heat * 0.5, yaw: 0, face: 0, op: Math.min(0.5, hover * 0.18) * (0.7 + heat * 0.3), spin: 0 });
      decals.update(dt);
    }
    ghosts.update(rdt);
    streaks.update(dt);
  }

  return {
    beast: true,
    ranged: R,
    root,
    extras,
    hooks,
    update,
    play,
    assemble,
    move: on => (moving = !!on),
    // k: 장풍 충전 0~1 (0 = 안 함), t: 목표
    setCharge(k, t) {
      const was = charge;
      charge = k;
      if (k > 0 && t) aimP = mid(t, t.fly ? 3 : 0.9);
      if (!R || run.busy || transform) return;
      // 모으는 동안 날개를 치켜들며 좌우 견제 기탄 두 번 → 강타로 이어지는 리듬
      raiseTo = k * 0.8;
      if (t)
        [0.3, 0.65].forEach((x, i) => {
          if (was < x && k >= x) for (const w of [0, 1]) feather(t, i * 2 + w, { i, arc: 1.3, dur: 0.2 });
        });
    },
    hoverY: () => (R ? hover : 0),
    rush: R ? rush : null,
    muzzle: () => at('LeftHand').lerp(at('RightHand'), 0.5),
    clear() {
      run.stop();
      transform = post = null;
      streaks.clear();
      decals?.clear();
      ghosts.clear();
      orb.visible = false;
    },
    dbg: {
      A: [actor],
      aura,
      streaks,
      ghosts,
      decals,
      get state() {
        return { hover, spread, moving, transform: !!transform, pos: pos.toArray(), act: run.busy };
      },
    },
    get acting() {
      return run.busy;
    },
    height: 2.4,
    center: 1.1,
    name: D.name,
    color: D.color,
    busy: () => run.busy || !!transform,
  };
}
