// 연습장 외형 보기: 영웅과 전직을 골라 가까이서 정면을 보고, 각성 변신을 바로 확인한다.
// 연습장은 저장과 분리된 화면이라 여기서 바꾸는 것은 연습장 안에서만 쓰인다 (계정·서버에 닿지 않음).
import * as THREE from 'three';
import { G } from '../core/state.js';
import { $, esc } from '../core/util.js';
import { reload } from '../core/nav.js';
import { cam } from '../render/scene.js';
import { CLASSES, VISIBLE_HEROES } from '../data/heroes.js';
import { advOf, branchesOf } from '../data/advance.js';
import { awakeningSupported } from '../data/awakening.js';
import { awakenFormCast } from '../render/awaken-form.js';
import { passAt } from '../heroes/hero.js';

export const LOOK_LEVEL = 50; // 각성 변신은 50레벨부터라, 외형 보기에서는 고른 영웅을 50레벨로 본다
const BASE = 'base';
const HUGE = new Set(['seraph', 'buster']); // 큰 로봇 변신은 조금 멀리서 본다
const goal = new THREE.Vector3();
let state = null;

// 마을에서 연습장으로 들어갈 때: 영웅마다 고를 수 있는 모습 목록 (기본 + 전직 분기)
export function lookVariants(heroes, build) {
  return Object.fromEntries(
    heroes.map(h => [
      h,
      Object.fromEntries(
        [BASE, ...branchesOf(h).filter(b => advOf(h, b))].map(b => [b, build(h, b === BASE ? null : b)]),
      ),
    ]),
  );
}
export const lookAwakening = (hero, branch, level) =>
  awakeningSupported(hero, branch) ? Math.max(1, Number.isInteger(level) ? level : 0) : null;

const validLook = (run, look) => !!look && VISIBLE_HEROES.includes(look.cls) && !!run.looks?.[look.cls]?.[look.branch];
const label = (cls, branch) => {
  const A = branch === BASE ? null : advOf(cls, branch);
  return CLASSES[cls].nm + ' · ' + (A ? A.n : '기본');
};

// 고른 모습은 주소의 # 뒤에 적어 둔다 (연습장은 저장소에 쓴 것이 남지 않으므로). 예: #look=mage:frost
const hashLook = () => {
  const m = /^#look=([a-z]+):([a-z]+)$/.exec(location.hash);
  return m ? { cls: m[1], branch: m[2] } : null;
};
// 연습장을 열 때: 고른 모습이 있으면 그 영웅을 맨 앞에, 고른 전직 · 50레벨 · 각성 적용으로 바꾼 설정을 돌려준다
export function lookRun(run) {
  const look = hashLook();
  if (!run?.looks || !validLook(run, look)) return run;
  const { cls, branch } = look;
  return {
    ...run,
    party: [cls, ...run.party.filter(h => h !== cls)],
    loadouts: { ...run.loadouts, [cls]: { ...run.loadouts[cls], ...run.looks[cls][branch] } },
    growthEnabled: true,
    look,
  };
}
function pickLook(key) {
  history.replaceState(null, '', location.pathname + location.search + (key ? '#look=' + key : ''));
  reload();
}

function setFront(on) {
  if (!state) return;
  state.front = on;
  document.body.classList.toggle('practiceLooking', on); // 정면 보기 중에는 건설·강화 패널을 숨겨 영웅을 가리지 않게 (style.css)
  state.turn = 0;
  if (on) {
    state.keep = { r: cam.r, phi: cam.phi, theta: cam.theta, target: cam.target.clone() };
    cam.phi = 1.3;
    stage();
  } else if (state.keep) {
    cam.r = state.keep.r;
    cam.phi = state.keep.phi;
    cam.theta = state.keep.theta;
    cam.target.copy(state.keep.target);
  }
  sync();
}
// 정면 보기를 켜면 조종 중인 영웅을 성 옆 무리에서 떼어 판 가운데 빈 곳에 세운다 (다른 영웅·성에 가리지 않게)
function stage() {
  const h = G.hero;
  if (!h?.g || G.phase !== 'build' || h.dead > 0) return;
  for (const [x, z] of [
    [0, 1],
    [-2, 1],
    [2, 1],
    [0, 4],
    [0, -2],
  ]) {
    if (!passAt(x, z) || G.heroes.some(o => o !== h && Math.hypot(o.g.position.x - x, o.g.position.z - z) < 3))
      continue;
    h.g.position.set(x, h.g.position.y, z);
    h.path.length = 0;
    cam.target.set(x, 1.5, z);
    return;
  }
}
function transform() {
  const h = G.hero,
    st = h?.awForm;
  if (!st || st.failed) return;
  if (!st.on) st.cd = 0;
  awakenFormCast(h);
  if (!state.front) setFront(true);
}
function sync() {
  if (!state) return;
  const h = G.hero,
    st = h?.awForm,
    idle = G.phase === 'build';
  const front = $('practiceLookFront'),
    form = $('practiceLookForm');
  front.classList.toggle('selected', state.front);
  front.setAttribute('aria-pressed', String(state.front));
  for (const id of ['practiceLookL', 'practiceLookR']) $(id).disabled = !state.front;
  form.disabled = !st || !!st.failed;
  form.textContent = !st ? '변신 없음' : st.on ? '필살 연출' : '변신';
  $('practiceLookPick').disabled = !idle;
}

