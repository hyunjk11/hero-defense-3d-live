import { hellTerrain } from '../data/hell.js';
import { ENDGAME, refreshEndgameTile, endgamePylon, endgameDeco } from '../render/endgame-environment.js';
import { MACHINE, refreshMachineTile, machinePylon, machineDeco } from '../render/machine-environment.js';
import { STORM, refreshStormTile, stormPylon, stormDeco } from '../render/storm-environment.js';
import { PALETTES } from '../data/chapters/palettes.js';
import { terrainInstances } from '../render/terrain-instances.js';
import { Snd } from '../audio/audio.js';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32, rnd } from '../core/util.js';
import { CORE, DUNGEON, GH, GW, NT, PRACTICE_SANDBOX, S, SPAWN, SPAWNS, STAGE, T, isBlock, tileX, tileZ } from '../core/grid.js';
import { dungeonLayout } from '../data/dungeon.js';
import { BLK } from '../data/terrain.js';
import { G } from '../core/state.js';
import { scene, VOLCANO, RUINS } from '../render/scene.js';
import { lavaTiles, wallTiles } from '../data/stages.js';
import { DESERT, refreshDesertTile, desertObelisk, desertDeco } from '../render/desert-environment.js';
import { swampDeco } from '../render/swamp-environment.js';
import { ruinsDeco } from '../render/ruins.js';
import { buildLavaMesh, volcanoDeco } from '../render/volcano.js';
import { IM, glow, hideI, mk, setI, tmpC, toon } from '../render/toon.js';
import { P, debris, emit } from '../render/vfx.js';
import { hpBar } from '../render/hpbars.js';
import { computeDist, invalidatePaths } from './pathfinding.js';
import { removeBarricade } from './barricades.js';

// ================= 맵 생성 =================
const seed = STAGE ? STAGE.seed : +(new URLSearchParams(location.search).get('seed')) || (Math.random() * 1e9 | 0);
const PALETTE = PALETTES[STAGE?.ch];
const SNOW = STAGE && STAGE.ch === 2;
const LAVA = lavaTiles(STAGE, GW, GH), WALLS = wallTiles(STAGE, GW, GH); // 폐허: 고대 성벽 칸 (바위 1.6배 체력, 무너뜨릴 수 있음 → t.wall 로 따로 그림)
export const WALL_HP = 1.6;
// // 화산: 용암 강 칸 (건널 수 없음 = BEDROCK 규칙, t.lava 로 따로 그림)
if (STAGE && STAGE.ch === 1) { BLK[T.DIRT].hp = 105; BLK[T.FOREST].hp = 180; } // 숲: 부드러운 흙
function genMap() {
  if (PRACTICE_SANDBOX) {
    const R = mulberry32(seed);
    G.tiles = Array.from({ length: GW }, (_, c) => Array.from({ length: GH }, (_, r) => ({
      c, r, t: T.GRASS, hp: 0, max: 0, tower: null, bar: null,
      s: R(), s2: R(), s3: R(), shk: 0, ck: (c + r) % 2 ? .03 : 0
    })));
    for (const [c, r] of SPAWNS) G.tiles[c][r].t = T.SPAWN;
    G.tiles[CORE[0]][CORE[1]].t = T.CORE;
    return;
  }
  if (DUNGEON) return genDungeon();
  const R = mulberry32(seed), L = Array.from({ length: 64 }, () => Array.from({ length: 64 }, R)), sm = t => t * t * (3 - 2 * t);
  const vn = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = sm(x - xi), yf = sm(y - yi), a = L[xi & 63][yi & 63], b = L[(xi + 1) & 63][yi & 63], c = L[xi & 63][(yi + 1) & 63], d = L[(xi + 1) & 63][(yi + 1) & 63]; return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf; };
  const V = []; for (let c = 0; c < GW; c++) { V[c] = []; for (let r = 0; r < GH; r++) V[c][r] = vn(c * .3 + 5.3, r * .3 + 2.1) * .6 + vn(c * .75 + 9.7, r * .75 + 4.4) * .4; }
  const all = V.flat().sort((a, b) => a - b), q = p => all[Math.floor(all.length * p)];
  const Q = STAGE ? STAGE.q : [.25, .6, .77], q1 = q(Q[0]), q2 = q(Q[1]), q3 = q(Q[2]);
  for (let c = 0; c < GW; c++) { G.tiles[c] = []; for (let r = 0; r < GH; r++) {
    const v = V[c][r]; let t = v < q1 ? T.GRASS : v < q2 ? T.DIRT : v < q3 ? T.FOREST : T.ROCK;
    const dS = Math.abs(c - SPAWN[0]) + Math.abs(r - SPAWN[1]), dC = Math.abs(c - CORE[0]) + Math.abs(r - CORE[1]);
    if (R() < (STAGE ? STAGE.bed : .04) && dS > 4 && dC > 4 && SPAWNS.every(s => Math.abs(c - s[0]) + Math.abs(r - s[1]) > 4)) t = T.BEDROCK;
    if ((c <= 1 && Math.abs(r - SPAWN[1]) <= 1) || (Math.abs(c - CORE[0]) <= 1 && Math.abs(r - CORE[1]) <= 1) || (STAGE && SPAWNS.some(s => Math.abs(c - s[0]) <= 1 && Math.abs(r - s[1]) <= 1))) t = T.GRASS;
    if (new URLSearchParams(location.search).get('practice') === '1' && dC <= 6) t = T.GRASS;
    const hp = BLK[t] ? BLK[t].hp : 0;
    G.tiles[c][r] = { c, r, t, hp, max: hp, tower: null, bar: null, s: R(), s2: R(), s3: R(), shk: 0, ck: (c + r) % 2 ? .03 : 0 };
  } }
  if(STAGE?.hell)for(const [key,kind] of hellTerrain(STAGE)){
    const [c,r]=key.split(',').map(Number),t=G.tiles[c][r];
    t.t=kind==='route'?T.CARVED:T.GRASS;t.hp=t.max=0;t.hellSeal=kind==='seal';
  }
  for (const k of LAVA) { const [c, r] = k.split(',').map(Number), t = G.tiles[c][r]; t.t = T.BEDROCK; t.hp = t.max = 0; t.lava = true; }
  for (const k of WALLS) { const [c, r] = k.split(',').map(Number), t = G.tiles[c][r]; t.t = T.ROCK; t.hp = t.max = Math.round(BLK[T.ROCK].hp * WALL_HP); t.wall = true; }
  for (const s of SPAWNS) G.tiles[s[0]][s[1]].t = T.SPAWN; G.tiles[CORE[0]][CORE[1]].t = T.CORE;
}
// 던전 원정 동굴 방 (data/dungeon.js dungeonLayout): 벽 = 바위(몬스터도 파지 않음 — 추적 AI), 기둥 = 암반, 입구 = SPAWN, 중앙 = CORE(숨김)
function genDungeon() { const R = mulberry32(4242), L = dungeonLayout(GW, GH), TT = { W: T.ROCK, P: T.BEDROCK, S: T.SPAWN, C: T.CORE, '.': T.GRASS };
  for (let c = 0; c < GW; c++) { G.tiles[c] = []; for (let r = 0; r < GH; r++) { const t = TT[L[c][r]], hp = BLK[t] ? BLK[t].hp : 0; G.tiles[c][r] = { c, r, t, hp, max: hp, tower: null, bar: null, s: R(), s2: R(), s3: R(), shk: 0, ck: (c + r) % 2 ? .03 : 0, dwall: L[c][r] === 'W' }; } } }
