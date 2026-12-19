import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStore } from '../server/memory-store.mjs';
import { runEconomyOperation } from '../server/economy.mjs';
import * as P from '../src/account/progress.js';
import { packSave } from '../src/account/storage.js';

const now = 1800000000000,
  iso = new Date(now).toISOString(),
  user = { id: 'visitor-a', email: 'a@example.invalid' };
const rng =
  (n = 123) =>
  () =>
    (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
const fixture = () =>
  new MemoryStore({ hd3d_progress: [{ user_id: user.id, data: packSave(P.empty()), merged: true, updated_at: iso }] });
const saved = db => P.clean(db.tables.hd3d_progress[0].data);
const gear = db => {
  const s = saved(db);
  return s.chests.length + s.inv.length + s.stor.length;
};
function run(db, { stage = '1-1', wave = 2, mode = 'campaign' } = {}) {
  db.tables.hd3d_growth_runs = [
    {
      id: user.id + '~visitor-run',
      user_id: user.id,
      token: 'visitor-run',
      stage,
      hero: 'mage',
      mode,
      completed: wave,
      won: false,
      done: true,
      started_at: new Date(now - 600000).toISOString(),
      repeat: false,
    },
  ];
}
const settle = (db, name, wave, extra = {}) =>
  runEconomyOperation(
    db,
    user,
    {
      kind: 'rpc',
      name: 'hd3d_' + name,
      args: { p_token: 'visitor-run', p_wave: wave, p_kills: 5, p_stars: 0, p_drops: [], p_bossKills: [], ...extra },
    },
    { now, random: rng() },
  );

test('깜짝 손님 처치는 장비 1개를 더 준다 (서버가 뽑음, 같은 요청은 한 번만)', async () => {
  const a = fixture(),
    b = fixture();
  run(a);
  run(b);
  await settle(a, 'normal_settle', 2);
  const r = await settle(b, 'normal_settle', 2, { p_visitors: 1 });
  assert(r.data.ok);
  assert.equal(gear(b), gear(a) + 1);
  assert.equal(saved(b).souls, saved(a).souls);
  const again = await settle(b, 'normal_settle', 2, { p_visitors: 1 });
  assert.equal(again.data.already, true);
  assert.equal(gear(b), gear(a) + 1);
});

test('깜짝 손님 처치 수는 한도를 넘길 수 없다', async () => {
  for (const [cfg, name, wave, visitors] of [
    [{}, 'normal_settle', 2, 2],
    [{}, 'normal_settle', 2, -1],
    [{}, 'normal_settle', 2, 1.5],
    [{ stage: null, mode: 'challenge', wave: 2 }, 'challenge_settle', 2, 1],
    [{ stage: null, mode: 'challenge', wave: 7 }, 'challenge_settle', 7, 3],
  ]) {
    const db = fixture();
    run(db, cfg);
    await assert.rejects(settle(db, name, wave, { p_visitors: visitors }));
    assert.equal(gear(db), 0);
    assert.equal(saved(db).souls, 0);
  }
  const db = fixture();
  run(db, { stage: null, mode: 'challenge', wave: 7 });
  const base = fixture();
  run(base, { stage: null, mode: 'challenge', wave: 7 });
  await settle(base, 'challenge_settle', 7);
  assert((await settle(db, 'challenge_settle', 7, { p_visitors: 2 })).data.ok);
  assert.equal(gear(db), gear(base) + 2);
});

// 적 보스 실비아 처치 보상 (2026-12-18): 영혼석 300 + 10% 확률로 심연의 별 장비 (서버가 뽑음)
test('실비아 처치는 영혼석 300을 더 주고, 낮은 확률로 심연의 별 장비를 준다', async () => {
  const a = fixture(),
    b = fixture();
  run(a, { stage: '3-1', wave: 3 });
  run(b, { stage: '3-1', wave: 3 });
  await settle(a, 'normal_settle', 3, { p_visitors: 1 });
  const r = await settle(b, 'normal_settle', 3, { p_visitors: 1, p_silvia: 1 });
  assert(r.data.ok);
  assert.equal(saved(b).souls, saved(a).souls + 300);
  assert.equal(r.data.souls, saved(b).souls);
  assert((await settle(b, 'normal_settle', 3, { p_visitors: 1, p_silvia: 1 })).data.already);
  assert.equal(saved(b).souls, saved(a).souls + 300);
  let abyssal = 0;
  const N = 200;
  for (let i = 0; i < N; i++) {
    const db = fixture();
    run(db, { stage: '3-1', wave: 3 });
    const out = await runEconomyOperation(
      db,
      user,
      {
        kind: 'rpc',
        name: 'hd3d_normal_settle',
        args: {
          p_token: 'visitor-run',
          p_wave: 3,
          p_kills: 5,
          p_stars: 0,
          p_drops: [],
          p_bossKills: [],
          p_visitors: 1,
          p_silvia: 1,
        },
      },
      { now, random: rng(1000 + i * 7919) },
    );
    const s = saved(db),
      got = [...s.chests, ...s.inv, ...s.stor].filter(
        x => (x.it || x).set === 'abyssal' || (x.it || x).c === 'abyssal',
      );
    assert(got.length <= 1 && out.data.ok);
    abyssal += got.length;
  }
  assert(abyssal >= 5 && abyssal <= 45, `심연의 별 ${abyssal}/${N}`);
});
test('실비아 처치는 3장부터(도전 모드 8웨이브부터) 인정되고, 손님 처치와는 따로 센다', async () => {
  for (const [cfg, name, wave, extra] of [
    [{ stage: '1-1', wave: 2 }, 'normal_settle', 2, { p_visitors: 1, p_silvia: 1 }],
    [{ stage: '3-1', wave: 3 }, 'normal_settle', 3, { p_visitors: 1, p_silvia: 2 }],
    [{ stage: '3-1', wave: 3 }, 'normal_settle', 3, { p_visitors: 1, p_silvia: true }],
    [{ stage: null, mode: 'challenge', wave: 7 }, 'challenge_settle', 7, { p_visitors: 1, p_silvia: 1 }],
  ]) {
    const db = fixture();
    run(db, cfg);
    await assert.rejects(settle(db, name, wave, extra));
    assert.equal(saved(db).souls, 0);
  }
  const db = fixture();
  run(db, { stage: null, mode: 'challenge', wave: 8 });
  assert((await settle(db, 'challenge_settle', 8, { p_visitors: 1, p_silvia: 1 })).data.ok);
  const solo = fixture();
  run(solo, { stage: '3-1', wave: 3 });
  const r = await settle(solo, 'normal_settle', 3, { p_silvia: 1 });
  assert(r.data.ok && r.data.shards >= 1 && r.data.shards <= 2);
  assert.equal(saved(solo).myth.sh, r.data.shards);
});
