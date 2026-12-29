import { devices, expect, test } from "@playwright/test";
import jsQR from "jsqr";

const { viewport, userAgent, isMobile, hasTouch } = devices["Pixel 7"];
const phone = { viewport, userAgent, isMobile, hasTouch };

const GREETING = "Živjo Abrakadabrica ✨";
const text = (href: string | null) => new URL(href!).searchParams.get("text");

test.describe("brez javne številke: začetek v brskalniku", () => {
  test("računalnik: gumb in QR koda do aplikacije, brez povezav do WhatsAppa", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/landing");
    await expect(page.locator("body")).not.toContainText(/\bAI\b/);
    const qr = page.getByRole("img", { name: "QR koda za poslušanje na telefonu" });
    await expect(qr).toBeInViewport({ ratio: 1 });
    // Koda, prebrana kot s kamero telefona, odpre aplikacijo na istem naslovu.
    const { data, size } = await qr.evaluate(async (svg) => {
      const size = 400;
      const img = new Image();
      const xml = new XMLSerializer().serializeToString(svg);
      img.src = `data:image/svg+xml,${encodeURIComponent(xml)}`;
      await img.decode();
      const canvas = Object.assign(document.createElement("canvas"), { width: size, height: size });
      const g = canvas.getContext("2d")!;
      g.drawImage(img, 0, 0, size, size);
      return { data: [...g.getImageData(0, 0, size, size).data], size };
    });
    expect(jsQR(new Uint8ClampedArray(data), size, size)?.data).toBe(
      new URL("/app", page.url()).href,
    );
    await expect(page.locator('a[href*="wa.me"]')).toHaveCount(0);
    const cta = page.getByRole("link", { name: "Poslušaj v brskalniku" }).first();
    await expect(cta).toBeInViewport({ ratio: 1 });
    await expect(page.getByText("V WhatsApp pridemo kmalu").first()).toBeVisible();
    await cta.click();
    await expect(page).toHaveURL(/\/app$/);
  });

  test.describe("telefon", () => {
    test.use(phone);
    test("svet odpre aplikacijo s pravljico iz tega sveta", async ({ page }) => {
      await page.goto("/landing");
      await expect(page.getByRole("img", { name: /QR koda/ })).toHaveCount(0);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
      // Na dnu gumb ne pokrije spečega mesta in noge.
      const sticky = page.locator(".lp-sticky");
      await page.locator("#kako").scrollIntoViewIfNeeded();
      await expect(sticky).toHaveAttribute("data-shown", "true");
      await page.locator("footer").scrollIntoViewIfNeeded();
      await expect(page.locator(".lp-town")).toBeInViewport();
      await expect(sticky).toHaveAttribute("data-shown", "false");
      await page.getByRole("link", { name: "Začni v tem svetu: Zvezdni vlakec" }).tap();
      await expect(page).toHaveURL(/\/app\?world=zvezdni-vlakec$/);
      await page.getByRole("button", { name: "Poslušaj prvo pravljico" }).tap();
      await expect(page.locator(".player-sub").first()).toContainText("Zvezdni vlakec");
    });
  });
});

test.describe("z javno številko: začetek v WhatsAppu", () => {
  test.use({ baseURL: `http://localhost:${Number(process.env.E2E_PORT ?? 3100) + 1}` });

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
    test.use(phone);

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
});
