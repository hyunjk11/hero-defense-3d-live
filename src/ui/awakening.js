import * as HG from '../account/hero-growth.js';
import * as Acc from '../account/account.js';
import { heroOwned } from '../account/shop.js';
import { awakeningHero, awakeningLevel, awakeningQuote, awakeningMods, awakeningSkillName, AWAKENING_MAX } from '../data/awakening.js';
import { G } from '../core/state.js';

const $ = id => document.getElementById(id);
const current = () => Acc.A.user?.id + ':' + Acc.sessionId();
let hero, owner, target, previous, pending = null, message = '';
const num = n => n.toLocaleString('ko-KR');
const costText = q => [q.xp&&num(q.xp)+' XP',q.souls&&'영혼석 '+num(q.souls),q.steel&&'강철 '+num(q.steel),q.crystal&&'마력석 '+num(q.crystal)].filter(Boolean).join(' · ');
const setTarget = n => { target = n; const i = $('awTarget'); if (i) i.value = n; };
function affordable(g,save,h,level) { let n = level; while (n < AWAKENING_MAX && awakeningQuote(g,save,h,n+1).ok) n++; return n; }
const town = () => G.screen === 'town' && !$('statPanel')?.classList.contains('hidden');

async function apply(level) {
  if (!town() || !HG.enabled() || !HG.awakeningEnabled() || !heroOwned(hero) || pending?.owner === current()) return;
  const s = Acc.load(), g = HG.HG.growth;
  if (!awakeningQuote(g,s,hero,level).ok) return;
  const job = { hero, owner:current() };
  pending = job; message = ''; renderAwakening(hero,s);
  try {
    const r = await HG.awaken(job.hero,level);
    if (job.owner !== current() || hero !== job.hero) return;
    message = r.ok ? '' : r.reason === 'conflict' ? '다른 기기에서 변경됐어요. 다시 확인해 주세요.' : HG.HG.message || '각성하지 못했어요. 잠시 후 다시 시도해 주세요.';
  } finally {
    if (pending === job) pending = null;
    if (town()) renderAwakening(hero,Acc.load());
  }
}

async function toggleSkill() {
  if (!town() || !HG.enabled() || !HG.awakeningSkillServer() || pending?.owner === current() || Acc.serverSaveState()) return;
  const job = {hero, owner:current()};
  pending=job;message='';renderAwakening(job.hero,Acc.load());
  try {
    const r=await HG.setAwakeningSkill(job.hero,!HG.awakeningSkill(job.hero));
    if (job.owner!==current() || hero!==job.hero) return;
    message=r.ok?'':r.reason==='conflict'?'다른 기기의 선택을 불러왔어요.':'스킬 선택을 확인하지 못했어요.';
  } finally {
    if(pending===job)pending=null;
    if(town())renderAwakening(hero,Acc.load());
  }
}

