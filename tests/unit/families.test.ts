import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryRepo, createMemoryState } from "@/infrastructure/memory/memory-repo";
import { createMemoryFamilyRepo } from "@/infrastructure/memory/family-repo";
import { FakeWhatsAppClient, validatePayload } from "@/modules/whatsapp/client";
import * as C from "@/modules/whatsapp/copy";
import {
  handleInbound,
  norm,
  registerFromLanding,
  type EngineDeps,
} from "@/modules/families/engine";
import { assignForDate, sendDue } from "@/modules/families/delivery";
import { localDate, zonedToUtc, parseTime } from "@/modules/families/time";
import { resolvePlayerToken } from "@/modules/families/player";
import { COMMANDS } from "@/modules/whatsapp/profile";
import { normalizePhone } from "@/modules/families/phone";
import type { Repo } from "@/modules/repo";
import type { FamilyRepo } from "@/modules/families/repo";
import type { Message, WaPayload } from "@/modules/families/types";

let repo: Repo;
let families: FamilyRepo;
let clock: Date;
let deps: EngineDeps;

async function publish(worldSlug: string, numbers: number[]) {
  const world = (await repo.worlds.list()).find((w) => w.slug === worldSlug)!;
  for (const n of numbers) {
    const ep = await repo.episodes.create({
      worldId: world.id,
      kind: n === 1 ? "pilot" : "regular",
      title: `${world.name} ${n}`,
      teaser: `Napoved ${n}.`,
      createdBy: "test",
    });
    await repo.episodes.update(ep.id, {
      status: "published",
      number: n,
      audioPath: `${world.id}/${ep.id}.mp3`,
    });
  }
  return world;
}

const out = async (parentId: string): Promise<Message[]> =>
  (await families.messages.list(parentId)).filter((m) => m.direction === "out");
const last = async (parentId: string) => (await out(parentId)).at(-1)!.payload;
const bodyOf = (p: WaPayload) => ("body" in p ? p.body : "");

beforeEach(async () => {
  const state = createMemoryState({ narrators: ["Maja"] });
  repo = createMemoryRepo(state);
  families = createMemoryFamilyRepo(state);
  clock = new Date("2026-12-08T10:00:00Z"); // 11:00 v Ljubljani
  deps = {
    repo,
    families,
    wa: new FakeWhatsAppClient(families),
    now: () => clock,
    siteUrl: "https://test.local",
    phonePepper: "pepper",
  };
  await repo.settings.update({ minWorldStock: 1 });
});

describe("čas in številke", () => {
  it("Ljubljana: zimski in poletni čas", () => {
    expect(zonedToUtc("2026-12-08", "19:30")).toBe("2026-12-08T18:30:00.000Z");
    expect(zonedToUtc("2026-07-08", "19:30")).toBe("2026-07-08T17:30:00.000Z");
    expect(zonedToUtc("2026-03-29", "19:30")).toBe("2026-03-29T17:30:00.000Z"); // dan prehoda
    expect(zonedToUtc("2026-10-25", "19:30")).toBe("2026-10-25T18:30:00.000Z");
    expect(localDate(new Date("2026-12-08T23:30:00Z"))).toBe("2026-12-09");
    expect(parseTime("19.40")).toBe("19:40");
    expect(parseTime("25:00")).toBeNull();
  });
  it("normalizira slovenske številke", () => {
    expect(normalizePhone("040 123 456")).toBe("+38640123456");
    expect(normalizePhone("+386 (40) 123-456")).toBe("+38640123456");
    expect(normalizePhone("0043 664 1234567")).toBe("+436641234567");
    expect(normalizePhone("123")).toBeNull();
  });
  it("ukazi so neobčutljivi na šumnike", () => {
    expect(norm("preskoči!")).toBe("PRESKOCI");
  });
});

