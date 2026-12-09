import { createHmac } from "node:crypto";
import { expect, test } from "@playwright/test";
import { login } from "./helpers";

const SECRET = "e2e-app-secret"; // playwright.config.ts
const URL = "/api/webhooks/whatsapp";

function signed(value: Record<string, unknown>) {
  const body = JSON.stringify({
    object: "whatsapp_business_account",
    entry: [
      {
        id: "E2E",
        changes: [{ field: "messages", value: { messaging_product: "whatsapp", ...value } }],
      },
    ],
  });
  return {
    data: body,
    headers: {
      "content-type": "application/json",
      "x-hub-signature-256": "sha256=" + createHmac("sha256", SECRET).update(body).digest("hex"),
    },
  };
}
const text = (id: string, from: string, body: string) =>
  signed({ messages: [{ id, from, timestamp: "1", type: "text", text: { body } }] });

test("webhook: Meta preverjanje, napačen podpis 401, isti dogodek dvakrat = en učinek", async ({
  request,
  page,
}) => {
  // GET preverjanje ob prijavi webhooka
  const ok = await request.get(
    `${URL}?hub.mode=subscribe&hub.verify_token=e2e-verify&hub.challenge=12345`,
  );
  expect(ok.status()).toBe(200);
  expect(await ok.text()).toBe("12345");
  const bad = await request.get(`${URL}?hub.mode=subscribe&hub.verify_token=x&hub.challenge=1`);
  expect(bad.status()).toBe(403);

  // Napačen podpis
  const req = text("wamid.e2e.1", "38640888001", "Živjo Abrakadabrica ✨");
  const unsigned = await request.post(URL, {
    data: req.data,
    headers: { ...req.headers, "x-hub-signature-256": "sha256=00" },
  });
  expect(unsigned.status()).toBe(401);

  // Pravi podpis, dvakrat isti wamid
  const first = await request.post(URL, req);
  expect(first.status()).toBe(200);
  expect(await first.json()).toMatchObject({ handled: 1, duplicates: 0 });
  const again = await request.post(URL, req);
  expect(await again.json()).toMatchObject({ handled: 0, duplicates: 1 });

  // Gumb »Da, začni« iz WhatsAppa → privolitev; družina je v adminu z enim pozdravom
  const consent = signed({
    messages: [
      {
        id: "wamid.e2e.2",
        from: "38640888001",
        timestamp: "2",
        type: "interactive",
        interactive: {
          type: "button_reply",
          button_reply: { id: "consent:v1:yes", title: "Da, začni ✨" },
        },
      },
    ],
  });
  expect((await (await request.post(URL, consent)).json()).handled).toBe(1);

  await login(page);
  await page.goto("/admin/druzine");
  await page.getByRole("link", { name: /8001/ }).click();
  const convo = page.locator("body");
  await expect(convo).toContainText("Živjo! ✨ Sem Abrakadabrica");
  await expect(convo).toContainText(/Tvoja prva pravljica|Prva pravljica še nastaja/);
  await expect(page.getByText("Živjo! ✨ Sem Abrakadabrica")).toHaveCount(1);
});
