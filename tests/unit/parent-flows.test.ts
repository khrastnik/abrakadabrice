import { beforeEach, describe, expect, it, vi } from "vitest";
import { CONTACT_EMAIL } from "@/config/contact";
import { createMemoryRepo, createMemoryState } from "@/infrastructure/memory/memory-repo";
import { createMemoryFamilyRepo } from "@/infrastructure/memory/family-repo";
import { FakeWhatsAppClient, type WhatsAppClient } from "@/modules/whatsapp/client";
import * as C from "@/modules/whatsapp/copy";
import type { EngineDeps } from "@/modules/families/engine";
import { assignForDate, sendDue } from "@/modules/families/delivery";
import { localDate, parseTime, zonedToUtc } from "@/modules/families/time";
import { processWebhook } from "@/modules/whatsapp/webhook";
import type { WaPayload } from "@/modules/families/types";

/** Pogovori staršev iz UX pregleda 28. 12. 2026, od webhooka do odgovora. */
const PHONE = "+38640555111";
let deps: EngineDeps;
let clock: Date;
let seq = 0;

async function publish(slug: string, count: number) {
  const world = (await deps.repo.worlds.list()).find((w) => w.slug === slug)!;
  for (let n = 1; n <= count; n++) {
    const ep = await deps.repo.episodes.create({
      worldId: world.id,
      kind: n === 1 ? "pilot" : "regular",
      title: `${world.name} ${n}`,
      teaser: "Napoved.",
      createdBy: "test",
    });
    await deps.repo.episodes.update(ep.id, {
      status: "published",
      number: n,
      audioPath: `${ep.id}.mp3`,
    });
  }
  return world;
}

beforeEach(async () => {
  const state = createMemoryState({ narrators: ["Maja"] });
  const families = createMemoryFamilyRepo(state);
  deps = {
    repo: createMemoryRepo(state),
    families,
    wa: new FakeWhatsAppClient(families),
    now: () => clock,
    siteUrl: "https://test.local",
    phonePepper: "pepper",
  };
  await deps.repo.settings.update({ minWorldStock: 1 });
  at("2026-12-08", "11:00");
});

const at = (date: string, time: string) => (clock = new Date(zonedToUtc(date, time)));
const webhook = (m: Record<string, unknown>) => ({
  entry: [{ changes: [{ value: { messages: [{ from: "38640555111", ...m } as never] } }] }],
});
const parent = async () => (await deps.families.parents.getByPhone(PHONE))!;
const kids = async () => deps.families.children.list((await parent()).id);
const sentPayloads = async () =>
  (await deps.families.messages.list((await parent()).id))
    .filter((m) => m.direction === "out")
    .map((m) => m.payload);
const body = (p: WaPayload) => ("body" in p ? p.body : "");
const ids = (p: WaPayload) => ("buttons" in p ? p.buttons.map((b) => b.id) : []);

/** Pošlje dogodek in vrne samo nove odgovore. */
async function send(m: Record<string, unknown>) {
  const known = await deps.families.parents.getByPhone(PHONE);
  const before = known ? (await sentPayloads()).length : 0;
  await processWebhook(deps, webhook({ id: `wamid.${++seq}`, ...m }));
  return (await sentPayloads()).slice(before);
}
const says = (text: string) => send({ type: "text", text: { body: text } });
const taps = (id: string) =>
  send({
    type: "interactive",
    interactive: { type: "button_reply", button_reply: { id, title: "x" } },
  });
const join = async () => {
  await says("Živjo Abrakadabrica ✨");
  return taps(C.BTN.consentYes.id);
};
async function evening(date: string, time = "19:30") {
  at(date, "15:30");
  await assignForDate(deps, date);
  at(date, time);
  return sendDue(deps);
}

