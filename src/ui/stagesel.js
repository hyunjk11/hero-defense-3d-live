import { repeatAvailable, repeatOffered, repeatUnlocked, chainUnlocked } from './stage-repeat.js';
import { readPartner, writePartner, partners } from '../account/hard-party.js';
import { CLASSES, heroLabel } from '../data/heroes.js';
import { REPEAT_ROWS, targetLabel } from '../data/repeat-target.js';
import { readTarget, writeTarget } from '../account/repeat-target.js';
// ================= 스테이지 선택 지도 (출정의 문) =================
import * as HG from '../account/hero-growth.js';
import { hardOpen, hardReward } from '../data/hard.js';
import { HARD_REWARD_VERSION, collectionOdds, collectionCount } from '../data/hard-collection.js';
import { selectedSummary } from './skill-tree.js';
import { banner } from './hud.js';
import { Snd } from '../audio/audio.js';
import { ETYPES } from '../data/monsters.js';
import { $, esc } from '../core/util.js';
import { hellOpen, hellHp, hellMaterialCount, HELL_MATERIAL, HELL_VERSION, HELL_ORDER, HELL_RELICS, relicOf } from '../data/hell.js';
import { mobileApp as isMobile, pauseOnHide } from './mobile-mode.js';
import { PACTS, PACT_MAX, INFERNO_VERSION, heatOf, infernoStars, infernoReward, infernoOpen } from '../data/inferno.js';
const hpMultiplier = new Intl.NumberFormat('ko-KR', {useGrouping:false, maximumFractionDigits:2});
import { definePanel } from './panel.js';
import * as Acc from '../account/account.js';
import * as ST from '../data/stages.js';
import * as P from '../account/progress.js';
import * as E from '../account/equip.js';
import { GRADES } from '../account/equip.js';
import { card, showTip, hideTip, sampleItem, weaponIcon, iconKey, icon } from './gear.js';

