import type { World, WorldInput } from "./worlds/types";
import type {
  Episode,
  EpisodeComment,
  EpisodeInput,
  EpisodeKind,
  EpisodeStatus,
  EpisodeVersion,
  RecordingTake,
} from "./episodes/types";
import type { AppSettings } from "./settings/types";

export type WorldPatch = Partial<WorldInput> & { coverPath?: string | null };

export type NewEpisode = {
  worldId: string;
  kind: EpisodeKind;
  title?: string;
  teaser?: string;
  status?: EpisodeStatus;
  createdBy: string | null;
};

export type EpisodePatch = Partial<
  Pick<
    Episode,
    | "number"
    | "kind"
    | "title"
    | "teaser"
    | "status"
    | "currentVersionId"
    | "approvedVersion"
    | "narrator"
    | "durationS"
    | "audioPath"
    | "summary"
    | "publishedAt"
  >
>;

export type NewVersion = Omit<EpisodeVersion, "id" | "createdAt">;
export type NewComment = Omit<
  EpisodeComment,
  "id" | "createdAt" | "status" | "resolvedInVersion"
> & {
  status?: EpisodeComment["status"];
};
export type CommentPatch = Partial<
  Pick<EpisodeComment, "status" | "resolvedInVersion" | "text" | "transcript">
>;
export type NewTake = Omit<RecordingTake, "id" | "createdAt">;
export type TakePatch = Partial<Pick<RecordingTake, "isCurrent" | "isStale">>;

export type AiUsage = {
  episodeId: string | null;
  step: string;
  provider: string;
  model: string;
  promptVersion: string | null;
  inputTokens: number;
  outputTokens: number;
  costEur: number;
  latencyMs: number | null;
};

export type EpisodeFilter = { worldId?: string; status?: EpisodeStatus };

/** Repository vmesniki (PRD v1 6.3): strani in servisi ne kličejo Supabase neposredno. */
export interface Repo {
  worlds: {
    list(): Promise<World[]>;
    get(id: string): Promise<World | null>;
    create(input: WorldInput): Promise<World>;
    update(id: string, patch: WorldPatch): Promise<World>;
  };
  settings: {
    get(): Promise<AppSettings>;
    update(patch: Partial<AppSettings>): Promise<AppSettings>;
  };
  episodes: {
    list(filter?: EpisodeFilter): Promise<Episode[]>;
    get(id: string): Promise<Episode | null>;
    create(e: NewEpisode): Promise<Episode>;
    update(id: string, patch: EpisodePatch): Promise<Episode>;
  };
  inputs: {
    get(episodeId: string): Promise<EpisodeInput | null>;
    upsert(input: EpisodeInput): Promise<EpisodeInput>;
  };
  versions: {
    list(episodeId: string): Promise<EpisodeVersion[]>;
    get(id: string): Promise<EpisodeVersion | null>;
    create(v: NewVersion): Promise<EpisodeVersion>;
  };
  comments: {
    list(episodeId: string): Promise<EpisodeComment[]>;
    create(c: NewComment): Promise<EpisodeComment>;
    update(id: string, patch: CommentPatch): Promise<EpisodeComment>;
  };
  takes: {
    list(episodeId: string): Promise<RecordingTake[]>;
    create(t: NewTake): Promise<RecordingTake>;
    update(id: string, patch: TakePatch): Promise<RecordingTake>;
  };
  aiUsage: {
    record(u: AiUsage): Promise<void>;
    sumForEpisode(episodeId: string): Promise<number>;
  };
  audit: {
    log(a: { adminId: string; action: string; entity: string; entityId?: string }): Promise<void>;
  };
}

export type Bucket = "episode-audio" | "takes" | "covers";

export interface FileStorage {
  upload(bucket: Bucket, path: string, data: ArrayBuffer, contentType: string): Promise<void>;
  download(
    bucket: Bucket,
    path: string,
  ): Promise<{ data: ArrayBuffer; contentType: string } | null>;
  signedUrl(bucket: Bucket, path: string, expiresInSeconds: number): Promise<string>;
  remove(bucket: Bucket, paths: string[]): Promise<void>;
}
