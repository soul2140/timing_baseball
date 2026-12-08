import { defineConfig, devices } from '@playwright/test';

// 브라우저를 따로 받지 않도록 PC에 깔린 Edge를 쓴다. 다른 PC에선 PW_CHANNEL=chrome 등으로 바꾸기.
const channel = process.env.PW_CHANNEL ?? 'msedge';
const PORT = 5182;

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  use: { baseURL: `http://127.0.0.1:${PORT}`, channel },
  webServer: {
    // 실제 배포물(dist)로 확인
    command: `npm run build && npm run preview -- --port ${PORT} --strictPort --host 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1280, height: 800 } } },
    {
      name: 'mobile',
      use: { ...devices['Pixel 7'], channel, viewport: { width: 375, height: 812 } },
    },
  ],
});
