import type { LeaderboardEntry } from '../ranking';
import { IMG } from './assets';

interface Props {
  entries: LeaderboardEntry[];
  highlightId?: string;
  empty: string;
}

export function Leaderboard({ entries, highlightId, empty }: Props) {
  if (entries.length === 0) return <p className="board-empty">{empty}</p>;
  return (
    <ol className="board" data-testid="leaderboard">
      {entries.map((e, i) => (
        <li key={e.id} className={e.id === highlightId ? 'me' : undefined}>
          <span className="board-rank">
            {i === 0 ? <img src={IMG.crown} alt="1" className="crown" /> : i + 1}
          </span>
          <span className="board-name">{e.id === highlightId ? 'NOW' : e.name}</span>
          <span className="board-hr">{e.homeRuns} HR</span>
          <span className="board-score">{e.score.toLocaleString('en-US')}</span>
        </li>
      ))}
    </ol>
  );
}
