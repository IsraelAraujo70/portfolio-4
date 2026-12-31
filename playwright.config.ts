import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  use: { baseURL: "http://127.0.0.1:4185", reducedMotion: "reduce" },
  fullyParallel: true,
  webServer: {
    // The production server, so its Content-Security-Policy is tested too.
    env: { HOST: "127.0.0.1", PORT: "4185", OPENROUTER_API_KEY: "" },
    command: "npm start",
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
