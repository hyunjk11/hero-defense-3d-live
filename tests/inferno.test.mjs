import test from 'node:test';
import assert from 'node:assert/strict';
import { INFERNO_VERSION, INFERNO_STAGES_LIST, PACTS, cleanPacts, heatOf, infernoStars, heatRewardMul, infernoEnemy, enragedEnemy, hordeQueue, startGoldMul, skillCdMul, infernoReward } from '../src/data/inferno.js';
import { HARD_STAGES } from '../src/data/hard.js';
import { getStage, stageUnlocked, nextStage, stars } from '../src/data/stages.js';
import { runEconomyOperation } from '../server/economy.mjs';
import { MemoryStore } from '../server/memory-store.mjs';
import { initialGrowth } from '../src/data/hero-growth.js';
import { empty, clean } from '../src/account/progress.js';

test('ten Hell stages reuse each Hard chapter boss map with stronger enemies', () => {
 assert.equal(INFERNO_STAGES_LIST.length, 10);
 for (const [i, s] of INFERNO_STAGES_LIST.entries()) {
  const base = HARD_STAGES[s.hardId];
  assert.equal(s.id, 'inferno-' + (i + 1));
  assert.equal(getStage(s.id), s);
  assert(base && base.last, s.hardId);
  assert.deepEqual([s.core, s.spawns, s.waves, s.rule], [base.core, base.spawns, base.waves, base.rule]);
  assert(s.hp > base.hp && s.attackMul > base.attackMul && s.hard && s.inferno);
 }
});

test('pacts validate, add up heat, and map heat to stars and reward', () => {
 assert.deepEqual(cleanPacts(['enrage', 'armor']), ['armor', 'enrage']);
 assert.equal(cleanPacts(['armor', 'armor']), null);
 assert.equal(cleanPacts(['nope']), null);
 assert.equal(cleanPacts(PACTS.slice(0, 6).map(p => p.id)), null);
 assert.equal(heatOf([]), 0);
 assert.equal(heatOf(['armor', 'regen', 'enrage']), 10);
 assert.deepEqual([0, 5, 6, 9, 10, 16].map(h => infernoStars(h, true)), [1, 1, 2, 2, 3, 3]);
 assert.equal(infernoStars(16, false), 0);
 assert.equal(heatRewardMul(10), 2);
 const s = INFERNO_STAGES_LIST[0], plain = infernoReward(s, s.waves, true, false, 'mage', 0, () => .5), hot = infernoReward(s, s.waves, true, false, 'mage', 10, () => .5);
 assert.equal(hot.souls, plain.souls * 2);
});

test('pact effects change only the enemy copy and the requested numbers', () => {
 const base = { n: '보스', hp: 100, spd: 2, dps: 10, gold: 8, armor: .2, boss: true };
 assert.equal(infernoEnemy(base, []), base);
 const e = infernoEnemy(base, ['armor', 'haste', 'regen', 'poverty', 'enrage']);
 assert.equal(e.armor, .2); // 철갑은 방어력이 아니라 최종 피해 배율
 assert.equal(e.takenMul, .7);
 assert.equal(infernoEnemy({ n: 'x', hp: 1, spd: 1, dps: 1, gold: 1 }, ['poverty']).gold, 1); // 1G 적이 0G가 되지 않음
 assert.equal(e.spd, 2.3);
 assert.equal(e.gold, 6);
 assert.equal(e.infernoRegen, .01);
 assert.equal(e.infernoEnrage, true);
 assert.deepEqual(base, { n: '보스', hp: 100, spd: 2, dps: 10, gold: 8, armor: .2, boss: true });
 const mad = enragedEnemy(e);
 assert.equal(mad.dps, 20); assert.equal(mad.spd, e.spd * 1.5); assert.equal(mad.infernoEnrage, false);
 assert.equal(infernoEnemy({ ...base, boss: false }, ['enrage']).infernoEnrage, undefined);
 const q = ['a', 'a', 'a', 'a', 'a', 'a', 'a', 'a', 'boss'];
 assert.equal(hordeQueue(q, [], t => t !== 'boss'), q);
 assert.deepEqual(hordeQueue(q, ['horde'], t => t !== 'boss'), [...q, 'a', 'a']);
 assert.equal(startGoldMul(['famine']), .7); assert.equal(startGoldMul([]), 1);
 assert.equal(skillCdMul(['silence']), 1.4); assert.equal(skillCdMul([]), 1);
});

