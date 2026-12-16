import { hellCounts } from "../world/hell-front.js";
import { hellWave, hellHp, hellPressureLane } from '../data/hell.js';
import { castleWaveRepair } from '../data/castle-defense.js';
import { eliteQueue } from '../data/hard.js';
import { Snd } from '../audio/audio.js';
import { $, rand } from './util.js';
import { ETYPES, NEW_TYPES, NEW_WEIGHT, newShare } from '../data/monsters.js';
import { G } from './state.js';
import { waveStart, waveEnd } from '../combat/meter.js';
import { play } from '../render/characters.js';
import { computeDist } from '../world/pathfinding.js';
import { hero } from '../heroes/hero.js';
import { banner, setPhaseUI, showNote } from '../ui/hud.js';
import { select } from '../ui/input.js';
import { STAGE } from './grid.js';
import { stageWave, endlessMix, waveBoss, newTypes } from './roster.js';
import { resolveRuleset } from '../data/rulesets.js';
import { hordeQueue } from '../data/inferno.js';
import { activePacts } from './pacts.js';
const rules = resolveRuleset('standard');
// 처음 보는 몬스터 (신규 몬스터 알림). 브라우저에 저장해 한 번만 소개
const SEEN_KEY = 'hd3d_live_seenMon';
function seenSet() { if (!G.seenMon) { let a = []; try { a = JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'); } catch (e) {} G.seenMon = new Set(Array.isArray(a) ? a : []); } return G.seenMon; }
function markSeen(list) { const s = seenSet(); list.forEach(t => s.add(t)); try { localStorage.setItem(SEEN_KEY, JSON.stringify([...s])); } catch (e) {} }

function gameOver() { if (G.practice) { G.endPractice?.(); return; } if (G.phase === 'over') return; G.phase = 'over'; if (G.onRunEnd) setTimeout(() => G.onRunEnd('defeat'), 0); Snd.setMusic('none'); Snd.play('gameOver', { force: true, exact: true }); Snd.play('breakRock', { force: true }); Snd.play('glass', { force: true }); $('over').classList.remove('hidden'); $('overTxt').textContent = STAGE ? `스테이지 ${STAGE.no} · 웨이브 ${G.wave}/${STAGE.waves}에서 코어가 파괴되었습니다` : `웨이브 ${G.wave}에서 코어가 파괴되었습니다 · 최고 기록 ${Math.max(G.wave, +localStorage.getItem('hd3d_live_best') || 0)}`;  if (G.endStatsShow) G.endStatsShow('over'); /* 📊 통계 (ui/endstats.js) */ }

// ================= 웨이브 =================
function startWave(clearBonus) {
  if (G.practice) return;
  if (G.phase !== 'build') return; G.wave++; G.phase = 'wave'; G.nightTarget = 1; select(null); waveStart(G.waveLog, G.wave, G.t); // 웨이브 시간 기록 (결과 통계)
  if(STAGE?.hell){
    const n=G.wave, roster=hellWave(STAGE,n,G.hellFront?.seal);
    G.spawnQ=roster.map(e=>e.type);G.spawnLane=roster.map(e=>e.lane);
    G.spawnE=null;G.spawnT=1;G.hpMul=hellHp(STAGE,n)*rules.enemyHp;
    if(G.hellFront)G.hellFront.lanes=hellCounts(roster);
    Snd.horn();Snd.duck(.4,2.2);banner(`웨이브 ${n}/${STAGE.waves}${STAGE.hellChapter>=2?" · "+(hellPressureLane(STAGE,n)===0?"보라":"하늘")+" 포털 집중":""}`,n===STAGE.waves?'#ff5a6a':'#d38cff');setPhaseUI();return;
  }
  const n = G.wave, boss = n % 5 === 0, hpMul = Math.pow(1.16, n - 1), q = [], count = 8 + n * 3;
  for (let i = 0; i < count; i++) { let t = 'grunt'; const r = rand(); if (r < .32) t = 'imp'; else if (n >= 3 && r > .86) t = 'golem'; else if (n >= 4 && r > .73 && r <= .86) t = 'bat'; q.push(t); }
  let intro = G.classic ? [] : mixNewTypes(q, n);
  if (STAGE) { // 챕터 몬스터 구성(src/data/monsters.js ROSTERS)으로 대기열 교체. 구성이 없는 챕터는 기존 방식(챕터 특색: 숲 = 굴착병, 설원 = 돌격병)
    const rq = G.classic ? null : stageWave(STAGE, n, count, rand);
    if (rq) { q.length = 0; q.push(...rq); intro = []; }
    else { const bias = STAGE.ch === 1 ? ['digger', 2, .22] : STAGE.ch === 2 ? ['charger', 3, .2] : null;
      if (bias && n >= bias[1]) for (let i = 0; i < q.length; i++) if (q[i] === 'grunt' && rand() < bias[2]) q[i] = bias[0]; }
  } else if (!G.classic) { const mq = endlessMix(q, n, rand); q.length = 0; q.push(...mq); } // 도전 모드: 웨이브가 오를수록 숲 → 설원 구성이 섞임
  { const hq = hordeQueue(q, activePacts(), t => !ETYPES[t]?.boss && !ETYPES[t]?.child); if (hq !== q) { q.length = 0; q.push(...hq); } } // 헬 계약: 증원
  const bossType = waveBoss(STAGE, n, G.classic);
  if (bossType) { if (STAGE && STAGE.boss && n === STAGE.waves) q.push(bossType); else q.splice(Math.floor(count / 2), 0, bossType); }
  if (!G.classic) { const nt = newTypes(q, seenSet()).filter(t => !intro.includes(t) && ETYPES[t].desc); intro = intro.concat(nt); markSeen(intro); }
  G.spawnE = STAGE?.hard ? eliteQueue(q,n,ETYPES,STAGE.rule) : null;
  G.spawnQ = q; G.spawnT = 1; G.hpMul = hpMul * (STAGE ? STAGE.hp : 1) * rules.enemyHp * 1.1; /* 2026-12-14 난이도 +10%: 모험 요소(카드·맵 물체 강화)로 쉬워진 만큼 적 체력 상향 */ const ne = G.spawnE ? G.spawnE.filter(Boolean).length : 0; Snd.horn(); Snd.duck(.4, 2.2); banner((STAGE && n === STAGE.waves ? `최종 웨이브 ${n}/${STAGE.waves} · ${STAGE.boss ? '챕터 보스 출현!' : '보스 웨이브!'}` : STAGE ? `웨이브 ${n}/${STAGE.waves}${boss ? ' · 보스 웨이브!' : ''}` : boss ? `웨이브 ${n} · 보스 웨이브!` : intro.length ? `웨이브 ${n} · 신규: ${intro.map(t => ETYPES[t].n).join(', ')}` : `웨이브 ${n}`) + (ne ? ` · 정예 ${ne}` : '') + (Number.isFinite(clearBonus) && clearBonus > 0 ? ` · +${clearBonus}G` : ''), boss ? '#ff5a6a' : intro.length ? '#ffd27a' : '#ffffff', intro.length ? 2400 : undefined);
  if (intro.length) showNote(intro.slice(0, 4).map(t => ({ name: ETYPES[t].n, desc: ETYPES[t].desc, type: t, icon: ETYPES[t].icon })), 6500 + 900 * Math.min(4, intro.length)); G.waveTune?.(); setPhaseUI();
}
// 신규 몬스터 섞기 (classic 모드에서는 호출하지 않음 → 기존 난수열/밸런스 그대로).
// 기존 추첨이 끝난 뒤 추가 난수만 사용. 처음 등장하는 웨이브에는 최소 2마리 보장.
function mixNewTypes(q, n) {
  const avail = NEW_TYPES.filter(t => n >= ETYPES[t].from); if (!avail.length) return [];
  const wsum = avail.reduce((a, t) => a + NEW_WEIGHT[t], 0), share = newShare(n);
  const pick = () => { let x = rand() * wsum; for (const t of avail) { x -= NEW_WEIGHT[t]; if (x <= 0) return t; } return avail[avail.length - 1]; };
  for (let i = 0; i < q.length; i++) if (q[i] !== 'bat' && rand() < share) q[i] = pick();
  const intro = avail.filter(t => ETYPES[t].from === n);
  for (const t of intro) { let have = q.filter(x => x === t).length; for (let i = 2; have < 2 && i < q.length; i += 3) if (q[i] === 'grunt' || q[i] === 'imp') { q[i] = t; have++; } }
  return intro;
}
function endWave() { if (G.practice) return; waveEnd(G.waveLog, G.t); if (G.castleResearch && G.completedWaves !== G.wave) castleWaveRepair(G); G.completedWaves = G.wave; if (G.onXPWave) G.onXPWave();
  G.phase = 'build'; G.nightTarget = 0; const bonus = Math.round((25 + G.wave * 6) * rules.waveGold); G.gold += bonus; G.stats.goldEarned += bonus; Snd.play('waveClear', { force: true, exact: true }); Snd.play('coins', { delay: .3 }); Snd.duck(.4, 1.6); banner(`웨이브 ${G.wave} 클리어! +${bonus}G`, '#ffe066');
  if (hero && hero.dead <= 0) { hero.hp = hero.max; play(hero.ch, 'Cheer', { once: true }); hero.atkT = 1.5; if (typeof G !== 'undefined') G.cheerVoice?.(hero); }
  // Hard: preserve the controlled hero's cheer; also heal the living partner.
  if (STAGE?.hard && G.hardParty && G.heroes?.length === 2 && G.heroes.includes(hero)) {
    const partner = G.heroes.find(h => h !== hero);
    if (partner && partner.dead <= 0 && partner.hp > 0) partner.hp = partner.max;
  }
  computeDist(); setPhaseUI();
  if (STAGE && G.wave >= STAGE.waves && G.onStageClear) { G.onStageClear(); return; }
  try { localStorage.setItem('hd3d_live_best', Math.max(G.wave, +localStorage.getItem('hd3d_live_best') || 0)); } catch (e) {}
  return bonus; // Immediate auto-start can carry the earned gold into the next wave banner.
}

export { gameOver, startWave, endWave };
