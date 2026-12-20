// 각성 변신 (PC·어플 공통 연출): 각성한 영웅이 각성 E 를 쓰면 일정 시간 각성 형태(src/awaken)로 변신.
// 피해·판정·쿨다운은 기존 각성 E·기본 공격 그대로이며, 여기서는 겉모습과 연출만 바꿈.
import * as THREE from 'three';
import { G } from '../core/state.js';
import { scene, renderer } from './scene.js';
import { P, emit } from './vfx.js';
import { startBeastCam } from './beast-cam.js';
import { mobileApp } from '../ui/mobile-mode.js';
import { AWAKENING_FORM_CD_MUL } from '../heroes/awakening-e.js';
import { eInfoFor } from '../data/hero-e.js';

export const AWAKEN_FORM_SECONDS = 22.5; // 2026-12-16: 15초 → 22.5초
// 전직 분기 → 각성 형태
export const AWAKEN_FORM = Object.freeze({
  paladin: 'seraph',
  berserk: 'buster',
  frost: 'frost',
  flame: 'flame',
  hawk: 'hawk',
  wind: 'wind',
  dragon: 'beastdragon', // 서윤 수인 각성 (awaken/beast.js) — 예전 풍선 고양이 = 'catgun' / 'catshield' (awaken/forms.js 에 남아 있음)
  tiger: 'beasttiger',
  duel: 'twin',
  thorn: 'rail',
});
// 게임 영웅 키(약 2.8)에 맞춘 크기 · 로봇은 조금 크게 남김
const SCALE = {
  seraph: 0.7,
  buster: 0.7,
  catgun: 1.1,
  catshield: 1.1,
  beastdragon: 1.1,
  beasttiger: 1.1,
  twin: 1.375,
  rail: 1.25,
};
// 게임은 ACES 톤매핑 + 블룸이라 샘플 무대보다 밝게 뜸 → 빛 효과 색과 모델 자체 발광을 낮춤
const FX_DIM = 0.35,
  MODEL_EMISSIVE = 0.34; // 발광: 샘플 값의 34%
const LIVE = new Set(),
  POOL = new Map(); // POOL: 판이 끝난 뒤 다시 쓰는 완성 형태 (형태 id → [{f, fx}])
let modsP = null;
let CM = null; // awaken/common.js (불러온 뒤) — 형태 연출의 지연 실행을 게임 시간으로
const mods = () =>
  (modsP ||= Promise.all([
    import('../awaken/common.js'),
    import('../awaken/forms.js'),
    import('../awaken/rose.js'),
    import('../awaken/beast.js'),
  ]).then(m => {
    CM = m[0];
    CM.useGameClock();
    return m;
  }));

export const awakenFormFor = hero => (hero?.awakeningLevel != null && hero.adv?.k && AWAKEN_FORM[hero.adv.k]) || null;
// 2026-12-15: 어플에서도 변신함 (예전엔 PC 에서만 켰음)
export const awakenFormEnabled = () => true;