export function renderAwakening(selected,save) {
  const host = $('awCard');
  if (!host) return;
  if (!HG.awakeningEnabled() || !awakeningHero(selected) || !heroOwned(selected)) {
    host.classList.add('hidden'); return;
  }
  const g = HG.HG.growth, adv = save.adv?.[selected], branch = typeof adv === 'string' ? adv : adv?.b ?? adv?.k;
  const level = awakeningLevel(g,selected,adv);
  const unlock = awakeningQuote(g,save,selected,0);
  // 잠겨 있을 때도 무엇이 더 필요한지 보여 줌 (예전엔 카드가 통째로 숨어서 각성이 있는지조차 알 수 없었음)
  const locked = level === null && !unlock.ok;
  const lockText = !locked ? '' : unlock.reason === 'unsupported' ? '전직을 마치면 각성할 수 있어요.'
    : unlock.reason === 'base_level' ? '영웅 Lv.50 에 각성할 수 있어요.'
    : unlock.reason === 'permanent' ? '영구 강화 공격·체력 Lv.15 가 필요해요.' : '아직 각성할 수 없어요.';
  if (!host.firstElementChild) {
    host.innerHTML = `<div class="awHeading"><strong id="awTitle"></strong><button type="button" id="awSkill" class="gbtn" aria-label="각성 스킬"></button></div>
      <p id="awBonus"></p><button type="button" id="awUnlock" class="gbtn main">각성</button>
      <div id="awTrain"><div class="xpChoices" role="group" aria-label="각성 레벨 상승 선택"><button type="button" id="awOne">+1 레벨</button><button type="button" id="awFive">+5 레벨</button><button type="button" id="awMax">가능한 최대</button></div>
      <div class="xpTargetRow"><label for="awTarget">목표 각성 레벨</label><input id="awTarget" type="number" min="1" max="${AWAKENING_MAX}" step="1" inputmode="numeric"><span id="awNext"></span></div>
      <div id="awPreview"></div><div class="xpActions"><button type="button" id="awConfirm" class="gbtn main"></button><button type="button" id="awCancel" class="gbtn">선택 취소</button></div></div><p id="awMessage" role="status"></p>`;
    $('awUnlock').onclick = () => void apply(0);
    $('awConfirm').onclick = () => void apply(target);
    // 각성 전 레벨업과 같은 조작: +1 / +5 / 가능한 최대 / 목표 레벨 직접 입력 / 선택 취소
    for (const [id,n] of [['awOne',1],['awFive',5],['awMax',null]]) $(id).onclick = () => {
      const s = Acc.load();
      setTarget(n === null ? affordable(HG.HG.growth,s,hero,previous) : Math.min(AWAKENING_MAX,previous+n)); message = ''; renderAwakening(hero,s);
    };
    $('awTarget').oninput = () => { target = Number($('awTarget').value); message = ''; renderAwakening(hero,Acc.load()); };
    $('awCancel').onclick = () => { setTarget(Math.min(AWAKENING_MAX,previous+1)); message = '선택을 취소했습니다. 재화를 사용하지 않았습니다.'; renderAwakening(hero,Acc.load()); };
    $('awSkill').onclick = () => void toggleSkill();
  }
  if (selected !== hero || current() !== owner || previous !== level) {
    hero = selected; owner = current(); previous = level; message = ''; setTarget(Math.min(AWAKENING_MAX,(level ?? -1) + 1));
  }
  host.classList.remove('hidden');
  const busy = pending?.owner === current() || !!Acc.serverSaveState();
  const disabled = busy || !HG.enabled();
  const skill = HG.awakeningSkill(hero);
  $('awTitle').textContent = level === null ? (locked ? '각성 · 잠김' : '각성') : `각성 Lv.${level}`;
  const stats = awakeningMods(level);
  $('awBonus').textContent = locked ? lockText
    : level === null ? `각성하면 E 스킬이 「${awakeningSkillName(hero,branch)}」(으)로 강화되고, 각성 레벨마다 공격 +0.6% · 체력 +0.4%`
    : `공격 +${num(Math.round((stats.dmg-1)*1000)/10)}% · 체력 +${num(Math.round((stats.hp-1)*1000)/10)}%`;
  $('awSkill').classList.toggle('hidden',level === null);
  $('awSkill').textContent = skill ? awakeningSkillName(hero,branch) || '각성 스킬' : '기본 스킬';
  $('awSkill').setAttribute('aria-pressed',String(skill));
  $('awSkill').disabled = disabled || !HG.awakeningSkillServer();
  $('awUnlock').classList.toggle('hidden',level !== null);
  $('awUnlock').disabled = disabled || locked;
  $('awTrain').classList.toggle('hidden',level === null || level >= AWAKENING_MAX);
  $('awMessage').textContent = busy ? HG.HG.message || '저장 확인 중…' : message;
  if (level === null || level >= AWAKENING_MAX) return;
  const q = awakeningQuote(g,save,hero,target), valid = q.reason === null || q.reason === 'poor';
  const maxTarget = affordable(g,save,hero,level), one = awakeningQuote(g,save,hero,level+1);
  $('awTarget').min = level+1; $('awTarget').disabled = disabled;
  $('awOne').disabled = $('awFive').disabled = $('awCancel').disabled = disabled;
  $('awMax').disabled = disabled || maxTarget <= level;
  $('awNext').textContent = '다음 레벨 ' + costText(one);
  // 무엇이 모자라 버튼이 꺼졌는지 미리보기에서 바로 알려 줌
  const short = [[q.xp,g.balance||0,'XP'],[q.souls,save.souls||0,'영혼석'],[q.steel,save.mat?.steel||0,'강철'],[q.crystal,save.mat?.crystal||0,'마력석']]
    .filter(([need,have]) => need > have).map(([need,have,name]) => `${name} ${num(need-have)}`);
  const next = awakeningMods(target), pct = x => num(Math.round((x-1)*1000)/10) + '%';
  $('awPreview').innerHTML = !valid ? `<p class="xpError">현재보다 높은 정수 레벨을 선택해 주세요. (최대 ${AWAKENING_MAX})</p>` :
    `<div class="xpCost"><b>각성 Lv.${level} → Lv.${target}</b><span>필요 <strong>${costText(q)}</strong></span>${short.length?`<span class="xpError">부족 ${short.join(' · ')}</span>`:''}</div>
    <div class="xpDeltas">${[['공격력',stats.dmg,next.dmg],['체력',stats.hp,next.hp]].map(([n,a,b])=>`<div><span>${n}</span><b>+${pct(a)} → <em>+${pct(b)}</em></b></div>`).join('')}</div>`;
  $('awConfirm').disabled = disabled || !q.ok;
  $('awConfirm').textContent = busy ? '처리 확인 중…' : valid ? `각성 ${target-level}레벨 올리기 (Lv.${target})` : '각성 레벨 올리기';
}
