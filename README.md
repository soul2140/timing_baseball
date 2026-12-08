# TIMING BASEBALL

60초 동안 목표 시간(1~5초, 정수)에 딱 맞춰 스윙하는 웹게임.

- **SWING 버튼 없음.** PC는 화면 아무 곳 클릭 또는 Space, 모바일은 화면 아무 곳 터치 = 스윙
- 스윙은 `pointerdown`(+ `keydown` Space)에서만 처리 — `click`은 안 들어서 한 번 누름이 두 번 치는 일 없음. 투구 중(PLAYING)일 때만 받고, 결과 보여주는 중엔 무시
- 오차 ≤ 0.025s HOME RUN(300, 연속 홈런 +100씩 최대 600) · ≤ 0.070s LONG HIT(160) · ≤ 0.140s HIT(90) · ≤ 0.250s FOUL · 그 이상 MISS
- 투구 중 실제 경과시간만 60초에서 빠짐 (결과 보여주는 0.6~0.8초는 안 빠짐)

## 실행

```bash
npm install
npm run dev        # 개발 서버
npm test           # 단위 테스트 (vitest)
npm run build      # 타입 검사 + 배포용 빌드 → dist/
npm run preview    # dist 미리보기
npm run test:e2e   # 브라우저 smoke 테스트 (Playwright, PC에 깔린 Edge 사용. PW_CHANNEL=chrome 으로 변경 가능)
```

## 구조

```
src/
  game/       timing.ts(시간 규칙) · scoring.ts(판정·점수·비거리) · seedRandom.ts(오늘의 시드) · gameEngine.ts(진행)
  ranking/    rankingService.ts(인터페이스) · localRankingService.ts(localStorage mock) · validateRun.ts(점수 재계산 검증) · index.ts(구현 선택)
  ranking/myRecords.ts  내 최고 기록 (MY RANK 탭)
  ui/         StartScreen · GameScreen · ResultScreen(GLOBAL/TODAY/MY RANK) · Leaderboard · AdSlot · Scene(옆모습 타석) · assets.ts(이미지 목록·미리 불러오기)
  assets/     게임용 WebP (scripts/optimize_assets.py 가 만듦)
assets/original/  에셋 ZIP 원본 PNG (sprite-sheet는 개별 파일과 중복이라 제외)
e2e/          smoke.spec.ts (가짜 시계로 HOME RUN·60초 종료·재시작·터치·시드 확인)
```

- 판정은 `performance.now()` 기준 정수 ms. 화면 타이머도 같은 값(`engine.remainingAt(now)`)을 그린다.
- 오늘의 시드: 한국 시간 날짜 → FNV-1a 해시 → mulberry32. 같은 날 같은 투구 순서.
- 랭킹 서버를 붙일 때: `RankingService`를 구현하고 `src/ranking/index.ts`에서 고르기. 서버는 `validateRun()`으로 투구 기록을 다시 계산해 점수·콤보·투구 수·플레이 시간을 검증.

## 에셋

ZIP(`timing-baseball-assets.zip`) 원본은 `assets/original/`. 게임엔 여백을 잘라 WebP로 바꾼 `src/assets/`를 쓴다 (약 1.4MB → 190KB).
원본을 바꾸면 `python scripts/optimize_assets.py` (Pillow 필요).

- 파일 이름과 그림이 다른 것: `batter-run.png` 그림이 실제로는 팔로스루 자세라 팔로스루로 쓰고, `batter-followthrough.png`는 왼쪽을 보는 대기 자세라 안 씀 (좌타 확장 때 후보)
- 안 쓰는 것: `bat.png`(타자 그림에 배트 있음), `stadium-icon.png`, `batter-followthrough.png`

## 환경변수 (`.env.example`)

| 이름 | 개발 | 운영 |
|---|---|---|
| `VITE_ADS_ENABLED` | `false` (회색 자리 표시) | `true` |
| `VITE_ADSENSE_CLIENT` | - | `ca-pub-…` |
| `VITE_ADSENSE_SLOT_START` / `VITE_ADSENSE_SLOT_RESULT` | - | 광고 단위 ID |

광고는 시작·결과 화면 맨 아래에만. 게임 화면에는 없음.

## 배포

- **GitHub Pages**: Settings → Pages → Source = GitHub Actions. `main`에 push하면 `.github/workflows/deploy.yml`이 테스트·빌드·배포.
- **Vercel**: 저장소 Import → Framework Vite (Build `npm run build`, Output `dist`) → Environment Variables에 위 값.
