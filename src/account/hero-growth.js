import { HELL_VERSION, relicOf } from '../data/hell.js';
import { INFERNO_VERSION, cleanPacts } from '../data/inferno.js';
// 헬 계약 선택 (이 기기에 저장, 출정할 때 서버가 다시 검증)
const PACT_KEY='hd3d_live_inferno_pacts';
export const readPacts=()=>{try{return cleanPacts(JSON.parse(localStorage.getItem(PACT_KEY)||'[]'))||[];}catch{return [];}};
export const writePacts=list=>{const c=cleanPacts(list);if(c)try{localStorage.setItem(PACT_KEY,JSON.stringify(c));}catch{}return c;};
export const infernoEnabled=()=>!!Acc.A.user&&enabled()&&HG.features.inferno===INFERNO_VERSION;
import { CASTLE_RESEARCH_MAX } from '../data/endgame-research.js';
import { HARD_PARTY_VERSION } from '../data/hard-party.js';
import { readTarget } from './repeat-target.js';
import { cleanTarget } from '../data/repeat-target.js';
import * as Acc from './account.js';
import * as H from '../data/hero-growth.js';
import { localGrowth } from './growth-ledger.js';
import { CLASSES } from '../data/heroes.js';
import { ls } from '../core/store.js';
import { durableSet } from './durable.js';
import { isMissingErr } from './adminlogic.js';
import { AWAKENING_VERSION, AWAKENING_SKILL_VERSION, awakeningSkillOn } from '../data/awakening.js';

