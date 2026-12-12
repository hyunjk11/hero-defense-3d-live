// 장비 아이콘 (2026-12-12): 굵은 외곽선 + 단순한 실루엣 한 벌로 통일.
// 모양 = 장비 종류(영웅 무기 6종 · 방어구 · 장신구), 색 = 장/세트 테마.
// 등급은 타일 테두리가 보여 주고, 여기서는 영웅 이상에 반짝이만 더한다.

const LINE = '#241a33';
const WOOD = '#9a6a42';
const PAD = '#ffb3c7';

// a 주색 · b 밝은색 · c 어두운색 · g 보석/강조색
const THEMES = {
  base: { a: '#aab6cc', b: '#eef3ff', c: '#6c7894', g: '#ffd24a' },
  1: { a: '#5ccb6c', b: '#c4f5ae', c: '#2f8a4a', g: '#ffe066' },
  2: { a: '#7ad0ff', b: '#e6f8ff', c: '#3d8fd0', g: '#ffffff' },
  3: { a: '#ff7a3a', b: '#ffd49a', c: '#c2401c', g: '#ffe14a' },
  4: { a: '#b79cff', b: '#ebe2ff', c: '#7a5fd0', g: '#8cf0e0' },
  5: { a: '#86bb6c', b: '#d6eeaa', c: '#4a7a4a', g: '#d08cff' },
  6: { a: '#f2c44e', b: '#fff3ba', c: '#c08a20', g: '#4fd0d8' },
  7: { a: '#5ab8ff', b: '#dcf3ff', c: '#2a6fd0', g: '#fff27a' },
  8: { a: '#cf9050', b: '#f6d8ac', c: '#8a5a2a', g: '#6ee0ff' },
  9: { a: '#a184ea', b: '#dccfff', c: '#5a3fa8', g: '#7af0e0' },
  10: { a: '#ff8a5a', b: '#ffdcb8', c: '#c04a2a', g: '#ffe680' },
  abyssal: { a: '#4a7ee0', b: '#b4e6ff', c: '#1f3a86', g: '#9ff4ff' },
  morvia: { a: '#d0609a', b: '#ffc8e2', c: '#8a2f62', g: '#ffe27a' },
};

const fill = (d, color, extra = '') =>
  `<path d="${d}" fill="${color}" stroke="${LINE}" stroke-width="3" stroke-linejoin="round" ${extra}/>`;
const line = (d, color, width) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const dot = (x, y, r, color, outlined = true) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"${outlined ? ` stroke="${LINE}" stroke-width="3"` : ''}/>`;
// 굵은 선을 외곽선과 함께 그린다
const rope = (d, color, width) => line(d, LINE, width + 5.5) + line(d, color, width);
const sparkle = (x, y, s, color = '#fff7c0') =>
  `<path d="M${x} ${y - s}Q${x} ${y} ${x + s} ${y}Q${x} ${y} ${x} ${y + s}Q${x} ${y} ${x - s} ${y}Q${x} ${y} ${x} ${y - s}Z" fill="${color}" stroke="${LINE}" stroke-width="1"/>`;