const tileAt = (c, r) => G.tiles[c][r];
const groundIM = IM(new RoundedBoxGeometry(S * .97, .8, S * .97, 2, .12), toon(0xffffff), NT, .02);
const terrainBatches=[], terrainMatrixFlag={};
function terrainIM(geo,mat,count,ol,shadow){
  let outline;
  const mesh=IM(geo,mat,count,ol,shadow,o=>{outline=o;});
  const batch=terrainInstances(mesh,outline,count);
  batch.instanceMatrix=terrainMatrixFlag;
  terrainBatches.push(batch);
  return batch;
}
const beforeTerrainRender=scene.onBeforeRender;
scene.onBeforeRender=function(...args){
  beforeTerrainRender.apply(this,args);
  for(const batch of terrainBatches)batch.compact();
};
const dirtIM = terrainIM(new RoundedBoxGeometry(1.84, 1, 1.84, 3, .3), toon(0xffffff), NT, .035);
const capIM = terrainIM(new RoundedBoxGeometry(1.94, .34, 1.94, 3, .16), toon(0xffffff), NT, .03);
const trunkIM = terrainIM(new THREE.CylinderGeometry(.15, .24, 1, 8), toon(0x8a5530), NT, .03);
const leafIM = terrainIM(new THREE.IcosahedronGeometry(1, 2), toon(0xffffff), NT * 2, .035);
const rockGeo = (() => { const g = new THREE.IcosahedronGeometry(1, 1); const p = g.attributes.position, R = mulberry32(7), m = new Map();
  for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; if (!m.has(k)) m.set(k, .82 + R() * .3); const f = m.get(k); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f * .8, p.getZ(i) * f); }
  g.computeVertexNormals(); return g; })();