// 출정 때 미리 불러 둠 (변신 순간에 모델을 기다리지 않게)
export function prepareAwakenForm(hero) {
  const id = awakenFormFor(hero);
  if (!id || !awakenFormEnabled() || hero.awForm) return hero?.awForm || null;
  const st = {
    hero,
    id,
    f: null,
    fx: null,
    on: false,
    left: 0,
    cd: 0, // 변신 쿨타임 남은 시간 (E 공격 쿨과 따로)
    queue: null,
    prevCd: 0,
    last: null,
    hidden: [],
    failed: false,
    wantAt: -1,
  };
  const kept = POOL.get(id)?.pop();
  if (kept) {
    st.f = kept.f;
    st.fx = kept.fx;
    st.ready = Promise.resolve(st);
    hero.awForm = st;
    LIVE.add(st);
    return st;
  }
  st.ready = mods()
    .then(async ([C, F, R, B]) => {
      const dim = o => {
        for (const m of [].concat(o.material || []))
          if (m.blending === THREE.AdditiveBlending && !m.userData.awDim) {
            m.userData.awDim = true;
            m.color?.multiplyScalar(FX_DIM);
          }
      };
      st.fx = new C.FX(scene);
      st.fx.flashEl = null;
      const add0 = st.fx.add.bind(st.fx);
      st.fx.add = (obj, ...rest) => {
        obj.traverse(dim);
        return add0(obj, ...rest);
      };
      // 빛기둥·섬광 원판은 겹치면 화면이 하얗게 날아감 → 높이·불투명도 상한
      const pillar0 = st.fx.pillar.bind(st.fx),
        disc0 = st.fx.disc.bind(st.fx);
      st.fx.pillar = (p, col, o = {}) => pillar0(p, col, { ...o, h: Math.min(o.h ?? 10, 9), op: (o.op ?? 0.9) * 0.55 });
      st.fx.disc = (p, col, o = {}) => disc0(p, col, { ...o, op: (o.op ?? 0.7) * 0.55 });
      st.f =
        id === 'twin'
          ? await R.buildRose('duel', st.fx)
          : id === 'rail'
            ? await R.buildRose('thorn', st.fx)
            : B.BEAST[id]
              ? await B.buildBeast(id, st.fx, { lite: mobileApp })
              : await F.buildForm(id, st.fx);
      st.f.root.scale.setScalar(SCALE[id] || 1.2);
      if (st.f.beast) beastHooks(st.f);
      else if (st.f.hooks)
        st.f.hooks.shot = (big, o) => {
          if (st.on)
            G.Snd?.gun?.(
              st.hero.g.position,
              o || (big ? { rate: 0.62, vol: 1.25, big: true } : { rate: 0.97 + Math.random() * 0.08, vol: 0.8 }),
            );
        }; // 로즈: 실제 사격음 대신 변신 동작의 발사 순간에
      st.f.root.traverse(m => {
        dim(m);
        if (m.isMesh && m.material?.emissiveMap) m.material.emissive.multiplyScalar(MODEL_EMISSIVE);
      }); // 몸에 붙은 빛 장식도 같은 비율로
      st.f.root.name = 'awaken-form:' + id;
      return st;
    })
    .catch(err => {
      st.failed = true;
      console.warn('awaken form load failed', id, err);
      return st;
    });
  hero.awForm = st;
  LIVE.add(st);
  return st;
}

// 각성 E 시전 직후 (heroes/legend.js castLegend0)
export function awakenFormCast(hero) {
  if (!awakenFormEnabled()) return;
  const st = prepareAwakenForm(hero);
  if (!st || st.failed) return;
  if (!st.on && st.cd > 0.2) return; // 0.2초 = E 쿨과 프레임 차이 여유 · 변신 쿨타임이 남음 → E 공격만 나감
  if (st.id === 'beastdragon')
    st.rush = {
      root: scene.children.findLast(o => o.userData.awakening === 'dragon' && o.name.startsWith('advance-e:')),
    };
  if (st.on) {
    st.cast = true; // 변신 중 E: 평소 모습의 E 몸동작을 변신한 몸에 옮김 (mirrorSkill)
    if (G.t - (st.lastSp ?? -99) >= 9) {
      st.queue = 'special';
      st.queueAt = G.t;
      st.queueFree = true; // 직접 쓴 필살은 가까운 적이 없어도 보는 방향으로 나감
    }
    return;
  } // 필살 연출은 9초에 한 번까지 (E 쿨이 짧으면 필살만 이어짐) // 변신 중 다시 쓰면 필살 연출만 (쿨 감소가 크면 E 쿨 < 변신 시간이 될 수 있어, 시간을 되돌리면 영영 안 풀림)
  st.cd = (eInfoFor(hero.cls, hero.adv)?.cd || 0) * AWAKENING_FORM_CD_MUL * (hero.myth?.awCd || 1); // 기본 E 쿨의 3배로 고정 (장비·특성·축복의 쿨 감소를 받지 않음)
  st.wantAt = G.t; // 아직 불러오는 중이면 준비되는 대로 (3초 안에) 변신
}

