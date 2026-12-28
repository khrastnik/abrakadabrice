import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { login } from "./helpers";

test.setTimeout(360_000);

async function approvedEpisode(page: Page, world: string) {
  await page.goto("/admin/ustvari");
  await page.getByLabel("Svet").selectOption({ label: world });
  await page.getByLabel("Okvirna zgodba").fill("Iskra prvič poleti čisto malo nad travnikom.");
  await page.getByRole("button", { name: "Ustvari osnutek" }).click();
  await expect(page).toHaveURL(/\/admin\/pravljice\/[0-9a-f-]+$/, { timeout: 30000 });
  await page.getByRole("button", { name: "Odobri za snemanje" }).click();
  await expect(page.getByText("za snemanje").first()).toBeVisible();
  return page.url().split("/").pop()!;
}

const status = (page: Page, label: string) => page.getByTestId(`sec-status-${label}`);

test("studio: 6 odsekov, ponovitev, zaprt zavihek, objava in glasnost", async ({
  page,
  context,
}) => {
  await context.route("**/test-model/*.onnx", (r) =>
    r.fulfill({
      path: path.resolve("tests/fixtures", path.basename(r.request().url())),
      contentType: "application/octet-stream",
    }),
  );
  await login(page);
  const id = await approvedEpisode(page, "Zvezdni vlakec");

  await page.goto(`/admin/studio/${id}`);
  await expect(page.getByRole("button", { name: /Snemaj/ })).toBeEnabled({ timeout: 15000 });
  await expect(page.getByText("Odsek 1 / 6")).toBeVisible();

  // Preizkus mikrofona predvaja studijski zvok, kot bo ob objavi
  await page.getByRole("button", { name: "Preizkus mikrofona" }).click();
  await expect(page.getByRole("button", { name: "Predvajam …" })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("Studijski zvok ni na voljo")).toBeHidden();
  await expect(page.getByRole("button", { name: "Preizkus mikrofona" })).toBeEnabled({
    timeout: 30_000,
  });

  // Prvi odsek: šum ozadja (2 s) + odštevanje 3-2-1, nato snemanje
  await page.keyboard.press("r");
  await expect(page.getByText(/Šum ozadja/)).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId("rec-state")).toHaveText("snemanje", { timeout: 15000 });
  await page.waitForTimeout(1500);
  // Pavza in nadaljevanje
  await page.keyboard.press("Space");
  await expect(page.getByTestId("rec-state")).toHaveText("pavza");
  await page.keyboard.press("Space");
  await expect(page.getByTestId("rec-state")).toHaveText("snemanje");
  await page.waitForTimeout(800);
  // Naslednji odsek (snemanje teče naprej)
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText("Odsek 2 / 6")).toBeVisible();
  await expect(status(page, "uvod")).toHaveText(/1 posnetek/, { timeout: 20000 });
  await expect(page.getByTestId("take-quality")).toContainText(/Uvod: .*šum -?[0-9]/);
  await page.waitForTimeout(1200);
  await page.keyboard.press("ArrowRight");
  await expect(status(page, "tezava")).toHaveText(/1 posnetek/, { timeout: 20000 });
  await page.waitForTimeout(1000);
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(new RegExp(`/admin/studio/${id}/objava`), { timeout: 20000 });
  await expect(page.getByTestId("take-poskusi-1")).toBeVisible({ timeout: 20000 });

  // Zaprt zavihek: nova stran ohrani že posnete odseke
  await page.close();
  const page2 = await context.newPage();
  await page2.goto(`/admin/studio/${id}`);
  for (const k of ["uvod", "tezava", "poskusi"]) {
    await expect(status(page2, k)).toHaveText(/1 posnetek/, { timeout: 20000 });
  }
  await expect(status(page2, "resitev")).toHaveText(/ni posnetka/);

  // Preostali odseki: klik na odsek 4, snemaj do konca
  await expect(page2.getByRole("button", { name: /Snemaj/ })).toBeEnabled({ timeout: 15000 });
  await page2.getByRole("button", { name: /Rešitev/ }).click();
  await expect(page2.getByText("Odsek 4 / 6")).toBeVisible();
  await page2.keyboard.press("r");
  await expect(page2.getByTestId("rec-state")).toHaveText("snemanje", { timeout: 15000 });
  for (const k of ["resitev", "umiritev"]) {
    await page2.waitForTimeout(1000);
    await page2.keyboard.press("ArrowRight");
    await expect(status(page2, k)).toHaveText(/1 posnetek/, { timeout: 20000 });
  }
  await page2.waitForTimeout(1000);
  await page2.keyboard.press("Escape");
  await expect(page2).toHaveURL(new RegExp(`/admin/studio/${id}/objava`), { timeout: 20000 });
  await expect(page2.getByTestId("take-ritual-1")).toBeVisible({ timeout: 20000 });
  await expect(page2.getByTestId("quality-ritual-1")).toContainText(/šum -?[0-9]/);

  // Ponovi en odsek (Težava) iz poslušanja
  await page2.getByRole("link", { name: "Ponovi odsek Težava" }).click();
  await expect(page2.getByText("Odsek 2 / 6")).toBeVisible({ timeout: 15000 });
  await expect(page2.getByRole("button", { name: /Snemaj/ })).toBeEnabled({ timeout: 15000 });
  await page2.keyboard.press("Backspace");
  await expect(page2.getByTestId("rec-state")).toHaveText("snemanje", { timeout: 15000 });
  await page2.waitForTimeout(1200);
  await page2.keyboard.press("Escape");
  await expect(page2).toHaveURL(/\/objava/, { timeout: 20000 });
  await expect(page2.getByTestId("take-tezava-2")).toBeVisible({ timeout: 20000 });
  await expect(page2.getByLabel("Posnetek 2 odseka Težava")).toBeChecked();

  // Studijski zvok: predogled da izvirnik in obdelan posnetek; brez njega samo enega
  await expect(page2.getByLabel("Studijski zvok", { exact: true })).toBeChecked();
  await page2.getByRole("button", { name: "Predogled celote" }).click();
  const before = page2.getByLabel("Prej (izvirni posnetek)");
  const after = page2.getByLabel("Potem (studijski zvok)");
  await expect(after).toBeVisible({ timeout: 90_000 });
  await expect(before).toBeVisible();
  // Osvežitev strani ne izniči obdelave: drugič modela ne potrebuje.
  await context.unroute("**/test-model/*.onnx");
  await page2.evaluate(() => caches.delete("abk-studio-model"));
  await page2.reload();
  await page2.getByRole("button", { name: "Predogled celote" }).click();
  await expect(after).toBeVisible({ timeout: 30_000 });
  await page2.getByLabel("Studijski zvok", { exact: true }).uncheck();
  await expect(after).toBeHidden();
  await page2.getByRole("button", { name: "Predogled celote" }).click();
  await expect(page2.getByLabel("Predogled", { exact: true })).toBeVisible({ timeout: 30_000 });
  await page2.getByLabel("Studijski zvok", { exact: true }).check();

  // Objava
  await page2.getByLabel("Pripovedovalec").selectOption("Maja");
  await page2.getByRole("button", { name: "Objavi v knjižnico" }).click();
  await expect(page2).toHaveURL(new RegExp(`/admin/pravljice/${id}$`), { timeout: 60000 });
  await expect(page2.getByText("objavljeno").first()).toBeVisible();
  const audioSrc = await page2.locator("audio").first().getAttribute("src");
  expect(audioSrc).toBeTruthy();

  // Predvajljiv MP3 in glasnost −16 LUFS ± 1 (ffmpeg ebur128)
  const res = await page2.request.get(audioSrc!);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("audio/mpeg");
  const body = await res.body();
  const file = path.join(os.tmpdir(), `abk-${id}.mp3`);
  fs.writeFileSync(file, body);
  // Predvajljivost: brskalnik dekodira objavljeni MP3.
  const duration = await page2.evaluate(async (src) => {
    const data = await (await fetch(src)).arrayBuffer();
    const buf = await new OfflineAudioContext(1, 48000, 48000).decodeAudioData(data);
    return buf.duration;
  }, audioSrc!);
  expect(duration).toBeGreaterThan(5);
  const run = spawnSync(
    "ffmpeg",
    ["-hide_banner", "-nostats", "-i", file, "-af", "ebur128", "-f", "null", "-"],
    {
      encoding: "utf8",
    },
  );
  test.skip(run.error !== undefined, "ffmpeg ni na voljo");
  const ffmpegOut = `${run.stdout}${run.stderr}`;
  const m = [...ffmpegOut.matchAll(/I:\s+(-?\d+(?:\.\d+)?) LUFS/g)].pop();
  expect(m, "ebur128 povzetek").toBeTruthy();
  expect(Number(m![1])).toBeGreaterThan(-17);
  expect(Number(m![1])).toBeLessThan(-15);
  const info = execFileSync(
    "ffprobe",
    ["-v", "error", "-show_entries", "stream=channels,bit_rate", "-of", "csv=p=0", file],
    {
      encoding: "utf8",
    },
  );
  expect(info.trim()).toMatch(/^1,6\d{4}$/);

  // Že objavljena pravljica: zamenja se samo zvok
  await page2.getByRole("link", { name: "Izboljšaj zvok" }).click();
  await expect(page2).toHaveURL(/\/objava$/);
  await expect(page2.getByRole("link", { name: /Ponovi odsek/ })).toHaveCount(0);
  page2.once("dialog", (d) => void d.accept());
  await page2.getByRole("button", { name: "Zamenjaj zvok v knjižnici" }).click();
  await expect(page2).toHaveURL(new RegExp(`/admin/pravljice/${id}$`), { timeout: 60000 });
});
