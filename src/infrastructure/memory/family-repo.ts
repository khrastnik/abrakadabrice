import { randomUUID } from "node:crypto";
import type { FamilyRepo } from "@/modules/families/repo";
import type {
  Child,
  Consent,
  Conversation,
  Message,
  Parent,
  PlayerToken,
  Progress,
  PushSubscriptionRow,
  Schedule,
  Story,
  WebNotice,
} from "@/modules/families/types";

type FamilyState = {
  parents: Map<string, Parent>;
  children: Map<string, Child>;
  schedules: Map<string, Schedule>;
  conversations: Map<string, Conversation>;
  consents: Map<string, Consent>;
  progress: Map<string, Progress>;
  stories: Map<string, Story>;
  tokens: Map<string, PlayerToken>;
  messages: Message[];
  listen: unknown[];
  feedback: unknown[];
  push: Map<string, PushSubscriptionRow>;
  notices: Map<string, WebNotice>;
  serverKeys: Map<string, unknown>;
};

const now = () => new Date().toISOString();
const clone = <T>(v: T): T => structuredClone(v);
let lastMs = 0;
/** Strogo naraščajoč čas, da je vrstni red sporočil stabilen tudi v isti milisekundi. */
const stamp = () => {
  lastMs = Math.max(Date.now(), lastMs + 1);
  return new Date(lastMs).toISOString();
};

/** Stanje je shranjeno na objektu memory repozitorija (skupno vsem bundlom prek globalThis). */
function stateFor(owner: object): FamilyState {
  const o = owner as { __families?: FamilyState };
  let s = o.__families;
  if (!s) {
    s = {
      parents: new Map(),
      children: new Map(),
      schedules: new Map(),
      conversations: new Map(),
      consents: new Map(),
      progress: new Map(),
      stories: new Map(),
      tokens: new Map(),
      messages: [],
      listen: [],
      feedback: [],
      push: new Map(),
      notices: new Map(),
      serverKeys: new Map(),
    };
    o.__families = s;
  }
  return s;
}

function must<T>(v: T | undefined, what: string): T {
  if (!v) throw new Error(`${what} ne obstaja`);
  return v;
}