const rockIM = terrainIM(rockGeo, toon(0xffffff), NT * 2, .035);
const tuftIM = terrainIM(new THREE.ConeGeometry(.09, .42, 5), toon(0xffffff), NT * 3, 0, false);
const flowerIM = terrainIM(new THREE.IcosahedronGeometry(.11, 1), toon(0xffffff, { emissive: 0x222222 }), NT * 2, 0, false);
const pebbleIM = terrainIM(new THREE.DodecahedronGeometry(.16, 0), toon(0x8a6a4a), NT * 3, .02);
const bedrock = new THREE.Group(); scene.add(bedrock);
const crackIM = VOLCANO ? terrainIM(new THREE.BoxGeometry(.07, .03, 1.1), glow(0xff5a14, .9), NT * 2, 0, false) : null;
function initTerrainColors() {
  for (let c = 0; c < GW; c++) for (let r = 0; r < GH; r++) {
    const t = tileAt(c, r), i = c * GH + r;
    if (PALETTE) {
      const [h, sat, light] = PALETTE;
      dirtIM.setColorAt(i, tmpC.setHSL(h, sat, light * .75 + t.s * .04)); capIM.setColorAt(i, tmpC.setHSL(h, sat, light + .08));
      for (let k = 0; k < 2; k++) { leafIM.setColorAt(i * 2 + k, tmpC.setHSL(h + .03, sat + .05, light + k * .07)); rockIM.setColorAt(i * 2 + k, tmpC.setHSL(h, sat * .4, light + .1)); flowerIM.setColorAt(i * 2 + k, tmpC.setHSL(h + .15, .6, .65)); }
      for (let k = 0; k < 3; k++) tuftIM.setColorAt(i * 3 + k, tmpC.setHSL(h, sat, light));
      if (t.t === T.BEDROCK) makeBedrock(t); continue;
    }
    if (RUINS) { ruinsColors(t, i); continue; }
    dirtIM.setColorAt(i, SNOW ? tmpC.setHSL(.6, .22, .4 + t.s * .06) : VOLCANO ? tmpC.setHSL(.03, .35, .045 + t.s * .015) : tmpC.setHSL(.065, .55, .26 + t.s * .05));
    capIM.setColorAt(i, SNOW ? tmpC.setHSL(.58, .3, .78 + t.s * .05) : VOLCANO ? tmpC.setHSL(.04, .14, .06 + t.s * .015) : tmpC.setHSL(.22 + t.s2 * .04, .58, .38 + t.s * .05));
    for (let k = 0; k < 2; k++) leafIM.setColorAt(i * 2 + k, SNOW ? (k ? tmpC.setHSL(.58, .22, .8) : tmpC.setHSL(.42, .38, .27 + t.s2 * .05)) : VOLCANO ? (k ? tmpC.setHSL(.05, .5, .08 + t.s2 * .02) : tmpC.setHSL(.03, .1, .045 + t.s2 * .015)) : tmpC.setHSL(.27 + t.s * .07 + k * .02, .6, .4 + k * .07 + t.s2 * .05));
    for (let k = 0; k < 2; k++) rockIM.setColorAt(i * 2 + k, VOLCANO ? tmpC.setHSL(.03 + t.s * .03, .1 + t.s2 * .06, .05 + k * .018 + t.s * .015) : tmpC.setHSL(.6 + t.s * .05, .08 + t.s2 * .06, .55 + k * .08 + t.s * .06));
    for (let k = 0; k < 3; k++) tuftIM.setColorAt(i * 3 + k, SNOW ? tmpC.setHSL(.57, .3, .72) : VOLCANO ? tmpC.setHSL(.03, .25, .04 + k * .012) : tmpC.setHSL(.26 + t.s * .06, .6, .38 + k * .05));
    for (let k = 0; k < 2; k++) flowerIM.setColorAt(i * 2 + k, tmpC.set((VOLCANO ? [0xff6a1a, 0xffa040, 0xc83a10, 0xff8a2a] : [0xff8ac0, 0xffe05a, 0xffffff, 0xa0c8ff])[Math.floor(t.s3 * 4 + k * 1.7) % 4])); // 화산: 꽃 대신 불씨 알갱이
    if (t.t === T.BEDROCK && !t.lava) makeBedrock(t);
  }
  if (RUINS) trunkIM.material.color.setHex(0x4a3a2e);
  if (VOLCANO) { trunkIM.material.color.setHex(0x2e2220); buildLavaMesh([...LAVA].map(k => k.split(',').map(Number))); }
}
// 폐허 색: 회색 석판 판(체크무늬) · 모래빛 파인 길 · 이끼 덮인 잔해 더미 · 덩굴 덤불 · 회보라 바위 · 성벽(석재 + 이끼 윗면)
function ruinsColors(t, i) {
  dirtIM.setColorAt(i, t.wall ? tmpC.setHSL(.64, .12, .38 + t.s * .06) : tmpC.setHSL(.08, .16, .3 + t.s * .05));
  capIM.setColorAt(i, t.wall ? tmpC.setHSL(.62, .1, .5 + t.s2 * .05) : tmpC.setHSL(.26 + t.s2 * .04, .42, .3 + t.s * .05));
  for (let k = 0; k < 2; k++) leafIM.setColorAt(i * 2 + k, t.wall ? tmpC.setHSL(.29, .5, .3 + k * .04) : tmpC.setHSL(.3 + t.s * .05 + k * .02, .42, .26 + k * .06 + t.s2 * .04));
  for (let k = 0; k < 2; k++) rockIM.setColorAt(i * 2 + k, t.wall ? tmpC.setHSL(.62, .1, .45) : tmpC.setHSL(.72 + t.s * .03, .08 + t.s2 * .05, .3 + k * .05 + t.s * .04));
  for (let k = 0; k < 3; k++) tuftIM.setColorAt(i * 3 + k, tmpC.setHSL(.28 + t.s * .05, .5, .32 + k * .05));
  for (let k = 0; k < 2; k++) flowerIM.setColorAt(i * 2 + k, tmpC.set([0x8affe8, 0xc8a0ff, 0xe8e0ff, 0x6ad0c0][Math.floor(t.s3 * 4 + k * 1.7) % 4])); // 폐허: 유령꽃
  if (t.t === T.BEDROCK) makeBedrock(t);
}
function makeBedrock(t) {
  if (ENDGAME) return endgamePylon(bedrock, t);
  if (MACHINE) return machinePylon(bedrock, t);
  if (STORM) return stormPylon(bedrock, t);
  if (DESERT) return desertObelisk(bedrock, t);
  if (RUINS) { const g = new THREE.Group(); g.position.set(tileX(t.c), 0, tileZ(t.r)); bedrock.add(g); const st = toon(0x6a6680), cm = glow(0x4af0d8, 1.2); // 폐허: 부서진 기둥 + 청록 유령 결정
    mk(new RoundedBoxGeometry(1.8, .5, 1.8, 2, .1), st, 0, .25, 0, g); const c = mk(new THREE.CylinderGeometry(.6, .66, 1.9 + t.s * .9, 10), st, 0, 1.4, 0, g); c.position.y = .5 + (1.9 + t.s * .9) / 2; c.rotation.z = (t.s2 - .5) * .12;
    for (let k = 0; k < 2; k++) { const s = mk(new THREE.OctahedronGeometry(.3, 0), cm, Math.cos(k * 3 + t.s) * .75, .7 + k * .2, Math.sin(k * 3 + t.s) * .75, g); s.scale.set(.6, 1.5, .6); } return; }
  const g = new THREE.Group(); g.position.set(tileX(t.c), 0, tileZ(t.r)); bedrock.add(g);
  const m = mk(rockGeo, toon(VOLCANO ? 0x2a2026 : 0x4a4660), 0, .9, 0, g); m.scale.set(1.05, 1.5, 1.05); m.rotation.y = t.s * 6;
  const cm = VOLCANO ? glow(0xff7a2a, 1.1) : glow(0xb47aff, 1.6); // 화산: 흑요석 + 주황 결정
  for (let k = 0; k < 3; k++) { const s = mk(new THREE.OctahedronGeometry(.38, 0), cm, Math.cos(k * 2.1 + t.s) * .55, 1.6 + k * .25, Math.sin(k * 2.1 + t.s) * .55, g); s.scale.set(.6, 1.6 + k * .3, .6); s.rotation.z = (k - 1) * .4; }
}
function refreshTile(t) {
  refreshEndgameTile(t); refreshDesertTile(t); refreshStormTile(t); refreshMachineTile(t);
  const i = t.c * GH + t.r, x = tileX(t.c), z = tileZ(t.r);
  const jx = t.shk > 0 ? rnd(-.09, .09) : 0, jz = t.shk > 0 ? rnd(-.09, .09) : 0, low = t.t === T.CARVED;
  setI(groundIM, i, x, t.lava ? -1.1 : low ? -.88 : -.4, z, 1);
  if (t.lava) groundIM.setColorAt(i, tmpC.set(0x1a1010));
  else if (PALETTE) groundIM.setColorAt(i, tmpC.setHSL(PALETTE[0], PALETTE[1], PALETTE[2] + (low ? .12 : 0) + t.s * .04));
  else if (low) groundIM.setColorAt(i, SNOW ? tmpC.setHSL(.54, .62, .5 + t.s * .05) : VOLCANO ? tmpC.setHSL(.045, .45, .14 + t.s * .025) : tmpC.setHSL(.09, .55, .56 + t.s * .05)); // 설원: 얼음 길, 화산: 잿빛 붉은 길
  else if (t.t === T.SPAWN) groundIM.setColorAt(i, tmpC.set(0x5a4a7a));
  else if (t.t === T.CORE) groundIM.setColorAt(i, tmpC.set(0xc8c0d8));
  else if (RUINS) groundIM.setColorAt(i, low ? tmpC.setHSL(.1, .3, .5 + t.s * .05) : tmpC.setHSL(.68 - t.s * .04, .07, .42 + t.ck * 1.6 + t.s2 * .05)); // 폐허: 회색 석판 · 모래빛 길
  else groundIM.setColorAt(i, SNOW ? tmpC.setHSL(.6, .24, .62 + t.ck * 2 + t.s2 * .04) : VOLCANO ? tmpC.setHSL(.035, .14, .034 + t.ck * .4 + t.s2 * .01) : tmpC.setHSL(.25 + t.s * .04, .55, .44 + t.ck + t.s2 * .04)); // 화산: 어두운 현무암
  groundIM.instanceColor.needsUpdate = true;
  [dirtIM, capIM, trunkIM].forEach(m => hideI(m, i)); for (let k = 0; k < 2; k++) { hideI(leafIM, i * 2 + k); hideI(rockIM, i * 2 + k); hideI(flowerIM, i * 2 + k); }
  for (let k = 0; k < 3; k++) { hideI(tuftIM, i * 3 + k); hideI(pebbleIM, i * 3 + k); }
  if (crackIM) { hideI(crackIM, i * 2); hideI(crackIM, i * 2 + 1); if (t.t === T.GRASS && t.s3 > .62) for (let q = 0; q < 2; q++) setI(crackIM, i * 2 + q, x + (t.s - .5) * .8 * (q ? -1 : 1), .015, z + (t.s2 - .5) * .8, 1, 1, .5 + t.s * .7 - q * .2, t.s3 * 9 + q * 1.3); } // 화산: 현무암 틈의 용암 균열
  const k = BLK[t.t] ? .7 + .3 * (t.hp / t.max) : 0, ry = t.s * 6.28;
  if (t.t === T.DIRT) { const h = (.6 + t.s * .35) * k; setI(dirtIM, i, x + jx, h / 2, z + jz, k, h, k, 0); setI(capIM, i, x + jx, h + .03, z + jz, k, .8, k); }
  if (t.t === T.FOREST && !DESERT && !STORM && !MACHINE && !ENDGAME) { const h = .35 * k; setI(dirtIM, i, x + jx, h / 2, z + jz, k, h, k); setI(capIM, i, x + jx, h + .03, z + jz, k, .8, k);
    const th = .6 * k; setI(trunkIM, i, x + jx * 2, h + th / 2, z + jz * 2, k, th, k);
    setI(leafIM, i * 2, x + jx * 2.5, h + th + .38 * k, z + jz * 2.5, (.72 + t.s2 * .12) * k, .58 * k, (.72 + t.s2 * .12) * k, ry);
    setI(leafIM, i * 2 + 1, x + jx * 3 + .1, h + th + .78 * k, z + jz * 3 - .1, .45 * k, .42 * k, .45 * k, ry); }
  if (t.t === T.ROCK && t.wall) { const h = (1.5 + t.s * .5) * k; setI(dirtIM, i, x + jx, h / 2, z + jz, .98 * k, h, .98 * k, 0); setI(capIM, i, x + jx, h + .04, z + jz, 1.02 * k, .55, 1.02 * k, 0); // 고대 성벽 (맞을수록 낮아짐): 밝은 석재 윗돌 + 이끼 + 성가퀴 돌
    if (!DESERT) setI(leafIM, i * 2, x + jx + (t.s - .5) * .7, h + .1, z + jz + (t.s2 - .5) * .7, .55 * k, .16, .45 * k, ry); if (!DESERT && t.s3 > .35) setI(leafIM, i * 2 + 1, x + jx + .93 * (t.s2 > .5 ? 1 : -1), h * .55, z + jz, .18, .5 * k, .5 * k, 0);
    if (k > .8) setI(rockIM, i * 2 + 1, x + jx + (t.s - .5) * .5, h + .32, z + jz + (t.s3 - .5) * .5, .5, .42, .5, 0); }
  else if (t.t === T.ROCK) { setI(rockIM, i * 2, x + jx, .3 * k, z + jz, (.92 + t.s2 * .1) * k, (.62 + t.s * .25) * k, (.92 + t.s2 * .1) * k, ry);
    setI(rockIM, i * 2 + 1, x + jx + Math.cos(ry) * .6, .2 * k, z + jz + Math.sin(ry) * .6, .45 * k, .45 * k, .45 * k, ry * 2); }
  if (t.t === T.GRASS && !t.tower && !DESERT && !MACHINE && !ENDGAME) { for (let q = 0; q < 3; q++) { const a = t.s3 * 9 + q * 2.2, rr = .35 + ((t.s * 7 + q * .37) % .5); setI(tuftIM, i * 3 + q, x + Math.cos(a) * rr, .18, z + Math.sin(a) * rr, 1, 1 + q * .25, 1, 0, (q - 1) * .25); }
    if (t.s2 > .55) for (let q = 0; q < 2; q++) { const a = t.s * 9 + q * 3.1, rr = .45 + q * .25; setI(flowerIM, i * 2 + q, x + Math.cos(a) * rr, .08, z + Math.sin(a) * rr, 1); } }
  if (low) for (let q = 0; q < 3; q++) { const a = t.s3 * 7 + q * 2.4, rr = .3 + ((t.s2 * 5 + q * .29) % .55); setI(pebbleIM, i * 3 + q, x + Math.cos(a) * rr, -.46, z + Math.sin(a) * rr, .6 + q * .3, .5, .6 + q * .3, a); }
}
function refreshAll() { for (let c = 0; c < GW; c++) for (let r = 0; r < GH; r++) refreshTile(tileAt(c, r)); }

