import type { FamilyRepo } from "../families/repo";
import type { Message, WaPayload } from "../families/types";

/** WhatsApp omejitve (PRD, CLAUDE.md). */
export const WA_LIMITS = {
  button: 20,
  buttons: 3,
  listRowTitle: 24,
  listRowDescription: 72,
  listRows: 10,
  listButton: 20,
  footer: 60,
  body: 1024,
};

/** Vrne seznam kršitev omejitev; prazen seznam = sporočilo je veljavno. */
export function validatePayload(p: WaPayload): string[] {
  const errs: string[] = [];
  const len = (s: string) => [...s].length;
  const body = "body" in p ? p.body : "";
  if (len(body) > WA_LIMITS.body) errs.push(`besedilo ${len(body)} > ${WA_LIMITS.body}`);
  if ("footer" in p && p.footer && len(p.footer) > WA_LIMITS.footer)
    errs.push(`noga „${p.footer}“`);
  if (p.kind === "buttons" || p.kind === "template") {
    if (p.buttons.length > WA_LIMITS.buttons) errs.push("več kot 3 gumbi");
    for (const b of p.buttons) if (len(b.title) > WA_LIMITS.button) errs.push(`gumb „${b.title}“`);
  }
  if (p.kind === "template" && len(p.url.label) > WA_LIMITS.button)
    errs.push(`gumb „${p.url.label}“`);
  if (p.kind === "cta" && len(p.label) > WA_LIMITS.button) errs.push(`gumb „${p.label}“`);
  if (p.kind === "list") {
    if (len(p.button) > WA_LIMITS.listButton) errs.push(`gumb seznama „${p.button}“`);
    if (p.rows.length > WA_LIMITS.listRows) errs.push("več kot 10 vrstic");
    for (const r of p.rows) {
      if (len(r.title) > WA_LIMITS.listRowTitle) errs.push(`vrstica „${r.title}“`);
      if (r.description && len(r.description) > WA_LIMITS.listRowDescription) {
        errs.push(`opis „${r.description}“`);
      }
    }
  }
  return errs;
}

export interface WhatsAppClient {
  readonly provider: string;
  send(parentId: string, toPhone: string, payload: WaPayload): Promise<Message>;
}

/**
 * Lažni WhatsApp (PLAN faza 7): sporočilo zapiše v `message_events`, simuliran klepet (/chat)
 * ga prebere. V fazi 9 ga zamenja Cloud API odjemalec z istim vmesnikom.
 */
export class FakeWhatsAppClient implements WhatsAppClient {
  readonly provider = "fake";
  constructor(private families: FamilyRepo) {}

  async send(parentId: string, _toPhone: string, payload: WaPayload): Promise<Message> {
    const errs = validatePayload(payload);
    if (errs.length) throw new Error(`Sporočilo krši omejitve WhatsAppa: ${errs.join(", ")}`);
    return this.families.messages.create({
      parentId,
      direction: "out",
      type: payload.kind,
      templateName: payload.kind === "template" ? payload.template : null,
      providerMessageId: `fake.${crypto.randomUUID()}`,
      status: "delivered",
      body: "body" in payload ? payload.body : payload.kind === "audio" ? payload.title : null,
      payload,
    });
  }
}
