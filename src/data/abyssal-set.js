import { ABYSSAL_STAR } from './boss-sets.js';
// 심연의 별 3세트 '별의 동행': 따라다니는 작은 별이 혼자 쏘고, 맞힌 횟수가 차면 심연 유성을 떨어뜨린다.
// 영웅별 상태만 쓰고 난수는 쓰지 않는다. 돌려주는 값: null 또는 { bolt: 적, meteor: [적…] | null }
export const abyssalActive = hero =>
  !!hero?.equippedSets?.some(s => s.key === 'abyssal' && s.tiers?.some(t => t.pieces === 3 && t.active));
const valid = (e, now) => e && !e.dead && e.dying === undefined && !(e.immT > now);
export function abyssalStar(hero, enemies, now, dt) {
  if (!abyssalActive(hero) || hero.dead > 0) {
    if (hero) hero.abyssalState = null;
    return null;
  }
  const S = ABYSSAL_STAR,
    state = hero.abyssalState || (hero.abyssalState = { t: S.every, gauge: 0 });
  if (!Number.isFinite(now) || !(dt > 0)) return null;
  state.t = Math.max(0, state.t - dt);
  if (state.t > 0) return null;
  const pos = hero.g.position,
    d2 = (e, p) => (e.g.position.x - p.x) ** 2 + (e.g.position.z - p.z) ** 2;
  let bolt = null,
    best = S.range ** 2;
  for (const e of enemies) {
    if (!valid(e, now)) continue;
    const d = d2(e, pos);
    if (d <= best) {
      best = d;
      bolt = e;
    }
  }
  if (!bolt) return null;
  state.t = S.every;
  state.gauge = Math.min(S.gauge, state.gauge + 1);
  if (state.gauge < S.gauge) return { bolt, meteor: null };
  state.gauge = 0;
  const p = bolt.g.position,
    meteor = [
      bolt,
      ...enemies
        .filter(e => e !== bolt && valid(e, now) && d2(e, p) <= S.radius ** 2)
        .sort((a, b) => d2(a, p) - d2(b, p)),
    ].slice(0, S.max);
  return { bolt, meteor };
}
