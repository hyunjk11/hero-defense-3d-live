// 웨이브 분위기 (2026-12-16): 마지막 웨이브는 하늘·안개·햇빛이 붉게 물들고 불티가 날린다. 주제 웨이브는 주제 색이 살짝.
// main.js updLighting 바로 뒤에서 색만 덧입힌다 → 웨이브가 끝나면 저절로 원래대로.
import * as THREE from 'three';
import { G, later } from '../core/state.js';
import { STAGE } from '../core/grid.js';
import { scene, skyU, sun, hemi, moon, cam } from './scene.js';
import { emit, P } from './vfx.js';
import { WAVE_THEMES } from '../data/wave-themes.js';
import { waveTheme, themeHp } from '../core/roster.js';
import { banner } from '../ui/hud.js';
import { Snd } from '../audio/audio.js';

const RED = { top: new THREE.Color(0x2a0410), bot: new THREE.Color(0xb02a24), fog: new THREE.Color(0x5a1420) },
  LIGHT_RED = new THREE.Color(0xff7a5a),
  tint = new THREE.Color();
let final = 0,
  theme = 0,
  edge = null;
const isFinal = () =>
  !!STAGE && !STAGE.hell && !G.dungeon && !G.practiceSandbox && G.phase === 'wave' && G.wave === STAGE.waves;

// waves.js startWave 끝에서 부른다
G.waveTune = () => {
  G.spawnGap = 1;
  G.hpMul *= G.castleHpK?.() || 1;
  const id = STAGE && !G.classic && !G.practiceSandbox ? waveTheme(STAGE, G.wave) : null;
  G.waveThemeId = id;
  if (id) {
    const T = WAVE_THEMES[id];
    G.hpMul *= themeHp(STAGE, G.wave);
    G.spawnGap = T.gap;
    banner(`${T.icon} ${T.n} 웨이브! ${T.short || T.desc}`, '#ffd27a', 2600);
  }
  if (isFinal()) {
    later(0.5, () => Snd.horn());
    G.shake = Math.max(G.shake || 0, 0.5);
  }
};

export function updWaveMood(dt) {
  const f = isFinal() ? 1 : 0,
    id = G.phase === 'wave' ? G.waveThemeId : null;
  final += (f - final) * Math.min(1, dt * 0.9);
  theme += ((id ? 1 : 0) - theme) * Math.min(1, dt * 1.2);
  if (id) tint.setHex(WAVE_THEMES[id].col);
  if (theme > 0.01) {
    skyU.bot.value.lerp(tint, theme * 0.3);
    scene.fog.color.lerp(tint, theme * 0.2);
  }
  if (final > 0.01) {
    skyU.top.value.lerp(RED.top, final * 0.85);
    skyU.bot.value.lerp(RED.bot, final * 0.8);
    scene.fog.color.lerp(RED.fog, final * 0.75);
    sun.color.lerp(LIGHT_RED, final * 0.7);
    sun.intensity += final * 0.55;
    hemi.intensity *= 1 - final * 0.12;
    moon.intensity *= 1 - final * 0.45;
    if (Math.random() < dt * 22 * final) {
      const a = Math.random() * 6.28,
        r = 4 + Math.random() * 16;
      const x = cam.target.x + Math.cos(a) * r,
        z = cam.target.z + Math.sin(a) * r;
      emit(P, x, 0.4 + Math.random() * 2, z, 1, Math.random() < 0.6 ? 0xff7a3a : 0xffc05a, 1.1, 2.6, 1.4, 0.8);
    }
  }
  // 화면 가장자리 붉은 테 (CSS 애니메이션 하나 · 그리는 비용 거의 없음)
  if (f && !edge) {
    edge = document.createElement('div');
    edge.id = 'finalMood';
    document.getElementById('app').after(edge); // 버튼·글자보다 아래
    requestAnimationFrame(() => edge?.classList.add('on'));
  } else if (!f && edge) {
    const el = edge;
    edge = null;
    el.classList.remove('on');
    setTimeout(() => el.remove(), 1500);
  }
}
