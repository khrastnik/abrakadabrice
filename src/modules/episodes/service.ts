import type { Repo } from "../repo";
import type { LlmClient } from "./llm";
import { runDeterministicChecks } from "./checks";
import { pilotState, withValidity } from "./takes";
import {
  aiCheck,
  planAndWrite,
  PROMPT_VERSION,
  rewriteSections,
  worldContext,
  type UsageSink,
} from "./pipeline";
import { SECTION_KEYS } from "./types";
import type {
  CheckerResult,
  CommentKind,
  Episode,
  EpisodeComment,
  EpisodeInput,
  EpisodeKind,
  EpisodeVersion,
  RecordingTake,
  Section,
  SectionKey,
  VersionSource,
} from "./types";

export type Deps = { repo: Repo; llm: LlmClient; actor: string };

/** Prag za STOP pogoj iz CLAUDE.md. */
export const MAX_AI_COST_PER_DRAFT_EUR = 0.15;

export type EpisodeBundle = {
  episode: Episode;
  input: EpisodeInput | null;
  versions: EpisodeVersion[];
  current: EpisodeVersion | null;
  comments: EpisodeComment[];
  takes: RecordingTake[];
  aiCostEur: number;
};

export async function getEpisodeBundle(repo: Repo, id: string): Promise<EpisodeBundle | null> {
  const episode = await repo.episodes.get(id);
  if (!episode) return null;
  const [input, versions, comments, takes, aiCostEur] = await Promise.all([
    repo.inputs.get(id),
    repo.versions.list(id),
    repo.comments.list(id),
    repo.takes.list(id),
    repo.aiUsage.sumForEpisode(id),
  ]);
  const current =
    versions.find((v) => v.id === episode.currentVersionId) ?? versions.at(-1) ?? null;
  return { episode, input, versions, current, comments, takes, aiCostEur };
}

const usageSink =
  (repo: Repo, episodeId: string): UsageSink =>
  async (step, r) => {
    await repo.aiUsage.record({
      episodeId,
      step,
      provider: r.provider,
      model: r.model,
      promptVersion: PROMPT_VERSION,
      inputTokens: r.inputTokens,
      outputTokens: r.outputTokens,
      costEur: r.costEur,
      latencyMs: r.latencyMs,
    });
  };

async function recentSummaries(repo: Repo, worldId: string, excludeId?: string): Promise<string[]> {
  const eps = await repo.episodes.list({ worldId, status: "published" });
  return eps
    .filter((e) => e.id !== excludeId)
    .sort((a, b) => (b.number ?? 0) - (a.number ?? 0))
    .slice(0, 5)
    .map((e) => `${e.number ?? "posebna"} · ${e.title}: ${e.summary ?? e.teaser}`);
}

async function loadWorldCtx(repo: Repo, worldId: string, excludeId?: string) {
  const world = await repo.worlds.get(worldId);
  if (!world) throw new Error("Svet ne obstaja");
  return worldContext(world, await recentSummaries(repo, worldId, excludeId));
}

async function check(
  deps: Deps,
  episodeId: string,
  worldId: string,
  v: { title: string; teaser: string; sections: Section[] },
  targetSeconds: number,
): Promise<CheckerResult> {
  const deterministic = runDeterministicChecks({ ...v, targetSeconds });
  let ai: CheckerResult["ai"];
  try {
    ai = await aiCheck(
      deps.llm,
      { world: await loadWorldCtx(deps.repo, worldId, episodeId), ...v },
      usageSink(deps.repo, episodeId),
    );
  } catch (e) {
    ai = { scores: {}, gates: {}, notes: [`Pregled AI ni uspel: ${(e as Error).message}`] };
  }
  return { deterministic, ai };
}

async function addVersion(
  deps: Deps,
  ep: Episode,
  v: {
    title: string;
    teaser: string;
    sections: Section[];
    source: VersionSource;
    instruction?: string | null;
  },
  targetSeconds: number,
  opts: { runAiCheck?: boolean } = {},
): Promise<EpisodeVersion> {
  const versions = await deps.repo.versions.list(ep.id);
  const nextNo = (versions.at(-1)?.version ?? 0) + 1;
  const checkerResult =
    opts.runAiCheck === false
      ? { deterministic: runDeterministicChecks({ ...v, targetSeconds }) }
      : await check(deps, ep.id, ep.worldId, v, targetSeconds);
  const ver = await deps.repo.versions.create({
    episodeId: ep.id,
    version: nextNo,
    title: v.title,
    teaser: v.teaser,
    sections: v.sections,
    source: v.source,
    instruction: v.instruction ?? null,
    checkerResult,
    promptVersion: v.source === "manual" ? null : PROMPT_VERSION,
    createdBy: deps.actor,
  });
  return ver;
}

