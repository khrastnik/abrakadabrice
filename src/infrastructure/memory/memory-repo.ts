import { randomUUID } from "node:crypto";
import type {
  AiUsage,
  Bucket,
  FileStorage,
  NewComment,
  NewEpisode,
  NewTake,
  NewVersion,
  Repo,
} from "@/modules/repo";
import type { World } from "@/modules/worlds/types";
import { SEED_WORLDS } from "@/modules/worlds/seed-data";
import type {
  Episode,
  EpisodeComment,
  EpisodeInput,
  EpisodeVersion,
  RecordingTake,
} from "@/modules/episodes/types";
import { DEFAULT_SETTINGS, type AppSettings } from "@/modules/settings/types";

const now = () => new Date().toISOString();
const clone = <T>(v: T): T => structuredClone(v);

type State = {
  worlds: Map<string, World>;
  settings: AppSettings;
  episodes: Map<string, Episode>;
  inputs: Map<string, EpisodeInput>;
  versions: Map<string, EpisodeVersion>;
  comments: Map<string, EpisodeComment>;
  takes: Map<string, RecordingTake>;
  aiUsage: (AiUsage & { createdAt: string })[];
  audit: { adminId: string; action: string; entity: string; entityId?: string; at: string }[];
  files: Map<string, { data: ArrayBuffer; contentType: string }>;
};

export function createMemoryState(opts: { narrators?: string[] } = {}): State {
  const worlds = new Map<string, World>();
  for (const w of SEED_WORLDS) {
    const id = randomUUID();
    worlds.set(id, {
      ...clone(w),
      id,
      coverPath: null,
      version: 1,
      createdAt: now(),
      updatedAt: now(),
    });
  }
  return {
    worlds,
    settings: { ...DEFAULT_SETTINGS, narrators: opts.narrators ?? [] },
    episodes: new Map(),
    inputs: new Map(),
    versions: new Map(),
    comments: new Map(),
    takes: new Map(),
    aiUsage: [],
    audit: [],
    files: new Map(),
  };
}

function must<T>(v: T | undefined, what: string): T {
  if (!v) throw new Error(`${what} ne obstaja`);
  return v;
}

