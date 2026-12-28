import { z } from "zod";

export type PushTarget = { endpoint: string; p256dh: string; auth: string };
export type PushPayload = { title: string; body: string; url: string };

/** Naprava je obvestila izklopila ali naročnina ne velja več. */
export class PushGoneError extends Error {}

export interface PushClient {
  publicKey(): Promise<string>;
  send(target: PushTarget, payload: PushPayload): Promise<void>;
}

export class FakePushClient implements PushClient {
  sent: { target: PushTarget; payload: PushPayload }[] = [];
  /** Napaka, ki jo vrne naslednje pošiljanje na ta naslov. */
  errors = new Map<string, Error>();
  async publicKey() {
    return "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U";
  }
  async send(target: PushTarget, payload: PushPayload) {
    const err = this.errors.get(target.endpoint);
    if (err) throw err;
    this.sent.push({ target, payload });
  }
}

/**
 * Naslov naprave pride iz brskalnika, strežnik pa nanj pošilja zahteve, zato so dovoljene samo
 * znane potisne storitve (Google, Mozilla, Apple, Microsoft).
 */
const PUSH_HOSTS = [
  "googleapis.com",
  "google.com",
  "push.services.mozilla.com",
  "push.apple.com",
  "notify.windows.com",
];

export function isPushEndpoint(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return (
    url.protocol === "https:" &&
    !url.port &&
    !url.username &&
    PUSH_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`))
  );
}

const b64 = z.string().regex(/^[A-Za-z0-9_-]+=*$/);
export const subscriptionSchema = z.object({
  endpoint: z.string().max(2000).refine(isPushEndpoint, "Neznana storitev za obvestila."),
  p256dh: b64.min(80).max(100),
  auth: b64.min(16).max(40),
});
