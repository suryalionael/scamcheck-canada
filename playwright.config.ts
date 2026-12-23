import { defineConfig, devices } from "@playwright/test";

const live = process.env.SITE_URL;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  use: { baseURL: live ?? "http://localhost:4399" },
  projects: [
    { name: "desktop", use: devices["Desktop Chrome"] },
    { name: "phone", use: { ...devices["Desktop Chrome"], viewport: { width: 375, height: 720 } } },
  ],
  webServer: live ? undefined : { command: "npm run build && node scripts/serve.mjs", url: "http://localhost:4399", reuseExistingServer: false, timeout: 20_000 },
});