const ICONS = { forest: ['🌲', '🍄'], snow: ['❄️', '⛄'], volcano: ['🌋', '🔥'], ruins: ['🏛️', '🗿'], swamp: ['🌿', '🧪'], desert: ['🌵', '☀️'], storm: ['⚡', '☁️'], machine: ['⚙️', '🔩'], abyss: ['🌀', '🔮'], citadel: ['🐉', '🏰'] };
let stageFocus=null;
function stageOverlay(open){
 const town=$('scr_town');if(!town)return;
 const wasOpen=town.classList.contains('stageOpen');
 town.classList.toggle('stageOpen',open);
 for(const el of town.querySelectorAll(':scope > .twLeft,:scope > .twRail,:scope > .twBottom'))el.inert=open;
 if(open){if(!wasOpen)stageFocus=document.activeElement;let b=$('stageBackdrop');if(!b){b=document.createElement('div');b.id='stageBackdrop';b.onclick=()=>closeStageSel();town.appendChild(b);}b.classList.remove('hidden');queueMicrotask(()=>{if(town.classList.contains('stageOpen'))$('stClose').focus();});}
 else{$('stageBackdrop')?.classList.add('hidden');if(stageFocus?.isConnected)stageFocus.focus();stageFocus=null;}
}
const starsHtml = k => '<div class="conds">'+ST.STAR_D.map((d,i)=>`<div class="${i<k?'got':''}">${i<k?'★':'☆'} ${d}</div>`).join('')+'</div>';
let ui = { open: false, hard:false, hell:false, inferno:false, ch: 1, sel: null }, hooks = { challenge: () => {}, start: () => {} };
const LAST = 'hd3d_live_lastStage';
export function initStageSel(h) { hooks = { ...hooks, ...h }; $('stClose').onclick = () => closeStageSel(); }
function current(s) { for (const ch of ST.CHAPTERS) for (const st of ch.stages) if (ST.stageUnlocked(s, st.id) && !ST.stars(s, st.id)) return st.id; return null; }
export function rememberStage(id) { try { localStorage.setItem(LAST, JSON.stringify({ id })); } catch (_) {} }
export function openStageSel(id = null) {
  if (ST.getStage(id)) ui.sel = id;
  const s = HG.viewSave(); if (!ui.open) Snd.play('confirm');
  if (!ui.sel) { try { const last = JSON.parse(localStorage.getItem(LAST) || 'null'); if (last && ST.stageUnlocked(s, last.id)) ui.sel = ST.stars(s, last.id) ? ST.nextStage(s, last.id) || last.id : last.id; } catch (_) {} }
  ui.sel ||= current(s) || '1-1'; ui.hell=false; if(ST.getStage(ui.sel)?.hell)ui.sel="1-1"; ui.inferno=!!ST.getStage(ui.sel)?.inferno; ui.hard=!!ST.getStage(ui.sel)?.hard;ui.ch = ui.hell?ST.getStage(ui.sel).hellChapter:ST.getStage(ui.sel)?.ch||1; if(ui.inferno)ui.ch=1; ui.open = true; SP.show(); render(); stageOverlay(true);
  if (Acc.A.user) void HG.refresh();
}
export function closeStageSel(silent) { if (ui.open && !silent) Snd.play('ui'); ui.open = false; SP.hide(); hideTip(); stageOverlay(false); }
const SP = definePanel('stage', { id: 'stagePanel', z: 40, isOpen: () => ui.open, close: s => closeStageSel(s) });
const starStr = n => [0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}">★</i>`).join('');
function mountStageAction(...ids) {
  if (!isMobile) return;
  const info = $('stInfo');
  $('stActions').replaceChildren(...ids.map(id=>info.querySelector('#'+id)).filter(Boolean));
}
function render() {
  if (!ui.open) return; const s = HG.viewSave(), chapters=ui.inferno?[ST.INFERNO_CHAPTER]:ui.hell?ST.HELL_CHAPTERS:ui.hard?ST.HARD_CHAPTERS:ST.CHAPTERS, C = chapters.find(c => c.id === ui.ch);
  const tabs = $('stTabs'), sc = tabs.scrollLeft;
  tabs.innerHTML = `<div class="treeTabs"><button class="ftab ${!ui.hard?'on':''}" id="stNormal">일반</button><button class="ftab ${ui.hard&&!ui.hell&&!ui.inferno?'on':''}" id="stHard">하드 ${hardOpen(s)?'':'🔒'}</button><button class="ftab ${ui.inferno?'on':''}" id="stInferno">🔥 헬 ${infernoOpen(s)?'':'🔒'}</button></div>`+chapters.map(c => `<button class="chtab ${ui.ch === c.id ? 'on' : ''} ${(ui.hard?ST.stageUnlocked(s,c.stages[0].id):ST.chapterUnlocked(s,c.id)) ? '' : 'locked'}" data-c="${c.id}" style="--cc:${c.color}"><b>${c.id}. ${c.short}</b><small>★ ${c.stages.reduce((n,x)=>n+ST.stars(s,x.id),0)}/${c.stages.length * 3}</small></button>`).join('') + (ui.hard?'':`<button class="chtab chal ${ui.ch === 0 ? 'on' : ''}" data-c="0" style="--cc:#ff5a7a"><b>도전 모드</b><small>최고 ${s.bestWave}웨이브</small></button>`);
  if (isMobile) {
    $('stModeTabs').replaceChildren(tabs.querySelector('.treeTabs'));
    const challenge = tabs.querySelector('.chal'); if (challenge) $('stModeTabs').append(challenge);
    tabs.scrollLeft = sc;
    const selected = tabs.querySelector('.on');
    if (selected) {
      if (selected.offsetLeft < tabs.scrollLeft) tabs.scrollLeft = selected.offsetLeft;
      else if (selected.offsetLeft + selected.offsetWidth > tabs.scrollLeft + tabs.clientWidth) tabs.scrollLeft = selected.offsetLeft + selected.offsetWidth - tabs.clientWidth;
    }
  }
  $('stNormal').onclick=()=>{ui.hell=ui.hard=ui.inferno=false;ui.ch=1;ui.sel='1-1';render();};$('stHard').onclick=()=>{ui.hell=ui.inferno=false;ui.hard=true;ui.ch=1;ui.sel='hard-1-1';render();};
  $('stInferno').onclick=()=>{ui.hell=false;ui.hard=ui.inferno=true;ui.ch=1;const L=ST.INFERNO_CHAPTER.stages;ui.sel=(L.find(m=>ST.stageUnlocked(s,m.id)&&!ST.stars(s,m.id))||L.filter(m=>ST.stageUnlocked(s,m.id)).at(-1)||L[0]).id;Snd.play('select');render();};
  if($('stHell'))$('stHell').onclick=()=>{ui.hell=ui.hard=true;const next=HELL_ORDER.find(m=>ST.stageUnlocked(s,m.id)&&!ST.stars(s,m.id))||HELL_ORDER.filter(m=>ST.stageUnlocked(s,m.id)).at(-1)||HELL_ORDER[0];ui.ch=next.hellChapter;ui.sel=next.id;render();};
  document.querySelectorAll('#stagePanel .chtab').forEach(b => b.onclick = () => { ui.ch = +b.dataset.c; const c = chapters.find(x => x.id === ui.ch); ui.sel = c ? (c.stages.find(x => ST.stageUnlocked(s, x.id) && !ST.stars(s, x.id)) || c.stages[0]).id : null; Snd.play('select'); render(); });
  $('stTotal').innerHTML = ui.inferno?(infernoOpen(s)?'🔥 헬 · 지옥의 계약':'하드 10-6 클리어 후 해금'):ui.hell?(hellOpen(s)?'헬 '+ui.ch+'장':'하드 10-6 클리어 후 해금'):ui.hard?(hardOpen(s)?`하드 ${ui.ch}장`: '일반 10-6 클리어 후 해금'):`총 별 <b>★ ${ST.totalStars(s)}</b> · 다음 별 보상 상자까지 ${ST.STAR_STEP - ST.totalStars(s) % ST.STAR_STEP}개`;
  const map = $('stMap'), info = $('stInfo');
  if (!C) {
    map.style.background = 'linear-gradient(160deg,#4a1a2a,#140810)'; map.innerHTML = floaties(['⚔️', '💀', '🔥', '👑']) + `<div class="chalBig"><div class="chalIco">♾️</div><div class="chalT">끝없는 도전</div><div class="chalD">5웨이브마다 보상 상자 · 보스 장비 드롭</div><div class="chalBest">최고 기록 <b>${s.bestWave}</b> 웨이브</div></div>`;
    info.innerHTML = '<div class="sn">도전 모드</div><div class="sd">웨이브 제한 없음 · 패배하거나 귀환할 때까지</div><button class="gbtn main bigGo" id="stChalGo">🌀 도전 시작</button>';
    mountStageAction('stChalGo');
    $('stChalGo').onclick = () => { closeStageSel(true); hooks.challenge(); }; bindTips(map, s); return;
  }
  map.style.background = C.bg;
  const nodes=C.stages;
  if((ui.hell||ui.inferno)&&!nodes.some(st=>st.id===ui.sel&&ST.stageUnlocked(s,st.id)))
    ui.sel=(nodes.find(st=>ST.stageUnlocked(s,st.id)&&!ST.stars(s,st.id))||nodes[0]).id;
  const n = nodes.length, pos = nodes.map((st, i) => [8 + i * 84 / (n - 1), 50 + (i % 2 ? -22 : 20) + Math.sin(i * 1.7) * 6]);
  map.innerHTML = (ui.hell||ui.inferno?'':floaties(ICONS[C.theme] || ICONS.forest)) + `<svg class="stPath" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="${pos.map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + p[1]).join(' ')}" /></svg>` + nodes.map((st, i) => {
    const u = ST.stageUnlocked(s, st.id), k = ST.stars(s, st.id);
    const locked=(ui.hell||ui.inferno)&&!u,boss=ui.hell||ui.inferno?st.last:st.boss;
    const label=locked?` disabled aria-label="${esc(st.no+' '+st.n+' 잠김')}"`:'';
    return `<button${label} class="snode ${u ? '' : 'locked'} ${u && !k ? 'cur' : ''} ${boss ? 'boss' : ''} ${ui.sel === st.id ? 'sel' : ''}" data-id="${st.id}" style="left:${pos[i][0]}%;top:${pos[i][1]}%;--cc:${C.color}"><span class="num">${ui.hell||ui.inferno?st.no.slice(2):u ? st.boss ? '👑' : st.no : '🔒'}</span><span class="stars">${starStr(k)}</span><span class="nm">${st.n}</span></button>`;
  }).join('');
  map.querySelectorAll('.snode:not(:disabled)').forEach(b => b.onclick = () => { ui.sel = b.dataset.id; Snd.play('select'); render(); });
  const S = ST.getStage(ui.sel) || ST.getStage(C.stages[0].id), u = ST.stageUnlocked(s, S.id)&&(!ui.hard||HG.enabled()&&HG.HG.features.hard===1), k = ST.stars(s, S.id);
  if(ui.inferno){renderInferno(S,C,s,u,k,info);return;}
  if(ui.hell){
    const allowed=u&&!!Acc.A.user&&HG.HG.features.hell===HELL_VERSION;
    const ownsSkin=ST.stars(s,'hell-1-1')>0;
    const hp=[hellHp(S,1),hellHp(S,S.waves)].map(x=>hpMultiplier.format(x));
    const material=hellMaterialCount(S,S.waves,true,k===0), relic=relicOf(s.growth?.hell?.relics?.equipped);
    const reward=S.id==='hell-1-1'&&!ownsSkin?' · 첫 클리어: 균열 포탑 외형':!k&&HELL_RELICS.some(r=>r.boss===S.id)?' · 첫 클리어: 유물 제작 해금':'';
    const rule=S.bossType==='hell_rift_heart'?'보스가 균열을 다시 열면 봉인석을 밟아 증원을 차단하세요.':S.hellChapter>=2?'두 포털의 주 공격 방향이 교대해요.':'증원군이 반대쪽 포털로 나와요.';
    info.innerHTML=`<div class="sn">${S.no} · ${S.n} <span class="bossT">${ETYPES[S.bossType].n}</span></div>
      <div class="sd">웨이브 ${S.waves} · 포털 ${S.spawns.length}개 · 몬스터 체력 ×${hp[0]}~${hp[1]}</div>
      <div class="prop" style="--cc:${C.color}"><b>봉인석</b> ${S.sealWave}웨이브 전 · ${rule}</div>
      ${starsHtml(k)}
      <div class="rw" id="hellStageReward">보상 <b>${HELL_MATERIAL.name} ${material}개</b>${reward}</div>
      ${relic?`<div class="sd">${relic.icon} ${relic.name} 장착</div>`: ''}
      ${ownsSkin?`<label class="hellSkinCard"><span class="hellSkinMark" aria-hidden="true"><svg viewBox="0 0 32 32" focusable="false"><path d="M16 2 28 9v14L16 30 4 23V9Z" fill="#261738" stroke="#8863a5"/><path d="m16 6 8 8-8 12-8-12Z" fill="#a363d3" stroke="#d4a3f1" stroke-width=".75"/><path d="m16 6 1 8-9 0Z" fill="#e2b9fb"/><path d="m17 14-1 12 8-12Z" fill="#6c409c"/><path d="m13 10 4 4-1 8-3-7Z" fill="#fff1ff" opacity=".8"/><path d="M5 20h4m14 0h4M16 2v3m0 22v3" fill="none" stroke="#d0a96f" stroke-linecap="round"/></svg></span><span class="hellSkinName">균열 포탑 외형</span><input type="checkbox" id="hellSkin" ${localStorage.getItem('hd3d_hell_skin')==='off'?'':'checked'}></label>`:''}
      ${allowed?partnerHtml(s.hero)+'<button type="button" class="gbtn main bigGo" id="stGo">출정</button>':'<div class="warn">'+(!hellOpen(s)?'하드 10-6 클리어 후 해금':!Acc.A.user?'로그인 후 출정':!HG.enabled()?'연결 확인 중':HG.HG.features.hell!==HELL_VERSION?'서버 준비 중':'이전 스테이지 클리어 후 해금')+'</div>'}`;
    bindTips(info,s);
    if($('stGo'))$('stGo').onclick=()=>{closeStageSel(true);hooks.start(S.id);};
    if($('hellSkin'))$('hellSkin').onchange=e=>localStorage.setItem('hd3d_hell_skin',e.target.checked?'on':'off');
    if($('hardPartner'))$('hardPartner').onchange=async e=>{const b=e.target;b.disabled=true;const ok=await writePartner(s.hero,b.value);if(b.isConnected){b.disabled=false;b.value=readPartner(s.hero)||'';}if(!ok)banner(Acc.SAVE_WAIT_MESSAGE);};
    return;
  }
  const rewardVersion=HG.available()&&HG.HG.features.hardCollection===1?HARD_REWARD_VERSION:1;
  const extra=collectionCount(S,S.waves,true,!k,rewardVersion);
  const reward = ui.hard ? hardReward(S, S.waves, true, !k, s.hero,undefined,null,rewardVersion) : null;
  info.innerHTML = `<div class="sn">${S.no} · ${S.n}${S.boss ? ' <span class="bossT">챕터 보스</span>' : ''}</div><div class="sd">웨이브 ${S.waves} · 포털 ${S.spawns.length}개 · 몬스터 체력 ×${hpMultiplier.format(S.hp)}</div><div class="prop" style="--cc:${C.color}"><b>${C.propN}</b> ${C.propD}</div>${S.hint ? `<div class="sd">💡 ${esc(S.hint)}</div>` : ''}<div class="conds">${ST.STAR_D.map((d, i) => `<div class="${i < k ? 'got' : ''}">${i < k ? '★' : '☆'} ${d}</div>`).join('')}</div><div class="rw">영혼석 ${ui.hard?reward.souls:ST.stageReward(S.id, !k)}${ui.hard?' · '+(!k&&HG.HG.features.hardFirstBonus===1?'기본 ':'')+'장비 상자 '+reward.items.length+'개':k ? ' (재도전)' : ' + 첫 클리어 장비 1개'}</div>${dropHtml(P.dropPreview(S.id, s.hero, s),extra)}${k&&u&&HG.HG.features.repeatTarget===1?targetHtml(S.id):''}<div class="sd">${esc(selectedSummary(s.hero))}</div>${ui.hard&&HG.HG.features.hardParty===1?partnerHtml(s.hero):''}${u ? '<button class="gbtn main bigGo" id="stGo">⚔ 출정!</button>'+(!ui.hard&&k===3?'<button type="button" class="gbtn" id="stSweep">🧹 소탕</button>':'')+(repeatOffered(S.id)?'<button type="button" class="gbtn" id="stRepeat">자동 진행</button>'+(chainUnlocked()?'':'<div class="scAutoWhy">자동 진행은 한 판씩 · 이어서 반복은 하드 10-6 클리어 후</div>'):!repeatUnlocked()?'<div class="scAutoWhy">🔒 자동 진행은 1-2를 클리어하면 열려요</div>':'') : `<div class="warn">🔒 ${ui.hard?!hardOpen(s)?'일반 10-6 클리어 후 열려요':HG.HG.features.hard!==1?'로그인하고 서버에 연결되면 열려요':'이전 하드 스테이지를 클리어하면 열려요':ST.chapterUnlocked(s, C.id) ? '이전 스테이지를 클리어하면 열려요' : '이전 챕터 보스를 클리어하면 열려요'}</div>`}`;
  mountStageAction('stGo','stRepeat');
  if ($('stGo')) $('stGo').onclick = () => { closeStageSel(true); hooks.start(S.id); }; if ($('stSweep')) $('stSweep').onclick = () => { closeStageSel(true); hooks.sweep?.(); }; bindTips(info, s);
  if ($('stRepeat')) $('stRepeat').onclick = async () => {
    const button=$('stRepeat');if(button.disabled)return;
    if(!repeatAvailable(S.id)){banner(Acc.load().chests.length>=E.CHEST_CAP?'상자 보관함이 가득 찼어요.':Acc.SAVE_WAIT_MESSAGE);return;}
    button.disabled=true;
    if(!await hooks.start(S.id,true)){
      if(button.isConnected)button.disabled=false;
      if(ui.open)banner(Acc.SAVE_WAIT_MESSAGE);
    }
  };
  const bindPreference = (id, read, write) => {
    const control = $(id); if (!control) return;
    control.onchange = async () => {
      const epoch = Acc.sessionId(), selectedStage = ui.sel;
      control.disabled = true;
      const ok = await write(control.value);
      control.disabled = false;
      if (epoch !== Acc.sessionId() || !ui.open || selectedStage !== ui.sel || !$(id)) return;
      $(id).value = read() || '';
      if (!ok) { Snd.play('error'); banner(Acc.SAVE_WAIT_MESSAGE, '#ffb06a', 2000); }
    };
  };
  bindPreference('hardPartner', () => readPartner(s.hero), value => writePartner(s.hero, value));
  bindPreference('repeatTarget', () => readTarget(S.id), value => writeTarget(S.id, value));
}
function floaties(ic) { let h = '<div class="floaties">'; for (let i = 0; i < 14; i++) h += `<i style="left:${(i * 37) % 100}%;animation-delay:${-(i * 1.3) % 9}s;animation-duration:${8 + (i % 5)}s;font-size:${14 + (i % 4) * 6}px">${ic[i % ic.length]}</i>`; return h + '</div>'; }


