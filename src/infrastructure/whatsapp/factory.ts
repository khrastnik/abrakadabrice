import type { AppEnv } from "@/config/env";
import type { FamilyRepo } from "@/modules/families/repo";
import type { WaPayload } from "@/modules/families/types";
import { normalizePhone } from "@/modules/families/phone";
import { FakeWhatsAppClient, type WhatsAppClient } from "@/modules/whatsapp/client";
import { CloudWhatsAppClient } from "./cloud-client";

/**
 * Pred go-live (faza 9) gre pravo sporočilo samo na `WHATSAPP_TEST_RECIPIENT`; vse druge
 * številke ostanejo v simulaciji. Brez žetona, ID-ja številke ali prejemnika je vse simulirano.
 */
export function createWhatsAppClient(
  env: Pick<AppEnv, "whatsapp">,
  families: FamilyRepo,
  opts: { fetch?: typeof fetch; now?: () => Date } = {},
): WhatsAppClient {
  const fake = new FakeWhatsAppClient(families);
  const w = env.whatsapp;
  const recipient = w && normalizePhone(w.testRecipient);
  if (!w || !recipient) return fake;
  const cloud = new CloudWhatsAppClient({
    accessToken: w.accessToken,
    phoneNumberId: w.phoneNumberId,
    families,
    ...opts,
  });
  return {
    provider: "cloud-test",
    send: (parentId: string, toPhone: string, payload: WaPayload) =>
      (toPhone === recipient ? cloud : fake).send(parentId, toPhone, payload),
  };
}
