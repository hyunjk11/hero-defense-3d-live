// 신화 장비 '구미호 천령' 전용 아이콘 (2026-12-19, 그림 3장: img/gumiho-*.webp). 다른 장비는 null → 기존 아이콘.
const NAMES = { weapon: '구미호 천령 권갑', armor: '구미호 천령 도복', acc: '구미호 방울 목걸이' };
export const mythIcon = it =>
  it && it.set === 'gumiho' && NAMES[it.s]
    ? `<img class="cuteGear mythGearImg" src="img/gumiho-${it.s}.webp" alt="" aria-label="${NAMES[it.s]}" draggable="false">`
    : null;
