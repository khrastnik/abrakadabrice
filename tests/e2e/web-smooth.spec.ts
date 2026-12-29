import { devices, expect, test, type Page } from "@playwright/test";
import { fulfillAudio } from "./web-app-helpers";

const { viewport, userAgent, isMobile, hasTouch } = devices["Pixel 7"];
test.use({ viewport, userAgent, isMobile, hasTouch });

async function openStory(page: Page) {
  await page.route("**/api/web/audio/**", (r) => fulfillAudio(r, 300));
  await page.goto("/app");
  await page.getByRole("button", { name: "Poslušaj prvo pravljico" }).tap();
  await expect(page.getByRole("button", { name: "Pavza" })).toBeVisible();
  await expect.poll(() => now(page)).toBeGreaterThan(0.2);
}
const now = (page: Page) => page.evaluate(() => document.querySelector("audio")!.currentTime);

test("cel zaslon ne premakne predvajalnika", async ({ page }) => {
  await openStory(page);
  const native = () => page.evaluate(() => Boolean(document.fullscreenElement));
  await expect.poll(native).toBe(true);
  const main = page.getByRole("button", { name: "Pavza" });
  const inside = await main.boundingBox();
  await page.getByRole("button", { name: "Zapri cel zaslon" }).tap();
  await expect.poll(native).toBe(false);
  await expect(page.getByRole("button", { name: "Cel zaslon", exact: true })).toBeVisible();
  expect((await main.boundingBox())!.y).toBeCloseTo(inside!.y, 0);
});

test("drsnik med vlečenjem sledi prstu, zvok skoči enkrat ob spustu", async ({ page }) => {
  await openStory(page);
  await page.evaluate(() => {
    const w = window as unknown as { seeks: number };
    w.seeks = 0;
    document.querySelector("audio")!.addEventListener("seeking", () => w.seeks++);
  });
  const box = (await page.getByLabel("Napredek").boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + 8, y);
  await page.mouse.down();
  for (const part of [0.2, 0.35, 0.5]) await page.mouse.move(box.x + box.width * part, y);
  // Predvajanje medtem teče, drsnik pa ostane pod prstom.
  await page.waitForTimeout(600);
  expect(Number(await page.getByLabel("Napredek").inputValue())).toBeGreaterThan(130);
  expect(await now(page)).toBeLessThan(20);
  await page.mouse.up();
  await expect.poll(() => now(page)).toBeGreaterThan(130);
  expect(await page.evaluate(() => (window as unknown as { seeks: number }).seeks)).toBe(1);
});

test("prehodi zaslonov in listov se zaključijo in ne pustijo sledi", async ({ page }) => {
  await openStory(page);
  await expect(page.locator(".w-view")).toHaveAttribute("data-nav", "forward");
  await page.getByRole("button", { name: "Nazaj", exact: true }).tap();
  const later = page.getByRole("button", { name: "Ne zdaj" });
  await later
    .or(page.getByRole("button", { name: "Nastavitve" }))
    .first()
    .waitFor();
  if (await later.isVisible()) await later.tap();
  await page.getByRole("button", { name: "Nastavitve" }).tap();
  await page.getByRole("button", { name: /Ime otroka/ }).tap();
  const sheet = page.locator("dialog.w-sheet");
  await expect(sheet).toBeVisible();
  // Med zapiranjem list zdrsne navzdol, nato izgine s strani.
  const moving = await sheet.evaluate(async (d: HTMLDialogElement) => {
    await Promise.all(d.getAnimations().map((a) => a.finished));
    d.querySelector<HTMLButtonElement>('[aria-label="Zapri"]')!.click();
    return d.getAnimations().length;
  });
  expect(moving).toBeGreaterThan(0);
  await expect(sheet).toHaveCount(0);

  // Hiter tap na isto ali drugo vrstico med zapiranjem odpre nov list, ne izgubi se.
  for (const next of [/Ime otroka/, /Svet pravljic/]) {
    await page.getByRole("button", { name: /Ime otroka/ }).tap();
    await sheet.evaluate((d: HTMLDialogElement) => d.close());
    await page.getByRole("button", { name: next }).evaluate((b: HTMLElement) => b.click());
    await page.waitForTimeout(600);
    await expect(sheet).toHaveCount(1);
    await expect(sheet).toBeVisible();
    await page.getByRole("button", { name: "Zapri" }).tap();
    await expect(sheet).toHaveCount(0);
  }
});

test("ob izklopljenih animacijah se list zapre takoj", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openStory(page);
  await page.goBack();
  await page.getByRole("button", { name: "Nastavitve" }).tap();
  await page.getByRole("button", { name: /Ime otroka/ }).tap();
  const sheet = page.locator("dialog.w-sheet");
  expect(await sheet.evaluate((d) => d.getAnimations().length)).toBe(0);
  await page.getByRole("button", { name: "Zapri" }).tap();
  await expect(sheet).toHaveCount(0);
});
