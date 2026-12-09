import { NextResponse } from "next/server";
import { z } from "zod";
import { getSystemCtxFor } from "@/server/system";
import { getChatParentId, setChatParent } from "@/server/chat-session";
import { registerFromLanding } from "@/modules/families/engine";
import { normalizePhone } from "@/modules/families/phone";
import { isAllowedForSim } from "@/modules/families/allowlist";
import { apiError } from "@/server/api-errors";

export const dynamic = "force-dynamic";

const schema = z.object({
  phone: z.string().min(6).max(30),
  world: z.string().max(60).optional().nullable(),
  source: z.string().max(60).optional().nullable(),
});

/** Naročilo z landing strani: ustvari starša in odpre simuliran WhatsApp. */
export async function POST(request: Request) {
  try {
    const body = schema.parse(await request.json());
    const phone = normalizePhone(body.phone);
    if (!phone)
      return NextResponse.json({ error: "Vpiši veljavno telefonsko številko." }, { status: 400 });
    const ctx = await getSystemCtxFor(request);
    const { simAllowedPhones } = await ctx.repo.settings.get();
    if (!isAllowedForSim(phone, simAllowedPhones ?? [])) {
      return NextResponse.json(
        {
          error:
            "Abrakadabrica je zaenkrat v zaprtem preizkusu. Ta številka še ni na seznamu – kmalu se odpremo za vse.",
          code: "not_allowed",
        },
        { status: 403 },
      );
    }
    const current = await getChatParentId();
    const existing = await ctx.families.parents.getByPhone(phone);
    if (existing && existing.id !== current) {
      return NextResponse.json(
        {
          error:
            "Ta številka je že prijavljena v drugem brskalniku. Preverjanje številke s kodo pride kmalu.",
          code: "phone_taken",
        },
        { status: 409 },
      );
    }
    const { parent } = existing
      ? { parent: existing }
      : await registerFromLanding(ctx.deps, {
          phone,
          worldSlug: body.world,
          source: body.source ?? "landing",
        });
    await setChatParent(parent.id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return apiError(e);
  }
}
