import { NextResponse } from "next/server";
import { z } from "zod";
import { getSystemCtx } from "@/server/system";
import { resolvePlayerToken } from "@/modules/families/player";
import { apiError } from "@/server/api-errors";

export const dynamic = "force-dynamic";

const schema = z.object({
  event: z.enum(["open", "play", "progress_25", "progress_50", "progress_75", "complete"]),
  position: z.number().min(0).max(36000).optional(),
});

/** Dogodki predvajalnika (PRD: odprto, predvajanje, 25/50/75 %, do konca). */
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    const body = schema.parse(await request.json());
    const ctx = await getSystemCtx();
    const data = await resolvePlayerToken(
      ctx.repo,
      ctx.families,
      token,
      new Date(),
      new URL(request.url).searchParams.get("s"),
    );
    if (!data) return NextResponse.json({ error: "Povezava je potekla" }, { status: 404 });
    await ctx.families.listen.create({
      storyId: data.story?.id ?? null,
      tokenId: data.token.id,
      parentId: data.token.parentId,
      event: body.event,
      positionS: body.position ?? null,
    });
    if (data.story && (body.event === "progress_50" || body.event === "complete")) {
      if (data.story.status === "sent" || data.story.status === "delivered") {
        await ctx.families.stories.update(data.story.id, { status: "listened" });
      }
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return apiError(e);
  }
}
