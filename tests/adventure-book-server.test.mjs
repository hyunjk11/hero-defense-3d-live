// 모험 도감 기록(settings.adventure)은 서버 저장을 통과하고, 항목마다 큰 값이 남는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStore } from '../server/memory-store.mjs';
import { runEconomyOperation } from '../server/economy.mjs';
import * as P from '../src/account/progress.js';
import { packSave } from '../src/account/storage.js';

const now = 1800000000000;
const iso = new Date(now).toISOString();
const user = { id: 'book-a', email: 'a@example.invalid' };
const fixture = save =>
  new MemoryStore({ hd3d_progress: [{ user_id: user.id, data: packSave(save), merged: true, updated_at: iso }] });
const stored = db => P.clean(db.tables.hd3d_progress[0].data);
const write = (db, save, stamp) =>
  runEconomyOperation(
    db,
    user,
    {
      kind: 'query',
      table: 'hd3d_progress',
      action: 'update',
      filters: { user_id: user.id, updated_at: stamp },
      values: { data: packSave(save), merged: true },
      returning: true,
    },
    { now },
  );
const withBook = book => {
  const s = P.empty();
  s.souls = 50;
  if (book) s.settings.adventure = book;
  return P.clean(s);
};

test('adventure codex counts are saved and merged by the larger count', async () => {
  const db = fixture(withBook(null));
  const first = await write(db, withBook({ o_ore: 2, g_8: 1 }), iso);
  assert.deepEqual(stored(db).settings.adventure, { g_8: 1, o_ore: 2 });
  // 다른 기기가 옛 사본(도감 일부만 아는)으로 저장해도 지워지지 않는다
  const stamp = first.data[0].updated_at;
  const second = await write(db, withBook({ o_ore: 1, e_meteor: 4 }), stamp);
  assert.deepEqual(stored(db).settings.adventure, { e_meteor: 4, g_8: 1, o_ore: 2 });
  // 도감을 모르는 옛 화면이 저장해도 그대로
  await write(db, withBook(null), second.data[0].updated_at);
  assert.deepEqual(stored(db).settings.adventure, { e_meteor: 4, g_8: 1, o_ore: 2 });
  assert.equal(stored(db).souls, 50);
});

test('adventure codex cannot smuggle currency or bad keys', async () => {
  const db = fixture(withBook(null));
  const s = withBook({ o_ore: 1 });
  s.souls = 999999;
  await assert.rejects(write(db, s, iso), e => e.code === 'ECONOMY_ACTION_REQUIRED');
  assert.deepEqual(P.cleanAdventure({ 'Bad Key': 3, __proto__x: 1, o_ore: -2, v_ok: 1e12 }), { v_ok: 999999 });
});
