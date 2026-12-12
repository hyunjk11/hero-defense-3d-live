// 장비 아이콘 (2026-12-12): 마을 레일의 가방·대장간 그림과 같은 방식 —
// 검은 외곽선 없이 그라데이션 음영과 하이라이트로 입체감을 낸다.
// 모양 = 장비 종류(영웅 무기 6종 · 방어구 · 장신구), 색 = 장/세트 테마.
// 등급은 타일 테두리가 보여 주고, 여기서는 영웅 이상에 반짝이만 더한다.

// a 주색 · b 밝은색 · c 어두운색 · g 보석/강조색
const THEMES = {
  base: { a: '#9aa8c4', b: '#e4ebfa', c: '#5b6786', g: '#ffcf4a' },
  1: { a: '#4fc163', b: '#b9f0a2', c: '#25803f', g: '#ffe066' },
  2: { a: '#6cc6fb', b: '#dff5ff', c: '#2f82c6', g: '#f4fdff' },
  3: { a: '#ff6f33', b: '#ffc98a', c: '#b93616', g: '#ffe14a' },
  4: { a: '#a98cf6', b: '#e5dbff', c: '#6a4fc4', g: '#8cf0e0' },
  5: { a: '#79b061', b: '#cfe9a2', c: '#3f6f41', g: '#d08cff' },
  6: { a: '#efbd42', b: '#fff0b0', c: '#b47d18', g: '#4fd0d8' },
  7: { a: '#4daefb', b: '#d4efff', c: '#2263c4', g: '#fff27a' },
  8: { a: '#c98746', b: '#f3d3a4', c: '#7e5024', g: '#6ee0ff' },
  9: { a: '#9477e0', b: '#d6c8ff', c: '#4f369c', g: '#7af0e0' },
  10: { a: '#ff8052', b: '#ffd6b0', c: '#b64224', g: '#ffe680' },
  abyssal: { a: '#3f74dc', b: '#aee2ff', c: '#1a3380', g: '#9ff4ff' },
  morvia: { a: '#cc5892', b: '#ffc4e0', c: '#822a5c', g: '#ffe27a' },
};

const STEEL_EDGE = '#66728c';
const WOOD_EDGE = '#6b4526';
const GOLD_EDGE = '#a9741c';

const themeKey = it => (it?.set && THEMES[it.set] ? it.set : THEMES[+it?.c] ? String(+it.c) : 'base');
export const themeOf = it => THEMES[themeKey(it)];

// 그라데이션은 문서에 한 번만 넣는 보이지 않는 SVG 에 모아 둔다.
// 아이콘마다 <defs> 를 넣으면, 같은 id 를 가진 첫 아이콘이 숨겨질 때(display:none) 뒤 아이콘의 채색이 사라진다.
function gradientSheet() {
  const stops = (...list) => list.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('');
  const down = (id, ...list) =>
    `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops(...list)}</linearGradient>`;
  const side = (id, ...list) =>
    `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0">${stops(...list)}</linearGradient>`;
  const themed = Object.entries(THEMES).map(
    ([k, p]) =>
      down(`cgM-${k}`, [0, p.b], [0.45, p.a], [1, p.c]) +
      side(`cgN-${k}`, [0, p.b], [0.5, p.a], [1, p.c]) +
      `<radialGradient id="cgO-${k}" cx=".36" cy=".3" r=".8">${stops([0, '#ffffff'], [0.3, p.g], [1, p.a])}</radialGradient>`,
  );
  return (
    themed.join('') +
    side('cgSteel', [0, '#ffffff'], [0.5, '#d3dbea'], [1, '#8d99b4']) +
    down('cgWood', [0, '#d39a62'], [1, '#8a5a34']) +
    down('cgGold', [0, '#fff3a8'], [0.5, '#f7c43c'], [1, '#c98a1c'])
  );
}
function ensureGradients() {
  if (
    typeof document === 'undefined' ||
    !document.body?.insertAdjacentHTML ||
    document.getElementById?.('cuteGearDefs')
  )
    return;
  document.body.insertAdjacentHTML(
    'beforeend',
    `<svg id="cuteGearDefs" width="0" height="0" aria-hidden="true" style="position:absolute;pointer-events:none"><defs>${gradientSheet()}</defs></svg>`,
  );
}

const sparkle = (x, y, s) =>
  `<path d="M${x} ${y - s}Q${x} ${y} ${x + s} ${y}Q${x} ${y} ${x} ${y + s}Q${x} ${y} ${x - s} ${y}Q${x} ${y} ${x} ${y - s}Z" fill="#fff3a0"/>` +
  `<circle cx="${x}" cy="${y}" r="${s * 0.22}" fill="#ffffff"/>`;
