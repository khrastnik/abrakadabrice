import webpush, { WebPushError } from "web-push";
import type { FamilyRepo } from "@/modules/families/repo";
import {
  PushGoneError,
  type PushClient,
  type PushPayload,
  type PushTarget,
} from "@/modules/web/push";

const SITE = "https://abrakadabrice.vercel.app";
/** Kdor telefon vklopi šele ponoči, večernega obvestila ne dobi več. */
const TTL_S = 3 * 3600;

type VapidKeys = { publicKey: string; privateKey: string };

/**
 * Web Push (VAPID). Par ključev ustvari strežnik ob prvi uporabi in ga hrani v `server_keys`:
 * zamenjava ključev bi razveljavila vse naročnine, zato niso v spremenljivkah okolja.
 */
export class WebPushClient implements PushClient {
  private keysOnce?: Promise<VapidKeys>;
  constructor(
    private families: Pick<FamilyRepo, "serverKeys">,
    private siteUrl?: string,
  ) {}

  private keys() {
    return (this.keysOnce ??= this.families.serverKeys.getOrCreate("vapid", () =>
      webpush.generateVAPIDKeys(),
    ));
  }

  async publicKey() {
    return (await this.keys()).publicKey;
  }

  async send(target: PushTarget, payload: PushPayload) {
    const { publicKey, privateKey } = await this.keys();
    try {
      await webpush.sendNotification(
        { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
        JSON.stringify(payload),
        {
          vapidDetails: {
            subject: this.siteUrl?.startsWith("https://") ? this.siteUrl : SITE,
            publicKey,
            privateKey,
          },
          TTL: TTL_S,
          urgency: "high",
          timeout: 10_000,
        },
      );
    } catch (e) {
      if (e instanceof WebPushError && (e.statusCode === 404 || e.statusCode === 410))
        throw new PushGoneError(`Naprava ne sprejema več obvestil (${e.statusCode}).`);
      if (e instanceof WebPushError) throw new Error(`Web Push ${e.statusCode}`);
      throw e;
    }
  }
}
