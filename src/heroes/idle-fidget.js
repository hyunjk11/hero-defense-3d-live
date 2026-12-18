// 대기 딴짓 (졸기·긁적이기·흔들흔들 …) — 전투 영웅(hero.js)과 마을 영웅(ui/flow.js)이 같이 씀
// h = { ch, idleT, fidgetT, fidN, fidgetAt, dozeT, lookSeq } 상태를 담는 객체 (전투: 영웅, 마을: 모델에 붙인 작은 객체)
import { play } from '../render/characters.js';
export function idleAnim(h, dt, tgt) {
  if (tgt) {
    h.idleT = 0;
    h.fidgetT = 0;
    h.lookSeq = 0;
    h.dozeT = 0;
  } else if (h.fidgetT > 0) {
    h.fidgetT -= dt;
    return;
  }
  // 꾸벅 졸기: 2.6초짜리 끄덕임 두 번 — 1.9초 동안 스르르 숙였다가 화들짝 들고 제자리
  if (h.dozeT > 0) {
    h.dozeT -= dt;
    const u = (5.2 - h.dozeT) % 2.6;
    h.ch.nod = h.dozeT <= 0 ? 0 : u < 1.9 ? 0.52 * (u / 1.9) ** 2 : u < 2.1 ? -0.1 : 0;
  } else h.ch.nod = 0;
  if (h.lookSeq > 0) h.lookSeq -= dt;
  const F = h.ch.fidget;
  h.idleT = tgt ? 0 : (h.idleT || 0) + dt;
  if (F && F.length && h.idleT > (h.fidgetAt || 7)) {
    h.fidN = (h.fidN || 0) + 1;
    h.idleT = 0;
    h.fidgetAt = 9 + ((h.fidN * 5) % 7);
    const f = F[h.fidN % F.length];
    if (f === '@doze') {
      h.dozeT = 5.2;
      h.idleT = -5.2;
      play(h.ch, 'Idle', { fade: 0.25 });
      return;
    }
    const a = play(h.ch, f, { once: true, fade: 0.3 });
    if (a && a.getClip) {
      h.fidgetT = Math.max(0.5, a.getClip().duration - 0.3);
      return;
    }
  } else if (F && h.idleT > (h.fidgetAt || 7)) {
    h.fidN = (h.fidN || 0) + 1;
    h.idleT = 0;
    h.fidgetAt = 9 + ((h.fidN * 5) % 7);
    h.lookSeq = 3.3;
  } // 딴짓 클립이 없는 모델(서윤·소총 세라핌): 고개만 좌우로 두리번
  play(h.ch, 'Idle', { fade: 0.25 });
}
