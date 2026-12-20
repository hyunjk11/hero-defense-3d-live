const origin = 'https://hyunjk11.github.io';
const path = '/hero-defense-3d-live';

export function isMobilePage(url) {
  if (!url || url.origin !== origin || ![path + '/', path + '/index.html'].includes(url.pathname)) return false;
  return new URLSearchParams(url.search).get('mobileApp') === '1';
}

const nav = globalThis.navigator;
// 2026-12-20: 폰 브라우저로 들어와도 폰 배치를 켠다 (전에는 주소에 mobileApp=1 이 있어야만 켜져서,
// 폰 브라우저에서는 PC용 건설 패널이 화면 절반을 덮었다). 태블릿은 PC 배치 그대로. ?mobileApp=0 이면 끈다.
export function isPhone(n, url) {
  if (new URLSearchParams(url?.search || '').get('mobileApp') === '0') return false;
  return !!n?.userAgentData?.mobile || /iPhone|iPod|Android.+Mobile/i.test(n?.userAgent || '');
}

export const mobileApp = isMobilePage(globalThis.location) || isPhone(nav, globalThis.location);

// Also keep browser play on phones/tablets paused when the app is backgrounded.
export const pauseOnHide =
  mobileApp ||
  !!nav?.userAgentData?.mobile ||
  /Android|iPhone|iPad|iPod|Mobile/i.test(nav?.userAgent || '') ||
  (nav?.platform === 'MacIntel' && nav.maxTouchPoints > 1);
