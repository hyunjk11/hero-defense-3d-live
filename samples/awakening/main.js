// 각성 변신 샘플 페이지 — 무대 · 카메라 · 화면 조작
import { THREE, FX, toon, glowMat, GEO, TEX, loadHero, easeOut, easeIn, seg } from '../../src/awaken/common.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildRose } from '../../src/awaken/rose.js';
import { buildForm } from '../../src/awaken/forms.js';

const F = (id, hero, branch, title, tag, desc, atk, sp, o = {}) => ({ id, hero, branch, title, tag, desc, atk, sp, make: fx => buildForm(id, fx), ...o });
const FORMS = [
  F('seraph', '세라', '성기사', '아이언 세라프', 'IRON SERAPH', '세라가 탑승하는 순백의 거대 기사 로봇. 금빛 후광, 탑 방패, 빛의 대검.',
    '성광 대검 베기 — 거대한 초승달 베기', '심판의 성검 — 칼이 거대해지며 일직선으로 빛기둥 9개를 내리꽂음', { base: 'warrior_meshy' }),
  F('buster', '세라', '광전사', '블러드 버스터', 'BLOOD BUSTER', '광전사 세라의 폭주 로봇. 뿔 달린 머리, 등의 배기 불꽃, 팔뚝의 거대 회전 톱.',
    '톱날 강타 — 땅이 갈라지는 내려치기', '블러드 버스트 — 6연속 회전 베기 후 땅을 내려찍어 불기둥 폭발', { base: 'warrior_meshy' }),
  F('frost', '루나', '서리 마녀', '서리 여왕', 'FROST QUEEN', '얼음 왕관과 서리 날개를 두른 루나. 머리 위로 얼음 결정이 돈다.',
    '얼음 창 3연발 — 맞은 자리에 얼음 결정', '절대영도 — 하늘에서 얼음 혜성 14개 + 거대 얼음 숲'),
  F('flame', '루나', '업화', '업화의 대현자', 'INFERNO SAGE', '불꽃 나비 날개와 주위를 도는 작은 태양 셋. 백금 예복의 대마도사.',
    '화염구 — 착탄 시 불기둥', '천벌의 운석 — 거대 운석 낙하 + 불기둥 8개'),
  F('hawk', '실바', '매의 눈', '천공의 매', 'SKY HAWK', '흰 깃털 날개를 단 백금 사수. 빛의 활.',
    '금빛 화살', '천공의 심판 — 빛의 매가 솟아올라 내리꽂히고 하늘에서 빛줄기 7개'),
  F('wind', '실바', '바람', '질풍의 무희', 'GALE DANCER', '비취빛 바람 리본이 몸을 감싸는 순찰자.',
    '3갈래 화살 — 맞은 자리에 작은 회오리', '폭풍의 노래 — 회오리 3개 + 나선 화살 14발'),
  F('catgun', '서윤', '천기권사', '냥포 소환사', 'CANNON CAT', '서윤이 대포를 든 거대 고양이를 소환. 함께 싸운다.',
    '서윤 장풍 + 고양이 대포 4연사', '냥냥 합동포 — 같이 기를 모아 거대 광선 + 장풍'),
  F('catshield', '서윤', '백호권성', '냥방패 소환사', 'SHIELD CAT', '서윤이 고양이 얼굴 방패를 든 거대 고양이를 소환. 앞을 막아준다.',
    '돌려차기 + 방패 밀치기 충격파', '냥냥 철벽 — 보호막으로 탄을 막고 땅을 내려찍어 충격파'),
  { id: 'twin', hero: '로즈', branch: '결투가', make: fx => buildRose('duel', fx), base: null, cmp: 'gunner_meshy',
    title: '트윈 블래스터', tag: 'NEON DUELIST', desc: '순백 슈트의 미래 여전사 로즈. 빛의 날개 · 쌍 레이저 권총 · 전투 드론 3기.',
    atk: '연속 레이저 사격 (드론 지원 사격)', sp: '네온 스톰 — 회전하며 사방으로 레이저 난사 후 폭발' },
  { id: 'rail', hero: '로즈', branch: '저격수', make: fx => buildRose('thorn', fx), base: null, cmp: 'gunner_meshy',
    title: '네온 레일건', tag: 'RAIL SNIPER', desc: '순백 슈트의 미래 저격수 로즈. 어깨에 단 레일캐논 · 빛의 날개 · 전투 드론 2기.',
    atk: '충전 레일 사격', sp: '오버차지 레일캐논 — 레일이 열리며 충전 → 거대 관통 광선' },
];

