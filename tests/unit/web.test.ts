import { beforeEach, describe, expect, it } from "vitest";
import { createMemoryRepo, createMemoryState } from "@/infrastructure/memory/memory-repo";
import { createMemoryFamilyRepo } from "@/infrastructure/memory/family-repo";
import { FakeWhatsAppClient } from "@/modules/whatsapp/client";
import { runScheduler } from "@/modules/families/delivery";
import type { FamilyRepo } from "@/modules/families/repo";
import type { Parent } from "@/modules/families/types";
import type { Repo } from "@/modules/repo";
import { worldNote } from "@/modules/web/copy";
import { signWebKey, verifyWebKey } from "@/modules/web/key";
import { notifyWeb, type NotifyDeps } from "@/modules/web/notify";
import { FakePushClient, isPushEndpoint, PushGoneError } from "@/modules/web/push";
import * as S from "@/modules/web/service";

let repo: Repo;
let families: FamilyRepo;
let clock: Date;
let push: FakePushClient;
let deps: NotifyDeps;
/** Ura v Ljubljani (december: UTC+1). */
const at = (day: number, hhmm: string) =>
  (clock = new Date(
    new Date(`2026-12-${String(day).padStart(2, "0")}T${hhmm}:00Z`).getTime() - 3600e3,
  ));

async function publish(slug: string, count: number) {
  const world = (await repo.worlds.list()).find((w) => w.slug === slug)!;
  for (let n = 1; n <= count; n++) {
    const ep = await repo.episodes.create({
      worldId: world.id,
      kind: n === 1 ? "pilot" : "regular",
      title: `${world.name} ${n}`,
      teaser: "Napoved.",
      createdBy: "test",
    });
    await repo.episodes.update(ep.id, {
      status: "published",
      number: n,
      audioPath: `${ep.id}.mp3`,
    });
  }
  return world;
}

const state = (p: Parent) => S.getWebState(deps, p, "k");
const device = (n: number) => ({
  endpoint: `https://fcm.googleapis.com/fcm/send/${n}`,
  p256dh: "p",
  auth: "a",
});
/** Starš predvaja današnjo pravljico izbranega otroka. */
async function play(p: Parent, i = 0) {
  const c = (await state(p)).children[i];
  await S.playWeb(deps, p, { childId: c.id, episodeId: c.today!.episodeId });
  return c.today!.title;
}

beforeEach(async () => {
  const mem = createMemoryState({ narrators: ["Maja"] });
  repo = createMemoryRepo(mem);
  families = createMemoryFamilyRepo(mem);
  push = new FakePushClient();
  deps = { repo, families, push, now: () => clock };
  await repo.settings.update({ minWorldStock: 1 });
  await publish("sepetajoci-gozd", 3);
  await publish("zmajev-dol", 2);
  at(8, "11:00");
});

describe("začetek v brskalniku", () => {
  it("en tap ustvari starša brez številke, privolitev in otroka s privzetim svetom in uro", async () => {
    const p = await S.beginWeb(deps);
    expect(p).toMatchObject({ phoneE164: null, source: "web", status: "beta" });
    const [consent] = await families.consents.list(p.id);
    expect(consent).toMatchObject({ granted: true, consentVersion: "web-v1" });
    const s = await state(p);
    expect(s).toMatchObject({ time: "19:30", heard: 0, pausedUntil: null, nextNotice: "nocoj" });
    expect(s.children[0].today).toMatchObject({ title: "Šepetajoči gozd 1", status: "waiting" });
  });

  it("izbrani svet velja, neznan pade na privzetega", async () => {
    const dol = (await repo.worlds.list()).find((w) => w.slug === "zmajev-dol")!;
    expect((await state(await S.beginWeb(deps, dol.id))).children[0].worldName).toBe("Zmajev dol");
    expect((await state(await S.beginWeb(deps, "x"))).children[0].worldName).toBe(
      "Šepetajoči gozd",
    );
  });

  it("svet s spletne strani je na začetku prvi, neznan ali prazen ne spremeni ničesar", async () => {
    const slugs = async (slug?: string) => (await S.getStart(repo, slug)).map((s) => s.world.slug);
    expect(await slugs()).toEqual(["sepetajoci-gozd", "zmajev-dol"]);
    expect(await slugs("zmajev-dol")).toEqual(["zmajev-dol", "sepetajoci-gozd"]);
    expect(await slugs("zvezdni-vlakec")).toEqual(["sepetajoci-gozd", "zmajev-dol"]);
  });

  it("spletna stran najprej pokaže svetove s pravljicami, prazni so označeni", async () => {
    const list = await S.landingWorlds(repo);
    expect(list.map((x) => [x.world.slug, x.available])).toEqual([
      ["sepetajoci-gozd", true],
      ["zmajev-dol", true],
      ["zvezdni-vlakec", false],
    ]);
  });

  it("WhatsApp starša spletna aplikacija ne odpre", async () => {
    const wa = await families.parents.create({
      phoneE164: "+38640123456",
      phoneHash: null,
      displayName: null,
      timezone: "Europe/Ljubljana",
      status: "beta",
      source: "landing",
      trialEndsAt: null,
      stoppedAt: null,
    });
    expect(await S.getWebParent(deps, wa.id)).toBeNull();
  });

  it("osebni ključ: ponarejen ali prirejen ne velja", () => {
    const key = signWebKey("s", "abc");
    expect(verifyWebKey("s", key)).toBe("abc");
    expect(verifyWebKey("drug", key)).toBeNull();
    expect(verifyWebKey("s", key.replace("abc", "abd"))).toBeNull();
    for (const bad of [null, "", "abc", "abc.", "a.b.c"]) expect(verifyWebKey("s", bad)).toBeNull();
  });
});

