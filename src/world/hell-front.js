import * as THREE from 'three';
import { G } from '../core/state.js';
import { STAGE, CORE, tileX, tileZ } from '../core/grid.js';
import { scene } from '../render/scene.js';
import {
  activateHellRelic,
  chooseHellSeal,
  hellReopenStep,
  hellReopenWave,
  hellWave,
  relicOf,
  HELL_COLORS as hellColors,
} from '../data/hell.js';
import { ETYPES } from '../data/monsters.js';
import { Snd } from '../audio/audio.js';
import { ringFx } from '../render/vfx.js';

const stones = [],
  airPaths = [];
let previewKey = '',
  preview = null;
export function hellCounts(q) {
  const count = [0, 0],
    air = [0, 0];
  for (const e of q) {
    count[e.lane]++;
    if (ETYPES[e.type].fly) air[e.lane]++;
  }
  return { count, air };
}
export function initHellFront() {
  if (!STAGE?.hell || G.hellFront) return;
  G.hellFront = { seal: -1, hold: 0, lanes: null, index: -1, entered: true };
  for (const [[c, r], i] of STAGE.seals.map((p, i) => [p, i])) {
    const g = new THREE.Group(),
      color = hellColors[i];
    g.name = 'hell-seal-' + i;
    g.position.set(tileX(c), 0, tileZ(r));
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.7, 0.86, 0.24, 6),
      new THREE.MeshStandardMaterial({ color: 0x372943, roughness: 0.67 }),
    );
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.44),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, roughness: 0.2 }),
    );
    gem.position.y = 0.85;
    gem.scale.y = 1.45;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.66, 0.76, 48),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.16;
    const fill = new THREE.Mesh(
      new THREE.RingGeometry(0.66, 0.78, 48, 1, 0, Math.PI * 2),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, depthWrite: false }),
    );
    fill.rotation.x = -Math.PI / 2;
    fill.position.y = 0.18;
    fill.visible = false;
    g.add(base, gem, ring, fill);
    scene.add(g);
    stones.push({ g, gem, ring, fill, shown: -1 });
    const [sc, sr] = STAGE.spawns[i],
      ox = tileX(sc),
      oz = tileZ(sr),
      dx = tileX(CORE[0]) - ox,
      dz = tileZ(CORE[1]) - oz;
    const flight = new THREE.Group();
    flight.name = 'hell-air-' + i;
    flight.visible = false;
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0.29, 0.03, -0.25),
      new THREE.Vector3(0, 0.03, 0.23),
      new THREE.Vector3(-0.29, 0.03, -0.25),
    ]);
    const mat = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
    });
    for (let j = 1; j < 11; j++) {
      const f = j / 11,
        wing = new THREE.Line(geo, mat);
      wing.position.set(ox + dx * f, 0.25, oz + dz * f);
      wing.rotation.y = Math.atan2(dx, dz);
      wing.renderOrder = 10;
      flight.add(wing);
    }
    airPaths.push(flight);
    scene.add(flight);
  }
}
export function hellPressure() {
  if (!STAGE?.hell || !G.hellFront) return null;
  if (G.phase === 'wave') return G.hellFront.lanes;
  const key = STAGE.id + ':' + G.wave + ':' + G.hellFront.seal;
  if (key !== previewKey) {
    previewKey = key;
    preview = hellCounts(hellWave(STAGE, G.wave + 1, G.hellFront.seal));
  }
  return preview;
}
function sealed(lane, banner) {
  const location = stones[lane].g.position;
  Snd.play('confirm');
  ringFx(location, 1.8, hellColors[lane], 0.7);
  const item = relicOf(G.xpRun?.hellRelic);
  if (!item) return;
  const changed = activateHellRelic(G, item.id, location, G.t);
  for (const t of changed) ringFx(t.anchor.position, 1.1, 0xa3dcff, 0.65);
  if (changed.length || item.id === 'core') banner(item.name + ' 발동', '#a3dcff', 1800);
}
export function tickHellFront(dt, banner) {
  const H = G.hellFront;
  if (!H) return;
  const ready = G.phase === 'build' && G.wave === STAGE.sealWave - 1 && H.seal === -1;
  const pos = G.hero?.dead <= 0 ? G.hero.g.position : null;
  const candidate =
    ready && pos ? stones.findIndex(({ g }) => Math.hypot(g.position.x - pos.x, g.position.z - pos.z) < 0.88) : -1;
  const heroChanged = H.hero !== G.hero;
  if (!ready || H.index !== candidate || heroChanged) {
    H.index = candidate;
    H.hold = 0;
    H.hero = G.hero;
    if (!ready || heroChanged) H.entered = candidate === -1;
  }
  if (candidate === -1) H.entered = true;
  if (candidate >= 0 && H.entered) {
    H.hold += dt;
    if (H.hold >= 0.7 && chooseHellSeal(H, STAGE, G.wave, candidate)) sealed(candidate, banner);
  }
  if (STAGE.bossType === 'hell_rift_heart' && G.phase === 'wave' && G.wave === STAGE.waves && !H.reopenDone) {
    const boss = G.enemies.find(e => e.type === STAGE.bossType && !e.dead);
    if (H.reopen) {
      const target = stones[H.reopen.lane].g.position;
      const holder = G.heroes?.find(
        h => h.dead <= 0 && Math.hypot(h.g.position.x - target.x, h.g.position.z - target.z) < 0.88,
      );
      H.reopenHold = holder ? (H.reopenHero === holder ? (H.reopenHold || 0) + dt : dt) : 0;
      H.reopenHero = holder;
    }
    const event = hellReopenStep(H, STAGE, G.t, boss, H.reopenHold || 0);
    if (event === 'open')
      banner(
        '균열 재개방 · 빛나는 봉인석을 밟으세요',
        hellColors[H.reopen.lane] === hellColors[0] ? '#d38cff' : '#70daf8',
        2600,
      );
    if (event === 'sealed') sealed(H.reopen.lane, banner);
    if (event === 'spawn') {
      const pack = hellReopenWave(STAGE, H.reopen.lane);
      G.spawnQ.unshift(...pack.map(e => e.type));
      G.spawnLane.unshift(...pack.map(e => e.lane));
      if (H.lanes) H.lanes.count[H.reopen.lane] += pack.length;
      banner('균열 증원 진입', '#ff887d', 1600);
    }
  }
  const show = G.phase === 'build' || G.phase === 'wave',
    pressure = hellPressure();
  airPaths.forEach((path, i) => {
    path.visible = !!show && pressure?.air[i] > 0;
  });
  for (const [i, { gem, ring, fill }] of stones.entries()) {
    gem.rotation.y = G.t * 1.2 + i;
    gem.position.y = 0.75 + 0.12 * Math.sin(G.t * 3 + i);
    const reopened = H.reopen?.lane === i && !H.reopenDone;
    gem.material.emissiveIntensity = reopened ? 1.8 : H.seal === i ? 0.05 : ready ? 1.4 : 0.28;
    ring.material.opacity = ready || reopened ? 0.8 + 0.14 * Math.sin(G.t * 5) : H.seal === i ? 0.16 : 0.32;
    const p =
        ready && i === candidate
          ? Math.min(12, Math.floor((H.hold / 0.7) * 12))
          : reopened
            ? Math.min(12, Math.floor(((H.reopenHold || 0) / 0.7) * 12))
            : 0,
      stone = stones[i];
    fill.visible = p > 0;
    if (p > 0 && p !== stone.shown) {
      fill.geometry.dispose();
      fill.geometry = new THREE.RingGeometry(0.66, 0.78, 48, 1, 0, (Math.PI * 2 * p) / 12);
      stone.shown = p;
    }
  }
}