/** Pomnilniška implementacija; `owner` je stanje memory repozitorija (isti proces, isti podatki). */
export function createMemoryFamilyRepo(owner: object): FamilyRepo {
  const s = stateFor(owner);
  return {
    parents: {
      async list() {
        return [...s.parents.values()]
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map(clone);
      },
      async get(id) {
        return clone(s.parents.get(id) ?? null);
      },
      async getByPhone(phone) {
        return clone([...s.parents.values()].find((p) => p.phoneE164 === phone) ?? null);
      },
      async create(p) {
        if (p.phoneE164 && [...s.parents.values()].some((x) => x.phoneE164 === p.phoneE164)) {
          throw new Error("duplicate key value violates unique constraint parents_phone_e164_key");
        }
        const parent: Parent = { ...clone(p), id: randomUUID(), createdAt: now() };
        s.parents.set(parent.id, parent);
        return clone(parent);
      },
      async update(id, patch) {
        const next = { ...must(s.parents.get(id), "Starš"), ...clone(patch) };
        s.parents.set(id, next);
        return clone(next);
      },
      async remove(id) {
        s.parents.delete(id);
        for (const [k, c] of s.children) if (c.parentId === id) s.children.delete(k);
        for (const [k, x] of s.schedules) if (x.parentId === id) s.schedules.delete(k);
        s.conversations.delete(id);
        for (const [k, x] of s.stories) if (x.parentId === id) s.stories.delete(k);
        for (const [k, x] of s.tokens) if (x.parentId === id) s.tokens.delete(k);
        for (const [k, x] of s.push) if (x.parentId === id) s.push.delete(k);
        for (const [k, x] of s.notices) if (x.parentId === id) s.notices.delete(k);
        s.messages = s.messages.filter((m) => m.parentId !== id);
        for (const c of s.consents.values()) if (c.parentId === id) c.parentId = null;
      },
    },
    children: {
      async list(parentId) {
        return [...s.children.values()]
          .filter((c) => c.parentId === parentId)
          .sort((a, b) => a.position - b.position)
          .map(clone);
      },
      async listActive() {
        return [...s.children.values()].filter((c) => c.isActive).map(clone);
      },
      async get(id) {
        return clone(s.children.get(id) ?? null);
      },
      async create(c) {
        const child: Child = { ...clone(c), id: randomUUID(), createdAt: now() };
        s.children.set(child.id, child);
        return clone(child);
      },
      async update(id, patch) {
        const next = { ...must(s.children.get(id), "Otrok"), ...clone(patch) };
        s.children.set(id, next);
        return clone(next);
      },
    },
    schedules: {
      async getByChild(childId) {
        return clone([...s.schedules.values()].find((x) => x.childId === childId) ?? null);
      },
      async upsert(x) {
        const existing = [...s.schedules.values()].find((y) => y.childId === x.childId);
        const next: Schedule = { ...clone(x), id: existing?.id ?? randomUUID() };
        s.schedules.set(next.id, next);
        return clone(next);
      },
    },
    conversations: {
      async get(parentId) {
        return clone(s.conversations.get(parentId) ?? null);
      },
      async save(c) {
        const next: Conversation = { ...clone(c), updatedAt: now() };
        s.conversations.set(c.parentId, next);
        return clone(next);
      },
    },
    consents: {
      async create(c) {
        const consent: Consent = {
          ...clone(c),
          id: randomUUID(),
          createdAt: now(),
          revokedAt: null,
        };
        s.consents.set(consent.id, consent);
        return clone(consent);
      },
      async list(parentId) {
        return [...s.consents.values()].filter((c) => c.parentId === parentId).map(clone);
      },
      async revokeAll(parentId) {
        for (const c of s.consents.values()) {
          if (c.parentId === parentId && !c.revokedAt) c.revokedAt = now();
        }
      },
    },
    progress: {
      async get(childId, worldId) {
        return clone(s.progress.get(`${childId}:${worldId}`) ?? null);
      },
      async save(p) {
        s.progress.set(`${p.childId}:${p.worldId}`, clone(p));
        return clone(p);
      },
    },
    stories: {
      async get(id) {
        return clone(s.stories.get(id) ?? null);
      },
      async getByChildDate(childId, date) {
        return clone(
          [...s.stories.values()].find((x) => x.childId === childId && x.deliveryDate === date) ??
            null,
        );
      },
      async list(f) {
        return [...s.stories.values()]
          .filter(
            (x) =>
              (!f.date || x.deliveryDate === f.date) &&
              (!f.parentId || x.parentId === f.parentId) &&
              (!f.childId || x.childId === f.childId) &&
              (!f.status || x.status === f.status),
          )
          .sort((a, b) => a.scheduledFor.localeCompare(b.scheduledFor))
          .map(clone);
      },
      async create(x) {
        if (
          [...s.stories.values()].some(
            (y) => y.childId === x.childId && y.deliveryDate === x.deliveryDate,
          )
        ) {
          throw new Error(
            "duplicate key value violates unique constraint stories_child_id_delivery_date_key",
          );
        }
        const story: Story = { ...clone(x), id: randomUUID(), createdAt: now(), updatedAt: now() };
        s.stories.set(story.id, story);
        return clone(story);
      },
      async update(id, patch) {
        const next = { ...must(s.stories.get(id), "Dostava"), ...clone(patch), updatedAt: now() };
        s.stories.set(id, next);
        return clone(next);
      },
    },
    tokens: {
      async create(t) {
        const token: PlayerToken = { ...clone(t), id: randomUUID(), lastUsedAt: null };
        s.tokens.set(token.id, token);
        return clone(token);
      },
      async getByHash(hash) {
        return clone([...s.tokens.values()].find((t) => t.tokenHash === hash) ?? null);
      },
      async touch(id) {
        const t = s.tokens.get(id);
        if (t) t.lastUsedAt = now();
      },
    },
    messages: {
      async create(m) {
        if (
          m.providerMessageId &&
          s.messages.some((x) => x.providerMessageId === m.providerMessageId)
        ) {
          throw new Error(
            "duplicate key value violates unique constraint message_events_provider_message_id_key",
          );
        }
        const msg: Message = { ...clone(m), id: randomUUID(), createdAt: stamp() };
        s.messages.push(msg);
        return clone(msg);
      },
      async list(parentId, since) {
        return s.messages
          .filter((m) => m.parentId === parentId && (!since || m.createdAt > since))
          .map(clone);
      },
      async getByProviderId(id) {
        return clone(s.messages.find((m) => m.providerMessageId === id) ?? null);
      },
      async updateStatus(id, status) {
        const m = s.messages.find((x) => x.providerMessageId === id);
        if (m) m.status = status;
      },
      async setUnsent(id, unsent) {
        const m = s.messages.find((x) => x.providerMessageId === id);
        if (m) m.payload = { ...m.payload, unsent: clone(unsent) ?? undefined };
      },
    },
    listen: {
      async create(e) {
        s.listen.push({ ...e, at: now() });
      },
    },
    feedback: {
      async create(f) {
        s.feedback.push({ ...f, at: now() });
      },
    },
    push: {
      async list() {
        return [...s.push.values()].map(clone);
      },
      async save(x) {
        const old = s.push.get(x.endpoint);
        const row: PushSubscriptionRow = {
          ...clone(x),
          id: old?.id ?? randomUUID(),
          createdAt: old?.createdAt ?? now(),
        };
        s.push.set(x.endpoint, row);
        return { row: clone(row), created: old?.parentId !== x.parentId };
      },
      async remove(endpoint) {
        s.push.delete(endpoint);
      },
    },
    notices: {
      async get(parentId, date) {
        return clone(s.notices.get(`${parentId}:${date}`) ?? null);
      },
      async claim(parentId, date, status, nextAttemptAt) {
        const key = `${parentId}:${date}`;
        if (s.notices.has(key)) return false;
        s.notices.set(key, {
          parentId,
          date,
          status,
          attempts: 0,
          nextAttemptAt: nextAttemptAt ?? null,
          lastError: null,
        });
        return true;
      },
      async update(parentId, date, patch) {
        const key = `${parentId}:${date}`;
        s.notices.set(key, { ...must(s.notices.get(key), "Obvestilo"), ...clone(patch) });
      },
    },
    serverKeys: {
      async getOrCreate<T>(name: string, make: () => T) {
        if (!s.serverKeys.has(name)) s.serverKeys.set(name, make());
        return clone(s.serverKeys.get(name)) as T;
      },
    },
  };
}