export function createMemoryRepo(state: State): Repo {
  return {
    worlds: {
      async list() {
        return [...state.worlds.values()]
          .map(clone)
          .sort((a, b) => a.name.localeCompare(b.name, "sl"));
      },
      async get(id) {
        return clone(state.worlds.get(id) ?? null);
      },
      async create(input) {
        if ([...state.worlds.values()].some((w) => w.slug === input.slug)) {
          throw new Error("Svet s tem slugom že obstaja");
        }
        const w: World = {
          ...clone(input),
          id: randomUUID(),
          coverPath: null,
          version: 1,
          createdAt: now(),
          updatedAt: now(),
        };
        state.worlds.set(w.id, w);
        return clone(w);
      },
      async update(id, patch) {
        const w = must(state.worlds.get(id), "Svet");
        const next = { ...w, ...clone(patch), updatedAt: now() };
        state.worlds.set(id, next);
        return clone(next);
      },
    },
    settings: {
      async get() {
        return clone(state.settings);
      },
      async update(patch) {
        state.settings = { ...state.settings, ...clone(patch) };
        return clone(state.settings);
      },
    },
    episodes: {
      async list(filter = {}) {
        return [...state.episodes.values()]
          .filter(
            (e) =>
              (!filter.worldId || e.worldId === filter.worldId) &&
              (!filter.status || e.status === filter.status),
          )
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map(clone);
      },
      async get(id) {
        return clone(state.episodes.get(id) ?? null);
      },
      async create(e: NewEpisode) {
        const ep: Episode = {
          id: randomUUID(),
          worldId: e.worldId,
          number: null,
          kind: e.kind,
          title: e.title ?? "",
          teaser: e.teaser ?? "",
          status: e.status ?? "draft",
          currentVersionId: null,
          approvedVersion: null,
          narrator: null,
          durationS: null,
          audioPath: null,
          summary: null,
          publishedAt: null,
          createdBy: e.createdBy,
          createdAt: now(),
          updatedAt: now(),
        };
        state.episodes.set(ep.id, ep);
        return clone(ep);
      },
      async update(id, patch) {
        const ep = must(state.episodes.get(id), "Epizoda");
        if (patch.number != null) {
          const taken = [...state.episodes.values()].some(
            (o) => o.id !== id && o.worldId === ep.worldId && o.number === patch.number,
          );
          if (taken) throw new Error(`Številka epizode ${patch.number} je v tem svetu že zasedena`);
        }
        const next = { ...ep, ...clone(patch), updatedAt: now() };
        state.episodes.set(id, next);
        return clone(next);
      },
    },
    inputs: {
      async get(episodeId) {
        return clone(state.inputs.get(episodeId) ?? null);
      },
      async upsert(input) {
        state.inputs.set(input.episodeId, clone(input));
        return clone(input);
      },
    },
    versions: {
      async list(episodeId) {
        return [...state.versions.values()]
          .filter((v) => v.episodeId === episodeId)
          .sort((a, b) => a.version - b.version)
          .map(clone);
      },
      async get(id) {
        return clone(state.versions.get(id) ?? null);
      },
      async create(v: NewVersion) {
        if (
          [...state.versions.values()].some(
            (o) => o.episodeId === v.episodeId && o.version === v.version,
          )
        ) {
          throw new Error("Verzija že obstaja");
        }
        const ver: EpisodeVersion = { ...clone(v), id: randomUUID(), createdAt: now() };
        state.versions.set(ver.id, ver);
        return clone(ver);
      },
    },
    comments: {
      async list(episodeId) {
        return [...state.comments.values()]
          .filter((c) => c.episodeId === episodeId)
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
          .map(clone);
      },
      async create(c: NewComment) {
        const com: EpisodeComment = {
          ...clone(c),
          status: c.status ?? "open",
          resolvedInVersion: null,
          id: randomUUID(),
          createdAt: now(),
        };
        state.comments.set(com.id, com);
        return clone(com);
      },
      async update(id, patch) {
        const c = must(state.comments.get(id), "Komentar");
        const next = { ...c, ...clone(patch) };
        state.comments.set(id, next);
        return clone(next);
      },
    },
    takes: {
      async list(episodeId) {
        return [...state.takes.values()]
          .filter((t) => t.episodeId === episodeId)
          .sort((a, b) => a.takeNo - b.takeNo)
          .map(clone);
      },
      async create(t: NewTake) {
        const take: RecordingTake = { ...clone(t), id: randomUUID(), createdAt: now() };
        state.takes.set(take.id, take);
        return clone(take);
      },
      async update(id, patch) {
        const t = must(state.takes.get(id), "Posnetek");
        const next = { ...t, ...clone(patch) };
        state.takes.set(id, next);
        return clone(next);
      },
    },
    aiUsage: {
      async record(u) {
        state.aiUsage.push({ ...u, createdAt: now() });
      },
      async sumForEpisode(episodeId) {
        return state.aiUsage
          .filter((u) => u.episodeId === episodeId)
          .reduce((s, u) => s + u.costEur, 0);
      },
    },
    audit: {
      async log(a) {
        state.audit.push({ ...a, at: now() });
      },
    },
  };
}

export function createMemoryStorage(state: State): FileStorage {
  const key = (b: Bucket, p: string) => `${b}/${p}`;
  return {
    async upload(bucket, path, data, contentType) {
      state.files.set(key(bucket, path), { data: data.slice(0), contentType });
    },
    async download(bucket, path) {
      const f = state.files.get(key(bucket, path));
      return f ? { data: f.data.slice(0), contentType: f.contentType } : null;
    },
    async signedUrl(bucket, path) {
      return `/api/admin/files?bucket=${encodeURIComponent(bucket)}&path=${encodeURIComponent(path)}`;
    },
    async remove(bucket, paths) {
      for (const p of paths) state.files.delete(key(bucket, p));
    },
  };
}

type Global = { __abkMemory?: State };

/** En pomnilniški svet na proces (Next ima več bundlov, zato globalThis). */
export function getMemoryState(narrators: string[]): State {
  const g = globalThis as Global;
  if (!g.__abkMemory) g.__abkMemory = createMemoryState({ narrators });
  return g.__abkMemory;
}
