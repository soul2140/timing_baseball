// 시간 규칙. 모든 판정은 정수 밀리초(ms)로 해서 부동소수점 경계 흔들림을 없앤다.

/** 한 판 = 정확히 60초 (투구 중 실제 경과시간만 차감) */
export const GAME_DURATION_MS = 60_000;
export const MIN_TARGET_SEC = 1;
export const MAX_TARGET_SEC = 5;
/** 공이 손을 떠난 직후 이 시간 안의 입력은 무시 (연타·더블탭 오입력 방지) */
export const SWING_LOCKOUT_MS = 250;
/** 목표 시간 + 이 시간까지 안 치면 자동 MISS (MISS 기준 250ms보다 조금 길게) */
export const LATE_LIMIT_MS = 300;

/** 남은 시간에서 고를 수 있는 목표 시간 후보(ms). 항상 1000의 배수, 남은 시간 이하 */
export function allowedTargetsMs(remainingMs: number): number[] {
  const maxSec = Math.min(MAX_TARGET_SEC, Math.floor(remainingMs / 1000));
  const out: number[] = [];
  for (let s = MIN_TARGET_SEC; s <= maxSec; s++) out.push(s * 1000);
  return out;
}

/**
 * u ∈ [0,1) 하나로 목표 시간을 고른다. 후보가 없으면(남은 시간 1초 미만) null.
 * 자유판은 Math.random(), 오늘의 시드는 날짜 시드 난수의 u를 넣는다.
 */
export function pickTargetMs(u: number, remainingMs: number): number | null {
  const options = allowedTargetsMs(remainingMs);
  if (options.length === 0) return null;
  const i = Math.min(options.length - 1, Math.max(0, Math.floor(u * options.length)));
  return options[i];
}

/** 이 투구가 자동으로 끝나는 경과시간 (남은 게임 시간을 넘지 않음) */
export function pitchTimeoutMs(targetMs: number, remainingMs: number): number {
  return Math.min(targetMs + LATE_LIMIT_MS, remainingMs);
}

/** performance.now() 두 값의 차이를 정수 ms로 */
export function toElapsedMs(startedAt: number, now: number): number {
  return Math.max(0, Math.round(now - startedAt));
}

/** 화면 표시용: ms → "3.000" */
export function formatSec(ms: number, digits = 3): string {
  return (Math.max(0, ms) / 1000).toFixed(digits);
}
