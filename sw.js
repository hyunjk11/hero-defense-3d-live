// 한 번 받은 파일을 기기에 저장해 두고 다시 받지 않게 한다 (마을 ↔ 전투 이동, 업데이트 뒤 재방문이 빨라짐).
// 안전 규칙:
//  - 첫 화면(index.html)은 절대 저장하지 않고, 브라우저 보관분도 건너뛰어 매번 서버에 확인한다 → 새 버전 번호(?v=)가 바로 보인다.
//  - ?v=버전 이 붙은 파일(코드·CSS)은 내용이 바뀌지 않으므로 저장한 것을 바로 쓴다. 버전이 바뀌면 옛 저장분은 지운다.
//  - 버전 표시가 없는 파일(모델·소리·그림·lib)은 저장한 것을 먼저 쓰고, 뒤에서 조용히 새것을 확인해 다음 번에 반영한다.
//  - 서버 통신(다른 주소), GET 이 아닌 요청, 실패 응답은 건드리지 않는다.
// 끄는 법: 주소에 ?nosw=1 → src/main.js 가 등록을 풀고 저장분을 지운다.
const PREFIX = 'hd3d-',
  CODE = v => PREFIX + 'code-' + v,
  STATIC = PREFIX + 'static-1',
  SETTLE = 20 * 60 * 1000, // 새 버전이 올라온 직후 20분 안에 저장한 파일은 나중에 한 번 다시 확인 (배포 전파 중 옛 파일을 잡았을 가능성)
  RECHECK = 10 * 60 * 1000,
  AT = 'x-hd-cached-at',
  SCOPE = new URL('./', self.location.href).pathname;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

const usable = res => res && res.ok && res.type === 'basic';
async function store(cache, req, res) {
  const headers = new Headers(res.headers);
  headers.set(AT, String(Date.now()));
  const body = await res.blob();
  await cache.put(req, new Response(body, { status: res.status, statusText: res.statusText, headers }));
}
const savedAt = res => Number(res.headers.get(AT)) || 0;
async function refresh(cache, req) {
  const res = await fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' });
  if (usable(res)) await store(cache, req, res);
}
async function prune(keep) {
  for (const name of await caches.keys()) if (name.startsWith(PREFIX + 'code-') && name !== keep) await caches.delete(name);
}

async function versioned(e, req, v) {
  const name = CODE(v),
    cache = await caches.open(name),
    firstKey = SCOPE + '__first';
  let t0;
  const first = await cache.match(firstKey);
  if (first) t0 = Number(await first.text()) || 0;
  else {
    t0 = Date.now();
    await cache.put(firstKey, new Response(String(t0)));
    e.waitUntil(prune(name).catch(() => {}));
  }
  const hit = await cache.match(req);
  if (hit) {
    const at = savedAt(hit);
    if (at - t0 < SETTLE && Date.now() - at > SETTLE) e.waitUntil(refresh(cache, req).catch(() => {}));
    return hit;
  }
  const res = await fetch(req);
  if (usable(res)) e.waitUntil(store(cache, req, res.clone()).catch(() => {}));
  return res;
}

async function staleWhileRevalidate(e, req) {
  const cache = await caches.open(STATIC),
    hit = await cache.match(req);
  if (hit) {
    if (Date.now() - savedAt(hit) > RECHECK) e.waitUntil(refresh(cache, req).catch(() => {}));
    return hit;
  }
  const res = await fetch(req);
  if (usable(res)) e.waitUntil(store(cache, req, res.clone()).catch(() => {}));
  return res;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE)) return;
  if (req.mode === 'navigate') {
    // 첫 화면: 브라우저가 10분간 보관해 둔 것을 쓰지 않고 매번 서버에 확인 → 업데이트가 바로 보인다. 확인이 안 되면 평소대로.
    e.respondWith(fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(res => (res.ok && !res.redirected ? res : fetch(req))).catch(() => fetch(req)));
    return;
  }
  const v = url.searchParams.get('v');
  if (v && /^[0-9a-f]{16}$/.test(v)) {
    e.respondWith(versioned(e, req, v));
    return;
  }
  if (/\.(glb|mp3|ogg|webp|png|jpg|woff2?)$/.test(url.pathname) || url.pathname.startsWith(SCOPE + 'lib/'))
    e.respondWith(staleWhileRevalidate(e, req));
});