describe("začetek pogovora", () => {
  beforeEach(() => publish("sepetajoci-gozd", 3));

  it.each(["Ja, najprej me zanima, koliko stane?", "Da vprašam, kdo ste?", "Jaz ne vem", "ZAČNI"])(
    "»%s« ni privolitev",
    async (text) => {
      await says("Živjo");
      const replies = await says(text);
      expect((await parent()).status).toBe("onboarding");
      expect(ids(replies.at(-1)!)).toContain(C.BTN.consentYes.id);
    },
  );
  it.each(["da", "Ja!", "Da, začni ✨"])("»%s« je privolitev", async (text) => {
    await says("Živjo");
    await says(text);
    expect((await parent()).status).toBe("beta");
  });
  it("vprašanje o ceni dobi odgovor", async () => {
    await says("Živjo");
    expect(body((await says("Ja, najprej me zanima, koliko stane?"))[0])).toBe(C.PRICE);
  });
  it("tap na drug svet na strani zamenja svet v pozdravu in ne prijavi", async () => {
    await publish("zmajev-dol", 1);
    await says("Začni: Zmajev dol");
    const [greeting] = await says("Začni: Šepetajoči gozd");
    expect(body(greeting)).toContain("iz sveta »Šepetajoči gozd«");
    expect((await parent()).status).toBe("onboarding");
  });
  it("svet brez pravljic v pozdravu ni obljubljen", async () => {
    const [greeting] = await says("Začni: Zvezdni vlakec");
    expect(body(greeting)).not.toContain("Zvezdni vlakec");
  });
  it("aktivnemu staršu tap na svet na strani zamenja svet", async () => {
    const dragons = await publish("zmajev-dol", 2);
    await join();
    expect(body((await says("Začni: Zmajev dol"))[0])).toContain("»Zmajev dol«");
    expect((await kids())[0].currentWorldId).toBe(dragons.id);
  });
  it("POMOČ pomaga že pred prijavo", async () => {
    await says("Živjo");
    const replies = await says("POMOČ");
    expect(replies).toHaveLength(1);
    expect(body(replies[0])).toContain(CONTACT_EMAIL);
    expect(ids(replies[0])).toContain(C.BTN.consentYes.id);
  });
  it.each(["ok", "👍", "V redu"])("»%s« znova pokaže gumb, brez »nisem razumela«", async (text) => {
    await says("Živjo");
    const replies = await says(text);
    expect(replies).toHaveLength(1);
    expect(body(replies[0])).toBe(C.TAP_TO_START);
    expect(ids(replies[0])).toContain(C.BTN.consentYes.id);
  });
  it("povezava do zasebnosti in e-naslov sta tista, ki delujeta", async () => {
    const [greeting] = await says("Živjo");
    expect(body(greeting)).toContain("https://test.local/zasebnost");
    await taps(C.BTN.consentYes.id);
    expect(body((await says("zasebnost"))[0])).toContain("https://test.local/zasebnost");
    expect(body((await says("pomoč"))[0])).toContain(CONTACT_EMAIL);
  });
  it("po prijavi pove, da naslednja pride šele jutri", async () => {
    const step4 = (await join()).at(-1)!;
    expect(body(step4)).toContain("Naslednja pravljica pride jutri ob 19:30");
  });
});

describe("odjava", () => {
  beforeEach(async () => {
    await publish("sepetajoci-gozd", 3);
    await join();
  });
  it.each(["Kako deluje odjava?", "kako se odjavim, če napišem stop", "ne nehaj, super je"])(
    "»%s« ne odjavi, ponudi pa gumb",
    async (text) => {
      const [reply] = await says(text);
      expect((await parent()).status).toBe("beta");
      expect(ids(reply)).toContain("menu:stop");
      await taps("menu:stop");
      expect((await parent()).status).toBe("stopped");
    },
  );
  it.each(["STOP", "stop prosim", "Ne pošiljaj več", "prosim, nehaj pošiljati", "/stop"])(
    "»%s« odjavi takoj",
    async (text) => {
      await says(text);
      expect((await parent()).status).toBe("stopped");
    },
  );
  it("POMOČ deluje tudi po odjavi", async () => {
    await says("STOP");
    const [reply] = await says("pomoč");
    expect(body(reply)).toContain(CONTACT_EMAIL);
    expect(ids(reply)).toEqual([C.BTN.startAgain.id]);
  });
});