export type DraftInput = {
  worldId: string;
  kind: EpisodeKind;
  keywords: string[];
  outline: string;
  dictationTranscript: string | null;
  aiNote: string | null;
  targetSeconds: number;
};

export async function createDraft(deps: Deps, input: DraftInput): Promise<Episode> {
  if (!input.outline.trim() && input.keywords.length === 0) {
    throw new Error("Vpiši ključne besede ali okvirno zgodbo.");
  }
  if (input.kind === "pilot") {
    const world = await deps.repo.episodes.list({ worldId: input.worldId });
    if (pilotState(world).taken) {
      throw new Error("Ta svet že ima pilotno epizodo. Izberi navadno ali posebno.");
    }
  }
  const ep = await deps.repo.episodes.create({
    worldId: input.worldId,
    kind: input.kind,
    createdBy: deps.actor,
  });
  await deps.repo.inputs.upsert({
    episodeId: ep.id,
    keywords: input.keywords,
    outline: input.outline,
    dictationTranscript: input.dictationTranscript,
    aiNote: input.aiNote,
    targetSeconds: input.targetSeconds,
  });
  await generateVersion(deps, ep.id, "ai", null);
  return (await deps.repo.episodes.get(ep.id))!;
}

/** Ustvari (ali ponovno ustvari) cel osnutek iz zamisli. */
export async function generateVersion(
  deps: Deps,
  episodeId: string,
  source: "ai" | "regenerate",
  instruction: string | null,
): Promise<EpisodeVersion> {
  const ep = await mustEpisode(deps.repo, episodeId);
  assertEditable(ep);
  const input = await deps.repo.inputs.get(episodeId);
  if (!input) throw new Error("Manjka zamisel epizode");
  const world = await loadWorldCtx(deps.repo, ep.worldId, ep.id);
  const note = [input.aiNote, instruction].filter(Boolean).join(" ") || null;
  const { plan, sections } = await planAndWrite(
    deps.llm,
    {
      world,
      kind: ep.kind,
      keywords: input.keywords,
      outline: [input.outline, input.dictationTranscript].filter(Boolean).join("\n"),
      aiNote: note,
      targetSeconds: input.targetSeconds,
    },
    usageSink(deps.repo, ep.id),
  );
  const ver = await addVersion(
    deps,
    ep,
    { title: plan.title, teaser: plan.teaser, sections, source, instruction },
    input.targetSeconds,
  );
  await afterTextChange(deps, ep, ver, null);
  return ver;
}

export async function saveManualEdit(
  deps: Deps,
  episodeId: string,
  edit: { title: string; teaser: string; sections: Section[] },
): Promise<EpisodeVersion> {
  const ep = await mustEpisode(deps.repo, episodeId);
  assertEditable(ep);
  const bundle = (await getEpisodeBundle(deps.repo, episodeId))!;
  const prev = bundle.current;
  const input = bundle.input;
  const ver = await addVersion(
    deps,
    ep,
    { ...edit, source: "manual" },
    input?.targetSeconds ?? 300,
    { runAiCheck: false },
  );
  await afterTextChange(deps, ep, ver, prev);
  return ver;
}

export async function addComment(
  deps: Deps,
  c: {
    episodeId: string;
    sectionKey: SectionKey;
    kind: CommentKind;
    text?: string | null;
    quote?: string | null;
    audioPath?: string | null;
    transcript?: string | null;
  },
): Promise<EpisodeComment> {
  const bundle = await getEpisodeBundle(deps.repo, c.episodeId);
  if (!bundle?.current) throw new Error("Osnutek nima verzije");
  if (!c.text?.trim() && !c.transcript?.trim() && !c.audioPath) {
    throw new Error("Komentar je prazen");
  }
  return deps.repo.comments.create({
    episodeId: c.episodeId,
    version: bundle.current.version,
    sectionKey: c.sectionKey,
    quote: c.quote ?? null,
    kind: c.kind,
    text: c.text ?? null,
    audioPath: c.audioPath ?? null,
    transcript: c.transcript ?? null,
    authorId: deps.actor,
  });
}

export async function resolveComment(deps: Deps, commentId: string): Promise<void> {
  await deps.repo.comments.update(commentId, { status: "resolved" });
}