function place(st) {
  const h = st.hero,
    r = st.f.root;
  const yaw = st.aimYaw != null && st.f.busy() ? st.aimYaw : h.g.rotation.y;
  if (!st.f.busy()) st.aimYaw = null;
  r.position.copy(h.g.position);
  r.rotation.y = yaw;
  r.updateMatrixWorld(true);
  st.fx.y0 = h.g.position.y;
  st.fx.yaw = yaw;
}
// 변신 연출의 공격·필살은 앞쪽으로 정해진 거리만큼 나감 → 적이 그 안에 있을 때만, 그 적을 향해 씀
const MELEE = new Set(['warrior', 'fighter']);
const formReach = st => (MELEE.has(st.hero.cls) ? 7 : 15);
function nearFoe(st, reach) {
  const p = st.hero.g.position;
  let best = null,
    bd = reach * reach;
  for (const e of G.enemies || []) {
    if (e.dead || e.dying !== undefined || e.state === 'spawn' || !e.g) continue;
    const dx = e.g.position.x - p.x,
      dz = e.g.position.z - p.z,
      d = dx * dx + dz * dz;
    if (d <= bd) {
      bd = d;
      best = e;
    }
  }
  return best;
}
function act(st, name) {
  const e = nearFoe(st, formReach(st));
  if (!e && !(name === 'special' && st.queueFree)) return null;
  const p = st.hero.g.position;
  st.aimYaw = e ? Math.atan2(e.g.position.x - p.x, e.g.position.z - p.z) : st.hero.g.rotation.y;
  const r = st.f.root;
  r.rotation.y = st.aimYaw;
  r.updateMatrixWorld(true);
  if (st.f.beast) {
    st.f.st = st;
    st.f.hooks.target = e ? foePoint(e) : null;
  }
  st.fx.yaw = st.aimYaw; // 동작이 시작 때 앞쪽 위치를 잡으므로 먼저 돌림
  const a = st.f.play(name);
  if (!a) st.aimYaw = null;
  else {
    st.actName = name;
    if (name === 'special') st.lastSp = G.t;
  }
  return a;
}
function begin(st) {
  const h = st.hero,
    ch = h.ch;
  renderer.localClippingEnabled = true;
  st.hidden = ch.g.children.filter(o => o.visible && o !== ch.ring && o.name !== 'awakening-aura');
  st.hidden.forEach(o => {
    o.visible = false;
  });
  st.on = true;
  st.left = AWAKEN_FORM_SECONDS;
  st.queue = 'special';
  st.queueAt = G.t + 2.5;
  st.queueFree = null;
  st.mir = null;
  st.cast = false;
  st.prevSk = h.skillCd || 0;
  st.prevCd = h.cd || 0;
  st.last = h.g.position.clone();
  scene.add(st.f.root);
  place(st);
  if (st.f.beast) beginBeast(st);
  st.f.assemble();
}
function end(st, burst = true) {
  if (!st.on) return;
  st.on = false;
  st.queue = null;
  st.snd = null;
  if (st.rush?.cat) st.rush.cat.visible = true;
  st.rush = null;
  st.hidden.forEach(o => {
    o.visible = true;
  });
  st.hidden = [];
  if (burst && st.f.root.parent) {
    const p = st.f.root.position;
    st.fx.ring(p, st.f.color, { r1: 4, dur: 0.5 });
    st.fx.sparks(p.clone().setY(p.y + 1.2), st.f.color, { n: 40, speed: 6, up: 3, dur: 0.6 });
  }
  scene.remove(st.f.root);
  if (st.f.beast) {
    st.f.clear();
    scene.remove(...st.f.extras);
    if (st.hbY != null && st.hero.hb) st.hero.hb.y = st.hbY;
    st.hbY = null;
    lifts.length = 0;
  }
}
// ---------- 서윤 수인 각성 (awaken/beast.js) ----------
const foePoint = e => ({ x: e.g.position.x, z: e.g.position.z, fly: !!e.E?.fly, e });
const SLOW_SEC = 0.5,
  SLOW_F = 0.22; // 변신 순간 약 0.5초(실제 시간) 동안 22% 속도
