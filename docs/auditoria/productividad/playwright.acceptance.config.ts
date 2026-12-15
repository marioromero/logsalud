import base from "./playwright.productivity.config";
import { defineConfig } from "@playwright/test";

export default defineConfig({
  ...base,
  webServer: {
    command: "python preview.py",
    url: "http://127.0.0.1:8125/preview",
    reuseExistingServer: false,
  },
});
