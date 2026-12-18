// 심연의 별 3세트 "별의 동행" 연출 전용. 피해·발동 조건은 legend.js / data/abyssal-set.js (여기서는 보이는 것만).
// 호출: 별이 쏠 때 G.abyssalBolt?.(영웅, 대상), 심연 유성이 떨어질 때 G.abyssalFx?.(대상, 맞은 적 목록). 따라다니는 별은 이 파일의 화면 갱신 루프가 붙인다.
import * as THREE from 'three';
import { G } from '../core/state.js';
import { scene, camera } from '../render/scene.js';
import { P, PB, emit, ringFx } from '../render/vfx.js';
import { Snd } from '../audio/audio.js';
import { ABYSSAL_STAR } from '../data/boss-sets.js';
import { abyssalActive as active3 } from '../data/abyssal-set.js';

const COL = 0x79dbff;
const ADD = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
const starGeo = new THREE.OctahedronGeometry(.32), tailGeo = new THREE.CylinderGeometry(.03, .16, 3.2, 6, 1, true);
const live = []; // 떨어지는 별 { g, mats, x, z, t }
const shots = []; // 별이 쏜 빛줄기 { m, t }
const boltGeo = new THREE.CylinderGeometry(.05, .05, 1, 5, 1, true).rotateX(Math.PI / 2), v0 = new THREE.Vector3(), v1 = new THREE.Vector3();
G.abyssalBolt = (h, e) => {
  if (shots.length >= 16 || !h?.abyssalAura || !e?.g) return;
  h.abyssalAura.children[0].getWorldPosition(v0); v1.copy(e.g.position).setY(e.g.position.y + 1.1);
  const m = new THREE.Mesh(boltGeo, ADD(COL, .9)); m.position.copy(v0).lerp(v1, .5); m.scale.z = v0.distanceTo(v1); m.lookAt(v1); scene.add(m); shots.push({ m, t: 0 });
  emit(P, v1.x, v1.y, v1.z, 5, COL, 3, .25); h.abyssalFlash = 1; Snd.play('glass', { pos: e.g.position, vol: .12, rate: 2 });
};

G.abyssalFx = (target, stars) => {
  for (const e of stars) {
    if (live.length >= 12 || !e?.g) break;
    const g = new THREE.Group(), ms = ADD(0xffffff, .95), mt = ADD(COL, .7);
    const s = new THREE.Mesh(starGeo, ms), tail = new THREE.Mesh(tailGeo, mt); tail.position.y = 1.7; g.add(s, tail);
    g.rotation.z = .35; g.position.set(e.g.position.x + 2.6, 9, e.g.position.z); scene.add(g);
    live.push({ g, mats: [ms, mt], x: e.g.position.x, z: e.g.position.z, t: 0 });
  }
  if (target?.g) { const p = target.g.position; ringFx(p, ABYSSAL_STAR.radius, COL, .55); emit(PB, p.x, 1, p.z, 16, 0xffffff, 6, .5, 0, 1); }
  Snd.play('glass', { pos: target?.g?.position, vol: .45, rate: .8 }); Snd.play('levelUp', { pos: target?.g?.position, vol: .3, rate: 1.6 });
};
// 버프 칸 표시용: 충전 수와 재사용 남은 시간
G.abyssalNote = h => (active3(h) ? { gauge: h.abyssalState?.gauge || 0, max: ABYSSAL_STAR.gauge } : null);

// 따라다니는 작은 별: 영웅 어깨 위를 돈다. 게이지가 찰수록 밝아지고, 둘레의 작은 빛 알갱이가 게이지 수만큼 켜진다
const orbGeo = new THREE.OctahedronGeometry(.26), haloGeo = new THREE.RingGeometry(.34, .44, 5, 1), pipGeo = new THREE.OctahedronGeometry(.045);
function aura(h) {
  const g = new THREE.Group(); g.name = 'abyssal-star';
  const star = new THREE.Group(), core = new THREE.Mesh(orbGeo, ADD(0xffffff, .95)), halo = new THREE.Mesh(haloGeo, ADD(COL, .7)); star.add(core, halo);
  for (let i = 0; i < ABYSSAL_STAR.gauge; i++) { const a = (i / ABYSSAL_STAR.gauge) * Math.PI * 2, p = new THREE.Mesh(pipGeo, ADD(COL, .9)); p.position.set(Math.cos(a) * .62, Math.sin(a) * .62, 0); star.add(p); }
  g.add(star); scene.add(g); return g;
}
let last = 0, trail = [];
function tick(now) {
  requestAnimationFrame(tick); const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
  for (let i = live.length - 1; i >= 0; i--) { const f = live[i]; f.t += dt; const k = Math.min(1, f.t / .22);
    if (f.t < .22) f.g.position.set(f.x + 2.6 * (1 - k), 9 * (1 - k) + .8, f.z);
    else { if (!f.hit) { f.hit = true; emit(P, f.x, .9, f.z, 14, COL, 5, .45); ringFx(f.g.position, 1.1, 0xffffff, .3); } for (const m of f.mats) m.opacity *= .8; }
    if (f.t > .5) { scene.remove(f.g); for (const m of f.mats) m.dispose(); live.splice(i, 1); } }
  for (let i = shots.length - 1; i >= 0; i--) { const s = shots[i]; s.t += dt; s.m.material.opacity = .9 * (1 - s.t / .16); if (s.t >= .16) { scene.remove(s.m); s.m.material.dispose(); shots.splice(i, 1); } }
  const hs = G.heroes?.length ? G.heroes : G.hero ? [G.hero] : [];
  for (const h of hs) { if (!h?.g) continue; const on = active3(h) && !(h.dead > 0) && !!h.g.parent;
    if (on && !h.abyssalAura) h.abyssalAura = aura(h);
    const A = h.abyssalAura; if (!A) continue; A.visible = on && h.g.visible; if (!A.visible) continue;
    const a = now / 700 + (h.abyssalPhase ??= hs.indexOf(h) * 1.7), p = h.g.position, star = A.children[0], n = h.abyssalState?.gauge || 0;
    A.position.set(p.x, p.y, p.z); star.position.set(Math.cos(a) * 1.05, 2.5 + Math.sin(now / 420) * .14, Math.sin(a) * 1.05); star.quaternion.copy(camera.quaternion);
    h.abyssalFlash = Math.max(0, (h.abyssalFlash || 0) - dt * 5); const [core, halo, ...pips] = star.children;
    core.rotation.z += dt * 2.4; core.scale.setScalar(1 + .5 * h.abyssalFlash + .03 * n); halo.rotation.z -= dt * 1.2; halo.material.opacity = .35 + .05 * n + .4 * h.abyssalFlash;
    pips.forEach((m, i) => { m.visible = i < n; }); }
  for (const h of trail) if (!hs.includes(h) && h.abyssalAura) { scene.remove(h.abyssalAura); h.abyssalAura.traverse(o => o.material?.dispose()); h.abyssalAura = null; }
  trail = hs.slice();
}
if (typeof requestAnimationFrame === 'function') requestAnimationFrame(tick);
