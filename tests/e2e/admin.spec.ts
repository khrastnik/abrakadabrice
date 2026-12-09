import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("admin brez prijave preusmeri na prijavo", async ({ page }) => {
  await page.goto("/admin/svetovi");
  await expect(page).toHaveURL(/\/admin\/login/);
});

test("tuj e-mail je zavrnjen", async ({ page }) => {
  await page.goto("/admin/login");
  await page.getByLabel("E-pošta").fill("tujec@example.com");
  await page.getByRole("button", { name: "Pošlji povezavo" }).click();
  await expect(page.getByText("Ta e-mail nima dostopa do admina.")).toBeVisible();
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login/);
});

test("prijava, navigacija in urejanje sveta", async ({ page }) => {
  await login(page);
  // Pregled pove, kaj je naslednji korak, z gumbom.
  await page.goto("/admin");
  const next = page.getByRole("region", { name: "Kaj zdaj" });
  await expect(next).toBeVisible();
  await expect(next.getByRole("link").first()).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Glavna navigacija" });
  for (const item of [
    "Pregled",
    "Ustvari pravljico",
    "Pravljice",
    "Studio",
    "Družine",
    "Dostava",
    "Svetovi",
    "Nastavitve",
  ]) {
    await expect(nav.getByRole("link", { name: new RegExp(item) })).toBeVisible();
  }
  await nav.getByRole("link", { name: /Svetovi/ }).click();
  await expect(page.getByRole("heading", { name: "Svetovi" })).toBeVisible();
  await page.getByRole("link", { name: /Zmajev dol/ }).click();
  const name = page.getByLabel("Ime v WhatsAppu (≤ 24)");
  await expect(name).toHaveValue("Zmajev dol");
  await name.fill("Zmajev dolček");
  await page.getByLabel("Opis v seznamu (≤ 72)").fill("Mali zmaj Iskra se uči leteti");
  await page.getByRole("button", { name: "Dodaj lik" }).click();
  await page.getByLabel("Ime lika 4").fill("Pika");
  await page.getByLabel("Vrsta lika 4").fill("veverica");
  await page.getByRole("button", { name: "Shrani" }).click();
  await expect(page.getByText("Shranjeno.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Ime v WhatsAppu (≤ 24)")).toHaveValue("Zmajev dolček");
  await expect(page.getByLabel("Ime lika 4")).toHaveValue("Pika");
});

test("predolgo ime sveta ni shranjeno", async ({ page }) => {
  await login(page);
  await page.goto("/admin/svetovi");
  await page.getByRole("link", { name: /Šepetajoči gozd/ }).click();
  await page.getByLabel("Ime v WhatsAppu (≤ 24)").fill("To ime je precej predolgo za WhatsApp");
  await page.getByRole("button", { name: "Shrani" }).click();
  await expect(page.getByText(/največ 24 znakov/)).toBeVisible();
});

test("nastavitve: pripovedovalci in ura", async ({ page }) => {
  await login(page);
  await page.goto("/admin/nastavitve");
  await expect(page.getByLabel("Pripovedovalci (ločeni z vejico)")).toHaveValue("Maja, Luka");
  await page.getByLabel("Pripovedovalci (ločeni z vejico)").fill("Maja, Luka, Ana");
  await page.getByLabel("Privzeta ura dostave").fill("19:45");
  await page.getByRole("button", { name: "Shrani nastavitve" }).click();
  await expect(page.getByText("Shranjeno.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Pripovedovalci (ločeni z vejico)")).toHaveValue("Maja, Luka, Ana");
  await expect(page.getByLabel("Privzeta ura dostave")).toHaveValue("19:45");
});
