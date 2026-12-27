import { NextResponse } from "next/server";
import { z } from "zod";
import { getSystemCtx } from "@/server/system";
import { resolvePlayerToken } from "@/modules/families/player";
import { apiError } from "@/server/api-errors";

export const dynamic = "force-dynamic";

const schema = z.object({
  rating: z.union([z.literal(1), z.literal(-1)]),
  reasons: z.array(z.string().max(40)).max(6).default([]),
  text: z.string().max(1000).optional(),
});

/** Ocena po koncu pravljice: „Všeč nama je“ / „Ni bilo prav“ z razlogi. */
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
    await ctx.families.feedback.create({
      parentId: data.token.parentId,
      childId: data.token.childId,
      storyId: data.story?.id ?? null,
      episodeId: data.episode.id,
      source: "player",
      rating: body.rating,
      reasons: body.reasons,
      text: body.text ?? null,
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return apiError(e);
  }
}
