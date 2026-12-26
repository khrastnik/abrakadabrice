// Odda večerno predlogo v odobritev ali izpiše njeno stanje (META-SETUP, del E).
// Isto naredi admin → Nastavitve → WhatsApp.
//   pnpm exec tsx scripts/whatsapp-template.ts             (samo izpiše definicijo)
//   pnpm exec tsx scripts/whatsapp-template.ts --status
//   pnpm exec tsx scripts/whatsapp-template.ts --submit
// Potrebuje WHATSAPP_ACCESS_TOKEN, WHATSAPP_WABA_ID in NEXT_PUBLIC_SITE_URL.
import { templateApi } from "../src/infrastructure/whatsapp/template-api";
import { eveningTemplateDefinition } from "../src/modules/whatsapp/template";

const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://abrakadabrice.vercel.app";
const submit = process.argv.includes("--submit");

async function main() {
  if (!submit && !process.argv.includes("--status")) return eveningTemplateDefinition(site);
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const wabaId = process.env.WHATSAPP_WABA_ID;
  if (!accessToken || !wabaId) {
    throw new Error("Manjka WHATSAPP_ACCESS_TOKEN ali WHATSAPP_WABA_ID.");
  }
  const api = templateApi({ accessToken, wabaId });
  return submit ? api.submit(site) : api.status();
}
main()
  .then((r) => console.log(JSON.stringify(r, null, 2)))
  .catch((e) => {
    console.error((e as Error).message);
    process.exitCode = 1;
  });