// ---------- 렌더러 · 무대 ----------
const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.localClippingEnabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
app.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0x0a0b18, 30, 70);
const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, .1, 300);
const fx = new FX(scene);

// 하늘: 세로 그라데이션 구
const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { top: { value: new THREE.Color(0x1d1747) }, mid: { value: new THREE.Color(0x0e1030) }, bot: { value: new THREE.Color(0x04050b) } },
  vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'uniform vec3 top,mid,bot;varying vec3 v;void main(){float h=v.y;vec3 c=h>0.?mix(mid,top,smoothstep(0.,.6,h)):mix(mid,bot,smoothstep(0.,-.3,h));gl_FragColor=vec4(c,1.);}' }));
scene.add(sky);
// 조명: 따뜻한 정면 + 차가운 역광(윤곽) + 바닥 반사광
scene.add(new THREE.HemisphereLight(0xbfd0ff, 0x2a2238, .7));
const key = new THREE.DirectionalLight(0xfff1dc, 1.3); key.position.set(8, 16, 10); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -12, right: 12, top: 14, bottom: -6, near: 1, far: 50 }); key.shadow.bias = -.0004; scene.add(key);
const rim = new THREE.DirectionalLight(0x7aa8ff, 1.1); rim.position.set(-8, 8, -12); scene.add(rim);
const rim2 = new THREE.DirectionalLight(0xff7ad0, .45); rim2.position.set(10, 4, -8); scene.add(rim2);
const accent = new THREE.PointLight(0xffd45a, 0, 18, 1.6); accent.position.set(0, 2, 3); scene.add(accent);
// 원형 무대
const stage = new THREE.Group(); scene.add(stage);
const floor = new THREE.Mesh(new THREE.CylinderGeometry(11, 11.6, .6, 96), toon(0x232436)); floor.position.y = -.3; floor.receiveShadow = true; stage.add(floor);
const inner = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 7.5, .04, 96), toon(0x2d2f45)); inner.position.y = .02; inner.receiveShadow = true; stage.add(inner);
for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, t = new THREE.Mesh(GEO.box(.08, .05, 1.2), toon(0x3a3c58)); t.position.set(Math.cos(a) * 9.2, .02, Math.sin(a) * 9.2); t.rotation.y = -a; t.receiveShadow = true; stage.add(t); }
const runes = []; for (const [r, w, o] of [[7.6, .08, .9], [10.9, .06, .7], [4.2, .03, .35]]) { const m = new THREE.Mesh(new THREE.RingGeometry(r - w, r, 128), glowMat(0xffd45a, o)); m.rotation.x = -Math.PI / 2; m.position.y = .05; stage.add(m); runes.push(m); }
const rune = new THREE.Group(); stage.add(rune); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, m = new THREE.Mesh(GEO.ring(.35, .42, 6), glowMat(0xffd45a, .6)); m.rotation.x = -Math.PI / 2; m.position.set(Math.cos(a) * 9.2, .06, Math.sin(a) * 9.2); rune.add(m); }
// 떠오르는 빛 먼지
const DUST = 260, dpos = new Float32Array(DUST * 3), dsp = []; for (let i = 0; i < DUST; i++) { const a = Math.random() * Math.PI * 2, r = 2 + Math.random() * 14; dpos.set([Math.cos(a) * r, Math.random() * 14, Math.sin(a) * r], i * 3); dsp.push(.2 + Math.random() * .6); }
const dgeo = new THREE.BufferGeometry(); dgeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
const dust = new THREE.Points(dgeo, new THREE.PointsMaterial({ color: 0xffd45a, size: .12, map: TEX.dot, transparent: true, opacity: .7, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); scene.add(dust);

// 후처리: 빛 번짐
const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), .6, .5, .86); composer.addPass(bloom); composer.addPass(new OutputPass());
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); });

