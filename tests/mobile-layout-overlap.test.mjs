// 폰 전투 화면: 펼친 정보 줄과 도감 알약, 자동 시작 카운트다운과 성 스킬 버튼이 겹치지 않게 (2026-12-16)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('도감 알약과 보스 체력바는 정보 줄의 실제 높이 아래에 놓인다', () => {
  assert.match(read('mobile-battle.css'), /#advChip\{[^}]*var\(--top-h,30px\)/);
  assert.match(read('mobile-app.css'), /#bossHud\{[^}]*var\(--top-h,30px\)/);
  assert.match(read('src/ui/mobile-controls.js'), /setProperty\('--top-h'/);
});
test('카운트다운이 나와도 웨이브 버튼 폭은 그대로다', () => {
  assert.match(read('mobile-battle.css'), /#startWave\[data-auto\]\{[^}]*width:48px/);
});
