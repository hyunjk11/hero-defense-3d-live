// 도감 탭의 '장비 / 모험' 전환 (2026-12-12).
// 모험 쪽(world/adventure.js)이 여기에 자기 화면을 등록하고, 가방 패널(ui/gear.js)이 꺼내 쓴다.
// 두 모듈이 서로를 직접 import 하지 않게 하는 작은 연결 고리.

/** @type {{ adv: null | { html: () => string, count: () => string } }} */
export const codexExtra = { adv: null };

/** 도감 본문 맨 위에 전환 버튼을 붙인다. */
export function mountCodexKinds(body, ui, rerender) {
  const adv = codexExtra.adv;
  if (!body || !adv) return;
  const onAdv = ui.cxKind === 'adv';
  body.insertAdjacentHTML(
    'afterbegin',
    `<div class="ftabs cxKinds">` +
      `<button class="ftab ${onAdv ? '' : 'on'}" data-kind="gear">장비 도감</button>` +
      `<button class="ftab ${onAdv ? 'on' : ''}" data-kind="adv">모험 도감 <small>${adv.count()}</small></button>` +
      `</div>`,
  );
  body.querySelectorAll('.cxKinds .ftab').forEach(button => {
    button.onclick = () => {
      ui.cxKind = button.dataset.kind;
      rerender();
    };
  });
}
