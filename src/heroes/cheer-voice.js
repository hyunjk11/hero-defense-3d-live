// 서윤 승리 점프 음성: 웨이브를 막아낼 때마다 4가지 멘트가 차례로 나온다 (야호 · 나이스 · 이겼다냥 · 해냈다 얍)
import { G } from '../core/state.js';
import { Snd } from '../audio/audio.js';
const LINES = { fighter: 4 };
let turn = Math.floor(Math.random() * 4);
G.cheerVoice = h => {
  const n = LINES[h?.cls];
  if (!n) return false;
  turn = (turn + 1) % n;
  return Snd.voice(h.cls + '_win' + (turn + 1));
};
