// 모험 도감 기록. 이 기기(localStorage)와 계정 저장(settings.adventure)을 항목마다 큰 값으로 합친다.
// 서버도 같은 규칙(큰 값 유지)으로 받으므로 두 기기가 서로의 기록을 지우지 않는다.
import * as Acc from './account.js';
import { cleanAdventure } from './progress.js';

const KEY = 'hd3d_live_adventure';
const OWNER = 'hd3d_live_adventure_owner';
const read = k => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k, v) => {
  try {
    localStorage.setItem(k, v);
  } catch {}
};
export const book = (() => {
  try {
    return cleanAdventure(JSON.parse(read(KEY) || '{}'));
  } catch {
    return {};
  }
})();
const saveLocal = () => write(KEY, JSON.stringify(book));
let busy = false;
export function syncBook() {
  const uid = Acc.A.user?.id;
  if (!uid || busy || !Acc.ready() || Acc.serverSaveState()) return;
  busy = true;
  try {
    const cloud = cleanAdventure(Acc.load().settings?.adventure);
    const owner = read(OWNER) || '';
    // 이 기기에 남은 기록이 다른 계정 것이면 섞지 않는다 (게스트 기록은 처음 로그인한 계정으로 올린다)
    if (owner && owner !== uid) for (const k of Object.keys(book)) delete book[k];
    for (const [k, n] of Object.entries(cloud)) if ((book[k] || 0) < n) book[k] = n;
    const ahead = Object.entries(book).some(([k, n]) => (cloud[k] || 0) < n);
    write(OWNER, uid);
    saveLocal();
    if (ahead) Acc.update(d => ({ ...d, settings: { ...d.settings, adventure: { ...book } } }));
  } catch (e) {
    console.warn(e);
  } finally {
    busy = false;
  }
}
// 한 번 만남 기록 (전투 중에는 이 기기에만 적고, 계정에는 판이 끝나 저장이 돌 때 올린다). 처음 본 항목이면 true
export function bump(id) {
  const first = !book[id];
  book[id] = (book[id] || 0) + 1;
  saveLocal();
  return first;
}
// 다른 저장 흐름 한가운데에서 끼어들지 않게 한 박자 늦춰 합친다
let timer = 0;
Acc.onChange(() => {
  clearTimeout(timer);
  timer = setTimeout(syncBook, 400);
});
