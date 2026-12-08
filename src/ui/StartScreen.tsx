import { useEffect } from 'react';
import type { GameMode } from '../game/gameEngine';
import { AdSlot } from './AdSlot';
import { IMG } from './assets';

interface Props {
  seedKey: string;
  best: number | null;
  onPlay: (mode: GameMode) => void;
}

export function StartScreen({ seedKey, best, onPlay }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault();
        if (!e.repeat) onPlay('free');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onPlay]);

  return (
    <div className="screen start">
      <div className="start-main">
        <img className="start-batter" src={IMG.batterReady} alt="" width={269} height={229} draggable={false} />
        <h1 className="logo">
          <span>TIMING</span>
          <span>BASEBALL</span>
        </h1>
        <p className="tagline">
          60초 동안
          <br />
          얼마나 정확하게 칠 수 있을까?
        </p>
        <button className="btn btn-primary" type="button" autoFocus onClick={() => onPlay('free')}>
          PLAY
        </button>
        <button className="btn-link" type="button" onClick={() => onPlay('seed')}>
          TODAY'S SEED · {seedKey.slice(5).replace('-', '.')}
        </button>
        {best !== null && <p className="best">BEST {best.toLocaleString('en-US')}</p>}
      </div>
      <div className="ad-area">
        <AdSlot placement="start" />
      </div>
    </div>
  );
}
