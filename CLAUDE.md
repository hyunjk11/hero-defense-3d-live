# 판타지 디펜스 (hero-defense-3d-live) 작업 안내

three.js 정적 ES 모듈 게임. 빌드 단계 없음. GitHub Pages로 배포되고(main 푸시 후 2~3분),
서버는 Firebase Cloud Functions(`gameApi`, asia-northeast3) + Firestore.
모듈 경계와 저장 규칙의 자세한 설명은 `docs/DEVELOPMENT.md`.

## 작업 순서

1. `src/`, `style.css`, `index.html`을 고친다.
2. `node scripts/stamp-browser-release.mjs` — 모듈 버전 스탬프. `index.html`이 바뀌므로 같이 커밋한다.
3. `node tests/run-all.mjs` — 몇 분 걸린다. 다른 명령과 동시에 돌리지 않는다.
4. 커밋 후 main에 푸시. 라이브에서 새 버전(`?v=` 값)이 뜨는지 확인하고 직접 플레이해 본다.

## 테스트

- 기준선: 통과 216 / 실패 33 (2026-12-12). 실패 목록이 기준과 같으면 통과로 본다.
  새 실패가 하나라도 생기면 고치고 나서 커밋한다.
- 테스트 약 80개는 소스 파일을 **글자 그대로 읽어** 함수 본문을 잘라 실행하거나 문자열을 찾는다.
  그래서 형식만 바꿔도 깨진다. 아래 "형식" 절 참고.
- 잘라 실행되는 함수(`castSkill`, `world/growth.js`의 `recalc`, `waves.js`, `ui/autowave.js`,
  `ui/gear.js`의 대장간 부분 등)에 새 전역 식별자를 넣으면 ReferenceError가 난다.
  `autowave.js`에서는 `G.` 속성 접근만 안전하다.
- `G.xxx` 속성을 새로 만들면 `node tests/gregistry.mjs --write`로 `docs/G_REGISTRY.md`를 갱신한다.
- 새 localStorage 키는 `hd3d_live_` 로 시작해야 한다. 최신 이모지는 `tests/icons.test.mjs`가 막는다.
- `src/data/`의 서버 공용 파일(monsters, stages, hard 등)은 서버 검증과 맞물려 있다. 함부로 바꾸지 않는다.

## 형식

- 2026-12-12에 테스트가 글자로 읽지 않는 파일 155개를 Prettier로 정렬했다
  (`printWidth 120`, 작은따옴표, 화살표 함수 괄호 생략).
- 나머지 약 150개(`src/ui/gear.js`, `src/heroes/hero.js` 등)는 한 줄에 여러 문장을 붙여 쓴 옛 형식 그대로다.
  이 파일들을 정렬하려면 그 파일을 읽는 테스트를 같이 고쳐야 한다. 한 번에 한 파일씩, 테스트와 함께.
- 옛 형식 파일을 고칠 때: **줄 끝에 `//` 주석을 달지 않는다.** 같은 줄 뒤쪽 코드가 주석이 된다.
- 새 파일은 Prettier 형식으로 쓴다. 한 줄에 한 문장.
- 아이디와 CSS 클래스는 전역이다. 새 이름을 만들기 전에 `index.html`, `style.css`, `src/`에서 검색한다
  (`adv*`는 전직(advance), `adventure*`/`advPick`/`advBook*`은 모험).

## 화면 확인

- 로컬: `?test=1` + `G.sim(초)`로 시간 수동 진행. 모험 기능은 `G.advForce = true`.
- 라이브: `?town=1`(마을), `?stage=1-1&run=1`(전투). 연습장은 마을의 `#twPractice`로만 들어간다.
- 테스트 전에 소리를 끈다: localStorage `hd3d_live_audio`를
  `{"bgm":0,"sfx":0,"bgmOn":false,"sfxOn":false,"bgMute":true}`로.
- 좁은 화면(452×840)과 넓은 화면(1280×800)을 둘 다 본다.

## 서버 응답 (2026-12-12 측정, 서버가 깨어 있을 때)

- 묶음 처리 동작(분해·창고·장착·연구 등, `hd3d_gear_batch`): 요청 1번, 0.1~0.25초.
- 그 밖의 장비 동작(강화·잠금·제작 등)과 각성: 요청 1번 + 재조회 2번, 0.3~0.45초.
- `cloud-functions/options.mjs`는 `minInstances: 0` — 한동안 요청이 없으면 첫 요청이 느릴 수 있다.
