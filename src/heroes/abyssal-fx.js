// 심연의 별 3세트 "별의 공명" 연출 전용. 피해·발동 조건은 legend.js / data/abyssal-set.js 그대로 (여기서는 보이는 것만).
// 호출: legend.js 가 발동 직후 G.abyssalFx?.(대상, 맞은 적 목록). 발밑 별빛 고리는 이 파일의 화면 갱신 루프가 붙인다.
import * as THREE from 'three';
import { G } from '../core/state.js';
import { scene } from '../render/scene.js';
import { P, PB, emit, ringFx } from '../render/vfx.js';
import { Snd } from '../audio/audio.js';

const COL = 0x79dbff;
const ADD = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
const starGeo = new THREE.OctahedronGeometry(.32), tailGeo = new THREE.CylinderGeometry(.03, .16, 3.2, 6, 1, true);
const live = []; // 떨어지는 별 { g, mats, x, z, t }
const active3 = h => !!h?.equippedSets?.some(s => s.key === 'abyssal' && s.tiers?.some(t => t.pieces === 3 && t.active));

G.abyssalFx = (target, stars) => {
  for (const e of stars) {
    if (live.length >= 12 || !e?.g) break;
    const g = new THREE.Group(), ms = ADD(0xffffff, .95), mt = ADD(COL, .7);
    const s = new THREE.Mesh(starGeo, ms), tail = new THREE.Mesh(tailGeo, mt); tail.position.y = 1.7; g.add(s, tail);
    g.rotation.z = .35; g.position.set(e.g.position.x + 2.6, 9, e.g.position.z); scene.add(g);
    live.push({ g, mats: [ms, mt], x: e.g.position.x, z: e.g.position.z, t: 0 });
  }
  if (target?.g) { const p = target.g.position; ringFx(p, 3.2, COL, .55); emit(PB, p.x, 1, p.z, 16, 0xffffff, 6, .5, 0, 1); }
  Snd.play('glass', { pos: target?.g?.position, vol: .45, rate: .8 }); Snd.play('levelUp', { pos: target?.g?.position, vol: .3, rate: 1.6 });
};
// 버프 칸 표시용: 충전 수와 재사용 남은 시간
G.abyssalNote = h => { if (!active3(h)) return null; const s = h.abyssalState || { hits: 0, ready: 0 }; return { hits: s.hits, cd: Math.max(0, s.ready - G.t) }; };

const ringGeo = new THREE.RingGeometry(1.5, 1.62, 5, 1), ring2Geo = new THREE.RingGeometry(1.18, 1.24, 40);
function aura(h) {
  const g = new THREE.Group(); g.name = 'abyssal-aura'; g.position.y = .09; g.renderOrder = 2;
  const a = new THREE.Mesh(ringGeo, ADD(COL, .5)), b = new THREE.Mesh(ring2Geo, ADD(0xffffff, .3)); a.rotation.x = b.rotation.x = -Math.PI / 2; g.add(a, b);
  h.g.add(g); return g;
}
let last = 0;
function tick(now) {
  requestAnimationFrame(tick); const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
  for (let i = live.length - 1; i >= 0; i--) { const f = live[i]; f.t += dt; const k = Math.min(1, f.t / .22);
    if (f.t < .22) f.g.position.set(f.x + 2.6 * (1 - k), 9 * (1 - k) + .8, f.z);
    else { if (!f.hit) { f.hit = true; emit(P, f.x, .9, f.z, 14, COL, 5, .45); ringFx(f.g.position, 1.1, 0xffffff, .3); } for (const m of f.mats) m.opacity *= .8; }
    if (f.t > .5) { scene.remove(f.g); for (const m of f.mats) m.dispose(); live.splice(i, 1); } }
  const hs = G.heroes?.length ? G.heroes : G.hero ? [G.hero] : [];
  for (const h of hs) { if (!h?.g) continue; const on = active3(h) && !(h.dead > 0);
    if (on && !h.abyssalAura) h.abyssalAura = aura(h);
    if (h.abyssalAura) { h.abyssalAura.visible = on; if (on) { const n = h.abyssalState?.hits || 0, [a, b] = h.abyssalAura.children; h.abyssalAura.rotation.y += dt * .9; a.material.opacity = .3 + .12 * n + Math.sin(now / 300) * .08; b.material.opacity = .2 + .08 * n; } } }
}
if (typeof requestAnimationFrame === 'function') requestAnimationFrame(tick);
