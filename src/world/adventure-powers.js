// 특수 카드 (2026-12-16): 수치가 아니라 '하는 일'이 바뀌는 카드. 한 판에 한 번씩만 나온다.
// 처치·스킬·코어 피해를 매 프레임 상태로 알아낸다 → 전투 함수(killEnemy·castSkill 등)는 건드리지 않음.
import * as THREE from 'three';
import { G } from '../core/state.js';
import { hurt } from '../monsters/enemy.js';
import { hero, stat } from '../heroes/hero.js';
import { applyTowerSlow } from '../combat/tower-slow.js';
import { core } from './terrain.js';
import { scene } from '../render/scene.js';
import { glow, mk, disposeObj } from '../render/toon.js';
import { ringFx, emit, P, PB } from '../render/vfx.js';
import { banner } from '../ui/hud.js';
import { Snd } from '../audio/audio.js';

export const POWER = {
  boom: { r: 2.8, frac: 0.07 },
  lead: { r: 4.5, k: 1.22 },
  frost: { r: 1.8, life: 4, slow: 0.45 },
  echo: { r: 4.2, dmg: 4, delay: 0.9 },
  storm: { kills: 8, dmg: 6 },
  glass: { dmg: 1.35, taken: 2 },
  wall: { cd: 20, stun: 2, boss: 0.7 },
  spirit: { every: 0.9, r: 9, dmg: 0.8 },
  heat: { step: 0.03, max: 0.45, keep: 4 },
};
const W = POWER,
  pc = v => Math.round(v * 100);
// [id, 아이콘, 이름, 설명]
export const POWER_CARDS = [
  ['p_boom', '💥', '연쇄 폭발', `적이 쓰러지면 터져서 주변 적에게 그 적 체력의 ${pc(W.boom.frac)}% 피해`],
  ['p_lead', '🎺', '선봉장', `영웅 가까이 있는 타워의 공격력 +${pc(W.lead.k - 1)}%`],
  ['p_frost', '❄', '서리 발자국', `영웅이 지나간 자리가 ${W.frost.life}초 동안 얼어 적이 느려져요`],
  ['p_echo', '🔔', '메아리', `Q 스킬을 쓰면 잠시 뒤 영웅 주변에 충격파 (공격력 ${pc(W.echo.dmg)}%)`],
  ['p_storm', '⚡', '심판의 번개', `적 ${W.storm.kills}마리를 잡을 때마다 가장 튼튼한 적에게 벼락`],
  ['p_glass', '💔', '유리 대포', `영웅 공격력 +${pc(W.glass.dmg - 1)}% · 대신 받는 피해 ${W.glass.taken}배`],
  ['p_wall', '⛔', '최후의 방벽', `코어가 맞으면 모든 적이 ${W.wall.stun}초 멈춰요 (${W.wall.cd}초마다)`],
  ['p_spirit', '✨', '수호 정령', '영웅을 따라다니는 정령이 가까운 적을 쏘아요'],
  ['p_heat', '🔥', '사냥의 열기', `연속으로 잡을수록 공격 속도 증가 (최대 +${pc(W.heat.max)}%)`],
];

