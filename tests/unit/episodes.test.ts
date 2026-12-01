import { beforeEach, describe, expect, it } from "vitest";
import { createMemoryRepo, createMemoryState } from "@/infrastructure/memory/memory-repo";
import { FakeLlmClient } from "@/infrastructure/ai/fake-llm";
import { runDeterministicChecks, countWords } from "@/modules/episodes/checks";
import {
  addComment,
  applyComments,
  approveForRecording,
  createDraft,
  getEpisodeBundle,
  rewriteSection,
  saveManualEdit,
} from "@/modules/episodes/service";
import type { Repo } from "@/modules/repo";
import { SECTION_KEYS, type Section } from "@/modules/episodes/types";

let repo: Repo;
let worldId: string;
const deps = () => ({ repo, llm: new FakeLlmClient(), actor: "admin@example.com" });

beforeEach(async () => {
  repo = createMemoryRepo(createMemoryState());
  worldId = (await repo.worlds.list()).find((w) => w.slug === "sepetajoci-gozd")!.id;
});

describe("deterministični pregledi", () => {
  const sec = (text: string): Section[] => SECTION_KEYS.map((key) => ({ key, label: key, text }));

  it("zazna števke, znake, angleške besede in predolg naslov", () => {
    const r = runDeterministicChecks({
      title: "To je zelo dolg naslov, ki ima več kot štirideset znakov",
      teaser: "Ali bo lisička našla zvezdo?",
      sections: sec("Lisička je videla 3 zvezde & rekla okay."),
      targetSeconds: 300,
    });
    const codes = r.issues.map((i) => i.code);
    expect(codes).toEqual(
      expect.arrayContaining(["stevke", "znaki", "anglescina", "naslov", "napoved", "dolzina"]),
    );
    expect(r.passed).toBe(false);
  });

  it("sprejme besedilo pravilne dolžine", () => {
    const words = Array.from({ length: 92 }, () => "beseda").join(" ") + ".";
    const r = runDeterministicChecks({
      title: "Lučka",
      teaser: "Mila pozabi, kako se sveti.",
      sections: sec(words),
      targetSeconds: 300,
    });
    expect(countWords(words)).toBe(92);
    expect(r.issues).toEqual([]);
    expect(r.estSeconds).toBeGreaterThan(290);
  });
});

describe("cevovod osnutka", () => {
  it("ustvari osnutek s 6 odseki in 450–650 besedami", async () => {
    const ep = await createDraft(deps(), {
      worldId,
      kind: "regular",
      keywords: ["zvonček", "prvi sneg"],
      outline: "Zvezdana najde zvonček in išče, komu je padel.",
      dictationTranscript: null,
      aiNote: null,
      targetSeconds: 300,
    });
    const b = await getEpisodeBundle(repo, ep.id);
    expect(b!.episode.status).toBe("in_review");
    expect(b!.current!.sections.map((s) => s.key)).toEqual(SECTION_KEYS);
    const words = b!.current!.sections.reduce((n, s) => n + countWords(s.text), 0);
    expect(words).toBeGreaterThanOrEqual(450);
    expect(words).toBeLessThanOrEqual(650);
    expect(b!.current!.checkerResult?.deterministic.passed).toBe(true);
    expect(b!.current!.checkerResult?.ai?.scores).toBeDefined();
    expect(b!.episode.title.length).toBeGreaterThan(0);
    expect(await repo.aiUsage.sumForEpisode(ep.id)).toBeGreaterThanOrEqual(0);
  });

  it("»upoštevaj komentarje« spremeni samo komentirane odseke in jih razreši", async () => {
    const ep = await createDraft(deps(), {
      worldId,
      kind: "regular",
      keywords: [],
      outline: "Bor se boji vode.",
      dictationTranscript: null,
      aiNote: null,
      targetSeconds: 300,
    });
    const before = (await getEpisodeBundle(repo, ep.id))!.current!;
    await addComment(deps(), {
      episodeId: ep.id,
      sectionKey: "tezava",
      kind: "text",
      text: "Naj bo manj napeto.",
    });
    await addComment(deps(), {
      episodeId: ep.id,
      sectionKey: "ritual",
      kind: "voice",
      transcript: "Ritual naj bo krajši.",
      audioPath: "voice/x.webm",
    });
    await applyComments(deps(), ep.id);
    const b = (await getEpisodeBundle(repo, ep.id))!;
    expect(b.current!.version).toBe(2);
    expect(b.current!.source).toBe("ai_comments");
    for (const s of b.current!.sections) {
      const old = before.sections.find((o) => o.key === s.key)!;
      if (s.key === "tezava" || s.key === "ritual") expect(s.text).not.toBe(old.text);
      else expect(s.text).toBe(old.text);
    }
    expect(b.comments.every((c) => c.status === "resolved" && c.resolvedInVersion === 2)).toBe(
      true,
    );
  });

  it("prepiši odsek spremeni samo ta odsek", async () => {
    const ep = await createDraft(deps(), {
      worldId,
      kind: "pilot",
      keywords: [],
      outline: "Prvo srečanje.",
      dictationTranscript: null,
      aiNote: null,
      targetSeconds: 300,
    });
    const before = (await getEpisodeBundle(repo, ep.id))!.current!;
    await rewriteSection(deps(), ep.id, "uvod", "bolj smešno");
    const after = (await getEpisodeBundle(repo, ep.id))!.current!;
    expect(after.sections[0].text).not.toBe(before.sections[0].text);
    expect(after.sections.slice(1)).toEqual(before.sections.slice(1));
  });

  it("urejanje po odobritvi vrne osnutek v pregled in označi posnetek odseka kot neaktualen", async () => {
    const ep = await createDraft(deps(), {
      worldId,
      kind: "regular",
      keywords: [],
      outline: "Most iz vej.",
      dictationTranscript: null,
      aiNote: null,
      targetSeconds: 300,
    });
    await approveForRecording(deps(), ep.id);
    let b = (await getEpisodeBundle(repo, ep.id))!;
    expect(b.episode.status).toBe("approved");
    expect(b.episode.approvedVersion).toBe(1);
    const take = await repo.takes.create({
      episodeId: ep.id,
      version: 1,
      sectionKey: "uvod",
      takeNo: 1,
      audioPath: "takes/x.mp3",
      durationS: 30,
      peakDb: -3,
      noiseDb: null,
      speechDb: null,
      snrDb: null,
      isCurrent: true,
      isStale: false,
    });
    const other = await repo.takes.create({
      ...take,
      sectionKey: "tezava",
      takeNo: 2,
    });
    const sections = b.current!.sections.map((s) =>
      s.key === "uvod" ? { ...s, text: s.text + " Dodan stavek." } : s,
    );
    await saveManualEdit(deps(), ep.id, {
      title: b.episode.title,
      teaser: b.episode.teaser,
      sections,
    });
    b = (await getEpisodeBundle(repo, ep.id))!;
    expect(b.episode.status).toBe("in_review");
    expect(b.episode.approvedVersion).toBeNull();
    const takes = await repo.takes.list(ep.id);
    expect(takes.find((t) => t.id === take.id)!.isStale).toBe(true);
    expect(takes.find((t) => t.id === other.id)!.isStale).toBe(false);
  });
});
