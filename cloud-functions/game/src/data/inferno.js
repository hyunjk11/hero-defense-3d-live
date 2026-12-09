// 헬 모드 · 지옥의 계약 (2026-12-08)
// 하드 1~10장의 보스 스테이지를 더 강하게 다시 쓰고, 출정 전에 고른 계약(저주)의
// 업화 점수만큼 보상을 늘린다. 브라우저와 서버가 이 파일을 함께 쓴다.
import { HARD_CHAPTERS, HARD_STAGES, hardOpen, hardReward } from './hard.js';

export const INFERNO_VERSION = 1;
export const INFERNO_HP = 1.6, INFERNO_ATTACK = 1.15, PACT_MAX = 5;

export const PACTS = Object.freeze([
 Object.freeze({ id: 'armor', n: '철갑', icon: '🛡', d: '적이 받는 피해 -30%', heat: 3 }),
 Object.freeze({ id: 'haste', n: '질주', icon: '💨', d: '적 이동속도 +15%', heat: 2 }),
 Object.freeze({ id: 'famine', n: '기근', icon: '🍞', d: '시작 골드 -30%', heat: 1 }),
 Object.freeze({ id: 'regen', n: '재생', icon: '💚', d: '적이 초당 최대 체력의 1% 회복', heat: 3 }),
 Object.freeze({ id: 'horde', n: '증원', icon: '👥', d: '웨이브마다 일반 적 +25%', heat: 3 }),
 Object.freeze({ id: 'silence', n: '침묵', icon: '🔇', d: '영웅 스킬 재사용 대기 +40%', heat: 3 }),
 Object.freeze({ id: 'poverty', n: '빈곤', icon: '💸', d: '적 처치 골드 -25%', heat: 3 }),
 Object.freeze({ id: 'enrage', n: '광폭 보스', icon: '😡', d: '보스 체력 50% 아래에서 이동 1.5배·공격 2배', heat: 4 }),
]);
const PACT_IDS = new Set(PACTS.map(p => p.id));
export const pactOf = id => PACTS.find(p => p.id === id) || null;

// 계약 목록 검증: 알려진 id, 중복 없음, 최대 5개. 순서는 PACTS 순서로 맞춘다.
export function cleanPacts(list) {
 if (!Array.isArray(list) || list.length > PACT_MAX || list.some(id => typeof id !== 'string' || !PACT_IDS.has(id)) || new Set(list).size !== list.length) return null;
 return PACTS.map(p => p.id).filter(id => list.includes(id));
}
export const heatOf = pacts => (cleanPacts(pacts) || []).reduce((n, id) => n + pactOf(id).heat, 0);
// 승리하면 최소 ★1. 업화 6 이상 ★2, 10 이상 ★3.
export const infernoStars = (heat, win) => !win ? 0 : heat >= 10 ? 3 : heat >= 6 ? 2 : 1;
// 업화 1점마다 영혼석 +10%.
export const heatRewardMul = heat => 1 + 0.1 * Math.max(0, Math.min(30, heat | 0));

export const INFERNO_STAGES_LIST = HARD_CHAPTERS.map((c, j) => {
 const base = c.stages[c.stages.length - 1];
 return {
  ...base, id: 'inferno-' + (j + 1), no: '헬 ' + (j + 1), n: base.n, ch: j + 1, idx: j, last: true,
  hard: true, inferno: true, hardId: base.id, normalId: base.normalId,
  hp: Number((base.hp * INFERNO_HP).toFixed(3)), attackMul: Number((base.attackMul * INFERNO_ATTACK).toFixed(3)),
 };
});
export const INFERNO_STAGES = Object.fromEntries(INFERNO_STAGES_LIST.map(s => [s.id, s]));
export const INFERNO_CHAPTER = {
 id: 1, n: '헬 · 지옥의 계약', short: '지옥의 계약', color: '#ff5a3c', theme: 'volcano',
 bg: 'radial-gradient(ellipse at 50% 55%, #5a1f14, #2a0d09 60%, #140605)', stages: INFERNO_STAGES_LIST,
};

export const infernoOpen = save => hardOpen(save) && Number(save?.growth?.hard?.st?.['hard-10-6']) > 0;
export function cleanInferno(v) {
 const st = {}, best = {};
 for (const s of INFERNO_STAGES_LIST) {
  const n = v?.st?.[s.id], h = v?.best?.[s.id];
  if (Number.isInteger(n) && n >= 1 && n <= 3) st[s.id] = n;
  if (Number.isInteger(h) && h >= 0 && h <= 30) best[s.id] = h;
 }
 return { version: INFERNO_VERSION, st, best };
}
export function infernoUnlocked(save, id) {
 const i = INFERNO_STAGES_LIST.findIndex(s => s.id === id);
 if (i < 0 || !infernoOpen(save)) return false;
 const st = save.growth?.inferno?.st || {};
 return i === 0 || st[id] > 0 || st[INFERNO_STAGES_LIST[i - 1].id] > 0;
}
export const nextInferno = id => { const i = INFERNO_STAGES_LIST.findIndex(s => s.id === id); return i >= 0 ? INFERNO_STAGES_LIST[i + 1] || null : null; };

// 서버 보상: 같은 장 하드 보스의 보상 공식에 업화 배수를 곱한다 (영혼석만, 장비 상자 수는 그대로).
export function infernoReward(s, completed, win, first, hero, heat, random) {
 const r = hardReward(HARD_STAGES[s.hardId] || s, completed, win, first, hero, random);
 return { ...r, souls: Math.floor(r.souls * heatRewardMul(heat)) };
}

// 전투 쪽 효과 (순수 함수: 테스트 가능)
export function infernoEnemy(E, pacts) {
 const on = new Set(pacts || []);
 if (!on.size) return E;
 const out = { ...E };
 // 철갑: 방어력이 아니라 최종 피해 배율 — 방어 무시 공격·고정 방어 몬스터(골렘·보스 각성)에도 똑같이 적용 (2026-12-09)
 if (on.has('armor')) out.takenMul = (E.takenMul || 1) * 0.7;
 if (on.has('haste')) { out.spd = E.spd * 1.15; if (E.sprint) out.sprint = E.sprint * 1.15; }
 if (on.has('regen')) out.infernoRegen = 0.01;
 if (on.has('poverty') && E.gold) out.gold = Math.max(1, Math.round(E.gold * 0.75)); // 1G 적이 0G(-100%)가 되지 않게
 if (on.has('enrage') && E.boss) out.infernoEnrage = true;
 return out;
}
export const enragedEnemy = E => ({ ...E, spd: E.spd * 1.5, ...(E.sprint ? { sprint: E.sprint * 1.5 } : {}), dps: E.dps * 2, infernoEnrage: false, infernoEnraged: true });
export const startGoldMul = pacts => (pacts || []).includes('famine') ? 0.7 : 1;
export const skillCdMul = pacts => (pacts || []).includes('silence') ? 1.4 : 1;
// 증원: 보스·소환수를 뺀 일반 적의 25%를 대기열 뒤에 한 번 더 넣는다.
export function hordeQueue(q, pacts, isPlain) {
 if (!(pacts || []).includes('horde')) return q;
 const plain = q.filter(isPlain), extra = plain.filter((_, i) => i % 4 === 0);
 return [...q, ...extra];
}
