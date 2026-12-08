// 게임 이미지 한곳. 원본은 assets/original (ZIP 그대로), 여기선 scripts/optimize_assets.py로 다듬은 WebP.
import baseballFast from '../assets/baseball-fast.webp';
import baseball from '../assets/baseball.webp';
import batterReady from '../assets/batter-ready.webp';
// ZIP의 batter-run.png 그림이 실제로는 '팔로스루'(배트가 등 뒤로 감긴) 자세라 그걸 쓴다.
// batter-followthrough.png 는 왼쪽을 보는 대기 자세(좌우 반전)라 지금은 안 씀 → 좌타 확장 때 후보.
import batterFollow from '../assets/batter-run.webp';
import batterSwing from '../assets/batter-swing.webp';
import crown from '../assets/crown.webp';
import foul from '../assets/foul.webp';
import hit from '../assets/hit.webp';
import homePlate from '../assets/home-plate.webp';
import homeRun from '../assets/home-run.webp';
import longHit from '../assets/long-hit.webp';
import miss from '../assets/miss.webp';
import trophy from '../assets/trophy.webp';
import type { Judgement } from '../game/scoring';

export const IMG = {
  batterReady,
  batterSwing,
  batterFollow,
  baseball,
  baseballFast,
  homePlate,
  crown,
  trophy,
};

export const RESULT_IMG: Record<Judgement, string> = {
  HOME_RUN: homeRun,
  LONG_HIT: longHit,
  HIT: hit,
  FOUL: foul,
  MISS: miss,
};

const ALL = [...Object.values(IMG), ...Object.values(RESULT_IMG)];

/** 첫 투구 전에 전부 받아서 디코딩까지 끝내 둔다 (치는 순간 그림이 늦게 뜨지 않게) */
export function preloadAssets(): Promise<void> {
  return Promise.all(
    ALL.map((src) => {
      const img = new Image();
      img.src = src;
      return img.decode().catch(() => undefined);
    }),
  ).then(() => undefined);
}
