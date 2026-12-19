// 특별한 손님의 행동 (2026-12-16). 예고 원은 world/adventure.js 의 zone 을 받아 쓴다 (판이 끝나면 같이 정리됨).
// 이동·근접전·죽음은 일반 몬스터와 같은 길(monsters/ai.js, enemy.js)을 쓰고, 여기서는 고유 기술만 얹는다.
import { ETYPES } from '../data/monsters.js';
import { VISITOR_TYPES, SILVIA, SILVIA_KEY } from '../data/visitors.js';
import { silvia } from './silvia.js';
import { G } from '../core/state.js';
import { CORE, T, inGrid, isBlock, tileX, tileZ } from '../core/grid.js';
import { GW, GH } from '../core/grid-metrics.js';
import { heroesWithin } from '../core/party.js';
import { rnd } from '../core/util.js';
import { tileAt } from '../world/terrain.js';
import { nextStep } from '../world/pathfinding.js';
import { damageTower } from '../world/towers.js';
import { hero, heroDamage } from '../heroes/hero.js';
import { groundY } from './ai.js';
import { P, PB, debris, dmgText, emit, ringFx } from '../render/vfx.js';
import { banner } from '../ui/hud.js';
import { Snd } from '../audio/audio.js';

Object.assign(ETYPES, VISITOR_TYPES, { [SILVIA_KEY]: SILVIA });

const STILL = 1e-4; // spdK 0 은 ai.js 에서 '설정 안 함'으로 읽힌다
const party = () => (G.heroes?.length ? G.heroes : [hero]);
const text = (x, y, z, s, col) => dmgText({ x, y, z, clone: () => ({ x, y, z }) }, s, col, true);
const towersIn = (x, z, r) =>
  G.towers.filter(tw => !tw.dead && Math.hypot(tileX(tw.c) - x, tileZ(tw.r) - z) <= r + 0.6);
function blast(x, z, r, heroDmg, towerDmg, kind) {
  if (heroDmg) for (const h of heroesWithin(party(), x, z, r)) heroDamage(heroDmg, h);
  if (towerDmg) for (const tw of towersIn(x, z, r)) damageTower(tw, towerDmg, { x, z, kind });
}
const ready = (e, key, S) => {
  e.vt[key] ??= G.t + S.first;
  if (G.t < e.vt[key]) return false;
  e.vt[key] = G.t + S.every;
  return true;
};

// ---------- 대지 웜: 파고들기 ----------
function burrowPath(e, n) {
  const out = [e.tile.slice()];
  for (let i = 0; i < n; i++) {
    const s = nextStep(...out[out.length - 1]);
    if (!s || !inGrid(...s)) break;
    const t = tileAt(...s);
    if (isBlock(t.t) || t.t === T.BEDROCK || t.tower || t.bar) break;
    if (Math.hypot(s[0] - CORE[0], s[1] - CORE[1]) < 3) break;
    out.push(s);
  }
  return out;
}
function worm(e, dt, ctx) {
  const S = e.E.burrow,
    V = e.vis,
    p = e.g.position,
    D = e.dig;
  if (D) {
    D.t += dt;
    const k = Math.min(1, D.t / S.time),
      f = k * (D.path.length - 1),
      i = Math.min(D.path.length - 2, Math.floor(f)),
      [a, b] = [D.path[i], D.path[i + 1]],
      tx = tileX(a[0]) + (tileX(b[0]) - tileX(a[0])) * (f - i),
      tz = tileZ(a[1]) + (tileZ(b[1]) - tileZ(a[1])) * (f - i);
    p.x += (tx - p.x) * Math.min(1, dt * 10);
    p.z += (tz - p.z) * Math.min(1, dt * 10);
    e.g.rotation.y = Math.atan2(tileX(b[0]) - tileX(a[0]), tileZ(b[1]) - tileZ(a[1]));
    emit(P, p.x, 0.3, p.z, 3, 0xb0855a, 3, 0.5, -7, 1.1);
    G.shake = Math.max(G.shake || 0, 0.12);
    if (k < 1) return;
    e.dig = null;
    e.tile = D.path[D.path.length - 1].slice();
    e.next = null;
    e.state = 'walk';
    e.spawnT = 0;
    e.hb.show(true);
    e.immT = 0;
    V.sink = 0;
    V.rear = V.mouth = 1;
    e.restT = 0.9;
    return;
  }
  if (e.restT > 0) {
    e.restT -= dt;
    e.spdK = STILL;
    if (e.restT <= 0) {
      V.rear = V.mouth = 0;
      e.spdK = 1;
    }
    return;
  }
  if (!ready(e, 'burrow', S)) return;
  const path = burrowPath(e, S.tiles);
  if (path.length < 3) {
    e.vt.burrow = G.t + 1.2; // 앞이 막혔으면 조금 뒤에 다시
    return;
  }
  e.dig = { t: 0, path };
  e.state = 'spawn'; // 일반 이동·근접전을 멈춘다
  e.spawnT = 99;
  e.immT = G.t + S.time + 0.1;
  e.hb.show(false);
  V.sink = 1;
  const [c, r] = path[path.length - 1],
    x = tileX(c),
    z = tileZ(r);
  Snd.play('breakRock', { pos: p, rate: 0.7 });
  emit(P, p.x, 0.5, p.z, 40, 0xb0855a, 6, 0.8, -9, 1.6);
  ctx.zone(x, z, S.r, 0xc07a3a, S.time, () => {
    blast(x, z, S.r, S.hero, S.tower, 'worm');
    for (const tw of towersIn(x, z, S.r)) {
      tw.cd = Math.max(tw.cd || 0, 0) + S.jam;
      text(tileX(tw.c), 3.4, tileZ(tw.r), '흔들림!', '#ffcf8a');
    }
    G.shake = Math.max(G.shake || 0, 0.8);
    Snd.play('boom', { pos: { x, y: 0, z }, rate: 0.8, force: true });
    emit(PB, x, 0.6, z, 26, 0x9a6a40, 8, 0.8, -6, 2);
    emit(P, x, 0.8, z, 70, 0xd8a870, 10, 0.9, -12, 2);
    debris(x, 0.8, z, 16, [0x8a5a36, 0xb08050, 0x5a3a24], 8);
    ringFx({ x, z }, S.r * 1.3, 0xffb060, 0.5);
  });
}

