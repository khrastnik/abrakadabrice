import { NextResponse, type NextRequest } from "next/server";
import { getSystemCtx } from "@/server/system";
import { clearChat, getChatParentId } from "@/server/chat-session";
import { apiError } from "@/server/api-errors";
import { nextStoryLabelFor } from "@/modules/families/status";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const parentId = await getChatParentId();
    if (!parentId) return NextResponse.json({ error: "Ni seje" }, { status: 401 });
    const ctx = await getSystemCtx();
    const parent = await ctx.families.parents.get(parentId);
    if (!parent) {
      await clearChat();
      return NextResponse.json({ error: "Profil ne obstaja", code: "deleted" }, { status: 410 });
    }
    const since = request.nextUrl.searchParams.get("since") ?? undefined;
    const messages = await ctx.families.messages.list(parentId, since);
    return NextResponse.json({
      parent: { status: parent.status, phone: parent.phoneE164 },
      next: await nextStoryLabelFor({ families: ctx.families, now: () => new Date() }, parent),
      messages,
    });
  } catch (e) {
    return apiError(e);
  }
}
