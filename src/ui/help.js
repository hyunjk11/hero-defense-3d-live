// ================= 단축키 안내 (Q-3, 2026-10-23) =================
// H 또는 ? = 열기/닫기 · Esc·바깥 클릭 = 닫기 (ui/keys.js 층 46). 지금 화면(전투·마을·던전) 칸을 맨 앞에 강조
import { $ } from '../core/util.js';
import { G } from '../core/state.js';
import { towerVisible } from '../world/tower-rules.js';
import { escLayer, typing } from './keys.js';
import { pauseOnHide } from './mobile-mode.js';
import { HELL_MATERIAL } from '../data/hell.js';
export const HELP = [
  { id: 'battle', t: '⚔ 전투', k: [['1~5', '도구 (화살탑·대포탑·마법탑 · 바리케이드 · 개간)'], ['6', '광선탑'], ['Q', '영웅 스킬'], ['Z', '스킬 자동 사용 켜기/끄기'], ['E', '영웅 Lv.10 고유 스킬'], ['T', '워프'], ['R', '수리 (선택한 타워, 없으면 전체)'], ['Space', '웨이브 시작'], ['P', '일시정지'], ['F', '×2 배속'], ['C', '전투 통계'], ['M', '소리 켜기/끄기'], ['Esc', '이동/선택 · 맨 위 창 닫기'], ['WASD', '영웅 이동'], ['우클릭 드래그 · 휠', '카메라 회전 · 확대'], ['타워 성장', '전투 XP · 골드 강화']] },
  { id: 'town', t: '🏠 마을', k: [['WASD', '이동 (건물 앞에서 클릭 = 열기)'], ['I', '가방'], ['C', '능력치'], ['Esc', '맨 위 창 닫기']] },
  { id: 'dungeon', t: '🕳 던전', k: [['1~4', '영웅 선택'], ['Space', '합동 공격'], ['Z', '스킬 자동 사용 (조작 영웅)'], ['1~3', '축복 카드 고르기 (축복 화면)'], ['P · F', '일시정지 · 배속']] },
];
const TOWN_GUIDE = [
  {t:'출정',k:[['처음','마을에서 영웅을 고르고 출정 → 일반 1-1.'],['해금','일반 10-6 클리어 → 하드, 하드 10-6 클리어 → 헬. 하드·헬은 영웅 두 명.']]},
  {t:'전투',k:[['이동','WASD 또는 바닥 클릭. Q는 영웅 스킬, E는 Lv.10 고유 스킬.'],['건설','1~3 타워, 4 바리케이드, 5 개간. R로 선택한 타워 또는 전체 수리.'],['웨이브','첫 웨이브는 Space. 이후에는 설정에서 자동시작을 켤 수 있어요.']]},
  {t:'성장',k:[['영웅','능력·성장에서 공용 XP 투자. 대장간에서는 장비 강화.'],['연습장','보상 없이 영웅과 타워의 공격력·DPS를 확인.']]},
  {t:'헬 1장',k:[['봉인석','증원 전 한쪽 봉인석 위에 잠시 서면 증원군이 반대쪽으로 나와요.'],['보상',`클리어하면 ${HELL_MATERIAL.name} 획득. 가방 → 도감 → 헬 재료에서 확인.`]]},
];
const where = () => G.dungeon ? 'dungeon' : G.screen === 'town' ? 'town' : 'battle';
let el = null, opener = null;
const guideButton = $('twGuide');
if (guideButton && !pauseOnHide) {
  guideButton.classList.remove('hidden');
  guideButton.onclick = () => openHelp('guide');
}
export const helpOpen = () => !!el && !el.classList.contains('hidden');
export function openHelp(mode = "keys") {
  const guide = mode === "guide" && G.screen === "town" && !pauseOnHide;
  if (mode === "guide" && !guide) return;
  if (!el) { el = document.createElement('div'); el.id = 'keyHelp'; el.className = 'hidden'; el.onclick = e => { if (e.target === el) closeHelp(); }; document.body.appendChild(el); }
  if (!helpOpen()) opener = guide ? guideButton : document.activeElement;
  if (guide) {
    el.innerHTML = `<div class="khBox khGuide gpanel" role="dialog" aria-modal="true" aria-labelledby="khGuideTitle"><div class="khHead"><b id="khGuideTitle">설명서</b><button type="button" class="xbtn ui-x" id="khClose" aria-label="닫기">✕</button></div><div class="khCols">${TOWN_GUIDE.map(({t,k}) => `<section class="khSec"><h3>${t}</h3>${k.map(([a,d]) => `<div class="khRow"><kbd>${a}</kbd><span>${d}</span></div>`).join('')}</section>`).join('')}</div><div class="khFoot">전체 단축키: 닫고 H</div></div>`;
    if (guideButton) guideButton.setAttribute('aria-expanded','true');
    el.onkeydown = e => {
      if (e.key === 'Tab') { e.preventDefault(); $('khClose')?.focus(); }
      if (e.key !== 'Escape') e.stopPropagation();
    };
    const close = $('khClose');
    close.onclick = closeHelp; el.classList.remove('hidden'); close.focus();
    return;
  }
  el.onkeydown = null;
  const w = where(), secs = [...HELP].sort((a, b) => (b.id === w) - (a.id === w));
  el.innerHTML = `<div class="khBox gpanel" role="dialog" aria-label="단축키 안내"><div class="khHead"><b>⌨ 단축키 안내</b><button class="xbtn ui-x" id="khClose" aria-label="닫기">✕</button></div><div class="khCols">${secs.map(s => `<section class="khSec ${s.id === w ? 'now' : ''}" data-s="${s.id}"><h3>${s.t}${s.id === w ? ' <small>지금 화면</small>' : ''}</h3>${s.k.filter(([k]) => s.id !== 'battle' || k !== '6' || towerVisible('guardian')).map(([k, d]) => `<div class="khRow"><kbd>${k}</kbd><span>${d}</span></div>`).join('')}</section>`).join('')}</div><div class="khFoot">H 또는 ? 로 열고 닫기</div></div>`;
  $('khClose').onclick = () => closeHelp(); el.classList.remove('hidden');
}
export function closeHelp() {
  if (!el || !helpOpen()) return;
  el.classList.add('hidden'); el.onkeydown = null;
  guideButton?.setAttribute('aria-expanded','false');
  const from = opener; opener = null;
  if (from !== document.body && from?.isConnected && !from.closest('.hidden')) from.focus();
}
export const toggleHelp = () => helpOpen() ? closeHelp() : openHelp();
escLayer('help', 46, helpOpen, closeHelp);
addEventListener('keydown', e => { if (e.repeat || typing(e) || e.ctrlKey || e.metaKey || e.altKey) return; if (e.key === 'h' || e.key === 'H' || e.key === '?') { if (G.screen === 'intro' || G.screen === 'login') return; e.preventDefault(); toggleHelp(); } });
G.help = { openHelp, closeHelp, helpOpen, HELP };