// ---------- 장수 투구벌레: 돌진 → 뒤집힘 ----------
function beetle(e, dt) {
  const S = e.E.charge,
    V = e.vis,
    p = e.g.position,
    C = e.run;
  if (V.flip) {
    e.flipT -= dt;
    e.stunT = Math.max(e.stunT || 0, 0.05);
    if (e.flipT <= 0) {
      V.flip = 0;
      e.E.takenMul = e.taken0;
      e.stunT = 0;
      e.spdK = 1;
    }
    return;
  }
  if (!C) {
    if (e.digging || !ready(e, 'charge', S)) return;
    e.run = { t: 0, hit: new Set() };
    V.bow = 1;
    e.spdK = STILL;
    Snd.roar?.(p);
    ringFx(p, 2.6, 0xffd84a, 0.6);
    return;
  }
  C.t += dt;
  if (C.t < S.windup) {
    emit(
      P,
      p.x - Math.sin(e.g.rotation.y) * 1.6,
      0.3,
      p.z - Math.cos(e.g.rotation.y) * 1.6,
      2,
      0xc8b090,
      3,
      0.4,
      -3,
      0.5,
    );
    return;
  }
  if (V.bow) {
    V.bow = 0;
    V.charge = 1;
    e.spdK = S.k;
    e.E.digDps = e.dig0 * 5;
    Snd.whoosh?.(p, 0.5, 300, 1600, 0.4);
  }
  emit(P, p.x, 0.25, p.z, 3, 0xd8c8a0, 3, 0.5, -3, 0.9);
  let crash = C.t > S.windup + S.time;
  for (const h of heroesWithin(party(), p.x, p.z, S.r)) {
    if (C.hit.has(h)) continue;
    C.hit.add(h);
    heroDamage(S.hero, h);
    crash = true;
  }
  if (!crash) return;
  e.run = null;
  V.charge = 0;
  V.flip = 1;
  e.flipT = S.flip;
  e.E.digDps = e.dig0;
  e.E.takenMul = e.taken0 * S.taken;
  e.stunT = S.flip;
  G.shake = Math.max(G.shake || 0, 0.5);
  Snd.play('boom', { pos: p, rate: 1.2 });
  emit(P, p.x, 0.6, p.z, 40, 0xd8c8a0, 7, 0.7, -8, 1.6);
  ringFx(p, 3, 0xffe08a, 0.45);
  text(p.x, 4.4, p.z, '뒤집혔다! 지금이 기회', '#ffe27a');
}

