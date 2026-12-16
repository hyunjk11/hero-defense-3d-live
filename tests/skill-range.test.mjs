// 원거리 영웅의 Q·E 시전 거리 = 그 영웅의 지금 사거리 (2026-12-16). 진서윤은 줄이지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ADV_E, heroReachE, eDescription } from '../src/data/hero-e.js';
import { skillShape, legendShape } from '../src/core/autoskill.js';
import { fixture } from './support/advance-e-runtime.mjs';

test('원거리 영웅 E 거리는 사거리와 같고 특성·각성 배수가 붙지 않는다', () => {
  for (const h of ['archer', 'mage', 'gunner'])
    for (const s of Object.values(ADV_E[h])) {
      const r = heroReachE({ ...s, reachMul: 1.15 }, 9.5);
      assert.equal(r.reach * r.reachMul, 9.5, s.key);
      assert.equal(legendShape(r).reach, 9.5, s.key);
    }
  assert.match(eDescription(ADV_E.archer.hawk), /영웅 사거리까지/);
});
test('실제 시전: 사거리 10 안의 적만 맞는다', () => {
  for (const [z, hit] of [
    [9, true],
    [12, false],
  ]) {
    const f = fixture('archer', 'hawk'),
      e = f.target(0, z);
    assert.equal(f.api.legendActive().reach, 10);
    assert.ok(f.api.castLegend(new f.THREE.Vector3(0, 0, 20)));
    f.tick(4);
    assert.equal(e.hp < 10000, hit, 'z=' + z);
  }
});
test('원거리 영웅 Q 자동 사용 거리 = 사거리', () => {
  for (const [h, k] of [
    ['archer', null],
    ['archer', 'storm'],
    ['archer', 'snipe'],
    ['mage', null],
    ['mage', 'meteors'],
    ['mage', 'glacier'],
    ['gunner', 'pierceshot'],
  ])
    assert.equal(skillShape(h, k, 9.5).reach, 9.5, h + k);
});
test('진서윤: 짧아진 기술이 없다', () => {
  assert.equal(heroReachE(ADV_E.fighter.dragon, 2.6).reach, 18);
  assert.equal(heroReachE(ADV_E.fighter.tiger, 2.6).reach, 3.5);
  assert.equal(legendShape('tigerdash').reach, 10);
  assert.equal(skillShape('fighter', null, 2.6).reach, 10);
  assert.equal(skillShape('fighter', 'dragonwave', 2.6).reach, 14);
});
