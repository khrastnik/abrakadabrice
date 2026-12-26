import { beforeEach, describe, expect, it, vi } from "vitest";
import { parseEnv } from "@/config/env";
import { createMemoryFamilyRepo } from "@/infrastructure/memory/family-repo";
import { createMemoryRepo, createMemoryState } from "@/infrastructure/memory/memory-repo";
import { WindowClosedError } from "@/infrastructure/whatsapp/cloud-client";
import { createWhatsAppClient } from "@/infrastructure/whatsapp/factory";
import { assignForDate, sendDue } from "@/modules/families/delivery";
import { handleInbound, registerFromLanding, type EngineDeps } from "@/modules/families/engine";
import type { FamilyRepo } from "@/modules/families/repo";
import type { WaPayload } from "@/modules/families/types";
import * as C from "@/modules/whatsapp/copy";
import { eveningTemplateDefinition } from "@/modules/whatsapp/template";
import { processWebhook } from "@/modules/whatsapp/webhook";

const OWNER = "+38640555111";
const env = parseEnv({
  WHATSAPP_ACCESS_TOKEN: "tok",
  WHATSAPP_PHONE_NUMBER_ID: "123",
  WHATSAPP_TEST_RECIPIENT: "040 555 111",
});
const TEMPLATE: WaPayload = {
  kind: "template",
  template: "abrakadabrica_pravljica_v1",
  body: "x",
  params: ["Zala", "Naslov", "Napoved."],
  footer: "f",
  url: { label: "Poslušaj pravljico", url: "https://a.si/p/zeton" },
  buttons: [C.BTN.sendAudio, C.BTN.otherTheme],
};

let families: FamilyRepo;
let n: number;
let graph: ReturnType<typeof vi.fn<(url: string, init: RequestInit) => Response>>;
const client = (e = env) =>
  createWhatsAppClient(e, families, {
    fetch: (async (u: string, i: RequestInit) => graph(u, i)) as typeof fetch,
  });
const bodyAt = (i: number) => JSON.parse(graph.mock.calls[i][1].body as string);

async function parentWith(phone: string, inbound?: string) {
  const p = await families.parents.create({
    phoneE164: phone,
    phoneHash: null,
    displayName: null,
    timezone: "Europe/Ljubljana",
    status: "beta",
    source: "whatsapp",
    trialEndsAt: null,
    stoppedAt: null,
  });
  if (inbound) {
    await families.messages.create({
      parentId: p.id,
      direction: "in",
      type: "text",
      templateName: null,
      providerMessageId: inbound,
      status: "received",
      body: "x",
      payload: { kind: "text", body: "x" },
    });
  }
  return p.id;
}

let state: ReturnType<typeof createMemoryState>;
beforeEach(() => {
  state = createMemoryState({ narrators: ["Maja"] });
  families = createMemoryFamilyRepo(state);
  n = 0;
  graph = vi.fn(() => Response.json({ messages: [{ id: `wamid.out${++n}` }] }));
});

describe("varovalka pred go-live", () => {
  it("pravi klic samo na WHATSAPP_TEST_RECIPIENT, drugi ostanejo simulirani", async () => {
    const other = await parentWith("+38640999999", "wamid.a");
    const m = await client().send(other, "+38640999999", TEMPLATE);
    expect(m.providerMessageId).toMatch(/^fake\./);
    expect(graph).not.toHaveBeenCalled();
    const own = await parentWith(OWNER);
    expect((await client().send(own, OWNER, TEMPLATE)).providerMessageId).toBe("wamid.out1");
    expect(graph.mock.calls[0][0]).toBe("https://graph.facebook.com/v26.0/123/messages");
    expect(graph.mock.calls[0][1].headers).toMatchObject({ authorization: "Bearer tok" });
  });
  it("če manjka katerakoli vrednost, je vse simulirano", () => {
    const e = parseEnv({ WHATSAPP_ACCESS_TOKEN: "tok", WHATSAPP_PHONE_NUMBER_ID: "123" });
    expect(client(e).provider).toBe("fake");
  });
});

