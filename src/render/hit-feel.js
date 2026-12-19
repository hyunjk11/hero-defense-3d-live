// 타격감 (순수 연출, 피해·판정 변화 없음)
// 찌그러짐·히트스톱·보스 구간은 PC·어플 공통(어플은 히트스톱이 조금 짧음), 겹소리·연속 처치·숫자 합치기는 PC 전용
// - 맞은 적이 순간 찌그러졌다 튕겨 돌아옴 (세게 맞을수록 크게)
// - 영웅의 치명타·강타·정예 처치에 아주 짧은 히트스톱 + 약한 화면 흔들림
// - 치명타 숫자는 더 크게 튀어 오름 (style.css .dmg.crit)
import { tickBits } from './mob-bits.js';
import { G } from '../core/state.js';
import { mobileApp } from '../ui/mobile-mode.js';
import { AWAKEN_FORM_SECONDS } from './awaken-form.js';

export const hitFeelEnabled = () => !mobileApp;
// 각성 변신 중엔 실제 공격(초당 여러 번)마다 나던 휘두름·피격음을 끄고,
// 변신 모습의 동작이 맞는 순간에 한 번 냄 (render/awaken-form.js) → 느린 로봇 동작과 소리가 어긋나지 않게
const FORM_SND = new Set(['warrior', 'mage', 'archer', 'fighter', 'gunner']);
export const formSoundHero = h => !!(h && h.awForm?.on && FORM_SND.has(h.cls));
export const formMuted = () => {
  if (G.mTw) return false;
  return formSoundHero(G.mWho === undefined ? G.curHero : G.mWho);
};
const PUNCH_T = 0.16,
  STOP_K = mobileApp ? 0.7 : 1;
let stopCool = 0;

// hurt0 안에서 실제로 깎인 피해만큼 호출 (monsters/enemy.js)
export function hitFeel(e, dmg, big, killed) {
  if (!e?.g) return;
  const k = Math.min(1, 0.35 + (dmg / Math.max(1, e.max)) * 3 + (big ? 0.35 : 0));
  if (!(e.punchT > 0) || k >= (e.punchK || 0)) {
    e.punchK = k;
    e.punchT = PUNCH_T;
  }
  e.punchS ??= e.g.scale.x;
  const tower = G.mTw,
    own = G.mWho === undefined ? G.curHero : G.mWho,
    hero = !!own && !tower;
  if (!hero) return;
  const elite = e.E?.elite || e.E?.boss;
  if (killed && elite) hitStop(0.09, 0.45);
  else if (big) hitStop(0.05, 0.18);
}

export function hitStop(sec, shake = 0) {
  if (G.t < stopCool) return;
  stopCool = G.t + 0.25; // 연속 치명타로 화면이 계속 멈추지 않게
  G.hitStop = Math.max(G.hitStop || 0, sec * STOP_K);
  if (shake) G.shake = Math.max(G.shake || 0, shake);
}

// 실제 시간(프레임) 기준 배율: 히트스톱 중이면 잠깐 느리게 (main.js loop)
export function hitStopScale(raw) {
  if (!(G.hitStop > 0)) return 1;
  G.hitStop -= raw;
  return 0.08;
}

// 게임 시간 기준 (main.js step)
export function updateHitFeel(dt) {
  tickBits(dt);
  for (const e of G.enemies || []) {
    if (!(e.punchT > 0)) continue;
    e.punchT -= dt;
    const s0 = e.punchS || 1;
    if (e.punchT <= 0 || e.dead) {
      e.punchT = 0;
      e.g.scale.setScalar(s0);
      continue;
    }
    const u = 1 - e.punchT / PUNCH_T,
      w = Math.sin(u * Math.PI) * (1 - u * 0.4) * e.punchK; // 0 → 최대 → 0
    e.g.scale.set(s0 * (1 + 0.12 * w), s0 * (1 - 0.16 * w), s0 * (1 + 0.12 * w));
  }
}

// ---------- 공격 종류별 타격음 (영웅 타격에만 얹는 짧은 겹소리) ----------
const CLASS_HIT = {
  warrior: 'hitSlash',
  fighter: 'hitHeavy',
  archer: 'hitPierce',
  gunner: 'hitPierce',
  mage: 'hitMagic',
};
const RATE = { hitSlash: 1.15, hitHeavy: 1.1, hitPierce: 1.25, hitMagic: 1.55 };
function hitSound(e, own, big, Snd) {
  const k = CLASS_HIT[own.cls];
  if (!k || !Snd) return;
  Snd.play(k, { pos: e.g.position, rate: RATE[k], vol: big ? 1.3 : 0.9 });
  if (big) Snd.play('hitCrit', { pos: e.g.position, rate: 0.9 });
}

