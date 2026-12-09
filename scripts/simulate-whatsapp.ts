// Pošlje podpisan testni webhook (v obliki Meta Cloud API) na /api/webhooks/whatsapp (PLAN faza 7).
// Uporaba:
//   WHATSAPP_APP_SECRET=... pnpm exec tsx scripts/simulate-whatsapp.ts --from 38640123456 --text "Živjo Abrakadabrica"
//   ... --reply consent:v1:yes --title "Da, začni ✨"
//   ... --status delivered --id wamid.XYZ
//   ... --url https://abrakadabrice.vercel.app/api/webhooks/whatsapp   (privzeto http://localhost:3000)
//   ... --bad-signature   (preveri, da strežnik vrne 401)
// Odgovori se zapišejo v message_events; vidiš jih v adminu Družine → detajl.
import { createHmac, randomUUID } from "node:crypto";

const args = process.argv.slice(2);
const arg = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const url = arg("url") ?? "http://localhost:3000/api/webhooks/whatsapp";
const secret = process.env.WHATSAPP_APP_SECRET;
if (!secret) {
  console.error("Nastavi WHATSAPP_APP_SECRET (isti kot na strežniku).");
  process.exit(1);
}
const from = (arg("from") ?? "38640000001").replace(/^\+/, "");
const id = arg("id") ?? `wamid.sim.${randomUUID()}`;

const status = arg("status");
const reply = arg("reply");
const value = status
  ? { statuses: [{ id, status, recipient_id: from, timestamp: `${Date.now() / 1000}` }] }
  : {
      contacts: [{ wa_id: from, profile: { name: "Test" } }],
      messages: [
        reply
          ? {
              id,
              from,
              timestamp: `${Math.floor(Date.now() / 1000)}`,
              type: "interactive",
              interactive: {
                type: "button_reply",
                button_reply: { id: reply, title: arg("title") ?? reply },
              },
            }
          : {
              id,
              from,
              timestamp: `${Math.floor(Date.now() / 1000)}`,
              type: "text",
              text: { body: arg("text") ?? "Živjo Abrakadabrica ✨" },
            },
      ],
    };
const body = JSON.stringify({
  object: "whatsapp_business_account",
  entry: [
    {
      id: "SIM",
      changes: [{ field: "messages", value: { messaging_product: "whatsapp", ...value } }],
    },
  ],
});
const signature =
  "sha256=" +
  createHmac("sha256", args.includes("--bad-signature") ? "napačen" : secret)
    .update(body)
    .digest("hex");

const res = await fetch(url, {
  method: "POST",
  headers: { "content-type": "application/json", "x-hub-signature-256": signature },
  body,
});
console.log(res.status, await res.text());
console.log(`wamid: ${id} (ponovi z --id ${id}, da preveriš idempotenco)`);