describe("24-urno okno", () => {
  const text: WaPayload = { kind: "text", body: "Živjo" };
  it("prosto sporočilo samo po pravem dohodnem sporočilu; predloga vedno", async () => {
    const closed = await parentWith(OWNER, "in.simulirano");
    await expect(client().send(closed, OWNER, text)).rejects.toThrow(WindowClosedError);
    expect(graph).not.toHaveBeenCalled();
    await client().send(closed, OWNER, TEMPLATE);
    const open = await parentWith("+38640555112", "wamid.in");
    await client().send(open, OWNER, text);
    expect(bodyAt(1)).toMatchObject({ to: OWNER, type: "text", text: { body: "Živjo" } });
  });
  it("po 24 urah se zapre", async () => {
    const id = await parentWith(OWNER, "wamid.in");
    const later = createWhatsAppClient(env, families, {
      fetch: (async () => Response.json({})) as typeof fetch,
      now: () => new Date(Date.now() + 25 * 3600_000),
    });
    await expect(later.send(id, OWNER, text)).rejects.toThrow(WindowClosedError);
  });
});

describe("oblika sporočil", () => {
  it("predloga: spremenljivke, žeton v gumbu in ID-ji hitrih odgovorov", async () => {
    await client().send(await parentWith(OWNER), OWNER, TEMPLATE);
    expect(bodyAt(0).template).toEqual({
      name: "abrakadabrica_pravljica_v1",
      language: { code: "sl" },
      components: [
        {
          type: "body",
          parameters: ["Zala", "Naslov", "Napoved."].map((text) => ({ type: "text", text })),
        },
        {
          type: "button",
          sub_type: "url",
          index: "0",
          parameters: [{ type: "text", text: "zeton" }],
        },
        {
          type: "button",
          sub_type: "quick_reply",
          index: "1",
          parameters: [{ type: "payload", payload: "story:audio" }],
        },
        {
          type: "button",
          sub_type: "quick_reply",
          index: "2",
          parameters: [{ type: "payload", payload: "menu:theme" }],
        },
      ],
    });
  });
  it("gumbi, seznam in povezava", async () => {
    const id = await parentWith(OWNER, "wamid.in");
    const b = { id: "a", title: "Da" };
    await client().send(id, OWNER, { kind: "buttons", body: "?", footer: "n", buttons: [b] });
    await client().send(id, OWNER, { kind: "list", body: "?", button: "Odpri", rows: [b] });
    await client().send(id, OWNER, { kind: "cta", body: "?", label: "Poslušaj", url: "https://a" });
    expect(bodyAt(0).interactive).toEqual({
      type: "button",
      body: { text: "?" },
      footer: { text: "n" },
      action: { buttons: [{ type: "reply", reply: b }] },
    });
    expect(bodyAt(1).interactive.action).toEqual({ button: "Odpri", sections: [{ rows: [b] }] });
    expect(bodyAt(2).interactive.action).toEqual({
      name: "cta_url",
      parameters: { display_text: "Poslušaj", url: "https://a" },
    });
  });
  it("zvok se prebere, naloži v Meto in pošlje z ID-jem", async () => {
    const id = await parentWith(OWNER, "wamid.in");
    graph.mockImplementation((url) =>
      url.endsWith("/audio")
        ? new Response("mp3")
        : url.endsWith("/media")
          ? Response.json({ id: "media1" })
          : Response.json({ messages: [{ id: "wamid.audio" }] }),
    );
    await client().send(id, OWNER, { kind: "audio", url: "https://a.si/audio", title: "T" });
    const form = graph.mock.calls[1][1].body as FormData;
    expect(form.get("messaging_product")).toBe("whatsapp");
    expect((form.get("file") as File).type).toBe("audio/mpeg");
    // Žeton Mete ne sme iti na naš (ali Supabase) strežnik.
    expect(graph.mock.calls[0][1].headers).toBeUndefined();
    expect(bodyAt(2)).toMatchObject({ type: "audio", audio: { id: "media1" } });
  });
  it("napaka Mete vrne kodo in ne zapiše sporočila", async () => {
    const id = await parentWith(OWNER);
    graph.mockImplementation(() =>
      Response.json({ error: { code: 131026, message: "Undeliverable" } }, { status: 400 }),
    );
    await expect(client().send(id, OWNER, TEMPLATE)).rejects.toThrow("WhatsApp 131026");
    expect(await families.messages.list(id)).toHaveLength(0);
  });
  it("definicija predloge: Utility, sl, trije gumbi v pravem vrstnem redu, besedilo iz PRD", () => {
    const d = eveningTemplateDefinition("https://a.si/");
    expect(d).toMatchObject({ category: "UTILITY", language: "sl" });
    expect(d.components[0].text).toBe(
      "Lahko noč, {{1}}! 🌙 Nocojšnja pravljica se imenuje »{{2}}«. {{3}} Udobno se namestita in pritisnita spodnji gumb.",
    );
    expect(d.components[2].buttons!.map((b) => b.type)).toEqual([
      "URL",
      "QUICK_REPLY",
      "QUICK_REPLY",
    ]);
    expect(d.components[2].buttons![0]).toMatchObject({ url: "https://a.si/p/{{1}}" });
  });
});

