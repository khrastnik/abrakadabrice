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
import { requireAdmin, type Admin } from "./auth";

export type Ctx = {
  env: AppEnv;
  admin: Admin;
  repo: Repo;
  storage: FileStorage;
  llm: LlmClient;
  transcriber: TranscriptionClient;
};

/** Kontekst za admin strani in akcije. Zahteva prijavljenega admina. */
export async function getAdminCtx(): Promise<Ctx> {
  const env = getEnv();
  const admin = await requireAdmin();
  let repo: Repo;
  let storage: FileStorage;
  if (env.backend === "memory") {
    const state = getMemoryState(env.narrators);
    repo = createMemoryRepo(state);
    storage = createMemoryStorage(state);
  } else {
    const db = await createServerSupabase();
    repo = createSupabaseRepo(db);
    storage = createSupabaseStorage(db);
  }
  return {
    env,
    admin,
    repo,
    storage,
    llm: createLlmClient(env),
    transcriber: createTranscriptionClient(env),
  };
}
