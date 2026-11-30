import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("ustvari osnutek z narekom, komentarji, verzije in odobritev", async ({ page }) => {
  await login(page);
  await page.goto("/admin/ustvari");
  await page.getByLabel("Svet").selectOption({ label: "Šepetajoči gozd" });
  const kw = page.getByLabel("Ključne besede");
  await kw.fill("zvonček");
  await kw.press("Enter");
  await kw.fill("prvi sneg");
  await kw.press("Enter");
  await expect(page.getByRole("button", { name: "Odstrani zvonček" })).toBeVisible();

  // Narek (lažni mikrofon + testni prepis)
  await page.getByRole("button", { name: "Narekuj" }).click();
  await expect(page.getByText(/Narekovanje · 0:0/)).toBeVisible();
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: "Ustavi" }).click();
  await expect(page.getByLabel("Okvirna zgodba")).toHaveValue(/srebrn zvonček/);

  await page.getByRole("button", { name: "Ustvari osnutek" }).click();
  await expect(page).toHaveURL(/\/admin\/pravljice\/[0-9a-f-]+$/, { timeout: 30000 });
  await expect(page.getByText("v pregledu").first()).toBeVisible();
  for (const label of ["Uvod", "Težava", "Poskusi", "Rešitev", "Umiritev", "Ritual za lahko noč"]) {
    await expect(page.getByRole("heading", { name: label })).toBeVisible();
  }
  const uvodBefore = await page.getByLabel("Besedilo: Uvod").inputValue();
  const tezavaBefore = await page.getByLabel("Besedilo: Težava").inputValue();

  // Besedilni komentar na Težavo
  await page.getByLabel("Komentar: Težava").fill("Naj bo manj napeto.");
  await page.getByRole("button", { name: "Dodaj komentar k odseku Težava" }).click();
  await expect(page.getByText("Naj bo manj napeto.")).toBeVisible();

  // Zvočni komentar na Ritual
  await page.getByRole("button", { name: "Zvočni komentar k odseku Ritual za lahko noč" }).click();
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Ustavi zvočni komentar" }).click();
  await expect(page.getByText(/testni prepis/).first()).toBeVisible({ timeout: 15000 });

  await page.getByRole("button", { name: "AI: upoštevaj komentarje" }).click();
  await expect(page.getByText("Verzija 2")).toBeVisible({ timeout: 30000 });
  await expect(page.getByLabel("Besedilo: Uvod")).toHaveValue(uvodBefore);
  await expect(page.getByLabel("Besedilo: Težava")).not.toHaveValue(tezavaBefore);
  await expect(page.getByText("razrešen").first()).toBeVisible();

  await page.getByRole("button", { name: "Odobri za snemanje" }).click();
  await expect(page.getByText("za snemanje").first()).toBeVisible();

  // Urejanje po odobritvi vrne v pregled
  await page.getByLabel("Besedilo: Uvod").fill(uvodBefore + " Še en stavek.");
  await page.getByRole("button", { name: "Shrani urejanje" }).click();
  await expect(page.getByText("Verzija 3")).toBeVisible();
  await expect(page.getByText("v pregledu").first()).toBeVisible();

  // Knjižnica
  await page.goto("/admin/pravljice");
  await expect(page.getByRole("cell", { name: /Zvezdana/ }).first()).toBeVisible();
});
