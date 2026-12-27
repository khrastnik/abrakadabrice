"use server";

import { revalidatePath } from "next/cache";
import { getAdminCtx } from "@/server/context";
import {
  archiveEpisode,
  resetSessionTakes,
  selectTake,
  setEpisodeKind,
  type StudioDeps,
} from "@/modules/episodes/studio";
import type { EpisodeKind } from "@/modules/episodes/types";

type Result = { ok: boolean; error?: string };

async function run(paths: string[], fn: (d: StudioDeps) => Promise<unknown>): Promise<Result> {
  try {
    const ctx = await getAdminCtx();
    await fn({ repo: ctx.repo, storage: ctx.storage, actor: ctx.admin.email });
    for (const p of paths) revalidatePath(p);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function selectTakeAction(episodeId: string, takeId: string): Promise<Result> {
  return run([`/admin/studio/${episodeId}/objava`], (d) => selectTake(d, episodeId, takeId));
}

export async function resetSessionAction(episodeId: string, takeIds: string[]): Promise<Result> {
  return run([`/admin/studio/${episodeId}`], (d) => resetSessionTakes(d, episodeId, takeIds));
}

export async function setKindAction(episodeId: string, kind: EpisodeKind): Promise<Result> {
  return run([`/admin/pravljice/${episodeId}`, `/admin/studio/${episodeId}/objava`], (d) =>
    setEpisodeKind(d, episodeId, kind),
  );
}

export async function archiveAction(episodeId: string): Promise<Result> {
  return run([`/admin/pravljice/${episodeId}`, "/admin/pravljice"], (d) =>
    archiveEpisode(d, episodeId),
  );
}
