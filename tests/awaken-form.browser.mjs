// 로컬 QA 전용 (?test=1 페이지 콘솔에서 import): 각성 변신 연출을 영웅·분기별로 직접 실행해 확인.
// 상태를 직접 주입하므로 정상 플레이·운영 검증으로 쓰지 않음. 저장은 건드리지 않음.
import { G } from '/src/core/state.js';
import { spawnHero } from '/src/heroes/hero.js';
import { castLegend, legendActive } from '/src/heroes/legend.js';
import { advOf, advModels } from '/src/data/advance.js';
import { ensureModels, heroAssets, MON_ASSETS, disposeHeroModel } from '/src/render/characters.js';
import { groundY } from '/src/monsters/ai.js';
import { removeEnemy } from '/src/monsters/enemy.js';
import { refreshHud } from '/src/ui/hud.js';
import { cam } from '/src/render/scene.js';
import { awakenFormState, AWAKEN_FORM } from '/src/render/awaken-form.js';

const guard = () => { if (!['localhost', '127.0.0.1'].includes(location.hostname)) throw Error('local QA only'); };
export const CASES = [['warrior', 'paladin'], ['warrior', 'berserk'], ['mage', 'frost'], ['mage', 'flame'], ['archer', 'hawk'], ['archer', 'wind'], ['fighter', 'dragon'], ['fighter', 'tiger'], ['gunner', 'duel'], ['gunner', 'thorn']];
export const errors = [];
addEventListener('error', e => errors.push(String(e.message)));
addEventListener('unhandledrejection', e => errors.push(String(e.reason?.stack || e.reason)));

export async function setup(h, b, { lv = 20, awakened = true } = {}) {
  guard(); if (G.phase === 'select') G.choose(h); G.setAutoSkill?.(false, true);
  for (const e of [...G.enemies]) removeEnemy(e); G.enemies.length = 0;
  for (const old of G.heroes) { old.hb?.dispose?.(); disposeHeroModel(old.ch); } G.heroes.length = 0;
  const adv = advOf(h, { b, n: 1 }); await ensureModels([...MON_ASSETS, ...heroAssets(h, true), ...advModels(adv)]);
  Object.assign(G, { screen: null, phase: 'build', growthEnabled: true, heroLevel: 50, perm: { hp: 0, atk: 0 }, equip: {}, legend: null, adv, heroTree: null, focus: 0, awakeningLevel: awakened ? lv : null, awakeningUseE: true });
  const hero = spawnHero(h); hero.g.position.set(0, groundY(0, 1), 1); hero.face = 0; hero.g.rotation.y = 0;
  document.querySelectorAll('#scr_town,#select,#scr_intro,#scr_menu,#scr_login,#statPanel').forEach(e => e.classList.add('hidden')); document.querySelector('#hud').classList.remove('hidden'); refreshHud();
  if (hero.awForm) await hero.awForm.ready;
  cam.target.set(0, 0, 2.5); cam.r = 14;
  return { h, b, adv: hero.adv?.k, form: awakenFormState(hero), e: legendActive()?.key, awakening: !!legendActive()?.awakening };
}
export function target(z = 5, x = 0) { const e = G.spawnEnemy('grunt', 1, { x, z, tile: G.toTile(x, z) }); e.g.position.y = groundY(x, z); e.hp = e.max = 1e7; e.immT = 0; return e; }
export function cast(x = 0, z = 5) { G.hero.lcd = 0; G.hero.eCastT = 0; return castLegend(new G.THREE.Vector3(x, 0, z)); }
export const state = () => ({ ...awakenFormState(G.hero), busy: G.hero.awForm?.f?.busy?.(), heroHidden: G.hero.ch.root.visible === false || !G.hero.ch.g.children.some(o => o.visible && o.isObject3D && o !== G.hero.ch.ring && o.name !== 'awakening-aura'), formInScene: !!G.hero.awForm?.f?.root.parent, errors: [...errors] });
export { AWAKEN_FORM };