describe("izpad pri pošiljanju", () => {
  let down = false;
  beforeEach(async () => {
    await publish("sepetajoci-gozd", 3);
    down = false;
    const real = deps.wa;
    deps.wa = {
      provider: "test",
      send: (...a: Parameters<WhatsAppClient["send"]>) =>
        down ? Promise.reject(new Error("Graph 500")) : real.send(...a),
    };
  });
  const consentTap = webhook({
    id: "wamid.retry",
    type: "interactive",
    interactive: { type: "button_reply", button_reply: { id: C.BTN.consentYes.id, title: "Da" } },
  });

  it("Metina ponovitev dostavi neposlane odgovore, natanko enkrat", async () => {
    await says("Živjo");
    down = true;
    await expect(processWebhook(deps, consentTap)).rejects.toThrow("Graph 500");
    await expect(processWebhook(deps, consentTap)).rejects.toThrow("Graph 500");
    expect(await sentPayloads()).toHaveLength(1);
    down = false;
    await processWebhook(deps, consentTap);
    expect((await sentPayloads()).slice(1).map((p) => p.kind)).toEqual(["cta", "buttons"]);
    expect(await processWebhook(deps, consentTap)).toMatchObject({ duplicates: 1, handled: 0 });
    expect(await sentPayloads()).toHaveLength(3);
    expect(await deps.families.consents.list((await parent()).id)).toHaveLength(1);
  });
  it("po več kot uri se stari odgovori ne pošljejo, pravljica pa pride prek dostave", async () => {
    await says("Živjo");
    down = true;
    await expect(processWebhook(deps, consentTap)).rejects.toThrow();
    down = false;
    at("2026-12-08", "19:00");
    await processWebhook(deps, consentTap);
    expect(await sentPayloads()).toHaveLength(1);
    at("2026-12-08", "19:06");
    expect((await sendDue(deps)).sent).toBe(1);
    expect(body((await sentPayloads()).at(-1)!)).toContain("»Šepetajoči gozd 1«");
  });
  it("neuspelo sporočilo enega starša ne ustavi drugega v istem webhooku", async () => {
    await says("Živjo");
    down = true;
    const both = webhook({ id: "wamid.a", type: "text", text: { body: "pomoč" } });
    both.entry[0].changes[0].value.messages.push({
      id: "wamid.b",
      from: "38640555222",
      type: "text",
      text: { body: "Živjo" },
    } as never);
    await expect(processWebhook(deps, both)).rejects.toThrow();
    expect(await deps.families.parents.getByPhone("+38640555222")).not.toBeNull();
  });
});

describe("dva otroka", () => {
  it("»Pošlji kot zvok« pošlje pravljico, pod katero stoji; ZVOK vpraša, za koga", async () => {
    await publish("sepetajoci-gozd", 3);
    const dragons = await publish("zmajev-dol", 3);
    await join();
    await taps("menu:addchild");
    const [first, second] = await kids();
    await deps.families.children.update(second.id, { currentWorldId: dragons.id });
    await evening("2026-12-09");
    const templates = (await sentPayloads()).filter((p) => p.kind === "template");
    expect(body(templates[1])).toContain("Zmajev dol 1");
    expect(await taps(ids(templates[1])[0])).toMatchObject([
      { kind: "audio", title: "Zmajev dol 1" },
    ]);
    expect(await taps(ids(templates[0])[0])).toMatchObject([
      { kind: "audio", title: "Šepetajoči gozd 2" },
    ]);
    const [ask] = await says("zvok");
    expect(body(ask)).toBe(C.WHO_FOR);
    expect(ids(ask)[0]).toContain(first.id);
    expect(await taps(ids(ask)[1])).toMatchObject([{ kind: "audio", title: "Zmajev dol 1" }]);
  });
  it("tuja pravljica v gumbu ne pošlje njenega zvoka", async () => {
    await publish("sepetajoci-gozd", 1);
    await join();
    const [reply] = await taps("story:audio:izmišljena");
    expect(reply).toMatchObject({ kind: "audio", title: "Šepetajoči gozd 1" });
  });
});

