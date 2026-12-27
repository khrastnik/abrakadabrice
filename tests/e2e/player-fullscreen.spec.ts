import { expect, test, type Page } from "@playwright/test";

test.setTimeout(120_000);

/** Naroči novo družino in vrne pot do predvajalnika prve pravljice. */
async function playerPath(page: Page, phone: string) {
  await page.goto("/landing");
  await page.getByLabel("Tvoja telefonska številka").fill(phone);
  await page.getByRole("button", { name: "Začni v WhatsAppu" }).click();
  await page.getByRole("button", { name: "Da, začni ✨" }).last().click();
  await expect(page.getByTestId("wa-body")).toContainText("Tvoja prva pravljica");
  const href = await page
    .getByRole("link", { name: /Poslušaj/ })
    .last()
    .getAttribute("href");
  return href!.replace(/^https?:\/\/[^/]+/, "");
}

const native = (page: Page) => page.evaluate(() => Boolean(document.fullscreenElement));

test.describe("telefon", () => {
  test.use({ viewport: { width: 390, height: 760 }, isMobile: true, hasTouch: true });

  test("prvi dotik predvajanja vklopi cel zaslon, izklop velja do konca obiska", async ({
    page,
  }) => {
    await page.goto(await playerPath(page, "040 555 201"));
    expect(await native(page)).toBe(false);
    await page.getByRole("button", { name: /Predvajaj|Nadaljuj/ }).tap();
    await expect.poll(() => native(page)).toBe(true);
    await expect(page.getByRole("button", { name: "Pavza" })).toBeVisible();

    await page.getByRole("button", { name: "Zapri cel zaslon" }).tap();
    await expect.poll(() => native(page)).toBe(false);
    await page.getByRole("button", { name: "Pavza" }).tap();
    await page.getByRole("button", { name: /Predvajaj|Nadaljuj/ }).tap();
    await expect(page.getByRole("button", { name: "Pavza" })).toBeVisible();
    expect(await native(page)).toBe(false);

    // Gumb ga vklopi znova; izhod s potezo sistema vrne običajno stran.
    await page.getByRole("button", { name: "Cel zaslon", exact: true }).tap();
    await expect.poll(() => native(page)).toBe(true);
    await page.evaluate(() => document.exitFullscreen());
    await expect(page.getByRole("button", { name: "Cel zaslon", exact: true })).toBeVisible();
  });

  test("prvi dotik kjerkoli vklopi cel zaslon, brez predvajanja", async ({ page }) => {
    await page.goto(await playerPath(page, "040 555 204"));
    await expect(page.getByRole("button", { name: /Predvajaj|Nadaljuj/ })).toBeVisible();
    await page.locator(".player-cover").tap();
    await expect.poll(() => native(page)).toBe(true);
    await expect(page.getByRole("button", { name: /Predvajaj|Nadaljuj/ })).toBeVisible();

    // Po izklopu dotik strani ne vsiljuje več celega zaslona.
    await page.getByRole("button", { name: "Zapri cel zaslon" }).tap();
    await expect.poll(() => native(page)).toBe(false);
    await page.locator(".player-cover").tap();
    await expect(page.getByRole("button", { name: "Cel zaslon", exact: true })).toBeVisible();
    expect(await native(page)).toBe(false);
  });

  test("prvi dotik na gumbu »Cel zaslon« ga vklopi in ne takoj zapre", async ({ page }) => {
    await page.goto(await playerPath(page, "040 555 205"));
    await page.getByRole("button", { name: "Cel zaslon", exact: true }).tap();
    await expect.poll(() => native(page)).toBe(true);
    await expect(page.getByRole("button", { name: "Zapri cel zaslon" })).toBeVisible();
  });

  test("iPhone brez Fullscreen API: ne gre samodejno, gumb razpre predvajalnik čez stran", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Reflect.deleteProperty(Element.prototype, "requestFullscreen");
      Reflect.deleteProperty(Element.prototype, "webkitRequestFullscreen");
    });
    await page.goto(await playerPath(page, "040 555 202"));
    await page.getByRole("button", { name: /Predvajaj|Nadaljuj/ }).tap();
    await expect(page.getByRole("button", { name: "Pavza" })).toBeVisible();
    await expect(page.locator(".player")).not.toHaveClass(/player-full/);

    await page.getByRole("button", { name: "Cel zaslon", exact: true }).tap();
    const box = await page.locator(".player").boundingBox();
    expect(box).toEqual({ x: 0, y: 0, width: 390, height: 760 });
    await expect(page.getByText("Poslušaj spet")).toBeHidden();
    await page.getByRole("button", { name: "Zapri cel zaslon" }).tap();
    await expect(page.locator(".player")).not.toHaveClass(/player-full/);
  });
});

test("računalnik: predvajanje ne vklopi celega zaslona samo od sebe", async ({ page }) => {
  await page.goto(await playerPath(page, "040 555 203"));
  await page.getByRole("button", { name: /Predvajaj|Nadaljuj/ }).click();
  await expect(page.getByRole("button", { name: "Pavza" })).toBeVisible();
  expect(await native(page)).toBe(false);
});
