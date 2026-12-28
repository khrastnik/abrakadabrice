import { z } from "zod";
import { normalizePhone } from "@/modules/families/phone";

/** Metina testna številka; velja, dokler ni nastavljena prava (docs/META-SETUP.md, F5). */
const TEST_WHATSAPP_NUMBER = "15556760316";

const optionalString = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() !== "" ? v.trim() : undefined));

const list = (v: string | undefined, lower = false) =>
  (v ?? "")
    .split(",")
    .map((s) => (lower ? s.trim().toLowerCase() : s.trim()))
    .filter(Boolean);

const schema = z.object({
  NODE_ENV: optionalString,
  ABK_BACKEND: z
    .enum(["memory", "supabase"])
    .optional()
    .or(z.literal("").transform(() => undefined)),
  NEXT_PUBLIC_SUPABASE_URL: optionalString.pipe(z.string().url().optional()),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: optionalString,
  SUPABASE_SERVICE_ROLE_KEY: optionalString,
  ADMIN_EMAILS: optionalString,
  NARRATORS: optionalString,
  ANTHROPIC_API_KEY: optionalString,
  ANTHROPIC_MODEL_WRITER: optionalString,
  ANTHROPIC_MODEL_FAST: optionalString,
  ANTHROPIC_WRITER_EFFORT: z
    .enum(["low", "medium", "high"])
    .optional()
    .or(z.literal("").transform(() => undefined)),
  OPENAI_API_KEY: optionalString,
  OPENAI_TRANSCRIBE_MODEL: optionalString,
  ABK_DEV_AUTH_SECRET: optionalString,
  NEXT_PUBLIC_SITE_URL: optionalString,
  ABK_CHAT_SECRET: optionalString,
  ABK_PHONE_PEPPER: optionalString,
  CRON_SECRET: optionalString,
  WHATSAPP_APP_SECRET: optionalString,
  WHATSAPP_VERIFY_TOKEN: optionalString,
  WHATSAPP_ACCESS_TOKEN: optionalString,
  WHATSAPP_WABA_ID: optionalString,
  WHATSAPP_APP_ID: optionalString,
  WHATSAPP_PHONE_NUMBER_ID: optionalString,
  WHATSAPP_TEST_RECIPIENT: optionalString,
  WHATSAPP_PUBLIC_NUMBER: optionalString,
  ABK_SEED_DEMO: optionalString,
});

export type AppEnv = {
  nodeEnv: string;
  backend: "memory" | "supabase";
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  supabaseServiceRoleKey?: string;
  adminEmails: string[];
  narrators: string[];
  llm: "anthropic" | "fake";
  anthropicApiKey?: string;
  models: { writer: string; fast: string; writerEffort: "low" | "medium" | "high" };
  transcription: "openai" | "fake";
  openaiApiKey?: string;
  transcribeModel: string;
  devAuthSecret?: string;
  siteUrl?: string;
  chatSecret?: string;
  phonePepper: string;
  cronSecret?: string;
  /** Meta app secret za preverjanje podpisa webhooka (X-Hub-Signature-256). */
  whatsappAppSecret?: string;
  /** Žeton, ki ga vpišeš v Meta pri prijavi webhooka (GET preverjanje). */
  whatsappVerifyToken?: string;
  /** Javni ID aplikacije pri Meti; z njim admin preveri, ali aplikacija prejema sporočila. */
  whatsappAppId?: string;
  /** Upravljanje predlog pri Meti (admin → Nastavitve). */
  whatsappTemplates?: { accessToken: string; wabaId: string };
  /** Pravo pošiljanje; brez vseh treh vrednosti ostane simulacija. Pred fazo 9 samo na testRecipient. */
  whatsapp?: { accessToken: string; phoneNumberId: string; testRecipient: string };
  /** Številka za povezave in QR kode na spletni strani: samo števke z državno kodo. */
  whatsappNumber: string;
  /** Javna številka je nastavljena, torej odgovarja vsem; brez nje spletna stran vodi v brskalnik. */
  whatsappOpen: boolean;
  seedDemo: boolean;
  /** Ključi zunanjih storitev, ki manjkajo in so zato zamenjani s fake adapterji. */
  missing: string[];
};

