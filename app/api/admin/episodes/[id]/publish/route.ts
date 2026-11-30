import { NextResponse } from "next/server";
import { getAdminCtx } from "@/server/context";
import { publishEpisode } from "@/modules/episodes/studio";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Objava: brskalnik pošlje zlepljen, normaliziran MP3 (mono 64 kbps, −16 LUFS). */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getAdminCtx();
  const form = await request.formData();
  const audio = form.get("audio");
  const narrator = String(form.get("narrator") ?? "");
  const durationS = Number(form.get("durationS"));
  if (!(audio instanceof Blob) || audio.size === 0 || audio.type !== "audio/mpeg") {
    return NextResponse.json({ error: "Manjka MP3" }, { status: 400 });
  }
  try {
    const episode = await publishEpisode(
      { repo: ctx.repo, storage: ctx.storage, actor: ctx.admin.email },
      id,
      { audio: await audio.arrayBuffer(), narrator, durationS },
    );
    return NextResponse.json({ episode });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 409 });
  }
}