function beastHooks(f) {
  const H = f.hooks,
    me = () => f.st?.hero.g.position;
  const snd = (n, o) => G.Snd?.play?.(n, { pos: me(), force: true, ...o });
  H.burst = (p, n) => emit(P, p.x, p.y, p.z, mobileApp ? Math.ceil(n * 0.6) : n, f.color, 5, 0.32, -6, 1.4);
  H.whoosh = () => snd('sword', { rate: 1.7 + Math.random() * 0.3, vol: 0.45 });
  // 연사: 한 발마다 떨림과 음이 조금씩 올라가고, 마지막 강타에서 크게
  H.shot = (big, i = 0) => {
    G.shake = Math.max(G.shake || 0, big ? 0.24 : 0.05 + i * 0.011);
    snd('bolt', { rate: big ? 0.8 : 1.45 + i * 0.07, vol: big ? 0.75 : 0.26 });
    if (big) snd('hitHeavy', { rate: 1.2, vol: 0.7 });
  };
  H.hush = () => G.Snd?.whoosh?.(me(), 0.3, 300, 3600, 0.5);
  H.quake = k => (G.shake = Math.max(G.shake || 0, k));
  H.unfurl = p => {
    G.shake = Math.max(G.shake || 0, 0.28);
    G.Snd?.whoosh?.(p, 0.4, 500, 3200, 0.6);
    snd('magic', { pos: p, rate: 1.5, vol: 0.8 });
  };
  H.boom = (p, shake) => {
    G.shake = Math.max(G.shake || 0, shake);
    snd('boom', { pos: p, rate: 1.25, vol: 0.7 });
    snd('hitHeavy', { pos: p, rate: 0.9, vol: 1.1 });
  };
  H.ignite = p => {
    G.shake = Math.max(G.shake || 0, 0.3);
    snd('boom', { pos: p, rate: 0.8, vol: 0.9 });
    G.Snd?.whoosh?.(p, 0.6, 180, 2400, 0.55);
    G.Snd?.roar?.(p);
    emit(P, p.x, p.y + 0.4, p.z, mobileApp ? 24 : 44, f.color, 11, 0.6, -8, 4);
  };
  // 조준한 적이 살아 있으면 지금 위치, 아니면 처음 자리
  H.live = t => (t.e && !t.e.dead && t.e.g ? foePoint(t.e) : t);
  H.foes = reach => {
    const p = me();
    if (!p) return [];
    return (G.enemies || [])
      .filter(
        e =>
          !e.dead &&
          e.dying === undefined &&
          e.g &&
          (e.g.position.x - p.x) ** 2 + (e.g.position.z - p.z) ** 2 < reach * reach,
      )
      .slice(0, 12)
      .map(foePoint);
  };
}
function beginBeast(st) {
  const h = st.hero;
  st.f.st = st;
  st.f.hooks.target = null;
  scene.add(...st.f.extras);
  if (h.hb) st.hbY = h.hb.y;
  if (h !== G.hero) return; // 슬로우·카메라는 조작 중인 서윤만
  if (!(G.slowT > 0)) {
    G.slowF = SLOW_F;
    G.slowT = SLOW_SEC * SLOW_F * (G.speed || 1);
  }
  startBeastCam(h, st.f);
}
// 떠 있는 서윤의 실제 장풍(heroes/fighter.js)이 손 높이에서 나와 아래로 내려꽂히게: 높이만 바꿈 (판정은 x·z 만 씀)
const lifts = [];
G.beastShot = (h, m) => {
  const f = h?.awForm?.on && h.awForm.f;
  if (!f?.beast || !f.ranged) return;
  const top = f.muzzle().y;
  if (top > m.position.y) lifts.push({ m, y0: m.position.y, top, x: m.position.x, z: m.position.z });
};
function updateLifts() {
  for (let i = lifts.length - 1; i >= 0; i--) {
    const L = lifts[i],
      k = Math.hypot(L.m.position.x - L.x, L.m.position.z - L.z) / 4.5;
    L.m.position.y = L.y0 + (L.top - L.y0) * Math.max(0, 1 - k);
    if (k >= 1 || !L.m.parent) lifts.splice(i, 1);
  }
}
function beastFrame(st) {
  const h = st.hero,
    J = h.ft?.jp,
    t = J?.tgt;
  st.f.setCharge(J ? Math.min(1, J.t / (h.ft.o?.jpFull || 1)) : 0, t?.g && !t.dead ? foePoint(t) : null);
  if (h.hb && st.hbY != null) h.hb.y = st.hbY + st.f.hoverY();
  // 묘왕파의 고양이 모양만 감추고 그 위치(= 실제 판정)에 맹수 파도를 그림
  const W = st.rush;
  if (!W) return;
  if (!W.root?.parent) st.rush = null;
  else {
    W.cat ||= W.root.getObjectByName('cat-spirit');
    if (W.cat && st.f.rush) {
      W.cat.visible = false;
      st.f.rush(W.cat.position, W.cat.rotation.y, W);
    }
  }
}
function drop(st) {
  end(st, false);
  st.fx?.clear();
  LIVE.delete(st);
  if (st.hero.awForm === st) st.hero.awForm = null;
  if (st.f) {
    if (!POOL.has(st.id)) POOL.set(st.id, []);
    POOL.get(st.id).push({ f: st.f, fx: st.fx });
  }
}

