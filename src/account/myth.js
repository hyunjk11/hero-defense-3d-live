// 신화 장비 · 실비아의 조각 · 조각 교환 · 초월 (순수 로직, DOM·네트워크 없음 → 서버와 같이 쓴다)
// 저장: save.myth = { sh: 조각, tk: 던전 입장권, sw: 소탕권, d: 'YYYY-MM-DD'(한국 시간), b: { ticket, sweep } 그날 산 횟수 }
// 아무것도 없으면 키 자체가 없다 (옛 세이브 모양 그대로).
import * as E from './equip.js';
import { BOSS_SETS, MYTH_T, isMyth } from '../data/boss-sets.js';
import { kstDay } from './steel.js';

export const MYTH = Object.freeze({
  set: 'gumiho',
  // 실비아 처치: 조각은 반드시, 완성품은 아주 낮은 확률 (천장 없음)
  drop: { normal: { min: 1, max: 2, gear: 0.005 }, hard: { min: 2, max: 3, gear: 0.01 } },
  shop: { gear: { price: 20 }, ticket: { price: 3, daily: 1 }, sweep: { price: 2, daily: 2 } },
  cap: 9999,
  hold: 99,
});
export const MYTH_ITEMS = Object.keys(MYTH.shop);
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const int = (v, hi) => Math.max(0, Math.min(hi, Math.floor(Number.isFinite(+v) ? +v : 0)));
const raw = save => (save && save.myth && typeof save.myth === 'object' ? save.myth : {});
// 지금 상태 (날짜가 바뀌었으면 그날 산 횟수는 0)
export function mythView(save, now = Date.now()) {
  const m = raw(save),
    today = m.d === kstDay(now),
    b = today && m.b && typeof m.b === 'object' ? m.b : {};
  return {
    sh: int(m.sh, MYTH.cap),
    tk: int(m.tk, MYTH.hold),
    sw: int(m.sw, MYTH.hold),
    bought: { ticket: int(b.ticket, MYTH.shop.ticket.daily), sweep: int(b.sweep, MYTH.shop.sweep.daily) },
  };
}
export const mythLeft = (save, item, now) =>
  MYTH.shop[item]?.daily ? MYTH.shop[item].daily - mythView(save, now).bought[item] : Infinity;
function write(save, v, day) {
  const b = {};
  if (v.bought.ticket) b.ticket = v.bought.ticket;
  if (v.bought.sweep) b.sweep = v.bought.sweep;
  const m = {};
  if (v.sh) m.sh = v.sh;
  if (v.tk) m.tk = v.tk;
  if (v.sw) m.sw = v.sw;
  if (Object.keys(b).length) {
    m.d = day;
    m.b = b;
  }
  if (Object.keys(m).length) save.myth = m;
  else delete save.myth;
  return save;
}
// 정리 / 병합 (progress.clean·merge 에서 호출)
export function cleanMyth(d, e) {
  const m = raw(d),
    day = typeof m.d === 'string' && DAY_RE.test(m.d) ? m.d : '',
    b = day && m.b && typeof m.b === 'object' ? m.b : {};
  return write(
    e,
    {
      sh: int(m.sh, MYTH.cap),
      tk: int(m.tk, MYTH.hold),
      sw: int(m.sw, MYTH.hold),
      bought: { ticket: int(b.ticket, MYTH.shop.ticket.daily), sweep: int(b.sweep, MYTH.shop.sweep.daily) },
    },
    day,
  );
}
export function mergeMyth(a, b, m) {
  const x = raw(a),
    y = raw(b),
    late = (x.d || '') >= (y.d || '') ? x : y;
  delete m.myth;
  return cleanMyth(
    {
      myth: {
        sh: Math.max(x.sh || 0, y.sh || 0),
        tk: Math.max(x.tk || 0, y.tk || 0),
        sw: Math.max(x.sw || 0, y.sw || 0),
        d: late.d,
        b: late.b,
      },
    },
    m,
  );
}
export const mythGear = (slot, r = Math.random, set = MYTH.set) =>
  E.makeItem(slot, BOSS_SETS[set].hero, BOSS_SETS[set].grade, r, set);
