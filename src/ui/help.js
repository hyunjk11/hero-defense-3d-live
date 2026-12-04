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
  {t:'출정과 해금',k:[
    ['출정','마을 왼쪽에서 주 영웅을 고르고 출정 → 원하는 스테이지 선택. 처음이라면 일반 1-1부터 시작.'],
    ['난이도','일반 10-6을 깨면 하드, 하드 10-6을 깨면 헬이 열려. 하드·헬은 출정 화면에서 서브 영웅까지 골라 두 명이 함께 전투해.'],
  ]},
  {t:'영웅과 웨이브',k:[
    ['이동·스킬','WASD로 이동하거나 바닥을 클릭해. Q는 기본 영웅 스킬, E는 영웅 Lv.10 고유 스킬. Z로 자동 사용을 켜고 끌 수 있어.'],
    ['웨이브','첫 웨이브는 준비가 끝났을 때 Space. 이후에는 설정에서 자동 시작을 켜고, 즉시 시작을 고르면 대기 시간을 줄일 수 있어.'],
  ]},
  {t:'건설과 타워 성장',k:[
    ['건설','1~3은 화살·대포·마법탑, 4는 바리케이드, 5는 개간. 도구를 고른 뒤 설치할 칸을 클릭해.'],
    ['강화','타워를 선택해 골드로 강화. Lv.3과 전투 XP 2,400을 달성하면 전문화 두 가지 중 하나를 골라 Lv.5까지 올릴 수 있어.'],
    ['수리','R은 선택한 타워를 수리해. 선택한 타워가 없으면 수리가 필요한 타워를 모아서 수리해.'],
  ]},
  {t:'영웅과 장비 성장',k:[
    ['공용 XP','출정 보상으로 모은 XP는 마을의 능력·성장에서 키우고 싶은 영웅에게 투자해. 전투에 참가한 영웅에게만 묶이는 XP가 아니야.'],
    ['장비와 연구','장비는 가방에서 영웅에게 착용하고 대장간에서 강화해. 연구소의 타워 연구는 다음 출정에도 적용돼.'],
  ]},
  {t:'연습장과 전투 통계',k:[
    ['연습장','마을에서 연습장을 열고 적 유형을 고른 다음 시작해. 보상 없이 타워를 지어보고 영웅과 타워의 피해량을 비교할 수 있어.'],
    ['피해량','통계에서 총 피해와 초당 피해(DPS)를 구분해 봐. 조합을 바꿨다면 기록을 초기화하고 같은 적으로 다시 재면 비교하기 쉬워.'],
  ]},
  {t:'헬 난이도',k:[
    ['봉인석','스테이지 화면의 지정 웨이브 전에 한쪽 봉인석에 잠시 서면 이후 증원군은 반대쪽으로 나와. 이미 나온 적과 본대는 그대로야.'],
    ['유물',`클리어 보상으로 ${HELL_MATERIAL.name} 획득. 헬 1-6을 깨면 연구소에서 유물 제작이 열려. 장착한 유물은 헬 전투에서만 적용돼.`],
  ]},
];
const where = () => G.dungeon ? 'dungeon' : G.screen === 'town' ? 'town' : 'battle';
const guideAvailable = () => G.screen === 'town' && !pauseOnHide;
const CLOSE = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="m4 4 8 8m0-8-8 8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
let el = null, opener = null, shown = null;
const guideButton = $('twGuide');
if (guideButton && !pauseOnHide) {
  guideButton.classList.remove('hidden');
  guideButton.onclick = () => openHelp('guide');
}
export const helpOpen = () => !!el && !el.classList.contains('hidden');

