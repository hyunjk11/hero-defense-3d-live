// 각성 변신 (PC 전용 연출): 각성한 영웅이 각성 E 를 쓰면 일정 시간 각성 형태(src/awaken)로 변신.
// 피해·판정·쿨다운은 기존 각성 E·기본 공격 그대로이며, 여기서는 겉모습과 연출만 바꿈.
import * as THREE from 'three';
import { G } from '../core/state.js';
import { scene, renderer } from './scene.js';
import { mobileApp } from '../ui/mobile-mode.js';

export const AWAKEN_FORM_SECONDS = 15;
// 전직 분기 → 각성 형태
export const AWAKEN_FORM = Object.freeze({ paladin: 'seraph', berserk: 'buster', frost: 'frost', flame: 'flame', hawk: 'hawk', wind: 'wind', dragon: 'catgun', tiger: 'catshield', duel: 'twin', thorn: 'rail' });
// 게임 영웅 키(약 2.8)에 맞춘 크기 · 로봇은 조금 크게 남김
const SCALE = { seraph: .7, buster: .7, catgun: 1.1, catshield: 1.1, twin: 1.25, rail: 1.25 };
// 게임은 ACES 톤매핑 + 블룸이라 샘플 무대보다 밝게 뜸 → 빛 효과 색과 모델 자체 발광을 낮춤
const FX_DIM = .35, MODEL_EMISSIVE = .34; // 발광: 샘플 값의 34%
const LIVE = new Set(), POOL = new Map(); // POOL: 판이 끝난 뒤 다시 쓰는 완성 형태 (형태 id → [{f, fx}])
let modsP = null;
let CM = null; // awaken/common.js (불러온 뒤) — 형태 연출의 지연 실행을 게임 시간으로
const mods = () => modsP ||= Promise.all([import('../awaken/common.js'), import('../awaken/forms.js'), import('../awaken/rose.js')]).then(m => { CM = m[0]; CM.useGameClock(); return m; });

export const awakenFormFor = hero => (hero?.awakeningLevel != null && hero.adv?.k && AWAKEN_FORM[hero.adv.k]) || null;
export const awakenFormEnabled = () => !mobileApp;

// 출정 때 미리 불러 둠 (변신 순간에 모델을 기다리지 않게)
export function prepareAwakenForm(hero) {
  const id = awakenFormFor(hero);
  if (!id || !awakenFormEnabled() || hero.awForm) return hero?.awForm || null;
  const st = { hero, id, f: null, fx: null, on: false, left: 0, queue: null, prevCd: 0, last: null, hidden: [], failed: false, wantAt: -1 };
  const kept = POOL.get(id)?.pop();
  if (kept) { st.f = kept.f; st.fx = kept.fx; st.ready = Promise.resolve(st); hero.awForm = st; LIVE.add(st); return st; }
  st.ready = mods().then(async ([C, F, R]) => {
    const dim = o => { for (const m of [].concat(o.material || [])) if (m.blending === THREE.AdditiveBlending && !m.userData.awDim) { m.userData.awDim = true; m.color?.multiplyScalar(FX_DIM); } };
    st.fx = new C.FX(scene); st.fx.flashEl = null;
    const add0 = st.fx.add.bind(st.fx);
    st.fx.add = (obj, ...rest) => { obj.traverse(dim); return add0(obj, ...rest); };
    // 빛기둥·섬광 원판은 겹치면 화면이 하얗게 날아감 → 높이·불투명도 상한
    const pillar0 = st.fx.pillar.bind(st.fx), disc0 = st.fx.disc.bind(st.fx);
    st.fx.pillar = (p, col, o = {}) => pillar0(p, col, { ...o, h: Math.min(o.h ?? 10, 9), op: (o.op ?? .9) * .55 });
    st.fx.disc = (p, col, o = {}) => disc0(p, col, { ...o, op: (o.op ?? .7) * .55 });
    st.f = id === 'twin' ? await R.buildRose('duel', st.fx) : id === 'rail' ? await R.buildRose('thorn', st.fx) : await F.buildForm(id, st.fx);
    st.f.root.scale.setScalar(SCALE[id] || 1.2);
    st.f.root.traverse(m => { dim(m); if (m.isMesh && m.material?.emissiveMap) m.material.emissive.multiplyScalar(MODEL_EMISSIVE); }); // 몸에 붙은 빛 장식도 같은 비율로
    st.f.root.name = 'awaken-form:' + id;
    return st;
  }).catch(err => { st.failed = true; console.warn('awaken form load failed', id, err); return st; });
  hero.awForm = st; LIVE.add(st); return st;
}

// 각성 E 시전 직후 (heroes/legend.js castLegend0)
export function awakenFormCast(hero) {
  if (!awakenFormEnabled()) return;
  const st = prepareAwakenForm(hero); if (!st || st.failed) return;
  if (st.on) { st.queue = 'special'; return; } // 변신 중 다시 쓰면 필살 연출만 (E 쿨 12초 < 변신 15초라 시간을 되돌리면 영영 안 풀림)
  st.wantAt = G.t; // 아직 불러오는 중이면 준비되는 대로 (3초 안에) 변신
}

