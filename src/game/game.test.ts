import { describe, expect, it } from 'vitest';
import { GameEngine } from './gameEngine';
import { distanceFor, homeRunPoints, judge, scorePitch } from './scoring';
import { hashSeed, mulberry32, seededRandomForDate, todaySeedKey } from './seedRandom';
import { GAME_DURATION_MS, LATE_LIMIT_MS, SWING_LOCKOUT_MS, allowedTargetsMs, pickTargetMs, toElapsedMs } from './timing';

/** 시계를 직접 쥐고 엔진을 돌리는 도우미 */
function harness(opts: ConstructorParameters<typeof GameEngine>[0] = { mode: 'free' }) {
  const engine = new GameEngine(opts);
  let t = 1000;
  engine.reset(t);
  return {
    engine,
    /** 공을 던지고 목표 + offset ms에 스윙 */
    hit(offsetMs: number) {
      const cur = engine.startPitch(t)!;
      t += cur.targetMs + offsetMs;
      const rec = engine.swing(t)!;
      t += 600; // 결과 쉬는 시간 (게임 시간 아님)
      return rec;
    },
    get now() {
      return t;
    },
    advance(ms: number) {
      t += ms;
    },
  };
}

describe('1. 시작', () => {
  it('60초로 시작한다', () => {
    const { engine } = harness();
    expect(GAME_DURATION_MS).toBe(60_000);
    expect(engine.remainingMs).toBe(60_000);
    expect(engine.remainingAt(5000)).toBe(60_000);
    expect(engine.phase).toBe('idle');
  });
});

describe('2~4. 목표 시간', () => {
  it('항상 1~5 정수 초 (.000) 이고 남은 시간을 넘지 않는다', () => {
    for (let i = 0; i < 5000; i++) {
      const remaining = Math.floor(Math.random() * 61_000);
      const target = pickTargetMs(Math.random(), remaining);
      if (remaining < 1000) {
        expect(target).toBeNull();
        continue;
      }
      expect(target).not.toBeNull();
      expect(Number.isInteger(target! / 1000)).toBe(true); // 정수 초
      expect((target! / 1000).toFixed(3).endsWith('.000')).toBe(true);
      expect(target).toBeGreaterThanOrEqual(1000);
      expect(target).toBeLessThanOrEqual(5000);
      expect(target).toBeLessThanOrEqual(remaining);
    }
  });

  it('남은 시간별 후보', () => {
    expect(allowedTargetsMs(60_000)).toEqual([1000, 2000, 3000, 4000, 5000]);
    expect(allowedTargetsMs(4_700)).toEqual([1000, 2000, 3000, 4000]);
    expect(allowedTargetsMs(2_300)).toEqual([1000, 2000]);
    expect(allowedTargetsMs(1_000)).toEqual([1000]);
    expect(allowedTargetsMs(999)).toEqual([]);
  });

  it('u 경계값에서도 후보 밖으로 나가지 않는다', () => {
    expect(pickTargetMs(0, 60_000)).toBe(1000);
    expect(pickTargetMs(0.9999999, 60_000)).toBe(5000);
    expect(pickTargetMs(1, 2_300)).toBe(2000);
  });

  it('실제 게임에서 던진 공도 모두 규칙을 지킨다', () => {
    for (let g = 0; g < 50; g++) {
      const { engine, hit } = harness();
      while (!engine.isOver) {
        const before = engine.remainingMs;
        const rec = hit(Math.round(Math.random() * 200 - 100));
        expect(rec.targetMs % 1000).toBe(0);
        expect(rec.targetMs).toBeLessThanOrEqual(before);
      }
    }
  });
});

