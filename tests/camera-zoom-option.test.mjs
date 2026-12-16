// 설정 "보스·변신 카메라 줌" 하나가 보스와 각성 변신 줌을 같이 켜고 끈다 (2026-12-16)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('줌 연출은 모두 bossZoomOn 을 본다', () => {
  const boss = read('src/render/boss-cam.js'),
    beast = read('src/render/beast-cam.js');
  assert.match(beast, /startBeastCam\([^)]*\) \{\s+if \(!bossZoomOn\(\)\) return;/);
  assert.match(beast, /if \(!bossZoomOn\(\) \|\| t >=/);
  assert.match(boss, /if \(!bossZoomOn\(\) \|\| !e\?\.g/);
});
test('설정 칸이 만들어진 뒤에 연결한다', () => {
  assert.match(read('src/main.js'), /\nbindZoomOption\(\);/);
  assert.match(read('src/render/boss-cam.js'), /export function bindZoomOption\(\)/);
});
test('설정 칸은 하나뿐이다', () => {
  assert.equal(read('src/ui/settings.js').match(/카메라 줌/g).length, 1);
});