export const HG = { owner: null, session: -1, status: 'idle', growth: null, message: '', pending: 0, hasInvestment: false, rewardXP: {}, hardRewards: {}, hardClearReceipt: null, features: {}, buildBusy:false };
const listeners = [], prefix = 'hd3d_live_growth_v1_', guestKey = prefix + 'guest_ledger';
const owner = () => Acc.A.user?.id || (Acc.A.mode === 'guest' ? 'guest' : null);
const stamp = () => owner() + ':' + Acc.sessionId();
const parse = k => { const s = ls.get(k); if (!s) return null; try { return JSON.parse(s); } catch { throw new Error('XP 저장 기록을 읽지 못했습니다. 복구 전에는 변경하지 않습니다.'); } };
const write = (k, d) => durableSet(k, JSON.stringify(d));
const emit = () => listeners.forEach(f => f());
export const onGrowth = f => listeners.push(f);
export const enabled = () => HG.owner === owner() && HG.session === Acc.sessionId() && HG.status === 'ready';
export const available = () => HG.owner === owner() && HG.session === Acc.sessionId() && !!HG.growth && ['ready', 'offline'].includes(HG.status);
export const viewSave = (s = Acc.load()) => ({ ...s, growth: available() ? HG.growth : null });
export const awakeningEnabled = () => !!Acc.A.user && available() && HG.features.awakening === AWAKENING_VERSION;
export const awakeningSkillServer = () => awakeningEnabled() && HG.features.awakeningSkill === AWAKENING_SKILL_VERSION;
export const awakeningSkill = h => awakeningEnabled() && awakeningSkillOn(HG.growth,h);
export async function setAwakeningSkill(h, on) {
  const u = owner(), s = stamp();
  if (!enabled() || !awakeningSkillServer() || typeof on !== 'boolean' || !Acc.saveAllowed()) return {ok:false,reason:'not_ready'};
  try {
    return await locked(u, async () => {
      if (!valid(s) || !enabled() || !awakeningSkillServer() || !Acc.saveAllowed()) return {ok:false,reason:'not_ready'};
      const a = {p_id:crypto.randomUUID(),p_hero:h,p_on:on,p_revision:HG.growth.rev};
      let r;
      try { r = await rpc(u, 'awakening_skill', a); }
      catch (error) { if (!valid(s)) return {ok:false,reason:'account_changed'}; r = await rpc(u, 'awakening_skill', a); }
      if (!valid(s)) return {ok:false,reason:'account_changed'};
      accept(r,s);
      return r;
    });
  } catch {
    if (valid(s)) await refresh();
    return {ok:false,reason:'pending'};
  }
}
export async function changeHellRelic(action, id) {
  const u=owner(), s=stamp();
  const allowed=()=>!!Acc.A.user&&enabled()&&HG.features.hell===HELL_VERSION&&Acc.saveAllowed();
  if(!allowed()||!relicOf(id)||!['craft','equip'].includes(action))return {ok:false,reason:'not_ready'};
  try {
    return await locked(u,async()=>{
      if(!valid(s)||!allowed())return {ok:false,reason:'not_ready'};
      const out=readOut(u);
      if(pendingCount(out))return {ok:false,reason:'pending'};
      out.hellRelic={p_id:crypto.randomUUID(),p_revision:HG.growth.rev,p_action:action,p_relic:id};
      write(outKey(u),out); HG.pending=pendingCount(out);emit();
      return await settleHellRelic(u,s,out)||{ok:false,reason:'pending'};
    });
  } catch {if(valid(s))void refresh();return {ok:false,reason:'pending'};}
}
async function settleHellRelic(u,s,out) {
  const args=out.hellRelic;
  const r=await rpc(u,'hell_relic',args);
  if(!valid(s)||typeof r.ok!=='boolean')return null;
  accept(r,s);delete out.hellRelic;write(outKey(u),out);HG.pending=pendingCount(out);emit();return r;
}
export const sortieSettingsEnabled = () => !!Acc.A.user && available() && HG.features.sortieSettings === 1;
const pendingHellRelic=()=>{try{const u=owner();return !!u&&!!readOut(u).hellRelic;}catch{return true;}};
export const pendingSortieSettings = () => { try { const u = owner(); return !!u && u !== 'guest' && !!readOut(u).sortieSettings; } catch { return true; } };
// A lost response is retried with its original request ID and revision, never
// with a new revision that might overwrite a selection made on another device.
export async function changeSortieSettings(kind, value, options = {}) {
  const u = owner(), s = stamp();
  if (!enabled() || !sortieSettingsEnabled() || !Acc.saveAllowed()) return false;
  try {
    return await locked(u, async () => {
      if (!valid(s) || !enabled() || !sortieSettingsEnabled() || !Acc.saveAllowed()) return false;
      const out = readOut(u);
      if (out.sortieSettings || out.awakening || out.investment || out.build) return false;
      out.sortieSettings = { p_id: crypto.randomUUID(), p_revision: HG.growth.rev, p_kind: kind, p_value: value, ...options };
      write(outKey(u), out); HG.pending = pendingCount(out); emit();
      return (await settleSortieSettings(u, s, out))?.ok === true;
    });
  } catch { return false; }
}
async function settleSortieSettings(u, s, out) {
  const args = out.sortieSettings, hard = args.p_kind === 'hard';
  const alreadyMarked = Acc.serverSaveState()?.token === args.p_id;
  const lease = hard ? Acc.beginServerSave(args.p_id) : null;
  let done = false;
  try {
    if (lease && ((!alreadyMarked && !await Acc.flush()) || !valid(s) || !Acc.markServerSave(lease))) return null;
    const result = await rpc(u, 'sortie_settings', args);
    if (!valid(s) || typeof result.ok !== 'boolean') return null;
    if (lease && (!await Acc.reloadAuthoritative() || !valid(s))) return null;
    accept(result, s);
    if (lease) Acc.finishServerSave(lease, true);
    done = true; delete out.sortieSettings; write(outKey(u), out);
    HG.pending = pendingCount(out); emit(); return result;
  } finally { if (lease && !done) Acc.finishServerSave(lease, false); }
}
export const level = h => available() ? H.levelOf(HG.growth.xp[h]) : 1;
const valid = s => s === stamp();
async function locked(u, fn) {
  if (!globalThis.navigator?.locks) throw new Error('안전한 XP 저장을 위해 브라우저 업데이트가 필요합니다.');
  return navigator.locks.request(prefix + u, fn);
}
function accept(r, s) { if (!valid(s)) return false; if (r?.growth && (!HG.growth || r.growth.rev >= HG.growth.rev)) { if (Object.hasOwn(r, 'battlePartner')) HG.battlePartner = r.battlePartner; HG.growth = H.cleanGrowth(r.growth); if (owner() !== 'guest') write(prefix + owner() + '_cache', HG.growth); } emit(); return true; }
async function rpc(u, name, args) {
  if (u === 'guest') {
    const r = localGrowth(parse(guestKey), name, args, Acc.load(), h => !!CLASSES[h] && !CLASSES[h].paid);
    write(guestKey, r.doc); return r.result;
  }
  if (owner() !== u || !Acc.ready()) throw new Error('원래 계정으로 로그인하고 저장 동기화를 완료해 주세요.');
  const r = await Acc.A.sb.rpc((['spire_finish', 'spire_ping', 'dungeon_ping'].includes(name) ? 'hd3d_' : 'hd3d_growth_') + name, args);
  if (r?.error) throw r.error; if (!r?.data) throw new Error('XP 서버 응답을 확인하지 못했습니다.'); return r.data;
}
const outKey = u => prefix + u + '_outbox';
const readOut = u => parse(outKey(u)) || { rewards: {}, investment: null, dungeon: null, modes: {} };
const pendingCount = out => Object.keys(out.rewards || {}).length + Object.keys(out.modes || {}).length + !!out.investment + !!out.build + !!out.awakening + !!out.sortieSettings + !!out.hellRelic;
export async function retry() {
  const u = owner(), s = stamp(); if (!u || !enabled()) return false;
  return locked(u, async () => {
    if (!valid(s)) return false; const out = readOut(u); HG.hasInvestment = !!out.investment; HG.pending = pendingCount(out);
    if (u === 'guest' && out.dungeon) { const r = await rpc(u, 'dungeon', out.dungeon); if (!valid(s)) return false; accept(r, s); out.dungeon = null; write(outKey(u), out); }
    if (out.awakening && !await settleAwakening(u, s, out)) {
      if (valid(s)) { HG.message = '각성 저장 확인 대기'; emit(); }
      return false;
    }
    if (out.sortieSettings && !await settleSortieSettings(u, s, out)) return false;
    if (out.hellRelic && !await settleHellRelic(u,s,out)) return false;
    if(out.build){const r=await rpc(u,'build',out.build);if(!valid(s))return false;accept(r,s);out.build=null;write(outKey(u),out);if(!r.ok)HG.message='특성 저장: '+r.reason;}
    if (out.investment) {
      const r = await rpc(u, 'invest', out.investment); if (!valid(s)) return false;
      accept(r, s); out.investment = null; HG.hasInvestment = false; write(outKey(u), out);
      if (!r.ok) HG.message = '이전 XP 투자 확인: ' + (r.reason || '실패') + '. 잔액을 확인해 다시 선택해 주세요.';
    }
    for (const [id, m] of Object.entries(out.modes || {})) { const r = await rpc(u, m.name, m.args); if (!valid(s)) return false; accept(r, s); if (r.ok) { delete out.modes[id]; write(outKey(u), out); } else { HG.message = '원정 XP 미확정: ' + r.reason; if (['expired','used','bad_token','unsupported'].includes(r.reason)) { out.failed ||= {}; out.failed[id] = { ...m, reason: r.reason }; delete out.modes[id]; write(outKey(u), out); } } }
    if (Object.keys(out.failed || {}).length) HG.message = '출정 만료 또는 종료로 미확정 XP가 남았습니다. 이미 지급된 XP는 유지됩니다. (기기 기록 보관)';
    for (const [token, a] of Object.entries(out.rewards)) {
      if (!valid(s)) return false;
      const hardFinish=u!=='guest'&&a.p_finish&&/^(hard|hell|inferno)-/.test(a.p_stage||'');
      let lease=null,r;
      try{
        if(hardFinish){lease=Acc.beginServerSave(token);if(!await Acc.flush()||!valid(s)||!Acc.markServerSave(lease))return false;}
        r=await rpc(u,'progress',a);if(!valid(s))return false;accept(r,s);
        if(lease){
          if(!await Acc.reloadAuthoritative()||!valid(s)){HG.message='보상 저장 확인 대기';continue;}
          Acc.finishServerSave(lease,true);lease=null;
        }
        if(!r.ok){HG.message='XP 지급 대기: '+r.reason;continue;}
        HG.rewardXP[token]=r.xp;if(r.hardReward)HG.hardRewards[token]=r.hardReward;
        if(hardFinish&&a.p_win&&r.hardSaved===true&&r.win===true&&r.completed===a.p_completed&&r.hardReward)
          HG.hardClearReceipt={token,stage:a.p_stage,owner:u,session:Acc.sessionId(),completed:r.completed,ok:true,reward:r.hardReward};
      }finally{if(lease)Acc.finishServerSave(lease,false);}
      delete out.rewards[token]; write(outKey(u), out);
    }
    HG.pending = pendingCount(out); emit(); return !HG.pending;
  }).catch(e => { if (valid(s)) { HG.message = 'XP 확인 대기: ' + (e.message || e); emit(); } return false; });
}
let refreshJob = null, refreshedAt = 0;
export function refresh({ maxAgeMs = 0 } = {}) {
  const u = owner(), s = stamp();
  if (refreshJob?.stamp === s) return refreshJob.promise;
  if (enabled() && !HG.pending && maxAgeMs > 0 && Date.now() - refreshedAt < maxAgeMs) return Promise.resolve(true);
  const job = { stamp: s }; refreshJob = job;
  job.promise = (async () => {
    if (!u) return false;
    const hadView = available();
    HG.owner = u; HG.session = Acc.sessionId(); HG.status = hadView ? HG.status : 'loading'; HG.message = ''; if (!hadView && u !== 'guest') { try { HG.growth = H.cleanGrowth(parse(prefix + u + '_cache')); } catch { HG.growth = null; } } emit();
    try {
      // A failed post-commit read sets tables=error. Recover that read before
      // flush's readiness check, without clearing the durable settlement guard.
      const pending = Acc.serverSaveState(), journal = readOut(u);
      HG.pending = pendingCount(journal);
      if (u !== 'guest' && pending && !pending.busy && Acc.A.tables !== 'ok' && !Acc.A.conflict) await Acc.reloadAuthoritative();
      if (!valid(s)) return false;
      // Establish migration snapshot only after the existing progress journal is acknowledged.
      const ownAwakening = pending && u !== 'guest' && (journal.awakening?.p_id === pending.token || journal.sortieSettings?.p_id === pending.token);
      if (u !== 'guest' && (!Acc.ready() || !ownAwakening && !await Acc.flush())) throw new Error('진행 저장을 먼저 동기화해야 합니다.');
      if (!valid(s)) return false;
      const r = await locked(u, () => rpc(u, 'status', {})); if (!valid(s)) return false;
      if (!r.ok || r.version !== 1 || !r.growth) throw new Error('지원하지 않는 XP 서버 버전입니다.');
      // A partner changed on the other device also advances the progress CAS.
      // Reconcile that authoritative row before a preset or ordinary save uses the old base.
      if (u !== 'guest' && r.features?.sortieSettings === 1 && Object.hasOwn(r, 'battlePartner') &&
          (Acc.load().battlePartner || null) !== r.battlePartner && !Acc.serverSaveState()) {
        if (!await Acc.reloadAuthoritative()) throw new Error(Acc.SAVE_WAIT_MESSAGE);
        if (!valid(s)) return false;
      }
      HG.features=r.features||{}; HG.status = 'ready'; refreshedAt = Date.now(); accept(r, s); await retry(); return !valid(s) ? false : !readOut(u).awakening && !readOut(u).sortieSettings;
    } catch (e) {
      if (valid(s)) { HG.status = isMissingErr(e) ? 'missing' : HG.growth ? 'offline' : 'error'; if (HG.status !== 'offline') HG.growth = null; HG.message = HG.status === 'missing' ? '성장 정보를 불러올 수 없습니다. 잠시 후 다시 시도해 주세요.' : HG.status === 'offline' ? '오프라인 · 마지막 확인 레벨입니다. XP 투자·획득은 연결 후 가능합니다.' : '성장 정보 확인 대기 · 연결을 확인해 주세요. ' + (e.message || e); emit(); }
      return false;
    }
  })().finally(() => { if (refreshJob === job) refreshJob = null; }); return job.promise;
}
export async function invest(hero, target) {
  const u = owner(), s = stamp(); if (!enabled()) return { ok: false, reason: 'not_ready' };
  if (!Acc.saveAllowed()) return { ok: false, reason: 'pending' };
  return locked(u, async () => {
    if (!valid(s)) return { ok: false, reason: 'account_changed' };
    if (!Acc.saveAllowed()) return { ok: false, reason: 'pending' };
    const out = readOut(u); if (out.investment) return { ok: false, reason: 'pending' };
    const q = H.quote(HG.growth, hero, target); if (!q.ok) return q;
    const a = { p_id: crypto.randomUUID(), p_hero: hero, p_level: target, p_revision: HG.growth.rev };
    out.investment = a; write(outKey(u), out); HG.hasInvestment = true; HG.pending++; emit();
    const r = await rpc(u, 'invest', a); if (!valid(s)) return { ok: false, reason: 'account_changed' };
    accept(r, s); out.investment = null; HG.hasInvestment = false; write(outKey(u), out); HG.pending = pendingCount(out); emit(); return r;
  }).catch(e => { if (valid(s)) { HG.message = 'XP 투자 확인 대기 · 다시 연결하면 같은 요청을 확인합니다. ' + (e.message || e); emit(); } return { ok: false, reason: 'pending' }; });
}
async function settleAwakening(u, s, out) {
  const args = out.awakening;
  const alreadyMarked = Acc.serverSaveState()?.token === args.p_id;
  const lease = Acc.beginServerSave(args.p_id);
  let done = false;
  try {
    if (!alreadyMarked && !await Acc.flush()) throw new Error('진행 저장이 끝나지 않았습니다.');
    if (!valid(s) || !Acc.markServerSave(lease)) return null;
    const result = await rpc(u, 'awaken', args);
    if (!valid(s) || !await Acc.reloadAuthoritative() || !valid(s)) return null;
    accept(result, s);
    // The account read succeeded. Clear the write guard before deleting the
    // journal so an interruption can replay the same receipt, not strand it.
    Acc.finishServerSave(lease, true); done = true;
    delete out.awakening; write(outKey(u), out);
    HG.pending = pendingCount(out);
    emit();
    return result;
  } finally { if (!done) Acc.finishServerSave(lease, false); }
}
export async function awaken(hero, target) {
  const u = owner(), s = stamp();
  if (!enabled() || !awakeningEnabled() || !Acc.saveAllowed()) return { ok: false, reason: 'pending' };
  return locked(u, async () => {
    if (!valid(s) || !Acc.saveAllowed()) return { ok: false, reason: 'pending' };
    const out = readOut(u);
    if (out.awakening || out.investment || out.build) return { ok: false, reason: 'pending' };
    out.awakening = { p_id: crypto.randomUUID(), p_hero: hero, p_level: target, p_revision: HG.growth.rev };
    write(outKey(u), out); HG.pending++; emit();
    const result = await settleAwakening(u, s, out);
    if (!result && valid(s)) { HG.message = '각성 저장 확인 대기'; emit(); }
    return result || { ok: false, reason: 'pending' };
  }).catch(() => { if (valid(s)) { HG.message = '각성 저장 확인 대기'; emit(); } return { ok: false, reason: 'pending' }; });
}
export async function startRun(stage, hero) {
  const requestedBy = stamp();
  if (pendingSortieSettings()) await refresh();
  if (!valid(requestedBy) || !Acc.saveAllowed() || pendingSortieSettings()) return null;
  const hell = String(stage).startsWith('hell-'), inferno = String(stage).startsWith('inferno-'), hard = hell||inferno||String(stage).startsWith('hard-');
  if (hard && !await Acc.flush()) return null;
  if (!valid(requestedBy)) return null;
  await refresh(); if (!valid(requestedBy) || !Acc.saveAllowed() || pendingSortieSettings()) return null; if (!enabled() || String(stage).startsWith('hard-') && HG.features.hard!==1) return null;
  if(hell&&(!Acc.A.user||HG.features.hell!==HELL_VERSION||pendingHellRelic()))return null;
  if(inferno&&!infernoEnabled()){HG.message='헬 모드 서버 연결을 확인해 주세요.';return null;}
  if (hard && HG.features.hardParty !== HARD_PARTY_VERSION) { HG.message = '2인 출정 서버 연결을 확인해 주세요.'; return null; }
  const u = owner(), s = stamp();
  const partnerModule = hard ? await import('./hard-party.js') : null;
  if (!valid(s)) return null;
  const hardFirstBonus = hard && !hell && !inferno && u !== 'guest' && HG.features.hardFirstBonus === 1;
  let a;
  const startArgs = (partner) => ({ ...(hell?{p_hellVersion:HELL_VERSION}:{}), ...(inferno?{p_infernoVersion:INFERNO_VERSION,p_pacts:readPacts()}:{}), ...(hard?{p_partyVersion:HARD_PARTY_VERSION,p_partner:partner}:{}), ...(hardFirstBonus?{p_hardFirstBonus:1}:{}), ...(!hell&&!inferno&&HG.features.repeatTarget===1?{p_target:readTarget(stage)}:{}), ...(awakeningEnabled()?{p_awakeningVersion:AWAKENING_VERSION}:{}), ...(awakeningSkillServer()?{p_awakeningSkillVersion:AWAKENING_SKILL_VERSION}:{}), p_id: crypto.randomUUID(), p_mode: stage ? 'campaign' : 'challenge', p_stage: stage || null, p_hero: hero });
  try {
    // Retry the same start ID after a lost response; no progress exists until it is acknowledged.
    const r = await locked(u, async () => {
      if (!valid(s) || !Acc.saveAllowed() || pendingSortieSettings() || hell&&pendingHellRelic()) return null;
      a = startArgs(partnerModule?.readPartner(hero));
      try { return await rpc(u, 'start', a); } catch { return valid(s) && Acc.saveAllowed() ? rpc(u, 'start', a) : null; }
    });
    if (!r || !valid(s)) return null; accept(r, s); if (!r.ok) throw new Error(r.reason);
    if (hard && (r.party?.length !== 2 || r.party[0] !== hero || r.party[1] !== a.p_partner || !r.loadouts?.[hero] || !r.loadouts?.[a.p_partner])) throw new Error('출정 편성 불일치');
    return { owner: u, session: Acc.sessionId(), token: r.token, stage: stage || null, ...(hell&&relicOf(r.hellRelic)?{hellRelic:r.hellRelic}:{}), ...(inferno?{pacts:cleanPacts(r.pacts)||[],heat:Number.isInteger(r.heat)?r.heat:0}:{}), build:r.build||null, awakeningLevel:r.awakeningLevel??null, awakeningUseE:r.awakeningUseE!==false, ...(hard?{party:r.party,loadouts:r.loadouts,castleResearch:Number.isSafeInteger(r.castleResearch)&&r.castleResearch>=0&&r.castleResearch<=CASTLE_RESEARCH_MAX?r.castleResearch:0}:{}), ...(hardFirstBonus&&r.hardFirstBonus===1&&!r.repeat?{hardFirstBonus:1}:{}), repeat:HG.features.repeatTarget===1&&r.repeat===true, target:HG.features.repeatTarget===1?cleanTarget(r.target):null };
  } catch (e) { if (valid(s)) { HG.status = 'error'; HG.message = 'XP 출정 준비 실패 · 연결을 확인해 주세요. ' + (e.message || e); emit(); } return null; }
}
// Navigation awaits this durable checkpoint; a shared cross-tab lock serializes journal edits.
export async function checkpoint(run, completed, win = false, finish = false, stars = 1, kills = 0, bossKills = []) {
  if (!run) return true;
  if (owner() !== run.owner || Acc.sessionId() !== run.session) return false;
  const u = run.owner, s = stamp();
  const firstBosses = (run.hardFirstBonus===1||String(run.stage).startsWith("hell-")) && win && finish && Array.isArray(bossKills)
    ? bossKills.filter(n=>Number.isSafeInteger(n)&&n>=1&&n<=completed) : null;
  try {
    await locked(u, () => {
      if (!valid(s)) return; const out = readOut(u), old = out.rewards[run.token];
      out.rewards[run.token] = { p_token: run.token, p_stage:run.stage, p_completed: Math.max(old?.p_completed || 0, completed), p_win: !!win || !!old?.p_win, p_finish: !!finish || !!old?.p_finish, p_stars:Math.max(old?.p_stars||1,Math.min(3,stars|0)) };
      if(/^(hard|hell|inferno)-/.test(run.stage||''))out.rewards[run.token].p_kills=Math.max(old?.p_kills||0,Number.isSafeInteger(kills)&&kills>=0?Math.min(kills,1000000):0);
      if(/^hard-/.test(run.stage||'')&&(old?.p_silvia||finish&&run.silvia===1))out.rewards[run.token].p_silvia=1;
      if(firstBosses || old?.p_bossKills)out.rewards[run.token].p_bossKills=[...new Set([...(old?.p_bossKills||[]),...(firstBosses||[])])].sort((a,b)=>a-b);
      write(outKey(u), out); HG.pending = pendingCount(out);
    }); emit(); void retry(); return true;
  } catch (e) { HG.message = 'XP 완료 기록 저장 실패: ' + (e.message || e); emit(); return false; }
}
export async function guestDungeon(token, floors, win) {
  if (owner() !== 'guest') return { ok: false }; const s = stamp();
  return locked('guest', async () => { const out = readOut('guest'); out.dungeon = { token, floors, win }; write(outKey('guest'), out); const r = await rpc('guest', 'dungeon', out.dungeon); if (!valid(s)) return { ok: false }; accept(r, s); out.dungeon = null; write(outKey('guest'), out); return r; });
}
export function receipt(r, expectedOwner) { if (owner() === expectedOwner && enabled() && r?.growth) accept(r, stamp()); }
Acc.onChange(() => { if (HG.owner !== owner() || HG.session !== Acc.sessionId()) { HG.status = 'idle'; HG.growth = null; HG.owner = owner(); HG.session = Acc.sessionId(); HG.pending = 0; HG.hasInvestment = false; HG.rewardXP = {}; HG.hardRewards={}; HG.hardClearReceipt=null; HG.features={}; HG.battlePartner=undefined; HG.buildBusy=false; HG.message = ''; emit(); } });
addEventListener('online', () => { void refresh(); });

