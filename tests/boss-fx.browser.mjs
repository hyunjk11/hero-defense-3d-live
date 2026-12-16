// 로컬 QA 전용 (?test=1 콘솔에서 import): 보스 등장·처치 연출을 순간별로 캡처해 한 화면에 모아 보여 줌. 저장은 건드리지 않음.
import { G } from '/src/core/state.js';
import * as S from '/src/render/scene.js';
export { STAGE } from '/src/core/grid.js';
import { bossCamScale, updBossCam } from '/src/render/boss-cam.js';
import { updBossKill } from '/src/render/boss-kill.js';
import { hitStopScale } from '/src/render/hit-feel.js';
import { show, unshow } from '/tests/motion-audit.browser.mjs';

export { unshow };
// 전투 준비: 영웅 고르고 타워 몇 개, 코어는 넉넉하게
export function ready(h = 'archer', towers = 12) {
  G.choose(h);
  G.manual = true;
  G.gold = 9e4;
  G.sim(0.5);
  let n = 0;
  for (let c = 6; c < 20 && n < towers; c += 2)
    for (let r = 3; r < 14 && n < towers; r += 2) if (G.build(c, r, ['arrow', 'magic', 'cannon'][n % 3])) n++;
  G.coreMax = G.coreHp = 9999;
  return n;
}
// 화면 한 장면 (main.js loop 와 같은 순서, raw = 실제 시간)
export function frame(raw = 1 / 30) {
  const dt = raw * hitStopScale(raw) * bossCamScale();
  G.sim(dt * 0.999, dt);
  updBossCam(raw);
  updBossKill(raw);
  S.updateCam();
}
export function play(sec, raw = 1 / 30) {
  for (let t = 0; t < sec - 1e-6; t += raw) frame(raw);
}
// w 웨이브에서 보스가 나와 sec 초 걸을 때까지
export function toBoss(w, type, sec = 6) {
  for (const e of [...G.enemies]) G.hurt(e, 1e9);
  G.wave = w - 1;
  G.phase = 'build';
  G.startWave();
  G.spawnQ.length = 0;
  G.spawnEnemy(type, 1, 0);
  const e = G.enemies.find(o => o.type === type);
  for (let t = 0; t < sec; t += 0.05) {
    e.hp = e.max;
    G.sim(0.05);
  }
  play(3);
  return e;
}
export function strip(times, cols = 4) {
  const cells = [],
    cv = S.renderer.domElement;
  let t = 0;
  for (const tt of times) {
    while (t < tt - 1e-6) {
      frame();
      t += 1 / 30;
    }
    S.composer.render();
    const c = document.createElement('canvas');
    c.width = 480;
    c.height = Math.round((480 * cv.height) / cv.width);
    const x = c.getContext('2d');
    x.drawImage(cv, 0, 0, c.width, c.height);
    x.fillStyle = '#fff';
    x.font = '16px sans-serif';
    x.fillText(tt.toFixed(2) + 's', 6, 18);
    cells.push(c);
  }
  show(cells, cols);
  return cells.length;
}
