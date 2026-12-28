import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);

const env = {
  ABK_BACKEND: "memory",
  ADMIN_EMAILS: "admin@example.com",
  NARRATORS: "Maja,Luka",
  ABK_DEV_AUTH_SECRET: "e2e-secret-not-for-production",
  ABK_CHAT_SECRET: "e2e-chat-secret",
  ABK_SEED_DEMO: "1",
  CRON_SECRET: "e2e-cron",
  WHATSAPP_APP_SECRET: "e2e-app-secret",
  WHATSAPP_VERIFY_TOKEN: "e2e-verify",
  WHATSAPP_PUBLIC_NUMBER: "",
  NEXT_PUBLIC_SUPABASE_URL: "",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "",
  ANTHROPIC_API_KEY: "",
  OPENAI_API_KEY: "",
  // Majhna modela enake oblike: testi ne prenašajo pravih (300 MB) z interneta.
  NEXT_PUBLIC_STUDIO_MODEL_URL: `http://localhost:${PORT}/test-model`,
  NEXT_PUBLIC_STUDIO_MODEL_SHA256:
    "cc3f127235c9fd1d5b35311b8df7f3a93aea9d6cd66541359f2b6a495cd91398,5395aa41dbe89229b3603e318d6873ccf0f9cc7764030458e7a367c480f17028",
};

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 120_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      testIgnore: /studio-fix/,
      use: {
        ...devices["Desktop Chrome"],
        permissions: ["microphone"],
        launchOptions: {
          args: [
            "--use-fake-device-for-media-stream",
            "--use-fake-ui-for-media-stream",
            // Govoru podoben signal (roza šum z zlogovnim ritmom) namesto piskov.
            `--use-file-for-fake-audio-capture=${path.resolve("tests/fixtures/voice-like.wav")}`,
          ],
        },
      },
    },
    {
      // Posnetek z jasnimi premori med povedmi, za popravek od stavka.
      name: "chromium-premori",
      testMatch: /studio-fix/,
      use: {
        ...devices["Desktop Chrome"],
        permissions: ["microphone"],
        launchOptions: {
          args: [
            "--use-fake-device-for-media-stream",
            "--use-fake-ui-for-media-stream",
            `--use-file-for-fake-audio-capture=${path.resolve("tests/fixtures/voice-pauses.wav")}`,
          ],
        },
      },
    },
  ],
  webServer: [
    {
      command: `pnpm build && pnpm start -p ${PORT}`,
      url: `http://localhost:${PORT}/api/health`,
      timeout: 300_000,
      reuseExistingServer: !process.env.CI,
      env,
    },
    {
      // Isti build z nastavljeno javno številko: spletna stran vodi v WhatsApp.
      command: `until curl -sf http://localhost:${PORT}/api/health; do sleep 1; done; pnpm start -p ${PORT + 1}`,
      url: `http://localhost:${PORT + 1}/api/health`,
      timeout: 300_000,
      reuseExistingServer: !process.env.CI,
      env: { ...env, WHATSAPP_PUBLIC_NUMBER: "+386 40 000 111" },
    },
  ],
});
