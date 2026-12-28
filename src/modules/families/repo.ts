import type {
  Child,
  Consent,
  Conversation,
  FeedbackInput,
  ListenEvent,
  Message,
  Parent,
  PlayerToken,
  Progress,
  PushSubscriptionRow,
  Schedule,
  Story,
  StoryStatus,
  UnsentReplies,
  WebNotice,
} from "./types";

export type StoryFilter = {
  date?: string;
  parentId?: string;
  childId?: string;
  status?: StoryStatus;
};

/**
 * Podatki družin in dostave. Strežniški dostop (service role) za javne poti
 * (landing, klepet, predvajalnik, runner); admin uporablja isti vmesnik s svojo sejo.
 */
export interface FamilyRepo {
  parents: {
    list(): Promise<Parent[]>;
    get(id: string): Promise<Parent | null>;
    getByPhone(phoneE164: string): Promise<Parent | null>;
    create(p: Omit<Parent, "id" | "createdAt">): Promise<Parent>;
    update(id: string, patch: Partial<Omit<Parent, "id" | "createdAt">>): Promise<Parent>;
    /** Izbris starša z vsemi podatki (kaskadno); privolitve ostanejo anonimne. */
    remove(id: string): Promise<void>;
  };
  children: {
    list(parentId: string): Promise<Child[]>;
    listActive(): Promise<Child[]>;
    get(id: string): Promise<Child | null>;
    create(c: Omit<Child, "id" | "createdAt">): Promise<Child>;
    update(
      id: string,
      patch: Partial<Omit<Child, "id" | "parentId" | "createdAt">>,
    ): Promise<Child>;
  };
  schedules: {
    getByChild(childId: string): Promise<Schedule | null>;
    upsert(s: Omit<Schedule, "id">): Promise<Schedule>;
  };
  conversations: {
    get(parentId: string): Promise<Conversation | null>;
    save(c: Omit<Conversation, "updatedAt">): Promise<Conversation>;
  };
  consents: {
    create(c: Omit<Consent, "id" | "createdAt" | "revokedAt">): Promise<Consent>;
    list(parentId: string): Promise<Consent[]>;
    revokeAll(parentId: string): Promise<void>;
  };
  progress: {
    get(childId: string, worldId: string): Promise<Progress | null>;
    save(p: Progress): Promise<Progress>;
  };
  stories: {
    get(id: string): Promise<Story | null>;
    getByChildDate(childId: string, date: string): Promise<Story | null>;
    list(filter: StoryFilter): Promise<Story[]>;
    create(s: Omit<Story, "id" | "createdAt" | "updatedAt">): Promise<Story>;
    update(
      id: string,
      patch: Partial<
        Pick<
          Story,
          | "episodeId"
          | "scheduledFor"
          | "status"
          | "isRepeat"
          | "kind"
          | "attempts"
          | "lastError"
          | "nextAttemptAt"
        >
      >,
    ): Promise<Story>;
  };
  tokens: {
    create(t: Omit<PlayerToken, "id" | "lastUsedAt">): Promise<PlayerToken>;
    getByHash(hash: string): Promise<PlayerToken | null>;
    touch(id: string): Promise<void>;
  };
  messages: {
    create(m: Omit<Message, "id" | "createdAt">): Promise<Message>;
    list(parentId: string, sinceIso?: string): Promise<Message[]>;
    getByProviderId(providerMessageId: string): Promise<Message | null>;
    /** Stanje odhodnega sporočila iz webhooka (sent, delivered, read, failed). */
    updateStatus(
      providerMessageId: string,
      status: string,
      errorCode?: string | null,
    ): Promise<void>;
    /** Zapiše (ali z null pobriše) neoddane odgovore na dohodno sporočilo. */
    setUnsent(providerMessageId: string, unsent: UnsentReplies | null): Promise<void>;
  };
  listen: { create(e: ListenEvent): Promise<void> };
  feedback: { create(f: FeedbackInput): Promise<void> };
  push: {
    list(): Promise<PushSubscriptionRow[]>;
    /** Ista naprava (endpoint) ostane ena vrstica; `created` pove, ali je nova za tega starša. */
    save(
      s: Omit<PushSubscriptionRow, "id" | "createdAt">,
    ): Promise<{ row: PushSubscriptionRow; created: boolean }>;
    remove(endpoint: string): Promise<void>;
  };
  notices: {
    get(parentId: string, date: string): Promise<WebNotice | null>;
    /** Zasede dan; false, če je že zaseden (vzporeden zagon). */
    claim(
      parentId: string,
      date: string,
      status: "sending" | "skipped",
      nextAttemptAt?: string,
    ): Promise<boolean>;
    update(
      parentId: string,
      date: string,
      patch: Partial<Omit<WebNotice, "parentId" | "date">>,
    ): Promise<void>;
  };
  /** Ključi, ki jih strežnik ustvari enkrat; obstoječega nikoli ne prepiše. */
  serverKeys: { getOrCreate<T>(name: string, make: () => T): Promise<T> };
}