// ---------- 카메라 (끌어서 돌리기 · 휠 확대) ----------
const cam = { yaw: .55, pitch: .2, dist: 15, target: new THREE.Vector3(0, 3, 0), want: null, auto: true };
let drag = null;
renderer.domElement.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; cam.auto = false; syncButtons(); });
addEventListener('pointerup', () => drag = null);
addEventListener('pointermove', e => { if (!drag) return; cam.yaw -= (e.clientX - drag.x) * .006; cam.pitch = Math.max(-.05, Math.min(1.1, cam.pitch + (e.clientY - drag.y) * .004)); drag = { x: e.clientX, y: e.clientY }; });
renderer.domElement.addEventListener('wheel', e => { e.preventDefault(); cam.dist = Math.max(3, Math.min(40, cam.dist * (1 + Math.sign(e.deltaY) * .1))); }, { passive: false });

// ---------- 형태 전환 ----------
let form = null, def = null, baseHero = null, compare = false, intro = null, loading = 0;
const ui = id => document.getElementById(id);
async function select(i, transform = true) {
  const my = ++loading; def = FORMS[i];
  document.querySelectorAll('.card').forEach((c, k) => c.classList.toggle('on', k === i));
  ui('title').textContent = def.title; ui('tag').textContent = def.tag; ui('who').textContent = `${def.hero} · ${def.branch} 각성`;
  ui('desc').textContent = def.desc; ui('atk').textContent = def.atk; ui('sp').textContent = def.sp; ui('loading').classList.remove('hidden');
  const f = await def.make(fx); if (my !== loading) return;
  stopIntro();
  if (form) scene.remove(form.root); fx.clear(); form = f; scene.add(f.root); f.root.rotation.y = 0;
  const col = new THREE.Color(f.color); for (const m of [...runes, ...rune.children]) m.material.color.copy(col); dust.material.color.copy(col); accent.color.copy(col);
  cam.want = { dist: f.height * 2.25 + 2, y: f.center };
  await setCompare(compare);
  ui('loading').classList.add('hidden');
  if (transform) doTransform();
}
async function setCompare(on) {
  compare = on; if (baseHero) { scene.remove(baseHero.holder); baseHero = null; }
  if (on && def) { const cm = def.cmp || def.base || ({ frost: 'mage_meshy', flame: 'mage_meshy', hawk: 'archer_meshy', wind: 'archer_meshy', catgun: 'seoyun_meshy', catshield: 'seoyun_meshy' })[def.id] || 'warrior_meshy'; const h = await loadHero(cm, 2); h.holder.position.set(form.height > 4 ? 4.6 : 2.6, 0, .5); h.holder.rotation.y = -.4; h.mixer.clipAction(h.clips.Idle).play(); baseHero = h; scene.add(h.holder); }
  syncButtons();
}
// 변신 (로봇: 세라가 빛에 휩싸여 올라간 뒤 부품이 날아와 조립 · 로즈: 스캔 고리를 따라 장비 생성)
let transTok = 0;
function stopIntro() { transTok++; if (intro) { scene.remove(intro.h.holder); intro = null; if (form) form.root.visible = true; } }
async function doTransform() {
  if (!form) return;
  stopIntro(); const tok = transTok, f0 = form;
  if (def.base) {
    const h = await loadHero(def.base, 2); if (tok !== transTok || form !== f0) return; h.mixer.clipAction(h.clips.Spin || h.clips.Idle).play(); scene.add(h.holder);
    form.root.visible = false; intro = { t: 0, h };
    fx.pillar(new THREE.Vector3(), form.color, { r: 1.4, h: 16, dur: 1.4, op: .7 }); fx.converge(new THREE.Vector3(0, 1.2, 0), form.color, { n: 70, r: 4, dur: 1.0 });
  } else form.assemble();
}
function play(name) { if (form && !intro && !form.busy()) form.play(name); }