// ---------- 수정 거북: 숨기 + 수정 깨짐 ----------
function turtle(e, dt) {
  const S = e.E.hide,
    C = e.E.crystals,
    V = e.vis,
    p = e.g.position,
    left = Math.min(3, Math.ceil((e.hp / e.max) * 4) - 1);
  while (V.crystals > Math.max(0, left)) {
    V.crystals--;
    e.E.armor = Math.max(0, e.E.armor - C.armor);
    Snd.play('glass', { pos: p, vol: 0.8 });
    emit(PB, p.x, 2.8, p.z, 16, 0x8ae8ff, 6, 0.7, -2, 1.2);
    emit(P, p.x, 2.8, p.z, 60, 0xc8f4ff, 9, 0.9, -8, 1.6);
    debris(p.x, 2.6, p.z, 12, [0x6ae8ff, 0xc48aff, 0x7affc8], 8);
    ringFx(p, C.r, 0x8ae8ff, 0.6);
    for (const o of G.enemies)
      if (o !== e && !o.dead && !o.E.boss && o.state !== 'spawn' && o.g.position.distanceTo(p) < C.r)
        o.stunT = Math.max(o.stunT || 0, C.stun);
    text(p.x, 4.6, p.z, '수정 파편!', '#bff4ff');
  }
  if (e.hideT > 0) {
    e.hideT -= dt;
    e.spdK = STILL;
    if (e.hideT <= 0) {
      V.hide = 0;
      e.spdK = 1;
      e.E.takenMul = e.taken0;
    }
    return;
  }
  if (!ready(e, 'hide', S)) return;
  e.hideT = S.time;
  V.hide = 1;
  e.E.takenMul = e.taken0 * S.taken;
  Snd.play('block', { pos: p });
  ringFx(p, 2.4, 0x9ad8c0, 0.5);
  text(p.x, 4.6, p.z, '숨었다!', '#c8f0d8');
}

// ---------- 하늘 손님 공통: 성 둘레를 돌다가 시간이 지나면 성으로 ----------
const halfX = () => Math.abs(tileX(GW - 1) - tileX(0)) / 2 - 1.5,
  halfZ = () => Math.abs(tileZ(GH - 1) - tileZ(0)) / 2 - 1;
function orbit(e, rx, rz) {
  const p = e.g.position;
  if (G.t - e.bornT > e.E.air.orbit) {
    if (!e.down) banner(`⚠ ${e.E.n}: 성으로 내려온다!`, '#ff8a6a', 1800);
    e.down = true;
    e.flyTo = null;
    return false;
  }
  const a = Math.atan2(p.z / rz, p.x / rx) + 0.55;
  e.flyTo = { x: Math.cos(a) * Math.min(rx, halfX()), z: Math.sin(a) * Math.min(rz, halfZ()) };
  return true;
}
const nearTower = p =>
  G.towers.reduce((best, tw) => {
    if (tw.dead) return best;
    const d = Math.hypot(tileX(tw.c) - p.x, tileZ(tw.r) - p.z);
    return !best || d < best.d ? { x: tileX(tw.c), z: tileZ(tw.r), d } : best;
  }, null);
const liveHero = () => party().find(h => h && h.dead <= 0);

