import { expect, test, type Page, type Route } from "@playwright/test";

/** Minuta tišine (8 kHz, 8 bit), da se predvajanje med testom ne konča. */
function silence(seconds: number) {
  const n = seconds * 8000;
  const b = Buffer.alloc(44 + n, 128);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + n, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24);
  b.writeUInt32LE(8000, 28);
  b.writeUInt16LE(1, 32);
  b.writeUInt16LE(8, 34);
  b.write("data", 36);
  b.writeUInt32LE(n, 40);
  return b;
}

/** Zvok po delih kot na strežniku; brez tega brskalnik po posnetku ne more skočiti. */
function fulfillAudio(route: Route) {
  const all = silence(60);
  const from = Number(/bytes=(\d+)/.exec(route.request().headers().range ?? "")?.[1] ?? 0);
  return route.fulfill({
    status: 206,
    contentType: "audio/wav",
    headers: {
      "accept-ranges": "bytes",
      "content-range": `bytes ${from}-${all.length - 1}/${all.length}`,
    },
    body: all.subarray(from),
  });
}

async function playerPath(page: Page, phone: string) {
  await page.goto("/chat");
  await page.getByLabel("Tvoja telefonska številka").fill(phone);
  await page.getByRole("button", { name: "Odpri klepet" }).click();
  await page.getByRole("button", { name: "Da, začni ✨" }).last().click();
  await expect(page.getByTestId("wa-body")).toContainText("Tvoja prva pravljica");
  const href = await page
    .getByRole("link", { name: /Poslušaj/ })
    .last()
    .getAttribute("href");
  return href!.replace(/^https?:\/\/[^/]+/, "");
}

const play = (page: Page) => page.getByRole("button", { name: /^(Predvajaj|Nadaljuj)/ });
const pause = (page: Page) => page.getByRole("button", { name: "Pavza" });
const dark = (page: Page) => page.getByRole("button", { name: "Dotakni se za svetlobo" });

test("po napaki »Poskusi znova« z enim dotikom nadaljuje predvajanje", async ({ page }) => {
  const path = await playerPath(page, "040 555 301");
  let broken = true;
  await page.route("**/audio*", (r) => (broken ? r.abort() : fulfillAudio(r)));
  await page.goto(path);
  await play(page).click();
  const retry = page.getByRole("button", { name: "Poskusi znova" });
  await expect(retry).toBeVisible();
  // Tudi po več neuspelih poskusih gumb ostane.
  for (let i = 0; i < 2; i++) {
    const failed = page.waitForEvent("requestfailed", (r) => r.url().includes("/audio"));
    await retry.click();
    await failed;
  }
  await expect(retry).toBeVisible();
  await expect(page.getByText("Napiši ZVOK v WhatsApp")).toBeVisible();
  broken = false;
  await retry.click();
  await expect(pause(page)).toBeVisible();
  await expect(retry).toBeHidden();
});

test("zaslon se po dotiku spet zatemni in po koncu ostane temen", async ({ page }) => {
  const path = await playerPath(page, "040 555 302");
  await page.route("**/audio*", fulfillAudio);
  await page.clock.install();
  await page.goto(path);
  await play(page).click();
  await expect(pause(page)).toBeVisible();
  await page.clock.runFor(10_500);
  await expect(dark(page)).toBeVisible();

  await dark(page).click();
  await expect(dark(page)).toBeHidden();
  await page.clock.runFor(8_000);
  await page.getByRole("button", { name: "Naprej 15 sekund" }).click();
  await page.clock.runFor(8_000);
  await expect(dark(page)).toBeHidden(); // dotik je odštevanje začel znova
  await page.clock.runFor(2_500);
  await expect(dark(page)).toBeVisible();

  await page.evaluate(() => {
    const a = document.querySelector("audio")!;
    a.currentTime = a.duration - 0.2;
  });
  await expect(page.getByRole("heading", { name: /Lahko noč/ })).toBeAttached();
  await expect(dark(page)).toBeVisible();
});

test("potekla povezava vodi v pravi WhatsApp", async ({ page }) => {
  await page.goto("/p/aaaaaaaaaaaaaaaaaaaaaa");
  await expect(page.getByRole("heading", { name: "Ta povezava je potekla" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Odpri WhatsApp" })).toHaveAttribute(
    "href",
    /^https:\/\/wa\.me\/\d+\?text=/,
  );
});
