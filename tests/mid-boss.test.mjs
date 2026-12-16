// 1~4장 중간 보스: 일반 난이도는 장마다 다른 보스, 하드·도전 모드는 기존 그대로
import assert from 'node:assert/strict';
import { ETYPES, ROSTERS } from '../src/data/monsters.js';
import { STAGES, HARD_STAGES } from '../src/data/stages.js';
import { waveBoss, previewWave } from '../src/core/roster.js';

const MID = { 1: 'mini_forest', 2: 'mini_snow', 3: 'mini_fire', 4: 'mini_ruins' };
for (const S of Object.values(STAGES)) {
  if (S.ch > 4) continue;
  for (let n = 1; n <= S.waves; n++) {
    const last = n === S.waves,
      want = last && S.boss ? ROSTERS[S.ch].boss : last || n % 5 === 0 ? MID[S.ch] : null;
    assert.equal(waveBoss(S, n), want, `${S.id} w${n}`);
    assert.equal(previewWave(S, n).boss, want);
    if (want) assert.equal(waveBoss(S, n, true), 'boss');
  }
}
for (const S of Object.values(HARD_STAGES))
  if (S.ch <= 4) assert.equal(waveBoss(S, 5), 'boss', `${S.id} 하드는 그대로`);
assert.equal(waveBoss(null, 5), 'boss');
const old = ETYPES.boss;
for (const t of Object.values(MID)) {
  const E = ETYPES[t];
  assert.ok(E.boss && E.desc && Object.keys(E.ab).length >= 2, t);
  assert.ok(E.hp <= old.hp && E.gold === old.gold && E.core === old.core && E.dps === old.dps, `${t} 기본 수치`);
  for (const k of ['slam', 'rush']) if (E.ab[k]) assert.ok(E.ab[k].windup >= 0.9, `${t} ${k} 예고 시간`);
}
console.log('mid-boss: 1~4장 중간 보스 OK');
