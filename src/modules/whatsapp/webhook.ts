import { createHmac, timingSafeEqual } from "node:crypto";
import { handleInbound, NAV, type EngineDeps, type Inbound } from "../families/engine";
import { applyDeliveryStatus } from "../families/delivery";
import { hashPhone, normalizePhone } from "../families/phone";
import { TZ } from "../families/time";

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
  input: { text: string } | { replyId: string; title: string } | { unsupported: string };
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

/**
 * Obdela webhook: nova številka postane starš v onboardingu, sporočilo gre v pogovorni avtomat.
 * Idempotentno po wamid (unikaten `provider_message_id`): ponovljen webhook nima učinka.
 */
export async function processWebhook(
  deps: EngineDeps,
  payload: MetaWebhook,
): Promise<{ handled: number; duplicates: number; statuses: number }> {
  const { messages, statuses } = parseWebhook(payload);
  const result = { handled: 0, duplicates: 0, statuses: 0 };

  for (const m of messages) {
    if (await deps.families.messages.getByProviderId(m.id)) {
      result.duplicates++;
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
        await deps.wa.send(
          parent.id,
          m.phone,
          ["onboarding", "stopped", "deleted"].includes(parent.status)
            ? { kind: "text", body: `${UNSUPPORTED_REPLY} Napiši ZAČNI ali POMOČ.` }
            : { kind: "buttons", body: UNSUPPORTED_REPLY, buttons: NAV },
        );
      } else {
        await handleInbound(deps, parent.id, {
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
  return result;
}