const SHAPES = {
  // 활: 굵은 활대 + 화살
  archer: p =>
    rope('M24 7Q56 32 24 57', p.a, 8.5) +
    line('M30 13Q46 27 42 38', p.b, 3) +
    line('M24 7V57', LINE, 2) +
    rope('M11 32H49', p.b, 2.5) +
    fill('M47 23L60 32L47 41Z', p.g) +
    fill('M5 25L16 32L5 39Z', p.g) +
    dot(40, 32, 4.5, p.c),

  // 지팡이: 나무 자루 + 큰 구슬
  mage: p =>
    rope('M15 58L35 29', WOOD, 4.5) +
    rope('M30 31Q25 14 40 6', p.c, 3) +
    dot(42, 21, 13, p.a) +
    dot(42, 21, 7, p.g, false) +
    dot(37.5, 15.5, 3, '#ffffff', false) +
    sparkle(55, 8, 5, p.b),

  // 검: 넓은 칼날을 오른쪽 위로
  warrior: p =>
    `<g transform="rotate(45 32 32)">` +
    fill('M32 1L40 11V40H24V11Z', p.b) +
    `<path d="M32 1L40 11V40H32Z" fill="${p.a}" opacity=".75"/>` +
    line('M28 13V36', '#ffffff', 2) +
    `<rect x="15" y="39" width="34" height="8" rx="4" fill="${p.g}" stroke="${LINE}" stroke-width="3"/>` +
    `<rect x="28" y="47" width="8" height="10" fill="${WOOD}" stroke="${LINE}" stroke-width="3"/>` +
    dot(32, 59.5, 4.5, p.a) +
    `</g>`,

  // 권총: 통통한 리볼버
  gunner: p =>
    fill('M12 30H29L25 52Q24 56 20 56H14Q10 56 11 52Z', WOOD) +
    line('M29 33Q31 43 39 40V33', LINE, 3) +
    `<rect x="7" y="17" width="45" height="15" rx="6" fill="${p.a}" stroke="${LINE}" stroke-width="3"/>` +
    `<rect x="48" y="19.5" width="9" height="10" rx="2.5" fill="${p.c}" stroke="${LINE}" stroke-width="3"/>` +
    `<rect x="42" y="11.5" width="6" height="6" rx="1.5" fill="${p.c}" stroke="${LINE}" stroke-width="2.5"/>` +
    line('M13 21.5H38', p.b, 3) +
    dot(27, 26, 6.5, p.g) +
    dot(27, 26, 2, LINE, false),

  // 권갑: 고양이 발바닥 장갑
  fighter: p =>
    `<rect x="20" y="45" width="24" height="12" rx="4.5" fill="${p.c}" stroke="${LINE}" stroke-width="3"/>` +
    dot(13.5, 35, 6.5, p.a) +
    fill('M14 30Q14 11 32 11Q50 11 50 30Q50 48 32 48Q14 48 14 30Z', p.a) +
    line('M21 20Q26 14 34 14.5', p.b, 2.5) +
    `<ellipse cx="32" cy="36" rx="8.5" ry="6.5" fill="${PAD}"/>` +
    [
      [20.5, 27],
      [27.5, 21.5],
      [36.5, 21.5],
      [43.5, 27],
    ]
      .map(([x, y]) => dot(x, y, 3.6, PAD, false))
      .join(''),

  // 건틀릿: 스패너
  mechanic: p =>
    `<g transform="rotate(45 32 32)">` +
    `<rect x="27" y="19" width="10" height="40" rx="4.5" fill="${p.a}" stroke="${LINE}" stroke-width="3"/>` +
    fill('M19 4Q19 22 32 22Q45 22 45 4H38V12H26V4Z', p.b) +
    dot(32, 51, 2.5, LINE, false) +
    `</g>`,

  // 방어구: 어깨가 넓은 흉갑
  armor: p =>
    fill('M20 9L27 13Q32 16 37 13L44 9L57 18L50 29L46 26V54Q32 61 18 54V26L14 29L7 18Z', p.a) +
    line('M18.5 43Q32 49 45.5 43', p.c, 4) +
    line('M13 19L20 14M51 19L44 14', p.b, 3) +
    line('M23 24V36', p.b, 2.5) +
    dot(32, 30, 6, p.g) +
    dot(30.2, 28.2, 1.6, '#ffffff', false),

  // 장신구: 큰 보석 반지
  acc: p =>
    `<circle cx="32" cy="40" r="14" fill="none" stroke="${LINE}" stroke-width="11.5"/>` +
    `<circle cx="32" cy="40" r="14" fill="none" stroke="${p.a}" stroke-width="6"/>` +
    line('M21 47Q24 53 31 54', p.b, 2.5) +
    fill('M20 17L27 7H37L44 17L32 31Z', p.g) +
    line('M20 17H44M27 7L32 17L37 7', '#ffffff', 1.6),
};

const kindOf = it => (it?.s === 'weapon' ? it.h : it?.s);

export function themeOf(it) {
  if (it?.set && THEMES[it.set]) return THEMES[it.set];
  return THEMES[+it?.c] || THEMES.base;
}

/**
 * 장비 아이콘 SVG.
 * @param {object} it 장비 ({ s, h, g, c, set })
 * @param {{ cls?: string, label?: string }} [meta] 기존 세트 아이콘의 클래스·이름 (그대로 유지)
 */
export function cuteGearIcon(it, meta = {}) {
  const shape = SHAPES[kindOf(it)];
  if (!shape) return null;
  const grade = +it.g || 0;
  const extras = (grade >= 3 ? sparkle(9, 11, 5.5) : '') + (grade >= 4 ? sparkle(56, 52, 4.5) : '');
  const cls = meta.cls ? `${meta.cls} cuteGear` : 'cuteGear';
  const label = meta.label ? ` aria-label="${meta.label}"` : '';
  return `<svg class="${cls}" viewBox="0 0 64 64" role="img"${label} xmlns="http://www.w3.org/2000/svg">${shape(themeOf(it))}${extras}</svg>`;
}
