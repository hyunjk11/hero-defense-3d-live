import { G } from '../core/state.js';
import { $ } from '../core/util.js';
import { startWave } from '../core/waves.js';
import * as Acc from '../account/account.js';
import * as HG from '../account/hero-growth.js';
import { directGearEnabled } from '../account/direct-gear-client.js';
import { CHEST_CAP } from '../account/equip.js';
import { getStage, stars } from '../data/stages.js';
import { autoBuildStage, autoMaintainStageTowers } from './stage-auto-build.js';
import { runStageAutoCombat, clearStageAutoCombat } from './stage-auto-combat.js';
import { repeatHandoff, REPEAT_QUERY } from '../core/stage-repeat.js';
let loop = null,
  stop = null,
  control = null,
  manualRun = null,
  speedTag = null,
  once = null,
  statusText = null;
const auth = () => !!Acc.A.user?.id && Acc.ready() && Acc.A.sb?.serverEconomy === true && directGearEnabled();
const actor = () => Acc.A.user?.id;
const disk = () => repeatHandoff(globalThis.sessionStorage);
const same = l =>
  loop === l &&
  actor() === l.owner &&
  Acc.sessionId() === l.session &&
  G.xpRun?.token === l.token &&
  G.stage?.id === l.stage;
const canLoop = () =>
  auth() && !Acc.serverSaveState() && navigator.onLine !== false && (Acc.load().chests?.length || 0) < CHEST_CAP;
