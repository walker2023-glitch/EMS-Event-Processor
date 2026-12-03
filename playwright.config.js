import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
const python =
  process.env.EMS_PYTHON ||
  (existsSync(".venv/bin/python") ? ".venv/bin/python" : "python");
export default defineConfig({
  testDir: "./tests/frontend",
  testMatch: "**/*.spec.js",
  workers: 1,
  retries: 0,
  timeout: 60000,
  use: {
    baseURL: "http://127.0.0.1:14173",
    headless: true,
    trace: "off",
    launchOptions: process.env.EMS_CHROMIUM_PATH
      ? { executablePath: process.env.EMS_CHROMIUM_PATH }
      : {},
  },
  webServer: [
    {
      command: `${python} -m scripts.frontend_local_backend`,
      url: "http://127.0.0.1:18100/health",
      timeout: 60000,
      reuseExistingServer: false,
    },
    {
      command: "npm run build && npm run preview -- --port 14173",
      url: "http://127.0.0.1:14173",
      timeout: 60000,
      reuseExistingServer: false,
      env: {
        VITE_API_BASE_URL: "http://127.0.0.1:18100",
        VITE_NEON_AUTH_URL: "http://127.0.0.1:18100/local-auth",
      },
    },
  ],
});
