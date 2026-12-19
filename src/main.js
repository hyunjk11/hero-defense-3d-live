import { tickHellFront } from './world/hell-front.js';
import { updateAwakeningAura } from './render/awakening-aura.js';
import { updateAwakenForms } from './render/awaken-form.js';
import { updateHitFeel, hitStopScale, updateCombatHud } from './render/hit-feel.js';
import { updateMachineDeco } from './render/machine-environment.js';
import { updateStormDeco } from './render/storm-environment.js';
import './ui/saveconflict.js';
import './ui/settings.js'; // Q-11b 설정 칸 DOM (다른 UI 모듈보다 먼저)
import { beastCam } from './render/beast-cam.js';
import { updBossKill } from './render/boss-kill.js'; import { bossCamScale, updBossCam, bindZoomOption } from './render/boss-cam.js';
import { updatePractice, practiceSpawnAllowed } from './ui/practice.js';
import { initQFeedback, updateQFeedback } from './render/q-feedback.js';
import { updateHardParty } from './heroes/hard-party.js';
import { updatePracticeParty } from './heroes/practice-party.js';
import { updatePracticeMeter } from './ui/practice-meter.js';
import { Snd } from './audio/audio.js';
import * as THREE from 'three';
import { $, rand, rnd } from './core/util.js';
import { CORE, GH, GW, SPAWN, SPAWNS, STAGE, PRACTICE_SANDBOX, T, tileX, tileZ, toTile } from './core/grid.js';
import { BLK } from './data/terrain.js';
import { startWarp } from './heroes/hero.js';
import { updPreview } from './ui/preview.js';
import { startFlow, updFlow } from './ui/flow.js';
import { updWaveMood } from './render/wave-mood.js';
import { updCastleSkill } from './world/castle-skill.js';
import { updAdventure } from './world/adventure.js';
import './render/real-arrow.js';
import './ui/touch.js';
import { towerXp, chooseBranch } from './world/growth.js';
import * as GROW from './data/growth.js';
import { QS } from './core/util.js';
import { onMove as _onMove, buildReason as _buildReason, setTool as _setTool } from './ui/input.js';
import { camera as _camera } from './render/scene.js';
import { CLASSES, VISIBLE_HEROES, isHidden } from './data/heroes.js';
import { ETYPES } from './data/monsters.js';
import { TOWERS } from './data/towers.js';
import { G, runTimer } from './core/state.js';
import { renderer, DAY, NIGHT, LIGHT, bloom, cam, composer, hemi, moon, scene, skyU, sun, updateCam } from './render/scene.js';
import { P, PB, emit, stars, updCoins, updDebris, updFx, updParticles } from './render/vfx.js';
import { BARS, updBars } from './render/hpbars.js';
import { GL, ASSETS, MON_ASSETS, heroAssets, loadAssets, loadBackground, makeEnemyModel, play } from './render/characters.js';
import { load as accLoad, A as accountState, autoLogin as accAutoLogin } from './account/account.js';
import { carve, damageTile, buildCore, buildPortal, coreLight, coreRings, crystal, genMap, initTerrainColors, portal, portalDisk, portalLight, refreshAll, refreshTile, tileAt } from './world/terrain.js';
import { computeDist, enterCost, field, fieldInfo, nextStep, pathStats } from './world/pathfinding.js';
import { updRoute } from './render/route.js';
import { updLoot } from './render/loot.js';
import { damageTower, repairAll, repairTower, sellTower, updTowers, upgradeTower } from './world/towers.js';
import { updProjs } from './combat/projectiles.js';
import { hurt, spawnEnemy } from './monsters/enemy.js';
import { separate, updEnemies, updLod, groundY } from './monsters/ai.js';
import { Q } from './render/quality.js';
import './ui/gfx.js';
import './ui/speed.js';
import './ui/mobile-town.js'; // 어플 마을 버튼 줄의 '더보기'
import { startTouchControls } from './ui/mobile-controls.js';
import { mobileApp, pauseOnHide } from './ui/mobile-mode.js';
import { updAutoWave } from './ui/autowave.js'; // Q-13 다음 웨이브 자동 시작 (설정, 기본 off)
import { updateStageRepeat, stageManualOverride } from './ui/stage-repeat.js';
import { updAutoSkill } from './heroes/autoskill.js'; // ⚡ 스킬 자동 사용 (설정, 기본 off)
import './ui/help.js'; // Q-3 단축키 안내 (H/?)
import { createHeroRange } from './render/hero-range.js';
import { hero, stat, heroDamage, heroGoTo, updHero, updParty } from './heroes/hero.js';
import { castSkill } from './heroes/skills.js';
import { castLegend, updLegend, updateGearArtillery } from './heroes/legend.js';
import { endWave, startWave } from './core/waves.js';
import { refreshHud, updBossBar, banner } from './ui/hud.js';
import { build, keys, mouseGround, moveMark, select, setTool } from './ui/input.js';
import { choose, showSelect, updSelect } from './ui/select.js';
import './render/toon.js';
import './audio/sfx.js';
import './world/barricades.js';
import './heroes/focus-perk.js';
import './heroes/abyssal-fx.js';
import './heroes/gumiho-fx.js';
import './heroes/cheer-voice.js';
import { pendingSpawns, towerRateK } from './monsters/abilities.js';
import { ROSTERS } from './data/monsters.js';
import * as ROSTER from './core/roster.js';
import { updVolcano } from './render/volcano.js';
import { updateSwampDeco } from './render/swamp-environment.js';
import { updRuins } from './render/ruins.js';
import { updDungeon } from './dungeon/run.js';
import { DUNGEON } from './core/grid.js';
import { DG_BASE, DG_PAID, pickParty } from './data/dungeon.js';
import { loadPick } from './dungeon/run.js';

