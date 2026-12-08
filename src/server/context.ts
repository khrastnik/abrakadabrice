import "server-only";
import { getEnv, type AppEnv } from "@/config/env";
import type { FileStorage, Repo } from "@/modules/repo";
import {
  createMemoryRepo,
  createMemoryStorage,
  getMemoryState,
} from "@/infrastructure/memory/memory-repo";
import { createSupabaseRepo, createSupabaseStorage } from "@/infrastructure/supabase/supabase-repo";
import { createLlmClient } from "@/infrastructure/ai/factory";
import { createTranscriptionClient } from "@/infrastructure/transcription/factory";
import type { LlmClient } from "@/modules/episodes/llm";
import type { TranscriptionClient } from "@/modules/episodes/transcription";
import { createServerSupabase } from "./supabase";
import type { FamilyRepo } from "@/modules/families/repo";
import { createMemoryFamilyRepo } from "@/infrastructure/memory/family-repo";
import { createSupabaseFamilyRepo } from "@/infrastructure/supabase/family-repo";
import { seedDemo } from "@/infrastructure/memory/demo-seed";
import { requireAdmin, type Admin } from "./auth";

export type Ctx = {
  env: AppEnv;
  admin: Admin;
  repo: Repo;
  storage: FileStorage;
  families: FamilyRepo;
  llm: LlmClient;
  transcriber: TranscriptionClient;
};

/** Kontekst za admin strani in akcije. Zahteva prijavljenega admina. */
export async function getAdminCtx(): Promise<Ctx> {
  const env = getEnv();
  const admin = await requireAdmin();
  let repo: Repo;
  let storage: FileStorage;
  let families: FamilyRepo;
  if (env.backend === "memory") {
    const state = getMemoryState(env.narrators);
    repo = createMemoryRepo(state);
    storage = createMemoryStorage(state);
    families = createMemoryFamilyRepo(state);
    if (env.seedDemo) await seedDemo(state, repo, storage);
  } else {
    const db = await createServerSupabase();
    repo = createSupabaseRepo(db);
    storage = createSupabaseStorage(db);
    families = createSupabaseFamilyRepo(db);
  }
  return {
    env,
    admin,
    repo,
    storage,
    families,
    llm: createLlmClient(env),
    transcriber: createTranscriptionClient(env),
  };
}
