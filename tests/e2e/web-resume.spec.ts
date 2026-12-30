import { devices, expect, test, type Page } from "@playwright/test";
import { fulfillAudio } from "./web-app-helpers";

const { viewport, userAgent, isMobile, hasTouch } = devices["Pixel 7"];
test.use({ viewport, userAgent, isMobile, hasTouch });

const SLOW = 1500;

/** Počasna mobilna povezava: vsaka zahteva za zvok čaka; vrne števec zahtev. */
async function slowAudio(page: Page) {
  const seen = { requests: 0 };
  await page.route("**/api/web/audio/**", async (r) => {
    seen.requests++;
    await new Promise((ok) => setTimeout(ok, SLOW));
    await fulfillAudio(r, 300).catch(() => {});
  });
  return seen;
}

const at = (page: Page) => page.evaluate(() => document.querySelector("audio")!.currentTime);
const pause = (page: Page) => page.getByRole("button", { name: "Pavza" });

/** Od tapa do trenutka, ko zvok res teče naprej, in kje se je začel. */
async function tapAndMeasure(page: Page, name: RegExp) {
  await page.getByRole("button", { name }).evaluate((b) => {
    const w = window as unknown as { t: Promise<{ ms: number; from: number }> };
    const t0 = performance.now();
    (b as HTMLElement).click();
    w.t = new Promise((ok) => {
      let last = -1;
      const tick = () => {
        const a = document.querySelector("audio");
        if (
          a &&
          !a.paused &&
          a.readyState > 2 &&
          last >= 0 &&
          a.currentTime > last &&
          a.currentTime - last < 1
        )
          return ok({ ms: performance.now() - t0, from: last });
        last = a && !a.paused && a.readyState > 2 ? a.currentTime : -1;
        requestAnimationFrame(tick);
      };
      tick();
    });
  });
  return page.evaluate(() => (window as unknown as { t: Promise<{ ms: number; from: number }> }).t);
}

async function listenTo(page: Page, second: number) {
  await expect(pause(page)).toBeVisible();
  await expect.poll(() => at(page)).toBeGreaterThan(0.2);
  await page.evaluate((s) => (document.querySelector("audio")!.currentTime = s), second);
  await expect.poll(() => at(page)).toBeGreaterThan(second + 0.3);
}

const back = (page: Page) => page.getByRole("button", { name: "Nazaj", exact: true });

test("prva pravljica se po izhodu nadaljuje takoj in na istem mestu", async ({ page }) => {
  const audio = await slowAudio(page);
  await page.goto("/app");
  await page.getByRole("button", { name: "Poslušaj prvo pravljico" }).click();
  await listenTo(page, 46);
  await back(page).click();
  const left = await at(page);
  const before = audio.requests;
  expect(await page.evaluate(() => document.querySelector("audio")!.paused)).toBe(true);

  const r = await tapAndMeasure(page, /^Nadaljuj od 0:4[67]/);
  expect(r.ms).toBeLessThan(500);
  expect(Math.abs(r.from - left)).toBeLessThan(0.5);
  expect(audio.requests).toBe(before);

  // Enako s tipko Nazaj na telefonu
  await page.goBack();
  const again = await tapAndMeasure(page, /^Nadaljuj od 0:4\d/);
  expect(again.ms).toBeLessThan(500);
  expect(audio.requests).toBe(before);

  // Predvajanje s slušalk ali zaklenjenega zaslona po izhodu spet odpre pravljico
  await page.goBack();
  await expect(page.getByRole("button", { name: /^Nadaljuj od/ })).toBeVisible();
  await page.evaluate(() => document.querySelector("audio")!.play());
  await expect(pause(page)).toBeVisible();
});

test("po ponovnem odprtju aplikacije je pravljica že naložena na pravem mestu", async ({
  page,
}) => {
  await slowAudio(page);
  await page.goto("/app");
  await page.getByRole("button", { name: "Poslušaj prvo pravljico" }).click();
  await listenTo(page, 46);
  // Mesto je shranjeno že ob samem tapu: starš lahko stran takoj zapre
  const saved = await pause(page).evaluate((b) => {
    (b as HTMLElement).click();
    return Object.keys(localStorage).filter((k) => k.startsWith("abk-web-")).length;
  });
  expect(saved).toBe(1);
  await page.reload();
  await expect(page.getByRole("button", { name: /^Nadaljuj od 0:4[67]/ })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.querySelector("audio")!.readyState)).toBe(4);
  const r = await tapAndMeasure(page, /^Nadaljuj od/);
  expect(r.ms).toBeLessThan(500);
  expect(Math.floor(r.from)).toBeGreaterThanOrEqual(46);
  expect(r.from).toBeLessThan(48);
});
