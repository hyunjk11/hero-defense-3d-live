// 7~10장 반응형 몬스터의 새 능력 (2026-12-13). 데이터: data/chapters/reactive.js (ETYPES[type].ab)
//
//  surge     충전 뇌수: 맞은 횟수가 hits 에 닿으면 방전 → 반경 r 동료가 dur초 동안 속도 ×k
//  overheat  보일러병: 체력 at 이하 1회 → fuse초 뒤 폭발 (반경 r 타워·영웅 피해). 그 전에 죽으면 폭발 없음
//  scavenge  수거병: 반경 r 안에서 기계 몬스터가 죽으면 고철 1개 (최대 max) → 방어력 +armor, 체력 +heal
//  echo      반향체: 한 번에 최대 체력 at 이상 피해 → dur초 무적 (cd초마다)
//  twin      쌍둥이: 짝이 죽으면 분노 → 체력 +heal, 속도 ×spd
//  frenzy    광전사: 잃은 체력 비율만큼 속도 증가 (최대 ×(1+max))
//  hatch     용알: 제자리. t초 동안 살아 있으면 type n마리로 부화
//
// abilities.js 가 호출한다. 이 파일은 enemy.js 를 import 하지 않는다 (순환 방지) — 필요한 함수는 initReactive 로 받는다.
import * as THREE from 'three';
import { Snd } from '../audio/audio.js';
import { G } from '../core/state.js';
import { rand } from '../core/util.js';
import { tileX, tileZ } from '../core/grid.js';
import { P, PB, dmgText, emit, ringFx } from '../render/vfx.js';
import { damageTower } from '../world/towers.js';

let hooks = { killEnemy: () => {}, queueSpawn: () => {} };
export function initReactive(h) {
  hooks = h;
  G.onEnemyKilled = reactiveKilled; // enemy.js killEnemy 가 부른다 (모든 몬스터의 죽음)
}

const text = (e, s, color, big) =>
  dmgText(new THREE.Vector3(e.g.position.x, e.E.h + 0.7, e.g.position.z), s, color, big);
const bump = k => {
  G.stats[k] = (G.stats[k] || 0) + 1;
};
const near = (e, o, r) => o.g.position.distanceToSquared(e.g.position) <= r * r;
const living = () => G.enemies.filter(o => !o.dead && o.dying === undefined);
const party = () => (G.heroes && G.heroes.length ? G.heroes : G.hero ? [G.hero] : []);

/** 생성 직후: 쌍둥이 짝 맺기 등. */
export function reactiveInit(e) {
  const A = e.E.ab || {};
  e.reactHurt = !!(A.surge || A.echo);
  if (A.surge) e.surgeN = 0;
  if (A.scavenge) e.scrap = 0;
  if (A.hatch) e.hatchT = A.hatch.t;
  if (A.twin) {
    const mate = [...G.enemies].reverse().find(o => o.E.ab?.twin && !o.twin && !o.dead && o.type === e.type);
    if (mate) {
      e.twin = mate;
      mate.twin = e;
    }
  }
}

/** 매 프레임. 속도 배율을 돌려준다. 'stay' 면 제자리(알). */
export function reactiveTick(e, A, dt) {
  const p = e.g.position;
  let k = 1;
  if (A.hatch) {
    e.hatchT -= dt;
    e.reactGlow = 1 - Math.max(0, e.hatchT) / A.hatch.t;
    if (e.hatchT <= 0 && !e.hatched) {
      e.hatched = true;
      bump('hatches');
      hooks.queueSpawn(e, { type: A.hatch.type, n: A.hatch.n });
      emit(PB, p.x, 0.8, p.z, 20, 0xffb060, 6, 0.6, -6, 1.2);
      text(e, '부화!', '#ffc070', true);
      Snd.play('glass', { pos: p, rate: 1.3 });
      hooks.killEnemy(e);
    }
    return 'stay';
  }
  if (A.frenzy) {
    const lost = 1 - Math.max(0, e.hp) / e.max;
    k *= 1 + lost * A.frenzy.max;
    e.reactGlow = lost;
    if (lost > 0.5 && rand() < dt * 12) emit(P, p.x, e.E.h * 0.8, p.z, 1, 0xff5a2a, 1.5, 0.4, 3, 0.4);
  }
  if (A.twin && e.twinRage) {
    k *= A.twin.spd;
    e.reactGlow = 1;
    if (rand() < dt * 12) emit(P, p.x, e.E.h * 0.8, p.z, 1, 0xc08aff, 1.5, 0.4, 3, 0.4);
  }
  if (A.surge) e.reactGlow = e.surgeN / A.surge.hits;
  if (A.scavenge) e.reactGlow = e.scrap / A.scavenge.max;
  if (A.echo) e.reactGlow = e.immT > G.t ? 1 : 0;
  if (A.overheat) {
    const S = A.overheat;
    if (e.heatT === undefined && e.hp > 0 && e.hp < e.max * S.at) {
      e.heatT = S.fuse;
      bump('overheats');
      ringFx(p.clone().setY(0), S.r, 0xff4a2a, S.fuse);
      text(e, '과열!', '#ff8a5a', true);
      Snd.play('meteorCast', { pos: p, rate: 0.9, vol: 0.6 });
    }
    if (e.heatT > 0) {
      e.heatT -= dt;
      k *= S.spd;
      e.reactGlow = 1 - e.heatT / S.fuse;
      if (rand() < dt * 20) emit(P, p.x, e.E.h, p.z, 1, 0xff7a3a, 2, 0.5, 4, 0.5);
      if (e.heatT <= 0) explode(e, S);
    }
  }
  return k;
}

