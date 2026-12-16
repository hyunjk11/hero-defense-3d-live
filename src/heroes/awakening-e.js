import { grantEShield } from '../data/hero-e.js';
import { awakeningSkillName, validAwakeningLevel } from '../data/awakening.js';
export const AWAKENING_SHARE_RADIUS = 7,
  AWAKENING_CAT_LIMIT = 8,
  AWAKENING_FORM_CD_MUL = 3; // 변신 쿨타임 = 기본 E 쿨타임의 3배 고정. E 공격 쿨은 따로 (render/awaken-form.js)
// 분기별 각성 E: 원래 E 를 한 단계 강하게 (모양은 같은 E 그대로)
const AWAKENED_E = {
  dragon: () => ({ width: 1.65 }),
  thorn: () => ({ priorityDamage: 1.35 }),
  berserk: s => ({ ticks: s.ticks + 1, radius: (s.radius || 1) * 1.15 }), // 혈마 난무: 3연격 · 범위 +15%
  flame: s => ({ radius: (s.radius || 1) * 1.25, mul: s.mul * 1.15 }), // 겁화 강림: 범위 +25% · 피해 +15%
  tiger: s => ({ ticks: s.ticks + 1, knockBase: (s.knockBase || 0) * 1.3 }), // 백호 난무: 4연격 · 밀치기 +30%
  duel: s => ({ ticks: s.ticks + 3, radius: (s.radius || 1) * 1.15 }), // 장미 폭풍: 꽃잎 9회 · 범위 +15%
  hawk: s => ({ mul: s.mul * 1.3, width: s.width * 1.6 }), // 천공의 심판: 피해 +30% · 판정 폭 +60%
  wind: s => ({ mul: s.mul * 1.3, width: s.width * 1.4 }), // 폭풍 질풍시: 피해 +30% · 폭 +40% (거리 = 영웅 사거리)
};
export function awakeningESpec(hero, skill) {
  if (!skill || !validAwakeningLevel(hero?.awakeningLevel) || hero.awakeningUseE === false) return skill;
  const n = awakeningSkillName(skill.h, skill.b);
  if (!n) return skill;
  return { ...skill, n, awakening: true, ...(AWAKENED_E[skill.b]?.(skill) || {}) };
}
export function nearestAwakeningAlly(caster, team, radius = AWAKENING_SHARE_RADIUS) {
  let chosen = null,
    best = Infinity;
  const p = caster.g.position;
  for (const ally of team) {
    if (ally === caster || !ally?.ch || !ally.g?.parent || !(ally.hp > 0) || ally.dead > 0) continue;
    const a = ally.g.position,
      d = (a.x - p.x) ** 2 + (a.z - p.z) ** 2;
    if (Number.isFinite(d) && d <= radius * radius && d < best) {
      best = d;
      chosen = ally;
    }
  }
  return chosen;
}
export function shareAwakeningShield(caster, team, skill, now) {
  const ally = nearestAwakeningAlly(caster, team);
  if (!ally) return null;
  const existing = ally.eShield;
  if (existing?.until > now && existing.value > 0) return null;
  return { ally, shield: grantEShield(ally, skill, now) };
}
export function awakeningCatHits(enemies, origin, dir, from, to, width, seen, limit) {
  if (limit <= 0) return [];
  const candidates = [];
  for (const e of enemies) {
    if (e.dead || e.dying !== undefined || seen.has(e) || e.state === 'spawn') continue;
    const dx = e.g.position.x - origin.x,
      dz = e.g.position.z - origin.z;
    const along = dx * dir.x + dz * dir.z,
      across = dx * dir.z - dz * dir.x;
    if (along >= from && along <= to && Math.abs(across) <= width) candidates.push({ e, along });
  }
  return candidates
    .sort((a, b) => a.along - b.along)
    .slice(0, limit)
    .map(x => x.e);
}
