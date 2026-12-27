import { NextResponse } from "next/server";
import { getSystemCtx } from "@/server/system";
import { resolvePlayerToken } from "@/modules/families/player";
import { apiError } from "@/server/api-errors";

export const dynamic = "force-dynamic";

/** Zvok pravljice prek žetona: preusmeritev na podpisan URL (60 min, podpira Range). */
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    const ctx = await getSystemCtx();
    const data = await resolvePlayerToken(
      ctx.repo,
      ctx.families,
      token,
      new Date(),
      new URL(request.url).searchParams.get("s"),
    );
    if (!data) return NextResponse.json({ error: "Povezava je potekla" }, { status: 404 });
    await ctx.families.tokens.touch(data.token.id);
    if (ctx.env.backend === "memory") {
      const file = await ctx.storage.download("episode-audio", data.episode.audioPath!);
      if (!file) return NextResponse.json({ error: "Ni zvoka" }, { status: 404 });
      return new NextResponse(file.data, {
        headers: { "content-type": "audio/mpeg", "accept-ranges": "bytes" },
      });
    }
    return NextResponse.redirect(
      await ctx.storage.signedUrl("episode-audio", data.episode.audioPath!, 3600),
    );
  } catch (e) {
    return apiError(e);
  }
}
