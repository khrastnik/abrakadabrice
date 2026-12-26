import type { FamilyRepo } from "@/modules/families/repo";
import type { Message, WaPayload } from "@/modules/families/types";
import { validatePayload, type WhatsAppClient } from "@/modules/whatsapp/client";
import { TEMPLATE_LANGUAGE } from "@/modules/whatsapp/template";

export const GRAPH_URL = "https://graph.facebook.com/v26.0";
const WINDOW_MS = 24 * 3600 * 1000;

/** Prosto sporočilo zunaj 24-urnega okna: Meta bi ga zavrnila (131047), zato ga ne pošljemo. */
export class WindowClosedError extends Error {
  constructor() {
    super("WhatsApp: 24-urno okno je zaprto, dovoljena je samo predloga.");
  }
}

export type CloudOptions = {
  accessToken: string;
  phoneNumberId: string;
  families: FamilyRepo;
  fetch?: typeof fetch;
  now?: () => Date;
};

type GraphResponse = {
  id?: string;
  messages?: { id: string }[];
  error?: { code?: number; message?: string; error_data?: { details?: string } };
};

/** Telo zahteve za POST /{phone_number_id}/messages (brez prejemnika). */
export function toCloudMessage(p: Exclude<WaPayload, { kind: "audio" }>): Record<string, unknown> {
  const footer = "footer" in p && p.footer ? { footer: { text: p.footer } } : {};
  switch (p.kind) {
    case "text":
      return { type: "text", text: { body: p.body, preview_url: false } };
    case "buttons":
      return {
        type: "interactive",
        interactive: {
          type: "button",
          body: { text: p.body },
          ...footer,
          action: { buttons: p.buttons.map((b) => ({ type: "reply", reply: b })) },
        },
      };
    case "list":
      return {
        type: "interactive",
        interactive: {
          type: "list",
          body: { text: p.body },
          ...footer,
          action: { button: p.button, sections: [{ rows: p.rows }] },
        },
      };
    case "cta":
      return {
        type: "interactive",
        interactive: {
          type: "cta_url",
          body: { text: p.body },
          ...footer,
          action: { name: "cta_url", parameters: { display_text: p.label, url: p.url } },
        },
      };
    case "template":
      return {
        type: "template",
        template: {
          name: p.template,
          language: { code: TEMPLATE_LANGUAGE },
          components: [
            { type: "body", parameters: p.params.map((text) => ({ type: "text", text })) },
            {
              type: "button",
              sub_type: "url",
              index: "0",
              // Spremenljivka gumba je samo žeton na koncu URL-ja.
              parameters: [{ type: "text", text: p.url.url.split("/").at(-1) }],
            },
            ...p.buttons.map((b, i) => ({
              type: "button",
              sub_type: "quick_reply",
              index: String(i + 1),
              parameters: [{ type: "payload", payload: b.id }],
            })),
          ],
        },
      };
    case "reply":
      throw new Error("Dohodnega sporočila ni mogoče poslati.");
  }
}

/** Pravi WhatsApp Cloud API. Vsako sprejeto sporočilo zapiše z wamid v `message_events`. */
export class CloudWhatsAppClient implements WhatsAppClient {
  readonly provider = "cloud";
  private fetch: typeof fetch;
  private now: () => Date;
  constructor(private o: CloudOptions) {
    this.fetch = o.fetch ?? ((...a) => fetch(...a));
    this.now = o.now ?? (() => new Date());
  }

  async send(parentId: string, toPhone: string, payload: WaPayload): Promise<Message> {
    const errs = validatePayload(payload);
    if (errs.length) throw new Error(`Sporočilo krši omejitve WhatsAppa: ${errs.join(", ")}`);
    if (payload.kind !== "template" && !(await this.windowOpen(parentId))) {
      throw new WindowClosedError();
    }
    const message =
      payload.kind === "audio"
        ? { type: "audio", audio: { id: await this.uploadAudio(payload.url) } }
        : toCloudMessage(payload);
    const res = await this.post("messages", {
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: toPhone,
        ...message,
      }),
    });
    const wamid = res.messages?.[0]?.id;
    if (!wamid) throw new Error("WhatsApp: odgovor brez ID-ja sporočila");
    return this.o.families.messages.create({
      parentId,
      direction: "out",
      type: payload.kind,
      templateName: payload.kind === "template" ? payload.template : null,
      providerMessageId: wamid,
      status: "accepted",
      body: "body" in payload ? payload.body : payload.kind === "audio" ? payload.title : null,
      payload,
    });
  }

  /** Okno odpre samo pravo dohodno sporočilo (wamid), ne simuliran klepet. */
  private async windowOpen(parentId: string): Promise<boolean> {
    const since = new Date(this.now().getTime() - WINDOW_MS).toISOString();
    return (await this.o.families.messages.list(parentId, since)).some(
      (m) => m.direction === "in" && m.providerMessageId?.startsWith("wamid."),
    );
  }

  private async uploadAudio(url: string): Promise<string> {
    const file = await this.fetch(url, { signal: AbortSignal.timeout(15_000) });
    if (!file.ok) throw new Error(`Zvoka ni mogoče prebrati (HTTP ${file.status})`);
    const form = new FormData();
    form.set("messaging_product", "whatsapp");
    form.set("type", "audio/mpeg");
    form.set("file", new Blob([await file.arrayBuffer()], { type: "audio/mpeg" }), "pravljica.mp3");
    const { id } = await this.post("media", { body: form });
    if (!id) throw new Error("WhatsApp: nalaganje zvoka ni vrnilo ID-ja");
    return id;
  }

  private async post(path: string, init: RequestInit): Promise<GraphResponse> {
    const res = await this.fetch(`${GRAPH_URL}/${this.o.phoneNumberId}/${path}`, {
      ...init,
      method: "POST",
      headers: { ...init.headers, authorization: `Bearer ${this.o.accessToken}` },
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await res.json().catch(() => ({}))) as GraphResponse;
    if (!res.ok || json.error) {
      const e = json.error;
      const text = e?.error_data?.details ?? e?.message ?? "neznana napaka";
      throw new Error(`WhatsApp ${e?.code ?? `HTTP ${res.status}`}: ${text}`);
    }
    return json;
  }
}
