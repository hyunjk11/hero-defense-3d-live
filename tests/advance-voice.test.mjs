// 필살기 대사: 서리 마녀는 불 대사가 아니라 전용 대사를 외침 (2026-12-17 버그)
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const src = read('src/audio/audio.js');
const files = new Function(`return ${src.match(/const VOICE_FILES = (.*), rawVoice/)[1]}`)();
for (const f of files) assert.ok(existsSync(new URL(`../audio/voice/${f}.mp3`, import.meta.url)), f);
const body = src.match(/voice\(name, vol = 1, branch = null\) \{\r?\n(.*)\r?\n/)[1];
const pick = new Function('VOICE_FILES', 'name', 'branch', `${body}; return name`).bind(null, files);
assert.equal(pick('mage_q', 'frost'), 'mage_frost_q');
assert.equal(pick('mage_e', 'frost'), 'mage_frost_e');
assert.equal(pick('mage_q', 'flame'), 'mage_q');
assert.equal(pick('mage_q', undefined), 'mage_q');
assert.equal(pick('fighter_win1', null), 'fighter_win1');
assert.equal(pick('archer_e', 'hawk'), 'archer_e');
assert.ok(read('src/heroes/skills.js').includes("voice?.(hero.cls+'_q',1,hero.adv?.k)"));
assert.ok(read('src/heroes/legend.js').includes("voice?.(hero.cls+'_e',1,hero.adv?.k)"));
console.log('advance-voice: OK');
