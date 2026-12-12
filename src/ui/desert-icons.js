const shapes = {
  archer:
    '<path d="M19 6L30 11L40 26L38 38L29 53L18 58L23 46L30 33L25 18Z" fill="#d6a344"/><path d="M19 6L18 58M8 32H52" fill="none" stroke="#ead6a3" stroke-width="2"/><path d="M47 27L58 32L47 37" fill="#e8c567"/><path d="M29 21L37 27L36 37L28 44" fill="none" stroke="#366782" stroke-width="4"/>',
  mage: '<path d="M28 59L33 30" stroke="#b67c3e" stroke-width="6"/><path d="M19 8H48V13H19ZM19 37H48V42H19Z" fill="#dfb85c"/><path d="M23 13V37M44 13V37" stroke="#ce9a43" stroke-width="3"/><path d="M27 14L40 14L34 25L40 36H27L32 25Z" fill="#68cbd2"/><path d="M29 31L34 25L38 34Z" fill="#edc86d"/><circle cx="34" cy="5" r="4" fill="#f4d784"/>',
  warrior:
    '<path d="M29 6Q55 8 51 26L36 36L27 47L18 40L30 28L39 22Q44 16 34 15Z" fill="#e6c36a"/><path d="M29 6L34 15Q44 16 39 22L30 28L18 40" fill="none" stroke="#fff0ba" stroke-width="3"/><path d="M14 36L32 49L28 53L10 40Z" fill="#396880"/><path d="M18 43L9 58L4 54L13 39" fill="#a7753f"/>',
  gunner:
    '<path d="M6 15H42L51 21V28H25L21 45H10L15 27H6Z" fill="#bd8f46"/><path d="M9 17H45V22H9Z" fill="#e9d393"/><path d="M18 28L24 29L20 40L14 40Z" fill="#375d77"/><circle cx="30" cy="27" r="6" fill="#346c83"/><circle cx="30" cy="27" r="3" fill="#f3cb63"/><path d="M34 36L57 34L61 40L49 46L43 60L33 56L39 43Z" fill="#d6b46d"/>',
  mechanic:
    '<path d="M12 23L37 16L48 30L41 48L17 50L8 36Z" fill="#b18443"/><path d="M37 16L54 5L54 30L48 33Z" fill="#ecd08a"/><path d="M41 18L53 14M44 23L54 20M47 28L54 26" stroke="#5b7180" stroke-width="3"/><circle cx="27" cy="34" r="10" fill="#365f77"/><circle cx="27" cy="34" r="5" fill="#f1c665"/><path d="M17 49L15 58L33 58L36 48" fill="#e1bd64"/>',
  fighter:
    '<path d="M18 25L13 10L24 14L28 24L39 22L42 10L52 6L51 27L44 42L43 57L20 57L20 42L12 33Z" fill="#b88c4a"/><path d="M13 10L24 14L28 24L20 30ZM42 10L52 6L51 27L42 30Z" fill="#eac96e"/><path d="M20 43H44V54H20Z" fill="#365a76"/><path d="M25 29L38 28L41 36L31 41L23 36Z" fill="#eec974"/>',
  armor:
    '<path d="M21 9L28 16H37L44 9L60 24L50 34L45 27L48 55H16L19 27L12 34L4 24Z" fill="#b58b4e"/><path d="M15 15L26 17L32 26L38 17L49 15L48 28L32 36L16 28Z" fill="#edc66f"/><path d="M21 33L31 38L32 53H20ZM43 33L33 38L32 53H44Z" fill="#345e77"/><path d="M23 21L20 27M28 25L26 31M37 25L39 31M42 21L45 27" stroke="#3c6d86" stroke-width="3"/><circle cx="32" cy="30" r="5" fill="#64c2ce"/>',
  acc: '<path d="M15 7Q8 25 25 31M49 7Q56 25 39 31" fill="none" stroke="#e2bc63" stroke-width="3"/><circle cx="32" cy="24" r="11" fill="#f3ca63"/><path d="M31 36Q8 22 8 41L28 49M33 36Q56 22 56 41L36 49" fill="#3c7188"/><path d="M12 34L26 42M10 41L26 46M52 34L38 42M54 41L38 46" stroke="#d4ad59" stroke-width="2"/><ellipse cx="32" cy="43" rx="8" ry="13" fill="#e4b955"/><ellipse cx="32" cy="42" rx="4" ry="9" fill="#59bcc5"/>',
};
export function desertIcon(it) {
  if (+it?.c !== 6) return null;
  const key = it.s === 'weapon' ? it.h : it.s,
    shape = shapes[key];
  if (!shape) return null;
  const trim =
    it.g >= 3
      ? '<path d="M4 15V5H15M49 5H59V15M4 49V59H15M49 59H59V49" fill="none" stroke="#d1ab58" stroke-width="2"/>'
      : '';
  return `<svg class="desertItemIcon" viewBox="0 0 64 64" role="img" aria-label="태양묘 ${{ archer: '활', mage: '모래시계 홀', warrior: '코페시', gunner: '쌍권총', mechanic: '파쇄암', fighter: '집게 권갑', armor: '황금갑주', acc: '풍뎅이 인장' }[key]}" xmlns="http://www.w3.org/2000/svg"><ellipse cx="32" cy="55" rx="23" ry="5" fill="#2d251c" opacity=".5"/><g stroke="#57472d" stroke-width="1.7" stroke-linejoin="round">${shape}</g>${trim}${it.g === 4 ? '<circle cx="54" cy="10" r="3" fill="#ffec94"/>' : ''}</svg>`;
}