function keyTable() {
  const w = where(), secs = [...HELP].sort((a, b) => (b.id === w) - (a.id === w));
  return secs.map(s => `<section class="khSec ${s.id === w ? 'now' : ''}" data-s="${s.id}"><h3>${s.t}${s.id === w ? ' <small>지금 화면</small>' : ''}</h3>${s.k.filter(([k]) => s.id !== 'battle' || k !== '6' || towerVisible('guardian')).map(([k, d]) => `<div class="khRow"><kbd>${k}</kbd><span>${d}</span></div>`).join('')}</section>`).join('');
}
function guideTable() {
  return TOWN_GUIDE.map(({t,k}) => `<section class="khSec"><h3>${t}</h3>${k.map(([a,d]) => `<div class="khRow"><kbd>${a}</kbd><span>${d}</span></div>`).join('')}</section>`).join('');
}
function keyToggle(e) {
  if (e.repeat || typing(e) || e.ctrlKey || e.metaKey || e.altKey || !['h','H','?'].includes(e.key)) return;
  if (G.screen === 'intro' || G.screen === 'login') return;
  e.preventDefault();
  if (helpOpen() && shown === 'keys') closeHelp();
  else openHelp('keys');
}
function helpKeydown(e) {
  if (e.key === 'Escape') return;
  e.stopPropagation();
  if (['h','H','?'].includes(e.key)) { keyToggle(e); return; }
  if (e.key === 'Tab') {
    const buttons = [...el.querySelectorAll('button:not([disabled])')];
    if (!buttons.length) return;
    const current=buttons.indexOf(document.activeElement);
    const next=current<0?(e.shiftKey?buttons.length-1:0):(current+(e.shiftKey?-1:1)+buttons.length)%buttons.length;
    e.preventDefault(); buttons[next].focus();
  }
}
export function openHelp(mode = 'keys', focusMode = false) {
  const guide = mode === 'guide', two = guideAvailable();
  if (guide && !two) return;
  if (!el) {
    el = document.createElement('div'); el.id = 'keyHelp'; el.className = 'hidden';
    el.onclick = e => { if (e.target === el) closeHelp(); }; document.body.appendChild(el);
  }
  if (!helpOpen()) opener = guide ? guideButton : document.activeElement;
  shown = guide ? 'guide' : 'keys';
  const tabs = two ? `<nav class="khSwitch" aria-label="안내 보기"><button type="button" id="khGuideTab" aria-pressed="${guide}">설명서</button><button type="button" id="khKeysTab" aria-pressed="${!guide}">단축키 <kbd>H</kbd></button></nav>` : '';
  el.innerHTML = `<div class="khBox ${guide ? 'khGuide' : 'khKeys'} gpanel" role="dialog" aria-modal="true" aria-labelledby="khTitle"><div class="khHead"><b id="khTitle">${guide ? '게임 설명서' : '단축키 안내'}</b><button type="button" class="khCloseBtn" id="khClose" aria-label="닫기">${CLOSE}</button></div>${tabs}<div class="khScroll"><div class="khCols">${guide ? guideTable() : keyTable()}</div>${guide ? '' : '<div class="khFoot">H 또는 ?로 열고 닫기</div>'}</div></div>`;
  if (guideButton && two) guideButton.setAttribute('aria-expanded','true');
  el.onkeydown = helpKeydown;
  const close=$('khClose'), guideTab=$('khGuideTab'), keysTab=$('khKeysTab');
  close.onclick=closeHelp;
  if (guideTab) guideTab.onclick=()=>openHelp('guide',true);
  if (keysTab) keysTab.onclick=()=>openHelp('keys',true);
  el.classList.remove('hidden');
  (focusMode ? (guide ? guideTab : keysTab) || close : close).focus();
}
export function closeHelp() {
  if (!el || !helpOpen()) return;
  el.classList.add('hidden'); el.onkeydown=null; shown=null;
  guideButton?.setAttribute('aria-expanded','false');
  const from = opener; opener = null;
  if (from !== document.body && from?.isConnected && !from.closest('.hidden')) from.focus();
}
export const toggleHelp = () => helpOpen() && shown === 'keys' ? closeHelp() : openHelp('keys');
escLayer('help',46,helpOpen,closeHelp);
addEventListener('keydown',keyToggle);
G.help = { openHelp, closeHelp, helpOpen, HELP };
