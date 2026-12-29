import { devices, expect, test, type Page } from "@playwright/test";
import { firstStory, heading, stubPush, toast } from "./web-app-helpers";

const { viewport, userAgent, isMobile, hasTouch } = devices["Pixel 7"];
test.use({ viewport, userAgent, isMobile, hasTouch });

const row = (page: Page) => page.getByRole("button", { name: /^Namesti aplikacijo/ });

async function settings(page: Page) {
  await page.getByRole("button", { name: "Ne zdaj" }).click();
  await page.getByRole("button", { name: "Nastavitve" }).click();
  await expect(heading(page, "Nastavitve")).toBeVisible();
}

/** Testni Chrome namestitve ne ponudi sam, zato dogodek sproži test. */
const offer = (page: Page, outcome: "accepted" | "dismissed") =>
  page.evaluate((outcome) => {
    const w = window as unknown as { prompts: number };
    w.prompts ??= 0;
    const e = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
      userChoice: Promise.resolve({ outcome }),
      prompt: async () => {
        w.prompts++;
        if (outcome === "accepted")
          setTimeout(() => window.dispatchEvent(new Event("appinstalled")));
        return { outcome };
      },
    });
    window.dispatchEvent(e);
  }, outcome);
const prompts = (page: Page) =>
  page.evaluate(() => (window as unknown as { prompts: number }).prompts);

test("Android: vrstica v nastavitvah odpre okno za namestitev in po njej izgine", async ({
  page,
}) => {
  await stubPush(page, "granted");
  await firstStory(page);
  await offer(page, "accepted");
  await settings(page);
  await row(page).click();
  await expect(toast(page)).toContainText("Abrakadabrica je nameščena");
  expect(await prompts(page)).toBe(1);
  await expect(row(page)).toHaveCount(0);
});

test("Android: preklicano okno se ne ponovi, naslednji tap pokaže korake", async ({ page }) => {
  await stubPush(page, "granted");
  await firstStory(page);
  await offer(page, "dismissed");
  await settings(page);
  await row(page).click();
  await expect.poll(() => prompts(page)).toBe(1);
  await expect(heading(page, "Nastavitve")).toBeVisible();

  await row(page).click();
  await expect(heading(page, "Namesti aplikacijo")).toBeVisible();
  await expect(page.getByText("Dodaj na začetni zaslon")).toBeVisible();
  expect(await prompts(page)).toBe(1);
  await page.getByRole("button", { name: "Nazaj" }).click();
  await expect(heading(page, "Nastavitve")).toBeVisible();
});

test("manifest je v glavi strani, sicer Chrome namestitve ne ponudi", async ({ page }) => {
  // Napaka se je pokazala šele pri drugem prenosu strani.
  for (let i = 0; i < 3; i++) {
    const html = await (await page.request.get("/app")).text();
    expect(html.split("</head>")[0]).toContain('rel="manifest"');
  }
});

test("v nameščeni aplikaciji vrstice ni", async ({ page }) => {
  await stubPush(page, "granted");
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "standalone", { get: () => true }),
  );
  await firstStory(page);
  await settings(page);
  await expect(page.getByRole("button", { name: /^Povej naprej/ })).toBeVisible();
  await expect(row(page)).toHaveCount(0);
});

test.describe("iPhone", () => {
  const iphone = devices["iPhone 14"];
  test.use({ viewport: iphone.viewport, userAgent: iphone.userAgent });

  test("v Safariju pokaže korake, ikona pa odpre isti profil", async ({ page }) => {
    await page.addInitScript(() => {
      delete (window as { PushManager?: unknown }).PushManager;
    });
    await firstStory(page);
    await settings(page);
    await row(page).click();
    await expect(heading(page, "Namesti aplikacijo")).toBeVisible();
    await expect(page.getByText("Tapni Deli")).toBeVisible();
    const manifest = await page.locator('link[rel="manifest"]').getAttribute("href");
    const { start_url } = await (await page.request.get(manifest!)).json();
    expect(start_url).toMatch(/^\/app\/open\?k=.+/);
  });

  test("v brskalniku druge aplikacije napoti v Safari", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: iphone.viewport,
      userAgent: `${iphone.userAgent} Instagram 350.0.0`,
    });
    const page = await context.newPage();
    await page.addInitScript(() => {
      delete (window as { PushManager?: unknown }).PushManager;
    });
    await firstStory(page);
    await page.getByRole("button", { name: "Nastavitve" }).click();
    await row(page).click();
    await expect(page.getByText("odpri v Safariju")).toBeVisible();
    await expect(page.getByRole("button", { name: "Kopiraj osebno povezavo" })).toBeVisible();
    await context.close();
  });
});