describe("čakajoči vnosi", () => {
  beforeEach(async () => {
    await publish("sepetajoci-gozd", 3);
    await join();
  });
  const nickname = async () => (await kids())[0].nickname;

  it("ime velja 30 minut, pozneje je sporočilo spet mnenje", async () => {
    await taps("menu:name");
    at("2026-12-08", "11:31");
    expect(body((await says("Super pravljica"))[0])).toBe(C.FREE_TEXT_THANKS);
    expect(await nickname()).toBeNull();
    await taps("menu:name");
    at("2026-12-08", "11:50");
    await says("Zala");
    expect(await nickname()).toBe("Zala");
  });
  it.each(["Prekliči", "nič"])("»%s« prekine vnos imena", async (text) => {
    await taps("menu:name");
    expect(body((await says(text))[0])).toBe(C.INPUT_CANCELLED);
    expect(await nickname()).toBeNull();
    await says("Zala");
    expect(await nickname()).toBeNull();
  });
  it("ukaz med čakanjem deluje in prekine vnos", async () => {
    await taps("time:other");
    expect((await says("MENI"))[0].kind).toBe("list");
    await taps("time:other");
    expect((await says("ZVOK"))[0].kind).toBe("audio");
    await taps("menu:feedback");
    expect((await says("MENI"))[0].kind).toBe("list");
  });
  it.each([
    ["20", "20:00"],
    ["ob 20h", "20:00"],
    ["ob 20:00", "20:00"],
    ["19 h", "19:00"],
    ["ob 19.40.", "19:40"],
    ["1940", "19:40"],
    ["20h15", "20:15"],
  ])("uro »%s« razume kot %s", async (text, expected) => {
    expect(parseTime(text)).toBe(expected);
    await taps("time:other");
    await says(text);
    expect((await deps.families.schedules.getByChild((await kids())[0].id))!.localTime).toBe(
      expected,
    );
  });
  it.each(["", "ob", "25", "20:7", "194", "ne vem"])("»%s« ni ura", (text) => {
    expect(parseTime(text)).toBeNull();
  });
});

describe("premor, preskok in ura", () => {
  beforeEach(async () => {
    await publish("sepetajoci-gozd", 5);
    await join();
  });
  const story = async () =>
    deps.families.stories.getByChildDate((await kids())[0].id, localDate(clock));
  const pausedUntil = async () =>
    (await deps.families.schedules.getByChild((await kids())[0].id))!.pausedUntil;

  it("Nadaljuj isti dan vrne tudi nocojšnjo pravljico", async () => {
    at("2026-12-09", "17:00");
    await assignForDate(deps, "2026-12-09");
    await taps("pause:3");
    expect((await story())!.status).toBe("skipped");
    expect(body((await taps(C.BTN.resume.id))[0])).toContain("nocoj ob 19:30");
    at("2026-12-09", "19:30");
    expect((await sendDue(deps)).sent).toBe(1);
  });
  it("Nadaljuj po uri dostave pove, da naslednja pride jutri", async () => {
    at("2026-12-09", "17:00");
    await assignForDate(deps, "2026-12-09");
    await taps("pause:3");
    at("2026-12-09", "20:00");
    expect(body((await taps(C.BTN.resume.id))[0])).toContain("jutri ob 19:30");
    expect((await sendDue(deps)).sent).toBe(0);
  });
  it("vrnitev po STOP isti dan vrne nocojšnjo pravljico", async () => {
    at("2026-12-09", "17:00");
    await assignForDate(deps, "2026-12-09");
    await says("STOP");
    await says("ZAČNI");
    const [step4] = await taps(C.BTN.restartYes.id);
    expect(body(step4)).toContain("nocoj ob 19:30");
    at("2026-12-09", "19:30");
    expect((await sendDue(deps)).sent).toBe(1);
  });
  it("Začniva znova vrne nocojšnjo s prvo epizodo", async () => {
    at("2026-12-09", "17:00");
    await assignForDate(deps, "2026-12-09");
    await says("STOP");
    await says("ZAČNI");
    await taps(C.BTN.restartFresh.id);
    const s = (await story())!;
    expect((await deps.repo.episodes.get(s.episodeId))!.number).toBe(1);
  });
  it("Preskoči nocoj ne skrajša premora", async () => {
    await taps("pause:7");
    const until = await pausedUntil();
    const [reply] = await says("PRESKOČI");
    expect(await pausedUntil()).toBe(until);
    expect(body(reply)).toContain("Premor do 15. 12. 2026");
  });
  it("nova ura velja že nocoj, če še ni mimo", async () => {
    at("2026-12-09", "17:00");
    await assignForDate(deps, "2026-12-09");
    expect(body((await taps("time:20:15"))[0])).toContain("Od nocoj");
    at("2026-12-09", "19:30");
    expect((await sendDue(deps)).sent).toBe(0);
    at("2026-12-09", "20:15");
    expect((await sendDue(deps)).sent).toBe(1);
  });
  it("nova ura, ki je že mimo, velja od jutri; nocojšnja pride ob stari", async () => {
    at("2026-12-09", "15:30");
    await assignForDate(deps, "2026-12-09");
    at("2026-12-09", "18:45");
    const [reply] = await taps("time:18:30");
    expect(body(reply)).toContain("Od jutri");
    expect(body(reply)).toContain("Nocojšnja pride še ob 19:30");
    at("2026-12-09", "19:30");
    expect((await sendDue(deps)).sent).toBe(1);
  });
});

