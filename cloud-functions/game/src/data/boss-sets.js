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
export const BOSS_SETS = { morvia: MORVIA, abyssal: ABYSSAL };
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
