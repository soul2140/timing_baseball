import { useCallback, useEffect, useMemo, useState } from 'react';
import type { GameMode, RunRecord } from './game/gameEngine';
import { todaySeedKey } from './game/seedRandom';
import { createRankingService } from './ranking';
import { readMyBests } from './ranking/myRecords';
import { GameScreen } from './ui/GameScreen';
import { ResultScreen } from './ui/ResultScreen';
import { StartScreen } from './ui/StartScreen';

type View =
  | { name: 'start' }
  | { name: 'game'; mode: GameMode; seedKey: string | null; round: number }
  | { name: 'result'; run: RunRecord };

export default function App() {
  const ranking = useMemo(() => createRankingService(), []);
  const [view, setView] = useState<View>({ name: 'start' });
  const [best, setBest] = useState<number | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (view.name === 'start') setBest(readMyBests().all ?? null);
  }, [view.name]);

  const play = useCallback((mode: GameMode) => {
    setRound((r) => r + 1);
    setView({ name: 'game', mode, seedKey: mode === 'seed' ? todaySeedKey() : null, round: round + 1 });
  }, [round]);

  const finish = useCallback((run: RunRecord) => setView({ name: 'result', run }), []);

  return (
    <main className="app">
      {view.name === 'start' && <StartScreen seedKey={todaySeedKey()} best={best} onPlay={play} />}
      {view.name === 'game' && (
        <GameScreen key={view.round} mode={view.mode} seedKey={view.seedKey} onFinish={finish} />
      )}
      {view.name === 'result' && <ResultScreen run={view.run} ranking={ranking} onReplay={play} />}
    </main>
  );
}
