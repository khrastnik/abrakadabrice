import { expect, test, type Page } from "@playwright/test";
import { login } from "./helpers";

/** Ponovitev od stavka in poslušanje v studiu. Posnetek: 1,5 s govora, 0,5 s premora. */
const state = (page: Page) => page.getByTestId("rec-state");
const button = (page: Page, name: RegExp) => page.getByRole("button", { name });

async function recordFor(page: Page, ms: number) {
  await login(page);
  await page.goto("/admin/ustvari");
  // Drug test isti svet preimenuje, strežnik pa je skupen.
  const world = page.getByLabel("Svet").locator("option", { hasText: "Zmajev dol" });
  await page.getByLabel("Svet").selectOption((await world.getAttribute("value"))!);
  await page.getByLabel("Okvirna zgodba").fill("Iskra najde lučko.");
  await page.getByRole("button", { name: "Ustvari osnutek" }).click();
  await expect(page).toHaveURL(/\/admin\/pravljice\/[0-9a-f-]+$/, { timeout: 30000 });
  const id = page.url().split("/").pop()!;
  await page.getByRole("button", { name: "Odobri za snemanje" }).click();
  await expect(page.getByRole("link", { name: /Odpri studio/ })).toBeVisible();
  await page.goto(`/admin/studio/${id}`);
  await expect(state(page)).toHaveText("pripravljen", { timeout: 15000 });
  await page.keyboard.press("r");
  await expect(state(page)).toHaveText("snemanje", { timeout: 15000 });
  await page.waitForTimeout(ms);
}

/** Dolžina posnetka, ki ga studio predvaja. */
const takeSeconds = (page: Page) =>
  page.evaluate(async () => {
    const data = await (await fetch(document.querySelector("audio")!.src)).arrayBuffer();
    return (await new OfflineAudioContext(1, 48000, 48000).decodeAudioData(data)).duration;
  });

test("popravek obreže do premora, nadaljuje in posnetek se posluša v studiu", async ({ page }) => {
  await recordFor(page, 7000);
  await page.keyboard.press("p");
  await expect(state(page)).toHaveText("popravek");
  await expect(button(page, /Še malo nazaj/)).toBeEnabled();
  await page.keyboard.press("p");
  await page.keyboard.press("ArrowRight"); // med popravkom ne zaključi odseka
  await expect(state(page)).toHaveText("popravek");
  await page.keyboard.press("Space");
  await expect(state(page)).toHaveText("odštevanje");
  await expect(state(page)).toHaveText("snemanje", { timeout: 6000 });
  await page.waitForTimeout(1000);
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("sec-status-uvod")).toHaveText(/1 posnetek/, { timeout: 20000 });
  await expect(page.getByText("Odsek 2 / 6")).toBeVisible();

  // Drugi odsek zavržemo prek popravka na začetek; nato poslušanje prvega.
  await page.waitForTimeout(500);
  await page.keyboard.press("Space");
  await expect(button(page, /Poslušaj Uvod/)).toBeDisabled();
  await page.reload({ waitUntil: "commit" }).catch(() => undefined);
  await expect(state(page)).toHaveText("pripravljen", { timeout: 15000 });
  await page.keyboard.press("l");
  await expect(button(page, /Ustavi odsek|■ Ustavi/)).toBeVisible();
  const s = await takeSeconds(page);
  // Ohranjen je del pred rezom (vsaj en stavek), izrezani konec pa ne.
  expect(s).toBeGreaterThan(2.2);
  expect(s).toBeLessThan(6.9);
});

test("preklic popravka vrne cel posnetek, tap na začetek ponovi od začetka", async ({ page }) => {
  await recordFor(page, 5000);
  await page.keyboard.press("p");
  await expect(state(page)).toHaveText("popravek");
  await page.keyboard.press("Escape");
  await expect(state(page)).toHaveText("pavza");
  await page.locator(".prompter [data-tap]").first().click();
  await expect(state(page)).toHaveText("popravek");
  await expect(button(page, /Še malo nazaj/)).toBeDisabled();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Space");
  await expect(state(page)).toHaveText("snemanje");
  await page.keyboard.press("ArrowRight");
  await expect(button(page, /Poslušaj Uvod/)).toBeVisible({ timeout: 20000 });
  // Vrstica s stanjem ostane vidna tudi po pomiku besedila.
  await expect(state(page)).toBeInViewport();
});
