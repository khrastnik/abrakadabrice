import { expect, test } from "@playwright/test";

test("zdravje in javna stran", async ({ page, request }) => {
  const res = await request.get("/api/health");
  expect(res.status()).toBe(200);
  expect(await res.json()).toMatchObject({ ok: true, backend: "memory", llm: "fake" });
  await page.goto("/");
  await expect(page).toHaveURL(/\/landing$/);
  await expect(
    page.getByRole("heading", { name: "Vsak večer nova pravljica za lahko noč" }),
  ).toBeVisible();
  await expect(page.locator("body")).not.toContainText(/\bAI\b/);
  await page.getByRole("link", { name: "Zasebnost", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Politika zasebnosti" })).toBeVisible();
  await expect(page.locator("body")).not.toContainText(/\bAI\b/);
});