function explode(e, S) {
  const p = e.g.position;
  for (const tw of G.towers)
    if (!tw.dead && Math.hypot(tileX(tw.c) - p.x, tileZ(tw.r) - p.z) <= S.r)
      damageTower(tw, S.tower, { x: p.x, z: p.z, kind: 'fire' });
  for (const h of party())
    if (h.dead <= 0 && Math.hypot(h.g.position.x - p.x, h.g.position.z - p.z) <= S.r) G.heroDamage?.(S.hero, h);
  emit(PB, p.x, 1, p.z, 40, 0xff7a2a, 9, 0.9, -4, 2);
  G.shake = Math.max(G.shake || 0, 0.35);
  Snd.play('boom', { pos: p });
  text(e, '폭발!', '#ffb070', true);
  bump('boilerBlasts');
  hooks.killEnemy(e);
}

/** 피해를 받은 직후 (실제로 깎인 뒤). */
export function reactiveHurt(e, dmg) {
  const A = e.E.ab;
  if (e.dead || e.hp <= 0) return;
  if (A.surge) {
    const S = A.surge;
    if (++e.surgeN >= S.hits) {
      e.surgeN = 0;
      bump('surges');
      const p = e.g.position;
      for (const o of living()) if (near(e, o, S.r)) ((o.hasteUntil = G.t + S.dur), (o.hasteK = S.k));
      ringFx(p.clone().setY(0), S.r, 0x8fe0ff, 0.6);
      emit(PB, p.x, e.E.h, p.z, 18, 0xbff0ff, 7, 0.5, 0, 0.8);
      text(e, '⚡ 방전!', '#bff0ff', true);
      Snd.play('glass', { pos: p, rate: 1.8, vol: 0.5 });
    }
  }
  if (A.echo) {
    const S = A.echo;
    if (dmg >= e.max * S.at && !(e.echoCd > G.t)) {
      e.echoCd = G.t + S.cd;
      e.immT = G.t + S.dur;
      bump('echoes');
      ringFx(e.g.position.clone().setY(0), 1.4, 0xc8a0ff, S.dur);
      text(e, '반향!', '#d8c0ff', true);
      Snd.play('block', { pos: e.g.position, rate: 0.7 });
    }
  }
}

/** 어떤 몬스터든 죽었을 때. */
export function reactiveKilled(e) {
  const mate = e.twin;
  if (mate && !mate.dead && mate.hp > 0 && !mate.twinRage) {
    const S = mate.E.ab.twin;
    mate.twinRage = true;
    mate.hp = Math.min(mate.max, mate.hp + mate.max * S.heal);
    bump('twinRages');
    text(mate, '분노!', '#e0b0ff', true);
    Snd.roar?.(mate.g.position);
  }
  if (e.E.proc === 'machine' || e.E.theme === 'machine') {
    for (const o of living()) {
      const S = o.E.ab?.scavenge;
      if (!S || o === e || o.scrap >= S.max || !near(e, o, S.r)) continue;
      o.scrap++;
      o.armor = o.scrap * S.armor;
      o.hp = Math.min(o.max, o.hp + o.max * S.heal);
      bump('scraps');
      text(o, `고철 +1 (방어 ${Math.round(o.armor * 100)}%)`, '#f0d28a');
      emit(P, o.g.position.x, o.E.h * 0.7, o.g.position.z, 8, 0xf0d28a, 3, 0.4, -4, 0.6);
    }
  }
}

/** 껍질이 깨질 때 주변 타워 감전 (crack.shock). */
export function shockTowers(e, S) {
  const p = e.g.position;
  let n = 0;
  for (const tw of G.towers) {
    if (tw.dead || Math.hypot(tileX(tw.c) - p.x, tileZ(tw.r) - p.z) > S.r) continue;
    tw.stormUntil = Math.max(tw.stormUntil || 0, G.t + S.dur);
    tw.stormK = S.k;
    ringFx(new THREE.Vector3(tileX(tw.c), 0, tileZ(tw.r)), 1.2, 0x8fe0ff, S.dur);
    n++;
  }
  ringFx(p.clone().setY(0), S.r, 0x8fe0ff, 0.5);
  if (n) text(e, `⚡ 타워 ${n}개 감전!`, '#bff0ff', true);
  bump('shellShocks');
}