describe("stanja iz webhooka → dostava", () => {
  const status = (id: string, s: string, code?: number) => ({
    entry: [
      {
        changes: [
          { value: { statuses: [{ id, status: s, ...(code ? { errors: [{ code }] } : {}) }] } },
        ],
      },
    ],
  });
  async function evening() {
    const repo = createMemoryRepo(state);
    await repo.settings.update({ minWorldStock: 1 });
    const world = (await repo.worlds.list()).find((w) => w.slug === "sepetajoci-gozd")!;
    for (const number of [1, 2]) {
      const ep = await repo.episodes.create({
        worldId: world.id,
        kind: number === 1 ? "pilot" : "regular",
        title: `Pravljica ${number}`,
        teaser: "Napoved.",
        createdBy: "test",
      });
      await repo.episodes.update(ep.id, { status: "published", number, audioPath: "a.mp3" });
    }
    let clock = new Date("2026-12-08T10:00:00Z");
    const deps: EngineDeps = {
      repo,
      families,
      wa: createWhatsAppClient({ whatsapp: undefined }, families),
      now: () => clock,
      siteUrl: "https://a.si",
      phonePepper: "p",
    };
    const { parent } = await registerFromLanding(deps, { phone: OWNER });
    await handleInbound(deps, parent.id, { replyId: C.BTN.consentYes.id, title: "Da" });
    clock = new Date("2026-12-09T18:31:00Z");
    await assignForDate(deps, "2026-12-09");
    deps.wa = client();
    expect(await sendDue(deps)).toMatchObject({ sent: 1 });
    const story = async () =>
      (await families.stories.list({ date: "2026-12-09", parentId: parent.id }))[0];
    return { deps, story };
  }

  it("delivered označi dostavo; pozen »delivered« ne povozi »read«", async () => {
    const { deps, story } = await evening();
    expect((await story()).status).toBe("sent");
    await processWebhook(deps, status("wamid.out1", "read"));
    await processWebhook(deps, status("wamid.out1", "delivered"));
    expect((await story()).status).toBe("delivered");
    expect((await families.messages.getByProviderId("wamid.out1"))!.status).toBe("read");
  });
  it("failed načrtuje ponovni poskus, ponovljen webhook ga ne podvoji", async () => {
    const { deps, story } = await evening();
    await processWebhook(deps, status("wamid.out1", "failed", 131026));
    await processWebhook(deps, status("wamid.out1", "failed", 131026));
    expect(await story()).toMatchObject({
      status: "failed",
      attempts: 1,
      nextAttemptAt: "2026-12-09T18:36:00.000Z",
    });
    expect((await story()).lastError).toContain("131026");
  });
});