describe("omejitve WhatsAppa (sprejemni kriterij)", () => {
  it("vsi gumbi, vrstice, opisi in noge so znotraj omejitev", () => {
    const payloads: WaPayload[] = [
      { kind: "buttons", body: "x", footer: C.FOOTER_STOP, buttons: Object.values(C.BTN) as never },
      { kind: "list", body: C.MENU_BODY, button: "Odpri meni", rows: C.MENU_ROWS("19:30") },
      {
        kind: "list",
        body: "x",
        button: "Izberi uro",
        rows: [
          ...C.TIMES.map((t) => ({ id: t, title: t })),
          { id: "o", title: "Druga ura (napišeš)" },
        ],
      },
      {
        kind: "buttons",
        body: "x",
        footer: C.FOOTER_EVENING,
        buttons: [C.BTN.sendAudio, C.BTN.otherTheme],
      },
    ];
    for (const p of payloads) {
      const errs = validatePayload({
        ...p,
        buttons: "buttons" in p ? p.buttons.slice(0, 3) : undefined,
      } as WaPayload);
      expect(errs).toEqual([]);
    }
    for (const b of Object.values(C.BTN)) expect([...b.title].length).toBeLessThanOrEqual(20);
    expect(
      validatePayload({
        kind: "buttons",
        body: "x",
        buttons: [{ id: "a", title: "x".repeat(21) }],
      }),
    ).not.toEqual([]);
  });
});

describe("onboarding v enem tapu", () => {
  it("od pozdrava do prve pravljice je en tap; največ 4 odhodna sporočila", async () => {
    await publish("sepetajoci-gozd", [1, 2, 3]);
    const { parent } = await registerFromLanding(deps, { phone: "040 111 222" });
    const greet = await last(parent.id);
    expect(greet.kind).toBe("buttons");
    expect(bodyOf(greet)).toContain("19:30");
    expect(bodyOf(greet)).not.toMatch(/\bAI\b/);
    await handleInbound(deps, parent.id, {
      replyId: C.BTN.consentYes.id,
      title: C.BTN.consentYes.title,
    });
    const msgs = await out(parent.id);
    expect(msgs.length).toBeLessThanOrEqual(4);
    expect(msgs[1].payload.kind).toBe("cta");
    expect(bodyOf(msgs[1].payload)).toContain("Tvoja prva pravljica: »Šepetajoči gozd 1«");
    expect(msgs[2].payload.kind).toBe("buttons");
    const consents = await families.consents.list(parent.id);
    expect(consents[0]).toMatchObject({ granted: true, consentVersion: C.CONSENT_VERSION });
    expect(consents[0].consentText).toContain("Živjo!");
    expect((await families.parents.get(parent.id))!.status).toBe("beta");
    const [child] = await families.children.list(parent.id);
    expect(child.nickname).toBeNull();
    expect((await families.progress.get(child.id, child.currentWorldId!))!.nextNumber).toBe(2);
    // Nobeno sporočilo ne sprašuje za ime
    for (const m of msgs) expect(bodyOf(m.payload)).not.toMatch(/Kako je ime/);
  });

  it("»Začni: {svet}« izbere svet in ga omeni v pozdravu; neznan svet uporabi privzetega", async () => {
    await publish("zmajev-dol", [1]);
    await publish("sepetajoci-gozd", [1, 2]);
    const { parent } = await registerFromLanding(deps, {
      phone: "040 111 223",
      worldSlug: "zmajev-dol",
    });
    expect(bodyOf(await last(parent.id))).toContain("iz sveta »Zmajev dol«");
    await handleInbound(deps, parent.id, { text: "da" });
    const [child] = await families.children.list(parent.id);
    expect((await repo.worlds.get(child.currentWorldId!))!.slug).toBe("zmajev-dol");

    const other = await registerFromLanding(deps, { phone: "040 111 224" });
    await handleInbound(deps, other.parent.id, { text: "Začni: Neobstoječi svet" });
    expect(bodyOf(await last(other.parent.id))).not.toContain("iz sveta");
  });

  it("brez objavljene epizode pove, da pravljica pride nocoj", async () => {
    const { parent } = await registerFromLanding(deps, { phone: "040 111 225" });
    await handleInbound(deps, parent.id, { replyId: C.BTN.consentYes.id, title: "Da" });
    expect((await out(parent.id)).map((m) => bodyOf(m.payload)).join(" ")).toContain(
      "Prva pravljica še nastaja",
    );
  });

  it("STOP pred privolitvijo takoj odjavi", async () => {
    const { parent } = await registerFromLanding(deps, { phone: "040 111 226" });
    await handleInbound(deps, parent.id, { text: "stop" });
    expect((await families.parents.get(parent.id))!.status).toBe("stopped");
    expect(bodyOf(await last(parent.id))).toBe(C.STOPPED);
  });
});

