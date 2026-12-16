// 주제 웨이브 (2026-12-16): 일반 난이도 4·8·12웨이브는 한 가지 성격의 적이 몰려온다. 순수 로직 (게임 난수를 쓰지 않음)
// w: 주제에 맞는 종류의 가중치 배수 · o: 나머지 · count: 마릿수 · gap: 등장 간격 · k: 전체 체력 합 (1 = 원래 웨이브와 같음)
export const WAVE_THEMES = {
  rush: { icon: '💨', n: '질주', desc: '빠른 적이 몰려와요', w: 7, o: 0.3, count: 1, gap: 0.8, k: 0.95, col: 0xffb04a },
  horde: { icon: '🐾', n: '물량', desc: '약한 적이 떼로 몰려와요', w: 7, o: 0.2, count: 1.5, gap: 0.55, k: 1, col: 0x9adf5a },
  iron: { icon: '🛡', n: '철벽', desc: '크고 단단한 적이 와요', w: 7, o: 0.3, count: 0.6, gap: 1.5, k: 1, col: 0x8aa4d8 },
  sky: {
    icon: '🦇',
    n: '공습',
    desc: '비행 적이 많아요 · 대포는 못 맞혀요',
    short: '비행 적이 많아요',
    w: 9,
    o: 0.35,
    count: 0.9,
    gap: 1,
    k: 0.9,
    col: 0xb08aff,
  },
};
const ORDER = ['rush', 'iron', 'horde', 'sky'];
const mean = (pool, f) => pool.reduce((a, p) => a + p[1] * f(p[0]), 0) / pool.reduce((a, p) => a + p[1], 0);
const packOf = E => E.pack || 1;
const bulk = E => E.hp / (1 - (E.armor || 0));

function matcher(id, pool, types) {
  const hp = mean(pool, t => bulk(types[t])),
    spd = mean(pool, t => types[t].spd);
  return {
    rush: t => types[t].spd >= spd * 1.18 && !types[t].fly,
    horde: t => bulk(types[t]) <= hp * 0.72 && !types[t].fly,
    iron: t => bulk(types[t]) >= hp * 1.35,
    sky: t => !!types[t].fly,
  }[id];
}
// 첫 스테이지(1-1)는 8웨이브부터
export const themedWave = (stage, n) =>
  !!stage &&
  !stage.hard &&
  !stage.hell &&
  !stage.inferno &&
  n >= (stage.ch === 1 && !stage.idx ? 8 : 4) &&
  n % 4 === 0 &&
  n % 5 !== 0 &&
  n < stage.waves;
// 이 웨이브의 주제. 맞는 종류가 아직 안 열렸으면 다음 주제로 넘어간다
export function themeOf(stage, n, pool, types) {
  if (!themedWave(stage, n) || !pool.length) return null;
  const from = stage.ch + (stage.idx || 0) + n / 4;
  for (let i = 0; i < ORDER.length; i++) {
    const id = ORDER[(from + i) % ORDER.length];
    const hit = pool.filter(p => matcher(id, pool, types)(p[0]));
    if (hit.length && hit.length < pool.length) return id;
  }
  return null;
}
export function themePool(id, pool, types) {
  if (!id) return pool;
  const T = WAVE_THEMES[id],
    fit = matcher(id, pool, types);
  return pool.map(([t, w]) => [t, w * (fit(t) ? T.w : T.o)]);
}
// 마릿수·종류가 바뀐 만큼 적 체력을 되돌리는 배수 → 웨이브 전체 체력 합은 원래와 같음 (× k)
export function themeHpK(id, pool, types) {
  if (!id) return 1;
  // 무리는 한 번 뽑힐 때 pack 마리 → 마리당 평균 체력
  const per = p => mean(p, t => bulk(types[t]) * packOf(types[t])) / mean(p, t => packOf(types[t]));
  const T = WAVE_THEMES[id],
    k = (per(pool) / (per(themePool(id, pool, types)) * T.count)) * T.k;
  return Math.max(0.45, Math.min(2.5, k));
}
