import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  use: { baseURL: "http://127.0.0.1:4185", reducedMotion: "reduce" },
  webServer: {
    env:{PINGO_OFFLINE:"1"},
    command: "npm run preview -- --host 127.0.0.1 --port 4185 --strictPort",
    url: "http://127.0.0.1:4185",
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
    {
      name: "mobile",
      use: {
        viewport: { width: 360, height: 760 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
});
