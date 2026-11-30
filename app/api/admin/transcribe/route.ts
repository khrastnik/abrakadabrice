import { NextResponse } from "next/server";
import { getAdminCtx } from "@/server/context";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Narek: zvok se samo prepiše in se ne shrani (PRD: zvok nareka se po prepisu izbriše). */
export async function POST(request: Request) {
  const ctx = await getAdminCtx();
  const form = await request.formData();
  const audio = form.get("audio");
  if (!(audio instanceof Blob) || audio.size === 0) {
    return NextResponse.json({ error: "Ni posnetka" }, { status: 400 });
  }
  if (audio.size > 10 * 1024 * 1024) {
    return NextResponse.json({ error: "Posnetek je predolg" }, { status: 413 });
  }
  try {
    const text = await ctx.transcriber.transcribe(audio, "narek.webm");
    return NextResponse.json({ text });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
