// 개발·서버 없는 MVP용 랭킹: 이 기기 localStorage에 저장. 제출 전 검증은 서버와 같은 validateRun.

import type { RunRecord } from '../game/gameEngine';
import type { BoardId, LeaderboardEntry, MyRank, RankingService, SubmitResult } from './rankingService';
import { boardFor } from './rankingService';
import { validateRun } from './validateRun';

const KEY = 'tb.ranking.v1';
const KEEP_PER_BOARD = 100;

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;
type Store = Record<string, LeaderboardEntry[]>;

export class LocalRankingService implements RankingService {
  readonly isLocal = true;
  constructor(private readonly storage: StorageLike) {}

  private read(): Store {
    try {
      const raw = this.storage.getItem(KEY);
      const data = raw ? JSON.parse(raw) : {};
      return data && typeof data === 'object' ? data : {};
    } catch {
      return {};
    }
  }

  private write(store: Store): void {
    try {
      this.storage.setItem(KEY, JSON.stringify(store));
    } catch {
      /* 저장 공간이 없거나 막혀 있어도 게임은 계속 */
    }
  }

  async submitScore(run: RunRecord, name = 'YOU'): Promise<SubmitResult> {
    const v = validateRun(run);
    if (!v.ok) return { accepted: false, reasons: v.reasons };
    const entry: LeaderboardEntry = {
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      name,
      score: run.score,
      homeRuns: run.homeRuns,
      maxCombo: run.maxCombo,
      at: Date.now(),
    };
    const store = this.read();
    const board = boardFor(run);
    store[board] = [...(store[board] ?? []), entry]
      .sort(byScore)
      .slice(0, KEEP_PER_BOARD);
    this.write(store);
    return { accepted: true, reasons: [], entry };
  }

  async getLeaderboard(board: BoardId, limit = 10): Promise<LeaderboardEntry[]> {
    return [...(this.read()[board] ?? [])].sort(byScore).slice(0, limit);
  }

  async getMyRank(board: BoardId, score: number): Promise<MyRank> {
    const list = this.read()[board] ?? [];
    const better = list.filter((e) => e.score > score).length;
    const total = Math.max(1, list.length);
    const rank = Math.min(better + 1, total);
    return { rank, total, topPercent: Math.max(0.1, Math.round((rank / total) * 1000) / 10) };
  }
}

function byScore(a: LeaderboardEntry, b: LeaderboardEntry): number {
  return b.score - a.score || a.at - b.at;
}
