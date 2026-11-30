import { expect, type Page } from "@playwright/test";

export async function login(page: Page, email = "admin@example.com") {
  await page.goto("/admin/login");
  await page.getByLabel("E-pošta").fill(email);
  await page.getByRole("button", { name: "Pošlji povezavo" }).click();
  await expect(page).toHaveURL(/\/admin$/);
}
