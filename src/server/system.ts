import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getEnv, type AppEnv } from "@/config/env";
import type { FileStorage, Repo } from "@/modules/repo";
import type { FamilyRepo } from "@/modules/families/repo";
import type { EngineDeps } from "@/modules/families/engine";
import type { PushClient } from "@/modules/web/push";
import { createPushClient } from "@/infrastructure/push/factory";
import { createWhatsAppClient } from "@/infrastructure/whatsapp/factory";
import {
  createMemoryRepo,
  createMemoryStorage,
  getMemoryState,
} from "@/infrastructure/memory/memory-repo";
import { createMemoryFamilyRepo } from "@/infrastructure/memory/family-repo";
import { seedDemo } from "@/infrastructure/memory/demo-seed";
import { createSupabaseRepo, createSupabaseStorage } from "@/infrastructure/supabase/supabase-repo";
import { createSupabaseFamilyRepo } from "@/infrastructure/supabase/family-repo";

export class MissingServiceKeyError extends Error {
  constructor() {
    super("Strežnik nima ključa SUPABASE_SERVICE_ROLE_KEY, zato simuliran WhatsApp še ne deluje.");
  }
}

export type SystemCtx = {
  env: AppEnv;
  repo: Repo;
  families: FamilyRepo;
  storage: FileStorage;
  deps: EngineDeps;
  push: PushClient;
};

/**
 * Strežniški kontekst za javne poti (landing, klepet, predvajalnik, runner).
 * Starši se ne prijavljajo, zato v Supabase načinu teče s service role ključem (DECISIONS #5).
 */
export async function getSystemCtx(): Promise<SystemCtx> {
  const env = getEnv();
  let repo: Repo;
  let families: FamilyRepo;
  let storage: FileStorage;
  if (env.backend === "memory") {
    const state = getMemoryState(env.narrators);
    repo = createMemoryRepo(state);
    storage = createMemoryStorage(state);
    families = createMemoryFamilyRepo(state);
    if (env.seedDemo) await seedDemo(state, repo, storage);
  } else {
    if (!env.supabaseUrl || !env.supabaseServiceRoleKey) throw new MissingServiceKeyError();
    const db = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    repo = createSupabaseRepo(db);
    storage = createSupabaseStorage(db);
    families = createSupabaseFamilyRepo(db);
  }
  const deps: EngineDeps = {
    repo,
    families,
    wa: createWhatsAppClient(env, families),
    now: () => new Date(),
    siteUrl: env.siteUrl ?? "",
    phonePepper: env.phonePepper,
  };
  const push = createPushClient(env, families);
  return { env, repo, families, storage, deps, push };
}

/** Isto kot getSystemCtx, a z absolutnim URL-jem iz zahteve, ko NEXT_PUBLIC_SITE_URL ni nastavljen. */
export async function getSystemCtxFor(request: Request): Promise<SystemCtx> {
  const ctx = await getSystemCtx();
  if (!ctx.deps.siteUrl) ctx.deps.siteUrl = new URL(request.url).origin;
  return ctx;
}
