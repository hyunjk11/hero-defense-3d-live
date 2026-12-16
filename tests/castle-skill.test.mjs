// 성 스킬: 일반 난이도에서도 켜지고 던전·헬·연습장에서는 꺼짐, 저장·서버와 무관
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../src/world/castle-skill.js', import.meta.url), 'utf8');
const usable = src.slice(src.indexOf('const usable'), src.indexOf('const alive'));
for (const off of ['STAGE.hell', 'STAGE.inferno', 'G.dungeon', 'G.spire', 'G.classic', 'G.practice', 'G.practiceSandbox'])
  assert.ok(usable.includes(`!${off}`), `${off} 에서는 꺼짐`);
assert.ok(!usable.includes('hard'), '난이도를 가리지 않음');
assert.ok(!/localStorage|Acc\.|fetch\(/.test(src), '저장·서버를 건드리지 않음');
for (const id of ['shell', 'bell', 'repair']) assert.match(src, new RegExp(`\\['${id}', '`));
assert.match(src, /G\.mWho = null;[\s\S]*G\.mWho = who;/, '피해 기록 주인을 되돌림');
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
assert.ok(main.includes('updCastleSkill(dt)'));
console.log('castle-skill: OK');
