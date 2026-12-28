import { createHmac, timingSafeEqual } from "node:crypto";
import { handleInbound, NAV, type EngineDeps, type Inbound } from "../families/engine";
import { applyDeliveryStatus } from "../families/delivery";
import { hashPhone, normalizePhone } from "../families/phone";
import { TZ } from "../families/time";
import type { Message, WaPayload } from "../families/types";
import type { WhatsAppClient } from "./client";

/**
 * Webhook WhatsApp Cloud API (PLAN faza 7). Meta pošlje POST s podpisom
 * `X-Hub-Signature-256: sha256=<HMAC-SHA256(app secret, surovo telo)>`.
 * Številko starša preveri WhatsApp sam: sporočilo pride z njegove številke (DECISIONS #31).
 */

type MetaMessage = {
  id: string;
  from: string;
  type: string;
  text?: { body: string };
  interactive?: {
    type: string;
    button_reply?: { id: string; title: string };
    list_reply?: { id: string; title: string };
  };
  button?: { payload?: string; text: string };
  /** Brez `emoji` je starš odziv umaknil. */
  reaction?: { message_id?: string; emoji?: string };
};
type MetaStatus = { id: string; status: string; errors?: { code: number | string }[] };

export type MetaWebhook = {
  object?: string;
  entry?: {
    id?: string;
    changes?: {
      field?: string;
      value?: { messages?: MetaMessage[]; statuses?: MetaStatus[]; [k: string]: unknown };
    }[];
  }[];
};

export type ParsedInbound = {
  id: string;
  phone: string;
  input:
    | { text: string }
    | { replyId: string; title: string }
    | { reaction: string; messageId: string | null }
    | { unsupported: string };
};
export type ParsedStatus = { id: string; status: string; errorCode: string | null };

