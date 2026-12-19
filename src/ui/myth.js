// 🦊 실비아의 교환소 (2026-12-19): 실비아의 조각으로 신화 장비·던전 입장권·소탕권을 사고, 신화 장비를 초월하고, 소탕권을 쓴다.
// 규칙·수치는 account/myth.js · account/progress.js(sweep) · 서버 동작은 account/direct-town.js (myth_buy / myth_up / sweep), 던전 소탕은 server/dungeon.mjs.
import { $, esc } from '../core/util.js';
import { G } from '../core/state.js';
import { Snd } from '../audio/audio.js';
import { definePanel, closePanels } from './panel.js';
import { askConfirm } from './confirm.js';
import { banner } from './hud.js';
import { card, tile, icon } from './itemview.js';
import * as Acc from '../account/account.js';
import * as E from '../account/equip.js';
import * as P from '../account/progress.js';
import * as M from '../account/myth.js';
import * as ST from '../data/stages.js';
import * as DS from '../account/dungeon.js';
import * as Sh from '../account/shop.js';
import { BOSS_SETS, MYTH_T, isMyth, mythSpec } from '../data/boss-sets.js';
import { runDirectGear, directGearEnabled } from '../account/direct-gear-client.js';

const WHY = {
  poor: '실비아의 조각이 부족해요.',
  cap: '오늘은 더 살 수 없어요. 한국 시간 0시에 초기화돼요.',
  full: '가방이 가득 찼어요.',
  hold: '더 가질 수 없어요.',
  max: '이미 5초월이에요.',
  kind: '같은 부위의 신화 장비만 재료로 쓸 수 있어요.',
  worn: '장착했거나 잠근 장비는 재료로 쓸 수 없어요.',
  stars: '별 3개로 깬 스테이지만 소탕할 수 있어요.',
  ticket: '소탕권이 없어요.',
  lack: '재료가 모자라요.',
  none: '할 수 없는 동작이에요.',
  pending: Acc.SAVE_WAIT_MESSAGE,
};
let open = false,
  view = 'shop',
  busy = false,
  pick = null,
  last = null;
export function initMythUI() {
  if ($('mythPanel')) return;
  const p = document.createElement('div');
  p.id = 'mythPanel';
  p.className = 'gpanel bigPanel wide ui-panel ui-panel--wide hidden';
  $('scr_town').appendChild(p);
}
// 로그인: 서버 동작 1번 · 게스트: 같은 순수 함수를 이 기기 저장에 바로
async function call(cmd, local) {
  if (busy) return null;
  busy = true;
  render();
  const epoch = Acc.sessionId();
  let out;
  try {
    if (directGearEnabled()) [out] = await runDirectGear([cmd]);
    else if (Acc.A.user) out = { ok: false, reason: 'pending' };
    else
      Acc.update(d => {
        const o = local(P.clean(d));
        out = { ok: o[1] === 'ok', reason: o[1], got: o[2] };
        return o[0];
      });
  } catch (e) {
    out = { ok: false, reason: 'pending', msg: e?.message };
  }
  busy = false;
  if (epoch !== Acc.sessionId()) return null;
  if (!out?.ok) {
    Snd.play('error');
    banner(WHY[out?.reason] || out?.msg || '실패했어요.', '#ffb06a', 2200);
  }

  if (open) render();
  return out;
}
const tabs = () =>
  `<div class="ftabs" id="mythTabs">${[
    ['store', '💰 상점'],
    ['shop', '🦊 교환'],
    ['up', '❖ 초월'],
    ['sweep', '🧹 소탕'],
  ]
    .map(([k, n]) => `<button class="ftab${view === k ? ' on' : ''}" data-view="${k}">${n}</button>`)
    .join('')}</div>`;
const head = v =>
  `<button id="mythClose" class="gbtn sm xbtn ui-x">✕</button><div class="gtitle">💰 상점</div>${tabs()}<div class="mythWallet"><span>❖ 실비아의 조각 <b id="mythSh">${v.sh}</b></span><span>🎟 던전 입장권 <b>${v.tk}</b></span><span>🧹 소탕권 <b>${v.sw}</b></span></div>`;

