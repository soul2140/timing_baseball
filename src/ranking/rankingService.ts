// 랭킹 창구. 화면은 이 인터페이스만 안다 → 나중에 Supabase/Firebase 구현으로 바꿔 끼우면 끝.

import type { RunRecord } from '../game/gameEngine';

export type BoardId = 'all' | `seed:${string}`;

export function boardFor(run: Pick<RunRecord, 'mode' | 'seedKey'>): BoardId {
  return run.mode === 'seed' ? `seed:${run.seedKey}` : 'all';
}

export interface LeaderboardEntry {
  id: string;
  name: string;
  score: number;
  homeRuns: number;
  maxCombo: number;
  at: number;
}

export interface MyRank {
  rank: number;
  total: number;
  /** 상위 몇 % (0.1~100, 소수 첫째 자리) */
  topPercent: number;
}

export interface SubmitResult {
  accepted: boolean;
  reasons: string[];
  entry?: LeaderboardEntry;
}

export interface RankingService {
  /** 로컬 mock이면 true → 화면에 '이 기기 기록 기준' 표시 */
  readonly isLocal: boolean;
  submitScore(run: RunRecord, name?: string): Promise<SubmitResult>;
  getLeaderboard(board: BoardId, limit?: number): Promise<LeaderboardEntry[]>;
  getMyRank(board: BoardId, score: number): Promise<MyRank>;
}
