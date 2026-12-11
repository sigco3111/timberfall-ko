# Timberfall 한국어판 (비공식)

[Patch](https://patch.gg/games/blendi/timberfall)의 1인칭 철거 게임 **Timberfall**을 한국어로 옮긴 비공식 한글판입니다. 원작(blendi / Patch)과는 관련이 없는 번역본입니다.

**플레이:** https://sigco3111.github.io/timberfall-ko/ (WebGPU 필요)

[![Timberfall 한국어판](screenshots/title.png)](https://sigco3111.github.io/timberfall-ko/)

## 목차

- [스크린샷](#스크린샷)
- [소개](#소개)
- [도구](#도구)
- [조작](#조작)
- [실행 방법](#실행-방법)
- [한글화 내용](#한글화-내용)
- [원작과 다른 점: 효과음](#원작과-다른-점-효과음)
- [바람 노출의 격자 판정](#바람-노출의-격자-판정)
- [검증 범위와 한계](#검증-범위와-한계)
- [라이선스와 원작 크레딧](#라이선스와-원작-크레딧)

## 스크린샷

화면은 한글화된 HUD와 메뉴를 렌더링한 것입니다. 제작 환경에서 WebGPU를 쓸 수 없어 3D 장면은 담지 못했습니다.

| 시작 화면 | 플레이 HUD | 결과 화면 |
|---|---|---|
| ![시작](screenshots/title.png) | ![HUD](screenshots/play.png) | ![결과](screenshots/end.png) |

## 소개

모든 기둥, 들보, 벽돌, 널빤지, 유리, 돌이 GPU에서 계산되는 실제 강체이고 서로 용접되어 있는 철거 게임입니다. 지지대를 잃은 구조물은 처지고, 갈라지고, 무너집니다.

- 레벨 1 **홀린 방앗간**: 벽돌 채움벽, 유리창, 왕대공 지붕, 급수탑이 있는 2층 목골조 건물
- 레벨 2 **홀린 벡 다리**: 돌 약 1,000개로 쌓은 아치 다리. 아치 고리를 끊어야만 무너집니다.
- 각 레벨 3분, 별 1~3개. 이후에는 시간 제한 없이 계속 부술 수 있습니다.
- **재해 모드**: 토네이도(EF0~EF5), 지진(규모 5~9), 화재와 시간대 변경(오후·해질녘·밤)

## 도구

- **큰 망치**: 누르고 있다가 떼면 휘두릅니다. 벽돌, 널빤지, 기와, 유리를 부숩니다.
- **폭약**: 최대 5개를 붙이고 한꺼번에 터뜨립니다. 기둥과 강철 다리를 날려 버립니다.
- **대포**: 쇠공 20발. 벽과 창문을 뚫습니다.

## 조작

WASD 이동, 마우스 시점(클릭하면 포인터 고정, Esc 일시정지), 좌클릭 사용, 1~3 또는 휠로 도구 전환, 우클릭 또는 Q로 폭약 기폭, Space 점프, Shift 달리기, C 웅크리기, R 다시 시작. 재해 모드에서는 1~6 도구, 우클릭 강도, E 보조 설정, T 시간대. 게임패드도 지원합니다.

## 실행 방법

Node 20 이상이 필요합니다.

```sh
npm ci
npm run dev        # http://127.0.0.1:5341
npm run build      # docs/ 에 정적 파일 생성 (GitHub Pages가 docs/ 를 서비스)
```

브라우저는 WebGPU를 지원해야 합니다: Chrome·Edge 113 이상, Safari 26, Windows의 Firefox 141 이상.

## 한글화 내용

- 화면 UI 전체(제목·도움말 카드, 작업 카드, 도구 막대, 힌트, 조준점 라벨, 결과, 일시정지, 로딩, 오류 안내), 두 레벨 이름과 설명, 게임패드 안내, 크레딧 오버레이
- 한글 표시용 Noto Sans KR 웹폰트를 함께 포함
- 게임 제목 "Timberfall"은 원문 그대로 둠

## 원작과 다른 점: 효과음

원작의 충돌·폭발·파괴 녹음 효과음 98종은 Sonniss GDC 번들 라이선스상 파일로 재배포할 수 없어, 원작 저장소에도 들어 있지 않습니다. 이 한글판도 포함하지 않으며 코드로 합성한 소리와 음악만 재생됩니다. 그래서 원작 대비 충돌음이 얇게 들립니다. 자세한 내용은 `MISSING_ASSETS.md`를 참고하세요.

## 바람 노출의 격자 판정

[`src/disasters/exposure.ts`](src/disasters/exposure.ts)는 건물 부재를 25cm 격자에 넣고 각 부재에서 9방향으로 최대 14m까지 앞을 봅니다. 막히지 않은 방향 수를 `open`이라 하면 노출도는 `min(1, open / 3)`입니다. 두 방향이 열리면 약 0.67, 세 방향 이상이면 1입니다. 외벽이 없어지면 안쪽 부재에 도달하는 경로가 열릴 수 있습니다. 격자는 한 프레임에 모두 다시 만들지 않고 작업을 나누고, 판정은 완성된 격자를 읽습니다.

## 검증 범위와 한계

- README 보강 시 노출 계산식과 방향 수를 소스에서 확인했습니다. 이미지는 기존 한국어판 실행 캡처입니다.
- 모든 재해와 구조물 붕괴, 성능과 실제 풍동 결과를 검증한 것은 아닙니다.

## 라이선스와 원작 크레딧

- 코드: MIT ([LICENSE](LICENSE)). 원작 © 2026 Patch, 일부 Steven Bobyn (three-voxel-destruction)
- 물리: Steven Bobyn의 [three-avbd](https://github.com/sbobyn/three-avbd) (MIT), three.js (MIT)
- 아트: Poly Haven·ambientCG 텍스처와 모델 CC0, 음악은 생성음 CC0 ([LICENSE-ART](LICENSE-ART))
- 폰트: Barlow Condensed, Inter, Noto Sans KR (SIL OFL 1.1)
- 원작: https://patch.gg/games/blendi/timberfall / https://git.patch.gg/blendi/timberfall.git
- 자세한 목록: [CREDITS.md](CREDITS.md)
