// 전투 집중 5/5 완성 효과 + 구매 연출 + 버튼 안내 문구.
// 스탯(stat.dmg/rate/skill/cd)은 건드리지 않는다 → 기존 집중 곡선 테스트 그대로.
// 호출: hero.js·fighter.js 의 기본 공격 적중 지점에서 G.focusHit?.(대상), input.js 구매 성공 시 G.focusFx?.(), hud.js 가 G.focusNote?.()
import { G } from '../core/state.js';
import { FOCUS_MAX, focusMods } from '../data/hero-growth.js';
import { P, PB, emit, ringFx } from '../render/vfx.js';
import { hurt } from '../monsters/enemy.js';
import { Snd } from '../audio/audio.js';
import { banner } from '../ui/hud.js';
import { hero, stat } from './hero.js';

// every: 몇 번째 기본 공격마다 · k: 공격력 배수 · r: 범위(없으면 단일)
export const FOCUS_PERK = {
  warrior: { n: '분쇄의 일격', d: '4번째 공격마다 주변에 충격파(공격력 50%)', every: 4, k: .5, r: 2.6, ground: true, col: 0xffb04a },
  mage: { n: '마력 폭주', d: '4번째 공격마다 마력 폭발(공격력 50%)과 둔화', every: 4, k: .5, r: 3, slow: 1.5, col: 0xb48cff },
  archer: { n: '꿰뚫는 화살', d: '4번째 공격마다 다른 적 2명에게 화살(공격력 60%)', every: 4, k: .6, extra: 2, col: 0x9cff7a },
  gunner: { n: '급소 사격', d: '5번째 공격마다 추가 피해(공격력 60%)', every: 5, k: .6, col: 0xff7aa8 },
  fighter: { n: '연타 여파', d: '4번째 공격마다 추가 타격(공격력 50%)과 짧은 기절', every: 4, k: .5, stun: .4, col: 0xffd08a },
};
const DEF = { n: '집중 타격', d: '4번째 공격마다 추가 피해(공격력 50%)', every: 4, k: .5, col: 0xffe066 };
const THORN_PERK = { ...FOCUS_PERK.gunner, n: '급소 베기' }; /* 사신 수녀(낫): 효과는 총사와 같고 이름만 */
export const focusPerk = cls => (cls === 'gunner' && ((hero && hero.adv) || G.adv || {}).k === 'thorn' ? THORN_PERK : FOCUS_PERK[cls] || DEF);
const css = c => '#' + c.toString(16).padStart(6, '0');
const ok = e => e && !e.dead && e.dying === undefined && !(e.immT > G.t);
const d2 = (e, x, z) => { const dx = e.g.position.x - x, dz = e.g.position.z - z; return dx * dx + dz * dz; };

G.focusN = 0; // 완성 효과 발동 횟수 (계측)
G.focusHit = t => {
  const h = hero; if (!h || !t || !G.growthEnabled || G.dungeon || (G.focus || 0) < FOCUS_MAX) return;
  const K = focusPerk(h.cls); h.focusHits = (h.focusHits || 0) + 1; if (h.focusHits % K.every) return;
  const dmg = stat.dmg() * K.k * ((h.adv && h.adv.atk.basicK) || 1), p = t.g.position, col = css(K.col); G.focusN++;
  if (K.r) {
    for (const e of G.enemies) { if (!ok(e) || (K.ground && e.E.fly) || d2(e, p.x, p.z) > K.r * K.r) continue; hurt(e, dmg, col, false); if (K.slow) { e.slowT = Math.max(e.slowT || 0, K.slow); e.slowAmt = Math.max(e.slowAmt || 0, .3); } }
    ringFx(p, K.r, K.col, .35); emit(PB, p.x, .6, p.z, 14, K.col, 5, .5, 0, .8);
  } else if (K.extra) {
    const hp = h.g.position, r = stat.range(), L = G.enemies.filter(e => e !== t && ok(e) && d2(e, hp.x, hp.z) <= r * r).sort((a, b) => d2(a, p.x, p.z) - d2(b, p.x, p.z)).slice(0, K.extra);
    if (!L.length && ok(t)) L.push(t); // 혼자 남은 적(보스)에게는 한 발 더
    for (const e of L) { hurt(e, dmg, col, false); const q = e.g.position; emit(P, q.x, 1.1, q.z, 8, K.col, 4, .35); ringFx(q, .9, K.col, .25); }
  } else if (ok(t)) {
    hurt(t, dmg, col, true); emit(PB, p.x, 1.1, p.z, 10, K.col, 4, .4, 0, .8); ringFx(p, 1.1, K.col, .25);
    if (K.stun && !t.E.boss && !t.dead) t.stunT = Math.max(t.stunT || 0, K.stun);
  }
};
// 구매 연출: 영웅 발밑 고리 + 입자, 5/5 완성 때는 배너
G.focusFx = () => {
  const h = G.hero, n = G.focus || 0; Snd.play('levelUp', { vol: .6 }); if (!h || !h.g) return;
  const p = h.g.position, done = n >= FOCUS_MAX, K = focusPerk(h.cls), col = done ? K.col : 0x8ad8ff;
  emit(P, p.x, 1.5, p.z, done ? 40 : 22, col, 4, .7); ringFx(p, done ? 2.8 : 1.6 + n * .15, col, .45);
  if (done) banner(`전투 집중 완성 · ${K.n}`, css(K.col), 2200);
};
// 버튼 아래 한 줄('nx') · 툴팁('title') · 버프 툴팁용 완성 효과('perk')
G.focusNote = (kind = 'nx') => {
  const n = Math.min(FOCUS_MAX, G.focus || 0), K = focusPerk(G.hero?.cls), pc = x => Math.round((x - 1) * 100);
  if (kind === 'perk') return n >= FOCUS_MAX ? `완성 효과 ${K.n}: ${K.d}` : '';
  if (kind === 'title') return `단계당 공격 +4% · 공속 +2% · 스킬 계수 +4% · 쿨 ×0.98 (회복 없음)\n5단계 완성 효과 「${K.n}」: ${K.d}`;
  if (n >= FOCUS_MAX) return `완성 · ${K.n}: ${K.d}`;
  const a = focusMods(n), b = focusMods(n + 1);
  return `공격 +${pc(a.dmg)}→${pc(b.dmg)}% · 공속 +${pc(a.rate)}→${pc(b.rate)}% · 스킬 +${pc(a.skill)}→${pc(b.skill)}%` + (n === FOCUS_MAX - 1 ? ` · 완성 효과 「${K.n}」` : '');
};
