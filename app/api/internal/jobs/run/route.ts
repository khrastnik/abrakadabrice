import { NextResponse } from "next/server";
import { getEnv } from "@/config/env";
import { getSystemCtxFor } from "@/server/system";
import { runScheduler } from "@/modules/families/delivery";
import { notifyWeb } from "@/modules/web/notify";
import { apiError } from "@/server/api-errors";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Runner (cron): po 15:30 dodeli današnje pravljice in pošlje zapadle, spletnim staršem pa obvestilo. Zaščiten s CRON_SECRET. */
export async function POST(request: Request) {
  const secret = getEnv().cronSecret;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Ni dovoljeno" }, { status: 401 });
  }
  try {
    const ctx = await getSystemCtxFor(request);
    // Kanala sta neodvisna: napaka pri WhatsAppu ne ustavi obvestil in obratno.
    const [whatsapp, web] = await Promise.allSettled([
      runScheduler(ctx.deps),
      notifyWeb({ ...ctx.deps, push: ctx.push }),
    ]);
    if (whatsapp.status === "rejected") throw whatsapp.reason;
    if (web.status === "rejected") throw web.reason;
    return NextResponse.json({ ...whatsapp.value, web: web.value });
  } catch (e) {
    return apiError(e);
  }
}

export const GET = POST;
