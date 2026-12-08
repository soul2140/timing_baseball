import { useEffect, useRef, useState } from 'react';
import { GameEngine, type GameMode, type PitchRecord, type RunRecord } from '../game/gameEngine';
import { JUDGEMENT_LABEL } from '../game/scoring';
import { formatSec } from '../game/timing';
import { IMG, RESULT_IMG } from './assets';
import { SCENE, Scene } from './Scene';

/** 결과를 보여주고 다음 공까지 (게임 시간에서 빠지지 않음) */
export const PAUSE_MS = 600;
export const PAUSE_HOME_RUN_MS = 800;
const FIRST_PITCH_DELAY_MS = 600;
const GAME_OVER_DELAY_MS = 900;
/** 스윙 그림 → 팔로스루 그림으로 바뀌는 시간 */
const SWING_POSE_MS = 110;
/** 이 목표 시간 이하면 '빠른 공' 그림 (연출만. 판정은 항상 실제 경과시간) */
const FAST_BALL_MAX_MS = 2000;
const HINT_KEY = 'tb.hintSeen';

interface Props {
  mode: GameMode;
  seedKey: string | null;
  onFinish: (run: RunRecord) => void;
}

/** 입력이 실제로 들어온 시각(e.timeStamp, performance.now와 같은 기준)을 우선 */
function eventTime(e: Event): number {
  const now = performance.now();
  const t = e.timeStamp;
  return t > 0 && t <= now && now - t < 500 ? t : now;
}

function hintSeen(): boolean {
  try {
    return localStorage.getItem(HINT_KEY) === '1';
  } catch {
    return true;
  }
}

