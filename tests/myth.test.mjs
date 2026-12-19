// 신화 장비 '구미호 천령' · 실비아의 조각 · 조각 교환 · 초월 · 소탕 (2026-12-19)
import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStore } from '../server/memory-store.mjs';
import { runEconomyOperation } from '../server/economy.mjs';
import * as P from '../src/account/progress.js';
import * as E from '../src/account/equip.js';
import * as M from '../src/account/myth.js';
import { packSave } from '../src/account/storage.js';
import { packItem, unpackItem } from '../src/account/storpack.js';
import { gumihoState, gumihoMark } from '../src/data/myth-set.js';
import { GUMIHO_FX } from '../src/data/boss-sets.js';

const now = 1800000000000,
  iso = new Date(now).toISOString(),
  user = { id: 'myth-a', email: 'a@example.invalid' };
const rng =
  (n = 7) =>
  () =>
    (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
const fixture = (edit = s => s) =>
  new MemoryStore({
    hd3d_progress: [{ user_id: user.id, data: packSave(edit(P.empty())), merged: true, updated_at: iso }],
  });
const saved = db => P.clean(db.tables.hd3d_progress[0].data);
let seq = 0;
const act = (db, args, at = now) =>
  runEconomyOperation(
    db,
    user,
    { kind: 'rpc', name: 'hd3d_gear_action', args: { p_id: 'myth-test-' + ++seq, ...args } },
    { now: at, random: rng(seq) },
  );
const rpc = (db, name, args = {}, at = now) =>
  runEconomyOperation(db, user, { kind: 'rpc', name: 'hd3d_' + name, args }, { now: at, random: rng(3) });

test('신화 장비: 진서윤 전용 3부위, 주 능력치 고정, 초월 단계가 저장·압축을 거쳐도 남는다', () => {
  const r = rng();
  for (const [slot, stat, base] of [
    ['weapon', 'atk', 30],
    ['armor', 'hp', 40],
    ['acc', 'cdr', 15],
  ]) {
    const it = M.mythGear(slot, r);
    assert.deepEqual(it.m, [stat, base]);
    assert.equal(it.set, 'gumiho');
    assert(E.canEquip(it, 'fighter') && !E.canEquip(it, 'mage'));
    it.t = 5;
    assert.equal(E.mainVal(it), base * 2);
    const back = E.cleanItem(unpackItem(packItem(it)), ['fighter']);
    assert.equal(back.t, 5);
    assert.equal(E.cleanItem({ ...it, t: 9 }, ['fighter']).t, 5);
  }
  const plain = E.makeItem('armor', 'mage', 4, r);
  assert.equal(E.cleanItem({ ...plain, t: 3 }, ['mage']).t, undefined);
  const s = P.empty();
  const it = M.mythGear('armor', r);
  s.inv.push(it);
  assert.equal(E.dismantle(s, [it.id])[2], 0);
});

test('세트 효과: 2부위 보스 피해·받는 피해, 3부위 각성 쿨·표식, 초월 강화', () => {
  const r = rng(),
    w = M.mythGear('weapon', r),
    a = M.mythGear('armor', r),
    c = M.mythGear('acc', r);
  assert.equal(gumihoState([w]), null);
  const two = gumihoState([w, a]);
  assert.deepEqual([two.boss, two.taken, two.three, two.awCd], [GUMIHO_FX.boss, GUMIHO_FX.taken, false, 1]);
  w.t = a.t = 3;
  assert.equal(gumihoState([w, a, c]).boss, GUMIHO_FX.boss2);
  assert.equal(gumihoState([w, a, c]).awCd, GUMIHO_FX.awCd);
  assert.equal(gumihoState([w, a, c]).full, false);
  w.t = a.t = c.t = 5;
  assert.equal(gumihoState([w, a, c]).k, GUMIHO_FX.full);
  const hero = { myth: gumihoState([w, a, c]), adv: { k: 'tiger' } },
    e = {};
  assert.deepEqual(
    [1, 2, 3, 4, 5, 6].map(() => gumihoMark(hero, e)),
    [false, false, true, false, false, true],
  );
  assert.equal(gumihoMark({ ...hero, adv: { k: 'dragon' } }, {}), false);
  const s = P.empty();
  s.inv.push(w, a, c);
  s.eq.fighter = { weapon: w.id, armor: a.id, acc: c.id };
  const b = E.bonus(P.clean(s), 'fighter');
  assert(b.atk >= 60 && b.hp >= 50 && b.cdr >= 30);
  assert.deepEqual(
    E.setBonuses(P.clean(s), 'fighter').map(x => x.effect),
    ['gumiho2', 'gumiho3'],
  );
});

test('조각 교환: 값, 하루 한도, 한국 시간 0시 초기화', () => {
  const s = P.empty();
  s.myth = { sh: 30 };
  assert.equal(M.mythBuy(s, 'gear', 'weapon', now, rng())[1], 'ok');
  assert.equal(s.myth.sh, 10);
  assert.equal(M.mythBuy(s, 'gear', 'armor', now, rng())[1], 'poor');
  assert.equal(M.mythBuy(s, 'ticket', undefined, now)[1], 'ok');
  assert.equal(M.mythBuy(s, 'ticket', undefined, now)[1], 'cap');
  assert.equal(M.mythBuy(s, 'sweep', undefined, now)[1], 'ok');
  assert.equal(M.mythBuy(s, 'sweep', undefined, now)[1], 'ok');
  assert.equal(M.mythBuy(s, 'sweep', undefined, now)[1], 'cap');
  assert.deepEqual(P.clean(s).myth, { sh: 3, tk: 1, sw: 2, d: '2027-01-15', b: { ticket: 1, sweep: 2 } });
  // 1800000000000 = 한국 시간 2027-01-15 17:00 → 7시간 뒤가 0시
  assert.equal(M.mythLeft(s, 'sweep', now + 6.9 * 36e5), 0);
  assert.equal(M.mythLeft(s, 'sweep', now + 7.1 * 36e5), 2);
  assert.equal(M.mythBuy(s, 'ticket', undefined, now + 7.1 * 36e5)[1], 'ok');
  assert.equal(P.clean({ ...P.empty(), myth: { sh: -4, tk: 1e9, b: { ticket: 9 }, d: 'x' } }).myth.tk, M.MYTH.hold);
  assert.equal(P.clean(P.empty()).myth, undefined);
});

test('초월: 같은 부위 신화만 재료, 장착·잠금 재료 불가, 5단계까지', () => {
  const s = P.empty(),
    r = rng(),
    w = [0, 1, 2, 3, 4, 5, 6].map(() => M.mythGear('weapon', r)),
    a = M.mythGear('armor', r);
  s.inv.push(...w, a);
  assert.equal(M.transcend(s, w[0].id, a.id)[1], 'kind');
  s.eq.fighter = { weapon: w[1].id };
  assert.equal(M.transcend(s, w[0].id, w[1].id)[1], 'worn');
  s.eq.fighter = {};
  // 1초월 2개 · 2초월 4개 · … · 5초월 10개 (모두 30개)
  assert.equal(M.transcend(s, w[0].id, w[1].id)[1], 'lack');
  s.inv.push(...Array.from({ length: 25 }, () => M.mythGear('weapon', r)));
  let used = 0;
  for (let t = 1; t <= 5; t++) {
    const pick = M.transcendPick(s, w[0].id);
    assert.equal(pick.need, 2 * t);
    assert.equal(pick.mats.length, 2 * t);
    const [, why, got] = M.transcend(s, w[0].id, pick.mats);
    assert.equal(why, 'ok');
    assert.equal(got.t, t);
    used += got.used;
  }
  assert.equal(used, 30);
  assert.equal(w[0].t, 5);
  assert.equal(M.transcend(s, w[0].id, s.inv.find(x => x !== w[0] && x.s === 'weapon').id)[1], 'max');
  assert.equal(s.inv.length, 3);
  // 이미 초월한 재료는 들어간 개수만큼 쳐 준다: 1초월(=3개 값) 하나 + 새것 하나 → 2초월(4개 필요)
  const z = P.empty(),
    g = [0, 1, 2, 3, 4, 5].map(() => M.mythGear('acc', r));
  z.inv.push(...g);
  assert.equal(M.transcend(z, g[0].id, [g[1].id, g[2].id])[1], 'ok');
  assert.equal(M.transcend(z, g[3].id, [g[4].id, g[5].id])[1], 'ok');
  assert.equal(M.mythWorth(g[3]), 3);
  assert.equal(M.transcend(z, g[0].id, [g[3].id])[1], 'lack');
  z.inv.push(M.mythGear('acc', r));
  assert.equal(M.transcend(z, g[0].id, [g[3].id, z.inv.at(-1).id])[1], 'ok');
  assert.equal(g[0].t, 2);
});

test('소탕: 별 3개 스테이지만, 소탕권 1장 소모, 보상은 끝까지 깬 판과 같다', () => {
  const s = P.empty();
  s.st['5-3'] = 3;
  s.st['5-2'] = 2;
  s.myth = { sw: 1 };
  assert.equal(P.sweep(s, '5-2', now)[1], 'stars');
  assert.equal(P.sweep(s, 'hard-5-3', now)[1], 'none');
  const [n, why, got] = P.sweep(s, '5-3', now, rng());
  assert.equal(why, 'ok');
  assert.equal(got.souls, P.reward(15, P.sweepKills(15)) + 155);
  assert.equal(n.souls, got.souls);
  assert.equal(n.chests.length, 3);
  assert.equal(n.myth, undefined);
  assert.equal(P.sweep(n, '5-3', now)[1], 'ticket');
});

test('서버: 실비아 조각 지급 → 교환 → 초월 → 소탕, 한도 초과 구매는 막힌다', async () => {
  const db = fixture(s => {
    s.st['3-1'] = 3;
    s.myth = { sh: 65 };
    return s;
  });
  const a = await act(db, { p_action: 'myth_buy', p_item: 'gear', p_slot: 'weapon' });
  assert(a.data.ok && a.data.got.it.set === 'gumiho');
  const b = await act(db, { p_action: 'myth_buy', p_item: 'gear', p_slot: 'weapon' });
  const c = await act(db, { p_action: 'myth_buy', p_item: 'gear', p_slot: 'weapon' });
  assert.equal(saved(db).myth.sh, 5);
  assert.equal((await act(db, { p_action: 'myth_buy', p_item: 'gear', p_slot: 'acc' })).data.reason, 'poor');
  const one = await act(db, { p_action: 'myth_up', p_item: a.data.got.it.id, p_source: b.data.got.it.id });
  assert.equal(one.data.reason, 'lack');
  const up = await act(db, {
    p_action: 'myth_up',
    p_item: a.data.got.it.id,
    p_source: b.data.got.it.id + ',' + c.data.got.it.id,
  });
  assert(up.data.ok && up.data.got.t === 1);
  assert.equal(saved(db).inv.length, 1);
  assert.equal(saved(db).inv[0].t, 1);
  assert((await act(db, { p_action: 'myth_buy', p_item: 'sweep' })).data.ok);
  assert((await act(db, { p_action: 'myth_buy', p_item: 'sweep' })).data.ok);
  assert.equal((await act(db, { p_action: 'myth_buy', p_item: 'sweep' })).data.reason, 'cap');
  assert.equal(saved(db).myth.sh, 1);
  const before = saved(db).souls;
  const sw = await act(db, { p_action: 'sweep', p_item: '3-1' });
  assert(sw.data.ok && sw.data.got.souls > 0);
  assert.equal(saved(db).souls, before + sw.data.got.souls);
  assert.equal(saved(db).myth.sw, 1);
  assert.equal((await act(db, { p_action: 'sweep', p_item: '3-2' })).data.reason, 'stars');
  await assert.rejects(act(db, { p_action: 'sweep', p_item: 'nope' }));
  await assert.rejects(act(db, { p_action: 'myth_buy', p_item: 'ticket', p_slot: 'weapon' }));
  // 다음 날에는 다시 살 수 있다 (조각이 있으면)
  db.tables.hd3d_progress[0].data = packSave({ ...saved(db), myth: { ...saved(db).myth, sh: 2 } });
  assert((await act(db, { p_action: 'myth_buy', p_item: 'sweep' }, now + 8 * 36e5)).data.ok);
});

test('서버: 던전 입장권으로 하루 1회 뒤에도 입장, 던전 소탕은 10층 기록이 있어야 한다', async () => {
  const db = fixture(s => {
    s.myth = { tk: 1, sw: 2 };
    return s;
  });
  assert.equal((await rpc(db, 'dungeon_sweep', { p_hero: 'fighter' })).data.reason, 'not_cleared');
  const first = await rpc(db, 'dungeon_start', { p_max_floors: 10 });
  assert(first.data.ok && !first.data.ticket);
  await rpc(
    db,
    'dungeon_finish',
    { p_token: first.data.token, p_floors: 10, p_win: true, p_hero: 'fighter' },
    now + 400000,
  );
  const second = await rpc(db, 'dungeon_start', { p_max_floors: 10 }, now + 500000);
  assert(second.data.ok && second.data.ticket);
  assert.equal(saved(db).myth.tk, undefined);
  await rpc(
    db,
    'dungeon_finish',
    { p_token: second.data.token, p_floors: 10, p_win: true, p_hero: 'fighter' },
    now + 900000,
  );
  assert.equal((await rpc(db, 'dungeon_start', { p_max_floors: 10 }, now + 950000)).data.reason, 'daily_limit');
  // 오늘 입장을 다 썼고 입장권도 없으면 소탕도 안 된다
  assert.equal((await rpc(db, 'dungeon_sweep', { p_hero: 'fighter' }, now + 960000)).data.reason, 'daily_limit');
  assert.equal(saved(db).myth.sw, 2);
  // 다음 날: 무료 입장 1회로 소탕
  const next = now + 24 * 36e5,
    medals = db.tables.hd3d_dungeon_wallet[0].medals;
  const sw = await rpc(db, 'dungeon_sweep', { p_hero: 'fighter' }, next);
  assert(sw.data.ok && sw.data.sweep && sw.data.souls === 6600 && sw.data.item.set === 'abyssal');
  assert.equal(db.tables.hd3d_dungeon_wallet[0].medals, medals + 25);
  assert.equal(saved(db).myth.sw, 1);
  assert.equal((await rpc(db, 'dungeon_sweep', { p_hero: 'fighter' }, next + 1000)).data.reason, 'daily_limit');
  assert.equal((await rpc(db, 'dungeon_start', { p_max_floors: 10 }, next + 2000)).data.reason, 'daily_limit');
});
