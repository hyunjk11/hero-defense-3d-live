// 보스 등장 연출 (PC 전용 · 설정 "보스 등장 시 카메라 줌인"으로 켜고 끔, 기본 켜짐)
// 보스가 나타나면 카메라가 보스 쪽으로 다가갔다가(0.45초) 잠깐 머문 뒤(1.05초) 원래 자리로 돌아온다(0.5초).
// 다가가 머무는 동안은 게임 시간을 1/4로 늦춰서, 화면이 딴 데를 보는 사이 손해 보지 않게 한다. 피해·보상 등 수치는 건드리지 않음.
import { G } from '../core/state.js';
import { cam } from './scene.js';
import { mobileApp } from '../ui/mobile-mode.js';

const KEY = 'hd3d_live_bossZoom',
  IN = 0.45,
  HOLD = 1.05,
  OUT = 0.5,
  SLOW = 0.25,
  NEAR = 26;
const read = () => {
  try {
    return localStorage.getItem(KEY) !== '0';
  } catch {
    return true;
  }
};
let on = read(),
  st = null;
const ease = k => k * k * (3 - 2 * k);
export const bossZoomOn = () => on && !mobileApp;

function bossIntro(e) {
  if (!bossZoomOn() || st || !e?.g || G.dungeon || G.practice || G.practiceSandbox || G.heroShot || G.phase !== 'wave')
    return;
  st = { e, t: 0, from: cam.target.clone(), r: cam.r, to: e.g.position.clone() };
}
G.bossIntro = bossIntro;
// main.js loop: 게임 시간 배율
export const bossCamScale = () => (st && st.t < IN + HOLD ? SLOW : 1);
// main.js loop: 실제 시간(raw)으로 진행. 판이 끝나거나 화면이 바뀌면 즉시 원래대로.
export function updBossCam(raw) {
  if (!st) return;
  if (G.phase !== 'wave' && G.phase !== 'build') {
    cam.target.copy(st.from);
    cam.r = st.r;
    st = null;
    return;
  }
  st.t += Math.min(raw, 0.1);
  if (st.e.g?.parent && !st.e.dead) st.to.copy(st.e.g.position); // 보스가 걸어가면 따라감
  const k = st.t < IN ? ease(st.t / IN) : st.t < IN + HOLD ? 1 : 1 - ease(Math.min(1, (st.t - IN - HOLD) / OUT));
  cam.target.set(
    st.from.x + (st.to.x - st.from.x) * k,
    st.from.y + (st.to.y + 1.5 - st.from.y) * k,
    st.from.z + (st.to.z - st.from.z) * k,
  );
  cam.r = st.r + (Math.min(st.r, NEAR) - st.r) * k;
  if (st.t >= IN + HOLD + OUT) {
    cam.target.copy(st.from);
    cam.r = st.r;
    st = null;
  }
}
// 설정 칸 (메뉴 stBossZoom · 전투 sndBossZoom — ui/settings.js 가 만든다)
if (typeof document !== 'undefined') {
  const boxes = ['stBossZoom', 'sndBossZoom'].map(id => document.getElementById(id)).filter(Boolean);
  const sync = () => {
    for (const b of boxes) b.checked = on;
  };
  for (const b of boxes)
    b.addEventListener('change', () => {
      on = b.checked;
      try {
        localStorage.setItem(KEY, on ? '1' : '0');
      } catch {
        /* 이번 실행에만 적용 */
      }
      sync();
    });
  sync();
}
