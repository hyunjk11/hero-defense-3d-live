// ================= 모험 요소 (2026-12): 판마다 다른 일이 생기게 =================
// 돌발 사건 · 맵 물체(영웅이 직접 가야 얻음) · 3택 카드 · 장별 고유 장치 · 특별한 손님 · 모험 도감
// 난수는 따로 쓰는 흐름(Math.random 씨앗) → 게임 난수열(rand)·테스트 기준값을 건드리지 않는다.
// 테스트(?test)·클래식·연습장·던전·첨탑·인페르노에서는 꺼짐. G.advForce = true 면 테스트에서도 켬.
import { codexExtra } from '../ui/codex-extra.js';
import { book, bump } from '../account/adventure-book.js';
import * as Acc from '../account/account.js';
import { randomItem, chestOdds } from '../account/equip.js';
import { silviaLoot } from '../account/myth.js';
import * as THREE from 'three';
import { G } from '../core/state.js';
import { $, mulberry32, esc } from '../core/util.js';
import { STAGE, DUNGEON, T } from '../core/grid.js';
import { GW, GH, tileX, tileZ, toTile } from '../core/grid-metrics.js';
import { tileAt } from './terrain.js';
import { dAt } from './pathfinding.js';
import { recalc } from './growth.js';
import { POWER_CARDS, makePowers } from './adventure-powers.js';
import { occupied } from '../combat/build.js';
import { spawnEnemy, hurt, removeEnemy } from '../monsters/enemy.js';
import { groundY } from '../monsters/ai.js';
import { ETYPES } from '../data/monsters.js';
import { VISITOR_TYPES, SILVIA, SILVIA_KEY, visitorPool } from '../data/visitors.js';
import { silviaClear, silviaHex } from '../monsters/silvia.js';
import { preloadSilvia } from '../render/silvia3d.js';
import { initVisitor, visitorTick } from '../monsters/visitors.js';
import { hero, heroDamage } from '../heroes/hero.js';
import { scene } from '../render/scene.js';
import { toon, mk, disposeObj, shareGeo } from '../render/toon.js';
import { ringFx, emit, P, PB, dmgText } from '../render/vfx.js';
import { banner } from '../ui/hud.js';
import { Snd } from '../audio/audio.js';

// ---------- 도감 (이 기기 + 계정 저장: account/adventure-book.js) ----------
const CAT = { event: '돌발 사건', object: '맵 물체', gimmick: '장별 장치', card: '카드', visitor: '특별한 손님' };
const ENTRIES = []; // [id, 분류, 아이콘, 이름, 설명]
const entry = (id, cat, icon, name, desc) => {
  ENTRIES.push({ id, cat, icon, name, desc });
  return id;
};
function seen(id) {
  const first = bump(id);
  if (first) {
    const e = ENTRIES.find(x => x.id === id);
    if (e) banner(`📖 도감 등록: ${e.name}`, '#ffe9a8', 1500);
    chip();
  }
  return first;
}
export const adventureFound = () => ENTRIES.filter(e => book[e.id]).length;
// 도감 시작 골드: 항목마다 +1 (전에는 +4 · 최대 160 이라 초반이 너무 쉬워졌음)
const startBonus = () => adventureFound();

// ---------- 판 상태 ----------
let A = null,
  R = Math.random;
const fresh = () => ({
  heroRef: hero,
  wave: G.wave,
  phase: G.phase,
  done: G.completedWaves || 0,
  objs: [],
  zones: [],
  cards: [],
  pw: makePowers(),
  pending: null,
  mods: { hDmg: 1, hRate: 1, hRange: 1, hCd: 1, hMove: 1, tDmg: 1, tRate: 1 },
  k: { hDmg: 1, hRate: 1, hRange: 1, hCd: 1, tDmg: 1, tRate: 1, loot: 1, enemyHp: 1 },
  buffUntil: 0,
  nextObj: 0,
  gimT: 0,
  waveT: G.t,
  curse: 0,
  goblin: null,
  visitor: null,
  visitWave: 0,
  visN: 0,
  silvia: null,
  silWave: 0,
  track: [],
  cardT: 0,
});
const eligible = () =>
  !!hero &&
  (G.phase === 'build' || G.phase === 'wave') &&
  (!G.manual || G.advForce) &&
  !G.classic &&
  !G.practice &&
  !G.practiceSandbox &&
  !DUNGEON &&
  !G.dungeon &&
  !G.spire &&
  !STAGE?.inferno &&
  !STAGE?.hell;
const lastWave = () => !!STAGE && G.wave >= STAGE.waves;
const pick = a => a[Math.floor(R() * a.length)];
const hp = () => hero.g.position;
const lootMul = () => A.k.loot;
// 이번 판 영웅 강화 (2026-12-13: 골드 보상을 전부 이것으로 바꿈 — 골드가 넘쳐 난이도가 무너졌음). 보물 고블린만 골드.
const BUFF = { hDmg: ['공격력', 2.5], hRate: ['공격 속도', 2], hRange: ['사거리', 1.6] };
function buff(key, pct, at) {
  const [name, cap] = BUFF[key];
  A.k[key] = Math.min(cap, A.k[key] * (1 + pct / 100));
  if (at) dmgText(at, `${name} +${Math.round(pct * 10) / 10}%`, '#9fe6ff', true);
  Snd.play('upgrade');
}
function syncMods() {
  const m = A.mods,
    k = A.k,
    b = A.buffUntil > G.t ? 1.25 : 1,
    hex = silviaHex();
  m.hDmg = k.hDmg * b * A.pw.dmg() * hex.dmg;
  m.hRate = k.hRate * A.pw.rate();
  m.hRange = k.hRange * hex.range;
  m.hCd = k.hCd * hex.cd;
  m.hMove = hex.move;
  if (m.tDmg !== k.tDmg || m.tRate !== k.tRate) {
    m.tDmg = k.tDmg;
    m.tRate = k.tRate;
    for (const tw of G.towers) recalc(tw);
  }
  if (m.tDmg !== 1 || m.tRate !== 1)
    for (const tw of G.towers)
      if (tw.S && tw.advS !== tw.S) {
        tw.S.dmg *= m.tDmg;
        tw.S.rate *= m.tRate;
        tw.advS = tw.S;
      }
} // recalc 가 새로 만든 능력치에만 한 번 곱함
function end() {
  if (!A) return;
  for (const o of A.objs) dropObj(o);
  for (const z of A.zones) dropZone(z);
  A.pw.end();
  silviaClear();
  closeCards();
  A = null;
  G.advMods = null;
  G.advChoosing = false;
  for (const tw of G.towers || []) recalc(tw);
  chip();
}