export function initPracticeLook(run) {
  if (!run?.looks || $('practiceLook')) return;
  const cur = validLook(run, run.look) ? run.look.cls + ':' + run.look.branch : '';
  const box = document.createElement('section');
  box.id = 'practiceLook';
  box.innerHTML =
    `<b>외형 보기</b><select id="practiceLookPick" aria-label="볼 영웅과 전직"><option value="">내 설정 그대로</option>` +
    VISIBLE_HEROES.filter(h => run.looks[h])
      .map(
        h =>
          `<optgroup label="${esc(CLASSES[h].nm)}">` +
          Object.keys(run.looks[h])
            .map(b => `<option value="${h}:${b}">${esc(label(h, b))}</option>`)
            .join('') +
          '</optgroup>',
      )
      .join('') +
    `</select><div class="practiceLookBtns"><button id="practiceLookFront" class="gbtn sm" type="button">정면 보기</button>` +
    `<button id="practiceLookL" class="gbtn sm" type="button" aria-label="왼쪽으로 돌리기">◀</button>` +
    `<button id="practiceLookR" class="gbtn sm" type="button" aria-label="오른쪽으로 돌리기">▶</button>` +
    `<button id="practiceLookForm" class="gbtn sm" type="button">변신</button></div>`;
  document.body.appendChild(box);
  box.addEventListener('pointerdown', e => e.stopPropagation());
  box.addEventListener('keydown', e => e.stopPropagation());
  state = { front: false, turn: 0, keep: null, syncT: 0, last: performance.now() };
  const pick = $('practiceLookPick');
  pick.value = cur;
  pick.onchange = () => pickLook(pick.value);
  $('practiceLookFront').onclick = () => setFront(!state.front);
  $('practiceLookL').onclick = () => (state.turn -= Math.PI / 4);
  $('practiceLookR').onclick = () => (state.turn += Math.PI / 4);
  $('practiceLookForm').onclick = transform;
  if (cur) setFront(true);
  else sync();
  requestAnimationFrame(frame);
}

// 정면 보기: 조종 중인 영웅을 화면 가운데 가까이 두고, 영웅이 카메라를 보게 한다
function frame(now) {
  if (!state || !G.practiceSandbox) return;
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - state.last) / 1000);
  state.last = now;
  state.syncT -= dt;
  if (state.syncT <= 0) {
    state.syncT = 0.2;
    sync();
  }
  const h = G.hero;
  if (!state.front || !h?.g || G.navigating) return;
  const big = !!h.awForm?.on,
    huge = big && HUGE.has(h.awForm.id),
    p = h.g.position,
    k = Math.min(1, dt * 8);
  const lift = big ? (h.awForm.f?.hoverY?.() || 0) * 0.8 : 0; // 떠 있는 변신(천기권사)은 뜬 높이만큼 올려 본다
  cam.target.lerp(goal.set(p.x, p.y + lift + (big ? (huge ? 2.3 : 1.6) : 1.5), p.z), k);
  cam.r += ((big ? (huge ? 11.5 : 8) : 8) - cam.r) * k;
  if (G.phase === 'build' && !h.path?.length && !(h.dead > 0)) h.g.rotation.y = h.face = cam.theta + state.turn;
}