// 자동 진행(한 판)은 일반 1-2 를 깨면 열리고, 이어서 반복(판이 끝나면 자동 재출정)은 하드를 끝까지(H10-6) 깬 계정에서만 열린다 (2026-12-13)
export const REPEAT_GATE_STAGE = '1-2', CHAIN_GATE_STAGE = 'hard-10-6';
export const repeatUnlocked = () => stars(Acc.load(), REPEAT_GATE_STAGE) > 0;
export const chainUnlocked = () => stars(HG.viewSave(), CHAIN_GATE_STAGE) > 0;
export function repeatOffered(id) {
  if (!auth() || !repeatUnlocked()) return false;
  const st = getStage(id);
  return !!st && stars(st.hard ? HG.viewSave() : Acc.load(), id) > 0;
}
export const repeatAvailable = id => canLoop() && repeatOffered(id);
export function makeRepeatHandoff(id) {
  if (!canLoop() || !repeatOffered(id)) return null;
  const nonce = crypto.randomUUID(),
    owner = actor(),
    session = Acc.sessionId();
  return {
    nonce,
    save: () => {
      if (!canLoop() || owner !== actor() || session !== Acc.sessionId() || !repeatOffered(id)) return false;
      try {
        return disk().arm(nonce, owner, id);
      } catch {
        return false;
      }
    },
  };
}
export function receiveStageRepeat(id) {
  const url = new URL(location.href),
    nonce = url.searchParams.get(REPEAT_QUERY);
  if (!nonce) return false;
  url.searchParams.delete(REPEAT_QUERY);
  try {
    history.replaceState(history.state, '', url.href);
  } catch {}
  try {
    return disk().take(nonce, actor(), id) && canLoop() && repeatOffered(id);
  } catch {
    return false;
  }
}
export function activateStageRepeat(id) {
  const run = G.xpRun,
    session = Acc.sessionId();
  if (
    loop ||
    !canLoop() ||
    !repeatOffered(id) ||
    !run?.token ||
    run.owner !== actor() ||
    run.session !== session ||
    run.stage !== id ||
    run.repeat !== true
  )
    return false;
  loop = { stage: id, owner: actor(), session, token: run.token, waveBusy: false, builtWave: null };
  stop = document.createElement('button');
  stop.id = 'repeatStop';
  stop.type = 'button';
  stop.className = 'gbtn sm';
  stop.textContent = '수동 플레이';
  const opened = loop;
  stop.onpointerdown = e => e.stopPropagation();
  stop.onclick = e => {
    e.stopPropagation();
    if (loop !== opened) return;
    if (same(opened)) {
      manualRun = loop;
      G.autoWaveAt = 0;
      const wave = $('startWave');
      if (wave) delete wave.dataset.auto;
    }
    stopStageRepeat();
  };
  // 반복 중지: 이번 판은 끝까지 자동으로 하고, 다음 판으로 이어서 반복하지 않음 (다시 누르면 반복 재개)
  once = document.createElement('button');
  once.id = 'repeatOnce';
  once.type = 'button';
  once.className = 'gbtn sm';
  once.onpointerdown = e => e.stopPropagation();
  once.onclick = e => {
    e.stopPropagation();
    if (loop !== opened) return;
    loop.last = !loop.last;
    showRepeatOnce();
  };
  control = document.createElement('div');
  control.id = 'repeatControl';
  const status = document.createElement('span');
  status.setAttribute('role', 'status');
  statusText = document.createTextNode('자동 진행 중');
  status.appendChild(statusText);
  speedTag = document.createElement('b');
  speedTag.className = 'repeatSpeed';
  speedTag.title = '배속 (F 키·배속 버튼)';
  status.appendChild(speedTag);
  control.appendChild(status);
  if (chainUnlocked()) control.appendChild(once);
  control.appendChild(stop);
  $('hud').appendChild(control);
  G.repeatAuto = true;
  if (!G.paused) G.setSpeed?.(3); // 자동 진행은 ×3 으로 시작 (F 키·배속 버튼으로 ×1/×2/×3/×4)
  showRepeatSpeed();
  showRepeatOnce();
  return true;
}
export function stageManualOverride() {
  return (
    !!manualRun &&
    (G.phase === 'build' || G.phase === 'wave') &&
    actor() === manualRun.owner &&
    Acc.sessionId() === manualRun.session &&
    G.xpRun?.token === manualRun.token &&
    G.stage?.id === manualRun.stage
  );
}
export const hasStageRepeat = () => !!loop;
// 판을 깼을 때 다음 판으로 이어서 반복할지 ('반복 중지'를 눌렀으면 이번 판까지만)
export const repeatContinues = () => !!loop && !loop.last && chainUnlocked();
function showRepeatOnce() {
  if (!once || !loop) return;
  const last = !!loop.last || !chainUnlocked();
  once.textContent = last ? '반복 재개' : '반복 중지';
  once.title = last
    ? '이번 판이 끝나면 다시 같은 스테이지를 자동으로 반복'
    : '이번 판은 끝까지 자동으로 하고, 다음 판은 반복하지 않음';
  once.setAttribute('aria-pressed', String(last));
  if (statusText) statusText.textContent = last ? '이번 판까지만 자동' : '자동 진행 중';
  control?.classList.toggle('repeatLast', last);
}
// 배지 '자동 진행 중 ×3' — 배속이 바뀔 때만 글자를 고친다
function showRepeatSpeed() {
  if (!speedTag) return;
  const v = '×' + (G.speed || 1);
  if (speedTag.textContent !== v) {
    speedTag.textContent = v;
    speedTag.dataset.speed = String(G.speed || 1);
  }
}
export function stopStageRepeat() {
  if (loop) clearStageAutoCombat();
  if (G.repeatAuto) {
    G.repeatAuto = false;
    if (G.speed > 2) G.setSpeed?.(2);
  }
  loop = null;
  stop?.remove();
  stop = null;
  once?.remove();
  once = null;
  control?.remove();
  control = null;
  speedTag = null;
  statusText = null;
}
export function updateStageRepeat(dt, clearBonus) {
  const l = loop;
  if (!l) return false;
  if (G.phase === 'over' || !same(l) || !auth() || navigator.onLine === false) {
    stopStageRepeat();
    return false;
  }
  showRepeatSpeed();
  if (G.paused || G.navigating || G.chooseWait || !G.hero) return true;
  if (G.phase === 'wave') {
    autoMaintainStageTowers(dt);
    runStageAutoCombat(dt);
  } else if (G.phase === 'build' && G.wave < G.stage.waves && !l.waveBusy) {
    clearStageAutoCombat();
    l.waveBusy = true;
    void Promise.resolve(G.xpPendingWrite)
      .then(ok => {
        l.waveBusy = false;
        if (!same(l)) return;
        if (ok === false || !canLoop()) {
          stopStageRepeat();
          return;
        }
        if (G.phase === 'build' && !G.paused && !G.navigating && G.coreHp > 0 && G.wave < G.stage.waves) {
          if (l.builtWave !== G.wave) {
            l.builtWave = G.wave;
            autoBuildStage();
          }
          if (same(l)) startWave(clearBonus);
        }
      })
      .catch(() => {
        if (same(l)) stopStageRepeat();
      });
  }
  return true;
}