// ---------- 자리 찾기 ----------
function routeSet() {
  const s = new Set();
  for (const r of G.routes || []) for (const [c, r2] of r) s.add(c + ',' + r2);
  return s;
}
// 영웅이 걸어서 닿을 수 있는 칸 (숲·바위는 못 지나감 → 못 닿는 곳에는 물체를 두지 않는다)
const walk = (c, r) => {
  if (c < 0 || r < 0 || c >= GW || r >= GH) return false;
  const t = tileAt(c, r);
  return !!t && (t.t === T.GRASS || t.t === T.CARVED || t.t === T.SPAWN || t.t === T.CORE) && !t.tower && !t.bar;
};
function reach() {
  const s = toTile(hp().x, hp().z),
    seen = new Set([s[0] + ',' + s[1]]),
    q = [s];
  while (q.length) {
    const [c, r] = q.shift();
    for (const [dc, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const k = c + dc + ',' + (r + dr);
      if (!seen.has(k) && walk(c + dc, r + dr)) {
        seen.add(k);
        q.push([c + dc, r + dr]);
      }
    }
  }
  return seen;
}
function freeTile(near, maxD = 9, minD = 2) {
  const ok = reach();
  let t = null;
  for (const [d, onRoute, gap] of [
    [maxD, 0, 2.5],
    [16, 0, 2.5],
    [40, 0, 2.5],
    [maxD, 1, 2.5],
    [40, 1, 2.5],
    [40, 1, 1],
  ]) {
    t = freeTile0(near, d, gap > 1 ? minD : 1, ok, onRoute, gap);
    if (t) break;
  }
  return t;
} // 빈 풀밭이 거의 없는 맵(화산 등)은 길 위에라도 둔다
function freeTile0(near, maxD, minD, ok, onRoute, gap) {
  const rs = routeSet(),
    [hc, hr] = toTile(near.x, near.z),
    list = [];
  for (let c = 1; c < GW - 1; c++)
    for (let r = 1; r < GH - 1; r++) {
      const t = tileAt(c, r);
      if (
        !t ||
        (t.t !== T.GRASS && t.t !== T.CARVED) ||
        t.tower ||
        t.bar ||
        t.hellSeal ||
        t.lava ||
        (!onRoute && rs.has(c + ',' + r)) ||
        !ok.has(c + ',' + r) ||
        occupied(c, r)
      )
        continue;
      const d = Math.hypot(c - hc, r - hr);
      if (d < minD || d > maxD) continue;
      if (A.objs.some(o => !o.gone && Math.hypot(o.c - c, o.r - r) < gap)) continue;
      list.push([c, r]);
    }
  return list.length ? pick(list) : null;
}
function routeTile(a = 0.3, b = 0.75, needWalk = false) {
  const rt = pick((G.routes || []).filter(r => r.length > 6));
  if (!rt) return null;
  const i = Math.min(rt.length - 1, Math.floor(rt.length * (a + R() * (b - a))));
  if (!needWalk) return rt[i];
  const ok = reach();
  for (let k = 0; k < rt.length; k++)
    for (const j of [i + k, i - k]) {
      const t = rt[j];
      if (
        t &&
        ok.has(t[0] + ',' + t[1]) &&
        !tileAt(t[0], t[1]).tower &&
        !A.objs.some(o => !o.gone && Math.hypot(o.c - t[0], o.r - t[1]) < 2)
      )
        return t;
    }
  return null;
}
const near = (x, z, r) =>
  G.enemies.filter(
    e => !e.dead && !e.dying && e.state !== 'spawn' && Math.hypot(e.g.position.x - x, e.g.position.z - z) < r,
  );
const hit = (e, frac, col) => hurt(e, e.max * (e.E.boss ? frac * 0.15 : frac), col, true);

// ---------- 물체 ----------
const iconTex = {};
function iconSprite(ch) {
  let tx = iconTex[ch];
  if (!tx) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 96;
    const x = cv.getContext('2d');
    x.font = '72px serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(ch, 48, 52);
    tx = iconTex[ch] = new THREE.CanvasTexture(cv);
    tx.colorSpace = THREE.SRGBColorSpace;
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthTest: false, transparent: true }));
  s.scale.setScalar(1.5);
  s.renderOrder = 30;
  return s;
}
const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  /* 아래에서 공유 표시 */ cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 10),
  oct: new THREE.OctahedronGeometry(0.5),
  cone: new THREE.ConeGeometry(0.5, 1, 8),
  ring: new THREE.RingGeometry(0.86, 1, 40),
  disc: new THREE.CircleGeometry(1, 40),
};
for (const k in GEO) shareGeo(GEO[k]);
const part = (g, geo, col, p, s, e) => {
  const m = mk(geo, toon(col, e ? { emissive: e } : {}), p[0], p[1], p[2], g);
  m.scale.set(s[0], s[1], s[2]);
  return m;
};
const OBJ = {
  ore: {
    id: entry('o_ore', 'object', '⛏', '연마석 광맥', '밟으면 영웅 공격력 +6%'),
    icon: '⛏',
    col: 0xffd24a,
    build: g => {
      part(g, GEO.oct, 0x7d8598, [0, 0.45, 0], [1.3, 0.9, 1.2]);
      part(g, GEO.oct, 0xffd24a, [0.3, 0.75, 0.1], [0.5, 0.5, 0.5], 0x6a4a00);
      part(g, GEO.oct, 0xffd24a, [-0.35, 0.6, -0.2], [0.4, 0.4, 0.4], 0x6a4a00);
    },
    use(o) {
      buff('hDmg', 6 * lootMul(), o.pos());
      emit(P, o.x, 1, o.z, 10, 0xffd24a, 4, 0.5);
      Snd.play('dig');
    },
  },
  shrine: {
    id: entry('o_shrine', 'object', '✨', '힘의 샘', '밟으면 20초 동안 영웅 공격력 +25%'),
    icon: '✨',
    col: 0x7ad8ff,
    build: g => {
      part(g, GEO.cyl, 0xb9c6d8, [0, 0.15, 0], [1.5, 0.3, 1.5]);
      part(g, GEO.cyl, 0x7ad8ff, [0, 0.34, 0], [1.1, 0.1, 1.1], 0x2a7ab0);
      part(g, GEO.oct, 0xdff6ff, [0, 1.0, 0], [0.45, 0.7, 0.45], 0x4aa0d0);
    },
    use(o) {
      A.buffUntil = G.t + 20 * lootMul();
      banner('✨ 힘의 샘: 공격력 +25%', '#9fe6ff', 1400);
      ringFx(o.pos(), 3, 0x7ad8ff, 0.6);
      Snd.play('upgrade');
    },
  },
  barrel: {
    id: entry('o_barrel', 'object', '💣', '폭발 통', '적이 가까울 때 건드리면 1.5초 뒤 터져 큰 피해'),
    icon: '💣',
    col: 0xff7a3a,
    onRoute: true,
    build: g => {
      part(g, GEO.cyl, 0x8a4a2a, [0, 0.5, 0], [0.9, 1, 0.9]);
      part(g, GEO.cyl, 0x3a3a44, [0, 0.5, 0], [0.95, 0.12, 0.95]);
      part(g, GEO.cyl, 0xff5a3a, [0, 1.05, 0], [0.2, 0.2, 0.2], 0x7a1a00);
    },
    use(o) {
      if (!near(o.x, o.z, 9).length) return false;
      zone(o.x, o.z, 4.2, 0xff7a3a, 1.5, () => {
        for (const e of near(o.x, o.z, 4.2)) hit(e, 0.45, '#ffb36a');
        emit(PB, o.x, 1, o.z, 40, 0xff7a3a, 9, 0.8, -4, 2);
        G.shake = Math.max(G.shake || 0, 0.5);
        Snd.play('boom', { pos: o.pos() });
      });
      Snd.fuse?.(o.pos());
    },
  },
  hourglass: {
    id: entry('o_hourglass', 'object', '⏳', '시간의 모래시계', '밟으면 모든 적이 6초 동안 느려져요'),
    icon: '⏳',
    col: 0xd9b0ff,
    build: g => {
      part(g, GEO.cone, 0xd9b0ff, [0, 0.45, 0], [0.8, 0.7, 0.8], 0x5a2a8a);
      const t = part(g, GEO.cone, 0xd9b0ff, [0, 1.1, 0], [0.8, 0.7, 0.8], 0x5a2a8a);
      t.rotation.x = Math.PI;
      part(g, GEO.cyl, 0xffe9a8, [0, 0.08, 0], [1, 0.12, 1]);
    },
    use(o) {
      const s = 6 * lootMul();
      for (const e of G.enemies)
        if (!e.dead) {
          e.slowT = Math.max(e.slowT || 0, s);
          e.slowAmt = Math.max(e.slowAmt || 0, 0.5);
        }
      banner('⏳ 적들이 느려졌다!', '#e2c8ff', 1400);
      ringFx(o.pos(), 9, 0xd9b0ff, 0.8);
      Snd.play('magic');
    },
  },
  heart: {
    id: entry('o_heart', 'object', '💎', '수호석', '밟으면 코어 체력을 회복해요'),
    icon: '💎',
    col: 0x7affc8,
    build: g => {
      part(g, GEO.oct, 0x7affc8, [0, 0.8, 0], [0.7, 1.1, 0.7], 0x1a7a5a);
      part(g, GEO.cyl, 0x8a93a8, [0, 0.12, 0], [1.1, 0.24, 1.1]);
    },
    use(o) {
      const v = Math.round(3 * lootMul());
      G.coreHp = Math.min(G.coreMax, G.coreHp + v);
      hero.hp = hero.max;
      dmgText(o.pos(), '코어 +' + v, '#7affc8', true);
      ringFx(o.pos(), 3, 0x7affc8, 0.6);
      Snd.play('repair');
    },
  },
  crate: {
    id: entry('o_crate', 'object', '🎁', '보급 상자', '열면 영웅 공격력·공격 속도·사거리 중 하나가 올라요'),
    icon: '🎁',
    col: 0xffb36a,
    build: g => {
      part(g, GEO.box, 0xc98a4a, [0, 0.45, 0], [1, 0.9, 1]);
      part(g, GEO.box, 0xff5a7a, [0, 0.45, 0], [1.05, 0.2, 0.25]);
      part(g, GEO.box, 0xff5a7a, [0, 0.45, 0], [0.25, 0.2, 1.05]);
    },
    use(o) {
      const [key, pct] = pick([
        ['hDmg', 5],
        ['hRate', 5],
        ['hRange', 6],
      ]);
      buff(key, pct * lootMul(), o.pos());
      emit(P, o.x, 1, o.z, 14, 0xffb36a, 5, 0.6);
    },
  },
  // 사건 전용
  star: {
    id: entry('e_meteor', 'event', '⭐', '유성 낙하', '별조각이 떨어져요. 주우면 영웅 사거리 +3%'),
    icon: '⭐',
    col: 0xfff08a,
    build: g => {
      part(g, GEO.oct, 0xfff08a, [0, 0.6, 0], [0.6, 0.6, 0.6], 0x8a6a00);
    },
    use(o) {
      buff('hRange', 3 * lootMul(), o.pos());
      emit(P, o.x, 1, o.z, 12, 0xfff08a, 5, 0.6);
    },
  },
  altar: {
    id: entry(
      'e_altar',
      'event',
      '☠',
      '저주받은 제단',
      '건드리면 다음 웨이브 적 체력 +35%, 이겨 내면 영웅 공격력 +10%',
    ),
    icon: '☠',
    col: 0xc04aff,
    build: g => {
      part(g, GEO.box, 0x3a2a4a, [0, 0.35, 0], [1.4, 0.7, 1]);
      part(g, GEO.oct, 0xc04aff, [0, 1.1, 0], [0.45, 0.6, 0.45], 0x5a1a8a);
    },
    use(o) {
      A.curse = 1;
      banner('☠ 저주를 받았다: 다음 웨이브 적 강화 · 이기면 공격력 +10%', '#d38cff', 2200);
      ringFx(o.pos(), 4, 0xc04aff, 0.8);
      Snd.play('meteorCast');
    },
  },
  merchant: {
    id: entry('e_merchant', 'event', '💰', '떠돌이 상인', '다가가면 골드로 강화를 팔아요'),
    icon: '💰',
    col: 0xffe066,
    keep: true,
    build: g => {
      part(g, GEO.box, 0x8a5a3a, [0, 0.4, 0], [1.6, 0.8, 1]);
      part(g, GEO.cone, 0xff5a7a, [0, 1.5, 0], [2.2, 0.9, 1.6]);
      part(g, GEO.cyl, 0x6a4a2a, [-0.7, 0.9, 0], [0.1, 1, 0.1]);
      part(g, GEO.cyl, 0x6a4a2a, [0.7, 0.9, 0], [0.1, 1, 0.1]);
    },
    use(o) {
      if (A.pending) return false;
      openCards(shopOffers(), '💰 떠돌이 상인', true);
    },
  },
  valve: {
    id: entry('g_8', 'gimmick', '⚙', '증기 밸브 (8장)', '돌리면 주변 적이 2초 동안 멈춰요'),
    icon: '⚙',
    col: 0xffa24a,
    onRoute: true,
    build: g => {
      part(g, GEO.cyl, 0x6a7080, [0, 0.5, 0], [0.5, 1, 0.5]);
      const w = part(g, GEO.cyl, 0xffa24a, [0, 1.1, 0], [1, 0.12, 1], 0x6a3a00);
      w.rotation.x = 0.3;
    },
    use(o) {
      for (const e of near(o.x, o.z, 5.5)) {
        e.stunT = Math.max(e.stunT || 0, 2);
      }
      emit(P, o.x, 1.2, o.z, 30, 0xffffff, 6, 0.9, 2, 2);
      ringFx(o.pos(), 5.5, 0xffffff, 0.5);
      Snd.whoosh?.(o.pos(), 0.6, 900, 3000, 0.5);
      seen('g_8');
    },
  },
  rune: {
    id: entry('g_4', 'gimmick', '🔮', '고대 룬 (4장)', '밟으면 스킬 쿨타임이 바로 돌아와요'),
    icon: '🔮',
    col: 0xb08aff,
    build: g => {
      part(g, GEO.cyl, 0x4a3a6a, [0, 0.08, 0], [1.6, 0.16, 1.6]);
      part(g, GEO.oct, 0xb08aff, [0, 0.8, 0], [0.4, 0.6, 0.4], 0x4a2a9a);
    },
    use(o) {
      hero.skillCd = 0;
      hero.lcd = Math.max(0, (hero.lcd || 0) - 8);
      banner('🔮 스킬 준비 완료!', '#c8b0ff', 1200);
      ringFx(o.pos(), 3, 0xb08aff, 0.6);
      Snd.play('upgrade');
      seen('g_4');
    },
  },
  oasis: {
    id: entry('g_6', 'gimmick', '🌴', '신기루 오아시스 (6장)', '밟으면 영웅 체력 전부 + 코어 +1'),
    icon: '🌴',
    col: 0x5ad8c8,
    build: g => {
      part(g, GEO.cyl, 0x5ad8c8, [0, 0.06, 0], [1.8, 0.12, 1.8], 0x1a6a6a);
      part(g, GEO.cyl, 0x8a6a3a, [0.3, 0.7, 0], [0.14, 1.4, 0.14]);
      part(g, GEO.cone, 0x4ac06a, [0.3, 1.6, 0], [1.2, 0.5, 1.2]);
    },
    use(o) {
      hero.hp = hero.max;
      G.coreHp = Math.min(G.coreMax, G.coreHp + 1);
      dmgText(o.pos(), '회복!', '#7affc8', true);
      ringFx(o.pos(), 3, 0x5ad8c8, 0.6);
      Snd.play('repair');
      seen('g_6');
    },
  },
};
function addObj(type, tile, life = 2) {
  const D = OBJ[type];
  tile ||= D.onRoute ? routeTile(0.3, 0.75, true) : freeTile(hp());
  if (!tile || !D) return null;
  const [c, r] = tile,
    x = tileX(c),
    z = tileZ(r);
  const g = new THREE.Group();
  g.position.set(x, groundY(x, z), z);
  D.build(g);
  const ring = new THREE.Mesh(
    GEO.ring,
    new THREE.MeshBasicMaterial({
      color: D.col,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  ring.scale.setScalar(1.25);
  g.add(ring);
  const ic = iconSprite(D.icon);
  ic.position.y = 2.6;
  g.add(ic);
  g.scale.setScalar(0.01);
  scene.add(g);
  const o = {
    type,
    D,
    g,
    ring,
    ic,
    c,
    r,
    x,
    z,
    charges: D.charges || 1,
    prog: 0,
    born: G.t,
    left: life,
    pos: () => new THREE.Vector3(x, 1, z),
  };
  A.objs.push(o);
  ringFx(o.pos(), 2, D.col, 0.5);
  return o;
}
function dropObj(o) {
  scene.remove(o.g);
  o.g.traverse(m => {
    if (m.isSprite) m.material.dispose();
  });
  o.ring.material.dispose();
  disposeObj(o.g);
}
function updObjs(dt) {
  const p = hp(),
    alive = !(hero.dead > 0);
  for (let i = A.objs.length - 1; i >= 0; i--) {
    const o = A.objs[i],
      age = G.t - o.born;
    o.g.scale.setScalar(Math.min(1, age * 3) * (o.gone ? Math.max(0.01, 1 - (G.t - o.gone) * 4) : 1));
    o.ic.position.y = 2.6 + Math.sin(G.t * 3 + o.x) * 0.15;
    o.ring.rotation.z = G.t * 1.2;
    if (o.gone) {
      if (G.t - o.gone > 0.25) {
        dropObj(o);
        A.objs.splice(i, 1);
      }
      continue;
    }
    if (o.left <= 0 || tileAt(o.c, o.r)?.tower || tileAt(o.c, o.r)?.bar) {
      o.gone = G.t;
      continue;
    }
    const d = Math.hypot(p.x - o.x, p.z - o.z);
    if (!alive || d > 1.9 || age < 0.15 || o.cool > G.t) {
      o.prog = 0;
      o.ring.material.opacity = 0.7;
      continue;
    }
    o.prog += dt;
    o.ring.material.opacity = 0.4 + 0.6 * Math.abs(Math.sin(G.t * 10));
    if (o.prog < (o.D.hold || 0)) continue;
    o.prog = 0;
    if (o.D.use(o) === false) continue;
    seen(o.D.id);
    if (--o.charges <= 0 && !o.D.keep) o.gone = G.t;
    else if (o.D.keep) o.cool = G.t + 4; // 상인: 창을 닫고 4초 뒤 다시 열 수 있음
  }
}

// ---------- 예고 원 → 효과 ----------
function zone(x, z, r, col, delay, fire, hold = 0, tick = null) {
  const m = new THREE.Mesh(
    GEO.disc,
    new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.18, depthWrite: false }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, groundY(x, z) + 0.12, z);
  m.scale.setScalar(r);
  scene.add(m);
  const zn = { m, x, z, r, t0: G.t, delay, fire, hold, tick, fired: false };
  A.zones.push(zn);
  return zn;
}
function dropZone(z) {
  scene.remove(z.m);
  z.m.material.dispose();
}
function updZones(dt) {
  for (let i = A.zones.length - 1; i >= 0; i--) {
    const z = A.zones[i],
      t = G.t - z.t0;
    if (!z.fired) {
      z.m.material.opacity = 0.14 + 0.3 * (t / z.delay) + 0.08 * Math.sin(G.t * 14);
      if (t >= z.delay) {
        z.fired = true;
        z.fire?.(z);
        z.m.material.opacity = 0.3;
      }
    } else if (t < z.delay + z.hold) z.tick?.(z, dt);
    else {
      dropZone(z);
      A.zones.splice(i, 1);
    }
  }
}
const heroIn = z => !(hero.dead > 0) && Math.hypot(hp().x - z.x, hp().z - z.z) < z.r;

// ---------- 장별 고유 장치 (웨이브 중 주기적으로) ----------
const GIM = {
  1: {
    id: entry('g_1', 'gimmick', '🌿', '덩굴 올가미 (1장)', '길 위에 덩굴이 돋아 적을 5초 동안 느리게'),
    every: 14,
    go() {
      const t = routeTile(0.2, 0.8);
      if (!t) return;
      const x = tileX(t[0]),
        z = tileZ(t[1]);
      zone(x, z, 3.2, 0x5ad06a, 0.8, null, 5, zn => {
        for (const e of near(zn.x, zn.z, zn.r)) {
          e.slowT = Math.max(e.slowT || 0, 0.4);
          e.slowAmt = Math.max(e.slowAmt || 0, 0.6);
        }
      });
      return true;
    },
  },
  2: {
    id: entry('g_2', 'gimmick', '❄', '고드름 낙하 (2장)', '예고된 원에 고드름이 떨어져 적을 얼려요'),
    every: 13,
    go() {
      const t = routeTile(0.25, 0.8);
      if (!t) return;
      const x = tileX(t[0]),
        z = tileZ(t[1]);
      zone(x, z, 3, 0x9fe6ff, 1.5, zn => {
        for (const e of near(zn.x, zn.z, zn.r)) {
          hit(e, 0.18, '#bff0ff');
          e.stunT = Math.max(e.stunT || 0, 1.5);
        }
        emit(PB, x, 1.5, z, 30, 0xdff6ff, 7, 0.7, -8, 2);
        Snd.play('glass', { pos: zn.m.position });
      });
      return true;
    },
  },
  3: {
    id: entry('g_3', 'gimmick', '🌋', '용암 분출 (3장)', '영웅 발밑이 끓어올라요. 피하면 적만 맞아요'),
    every: 15,
    go() {
      const p = hp();
      zone(p.x, p.z, 3.4, 0xff5a2a, 1.8, zn => {
        for (const e of near(zn.x, zn.z, zn.r)) hit(e, 0.25, '#ffb36a');
        if (heroIn(zn)) heroDamage(hero.max * 0.18);
        emit(PB, zn.x, 1, zn.z, 40, 0xff7a2a, 9, 0.8, -3, 2);
        G.shake = Math.max(G.shake || 0, 0.4);
        Snd.play('boom', { pos: zn.m.position });
      });
      return true;
    },
  },
  4: {
    every: 22,
    go() {
      return !!(A.objs.some(o => o.type === 'rune') || addObj('rune', null, 1));
    },
  },
  5: {
    id: entry('g_5', 'gimmick', '🍄', '독 포자 구름 (5장)', '길 위 포자 구름이 적을 서서히 녹여요'),
    every: 16,
    go() {
      const t = routeTile(0.2, 0.7);
      if (!t) return;
      zone(tileX(t[0]), tileZ(t[1]), 3.6, 0x9ad04a, 1, null, 6, (zn, dt) => {
        for (const e of near(zn.x, zn.z, zn.r)) hurt(e, e.max * (e.E.boss ? 0.004 : 0.04) * dt, '#b8e06a');
      });
      return true;
    },
  },
  6: {
    every: 24,
    go() {
      return !!(A.objs.some(o => o.type === 'oasis') || addObj('oasis', null, 1));
    },
  },
  7: {
    id: entry('g_7', 'gimmick', '⚡', '낙뢰 (7장)', '번개가 무작위 적 셋을 내리쳐요'),
    every: 11,
    go() {
      const es = G.enemies.filter(e => !e.dead && e.state !== 'spawn');
      if (!es.length) return;
      for (let i = 0; i < 3 && es.length; i++) {
        const e = es.splice(Math.floor(R() * es.length), 1)[0],
          p = e.g.position;
        zone(p.x, p.z, 1.8, 0x8ad0ff, 0.7, zn => {
          for (const x of near(zn.x, zn.z, zn.r)) hit(x, 0.22, '#cfe8ff');
          emit(PB, zn.x, 2, zn.z, 16, 0xcfe8ff, 8, 0.4);
          Snd.crackle?.(zn.m.position);
        });
      }
      return true;
    },
  },
  8: {
    every: 18,
    go() {
      return !!(A.objs.some(o => o.type === 'valve') || addObj('valve', null, 1));
    },
  },
  9: {
    id: entry('g_9', 'gimmick', '👁', '심연의 균열 (9장)', '길 위에 균열이 열려 주변 적을 붙잡고 피해를 줘요'),
    every: 20,
    go() {
      const t = routeTile(0.3, 0.6);
      if (!t) return;
      const x = tileX(t[0]),
        z = tileZ(t[1]);
      zone(x, z, 3, 0x9a4aff, 1.2, zn => {
        for (const e of near(zn.x, zn.z, zn.r)) {
          hit(e, 0.15, '#c8a0ff');
          e.stunT = Math.max(e.stunT || 0, 1.5);
        }
        emit(PB, x, 1, z, 24, 0x9a4aff, 6, 0.7);
      });
      return true;
    },
  },
  10: {
    id: entry('g_10', 'gimmick', '🔥', '용의 숨결 (10장)', '불길이 길을 따라 번져요. 영웅도 피해야 해요'),
    every: 16,
    go() {
      const rt = pick((G.routes || []).filter(r => r.length > 8));
      if (!rt) return;
      const i0 = Math.floor(rt.length * (0.2 + R() * 0.4));
      for (let k = 0; k < 4; k++) {
        const t = rt[Math.min(rt.length - 1, i0 + k * 2)];
        zone(tileX(t[0]), tileZ(t[1]), 2.4, 0xff4a2a, 1.4 + k * 0.25, zn => {
          for (const e of near(zn.x, zn.z, zn.r)) hit(e, 0.2, '#ff9a6a');
          if (heroIn(zn)) heroDamage(hero.max * 0.15);
          emit(PB, zn.x, 1, zn.z, 22, 0xff6a2a, 8, 0.7, -3, 2);
          Snd.play('boom', { pos: zn.m.position, vol: 0.6 });
        });
      }
      return true;
    },
  },
};
function updGimmick(dt) {
  if (G.phase !== 'wave') return;
  const ch = STAGE ? STAGE.ch : 1 + (Math.floor((G.wave - 1) / 4) % 10),
    g = GIM[ch];
  if (!g) return;
  A.gimT -= dt;
  if (A.gimT > 0) return;
  A.gimT = g.every * (0.8 + R() * 0.4);
  if (g.go() && g.id) seen(g.id);
}

// ---------- 3택 카드 ----------
const pct = v => Math.round(v * 100);
const CARDS = [
  ['c_hdmg', '🗡', '날카로운 칼날', '영웅 공격력 +12%', () => (A.k.hDmg *= 1.12)],
  ['c_hrate', '💨', '신속', '영웅 공격 속도 +10%', () => (A.k.hRate *= 1.1)],
  ['c_hcd', '📘', '재사용', '스킬 쿨타임 -10%', () => (A.k.hCd *= 0.9)],
  ['c_tdmg', '🔨', '장인의 손길', '모든 타워 공격력 +10%', () => (A.k.tDmg *= 1.1)],
  ['c_trate', '⚙', '속사 장치', '모든 타워 공격 속도 +8%', () => (A.k.tRate *= 1.08)],
  ['c_gold', '🦅', '매의 눈', '영웅 사거리 +10%', () => buff('hRange', 10)],
  ['c_interest', '📈', '집중 훈련', '영웅 공격력 +6% · 공격 속도 +6%', () => (buff('hDmg', 6), buff('hRate', 6))],
  [
    'c_core',
    '🛡',
    '수호',
    '코어 최대 체력 +4 · 즉시 회복',
    () => {
      G.coreMax += 4;
      G.coreHp = Math.min(G.coreMax, G.coreHp + 4);
    },
  ],
  ['c_loot', '🍀', '행운', '맵 물체 보상·효과 +50%', () => (A.k.loot += 0.5)],
  [
    'c_risk',
    '🎲',
    '위험한 거래',
    '적 체력 +15% · 영웅 공격력 +25%',
    () => {
      A.k.enemyHp *= 1.15;
      buff('hDmg', 25);
    },
  ],
].map(([id, icon, name, desc, apply]) => ({
  id: entry(id, 'card', icon, name, desc),
  icon,
  name,
  desc,
  apply,
}));
// 특수 카드: 하는 일이 바뀌는 카드 (adventure-powers.js). 선택지 셋 중 하나는 늘 이것 · 한 판에 한 번씩
const POWERS = POWER_CARDS.map(([id, icon, name, desc]) => ({
  id: entry(id, 'card', icon, name, desc),
  icon,
  name,
  desc,
  power: true,
  apply: () => A.pw.add(id),
}));
function shopOffers() {
  const w = G.wave,
    list = [
      { icon: '🗡', name: '숫돌', desc: '영웅 공격력 +10%', price: 90 + w * 12, apply: () => (A.k.hDmg *= 1.1) },
      {
        icon: '🔨',
        name: '강화 부품',
        desc: '모든 타워 공격력 +8%',
        price: 110 + w * 14,
        apply: () => (A.k.tDmg *= 1.08),
      },
      {
        icon: '🛡',
        name: '수리 도구',
        desc: '코어 체력 +5',
        price: 70 + w * 8,
        apply: () => {
          G.coreHp = Math.min(G.coreMax, G.coreHp + 5);
        },
      },
      { icon: '📘', name: '비전서', desc: '스킬 쿨타임 -8%', price: 100 + w * 12, apply: () => (A.k.hCd *= 0.92) },
    ];
  return list.sort(() => R() - 0.5).slice(0, 3);
}
function openCards(list, title, shop = false) {
  closeCards();
  A.pending = { list, shop, t: G.t };
  G.advChoosing = !shop;
  const el = document.createElement('div');
  el.id = 'advCards';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', title);
  el.innerHTML = `<div class="advTitle">${esc(title)}${shop ? '' : ' <small>하나를 고르세요</small>'}</div><div class="advRow">${list.map((c, i) => `<button type="button" class="advPick${c.power ? ' pw' : ''}" data-i="${i}">${c.power ? '<u>특수</u>' : ''}<i>${c.icon}</i><b>${esc(c.name)}</b><span>${esc(typeof c.desc === 'function' ? c.desc() : c.desc)}</span>${shop ? `<em>${c.price}G</em>` : ''}</button>`).join('')}</div>${shop ? '<button type="button" class="gbtn sm advClose">닫기</button>' : ''}`;
  el.onpointerdown = e => e.stopPropagation();
  el.onclick = e => {
    e.stopPropagation();
    const b = e.target.closest('.advPick');
    if (e.target.closest('.advClose')) return closeCards();
    if (b) choose(+b.dataset.i);
  };
  ($('hud') || document.body).appendChild(el);
  Snd.play('confirm');
}
function closeCards() {
  document.getElementById('advCards')?.remove();
  if (A) A.pending = null;
  G.advChoosing = false;
}
function choose(i) {
  const pd = A?.pending,
    c = pd?.list[i];
  if (!c) return;
  if (pd.shop) {
    if (G.gold < c.price) {
      Snd.play('error');
      banner('골드가 부족해요', '#ff8a8a', 900);
      return;
    }
    G.gold -= c.price;
    seen('e_merchant');
    for (const o of A.objs) if (o.type === 'merchant') o.left = 0;
  } else {
    A.cards.push(c);
    seen(c.id);
  }
  c.apply();
  banner(`${c.icon} ${c.name}`, '#ffe9a8', 1300);
  Snd.play('upgrade');
  closeCards();
  syncMods();
  chip();
}
function offerCards() {
  const draw = (list, n) =>
      list
        .map(c => [R(), c])
        .sort((a, b) => a[0] - b[0])
        .slice(0, n)
        .map(x => x[1]),
    power = draw(
      POWERS.filter(c => !A.pw.on.has(c.id)),
      1,
    ),
    pool = draw([...power, ...draw(CARDS, 3 - power.length)], 3);
  openCards(pool, `🃏 웨이브 ${G.completedWaves} 돌파 보상`);
  if (G.repeatAuto) choose(Math.floor(R() * 3));
}
function chip() {
  let el = document.getElementById('advChip');
  const hud = $('hud');
  if (!A || !hud) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement('button');
    el.id = 'advChip';
    el.type = 'button';
    el.className = 'gbtn sm';
    el.title = '모험 도감 · 고른 카드 (K)';
    el.onpointerdown = e => e.stopPropagation();
    el.onclick = e => {
      e.stopPropagation();
      openAdventureBook();
    };
    hud.appendChild(el);
  }
  el.textContent = `📖 ${adventureFound()}/${ENTRIES.length}` + (A.cards.length ? ` · 🃏${A.cards.length}` : '');
}

// ---------- 돌발 사건 (웨이브 사이) ----------
const E_GOBLIN = entry(
  'e_goblin',
  'event',
  '👺',
  '보물 고블린',
  '다음 웨이브에 금 자루를 멘 고블린이 달려요. 잡으면 큰 골드, 놓치면 도망',
);
const EVENTS = [
  () => {
    addObj('merchant', null, 1);
    banner('💰 떠돌이 상인이 찾아왔다!', '#ffe066', 2000);
  },
  () => {
    A.goblin = 'due';
    banner('👺 보물 고블린의 발소리가 들린다…', '#ffd24a', 2000);
  },
  () => {
    let n = 0;
    for (let i = 0; i < 2; i++) {
      const t = freeTile(hp(), 10, 2);
      if (!t) continue;
      n++;
      const x = tileX(t[0]),
        z = tileZ(t[1]);
      zone(x, z, 1.6, 0xfff08a, 0.9 + i * 0.35, () => {
        addObj('star', t, 2);
        emit(PB, x, 1, z, 20, 0xfff08a, 7, 0.6);
        Snd.play('meteor', { pos: new THREE.Vector3(x, 0, z), vol: 0.5 });
      });
    }
    if (n) banner('⭐ 유성이 떨어진다!', '#fff08a', 1800);
  },
  () => {
    if (addObj('altar', null, 1)) banner('☠ 저주받은 제단이 솟아올랐다', '#d38cff', 2000);
  },
  () => {
    if (addObj('crate', null, 2)) banner('🎁 보급 상자가 도착했다!', '#ffb36a', 1800);
  },
];
// ---------- 특별한 손님 (전용 몹 6종: data/visitors.js · monsters/visitors.js · render/visitors3d.js) ----------
for (const [t, V] of [...Object.entries(VISITOR_TYPES), [SILVIA_KEY, SILVIA]])
  entry('v_' + t, 'visitor', V.icon, V.n, V.desc + ' 잡으면 장비 상자를 하나 더 받아요.');
function special(type, hpMul, goldV, scale, tag) {
  const e = spawnEnemy(type, G.hpMul * hpMul);
  if (!e) return null;
  e.E = { ...e.E, hardSummoned: true, gold: Math.round(goldV) };
  e.g.scale.multiplyScalar(scale);
  e.advTag = tag;
  A.track.push(e);
  return e;
}
// 특별한 손님 보상 = 장비 상자 1개 (골드 대신). 로그인: 처치 수를 정산 때 서버에 알리고 서버가 뽑는다 · 게스트: 바로 뽑아 판 보상에 넣는다
function visitorLoot(silvia = false) {
  if (!G.perm || !G.hero) return;
  const hard = !!G.stage?.hard;
  if (hard && !silvia) return;
  let shards = 0;
  if (Acc.A.user) {
    if (!Acc.A.sb?.serverEconomy) return;
    // 서버 정산: 손님은 판마다 정해진 수까지, 실비아는 손님과 따로 한 번 (하드는 완료 기록에 실어 보낸다)
    if (silvia) {
      G.runSilvia = 1;
      if (G.xpRun) G.xpRun.silvia = 1;
    } else A.visN++;
    G.runVisitors = A.visN;
  } else {
    if (silvia)
      Acc.update(d => {
        shards = silviaLoot(d, hard).shards;
        return d;
      });
    if (!hard)
      (G.runDrops ||= []).push(
        randomItem(G.hero.cls, chestOdds(Math.floor(G.wave / 5) + 1), Math.random, undefined, G.dropCh),
      );
  }
  banner(
    !silvia
      ? '🎁 장비 상자 획득! 마을에서 열어 보세요'
      : !Acc.A.user
        ? `🎁 실비아 처치! 실비아의 조각 +${shards}`
        : hard
          ? '🎁 실비아 처치! 실비아의 조각 (결과 화면에서 받아요)'
          : '🎁 실비아 처치! 실비아의 조각 + 장비 상자 + 영혼석 300 (결과 화면에서 받아요)',
    '#ffe9a8',
    2400,
  );
}
function callVisitor(type) {
  const boss = type === SILVIA_KEY,
    V = boss ? SILVIA : VISITOR_TYPES[type],
    e = special(type, 1, (boss ? 60 + G.wave * 8 : 20 + G.wave * 3) * lootMul(), 1, 'v_' + type);
  if (!e) return null;
  initVisitor(e);
  if (boss) seen('v_' + type); // 실비아는 만나기만 해도 도감에 등록. 처치 보상은 그대로 잡아야 받는다
  banner(boss ? `🔮 실비아 강림! ${V.tip}` : `✨ 특별한 손님: ${V.n}! ${V.tip}`, boss ? '#9af0b8' : '#ffd98a', 3000);
  Snd.roar?.(e.g.position);
  ringFx(e.g.position, 5, boss ? 0x4ae08a : 0xffe08a, 0.8);
  return e;
}
// 실비아는 손님과 따로 온다. 스테이지: 3장부터 한 판에 한 번, odds 확률 · 손님과 다른 웨이브, 마지막 웨이브는 피한다
// 도전 모드: 8~10웨이브에 처음 오고, 쓰러뜨리면 gap 웨이브쯤 뒤에 다시 온다
function silviaWave(total, visitWave) {
  if (!STAGE) return 8 + Math.floor(R() * 3);
  if (STAGE.ch < SILVIA.from || R() >= (STAGE.hard ? SILVIA.odds.hard : SILVIA.odds.normal)) return 0;
  let w = Math.max(2, Math.ceil(total * (0.25 + R() * 0.35)));
  if (w === visitWave) w += w + 1 < total ? 1 : -1;
  return Math.max(1, Math.min(total - 1, w));
}
const visitCtx = { zone };
function updSpecials(dt) {
  if (A.goblin === 'due' && G.phase === 'wave' && G.t - A.waveT > 5 && ETYPES.goblin) {
    A.goblin = special('goblin', 3.5, (160 + G.wave * 22) * lootMul(), 1.35, 'goblin');
    if (A.goblin) {
      banner('👺 보물 고블린 등장! 잡아라!', '#ffd24a', 1800);
      A.goblin.slowT = 0;
    } else A.goblin = null;
  }
  if (A.visitWave === G.wave && !A.visitor && G.phase === 'wave' && G.t - A.waveT > 8) {
    const melee = (G.heroes?.length ? G.heroes : [hero]).every(h => h.cls === 'warrior');
    A.visitor = callVisitor(pick(visitorPool(STAGE?.ch, melee))) || 'none';
  }
  if (A.silWave === G.wave && !A.silvia && G.phase === 'wave' && G.t - A.waveT > 6)
    A.silvia = callVisitor(SILVIA_KEY) || 'none';
  for (let i = A.track.length - 1; i >= 0; i--) {
    const e = A.track[i],
      p = e.g.position;
    if (e.vis) visitorTick(e, dt, visitCtx);
    if (e.advTag === 'goblin' && !e.dead && e.hp > 0) {
      if (G.t % 0.5 < 0.05) emit(P, p.x, 1.4, p.z, 2, 0xffd24a, 2, 0.5);
      const [c, r] = toTile(p.x, p.z);
      if (dAt(c, r) <= 2.5) {
        banner('👺 보물 고블린이 도망쳤다…', '#c8c8c8', 1600);
        ringFx(p, 2, 0xffd24a, 0.4);
        removeEnemy(e);
        const k = G.enemies.indexOf(e);
        if (k >= 0) G.enemies.splice(k, 1);
        A.track.splice(i, 1);
        continue;
      }
    }
    if (e.dead || e.hp <= 0 || !G.enemies.includes(e)) {
      if (e.hp <= 0) {
        seen(e.advTag === 'goblin' ? E_GOBLIN : e.advTag);
        if (e.advTag !== 'goblin') visitorLoot(e.advTag === 'v_' + SILVIA_KEY);
      }
      if (e.advTag === 'v_' + SILVIA_KEY) {
        silviaClear();
        if (e.hp > 0 && !e.silGone) banner('🔮 실비아가 성을 지나 사라졌다…', '#c8c8c8', 1800);
        if (!STAGE) ((A.silWave = G.wave + SILVIA.gap + Math.floor(R() * 3)), (A.silvia = null));
      }
      A.track.splice(i, 1);
    }
  }
}

// 웨이브 종료 판정(main.js): 살아 있는 적이 실비아뿐이면 웨이브를 넘긴다. 실비아는 그 자리에 남아 다음 웨이브에도 주문을 건다.
// 판의 마지막 웨이브라면 실비아가 물러난다(쓰러뜨린 게 아니라 조각은 없다).
G.silviaHold = () => {
  if (!G.enemies.length || G.enemies.some(e => e.E.kind !== 'silvia' || e.dead || e.dying !== undefined)) return false;
  if (!(STAGE && G.wave >= STAGE.waves)) return true;
  for (const e of G.enemies.slice()) {
    e.silGone = 1;
    banner('🔮 실비아가 물러났다…', '#c8c8c8', 1800);
    ringFx(e.g.position, 3, 0x4ae08a, 0.6);
    emit(P, e.g.position.x, 2.5, e.g.position.z, 24, 0x4ae08a, 5, 0.7, -4, 1);
    removeEnemy(e);
    G.enemies.splice(G.enemies.indexOf(e), 1);
  }
  return true;
};

// ---------- 웨이브 전환 ----------
function onWaveStart() {
  A.waveT = G.t;
  A.gimT = 6 + R() * 4;
  let k = A.k.enemyHp;
  if (A.curse === 1) {
    A.curse = 2;
    k *= 1.35;
  }
  if (k !== 1) G.hpMul *= k;
}
function onWaveClear() {
  if (A.curse === 2) {
    A.curse = 0;
    buff('hDmg', 10, hp().clone().setY(2));
    banner('☠ 저주를 이겨냈다: 공격력 +10%!', '#d38cff', 1600);
  }
  for (const o of A.objs) o.left--;
  if (lastWave() || G.phase !== 'build') return;
  if (G.completedWaves % 3 === 0) offerCards();
  // 맵 물체는 한 번에 하나만, 웨이브 절반쯤에만 새로 놓인다 (전에는 늘 둘 + 사건 50%)
  if (!A.objs.some(o => !o.D.keep && o.left > 0) && R() < 0.5)
    addObj(pick(['ore', 'shrine', 'barrel', 'hourglass', 'heart', 'crate']));
  if (R() < 0.3) pick(EVENTS)();
}

// ---------- 매 프레임 (main.js step) ----------
export function updAdventure(dt) {
  if (!eligible()) {
    if (A) end();
    return;
  }
  // 새 판 = 처음 영웅이 파티에 없을 때. 하드에서 조종 영웅만 바꾼 것은 같은 판 (카드·강화·물체 유지)
  if (!A || !G.heroes.includes(A.heroRef) || G.wave < A.wave) {
    end();
    R = mulberry32((Math.random() * 2 ** 32) >>> 0);
    A = fresh();
    G.advMods = A.mods;
    if (!STAGE || STAGE.ch >= SILVIA.from) preloadSilvia();
    const total = STAGE ? STAGE.waves : 0;
    A.visitWave = STAGE ? Math.max(2, Math.ceil(total * (0.4 + R() * 0.3))) : 4 + Math.floor(R() * 3);
    A.silWave = silviaWave(total, A.visitWave);
    if (G.wave === 0) {
      const b = startBonus();
      if (b) {
        G.gold += b;
        banner(`📖 도감 보너스: 시작 골드 +${b}`, '#ffe9a8', 1800);
      }
      // 시작 물체는 하나, 강화가 붙지 않는 것만
      addObj(pick(['shrine', 'barrel', 'hourglass']));
    }
    chip();
  }
  if (G.phase !== A.phase) {
    if (G.phase === 'wave') onWaveStart();
    A.phase = G.phase;
  }
  if ((G.completedWaves || 0) !== A.done) {
    A.done = G.completedWaves || 0;
    if (A.done > 0) onWaveClear();
    if (!STAGE && A.done % 6 === 0) ((A.visitWave = G.wave + 2 + Math.floor(R() * 3)), (A.visitor = null));
    chip();
  }
  A.wave = G.wave;
  syncMods();
  A.pw.tick(dt);
  updObjs(dt);
  updZones(dt);
  updGimmick(dt);
  updSpecials(dt);
  if (A.pending && !A.pending.shop && G.t - A.pending.t > 25) choose(Math.floor(R() * A.pending.list.length)); // 오래 안 고르면 무작위로
}
G.advState = () => A;
G.advTest = { addObj, EVENTS, GIM, OBJ, offerCards, choose, special, callVisitor, ENTRIES, CARDS, POWERS, openCards }; // 점검용
if (typeof document !== 'undefined') {
  document.addEventListener('click', e => {
    if (e.target.closest?.('#twAdvBook')) {
      // 마을: 가방 패널의 통합 도감(장비 / 모험 탭)을 연다
      if (G.gear?.openInv) G.gear.openInv('codex');
      else openAdventureBook();
    } else document.getElementById('advBook')?.remove();
  }); // 도감 밖을 누르면 닫힘 (다른 화면 위에 남지 않게)
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') document.getElementById('advBook')?.remove();
    // K = 도감 열기/닫기. 마을은 가방 패널의 통합 도감, 전투는 모험 도감
    const tag = document.activeElement?.tagName;
    if (e.key.toLowerCase() !== 'k' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const open = document.getElementById('advBook');
    if (open) open.remove();
    else if (G.screen === 'town') document.getElementById('twAdvBook')?.click();
    else if (A && document.getElementById('advChip')) openAdventureBook();
  });
}