describe("MENI in ukazi", () => {
  async function activeParent(phone = "040 222 333") {
    await publish("sepetajoci-gozd", [1, 2, 3]);
    await publish("zvezdni-vlakec", [1, 2]);
    const { parent } = await registerFromLanding(deps, { phone });
    await handleInbound(deps, parent.id, { replyId: C.BTN.consentYes.id, title: "Da" });
    return parent;
  }

  it("ime samo prek MENIja; brez imena večerno sporočilo uporabi »malček«", async () => {
    const parent = await activeParent();
    clock = new Date("2026-12-09T14:00:00Z"); // naslednji dan 15:00
    await assignForDate(deps, "2026-12-09");
    clock = new Date("2026-12-09T18:31:00Z");
    await sendDue(deps);
    expect(bodyOf(await last(parent.id))).toMatch(/^Lahko noč, malček!/);
    await handleInbound(deps, parent.id, { text: "MENI" });
    expect((await last(parent.id)).kind).toBe("list");
    await handleInbound(deps, parent.id, { replyId: "menu:name", title: "Ime otroka" });
    await handleInbound(deps, parent.id, { text: "Zala" });
    expect(bodyOf(await last(parent.id))).toContain("Lahko noč, Zala!");
    await handleInbound(deps, parent.id, { replyId: "menu:name", title: "Ime otroka" });
    await handleInbound(deps, parent.id, { text: "www.spam.si" });
    expect(bodyOf(await last(parent.id))).toBe(C.NAME_INVALID);
  });

  it("Druga tema iz večernega sporočila zamenja še neposlano nocojšnjo epizodo", async () => {
    const parent = await activeParent("040 222 334");
    clock = new Date("2026-12-09T14:40:00Z"); // 15:40
    await assignForDate(deps, "2026-12-09");
    const [child] = await families.children.list(parent.id);
    const before = await families.stories.getByChildDate(child.id, "2026-12-09");
    const vlak = (await repo.worlds.list()).find((w) => w.slug === "zvezdni-vlakec")!;
    await handleInbound(deps, parent.id, { replyId: C.BTN.otherTheme.id, title: "Druga tema" });
    expect((await last(parent.id)).kind).toBe("list");
    await handleInbound(deps, parent.id, { replyId: `theme:${vlak.id}`, title: vlak.name });
    const after = await families.stories.getByChildDate(child.id, "2026-12-09");
    expect(after!.episodeId).not.toBe(before!.episodeId);
    expect((await repo.episodes.get(after!.episodeId))!.worldId).toBe(vlak.id);
    expect(bodyOf(await last(parent.id))).toContain("Zvezdni vlakec");
  });

  it("po izbrani uri (pozno zvečer) besedila rečejo »jutri«, ne »nocoj«", async () => {
    clock = new Date("2026-12-08T22:13:00Z"); // 23:13 v Ljubljani
    const { parent } = await registerFromLanding(deps, { phone: "040 222 399" });
    await handleInbound(deps, parent.id, { replyId: C.BTN.consentYes.id, title: "Da" });
    const all = (await out(parent.id)).map((m) => bodyOf(m.payload)).join(" ");
    expect(all).toContain("Pošljem ti jo jutri ob 19:30");
    await handleInbound(deps, parent.id, { text: "URA" });
    await handleInbound(deps, parent.id, { replyId: "time:20:00", title: "20:00" });
    expect(bodyOf(await last(parent.id))).toContain("Od jutri");
    // Razumljiva ura izven okna: ne »ne razumem«, ampak razlog.
    await handleInbound(deps, parent.id, { replyId: "time:other", title: "Druga ura (napišeš)" });
    await handleInbound(deps, parent.id, { text: "23:20" });
    expect(bodyOf(await last(parent.id))).toContain("Ob 23:20 pravljic ne pošiljam");
  });

  it("Druga ura velja že nocoj, tudi manj kot 4 ure pred dostavo", async () => {
    const parent = await activeParent("040 222 335");
    clock = new Date("2026-12-09T15:00:00Z"); // 16:00, dostava 19:30
    await assignForDate(deps, "2026-12-09");
    await handleInbound(deps, parent.id, { text: "URA" });
    await handleInbound(deps, parent.id, { replyId: "time:20:30", title: "20:30" });
    expect(bodyOf(await last(parent.id))).toContain("Od nocoj");
    const [child] = await families.children.list(parent.id);
    expect((await families.stories.getByChildDate(child.id, "2026-12-09"))!.scheduledFor).toBe(
      "2026-12-09T19:30:00.000Z",
    );
    expect((await families.schedules.getByChild(child.id))!.localTime).toBe("20:30");
  });

  it("PRESKOČI, PAVZA in NADALJUJ", async () => {
    const parent = await activeParent("040 222 336");
    clock = new Date("2026-12-09T14:40:00Z");
    await assignForDate(deps, "2026-12-09");
    await handleInbound(deps, parent.id, { text: "preskoči" });
    const [child] = await families.children.list(parent.id);
    expect((await families.stories.getByChildDate(child.id, "2026-12-09"))!.status).toBe("skipped");
    await handleInbound(deps, parent.id, { text: "pavza" });
    await handleInbound(deps, parent.id, { replyId: "pause:3", title: "3 dni" });
    expect((await families.schedules.getByChild(child.id))!.pausedUntil).toBe(
      zonedToUtc("2026-12-12", "00:00"),
    );
    const r = await assignForDate(deps, "2026-12-10");
    expect(r.skipped.map((s) => s.reason)).toContain("premor");
    await handleInbound(deps, parent.id, { text: "nadaljuj" });
    expect((await families.schedules.getByChild(child.id))!.pausedUntil).toBeNull();
  });

  it("ZVOK pošlje zvočno sporočilo; Dodaj otroka; IZBRIŠI izbriše profil", async () => {
    const parent = await activeParent("040 222 337");
    await handleInbound(deps, parent.id, { text: "zvok" });
    const audio = await last(parent.id);
    expect(audio.kind).toBe("audio");
    await handleInbound(deps, parent.id, { replyId: "menu:addchild", title: "Dodaj otroka" });
    expect(await families.children.list(parent.id)).toHaveLength(2);
    await handleInbound(deps, parent.id, { text: "izbriši" });
    await handleInbound(deps, parent.id, { replyId: C.BTN.deleteYes.id, title: "Da" });
    expect(await families.parents.get(parent.id)).toBeNull();
  });

  it("IZBRIŠI deluje tudi po STOP (GDPR)", async () => {
    const parent = await activeParent("040 222 777");
    await handleInbound(deps, parent.id, { text: "STOP" });
    await handleInbound(deps, parent.id, { text: "izbriši" });
    const ask = await last(parent.id);
    expect(ask.kind).toBe("buttons");
    await handleInbound(deps, parent.id, { replyId: C.BTN.deleteYes.id, title: "Da, izbriši vse" });
    expect(await families.parents.get(parent.id)).toBeNull();
  });

  it("ponovni ZAČNI po STOP zahteva novo privolitev", async () => {
    const parent = await activeParent("040 222 338");
    await handleInbound(deps, parent.id, { text: "STOP" });
    await handleInbound(deps, parent.id, { text: "začni" });
    expect((await last(parent.id)).kind).toBe("buttons");
    await handleInbound(deps, parent.id, { replyId: C.BTN.restartYes.id, title: "Da, nadaljuj" });
    expect((await families.parents.get(parent.id))!.status).toBe("beta");
    expect((await families.consents.list(parent.id)).filter((c) => !c.revokedAt)).toHaveLength(1);
  });
});