describe("ena pravljica na dan", () => {
  it("pravljica velja šele ob predvajanju; ista ostane ves dan, naslednja pride jutri", async () => {
    const p = await S.beginWeb(deps);
    expect(await play(p)).toBe("Šepetajoči gozd 1");
    expect(await play(p)).toBe("Šepetajoči gozd 1");
    expect((await state(p)).children[0].today!.status).toBe("started");
    expect(await families.stories.list({ parentId: p.id })).toHaveLength(1);
    at(9, "11:00");
    const s = await state(p);
    expect(s.children[0].today!.title).toBe("Šepetajoči gozd 2");
    expect(s.children[0].recent.map((r) => r.title)).toEqual(["Šepetajoči gozd 1"]);
  });

  it("zamujeni večeri ničesar ne preskočijo, WhatsApp dostava starša pusti pri miru", async () => {
    const p = await S.beginWeb(deps);
    await play(p);
    for (const day of [9, 10, 11]) {
      at(day, "19:31");
      await runScheduler({
        ...deps,
        wa: new FakeWhatsAppClient(families),
        siteUrl: "",
        phonePepper: "",
      });
    }
    expect(await families.stories.list({ parentId: p.id })).toHaveLength(1);
    expect((await state(p)).children[0].today!.title).toBe("Šepetajoči gozd 2");
  });

  it("ko izbrani svet nima nove, pride nova iz drugega; izbira sveta ostane", async () => {
    const dol = (await repo.worlds.list()).find((w) => w.slug === "zmajev-dol")!;
    const p = await S.beginWeb(deps, dol.id);
    for (const day of [8, 9]) {
      at(day, "11:00");
      await play(p);
    }
    at(10, "11:00");
    const c = (await state(p)).children[0];
    expect(c.today).toMatchObject({ title: "Šepetajoči gozd 1", worldName: "Šepetajoči gozd" });
    expect(c.worldName).toBe("Zmajev dol");
    expect(await play(p)).toBe("Šepetajoči gozd 1");
    // Nova v izbranem svetu ima spet prednost, sicer se drugi svet nadaljuje po vrsti.
    at(11, "11:00");
    expect((await state(p)).children[0].today!.title).toBe("Šepetajoči gozd 2");
    const ep = await repo.episodes.create({
      worldId: dol.id,
      kind: "regular",
      title: "Zmajev dol 3",
      teaser: "Napoved.",
      createdBy: "test",
    });
    await repo.episodes.update(ep.id, { status: "published", number: 3, audioPath: "3.mp3" });
    expect((await state(p)).children[0].today!.title).toBe("Zmajev dol 3");
  });

  it("med več svetovi z novo pravljico pride zadnja objavljena", async () => {
    const vlakec = await publish("zvezdni-vlakec", 1);
    const dol = (await repo.worlds.list()).find((w) => w.slug === "zmajev-dol")!;
    const [ep] = await repo.episodes.list({ worldId: vlakec.id, status: "published" });
    await repo.episodes.update(ep.id, { publishedAt: "2026-12-07T10:00:00.000Z" });
    const p = await S.beginWeb(deps, dol.id);
    for (const day of [8, 9]) {
      at(day, "11:00");
      await play(p);
    }
    at(10, "11:00");
    expect((await state(p)).children[0].today!.title).toBe("Zvezdni vlakec 1");
  });

  it("ko so slišane vse, pride ponovitev z oznako", async () => {
    const p = await S.beginWeb(deps);
    for (const day of [8, 9, 10, 11, 12]) {
      at(day, "11:00");
      await play(p);
    }
    at(13, "11:00");
    expect(await play(p)).toBe("Šepetajoči gozd 1 (ponovitev)");
    expect((await state(p)).children[0].today!.title).toBe("Šepetajoči gozd 1 (ponovitev)");
  });

  it("drug svet: takoj, če današnja še čaka, sicer od jutri", async () => {
    const p = await S.beginWeb(deps);
    const dol = (await repo.worlds.list()).find((w) => w.slug === "zmajev-dol")!;
    const child = (await state(p)).children[0].id;
    await S.setWorld(deps, p, child, dol.id);
    expect(await play(p)).toBe("Zmajev dol 1");
    const gozd = (await repo.worlds.list()).find((w) => w.slug === "sepetajoci-gozd")!;
    await S.setWorld(deps, p, child, gozd.id);
    expect((await state(p)).children[0].today!.title).toBe("Zmajev dol 1");
    at(9, "11:00");
    expect((await state(p)).children[0].today!.title).toBe("Šepetajoči gozd 1");
  });

  it("po poslušanju pove, katera pravljica pride jutri; menjava sveta jo takoj zamenja", async () => {
    const p = await S.beginWeb(deps);
    expect((await state(p)).children[0].next).toBeNull(); // današnja še čaka
    await play(p);
    const child = async () => (await state(p)).children[0];
    expect((await child()).next).toMatchObject({ title: "Šepetajoči gozd 2", isRepeat: false });
    expect(worldNote(await child())).toBe("Jutri pride nova pravljica »Šepetajoči gozd 2«.");

    const dol = (await repo.worlds.list()).find((w) => w.slug === "zmajev-dol")!;
    await S.setWorld(deps, p, (await child()).id, dol.id);
    expect((await child()).today!.title).toBe("Šepetajoči gozd 1");
    expect(worldNote(await child())).toBe("Jutri pride nova pravljica »Zmajev dol 1«.");
  });

  it("izbira pove, kadar v svetu ni nove pravljice", async () => {
    const dol = (await repo.worlds.list()).find((w) => w.slug === "zmajev-dol")!;
    const p = await S.beginWeb(deps, dol.id);
    const note = async () => worldNote((await state(p)).children[0]);
    await play(p);
    at(9, "11:00");
    expect(await note()).toBe("");
    await play(p);
    expect(await note()).toBe(
      "V svetu »Zmajev dol« nove pravljice še ni, zato jutri pride »Šepetajoči gozd 1« iz sveta »Šepetajoči gozd«.",
    );
    at(10, "11:00");
    expect(await note()).toBe(
      "V svetu »Zmajev dol« nove pravljice še ni, zato je današnja iz sveta »Šepetajoči gozd«.",
    );
    for (const day of [10, 11, 12]) {
      at(day, "11:00");
      await play(p);
    }
    expect(await note()).toBe("Jutri ponovimo »Zmajev dol 1«. Nove pravljice še nastajajo.");
  });

  it("izbira kaže samo svetove s pravljico, ki jo je mogoče poslušati", async () => {
    const vlakec = (await repo.worlds.list()).find((w) => w.slug === "zvezdni-vlakec")!;
    const ep = await repo.episodes.create({
      worldId: vlakec.id,
      kind: "pilot",
      title: "Brez posnetka",
      teaser: "Napoved.",
      createdBy: "test",
    });
    await repo.episodes.update(ep.id, { status: "published", number: 1 });
    const p = await S.beginWeb(deps);
    const slugs = async () => (await state(p)).worlds.map((w) => w.slug);
    expect(await slugs()).toEqual(["sepetajoci-gozd", "zmajev-dol"]);
    await repo.episodes.update(ep.id, { audioPath: "1.mp3" });
    expect(await slugs()).toContain("zvezdni-vlakec");
  });

  it("zvok: prve epizode so javne, naslednje sliši samo otrok, ki je na vrsti", async () => {
    const p = await S.beginWeb(deps);
    const first = (await state(p)).children[0].today!.episodeId;
    await play(p);
    at(9, "11:00");
    const c = (await state(p)).children[0];
    const next = c.today!.episodeId;
    expect(await S.webEpisode(deps, null, { childId: null, episodeId: first })).toBeTruthy();
    expect(await S.webEpisode(deps, null, { childId: c.id, episodeId: next })).toBeNull();
    expect(await S.webEpisode(deps, p, { childId: c.id, episodeId: next })).toBeTruthy();
    const other = await S.beginWeb(deps);
    expect(await S.webEpisode(deps, other, { childId: c.id, episodeId: next })).toBeNull();
    await expect(S.playWeb(deps, other, { childId: c.id, episodeId: next })).rejects.toThrow(
      S.WebError,
    );
  });
});

