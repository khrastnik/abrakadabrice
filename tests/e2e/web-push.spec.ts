import { expect, test, type Page } from "@playwright/test";
import { firstStory, stubPush, toast } from "./web-app-helpers";

// Privzeti chrome-headless-shell obvestil ne podpira (dovoljenje je vedno zavrnjeno),
// zato ta test teče v polnem Chromiumu.
test.use({ channel: "chromium" });

/** Potisna storitev v testu: obvestilo preda pravemu sw.js prek razvijalskega vmesnika. */
async function pushService(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const ids: { id: string; scope: string }[] = [];
  cdp.on("ServiceWorker.workerRegistrationUpdated", (e) => {
    for (const r of e.registrations)
      if (!r.isDeleted) ids.push({ id: r.registrationId, scope: new URL(r.scopeURL).pathname });
  });
  await cdp.send("ServiceWorker.enable");
  return async (data: object) => {
    await expect.poll(() => ids.some((r) => r.scope === "/app")).toBe(true);
    await cdp.send("ServiceWorker.deliverPushMessage", {
      origin: new URL(page.url()).origin,
      registrationId: ids.findLast((r) => r.scope === "/app")!.id,
      data: JSON.stringify(data),
    });
  };
}
const shown = (page: Page) =>
  page.evaluate(async () => {
    const r = await navigator.serviceWorker.getRegistration("/app");
    return ((await r?.getNotifications()) ?? []).map((n) => ({
      title: n.title,
      body: n.body,
      renotify: (n as unknown as { renotify: boolean }).renotify,
      url: n.data.url,
    }));
  });

test("obvestilo pride do naprave, poskusno to potrdi", async ({ page, context }) => {
  await context.grantPermissions(["notifications"]);
  await stubPush(page, "granted");
  await firstStory(page);
  const deliver = await pushService(page);
  await page.getByRole("button", { name: "Vklopi obvestila" }).click();
  await expect(toast(page)).toContainText("Obvestila so vklopljena");
  await deliver({ title: "Obvestila so vklopljena 🌙", body: "Tako.", url: "/app" });
  await expect.poll(() => shown(page)).toHaveLength(1);

  // Večerno zamenja prejšnje in vseeno zazvoni
  await deliver({ title: "Lahko noč, malček! 🌙", body: "Nova pravljica", url: "/app?child=x" });
  await expect
    .poll(() => shown(page))
    .toEqual([
      {
        title: "Lahko noč, malček! 🌙",
        body: "Nova pravljica",
        renotify: true,
        url: "/app?child=x",
      },
    ]);

  await page.getByRole("button", { name: "Nastavitve" }).click();
  await page.getByRole("button", { name: /^Obvestila/ }).click();
  const answered = page.waitForResponse("**/api/web");
  await page.getByRole("button", { name: "Pošlji poskusno obvestilo" }).click();
  expect((await (await answered).json()).push).toBe("sent");
  await deliver({ title: "Obvestila so vklopljena 🌙", body: "Tako.", url: "/app" });
  await expect(page.getByText("Obvestilo je prišlo na to napravo.")).toBeVisible();
});
