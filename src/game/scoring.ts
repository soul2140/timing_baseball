// 판정·점수·비거리. 입력은 정수 ms 오차.

export type Judgement = 'HOME_RUN' | 'LONG_HIT' | 'HIT' | 'FOUL' | 'MISS';

export const JUDGEMENT_LABEL: Record<Judgement, string> = {
  HOME_RUN: 'HOME RUN',
  LONG_HIT: 'LONG HIT',
  HIT: 'HIT',
  FOUL: 'FOUL',
  MISS: 'MISS',
};

/** 판정 기준(ms, 이하 포함) */
export const LIMITS = { HOME_RUN: 25, LONG_HIT: 70, HIT: 140, FOUL: 250 } as const;

export const BASE_POINTS: Record<Judgement, number> = {
  HOME_RUN: 300,
  LONG_HIT: 160,
  HIT: 90,
  FOUL: 0,
  MISS: 0,
};

export function judge(errorMs: number): Judgement {
  const e = Math.abs(Math.round(errorMs));
  if (e <= LIMITS.HOME_RUN) return 'HOME_RUN';
  if (e <= LIMITS.LONG_HIT) return 'LONG_HIT';
  if (e <= LIMITS.HIT) return 'HIT';
  if (e <= LIMITS.FOUL) return 'FOUL';
  return 'MISS';
}

/** 연속 홈런 점수: 300, 400, 500, 600, 600 ... */
export function homeRunPoints(combo: number): number {
  return BASE_POINTS.HOME_RUN + Math.min((Math.max(1, combo) - 1) * 100, 300);
}

/** 한 투구의 점수와 새 콤보. 홈런이 아니면 콤보는 즉시 0 */
export function scorePitch(j: Judgement, prevCombo: number): { points: number; combo: number } {
  if (j === 'HOME_RUN') {
    const combo = prevCombo + 1;
    return { points: homeRunPoints(combo), combo };
  }
  return { points: BASE_POINTS[j], combo: 0 };
}

// 비거리: 정확할수록 멀리. 오차 구간 안에서 선형으로 (같은 오차 = 같은 비거리)
const DISTANCE: Partial<Record<Judgement, [number, number, number, number]>> = {
  // [오차 시작, 오차 끝, 그때 비거리(최대), 비거리(최소)]
  HOME_RUN: [0, 25, 165, 130],
  LONG_HIT: [26, 70, 129, 95],
  HIT: [71, 140, 94, 55],
};

export function distanceFor(j: Judgement, errorMs: number): number | null {
  const d = DISTANCE[j];
  if (!d) return null;
  const [e0, e1, far, near] = d;
  const t = (Math.min(Math.max(Math.abs(errorMs), e0), e1) - e0) / (e1 - e0);
  return Math.round(far - t * (far - near));
}
