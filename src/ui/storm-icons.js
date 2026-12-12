const shapes = {
  archer:
    '<path d="M18 5Q56 28 35 47L18 59L24 43L30 31L24 18Z" fill="#508eaa"/><path d="M18 5L18 59M8 32H55" fill="none" stroke="#ddeddf" stroke-width="2"/><path d="M27 13L42 19L34 25L45 30L35 36L39 41L24 51" fill="none" stroke="#b3eff7" stroke-width="4"/><path d="M48 27L59 32L48 37" fill="#d3bc80"/>',
  mage: '<path d="M17 60L35 27" stroke="#547b90" stroke-width="6"/><path d="M27 31Q11 8 39 5Q62 9 55 30Q44 47 27 31" fill="#9785ab"/><path d="M28 23Q23 9 39 11Q53 13 47 27Q40 36 33 27Q29 22 36 19Q44 17 41 25" fill="none" stroke="#d5e4e7" stroke-width="4"/><path d="M44 39L57 36L50 46L57 45L43 59L47 47L40 48Z" fill="#9ee7f4"/>',
  warrior:
    '<path d="M45 4L55 6L46 25L49 29L31 45L21 38L34 22L30 20Z" fill="#c5e8ea"/><path d="M45 4L42 22L36 25L38 30L25 40" fill="none" stroke="#478ca8" stroke-width="4"/><path d="M13 33L37 48L32 53L9 38Z" fill="#c9af70"/><path d="M19 42L9 58L4 54L14 38" fill="#456880"/>',
  gunner:
    '<path d="M5 14H46L53 21V28H25L20 44H10L14 27H5Z" fill="#385f7d"/><path d="M8 15H46V21H8" fill="#c1e5e9"/><path d="M28 12V29M34 12V29M40 12V29" stroke="#c6ad76" stroke-width="3"/><circle cx="25" cy="26" r="4" fill="#93eafa"/><path d="M32 39L56 34L61 41L48 47L43 61L33 57L38 44Z" fill="#6799ad"/><path d="M47 37L50 45M52 35L56 43" stroke="#dfc488" stroke-width="3"/>',
  mechanic:
    '<path d="M10 24L33 16L48 28L42 49L18 52L8 37Z" fill="#426b83"/><circle cx="28" cy="34" r="14" fill="#bedcdf"/><path d="M28 20L32 30L41 28L35 38L38 46L27 40L19 45L21 34L16 27L26 28Z" fill="#608fa6"/><circle cx="28" cy="34" r="5" fill="#a4f5fc"/><path d="M38 17L55 4L57 28L48 32Z" fill="#cfbc89"/><path d="M42 18L55 14M46 24L56 21" stroke="#305572" stroke-width="3"/>',
  fighter:
    '<path d="M15 28L19 18L39 16L50 29L46 43L44 58H19L18 43L10 37Z" fill="#4a7794"/><path d="M19 26L16 7L26 19L30 24L31 4L38 19L42 23L50 8L48 34" fill="#d1e9e6"/><path d="M19 46H45V54H19Z" fill="#ceb97f"/><path d="M25 31L37 27L40 36L30 42L22 37Z" fill="#a0edfa"/><path d="M13 34L4 24L7 41L18 47M48 33L60 24L56 42L45 47" fill="#7bb0c5"/>',
  armor:
    '<path d="M22 9L29 15H36L43 9L60 21L49 35L45 28L49 56H15L19 28L12 35L3 21Z" fill="#3d637e"/><path d="M20 14L8 13L4 22L17 26L9 29L20 33L30 24ZM44 14L56 13L60 22L47 26L55 29L44 33L34 24Z" fill="#b6dfe3"/><path d="M26 25L32 19L38 25L35 36L32 42L29 36Z" fill="#90e7f5"/><path d="M21 41H44M19 48H46" stroke="#c8b581" stroke-width="3"/><path d="M17 52L9 60L30 57L32 42L35 57L55 60L47 52" fill="#7eacbd"/>',
  acc: '<path d="M14 5Q12 19 25 23M50 5Q52 19 39 23" fill="none" stroke="#d0bc86" stroke-width="3"/><circle cx="32" cy="38" r="20" fill="#c8b780"/><circle cx="32" cy="38" r="15" fill="#315874"/><path d="M32 20L36 34L50 38L36 42L32 56L28 42L14 38L28 34Z" fill="#8bcbdb"/><path d="M32 22L36 38L28 38Z" fill="#e8efe2"/><path d="M28 38H36L32 54Z" fill="#5a8fac"/><circle cx="32" cy="38" r="4" fill="#b1f1f7"/>',
};
const labels = {
  archer: '날개궁',
  mage: '소라홀',
  warrior: '번개도',
  gunner: '코일쌍총',
  mechanic: '터빈암',
  fighter: '발톱권갑',
  armor: '날개갑옷',
  acc: '항해나침반',
};
export function stormIcon(it) {
  if (+it?.c !== 7) return null;
  const k = it.s === 'weapon' ? it.h : it.s;
  if (!shapes[k]) return null;
  const rank =
    it.g >= 3
      ? '<path d="M3 15V4H14M50 4H61V15M3 49V60H14M50 60H61V49" fill="none" stroke="#91d5e2" stroke-width="2"/>'
      : '';
  return `<svg class="stormItemIcon" viewBox="0 0 64 64" role="img" aria-label="폭풍 ${labels[k]}" xmlns="http://www.w3.org/2000/svg"><ellipse cx="32" cy="56" rx="23" ry="5" fill="#172f46" opacity=".5"/><g stroke="#233c56" stroke-width="1.7" stroke-linejoin="round">${shapes[k]}</g>${rank}${it.g === 4 ? '<path d="M55 4L50 11H55L52 17L61 8H56L59 4Z" fill="#dbf9ff"/>' : ''}</svg>`;
}
