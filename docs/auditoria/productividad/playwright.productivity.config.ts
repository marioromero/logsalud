import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/ui",
  timeout: 15000,
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:8125",
    timezoneId: "America/Santiago",
    headless: true,
    launchOptions: {
      executablePath: process.env.LAB_CHROMIUM,
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    },
  },
});