const fightable = () =>
  G.screen !== 'town' && G.screen !== 'menu' && !G.navigating && (G.phase === 'build' || G.phase === 'wave');
// 매 렌더 프레임 (main.js). dt = 게임 배속이 반영된 시간
export function updateAwakenForms(dt) {
  CM?.tickWait(dt);
  if (lifts.length) updateLifts();
  for (const st of [...LIVE]) {
    const h = st.hero;
    if (!h.g?.parent || !(G.heroes || []).includes(h)) {
      drop(st);
      continue;
    } // 판이 끝나 영웅이 사라짐
    st.cd = Math.max(0, st.cd - dt);
    if (!st.f) continue;
    if (!st.on && st.wantAt >= 0) {
      if (G.t - st.wantAt <= 3 && h.dead <= 0 && fightable()) begin(st);
      else st.cd = 0; // 변신하지 못했으면 쿨타임도 돌려줌
      st.wantAt = -1;
    }
    if (st.on) {
      st.left -= dt;
      if (st.left <= 0 || h.dead > 0 || !fightable()) end(st);
    }
    if (st.on) {
      place(st);
      const busy = st.f.busy();
      const swung = (h.cd || 0) > st.prevCd + 0.05; // 새 기본 공격이 시작됨
      if (swung && busy) st.pend = G.t; // 동작 중에 온 공격은 끝나자마자 이어서 (1초 안)
      if (st.queue && !busy) {
        if (act(st, st.queue) || G.t > st.queueAt + 2.5) st.queue = st.queueFree = null;
        st.pend = 0;
      } // 사거리 안 적이 없으면 잠깐 기다렸다가 취소
      else if (!busy && (swung || (st.pend && G.t - st.pend < 1))) {
        st.pend = 0;
        const a = act(st, 'attack');
        if (!st.f.ranged) formSwing(st, a); // 떠서 쏘는 서윤은 기탄마다 제 소리를 냄
      }
      if (st.snd) {
        const s = st.snd;
        s.el += dt;
        if (!s.swung && s.el >= s.sw) {
          s.swung = true;
          formSwingNow(st);
        }
        while (s.hits.length && s.el >= s.hits[0]) {
          s.hits.shift();
          formImpact(st);
        }
        if (!s.hits.length) st.snd = null;
      }
      st.prevCd = h.cd || 0;
      const moved = st.last.distanceToSquared(h.g.position) > 1e-6;
      st.last.copy(h.g.position);
      st.mvT = moved ? 0.12 : (st.mvT || 0) - dt; // 길찾기 중 한두 프레임 멈춤에 걷기가 끊기지 않게
      st.f.move(st.mvT > 0);
      if (st.f.beast) beastFrame(st);
      st.f.update(dt, G.slowT > 0 ? dt / (G.slowF || 0.4) : dt);
      mirrorSkill(st, dt);
    }
    st.fx?.update(dt);
    if (st.fx?.shakeAmt > 0) G.shake = Math.max(G.shake || 0, st.fx.shakeAmt * 0.3);
  }
}
// ---------- 스킬 몸동작 옮기기 ----------
// 변신한 몸은 제 동작으로 평타와 필살만 했다. Q·E 를 쓰면 (숨겨 둔) 평소 모습이 하는 스킬 동작을
// 뼈 이름이 같은 변신 몸에 그대로 옮겨, 변신 전과 같은 박자로 같은 몸동작이 나오게 한다 (연출만).
const _mq = new THREE.Quaternion(),
  _mv = new THREE.Vector3();
