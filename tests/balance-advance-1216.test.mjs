// 2026-12-16 전직 상향: 전직 E 가 옛 값으로 돌아가거나 보스 추가 피해가 빠지면 알려 준다
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ADV } from '../src/data/advance.js';
import { ADV_E, eDescription } from '../src/data/hero-e.js';
import { CLASSES } from '../src/data/heroes.js';

test('단일 전문 전직만 보스 추가 피해를 가진다', () => {
  const got = {};
  for (const h in ADV) for (const b in ADV[h]) if (ADV[h][b].atk.bossDmg) got[b] = ADV[h][b].atk.bossDmg;
  assert.deepEqual(got, { hawk: 1.4, berserk: 1.3, thorn: 1.3, tiger: 1.5 });
  for (const b in got) {
    const A = Object.values(ADV).find(x => x[b])[b];
    assert.ok(A.d.includes(`보스에게 주는 모든 피해 +${Math.round((got[b] - 1) * 100)}%`), b);
  }
  const src = fs.readFileSync(new URL('../src/monsters/enemy.js', import.meta.url), 'utf8');
  assert.ok(src.includes('if (own && !tw && e.E.boss) dmg *= own.adv?.atk?.bossDmg || 1;'));
});
test('결투가 E 는 범위 안 모든 적을 때리는 새 스킬이고 설명이 수치와 같다', () => {
  const s = ADV_E.gunner.duel;
  assert.equal(s.kind, 'bloom');
  assert.equal(s.n, '천 송이 장미');
  assert.match(eDescription(s), /반경 4\.2의 모든 적을 꽃잎 폭풍으로 6회 각 300% · 끝에 만개 폭발 750%/);
  assert.ok(s.d.includes('6회 각 300%') && s.d.includes('750%'));
});
test('서윤 공격력 = 23.4 하향의 절반만 되돌림', () => assert.equal(CLASSES.fighter.dmg, 24.7));