const shine = (d, width = 2.4, opacity = 0.7) =>
  `<path d="${d}" fill="none" stroke="#ffffff" stroke-width="${width}" stroke-linecap="round" opacity="${opacity}"/>`;

const SHAPES = {
  // 활: 두툼한 활대 + 나무 화살
  archer: (k, p) =>
    `<path d="M22 7V57" stroke="#eef0f6" stroke-width="1.8"/>` +
    `<path d="M20 4C56 12 56 52 20 60L19 53C44 46 44 18 19 11Z" fill="url(#cgN-${k})" stroke="${p.c}" stroke-width="1.3" stroke-linejoin="round"/>` +
    `<path d="M39.5 25Q45 32 39.5 39L34.5 37Q38 32 34.5 27Z" fill="${p.c}"/>` +
    shine('M26 11Q40 17 44 27', 2.2, 0.6) +
    `<path d="M9 32H50" stroke="${WOOD_EDGE}" stroke-width="5" stroke-linecap="round"/>` +
    `<path d="M9 32H50" stroke="#c9905a" stroke-width="3" stroke-linecap="round"/>` +
    `<path d="M47 24.5L61 32L47 39.5L50.5 32Z" fill="url(#cgSteel)" stroke="${STEEL_EDGE}" stroke-width="1.2" stroke-linejoin="round"/>` +
    `<path d="M4 25.5L15 32L4 38.5L8 32Z" fill="${p.g}" stroke="${p.c}" stroke-width="1.1" stroke-linejoin="round"/>`,

  // 지팡이: 나무 자루 + 금 받침 + 큰 구슬
  mage: (k, p) =>
    `<path d="M14 59L34 30" stroke="${WOOD_EDGE}" stroke-width="7.4" stroke-linecap="round"/>` +
    `<path d="M14 59L34 30" stroke="url(#cgWood)" stroke-width="5" stroke-linecap="round"/>` +
    `<path d="M28 33Q22 17 37 6Q33 18 37 27Q42 34 52 30Q42 42 31 36Z" fill="url(#cgGold)" stroke="${GOLD_EDGE}" stroke-width="1.2" stroke-linejoin="round"/>` +
    `<circle cx="43" cy="19" r="12.5" fill="url(#cgO-${k})" stroke="${p.c}" stroke-width="1.3"/>` +
    `<ellipse cx="38.5" cy="14" rx="4" ry="2.6" fill="#ffffff" opacity=".85" transform="rotate(-35 38.5 14)"/>` +
    sparkle(56, 6, 4.5),

  // 검: 넓은 강철 칼날 + 금 가드
  warrior: (k, p) =>
    `<g transform="rotate(45 32 32)">` +
    `<path d="M32 0L40 10V40H24V10Z" fill="url(#cgSteel)" stroke="${STEEL_EDGE}" stroke-width="1.3" stroke-linejoin="round"/>` +
    `<path d="M32 6V38" stroke="${p.a}" stroke-width="3" stroke-linecap="round"/>` +
    `<path d="M32 8V36" stroke="${p.b}" stroke-width="1.1" stroke-linecap="round"/>` +
    `<rect x="14" y="39" width="36" height="8" rx="4" fill="url(#cgGold)" stroke="${GOLD_EDGE}" stroke-width="1.2"/>` +
    `<rect x="28" y="47" width="8" height="10" fill="url(#cgWood)" stroke="${WOOD_EDGE}" stroke-width="1.2"/>` +
    `<circle cx="32" cy="60" r="4.6" fill="url(#cgO-${k})" stroke="${p.c}" stroke-width="1.2"/>` +
    `</g>`,

  // 권총: 통통한 리볼버
  gunner: (k, p) =>
    `<path d="M12 30H29L25 52Q24 57 19 57H14Q9 57 10 52Z" fill="url(#cgWood)" stroke="${WOOD_EDGE}" stroke-width="1.3" stroke-linejoin="round"/>` +
    `<path d="M29 33Q31 43 39 40V33" fill="none" stroke="${p.c}" stroke-width="2.6" stroke-linecap="round"/>` +
    `<rect x="42" y="10.5" width="6" height="7" rx="1.5" fill="${p.c}"/>` +
    `<rect x="6" y="16" width="47" height="17" rx="6.5" fill="url(#cgM-${k})" stroke="${p.c}" stroke-width="1.3"/>` +
    `<rect x="50" y="19" width="8" height="11" rx="2.5" fill="url(#cgSteel)" stroke="${STEEL_EDGE}" stroke-width="1.2"/>` +
    shine('M12 20.5H40', 2.4, 0.75) +
    `<circle cx="27" cy="26.5" r="6.5" fill="url(#cgGold)" stroke="${GOLD_EDGE}" stroke-width="1.2"/>` +
    `<circle cx="27" cy="26.5" r="2.1" fill="${p.c}"/>`,

  // 권갑: 고양이 발바닥 장갑
  fighter: (k, p) =>
    `<rect x="20" y="45" width="24" height="13" rx="5" fill="${p.c}"/>` +
    `<rect x="20" y="45" width="24" height="5" rx="2.5" fill="${p.a}" opacity=".6"/>` +
    `<circle cx="13" cy="35" r="7" fill="url(#cgM-${k})" stroke="${p.c}" stroke-width="1.3"/>` +
    `<path d="M14 30Q14 10 32 10Q50 10 50 30Q50 49 32 49Q14 49 14 30Z" fill="url(#cgM-${k})" stroke="${p.c}" stroke-width="1.3"/>` +
    `<ellipse cx="25" cy="16.5" rx="7" ry="3" fill="#ffffff" opacity=".55" transform="rotate(-20 25 16.5)"/>` +
    `<ellipse cx="32" cy="37" rx="8.5" ry="6.5" fill="#ffc2d2"/>` +
    [
      [20.5, 28],
      [27.5, 22.5],
      [36.5, 22.5],
      [43.5, 28],
    ]
      .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.7" fill="#ffc2d2"/>`)
      .join(''),

  // 건틀릿: 스패너
  mechanic: (k, p) =>
    `<g transform="rotate(45 32 32)">` +
    `<rect x="27" y="19" width="10" height="40" rx="4.5" fill="url(#cgM-${k})" stroke="${p.c}" stroke-width="1.3"/>` +
    `<path d="M19 4Q19 22 32 22Q45 22 45 4H38V12H26V4Z" fill="url(#cgSteel)" stroke="${STEEL_EDGE}" stroke-width="1.3" stroke-linejoin="round"/>` +
    `<circle cx="32" cy="51" r="2.5" fill="${p.c}"/>` +
    `</g>`,

  // 방어구: 어깨가 넓은 흉갑 + 금 테두리
  armor: (k, p) =>
    `<path d="M20 8L27 12Q32 15 37 12L44 8L58 18L51 30L46 27V54Q32 62 18 54V27L13 30L6 18Z" fill="url(#cgM-${k})" stroke="${p.c}" stroke-width="1.3" stroke-linejoin="round"/>` +
    `<path d="M20 8L27 12Q32 15 37 12L44 8" fill="none" stroke="url(#cgGold)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M18.5 44Q32 50 45.5 44" fill="none" stroke="url(#cgGold)" stroke-width="3.4" stroke-linecap="round"/>` +
    shine('M12 19L19 14', 2.6, 0.7) +
    shine('M23 22V35', 2.2, 0.45) +
    `<circle cx="32" cy="30" r="6.2" fill="url(#cgO-${k})" stroke="${GOLD_EDGE}" stroke-width="1.6"/>`,

  // 장신구: 금반지 + 큰 보석
  acc: (k, p) =>
    `<circle cx="32" cy="41" r="14" fill="none" stroke="${GOLD_EDGE}" stroke-width="8.4"/>` +
    `<circle cx="32" cy="41" r="14" fill="none" stroke="url(#cgGold)" stroke-width="6"/>` +
    shine('M21 48Q24 54 31 55', 2, 0.75) +
    `<path d="M19 17L27 6H37L45 17L32 32Z" fill="${p.a}" stroke="${p.c}" stroke-width="1.3" stroke-linejoin="round"/>` +
    `<path d="M19 17L27 6L32 17Z" fill="${p.b}"/>` +
    `<path d="M27 6H37L32 17Z" fill="#ffffff" opacity=".85"/>` +
    `<path d="M19 17H32V32Z" fill="${p.a}"/>` +
    `<path d="M32 17H45L32 32Z" fill="${p.c}" opacity=".75"/>`,
};

const kindOf = it => (it?.s === 'weapon' ? it.h : it?.s);

/**
 * 장비 아이콘 SVG.
 * @param {object} it 장비 ({ s, h, g, c, set })
 * @param {{ cls?: string, label?: string }} [meta] 기존 세트 아이콘의 클래스·이름 (그대로 유지)
 */
export function cuteGearIcon(it, meta = {}) {
  const shape = SHAPES[kindOf(it)];
  if (!shape) return null;
  const k = themeKey(it);
  const p = THEMES[k];
  ensureGradients();
  const grade = +it.g || 0;
  const extras = (grade >= 3 ? sparkle(8, 10, 6) : '') + (grade >= 4 ? sparkle(57, 53, 4.5) : '');
  const cls = meta.cls ? `${meta.cls} cuteGear` : 'cuteGear';
  const label = meta.label ? ` aria-label="${meta.label}"` : '';
  return `<svg class="${cls}" viewBox="0 0 64 64" role="img"${label} xmlns="http://www.w3.org/2000/svg">${shape(k, p)}${extras}</svg>`;
}
