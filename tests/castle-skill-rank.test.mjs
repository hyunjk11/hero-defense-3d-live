// 성 강화 단계 → 성 스킬 연계: 하드에서만, 0단계는 기본값 그대로
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { castleRank, castleSkillBonus } from '../src/data/castle-defense.js';

assert.deepEqual(castleSkillBonus(0), { charge: 1, shell: 1, stun: 0, repair: 0 });
assert.deepEqual(castleSkillBonus(10), { charge: 1.3, shell: 1.5, stun: 0.5, repair: 0.25 });
assert.equal(castleRank({ stage: { hard: false }, castleResearch: 10 }), 0, '일반 난이도에는 적용 안 됨');
assert.equal(castleRank({ stage: { hard: true }, castleResearch: 7 }), 7);
const src = readFileSync(new URL('../src/world/castle-skill.js', import.meta.url), 'utf8');
assert.ok(src.includes('castleSkillBonus(castleRank(G))'));
for (const k of ['bonus().shell', 'bonus().stun', 'bonus().repair', 'bonus().charge']) assert.ok(src.includes(k), k);
const lab = readFileSync(new URL('../src/ui/lab.js', import.meta.url), 'utf8');
for (const t of ['성 스킬 충전 속도', '성벽 포격 피해', '수호의 종 멈춤', '긴급 수리 회복'])
  assert.ok(lab.includes(t), t);
console.log('castle-skill-rank: OK');
