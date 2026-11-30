"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getAdminCtx } from "@/server/context";
import { createDraft } from "@/modules/episodes/service";

export type CreateState = { error?: string };

const schema = z.object({
  worldId: z.string().min(1, "Izberi svet"),
  kind: z.enum(["pilot", "regular", "special"]),
  keywords: z
    .string()
    .transform((s) => JSON.parse(s || "[]") as unknown)
    .pipe(z.array(z.string().trim().min(1)).max(20)),
  outline: z.string().trim().max(4000),
  aiNote: z.string().trim().max(500),
  targetSeconds: z.coerce.number().int().min(120).max(600),
});

export async function createEpisodeAction(_: CreateState, form: FormData): Promise<CreateState> {
  const ctx = await getAdminCtx();
  const parsed = schema.safeParse(Object.fromEntries(form.entries()));
  if (!parsed.success) return { error: parsed.error.issues.map((i) => i.message).join(" · ") };
  const v = parsed.data;
  let id: string;
  try {
    const ep = await createDraft(
      { repo: ctx.repo, llm: ctx.llm, actor: ctx.admin.email },
      {
        worldId: v.worldId,
        kind: v.kind,
        keywords: v.keywords,
        outline: v.outline,
        dictationTranscript: null,
        aiNote: v.aiNote || null,
        targetSeconds: v.targetSeconds,
      },
    );
    id = ep.id;
  } catch (e) {
    return { error: (e as Error).message };
  }
  redirect(`/admin/pravljice/${id}`);
}
