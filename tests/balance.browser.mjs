// 로컬 QA 전용 (?test=1 콘솔에서 import): 같은 규칙으로 자동 플레이해 바꾸기 전·후 난이도를 비교한다. 저장은 건드리지 않음.
// const B = await import('/tests/balance.browser.mjs'); await B.run({ hero:'archer', k:1.5 })
import { G } from '/src/core/state.js';
import { STAGE } from '/src/core/grid.js';
import { setDmgCap } from '/src/render/vfx.js';

function seedRandom(seed) {
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function spots() {
  const [cc, rr] = G.CORE,
    path = [];
  for (const sp of G.SPAWNS) {
    let p = sp;
    const seen = new Set();
    while (p && !seen.has(p.join())) {
      seen.add(p.join());
      path.push(p);
      p = G.nextStep(...p);
    }
  }
  const out = [];
  for (let c = 0; c < G.GW; c++)
    for (let r = 0; r < G.GH; r++) {
      const d = Math.hypot(c - cc, r - rr);
      if (d < 1.5 || d > 7 || G.towers.some(t => Math.hypot(c - t.c, r - t.r) < 1.9)) continue;
      const cover = path.reduce((s, p) => s + (Math.hypot(c - p[0], r - p[1]) < 3.7 ? 1 : 0), 0);
      out.push([cover - d * 0.8, c, r]);
    }
  return out.sort((a, b) => b[0] - a[0]);
}
function shop() {
  for (const t of G.towers) {
    if (t.hp < t.max * 0.6) G.repairTower(t);
    if (t.branchPending) G.chooseBranch(t, { magic: 'frost', arrow: 'multi', cannon: 'blast' }[t.type]);
  }
  const n = G.towers.length;
  if (n < 3 || (n < 9 && G.gold > 170)) {
    const type = ['arrow', 'magic', 'cannon'][n % 3];
    for (const [, c, r] of spots()) if (G.build(c, r, type)) break;
  }
  for (const t of [...G.towers].sort((a, b) => a.lvl - b.lvl)) if (t.lvl < 5 && G.gold > 130) G.upgradeTower(t);
}
// k: 성장한 영웅·타워를 흉내 (적 체력을 1/k 로) · on: 웨이브 시작 직후 훅
export async function run({ hero = 'archer', k = 1, seed = 1, on = null, card = null, core = 0 } = {}) {
  seedRandom(seed);
  setDmgCap(-1);
  G.choose(hero);
  G.manual = true;
  G.pauseRender = true;
  G.setAutoSkill?.(true, true);
  G.sim(0.5);
  const log = [];
  if (core) G.coreHp = G.coreMax = core; // 끝까지 돌려 새어 나간 양만 잴 때
  const max = G.coreHp,
    bosses = new Map(); // 보스별 마지막 체력 비율 (코어에 닿으면 남은 만큼)
  while (G.phase !== 'over' && G.wave < STAGE.waves) {
    for (let i = 0; i < 4; i++) shop();
    if (card === -1 && G.advState?.()) {
      // 카드 없이 (카드 하나의 효과만 잴 때)
      G.advState().pending = null;
      G.advChoosing = false;
      document.getElementById('advCards')?.remove();
    } else document.querySelector(typeof card === 'string' ? card : `#advCards [data-i="${card ?? 0}"]`)?.click();
    G.startWave();
    G.hpMul /= k;
    (on || window.balHook)?.(G);
    const c0 = G.coreHp,
      t0 = G.t;
    for (let t = 0; t < 400 && G.phase === 'wave'; t += 0.1) {
      G.sim(0.1, 0.05);
      for (const e of G.enemies) if (e.E.boss) bosses.set(e, e.dead && e.hp <= 0 ? 0 : Math.max(0, e.hp / e.max));
      if (t % 5 < 0.1) shop();
    }
    log.push([G.wave, +(G.t - t0).toFixed(0), c0 - G.coreHp]);
    if (G.phase === 'wave') break;
    await new Promise(r => setTimeout(r, 0));
  }
  return { id: STAGE.no, hero, k, core: G.coreHp, max, wave: G.wave, of: STAGE.waves, log, casts: G.stats.castleCasts || 0, bossLeft: [...bosses.values()].map(v => +v.toFixed(2)) };
}