function dropHtml(D, extra=0) {
  if (!D) return ''; const C = D.set, top = D.grades.lastIndexOf(true);
  const chips = [['weapon', weaponIcon(D.hero)], ['armor', iconKey('armor')], ['acc', iconKey('acc')]].map(([sl, ic]) => `<button class="drc" aria-label="${C.n} ${E.SLOTS[sl]} 미리보기" data-tip="set" data-sl="${sl}" data-g="${top}" data-ch="${D.ch}" data-h="${D.hero}">${ic}<i>${C.badge}</i></button>`).join('');
  const dots = D.grades.map((on, g) => `<i class="gd ${on ? 'on' : ''}" style="--gc:${GRADES[g].c}" title="${GRADES[g].n} ${Math.round(D.odds[g] * 1000) / 10}%"></i>`).join('');
  return `<div class="drop" style="--cc:${C.color}"><div class="drRow"><span class="drL">${C.badge} ${C.n} 세트</span><span class="drChips">${chips}</span><span class="drG">${dots}</span></div>${extra?`<div class="drRow">추가 상자 ${extra}개 · ${collectionOdds(D.ch).map((v,g)=>v?GRADES[g].n+' '+v+'%':'').filter(Boolean).join(' · ')}</div>`:''}</div>`;
}
let tipT = 0;
function bindTips(root, s) {
  const html = b => { const it = sampleItem(+b.dataset.ch, b.dataset.sl === 'weapon' ? b.dataset.h : b.dataset.sl, +b.dataset.g); return `<div class="cxUnseen">견본 · 이 스테이지 최고 등급 ${GRADES[+b.dataset.g].n}</div>${card(it)}`; };
  root.querySelectorAll('.drc').forEach(b => { b.onpointerenter = e => { if (e.pointerType === 'mouse') showTip(b, html(b)); }; b.onpointerleave = e => { if (e.pointerType === 'mouse') hideTip(); };
    b.onclick = e => { e.stopPropagation(); showTip(b, html(b)); clearTimeout(tipT); tipT = setTimeout(hideTip, 3200); Snd.play('select'); }; });
}