function dragon(e, dt, ctx) {
  const S = e.E.breath,
    V = e.vis,
    p = e.g.position,
    B = e.fire;
  if (B) {
    B.t += dt;
    e.spdK = STILL;
    e.flyTo = { x: B.tx, z: B.tz };
    const k = (B.t - S.windup * 0.75) / 0.8;
    if (k > 0 && k < 1.1 && e.m.mouth) {
      const m = e.m.inner.position.y,
        fx = p.x + Math.sin(e.g.rotation.y) * 3,
        fz = p.z + Math.cos(e.g.rotation.y) * 3,
        n = B.spots[Math.min(S.n - 1, Math.floor(k * S.n))];
      for (let i = 0; i < 5; i++) {
        const q = (i + Math.random()) / 5;
        emit(
          P,
          fx + (n[0] - fx) * q,
          (m + 0.4) * (1 - q) + 0.3,
          fz + (n[1] - fz) * q,
          3,
          i % 2 ? 0xff8a2a : 0xffd85a,
          2,
          0.35,
          1,
          0.5,
        );
      }
      emit(PB, fx, m, fz, 1, 0xff7a2a, 2, 0.3, 0, 0.6);
    }
    if (B.t > S.windup + 1) {
      e.fire = null;
      V.mouth = 0;
      e.spdK = 1;
    }
    return;
  }
  if (!orbit(e, 8.5, 6) || !ready(e, 'breath', S)) return;
  const h = liveHero(),
    tw = nearTower(p),
    goal = (e.breathN = (e.breathN || 0) + 1) % 2 && h ? h.g.position : tw || h?.g.position;
  if (!goal) return;
  const dx = goal.x - p.x,
    dz = goal.z - p.z,
    d = Math.hypot(dx, dz) || 1,
    start = Math.max(1.5, d - S.r * 1.5),
    spots = Array.from({ length: S.n }, (_, i) => {
      const q = start + i * S.r * 1.15;
      return [p.x + (dx / d) * q, p.z + (dz / d) * q];
    });
  e.fire = { t: 0, tx: goal.x, tz: goal.z, spots };
  V.mouth = 1;
  Snd.roar?.(p);
  spots.forEach(([x, z], i) => {
    let acc = 0.5;
    ctx.zone(
      x,
      z,
      S.r,
      0xff4a2a,
      S.windup + i * 0.16,
      () => {
        blast(x, z, S.r, i ? S.hero * 0.5 : S.hero, S.tower, 'fire');
        Snd.play('boom', { pos: { x, y: 0, z }, rate: 1.4, vol: 0.5 });
        emit(PB, x, 0.6, z, 12, 0xff7a2a, 5, 0.6, 1, 1.4);
        emit(P, x, 0.6, z, 30, 0xffc04a, 6, 0.7, -2, 1.4);
      },
      S.burn,
      (zn, zdt) => {
        if (Math.random() < zdt * 30)
          emit(P, x + rnd(-S.r, S.r) * 0.7, 0.2, z + rnd(-S.r, S.r) * 0.7, 1, 0xff9a3a, 1.2, 0.6, 3, 0.3);
        if ((acc -= zdt) > 0) return;
        acc = 0.5;
        blast(x, z, S.r, S.dps * 0.5, 0, 'fire');
      },
    );
  });
}

function phoenix(e, dt, ctx) {
  const S = e.E.feather,
    Q = e.E.egg,
    V = e.vis,
    p = e.g.position;
  if (V.egg) {
    e.eggT += dt;
    V.hatch = Math.min(1, e.eggT / Q.time);
    e.spdK = STILL;
    e.flyTo = { x: p.x, z: p.z };
    if (Math.random() < dt * (8 + V.hatch * 30))
      emit(P, p.x + rnd(-0.8, 0.8), 0.4, p.z + rnd(-0.8, 0.8), 1, 0xffb03a, 1.5, 0.8, 3, 0.4);
    if (e.eggT < Q.time) return;
    V.egg = V.hatch = 0;
    e.spdK = 1;
    e.hp = Math.max(e.hp, e.max * Q.hp);
    e.bornT = Math.max(e.bornT, G.t - e.E.air.orbit * 0.5);
    G.shake = Math.max(G.shake || 0, 0.6);
    Snd.play('boom', { pos: p, rate: 1.3 });
    emit(PB, p.x, 1.6, p.z, 40, 0xff8a2a, 9, 0.9, 2, 2);
    emit(P, p.x, 1.6, p.z, 90, 0xffe07a, 11, 1, -2, 2);
    ringFx(p, 4.5, 0xffb03a, 0.7);
    banner('🔥 불사조가 되살아났다!', '#ffb04a', 1600);
    return;
  }
  if (!e.reborn && e.hp < e.max * Q.at) {
    e.reborn = true;
    e.eggT = 0;
    V.egg = 1;
    Snd.play('glass', { pos: p, vol: 0.7 });
    emit(P, p.x, 3, p.z, 60, 0xffc04a, 7, 0.9, -4, 1.6);
    banner(`🥚 불사조가 알이 되었다! ${Q.time}초 안에 깨뜨려라!`, '#ffd24a', 2000);
    return;
  }
  if (!orbit(e, 7.5, 5.5) || !ready(e, 'feather', S)) return;
  const h = liveHero(),
    marks = [h && [h.g.position.x, h.g.position.z]];
  for (const tw of [...G.towers].filter(t => !t.dead).sort(() => Math.random() - 0.5))
    marks.push([tileX(tw.c), tileZ(tw.r)]);
  marks
    .filter(Boolean)
    .slice(0, S.n)
    .forEach(([x, z], i) => {
      ctx.zone(x, z, S.r, 0xffa02a, S.windup + i * 0.15, () => {
        blast(x, z, S.r, S.hero, S.tower, 'fire');
        Snd.play('boom', { pos: { x, y: 0, z }, rate: 1.7, vol: 0.4 });
        for (let y = 0; y < 5; y++) emit(P, x, 0.4 + y * 0.8, z, 6, y % 2 ? 0xff6a2a : 0xffd85a, 2.5, 0.5, -3, 0.5);
        emit(PB, x, 0.6, z, 8, 0xff8a2a, 4, 0.5, 0, 1.2);
      });
    });
}