// 실비아 처치 보상. save 를 바꾸고 { shards, loot } 를 돌려준다 (loot = E.addChests 결과 모양)
export function silviaLoot(save, hard, r = Math.random, now = Date.now()) {
  const D = hard ? MYTH.drop.hard : MYTH.drop.normal,
    v = mythView(save, now);
  let shards = D.min + Math.min(D.max - D.min, Math.floor(r() * (D.max - D.min + 1)));
  let loot = [];
  if (r() < D.gear) {
    if ((save.chests || []).length >= E.CHEST_CAP) shards += MYTH.shop.gear.price;
    else loot = E.addChests(save, [{ it: mythGear(E.SLOT_KEYS[Math.min(2, Math.floor(r() * 3))], r), src: 'boss' }]);
  }
  shards = Math.min(shards, MYTH.cap - v.sh);
  v.sh += shards;
  write(save, v, kstDay(now));
  return { shards, loot };
}
// 조각 교환. 반환 [save, 'ok'|'none'|'poor'|'cap'|'full'|'hold', 결과]
export function mythBuy(save, item, slot, now = Date.now(), r = Math.random) {
  const S = MYTH.shop[item];
  if (!S) return [save, 'none', null];
  const v = mythView(save, now);
  if (S.daily && v.bought[item] >= S.daily) return [save, 'cap', null];
  if (v.sh < S.price) return [save, 'poor', null];
  let it = null;
  if (item === 'gear') {
    if (!E.SLOT_KEYS.includes(slot)) return [save, 'none', null];
    if (save.inv.length >= E.bagCap(save)) return [save, 'full', null];
    it = mythGear(slot, r);
    save.inv.push(it);
  } else {
    const k = item === 'ticket' ? 'tk' : 'sw';
    if (v[k] >= MYTH.hold) return [save, 'hold', null];
    v[k]++;
    v.bought[item]++;
  }
  v.sh -= S.price;
  write(save, v, kstDay(now));
  return [save, 'ok', { item, price: S.price, ...(it ? { it } : {}) }];
}
// 초월: 같은 세트·같은 부위 신화를 재료로. 단계가 오를수록 재료가 2개씩 더 든다 (1초월 2개 · 2초월 4개 · … · 5초월 10개).
// 한 번에 한 단계. 이미 초월한 장비를 재료로 넣으면 거기 들어간 개수만큼 쳐 준다 (남는 몫은 사라진다).
export const transcendNeed = t => 2 * ((t || 0) + 1); // 지금 t 단계인 장비를 한 단계 올리는 데 드는 개수
export const mythWorth = it => 1 + (it.t || 0) * ((it.t || 0) + 1); // 재료로 넣었을 때 쳐 주는 개수
const matOk = (save, a, b) =>
  b && b !== a && isMyth(b) && b.set === a.set && b.s === a.s && !E.isEquipped(save, b.id) && !E.isLocked(save, b.id);
// 지금 가방에서 쓸 재료 고르기: 값이 작은 것부터 필요한 만큼. 모자라면 { need, have, mats: null }
export function transcendPick(save, id) {
  const inv = save.inv || [],
    a = inv.find(x => x.id === id);
  if (!a || !isMyth(a) || (a.t || 0) >= MYTH_T) return null;
  const need = transcendNeed(a.t),
    pool = inv.filter(b => matOk(save, a, b)).sort((x, y) => mythWorth(x) - mythWorth(y) || (x.e || 0) - (y.e || 0)),
    mats = [];
  let have = 0;
  for (const b of pool) {
    if (have >= need) break;
    mats.push(b.id);
    have += mythWorth(b);
  }
  return { need, have: pool.reduce((n, b) => n + mythWorth(b), 0), mats: have >= need ? mats : null };
}
// 반환 [save, 'ok'|'none'|'max'|'kind'|'worn'|'lack', 결과]
export function transcend(save, id, mats) {
  const inv = save.inv || [],
    a = inv.find(x => x.id === id),
    ids = [...new Set(Array.isArray(mats) ? mats : String(mats || '').split(','))].filter(Boolean),
    list = ids.map(m => inv.find(x => x.id === m));
  if (!a || !ids.length || list.some(b => !b || b === a || !isMyth(b)) || !isMyth(a)) return [save, 'none', null];
  if (list.some(b => a.set !== b.set || a.s !== b.s)) return [save, 'kind', null];
  if ((a.t || 0) >= MYTH_T) return [save, 'max', null];
  if (list.some(b => E.isEquipped(save, b.id) || E.isLocked(save, b.id))) return [save, 'worn', null];
  if (list.reduce((n, b) => n + mythWorth(b), 0) < transcendNeed(a.t)) return [save, 'lack', null];
  a.t = (a.t || 0) + 1;
  a.e = Math.max(a.e || 0, ...list.map(b => b.e || 0));
  for (const b of list) inv.splice(inv.indexOf(b), 1);
  return [save, 'ok', { item: id, t: a.t, used: list.length }];
}
// 소모 (입장권·소탕권). 없으면 false
export function mythSpend(save, key, now = Date.now()) {
  const v = mythView(save, now);
  if (!(v[key] > 0)) return false;
  v[key]--;
  write(save, v, raw(save).d || kstDay(now));
  return true;
}