HG.onGrowth(()=>{if(ui.open)render();});
document.addEventListener('visibilitychange', () => { if (ui.open && Acc.A.user && document.visibilityState === 'visible') void HG.refresh(); });

function targetHtml(id){const selected=readTarget(id)||'';return `<label class=repeatTarget>반복 상자 1개<select id=repeatTarget aria-label="반복 보상 목표 장비">${['',...REPEAT_ROWS].map(row=>`<option value="${row}" ${row===selected?'selected':''}>${esc(targetLabel(row))}</option>`).join('')}</select></label>`;}

function partnerHtml(main){const selected=readPartner(main);return `<label class="repeatTarget">서브 영웅<select id="hardPartner" aria-label="하드 서브 영웅">${partners(main).map(h=>`<option value="${h}" ${h===selected?'selected':''}>${esc(heroLabel(h))} · Lv.${HG.level(h)}</option>`).join('')}</select></label>`;}

// ---------- 헬 · 지옥의 계약: 계약 고르기 ----------
function renderInferno(S,C,s,u,k,info){
  const ready=!!Acc.A.user&&HG.enabled()&&HG.HG.features.inferno===INFERNO_VERSION;
  const allowed=u&&ready, picked=HG.readPacts(), heat=heatOf(picked), best=s.growth?.inferno?.best?.[S.id];
  const souls=infernoReward(S,S.waves,true,!k,s.hero,heat,()=>.5).souls, star=infernoStars(heat,true);
  const boss=ETYPES[S.bossType]?.n||'챕터 보스';
  const rows=PACTS.map(p=>{const on=picked.includes(p.id),full=!on&&picked.length>=PACT_MAX;
    return `<label class="pactRow${on?' on':''}${full?' full':''}"><input type="checkbox" data-pact="${p.id}" ${on?'checked':''} ${full?'disabled':''}><span class="pactIco" aria-hidden="true">${p.icon}</span><b>${p.n}</b><small>${p.d}</small><i>+${p.heat}</i></label>`;}).join('');
  info.innerHTML=`<div class="sn">${S.no} · ${S.n} <span class="bossT">${esc(boss)}</span></div>
    <div class="sd">웨이브 ${S.waves} · 하드 ${S.ch}장 보스 맵 · 적 체력·공격 강화</div>
    <div class="prop" style="--cc:${C.color}"><b>지옥의 계약</b> 계약을 걸수록 업화 점수와 보상이 올라가요 (최대 ${PACT_MAX}개)</div>
    <div class="pactList" id="pactList">${rows}</div>
    <div class="pactHeat">🔥 업화 <b>${heat}</b> · 승리 시 ${'★'.repeat(star)}${'☆'.repeat(3-star)}${best!==undefined?` · 최고 업화 ${best}`:''}</div>
    <div class="sd">★ 클리어 · ★★ 업화 6 이상 · ★★★ 업화 10 이상</div>
    <div class="rw">보상 <b>🔮 영혼석 약 ${souls}</b> · 업화 1점당 +10%</div>
    ${allowed?partnerHtml(s.hero)+'<button type="button" class="gbtn main bigGo" id="stGo">🔥 계약하고 출정</button>':'<div class="warn">'+(!infernoOpen(s)?'하드 10-6 클리어 후 해금':!Acc.A.user?'로그인 후 출정':!HG.enabled()?'연결 확인 중':HG.HG.features.inferno!==INFERNO_VERSION?'서버 업데이트 후 열려요':'이전 헬 스테이지 클리어 후 해금')+'</div>'}`;
  bindTips(info,s); mountStageAction('stGo');
  for(const b of info.querySelectorAll('[data-pact]'))b.onchange=()=>{const id=b.dataset.pact,cur=HG.readPacts();HG.writePacts(b.checked?[...cur,id]:cur.filter(x=>x!==id));Snd.play('select');render();};
  if($('stGo'))$('stGo').onclick=()=>{closeStageSel(true);hooks.start(S.id);};
  if($('hardPartner'))$('hardPartner').onchange=async e=>{const b=e.target;b.disabled=true;const ok=await writePartner(s.hero,b.value);if(b.isConnected){b.disabled=false;b.value=readPartner(s.hero)||'';}if(!ok)banner(Acc.SAVE_WAIT_MESSAGE);};
}
