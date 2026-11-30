import { describe, expect, it } from "vitest";
import { parseEnv } from "@/config/env";

describe("parseEnv", () => {
  it("brez ključev vklopi fake adapterje in memory backend", () => {
    const env = parseEnv({ NODE_ENV: "development" });
    expect(env.backend).toBe("memory");
    expect(env.llm).toBe("fake");
    expect(env.transcription).toBe("fake");
    expect(env.missing).toEqual(
      expect.arrayContaining([
        "NEXT_PUBLIC_SUPABASE_ANON_KEY",
        "ANTHROPIC_API_KEY",
        "OPENAI_API_KEY",
      ]),
    );
  });

  it("s Supabase ključi uporabi supabase backend", () => {
    const env = parseEnv({
      NODE_ENV: "production",
      NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
    });
    expect(env.backend).toBe("supabase");
  });

  it("ABK_BACKEND=memory vsili memory backend (e2e)", () => {
    const env = parseEnv({
      ABK_BACKEND: "memory",
      NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
    });
    expect(env.backend).toBe("memory");
  });

  it("z Anthropic ključem uporabi pravi LLM", () => {
    expect(parseEnv({ ANTHROPIC_API_KEY: "sk-ant-x" }).llm).toBe("anthropic");
    expect(parseEnv({ OPENAI_API_KEY: "sk-x" }).transcription).toBe("openai");
  });

  it("razčleni sezname ADMIN_EMAILS in NARRATORS", () => {
    const env = parseEnv({ ADMIN_EMAILS: " A@x.si, b@y.si ,", NARRATORS: "Maja, Luka" });
    expect(env.adminEmails).toEqual(["a@x.si", "b@y.si"]);
    expect(env.narrators).toEqual(["Maja", "Luka"]);
  });

  it("zavrne neveljaven Supabase URL", () => {
    expect(() => parseEnv({ NEXT_PUBLIC_SUPABASE_URL: "ni-url" })).toThrow();
  });
});