// 뼈 이름 → { bone, q: 쉬는 자세의 회전, len: 골반 높이 }
function restPose(root) {
  let best = null;
  root.traverse(o => {
    if (
      o.isSkinnedMesh &&
      o.skeleton.bones.some(b => b.name === 'Hips') &&
      (!best || o.skeleton.bones.length > best.skeleton.bones.length)
    )
      best = o;
  });
  if (!best) return null;
  const sk = best.skeleton,
    idx = new Map(sk.bones.map((b, i) => [b, i])),
    out = {},
    m = new THREE.Matrix4(),
    s = new THREE.Vector3();
  sk.bones.forEach((b, i) => {
    m.copy(sk.boneInverses[i]).invert();
    const pi = idx.get(b.parent);
    if (pi != null) m.premultiply(sk.boneInverses[pi]);
    const q = new THREE.Quaternion(),
      p = new THREE.Vector3();
    m.decompose(p, q, s);
    out[b.name] ||= { bone: b, q, qi: q.clone().invert() };
  });
  return out;
}
// 각성 모습마다 스킬 몸짓의 크기와 맛: amp = 상체 몸짓을 평소보다 얼마나 크게 (다리는 그대로 · 발이 미끄러지지 않게),
// peak = 동작의 몇 % 지점이 '내지르는 순간'인지, hit = 그 순간의 연출 (fx = awaken/common.js, p = 발밑, c = 변신 색)
const UPPER = /^(Spine|Neck|Head|.*Shoulder|.*Arm|.*ForeArm|.*Hand)/;
const SKILL_STYLE = {
  // 로봇: 묵직하게 — 몸을 크게 젖혔다 내리찍고, 땅이 울림
  seraph: {
    amp: 1.3,
    peak: 0.45,
    hit: (fx, p, c) => (
      fx.ring(p, c, { r1: 6, dur: 0.6, w: 0.7 }),
      fx.pillar(p, c, { r: 1.2, h: 9, dur: 0.6 }),
      fx.shake(0.5)
    ),
  },
  buster: {
    amp: 1.35,
    peak: 0.4,
    hit: (fx, p, c) => (
      fx.ring(p, c, { r1: 6.5, dur: 0.5, w: 0.9 }),
      fx.sparks(p, 0xff5030, { n: 50, speed: 9, up: 6 }),
      fx.shake(0.7)
    ),
  },
  // 마녀: 크게 팔을 펼치고 머리 위로 기운을 모음
  frost: {
    amp: 1.25,
    peak: 0.55,
    hit: (fx, p, c) => (
      fx.ring(p, c, { r1: 5, dur: 0.8, w: 0.4 }),
      fx.ring(p, 0xffffff, { r1: 3, dur: 0.6, w: 0.25, y: 0.3 }),
      fx.sparks(p.clone().setY(p.y + 2.4), c, { n: 40, speed: 4, up: 1, grav: 2, dur: 1.1 })
    ),
  },
  flame: {
    amp: 1.3,
    peak: 0.5,
    hit: (fx, p, c) => (
      fx.ring(p, c, { r1: 5.5, dur: 0.6, w: 0.6 }),
      fx.pillar(p, c, { r: 1, h: 6, dur: 0.5 }),
      fx.sparks(p, 0xffc040, { n: 50, speed: 6, up: 8 })
    ),
  },
  // 궁수: 조준이 흔들리면 안 되므로 몸짓은 조금만, 시위를 놓는 순간 바람이 터짐
  hawk: {
    amp: 1.1,
    peak: 0.5,
    hit: (fx, p, c) => (fx.ring(p, c, { r1: 4.5, dur: 0.45, w: 0.35, y: 1.3 }), fx.shake(0.25)),
  },
  wind: {
    amp: 1.1,
    peak: 0.5,
    hit: (fx, p, c) => (
      fx.ring(p, c, { r1: 5, dur: 0.5, w: 0.3 }),
      fx.ring(p, 0xffffff, { r1: 3.5, dur: 0.4, w: 0.2, y: 1.2 })
    ),
  },
  // 서윤: 이미 큰 짐승 연출이 붙어 있어 몸짓만 키움
  beasttiger: { amp: 1.3, peak: 0.6, hit: (fx, p, c) => fx.shake(0.4) },
  beastdragon: { amp: 1.25, peak: 0.45, hit: (fx, p, c) => fx.ring(p, c, { r1: 5, dur: 0.5, w: 0.4 }) },
  // 로즈: 총이 목표를 벗어나지 않게 조금만, 꽃잎이 흩날림
  twin: {
    amp: 1.15,
    peak: 0.4,
    hit: (fx, p, c) => fx.sparks(p.clone().setY(p.y + 1.2), c, { n: 36, speed: 5, up: 3, grav: 3, dur: 1 }),
  },
  rail: { amp: 1.1, peak: 0.4, hit: (fx, p, c) => (fx.ring(p, c, { r1: 4, dur: 0.4, w: 0.3, y: 1.2 }), fx.shake(0.3)) },
};
const _ma = new THREE.Quaternion(),
  _id = new THREE.Quaternion();