// 주변 장식
(function deco() {
  const R = mulberry32(99), base = new THREE.Mesh(new THREE.CircleGeometry(260, 48), toon(MACHINE ? 0x394852 : STORM ? 0x24465e : PALETTE ? new THREE.Color().setHSL(...PALETTE) : SNOW ? 0xa9b8cc : VOLCANO ? 0x2a1e1a : RUINS ? 0x4a5446 : 0x5aa84a)); base.rotation.x = -Math.PI / 2; base.position.y = -.81; base.receiveShadow = true; scene.add(base);
  const rim = new THREE.Mesh(new RoundedBoxGeometry(GW * S + 1.2, 1.6, GH * S + 1.2, 2, .4), toon(MACHINE ? 0x435763 : STORM ? 0x385570 : VOLCANO ? 0x3a2622 : RUINS ? 0x5a566a : 0x7a5a3a)); rim.position.y = -1.6; rim.receiveShadow = true; scene.add(rim);
  if (ENDGAME) { endgameDeco(); return; }
  if (MACHINE) { machineDeco(); return; }
  if (STORM) { stormDeco(); return; }
  if (DESERT) { desertDeco(); return; }
  const n = 140, tr = IM(new THREE.CylinderGeometry(.22, .32, 1.6, 7), toon(VOLCANO ? 0x2e2220 : RUINS ? 0x4a3a2e : 0x7a4a2a), n, .04), lf = IM(new THREE.IcosahedronGeometry(1, 2), toon(0xffffff), n * 2, .045);
  for (let i = 0; i < n; i++) {
    let x, z; do { x = (R() - .5) * 130; z = (R() - .5) * 100; } while ((Math.abs(x) < GW + 3 && Math.abs(z) < GH + 3) || (Math.abs(x) < 16 && z > 14 && z < 40));
    const s = .9 + R() * .9; setI(tr, i, x, -.8 + .8 * s, z, s);
    setI(lf, i * 2, x, -.8 + 2.2 * s, z, 1.5 * s, 1.3 * s, 1.5 * s, R() * 6); setI(lf, i * 2 + 1, x + .2, -.8 + 3.4 * s, z, s, .9 * s, s, R() * 6);
    if (VOLCANO) { R(); R(); R(); R(); lf.setColorAt(i * 2, tmpC.setHSL(.03, .1, .03 + (i % 5) * .006)); lf.setColorAt(i * 2 + 1, tmpC.setHSL(.04, .12, .05 + (i % 3) * .008)); } // 화산: 타 버린 나무 · 잿더미
    else if (RUINS) { R(); R(); R(); R(); lf.setColorAt(i * 2, tmpC.setHSL(.4, .3, .12 + (i % 5) * .012)); lf.setColorAt(i * 2 + 1, tmpC.setHSL(.44, .26, .15 + (i % 3) * .015)); } // 폐허: 어두운 청록 고목
    else if (SNOW) { R(); R(); R(); R(); lf.setColorAt(i * 2, tmpC.setHSL(.45, .3, .3 + (i % 5) * .02)); lf.setColorAt(i * 2 + 1, tmpC.setHSL(.58, .22, .8)); } else { lf.setColorAt(i * 2, tmpC.setHSL(.25 + R() * .1, .55, .38 + R() * .1)); lf.setColorAt(i * 2 + 1, tmpC.setHSL(.27 + R() * .1, .55, .45 + R() * .1)); }
  }
  lf.instanceColor.needsUpdate = true;
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + .3, m = mk(new THREE.ConeGeometry(18 + R() * 10, 22 + R() * 14, 7), toon(VOLCANO ? new THREE.Color().setHSL(.03, .14, .03 + R() * .015) : RUINS ? new THREE.Color().setHSL(.7, .16, .3 + R() * .06) : new THREE.Color().setHSL(.58, .25, .55 + R() * .1)), Math.cos(a) * 140, 8, Math.sin(a) * 110, scene, 0); m.castShadow = false; }
  if (VOLCANO) volcanoDeco(); if (RUINS) ruinsDeco(); swampDeco();
})();

