// 적 보스 '실비아'의 행동 (2026-12-18). 수치: data/visitors.js 의 SILVIA · 모델: render/silvia3d.js
// 영웅 저주는 world/adventure.js 의 syncMods 가 silviaHex() 를 읽어 파티 전체(조작·동료 모두)에 곱한다.
// 몬스터 축복은 여기서 매 프레임 살아 있는 몬스터에게 건다. 저주 하나·축복 하나만 유지되고, 실비아가 사라지면 모두 풀린다.
import { SILVIA } from '../data/visitors.js';
import { G } from '../core/state.js';
import { P, PB, emit, ringFx } from '../render/vfx.js';
import { banner } from '../ui/hud.js';
import { Snd } from '../audio/audio.js';

const STILL = 1e-4,
  NONE = { dmg: 1, cd: 1, move: 1, range: 1 },
  HEX_COL = 0xb06aff,
  BOON_COL = 0x4ae08a,
  SHOW = { haste: 0xfff07a, shield: 0x7ac8ff, rage: 0xff5a4a, regen: 0x6aff8a, link: 0x9af0b8 };
let S = null; // { e, hex, boon, cast, id }
const other = e => e !== S.e && !e.dead && e.dying === undefined && !e.E.boss;
const pickOther = (o, cur) => {
  const keys = Object.keys(o).filter(k => k !== cur);
  return keys[Math.floor(Math.random() * keys.length)];
};
function unboon(e) {
  if (e.silE0) {
    e.E = e.silE0;
    e.silE0 = null;
  }
  if (e.silShield) {
    if (e.shield > 0 && !e.shBub) e.shield = 0;
    e.silShield = 0;
  }
}
// 녹슨 탑: 실비아에게 가까운 타워 몇 기의 공격 속도를 낮춘다. 타워 수치가 새로 계산되면(강화 등) 다시 건다
function unrust() {
  for (const r of S?.rust || []) if (r.tw.S && r.tw.S === r.done) r.tw.S.rate /= SILVIA.hex.rust.rate;
  if (S) S.rust = null;
}
function rust(dt) {
  const R = SILVIA.hex.rust,
    p = S.e.g.position;
  S.rust ||= [...G.towers]
    .filter(tw => tw.S?.rate > 0 && tw.m?.g)
    .sort((a, b) => a.m.g.position.distanceToSquared(p) - b.m.g.position.distanceToSquared(p))
    .slice(0, R.towers)
    .map(tw => ({ tw, done: null }));
  for (const r of S.rust) {
    if (!r.tw.S || !G.towers.includes(r.tw)) continue;
    if (r.tw.S !== r.done) {
      r.tw.S.rate *= R.rate;
      r.done = r.tw.S;
    }
    const q = r.tw.m.g.position;
    if (Math.random() < dt * 5)
      emit(
        P,
        q.x + (Math.random() - 0.5),
        1 + Math.random() * 2,
        q.z + (Math.random() - 0.5),
        1,
        HEX_COL,
        0.8,
        0.7,
        -1,
        0.5,
      );
  }
}
export function silviaClear() {
  if (!S) return;
  unrust();
  for (const e of G.enemies || []) unboon(e);
  S = null;
}
export const silviaHex = () => (S?.hex ? { ...NONE, ...SILVIA.hex[S.hex] } : NONE);
// 버프 칸·시험용: 지금 걸린 저주와 축복
G.silviaNote = () =>
  S && (S.hex || S.boon || S.cast)
    ? {
        hex: S.hex && SILVIA.hex[S.hex],
        boon: S.boon && SILVIA.boon[S.boon],
        hexKey: S.hex,
        boonKey: S.boon,
        cast: S.cast?.kind || null,
      }
    : null;