describe("meni in poslušanje sta vedno na dosegu", () => {
  const tokenIn = (body: string) => body.match(/https:\/\/test\.local\/p\/(\w{22})/)?.[1];
  const buttonIds = (p: WaPayload) => ("buttons" in p ? p.buttons.map((b) => b.id) : []);
  async function active(phone: string) {
    const { parent } = await registerFromLanding(deps, { phone });
    await handleInbound(deps, parent.id, { replyId: C.BTN.consentYes.id, title: "Da" });
    return parent;
  }

  it("pozdrav vrne delujočo povezavo in gumb Meni ter se ne shrani kot mnenje", async () => {
    await publish("sepetajoci-gozd", [1]);
    const parent = await active("040 500 001");
    const feedback = vi.spyOn(families.feedback, "create");
    await handleInbound(deps, parent.id, { text: "Živjo Abrakadabrica ✨" });
    const p = await last(parent.id);
    const [{ id: storyId }] = await families.stories.list({ parentId: parent.id });
    expect(buttonIds(p)).toEqual([
      C.BTN.menu.id,
      `${C.BTN.sendAudio.id}:${storyId}`,
      C.BTN.otherTheme.id,
    ]);
    const data = await resolvePlayerToken(repo, families, tokenIn(bodyOf(p))!, clock);
    expect(data!.episode.title).toBe("Šepetajoči gozd 1");
    expect(feedback).not.toHaveBeenCalled();
    await handleInbound(deps, parent.id, { text: "Živjo, zvok je super tih" });
    await handleInbound(deps, parent.id, { text: "Živjo, otrok obožuje lisičko" });
    // »zvok« sredi stavka je mnenje, ne ukaz.
    expect(feedback).toHaveBeenCalledTimes(2);
    expect(buttonIds(await last(parent.id))).toEqual([C.BTN.listen.id, C.BTN.menu.id]);
  });

  it("noben odgovor aktivnemu staršu ni brez gumbov, razen vprašanj in odjave", async () => {
    await publish("sepetajoci-gozd", [1, 2]);
    const parent = await active("040 500 002");
    const texts = ["pomoč", "cena", "preskoči", "nadaljuj", "poslušaj", "karkoli", "začni"];
    for (const text of texts) {
      await handleInbound(deps, parent.id, { text });
      expect(buttonIds(await last(parent.id)), text).toContain(C.BTN.menu.id);
    }
    await handleInbound(deps, parent.id, { replyId: "pause:3", title: "3 dni" });
    expect(buttonIds(await last(parent.id))).toEqual([C.BTN.resume.id, C.BTN.menu.id]);
    await handleInbound(deps, parent.id, { replyId: C.BTN.resume.id, title: "Nadaljuj" });
    const [child] = await families.children.list(parent.id);
    expect((await families.schedules.getByChild(child.id))!.pausedUntil).toBeNull();
  });

  it("Meni vsebuje povezavo in prekine čakajoči vnos imena", async () => {
    await publish("sepetajoci-gozd", [1]);
    const parent = await active("040 500 003");
    await handleInbound(deps, parent.id, { replyId: "menu:name", title: "Ime otroka" });
    await handleInbound(deps, parent.id, { replyId: C.BTN.menu.id, title: C.BTN.menu.title });
    const menu = await last(parent.id);
    expect(menu.kind).toBe("list");
    expect(tokenIn(bodyOf(menu))).toBeTruthy();
    await handleInbound(deps, parent.id, { text: "Hvala" });
    expect((await families.children.list(parent.id))[0].nickname).toBeNull();
  });

  it("Poslušaj zdaj pred prvo epizodo pove, kdaj pride; po objavi jo pošlje takoj", async () => {
    const parent = await active("040 500 004");
    await handleInbound(deps, parent.id, { replyId: C.BTN.listen.id, title: "Poslušaj zdaj" });
    expect(bodyOf(await last(parent.id))).toContain("Prva pravljica še nastaja");
    expect(buttonIds(await last(parent.id))).toEqual([C.BTN.menu.id]);
    await publish("sepetajoci-gozd", [1]);
    await handleInbound(deps, parent.id, { replyId: C.BTN.listen.id, title: "Poslušaj zdaj" });
    expect((await last(parent.id)).kind).toBe("cta");
  });

  it("ena na dan: na ukaz pride današnja takoj, ob uri pa ne še enkrat; jutri spet redno", async () => {
    await publish("sepetajoci-gozd", [1, 2, 3]);
    const parent = await active("040 500 009");
    const [child] = await families.children.list(parent.id);
    const today = async () => (await families.stories.getByChildDate(child.id, "2026-12-09"))!;
    clock = new Date("2026-12-09T10:00:00Z"); // 11:00, pred dodelitvijo
    await handleInbound(deps, parent.id, { text: "Živjo" });
    expect(bodyOf(await last(parent.id))).toContain("Današnja pravljica pride ob 19:30");
    expect(await today()).toBeNull(); // pozdrav je ne porabi
    await handleInbound(deps, parent.id, { replyId: C.BTN.listen.id, title: "Poslušaj zdaj" });
    const now = await last(parent.id);
    expect(now.kind).toBe("cta");
    expect(bodyOf(now)).toContain("Današnja pravljica: »Šepetajoči gozd 2«");
    expect(bodyOf(now)).toContain("Ob 19:30 je zato ne pošljem še enkrat");
    // Drugi ukaz isti dan: povezava do iste, brez nove epizode.
    await handleInbound(deps, parent.id, { text: "poslušaj" });
    expect(bodyOf(await last(parent.id))).toContain("Zadnja pravljica »Šepetajoči gozd 2«");
    clock = new Date("2026-12-09T14:30:00Z");
    expect((await assignForDate(deps, "2026-12-09")).assigned).toBe(0);
    clock = new Date("2026-12-09T18:31:00Z");
    expect((await sendDue(deps)).sent).toBe(0);
    clock = new Date("2026-12-10T14:30:00Z");
    await assignForDate(deps, "2026-12-10");
    clock = new Date("2026-12-10T18:31:00Z");
    expect((await sendDue(deps)).sent).toBe(1);
    expect(bodyOf(await last(parent.id))).toContain("»Šepetajoči gozd 3«");
  });

  it("na ukaz pride že dodeljena; če pošiljanje spodleti, pride ob običajni uri", async () => {
    await publish("sepetajoci-gozd", [1, 2]);
    const parent = await active("040 500 010");
    clock = new Date("2026-12-09T14:40:00Z"); // 15:40
    await assignForDate(deps, "2026-12-09");
    const wa = deps.wa;
    deps.wa = { provider: "x", send: () => Promise.reject(new Error("Meta ne odgovori")) };
    const ask = { replyId: C.BTN.listen.id, title: "Poslušaj zdaj" };
    await expect(handleInbound(deps, parent.id, ask)).rejects.toThrow("Meta ne odgovori");
    deps.wa = wa;
    const [child] = await families.children.list(parent.id);
    const story = (await families.stories.getByChildDate(child.id, "2026-12-09"))!;
    expect(story).toMatchObject({ status: "assigned", scheduledFor: "2026-12-09T18:30:00.000Z" });
    await handleInbound(deps, parent.id, ask);
    clock = new Date("2026-12-09T18:31:00Z");
    expect((await sendDue(deps)).sent).toBe(0);
  });

  it("več otrok: Poslušaj zdaj vpraša, za koga", async () => {
    await publish("sepetajoci-gozd", [1, 2]);
    const parent = await active("040 500 011");
    await handleInbound(deps, parent.id, { replyId: "menu:addchild", title: "Dodaj otroka" });
    await handleInbound(deps, parent.id, { text: "poslušaj" });
    const ask = await last(parent.id);
    expect(bodyOf(ask)).toBe(C.WHO_FOR);
    await handleInbound(deps, parent.id, { replyId: buttonIds(ask)[1], title: "Otrok 2" });
    expect((await last(parent.id)).kind).toBe("cta");
    const second = (await families.children.list(parent.id))[1];
    expect(await families.stories.list({ childId: second.id })).toHaveLength(1);
  });

  it("po odjavi gumb Začni znova vodi do nove privolitve", async () => {
    const parent = await active("040 500 005");
    await handleInbound(deps, parent.id, { text: "STOP" });
    await handleInbound(deps, parent.id, { text: "živjo" });
    expect(buttonIds(await last(parent.id))).toEqual([C.BTN.startAgain.id]);
    await handleInbound(deps, parent.id, { replyId: C.BTN.startAgain.id, title: "Začni znova" });
    expect(buttonIds(await last(parent.id))).toContain(C.BTN.restartYes.id);
  });

  it("vsak ukaz s poševnico je razumljen", async () => {
    await publish("sepetajoci-gozd", [1]);
    const parent = await active("040 500 006");
    for (const c of COMMANDS) {
      await handleInbound(deps, parent.id, { text: `/${c.command_name}` });
      expect(bodyOf(await last(parent.id)), c.command_name).not.toBe(C.FREE_TEXT_THANKS);
    }
    expect((await families.parents.get(parent.id))!.status).toBe("stopped");
  });

  it("»Poslušaj spet« odpre samo že poslane pravljice istega otroka", async () => {
    await publish("sepetajoci-gozd", [1, 2]);
    const a = await active("040 500 007");
    const b = await active("040 500 008");
    const [childA] = await families.children.list(a.id);
    const [childB] = await families.children.list(b.id);
    const [first] = await families.stories.list({ childId: childA.id });
    const [foreign] = await families.stories.list({ childId: childB.id });
    clock = new Date("2026-12-09T14:40:00Z");
    await assignForDate(deps, "2026-12-09");
    const tonight = (await families.stories.getByChildDate(childA.id, "2026-12-09"))!;
    await handleInbound(deps, a.id, { text: "meni" });
    const token = tokenIn(bodyOf(await last(a.id)))!;
    const open = (s?: string) => resolvePlayerToken(repo, families, token, clock, s);
    expect(await open(foreign.id)).toBeNull();
    expect(await open(tonight.id)).toBeNull(); // še ni poslana
    expect(await open("ni-uuid")).toBeNull();
    clock = new Date("2026-12-09T18:31:00Z");
    await sendDue(deps);
    expect((await open(tonight.id))!.episode.title).toBe("Šepetajoči gozd 2");
    expect((await open(tonight.id))!.recent.map((r) => r.storyId)).toEqual([first.id]);
  });
});

