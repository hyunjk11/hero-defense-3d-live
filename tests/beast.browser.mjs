// 로컬 QA 전용 (?test=1 콘솔에서 import): 서윤 수인 각성을 시간 순서로 찍어 한 화면에 모아 보여 줌. 저장은 건드리지 않음.
//   const B = await import('/tests/beast.browser.mjs'); await B.ready('tiger'); B.change(); / B.walk(); / B.fight(); / B.special();
import * as M from '/tests/motion-audit.browser.mjs';
import { T as TILE, toTile } from '/src/core/grid.js';
import { tileAt } from '/src/world/terrain.js';
const { G, S } = M;
export { M, G, S };
export let cells = [];
// 실제 화면(블룸 포함)을 한 칸으로 담음
export function snap(label, { r = 12, phi = 0.95, th = 0, y = 1.4, x = 0, hide = true } = {}) {
  const p = G.hero.g.position,
    { cam } = S,
    sh = G.shake,
    keep = [cam.r, cam.phi, cam.theta, cam.target.clone()];
  cam.r = r;
  cam.phi = phi;
  cam.theta = th;
  cam.target.set(p.x + x, p.y + y, p.z);
  G.shake = 0;
  S.updateCam();
  G.shake = sh;
  if (hide) for (const o of decor) o.visible = false;
  S.composer.render();
  for (const o of decor) o.visible = true;
  [cam.r, cam.phi, cam.theta] = keep;
  cam.target.copy(keep[3]);
  const cv = S.renderer.domElement,
    W = cv.width,
    H = cv.height,
    c = document.createElement('canvas'),
    w = Math.min(W, H * 1.15);
  c.width = 640;
  c.height = (640 * H) / w;
  const g = c.getContext('2d');
  g.drawImage(cv, (W - w) / 2, 0, w, H, 0, 0, c.width, c.height);
  g.fillStyle = '#000a';
  g.fillRect(0, 0, c.width, 26);
  g.fillStyle = '#fff';
  g.font = '18px sans-serif';
  g.fillText(label, 4, 19);
  cells.push(c);
}
let decor = [];
export async function ready(branch, o = {}) {
  G.manual = true;
  const r = await M.hero('fighter', branch, { awakened: true, ...o });
  for (let x = -20; x <= 20; x += 2)
    for (let z = -7; z <= 7; z += 2) {
      const [c, rr] = toTile(x, z),
        t = tileAt(c, rr);
      if (t) Object.assign(t, { t: TILE.GRASS, tower: null, bar: null });
    }
  return r;
}
export const setDecor = list => (decor = list);
export function foes(list) {
  M.clear();
  const p = G.hero.g.position;
  for (const [dx, dz] of list) {
    const e = M.Q.target(p.z + dz, p.x + dx);
    e.pin = e.g.position.clone();
  }
}
export function fr(n, h = 1 / 60) {
  for (let i = 0; i < n; i++) {
    G.sim(h, h * 1.5);
    for (const e of G.enemies) if (e.pin) e.g.position.x = e.pin.x, e.g.position.z = e.pin.z;
  }
}
export function strip(steps, view, act, cols = 4) {
  cells = [];
  act?.();
  for (const n of steps) {
    fr(n);
    const f = G.hero.awForm.f;
    snap(`+${n} ${f?.busy() ? '동작' : '-'} 떠있음 ${f?.hoverY().toFixed(1)}`, view);
  }
  M.show(cells, cols);
  return JSON.stringify([M.Q.errors, f0()]);
}
const f0 = () => ({ ...M.Q.state(), ...G.hero.awForm.f.dbg.state });
export const change = (view, steps = [4, 4, 6, 10, 12, 10]) => strip(steps, view, () => M.e(), 3);
