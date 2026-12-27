import { NextResponse } from "next/server";
import { getAdminCtx } from "@/server/context";
import { recordTake } from "@/modules/episodes/studio";
import { SECTION_KEYS, type SectionKey } from "@/modules/episodes/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Naloži posnetek odseka (MP3) v bucket `takes` in ga zabeleži v `recording_takes`. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getAdminCtx();
  const form = await request.formData();
  const audio = form.get("audio");
  const sectionKey = String(form.get("sectionKey") ?? "") as SectionKey;
  const durationS = Number(form.get("durationS"));
  const num = (k: string) => {
    const v = form.get(k);
    return v == null || v === "" ? null : Number(v);
  };
  if (!(audio instanceof Blob) || audio.size === 0) {
    return NextResponse.json({ error: "Ni posnetka" }, { status: 400 });
  }
  if (!SECTION_KEYS.includes(sectionKey) || !Number.isFinite(durationS)) {
    return NextResponse.json({ error: "Napačni podatki" }, { status: 400 });
  }
  try {
    const take = await recordTake(
      { repo: ctx.repo, storage: ctx.storage, actor: ctx.admin.email },
      id,
      {
        sectionKey,
        audio: await audio.arrayBuffer(),
        durationS,
        peakDb: num("peakDb"),
        noiseDb: num("noiseDb"),
        speechDb: num("speechDb"),
        snrDb: num("snrDb"),
        version: num("version"),
        extra: form.get("extra") === "1",
      },
    );
    return NextResponse.json({ take });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 409 });
  }
}