export async function settleMode(name, args) {
  if (!['spire_finish', 'spire_ping', 'dungeon_ping'].includes(name) || !enabled() || owner() === 'guest') return null;
  const u = owner(), s = stamp();
  try { return await locked(u, async () => {
    if (!valid(s)) return { ok: false, reason: 'account_changed' };
    const out = readOut(u); out.modes ||= {}; const id = name + ':' + args.p_token + (name.endsWith('_ping') ? ':' + (args.p_floor ?? args.p_floors) : '');
    out.modes[id] ||= { name, args }; write(outKey(u), out);
    const r = await rpc(u, name, out.modes[id].args); if (!valid(s)) return { ok: false, reason: 'account_changed' };
    accept(r, s); if (r.ok) { delete out.modes[id]; write(outKey(u), out); }
    HG.pending = pendingCount(out); emit(); return r;
  }); } catch (e) { if (valid(s)) { HG.message = '원정 XP 확인 대기 · 마을에서 재시도합니다.'; emit(); } return { ok: false, reason: 'pending', msg: '정산 확인 대기 · 마을에서 자동 재시도합니다.' }; }
}

export async function changeBuild(hero,branch,preset,tier,choice,inTown=false) {
  const u=owner(),s=stamp();if(!inTown||!enabled()||HG.features.trees!==1||HG.buildBusy)return {ok:false,reason:'not_ready'};
  if (!Acc.saveAllowed()) return {ok:false,reason:'pending'};
  HG.buildBusy=true;emit();
  try{return await locked(u,async()=>{
    if(!valid(s))return {ok:false,reason:'account_changed'};if(!Acc.saveAllowed())return {ok:false,reason:'pending'};const out=readOut(u);if(out.build)return {ok:false,reason:'pending'};
    const a={p_id:crypto.randomUUID(),p_revision:HG.growth.rev,p_hero:hero,p_branch:branch,p_preset:preset,p_tier:tier,p_choice:choice};
    out.build=a;write(outKey(u),out);HG.pending++;
    const r=await rpc(u,'build',a);if(!valid(s))return {ok:false,reason:'account_changed'};
    accept(r,s);out.build=null;write(outKey(u),out);HG.pending=pendingCount(out);return r;
  });}catch(e){if(valid(s))HG.message='특성 저장 확인 대기';return {ok:false,reason:'pending'};}finally{if(valid(s)){HG.buildBusy=false;emit();}}
}
