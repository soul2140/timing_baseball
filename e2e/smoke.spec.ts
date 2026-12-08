import { expect, test, type Page } from '@playwright/test';

// 가짜 시계(page.clock)로 performance.now·타이머·rAF를 정확히 움직인다. 시계는 멈춰 두고 runFor로만 흐르게 →
// 입력에 걸리는 실제 시간이 판정에 섞이지 않는다.
// 첫 공은 PLAY 후 600ms. 목표 시간만큼 흘리고 스윙하면 오차 0 = HOME RUN.

const game = (page: Page) => page.getByTestId('game');

async function targetMs(page: Page): Promise<number> {
  return Math.round(Number(await page.getByTestId('target').textContent()) * 1000);
}

async function pitches(page: Page): Promise<number> {
  return Number(await game(page).getAttribute('data-pitches'));
}

/** 다음 공이 던져질 때까지 시계를 돌리고, 목표 시점(+offset)까지 맞춘다 */
async function waitPitchAndReachTarget(page: Page, offsetMs = 0) {
  for (let i = 0; i < 20 && (await game(page).getAttribute('data-phase')) !== 'pitching'; i++) {
    await page.clock.runFor(100);
  }
  await expect(game(page)).toHaveAttribute('data-phase', 'pitching');
  // 공이 나온 뒤 이미 흐른 시간(화면의 경과 표시와 같은 값)을 빼고 목표까지
  await page.clock.runFor(17); // 경과 표시 한 번 갱신
  const shown = await page.evaluate(() => document.querySelector('.target-elapsed')?.textContent || '0');
  await page.clock.runFor((await targetMs(page)) - Math.round(Number(shown) * 1000) + offsetMs);
}

async function startGame(page: Page) {
  await page.getByRole('button', { name: 'PLAY', exact: true }).click();
  await expect(game(page)).toBeVisible();
}

async function playToEnd(page: Page) {
  // 잘게(250ms) 돌린다: 결과 화면이 뜬 뒤로 시계가 많이 넘어가지 않게 (오입력 방지 0.6초 확인용)
  for (let i = 0; i < 400 && !(await page.getByTestId('result-screen').isVisible()); i++) {
    await page.clock.runFor(250);
  }
  await expect(page.getByTestId('result-screen')).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await page.clock.pauseAt(Date.now() + 1_000);
});

