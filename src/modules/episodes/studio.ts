import type { FileStorage, Repo } from "../repo";
import { pilotState, withValidity } from "./takes";
import {
  SECTION_KEYS,
  type Episode,
  type EpisodeKind,
  type RecordingTake,
  type SectionKey,
} from "./types";

export type StudioDeps = { repo: Repo; storage: FileStorage; actor: string };

const RECORDABLE = ["approved", "recording", "recorded"] as const;

async function mustEpisode(repo: Repo, id: string): Promise<Episode> {
  const ep = await repo.episodes.get(id);
  if (!ep) throw new Error("Epizoda ne obstaja");
  return ep;
}

/** Ali ima vsak odsek trenuten posnetek, ki še ustreza odobrenemu besedilu. */
export function allSectionsRecorded(takes: RecordingTake[]): boolean {
  return SECTION_KEYS.every((k) =>
    takes.some((t) => t.sectionKey === k && t.isCurrent && !t.isStale),
  );
}

/** Posnetki z veljavnostjo glede na odobreno besedilo. */
async function validTakes(repo: Repo, ep: Episode): Promise<RecordingTake[]> {
  const [takes, versions] = await Promise.all([repo.takes.list(ep.id), repo.versions.list(ep.id)]);
  return withValidity(takes, versions, ep.approvedVersion);
}

async function refreshRecordedStatus(deps: StudioDeps, ep: Episode) {
  const done = allSectionsRecorded(await validTakes(deps.repo, ep));
  const next = done ? "recorded" : "recording";
  if (ep.status !== next) await deps.repo.episodes.update(ep.id, { status: next });
}

export async function recordTake(
  deps: StudioDeps,
  episodeId: string,
  t: {
    sectionKey: SectionKey;
    audio: ArrayBuffer;
    durationS: number;
    peakDb: number | null;
    noiseDb?: number | null;
    speechDb?: number | null;
    snrDb?: number | null;
    /** Verzija besedila, ki jo je pripovedovalec bral; brez nje odobrena. */
    version?: number | null;
    /** Zavržen poskus: ostane na seznamu, izbran posnetek se ne zamenja. */
    extra?: boolean;
  },
): Promise<RecordingTake> {
  const ep = await mustEpisode(deps.repo, episodeId);
  if (
    !RECORDABLE.includes(ep.status as (typeof RECORDABLE)[number]) ||
    ep.approvedVersion == null
  ) {
    throw new Error("Snemati je mogoče samo odobreno besedilo");
  }
  if (!SECTION_KEYS.includes(t.sectionKey)) throw new Error("Neznan odsek");
  const version = t.version ?? ep.approvedVersion;
  if (version !== ep.approvedVersion) {
    const versions = await deps.repo.versions.list(episodeId);
    if (!versions.some((v) => v.version === version)) throw new Error("Neznana verzija besedila");
  }
  const existing = await deps.repo.takes.list(episodeId);
  const takeNo =
    existing
      .filter((x) => x.sectionKey === t.sectionKey)
      .reduce((n, x) => Math.max(n, x.takeNo), 0) + 1;
  const path = `${episodeId}/${t.sectionKey}/${takeNo}.mp3`;
  await deps.storage.upload("takes", path, t.audio, "audio/mpeg");
  for (const x of existing) {
    if (!t.extra && x.sectionKey === t.sectionKey && x.isCurrent)
      await deps.repo.takes.update(x.id, { isCurrent: false });
  }
  const take = await deps.repo.takes.create({
    episodeId,
    version,
    sectionKey: t.sectionKey,
    takeNo,
    audioPath: path,
    durationS: Math.round(t.durationS * 100) / 100,
    peakDb: t.peakDb != null && Number.isFinite(t.peakDb) ? Math.round(t.peakDb * 100) / 100 : null,
    noiseDb:
      t.noiseDb != null && Number.isFinite(t.noiseDb) ? Math.round(t.noiseDb * 100) / 100 : null,
    speechDb:
      t.speechDb != null && Number.isFinite(t.speechDb) ? Math.round(t.speechDb * 100) / 100 : null,
    snrDb: t.snrDb != null && Number.isFinite(t.snrDb) ? Math.round(t.snrDb * 100) / 100 : null,
    isCurrent: !t.extra,
    isStale: false,
  });
  await refreshRecordedStatus(deps, ep);
  return take;
}

