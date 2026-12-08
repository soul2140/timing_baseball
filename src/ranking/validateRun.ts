// 제출된 한 판 기록 검증. 클라이언트가 보낸 점수를 믿지 않고 투구 기록으로 다시 계산한다.
// 서버(Supabase Edge Function, Firebase Function 등)에 이 파일을 그대로 옮겨 쓰는 걸 전제로
// 브라우저 API에 기대지 않는 순수 함수로 둔다.

import type { RunRecord } from '../game/gameEngine';
import { judge, scorePitch } from '../game/scoring';
import { seededRandomForDate } from '../game/seedRandom';
import {
  GAME_DURATION_MS,
  SWING_LOCKOUT_MS,
  allowedTargetsMs,
  pickTargetMs,
  pitchTimeoutMs,
} from '../game/timing';

/** 1판 최대 투구 수: 모든 투구를 잠금시간 직후에 쳐도 이 이상 못 나옴 */
export const MAX_PITCHES = Math.ceil(GAME_DURATION_MS / SWING_LOCKOUT_MS);
/** 결과 연출(쉬는 시간) 한 번의 넉넉한 상한 */
export const MAX_PAUSE_PER_PITCH_MS = 2_000;
/** 시작 전·끝난 뒤 여유 */
export const WALL_SLACK_MS = 10_000;

export interface ReplayResult {
  score: number;
  homeRuns: number;
  maxCombo: number;
  usedMs: number;
}

export interface Validation {
  ok: boolean;
  reasons: string[];
  replay: ReplayResult | null;
}

export function validateRun(run: RunRecord): Validation {
  const reasons: string[] = [];
  const fail = (r: string): Validation => ({ ok: false, reasons: [...reasons, r], replay: null });

  if (run.mode !== 'free' && run.mode !== 'seed') return fail('unknown mode');
  if (run.mode === 'seed' && !/^\d{4}-\d{2}-\d{2}$/.test(run.seedKey ?? '')) return fail('bad seed key');
  if (!Array.isArray(run.pitches)) return fail('no pitches');
  if (run.pitches.length > MAX_PITCHES) return fail('too many pitches');

  const rng = run.mode === 'seed' ? seededRandomForDate(run.seedKey!) : null;
  let remaining = GAME_DURATION_MS;
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let homeRuns = 0;

  for (let i = 0; i < run.pitches.length; i++) {
    const p = run.pitches[i];
    if (!Number.isInteger(p.targetMs) || !Number.isInteger(p.elapsedMs)) return fail(`pitch ${i}: not integer ms`);
    if (remaining < 1000) return fail(`pitch ${i}: thrown after time was up`);
    if (rng) {
      const expected = pickTargetMs(rng(), remaining);
      if (p.targetMs !== expected) return fail(`pitch ${i}: target does not match seed`);
    } else if (!allowedTargetsMs(remaining).includes(p.targetMs)) {
      return fail(`pitch ${i}: impossible target`);
    }
    const timeout = pitchTimeoutMs(p.targetMs, remaining);
    if (p.timedOut) {
      if (p.elapsedMs !== timeout) return fail(`pitch ${i}: bad timeout`);
    } else if (p.elapsedMs < SWING_LOCKOUT_MS || p.elapsedMs >= timeout) {
      return fail(`pitch ${i}: elapsed out of range`);
    }
    const j = p.timedOut ? 'MISS' : judge(Math.abs(p.elapsedMs - p.targetMs));
    const s = scorePitch(j, combo);
    score += s.points;
    combo = s.combo;
    maxCombo = Math.max(maxCombo, combo);
    if (j === 'HOME_RUN') homeRuns++;
    remaining -= p.elapsedMs;
  }

  // 1초 이상 남았는데 끝났다고 내면 비정상 (중간에 끊고 제출)
  if (remaining >= 1000) reasons.push('game not finished');

  const usedMs = GAME_DURATION_MS - remaining;
  if (run.wallMs < usedMs - 1_000) reasons.push('played faster than game time');
  if (run.wallMs > usedMs + run.pitches.length * MAX_PAUSE_PER_PITCH_MS + WALL_SLACK_MS) {
    reasons.push('played abnormally long');
  }
  if (run.score !== score) reasons.push('score mismatch');
  if (run.homeRuns !== homeRuns) reasons.push('home run count mismatch');
  if (run.maxCombo !== maxCombo) reasons.push('combo mismatch');

  return { ok: reasons.length === 0, reasons, replay: { score, homeRuns, maxCombo, usedMs } };
}
