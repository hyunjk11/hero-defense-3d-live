import * as THREE from 'three';
import { G } from '../core/state.js';
import { CORE, DIRS, GW, GH, inGrid, tileX, tileZ, toTile } from '../core/grid.js';
import { clearOrders, movingSkill } from '../data/hard-party.js';
import { FT, ftSkillId } from '../data/fighter.js';
import { dungeonRole } from '../data/dungeon.js';
import { skillBusy } from '../core/autoskill.js';
import { withHero, heroGoTo, passAt, stat } from '../heroes/hero.js';
import { useAutoSkill } from '../heroes/autoskill.js';
import { nextStep } from '../world/pathfinding.js';

// HUNT: 코어가 안전하면 영웅이 적 진입로로 나가 먼저 처치한다(웨이브 단축).
const THINK = 0.45,
  SEP = 2.4,
  SLACK = 0.24,
  AIM_REACH = 72,
  HUNT = 60,
  DANGER_HOLD = 3;
const d2 = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
const dist = (a, b) => Math.sqrt(d2(a, b));
const pos = o => o.g.position;
const alive = h => h && h.dead <= 0;
const tickable = e => !e.dead && e.dying === undefined && !(e.immT > G.t) && e.state !== 'spawn';
const inside = (p, c, r) => d2(p, c) <= r * r;
const xy = ([c, r]) => ({ x: tileX(c), y: 0, z: tileZ(r) });
let active = null;
// 웨이브가 바뀌어도 유지되는 영웅별 사냥 기록 (판이 새로 시작되면 영웅 객체도 새로 만들어짐).
const huntLog = new WeakMap();
const wave = () => G.phase === 'wave' && G.screen !== 'town' && !G.practice && !G.dungeon && !!G.stage;
const pair = () => G.stage?.hard && G.hardParty && G.heroes?.length === 2 && G.heroes.includes(G.hero);
const sameStage = a => a && a.stage === G.stage && a.tiles === G.tiles;
export const stageAutoOwnsHardPair = () => !!(sameStage(active) && active.pair && pair() && wave());
function release(h, o) {
  if (o.path === h.path && o.path) clearOrders(h);
  else {
    if (h.aiTgt === o.focus) h.aiTgt = null;
    if (h.aiGoal === o.goal) h.aiGoal = null;
    h.aiT = 0;
  }
}
export function clearStageAutoCombat() {
  const old = active;
  active = null;
  if (!sameStage(old)) return;
  for (const [h, o] of old.orders) if (h === G.hero || (old.pair && G.heroes.includes(h))) release(h, o);
}
export function trackStageAutoRepath(h, oldPath) {
  if (!sameStage(active) || !wave()) return;
  const o = active.orders.get(h);
  if (o?.path !== oldPath) return;
  // Native unstuck keeps the same auto order; never adopt a newly clicked path.
  if (o.zone && (!legalRoute(h.path, pos(h), active.core, o.zone, o.state) || !attainsOrder(h.path, o, o.goal)))
    h.path = [];
  o.path = h.path;
}
function remember(h, o) {
  o.path = h.path;
  o.focus = h.aiTgt;
  o.goal = h.aiGoal;
}