describe('5. 시간 차감', () => {
  it('실제 경과시간만큼만 남은 시간에서 뺀다 (쉬는 시간은 안 뺌)', () => {
    const h = harness();
    const cur = h.engine.startPitch(h.now)!;
    h.advance(cur.targetMs + 37);
    const rec = h.engine.swing(h.now)!;
    expect(rec.elapsedMs).toBe(cur.targetMs + 37);
    expect(h.engine.remainingMs).toBe(60_000 - cur.targetMs - 37);
    h.advance(5000); // 결과 화면에서 오래 쉬어도
    expect(h.engine.remainingAt(h.now)).toBe(60_000 - cur.targetMs - 37);
  });

  it('투구 중 화면 남은 시간 = 판정 기준 시간', () => {
    const { engine } = harness();
    engine.startPitch(10_000);
    expect(engine.remainingAt(10_000 + 1234.4)).toBe(60_000 - 1234);
    expect(engine.elapsedAt(10_000 + 1234.6)).toBe(1235);
  });

  it('소수점 ms 시각도 정수 ms로 반올림해 판정한다', () => {
    expect(toElapsedMs(100.2, 3125.6)).toBe(3025);
  });

  it('잠금 시간 안의 입력은 무시되고 시간도 안 빠진다', () => {
    const { engine } = harness();
    engine.startPitch(0);
    expect(engine.swing(SWING_LOCKOUT_MS - 1)).toBeNull();
    expect(engine.phase).toBe('pitching');
    expect(engine.remainingMs).toBe(60_000);
  });

  it('안 치면 목표 + 300ms에 자동 MISS, 그만큼만 차감', () => {
    const { engine } = harness({ mode: 'free', random: () => 0.5 }); // 3초 공
    const cur = engine.startPitch(0)!;
    expect(engine.update(cur.targetMs + LATE_LIMIT_MS - 1)).toBeNull();
    const rec = engine.update(cur.targetMs + LATE_LIMIT_MS + 40)!; // 프레임이 늦게 와도
    expect(rec.judgement).toBe('MISS');
    expect(rec.timedOut).toBe(true);
    expect(rec.elapsedMs).toBe(cur.targetMs + LATE_LIMIT_MS);
    expect(engine.remainingMs).toBe(60_000 - cur.targetMs - LATE_LIMIT_MS);
  });
});

describe('6~10. 판정 경계 (ms 정수)', () => {
  const cases: [number, string][] = [
    [0, 'HOME_RUN'],
    [25, 'HOME_RUN'],
    [26, 'LONG_HIT'],
    [70, 'LONG_HIT'],
    [71, 'HIT'],
    [140, 'HIT'],
    [141, 'FOUL'],
    [250, 'FOUL'],
    [251, 'MISS'],
    [2000, 'MISS'],
  ];
  it.each(cases)('오차 %ims → %s', (err, expected) => {
    expect(judge(err)).toBe(expected);
    expect(judge(-err)).toBe(expected); // 빠른 쪽도 같다
  });

  it.each(cases)('엔진에서 목표 %ims 늦게/빠르게 쳐도 → %s', (err, expected) => {
    if (err > LATE_LIMIT_MS) return;
    const late = harness({ mode: 'free', random: () => 0.5 });
    expect(late.hit(err).judgement).toBe(expected);
    const early = harness({ mode: 'free', random: () => 0.5 });
    expect(early.hit(-err).judgement).toBe(expected);
  });

  it('0.025초 같은 부동소수점 입력도 흔들리지 않는다', () => {
    const { engine } = harness({ mode: 'free', random: () => 0.5 });
    engine.startPitch(0.1);
    // 0.1 + 3.025초를 부동소수점으로 더한 시각
    const rec = engine.swing(0.1 + 3.025 * 1000)!;
    expect(rec.errorMs).toBe(25);
    expect(rec.judgement).toBe('HOME_RUN');
  });

  it('비거리 범위', () => {
    expect(distanceFor('HOME_RUN', 0)).toBe(165);
    expect(distanceFor('HOME_RUN', 25)).toBe(130);
    expect(distanceFor('LONG_HIT', 26)).toBe(129);
    expect(distanceFor('LONG_HIT', 70)).toBe(95);
    expect(distanceFor('HIT', 71)).toBe(94);
    expect(distanceFor('HIT', 140)).toBe(55);
    expect(distanceFor('FOUL', 200)).toBeNull();
    expect(distanceFor('MISS', 400)).toBeNull();
  });
});

