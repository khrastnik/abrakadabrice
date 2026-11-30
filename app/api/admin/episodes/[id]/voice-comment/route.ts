import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminCtx } from "@/server/context";
import { addComment } from "@/modules/episodes/service";
import { SECTION_KEYS, type SectionKey } from "@/modules/episodes/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Zvočni komentar (do 60 s): shrani zvok v `takes/voice/…` in samodejni prepis. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getAdminCtx();
  const form = await request.formData();
  const audio = form.get("audio");
  const sectionKey = String(form.get("sectionKey") ?? "") as SectionKey;
  if (!(audio instanceof Blob) || audio.size === 0) {
    return NextResponse.json({ error: "Ni posnetka" }, { status: 400 });
  }
  if (!SECTION_KEYS.includes(sectionKey)) {
    return NextResponse.json({ error: "Neznan odsek" }, { status: 400 });
  }
  const type = (audio.type || "audio/webm").split(";")[0];
  const ext = type.includes("ogg") ? "ogg" : type.includes("mp4") ? "m4a" : "webm";
  const path = `voice/${id}/${randomUUID()}.${ext}`;
  await ctx.storage.upload("takes", path, await audio.arrayBuffer(), type);
  let transcript = "";
  try {
    transcript = await ctx.transcriber.transcribe(audio, `komentar.${ext}`);
  } catch {
    transcript = "(prepis ni uspel)";
  }
  const comment = await addComment(
    { repo: ctx.repo, llm: ctx.llm, actor: ctx.admin.email },
    { episodeId: id, sectionKey, kind: "voice", audioPath: path, transcript },
  );
  return NextResponse.json({ comment });
}
