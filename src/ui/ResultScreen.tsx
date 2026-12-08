import { useEffect, useRef, useState } from 'react';
import type { GameMode, RunRecord } from '../game/gameEngine';
import { todaySeedKey } from '../game/seedRandom';
import { boardFor, type BoardId, type LeaderboardEntry, type MyRank, type RankingService } from '../ranking';
import { readMyBests, recordMyRun } from '../ranking/myRecords';
import { AdSlot } from './AdSlot';
import { IMG } from './assets';
import { Leaderboard } from './Leaderboard';

/** 게임 끝 직후, 스윙하던 손이 그대로 버튼을 눌러 버리는 걸 막는 시간 */
const INPUT_GUARD_MS = 600;

type Tab = 'global' | 'today' | 'mine';

interface Props {
  run: RunRecord;
  ranking: RankingService;
  onReplay: (mode: GameMode) => void;
}

interface MyRow {
  label: string;
  best: number;
  rank: MyRank;
}

export function formatTop(p: number): string {
  return `${p < 10 ? p.toFixed(1) : Math.round(p)}%`;
}

export function ResultScreen({ run, ranking, onReplay }: Props) {
  const [my, setMy] = useState<MyRank | null>(null);
  const [entryId, setEntryId] = useState<string>();
  const [isBest, setIsBest] = useState(false);
  const [tab, setTab] = useState<Tab>(run.mode === 'seed' ? 'today' : 'global');
  const [lists, setLists] = useState<{ global: LeaderboardEntry[]; today: LeaderboardEntry[]; mine: MyRow[] } | null>(null);
  const shownAt = useRef(performance.now());
  const submitted = useRef(false);

  useEffect(() => {
    if (submitted.current) return;
    submitted.current = true;
    const todayBoard: BoardId = `seed:${todaySeedKey()}`;
    (async () => {
      setIsBest(recordMyRun(run));
      const res = await ranking.submitScore(run);
      setEntryId(res.entry?.id);
      if (res.accepted) setMy(await ranking.getMyRank(boardFor(run), run.score));
      const bests = readMyBests();
      const mine: MyRow[] = [];
      for (const [label, board] of [['GLOBAL', 'all'], ["TODAY'S SEED", todayBoard]] as const) {
        const best = bests[board];
        if (best !== undefined) mine.push({ label, best, rank: await ranking.getMyRank(board, best) });
      }
      const [global, today] = await Promise.all([
        ranking.getLeaderboard('all', 5),
        ranking.getLeaderboard(todayBoard, 5),
      ]);
      setLists({ global, today, mine });
    })();
  }, [run, ranking]);

  const guarded = (fn: () => void) => () => {
    if (performance.now() - shownAt.current >= INPUT_GUARD_MS) fn();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.key !== 'Enter') return;
      if ((e.target as HTMLElement)?.closest?.('.tabs')) return; // 탭 버튼은 기본 동작
      e.preventDefault();
      if (!e.repeat) guarded(() => onReplay(run.mode))();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const isSeed = run.mode === 'seed';

  return (
    <div className="screen result" data-testid="result-screen">
      <div className="result-main">
        <p className="result-mode">{isSeed ? `TODAY'S SEED · ${run.seedKey}` : 'FREE PLAY'}</p>
        <p className="result-label">FINAL SCORE</p>
        <p className="result-score" data-testid="final-score">{run.score.toLocaleString('en-US')}</p>
        {isBest && <p className="badge">NEW BEST</p>}

        <div className="rank-box" data-testid="world-rank">
          <img src={IMG.trophy} alt="" className="rank-trophy" />
          <div>
            <span className="rank-label">WORLD RANK</span>
            <span className="rank-value">{my ? `#${my.rank.toLocaleString('en-US')}` : '—'}</span>
          </div>
          <div>
            <span className="rank-label">TOP</span>
            <span className="rank-value">{my ? formatTop(my.topPercent) : '—'}</span>
          </div>
        </div>
        {ranking.isLocal && <p className="rank-note">서버 연결 전 · 이 기기 기록 기준</p>}

        <p className="result-stats">
          HOME RUNS <b data-testid="home-runs">{run.homeRuns}</b>
          <span className="dot">·</span>
          MAX COMBO <b data-testid="max-combo">{run.maxCombo}</b>
        </p>

        <button
          className="btn btn-primary"
          type="button"
          autoFocus
          onClick={guarded(() => onReplay(run.mode))}
        >
          PLAY AGAIN
        </button>
        <button className="btn-link" type="button" onClick={guarded(() => onReplay(isSeed ? 'free' : 'seed'))}>
          {isSeed ? 'FREE PLAY' : "TODAY'S SEED"}
        </button>
      </div>

      <section className="ranks">
        <div className="tabs" role="tablist">
          {(
            [
              ['global', 'GLOBAL'],
              ['today', 'TODAY'],
              ['mine', 'MY RANK'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={tab === id ? 'on' : undefined}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
        {lists && tab === 'global' && <Leaderboard entries={lists.global} highlightId={entryId} empty="아직 기록이 없어요" />}
        {lists && tab === 'today' && (
          <Leaderboard entries={lists.today} highlightId={entryId} empty="오늘의 시드 기록이 아직 없어요" />
        )}
        {lists && tab === 'mine' && (
          <ul className="board board-mine">
            {lists.mine.map((r) => (
              <li key={r.label}>
                <span className="board-name">{r.label}</span>
                <span className="board-hr">#{r.rank.rank} · TOP {formatTop(r.rank.topPercent)}</span>
                <span className="board-score">{r.best.toLocaleString('en-US')}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="ad-area">
        <AdSlot placement="result" />
      </div>
    </div>
  );
}
