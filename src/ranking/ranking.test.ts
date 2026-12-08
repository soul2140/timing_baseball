import { describe, expect, it } from 'vitest';
import { GameEngine, type RunRecord } from '../game/gameEngine';
import { LocalRankingService } from './localRankingService';
import { validateRun } from './validateRun';

function playGame(mode: 'free' | 'seed', offset: (i: number) => number, seedKey = '2026-12-08'): RunRecord {
  const engine = new GameEngine({ mode, seedKey });
  let t = 0;
  engine.reset(t);
  let i = 0;
  while (true) {
    const cur = engine.startPitch(t);
    if (!cur) break;
    t += cur.targetMs + offset(i++);
    engine.swing(t);
    t += 650;
  }
  return engine.toRun();
}

function memoryStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}

describe('validateRun (서버 검증용)', () => {
  it('정상 판은 통과하고, 다시 계산한 점수가 같다', () => {
    for (const mode of ['free', 'seed'] as const) {
      const run = playGame(mode, (i) => [0, 30, -90, 200, 12][i % 5]);
      const v = validateRun(run);
      expect(v.reasons).toEqual([]);
      expect(v.ok).toBe(true);
      expect(v.replay!.score).toBe(run.score);
      expect(v.replay!.usedMs).toBeGreaterThan(59_000);
    }
  });

  it('점수 부풀리기 → 거부', () => {
    const run = playGame('free', () => 0);
    expect(validateRun({ ...run, score: run.score + 100 }).reasons).toContain('score mismatch');
  });

  it('콤보·홈런 수 조작 → 거부', () => {
    const run = playGame('free', () => 0);
    expect(validateRun({ ...run, maxCombo: run.maxCombo + 1 }).ok).toBe(false);
    expect(validateRun({ ...run, homeRuns: run.homeRuns + 1 }).ok).toBe(false);
  });

  it('60초를 넘는 투구 기록 → 거부', () => {
    const run = playGame('free', () => 0);
    const extra = { targetMs: 1000, elapsedMs: 1000, timedOut: false };
    expect(validateRun({ ...run, pitches: [...run.pitches, extra, extra] }).ok).toBe(false);
  });

  it('정수 초가 아닌 목표·불가능한 경과시간 → 거부', () => {
    const run = playGame('free', () => 0);
    const p = [...run.pitches];
    p[0] = { ...p[0], targetMs: 1500 };
    expect(validateRun({ ...run, pitches: p }).ok).toBe(false);
    const q = [...run.pitches];
    q[0] = { ...q[0], elapsedMs: 10 };
    expect(validateRun({ ...run, pitches: q }).ok).toBe(false);
  });

  it('비현실적으로 많은 투구 → 거부', () => {
    const run = playGame('free', () => 0);
    const many = Array.from({ length: 300 }, () => ({ targetMs: 1000, elapsedMs: 1000, timedOut: false }));
    expect(validateRun({ ...run, pitches: many }).reasons).toContain('too many pitches');
  });

  it('벽시계로 너무 짧거나 너무 긴 플레이 → 거부', () => {
    const run = playGame('free', () => 0);
    expect(validateRun({ ...run, wallMs: 10_000 }).reasons).toContain('played faster than game time');
    expect(validateRun({ ...run, wallMs: 60 * 60_000 }).reasons).toContain('played abnormally long');
  });

  it('중간에 끊은 판 → 거부', () => {
    const run = playGame('free', () => 0);
    expect(validateRun({ ...run, pitches: run.pitches.slice(0, 3) }).reasons).toContain('game not finished');
  });

  it('오늘의 시드: 시드와 다른 목표 순서 → 거부', () => {
    const run = playGame('seed', () => 0);
    expect(validateRun({ ...run, seedKey: '2026-12-09' }).reasons.join()).toMatch(/seed/);
  });
});

describe('LocalRankingService (localStorage mock)', () => {
  it('제출 → 리더보드 · 내 순위', async () => {
    const svc = new LocalRankingService(memoryStorage());
    const low = playGame('free', () => 100);
    const high = playGame('free', () => 0);
    expect((await svc.submitScore(low)).accepted).toBe(true);
    expect((await svc.submitScore(high)).accepted).toBe(true);
    const board = await svc.getLeaderboard('all');
    expect(board.map((e) => e.score)).toEqual([high.score, low.score]);
    expect(await svc.getMyRank('all', high.score)).toEqual({ rank: 1, total: 2, topPercent: 50 });
    expect(await svc.getMyRank('all', low.score)).toEqual({ rank: 2, total: 2, topPercent: 100 });
  });

  it('ALL TIME 과 TODAY\'S SEED 는 따로 쌓인다', async () => {
    const svc = new LocalRankingService(memoryStorage());
    await svc.submitScore(playGame('free', () => 0));
    await svc.submitScore(playGame('seed', () => 0));
    expect(await svc.getLeaderboard('all')).toHaveLength(1);
    expect(await svc.getLeaderboard('seed:2026-12-08')).toHaveLength(1);
    expect(await svc.getLeaderboard('seed:2026-12-09')).toHaveLength(0);
  });

  it('검증 실패한 점수는 저장하지 않는다', async () => {
    const svc = new LocalRankingService(memoryStorage());
    const run = playGame('free', () => 0);
    const res = await svc.submitScore({ ...run, score: 999_999 });
    expect(res.accepted).toBe(false);
    expect(await svc.getLeaderboard('all')).toHaveLength(0);
  });

  it('저장소가 깨져 있어도 죽지 않는다', async () => {
    const broken = { getItem: () => '{not json', setItem: () => { throw new Error('full'); } };
    const svc = new LocalRankingService(broken);
    expect(await svc.getLeaderboard('all')).toEqual([]);
    expect((await svc.submitScore(playGame('free', () => 0))).accepted).toBe(true);
  });
});

describe('myRecords (MY RANK)', () => {
  it('판별 최고 기록만 남기고, 새 최고면 true', async () => {
    const { readMyBests, recordMyRun } = await import('./myRecords');
    const st = memoryStorage();
    const low = playGame('free', () => 100);
    const high = playGame('free', () => 0);
    expect(recordMyRun(low, st)).toBe(true);
    expect(recordMyRun(high, st)).toBe(true);
    expect(recordMyRun(low, st)).toBe(false);
    expect(recordMyRun(playGame('seed', () => 0), st)).toBe(true);
    expect(readMyBests(st)).toEqual({ all: high.score, 'seed:2026-12-08': expect.any(Number) });
  });
});
