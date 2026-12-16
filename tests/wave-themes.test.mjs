// 주제 웨이브: 일반 난이도만, 보스 웨이브와 겹치지 않음, 구성·미리보기 일치, 전체 체력 합 유지
import assert from 'node:assert/strict';
import { ETYPES } from '../src/data/monsters.js';
import { STAGES, HARD_STAGES } from '../src/data/stages.js';
import { stageWave, previewWave, waveTheme, themeHp, waveBoss } from '../src/core/roster.js';
import { WAVE_THEMES } from '../src/data/wave-themes.js';

let s = 7;
const rand = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const bulk = q => q.reduce((a, t) => a + ETYPES[t].hp / (1 - (ETYPES[t].armor || 0)), 0);
const used = new Set();
let themed = 0;
for (const S of Object.values(STAGES))
  for (let n = 1; n <= S.waves; n++) {
    const id = waveTheme(S, n);
    assert.equal(previewWave(S, n).theme, id);
    if (!id) {
      assert.equal(themeHp(S, n), 1);
      continue;
    }
    themed++;
    used.add(id);
    assert.equal(waveBoss(S, n), null, `${S.id} w${n} 보스 웨이브에는 주제 없음`);
    const T = WAVE_THEMES[id],
      count = 8 + n * 3,
      plain = { ...S, hell: true }; // 같은 구성, 주제만 없음
    let a = 0,
      b = 0;
    for (let i = 0; i < 120; i++) {
      const q = stageWave(S, n, count, rand);
      assert.ok(Math.abs(q.length - count * T.count) <= 4);
      a += bulk(q) * themeHp(S, n);
      b += bulk(stageWave(plain, n, count, rand));
    }
    assert.ok(a / b > 0.75 && a / b < 1.2, `${S.id} w${n} ${id} 체력 합 ${(a / b).toFixed(2)}`);
  }
assert.equal(used.size, 4);
for (const S of Object.values(HARD_STAGES)) for (let n = 1; n <= S.waves; n++) assert.equal(waveTheme(S, n), null);
console.log(`wave-themes: ${themed}개 웨이브 · 4가지 주제 OK`);