function applyBoon(dt) {
  const B = SILVIA.boon[S.boon];
  if (!B) return;
  for (const e of G.enemies) {
    if (!other(e)) continue;
    if (S.boon === 'haste') {
      e.hasteK = e.hasteUntil > G.t ? Math.max(B.spd, e.hasteK || 1) : B.spd;
      e.hasteUntil = G.t + 0.3;
    } else if (S.boon === 'rage' && !e.silE0) {
      e.silE0 = e.E;
      e.E = { ...e.E, dps: e.E.dps * B.dps };
    } else if (S.boon === 'link' && !e.silE0) {
      e.silE0 = e.E;
      e.E = { ...e.E, takenMul: (e.E.takenMul || 1) * B.take };
    } else if (S.boon === 'regen' && e.hp < e.max) {
      e.hp = Math.min(e.max, e.hp + e.max * B.heal * dt);
    } else if (S.boon === 'shield' && e.silShield !== S.id && !(e.shield > 0)) {
      e.silShield = S.id;
      e.shield = e.shieldMax = e.max * B.pct;
      e.silShieldT = G.t + B.time;
    }
    if (e.silShield && G.t > e.silShieldT && e.shield > 0 && !e.shBub) e.shield = 0;
  }
  if ((S.fxT = (S.fxT || 0) - 1) > 0) return;
  S.fxT = 20;
  let n = 0;
  for (const e of G.enemies) {
    if (!other(e) || (S.boon === 'shield' && !(e.shield > 0)) || n++ > 24) continue;
    const p = e.g.position;
    emit(P, p.x, p.y + (e.E.fly ? 3 : e.E.h * 0.8), p.z, 2, SHOW[S.boon], 1.2, 0.5, 2, 0.4);
  }
}
function finish(e) {
  const c = S.cast,
    p = e.g.position;
  S.cast = null;
  e.vis.cast = 0;
  if (c.side === 'hex') {
    unrust();
    S.hex = c.kind;
    const H = SILVIA.hex[c.kind];
    banner(`🔮 실비아의 ${H.n}! ${c.kind === 'rust' ? '' : '영웅 '}${H.detail}`, '#d9a8ff', 2600);
    for (const h of G.heroes?.length ? G.heroes : [G.hero]) {
      if (!h?.g || h.dead > 0) continue;
      const q = h.g.position;
      ringFx(q, 1.6, HEX_COL, 0.6);
      emit(P, q.x, q.y + 1.6, q.z, 16, HEX_COL, 3, 0.7, -2, 0.6);
    }
    if (c.kind === 'rust') {
      rust(0);
      for (const r of S.rust) ringFx(r.tw.m.g.position, 1.8, HEX_COL, 0.7);
    }
  } else {
    for (const o of G.enemies) unboon(o);
    S.boon = c.kind;
    S.id++;
    const B = SILVIA.boon[c.kind];
    banner(`🔮 실비아의 ${B.n}! 몬스터 ${B.detail}`, '#9af0b8', 2600);
    for (const o of G.enemies)
      if (other(o)) emit(P, o.g.position.x, o.E.h * 0.6, o.g.position.z, 6, SHOW[c.kind], 3, 0.5);
  }
  ringFx(p, 6, c.side === 'hex' ? HEX_COL : BOON_COL, 0.8);
  emit(PB, p.x, 3.4, p.z, 12, c.side === 'hex' ? HEX_COL : BOON_COL, 5, 0.6, 0, 1);
  Snd.play('upgrade', { pos: p, rate: 0.6, vol: 0.5 });
}
export function silvia(e, dt, ctx) {
  const T = e.E.spell,
    p = e.g.position;
  if (!S || S.e !== e) {
    silviaClear();
    S = { e, hex: null, boon: null, cast: null, id: 1, side: Math.random() < 0.5 ? 'hex' : 'boon' };
    e.vt.spell = G.t + T.first;
  }
  e.sil0 ||= { x: p.x, z: p.z };
  const settled = G.t - e.bornT >= T.walk || Math.hypot(p.x - e.sil0.x, p.z - e.sil0.z) >= T.out,
    hp = G.hero?.g.position;
  // 자리를 잡으면 끝까지 그 자리에서 주문만 건다. 혼자 남아도 다가오지 않는다:
  // 웨이브는 실비아를 빼고 끝나고(world/adventure.js G.silviaHold), 실비아는 남아 다음 웨이브에도 주문을 건다.
  const still = settled;
  e.spdK = still || S.cast ? STILL : 1;
  if (still) {
    // 지나가는 몬스터에 밀리거나 끌려가도 자리로 돌아온다
    e.silAt ||= { x: p.x, z: p.z };
    p.x = e.silAt.x;
    p.z = e.silAt.z;
  }
  if (still && hp) {
    let d = Math.atan2(hp.x - p.x, hp.z - p.z) - e.g.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    e.g.rotation.y += d * Math.min(1, dt * 3);
  }
  if (S.boon) applyBoon(dt);
  if (S.hex === 'rust') rust(dt);
  const c = S.cast;
  if (c) {
    if (c.hp - e.hp >= e.max * T.breakAt) {
      S.cast = null;
      e.vis.cast = 0;
      e.vis.daze = 1;
      e.dazeT = G.t + T.daze;
      e.vt.spell = G.t + T.daze + 2;
      c.zone.fired = true;
      c.zone.delay = 0;
      c.zone.hold = 0;
      banner('✨ 실비아의 주문을 끊었다!', '#ffe9a8', 1800);
      ringFx(p, 3, 0xffe08a, 0.5);
      emit(P, p.x, 3, p.z, 24, 0xffe08a, 6, 0.6, -6, 0.8);
      Snd.play('glass', { pos: p, vol: 0.5 });
      return;
    }
    if (G.t % 0.2 < dt) emit(P, p.x, 4.6, p.z, 2, c.side === 'hex' ? HEX_COL : BOON_COL, 2, 0.5, 3, 0.4);
    if (G.t >= c.until) finish(e);
    return;
  }
  if (e.vis.daze && G.t > e.dazeT) e.vis.daze = 0;
  if (G.t < e.vt.spell || !settled) return;
  e.vt.spell = G.t + T.every;
  const side = (S.side = S.side === 'hex' ? 'boon' : 'hex'),
    kind = pickOther(SILVIA[side], side === 'hex' ? S.hex : S.boon),
    name = SILVIA[side][kind].n;
  e.vis.cast = side === 'hex' ? 1 : 2; // 모델이 주문 색을 고른다 (1 저주·2 축복)
  S.cast = {
    side,
    kind,
    hp: e.hp,
    until: G.t + T.cast,
    zone: ctx.zone(p.x, p.z, 2.6, side === 'hex' ? HEX_COL : BOON_COL, T.cast, null),
  };
  banner(`🔮 실비아가 ${name}의 주문을 왼다. 때려서 끊으세요!`, side === 'hex' ? '#d9a8ff' : '#9af0b8', 1900);
  Snd.whoosh?.(p, 0.9, 300, 900, 0.3);
}
