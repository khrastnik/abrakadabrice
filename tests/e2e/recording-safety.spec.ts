import fs from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { login } from "./helpers";

/** Snemalec ne sme izgubiti dela (UX pregled 27. 12. 2026, napake 1–8). */
const KEYS = ["uvod", "tezava", "poskusi", "resitev", "umiritev", "ritual"];
const state = (page: Page) => page.getByTestId("rec-state");
const status = (page: Page, key: string) => page.getByTestId(`sec-status-${key}`);

async function draft(page: Page) {
  await page.goto("/admin/ustvari");
  // Drug test isti svet preimenuje (»Zmajev dolček«), strežnik pa je skupen.
  const world = page.getByLabel("Svet").locator("option", { hasText: "Zmajev dol" });
  await page.getByLabel("Svet").selectOption((await world.getAttribute("value"))!);
  await page.getByLabel("Okvirna zgodba").fill("Iskra najde lučko.");
  await page.getByRole("button", { name: "Ustvari osnutek" }).click();
  await expect(page).toHaveURL(/\/admin\/pravljice\/[0-9a-f-]+$/, { timeout: 30000 });
  return page.url().split("/").pop()!;
}

async function approve(page: Page) {
  await page.getByRole("button", { name: "Odobri za snemanje" }).click();
  await expect(page.getByRole("link", { name: /Odpri studio|Objavi v Studiu/ })).toBeVisible();
}

async function uploadAll(page: Page, id: string) {
  for (const sectionKey of KEYS) {
    const res = await page.request.post(`/api/admin/episodes/${id}/takes`, {
      multipart: {
        audio: {
          name: "a.mp3",
          mimeType: "audio/mpeg",
          buffer: fs.readFileSync("tests/fixtures/voice-like.wav"),
        },
        sectionKey,
        durationS: "10",
      },
    });
    expect(res.status()).toBe(200);
  }
}

async function openStudio(page: Page, id: string, query = "") {
  await page.goto(`/admin/studio/${id}${query}`);
  await expect(state(page)).toHaveText("pripravljen", { timeout: 15000 });
}

async function record(page: Page) {
  await page.keyboard.press("r");
  await expect(state(page)).toHaveText("snemanje", { timeout: 15000 });
}

test.beforeEach(({ page }) => login(page));

test("popravek enega odseka po snemanju ohrani druge posnetke", async ({ page }) => {
  const id = await draft(page);
  await approve(page);
  await uploadAll(page, id);
  await page.goto(`/admin/pravljice/${id}`);
  const ritual = page.getByLabel("Besedilo: Ritual za lahko noč");
  await ritual.fill(`${await ritual.inputValue()} Lahko noč.`);
  await page.getByRole("button", { name: "Shrani urejanje" }).click();
  await expect(page.getByText("Verzija 2")).toBeVisible();
  await approve(page);
  await page.goto(`/admin/studio/${id}/objava`);
  await expect(page.getByText(/Manjka: Ritual za lahko noč\./)).toBeVisible();
  await expect(page.getByTestId("take-uvod-1")).toBeVisible();
  await expect(page.getByTestId("take-ritual-1")).toContainText("ni aktualen");
});

test("ponovitev enega odseka se ustavi in ne snema čez naslednjega", async ({ page }) => {
  const id = await draft(page);
  await approve(page);
  await uploadAll(page, id);
  await openStudio(page, id, "?odsek=tezava");
  await record(page);
  await page.waitForTimeout(1200);
  await page.keyboard.press("ArrowRight");
  await expect(state(page)).toHaveText("pripravljen");
  await expect(page.getByText(/Naslednji že ima posnetek/)).toBeVisible();
  await expect(status(page, "tezava")).toHaveText(/2 posnetka/);
  await expect(status(page, "poskusi")).toHaveText(/1 posnetek/);
});

