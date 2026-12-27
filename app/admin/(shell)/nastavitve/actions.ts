"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAdminCtx } from "@/server/context";
import { parseAllowlist } from "@/modules/families/allowlist";
import { applyProfile } from "@/infrastructure/whatsapp/profile-api";
import { templateApi, type TemplateInfo } from "@/infrastructure/whatsapp/template-api";

export type SettingsState = { ok?: boolean; error?: string };

const schema = z.object({
  narrators: z.string().transform((s) =>
    s
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean),
  ),
  defaultDeliveryTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Ura mora biti HH:MM"),
  teleprompterWpm: z.coerce.number().int().min(60, "Hitrost: 60–180").max(180, "Hitrost: 60–180"),
  minWorldStock: z.coerce.number().int().min(1, "Zaloga: 1–100").max(100, "Zaloga: 1–100"),
  simAllowedPhones: z.string().optional().default(""),
  betaMode: z
    .string()
    .optional()
    .transform((v) => v === "on"),
  betaIgnoreTrial: z
    .string()
    .optional()
    .transform((v) => v === "on"),
});

export async function saveSettings(_: SettingsState, form: FormData): Promise<SettingsState> {
  const ctx = await getAdminCtx();
  const parsed = schema.safeParse(Object.fromEntries(form.entries()));
  if (!parsed.success) return { error: parsed.error.issues.map((i) => i.message).join(" · ") };
  const [h, m] = parsed.data.defaultDeliveryTime.split(":").map(Number);
  const minutes = h * 60 + m;
  if (minutes < 18 * 60 || minutes > 21 * 60 + 30) {
    return { error: "Ura dostave mora biti med 18:00 in 21:30." };
  }
  const allow = parseAllowlist(parsed.data.simAllowedPhones);
  if (allow.invalid.length) {
    return { error: `Neveljavne testne številke: ${allow.invalid.join(", ")}` };
  }
  await ctx.repo.settings.update({ ...parsed.data, simAllowedPhones: allow.phones });
  revalidatePath("/admin/nastavitve");
  return { ok: true };
}

export type TemplateState = { template?: TemplateInfo; error?: string };

export type ConnectState = { connected?: boolean; error?: string };

/** Poveže račun WhatsApp z aplikacijo, da Meta prejeta sporočila pošilja na naš webhook. */
export async function connectWhatsApp(): Promise<ConnectState> {
  const { env } = await getAdminCtx();
  if (!env.whatsappTemplates) {
    return { error: "Manjka WHATSAPP_ACCESS_TOKEN ali WHATSAPP_WABA_ID." };
  }
  try {
    await templateApi(env.whatsappTemplates).connect();
    return { connected: true };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export type ProfileState = { ok?: boolean; error?: string };

/** Vpiše sliko, opis, spletni strani in ukaze v poslovni profil številke. */
export async function updateProfile(): Promise<ProfileState> {
  const { env } = await getAdminCtx();
  if (!env.whatsapp || !env.whatsappAppId || !env.siteUrl) {
    return { error: "Manjka nastavitev WHATSAPP_* ali NEXT_PUBLIC_SITE_URL." };
  }
  try {
    await applyProfile({ ...env.whatsapp, appId: env.whatsappAppId, siteUrl: env.siteUrl });
    return { ok: true };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

/** Odda večerno predlogo Meti v odobritev. */
export async function submitTemplate(): Promise<TemplateState> {
  const { env } = await getAdminCtx();
  if (!env.whatsappTemplates || !env.siteUrl) {
    return { error: "Manjka WHATSAPP_ACCESS_TOKEN, WHATSAPP_WABA_ID ali NEXT_PUBLIC_SITE_URL." };
  }
  try {
    return { template: await templateApi(env.whatsappTemplates).submit(env.siteUrl) };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
