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
