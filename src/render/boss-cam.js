// 보스 등장·처치 카메라 (PC·어플 공통 · 설정 "보스·변신 카메라 줌"으로 켜고 끔, 기본 켜짐)
// 등장: 보스 쪽으로 다가갔다가 잠깐 머문 뒤 원래 자리로. 처치: 마지막 일격에 멈칫 → 느린 화면으로 쓰러지는 모습.
// 머무는 동안은 게임 시간을 늦춰서, 화면이 딴 데를 보는 사이 손해 보지 않게 한다. 피해·보상 등 수치는 건드리지 않음.
import { G } from '../core/state.js';
import { cam } from './scene.js';
import { mobileApp } from '../ui/mobile-mode.js';

const KEY = 'hd3d_live_bossZoom';
// 어플은 짧게 (원래 시점이 이미 가까워서 조금 더 다가감)
const SHOTS = mobileApp
  ? {
      intro: { in: 0.35, hold: 0.6, out: 0.4, slow: 0.25, near: 19 },
      kill: { in: 0.14, hold: 0.5, out: 0.4, slow: 0.2, near: 17, stop: 0.1 },
      fall: { in: 0.2, hold: 1.7, out: 0.5, slow: 0.2, near: 16, stop: 0.14, turn: 0.3 },
    }
  : {
      intro: { in: 0.45, hold: 1.05, out: 0.5, slow: 0.25, near: 26 },
      kill: { in: 0.16, hold: 0.62, out: 0.45, slow: 0.2, near: 24, stop: 0.12 },
      fall: { in: 0.22, hold: 2, out: 0.6, slow: 0.2, near: 19, stop: 0.16, turn: 0.4 },
    };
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
export const bossZoomOn = () => on && !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function restore() {
  cam.target.copy(st.from);
  cam.r = st.r;
  cam.phi = st.phi;
  cam.theta = st.theta;
}
// kind: intro 등장 · kill 보스 처치 · fall 장 보스 처치
export function bossShot(e, kind) {
  if (!bossZoomOn() || !e?.g || G.dungeon || G.practice || G.practiceSandbox || G.heroShot || G.phase !== 'wave')
    return false;
  if (st) {
    if (kind === 'intro' || st.kind === 'fall') return false;
    restore(); // 등장 연출 도중에 잡은 경우: 원래 시점에서 다시 시작
  }
  const { target, r, phi, theta } = cam;
  st = { e, kind, S: SHOTS[kind], t: 0, from: target.clone(), r, phi, theta, to: e.g.position.clone() };
  return true;
}
G.bossIntro = e => bossShot(e, 'intro');
// main.js loop: 게임 시간 배율
export const bossCamScale = () => {
  if (!st) return 1;
  const { S, t } = st;
  if (t < (S.stop || 0)) return 0.03;
  return t < S.in + S.hold ? S.slow : 1;
};
// main.js loop: 실제 시간(raw)으로 진행. 판이 끝나거나 화면이 바뀌면 즉시 원래대로.
export function updBossCam(raw) {
  if (!st) return;
  if (!bossZoomOn() || (G.phase !== 'wave' && G.phase !== 'build')) {
    restore();
    st = null;
    return;
  }
  const { S } = st;
  st.t += Math.min(raw, 0.1);
  if (st.e.g?.parent && !st.e.dead) st.to.copy(st.e.g.position); // 보스가 걸어가면 따라감
  const held = S.in + S.hold;
  const k = st.t < S.in ? ease(st.t / S.in) : st.t < held ? 1 : 1 - ease(Math.min(1, (st.t - held) / S.out));
  cam.target.set(
    st.from.x + (st.to.x - st.from.x) * k,
    st.from.y + (st.to.y + 1.5 - st.from.y) * k,
    st.from.z + (st.to.z - st.from.z) * k,
  );
  cam.r = st.r + (Math.min(st.r, S.near) - st.r) * k;
  if (S.turn) {
    cam.phi = st.phi + (Math.max(st.phi, 1.12) - st.phi) * k;
    cam.theta = st.theta + S.turn * (st.t / held) * k;
  }
  if (st.t >= held + S.out) {
    restore();
    st = null;
  }
}
// 설정 칸 (메뉴 stBossZoom · 전투 sndBossZoom — ui/settings.js 가 만든다)
// 이 파일은 변신 연출을 거쳐 설정 칸보다 먼저 읽히므로, main.js 가 칸이 만들어진 뒤에 부른다.
export function bindZoomOption() {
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
