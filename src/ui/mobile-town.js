// 어플 마을 버튼 줄: 자주 쓰는 것만 두고 나머지(연구소·상점·여신탑·도감)는 '더보기'로 묶는다.
// 어떤 버튼이 묶이는지는 mobile-app.css 가 고르고, 여기서는 여닫기만 한다.
import { mobileApp } from './mobile-mode.js';

const rail = mobileApp && globalThis.document?.getElementById('twRail');
if (rail) {
  const more = document.createElement('button');
  more.id = 'twMore';
  more.type = 'button';
  more.className = 'gbtn railBtn';
  more.setAttribute('aria-expanded', 'false');
  more.innerHTML = '<i class="moreDots">⋯</i><span>더보기</span>';
  rail.append(more);
  const show = on => {
    rail.classList.toggle('railMore', on);
    more.setAttribute('aria-expanded', String(on));
  };
  more.addEventListener('click', e => {
    e.stopPropagation();
    show(!rail.classList.contains('railMore'));
  });
  // 묶인 버튼을 누르거나 바깥을 누르면 닫는다 (버튼 자체의 동작은 그대로 실행된다)
  document.addEventListener('click', e => {
    if (e.target.closest?.('#twMore')) return;
    show(false);
  }, true); // 레일 버튼이 전파를 막으므로 캡처 단계에서 받는다
}
