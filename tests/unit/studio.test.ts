import { beforeEach, describe, expect, it } from "vitest";
import {
  createMemoryRepo,
  createMemoryState,
  createMemoryStorage,
} from "@/infrastructure/memory/memory-repo";
import { FakeLlmClient } from "@/infrastructure/ai/fake-llm";
import { approveForRecording, createDraft } from "@/modules/episodes/service";
import {
  archiveEpisode,
  publishEpisode,
  recordTake,
  resetSessionTakes,
  selectTake,
} from "@/modules/episodes/studio";
import { SECTION_KEYS } from "@/modules/episodes/types";
import type { FileStorage, Repo } from "@/modules/repo";

let repo: Repo;
let storage: FileStorage;
let worldId: string;
const deps = () => ({ repo, storage, llm: new FakeLlmClient(), actor: "admin@example.com" });
const mp3 = () => new Uint8Array([0xff, 0xfb, 1, 2, 3]).buffer;

async function approvedEpisode(kind: "pilot" | "regular" | "special" = "regular") {
  const ep = await createDraft(deps(), {
    worldId,
    kind,
    keywords: ["zvonček"],
    outline: "Zgodba.",
    dictationTranscript: null,
    aiNote: null,
    targetSeconds: 300,
  });
  await approveForRecording(deps(), ep.id);
  return ep.id;
}

async function recordAll(id: string) {
  for (const key of SECTION_KEYS) {
    await recordTake(deps(), id, { sectionKey: key, audio: mp3(), durationS: 40, peakDb: -3 });
  }
}

beforeEach(async () => {
  const state = createMemoryState({ narrators: ["Maja"] });
  repo = createMemoryRepo(state);
  storage = createMemoryStorage(state);
  worldId = (await repo.worlds.list()).find((w) => w.slug === "zmajev-dol")!.id;
});

describe("studio", () => {
  it("posnetek odseka shrani datoteko, nastavi stanje snemanje in nov posnetek je trenuten", async () => {
    const id = await approvedEpisode();
    const t1 = await recordTake(deps(), id, {
      sectionKey: "uvod",
      audio: mp3(),
      durationS: 30,
      peakDb: -4,
    });
    const t2 = await recordTake(deps(), id, {
      sectionKey: "uvod",
      audio: mp3(),
      durationS: 31,
      peakDb: -4,
    });
    expect(t2.takeNo).toBe(t1.takeNo + 1);
    const takes = await repo.takes.list(id);
    expect(takes.find((t) => t.id === t1.id)!.isCurrent).toBe(false);
    expect(takes.find((t) => t.id === t2.id)!.isCurrent).toBe(true);
    expect((await storage.download("takes", t2.audioPath))!.contentType).toBe("audio/mpeg");
    expect((await repo.episodes.get(id))!.status).toBe("recording");
    await selectTake(deps(), id, t1.id);
    const after = await repo.takes.list(id);
    expect(after.find((t) => t.id === t1.id)!.isCurrent).toBe(true);
    expect(after.find((t) => t.id === t2.id)!.isCurrent).toBe(false);
  });

  it("snemanje ni dovoljeno pred odobritvijo", async () => {
    const ep = await createDraft(deps(), {
      worldId,
      kind: "regular",
      keywords: ["x"],
      outline: "",
      dictationTranscript: null,
      aiNote: null,
      targetSeconds: 300,
    });
    await expect(
      recordTake(deps(), ep.id, { sectionKey: "uvod", audio: mp3(), durationS: 1, peakDb: -3 }),
    ).rejects.toThrow(/odobr/);
  });

  it("ko so posneti vsi odseki, je stanje posneto; objava dodeli številke (pilot 1, navadne od 2)", async () => {
    const regular = await approvedEpisode("regular");
    await recordAll(regular);
    expect((await repo.episodes.get(regular))!.status).toBe("recorded");
    const pub = await publishEpisode(deps(), regular, {
      audio: mp3(),
      narrator: "Maja",
      durationS: 290,
    });
    expect(pub.status).toBe("published");
    expect(pub.number).toBe(2);
    expect(pub.audioPath).toMatch(/\.mp3$/);
    expect(pub.narrator).toBe("Maja");

    const pilot = await approvedEpisode("pilot");
    await recordAll(pilot);
    expect(
      (await publishEpisode(deps(), pilot, { audio: mp3(), narrator: "Maja", durationS: 280 }))
        .number,
    ).toBe(1);

    const special = await approvedEpisode("special");
    await recordAll(special);
    expect(
      (await publishEpisode(deps(), special, { audio: mp3(), narrator: "Maja", durationS: 280 }))
        .number,
    ).toBeNull();

    const pilot2 = await approvedEpisode("pilot");
    await recordAll(pilot2);
    await expect(
      publishEpisode(deps(), pilot2, { audio: mp3(), narrator: "Maja", durationS: 280 }),
    ).rejects.toThrow(/pilot/i);
  });

  it("objava zahteva posnete vse odseke in pripovedovalca", async () => {
    const id = await approvedEpisode();
    await recordTake(deps(), id, { sectionKey: "uvod", audio: mp3(), durationS: 30, peakDb: -3 });
    await expect(
      publishEpisode(deps(), id, { audio: mp3(), narrator: "Maja", durationS: 30 }),
    ).rejects.toThrow(/odsek/);
    await recordAll(id);
    await expect(
      publishEpisode(deps(), id, { audio: mp3(), narrator: "", durationS: 30 }),
    ).rejects.toThrow(/pripovedoval/);
  });

  it("na začetek zavrže posnetke seje; umik objavljene epizode jo arhivira brez brisanja", async () => {
    const id = await approvedEpisode();
    const t = await recordTake(deps(), id, {
      sectionKey: "uvod",
      audio: mp3(),
      durationS: 30,
      peakDb: -3,
    });
    await resetSessionTakes(deps(), id, [t.id]);
    expect((await repo.takes.list(id)).every((x) => !x.isCurrent)).toBe(true);
    await recordAll(id);
    await publishEpisode(deps(), id, { audio: mp3(), narrator: "Maja", durationS: 280 });
    const archived = await archiveEpisode(deps(), id);
    expect(archived.status).toBe("archived");
    expect(archived.audioPath).not.toBeNull();
    await expect(archiveEpisode(deps(), id)).rejects.toThrow(/že umaknjena/);
  });

  it("zavržen pilot sprosti številko 1", async () => {
    const draft = await approvedEpisode("pilot");
    expect((await archiveEpisode(deps(), draft)).status).toBe("archived");
    const pilot = await approvedEpisode("pilot");
    await recordAll(pilot);
    expect(
      (await publishEpisode(deps(), pilot, { audio: mp3(), narrator: "Maja", durationS: 1 }))
        .number,
    ).toBe(1);
  });
});
