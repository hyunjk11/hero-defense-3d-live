// 새로 얻은 장비 표시 (2026-12-12): NEW · 첫 획득 · 보유 개수.
//
// "같은 종류" = 장비 도감의 한 칸과 같은 기준 (장/세트 + 종류 + 등급).
// 기기별로 "이미 본 장비 id"와 "가져 본 종류"를 기억해 두고, 그 뒤에 들어온 장비를 표시한다.
//  - 처음 쓰는 기기에서는 지금 가진 장비 전부를 이미 본 것으로 시작한다 (NEW 가 쏟아지지 않게).
//  - 가방을 닫으면 그때 가진 장비가 모두 "본 것"이 된다.
import { CLOUD } from '../config/cloud.js';
import { ls } from '../core/store.js';
import * as E from '../account/equip.js';
import { CH_KEYS } from '../data/items.js';

// owner = 계정 id (비로그인은 'guest'). 계정 모듈을 여기서 import 하지 않는다 — 타일(itemview)이 이 파일을 쓰고, 타일은 node 테스트에서도 불린다.
const key = owner => `${CLOUD.storagePrefix}_gear_seen_${owner || 'guest'}`;

export const kindKey = it => `${it.set || +it.c || 0}|${it.s === 'weapon' ? it.h : it.s}|${it.g}`;

// 장비 도감에 기록된(= 한 번이라도 가져 본) 종류
function codexKinds(save) {
  const kinds = [];
  for (const ch of CH_KEYS)
    for (const [row, bits] of Object.entries((save.codex || {})[ch] || {}))
      for (let g = 0; g < 5; g++) if (bits & (1 << g)) kinds.push(`${ch}|${row}|${g}`);
  return kinds;
}

let cache = { key: '', state: null };

function read(save, owner) {
  const k = key(owner);
  if (cache.key === k && cache.state) return cache.state;
  let raw = null;
  try {
    raw = JSON.parse(ls.get(k) || 'null');
  } catch {
    raw = null;
  }
  const items = E.allItems(save);
  const state = raw
    ? { ids: new Set(raw.ids || []), kinds: new Set(raw.kinds || []), firsts: new Set(raw.firsts || []) }
    : { ids: new Set(items.map(it => it.id)), kinds: new Set(items.map(kindKey)), firsts: new Set() };
  for (const kind of codexKinds(save)) if (!raw) state.kinds.add(kind);
  cache = { key: k, state };
  if (!raw) write(state, owner);
  return state;
}

function write(state, owner) {
  ls.set(key(owner), JSON.stringify({ ids: [...state.ids], kinds: [...state.kinds], firsts: [...state.firsts] }));
}

// 아직 못 본 장비를 훑어, 처음 보는 종류의 첫 장비를 '첫 획득'으로 정한다
function classify(save, owner) {
  const state = read(save, owner);
  let changed = false;
  for (const it of E.allItems(save)) {
    if (state.ids.has(it.id) || state.kinds.has(kindKey(it))) continue;
    state.kinds.add(kindKey(it));
    state.firsts.add(it.id);
    changed = true;
  }
  if (changed) write(state, owner);
  return state;
}

let marks = new Map();

/** 가방·창고를 그리기 전에 호출: 타일에 붙일 표시를 다시 계산한다. */
export function refreshGearMarks(save, owner) {
  const state = classify(save, owner);
  marks = new Map();
  for (const it of E.allItems(save))
    if (!state.ids.has(it.id)) marks.set(it.id, state.firsts.has(it.id) ? 'first' : 'new');
  return marks;
}

/** 타일 안에 넣을 배지. 표시할 게 없으면 빈 문자열. */
export function gearMarkHtml(id) {
  const mark = marks.get(id);
  if (!mark) return '';
  return mark === 'first' ? '<span class="newTag first">첫 획득</span>' : '<span class="newTag">NEW</span>';
}

/** 가방을 닫을 때 호출: 지금 가진 장비를 모두 본 것으로 한다. */
export function markGearSeen(save, owner) {
  const state = classify(save, owner);
  const items = E.allItems(save);
  state.ids = new Set(items.map(it => it.id));
  state.firsts = new Set();
  for (const it of items) state.kinds.add(kindKey(it));
  write(state, owner);
  marks = new Map();
}

/** 지금 가진 같은 종류의 개수. */
export const ownedCount = (save, it) => E.allItems(save).filter(x => kindKey(x) === kindKey(it)).length;

/** 상자 개봉 화면의 한 줄: "첫 획득!" 또는 "보유 중 ×N". 가방에 들어오지 않은 장비(자동 분해)는 표시하지 않는다. */
export function arrivalHtml(save, it, owner) {
  if (!it || !E.allItems(save).some(x => x.id === it.id)) return '';
  const state = classify(save, owner);
  if (state.firsts.has(it.id)) return '<div class="arrival first">✨ 첫 획득!</div>';
  return `<div class="arrival">보유 중 ×${ownedCount(save, it)}</div>`;
}

/** 상자 여러 개 요약 화면의 타일 배지: 첫 획득만 표시한다. */
export function arrivalTag(save, it, owner) {
  if (!it || !E.allItems(save).some(x => x.id === it.id)) return '';
  return classify(save, owner).firsts.has(it.id) ? '<span class="newTag first">첫 획득</span>' : '';
}