export function verifySignature(rawBody: string, header: string | null, secret: string): boolean {
  if (!secret || !header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest();
  const given = Buffer.from(header.slice(7), "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

function toInput(m: MetaMessage): ParsedInbound["input"] {
  if (m.type === "text" && m.text) return { text: m.text.body };
  if (m.type === "interactive") {
    const r = m.interactive?.button_reply ?? m.interactive?.list_reply;
    if (r) return { replyId: r.id, title: r.title };
  }
  // Hitri odgovor na predlogi: payload je naš ID gumba.
  if (m.type === "button" && m.button) {
    return { replyId: m.button.payload ?? m.button.text, title: m.button.text };
  }
  if (m.type === "reaction") {
    return { reaction: m.reaction?.emoji ?? "", messageId: m.reaction?.message_id ?? null };
  }
  return { unsupported: m.type };
}

export function parseWebhook(p: MetaWebhook): {
  messages: ParsedInbound[];
  statuses: ParsedStatus[];
} {
  const messages: ParsedInbound[] = [];
  const statuses: ParsedStatus[] = [];
  for (const entry of p.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const v = change.value;
      if (!v) continue;
      for (const m of v.messages ?? []) {
        const phone = normalizePhone(`+${m.from}`);
        if (!m.id || !phone) continue;
        messages.push({ id: m.id, phone, input: toInput(m) });
      }
      for (const s of v.statuses ?? []) {
        if (!s.id) continue;
        const code = s.errors?.[0]?.code;
        statuses.push({
          id: s.id,
          status: s.status,
          errorCode: code != null ? String(code) : null,
        });
      }
    }
  }
  return { messages, statuses };
}

export const UNSUPPORTED_REPLY = "Zaenkrat razumem samo besedilo in gumbe.";

const STATUS_ORDER = ["accepted", "sent", "delivered", "read", "failed"];
const rank = (status: string | null) => STATUS_ORDER.indexOf(status ?? "");

const isDuplicate = (e: unknown) => /duplicate key|unique constraint/i.test((e as Error).message);

/** Po tem času odgovor na sporočilo ni več smiseln. */
const UNSENT_TTL_MS = 60 * 60_000;

/** Ob napaki zadrži ta in vse naslednje odgovore, da ostanejo v pravem vrstnem redu. */
class HoldingClient implements WhatsAppClient {
  readonly unsent: WaPayload[] = [];
  error: unknown = null;
  constructor(private wa: WhatsAppClient) {}
  get provider() {
    return this.wa.provider;
  }
  async send(parentId: string, toPhone: string, payload: WaPayload): Promise<Message> {
    if (!this.error) {
      try {
        return await this.wa.send(parentId, toPhone, payload);
      } catch (e) {
        this.error = e;
      }
    }
    this.unsent.push(payload);
    return {
      id: "",
      parentId,
      direction: "out",
      type: payload.kind,
      templateName: null,
      providerMessageId: null,
      status: null,
      body: null,
      payload,
      createdAt: "",
    };
  }
}

/** Ponovljen webhook: odda odgovore, ki prvič niso šli skozi. Stare zavrže, pravljico pa vrne dostavi. */
async function resendUnsent(deps: EngineDeps, m: ParsedInbound, message: Message) {
  const { since, replies } = message.payload.unsent!;
  if (deps.now().getTime() - Date.parse(since) > UNSENT_TTL_MS) {
    await deps.families.messages.setUnsent(m.id, null);
    for (const r of replies)
      if ("storyId" in r && r.storyId)
        await applyDeliveryStatus(deps, r.storyId, "failed", "ni oddano");
    return;
  }
  const wa = new HoldingClient(deps.wa);
  for (const r of replies) await wa.send(message.parentId, m.phone, r);
  await deps.families.messages.setUnsent(
    m.id,
    wa.unsent.length ? { since, replies: wa.unsent } : null,
  );
  if (wa.error) throw wa.error;
}

const LIKES = /[❤♥👍😍🥰😘😊😀😃😄😁🤩👏🙏💛💚💙💜🧡🩷🎉⭐🌟🌙💯]/u;

/** Odziv (srček) na sporočilo: shranimo ga kot mnenje in ne odgovorimo. */
async function saveReaction(deps: EngineDeps, m: ParsedInbound, emoji: string, on: string | null) {
  const parent = await deps.families.parents.getByPhone(m.phone);
  if (!parent || !emoji) return;
  await deps.families.messages.create({
    parentId: parent.id,
    direction: "in",
    type: "text",
    templateName: null,
    providerMessageId: m.id,
    status: "received",
    body: emoji,
    payload: { kind: "text", body: emoji },
  });
  const target = on ? await deps.families.messages.getByProviderId(on) : null;
  const storyId =
    target?.parentId === parent.id && "storyId" in target.payload
      ? (target.payload.storyId ?? null)
      : null;
  const story = storyId ? await deps.families.stories.get(storyId) : null;
  await deps.families.feedback.create({
    parentId: parent.id,
    childId: story?.childId ?? null,
    storyId: story?.id ?? null,
    episodeId: story?.episodeId ?? null,
    source: "whatsapp",
    rating: LIKES.test(emoji) ? 1 : null,
    reasons: [],
    text: emoji,
  });
}

/**
 * Obdela webhook: nova številka postane starš v onboardingu, sporočilo gre v pogovorni avtomat.
 * Idempotentno po wamid (unikaten `provider_message_id`): ponovljen webhook nima učinka, razen
 * da odda odgovore, ki prvič niso šli skozi. Napaka se vrže na koncu, da Meta webhook ponovi.
 */
export async function processWebhook(
  deps: EngineDeps,
  payload: MetaWebhook,
): Promise<{ handled: number; duplicates: number; statuses: number }> {
  const { messages, statuses } = parseWebhook(payload);
  const result = { handled: 0, duplicates: 0, statuses: 0 };
  let error: unknown = null;

  for (const m of messages) {
    const known = await deps.families.messages.getByProviderId(m.id);
    if (known) {
      if (known.payload.unsent) await resendUnsent(deps, m, known).catch((e) => (error ??= e));
      result.duplicates++;
      continue;
    }
    if ("reaction" in m.input) {
      await saveReaction(deps, m, m.input.reaction, m.input.messageId);
      result.handled++;
      continue;
    }
    const parent =
      (await deps.families.parents.getByPhone(m.phone)) ??
      (await deps.families.parents.create({
        phoneE164: m.phone,
        phoneHash: hashPhone(m.phone, deps.phonePepper),
        displayName: null,
        timezone: TZ,
        status: "onboarding",
        source: "whatsapp",
        trialEndsAt: null,
        stoppedAt: null,
      }));
    const wa = new HoldingClient(deps.wa);
    try {
      if ("unsupported" in m.input) {
        await deps.families.messages.create({
          parentId: parent.id,
          direction: "in",
          type: "text",
          templateName: null,
          providerMessageId: m.id,
          status: "received",
          body: `[${m.input.unsupported}]`,
          payload: { kind: "text", body: `[${m.input.unsupported}]` },
        });
        await wa.send(
          parent.id,
          m.phone,
          ["onboarding", "stopped", "deleted"].includes(parent.status)
            ? { kind: "text", body: `${UNSUPPORTED_REPLY} Napiši ZAČNI ali POMOČ.` }
            : { kind: "buttons", body: UNSUPPORTED_REPLY, buttons: NAV },
        );
      } else {
        await handleInbound({ ...deps, wa }, parent.id, {
          ...m.input,
          providerMessageId: m.id,
        } as Inbound);
      }
      result.handled++;
    } catch (e) {
      // Vzporedni ponovljen webhook: zapis z istim wamid je že obdelan.
      if (!isDuplicate(e)) throw e;
      result.duplicates++;
    }
    // Po IZBRIŠI starša ni več in ponovitev bi ga ustvarila na novo.
    if (wa.error && (await deps.families.parents.get(parent.id))) {
      await deps.families.messages.setUnsent(m.id, {
        since: deps.now().toISOString(),
        replies: wa.unsent,
      });
      error ??= wa.error;
    }
  }

  for (const s of statuses) {
    const message = await deps.families.messages.getByProviderId(s.id);
    // Meta vrstnega reda ne zagotavlja: »delivered« po »read« ne sme povoziti stanja.
    if (message && rank(s.status) > rank(message.status)) {
      await deps.families.messages.updateStatus(s.id, s.status, s.errorCode);
      if ("storyId" in message.payload && message.payload.storyId) {
        await applyDeliveryStatus(deps, message.payload.storyId, s.status, s.errorCode);
      }
    }
    result.statuses++;
  }
  if (error) throw error;
  return result;
}