// 포털
const portal = new THREE.Group(); scene.add(portal);
const portalTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d'); const g = x.createRadialGradient(128, 128, 10, 128, 128, 128); g.addColorStop(0, '#ffffff'); g.addColorStop(.25, '#e0a0ff'); g.addColorStop(.7, '#7a2ad0'); g.addColorStop(1, '#2a0a50'); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 6; for (let k = 0; k < 5; k++) { x.beginPath(); for (let a = 0; a < 9; a += .05) { const rr = a * 13; x.lineTo(128 + Math.cos(a + k * 1.256) * rr, 128 + Math.sin(a + k * 1.256) * rr); } x.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const portalDisk = new THREE.Mesh(new THREE.CircleGeometry(1.4, 40), new THREE.MeshBasicMaterial({ map: portalTex, transparent: true, side: THREE.DoubleSide, toneMapped: false }));
const portalLight = new THREE.PointLight(0xb03aff, 30, 14);
function buildPortal() {
  portal.position.set(tileX(SPAWN[0]), 0, tileZ(SPAWN[1])); portal.rotation.y = Math.PI / 2;
  const st = toon(0x6a6080);
  for (let k = 0; k <= 8; k++) { const a = Math.PI * k / 8, b = mk(new RoundedBoxGeometry(.6, .55, .7, 2, .12), st, Math.cos(a) * 1.75, 1.9 + Math.sin(a) * 1.75, 0, portal); b.rotation.z = a; }
  mk(new RoundedBoxGeometry(.7, 1.9, .8, 2, .12), st, -1.75, .95, 0, portal); mk(new RoundedBoxGeometry(.7, 1.9, .8, 2, .12), st, 1.75, .95, 0, portal);
  portalDisk.position.y = 1.95; portal.add(portalDisk); portalLight.position.y = 2; portal.add(portalLight);
  for (let k = 0; k < 2; k++) mk(new THREE.OctahedronGeometry(.25, 0), glow(0xd090ff, 2), (k ? 1 : -1) * 1.75, 2.15, .45, portal);
  portal.rotation.y = portalYaw(SPAWN); // 추가 포털 (스테이지 모드)
  for (const s of SPAWNS.slice(1)) { const p2 = portal.clone(true); p2.position.set(tileX(s[0]), 0, tileZ(s[1])); p2.rotation.y = portalYaw(s); scene.add(p2); extraPortals.push(p2); }
}
const extraPortals = [];
function portalYaw(s) { return s[0] <= 0 || s[0] >= GW - 1 ? Math.PI / 2 : 0; }
// 코어 (성 + 수정)
const core = new THREE.Group(); scene.add(core);
const crystal = new THREE.Group(), coreLight = new THREE.PointLight(0x3ae8ff, 25, 14), crystalMat = toon(0x38b8e0, { emissive: 0x1890c0, emissiveIntensity: .55 }), coreRings = [];
// 코어 = 성 + 수정. 성: 기단 위에 성벽 4면(총안·성문·깃발) + 모서리 탑 4개(지붕·깃대) + 가운데 팔각 본채. 본채 위에 육각 수정(조각 6개 · 고리 3개 · 빛기둥)이 떠 있다.
// 성은 재질별로 도형을 합쳐 메시 8개로 그린다 (조각마다 메시를 만들면 100개가 넘음). crystal 그룹 회전·상하 움직임과 coreRings 회전은 main.js, 피격 붉은 번쩍임은 crystalMat (monsters/enemy.js)
function buildCore() {
  core.position.set(tileX(CORE[0]), 0, tileZ(CORE[1]));
  const stone = toon(0xd3cce6), dark = toon(0x8d86ad), roof = toon(0x3f5fe0), gold = toon(0xffcc44, { emissive: 0x442200 }), wood = toon(0x6b4630), cloth = toon(0x4668ea), lit = glow(0x7af6ff, .9), pool = glow(0x38b8e0, .45);
  const add = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const gem = (r, h, mid) => { const g = new THREE.LatheGeometry([new THREE.Vector2(0, -h), new THREE.Vector2(r, -mid), new THREE.Vector2(r * .88, mid), new THREE.Vector2(0, h)], 6).toNonIndexed(); g.computeVertexNormals(); return g; };
  const bag = new Map(), H = Math.PI / 2;
  const put = (mat, geo, x, y, z, k = 0, ry = 0, rz = 0, rx = 0) => { const g = geo.index ? geo.toNonIndexed() : geo; if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); g.translate(x, y, z); if (k) g.rotateY(k * H); if (!bag.has(mat)) bag.set(mat, []); bag.get(mat).push(g); };
  put(dark, new RoundedBoxGeometry(3.9, .5, 3.9, 2, .12), 0, .25, 0);
  put(stone, new THREE.CylinderGeometry(1, 1.15, 1.1, 8), 0, 1, 0, 0, Math.PI / 8); put(dark, new THREE.CylinderGeometry(1.08, 1.08, .12, 8), 0, 1.5, 0, 0, Math.PI / 8);
  put(gold, new THREE.CylinderGeometry(.78, 1, .2, 8), 0, 1.65, 0, 0, Math.PI / 8); put(pool, new THREE.CylinderGeometry(.55, .55, .05, 20), 0, 1.77, 0);
  for (let k = 0; k < 4; k++) {
    put(stone, new THREE.BoxGeometry(2.2, 1.5, .42), 0, 1.2, 1.4, k); put(dark, new THREE.BoxGeometry(2.2, .1, .5), 0, 1.93, 1.4, k);
    for (const x of [-.78, -.26, .26, .78]) put(stone, new THREE.BoxGeometry(.3, .26, .46), x, 2.1, 1.4, k);
    put(wood, new THREE.BoxGeometry(.66, .95, .08), 0, .93, 1.63, k); put(gold, new THREE.TorusGeometry(.33, .06, 6, 12, Math.PI), 0, 1.4, 1.63, k); put(gold, new THREE.BoxGeometry(.06, .95, .1), 0, .93, 1.65, k);
    for (const x of [-.72, .72]) { put(cloth, new THREE.BoxGeometry(.34, .7, .05), x, 1.28, 1.63, k); put(gold, new THREE.BoxGeometry(.42, .06, .08), x, 1.66, 1.63, k); put(gold, new THREE.OctahedronGeometry(.09, 0), x, 1.3, 1.67, k); }
    put(dark, new THREE.CylinderGeometry(.6, .66, .4, 12), 1.4, .65, 1.4, k); put(stone, new THREE.CylinderGeometry(.46, .54, 3, 12), 1.4, 1.95, 1.4, k); put(dark, new THREE.CylinderGeometry(.62, .48, .28, 12), 1.4, 3.5, 1.4, k);
    put(gold, new THREE.TorusGeometry(.5, .05, 6, 14), 1.4, 3.2, 1.4, k, 0, 0, H); put(roof, new THREE.ConeGeometry(.68, 1.3, 12), 1.4, 4.29, 1.4, k); put(gold, new THREE.SphereGeometry(.1, 8, 6), 1.4, 4.98, 1.4, k);
    put(dark, new THREE.CylinderGeometry(.025, .025, .6, 5), 1.4, 5.3, 1.4, k); put(cloth, new THREE.BoxGeometry(.38, .2, .03), 1.6, 5.46, 1.4, k);
    for (const y of [1.5, 2.6]) put(lit, new THREE.BoxGeometry(.13, .38, .13), 1.76, y, 1.76, k, Math.PI / 4);
    put(gold, new THREE.ConeGeometry(.12, .9, 5), .8, 2.05, 0, k, 0, .32);
  }
  for (const [mat, list] of bag) mk(mergeGeometries(list), mat, 0, 0, 0, core, mat === lit || mat === pool || mat === cloth ? 0 : .035);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.42, .62, 4.2, 16, 1, true), add(0x6adcff, .04)); beam.position.y = 3.9; core.add(beam);
  mk(gem(.8, 1.45, .32), crystalMat, 0, 0, 0, crystal);
  for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, r = k % 2 ? .98 : 1.1, m = mk(gem(k % 2 ? .15 : .21, k % 2 ? .38 : .55, .12), crystalMat, Math.cos(a) * r, k % 2 ? .5 : -.5, Math.sin(a) * r, crystal); m.rotation.set(0, -a, k % 2 ? -.3 : .3); }
  [[1, 0, 0x7af6ff], [1.12, .45, 0xffe06a], [1.25, -.95, 0x3ab0ff]].forEach(([r, tilt, c]) => { const ring = new THREE.Mesh(new THREE.TorusGeometry(r, .045, 8, 56), glow(c, .45)); ring.rotation.x = Math.PI / 2 + tilt;
    const bead = new THREE.Mesh(new THREE.OctahedronGeometry(.12, 0), glow(c, 1.2)); bead.position.x = r; ring.add(bead); crystal.add(ring); coreRings.push(ring); });
  crystal.position.y = 3.6; core.add(crystal); coreLight.position.y = 3.6; core.add(coreLight); G.coreHb = hpBar(core, 6.2, 3.2, 0x5af0ff, { grade: false, h: .2 });
}
function damageTile(t, dmg) {
  if (t.bar) { t.bar.hp -= dmg; t.bar.hb.set(Math.max(0, t.bar.hp / t.bar.max)); t.bar.g.position.x = tileX(t.c) + rnd(-.07, .07); G.distDirty = true; invalidatePaths(false); if (t.bar.hp <= 0) removeBarricade(t, true); return; }
  if (!isBlock(t.t)) return; t.hp -= dmg; t.shk = .12; G.dirty.add(t); G.distDirty = true; invalidatePaths(false); if (t.hp <= 0) carve(t);
}
function carve(t) {
  const B = BLK[t.t], x = tileX(t.c), z = tileZ(t.r); debris(x, .8, z, t.t === T.ROCK ? 26 : 18, B.deb, 7.5); emit(P, x, .8, z, 30, t.t === T.ROCK ? 0x9a9aaa : 0x9a7048, 4, .9, -3, 2.5);
  if (t.t === T.FOREST) emit(P, x, 2.4, z, 30, 0x6ad05a, 4, 1, -3, 2);
  if (t.t === T.ROCK) G.shake = Math.max(G.shake, .22); Snd.play(t.t === T.ROCK ? 'breakRock' : t.t === T.FOREST ? 'breakWood' : 'breakDirt', { pos: { x, z }, force: true });
  t.t = T.CARVED; t.hp = t.max = 0; t.shk = 0; if (t.wall) { t.wall = false; G.wallsBroken = (G.wallsBroken || 0) + 1; } G.dirty.add(t); G.carved = (G.carved || 0) + 1; computeDist();
}

export { genMap, tileAt, initTerrainColors, refreshTile, refreshAll, portal, portalDisk, portalLight, buildPortal, core, crystal, coreLight, crystalMat, coreRings, buildCore, damageTile, carve };
