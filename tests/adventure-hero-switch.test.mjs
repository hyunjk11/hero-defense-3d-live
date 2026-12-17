// 하드 2인 파티: 조종 영웅을 바꿔도 모험 카드·강화·물체가 남아야 함 (2026-12-17 버그)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = f => readFileSync(new URL('../src/world/' + f, import.meta.url), 'utf8');
const cond = read('adventure.js').match(/if \((!A \|\| .*G\.wave < A\.wave)\) \{/)?.[1];
assert.ok(cond, '새 판 판정');
const isNew = new Function('A', 'G', 'hero', `return ${cond}`);
const a = {},
  b = {},
  c = {},
  A = { heroRef: a, wave: 5 };
assert.equal(isNew(A, { heroes: [a, b], wave: 5 }, a), false, '그대로');
assert.equal(isNew(A, { heroes: [a, b], wave: 5 }, b), false, '영웅 교체는 같은 판');
assert.equal(isNew(A, { heroes: [c], wave: 5 }, c), true, '새로 출격하면 새 판');
assert.equal(isNew(A, { heroes: [a, b], wave: 0 }, a), true, '웨이브가 되돌아가면 새 판');
assert.equal(isNew(null, { heroes: [a], wave: 0 }, a), true);
assert.match(
  read('adventure-powers.js'),
  /if \(who !== hero\) \{\s+who = hero;\s+hp = null;\s+skillCd = hero\.skillCd/,
  '카드 기준값도 새 영웅으로',
);
console.log('adventure-hero-switch: OK');
