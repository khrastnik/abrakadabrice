// Odda večerno predlogo v odobritev ali izpiše njeno stanje (META-SETUP, del E).
//   pnpm exec tsx scripts/whatsapp-template.ts             (samo izpiše definicijo)
//   pnpm exec tsx scripts/whatsapp-template.ts --status
//   pnpm exec tsx scripts/whatsapp-template.ts --submit
// Potrebuje WHATSAPP_ACCESS_TOKEN, WHATSAPP_WABA_ID in NEXT_PUBLIC_SITE_URL.
import { GRAPH_URL } from "../src/infrastructure/whatsapp/cloud-client";
import { EVENING_TEMPLATE, eveningTemplateDefinition } from "../src/modules/whatsapp/template";

const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://abrakadabrice.vercel.app";
const definition = eveningTemplateDefinition(site);
const submit = process.argv.includes("--submit");

async function main() {
  if (!submit && !process.argv.includes("--status")) {
    console.log(JSON.stringify(definition, null, 2));
    return;
  }
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const waba = process.env.WHATSAPP_WABA_ID;
  if (!token || !waba) throw new Error("Manjka WHATSAPP_ACCESS_TOKEN ali WHATSAPP_WABA_ID.");
  const url = `${GRAPH_URL}/${waba}/message_templates`;
  const res = await fetch(
    submit
      ? url
      : `${url}?name=${EVENING_TEMPLATE}&fields=name,status,category,language,rejected_reason`,
    {
      method: submit ? "POST" : "GET",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: submit ? JSON.stringify(definition) : undefined,
    },
  );
  console.log(JSON.stringify(await res.json(), null, 2));
  if (!res.ok) process.exitCode = 1;
}
main().catch((e) => {
  console.error((e as Error).message);
  process.exitCode = 1;
});