// 변신 중 스킬을 쓰는 순간: 발밑에 그 변신 색의 기운이 한 번 퍼짐
function castGlow(st) {
  const p = st.hero.g.position.clone().setY(st.fx.y0 + 0.08),
    col = st.f.color;
  st.fx.ring(p, col, { r1: 3.4, dur: 0.4, w: 0.4 });
  st.fx.ring(p, 0xffffff, { r1: 2, dur: 0.28, w: 0.25 });
}
function mirrorSkill(st, dt) {
  const h = st.hero,
    ch = h.ch,
    sk = h.skillCd || 0;
  if (sk > (st.prevSk || 0) + 0.05) st.cast = true; // Q 를 씀
  st.prevSk = sk;
  if (st.cast) {
    st.cast = false;
    st.mir = { a: null, was: ch.cur, wait: 0.2, t: 0, w: 0, hip: null };
  }
  const M = st.mir;
  if (!M) return;
  if (!M.a) {
    const a = ch.cur,
      nm = a?.getClip().name || '';
    if (a && (a !== M.was || (a.loop === THREE.LoopOnce && a.time < 0.3))) {
      // 평소 모습에 따로 몸동작이 없는 스킬(대기 동작만 나옴)은 변신한 몸의 제 동작으로
      if (/^(Idle|Walk|Run)/.test(nm)) {
        if (!(st.actName === 'special' && st.f.busy())) st.f.skill?.();
        castGlow(st);
        st.mir = null;
        return;
      }
      M.a = a;
      castGlow(st);
    } else if ((M.wait -= dt) < 0) st.mir = null;
    if (!M.a) return;
  }
  M.t += dt;
  const S = SKILL_STYLE[st.id];
  if (S && !M.hit && M.a.loop === THREE.LoopOnce && M.a.time >= M.a.getClip().duration * S.peak) {
    M.hit = true;
    S.hit(st.fx, st.hero.g.position.clone().setY(st.fx.y0 + 0.08), st.f.color);
  }
  const ownSpecial = st.actName === 'special' && st.f.busy(); // 변신 몸의 필살 동작이 먼저
  const once = M.a.loop === THREE.LoopOnce;
  const on = !ownSpecial && ch.cur === M.a && (!once || M.a.time < M.a.getClip().duration - 0.03) && M.t < 4;
  M.w += ((on ? 1 : 0) - M.w) * Math.min(1, dt * (on ? 18 : 7));
  if (!on && M.w < 0.02) {
    st.mir = null;
    return;
  }
  const B = (ch.restPose ||= restPose(ch.root)),
    F = (st.restPose ||= restPose(st.f.root));
  if (!B || !F) {
    st.mir = null;
    return;
  }
  for (const n in F) {
    const f = F[n],
      b = B[n];
    if (!b) continue;
    // 쉬는 자세에서 얼마나 돌았는지를 옮김 (몸집·뼈 길이가 달라도 같은 몸짓)
    _ma.copy(b.bone.quaternion).multiply(b.qi);
    if (S && UPPER.test(n)) _ma.copy(_id.identity().slerp(_ma, S.amp)); // 상체 몸짓을 각성 모습에 맞게 키움
    _mq.copy(_ma).multiply(f.q);
    f.bone.quaternion.slerp(_mq, M.w);
  }
  const fh = F.Hips,
    bh = B.Hips;
  if (fh && bh) {
    M.hip ||= bh.bone.position.clone(); // 동작을 시작할 때의 골반 자리 = 서 있는 높이
    const k = fh.bone.position.length() / (M.hip.length() || 1);
    fh.bone.position.addScaledVector(_mv.copy(bh.bone.position).sub(M.hip), k * M.w);
  }
  if (ch.aim) st.f.root.rotation.y += ch.root.rotation.y * M.w; // 활쏘기 동작은 몸을 옆으로 세움
  st.f.root.updateMatrixWorld(true);
}
// 변신 중 기본 공격 소리: 동작 시작에 휘두름 한 번, 타격 순간에 묵직한 피격음 한 번 (실제 공격마다 나던 소리는 꺼 둠)
const SWING = { warrior: ['sword', 0.7], mage: ['magic', 0.7], archer: ['bolt', 0.8], fighter: ['sword', 1.4] };
const IMPACT = {
  warrior: ['hitHeavy', 0.8],
  mage: ['hitMagic', 0.9],
  archer: ['hitPierce', 0.9],
  fighter: ['hitHeavy', 1.15],
};
function formSwing(st, act) {
  const S = G.Snd,
    k = st.hero.cls;
  if (!act || !S || !SWING[k]) return;
  const hits =
      act.hit != null
        ? [act.hit]
        : (act.ev || [])
            .map(e => e[0])
            .filter(t => t >= 0)
            .sort((a, b) => a - b)
            .slice(0, 4),
    hit = hits[0] ?? 0.25;
  st.snd = { el: 0, sw: Math.max(0, hit - 0.28), hits: hits.length ? hits : [hit] }; // 휘두름은 타격 직전, 피격음은 타격 순간 (여러 번 치면 그때마다)
}
function formSwingNow(st) {
  const S = G.Snd,
    k = st.hero.cls;
  if (!S || !SWING[k]) return;
  const p = st.hero.g.position,
    [n, rate] = SWING[k];
  S.play(n, { pos: p, rate, force: true });
  if (k === 'warrior') S.whoosh?.(p, 0.35, 300, 1600, 0.35);
}
function formImpact(st) {
  const S = G.Snd,
    k = st.hero.cls;
  if (!S || !IMPACT[k]) return;
  const p = st.hero.g.position,
    [n, rate] = IMPACT[k];
  S.play(n, { pos: p, rate, vol: 1.2, force: true });
  if (st.id === 'seraph' || st.id === 'buster') S.play('stomp', { pos: p, rate: 1.1, vol: 0.6, force: true });
}
export const awakenFormState = hero =>
  hero?.awForm
    ? {
        id: hero.awForm.id,
        on: hero.awForm.on,
        left: hero.awForm.left,
        cd: hero.awForm.cd,
        loaded: !!hero.awForm.f,
        failed: hero.awForm.failed,
      }
    : null;
