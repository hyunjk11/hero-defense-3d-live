// 세라핌 사신 수녀 Q '생명수확': 영웅 뒤에서 큰 사신이 솟아올라 낫으로 한 번 크게 베고 사라진다.
// 판정과 회복은 heroes/advfx.js 가 하고 여기는 그림만. 갱신 함수(dt => 계속 여부)를 돌려준다.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { scene } from './scene.js';

const mat = (c, o, add) =>
  new THREE.MeshBasicMaterial({
    color: c,
    transparent: true,
    opacity: o,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
const drop = g => {
  scene.remove(g);
  g.traverse(o => {
    if (o.isMesh) {
      o.geometry.dispose();
      o.material.dispose();
    }
  });
};

// 사신 모델(models/reaper_spirit.glb, 색 없는 형체)을 영혼처럼 비치는 재질로 그린다. 처음 한 번만 받아 둔다.
let model = null,
  loading = null;
export function preloadReaper() {
  if (!loading)
    loading = new GLTFLoader()
      .loadAsync('models/reaper_spirit.glb')
      .then(g => {
        const box = new THREE.Box3().setFromObject(g.scene),
          size = box.getSize(new THREE.Vector3()),
          mid = box.getCenter(new THREE.Vector3()),
          k = 7 / size.y;
        g.scene.position.set(-mid.x * k, -box.min.y * k, -mid.z * k);
        g.scene.scale.setScalar(k);
        model = g.scene;
      })
      .catch(() => {});
  return loading;
}
const spirit = col =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: { uCol: { value: new THREE.Color(col) }, uOp: { value: 0 }, uCut: { value: 0 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying float vY;
      void main(){ vec4 w = modelMatrix * vec4(position,1.0); vY = w.y; vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 uCol; uniform float uOp; uniform float uCut; varying vec3 vN; varying vec3 vV; varying float vY;
      void main(){ if (vY < uCut) discard; float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);
        vec3 c = mix(vec3(0.05,0.06,0.14), uCol * 1.6 + 0.25, f) + vec3(0.55,0.75,1.0) * smoothstep(0.5, 0.0, vY - uCut) * 0.6;
        gl_FragColor = vec4(c, uOp * (0.78 + 0.22 * f) * smoothstep(0.0, 1.6, vY + 0.4)); }`,
  });

// pos = 맞을 적들이 있는 자리(사신은 그 바로 앞, 영웅 쪽에 솟는다) · face = 베는 방향(월드 Y각) · wind = 솟아오르는 시간(초, 끝나는 순간 벤다) · col = 전직 색
export function reaperStrike(pos, face, wind, col) {
  preloadReaper();
  const root = new THREE.Group(),
    m = spirit(col);
  let body = null,
    t = 0;
  root.position.set(pos.x - Math.sin(face) * 2.2, 0, pos.z - Math.cos(face) * 2.2);
  scene.add(root);
  const SWING = 0.22,
    HOLD = 0.45,
    FADE = 0.7,
    total = wind + SWING + HOLD + FADE,
    ease = k => k * k * (3 - 2 * k);
  return dt => {
    t += dt;
    if (!body && model) {
      body = model.clone(true);
      body.traverse(o => {
        if (o.isMesh) o.material = m;
      });
      const hold = new THREE.Group();
      hold.add(body);
      root.add(hold);
      body = hold;
    }
    if (body) {
      const rise = ease(Math.min(1, t / wind)),
        sw = ease(Math.min(1, Math.max(0, (t - wind) / SWING))),
        out = Math.min(1, Math.max(0, (t - wind - SWING - HOLD) / FADE));
      // 땅에서 솟으며 낫을 뒤로 젖혔다가(몸을 틀고 뒤로 기울임), 베는 순간 몸 전체로 크게 돌며 앞으로 숙인다
      body.position.y = -1.2 * (1 - rise) + Math.sin(t * 2.6) * 0.15 - out * out * 2.2;
      body.rotation.set(-0.16 * rise * (1 - sw) + 0.42 * sw, 0.85 * rise * (1 - sw) - 1.05 * sw + out * 2.4, 0, 'YXZ');
      root.rotation.y = face + TURN;
      m.uniforms.uOp.value = Math.min(1, rise * 1.5) * (1 - out);
      // 돌아갈 때는 몸을 돌려 땅속으로 가라앉는다
      m.uniforms.uCut.value = Math.max(6.5 * (1 - Math.min(1, rise * 1.25)), out * 7) - 0.5;
    }
    if (t < total) return true;
    scene.remove(root);
    m.dispose();
    return false;
  };
}
const TURN = 0;

// 수확한 생명: from(벤 적들 쪽)에서 to(타워)로 날아가는 초록 빛 구슬
export function lifeWisp(from, to, delay = 0) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), mat(0x8dffb0, 0.95, true));
  m.position.copy(from);
  m.visible = false;
  scene.add(m);
  let t = -delay;
  const mid = from.clone().lerp(to, 0.5);
  mid.y += 4;
  return dt => {
    t += dt;
    if (t < 0) return true;
    m.visible = true;
    const k = Math.min(1, t / 0.7),
      a = from.clone().lerp(mid, k),
      b = mid.clone().lerp(to, k);
    m.position.copy(a.lerp(b, k));
    m.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.8);
    if (k < 1) return true;
    drop(m);
    return false;
  };
}
