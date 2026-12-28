import type { SupabaseClient } from "@supabase/supabase-js";
import type { FamilyRepo } from "@/modules/families/repo";
import type {
  Child,
  Consent,
  Conversation,
  Message,
  Parent,
  PlayerToken,
  PushSubscriptionRow,
  Schedule,
  Story,
  WebNotice,
} from "@/modules/families/types";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;
type Db = SupabaseClient<any, "public", any>;

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}
function maybe<T>(res: { data: T | null; error: { message: string } | null }): T | null {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

const toParent = (r: Row): Parent => ({
  id: r.id,
  phoneE164: r.phone_e164,
  phoneHash: r.phone_hash,
  displayName: r.display_name,
  timezone: r.timezone,
  status: r.status,
  source: r.source,
  trialEndsAt: r.trial_ends_at,
  stoppedAt: r.stopped_at,
  createdAt: r.created_at,
});
const parentRow = (p: Partial<Parent>): Row => {
  const m: Record<string, string> = {
    phoneE164: "phone_e164",
    phoneHash: "phone_hash",
    displayName: "display_name",
    timezone: "timezone",
    status: "status",
    source: "source",
    trialEndsAt: "trial_ends_at",
    stoppedAt: "stopped_at",
  };
  const r: Row = {};
  for (const [k, v] of Object.entries(p)) if (v !== undefined && m[k]) r[m[k]] = v;
  return r;
};

const toChild = (r: Row): Child => ({
  id: r.id,
  parentId: r.parent_id,
  nickname: r.nickname,
  position: r.position,
  isActive: r.is_active,
  currentWorldId: r.current_world_id,
  createdAt: r.created_at,
});
const childRow = (c: Partial<Child>): Row => {
  const m: Record<string, string> = {
    parentId: "parent_id",
    nickname: "nickname",
    position: "position",
    isActive: "is_active",
    currentWorldId: "current_world_id",
  };
  const r: Row = {};
  for (const [k, v] of Object.entries(c)) if (v !== undefined && m[k]) r[m[k]] = v;
  return r;
};

const toSchedule = (r: Row): Schedule => ({
  id: r.id,
  parentId: r.parent_id,
  childId: r.child_id,
  localTime: String(r.local_time).slice(0, 5),
  timezone: r.timezone,
  isActive: r.is_active,
  pausedUntil: r.paused_until,
});

const toConversation = (r: Row): Conversation => ({
  parentId: r.parent_id,
  state: r.state,
  childId: r.child_id,
  stepVersion: r.step_version,
  errorCount: r.error_count,
  context: r.context ?? {},
  updatedAt: r.updated_at,
});

const toConsent = (r: Row): Consent => ({
  id: r.id,
  parentId: r.parent_id,
  phoneHash: r.phone_hash,
  granted: r.granted,
  consentText: r.consent_text,
  consentVersion: r.consent_version,
  source: r.source,
  wamid: r.wamid,
  createdAt: r.created_at,
  revokedAt: r.revoked_at,
});

const toStory = (r: Row): Story => ({
  id: r.id,
  parentId: r.parent_id,
  childId: r.child_id,
  episodeId: r.episode_id,
  deliveryDate: r.delivery_date,
  scheduledFor: new Date(r.scheduled_for).toISOString(),
  kind: r.kind,
  isRepeat: r.is_repeat,
  status: r.status,
  attempts: r.attempts ?? 0,
  lastError: r.last_error ?? null,
  nextAttemptAt: r.next_attempt_at ? new Date(r.next_attempt_at).toISOString() : null,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const toToken = (r: Row): PlayerToken => ({
  id: r.id,
  tokenHash: r.token_hash,
  parentId: r.parent_id,
  storyId: r.story_id,
  childId: r.child_id,
  episodeId: r.episode_id,
  isTest: r.is_test,
  expiresAt: r.expires_at,
  lastUsedAt: r.last_used_at,
});

const toMessage = (r: Row): Message => ({
  id: r.id,
  parentId: r.parent_id,
  direction: r.direction,
  type: r.type,
  templateName: r.template_name,
  providerMessageId: r.provider_message_id,
  status: r.status,
  body: r.body,
  payload: r.payload,
  createdAt: new Date(r.created_at).toISOString(),
});

const toPush = (r: Row): PushSubscriptionRow => ({
  id: r.id,
  parentId: r.parent_id,
  endpoint: r.endpoint,
  p256dh: r.p256dh,
  auth: r.auth,
  createdAt: r.created_at,
});

const PAGE = 1000;

const toNotice = (r: Row): WebNotice => ({
  parentId: r.parent_id,
  date: r.notice_date,
  status: r.status,
  attempts: r.attempts,
  nextAttemptAt: r.next_attempt_at ? new Date(r.next_attempt_at).toISOString() : null,
  lastError: r.last_error,
});

export function createSupabaseFamilyRepo(db: Db): FamilyRepo {
  return {
    parents: {
      async list() {
        return check(
          await db.from("parents").select("*").order("created_at", { ascending: false }),
        ).map(toParent);
      },
      async get(id) {
        const r = maybe(await db.from("parents").select("*").eq("id", id).maybeSingle());
        return r ? toParent(r) : null;
      },
      async getByPhone(phone) {
        const r = maybe(await db.from("parents").select("*").eq("phone_e164", phone).maybeSingle());
        return r ? toParent(r) : null;
      },
      async create(p) {
        return toParent(check(await db.from("parents").insert(parentRow(p)).select().single()));
      },
      async update(id, patch) {
        return toParent(
          check(await db.from("parents").update(parentRow(patch)).eq("id", id).select().single()),
        );
      },
      async remove(id) {
        check(await db.from("parents").delete().eq("id", id));
      },
    },
    children: {
      async list(parentId) {
        return check(
          await db.from("children").select("*").eq("parent_id", parentId).order("position"),
        ).map(toChild);
      },
      async listActive() {
        return check(await db.from("children").select("*").eq("is_active", true)).map(toChild);
      },
      async get(id) {
        const r = maybe(await db.from("children").select("*").eq("id", id).maybeSingle());
        return r ? toChild(r) : null;
      },
      async create(c) {
        return toChild(check(await db.from("children").insert(childRow(c)).select().single()));
      },
      async update(id, patch) {
        return toChild(
          check(await db.from("children").update(childRow(patch)).eq("id", id).select().single()),
        );
      },
    },
    schedules: {
      async getByChild(childId) {
        const r = maybe(
          await db.from("delivery_schedules").select("*").eq("child_id", childId).maybeSingle(),
        );
        return r ? toSchedule(r) : null;
      },
      async upsert(x) {
        return toSchedule(
          check(
            await db
              .from("delivery_schedules")
              .upsert(
                {
                  parent_id: x.parentId,
                  child_id: x.childId,
                  local_time: x.localTime,
                  timezone: x.timezone,
                  is_active: x.isActive,
                  paused_until: x.pausedUntil,
                },
                { onConflict: "child_id" },
              )
              .select()
              .single(),
          ),
        );
      },
    },
    conversations: {
      async get(parentId) {
        const r = maybe(
          await db.from("conversation_state").select("*").eq("parent_id", parentId).maybeSingle(),
        );
        return r ? toConversation(r) : null;
      },
      async save(c) {
        return toConversation(
          check(
            await db
              .from("conversation_state")
              .upsert({
                parent_id: c.parentId,
                state: c.state,
                child_id: c.childId,
                step_version: c.stepVersion,
                error_count: c.errorCount,
                context: c.context,
              })
              .select()
              .single(),
          ),
        );
      },
    },
    consents: {
      async create(c) {
        return toConsent(
          check(
            await db
              .from("consent_logs")
              .insert({
                parent_id: c.parentId,
                phone_hash: c.phoneHash,
                granted: c.granted,
                consent_text: c.consentText,
                consent_version: c.consentVersion,
                source: c.source,
                wamid: c.wamid,
              })
              .select()
              .single(),
          ),
        );
      },
      async list(parentId) {
        return check(
          await db.from("consent_logs").select("*").eq("parent_id", parentId).order("created_at"),
        ).map(toConsent);
      },
      async revokeAll(parentId) {
        check(
          await db
            .from("consent_logs")
            .update({ revoked_at: new Date().toISOString() })
            .eq("parent_id", parentId)
            .is("revoked_at", null),
        );
      },
    },
    progress: {
      async get(childId, worldId) {
        const r: Row | null = maybe(
          await db
            .from("child_progress")
            .select("*")
            .eq("child_id", childId)
            .eq("world_template_id", worldId)
            .maybeSingle(),
        );
        return r
          ? {
              childId: r.child_id,
              worldId: r.world_template_id,
              nextNumber: r.next_number,
              lastEpisodeId: r.last_episode_id,
            }
          : null;
      },
      async save(p) {
        check(
          await db.from("child_progress").upsert({
            child_id: p.childId,
            world_template_id: p.worldId,
            next_number: p.nextNumber,
            last_episode_id: p.lastEpisodeId,
          }),
        );
        return p;
      },
    },
    stories: {
      async get(id) {
        const r = maybe(await db.from("stories").select("*").eq("id", id).maybeSingle());
        return r ? toStory(r) : null;
      },
      async getByChildDate(childId, date) {
        const r = maybe(
          await db
            .from("stories")
            .select("*")
            .eq("child_id", childId)
            .eq("delivery_date", date)
            .maybeSingle(),
        );
        return r ? toStory(r) : null;
      },
      async list(f) {
        let q = db.from("stories").select("*").order("scheduled_for");
        if (f.date) q = q.eq("delivery_date", f.date);
        if (f.parentId) q = q.eq("parent_id", f.parentId);
        if (f.childId) q = q.eq("child_id", f.childId);
        if (f.status) q = q.eq("status", f.status);
        return check(await q).map(toStory);
      },
      async create(x) {
        return toStory(
          check(
            await db
              .from("stories")
              .insert({
                parent_id: x.parentId,
                child_id: x.childId,
                episode_id: x.episodeId,
                delivery_date: x.deliveryDate,
                scheduled_for: x.scheduledFor,
                kind: x.kind,
                is_repeat: x.isRepeat,
                status: x.status,
              })
              .select()
              .single(),
          ),
        );
      },
      async update(id, patch) {
        const r: Row = {};
        if (patch.episodeId !== undefined) r.episode_id = patch.episodeId;
        if (patch.scheduledFor !== undefined) r.scheduled_for = patch.scheduledFor;
        if (patch.status !== undefined) r.status = patch.status;
        if (patch.attempts !== undefined) r.attempts = patch.attempts;
        if (patch.lastError !== undefined) r.last_error = patch.lastError;
        if (patch.nextAttemptAt !== undefined) r.next_attempt_at = patch.nextAttemptAt;
        if (patch.isRepeat !== undefined) r.is_repeat = patch.isRepeat;
        if (patch.kind !== undefined) r.kind = patch.kind;
        return toStory(check(await db.from("stories").update(r).eq("id", id).select().single()));
      },
    },
    tokens: {
      async create(t) {
        return toToken(
          check(
            await db
              .from("player_tokens")
              .insert({
                token_hash: t.tokenHash,
                parent_id: t.parentId,
                story_id: t.storyId,
                child_id: t.childId,
                episode_id: t.episodeId,
                is_test: t.isTest,
                expires_at: t.expiresAt,
              })
              .select()
              .single(),
          ),
        );
      },
      async getByHash(hash) {
        const r = maybe(
          await db.from("player_tokens").select("*").eq("token_hash", hash).maybeSingle(),
        );
        return r ? toToken(r) : null;
      },
      async touch(id) {
        check(
          await db
            .from("player_tokens")
            .update({ last_used_at: new Date().toISOString() })
            .eq("id", id),
        );
      },
    },
    messages: {
      async create(m) {
        return toMessage(
          check(
            await db
              .from("message_events")
              .insert({
                parent_id: m.parentId,
                direction: m.direction,
                type: m.type,
                template_name: m.templateName,
                provider_message_id: m.providerMessageId,
                status: m.status,
                body: m.body,
                payload: m.payload,
              })
              .select()
              .single(),
          ),
        );
      },
      async list(parentId, since) {
        let q = db.from("message_events").select("*").eq("parent_id", parentId).order("created_at");
        if (since) q = q.gt("created_at", since);
        return check(await q).map(toMessage);
      },
      async getByProviderId(id) {
        const r = maybe(
          await db.from("message_events").select("*").eq("provider_message_id", id).maybeSingle(),
        );
        return r ? toMessage(r) : null;
      },
      async updateStatus(id, status, errorCode) {
        check(
          await db
            .from("message_events")
            .update({ status, error_code: errorCode ?? null })
            .eq("provider_message_id", id)
            .select("id"),
        );
      },
      async setUnsent(id, unsent) {
        const row: Row | null = maybe(
          await db
            .from("message_events")
            .select("payload")
            .eq("provider_message_id", id)
            .maybeSingle(),
        );
        if (!row) return;
        check(
          await db
            .from("message_events")
            .update({ payload: { ...row.payload, unsent: unsent ?? undefined } })
            .eq("provider_message_id", id)
            .select("id"),
        );
      },
    },
    listen: {
      async create(e) {
        check(
          await db.from("listen_events").insert({
            story_id: e.storyId,
            token_id: e.tokenId,
            parent_id: e.parentId,
            event: e.event,
            position_s: e.positionS,
          }),
        );
      },
    },
    feedback: {
      async create(f) {
        check(
          await db.from("feedback").insert({
            parent_id: f.parentId,
            child_id: f.childId,
            story_id: f.storyId,
            episode_id: f.episodeId,
            source: f.source,
            rating: f.rating,
            reasons: f.reasons,
            text: f.text,
          }),
        );
      },
    },
    push: {
      async list() {
        // Baza vrne največ 1000 vrstic naenkrat; brez strani bi naprave nad to mejo ostale brez obvestil.
        const rows: Row[] = [];
        for (;;) {
          const page: Row[] = check(
            await db
              .from("push_subscriptions")
              .select("*")
              .order("created_at")
              .order("id")
              .range(rows.length, rows.length + PAGE - 1),
          );
          rows.push(...page);
          if (page.length < PAGE) return rows.map(toPush);
        }
      },
      async save(x) {
        const old: Row | null = maybe(
          await db.from("push_subscriptions").select("*").eq("endpoint", x.endpoint).maybeSingle(),
        );
        const row: Row = check(
          await db
            .from("push_subscriptions")
            .upsert(
              { parent_id: x.parentId, endpoint: x.endpoint, p256dh: x.p256dh, auth: x.auth },
              { onConflict: "endpoint" },
            )
            .select()
            .single(),
        );
        return { row: toPush(row), created: old?.parent_id !== x.parentId };
      },
      async remove(endpoint) {
        check(await db.from("push_subscriptions").delete().eq("endpoint", endpoint));
      },
    },
    notices: {
      async get(parentId, date) {
        const r = maybe(
          await db
            .from("web_notices")
            .select("*")
            .eq("parent_id", parentId)
            .eq("notice_date", date)
            .maybeSingle(),
        );
        return r ? toNotice(r) : null;
      },
      async claim(parentId, date, status, nextAttemptAt) {
        const rows = check(
          await db
            .from("web_notices")
            .upsert(
              {
                parent_id: parentId,
                notice_date: date,
                status,
                next_attempt_at: nextAttemptAt ?? null,
              },
              { onConflict: "parent_id,notice_date", ignoreDuplicates: true },
            )
            .select(),
        );
        return rows.length > 0;
      },
      async update(parentId, date, patch) {
        const row: Row = {};
        if (patch.status !== undefined) row.status = patch.status;
        if (patch.attempts !== undefined) row.attempts = patch.attempts;
        if (patch.nextAttemptAt !== undefined) row.next_attempt_at = patch.nextAttemptAt;
        if (patch.lastError !== undefined) row.last_error = patch.lastError;
        check(
          await db
            .from("web_notices")
            .update(row)
            .eq("parent_id", parentId)
            .eq("notice_date", date),
        );
      },
    },
    serverKeys: {
      async getOrCreate<T>(name: string, make: () => T) {
        const read = async (): Promise<Row | null> =>
          maybe(await db.from("server_keys").select("*").eq("name", name).maybeSingle());
        const found = await read();
        if (found) return found.value as T;
        check(
          await db
            .from("server_keys")
            .upsert({ name, value: make() }, { onConflict: "name", ignoreDuplicates: true }),
        );
        // Drugačna poizvedba kot zgoraj: React med izrisom strani enak GET vrne iz pomnilnika.
        const row: Row = check(
          await db.from("server_keys").select("name, value").eq("name", name).single(),
        );
        return row.value as T;
      },
    },
  };
}
