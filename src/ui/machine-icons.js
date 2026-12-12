const shapes = {
  archer:
    '<path d="M29 8H36V57H29Z" fill="#506d81"/><path d="M30 23L9 10L4 15L23 32L8 48L13 54L34 37L53 54L59 49L41 32L59 16L54 10L36 24" fill="#bc8a4a"/><path d="M7 15L32 58L57 16M32 4V55" fill="none" stroke="#d2dcdd" stroke-width="2"/><path d="M27 11L32 3L37 11" fill="#ffca75"/><circle cx="32" cy="32" r="7" fill="#233c4c"/><circle cx="32" cy="32" r="3" fill="#ffd37f"/>',
  mage: '<path d="M17 60L31 27" stroke="#5a7181" stroke-width="7"/><path d="M22 34L12 23L22 6M43 35L56 23L45 5" fill="none" stroke="#c9d4d3" stroke-width="5"/><path d="M24 6H41V33H24Z" fill="#f6b75b"/><path d="M19 10H46M17 17H48M18 24H47M22 31H43" stroke="#b88645" stroke-width="5"/><circle cx="33" cy="5" r="6" fill="#ffe1a1"/>',
  warrior:
    '<path d="M36 4L52 9L31 47L17 40Z" fill="#405e71"/><path d="M39 6L44 8L24 42L20 40" fill="#bacbd0"/><path d="M46 11L55 12L50 20L44 20L48 25L43 32L37 30L41 36L35 44L29 42" fill="#c59450"/><path d="M10 36L36 50L32 56L6 42Z" fill="#c59656"/><path d="M17 47L10 61L4 57L12 44" fill="#3c5365"/><circle cx="22" cy="42" r="4" fill="#ffd489"/>',
  gunner:
    '<path d="M5 15H51V29H26L20 46H9L14 28H5Z" fill="#456478"/><path d="M27 17H58V22H27M27 25H58V30H27" fill="#c6d1d1"/><path d="M18 12H24V30M30 12H34V31M39 12H43V31" fill="#b78b48"/><circle cx="20" cy="25" r="4" fill="#ffce71"/><path d="M35 40H59V50H48L43 61H33L38 49H31Z" fill="#a48352"/><path d="M47 40H62M47 46H62" stroke="#d1dbd9" stroke-width="3"/>',
  mechanic:
    '<path d="M14 23H49L53 44L43 58H17L8 42Z" fill="#4f6b7d"/><path d="M17 20V43M45 20V43" stroke="#c4954f" stroke-width="7"/><path d="M27 28L21 17L33 2L45 18L38 28Z" fill="#c4d1d5"/><path d="M25 13L39 10M22 19L43 16M27 26L39 22" stroke="#56768b" stroke-width="4"/><circle cx="30" cy="41" r="11" fill="#bf8e47"/><circle cx="30" cy="41" r="6" fill="#ffcc7e"/>',
  fighter:
    '<path d="M14 19H49L54 38L46 47V58H18V46L9 36Z" fill="#4c6b7e"/><path d="M15 12H24V29H15M28 9H37V29H28M41 12H50V29H41" fill="#cbd5d3"/><path d="M17 29V47M32 29V47M47 29V47" stroke="#c9944c" stroke-width="5"/><path d="M17 48H46V56H17Z" fill="#a3793d"/><circle cx="32" cy="33" r="6" fill="#ffcd72"/>',
  armor:
    '<path d="M21 8L31 15L42 8L60 19L53 36L46 30L49 57H15L18 30L11 36L3 19Z" fill="#4f6b7e"/><path d="M5 15H23V28H5M41 15H59V28H41" fill="#bd8a48"/><path d="M8 19H21M8 24H21M44 19H56M44 24H56" stroke="#293f50" stroke-width="2"/><path d="M22 29H42V48H22Z" fill="#273e4b"/><circle cx="32" cy="37" r="9" fill="#ca9750"/><circle cx="32" cy="37" r="5" fill="#ffe0a0"/><path d="M18 51H46" stroke="#b7cbd0" stroke-width="4"/>',
  acc: '<path d="M16 3Q15 17 27 21M48 3Q49 17 37 21" fill="none" stroke="#b98c4c" stroke-width="3"/><path d="M27 16H37V25H27Z" fill="#c0cdd0"/><path d="M26 24V19H38V24L46 27L50 23L58 31L53 35L55 43L61 45L57 55L51 53L44 59L44 63H22V59L14 54L9 57L3 47L8 44L9 35L4 31L12 23L17 27Z" fill="#bc8b45"/><circle cx="32" cy="42" r="16" fill="#344f61"/><circle cx="32" cy="42" r="11" fill="#eeae53"/><path d="M30 31L26 43H32L29 53L40 39H34L38 31Z" fill="#fff0c2"/>',
};
const labels = {
  archer: '레일궁',
  mage: '축전홀',
  warrior: '사슬톱검',
  gunner: '리벳쌍총',
  mechanic: '파일벙커',
  fighter: '피스톤권갑',
  armor: '외골격갑주',
  acc: '동력로목걸이',
};
export function machineIcon(it) {
  if (+it?.c !== 8) return null;
  const k = it.s === 'weapon' ? it.h : it.s;
  if (!shapes[k]) return null;
  return `<svg class="machineItemIcon" viewBox="0 0 64 64" role="img" aria-label="기계 ${labels[k]}" xmlns="http://www.w3.org/2000/svg"><ellipse cx="32" cy="57" rx="25" ry="5" fill="#263442" opacity=".5"/><g stroke="#202b37" stroke-width="1.3" stroke-linejoin="round">${shapes[k]}</g>${it.g >= 3 ? '<path d="M3 14V3H14M50 3H61V14M3 50V61H14M50 61H61V50" fill="none" stroke="#e3ae65" stroke-width="2"/>' : ''}</svg>`;
}