test('첫 화면: PLAY 하나, 고르는 화면 없음', async ({ page }) => {
  const play = page.getByRole('button', { name: 'PLAY', exact: true });
  await expect(play).toBeVisible();
  const box = (await play.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(60);
  // 버튼은 PLAY와 오늘의 시드 링크 둘뿐
  await expect(page.getByRole('button')).toHaveCount(2);
  const ads = page.getByTestId('ad');
  if (await ads.count()) expect((await ads.boundingBox())!.y).toBeGreaterThan(box.y + box.height);
});

test('게임 화면에 SWING 버튼이 없다', async ({ page }) => {
  await startGame(page);
  await expect(page.getByRole('button')).toHaveCount(0);
  await expect(page.getByText('SWING', { exact: true })).toHaveCount(0);
});

test('PC 클릭: 가운데·가장자리·HUD 위·맨 아래 어디를 눌러도 스윙 1번', async ({ page, isMobile }) => {
  test.skip(isMobile, 'PC 전용');
  const vp = page.viewportSize()!;
  const spots: [string, number, number][] = [
    ['가운데', vp.width / 2, vp.height / 2],
    ['왼쪽 위 가장자리', 3, 3],
    ['오른쪽 가장자리', vp.width - 3, vp.height / 2],
    ['HUD 점수 위', vp.width / 2, 30],
    ['맨 아래', vp.width / 2, vp.height - 3],
  ];
  await startGame(page);
  for (const [i, [name, x, y]] of spots.entries()) {
    await waitPitchAndReachTarget(page);
    await page.mouse.click(x, y); // pointerdown + mouseup + click 이 모두 발생
    await expect(page.getByTestId('result'), name).toHaveAttribute('data-judgement', 'HOME_RUN');
    expect(await pitches(page), `${name}: 한 번만`).toBe(i + 1);
    await page.mouse.click(x, y); // 결과 보여주는 중 또 눌러도
    expect(await pitches(page), `${name}: 결과 중 재입력 무시`).toBe(i + 1);
  }
  // 5연속 홈런 = 300+400+500+600+600
  await expect(page.getByTestId('score')).toHaveText('2,400');
  await expect(page.getByTestId('combo')).toHaveText('5');
});

test('click 이벤트만으로는 스윙하지 않는다 (pointerdown에서만 → 이중 타격 없음)', async ({ page, isMobile }) => {
  test.skip(isMobile, 'PC에서 한 번');
  await startGame(page);
  await waitPitchAndReachTarget(page);
  await page.evaluate(() =>
    document.querySelector('[data-testid=game]')!.dispatchEvent(new MouseEvent('click', { bubbles: true })),
  );
  expect(await pitches(page)).toBe(0);
  await expect(game(page)).toHaveAttribute('data-phase', 'pitching');
});

test('Space 스윙 · 페이지 스크롤 없음', async ({ page, isMobile }) => {
  test.skip(isMobile, 'PC 전용');
  await startGame(page);
  await waitPitchAndReachTarget(page);
  await page.keyboard.press('Space');
  await expect(page.getByTestId('result')).toHaveAttribute('data-judgement', 'HOME_RUN');
  expect(await pitches(page)).toBe(1);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test('전체 루프: 홈런 → 콤보 → 비홈런 초기화 → 60초 종료 → 결과 → PLAY AGAIN → 다시 게임', async ({ page, isMobile }) => {
  test.skip(isMobile, 'PC에서');
  await startGame(page);
  await waitPitchAndReachTarget(page);
  await page.mouse.click(200, 400);
  await expect(page.getByTestId('combo')).toHaveText('1');
  await expect(page.getByTestId('score')).toHaveText('300');

  await waitPitchAndReachTarget(page, 10);
  await page.keyboard.press('Space');
  await expect(page.getByTestId('combo')).toHaveText('2');
  await expect(page.getByTestId('score')).toHaveText('700');

  await waitPitchAndReachTarget(page, 100); // 0.100초 늦게 = HIT
  await page.keyboard.press('Space');
  await expect(page.getByTestId('result')).toHaveAttribute('data-judgement', 'HIT');
  await expect(page.getByTestId('combo')).toHaveText('0');
  await expect(page.getByTestId('score')).toHaveText('790');

  await waitPitchAndReachTarget(page, -5);
  await page.keyboard.press('Space');
  await expect(page.getByTestId('score')).toHaveText('1,090'); // 다시 300부터

  await playToEnd(page); // 나머지는 안 침 → 자동 MISS → 종료
  await expect(page.getByTestId('final-score')).toHaveText('1,090');
  await expect(page.getByTestId('home-runs')).toHaveText('3');
  await expect(page.getByTestId('max-combo')).toHaveText('2');
  await expect(page.getByTestId('world-rank')).toContainText('WORLD RANK');
  await expect(page.getByTestId('world-rank')).toContainText('#1');
  await expect(page.getByRole('tab', { name: 'GLOBAL' })).toBeVisible();
  await page.getByRole('tab', { name: 'MY RANK' }).click();
  await expect(page.locator('.board-mine')).toContainText('1,090');

  await page.clock.runFor(700); // 결과 화면 오입력 방지 시간 지나고
  await page.getByRole('button', { name: 'PLAY AGAIN' }).click();
  await expect(page.getByTestId('time')).toHaveText('60.000');
  await expect(page.getByTestId('score')).toHaveText('0');
  await waitPitchAndReachTarget(page);
  await page.mouse.click(600, 500);
  await expect(page.getByTestId('result')).toHaveAttribute('data-judgement', 'HOME_RUN');
});

test('결과 화면이 뜨자마자 누른 클릭은 PLAY AGAIN으로 안 넘어감 (스윙하던 손 보호)', async ({ page, isMobile }) => {
  test.skip(isMobile, 'PC에서');
  await startGame(page);
  await playToEnd(page);
  await page.getByRole('button', { name: 'PLAY AGAIN' }).click();
  await expect(page.getByTestId('result-screen')).toBeVisible();
});

test('모바일 터치: 화면 여러 곳 탭 → 스윙 1번씩, 확대·스크롤 없음', async ({ page, isMobile }) => {
  test.skip(!isMobile, '모바일 전용');
  const vp = page.viewportSize()!;
  await page.getByRole('button', { name: 'PLAY', exact: true }).tap();
  const spots: [number, number][] = [
    [vp.width / 2, vp.height / 2],
    [5, 5],
    [vp.width - 5, vp.height - 5],
    [vp.width / 2, 40],
  ];
  for (const [i, [x, y]] of spots.entries()) {
    await waitPitchAndReachTarget(page);
    await page.touchscreen.tap(x, y); // touch → pointerdown → click 이 모두 발생
    await expect(page.getByTestId('result')).toHaveAttribute('data-judgement', 'HOME_RUN');
    expect(await pitches(page)).toBe(i + 1);
  }
  await expect(page.getByTestId('combo')).toHaveText('4');
  const view = await page.evaluate(() => ({ y: window.scrollY, scale: window.visualViewport?.scale ?? 1 }));
  expect(view).toEqual({ y: 0, scale: 1 });
  // 다음 공은 0.8초 안에
  await page.clock.runFor(800);
  await expect(game(page)).toHaveAttribute('data-phase', 'pitching');
});

test("TODAY'S SEED: 두 번 해도 첫 공 목표 시간이 같다", async ({ page, isMobile }) => {
  test.skip(isMobile, 'PC에서 한 번만');
  const firstTarget = async () => {
    await page.getByRole('button', { name: /TODAY'S SEED/ }).click();
    await page.clock.runFor(600);
    const t = await targetMs(page);
    await page.goto('/');
    return t;
  };
  const a = await firstTarget();
  const b = await firstTarget();
  expect(a).toBe(b);
  expect(a % 1000).toBe(0);
});
