import { NextResponse } from "next/server";
import { z } from "zod";
import { getSystemCtxFor } from "@/server/system";
import { getChatParentId } from "@/server/chat-session";
import { handleInbound } from "@/modules/families/engine";
import { apiError } from "@/server/api-errors";

export const dynamic = "force-dynamic";

const schema = z.union([
  z.object({ text: z.string().trim().min(1).max(1000) }),
  z.object({ replyId: z.string().min(1).max(100), title: z.string().max(100) }),
]);

/** Simuliran webhook: starš pošlje besedilo ali tapne gumb. */
export async function POST(request: Request) {
  try {
    const parentId = await getChatParentId();
    if (!parentId) return NextResponse.json({ error: "Ni seje" }, { status: 401 });
    const input = schema.parse(await request.json());
    const ctx = await getSystemCtxFor(request);
    await handleInbound(ctx.deps, parentId, input);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return apiError(e);
  }
}
