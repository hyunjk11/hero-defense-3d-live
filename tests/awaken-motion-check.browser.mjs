// 로컬 QA 전용 테스트존 (?test=1 콘솔에서 import): 각성 형태 10종을 같은 장면들에 세워 놓고 수치 + 연속 사진으로 점검.
//   const Z = await import('/tests/awaken-motion-check.browser.mjs');
//   const r = await Z.run('archer', 'wind');   // 장면 9개 수치 (r.rows) · 문제 목록 (r.bad)
//   Z.sheet(0)  /  Z.sheet(1)                   // 방금 찍은 연속 사진 (장면별 한 줄씩) 을 화면에 띄움 · Z.close() 로 닫기
//   await Z.all()                               // 10종 전부 수치만
// 장면: 서 있기 / 걷기 / 멈춘 적 1 / 다가오는 적 1 / 적 5 / 걸으며 공격 / 필살 / 걸으며 필살 / 걸으며 변신
// 수치: 손·발 뼈가 몸 기준으로 초당 얼마나 움직였는지 → 0 에 가까우면 '동작 없음 / 미끄러짐'
import * as M from '/tests/motion-audit.browser.mjs';
import { T as TILE, toTile } from '/src/core/grid.js';
import { tileAt } from '/src/world/terrain.js';
const { G, Q } = M;
const T = G.THREE, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
// 테스트존: 맵 가운데 넓은 직사각형(x -20~20, z -7~7)을 판정상 평지로 바꿔 둠 (보이는 지형은 그대로 — 촬영 때는 지형을 숨김).
// 영웅은 왼쪽(x = -14)에서 오른쪽(+x)으로 걷고 적은 그 앞에 둠
const ZONE = { x: -14, z: 0, len: 26 };
function buildZone() { for (let x = -20; x <= 20; x += 2) for (let z = -7; z <= 7; z += 2) { const [c, r] = toTile(x, z), t = tileAt(c, r); if (t) { t.t = TILE.GRASS; t.tower = null; t.bar = null; } } }
const actor = f => f.dbg?.A ? { bones: f.dbg.A[0].bones, holder: f.dbg.A[0].holder, clip: () => f.dbg.A[0].clipName } : { bones: f.dbg.hero.bones, holder: f.dbg.hero.holder, clip: () => f.dbg.clip };
const foes = [];
function spawn(dx, dz = 0, { approach = 0 } = {}) { const h = G.hero.g.position, e = Q.target(h.z + dz, h.x + dx); e.pin = e.g.position.clone(); e.approach = approach; foes.push(e); return e; }
function clearFoes() { M.clear(); foes.length = 0; }
// 한 걸음: 적은 제자리 고정(다가오는 적은 영웅 쪽으로 직접 옮김 — 길 따라 걷게 두면 각도가 매번 달라짐)
function tick(dt, walk) {
  const h = G.hero;
  if (walk) h.path = [V(Math.min(ZONE.x + ZONE.len, h.g.position.x + 3), 0, ZONE.z)];
  G.sim(dt, dt);
  for (const e of foes) { if (!e.g || e.dead) continue; if (e.approach) { const d = V().subVectors(h.g.position, e.pin).setY(0), L = d.length(); if (L > 2.2) e.pin.addScaledVector(d.normalize(), Math.min(L - 2.2, e.approach * dt)); } e.g.position.x = e.pin.x; e.g.position.z = e.pin.z; }
}
let cells = [];
function scene(name, sec, { walk = false, shots = 5, view = -.85, r = G.hero.cls === 'warrior' ? 11.5 : 8, y = 1.3 } = {}) {
  const h = G.hero, f = h.awForm.f, a = actor(f), names = ['RightHand', 'LeftHand', 'LeftFoot', 'RightFoot'].filter(n => a.bones[n]);
  const prev = {}, sum = {}; names.forEach(n => sum[n] = 0); let act = 0, n = 0; const p0 = h.g.position.clone(), clips = new Set();
  const steps = Math.round(sec / .05), every = Math.max(1, Math.floor(steps / shots));
  for (let i = 0; i < steps; i++) {
    tick(.05, walk); a.holder.updateMatrixWorld(true);
    for (const b of names) { const p = a.holder.worldToLocal(a.bones[b].getWorldPosition(V())); if (prev[b]) sum[b] += p.distanceTo(prev[b]); prev[b] = p; }
    if (f.busy()) act++; n++; clips.add(a.clip());
    if ((i + 1) % every === 0 && cells.filter(c => c.row === name).length < shots) { const c = M.shoot([view], `${name} ${((i + 1) * .05).toFixed(2)}s ${f.busy() ? '동작' : '-'} ${a.clip()}`, { r, y })[0]; c.row = name; cells.push(c); }
  }
  if (walk) h.path = [];
  const q = x => +(x / sec).toFixed(2);
  return { scene: name, hand: q(Math.max(sum.RightHand || 0, sum.LeftHand || 0)), foot: q(Math.max(sum.LeftFoot || 0, sum.RightFoot || 0)), moved: +p0.distanceTo(h.g.position).toFixed(1), acting: +(act / n).toFixed(2), clips: [...clips].join(' ') };
}
// 다음 장면 준비: 영웅을 테스트존 시작점으로, 적 치우고, 동작이 끝날 때까지 기다린 뒤 변신 시간 다시 채움
function reset() {
  const h = G.hero, st = h.awForm; clearFoes(); h.path = [];
  let n = 0; while (st.f.busy() && n++ < 200) tick(.05);
  h.g.position.x = ZONE.x; h.g.position.z = ZONE.z; st.last?.copy(h.g.position); st.queue = null; st.pend = 0; st.left = 15; st.lastSp = -99;
  h.face = Math.PI / 2; h.g.rotation.y = Math.PI / 2; tick(.3);
}
const near = () => G.hero.cls === 'warrior' ? 2.6 : G.hero.cls === 'fighter' ? 3.2 : 6; // 근접 영웅은 사거리 안에 적을 둠
const special = () => { const st = G.hero.awForm; st.lastSp = -99; M.e(); };
export async function run(h, b) {
  cells = []; const rows = [];
  await M.hero(h, b, { awakened: true }); buildZone();
  const hero = G.hero; hero.g.position.x = ZONE.x; hero.g.position.z = ZONE.z; hero.face = Math.PI / 2; hero.g.rotation.y = Math.PI / 2;
  const d = near(), k = d / 6;
  spawn(d); M.e(); for (let i = 0; i < 100; i++) tick(.05); // 변신 + 첫 필살
  const st = hero.awForm; if (!st?.on) return { hero: h, branch: b, error: '변신이 시작되지 않음', rows, bad: ['변신이 시작되지 않음'] };
  reset(); rows.push(scene('서 있기', 1.5));
  reset(); rows.push(scene('걷기', 2, { walk: true }));
  reset(); spawn(d); rows.push(scene('멈춘 적 1', 3));
  reset(); spawn(13, 0, { approach: 3 }); rows.push(scene('다가오는 적', 4.5));
  reset(); for (const [x, z] of [[5, 0], [6.5, 2], [6.5, -2], [8, 1], [8, -1]]) spawn(x * k, z * k); rows.push(scene('적 5', 3));
  reset(); for (let x = 3; x <= 24; x += 3) spawn(x, d < 6 ? 1.6 : 2.5); rows.push(scene('걸으며 공격', 3, { walk: true }));
  reset(); spawn(d); special(); rows.push(scene('필살', 3.5));
  reset(); for (let x = 3; x <= 24; x += 3) spawn(x, d < 6 ? 1.6 : 2.5); special(); rows.push(scene('걸으며 필살', 3, { walk: true }));
  // 걸으며 변신: 변신을 풀었다가 걷는 도중에 다시 E
  reset(); st.left = 0; tick(.2); for (let x = 3; x <= 24; x += 3) spawn(x, d < 6 ? 1.6 : 2.5); hero.lcd = 0; M.e(); rows.push(scene('걸으며 변신', 2.5, { walk: true }));
  clearFoes();
  return { hero: h, branch: b, form: st.id, rows, bad: judge(rows) };
}
// 판정 기준: 걷는 장면은 발이 초당 0.8 이상, 공격·필살 장면은 동작이 시작되고 손이 초당 0.5 이상 움직여야 함
const FLOAT_OK = new Set(); // 떠서 움직이는 형태가 생기면 여기에 (발 판정 제외)
export function judge(rows, id = G.hero?.awForm?.id) {
  const bad = [], R = Object.fromEntries(rows.map(r => [r.scene, r]));
  for (const k of ['걷기', '걸으며 공격', '걸으며 필살', '걸으며 변신']) { const r = R[k]; if (!r) continue; if (r.moved < 1) bad.push(`${k}: 영웅이 이동하지 않음 (점검 무효)`); else if (r.foot < .8 && !FLOAT_OK.has(id)) bad.push(`${k}: 발이 안 움직임 (미끄러짐) foot=${r.foot}`); }
  for (const k of ['멈춘 적 1', '다가오는 적', '적 5', '걸으며 공격', '필살', '걸으며 필살']) { const r = R[k]; if (!r) continue; if (r.acting < .2) bad.push(`${k}: 동작이 시작되지 않음 acting=${r.acting}`); else if (r.hand < (id === 'rail' ? .3 : .5)) bad.push(`${k}: 손이 거의 안 움직임 hand=${r.hand}`); }
  if (R['서 있기'] && R['서 있기'].acting > 0) bad.push('서 있기: 적이 없는데 동작 중');
  return bad;
}
// 연속 사진 띄우기: part 0 = 앞 장면 다섯 줄, part 1 = 나머지
export function sheet(part = 0, per = 3) {
  const names = [...new Set(cells.map(c => c.row))], pick = names.slice(part * per, part * per + per);
  const list = cells.filter(c => pick.includes(c.row)); if (!list.length) return 0;
  M.show(list, 5); return list.length;
}
export const close = () => M.unshow();
export async function all(cases = Q.CASES) {
  const out = [];
  for (const [h, b] of cases) { let r; try { r = await run(h, b); } catch (e) { r = { hero: h, branch: b, error: String(e?.stack || e), rows: [], bad: ['오류: ' + (e?.message || e)] }; } out.push(r); }
  return out;
}
