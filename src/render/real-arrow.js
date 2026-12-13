// 평타 화살 (영웅·화살탑): 빛줄기가 아니라 나무 화살대 + 쇠 화살촉 + 색 깃. 스킬 화살은 projectiles.js 의 makeArrow(빛나는 화살) 그대로.
// combat/projectiles.js 가 G.arrowModel / G.arrowStick 으로 불러 쓴다 (없으면 예전 빛 화살).
import * as THREE from 'three';
import { G, later } from '../core/state.js';
import { scene } from './scene.js';
import { toon, shareGeo, shareMat } from './toon.js';

const shaftGeo = shareGeo(new THREE.CylinderGeometry(0.03, 0.03, 1.05, 5).rotateX(Math.PI / 2)),
  tipGeo = shareGeo(new THREE.ConeGeometry(0.075, 0.26, 5).rotateX(Math.PI / 2)),
  fletchGeo = shareGeo(new THREE.BoxGeometry(0.2, 0.014, 0.26));
const woodMat = shareMat(toon(0xb98148)),
  steelMat = shareMat(toon(0xd5dde6)),
  fletchMats = {};
const fletchMat = c => fletchMats[c] || (fletchMats[c] = shareMat(toon(c, { emissive: c, emissiveIntensity: 0.45 })));

export function realArrow(color, big) {
  const g = new THREE.Group(),
    tip = new THREE.Mesh(tipGeo, steelMat);
  g.add(new THREE.Mesh(shaftGeo, woodMat));
  tip.position.z = 0.64;
  g.add(tip);
  for (const r of [0, Math.PI / 2]) {
    const f = new THREE.Mesh(fletchGeo, fletchMat(color));
    f.position.z = -0.4;
    f.rotation.z = r;
    g.add(f);
  }
  g.scale.setScalar(big ? 1.7 : 1.3);
  return g;
}
// 명중한 화살은 잠깐 적 몸에 꽂혀 있다 (적이 살아 있을 때만)
export function stickArrow(p) {
  const e = p.target;
  if (!e || e.dead || !e.g || !e.g.parent) return;
  const m = realArrow(p.color || 0xd0ffd0, p.big);
  // 화살촉이 몸 중심 바로 앞에서 멈추게 놓는다: 촉은 몸에 박히고 깃은 쏜 쪽으로 나온다 (몸을 뚫고 나가지 않게)
  m.position.set(e.g.position.x, p.m.position.y, e.g.position.z);
  m.quaternion.copy(p.m.quaternion);
  m.translateZ(-(0.64 * m.scale.z + 0.12));
  scene.add(m);
  e.g.attach(m);
  later(0.7, () => m.removeFromParent());
}
G.arrowModel = realArrow;
G.arrowStick = stickArrow;
