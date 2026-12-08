// 게임 진행(상태 기계). 시간은 바깥에서 performance.now() 값을 넣어 준다 → 테스트에서 시계를 마음대로.
//
// 시간 규칙
// - 투구가 시작될 때 pitchStartedAt 기록
// - 스윙: actualElapsed = now - pitchStartedAt (정수 ms), remainingMs -= actualElapsed
// - 결과 보여주는 짧은 쉬는 시간(0.5~0.8초)은 게임 시간에서 빠지지 않는다
// - 남은 시간이 1초 미만이면 더 던질 정수 목표가 없으므로 게임 종료

import { distanceFor, judge, scorePitch, type Judgement } from './scoring';
import { seededRandomForDate } from './seedRandom';
import {
  GAME_DURATION_MS,
  SWING_LOCKOUT_MS,
  pickTargetMs,
  pitchTimeoutMs,
  toElapsedMs,
} from './timing';

export type GameMode = 'free' | 'seed';
export type Phase = 'idle' | 'pitching' | 'result' | 'over';

export interface PitchRecord {
  index: number;
  targetMs: number;
  elapsedMs: number;
  errorMs: number;
  judgement: Judgement;
  points: number;
  combo: number;
  distance: number | null;
  timedOut: boolean;
}

export interface CurrentPitch {
  index: number;
  targetMs: number;
  startedAt: number;
  timeoutMs: number;
}

export interface GameOptions {
  mode: GameMode;
  /** 오늘의 시드일 때 날짜 키 (YYYY-MM-DD) */
  seedKey?: string;
  /** 자유판 난수 (테스트용으로 바꿀 수 있음) */
  random?: () => number;
}

/** 랭킹에 내는 한 판 기록. 서버는 이걸 다시 계산해서 검증한다 (validateRun) */
export interface RunRecord {
  mode: GameMode;
  seedKey: string | null;
  score: number;
  homeRuns: number;
  maxCombo: number;
  pitches: Pick<PitchRecord, 'targetMs' | 'elapsedMs' | 'timedOut'>[];
  /** 실제 벽시계 기준 플레이 시간 (쉬는 시간 포함) */
  wallMs: number;
}

export class GameEngine {
  readonly mode: GameMode;
  readonly seedKey: string | null;
  private readonly freeRandom: () => number;
  private rng: () => number = Math.random;

  phase: Phase = 'idle';
  remainingMs = GAME_DURATION_MS;
  score = 0;
  combo = 0;
  maxCombo = 0;
  homeRuns = 0;
  pitches: PitchRecord[] = [];
  current: CurrentPitch | null = null;
  private startedWallAt = 0;
  private endedWallAt = 0;

  constructor(opts: GameOptions) {
    this.mode = opts.mode;
    this.seedKey = opts.mode === 'seed' ? (opts.seedKey ?? null) : null;
    if (opts.mode === 'seed' && !this.seedKey) throw new Error('seed mode needs seedKey');
    this.freeRandom = opts.random ?? Math.random;
    this.reset(0);
  }

  /** 새 판 (재시작도 이것) */
  reset(now: number): void {
    this.phase = 'idle';
    this.remainingMs = GAME_DURATION_MS;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.homeRuns = 0;
    this.pitches = [];
    this.current = null;
    this.startedWallAt = now;
    this.endedWallAt = now;
    // 시드 모드는 판마다 같은 수열을 처음부터
    this.rng = this.mode === 'seed' ? seededRandomForDate(this.seedKey!) : this.freeRandom;
  }

  /** 다음 공을 던진다. 던질 수 없으면(남은 1초 미만) 게임 종료하고 null */
  startPitch(now: number): CurrentPitch | null {
    if (this.phase === 'over' || this.phase === 'pitching') return this.current;
    const targetMs = pickTargetMs(this.rng(), this.remainingMs);
    if (targetMs === null) {
      this.finish(now);
      return null;
    }
    this.current = {
      index: this.pitches.length,
      targetMs,
      startedAt: now,
      timeoutMs: pitchTimeoutMs(targetMs, this.remainingMs),
    };
    this.phase = 'pitching';
    return this.current;
  }

  /** 투구 중 경과시간 (화면 표시용 · 판정과 같은 기준) */
  elapsedAt(now: number): number {
    if (!this.current || this.phase !== 'pitching') return 0;
    return Math.min(toElapsedMs(this.current.startedAt, now), this.current.timeoutMs);
  }

  /** 화면에 보여줄 남은 시간 */
  remainingAt(now: number): number {
    return Math.max(0, this.remainingMs - this.elapsedAt(now));
  }

  /** 스윙. 무시된 입력이면 null */
  swing(now: number): PitchRecord | null {
    if (this.phase !== 'pitching' || !this.current) return null;
    const elapsed = toElapsedMs(this.current.startedAt, now);
    if (elapsed >= this.current.timeoutMs) return this.resolve(this.current.timeoutMs, true, now);
    if (elapsed < SWING_LOCKOUT_MS) return null;
    return this.resolve(elapsed, false, now);
  }

  /** 매 프레임 호출: 너무 늦으면 자동 MISS */
  update(now: number): PitchRecord | null {
    if (this.phase !== 'pitching' || !this.current) return null;
    if (toElapsedMs(this.current.startedAt, now) >= this.current.timeoutMs) {
      return this.resolve(this.current.timeoutMs, true, now);
    }
    return null;
  }

  private resolve(elapsedMs: number, timedOut: boolean, now: number): PitchRecord {
    const cur = this.current!;
    const used = Math.min(elapsedMs, this.remainingMs);
    const errorMs = Math.abs(used - cur.targetMs);
    // 안 치고 넘어간 공은 항상 MISS (게임 시간이 목표 근처에서 끝나도 홈런이 되면 안 됨)
    const judgement = timedOut ? 'MISS' : judge(errorMs);
    const { points, combo } = scorePitch(judgement, this.combo);
    const rec: PitchRecord = {
      index: cur.index,
      targetMs: cur.targetMs,
      elapsedMs: used,
      errorMs,
      judgement,
      points,
      combo,
      distance: distanceFor(judgement, errorMs),
      timedOut,
    };
    this.remainingMs -= used;
    this.score += points;
    this.combo = combo;
    this.maxCombo = Math.max(this.maxCombo, combo);
    if (judgement === 'HOME_RUN') this.homeRuns++;
    this.pitches.push(rec);
    this.current = null;
    if (this.remainingMs < 1000) this.finish(now);
    else this.phase = 'result';
    return rec;
  }

  private finish(now: number): void {
    this.phase = 'over';
    this.current = null;
    this.endedWallAt = now;
  }

  get isOver(): boolean {
    return this.phase === 'over';
  }

  toRun(): RunRecord {
    return {
      mode: this.mode,
      seedKey: this.seedKey,
      score: this.score,
      homeRuns: this.homeRuns,
      maxCombo: this.maxCombo,
      pitches: this.pitches.map(({ targetMs, elapsedMs, timedOut }) => ({ targetMs, elapsedMs, timedOut })),
      wallMs: Math.max(0, Math.round(this.endedWallAt - this.startedWallAt)),
    };
  }
}
