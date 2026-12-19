// Boss equipment is independent of chapter loot and retired unique items.
const names = {
  warrior: '모르비아의 장송검',
  archer: '모르비아의 혼백궁',
  mage: '모르비아의 영혼홀',
  gunner: '모르비아의 망령쌍총',
  fighter: '모르비아의 귀골권갑',
  armor: '모르비아의 장막갑주',
  acc: '모르비아의 왕관 목걸이',
};
export const MORVIA = {
  key: 'morvia',
  n: '모르비아',
  badge: '♛',
  color: '#b899e8',
  source: '던전 5층',
  grade: 3,
  chance: 0.3,
  names: Object.fromEntries(Object.entries(names).map(([k, n]) => [k, [null, null, null, n]])),
  accW: { skill: 4, cdr: 3 },
  subW: { hp: 3, skill: 4, cdr: 3 },
  bonuses: [
    { pieces: 2, stats: { hp: 8 } },
    { pieces: 3, stats: { skill: 12 } },
  ],
};
// 3세트 '별의 동행': 작은 별이 every 초마다 range 안의 가장 가까운 적을 bolt 배로 쏘고, gauge 번 맞히면 심연 유성(반경 radius, 최대 max 명에게 mul 배)
export const ABYSSAL_STAR = Object.freeze({ every: 1.2, bolt: 0.2, range: 7, gauge: 10, mul: 2, radius: 3, max: 5 });
export const ABYSSAL = {
  key: 'abyssal',
  n: '심연의 별',
  badge: '✦',
  color: '#79dbff',
  source: '던전 10층 클리어',
  grade: 4,
  names: Object.fromEntries(
    Object.entries({
      warrior: '심연별의 대검',
      archer: '심연별의 장궁',
      mage: '심연별의 성운봉',
      gunner: '심연별의 쌍성총',
      fighter: '심연별의 유성권갑',
      armor: '심연별의 성운갑',
      acc: '심연별의 공명석',
    }).map(([k, n]) => [k, [null, null, null, null, n]]),
  ),
  accW: { skill: 4, cdr: 3 },
  subW: { hp: 2, skill: 4, cdr: 3 },
  bonuses: [
    { pieces: 2, stats: { skill: 12 } },
    {
      pieces: 3,
      stats: {},
      effect: 'abyssalStar',
      desc: '별의 동행: 작은 별이 따라다니며 1.2초마다 가까운 적을 공격(공격력 20%). 10번 맞히면 심연 유성이 떨어져 반경 3의 적 최대 5명에게 공격력 200% 피해. 무기 전설 효과와 별도.',
    },
  ],
};
// 신화 장비 '구미호 천령' (2026-12-19): 진서윤(fighter) 전용. 안쪽 등급은 전설(4)과 같고, myth 표시로 '신화'라고 부른다.
// 주 능력치는 main 에 고정(굴리지 않음) · 같은 부위 신화를 재료로 초월(it.t 0..5, 단계마다 주 능력치 +20%).
// 얻는 길: 실비아 처치(아주 낮은 확률) · 실비아의 조각 교환 (account/myth.js)
export const GUMIHO_FX = Object.freeze({
  boss: 1.3, // 2세트: 보스에게 주는 피해
  taken: 0.9, // 2세트: 받는 피해
  boss2: 1.45, // 3초월 부위가 2개 이상이면 2세트 강화
  awCd: 0.8, // 3세트: 각성 변신 쿨타임
  mark: 3, // 3세트 백호권성: 표식 3번에 폭발
  burst: 1.0, // 폭발 = 그 타격의 100% 추가 피해
  splash: 0.5, // 주변(반경 r)에는 50%
  r: 2.5,
  pierce: 2, // 3세트 천기권사: 완전 충전 장풍이 처음 맞힌 2명을 한 번 더 · 약한 장풍은 뒤의 적 2명까지
  pr: 4,
  full: 1.5, // 세 부위 모두 5초월: 폭발·관통 피해 1.5배 + 오라
});
export const GUMIHO = {
  key: 'gumiho',
  n: '구미호 천령',
  badge: '❖',
  color: '#ff6fae',
  source: '실비아 처치 · 조각 교환',
  grade: 4,
  myth: true,
  hero: 'fighter',
  names: Object.fromEntries(
    Object.entries({ fighter: '구미호 천령 권갑', armor: '구미호 천령 도복', acc: '구미호 방울 목걸이' }).map(
      ([k, n]) => [k, [null, null, null, null, n]],
    ),
  ),
  main: { weapon: ['atk', 30], armor: ['hp', 40], acc: ['cdr', 15] },
  accW: { skill: 4, cdr: 3 },
  subW: { atk: 3, skill: 4, crit: 3 },
  bonuses: [
    {
      pieces: 2,
      stats: {},
      effect: 'gumiho2',
      desc: '보스에게 주는 피해 +30%, 받는 피해 −10%. 3초월 부위가 둘 이상이면 보스 피해 +45%.',
    },
    {
      pieces: 3,
      stats: {},
      effect: 'gumiho3',
      desc: '각성 변신 쿨타임 −20%. 백호권성: 타격마다 표식, 3번 쌓이면 터져 그 타격의 100% 추가 피해(주변 50%). 천기권사: 완전 충전 장풍이 처음 맞힌 적 2명을 한 번 더 타격, 약한 장풍은 뒤의 적 2명까지 더 맞힘. 세 부위 모두 5초월이면 추가 피해 1.5배 + 오라.',
    },
  ],
};
export const BOSS_SETS = { morvia: MORVIA, abyssal: ABYSSAL, gumiho: GUMIHO };
export const MYTH_T = 5; // 초월 최대 단계
export const isMyth = it => !!(it && BOSS_SETS[it.set]?.myth);
export function mythSpec(slot, set = 'gumiho') {
  const s = ['weapon', 'armor', 'acc'].includes(slot) ? slot : 'armor',
    S = BOSS_SETS[set];
  return { k: 'gear', s, g: S.grade, set: S.key, ...(s === 'weapon' ? { h: S.hero } : {}) };
}
export const MORVIA_HEROES = ['warrior', 'archer', 'mage', 'gunner', 'fighter'];
export function morviaSpec(slot, hero) {
  const s = ['weapon', 'armor', 'acc'].includes(slot) ? slot : 'armor';
  return {
    k: 'gear',
    s,
    g: MORVIA.grade,
    set: MORVIA.key,
    ...(s === 'weapon' ? { h: MORVIA_HEROES.includes(hero) ? hero : 'mage' } : {}),
  };
}
export function morviaRoll(hero, rnd = Math.random) {
  if (rnd() >= MORVIA.chance) return null;
  return morviaSpec(['weapon', 'armor', 'acc'][Math.min(2, Math.floor(rnd() * 3))], hero);
}
export function canDropMorvia({ dungeon, spire, floor, type, entry, over }) {
  return (
    !!dungeon &&
    !spire &&
    !over &&
    floor === 4 &&
    type === 'dg_lich' &&
    (entry?.mode === 'ranked' || entry?.mode === 'local')
  );
}
export const MORVIA_SHOP = [...MORVIA_HEROES, 'armor', 'acc'].map(row => {
  const s = row === 'armor' || row === 'acc' ? row : 'weapon',
    spec = morviaSpec(s, row);
  return {
    id: `dg_morvia_${row}`,
    price: s === 'weapon' ? 45 : s === 'armor' ? 40 : 35,
    n: names[row],
    icon: '♛',
    reward: { items: [spec] },
    desc: `영웅 · ${s === 'weapon' ? { warrior: '전사', archer: '궁수', mage: '마법사', gunner: '총사', fighter: '격투가' }[row] + ' 무기' : s === 'armor' ? '공용 방어구' : '공용 장신구'}`,
  };
});

// Ten-floor completion awards exactly one legendary piece; no chapter drop tables are changed.
export function abyssalSpec(slot, hero) {
  const s = ['weapon', 'armor', 'acc'].includes(slot) ? slot : 'armor';
  return {
    k: 'gear',
    s,
    g: ABYSSAL.grade,
    set: ABYSSAL.key,
    ...(s === 'weapon' ? { h: MORVIA_HEROES.includes(hero) ? hero : 'mage' } : {}),
  };
}
export function abyssalRoll(hero, rnd = Math.random) {
  return abyssalSpec(['weapon', 'armor', 'acc'][Math.max(0, Math.min(2, Math.floor(rnd() * 3)))], hero);
}
