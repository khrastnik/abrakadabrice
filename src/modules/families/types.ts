export type ParentStatus =
  | "onboarding"
  | "trial"
  | "beta"
  | "active"
  | "past_due"
  | "paused"
  | "stopped"
  | "unreachable"
  | "deleted";

export const PARENT_STATUS_LABEL: Record<ParentStatus, string> = {
  onboarding: "onboarding",
  trial: "preizkus",
  beta: "beta",
  active: "aktiven",
  past_due: "neplačano",
  paused: "premor",
  stopped: "odjavljen",
  unreachable: "nedosegljiv",
  deleted: "izbrisan",
};

/** Statusi, pri katerih dostava teče (PRD: Življenjski cikel). */
export const DELIVERING_STATUSES: ParentStatus[] = ["trial", "beta", "active", "past_due"];

export type Parent = {
  id: string;
  phoneE164: string | null;
  phoneHash: string | null;
  displayName: string | null;
  timezone: string;
  status: ParentStatus;
  source: string | null;
  trialEndsAt: string | null;
  stoppedAt: string | null;
  createdAt: string;
};

/** Starš iz spletne aplikacije: brez številke, pravljico odpre sam (DECISIONS #45). */
export const isWebParent = (p: Pick<Parent, "source">) => p.source === "web";

export type Child = {
  id: string;
  parentId: string;
  nickname: string | null;
  position: number;
  isActive: boolean;
  currentWorldId: string | null;
  createdAt: string;
};

export type Schedule = {
  id: string;
  parentId: string;
  childId: string;
  localTime: string; // HH:MM
  timezone: string;
  isActive: boolean;
  pausedUntil: string | null;
};

export type Conversation = {
  parentId: string;
  state: string;
  childId: string | null;
  stepVersion: number;
  errorCount: number;
  context: Record<string, unknown>;
  updatedAt: string;
};

export type Consent = {
  id: string;
  parentId: string | null;
  phoneHash: string | null;
  granted: boolean;
  consentText: string;
  consentVersion: string;
  source: string | null;
  wamid: string | null;
  createdAt: string;
  revokedAt: string | null;
};

export type Progress = {
  childId: string;
  worldId: string;
  nextNumber: number;
  lastEpisodeId: string | null;
};

export type StoryStatus =
  "assigned" | "sent" | "delivered" | "listened" | "failed" | "skipped" | "cancelled";

/** Že poslane pravljice, ki jih starš lahko (znova) posluša. */
export const PLAYABLE_STATUSES: StoryStatus[] = ["sent", "delivered", "listened"];

export type Story = {
  id: string;
  parentId: string;
  childId: string;
  episodeId: string;
  deliveryDate: string; // YYYY-MM-DD (Europe/Ljubljana)
  scheduledFor: string; // ISO UTC
  kind: "pilot" | "regular" | "special";
  isRepeat: boolean;
  status: StoryStatus;
  /** Število neuspelih poskusov pošiljanja. */
  attempts?: number;
  lastError?: string | null;
  /** Kdaj je naslednji ponovni poskus; null = brez nadaljnjih poskusov. */
  nextAttemptAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type PlayerToken = {
  id: string;
  tokenHash: string;
  parentId: string | null;
  storyId: string | null;
  childId: string | null;
  episodeId: string;
  isTest: boolean;
  expiresAt: string;
  lastUsedAt: string | null;
};

/** Naprava, ki prejema obvestila spletne aplikacije (Web Push). */
export type PushSubscriptionRow = {
  id: string;
  parentId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  createdAt: string;
};

/** Dnevno obvestilo spletne aplikacije: eno na družino in dan. */
export type WebNotice = {
  parentId: string;
  date: string; // YYYY-MM-DD (Europe/Ljubljana)
  status: "sending" | "sent" | "failed" | "skipped";
  attempts: number;
  nextAttemptAt: string | null;
  lastError: string | null;
};

export type WaButton = { id: string; title: string };
export type WaListRow = { id: string; title: string; description?: string };

/** Vsebina WhatsApp sporočila (enaka oblika za simulacijo in pravi API v fazi 9). */
export type WaPayload =
  | { kind: "text"; body: string }
  | { kind: "buttons"; body: string; footer?: string; buttons: WaButton[] }
  | { kind: "list"; body: string; button: string; rows: WaListRow[]; footer?: string }
  | {
      kind: "cta";
      body: string;
      label: string;
      url: string;
      footer?: string;
      /** Dostava, na katero se nanašajo stanja iz webhooka. */
      storyId?: string;
    }
  | {
      kind: "template";
      template: string;
      body: string;
      /** Spremenljivke telesa predloge {{1}}, {{2}} … */
      params: string[];
      footer: string;
      url: { label: string; url: string };
      buttons: WaButton[];
      storyId?: string;
    }
  | { kind: "audio"; url: string; title: string }
  /** Dohodno: tap gumba ali izbira vrstice seznama. */
  | { kind: "reply"; id: string; title: string };

/** Odgovori na dohodno sporočilo, ki jih ob izpadu nismo oddali; pošlje jih Metina ponovitev. */
export type UnsentReplies = { since: string; replies: WaPayload[] };

export type Message = {
  id: string;
  parentId: string;
  direction: "in" | "out";
  type: WaPayload["kind"];
  templateName: string | null;
  providerMessageId: string | null;
  status: string | null;
  body: string | null;
  payload: WaPayload & { unsent?: UnsentReplies };
  createdAt: string;
};

export type ListenEvent = {
  storyId: string | null;
  tokenId: string;
  parentId: string | null;
  event: string;
  positionS: number | null;
};

export type FeedbackInput = {
  parentId: string | null;
  childId: string | null;
  storyId: string | null;
  episodeId: string | null;
  source: "player" | "whatsapp" | "web";
  rating: number | null;
  reasons: string[];
  text: string | null;
};
