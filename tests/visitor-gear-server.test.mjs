import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStore } from '../server/memory-store.mjs';
import { runEconomyOperation } from '../server/economy.mjs';
import * as P from '../src/account/progress.js';
import { packSave } from '../src/account/storage.js';

const now = 1800000000000,
  iso = new Date(now).toISOString(),
  user = { id: 'visitor-a', email: 'a@example.invalid' };
const rng = (n = 123) => () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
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