Object.assign(G, { Q, STAGE_CFG: STAGE, ROSTERS, ROSTER, towerRateK, pendingSpawns, towerXp, chooseBranch, GROW, castLegend, SPAWNS, startWarp, renderer, carve, damageTile, refreshTile, computeDist, damageTower, repairTower, repairAll, field, fieldInfo, pathStats, makeEnemyModel, play, scene, THREE, nextStep, SPAWN, CORE, choose, startWave, castSkill, mouseGround, select, upgradeTower, sellTower, T, tileAt, cam, TOWERS, enterCost, spawnEnemy, GL, BARS, hurt, ETYPES, CLASSES, BLK, heroDamage, toTile, GW, GH });
G.build = (c, r, tool) => { if(setTool(tool)===false)return false; const ok = build(c, r); setTool('move'); return ok; };
G.setTool = _setTool; G.buildReason = (c, r, tool) => { const o = G.tool; G.tool = tool; const w = _buildReason(c, r); G.tool = o; return w; };
G.hoverTile = (c, r) => { const v = new THREE.Vector3(tileX(c), 0, tileZ(r)).project(_camera); const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight; _onMove(x, y); return [Math.round(x), Math.round(y), document.getElementById('tip').innerText]; };
G.heroGoTo = (x, z) => heroGoTo(new THREE.Vector3(x, 0, z));
G.tileXZ = (c, r) => [tileX(c), tileZ(r)];
G.heroShotMode = () => { G.heroShot = true; $('select').classList.add('hidden'); cam.target.set(0, 1.3, GH + 5.8); cam.r = 8.6; cam.phi = 1.4; cam.theta = 0; };

