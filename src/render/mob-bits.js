// 몬스터 개성 연출 공용 (2026-12-19): 몸에서 떨어져 나가는 조각(꼬리·껍질·날개·우산)과 종별 처치 색.
// 조각은 모델에서 떼어 장면에 직접 붙이고 여기서 움직인다. 화면 연출 전용 — 전투 계산과 난수(rand)는 건드리지 않는다.
import { scene } from './scene.js';
import { G } from '../core/state.js';
import { P, emit, ringFx } from './vfx.js';
import { ETYPES } from '../data/monsters.js';

const bits = [];
const MAX = 70;
const R = (a, b) => a + Math.random() * (b - a);

// mode: 'fall'(튕기며 구름) · 'leaf'(나풀나풀 떨어짐) · 'wiggle'(바닥에서 꿈틀)
export function dropBit(obj, o = {}) {
  if (!obj?.parent) return;
  if (bits.length >= MAX) {
    obj.visible = false;
    return;
  }
  obj.visible = true;
  scene.attach(obj);
  bits.push({
    obj,
    t: 0,
    life: o.life ?? 1.8,
    mode: o.mode || 'fall',
    vx: o.vx ?? R(-2, 2),
    vy: o.vy ?? R(2.5, 4.5),
    vz: o.vz ?? R(-2, 2),
    ground: o.ground ?? 0.12,
    ph: R(0, 6),
    s: obj.scale.clone(),
    ry: obj.rotation.y,
  });
}

export function tickBits(dt) {
  for (let i = bits.length - 1; i >= 0; i--) {
    const b = bits[i],
      p = b.obj.position,
      r = b.obj.rotation;
    b.t += dt;
    if (b.t >= b.life) {
      scene.remove(b.obj);
      bits.splice(i, 1);
      continue;
    }
    const landed = p.y <= b.ground + 0.001;
    if (b.mode === 'leaf') {
      if (!landed) {
        p.y = Math.max(b.ground, p.y - dt * 1.5);
        p.x += Math.sin(b.t * 5 + b.ph) * dt * 1.3;
        p.z += Math.cos(b.t * 4 + b.ph) * dt * 1.1;
        r.z = Math.sin(b.t * 6 + b.ph) * 0.7;
        r.x += dt * 1.5;
      }
    } else {
      if (!landed || b.vy > 0) {
        b.vy -= 20 * dt;
        p.x += b.vx * dt;
        p.y += b.vy * dt;
        p.z += b.vz * dt;
        if (b.mode === 'fall') {
          r.x += dt * 7;
          r.z += dt * 5;
        }
        if (p.y <= b.ground) {
          p.y = b.ground;
          b.vy = b.vy < -4 ? -b.vy * 0.35 : 0;
          b.vx *= 0.5;
          b.vz *= 0.5;
        }
      } else if (b.mode === 'wiggle') {
        r.y = b.ry + Math.sin(b.t * 22 + b.ph) * 0.7 * Math.max(0, 1 - b.t / b.life);
      }
    }
    const k = Math.min(1, (b.life - b.t) / 0.35);
    b.obj.scale.copy(b.s).multiplyScalar(k);
  }
}

// 6~10장 모델 파일은 테스트가 따로 떼어 실행하므로 import 대신 G.mobFx 로 부른다 (없으면 그냥 건너뜀)
G.mobFx = {
  drop: dropBit,
  puff: (x, y, z, n, color, spd = 1, life = 0.6, grav = -3, spread = 0.6) =>
    emit(P, x, y, z, n, color, spd, life, grav, spread),
  ring: ringFx,
};