export async function selectTake(
  deps: StudioDeps,
  episodeId: string,
  takeId: string,
): Promise<void> {
  const ep = await mustEpisode(deps.repo, episodeId);
  const takes = await deps.repo.takes.list(episodeId);
  const take = takes.find((t) => t.id === takeId);
  if (!take) throw new Error("Posnetek ne obstaja");
  for (const t of takes) {
    if (t.sectionKey === take.sectionKey && t.isCurrent !== (t.id === takeId)) {
      await deps.repo.takes.update(t.id, { isCurrent: t.id === takeId });
    }
  }
  if (RECORDABLE.includes(ep.status as (typeof RECORDABLE)[number]))
    await refreshRecordedStatus(deps, ep);
}

/** „Na začetek“: posnetki te seje niso več trenutni. */
export async function resetSessionTakes(
  deps: StudioDeps,
  episodeId: string,
  takeIds: string[],
): Promise<void> {
  const takes = await deps.repo.takes.list(episodeId);
  for (const t of takes) {
    if (takeIds.includes(t.id) && t.isCurrent)
      await deps.repo.takes.update(t.id, { isCurrent: false });
  }
  const ep = await mustEpisode(deps.repo, episodeId);
  if (RECORDABLE.includes(ep.status as (typeof RECORDABLE)[number]))
    await refreshRecordedStatus(deps, ep);
}

/** Sprememba vrste do objave; pilot samo, če ga svet še nima. */
export async function setEpisodeKind(
  deps: StudioDeps,
  episodeId: string,
  kind: EpisodeKind,
): Promise<Episode> {
  const ep = await mustEpisode(deps.repo, episodeId);
  if (ep.status === "published" || ep.status === "archived" || ep.number != null) {
    throw new Error("Vrste objavljene epizode ni mogoče spremeniti");
  }
  if (kind === "pilot") {
    const world = await deps.repo.episodes.list({ worldId: ep.worldId });
    if (pilotState(world, ep.id).taken) throw new Error("Ta svet že ima pilotno epizodo");
  }
  return deps.repo.episodes.update(episodeId, { kind });
}

async function assignNumber(repo: Repo, ep: Episode): Promise<number | null> {
  if (ep.kind === "special") return null;
  const others = (await repo.episodes.list({ worldId: ep.worldId })).filter(
    (e) => e.id !== ep.id && e.number != null,
  );
  if (ep.kind === "pilot") {
    if (others.some((e) => e.number === 1))
      throw new Error("Ta svet že ima pilotno epizodo (številka 1)");
    return 1;
  }
  return Math.max(1, ...others.map((e) => e.number ?? 0)) + 1;
}

export async function publishEpisode(
  deps: StudioDeps,
  episodeId: string,
  p: { audio: ArrayBuffer; narrator: string; durationS: number },
): Promise<Episode> {
  const ep = await mustEpisode(deps.repo, episodeId);
  // Objavljena epizoda: zamenja se samo zvok (npr. s studijskim), številka in datum ostaneta.
  const replacing = ep.status === "published";
  if (!replacing && !RECORDABLE.includes(ep.status as (typeof RECORDABLE)[number])) {
    throw new Error("Objaviti je mogoče samo posneto epizodo");
  }
  if (!allSectionsRecorded(await validTakes(deps.repo, ep))) {
    throw new Error("Vsak odsek mora imeti aktualen posnetek");
  }
  if (!p.narrator.trim()) throw new Error("Izberi pripovedovalca");
  const number = ep.number ?? (await assignNumber(deps.repo, ep));
  const path = `${ep.worldId}/${ep.id}.mp3`;
  await deps.storage.upload("episode-audio", path, p.audio, "audio/mpeg");
  const published = await deps.repo.episodes.update(episodeId, {
    status: "published",
    number,
    audioPath: path,
    narrator: p.narrator.trim(),
    durationS: Math.round(p.durationS * 100) / 100,
    publishedAt: (replacing && ep.publishedAt) || new Date().toISOString(),
  });
  await deps.repo.audit.log({
    adminId: deps.actor,
    action: replacing ? "replace_audio" : "publish",
    entity: "episode",
    entityId: episodeId,
  });
  return published;
}

/** Umik objavljene epizode ali zavrženje osnutka (brez brisanja zvoka ali podatkov; številka se sprosti, če epizoda ni bila objavljena). */
export async function archiveEpisode(deps: StudioDeps, episodeId: string): Promise<Episode> {
  const ep = await mustEpisode(deps.repo, episodeId);
  if (ep.status === "archived") throw new Error("Epizoda je že umaknjena");
  const archived = await deps.repo.episodes.update(episodeId, { status: "archived" });
  await deps.repo.audit.log({
    adminId: deps.actor,
    action: "archive",
    entity: "episode",
    entityId: episodeId,
  });
  return archived;
}
