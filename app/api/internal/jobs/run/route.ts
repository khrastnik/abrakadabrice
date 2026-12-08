import { NextResponse } from "next/server";
import { getEnv } from "@/config/env";
import { getSystemCtxFor } from "@/server/system";
import { runScheduler } from "@/modules/families/delivery";
import { apiError } from "@/server/api-errors";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Runner (cron): po 15:30 dodeli današnje pravljice in pošlje zapadle. Zaščiten s CRON_SECRET. */
export async function POST(request: Request) {
  const secret = getEnv().cronSecret;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Ni dovoljeno" }, { status: 401 });
  }
  try {
    const ctx = await getSystemCtxFor(request);
    return NextResponse.json(await runScheduler(ctx.deps));
  } catch (e) {
    return apiError(e);
  }
}

export const GET = POST;
