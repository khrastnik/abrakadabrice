import "server-only";
import type { EngineDeps } from "@/modules/families/engine";
import { createWhatsAppClient } from "@/infrastructure/whatsapp/factory";
import type { Ctx } from "./context";

/** Pogovorni in dostavni motor z adminovo sejo (RLS: admin vidi vse). */
export function adminEngineDeps(ctx: Ctx, origin?: string): EngineDeps {
  return {
    repo: ctx.repo,
    families: ctx.families,
    wa: createWhatsAppClient(ctx.env, ctx.families),
    now: () => new Date(),
    siteUrl: ctx.env.siteUrl ?? origin ?? "",
    phonePepper: ctx.env.phonePepper,
  };
}
