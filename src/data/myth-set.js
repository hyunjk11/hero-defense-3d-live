// 신화 세트 '구미호 천령'의 전투 효과 판정 (난수 없음). 출정 순간의 장착 장비로 한 번 계산해 hero.myth 에 둔다.
import { GUMIHO_FX, MYTH_T } from './boss-sets.js';
export function gumihoState(items) {
  const worn = (items || []).filter(it => it && it.set === 'gumiho'),
    n = worn.length;
  if (n < 2) return null;
  const hi = worn.filter(it => (it.t || 0) >= 3).length,
    full = n >= 3 && worn.every(it => (it.t || 0) >= MYTH_T);
  return {
    n,
    boss: hi >= 2 ? GUMIHO_FX.boss2 : GUMIHO_FX.boss,
    taken: GUMIHO_FX.taken,
    three: n >= 3,
    awCd: n >= 3 ? GUMIHO_FX.awCd : 1,
    full,
    k: full ? GUMIHO_FX.full : 1,
  };
}
// 부위별 전용 스킬용: 장착한 신화 부위와 초월 단계 (한 부위만 껴도 있다). 없으면 null
export function gumihoGear(items) {
  const out = {};
  for (const it of items || []) if (it && it.set === 'gumiho') out[it.s] = { t: it.t || 0 };
  return Object.keys(out).length ? out : null;
}
// 백호권성 표식: 같은 적을 mark 번째 맞힐 때마다 true
export function gumihoMark(hero, e) {
  if (!hero?.myth?.three || hero.adv?.k !== 'tiger' || !e || e.dead) return false;
  e.gmk = (e.gmk || 0) + 1;
  if (e.gmk < GUMIHO_FX.mark) return false;
  e.gmk = 0;
  return true;
}