function whale(e, dt, ctx) {
  const S = e.E.rain,
    V = e.vis,
    p = e.g.position;
  if (V.mouth && G.t > e.spoutT) V.mouth = 0;
  if (G.t - e.bornT > e.E.air.orbit) orbit(e, 7, 5);
  else {
    const w = e.way;
    if (!w || Math.hypot(w.x - p.x, w.z - p.z) < 1.2 || G.t > e.wayT) {
      const tws = G.towers.filter(t => !t.dead),
        tw = tws[Math.floor(Math.random() * tws.length)];
      e.way = tw
        ? { x: tileX(tw.c) + rnd(-1.5, 1.5), z: tileZ(tw.r) + rnd(-1.5, 1.5) }
        : { x: rnd(-7, 7), z: rnd(-5, 5) };
      e.wayT = G.t + 7;
    }
    e.flyTo = e.way;
  }
  if (!ready(e, 'rain', S)) return;
  const x = p.x,
    z = p.z,
    m = e.m.inner.position.y;
  V.mouth = 1;
  e.spoutT = G.t + 1.4;
  emit(PB, x, m + 1.8, z, 14, 0x9ad8ff, 5, 0.8, 3, 0.8);
  emit(P, x, m + 1.8, z, 50, 0xfff2a8, 6, 1, 2, 0.8);
  Snd.whoosh?.(p, 0.8, 500, 1400, 0.3);
  let acc = 0.5;
  ctx.zone(
    x,
    z,
    S.r,
    0x5a9aff,
    S.windup,
    () => ringFx({ x, z }, S.r, 0x9ad8ff, 0.6),
    S.time,
    (zn, zdt) => {
      for (let i = 0; i < 2; i++) {
        const a = rnd(0, 6.28),
          q = Math.sqrt(Math.random()) * S.r;
        emit(P, x + Math.cos(a) * q, 3.4, z + Math.sin(a) * q, 1, i ? 0xfff2a8 : 0x8ac8ff, 0.4, 0.6, -14, 0.1);
      }
      for (const tw of towersIn(x, z, S.r)) {
        tw.chillK = tw.chillT > G.t ? Math.min(tw.chillK, S.k) : S.k;
        tw.chillT = G.t + 0.12;
      }
      if ((acc -= zdt) > 0) return;
      acc = 0.5;
      for (const o of G.enemies)
        if (
          o !== e &&
          !o.dead &&
          o.dying === undefined &&
          !o.E.boss &&
          Math.hypot(o.g.position.x - x, o.g.position.z - z) < S.r
        )
          o.hp = Math.min(o.max, o.hp + o.max * S.heal * 0.5);
    },
  );
}

const TICK = { worm, beetle, turtle, dragon, phoenix, whale, silvia };
export const isVisitor = e => e?.E?.proc === 'visitor';
export function initVisitor(e) {
  e.vis = { crystals: 3 };
  e.vt = {};
  e.bornT = G.t;
  e.taken0 = e.E.takenMul || 1;
  e.dig0 = e.E.digDps || 0;
  e.hb.y = e.E.fly ? e.E.air.y + 2.2 : e.E.h + 1.1;
  e.hb.w = 2.2;
}
export function visitorTick(e, dt, ctx) {
  if (!e.vis || e.dead || e.dying !== undefined) return;
  if (e.silAt) {
    // 실비아: 자리를 잡은 뒤에는 기절 중에도 밀리지 않는다 (monsters/silvia.js)
    e.g.position.x = e.silAt.x;
    e.g.position.z = e.silAt.z;
  }
  if (e.stunT > 0 && !e.vis.flip) return; // 기절 중에는 기술도 멈춤
  TICK[e.E.kind](e, dt, ctx);
  if (!e.dig)
    e.g.position.y +=
      (groundY(e.g.position.x, e.g.position.z) * (e.E.fly ? 0 : 1) - e.g.position.y) * Math.min(1, dt * 4);
}
