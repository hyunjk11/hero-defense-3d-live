# 배경음악 출처

| 파일 | 쓰는 곳 | 출처 |
|---|---|---|
| `town.mp3`, `battle.mp3`, `boss.mp3` | 마을·준비, 공용 전투(던전 등), 중간 보스 | 기존 파일. `src/audio/audio.js` 첫머리에 OpenGameArt CC0로 적혀 있음 |
| `ch1.mp3` ~ `ch10.mp3` | 1~10장 전투 | Google Lyria 4(`lyria-4`, Gemini API)로 생성 · 2026-12-16 |
| `ch1_boss.mp3` ~ `ch10_boss.mp3` | 1~10장 장 보스 | 위와 같음 |

## Lyria 생성곡

- 글로 쓴 지시문만으로 만들었고, 다른 곡이나 음원을 참고로 넣지 않았다.
- Gemini API 추가 약관(https://ai.google.dev/gemini-api/terms, 2026-12-16 확인): Google은 생성물의 소유권을 주장하지 않는다.
  같거나 비슷한 결과가 다른 사람에게도 나올 수 있고, 사용 책임은 사용하는 쪽에 있다. CC0 같은 공개 라이선스는 아니다.
- 생성 원본에는 SynthID 워터마크(들리지 않음)가 들어 있다.
- 후처리: 앞뒤 조용한 부분 자르기, 음량 맞추기(RMS 약 -16dBFS), 끝 1.2초 줄이기, 112kbps MP3 변환.