test("izpad omrežja: jasno opozorilo, nov poskus in noben dvojnik", async ({ page }) => {
  const id = await draft(page);
  await approve(page);
  await openStudio(page, id);
  await page.route("**/takes", (r) => r.abort());
  await record(page);
  await page.waitForTimeout(1200);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("upload-error")).toContainText("varno shranjen");
  await expect(page).toHaveURL(new RegExp(`/admin/studio/${id}$`));
  await page.unroute("**/takes");
  await page.getByRole("button", { name: "Poskusi znova" }).click();
  await expect(status(page, "uvod")).toHaveText("1 posnetek");
  await expect(page.getByTestId("upload-error")).toHaveCount(0);

  // Počasna povezava: vsak odsek se naloži natanko enkrat
  await page.route("**/takes", async (r) => {
    await new Promise((x) => setTimeout(x, 2000));
    await r.continue();
  });
  await page.getByRole("button", { name: /Težava/ }).click();
  await record(page);
  for (let i = 0; i < 2; i++) {
    await page.waitForTimeout(700);
    await page.keyboard.press("ArrowRight");
  }
  await page.waitForTimeout(700);
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/objava$/, { timeout: 30000 });
  await expect(page.getByTestId(/^take-/)).toHaveCount(4);
});

test("odhod med snemanjem vpraša; daljši zavržen poskus ostane", async ({ page }) => {
  const id = await draft(page);
  await approve(page);
  await openStudio(page, id);
  await record(page);
  page.once("dialog", (d) => d.dismiss());
  await page.getByRole("link", { name: "← Nazaj" }).click();
  await expect(state(page)).toHaveText("snemanje");
  await page.waitForTimeout(5500);
  await page.keyboard.press("Backspace");
  await expect(status(page, "uvod")).toHaveText("1 posnetek", { timeout: 15000 });
  await expect(state(page)).toHaveText("snemanje", { timeout: 15000 });
  await page.waitForTimeout(1000);
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/objava$/, { timeout: 20000 });
  await expect(page.getByLabel("Posnetek 1 odseka Uvod")).not.toBeChecked();
  await expect(page.getByLabel("Posnetek 2 odseka Uvod")).toBeChecked();
});

test("neshranjeno besedilo preživi prepis drugega odseka in odhod vpraša", async ({ page }) => {
  await draft(page);
  const uvod = page.getByLabel("Besedilo: Uvod");
  await uvod.fill("Moje ročno besedilo.");
  await page.getByRole("button", { name: "Prepiši odsek" }).nth(1).click();
  await page.getByLabel("Navodilo za prepis: Težava").fill("krajše");
  await page.getByRole("button", { name: "Prepiši", exact: true }).click();
  await expect(page.getByText("Verzija 3")).toBeVisible({ timeout: 15000 });
  await expect(uvod).toHaveValue("Moje ročno besedilo.");

  await uvod.fill("Še en popravek.");
  const url = page.url();
  page.once("dialog", (d) => d.dismiss());
  await page.getByRole("link", { name: "Vse pravljice" }).click();
  await expect(uvod).toHaveValue("Še en popravek.");
  expect(page.url()).toBe(url);
});

test("narek in zvočni komentar se ob omejitvi prepišeta, ne izgubita", async ({ page }) => {
  await page.clock.install();
  await page.goto("/admin/ustvari");
  await page.getByRole("button", { name: "Narekuj" }).click();
  await expect(page.getByText(/Narekovanje · 0:0\d \/ 2:00/)).toBeVisible();
  await page.waitForTimeout(800);
  await page.clock.fastForward(121_000);
  await expect(page.getByLabel("Okvirna zgodba")).toHaveValue(/srebrn zvonček/);

  await page.getByRole("button", { name: "Ustvari osnutek" }).click();
  await expect(page).toHaveURL(/\/admin\/pravljice\/[0-9a-f-]+$/, { timeout: 30000 });
  await page.getByRole("button", { name: "Zvočni komentar k odseku Uvod" }).click();
  await expect(page.getByRole("button", { name: "Ustavi zvočni komentar" })).toBeVisible();
  await page.waitForTimeout(800);
  await page.clock.fastForward(61_000);
  await expect(page.getByText(/testni prepis/).first()).toBeVisible({ timeout: 15000 });
});

test("pilot ni na voljo v svetu, ki ga že ima", async ({ page }) => {
  const id = await draft(page);
  await expect(page.getByLabel("Vrsta epizode").locator("option[value=pilot]")).toBeDisabled();
  await page.getByLabel("Vrsta epizode").selectOption("special");
  await expect(page.getByText(/posebna epizoda \(rezerva\)/).first()).toBeVisible();
  await page.goto("/admin/ustvari");
  await expect(page.getByLabel("Epizoda").locator("option[value=pilot]")).toBeDisabled();
  expect(id).toBeTruthy();
});
