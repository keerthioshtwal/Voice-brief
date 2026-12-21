import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "e2e",
  workers: 1,
  timeout: 10000,
  outputDir: "test-results/current",
  use: {
    baseURL: "http://127.0.0.1:3187",
    channel: "chrome",
    launchOptions: { args: ["--use-fake-device-for-media-stream"] },
    permissions: ["clipboard-read", "clipboard-write", "microphone"],
  },
  webServer: {
    command: "npm start -- -H 127.0.0.1 -p 3187",
    url: "http://127.0.0.1:3187",
  },
});