function shopHtml(s, v) {
  const S = M.MYTH.shop,
    set = BOSS_SETS[M.MYTH.set];
  const gear = E.SLOT_KEYS.map(sl => {
    const spec = mythSpec(sl),
      name = set.names[sl === 'weapon' ? set.hero : sl][set.grade],
      main = set.main[sl];
    return `<div class="mythIt gear${v.sh < S.gear.price ? ' lack' : ''}"><span class="mythIc">${icon({ ...spec, g: spec.g })}</span><b>${esc(name)}</b><small>${E.STAT[main[0]]} +${main[1]}% · ${E.SLOTS[sl]}</small><button class="gbtn sm" data-buy="gear" data-slot="${sl}" ${busy || v.sh < S.gear.price ? 'disabled' : ''}>❖ ${S.gear.price}</button></div>`;
  }).join('');
  const use = [
    ['ticket', '🎟', '던전 입장권', '영혼석 던전에 한 번 더 들어갑니다'],
    ['sweep', '🧹', '소탕권', '별 3개 스테이지·던전을 바로 정산합니다'],
  ]
    .map(([k, ic, n, d]) => {
      const left = S[k].daily - v.bought[k],
        off = busy || left <= 0 || v.sh < S[k].price;
      return `<div class="mythIt${left <= 0 ? ' own' : v.sh < S[k].price ? ' lack' : ''}"><span class="mythIc">${ic}</span><b>${n}</b><small>${d}<br>오늘 ${v.bought[k]}/${S[k].daily}회</small><button class="gbtn sm" data-buy="${k}" ${off ? 'disabled' : ''}>${left <= 0 ? '오늘 구매 끝' : `❖ ${S[k].price}`}</button></div>`;
    })
    .join('');
  return `<div class="labSub">${esc(set.n)} · 진서윤 전용 신화 장비 · 조각은 실비아를 쓰러뜨리면 얻습니다</div><div class="mythShop">${gear}${use}</div>
    <div class="mythSet">${set.bonuses.map(b => `<div><b>${b.pieces}세트</b> ${esc(b.desc)}</div>`).join('')}<div><b>초월</b> 같은 부위 신화 장비를 재료로 최대 ${MYTH_T}단계 (1초월 2개 · 2초월 4개 · 3초월 6개 · 4초월 8개 · 5초월 10개) · 단계마다 그 부위 주 능력치 +20%</div></div>
    <div class="dgInfo"><small>구매 횟수는 매일 한국 시간 0시에 초기화됩니다.</small></div>`;
}
function upHtml(s) {
  const list = s.inv.filter(isMyth);
  if (!list.length)
    return '<div class="mythEmpty">가방에 신화 장비가 없어요. 교환 탭에서 조각으로 살 수 있습니다.</div>';
  const a = list.find(x => x.id === pick) || null,
    pk = a ? M.transcendPick(s, a.id) : null,
    after = pk ? { ...a, t: (a.t || 0) + 1 } : null,
    label = !pk
      ? '이미 5초월'
      : pk.mats
        ? `❖ ${after.t}초월 (재료 ${pk.mats.length}개 사용 · 보유 ${pk.have}/${pk.need})`
        : `재료 부족: 같은 부위 신화 장비 ${pk.need}개 필요 (보유 ${pk.have})`;
  return `<div class="labSub">초월할 신화 장비를 고르세요 (가방에 있는 장비만) · 재료: ${[1, 2, 3, 4, 5].map(t => `${t}초월 ${2 * t}개`).join(' · ')}</div><div class="mythInv">${list.map(it => tile(it, s, it.id === pick ? 'sel' : '')).join('')}</div>
    ${
      a
        ? `<div class="mythUp"><div>${card(a)}</div><div class="mythArrow">→</div><div>${after ? card(after, a) : '<div class="icard empty">최대 단계</div>'}</div></div>
    <div class="dgGo"><button id="mythUpBtn" class="gbtn main" ${busy || !pk?.mats ? 'disabled' : ''}>${label}</button></div>`
        : ''
    }`;
}
function sweepHtml(s, v) {
  const chs = ST.CHAPTERS.map(c => ({ c, list: c.stages.filter(x => (s.st || {})[x.id] === 3) })).filter(
    x => x.list.length,
  );
  const res = last
    ? `<div class="mythRes">${esc(last.title)} · 영혼석 <b>+${last.souls}</b>${last.chests ? ` · 상자 <b>${last.chests}</b>개` : ''}${last.medals ? ` · 🏅 <b>+${last.medals}</b>` : ''}${last.note ? `<br><small>${esc(last.note)}</small>` : ''}</div>`
    : '';
  const dg = Acc.A.user
    ? `<div class="mythDg"><b>🔮 영혼석 던전 소탕</b><small>소탕권 1장 + 입장 1회(오늘 무료 입장, 없으면 입장권) · 10층을 끝까지 깬 기록 필요 · 10층 완주 보상</small><button id="mythDgSweep" class="gbtn sm" ${busy || v.sw < 1 ? 'disabled' : ''}>🧹 던전 소탕</button></div>`
    : '<div class="mythDg"><b>🔮 영혼석 던전 소탕</b><small>로그인한 계정만 쓸 수 있어요.</small></div>';
  return `<div class="labSub">소탕권 1장으로 별 3개 스테이지를 바로 정산합니다 · 실비아와 손님은 나오지 않습니다</div>${res}${dg}
    ${
      chs.length
        ? chs
            .map(
              ({ c, list }) =>
                `<div class="mythCh"><small>${esc(c.n)}</small><div>${list.map(x => `<button class="gbtn sm" data-sweep="${x.id}" ${busy || v.sw < 1 ? 'disabled' : ''}>${esc(x.no || x.id)}</button>`).join('')}</div></div>`,
            )
            .join('')
        : '<div class="mythEmpty">별 3개로 깬 스테이지가 아직 없어요.</div>'
    }`;
}
function render() {
  const p = $('mythPanel');
  if (!p) return;
  const s = Acc.load(),
    v = M.mythView(s);
  p.innerHTML =
    head(v) +
    `<div class="mythBody">${view === 'shop' ? shopHtml(s, v) : view === 'up' ? upHtml(s) : sweepHtml(s, v)}</div>`;
  $('mythClose').onclick = () => closeMyth();
  p.querySelectorAll('#mythTabs [data-view]').forEach(
    b =>
      (b.onclick = () => {
        if (view === b.dataset.view) return;
        Snd.play('ui');
        if (b.dataset.view === 'store') {
          closeMyth(true);
          document.querySelector('#twRail .railBtn[data-go="shop"]')?.click();
          return;
        }
        view = b.dataset.view;
        render();
      }),
  );
  p.querySelectorAll('[data-buy]').forEach(b => (b.onclick = () => buy(b.dataset.buy, b.dataset.slot)));
  p.querySelectorAll('.mythInv .itile').forEach(
    b =>
      (b.onclick = () => {
        Snd.play('select');
        pick = b.dataset.id;
        render();
      }),
  );
  if ($('mythUpBtn')) $('mythUpBtn').onclick = () => transcend();
  p.querySelectorAll('[data-sweep]').forEach(b => (b.onclick = () => sweep(b.dataset.sweep)));
  if ($('mythDgSweep')) $('mythDgSweep').onclick = () => dungeonSweep();
}
async function buy(item, slot) {
  const S = M.MYTH.shop[item];
  if (!S || busy) return;
  const set = BOSS_SETS[M.MYTH.set],
    name =
      item === 'gear'
        ? set.names[slot === 'weapon' ? set.hero : slot][set.grade]
        : item === 'ticket'
          ? '던전 입장권'
          : '소탕권';
  if (
    !(await askConfirm({
      title: '실비아의 교환소',
      icon: '❖',
      body: `${name}: 실비아의 조각 ${S.price}개로 바꿀까요?`,
      ok: '교환',
    })) ||
    busy
  )
    return;
  const r = await call({ p_action: 'myth_buy', p_item: item, ...(item === 'gear' ? { p_slot: slot } : {}) }, d =>
    M.mythBuy(d, item, slot),
  );
  G.mythLast = r;
  if (r?.ok) {
    Snd.play('confirm');
    banner(item === 'gear' ? `${name} 획득! 가방에 들어갔어요.` : `${name} 1장 획득!`, '#ffb0d6', 2200);
  }
}
async function transcend() {
  const s = Acc.load(),
    a = s.inv.find(x => x.id === pick);
  if (!a || busy) return;
  const pk = M.transcendPick(s, a.id);
  if (!pk?.mats) return;
  if (
    !(await askConfirm({
      title: '초월',
      icon: '❖',
      body: `${a.n}: ${(a.t || 0) + 1}초월할까요? 같은 부위 신화 장비 ${pk.mats.length}개가 재료로 사라집니다.`,
      ok: '초월',
    })) ||
    busy
  )
    return;
  const r = await call({ p_action: 'myth_up', p_item: a.id, p_source: pk.mats.join(',') }, d =>
    M.transcend(d, a.id, pk.mats),
  );
  G.mythLast = r;
  if (r?.ok) {
    Snd.play('levelUp');
    banner(`초월 ${r.got.t}단계!`, '#ffb0d6', 2200);
  }
}
async function sweep(id) {
  const S = ST.STAGES[id];
  if (!S || busy) return;
  if (
    !(await askConfirm({
      title: '소탕',
      icon: '🧹',
      body: `${S.no || id} ${S.n}: 소탕권 1장으로 소탕할까요?`,
      ok: '소탕',
    })) ||
    busy
  )
    return;
  const r = await call({ p_action: 'sweep', p_item: id }, d => P.sweep(d, id));
  G.mythLast = r;
  if (r?.ok) {
    Snd.play('confirm');
    last = {
      title: `${S.no || id} 소탕 완료`,
      souls: r.got.souls,
      chests: (r.got.loot || []).filter(x => x.chest).length,
    };
    render();
  }
}
async function dungeonSweep() {
  if (busy) return;
  if (
    !(await askConfirm({
      title: '던전 소탕',
      icon: '🧹',
      body: '소탕권 1장과 입장 1회를 써서 영혼석 던전 10층 완주 보상을 받을까요?',
      ok: '소탕',
    })) ||
    busy
  )
    return;
  busy = true;
  render();
  const epoch = Acc.sessionId(),
    r = await DS.dgSweep(Acc.load().hero);
  let claimed = false;
  if (r.ok && r.mail) {
    try {
      claimed = !!(await Sh.claim(r.mail, { quiet: true }))?.ok;
      if (claimed) await Acc.flush();
    } catch (e) {
      claimed = false;
    }
  }
  busy = false;
  if (epoch !== Acc.sessionId()) return;
  G.mythLast = r;
  if (r.ok) {
    Snd.play('confirm');
    last = {
      title: '영혼석 던전 소탕 완료',
      souls: r.souls,
      medals: r.medals,
      chests: claimed ? 1 : 0,
      note: claimed ? '' : '보상은 우편함에서 받을 수 있어요.',
    };
  } else {
    Snd.play('error');
    banner(r.msg, '#ffb06a', 2600);
  }

  if (open) render();
}
export function openMyth(v) {
  closePanels('myth');
  open = true;
  if (v) view = v;
  last = null;
  MP.show();
  Snd.play('ui');
  render();
}
const MP = definePanel('myth', { id: 'mythPanel', z: 40, isOpen: () => open, close: q => closeMyth(q) });
export function closeMyth(quiet) {
  if (!open) return;
  open = false;
  MP.hide();
  if (!quiet) Snd.play('ui');
}
G.openMyth = openMyth;
// 다른 시설 버튼을 누르면 교환소는 닫는다 (레일 버튼이 전파를 막으므로 캡처 단계에서)
if (typeof document !== 'undefined')
  document.addEventListener(
    'click',
    e => {
      const tab = e.target.closest?.('#shopMythTabs [data-myth]');
      if (tab) return openMyth(tab.dataset.myth); // 상점 화면의 탭 → 교환 · 초월 · 소탕
      if (!open || e.target.closest?.('#mythPanel,#gConfirm')) return;
      const b = e.target.closest?.('.railBtn,#twGo,#twMail,#twMenu,#twPractice');
      if (b && b.dataset.go !== 'myth' && b.id !== 'twMore') closeMyth(true);
    },
    true,
  );