describe('11~17. 점수 · 홈런 콤보', () => {
  it('연속 홈런 300 / 400 / 500 / 600 / 600', () => {
    expect([1, 2, 3, 4, 5, 6, 10].map(homeRunPoints)).toEqual([300, 400, 500, 600, 600, 600, 600]);
    const h = harness({ mode: 'free', random: () => 0 });
    const pts = [0, 1, 2, 3, 4].map(() => h.hit(0).points);
    expect(pts).toEqual([300, 400, 500, 600, 600]);
    expect(h.engine.combo).toBe(5);
    expect(h.engine.score).toBe(2400);
  });

  it('HOME RUN → 300, HOME RUN → 400, HIT → 90, HOME RUN → 다시 300', () => {
    const h = harness({ mode: 'free', random: () => 0 });
    expect(h.hit(10).points).toBe(300);
    expect(h.hit(-5).points).toBe(400);
    const hit = h.hit(100);
    expect(hit.judgement).toBe('HIT');
    expect(hit.points).toBe(90);
    expect(h.engine.combo).toBe(0);
    expect(h.hit(0).points).toBe(300);
    expect(h.engine.score).toBe(1090);
    expect(h.engine.maxCombo).toBe(2);
    expect(h.engine.homeRuns).toBe(3);
  });

  it.each([
    ['LONG_HIT', 50, 160],
    ['HIT', 100, 90],
    ['FOUL', 200, 0],
    ['MISS', 280, 0],
  ] as const)('%s 는 콤보를 0으로 (점수 %i ms → %i점)', (name, err, points) => {
    const h = harness({ mode: 'free', random: () => 0 });
    h.hit(0);
    h.hit(0);
    expect(h.engine.combo).toBe(2);
    const rec = h.hit(err);
    expect(rec.judgement).toBe(name);
    expect(rec.points).toBe(points);
    expect(h.engine.combo).toBe(0);
    expect(scorePitch(name, 3)).toEqual({ points, combo: 0 });
  });
});

describe('18~19. 종료 · 재시작', () => {
  it('남은 시간이 1초 미만이 되면 끝나고, 더 던지지 않는다', () => {
    const h = harness();
    let guard = 0;
    while (!h.engine.isOver && guard++ < 1000) h.hit(13);
    expect(h.engine.isOver).toBe(true);
    expect(h.engine.remainingMs).toBeLessThan(1000);
    expect(h.engine.remainingMs).toBeGreaterThanOrEqual(0);
    const used = h.engine.pitches.reduce((s, p) => s + p.elapsedMs, 0);
    expect(used + h.engine.remainingMs).toBe(60_000);
    expect(h.engine.startPitch(h.now)).toBeNull();
    expect(h.engine.swing(h.now + 1000)).toBeNull();
  });

  it('마지막 공: 남은 시간을 넘겨 치려 하면 남은 시간에서 끊고 끝난다', () => {
    const h = harness({ mode: 'free', random: () => 0.99 });
    // 남은 시간이 1.1초인 상황
    h.engine.remainingMs = 1100;
    const cur = h.engine.startPitch(h.now)!;
    expect(cur.targetMs).toBe(1000);
    expect(cur.timeoutMs).toBe(1100);
    const rec = h.engine.update(h.now + 5000)!;
    expect(rec.elapsedMs).toBe(1100);
    expect(h.engine.remainingMs).toBe(0);
    expect(h.engine.isOver).toBe(true);
  });

  it('시간이 다 돼서 끝난 공은 목표 근처였어도 MISS (안 쳤는데 홈런 금지)', () => {
    const { engine } = harness({ mode: 'free', random: () => 0.99 });
    engine.remainingMs = 2_010; // 목표 2초, 남은 2.010초
    const cur = engine.startPitch(0)!;
    expect(cur.targetMs).toBe(2000);
    expect(cur.timeoutMs).toBe(2010);
    const rec = engine.update(2010)!;
    expect(rec.timedOut).toBe(true);
    expect(rec.judgement).toBe('MISS');
    expect(rec.points).toBe(0);
    expect(engine.score).toBe(0);
    expect(engine.isOver).toBe(true);
  });

  it('시간 끝나기 직전에 친 스윙은 정상 판정', () => {
    const { engine } = harness({ mode: 'free', random: () => 0.99 });
    engine.remainingMs = 2_010;
    engine.startPitch(0);
    const rec = engine.swing(2005)!;
    expect(rec.timedOut).toBe(false);
    expect(rec.judgement).toBe('HOME_RUN');
  });

  it('재시작하면 모든 값이 처음으로', () => {
    const h = harness();
    while (!h.engine.isOver) h.hit(0);
    expect(h.engine.score).toBeGreaterThan(0);
    h.engine.reset(h.now);
    expect(h.engine.remainingMs).toBe(60_000);
    expect(h.engine.score).toBe(0);
    expect(h.engine.combo).toBe(0);
    expect(h.engine.maxCombo).toBe(0);
    expect(h.engine.homeRuns).toBe(0);
    expect(h.engine.pitches).toEqual([]);
    expect(h.engine.phase).toBe('idle');
    expect(h.engine.startPitch(h.now)).not.toBeNull();
  });
});