describe("nastavitve", () => {
  it("ime, do trije otroci in skupna ura", async () => {
    const p = await S.beginWeb(deps);
    const child = (await state(p)).children[0].id;
    await S.setName(deps, p, child, " Zala ");
    await expect(S.setName(deps, p, child, "x9")).rejects.toThrow(S.WebError);
    await S.setTime(deps, p, "20:15");
    await expect(S.setTime(deps, p, "22:00")).rejects.toThrow(/18:00/);
    await S.addWebChild(deps, p, "Tim");
    await S.addWebChild(deps, p, "");
    await expect(S.addWebChild(deps, p, "")).rejects.toThrow(/tri/);
    const s = await state(p);
    expect(s.children.map((c) => c.name)).toEqual(["Zala", "Tim", null]);
    expect(s.time).toBe("20:15");
  });

  it("izbris odstrani vse, privolitev ostane anonimna", async () => {
    const p = await S.beginWeb(deps);
    await S.subscribeWeb(deps, p, device(1));
    await play(p);
    await S.deleteWebParent(deps, p);
    expect(await families.parents.get(p.id)).toBeNull();
    expect(await families.push.list()).toEqual([]);
    expect(await families.stories.list({ parentId: p.id })).toEqual([]);
  });
});

describe("večerno obvestilo", () => {
  async function subscribed() {
    const p = await S.beginWeb(deps);
    await play(p);
    await S.subscribeWeb(deps, p, device(1));
    return p;
  }

  it("ob uri eno na dan, z imenom in povezavo do pravljice", async () => {
    const p = await subscribed();
    const child = (await state(p)).children[0].id;
    await S.setName(deps, p, child, "Zala");
    at(9, "19:29");
    expect(await notifyWeb(deps)).toEqual({ sent: 0, failed: 0 });
    at(9, "19:30");
    expect(await notifyWeb(deps)).toEqual({ sent: 1, failed: 0 });
    at(9, "19:31");
    expect(await notifyWeb(deps)).toEqual({ sent: 0, failed: 0 });
    expect(push.sent.map((x) => x.payload)).toEqual([
      {
        title: "Lahko noč, Zala! 🌙",
        body: "Nova pravljica te že čaka: »Šepetajoči gozd 2«",
        url: `/app?child=${child}`,
      },
    ]);
  });

  it("dva otroka dobita skupno obvestilo", async () => {
    const p = await subscribed();
    await S.setName(deps, p, (await state(p)).children[0].id, "Zala");
    await S.addWebChild(deps, p, "Tim");
    at(9, "19:30");
    await notifyWeb(deps);
    expect(push.sent).toHaveLength(1);
    expect(push.sent[0].payload.title).toBe("Lahko noč, Zala in Tim! 🌙");
  });

  it("ne pošlje, če je pravljica že začeta, med premorom ali uro prepozno", async () => {
    const p = await subscribed();
    at(8, "19:30");
    await notifyWeb(deps); // današnja je že začeta
    await S.setPause(deps, p, 2); // 8. in 9. december
    at(9, "19:30");
    await notifyWeb(deps);
    expect(push.sent).toHaveLength(0);
    at(10, "20:31");
    await notifyWeb(deps);
    expect(push.sent).toHaveLength(0);
    at(11, "19:30");
    await notifyWeb(deps);
    expect(push.sent).toHaveLength(1);
    await S.setPause(deps, p, null);
    expect((await state(p)).pausedUntil).toBe("forever");
    await S.setPause(deps, p, 0);
    expect((await state(p)).pausedUntil).toBeNull();
  });

  it("vklop ali nova ura po izbrani uri ne sproži obvestila še isti večer", async () => {
    at(8, "19:40");
    const p = await S.beginWeb(deps);
    await S.subscribeWeb(deps, p, device(1));
    expect((await state(p)).nextNotice).toBe("jutri");
    await notifyWeb(deps);
    at(9, "19:20");
    await S.setTime(deps, p, "19:00");
    await notifyWeb(deps);
    expect(push.sent).toHaveLength(0);
    at(10, "19:00");
    await notifyWeb(deps);
    expect(push.sent).toHaveLength(1);
  });

  it("napaka: ponovi po 5, 15 in 30 minutah, nato odneha", async () => {
    await subscribed();
    push.errors.set(device(1).endpoint, new Error("Web Push 500"));
    const failedAt: string[] = [];
    for (let m = 0; m < 70; m++) {
      at(9, `${19 + Math.floor((30 + m) / 60)}:${String((30 + m) % 60).padStart(2, "0")}`);
      if ((await notifyWeb(deps)).failed) failedAt.push(clock.toISOString().slice(11, 16));
    }
    expect(failedAt).toEqual(["18:30", "18:35", "18:50", "19:20"]);
  });

  it("izklopljeno napravo odstrani, druga obvestilo dobi", async () => {
    const p = await subscribed();
    await S.subscribeWeb(deps, p, device(2));
    push.errors.set(device(1).endpoint, new PushGoneError("410"));
    at(9, "19:30");
    expect(await notifyWeb(deps)).toEqual({ sent: 1, failed: 0 });
    expect((await families.push.list()).map((d) => d.endpoint)).toEqual([device(2).endpoint]);
  });

  it("prehodno napako takoj ponovi in obvestilo pride", async () => {
    await subscribed();
    const send = push.send.bind(push);
    let calls = 0;
    push.send = async (...a) => {
      if (++calls === 1) throw new Error("Web Push 503");
      return send(...a);
    };
    at(9, "19:30");
    expect(await notifyWeb(deps)).toEqual({ sent: 1, failed: 0 });
    expect(push.sent).toHaveLength(1);
  });

  it("napaka pri eni družini ne ustavi drugih", async () => {
    const bad = await subscribed();
    const good = await S.beginWeb(deps);
    await S.subscribeWeb(deps, good, device(2));
    const list = families.children.list;
    families.children.list = async (id) => {
      if (id === bad.id) throw new Error("baza");
      return list(id);
    };
    at(9, "19:30");
    expect(await notifyWeb(deps)).toEqual({ sent: 1, failed: 1 });
    expect(push.sent.map((x) => x.target.endpoint)).toEqual([device(2).endpoint]);
  });

  it("če zagon med pošiljanjem pade, obvestilo po treh minutah prevzame naslednji", async () => {
    const p = await subscribed();
    at(9, "19:30");
    const lease = new Date(clock.getTime() + 3 * 60_000).toISOString();
    await families.notices.claim(p.id, "2026-12-09", "sending", lease);
    at(9, "19:32");
    expect(await notifyWeb(deps)).toEqual({ sent: 0, failed: 0 });
    at(9, "19:33");
    expect(await notifyWeb(deps)).toEqual({ sent: 1, failed: 0 });
    at(9, "19:36");
    expect(await notifyWeb(deps)).toEqual({ sent: 0, failed: 0 });
  });

  it("ponovitve ne napove kot nove pravljice", async () => {
    const p = await subscribed();
    for (const day of [9, 10, 11, 12]) {
      at(day, "11:00");
      await play(p);
    }
    at(13, "19:30");
    await notifyWeb(deps);
    expect(push.sent[0].payload.body).toBe("Pravljica te že čaka: »Šepetajoči gozd 1«");
  });

  it("naprave drugega starša ni mogoče odjaviti", async () => {
    await subscribed();
    const other = await S.beginWeb(deps);
    await S.unsubscribeWeb(deps, other, device(1).endpoint);
    expect(await families.push.list()).toHaveLength(1);
  });

  it("sprejme samo naslove znanih potisnih storitev", () => {
    for (const ok of [
      "https://fcm.googleapis.com/fcm/send/x",
      "https://web.push.apple.com/x",
      "https://updates.push.services.mozilla.com/wpush/v2/x",
      "https://db5p.notify.windows.com/w/?token=x",
    ])
      expect(isPushEndpoint(ok), ok).toBe(true);
    for (const bad of [
      "http://fcm.googleapis.com/x",
      "https://169.254.169.254/latest",
      "https://localhost/x",
      "https://fcm.googleapis.com.evil.si/x",
      "https://fcm.googleapis.com:8443/x",
      "https://evilgoogle.com/x",
      "x",
    ])
      expect(isPushEndpoint(bad), bad).toBe(false);
  });
});

it("ena zahteva vsako epizodo in svet prebere samo enkrat", async () => {
  const parent = await S.beginWeb(deps);
  const reads: string[] = [];
  const list = repo.episodes.list;
  const spied: Repo = {
    ...repo,
    episodes: {
      ...repo.episodes,
      list: (f) => {
        reads.push(JSON.stringify(f));
        return list(f);
      },
    },
  };
  const once = await S.getWebState({ ...deps, repo: S.readOnce(spied) }, parent, "k");
  expect(new Set(reads).size).toBe(reads.length);
  expect(once).toEqual(await state(parent));
});