describe("dostava (celoten dan)", () => {
  it("vsak veljaven otrok dobi natanko eno predlogo; STOP tik pred dostavo prepreči pošiljanje; dvojni zagon brez podvajanja", async () => {
    await publish("sepetajoci-gozd", [1, 2, 3, 4]);
    const ids: string[] = [];
    for (const p of ["040 300 001", "040 300 002", "040 300 003"]) {
      const { parent } = await registerFromLanding(deps, { phone: p });
      await handleInbound(deps, parent.id, { replyId: C.BTN.consentYes.id, title: "Da" });
      ids.push(parent.id);
    }
    await handleInbound(deps, ids[1], { text: "pavza" });
    await handleInbound(deps, ids[1], { replyId: "pause:7", title: "7 dni" });
    clock = new Date("2026-12-09T14:30:00Z");
    const a1 = await assignForDate(deps, "2026-12-09");
    const a2 = await assignForDate(deps, "2026-12-09");
    expect(a1.assigned).toBe(2);
    expect(a2.assigned).toBe(0);
    clock = new Date("2026-12-09T18:29:00Z"); // 19:29
    await handleInbound(deps, ids[2], { text: "STOP" });
    clock = new Date("2026-12-09T18:30:30Z");
    const s1 = await sendDue(deps);
    const s2 = await sendDue(deps);
    expect(s1.sent).toBe(1);
    expect(s2.sent).toBe(0);
    const evenings = (await out(ids[0])).filter((m) => m.payload.kind === "template");
    expect(evenings).toHaveLength(1);
    expect(bodyOf(evenings[0].payload)).toContain("»Šepetajoči gozd 2«");
    expect((await out(ids[2])).filter((m) => m.payload.kind === "template")).toHaveLength(0);
  });

  it("otrok v svetu brez objavljenih epizod preide v svet z zalogo (dodelitev in prva pravljica)", async () => {
    // Naročilo, ko še ni nobene epizode: otrok dobi privzeti svet brez zaloge.
    const { parent } = await registerFromLanding(deps, { phone: "040 333 444" });
    await handleInbound(deps, parent.id, { replyId: C.BTN.consentYes.id, title: "Da" });
    const [child] = await families.children.list(parent.id);
    const emptyWorld = child.currentWorldId;
    // Kasneje je objavljena epizoda (št. 2, brez pilota) v drugem svetu.
    const dragons = await publish("zmajev-dol", [2]);
    expect(dragons.id).not.toBe(emptyWorld);
    clock = new Date("2026-12-09T14:30:00Z"); // 15:30
    const r = await assignForDate(deps, "2026-12-09");
    expect(r.assigned).toBe(1);
    expect((await families.children.get(child.id))!.currentWorldId).toBe(dragons.id);
    clock = new Date("2026-12-09T18:31:00Z");
    expect((await sendDue(deps)).sent).toBe(1);
    // Nova družina po objavi takoj dobi prvo pravljico iz sveta z zalogo.
    const other = await registerFromLanding(deps, {
      phone: "040 333 445",
      worldSlug: "sepetajoci-gozd",
    });
    await handleInbound(deps, other.parent.id, { replyId: C.BTN.consentYes.id, title: "Da" });
    const msgs = (await out(other.parent.id)).map((m) => m.payload.kind);
    expect(msgs).toContain("cta");
  });

  it("otrok nikoli ne dobi iste epizode dvakrat; ob koncu zaloge ponovitev z oznako", async () => {
    await publish("sepetajoci-gozd", [1, 2]);
    const { parent } = await registerFromLanding(deps, { phone: "040 400 001" });
    await handleInbound(deps, parent.id, { replyId: C.BTN.consentYes.id, title: "Da" });
    const seen: string[] = [];
    for (const day of ["2026-12-09", "2026-12-10", "2026-12-11"]) {
      clock = new Date(`${day}T14:40:00Z`);
      await assignForDate(deps, day);
      clock = new Date(`${day}T18:31:00Z`);
      await sendDue(deps);
      const msg = (await out(parent.id)).filter((m) => m.payload.kind === "template").at(-1)!;
      seen.push(bodyOf(msg.payload));
    }
    expect(seen[0]).toContain("»Šepetajoči gozd 2«");
    expect(seen[1]).toContain("(ponovitev)«");
  });
});