// ================= 조명 / 메인 루프 =================
function updLighting(dt) {
  G.night += (G.nightTarget - G.night) * Math.min(1, dt * 1.5); const n = G.night;
  skyU.top.value.copy(DAY.top).lerp(NIGHT.top, n); skyU.bot.value.copy(DAY.bot).lerp(NIGHT.bot, n); scene.fog.color.copy(DAY.fog).lerp(NIGHT.fog, n);
  const nl = n * LIGHT.nightK; sun.intensity = (2.6 * (1 - nl) + .25) * LIGHT.sun; moon.intensity = 1.4 * nl; hemi.intensity = (1.35 - .75 * nl) * LIGHT.hemi; stars.material.opacity = n;
  sun.color.setHSL(LIGHT.sunH, .6 - n * .3, .88 - n * .2); bloom.strength = (.32 + n * .22) * LIGHT.bloomK; portalLight.intensity = 20 + n * 60 + Math.sin(G.t * 6) * 8; coreLight.intensity = 3 + n * 5;
}
initQFeedback(scene,groundY,()=>G,()=>Q.perf);
bindZoomOption();
if (STAGE) Snd.setChapter(STAGE.ch, !!STAGE.boss);
const bossMusic = () => {
  let k = 'wave';
  for (const e of G.enemies) if (e.E.boss && !e.dead) { if (STAGE?.boss && e.type === ROSTERS[STAGE.ch]?.boss) return 'chief'; k = 'boss'; }
  return k;
};
const heroRange = createHeroRange(scene);
if (mobileApp) { document.body.classList.add('mobileApp'); G.startZoom = 28; }
let refreshTouch=null;
let lastT = performance.now(), hudT = 0, frame = 0, renderAt = 0, lastHz = 0;
let parked = false, hiddenTimer = 0;
const inBattle = () => G.phase === 'wave' || G.phase === 'build';
const canAdvance = () => !G.manual && !G.paused && !G.navigating && !accountState.conflict;
function loop() {
  frame = 0;
  if (document.hidden || parked) return;
  frame = requestAnimationFrame(loop);
  const now = performance.now(), raw = (now - lastT) / 1000; lastT = now;
  if (canAdvance()) {
    const dt = Math.min(raw, .05) * hitStopScale(raw) * bossCamScale(); for (let i = 0; i < (G.speed || 1); i++) step(dt); // 히트스톱·보스 등장 연출 중엔 잠깐 느리게
    updBossCam(raw); updBossKill(raw); const undoCam = beastCam(raw); updateCam(); undoCam?.();
  }
  Q.tick(raw, !G.manual && (G.phase === 'build' || G.phase === 'wave'));
  const hz = Q.renderHz(G.phase, G.paused);
  if (hz !== lastHz) { renderAt = 0; lastHz = hz; }
  if (G.pauseRender || (hz && now + 1 < renderAt)) return;
  if (hz) { const interval = 1000 / hz; renderAt = renderAt && now - renderAt < interval ? renderAt + interval : now + interval; }
  if (G.hero?.awakeningAura) updateAwakeningAura(G.hero,G);
  for (const h of G.heroes || []) if (h !== G.hero && h.awakeningAura) updateAwakeningAura(h,G);
  updateCombatHud(); heroRange.update(G.hero, G.hero ? stat.range() : 0, G.phase, G.navigating); updLod(); composer.render();
}
// Hidden desktop tabs stop receiving animation frames. Advance only the live battle,
// never render or replay time after a browser freeze, system sleep, or manual pause.
function hiddenTick() {
  hiddenTimer = 0;
  if (!document.hidden || parked || pauseOnHide) return;
  const now = performance.now(), elapsed = Math.min(Math.max(0, now - lastT), 1250);
  lastT = now;
  if (inBattle()) {
    if (!Snd.bg.battle) { Snd.bg.battle = true; Snd.bgSync(); }
    const count = Math.ceil(elapsed / 50), dt = count ? elapsed / count / 1000 : 0;
    for (let n = 0; n < count; n++)
      for (let i = 0; i < (G.speed || 1); i++) {
        if (!canAdvance() || !inBattle()) break;
        step(dt);
      }
  }
  if (inBattle() || G.phase === 'loading' || G.phase === 'select')
    hiddenTimer = setTimeout(hiddenTick, 250);
}
function syncClock() {
  if (frame) cancelAnimationFrame(frame); frame = 0;
  if (hiddenTimer) clearTimeout(hiddenTimer); hiddenTimer = 0;
  lastT = performance.now(); renderAt = 0;
  Snd.bg.battle = !pauseOnHide && document.hidden && (inBattle() || Snd.bg.battle);
  Snd.bgSync();
  if (parked) return;
  if (!document.hidden) frame = requestAnimationFrame(loop);
  else if (!pauseOnHide) hiddenTick();
}
document.addEventListener('visibilitychange', syncClock);
const park = () => { parked = true; syncClock(); }, unpark = () => { parked = false; syncClock(); };
addEventListener('pagehide', park); addEventListener('pageshow', unpark);
document.addEventListener('freeze', park); document.addEventListener('resume', unpark);
G.Snd = Snd; G.sim = (sec, h = .05) => { for (let t = 0; t < sec; t += h) step(h); };
function step(dt) {
  updatePractice();
  if(STAGE?.hell)tickHellFront(dt,banner);
  if (G.slowT > 0) { dt *= G.slowF || .4; G.slowT -= dt; } // 스킬 히트스톱: 잠깐의 슬로 모션
  G.t += dt;
  for (let i = G.timers.length - 1; i >= 0; i--) { const tm = G.timers[i]; tm.t -= dt; if (tm.t <= 0) { G.timers.splice(i, 1); runTimer(tm); } }
  if (G.phase === 'select') updSelect(dt);
  let clearBonus;
  if (G.phase === 'wave') { if (G.spawnQ.length) { G.spawnT -= dt; if (G.spawnT <= 0 && (!G.practiceSandbox || practiceSpawnAllowed())) { G.spawnT = rnd(.55, .9) * (G.spawnGap || 1); const t0 = G.spawnQ.shift(), el = G.spawnE ? G.spawnE.shift() : false; spawnEnemy(t0, G.hpMul, undefined, el, G.spawnLane?.shift()); if (ETYPES[t0].pack && G.spawnQ[0] === t0) G.spawnT = .22; /* 무리는 붙어서 */ } } else if ((!G.enemies.length || (G.silviaHold && G.silviaHold())) && !pendingSpawns() && !G.dungeon) clearBonus = endWave(); }
  const autoStage = updateStageRepeat(dt, clearBonus);
  if (!autoStage && !stageManualOverride()) updAutoWave(clearBonus);
  if (G.dungeon) updDungeon(dt); // 던전 원정: 층·웨이브·결과 (src/dungeon/run.js)
  updateHardParty(dt); if (G.gumihoTick) G.gumihoTick(dt);
  if (G.practiceSandbox) updatePracticeParty(dt);
  if (hero && G.phase !== 'over' && G.phase !== 'select') {
    if (G.prof) { const pf = G.prof, tm = (k, f) => { const t0 = performance.now(); f(); pf[k] = (pf[k] || 0) + performance.now() - t0; };
      tm('hero', () => { if (G.heroes.length > 1 || G.dungeon) updParty(dt); else updHero(dt); }); tm('enemies', () => updEnemies(dt)); tm('separate', () => separate(dt)); tm('towers', () => updTowers(dt)); tm('projs', () => updProjs(dt)); updLegend(dt); }
    else { if (G.heroes.length > 1 || G.dungeon) updParty(dt); else updHero(dt); updEnemies(dt); separate(dt); updTowers(dt); updProjs(dt); updLegend(dt); } if (hero.skillCd > 0) hero.skillCd -= dt; if (G.practiceParty?.basic !== false && !autoStage) updAutoSkill(dt);
    if (keys.w || keys.a || keys.s || keys.d || G.trialAxis?.x || G.trialAxis?.y || hero.path.length) cam.target.lerp(new THREE.Vector3(hero.g.position.x * .4, 0, hero.g.position.z * .4 + 1), dt * 2);
  }
  if (G.practiceSandbox) updatePracticeMeter(G);
  G.distT -= dt; if (G.distDirty && G.distT <= 0) { computeDist(); G.distT = .35; }
  for (const t of G.dirty) { refreshTile(t); if (t.shk > 0) t.shk -= dt; else G.dirty.delete(t); }
  updFlow(dt); updAdventure(dt); updCastleSkill(dt); updLoot(dt); updPreview(dt); updFx(dt); updateAwakenForms(dt); updateHitFeel(dt); updateGearArtillery(dt); updateQFeedback(dt); updParticles(P, dt); updParticles(PB, dt); updVolcano(dt); updRuins(dt); updateSwampDeco(G.t); updateStormDeco(G.t); updateMachineDeco(G.t); updDebris(dt); updCoins(dt); updLighting(dt); updWaveMood(dt); updRoute(); updBars(dt); updBossBar(dt); Snd.listener = cam.target; if (G.screenMusic) Snd.setMusic(G.screenMusic); else if (G.phase !== 'over') Snd.setMusic(G.phase === 'wave' ? bossMusic() : 'build');
  portalDisk.rotation.z -= dt * 2.5; if (rand() < .6) emit(P, portal.position.x + rnd(-.3, .3), rnd(.6, 3.2), portal.position.z + rnd(-1.4, 1.4), 1, 0xc07aff, 1.5, .8, 2, .3);
  crystal.rotation.y += dt * 1.2; crystal.position.y = 3.6 + Math.sin(G.t * 2) * .2; coreRings.forEach((r, k) => r.rotation.z += dt * (k ? -1.5 : 1));
  if (moveMark.visible) { moveMark.scale.multiplyScalar(1 - dt * 3); moveMark.material.opacity = moveMark.scale.x; if (moveMark.scale.x < .2) moveMark.visible = false; }
  G.shake = Math.max(0, G.shake - dt * 1.8); updateCam(); refreshTouch?.(); hudT += dt; if (hudT > .15) { hudT = 0; if (G.phase !== 'select' && G.phase !== 'loading' && G.phase !== 'town' && G.phase !== 'menu') refreshHud(); }
}
G.practiceSandbox = PRACTICE_SANDBOX;
genMap(); initTerrainColors(); refreshAll(); buildPortal(); buildCore(); computeDist(); updateCam(); syncClock();
// 첫 로딩 계획 (P-2 지연 로딩). ?test/?skipintro(테스트·영웅 선택 화면) = 전부 먼저 (?lazy 로 끌 수 있음)
//  스테이지 출정: 몬스터 + 저장된 영웅(유료면 대체 영웅 마법사도)만 — 판 중에는 영웅이 바뀌지 않으므로 백그라운드 로딩 없음
//  인트로/마을: 저장된 영웅만 먼저 → 백그라운드로 몬스터(마을 '도전' 출정용) → 무료 영웅 → 유료 영웅
function bootPlan() {
  if ((QS.has('test') || QS.has('skipintro')) && !QS.has('lazy')) return { first: ASSETS, bg: [] };
  let h = 'mage'; try { const s = accLoad(); if (CLASSES[s.hero] && !isHidden(s.hero)) h = s.hero; } catch (e) {}
  const heroes = CLASSES[h].paid ? [h, 'mage'] : [h], uniq = a => [...new Set(a)];
  if (DUNGEON && QS.has('run')) return { first: uniq([...MON_ASSETS, ...pickParty([...DG_BASE, ...DG_PAID].filter(c => !isHidden(c)), loadPick()).flatMap(c => heroAssets(c, true))]), bg: [] }; // 던전 원정: 몬스터 + 고른 파티 (유료 영웅은 소유 확인 전이라 고른 대로 받음 · 실제 파티가 다르면 startDungeonRun 이 나머지를 받음) (로즈는 소유 확인 전이라 같이 받음)
  if (STAGE && QS.has('run')) return { first: uniq([...MON_ASSETS, ...heroes.flatMap(c => heroAssets(c, true))]), bg: [] };
  const first = uniq(heroes.flatMap(c => heroAssets(c))), order = [...MON_ASSETS, ...VISIBLE_HEROES.filter(c => !CLASSES[c].paid).flatMap(c => heroAssets(c)), ...VISIBLE_HEROES.filter(c => CLASSES[c].paid).flatMap(c => heroAssets(c, true))];
  return { first, bg: uniq(order).filter(k => !first.includes(k)) };
}
void import('./ui/game-icons.js').catch(e => console.warn('drawn icons', e));
const PLAN = bootPlan(); G.loadPlan = PLAN;
performance.mark?.('hd:main');
// 받은 파일을 기기에 저장해 두는 장치 (sw.js). 주소에 ?nosw=1 이면 끄고 저장분을 지운다.
try {
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    if (QS.has('nosw')) { navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())).catch(() => {}); globalThis.caches?.keys().then(ks => ks.filter(k => k.startsWith('hd3d-')).forEach(k => caches.delete(k))).catch(() => {}); }
    else navigator.serviceWorker.register('./sw.js').catch(e => console.warn('sw', e));
  }
} catch (e) { console.warn('sw', e); }
if (QS.has('town') || QS.has('run')) void accAutoLogin().catch(() => {}); // 마을 복귀·출정: 모델 받는 동안 로그인도 같이 진행 (끝난 뒤에 따로 기다리지 않게)
const recoverStartup = !QS.has('run') && QS.get('practice') !== '1';
loadAssets(PLAN.first, recoverStartup).then(() => { performance.mark?.('hd:assets'); G.ready = true; $('loading').classList.add('hidden'); G.bgModels = loadBackground(PLAN.bg).then(() => (G.allModels = true)); if (mobileApp || QS.get('practice') === '1' || QS.has('flow') || !(QS.has('test') || QS.has('skipintro'))) {
    if (mobileApp) refreshTouch = startTouchControls();
    startFlow();
  } else showSelect(); })
  .catch(err => {
    console.warn(err);
    if (!recoverStartup) { $('loadTxt').textContent = '모델을 불러오지 못했습니다. 새로고침 해주세요.'; return; }
    $('loadTxt').textContent = '모델을 불러오지 못했습니다.';
    $('loading').querySelector('.spin').classList.add('hidden');
    $('loadRetry').classList.remove('hidden');
  });
