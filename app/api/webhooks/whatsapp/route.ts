import { NextResponse, type NextRequest } from "next/server";
import { getEnv } from "@/config/env";
import { getSystemCtxFor } from "@/server/system";
import { processWebhook, verifySignature, type MetaWebhook } from "@/modules/whatsapp/webhook";
import { apiError } from "@/server/api-errors";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Meta preverjanje ob prijavi webhooka: vrni hub.challenge, če se žeton ujema. */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const token = getEnv().whatsappVerifyToken;
  if (q.get("hub.mode") === "subscribe" && token && q.get("hub.verify_token") === token) {
    return new NextResponse(q.get("hub.challenge") ?? "", {
      headers: { "content-type": "text/plain" },
    });
  }
  return NextResponse.json({ error: "Napačen žeton" }, { status: 403 });
}

/**
 * Dogodki WhatsAppa. Podpis se preveri na surovem telesu; brez pravega podpisa 401.
 * Obdelava je sinhrona (Meta čaka do ~20 s); ponovljen webhook je zaradi wamid brez učinka.
 */
export async function POST(request: Request) {
  const secret = getEnv().whatsappAppSecret;
  if (!secret) {
    return NextResponse.json({ error: "WHATSAPP_APP_SECRET ni nastavljen" }, { status: 503 });
  }
  const raw = await request.text();
  if (!verifySignature(raw, request.headers.get("x-hub-signature-256"), secret)) {
    return NextResponse.json({ error: "Napačen podpis" }, { status: 401 });
  }
  let payload: MetaWebhook;
  try {
    payload = JSON.parse(raw) as MetaWebhook;
  } catch {
    return NextResponse.json({ error: "Neveljaven JSON" }, { status: 400 });
  }
  try {
    const ctx = await getSystemCtxFor(request);
    return NextResponse.json({ ok: true, ...(await processWebhook(ctx.deps, payload)) });
  } catch (e) {
    return apiError(e);
  }
}