// ---------- 연속 처치 ----------
const COMBO_WINDOW = 1.8;
const combo = { n: 0, until: 0, best: 0, el: null };
function comboEl() {
  if (combo.el?.isConnected) return combo.el;
  const d = document.createElement('div');
  d.id = 'comboInd';
  d.setAttribute('aria-live', 'off');
  (document.getElementById('hud') || document.body).appendChild(d);
  return (combo.el = d);
}
function comboKill(Snd) {
  combo.n = G.t < combo.until ? combo.n + 1 : 1;
  combo.until = G.t + COMBO_WINDOW;
  combo.best = Math.max(combo.best, combo.n);
  if (combo.n < 3) return;
  const d = comboEl(),
    n = combo.n,
    tier = n >= 30 ? 3 : n >= 15 ? 2 : n >= 8 ? 1 : 0;
  d.innerHTML = `<b>${n}</b><span>연속 처치${tier >= 2 ? '!!' : '!'}</span>`;
  d.className = 'show t' + tier;
  void d.offsetWidth;
  d.classList.add('pop');
  Snd?.play('select', { rate: Math.min(2.2, 0.9 + n * 0.05), vol: 0.5, force: true, exact: true });
  if (n % 10 === 0) {
    Snd?.play('upgrade', { force: true, vol: 0.7 });
    G.shake = Math.max(G.shake || 0, 0.25);
  }
}
function updCombo() {
  if (!combo.el) return;
  const on = combo.n >= 3 && G.t < combo.until && (G.phase === 'wave' || G.phase === 'build');
  if (!on && combo.el.classList.contains('show')) {
    combo.el.classList.remove('show', 'pop');
    if (G.t >= combo.until) combo.n = 0;
  }
}

// ---------- 보스 체력 25% 구간 ----------
function bossPhase(e) {
  const q = Math.ceil((Math.max(0, e.hp) / e.max) * 4); // 4 → 3 → 2 → 1 → 0
  if (e.bossQ === undefined) {
    e.bossQ = q;
    return;
  }
  if (q >= e.bossQ) return;
  e.bossQ = q;
  stopCool = 0;
  hitStop(q === 0 ? 0.14 : 0.1, q === 0 ? 0.9 : 0.55);
  const hud = document.getElementById('bossHud');
  if (hud) {
    hud.classList.remove('bossJolt');
    void hud.offsetWidth;
    hud.classList.add('bossJolt');
  }
}

// 피해 숫자 합치기: 같은 적이 0.15초 안에 여러 번 맞으면 한 숫자로 (던전과 같은 방식, PC 전 모드)
export const mergeDmgNumbers = () => hitFeelEnabled();

// hurt0 끝에서 (실제 피해·사망 여부가 정해진 뒤) 소리·연속 처치·보스 구간
export function hitAftermath(e, big, killed, Snd) {
  if (!e?.g) return;
  if (e.E?.boss && !killed) bossPhase(e);
  if (!hitFeelEnabled()) return;
  const tower = G.mTw,
    own = G.mWho === undefined ? G.curHero : G.mWho;
  if (own && !tower && !formSoundHero(own)) hitSound(e, own, big, Snd);
  if (killed && !G.practiceSandbox) comboKill(Snd);
}

// ---------- 각성 변신 남은 시간 (E 버튼 둘레 링) ----------
let ringEl = null,
  leftEl = null;
function updFormRing() {
  const btn = document.getElementById('legBtn');
  if (!btn) return;
  const st = G.hero?.awForm,
    on = !!st?.on,
    wait = !on && st?.cd > 0;
  if ((on || wait) && !ringEl?.isConnected) {
    ringEl = document.createElement('i');
    ringEl.className = 'awRing';
    leftEl = document.createElement('i');
    leftEl.className = 'awLeft';
    btn.append(ringEl, leftEl);
  }
  btn.classList.toggle('aw-on', on);
  btn.classList.toggle('aw-wait', wait); // 변신 쿨타임: E 는 나가지만 변신은 아직
  if (!ringEl) return;
  if (wait) {
    const s = '변신 ' + Math.ceil(st.cd);
    if (leftEl.textContent !== s) leftEl.textContent = s;
  }
  if (on) {
    ringEl.style.setProperty('--aw', Math.max(0, st.left / AWAKEN_FORM_SECONDS).toFixed(3));
    ringEl.style.setProperty('--awc', '#' + (st.f?.color ?? 0xffe07a).toString(16).padStart(6, '0'));
    const s = String(Math.ceil(st.left));
    if (leftEl.textContent !== s) leftEl.textContent = s;
    btn.style.setProperty('--awc', ringEl.style.getPropertyValue('--awc'));
  }
}

export function updateCombatHud() {
  if (!hitFeelEnabled()) return;
  updCombo();
  updFormRing();
}
export const comboState = () => ({ n: combo.n, best: combo.best, until: combo.until });
