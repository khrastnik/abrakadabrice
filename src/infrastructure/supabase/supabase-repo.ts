import type { SupabaseClient } from "@supabase/supabase-js";
import type { Bucket, FileStorage, Repo, WorldPatch, EpisodePatch } from "@/modules/repo";
import type { World, WorldInput } from "@/modules/worlds/types";
import type {
  Episode,
  EpisodeComment,
  EpisodeInput,
  EpisodeVersion,
  RecordingTake,
} from "@/modules/episodes/types";
import { DEFAULT_SETTINGS, type AppSettings } from "@/modules/settings/types";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;
type Db = SupabaseClient<any, "public", any>;

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

function checkMaybe<T>(res: { data: T | null; error: { message: string } | null }): T | null {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

const toWorld = (r: Row): World => ({
  id: r.id,
  slug: r.slug,
  name: r.name,
  description: r.description,
  status: r.status,
  setting: r.setting,
  hero: r.hero ?? { name: "", kind: "", trait: "" },
  characters: r.characters ?? [],
  places: r.places ?? [],
  ritual: r.ritual,
  aiRules: r.ai_rules,
  forbidden: r.forbidden ?? [],
  narrators: r.narrators ?? [],
  coverPath: r.cover_path,
  version: r.version,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

function worldRow(p: WorldPatch | WorldInput): Row {
  const r: Row = {};
  const map: [keyof WorldPatch, string][] = [
    ["slug", "slug"],
    ["name", "name"],
    ["description", "description"],
    ["status", "status"],
    ["setting", "setting"],
    ["hero", "hero"],
    ["characters", "characters"],
    ["places", "places"],
    ["ritual", "ritual"],
    ["aiRules", "ai_rules"],
    ["forbidden", "forbidden"],
    ["narrators", "narrators"],
    ["coverPath", "cover_path"],
  ];
  for (const [k, col] of map) if ((p as Row)[k] !== undefined) r[col] = (p as Row)[k];
  return r;
}

const toEpisode = (r: Row): Episode => ({
  id: r.id,
  worldId: r.world_template_id,
  number: r.number,
  kind: r.kind,
  title: r.title,
  teaser: r.teaser,
  status: r.status,
  currentVersionId: r.current_version_id,
  approvedVersion: r.approved_version,
  narrator: r.narrator,
  durationS: num(r.duration_s),
  audioPath: r.audio_path,
  summary: r.summary,
  publishedAt: r.published_at,
  createdBy: r.created_by,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

function episodeRow(p: EpisodePatch): Row {
  const map: Record<string, string> = {
    number: "number",
    kind: "kind",
    title: "title",
    teaser: "teaser",
    status: "status",
    currentVersionId: "current_version_id",
    approvedVersion: "approved_version",
    narrator: "narrator",
    durationS: "duration_s",
    audioPath: "audio_path",
    summary: "summary",
    publishedAt: "published_at",
  };
  const r: Row = {};
  for (const [k, v] of Object.entries(p)) if (v !== undefined && map[k]) r[map[k]] = v;
  return r;
}

const toInput = (r: Row): EpisodeInput => ({
  episodeId: r.episode_id,
  keywords: r.keywords ?? [],
  outline: r.outline,
  dictationTranscript: r.dictation_transcript,
  aiNote: r.ai_note,
  targetSeconds: r.target_seconds,
});

const toVersion = (r: Row): EpisodeVersion => ({
  id: r.id,
  episodeId: r.episode_id,
  version: r.version,
  title: r.title,
  teaser: r.teaser,
  sections: r.sections,
  source: r.source,
  instruction: r.instruction,
  checkerResult: r.checker_result,
  promptVersion: r.prompt_version,
  createdBy: r.created_by,
  createdAt: r.created_at,
});

const toComment = (r: Row): EpisodeComment => ({
  id: r.id,
  episodeId: r.episode_id,
  version: r.version,
  sectionKey: r.section_key,
  quote: r.quote,
  kind: r.kind,
  text: r.text,
  audioPath: r.audio_path,
  transcript: r.transcript,
  status: r.status,
  resolvedInVersion: r.resolved_in_version,
  authorId: r.author_id,
  createdAt: r.created_at,
});

const toTake = (r: Row): RecordingTake => ({
  id: r.id,
  episodeId: r.episode_id,
  version: r.version,
  sectionKey: r.section_key,
  takeNo: r.take_no,
  audioPath: r.audio_path,
  durationS: Number(r.duration_s),
  peakDb: num(r.peak_db),
  noiseDb: num(r.noise_db),
  speechDb: num(r.speech_db),
  snrDb: num(r.snr_db),
  isCurrent: r.is_current,
  isStale: r.is_stale,
  createdAt: r.created_at,
});

const SETTING_KEYS: Record<keyof AppSettings, string> = {
  narrators: "narrators",
  defaultDeliveryTime: "default_delivery_time",
  betaMode: "beta_mode",
  betaIgnoreTrial: "beta_ignore_trial",
  teleprompterWpm: "teleprompter_wpm",
  minWorldStock: "min_world_stock",
  simAllowedPhones: "sim_allowed_phones",
};

export function createSupabaseRepo(db: Db): Repo {
  return {
    worlds: {
      async list() {
        return check(await db.from("world_templates").select("*").order("name")).map(toWorld);
      },
      async get(id) {
        const r = checkMaybe(
          await db.from("world_templates").select("*").eq("id", id).maybeSingle(),
        );
        return r ? toWorld(r) : null;
      },
      async create(input) {
        return toWorld(
          check(await db.from("world_templates").insert(worldRow(input)).select().single()),
        );
      },
      async update(id, patch) {
        return toWorld(
          check(
            await db.from("world_templates").update(worldRow(patch)).eq("id", id).select().single(),
          ),
        );
      },
    },
    settings: {
      async get() {
        const rows = check(await db.from("app_settings").select("key, value")) as Row[];
        const s: Row = { ...DEFAULT_SETTINGS };
        for (const [k, col] of Object.entries(SETTING_KEYS)) {
          const row = rows.find((r) => r.key === col);
          if (row) s[k] = row.value;
        }
        return s as AppSettings;
      },
      async update(patch) {
        const rows = Object.entries(patch)
          .filter(([k, v]) => v !== undefined && k in SETTING_KEYS)
          .map(([k, v]) => ({ key: SETTING_KEYS[k as keyof AppSettings], value: v }));
        if (rows.length) check(await db.from("app_settings").upsert(rows));
        return this.get();
      },
    },
    episodes: {
      async list(filter = {}) {
        let q = db.from("episodes").select("*").order("created_at", { ascending: false });
        if (filter.worldId) q = q.eq("world_template_id", filter.worldId);
        if (filter.status) q = q.eq("status", filter.status);
        return check(await q).map(toEpisode);
      },
      async get(id) {
        const r = checkMaybe(await db.from("episodes").select("*").eq("id", id).maybeSingle());
        return r ? toEpisode(r) : null;
      },
      async create(e) {
        return toEpisode(
          check(
            await db
              .from("episodes")
              .insert({
                world_template_id: e.worldId,
                kind: e.kind,
                title: e.title ?? "",
                teaser: e.teaser ?? "",
                status: e.status ?? "draft",
                created_by: e.createdBy,
              })
              .select()
              .single(),
          ),
        );
      },
      async update(id, patch) {
        const res = await db
          .from("episodes")
          .update(episodeRow(patch))
          .eq("id", id)
          .select()
          .single();
        if (res.error?.message.includes("episodes_world_number_uq")) {
          throw new Error(`Številka epizode ${patch.number} je v tem svetu že zasedena`);
        }
        return toEpisode(check(res));
      },
    },
    inputs: {
      async get(episodeId) {
        const r = check(
          await db.from("episode_inputs").select("*").eq("episode_id", episodeId).maybeSingle(),
        );
        return r ? toInput(r) : null;
      },
      async upsert(i) {
        return toInput(
          check(
            await db
              .from("episode_inputs")
              .upsert({
                episode_id: i.episodeId,
                keywords: i.keywords,
                outline: i.outline,
                dictation_transcript: i.dictationTranscript,
                ai_note: i.aiNote,
                target_seconds: i.targetSeconds,
              })
              .select()
              .single(),
          ),
        );
      },
    },
    versions: {
      async list(episodeId) {
        return check(
          await db
            .from("episode_versions")
            .select("*")
            .eq("episode_id", episodeId)
            .order("version"),
        ).map(toVersion);
      },
      async get(id) {
        const r = checkMaybe(
          await db.from("episode_versions").select("*").eq("id", id).maybeSingle(),
        );
        return r ? toVersion(r) : null;
      },
      async create(v) {
        return toVersion(
          check(
            await db
              .from("episode_versions")
              .insert({
                episode_id: v.episodeId,
                version: v.version,
                title: v.title,
                teaser: v.teaser,
                sections: v.sections,
                source: v.source,
                instruction: v.instruction,
                checker_result: v.checkerResult,
                prompt_version: v.promptVersion,
                created_by: v.createdBy,
              })
              .select()
              .single(),
          ),
        );
      },
    },
    comments: {
      async list(episodeId) {
        return check(
          await db
            .from("episode_comments")
            .select("*")
            .eq("episode_id", episodeId)
            .order("created_at"),
        ).map(toComment);
      },
      async create(c) {
        return toComment(
          check(
            await db
              .from("episode_comments")
              .insert({
                episode_id: c.episodeId,
                version: c.version,
                section_key: c.sectionKey,
                quote: c.quote,
                kind: c.kind,
                text: c.text,
                audio_path: c.audioPath,
                transcript: c.transcript,
                status: c.status ?? "open",
                author_id: c.authorId,
              })
              .select()
              .single(),
          ),
        );
      },
      async update(id, patch) {
        const row: Row = {};
        if (patch.status !== undefined) {
          row.status = patch.status;
          row.resolved_at = patch.status === "resolved" ? new Date().toISOString() : null;
        }
        if (patch.resolvedInVersion !== undefined)
          row.resolved_in_version = patch.resolvedInVersion;
        if (patch.text !== undefined) row.text = patch.text;
        if (patch.transcript !== undefined) row.transcript = patch.transcript;
        return toComment(
          check(await db.from("episode_comments").update(row).eq("id", id).select().single()),
        );
      },
    },
    takes: {
      async list(episodeId) {
        return check(
          await db.from("recording_takes").select("*").eq("episode_id", episodeId).order("take_no"),
        ).map(toTake);
      },
      async create(t) {
        return toTake(
          check(
            await db
              .from("recording_takes")
              .insert({
                episode_id: t.episodeId,
                version: t.version,
                section_key: t.sectionKey,
                take_no: t.takeNo,
                audio_path: t.audioPath,
                duration_s: t.durationS,
                peak_db: t.peakDb,
                noise_db: t.noiseDb,
                speech_db: t.speechDb,
                snr_db: t.snrDb,
                is_current: t.isCurrent,
                is_stale: t.isStale,
              })
              .select()
              .single(),
          ),
        );
      },
      async update(id, patch) {
        const row: Row = {};
        if (patch.isCurrent !== undefined) row.is_current = patch.isCurrent;
        if (patch.isStale !== undefined) row.is_stale = patch.isStale;
        return toTake(
          check(await db.from("recording_takes").update(row).eq("id", id).select().single()),
        );
      },
    },
    aiUsage: {
      async record(u) {
        check(
          await db.from("ai_usage").insert({
            episode_id: u.episodeId,
            step: u.step,
            provider: u.provider,
            model: u.model,
            prompt_version: u.promptVersion,
            input_tokens: u.inputTokens,
            output_tokens: u.outputTokens,
            cost_eur: u.costEur,
            latency_ms: u.latencyMs,
          }),
        );
      },
      async sumForEpisode(episodeId) {
        const rows = check(
          await db.from("ai_usage").select("cost_eur").eq("episode_id", episodeId),
        ) as Row[];
        return rows.reduce((s, r) => s + Number(r.cost_eur), 0);
      },
    },
    audit: {
      async log(a) {
        check(
          await db.from("admin_audit_log").insert({
            admin_id: a.adminId,
            action: a.action,
            entity: a.entity,
            entity_id: a.entityId ?? null,
          }),
        );
      },
    },
  };
}

export function createSupabaseStorage(db: Db): FileStorage {
  return {
    async upload(bucket: Bucket, path, data, contentType) {
      const { error } = await db.storage
        .from(bucket)
        .upload(path, data, { contentType, upsert: true });
      if (error) throw new Error(error.message);
    },
    async download(bucket, path) {
      const { data, error } = await db.storage.from(bucket).download(path);
      if (error || !data) return null;
      return {
        data: await data.arrayBuffer(),
        contentType: data.type || "application/octet-stream",
      };
    },
    async signedUrl(bucket, path, expiresInSeconds) {
      const { data, error } = await db.storage.from(bucket).createSignedUrl(path, expiresInSeconds);
      if (error || !data) throw new Error(error?.message ?? "Podpisan URL ni uspel");
      return data.signedUrl;
    },
    async remove(bucket, paths) {
      if (!paths.length) return;
      const { error } = await db.storage.from(bucket).remove(paths);
      if (error) throw new Error(error.message);
    },
  };
}
