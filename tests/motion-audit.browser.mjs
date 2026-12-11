// 로컬 QA 전용 (?test=1 콘솔에서 import): 영웅 동작을 순간별로 멈춰 확대 캡처해 한 화면에 모아 보여 줌.
// 몸·무기 겹침, 공격 방향, 타격 순간 확인용. 저장은 건드리지 않음.
import { G } from '/src/core/state.js';
import * as Q from '/tests/awaken-form.browser.mjs';
import * as S from '/src/render/scene.js';
import { castSkill } from '/src/heroes/skills.js';
import { removeEnemy } from '/src/monsters/enemy.js';
import { LSK } from '/src/account/equip.js';

let base = null; // 장면에 원래 있던 것(지형 등) → 캡처 때 숨김
export async function hero(h, b = null, { awakened = false, lsk = null } = {}) {
  const r = await Q.setup(h, b || undefined, { awakened });
  const sc = G.hero.g.parent; base = new Set(sc.children);
  if (lsk) { G.hero.lsk = lsk; LSK[lsk].chance = 1; LSK[lsk].icd = 0; }
  return r;
}
export function clear() { for (const e of [...G.enemies]) removeEnemy(e); G.enemies.length = 0; }
// 정면(+z) dist 거리에 표적 하나
export function foe(dist = 6, x = 0) { clear(); const p = G.hero.g.position; const e = Q.target(p.z + dist, p.x + x); e.pin = e.g.position.clone(); return e; }
// 표적은 제자리 고정 (걸어가면 영웅이 몸을 틀어 각도가 흔들림)
export function step(sec) { for (let t = 0; t < sec - 1e-6; t += .05) { G.sim(.05); for (const e of G.enemies) if (e.pin) e.g.position.x = e.pin.x, e.g.position.z = e.pin.z; } }
function hide(on) {
  const sc = G.hero.g.parent;
  for (const c of sc.children) { if ((!base.has(c) && !G.enemies.some(e => e.g === c)) || c === G.hero.g || c.isLight) continue; if (on) { c.userData._v = c.visible; c.visible = false; } else if (c.userData._v !== undefined) { c.visible = c.userData._v; delete c.userData._v; } }
}
const clipName = () => { const a = G.hero.ch.cur; return a ? a.getClip().name + ' ' + a.time.toFixed(2) : '-'; };
// 촬영: frames = [[시뮬 시간 간격, 라벨]...], views = 각도(영웅 정면 기준 라디안)
export async function film(act, { times = [0, .15, .3], views = [Math.PI / 2, 2.4], r = 7, y = 1.1, cols = 0, info } = {}) {
  const cv = S.renderer.domElement, W = cv.width, H = cv.height;
  const byView = views.map(() => []); let t = 0;
  if (act) act();
  for (const tt of times) {
    if (tt > t) { step(tt - t); t = tt; }
    G.shake = 0;
    hide(true);
    views.forEach((v, vi) => {
      const fw = G.hero.awForm?.on ? G.hero.awForm.f.root : G.hero.g; const p = fw.getWorldPosition(new G.THREE.Vector3());
      S.cam.r = r; S.cam.phi = 1.3; S.cam.theta = G.hero.g.rotation.y + v; S.cam.target.set(p.x, p.y + y, p.z); S.updateCam?.();
      S.renderer.render(S.scene, S.camera);
      const c = document.createElement('canvas'); c.width = W * .36; c.height = H * .6; const x = c.getContext('2d');
      x.drawImage(cv, W * .32, H * .15, W * .36, H * .6, 0, 0, c.width, c.height);
      x.fillStyle = '#000a'; x.fillRect(0, 0, c.width, 22); x.fillStyle = '#fff'; x.font = '15px sans-serif';
      x.fillText(`${tt.toFixed(2)}s · ${clipName()}${info ? ' · ' + info() : ''}`, 4, 16);
      byView[vi].push(c);
    });
    hide(false);
  }
  const cells = byView.flat(); show(cells, cols || times.length);
  return cells.length;
}
export function show(cells, cols = 3) {
  document.getElementById('maud')?.remove();
  const rows = Math.ceil(cells.length / cols), cw = cells[0].width, ch = cells[0].height;
  const big = document.createElement('canvas'); big.width = cw * cols; big.height = ch * rows; const x = big.getContext('2d');
  cells.forEach((c, i) => { x.drawImage(c, (i % cols) * cw, Math.floor(i / cols) * ch); x.strokeStyle = '#ff0'; x.strokeRect((i % cols) * cw, Math.floor(i / cols) * ch, cw, ch); });
  const img = new Image(); img.src = big.toDataURL(); img.id = 'maud';
  Object.assign(img.style, { position: 'fixed', left: 0, top: 0, width: '100vw', height: '100vh', objectFit: 'contain', background: '#222', zIndex: 99999 });
  document.body.appendChild(img);
}
export const unshow = () => document.getElementById('maud')?.remove();
export const q = () => { G.hero.skillCd = 0; const p = G.enemies[0]?.g.position || G.hero.g.position.clone().add(new G.THREE.Vector3(0, 0, 6)); return castSkill(p.clone()); };
export const e = () => { const p = G.enemies[0]?.g.position; return Q.cast(p ? p.x : 0, p ? p.z : 6); };
export { G, Q, S };
// 지금 자세를 views 각도로 찍어 캔버스 목록으로 돌려줌 (여러 자세를 모아 show 하는 용도)
export function shoot(views, label, { r = 5, y = 1.1, phi = 1.3, world = false } = {}) {
  const cv = S.renderer.domElement, W = cv.width, H = cv.height; G.shake = 0; hide(true);
  const out = views.map(v => {
    const fw = G.hero.awForm?.on ? G.hero.awForm.f.root : G.hero.g; const p = fw.getWorldPosition(new G.THREE.Vector3());
    S.cam.r = r; S.cam.phi = phi; S.cam.theta = (world ? 0 : G.hero.g.rotation.y) + v; S.cam.target.set(p.x, p.y + y, p.z); S.updateCam?.(); S.renderer.render(S.scene, S.camera);
    const c = document.createElement('canvas'); c.width = W * .36; c.height = H * .6; const x = c.getContext('2d');
    x.drawImage(cv, W * .32, H * .15, W * .36, H * .6, 0, 0, c.width, c.height);
    x.fillStyle = '#000a'; x.fillRect(0, 0, c.width, 22); x.fillStyle = '#fff'; x.font = '15px sans-serif'; x.fillText(label, 4, 16); return c;
  });
  hide(false); return out;
}