/** „AI: upoštevaj komentarje“ – prepiše samo odseke z odprtimi komentarji in jih razreši. */
export async function applyComments(deps: Deps, episodeId: string): Promise<EpisodeVersion> {
  const bundle = await getEpisodeBundle(deps.repo, episodeId);
  if (!bundle?.current) throw new Error("Osnutek nima verzije");
  assertEditable(bundle.episode);
  const open = bundle.comments.filter((c) => c.status === "open");
  if (!open.length) throw new Error("Ni odprtih komentarjev");
  const byKey = new Map<SectionKey, string[]>();
  for (const c of open) {
    const note = [c.quote ? `Pri „${c.quote}“:` : "", c.text ?? "", c.transcript ?? ""]
      .filter(Boolean)
      .join(" ");
    byKey.set(c.sectionKey, [...(byKey.get(c.sectionKey) ?? []), note]);
  }
  const sections = await rewriteSections(
    deps.llm,
    {
      world: await loadWorldCtx(deps.repo, bundle.episode.worldId, episodeId),
      sections: bundle.current.sections,
      targets: [...byKey].map(([key, instructions]) => ({ key, instructions })),
    },
    usageSink(deps.repo, episodeId),
  );
  const ver = await addVersion(
    deps,
    bundle.episode,
    {
      title: bundle.current.title,
      teaser: bundle.current.teaser,
      sections,
      source: "ai_comments",
      instruction: `${open.length} komentarjev`,
    },
    bundle.input?.targetSeconds ?? 300,
  );
  for (const c of open) {
    await deps.repo.comments.update(c.id, { status: "resolved", resolvedInVersion: ver.version });
  }
  await afterTextChange(deps, bundle.episode, ver, bundle.current);
  return ver;
}

export async function rewriteSection(
  deps: Deps,
  episodeId: string,
  key: SectionKey,
  instruction: string,
): Promise<EpisodeVersion> {
  const bundle = await getEpisodeBundle(deps.repo, episodeId);
  if (!bundle?.current) throw new Error("Osnutek nima verzije");
  assertEditable(bundle.episode);
  const sections = await rewriteSections(
    deps.llm,
    {
      world: await loadWorldCtx(deps.repo, bundle.episode.worldId, episodeId),
      sections: bundle.current.sections,
      targets: [{ key, instructions: [instruction || "Prepiši odsek bolj tekoče."] }],
    },
    usageSink(deps.repo, episodeId),
  );
  const ver = await addVersion(
    deps,
    bundle.episode,
    {
      title: bundle.current.title,
      teaser: bundle.current.teaser,
      sections,
      source: "ai",
      instruction: `Prepiši odsek ${key}: ${instruction}`,
    },
    bundle.input?.targetSeconds ?? 300,
  );
  await afterTextChange(deps, bundle.episode, ver, bundle.current);
  return ver;
}

/** „Odobri za snemanje“ zaklene besedilo. */
export async function approveForRecording(deps: Deps, episodeId: string): Promise<Episode> {
  const bundle = await getEpisodeBundle(deps.repo, episodeId);
  if (!bundle?.current) throw new Error("Osnutek nima verzije");
  if (!["draft", "in_review"].includes(bundle.episode.status)) {
    throw new Error("Odobriti je mogoče samo osnutek v pregledu");
  }
  if (!bundle.current.title.trim()) throw new Error("Naslov je obvezen");
  // Posnetki nespremenjenih odsekov veljajo tudi za na novo odobreno besedilo.
  const usable = withValidity(bundle.takes, bundle.versions, bundle.current.version).filter(
    (t) => t.isCurrent && !t.isStale,
  );
  const recorded = SECTION_KEYS.filter((k) => usable.some((t) => t.sectionKey === k)).length;
  const ep = await deps.repo.episodes.update(episodeId, {
    status: recorded === SECTION_KEYS.length ? "recorded" : recorded > 0 ? "recording" : "approved",
    approvedVersion: bundle.current.version,
  });
  await deps.repo.audit.log({
    adminId: deps.actor,
    action: "approve",
    entity: "episode",
    entityId: episodeId,
  });
  return ep;
}

/** Po vsaki spremembi besedila: nova trenutna verzija, odobritev pade, posnetki spremenjenih odsekov zastarijo. */
async function afterTextChange(
  deps: Deps,
  ep: Episode,
  ver: EpisodeVersion,
  prev: EpisodeVersion | null,
) {
  const wasLocked = ["approved", "recording", "recorded"].includes(ep.status);
  await deps.repo.episodes.update(ep.id, {
    currentVersionId: ver.id,
    title: ver.title,
    teaser: ver.teaser,
    status: ep.status === "draft" || wasLocked ? "in_review" : ep.status,
    approvedVersion: wasLocked ? null : ep.approvedVersion,
  });
  if (prev) {
    const changed = new Set(
      ver.sections
        .filter((s) => prev.sections.find((p) => p.key === s.key)?.text !== s.text)
        .map((s) => s.key),
    );
    if (changed.size) {
      for (const t of await deps.repo.takes.list(ep.id)) {
        if (changed.has(t.sectionKey) && !t.isStale)
          await deps.repo.takes.update(t.id, { isStale: true });
      }
    }
  }
}

async function mustEpisode(repo: Repo, id: string): Promise<Episode> {
  const ep = await repo.episodes.get(id);
  if (!ep) throw new Error("Epizoda ne obstaja");
  return ep;
}

function assertEditable(ep: Episode) {
  if (ep.status === "published" || ep.status === "archived") {
    throw new Error("Objavljene epizode ni mogoče urejati");
  }
}
