// 특별한 손님 전용 몹 6종 (2026-12-16)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { VISITOR_TYPES, visitorPool } from '../src/data/visitors.js';
import { ETYPES } from '../src/data/monsters.js';
const read = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('손님은 일반 몬스터 표와 겹치지 않는 전용 몹이다', () => {
  assert.equal(Object.keys(VISITOR_TYPES).length, 6);
  for (const [k, V] of Object.entries(VISITOR_TYPES)) {
    assert.ok(!ETYPES[k], k);
    assert.match('v_' + k, /^[a-z][a-z0-9_]{0,23}$/, '서버 도감 키 형식 (cleanAdventure)');
    for (const f of ['hp', 'spd', 'gold', 'core', 'h', 'dps'])
      assert.ok(Number.isFinite(V[f]) && V[f] >= 0, `${k}.${f}`);
    assert.ok(V.n && V.desc && V.tip && V.icon && V.chs.length, k);
    assert.ok(!V.boss && V.proc === 'visitor');
  }
});
test('모든 장에 손님이 둘 이상이고, 하늘을 못 때리는 영웅에게도 지상 손님이 있다', () => {
  for (let ch = 1; ch <= 10; ch++) {
    assert.ok(visitorPool(ch).length >= 2, `${ch}장`);
    const ground = visitorPool(ch, true);
    assert.ok(ground.length >= 1 && ground.every(k => !VISITOR_TYPES[k].fly), `${ch}장 지상`);
  }
  assert.equal(visitorPool(undefined).length, 6);
});
test('손님마다 전용 모델과 전용 행동이 있다', () => {
  const models = read('src/render/visitors3d.js'),
    acts = read('src/monsters/visitors.js');
  for (const V of Object.values(VISITOR_TYPES)) {
    assert.match(models, new RegExp(`${V.kind}: make`));
    assert.match(acts, new RegExp(`function ${V.kind}\\(e, dt`));
  }
  assert.match(read('src/world/adventure.js'), /callVisitor\(pick\(visitorPool\(STAGE\?\.ch, melee\)\)\)/);
});
// 적 보스 실비아 (2026-12-18): 손님 표와 따로 있고, 손님과 따로 온다 (2026-12-19: 물러나지 않음)
import { SILVIA, SILVIA_KEY } from '../src/data/visitors.js';
test('실비아는 손님 뽑기에 섞이지 않고, 저주와 축복이 셋씩 있다', () => {
  assert.ok(!VISITOR_TYPES[SILVIA_KEY] && !ETYPES[SILVIA_KEY]);
  assert.ok(!visitorPool(undefined).includes(SILVIA_KEY));
  assert.match('v_' + SILVIA_KEY, /^[a-z][a-z0-9_]{0,23}$/);
  assert.ok(!SILVIA.boss && !SILVIA.fly && SILVIA.proc === 'visitor' && SILVIA.dps === 0);
  assert.deepEqual(Object.keys(SILVIA.hex), ['curse', 'silence', 'bind', 'blind', 'rust']);
  assert.deepEqual(Object.keys(SILVIA.boon), ['haste', 'shield', 'rage', 'regen', 'link']);
  assert.equal(SILVIA.hex.curse.dmg, 0.8);
  assert.equal(SILVIA.hex.silence.cd, 1.5);
  assert.ok(SILVIA.hex.bind.move < 1 && SILVIA.boon.haste.spd > 1 && SILVIA.boon.rage.dps > 1);
  assert.ok(SILVIA.from === 3 && SILVIA.odds.hard > SILVIA.odds.normal && SILVIA.odds.hard < 1);
  assert.ok(SILVIA.spell.cast >= 2 && SILVIA.spell.stay === undefined && SILVIA.gap >= 6);
});
test('실비아의 저주는 모험 보정값으로 파티 전체에 걸리고, 사라지면 풀린다', () => {
  const adv = read('src/world/adventure.js'),
    act = read('src/monsters/silvia.js');
  assert.match(adv, /m\.hDmg = k\.hDmg \* b \* A\.pw\.dmg\(\) \* hex\.dmg;/);
  assert.match(adv, /m\.hCd = k\.hCd \* hex\.cd;/);
  assert.match(adv, /m\.hMove = hex\.move;/);
  assert.match(adv, /A\.silvia = callVisitor\(SILVIA_KEY\) \|\| 'none';/);
  assert.match(adv, /A\.visitor = callVisitor\(pick\(visitorPool\(STAGE\?\.ch, melee\)\)\) \|\| 'none';/);
  assert.ok(!/silLeave/.test(adv + act), '물러나지 않는다');
  assert.match(adv, /G\.runVisitors = A\.visN;/);
  assert.ok(adv.split('silviaClear()').length >= 3, '끝·처치');
  assert.match(read('src/heroes/hero.js'), /\(G\.advMods\?\.hMove\|\|1\)/);
  assert.match(act, /export function silvia\(e, dt, ctx\)/);
  assert.match(act, /c\.hp - e\.hp >= e\.max \* T\.breakAt/);
  assert.match(read('src/render/visitors3d.js'), /silvia: makeSilvia/);
  assert.ok(fs.existsSync(new URL('../models/silvia_throne.glb', import.meta.url)));
});
