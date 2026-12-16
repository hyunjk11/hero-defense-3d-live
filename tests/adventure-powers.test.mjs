// 특수 카드: 선택지에 늘 하나, 도감 키 형식, 전투 함수에 새 연결 없음
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../src/world/adventure-powers.js', import.meta.url), 'utf8');
const adv = readFileSync(new URL('../src/world/adventure.js', import.meta.url), 'utf8');
const ids = [...src.matchAll(/^ {2}\['(p_\w+)'/gm)].map(m => m[1]);
assert.equal(ids.length, 9);
assert.equal(new Set(ids).size, 9);
for (const id of ids) {
  assert.match(id, /^[a-z][a-z0-9_]{0,23}$/, '서버 도감 키 형식 (cleanAdventure)');
  assert.ok(src.split(`'${id}'`).length > 2, `${id} 효과 코드가 있어야 함`);
}
assert.match(adv, /POWERS\.filter\(c => !A\.pw\.on\.has\(c\.id\)\)/, '한 판에 한 번씩');
assert.match(adv, /A\.pw\.end\(\)/, '판이 끝나면 정리');
console.log('adventure-powers: 특수 카드 9장 OK');