describe("ponovni poskusi dostave", () => {
  /** WhatsApp, ki prvih `n` večernih predlog zavrne (n = Infinity: vedno). */
  function flaky(n: number) {
    const real = new FakeWhatsAppClient(families);
    let fails = 0;
    return {
      provider: real.provider,
      async send(parentId: string, to: string, payload: WaPayload) {
        if (payload.kind === "template" && fails < n) {
          fails++;
          throw new Error("WhatsApp 131026: prejemnik ni dosegljiv");
        }
        return real.send(parentId, to, payload);
      },
    };
  }
  async function assigned(phone: string) {
    await publish("sepetajoci-gozd", [1, 2, 3]);
    const { parent } = await registerFromLanding(deps, { phone });
    await handleInbound(deps, parent.id, { replyId: C.BTN.consentYes.id, title: "Da" });
    clock = new Date("2026-12-09T14:30:00Z"); // 15:30
    await assignForDate(deps, "2026-12-09");
    const [story] = await families.stories.list({ date: "2026-12-09", parentId: parent.id });
    return { parent, storyId: story.id };
  }
  const templates = async (parentId: string) =>
    (await out(parentId)).filter((m) => m.payload.kind === "template").length;

  it("neuspelo pošiljanje se ponovi čez 5 in 15 minut; uspeh pošlje natanko enkrat", async () => {
    const { parent, storyId } = await assigned("040 444 001");
    deps.wa = flaky(2);
    clock = new Date("2026-12-09T18:31:00Z"); // 19:31
    expect(await sendDue(deps)).toMatchObject({ failed: 1, sent: 0 });
    let s = (await families.stories.get(storyId))!;
    expect(s).toMatchObject({ status: "failed", attempts: 1 });
    expect(s.lastError).toContain("131026");
    expect(s.nextAttemptAt).toBe("2026-12-09T18:36:00.000Z");

    clock = new Date("2026-12-09T18:33:00Z"); // še ni čas
    expect(await sendDue(deps)).toMatchObject({ failed: 0, sent: 0 });

    clock = new Date("2026-12-09T18:36:00Z");
    expect(await sendDue(deps)).toMatchObject({ failed: 1 });
    expect((await families.stories.get(storyId))!.nextAttemptAt).toBe("2026-12-09T18:51:00.000Z");

    clock = new Date("2026-12-09T18:52:00Z");
    expect(await sendDue(deps)).toMatchObject({ sent: 1 });
    s = (await families.stories.get(storyId))!;
    expect(s).toMatchObject({ status: "sent", nextAttemptAt: null });
    expect(await templates(parent.id)).toBe(1);
    expect(await sendDue(deps)).toMatchObject({ sent: 0 }); // brez podvajanja
  });

  it("po 3 ponovitvah (v 60 minutah) je napaka končna", async () => {
    const { parent, storyId } = await assigned("040 444 002");
    deps.wa = flaky(Infinity);
    for (const t of ["18:31", "18:36", "18:51", "19:21", "19:59"]) {
      clock = new Date(`2026-12-09T${t}:00Z`);
      await sendDue(deps);
    }
    const s = (await families.stories.get(storyId))!;
    expect(s).toMatchObject({ status: "failed", attempts: 4, nextAttemptAt: null });
    expect(await templates(parent.id)).toBe(0);
  });

  it("po 21:45 ni ponovnega poskusa", async () => {
    const { storyId } = await assigned("040 444 003");
    deps.wa = flaky(1);
    clock = new Date("2026-12-09T20:40:00Z"); // 21:40
    await sendDue(deps);
    clock = new Date("2026-12-09T20:46:00Z"); // 21:46 – prepozno
    await sendDue(deps);
    const s = (await families.stories.get(storyId))!;
    expect(s).toMatchObject({ status: "failed", nextAttemptAt: null });
  });
});