// ---------- 화면 버튼 ----------
ui('cards').innerHTML = FORMS.map((f, i) => `<button class="card" data-i="${i}"><small>${f.hero} · ${f.branch}</small><b>${f.title}</b></button>`).join('');
document.querySelectorAll('.card').forEach(c => c.onclick = () => select(+c.dataset.i));
ui('bTrans').onclick = () => doTransform();
ui('bAtk').onclick = () => play('attack');
ui('bSp').onclick = () => play('special');
ui('bCmp').onclick = () => setCompare(!compare);
ui('bRot').onclick = () => { cam.auto = !cam.auto; syncButtons(); };
function syncButtons() { ui('bCmp').classList.toggle('on', compare); ui('bRot').classList.toggle('on', cam.auto); }
addEventListener('keydown', e => { if (e.key === '1') play('attack'); if (e.key === '2') play('special'); if (e.key === 't' || e.key === 'T') doTransform(); });

// ---------- 루프 ----------
const clock = new THREE.Clock(); let time = 0;
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(.05, clock.getDelta()); time += dt;
  if (intro) {
    intro.t += dt; const k = intro.t, h = intro.h; h.mixer.update(dt);
    h.holder.position.y = easeIn(seg(k, .2, 1.0)) * 3; h.holder.scale.setScalar(Math.max(.001, 1 - easeIn(seg(k, .5, 1.0))));
    if (k > 1.0) { scene.remove(h.holder); fx.flash('#ffffff', .7, .4); form.root.visible = true; form.assemble(); intro = null; }
  }
  form?.update(dt); baseHero?.mixer.update(dt); fx.update(dt);
  for (let i = 0; i < DUST; i++) { let y = dpos[i * 3 + 1] + dsp[i] * dt; if (y > 14) y = 0; dpos[i * 3 + 1] = y; } dgeo.attributes.position.needsUpdate = true;
  runes[0].rotation.z += dt * .05; rune.rotation.y += dt * .08;
  // 카메라
  if (cam.want) { cam.dist += (cam.want.dist - cam.dist) * Math.min(1, dt * 2.5); cam.target.y += (cam.want.y - cam.target.y) * Math.min(1, dt * 2.5); if (Math.abs(cam.want.dist - cam.dist) < .05) cam.want = null; }
  if (cam.auto) cam.yaw += dt * .15;
  // 공격 중에는 시선을 앞쪽(효과가 터지는 곳)으로 조금 옮김
  { const want = form?.acting ? (form.reach || 3) : 0; cam.target.z += (want - cam.target.z) * Math.min(1, dt * 2); cam.target.x += ((form?.midX || 0) - cam.target.x) * Math.min(1, dt * 2); } // 서윤+고양이: 두 배우 가운데
  const sh = fx.shakeAmt, j = new THREE.Vector3((Math.random() - .5) * sh * .6, (Math.random() - .5) * sh * .6, (Math.random() - .5) * sh * .6);
  camera.position.set(cam.target.x + Math.sin(cam.yaw) * Math.cos(cam.pitch) * cam.dist, cam.target.y + Math.sin(cam.pitch) * cam.dist, cam.target.z + Math.cos(cam.yaw) * Math.cos(cam.pitch) * cam.dist).add(j);
  camera.lookAt(cam.target.clone().add(j.multiplyScalar(.5)));
  composer.render();
}
syncButtons(); loop(); select(0);
window.__S = { scene, camera, fx, get form() { return form; }, select, play, doTransform, cam };
