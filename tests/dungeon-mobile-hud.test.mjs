// 던전 폰 화면: 위아래 한 줄씩만 쓰고 전장은 비운다 (2026-12-18)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const css = read('mobile-battle.css');
const hud = read('src/ui/dungeonhud.js');

test('폰에서만 영웅·합동·자동을 한 줄로 묶고 카메라 버튼을 접는다', () => {
  assert.match(hud, /if \(mobileApp\) arrangeMobile\(\);/);
  assert.match(hud, /dock\.append\(\$\('dgBar'\), \$\('dgJoint'\), \$\('dgAuto'\)\)/);
  assert.match(css, /\.mobileBattle\.dungeonRun:not\(\.dgCamOpen\) #hud #camTop\{display:none\}/);
});
test('귀환 버튼은 메뉴 안에 있고 설정 탭에서 보인다', () => {
  assert.match(hud, /shelf\.append\(\$\('dgGiveUp'\)\)/);
  assert.match(css, /\[data-tab="set"\]>#dgGiveUp\.dgGiveUp\{display:flex!important/);
});
test('던전 전용 규칙은 일반 스테이지에 새지 않는다', () => {
  assert.match(css, /body\.mobileBattle:not\(\.dungeonRun\) :is\(#dgCamBtn,#dgDock\)\{display:none\}/);
});
