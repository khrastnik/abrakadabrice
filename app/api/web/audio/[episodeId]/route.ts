import { NextResponse } from "next/server";
import { getWebParent, readOnce, webEpisode } from "@/modules/web/service";
import { apiError } from "@/server/api-errors";
import { getSystemCtx } from "@/server/system";
import { getWebParentId } from "@/server/web-session";

export const dynamic = "force-dynamic";

/** Zvok za spletno aplikacijo; kdo sme kaj slišati, odloči `webEpisode`. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ episodeId: string }> },
) {
  try {
    const { episodeId } = await params;
    const { deps: base, env, storage } = await getSystemCtx();
    const deps = { ...base, repo: readOnce(base.repo) };
    const episode = await webEpisode(deps, await getWebParent(deps, await getWebParentId()), {
      episodeId,
      childId: new URL(request.url).searchParams.get("child"),
    });
    if (!episode?.audioPath)
      return NextResponse.json({ error: "Pravljica ni na voljo" }, { status: 404 });
    if (env.backend === "memory") {
      const file = await storage.download("episode-audio", episode.audioPath);
      if (!file) return NextResponse.json({ error: "Ni zvoka" }, { status: 404 });
      return new NextResponse(file.data, {
        headers: { "content-type": "audio/mpeg", "accept-ranges": "bytes" },
      });
    }
    return NextResponse.redirect(await storage.signedUrl("episode-audio", episode.audioPath, 3600));
  } catch (e) {
    return apiError(e);
  }
}
