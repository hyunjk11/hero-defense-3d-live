// 서윤 수인 각성 순간: 카메라가 서윤 쪽으로 확 당겨졌다 돌아옴 (실제 시간 기준 · PC·어플 공통)
// 카메라 값을 바꾸지 않고 그리기 직전에만 더했다가 바로 되돌린다 → 도중에 확대·회전해도 원래 시점이 어긋나지 않음.
import { cam } from './scene.js';
import { G } from '../core/state.js';
import { bossCamScale, bossZoomOn } from './boss-cam.js';

const IN = 0.16,
  HOLD = 0.34,
  OUT = 0.4,
  NEAR = 0.46; // 지금 거리의 46%까지
let st = null;
const ease = k => k * k * (3 - 2 * k);

export function startBeastCam(hero, form) {
  if (!bossZoomOn()) return; // 설정 "보스·변신 카메라 줌" 하나로 같이 켜고 끔
  st = { hero, form, t: 0 };
}
// main.js loop: updateCam() 바로 앞에서 부르고, 돌려받은 함수를 바로 뒤에 부름
export function beastCam(raw) {
  if (!st) return null;
  st.t += Math.min(raw, 0.1);
  const { hero, t } = st;
  if (!bossZoomOn() || t >= IN + HOLD + OUT || !hero.g?.parent || (G.phase !== 'build' && G.phase !== 'wave') || bossCamScale() !== 1) {
    st = null;
    return null;
  }
  const k = t < IN ? 1 - (1 - t / IN) ** 3 : t < IN + HOLD ? 1 : 1 - ease((t - IN - HOLD) / OUT),
    p = hero.g.position,
    { x, y, z } = cam.target,
    r = cam.r;
  cam.target.set(x + (p.x - x) * k, y + (p.y + 1.6 + (st.form?.hoverY?.() || 0) * 0.8 - y) * k, z + (p.z - z) * k);
  cam.r = r + (Math.min(r, Math.max(12, r * NEAR)) - r) * k;
  return () => {
    cam.target.set(x, y, z);
    cam.r = r;
  };
}
