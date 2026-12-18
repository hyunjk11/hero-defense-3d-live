// 심판의 집행자 E '천 개의 성흔': 쌍권총 발사 한 번 → 범위 안 전원 6회 + 만개 폭발 1회, 밖은 안 맞음, 끝나면 모두 정리
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './support/advance-e-runtime.mjs';

for (const mobile of [false, true])
  test('duel bloom hits every enemy in the area, air included: mobile=' + mobile, () => {
    const f = fixture('gunner', 'duel', 50, null, null, mobile),
      guns = [],
      kicks = [];
    f.env.Snd.gun = (p, o) => guns.push(o);
    f.env.Snd.skill = () => {
      throw Error('duplicate gunner skill audio');
    };
    f.hero.ch.flashes = [0, 1].map(() => ({ g: new f.THREE.Group(), t: 0 }));
    f.hero.ch.gunKick = k => kicks.push(k);
    const inside = Array.from({ length: 12 }, (_, i) =>
        f.target(Math.sin(i) * 3.5, 5 + Math.cos(i) * 3.5, { fly: i % 4 === 0 }),
      ),
      outside = f.target(0, 10);
    f.api.castLegend(new f.THREE.Vector3(0, 0, 5));
    f.tick(0.3);
    assert.equal(guns.length, 0);
    f.tick(4);
    assert.equal(guns.length, 1);
    assert.ok(guns[0].skill);
    assert.deepEqual(kicks, [0, 1]);
    for (const e of inside) assert.ok(Math.abs(10000 - e.hp - 100 * 3 * (6 + 2.5)) < 1e-6);
    assert.equal(outside.hp, 10000);
    assert.equal(f.hits.length, 12 * 7);
    assert.equal(f.FX.length, 0);
    assert.equal(f.scene.children.length, 1);
  });
test('duel bloom stops and cleans up when the map changes', () => {
  const f = fixture('gunner', 'duel'),
    e = f.target(0, 2);
  f.api.castLegend(new f.THREE.Vector3(0, 0, 2));
  f.tick(0.8);
  const hp = e.hp;
  assert.ok(hp < 10000);
  f.G.tiles = [];
  f.tick(3);
  assert.equal(e.hp, hp);
  assert.equal(f.FX.length, 0);
  assert.equal(f.scene.children.length, 1);
});
