"use server";

import { revalidatePath } from "next/cache";
import { getAdminCtx } from "@/server/context";
import {
  addComment,
  applyComments,
  approveForRecording,
  generateVersion,
  resolveComment,
  rewriteSection,
  saveManualEdit,
  type Deps,
} from "@/modules/episodes/service";
import { SECTION_DEFS, type Section, type SectionKey } from "@/modules/episodes/types";

export type ActionResult = { ok: boolean; error?: string };

async function run(id: string, fn: (d: Deps) => Promise<unknown>) {
  try {
    await fn(await deps());
    revalidatePath(`/admin/pravljice/${id}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

async function deps(): Promise<Deps> {
  const ctx = await getAdminCtx();
  return { repo: ctx.repo, llm: ctx.llm, actor: ctx.admin.email };
}

export async function saveEditAction(
  id: string,
  edit: { title: string; teaser: string; sections: { key: SectionKey; text: string }[] },
): Promise<ActionResult> {
  const sections: Section[] = SECTION_DEFS.map((d) => ({
    key: d.key,
    label: d.label,
    text: edit.sections.find((s) => s.key === d.key)?.text ?? "",
  }));
  return run(id, (d) =>
    saveManualEdit(d, id, {
      title: edit.title.slice(0, 40),
      teaser: edit.teaser.slice(0, 120),
      sections,
    }),
  );
}

export async function addTextCommentAction(
  id: string,
  sectionKey: SectionKey,
  text: string,
  quote: string | null,
): Promise<ActionResult> {
  return run(id, (d) => addComment(d, { episodeId: id, sectionKey, kind: "text", text, quote }));
}

export async function resolveCommentAction(id: string, commentId: string): Promise<ActionResult> {
  return run(id, (d) => resolveComment(d, commentId));
}

export async function applyCommentsAction(id: string): Promise<ActionResult> {
  return run(id, (d) => applyComments(d, id));
}

export async function rewriteSectionAction(
  id: string,
  key: SectionKey,
  instruction: string,
): Promise<ActionResult> {
  return run(id, (d) => rewriteSection(d, id, key, instruction));
}

export async function regenerateAction(id: string, instruction: string): Promise<ActionResult> {
  return run(id, (d) => generateVersion(d, id, "regenerate", instruction || null));
}

export async function approveAction(id: string): Promise<ActionResult> {
  return run(id, (d) => approveForRecording(d, id));
}