function place(st) {
  const h = st.hero, r = st.f.root;
  r.position.copy(h.g.position); r.rotation.y = h.g.rotation.y; r.updateMatrixWorld(true);
  st.fx.y0 = h.g.position.y; st.fx.yaw = h.g.rotation.y;
}
function begin(st) {
  const h = st.hero, ch = h.ch; renderer.localClippingEnabled = true;
  st.hidden = ch.g.children.filter(o => o.visible && o !== ch.ring && o.name !== 'awakening-aura'); st.hidden.forEach(o => { o.visible = false; });
  st.on = true; st.left = AWAKEN_FORM_SECONDS; st.queue = 'special'; st.prevCd = h.cd || 0; st.last = h.g.position.clone();
  scene.add(st.f.root); place(st); st.f.assemble();
}
function end(st, burst = true) {
  if (!st.on) return; st.on = false; st.queue = null; st.snd = null;
  st.hidden.forEach(o => { o.visible = true; }); st.hidden = [];
  if (burst && st.f.root.parent) { const p = st.f.root.position; st.fx.ring(p, st.f.color, { r1: 4, dur: .5 }); st.fx.sparks(p.clone().setY(p.y + 1.2), st.f.color, { n: 40, speed: 6, up: 3, dur: .6 }); }
  scene.remove(st.f.root);
}
function drop(st) { end(st, false); st.fx?.clear(); LIVE.delete(st); if (st.hero.awForm === st) st.hero.awForm = null; if (st.f) { if (!POOL.has(st.id)) POOL.set(st.id, []); POOL.get(st.id).push({ f: st.f, fx: st.fx }); } }

const fightable = () => G.screen !== 'town' && G.screen !== 'menu' && !G.navigating && (G.phase === 'build' || G.phase === 'wave');
// 매 렌더 프레임 (main.js). dt = 게임 배속이 반영된 시간
export function updateAwakenForms(dt) {
  CM?.tickWait(dt);
  for (const st of [...LIVE]) {
    const h = st.hero;
    if (!h.g?.parent || !(G.heroes || []).includes(h)) { drop(st); continue; } // 판이 끝나 영웅이 사라짐
    if (!st.f) continue;
    if (!st.on && st.wantAt >= 0) { if (G.t - st.wantAt <= 3 && h.dead <= 0 && fightable()) begin(st); st.wantAt = -1; }
    if (st.on) {
      st.left -= dt;
      if (st.left <= 0 || h.dead > 0 || !fightable()) end(st);
    }
    if (st.on) {
      place(st);
      const busy = st.f.busy();
      if (st.queue && !busy) { st.f.play(st.queue); st.queue = null; }
      else if (!busy && (h.cd || 0) > st.prevCd + .05) formSwing(st, st.f.play('attack')); // 새 기본 공격이 시작됨
      if (st.snd) { st.snd.t -= dt; st.snd.sw -= dt; if (st.snd.sw <= 0 && !st.snd.swung) { st.snd.swung = true; formSwingNow(st); } if (st.snd.t <= 0) { formImpact(st); st.snd = null; } }
      st.prevCd = h.cd || 0;
      const moved = st.last.distanceToSquared(h.g.position) > 1e-6; st.last.copy(h.g.position);
      st.f.move(moved && !st.f.busy());
      st.f.update(dt);
    }
    st.fx?.update(dt);
    if (st.fx?.shakeAmt > 0) G.shake = Math.max(G.shake || 0, st.fx.shakeAmt * .3);
  }
}
// 변신 중 기본 공격 소리: 동작 시작에 휘두름 한 번, 타격 순간에 묵직한 피격음 한 번 (실제 공격마다 나던 소리는 꺼 둠)
const SWING = { warrior: ['sword', .7], mage: ['magic', .7], archer: ['bolt', .8] };
const IMPACT = { warrior: ['hitHeavy', .8], mage: ['hitMagic', .9], archer: ['hitPierce', .9] };
function formSwing(st, act) {
  const S = G.Snd, k = st.hero.cls; if (!act || !S || !SWING[k]) return;
  const hit = act.hit ?? act.ev?.[0]?.[0] ?? .25;
  st.snd = { t: hit, sw: Math.max(0, hit - .28) }; // 휘두름은 타격 직전, 피격음은 타격 순간
}
function formSwingNow(st) {
  const S = G.Snd, k = st.hero.cls; if (!S || !SWING[k]) return;
  const p = st.hero.g.position, [n, rate] = SWING[k];
  S.play(n, { pos: p, rate, force: true }); if (k === 'warrior') S.whoosh?.(p, .35, 300, 1600, .35);
}
function formImpact(st) {
  const S = G.Snd, k = st.hero.cls; if (!S || !IMPACT[k]) return;
  const p = st.hero.g.position, [n, rate] = IMPACT[k];
  S.play(n, { pos: p, rate, vol: 1.2, force: true }); if (st.id === 'seraph' || st.id === 'buster') S.play('stomp', { pos: p, rate: 1.1, vol: .6, force: true });
}
export const awakenFormState = hero => hero?.awForm ? { id: hero.awForm.id, on: hero.awForm.on, left: hero.awForm.left, loaded: !!hero.awForm.f, failed: hero.awForm.failed } : null;