describe('20. 오늘의 시드', () => {
  const targetsOf = (engine: GameEngine) => {
    let t = 0;
    engine.reset(t);
    const out: number[] = [];
    while (!engine.isOver) {
      const cur = engine.startPitch(t)!;
      if (!cur) break;
      out.push(cur.targetMs);
      t += cur.targetMs;
      engine.swing(t);
      t += 700;
    }
    return out;
  };

  it('같은 날짜 → 같은 투구 순서 (다른 사람·다른 판이어도)', () => {
    const a = targetsOf(new GameEngine({ mode: 'seed', seedKey: '2026-12-08' }));
    const b = targetsOf(new GameEngine({ mode: 'seed', seedKey: '2026-12-08' }));
    expect(a.length).toBeGreaterThan(10);
    expect(a).toEqual(b);
    // 같은 엔진으로 재시작해도 같은 순서
    const e = new GameEngine({ mode: 'seed', seedKey: '2026-12-08' });
    expect(targetsOf(e)).toEqual(targetsOf(e));
  });

  it('다른 날짜 → 다른 순서', () => {
    const a = targetsOf(new GameEngine({ mode: 'seed', seedKey: '2026-12-08' }));
    const b = targetsOf(new GameEngine({ mode: 'seed', seedKey: '2026-12-09' }));
    expect(a).not.toEqual(b);
  });

  it('시드 모드는 자유판 난수를 쓰지 않는다', () => {
    const e = new GameEngine({ mode: 'seed', seedKey: '2026-12-08', random: () => 0 });
    expect(targetsOf(e)).toEqual(targetsOf(new GameEngine({ mode: 'seed', seedKey: '2026-12-08' })));
  });

  it('시드 난수 기본 성질', () => {
    expect(hashSeed('a')).toBe(hashSeed('a'));
    expect(hashSeed('a')).not.toBe(hashSeed('b'));
    const r1 = mulberry32(42);
    const r2 = mulberry32(42);
    for (let i = 0; i < 100; i++) {
      const v = r1();
      expect(v).toBe(r2());
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
    expect(seededRandomForDate('2026-12-08')()).toBe(seededRandomForDate('2026-12-08')());
  });

  it('날짜 키는 한국 시간 기준', () => {
    expect(todaySeedKey(new Date('2026-12-07T15:00:00Z'))).toBe('2026-12-08'); // KST 00:00
    expect(todaySeedKey(new Date('2026-12-07T14:59:59Z'))).toBe('2026-12-07');
  });

  it('시드 모드에 날짜가 없으면 거부', () => {
    expect(() => new GameEngine({ mode: 'seed' })).toThrow();
  });
});