export function makePowers() {
  const on = new Set(),
    dead = new WeakSet(),
    patches = [],
    shots = [];
  let kills = 0,
    heat = 0,
    heatT = 0,
    wallT = 0,
    hp = null,
    coreHp = G.coreHp,
    skillCd = 0,
    who = hero,
    echo = null,
    spirit = null,
    spiritT = 0,
    leadT = 0;

  const alive = e => !e.dead && !e.dying && e.state !== 'spawn';
  const around = (p, r) =>
    G.enemies.filter(e => alive(e) && Math.hypot(e.g.position.x - p.x, e.g.position.z - p.z) < r);

  function fade(geo, color, x, y, z, opacity, dur) {
    const m = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    m.position.set(x, y, z);
    scene.add(m);
    G.fxs.push({ m, t: 0, dur, kind: 'fade' });
    return m;
  }
  function boom(e, fx) {
    const p = e.g.position;
    for (const o of around(p, W.boom.r)) hurt(o, e.max * W.boom.frac * (o.E.boss ? 0.3 : 1), '#ffb36a');
    if (!fx) return;
    ringFx(p, W.boom.r, 0xff8a3a, 0.3);
    emit(PB, p.x, 0.8, p.z, 10, 0xff7a3a, 6, 0.45, -3, 1.6);
    Snd.play('boom', { pos: p, vol: 0.35, rate: 1.3 });
  }
  function bolt() {
    let e = null;
    for (const o of G.enemies) if (alive(o) && !(o.immT > G.t) && (!e || o.hp > e.hp)) e = o;
    if (!e) return false;
    const p = e.g.position;
    fade(new THREE.CylinderGeometry(0.16, 0.3, 16, 8, 1, true), 0xbfe4ff, p.x, 8, p.z, 0.95, 0.28);
    fade(new THREE.CylinderGeometry(0.5, 0.8, 16, 10, 1, true), 0x5a9aff, p.x, 8, p.z, 0.35, 0.35);
    ringFx(p, 2.4, 0x9ad4ff, 0.35);
    emit(P, p.x, 1, p.z, 26, 0xbfe4ff, 7, 0.5, -4, 1);
    Snd.play('zap', { pos: p });
    hurt(e, stat.dmg() * W.storm.dmg, '#bfe4ff', true);
    return true;
  }
  function onKills(list) {
    let fx = 4;
    for (const e of list) {
      if (on.has('p_boom')) boom(e, fx-- > 0);
      kills++;
      if (on.has('p_heat')) {
        heat = Math.min(W.heat.max, heat + W.heat.step);
        heatT = W.heat.keep;
      }
    }
    if (on.has('p_storm') && kills >= W.storm.kills && bolt()) kills = 0;
  }
  function lead(p) {
    for (const tw of G.towers) {
      if (!tw.S) continue;
      const k = p && Math.hypot(tw.anchor.position.x - p.x, tw.anchor.position.z - p.z) < W.lead.r ? W.lead.k : 1;
      // 업그레이드로 능력치가 새로 계산되면 처음부터 다시
      if (tw.pwS !== tw.S) {
        tw.pwS = tw.S;
        tw.pwK = 1;
      }
      if (tw.pwK === k) continue;
      tw.S.dmg *= k / tw.pwK;
      tw.pwK = k;
      if (k > 1) ringFx(tw.anchor.position, 1.4, 0xffd86a, 0.4);
    }
  }
  function frost(dt, p) {
    const last = patches[patches.length - 1];
    if (p && (!last || Math.hypot(last.x - p.x, last.z - p.z) > 1.1)) {
      const m = new THREE.Mesh(
        new THREE.CircleGeometry(W.frost.r, 20),
        new THREE.MeshBasicMaterial({ color: 0x9adcff, transparent: true, opacity: 0.4, depthWrite: false }),
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set(p.x, 0.07 + (patches.length % 5) * 0.004, p.z);
      scene.add(m);
      patches.push({ m, x: p.x, z: p.z, t: W.frost.life });
    } else if (p && last) last.t = W.frost.life;
    for (let i = patches.length - 1; i >= 0; i--) {
      const f = patches[i];
      f.t -= dt;
      f.m.material.opacity = 0.4 * Math.min(1, Math.max(0, f.t));
      if (f.t <= 0) {
        scene.remove(f.m);
        disposeObj(f.m);
        patches.splice(i, 1);
      } else for (const e of around(f, W.frost.r)) if (!e.E.fly) applyTowerSlow(e, W.frost.slow, 0.4);
    }
  }
  function updSpirit(dt, p) {
    if (!spirit) {
      spirit = new THREE.Group();
      const body = mk(new THREE.OctahedronGeometry(0.26), glow(0xfff0a8, 1.8), 0, 0, 0, spirit, 0.02);
      body.scale.y = 1.5;
      for (const s of [-1, 1]) {
        const w = mk(new THREE.ConeGeometry(0.12, 0.6, 4), glow(0x9ae8ff, 1.2), s * 0.32, 0.08, 0, spirit, 0.01);
        w.rotation.z = -s * 1.15;
      }
      spirit.position.set(hero.g.position.x, 2.6, hero.g.position.z);
      scene.add(spirit);
    }
    const s = spirit.position,
      a = G.t * 1.3,
      h = hero.g.position,
      k = Math.min(1, dt * 5);
    s.x += (h.x + Math.cos(a) * 1.3 - s.x) * k;
    s.z += (h.z + Math.sin(a) * 1.3 - s.z) * k;
    s.y = h.y + 2.7 + Math.sin(G.t * 3) * 0.2;
    spirit.rotation.y = a * 2;
    spirit.visible = !!p;
    spiritT -= dt;
    if (p && spiritT <= 0) {
      let e = null,
        bd = W.spirit.r;
      for (const o of around(h, W.spirit.r)) {
        const d = o.g.position.distanceTo(h);
        if (d < bd && !(o.immT > G.t)) {
          bd = d;
          e = o;
        }
      }
      if (e) {
        spiritT = W.spirit.every;
        shots.push({ e, x: s.x, y: s.y, z: s.z, t: 0 });
        Snd.play('magic', { pos: s, vol: 0.25, rate: 1.7 });
      }
    }
    for (let i = shots.length - 1; i >= 0; i--) {
      const o = shots[i],
        q = o.e.g.position;
      o.t += dt / 0.22;
      const f = Math.min(1, o.t),
        y = o.e.E.fly ? 3 : 1;
      emit(P, o.x + (q.x - o.x) * f, o.y + (y - o.y) * f, o.z + (q.z - o.z) * f, 2, 0xfff0a8, 0.6, 0.3, 0, 1.3);
      if (f < 1) continue;
      shots.splice(i, 1);
      if (alive(o.e)) hurt(o.e, stat.dmg() * W.spirit.dmg, '#fff0a8');
    }
  }

  return {
    on,
    add(id) {
      on.add(id);
      who = hero;
      hp = hero.hp;
      coreHp = G.coreHp;
      skillCd = hero.skillCd || 0;
    },
    // 영웅 수치에 곱하는 값
    dmg: () => (on.has('p_glass') ? W.glass.dmg : 1),
    rate: () => 1 + heat,
    tick(dt) {
      if (!on.size) return;
      // 조종 영웅이 바뀌면 체력·쿨타임 기준을 새 영웅으로 (두 영웅의 차이를 피해·스킬 사용으로 착각하지 않게)
      if (who !== hero) {
        who = hero;
        hp = null;
        skillCd = hero.skillCd || 0;
      }
      const up = !(hero.dead > 0),
        p = up ? hero.g.position : null,
        fallen = G.enemies.filter(e => e.dead && e.hp <= 0 && !dead.has(e));
      for (const e of fallen) dead.add(e);
      if (fallen.length) onKills(fallen);
      if (heat > 0 && (heatT -= dt) <= 0) heat = 0;
      if (heat > 0.2 && up && Math.random() < dt * 14)
        emit(P, p.x + (Math.random() - 0.5), 0.6, p.z + (Math.random() - 0.5), 1, 0xff9a3a, 1, 0.6, 3, 0.9);
      if (on.has('p_lead') && (leadT -= dt) <= 0) {
        leadT = 0.2;
        lead(p);
      }
      if (on.has('p_frost')) frost(dt, p);
      if (on.has('p_spirit')) updSpirit(dt, p);
      if (on.has('p_echo')) {
        if ((hero.skillCd || 0) > skillCd + 0.5) echo = { t: W.echo.delay };
        skillCd = hero.skillCd || 0;
        if (echo && (echo.t -= dt) <= 0) {
          echo = null;
          if (up) {
            ringFx(p, W.echo.r, 0xffe08a, 0.5);
            ringFx(p, W.echo.r * 0.6, 0xffffff, 0.35);
            emit(PB, p.x, 0.7, p.z, 26, 0xffe08a, 8, 0.6, -2, 2);
            Snd.play('boom', { pos: p, vol: 0.5, rate: 1.1 });
            for (const e of around(p, W.echo.r)) hurt(e, stat.dmg() * W.echo.dmg, '#ffe08a', true);
          }
        }
      }
      if (on.has('p_glass')) {
        // 방금 깎인 만큼 한 번 더 (이걸로 쓰러지지는 않음)
        if (hp !== null && up && hero.hp < hp && hero.hp > 1)
          hero.hp = Math.max(1, hero.hp - (hp - hero.hp) * (W.glass.taken - 1));
        hp = up ? hero.hp : null;
      }
      wallT -= dt;
      if (on.has('p_wall') && G.coreHp < coreHp && wallT <= 0 && G.phase === 'wave') {
        wallT = W.wall.cd;
        for (const e of G.enemies)
          if (alive(e)) {
            e.stunT = Math.max(e.stunT || 0, e.E.boss ? W.wall.boss : W.wall.stun);
            emit(P, e.g.position.x, 1.2, e.g.position.z, 6, 0x9ad4ff, 3, 0.5);
          }
        ringFx(core.position, 14, 0x9ad4ff, 0.9);
        banner('⛔ 최후의 방벽!', '#bfe4ff', 1200);
        Snd.play('magic', { force: true });
      }
      coreHp = G.coreHp;
    },
    end() {
      if (on.has('p_lead')) lead(null);
      for (const f of patches) {
        scene.remove(f.m);
        disposeObj(f.m);
      }
      patches.length = shots.length = 0;
      if (spirit) {
        scene.remove(spirit);
        disposeObj(spirit);
        spirit = null;
      }
      on.clear();
    },
  };
}
