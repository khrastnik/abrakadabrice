import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { createMemoryRepo, createMemoryState } from "@/infrastructure/memory/memory-repo";
import { createMemoryFamilyRepo } from "@/infrastructure/memory/family-repo";
import { FakeWhatsAppClient } from "@/modules/whatsapp/client";
import * as C from "@/modules/whatsapp/copy";
import type { EngineDeps } from "@/modules/families/engine";
import type { FamilyRepo } from "@/modules/families/repo";
import {
  parseWebhook,
  processWebhook,
  verifySignature,
  type MetaWebhook,
} from "@/modules/whatsapp/webhook";

const SECRET = "app-secret";
const sign = (body: string) => "sha256=" + createHmac("sha256", SECRET).update(body).digest("hex");

/** Payload v obliki, kot ga pošlje Meta (Cloud API, polje »messages«). */
function payload(value: Record<string, unknown>): MetaWebhook {
  return {
    object: "whatsapp_business_account",
    entry: [
      {
        id: "WABA",
        changes: [{ field: "messages", value: { messaging_product: "whatsapp", ...value } }],
      },
    ],
  };
}
const msg = (id: string, from: string, m: Record<string, unknown>) =>
  payload({ contacts: [{ wa_id: from }], messages: [{ id, from, timestamp: "1796800000", ...m }] });

describe("podpis webhooka", () => {
  it("sprejme pravi podpis, zavrne napačnega, manjkajočega in spremenjeno telo", () => {
    const body = JSON.stringify({ a: 1 });
    expect(verifySignature(body, sign(body), SECRET)).toBe(true);
    expect(verifySignature(body, sign(body + " "), SECRET)).toBe(false);
    expect(verifySignature(body, null, SECRET)).toBe(false);
    expect(verifySignature(body, "sha256=abc", SECRET)).toBe(false);
    expect(verifySignature(body, sign(body), "")).toBe(false);
  });
});

describe("razčlenitev Meta payloada", () => {
  it("besedilo, gumb, seznam, gumb predloge, nepodprto in stanja", () => {
    const p = payload({
      messages: [
        { id: "w1", from: "38640555111", type: "text", text: { body: "MENI" } },
        {
          id: "w2",
          from: "38640555111",
          type: "interactive",
          interactive: {
            type: "button_reply",
            button_reply: { id: "consent:v1:yes", title: "Da" },
          },
        },
        {
          id: "w3",
          from: "38640555111",
          type: "interactive",
          interactive: { type: "list_reply", list_reply: { id: "time:20:00", title: "20:00" } },
        },
        {
          id: "w4",
          from: "38640555111",
          type: "button",
          button: { payload: "story:audio", text: "Pošlji kot zvok" },
        },
        { id: "w5", from: "38640555111", type: "image", image: { id: "x" } },
      ],
      statuses: [
        { id: "out1", status: "delivered", recipient_id: "38640555111" },
        { id: "out2", status: "failed", errors: [{ code: 131026, title: "Undeliverable" }] },
      ],
    });
    const r = parseWebhook(p);
    expect(r.messages).toEqual([
      { id: "w1", phone: "+38640555111", input: { text: "MENI" } },
      { id: "w2", phone: "+38640555111", input: { replyId: "consent:v1:yes", title: "Da" } },
      { id: "w3", phone: "+38640555111", input: { replyId: "time:20:00", title: "20:00" } },
      {
        id: "w4",
        phone: "+38640555111",
        input: { replyId: "story:audio", title: "Pošlji kot zvok" },
      },
      { id: "w5", phone: "+38640555111", input: { unsupported: "image" } },
    ]);
    expect(r.statuses).toEqual([
      { id: "out1", status: "delivered", errorCode: null },
      { id: "out2", status: "failed", errorCode: "131026" },
    ]);
  });
  it("tuj ali prazen payload ne vrže napake", () => {
    expect(parseWebhook({} as MetaWebhook)).toEqual({ messages: [], statuses: [] });
  });
});

describe("obdelava webhooka", () => {
  let families: FamilyRepo;
  let deps: EngineDeps;
  beforeEach(async () => {
    const state = createMemoryState({ narrators: ["Maja"] });
    const repo = createMemoryRepo(state);
    families = createMemoryFamilyRepo(state);
    deps = {
      repo,
      families,
      wa: new FakeWhatsAppClient(families),
      now: () => new Date("2026-12-09T10:00:00Z"),
      siteUrl: "https://test.local",
      phonePepper: "pepper",
    };
  });

  it("prvo sporočilo nove številke ustvari starša in pošlje pozdrav; isti webhook dvakrat = en učinek", async () => {
    const p = msg("wamid.1", "38640555111", {
      type: "text",
      text: { body: "Živjo Abrakadabrica ✨" },
    });
    expect(await processWebhook(deps, p)).toMatchObject({ handled: 1, duplicates: 0 });
    expect(await processWebhook(deps, p)).toMatchObject({ handled: 0, duplicates: 1 });
    const parent = (await families.parents.getByPhone("+38640555111"))!;
    expect(parent).toMatchObject({ status: "onboarding", source: "whatsapp" });
    const all = await families.messages.list(parent.id);
    expect(all.filter((m) => m.direction === "in")).toHaveLength(1);
    expect(all.filter((m) => m.direction === "out")).toHaveLength(1);
    expect(all.at(-1)!.payload.kind).toBe("buttons");

    // Gumb »Da, začni« iz WhatsAppa = privolitev.
    await processWebhook(
      deps,
      msg("wamid.2", "38640555111", {
        type: "interactive",
        interactive: {
          type: "button_reply",
          button_reply: { id: C.BTN.consentYes.id, title: "Da" },
        },
      }),
    );
    expect((await families.parents.get(parent.id))!.status).not.toBe("onboarding");
  });

  it("nepodprta vrsta dobi razlago; stanje odhodnega sporočila se zapiše", async () => {
    await processWebhook(
      deps,
      msg("wamid.3", "38640555112", { type: "text", text: { body: "Živjo" } }),
    );
    const parent = (await families.parents.getByPhone("+38640555112"))!;
    await processWebhook(deps, msg("wamid.4", "38640555112", { type: "sticker", sticker: {} }));
    const out = (await families.messages.list(parent.id)).filter((m) => m.direction === "out");
    expect(out.at(-1)!.body).toContain("besedilo in gumbe");

    const sent = out[0];
    await processWebhook(
      deps,
      payload({ statuses: [{ id: sent.providerMessageId, status: "read" }] }),
    );
    expect((await families.messages.getByProviderId(sent.providerMessageId!))!.status).toBe("read");
  });
});