export function parseEnv(source: Record<string, string | undefined>): AppEnv {
  const e = schema.parse(source);
  const publicNumber = normalizePhone(e.WHATSAPP_PUBLIC_NUMBER ?? "")?.slice(1);
  const hasSupabase = Boolean(e.NEXT_PUBLIC_SUPABASE_URL && e.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const backend = e.ABK_BACKEND ?? (hasSupabase ? "supabase" : "memory");

  const missing: string[] = [];
  if (!e.NEXT_PUBLIC_SUPABASE_URL) missing.push("NEXT_PUBLIC_SUPABASE_URL");
  if (!e.NEXT_PUBLIC_SUPABASE_ANON_KEY) missing.push("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  if (!e.ANTHROPIC_API_KEY) missing.push("ANTHROPIC_API_KEY");
  if (!e.OPENAI_API_KEY) missing.push("OPENAI_API_KEY");

  return {
    nodeEnv: e.NODE_ENV ?? "development",
    backend,
    supabaseUrl: e.NEXT_PUBLIC_SUPABASE_URL,
    supabaseAnonKey: e.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    supabaseServiceRoleKey: e.SUPABASE_SERVICE_ROLE_KEY,
    adminEmails: list(e.ADMIN_EMAILS, true),
    narrators: list(e.NARRATORS),
    llm: e.ANTHROPIC_API_KEY ? "anthropic" : "fake",
    anthropicApiKey: e.ANTHROPIC_API_KEY,
    models: {
      writer: e.ANTHROPIC_MODEL_WRITER ?? "claude-opus-5-5",
      fast: e.ANTHROPIC_MODEL_FAST ?? "claude-haiku-5-5",
      writerEffort: e.ANTHROPIC_WRITER_EFFORT ?? "medium",
    },
    transcription: e.OPENAI_API_KEY ? "openai" : "fake",
    openaiApiKey: e.OPENAI_API_KEY,
    transcribeModel: e.OPENAI_TRANSCRIBE_MODEL ?? "whisper-1",
    devAuthSecret: e.ABK_DEV_AUTH_SECRET,
    siteUrl: e.NEXT_PUBLIC_SITE_URL,
    chatSecret: e.ABK_CHAT_SECRET ?? e.ABK_DEV_AUTH_SECRET,
    phonePepper: e.ABK_PHONE_PEPPER ?? "abrakadabrica",
    cronSecret: e.CRON_SECRET,
    whatsappAppSecret: e.WHATSAPP_APP_SECRET,
    whatsappVerifyToken: e.WHATSAPP_VERIFY_TOKEN,
    whatsappAppId: e.WHATSAPP_APP_ID,
    whatsappTemplates:
      e.WHATSAPP_ACCESS_TOKEN && e.WHATSAPP_WABA_ID
        ? { accessToken: e.WHATSAPP_ACCESS_TOKEN, wabaId: e.WHATSAPP_WABA_ID }
        : undefined,
    whatsapp:
      e.WHATSAPP_ACCESS_TOKEN && e.WHATSAPP_PHONE_NUMBER_ID && e.WHATSAPP_TEST_RECIPIENT
        ? {
            accessToken: e.WHATSAPP_ACCESS_TOKEN,
            phoneNumberId: e.WHATSAPP_PHONE_NUMBER_ID,
            testRecipient: e.WHATSAPP_TEST_RECIPIENT,
          }
        : undefined,
    whatsappNumber: publicNumber ?? TEST_WHATSAPP_NUMBER,
    whatsappOpen: Boolean(publicNumber),
    seedDemo: e.ABK_SEED_DEMO === "1",
    missing,
  };
}

let cached: AppEnv | undefined;

export function getEnv(): AppEnv {
  if (!cached) cached = parseEnv(process.env as Record<string, string | undefined>);
  return cached;
}