function setupMap() {
  const c = xy(CORE),
    portals = (G.stage.spawns || []).map(xy);
  const p = portals.reduce((near, x) => (!near || d2(x, c) < d2(near, c) ? x : near), null);
  let x = (p?.x ?? c.x - 1) - c.x,
    z = (p?.z ?? c.z) - c.z,
    len = Math.hypot(x, z);
  if (len < 0.1) {
    x = -1;
    z = 0;
    len = 1;
  }
  return {
    core: c,
    lane: { x: x / len, z: z / len },
    laneAt: -Infinity,
    mapLimit: Math.max(4, len > 1 ? len - 2.6 : 14),
  };
}
function zoneFor(range, hard, mapLimit) {
  const outer = Math.min(mapLimit, hard ? 13 : 11, Math.max(6.6, 4.8 + range * 0.55 + (hard ? 1.0 : 0)));
  return { outer, enter: Math.max(2.2, outer - 1.65) };
}
function huntZone(base, mapLimit) {
  const outer = Math.max(base.outer, Math.min(mapLimit, HUNT));
  return { outer, enter: Math.max(base.enter, outer - 1.65) };
}
// 적이 실제로 걷는 경로 칸(영웅이 설 수 있는 칸만). 지형이 바뀔 때만 다시 계산.
function routeTiles() {
  if (active.routes?.D === G.D && active.routes.ver === G.pathVer) return active.routes.pts;
  const pts = [];
  for (const [c0, r0] of G.stage.spawns || []) {
    let c = c0,
      r = r0;
    const seen = new Set();
    for (let i = 0; i < GW * GH && inGrid(c, r) && !seen.has(c * GH + r); i++) {
      seen.add(c * GH + r);
      const p = xy([c, r]);
      if (passAt(p.x, p.z)) pts.push(p);
      if (c === CORE[0] && r === CORE[1]) break;
      const n = nextStep(c, r);
      if (!n) break;
      [c, r] = n;
    }
  }
  active.routes = { D: G.D, ver: G.pathVer, pts };
  return pts;
}
// 영웅이 지금 위치에서 걸어서 갈 수 있는 칸 (흙·숲 미로 안의 칸은 제외).
function reachableFrom(p) {
  const [sc, sr] = toTile(p.x, p.z),
    seen = new Uint8Array(GW * GH);
  if (!inGrid(sc, sr)) return seen;
  const q = [sc * GH + sr];
  seen[q[0]] = 1;
  for (let i = 0; i < q.length; i++) {
    const k = q[i],
      c = Math.floor(k / GH),
      r = k % GH;
    for (const [dx, dz] of DIRS) {
      const nc = c + dx,
        nr = r + dz;
      if (!inGrid(nc, nr)) continue;
      const n = nc * GH + nr;
      if (seen[n]) continue;
      const x = xy([nc, nr]);
      if (!passAt(x.x, x.z)) continue;
      seen[n] = 1;
      q.push(n);
    }
  }
  return seen;
}
const reachOK = (seen, p) => {
  const [c, r] = toTile(p.x, p.z);
  return inGrid(c, r) && seen[c * GH + r] === 1;
};
// 사냥 대기 지점: 가장 가까이 오는 적 쪽 경로 위, 사냥 반경 안쪽, 걸어서 갈 수 있는 칸.
function huntPosts(zone, lead, slot, from) {
  const core = active.core,
    want = zone.enter * 0.7,
    t = lead ? pos(lead) : null,
    seen = reachableFrom(from);
  const score = p => (t ? d2(p, t) : Math.abs(dist(p, core) - want));
  const pts = routeTiles().filter(p => inside(p, core, zone.enter - 0.4) && dist(p, core) >= 3 && reachOK(seen, p));
  pts.sort((a, b) => score(a) - score(b));
  return pts.slice(slot ? 2 : 0, (slot ? 2 : 0) + 4);
}
function homes(formation, ranged, zone, side) {
  const { core, lane } = formation,
    lead = Math.min(zone.outer * (ranged ? 0.61 : 0.7), zone.enter * 0.86);
  const lateral = side * Math.min(1.9, zone.enter * 0.56);
  const points = [1, 0.65, 0.38]
    .flatMap(f =>
      [1, 0.6, 1.3].map(k => ({
        x: core.x + lane.x * lead * f - lane.z * lateral * k,
        y: 0,
        z: core.z + lane.z * lead * f + lane.x * lateral * k,
      })),
    )
    .filter(p => inside(p, core, zone.enter) && passAt(p.x, p.z));
  return points.length ? points : passAt(core.x, core.z) ? [core] : [];
}
function threat(e, core, prior, now) {
  const p = pos(e),
    range = dist(p, core),
    next = e.next ? xy(e.next) : null;
  const speed = (e.E.spd || 0) * (e.spdK || 1);
  const radial =
    next || (e.E.fly && !e.flyTo)
      ? ((range - dist(next || core, core)) / Math.max(0.1, dist(p, next || core))) * speed
      : 0;
  const observed = prior && now > prior.t ? (prior.range - range) / (now - prior.t) : 0;
  const approach = Math.max(radial, observed, 0);
  if ((e.tile?.[0] === CORE[0] && e.tile?.[1] === CORE[1]) || range <= 1.25) return { e, rank: 0, range, approach };
  if (
    (e.next?.[0] === CORE[0] && e.next?.[1] === CORE[1]) ||
    range <= 3.25 ||
    (approach > 0 && range / approach < 1.35)
  )
    return { e, rank: 1, range, approach };
  return { e, rank: approach >= 2.6 ? 2 : 3, range, approach };
}
// Observed enemy positions carry the actual attack approach after terrain
// routing. A tiny tower bias keeps the defenders in support, without making
// them chase an isolated tower/portal or flipping lanes every tick.
function updateDefenseLane(best) {
  if (G.t < active.laneAt + 1.35) return;
  active.laneAt = G.t;
  const { core, lane } = active,
    p = best ? pos(best.e) : null;
  let dx = p ? p.x - core.x : lane.x,
    dz = p ? p.z - core.z : lane.z,
    l = Math.hypot(dx, dz);
  if (l < 0.1) return;
  dx /= l;
  dz /= l;
  let tower = null,
    value = -Infinity;
  for (const tw of G.towers || []) {
    const q = tw.m?.g?.position;
    if (tw.dead || !q) continue;
    const x = q.x - core.x,
      z = q.z - core.z,
      length = Math.hypot(x, z);
    if (length < 3 || length > Math.min(12, active.mapLimit) || length < 0.1) continue;
    const vx = x / length,
      vz = z / length,
      dot = dx * vx + dz * vz;
    if (dot < 0.2) continue;
    const score = dot * 2 - Math.abs(length - 6) * 0.12;
    if (score > value) {
      tower = { x: vx, z: vz };
      value = score;
    }
  }
  if (tower) {
    dx = dx * 0.78 + tower.x * 0.22;
    dz = dz * 0.78 + tower.z * 0.22;
  }
  if (best) {
    dx = lane.x * 0.25 + dx * 0.75;
    dz = lane.z * 0.25 + dz * 0.75;
  }
  l = Math.hypot(dx, dz);
  if (l > 0.1) active.lane = { x: dx / l, z: dz / l };
}
function pick(h, available, other, hunt) {
  let result = null,
    score = Infinity;
  for (const candidate of available) {
    const { e, rank, range, approach } = candidate;
    if (h.cls === 'warrior' && e.E.fly) continue;
    // 사냥 중에는 가까운 적부터 — 코어 쪽 적은 타워가 맡는다.
    const v =
      (hunt ? dist(pos(h), pos(e)) + range * 0.35 : range + dist(pos(h), pos(e)) * 0.35) -
      approach * 0.2 +
      (rank >= 2 && e === other ? 3.2 : 0);
    if (!result || rank < result.rank || (rank === result.rank && v < score)) {
      result = candidate;
      score = v;
    }
  }
  return result;
}
function legalRoute(path, from, core, zone, state) {
  if (!path.length) return false;
  const escaped = !inside(from, core, zone.outer),
    limit = escaped && state === 'RETURN' ? dist(from, core) + 2.2 : zone.outer;
  let entered = !escaped;
  for (const p of path) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.z) || !inside(p, core, entered ? zone.outer : limit)) return false;
    if (inside(p, core, zone.outer)) entered = true;
  }
  // Never start a detour from outside unless its endpoint returns within the inner line.
  return (!escaped || state === 'RETURN') && (state !== 'RETURN' || inside(path.at(-1), core, zone.enter));
}
function attainsOrder(path, o, goal) {
  const end = path.at(-1);
  return (
    !!end &&
    (!goal || inside(end, goal, 0.9)) &&
    (o.state !== 'ENGAGE' || !o.foe || inside(end, pos(o.foe), o.reach * 0.97))
  );
}
function stopPath(h) {
  if (h.path.length) h.path = [];
  h.aiGoal = null;
}
// Native A* can return a closest-but-unusable endpoint, or go round a
// wall outside the defense circle. Try a bounded tile search only when
// the cheap normal route fails, using the same hero collision clearance.
function boundedRoute(from, goals, core, zone, state) {
  const [sc, sr] = toTile(from.x, from.z),
    key = (c, r) => c * GH + r;
  if (!inGrid(sc, sr)) return null;
  const start = key(sc, sr),
    dest = new Map();
  for (const p of goals) {
    const [c, r] = toTile(p.x, p.z);
    if (inGrid(c, r) && !dest.has(key(c, r))) dest.set(key(c, r), p);
  }
  if (!dest.size) return null;
  const outer = zone.outer,
    limit = state === 'RETURN' ? Math.max(outer, dist(from, core) + 2.2) : outer;
  const parent = new Int32Array(GW * GH).fill(-1),
    queue = [start];
  parent[start] = start;
  for (let index = 0; index < queue.length; index++) {
    const current = queue[index],
      c = Math.floor(current / GH),
      r = current % GH;
    const at = dest.get(current);
    if (at) {
      const path = [];
      let step = current;
      while (step !== start) {
        path.push(new THREE.Vector3(tileX(Math.floor(step / GH)), 0, tileZ(step % GH)));
        step = parent[step];
      }
      path.reverse();
      path.push(new THREE.Vector3(at.x, 0, at.z));
      if (legalRoute(path, from, core, zone, state)) return { path, at };
    }
    const fromInside = current === start ? inside(from, core, outer) : inside(xy([c, r]), core, outer);
    for (const [dx, dz] of DIRS) {
      const nc = c + dx,
        nr = r + dz,
        k = key(nc, nr);
      if (!inGrid(nc, nr) || parent[k] !== -1) continue;
      const p = xy([nc, nr]);
      if (!inside(p, core, fromInside ? outer : limit) || !passAt(p.x, p.z)) continue;
      parent[k] = current;
      queue.push(k);
    }
  }
  return null;
}
function order(h, o, candidates) {
  const p = pos(h),
    core = active.core;
  if (!candidates.length) {
    stopPath(h);
    return;
  }
  const goals = candidates.filter((g, i) => candidates.findIndex(x => d2(x, g) < 0.01) === i).slice(0, 4);
  const at = goals[0],
    valid = (path, goal) => legalRoute(path, p, core, o.zone, o.state) && attainsOrder(path, o, goal);
  if (d2(p, at) < 0.52 ** 2) {
    stopPath(h);
    return;
  }
  if (h.path.length && h.aiGoal && goals.some(q => d2(h.aiGoal, q) < 1.2 ** 2 && valid(h.path, q))) return;
  if (o.failedAt && o.retryAt > G.t && d2(o.failedAt, at) < 1.2 ** 2) {
    stopPath(h);
    return;
  }
  heroGoTo(at);
  if (valid(h.path, at)) {
    h.aiGoal = at;
    o.failedAt = null;
    return;
  }
  const bounded = boundedRoute(p, goals, core, o.zone, o.state);
  if (bounded) {
    h.path = bounded.path;
    h.aiGoal = bounded.at;
    o.failedAt = null;
    return;
  }
  o.failedAt = at;
  o.retryAt = G.t + 1.2;
  stopPath(h);
}
function engagePoints(h, ally, e, ranged, reach, core, zone, side) {
  const p = pos(h),
    t = pos(e),
    friend = alive(ally) ? pos(ally) : null;
  const stacked = !!(ranged && friend && d2(p, friend) < SEP ** 2);
  if (inside(p, t, reach * 0.93) && !stacked) return [];
  const r = reach * (stacked ? 0.73 : 0.88),
    dx = p.x - t.x,
    dz = p.z - t.z;
  const toward = (stacked ? Math.atan2(core.z - t.z, core.x - t.x) : Math.atan2(dz, dx)) + (stacked ? side * 0.64 : 0);
  return [0, 0.3, -0.3, 0.62, -0.62, 1.04, -1.04, 1.52, -1.52, 2.36, -2.36, Math.PI]
    .map(a => ({ x: t.x + Math.cos(toward + a) * r, y: 0, z: t.z + Math.sin(toward + a) * r }))
    .filter(q => inside(q, core, zone.outer - SLACK) && (!stacked || d2(q, friend) >= SEP ** 2) && passAt(q.x, q.z))
    .sort((a, b) => d2(a, p) - d2(b, p));
}
function allowDefenseCast(h, zone, key, skill, target) {
  if (!target || !inside(target, active.core, AIM_REACH)) return false;
  const ft = key === 'Q' && h.cls === 'fighter' ? ftSkillId(skill) : null;
  const movement =
    key === 'Q'
      ? h.cls === 'fighter' && ft !== 'tigerquake' && ft !== 'dragonwave'
      : !skill?.kind && ['quake', 'tigerdash'].includes(skill?.key);
  if (!movement) return true;
  // Verified native leap/dash endpoints are clamped and interpolated along a
  // segment inside this convex circle; blocked terrain shortens that segment.
  return inside(pos(h), active.core, zone.outer - SLACK) && inside(target, active.core, zone.outer - SLACK);
}
function defend() {
  const heroes = active.pair ? G.heroes : [G.hero],
    core = active.core;
  const enemies = [],
    aim = [],
    eligibleRadius = HUNT + 12,
    sampleLane = G.t >= active.laneAt + 1.35;
  let approach = null,
    approachScore = Infinity,
    lead = null,
    leadRange = Infinity;
  for (const e of G.enemies) {
    if (!tickable(e)) continue;
    const far = dist(pos(e), core);
    if (far < leadRange && !e.E.fly) {
      lead = e;
      leadRange = far;
    }
    const local = inside(pos(e), core, eligibleRadius);
    if (!local && !inside(pos(e), core, AIM_REACH)) continue;
    const t = threat(e, core, active.seen.get(e), G.t);
    active.seen.set(e, { range: t.range, t: G.t });
    if (local) enemies.push(t);
    // Passive aiming has a wider cone of interest than the movement leash;
    // native Q/E shapes still decide real range, air coverage and aim.
    const dot = (pos(e).x - core.x) * active.lane.x + (pos(e).z - core.z) * active.lane.z;
    if (t.approach > 0.35 && dot >= -0.22 * t.range) aim.push(t);
    if (sampleLane && t.range > 3.5 && t.range < eligibleRadius + 9) {
      const score = t.range / (2 + Math.min(6, t.approach));
      if (score < approachScore) {
        approach = t;
        approachScore = score;
      }
    }
  }
  if (sampleLane) updateDefenseLane(approach);
  // 코어 근처 위협이 있으면 잠시 방어 반경으로 복귀(바로 다시 나가며 왕복하지 않게 유지).
  if (enemies.some(t => t.rank <= 1)) active.dangerUntil = G.t + DANGER_HOLD;
  const coreSafe = !(active.dangerUntil > G.t);
  let previous = null;
  heroes.forEach((h, i) => {
    if (!alive(h) || h.warpT > 0) return;
    withHero(h, () => {
      const o = active.orders.get(h) || { state: 'DEFEND' };
      active.orders.set(h, o);
      if (skillBusy(h) || h.ft?.jp) return; // Native palm charge and casts must finish.
      const role = dungeonRole(h.cls, h.adv),
        ranged = role === 'ranged' || role === 'caster';
      const dragon = h.cls === 'fighter' && h.adv?.k === 'dragon';
      const simpleRange = stat.range(),
        range = dragon ? FT.jpRange : simpleRange;
      const base = zoneFor(range, !!G.stage.hard, active.mapLimit);
      // 체력 관리: 35% 아래면 교전을 멈추고 코어 쪽에서 회복(적이 4칸 밖이면 초당 3%), 65% 회복 후 복귀.
      // 사냥은 체력 80% 이상에서 나가고 60% 아래면 방어 반경으로 돌아온다.
      const hpK = h.hp / h.max;
      o.rest = o.rest ? hpK < 0.65 : hpK < 0.35;
      // 적응형: 사냥 중 체력이 60% 아래로 떨어지면 이 영웅에겐 버거운 판 → 3웨이브 사냥 금지, 두 번째면 이 스테이지 끝까지 금지.
      // 강한 영웅은 계속 앞에서 끊어 웨이브가 빨리 끝나고, 약한 영웅은 예전처럼 타워 곁에서 싸운다.
      const log = huntLog.get(h) || { strikes: 0, banUntil: 0, stage: G.stage };
      if (log.stage !== G.stage) {
        log.strikes = 0;
        log.banUntil = 0;
        log.stage = G.stage;
      }
      huntLog.set(h, log);
      if (o.hunt && hpK < 0.6) {
        log.strikes++;
        log.banUntil = log.strikes > 1 ? Infinity : G.wave + 3;
      }
      const hunt = coreSafe && !o.rest && G.wave > log.banUntil && hpK > (o.hunt ? 0.6 : 0.8);
      o.hunt = hunt;
      const zone = (o.zone = hunt ? huntZone(base, active.mapLimit) : base);
      // 사냥 중에는 반경 경계에 서서 사거리 안의 바깥 적도 공격한다(경계에서 멍하니 서 있던 문제).
      const local = enemies.filter(p => p.range <= zone.outer + (hunt ? Math.max(1.5, range * 0.9) : 0));
      // A fresh incoming threat can be intercepted at the perimeter, but a
      // contact that just left must cross the inner band before reacquisition.
      if (o.foe && !inside(pos(o.foe), core, zone.outer)) (o.edge ??= new WeakSet()).add(o.foe);
      const reachable = local.filter(p => {
        if (!o.edge?.has(p.e)) return true;
        if (p.rank > 1 && p.range > zone.outer - 0.8) return false;
        o.edge.delete(p.e);
        return true;
      });
      const picked = o.rest
          ? pick(
              h,
              reachable.filter(t => t.rank === 0),
              previous,
              false,
            )
          : pick(h, reachable, previous, hunt),
        foe = picked?.e;
      o.foe = foe;
      o.reach = h.cls === 'fighter' && foe?.E.fly ? FT.jpRange : range;
      if (foe) previous = foe;
      const current = dist(pos(h), core);
      if (current > zone.outer) o.state = 'RETURN';
      else if (o.state !== 'RETURN' || current <= zone.enter) o.state = foe ? 'ENGAGE' : 'DEFEND';
      h.aiTgt = foe || null;
      const side = active.pair ? (i === 0 ? -1 : 1) : 0,
        ally = active.pair ? heroes[1 - i] : null;
      if (h.hardHold) {
        stopPath(h);
      } else if (o.state === 'DEFEND' && hunt) {
        const posts = huntPosts(zone, lead, i, pos(h));
        order(h, o, posts.length ? posts : homes(active, ranged, zone, side));
      } else if (o.state === 'RETURN' || o.state === 'DEFEND') order(h, o, homes(active, ranged, zone, side));
      else {
        let points = engagePoints(h, ally, foe, ranged, o.reach, core, zone, side);
        if (hunt && points.length) {
          const seen = reachableFrom(pos(h));
          points = points.filter(q => reachOK(seen, q));
        }
        // 적이 영웅이 못 들어가는 곳(파는 중인 흙길 등)에 있으면 걸어서 갈 수 있는 가장 가까운 경로 칸으로.
        const blocked = hunt && !points.length && !inside(pos(h), pos(foe), o.reach * 0.93);
        order(h, o, blocked ? huntPosts(zone, foe, i, pos(h)) : points);
      }
      // 홀드: 서 있는 자리가 코어 방어 반경 밖(입구의 실비아 앞 등)이어도 스킬 사거리 안의 적에게 쓴다. 움직이는 스킬은 빼고.
      if (h.hardHold) useAutoSkill(h, { enemies: G.enemies.filter(tickable), allowCast: k => !movingSkill(h, k) });
      else if (o.state !== 'RETURN')
        useAutoSkill(h, {
          enemies: [...local, ...aim.filter(t => t.range > zone.outer)].map(t => t.e),
          priorityTarget:
            picked?.rank <= 1 || (picked?.approach > 0 && picked.range / picked.approach <= 2.2) ? foe : null,
          allowCast: (k, s, t) => allowDefenseCast(h, zone, k, s, t),
        });
      remember(h, o);
    });
  });
}
export function runStageAutoCombat(dt) {
  if (!wave()) {
    clearStageAutoCombat();
    return false;
  }
  if (G.paused || G.navigating || G.chooseWait || G.coreHp <= 0 || !G.hero || !Number.isFinite(dt) || dt <= 0)
    return false;
  const both = !!pair(),
    h = G.hero;
  if (!sameStage(active) || active.pair !== both || (!both && active.hero !== h)) {
    clearStageAutoCombat();
    active = {
      ...setupMap(),
      hero: h,
      pair: both,
      stage: G.stage,
      tiles: G.tiles,
      until: 0,
      orders: new Map(),
      seen: new WeakMap(),
    };
  }
  active.until -= dt;
  if (active.until > 0) return false;
  active.until = THINK;
  defend();
  return true;
}