export function GameScreen({ mode, seedKey, onFinish }: Props) {
  // React 상태는 투구 단위로만 바뀐다. 시간·공·타자 자세는 ref로 직접.
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [targetMs, setTargetMs] = useState<number | null>(null);
  const [result, setResult] = useState<PitchRecord | null>(null);
  const [showHint, setShowHint] = useState(() => !hintSeen());

  const rootRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<HTMLDivElement>(null);
  const timeRef = useRef<HTMLSpanElement>(null);
  const elapsedRef = useRef<HTMLSpanElement>(null);
  const ballRef = useRef<HTMLDivElement>(null);
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;

  useEffect(() => {
    const root = rootRef.current!;
    const sceneEl = sceneRef.current!;
    const batter = sceneEl.querySelector<HTMLElement>('.batter')!;
    const engine = new GameEngine({ mode, seedKey: seedKey ?? undefined });
    engine.reset(performance.now());

    const timers: number[] = [];
    let raf = 0;
    let done = false;
    let poseTimer = 0;
    let sceneW = sceneEl.clientWidth;
    let sceneH = sceneEl.clientHeight;
    const ro = new ResizeObserver(() => {
      sceneW = sceneEl.clientWidth;
      sceneH = sceneEl.clientHeight;
    });
    ro.observe(sceneEl);

    const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(fn, ms));
    const setPose = (pose: 'ready' | 'swing' | 'follow') => (batter.dataset.pose = pose);
    const setPhase = () => {
      root.dataset.phase = engine.phase;
      root.dataset.pitches = String(engine.pitches.length);
    };

    const end = () => {
      if (done) return;
      done = true;
      finishRef.current(engine.toRun());
    };

    const nextPitch = () => {
      setResult(null);
      setPose('ready');
      const c = engine.startPitch(performance.now());
      setPhase();
      if (!c) return end();
      ballRef.current?.classList.toggle('fast', c.targetMs <= FAST_BALL_MAX_MS);
      setTargetMs(c.targetMs);
    };

    const resolved = (rec: PitchRecord) => {
      setPhase();
      setResult(rec);
      setScore(engine.score);
      setCombo(engine.combo);
      if (engine.isOver) later(end, GAME_OVER_DELAY_MS);
      else later(nextPitch, rec.judgement === 'HOME_RUN' ? PAUSE_HOME_RUN_MS : PAUSE_MS);
    };

    // 스윙: 게임 상태로만 중복을 막는다 (debounce 없음). 투구 중이 아니면 그냥 무시.
    const swing = (t: number) => {
      const rec = engine.swing(t);
      if (!rec) return;
      setPose('swing'); // 그림은 즉시 (React 렌더 기다리지 않음)
      window.clearTimeout(poseTimer);
      poseTimer = window.setTimeout(() => setPose('follow'), SWING_POSE_MS);
      setShowHint((v) => {
        if (v) {
          try {
            localStorage.setItem(HINT_KEY, '1');
          } catch {
            /* 무시 */
          }
        }
        return false;
      });
      resolved(rec);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault(); // 텍스트 선택·롱프레스 메뉴 방지. click 핸들러는 없어서 두 번 칠 일 없음
      swing(eventTime(e));
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.key !== ' ') return;
      e.preventDefault(); // 스페이스로 페이지가 내려가지 않게 (게임 화면에서만)
      if (e.repeat) return;
      swing(eventTime(e));
    };
    root.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKey);

    const frame = () => {
      const now = performance.now();
      const timedOut = engine.update(now);
      if (timedOut) {
        setPose('ready');
        resolved(timedOut);
      }
      draw(now);
      raf = requestAnimationFrame(frame);
    };

    const draw = (now: number) => {
      if (timeRef.current) {
        const remaining = engine.remainingAt(now);
        timeRef.current.textContent = formatSec(remaining);
        timeRef.current.classList.toggle('low', remaining < 10_000);
      }
      const cur = engine.phase === 'pitching' ? engine.current : null;
      const elapsed = engine.elapsedAt(now);
      if (elapsedRef.current) elapsedRef.current.textContent = cur ? formatSec(elapsed) : '';
      const ball = ballRef.current;
      if (!ball) return;
      if (!cur) {
        ball.style.visibility = 'hidden';
        return;
      }
      // 같은 performance.now 기준: 목표 시간에 정확히 배트 끝에 닿는다 (지나치면 계속 날아감)
      const p = elapsed / cur.targetMs;
      const x = SCENE.start.x + (SCENE.contact.x - SCENE.start.x) * p;
      const y = SCENE.start.y + (SCENE.contact.y - SCENE.start.y) * p;
      const size = SCENE.ballSize * sceneW;
      ball.style.visibility = 'visible';
      ball.style.transform = `translate3d(${x * sceneW - size / 2}px, ${y * sceneH - size / 2}px, 0)`;
    };

    raf = requestAnimationFrame(frame);
    later(nextPitch, FIRST_PITCH_DELAY_MS);
    setPhase();

    return () => {
      done = true;
      cancelAnimationFrame(raf);
      timers.forEach((t) => clearTimeout(t));
      window.clearTimeout(poseTimer);
      ro.disconnect();
      root.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [mode, seedKey]);

  const isHR = result?.judgement === 'HOME_RUN';

  return (
    <div
      ref={rootRef}
      className={`screen game${isHR ? ' homerun' : ''}`}
      data-testid="game"
      onContextMenu={(e) => e.preventDefault()}
    >
      <header className="hud">
        <div className="tile tile-time">
          <span className="tile-label">TIME</span>
          <span className="tile-value" ref={timeRef} data-testid="time">60.000</span>
        </div>
        <div className="tile">
          <span className="tile-label">SCORE</span>
          <span className="tile-value" data-testid="score">{score.toLocaleString('en-US')}</span>
        </div>
        <div className={`tile${combo > 1 ? ' tile-hot' : ''}`}>
          <span className="tile-label">COMBO</span>
          <span className="tile-value" data-testid="combo">{combo}</span>
        </div>
      </header>

      <div className="target">
        <span className="target-label">TARGET</span>
        <span className="target-value" data-testid="target">
          {targetMs === null ? '—' : formatSec(targetMs)}
        </span>
        <span className="target-elapsed" ref={elapsedRef} />
      </div>

      <div className="stage">
        <Scene ref={sceneRef}>
          <div className="ball" ref={ballRef} style={{ width: `${SCENE.ballSize * 100}%` }}>
            <img className="ball-normal" src={IMG.baseball} alt="" draggable={false} />
            <img className="ball-fast" src={IMG.baseballFast} alt="" draggable={false} />
          </div>
          {result && result.judgement !== 'MISS' && (
            <img
              key={result.index}
              className={`flight flight-${result.judgement}`}
              src={IMG.baseball}
              alt=""
              draggable={false}
              style={{
                left: `${SCENE.contact.x * 100}%`,
                top: `${SCENE.contact.y * 100}%`,
                width: `${SCENE.ballSize * 100}%`,
              }}
            />
          )}
          {result && <ResultPop key={result.index} rec={result} />}
        </Scene>
      </div>

      <p className={`hint${showHint ? '' : ' hint-off'}`}>CLICK / TAP ANYWHERE</p>
    </div>
  );
}

function ResultPop({ rec }: { rec: PitchRecord }) {
  const diff = rec.elapsedMs - rec.targetMs;
  const offset = rec.timedOut
    ? 'NO SWING'
    : diff === 0
      ? 'PERFECT'
      : `${formatSec(Math.abs(diff))}s ${diff < 0 ? 'EARLY' : 'LATE'}`;
  return (
    <div className={`pop pop-${rec.judgement}`} data-testid="result" data-judgement={rec.judgement}>
      <img className="pop-img" src={RESULT_IMG[rec.judgement]} alt={JUDGEMENT_LABEL[rec.judgement]} draggable={false} />
      <div className="pop-line">
        {rec.distance !== null && <span>{rec.distance}m</span>}
        {rec.points > 0 && <span className="pop-points">+{rec.points}</span>}
        {rec.judgement === 'HOME_RUN' && rec.combo > 1 && <span className="pop-combo">{rec.combo} COMBO</span>}
      </div>
      <div className="pop-offset">{offset}</div>
    </div>
  );
}
