// 로컬 QA 전용: 세라핌 변신(결투가·저격수)이 실전에서 어디를 겨누는지 측정
import { G } from '/src/core/state.js';
import * as Q from '/tests/awaken-form.browser.mjs';
import * as W from '/src/core/waves.js';
import { useAutoSkill } from '/src/heroes/autoskill.js';
import * as S from '/src/render/scene.js';

const deg = v => Math.round(Math.atan2(v.y, Math.hypot(v.x, v.z)) * 57.3);
export function battle(sec) {
  for (let t = 0; t < sec; t += .2) {
    const h = G.hero; let n = null, nd = 1e9;
    for (const e of G.enemies) { if (e.dead || e.hp <= 0) continue; const d = Math.hypot(e.g.position.x - h.g.position.x, e.g.position.z - h.g.position.z); if (d < nd) { nd = d; n = e; } }
    if (n && nd > 9) { h.g.position.x += (n.g.position.x - h.g.position.x) / nd; h.g.position.z += (n.g.position.z - h.g.position.z) / nd; }
    try { useAutoSkill(h); } catch { }
    G.sim(.2); if (G.phase === 'build') W.startWave();
  }
}
// 총구 방향(위아래 각도), 팔 각도, 바라보는 방향과의 일치도
export function probe() {
  const T = G.THREE, f = G.hero.awForm.f, { W: Wp, muzzles, hero } = f.dbg;
  const fw = new T.Vector3(0, 0, 1).applyQuaternion(f.root.quaternion);
  const out = {};
  if (Wp.gun) {
    const a = Wp.gun.localToWorld(new T.Vector3(0, 0, 0)), b = Wp.gun.localToWorld(new T.Vector3(0, 0, 1)); const d = b.sub(a);
    out.gunPitch = deg(d); out.gunFwd = +d.setY(0).normalize().dot(fw).toFixed(2);
  } else {
    out.guns = muzzles.map(m => { const hand = m.parent.parent; const a = m.parent.localToWorld(new T.Vector3(0, .04, 0)), b = m.getWorldPosition(new T.Vector3()); const d = b.sub(a); return [deg(d), +d.setY(0).normalize().dot(fw).toFixed(2)]; });
  }
  out.arms = ['Left', 'Right'].map(s => { const a = hero.bones[s + 'Arm'].getWorldPosition(new T.Vector3()), h = hero.bones[s + 'Hand'].getWorldPosition(new T.Vector3()); return deg(h.sub(a)); });
  out.busy = !!f.busy();
  return out;
}
export function snap(th, r = 8, y = 1.8) {
  const p = G.hero.g.position, f = G.hero.awForm.f;
  S.cam.r = r; S.cam.phi = 1.3; S.cam.theta = f.root.rotation.y + th; S.cam.target.set(p.x, p.y + y, p.z); S.updateCam?.(); S.renderer.render(S.scene, S.camera);
}
export function hideWorld(on = true) { const f = G.hero.awForm.f; for (const c of f.root.parent.children) if (c !== f.root && !c.isLight) c.visible = !on; }
export async function run(b, sec = 10) {
  await Q.setup('gunner', b); Object.assign(G, { coreMax: 99999, coreHp: 99999, wave: 3 }); G.hero.g.position.z = 4; W.startWave(); battle(3);
  Q.cast(); battle(2.8);
  const log = []; for (let t = 0; t < sec; t += .3) { battle(.3); log.push(probe()); }
  return log;
}
export { Q, G, S };
