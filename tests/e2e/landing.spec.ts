import { devices, expect, test } from "@playwright/test";

const GREETING = "Živjo Abrakadabrica ✨";
const text = (href: string | null) => new URL(href!).searchParams.get("text");

test("računalnik: QR koda v prvem zaslonu, svet odpre svojo kodo", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/landing");
  await expect(page.locator("body")).not.toContainText(/\bAI\b/);
  await expect(page.locator("input")).toHaveCount(0);
  const qr = page.getByRole("img", { name: "QR koda za začetek v WhatsAppu" }).first();
  await expect(qr).toBeInViewport({ ratio: 1 });
  const here = page.getByRole("link", { name: "Odpri WhatsApp na tej napravi" }).first();
  expect(text(await here.getAttribute("href"))).toBe(GREETING);

  await page.getByRole("link", { name: "Začni v tem svetu: Zvezdni vlakec" }).click();
  const dialog = page.getByRole("dialog", { name: "Zvezdni vlakec" });
  await expect(dialog.getByRole("img", { name: "QR koda za svet Zvezdni vlakec" })).toBeVisible();
  expect(text(await dialog.getByRole("link").getAttribute("href"))).toBe("Začni: Zvezdni vlakec");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/landing$/);
});

test.describe("telefon", () => {
  const { viewport, userAgent, isMobile, hasTouch } = devices["Pixel 7"];
  test.use({ viewport, userAgent, isMobile, hasTouch });

  test("en tap odpre WhatsApp z napisanim pozdravom, brez vnosa številke", async ({
    page,
    context,
  }) => {
    const opened: string[] = [];
    await context.route("https://wa.me/**", (route) => {
      opened.push(route.request().url());
      return route.fulfill({ body: "WhatsApp" });
    });
    await page.goto("/landing");
    await expect(page.locator("input")).toHaveCount(0);
    await expect(page.getByRole("img", { name: /QR koda/ })).toHaveCount(0);
    const cta = page.getByRole("link", { name: "Začni v WhatsAppu" });
    await expect(cta.first()).toBeInViewport({ ratio: 1 });
    await cta.first().tap();
    await expect(page).toHaveURL(/wa\.me/);
    expect(text(opened[0])).toBe(GREETING);

    await page.goto("/landing");
    await page.getByRole("link", { name: "Začni v tem svetu: Šepetajoči gozd" }).tap();
    await expect(page).toHaveURL(/wa\.me/);
    expect(text(opened[1])).toBe("Začni: Šepetajoči gozd");
  });

  test("gumb ostane pri roki med branjem in stran nima vodoravnega drsenja", async ({ page }) => {
    await page.goto("/landing");
    const sticky = page.locator(".lp-sticky");
    await expect(sticky).toHaveAttribute("data-shown", "false");
    await page.locator("#kako").scrollIntoViewIfNeeded();
    await expect(sticky).toHaveAttribute("data-shown", "true");
    await page.locator("footer").scrollIntoViewIfNeeded();
    await expect(sticky).toHaveAttribute("data-shown", "false");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  });
});
