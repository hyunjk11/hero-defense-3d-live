// 타격감 (PC 전용 · 순수 연출, 피해·판정 변화 없음)
// - 맞은 적이 순간 찌그러졌다 튕겨 돌아옴 (세게 맞을수록 크게)
// - 영웅의 치명타·강타·정예 처치에 아주 짧은 히트스톱 + 약한 화면 흔들림
// - 치명타 숫자는 더 크게 튀어 오름 (style.css .dmg.crit)
import { G } from '../core/state.js';
import { mobileApp } from '../ui/mobile-mode.js';

export const hitFeelEnabled = () => !mobileApp;
const PUNCH_T = .16;
let stopCool = 0;

// hurt0 안에서 실제로 깎인 피해만큼 호출 (monsters/enemy.js)
export function hitFeel(e, dmg, big, killed) {
  if (!hitFeelEnabled() || !e?.g) return;
  const k = Math.min(1, .35 + (dmg / Math.max(1, e.max)) * 3 + (big ? .35 : 0));
  if (!(e.punchT > 0) || k >= (e.punchK || 0)) { e.punchK = k; e.punchT = PUNCH_T; }
  e.punchS ??= e.g.scale.x;
  const tower = G.mTw, own = G.mWho === undefined ? G.curHero : G.mWho, hero = !!own && !tower;
  if (!hero) return;
  const elite = e.E?.elite || e.E?.boss;
  if (killed && elite) hitStop(.09, .45);
  else if (big) hitStop(.05, .18);
}

export function hitStop(sec, shake = 0) {
  if (!hitFeelEnabled() || G.t < stopCool) return;
  stopCool = G.t + .25; // 연속 치명타로 화면이 계속 멈추지 않게
  G.hitStop = Math.max(G.hitStop || 0, sec);
  if (shake) G.shake = Math.max(G.shake || 0, shake);
}

// 실제 시간(프레임) 기준 배율: 히트스톱 중이면 잠깐 느리게 (main.js loop)
export function hitStopScale(raw) {
  if (!(G.hitStop > 0)) return 1;
  G.hitStop -= raw; return .08;
}

// 게임 시간 기준 (main.js step)
export function updateHitFeel(dt) {
  if (!hitFeelEnabled()) return;
  for (const e of G.enemies || []) {
    if (!(e.punchT > 0)) continue;
    e.punchT -= dt; const s0 = e.punchS || 1;
    if (e.punchT <= 0 || e.dead) { e.punchT = 0; e.g.scale.setScalar(s0); continue; }
    const u = 1 - e.punchT / PUNCH_T, w = Math.sin(u * Math.PI) * (1 - u * .4) * e.punchK; // 0 → 최대 → 0
    e.g.scale.set(s0 * (1 + .12 * w), s0 * (1 - .16 * w), s0 * (1 + .12 * w));
  }
}