// 종별 처치 색·파편 색 (화면 전용: 서버 공용 데이터 파일은 그대로 두고 여기서 덮어쓴다)
const DEATH = {
  swamp_runner: [0x25b592, [0x25b592, 0x17485a, 0x8ffcff]],
  swamp_spitter: [0xf4ee3a, [0x4e8a4a, 0x9a62cf, 0xf4ee3a]],
  swamp_beetle: [0xff8fb0, [0x4f9a3e, 0xe2483d, 0xff8fb0]],
  swamp_mender: [0x7dffd9, [0xe0c65a, 0x6c4c37, 0x7dffd9]],
  swamp_moth: [0xd58be0, [0xd58be0, 0x8a63c9]],
  swamp_mud: [0x7a5a3c, [0x7a5a3c, 0x4a3626, 0xf2ead2]],
  swamp_mudling: [0x7a5a3c, [0x7a5a3c, 0x4a3626]],
  swamp_frog: [0x9be03a, [0x9be03a, 0xf3f0c0, 0x3f8a3a]],
  sand_scout: [0xf08a3c, [0xf08a3c, 0xf0d79d, 0x2fc4c4]],
  sand_burrower: [0xc4533a, [0xc4533a, 0x8a3324, 0xe9b749]],
  sand_guard: [0x2459c9, [0x2459c9, 0xe9b749, 0xd8343a]],
  sand_priest: [0x8b46c8, [0x8b46c8, 0xf0d79d, 0xffbc50]],
  sand_vulture: [0x2fa893, [0x2fa893, 0xe9b749]],
  sand_jackal: [0x4a4a5c, [0x2b2b38, 0xe9b749, 0x6fd2e0]],
  sand_mirage: [0x2fb5b0, [0x1f6f78, 0xf5f1e6, 0x2fb5b0]],
  storm_runner: [0xf4f7ff, [0xf4f7ff, 0xffe14a, 0x7fd8ff]],
  storm_splitter: [0x9a7fe0, [0x9a7fe0, 0xffffff]],
  storm_pikeman: [0xe2604a, [0xb5372e, 0xd0e8e4, 0xffe14a]],
  storm_caller: [0xff9a6a, [0xff9a6a, 0x474c78, 0x59627a]],
  storm_anchor: [0x2fa58c, [0x2fa58c, 0xd9742a, 0xd0e8e4]],
  storm_charger: [0xfff07a, [0x3b3f6e, 0x6268b8, 0xfff07a]],
  storm_shell: [0xe2604f, [0xe2604f, 0x6b7388, 0x9be8ff]],
  gear_hound: [0xc2562f, [0xc2562f, 0xc88f46, 0x233544]],
  repair_drone: [0x49c98a, [0xf4f8f4, 0x49c98a]],
  machine_guard: [0xf2c230, [0x2f6f7a, 0xf2c230, 0x233544]],
  siege_crawler: [0x9b4a32, [0x9b4a32, 0x233544, 0xc88f46]],
  coil_wasp: [0xffd21f, [0xffd21f, 0x35d6ff]],
  rivet_gunner: [0xe08a2e, [0xe08a2e, 0x2b2f3a, 0xc88f46]],
  gear_boiler: [0x3f8f86, [0x3f8f86, 0xd98b3a, 0xf4f4f4]],
  gear_scavenger: [0x6a8f3a, [0x6a8f3a, 0x4a3a2a, 0xc98a45]],
  rift_runner: [0xd6337f, [0xd6337f, 0xff8cc0, 0x27283f]],
  rift_caller: [0xf2c84b, [0x2a2f8f, 0xf2c84b, 0x83f1e0]],
  void_walker: [0xb6ff3a, [0x23232e, 0x5a5a70, 0xb6ff3a]],
  void_lantern: [0xffe27a, [0xff9ec4, 0xffe27a]],
  rift_lancer: [0x5fe8ff, [0xeaf6ff, 0x5fe8ff, 0xffffff]],
  void_echo: [0xb8c4dc, [0xb8c4dc, 0x4fd6c9, 0xffffff]],
  rift_twin: [0xff5fa8, [0x14141c, 0xff5fa8, 0x5fd0ff]],
  ash_stalker: [0xff9a3a, [0x45454f, 0x6f6f7d, 0xff9a3a]],
  dragon_guard: [0xe6b84a, [0xe6b84a, 0x7a2630, 0x3a6fd8]],
  ember_wing: [0xf07a2a, [0xf07a2a, 0xffc94a]],
  cinder_artillery: [0x5a8f52, [0x5a8f52, 0x3a3340, 0xffb752]],
  ember_wyvern: [0xff8a1f, [0xb3261e, 0xff8a1f]],
  dragon_berserker: [0xd82a1e, [0xeadfce, 0xd82a1e, 0x5a3a2e]],
  egg_keeper: [0x3a6fd8, [0x3a6fd8, 0xe0c65a, 0xfbf6e6]],
};
for (const [k, [c, d]] of Object.entries(DEATH))
  if (ETYPES[k]) Object.assign(ETYPES[k], { deathColor: c, deathDebris: d });
