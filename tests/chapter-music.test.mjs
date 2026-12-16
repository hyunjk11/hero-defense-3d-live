// 장별 전투곡·장 보스곡 (2026-12-16)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { STAGES, HARD_STAGES, INFERNO_STAGES } from '../src/data/stages.js';
const url = p => new URL('../' + p, import.meta.url);

test('장마다 전투곡과 보스곡 파일이 있고 크기가 과하지 않다', () => {
  for (let ch = 1; ch <= 10; ch++)
    for (const f of [`ch${ch}`, `ch${ch}_boss`]) {
      const size = fs.statSync(url(`audio/bgm/${f}.mp3`)).size;
      assert.ok(size > 500_000 && size < 1_600_000, f + ' ' + size);
    }
});
test('모든 스테이지는 1~10장에 속해 제 곡을 찾는다', () => {
  for (const s of [...Object.values(STAGES), ...Object.values(HARD_STAGES), ...Object.values(INFERNO_STAGES)])
    assert.ok(s.ch >= 1 && s.ch <= 10, s.id);
});
test('출처 문서가 생성곡을 설명한다', () => {
  assert.match(fs.readFileSync(url('audio/bgm/CREDITS.md'), 'utf8'), /lyria-4/);
});