const user = { id: 'inferno-qa', email: 'fixture@example.invalid' };
function fixture(hardCleared) {
 let now = 1793600000000;
 const data = clean({ ...empty(), st: { '10-6': 3, '1-1': 3 }, souls: 19 });
 const db = new MemoryStore({ hd3d_progress: [{ user_id: user.id, data, updated_at: new Date(now).toISOString() }], hd3d_growth_wallet: [{ ...initialGrowth(data), user_id: user.id, hard: { version: 1, st: hardCleared ? { 'hard-10-6': 1 } : {} } }] });
 const rpc = (name, args) => runEconomyOperation(db, user, { kind: 'rpc', name: 'hd3d_growth_' + name, args }, { now, random: () => .3 }).then(r => r.data);
 const start = (stage, token, extra = {}) => rpc('start', { p_id: token, p_mode: 'campaign', p_stage: stage, p_hero: 'mage', p_partner: 'archer', p_partyVersion: 1, p_infernoVersion: INFERNO_VERSION, p_pacts: [], ...extra });
 const settle = (token, extra = {}) => rpc('progress', { p_token: token, p_completed: 10, p_win: true, p_finish: true, p_stars: 3, ...extra });
 return { db, rpc, start, settle, tick: () => now += 600000 };
}

test('server: Hell needs Hard 10-6, validates pacts, and pays heat-scaled souls once', async () => {
 const locked = fixture(false);
 assert.equal((await locked.start('inferno-1', 'locked-1')).reason, 'locked');
 const f = fixture(true);
 assert.equal((await f.rpc('status', {})).features.inferno, INFERNO_VERSION);
 assert.equal((await f.start('inferno-2', 'second-first')).reason, 'locked');
 assert.equal((await f.start('inferno-1', 'bad-pact', { p_pacts: ['nope'] })).reason, 'invalid');
 assert.equal((await f.start('inferno-1', 'no-version', { p_infernoVersion: undefined })).reason, 'invalid');
 assert.equal((await f.start('hard-1-1', 'pacts-on-hard', { p_infernoVersion: undefined })).reason, 'invalid');
 const s = getStage('inferno-1'), waves = s.waves;
 const pacts = ['regen', 'enrage', 'armor', 'haste'];
 const begin = await f.start('inferno-1', 'hot-run-01', { p_pacts: pacts });
 assert(begin.ok, JSON.stringify(begin));
 assert.deepEqual(begin.pacts, ['armor', 'haste', 'regen', 'enrage']);
 assert.equal(begin.heat, 12);
 // A retried start (lost response) must return the same pacts and heat, so the run is played with its curses.
 const again = await f.start('inferno-1', 'hot-run-01', { p_pacts: pacts });
 assert(again.ok, JSON.stringify(again));
 assert.deepEqual(again.pacts, begin.pacts);
 assert.equal(again.heat, 12);
 // Same token with different pacts is not the same departure.
 assert.notEqual((await f.start('inferno-1', 'hot-run-01', { p_pacts: ['armor'] })).ok, true);
 f.tick();
 const before = f.db.tables.hd3d_progress[0].data.souls;
 const r = await f.settle('hot-run-01', { p_completed: waves });
 assert(r.ok && r.hardSaved, JSON.stringify(r));
 assert.equal(r.hardReward.heat, 12);
 assert.equal(r.hardReward.stars, 3);
 assert.equal(r.growth.inferno.st['inferno-1'], 3);
 assert.equal(r.growth.inferno.best['inferno-1'], 12);
 const expected = infernoReward(s, waves, true, true, 'mage', 12, () => .3).souls;
 assert.equal(r.hardReward.souls, expected);
 assert.equal(f.db.tables.hd3d_progress[0].data.souls, before + expected);
 assert.deepEqual(r.growth.hard.st, { 'hard-10-6': 1 });
 const save = { ...f.db.tables.hd3d_progress[0].data, growth: r.growth };
 assert.equal(stars(save, 'inferno-1'), 3);
 assert(stageUnlocked(save, 'inferno-2'));
 assert.equal(nextStage(save, 'inferno-1'), 'inferno-2');
 const once = structuredClone(f.db.tables);
 assert.equal((await f.settle('hot-run-01', { p_completed: waves })).already, true);
 assert.deepEqual(f.db.tables, once);
 // A cooler win never lowers stars or best heat.
 assert((await f.start('inferno-1', 'cool-run-01', { p_pacts: [] })).ok); f.tick();
 const cool = await f.settle('cool-run-01', { p_completed: waves });
 assert.equal(cool.growth.inferno.st['inferno-1'], 3);
 assert.equal(cool.growth.inferno.best['inferno-1'], 12);
 assert.equal(cool.hardReward.stars, 1);
});