describe("prosto besedilo in odzivi", () => {
  beforeEach(async () => {
    await publish("sepetajoci-gozd", 3);
    await join();
  });
  it.each(["Včeraj je bil zvok zelo tih", "zvok ne dela", "Meni je všeč", "preskoči ne dela"])(
    "»%s« je mnenje, ne ukaz",
    async (text) => {
      const feedback = vi.spyOn(deps.families.feedback, "create");
      expect(body((await says(text))[0])).toBe(C.FREE_TEXT_THANKS);
      expect(feedback).toHaveBeenCalledWith(expect.objectContaining({ text }));
    },
  );
  it.each([
    ["pošlji zvok", "audio"],
    ["Zvok prosim", "audio"],
    ["odpri meni", "list"],
  ])("»%s« je ukaz", async (text, kind) => {
    expect((await says(text))[0].kind).toBe(kind);
  });
  it.each(["ob kateri uri pride?", "Kdaj pride naslednja pravljica?"])(
    "»%s« dobi uro",
    async (text) => {
      expect(body((await says(text))[0])).toContain("Naslednja pravljica pride jutri ob 19:30");
      at("2026-12-09", "12:00");
      expect(body((await says(text))[0])).toContain("Naslednja pravljica pride nocoj ob 19:30");
    },
  );
  it("med premorom vprašanje o uri pove za premor", async () => {
    await taps("pause:3");
    expect(body((await says("kdaj pride pravljica"))[0])).toContain("Premor do");
  });
  it("srček na pravljico se shrani kot všeček, brez odgovora", async () => {
    const feedback = vi.spyOn(deps.families.feedback, "create");
    const msg = (await deps.families.messages.list((await parent()).id)).find(
      (m) => m.type === "cta",
    )!;
    const [story] = await deps.families.stories.list({ parentId: (await parent()).id });
    const react = (emoji?: string) =>
      send({ type: "reaction", reaction: { message_id: msg.providerMessageId, emoji } });
    expect(await react("❤️")).toEqual([]);
    expect(feedback).toHaveBeenCalledWith(
      expect.objectContaining({ rating: 1, storyId: story.id, text: "❤️" }),
    );
    await react("😢");
    expect(feedback).toHaveBeenLastCalledWith(expect.objectContaining({ rating: null }));
    expect(await react(undefined)).toEqual([]); // umik odziva
    expect(feedback).toHaveBeenCalledTimes(2);
  });
  it("odziv neznane številke ne ustvari starša", async () => {
    const m = { id: "wamid.x", type: "reaction", reaction: { emoji: "👍" }, from: "38640999999" };
    await processWebhook(deps, webhook(m));
    expect(await deps.families.parents.getByPhone("+38640999999")).toBeNull();
  });
});