// ---------- 도감 창 ----------
// 도감 본문 (머리줄 제외) — 전투 중 창과 마을의 통합 도감이 같이 쓴다
function adventureBookBody() {
  const cards = A?.cards || [];
  return (
    (cards.length
      ? `<div class="advBookRun">고른 카드: ${cards.map(c => `${c.icon} ${esc(c.name)}`).join(' · ')}</div>`
      : '') +
    Object.entries(CAT)
      .map(
        ([k, n]) =>
          `<h4>${n}</h4><div class="advBookGrid">${ENTRIES.filter(e => e.cat === k)
            .map(e =>
              book[e.id]
                ? `<div class="advEnt on"><i>${e.icon}</i><b>${esc(e.name)}</b><span>${esc(e.desc)}</span><small>${book[e.id]}회</small></div>`
                : `<div class="advEnt"><i>❔</i><b>???</b><span>아직 만나지 못했어요</span></div>`,
            )
            .join('')}</div>`,
      )
      .join('')
  );
}
const foundText = () => `${adventureFound()}/${ENTRIES.length}`;
codexExtra.adv = {
  count: foundText,
  html: () =>
    `<div class="advBookIn"><div class="advBookNote">${foundText()} 발견 · 시작 골드 +${startBonus()}</div>${adventureBookBody()}</div>`,
};

export function openAdventureBook() {
  document.getElementById('advBook')?.remove();
  const el = document.createElement('div');
  el.id = 'advBook';
  el.className = 'gpanel';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', '모험 도감');
  const found = adventureFound();
  el.innerHTML =
    `<div class="advBookHead"><b>📖 모험 도감</b><span>${found}/${ENTRIES.length} 발견 · 시작 골드 +${startBonus()}</span><button type="button" class="gbtn sm" id="advBookX">✕</button></div>` +
    adventureBookBody();
  el.onpointerdown = e => e.stopPropagation();
  el.onclick = e => {
    e.stopPropagation();
    if (e.target.closest('#advBookX')) el.remove();
  };
  document.body.appendChild(el);
}
