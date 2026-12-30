import { devices, expect, test } from "@playwright/test";
import { firstStory, heading, stubPush, toast } from "./web-app-helpers";

const { viewport, userAgent, isMobile, hasTouch } = devices["Pixel 7"];
test.use({ viewport, userAgent, isMobile, hasTouch });

test("en tap do pravljice, vklop obvestil, nastavitve in izbris", async ({ page }) => {
  await stubPush(page, "granted");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/landing");
  await page.getByRole("link", { name: "Poslušaj v brskalniku" }).first().click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.locator("body")).not.toContainText(/\bAI\b/);
  await expect(page.locator("input")).toHaveCount(0);

  await firstStory(page);
  await expect(heading(page, "Jutri te čaka nova pravljica")).toBeVisible();
  await page.getByRole("button", { name: "Vklopi obvestila" }).click();
  await expect(toast(page)).toContainText(/Obvestim te (nocoj|jutri) ob \d\d:\d\d/);
  await expect(heading(page, "Za danes je to vse")).toBeVisible();

  // Ena pravljica na dan: osvežitev je ne zamenja
  await page.reload();
  await expect(heading(page, "Za danes je to vse")).toBeVisible();
  await expect(page.getByText(/Obvestim te ob \d\d:\d\d/)).toBeVisible();

  await page.getByRole("button", { name: "Nastavitve" }).click();
  await page.getByRole("button", { name: /^Ime otroka/ }).click();
  await page.getByLabel("Ime ali vzdevek").fill("Zala9");
  await page.getByRole("button", { name: "Shrani" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("do 20 črk");
  await page.getByLabel("Ime ali vzdevek").fill("Zala");
  await page.getByRole("button", { name: "Shrani" }).click();
  await expect(toast(page)).toContainText("Lahko noč, Zala!");

  await page.getByRole("button", { name: /^Ura/ }).click();
  await page.getByRole("button", { name: "20:15" }).click();
  await expect(page.getByRole("button", { name: /^Ura/ })).toContainText("20:15");
  await page.getByRole("button", { name: /^Premor/ }).click();
  await page.getByRole("button", { name: "Do preklica" }).click();
  await expect(page.getByRole("button", { name: /^Premor/ })).toContainText("Do preklica");

  // Tipka Nazaj na telefonu ostane v aplikaciji
  await page.goBack();
  await expect(page.getByText("Obvestila so ustavljena")).toBeVisible();
  await page.getByRole("button", { name: "Vklopi", exact: true }).click();
  await expect(page.getByText("Obvestila so ustavljena")).toBeHidden();

  // Drug svet začne jutri, ker je današnja že poslušana
  const worlds = page.getByRole("group", { name: "V kateri svet gremo jutri?" });
  const note = page.getByRole("note");
  const before = await note.textContent();
  expect(before).toMatch(/^Jutri pride nova pravljica »/);
  // Privzeti svet je odvisen od zaloge, zato test izbere enega od neizbranih
  const other = await worlds.locator('[aria-pressed="false"]').first().textContent();
  await worlds.getByRole("button", { name: other! }).click();
  await expect(worlds.getByRole("button", { name: other! })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(note).not.toHaveText(before!);
  await expect(note).toContainText("Jutri pride nova pravljica »");

  // Drugi otrok ima svojo pravljico
  await page.getByRole("button", { name: "Nastavitve" }).click();
  await page.getByRole("button", { name: /^Dodaj otroka/ }).click();
  await page.getByLabel("Ime ali vzdevek (neobvezno)").fill("Tim");
  await page.getByRole("button", { name: "Dodaj", exact: true }).click();
  await expect(page.getByRole("button", { name: "Tim" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Poslušaj", exact: true })).toBeVisible();

  // Dokler današnja čaka, izbira sveta takoj zamenja pravljico na zaslonu
  const title = await page.getByRole("heading", { level: 1 }).textContent();
  await page
    .getByRole("group", { name: "V kateri svet gremo danes?" })
    .locator('[aria-pressed="false"]')
    .first()
    .click();
  await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(title!);

  await page.getByRole("button", { name: "Nastavitve" }).click();
  await page.getByRole("button", { name: "Izbriši podatke" }).click();
  await page.getByRole("button", { name: "Da, izbriši vse" }).click();
  await expect(page.getByRole("button", { name: "Poslušaj prvo pravljico" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("deljenje pošlje prijatelju splošno povezavo brez podatkov družine", async ({
  page,
  browser,
}) => {
  await page.addInitScript(() => {
    const w = window as unknown as { shared: ShareData[]; refuse?: string };
    w.shared = [];
    navigator.share = async (data) => {
      w.shared.push(data!);
      if (w.refuse) throw new DOMException("", w.refuse);
    };
  });
  await stubPush(page, "granted");
  await firstStory(page);
  await page.getByRole("button", { name: "Ne zdaj" }).click();
  await page.getByRole("button", { name: "Nastavitve" }).click();
  await page.getByRole("button", { name: /^Ime otroka/ }).click();
  await page.getByLabel("Ime ali vzdevek").fill("Zala");
  await page.getByRole("button", { name: "Shrani" }).click();
  await expect(toast(page)).toContainText("Lahko noč, Zala!");
  await page.getByRole("button", { name: /^Povej naprej/ }).click();
  await page.getByRole("button", { name: "Nazaj" }).click();
  await page.getByRole("button", { name: "Povej naprej" }).click();

  const shared = () => page.evaluate(() => (window as unknown as { shared: ShareData[] }).shared);
  await expect.poll(async () => (await shared()).length).toBe(2);
  const [data, second] = await shared();
  expect(second).toEqual(data);
  expect(data.url).toBe(new URL("/app", page.url()).href);
  expect(data.text).toMatch(/^Priporočam Abrakadabrico/);
  expect(JSON.stringify(data)).not.toMatch(/Zala|\bAI\b/);

  // Zaprt meni za deljenje ni napaka in ničesar ne kopira
  await page.evaluate(() => ((window as unknown as { refuse: string }).refuse = "AbortError"));
  await page.getByRole("button", { name: "Povej naprej" }).click();
  await expect.poll(async () => (await shared()).length).toBe(3);
  await expect(page.getByText("Povezava je kopirana")).toHaveCount(0);

  // Prijatelj dobi svoj začetek, ne tujega profila
  const friend = await (await browser.newContext()).newPage();
  await friend.goto(data.url!);
  await expect(friend.getByRole("button", { name: "Poslušaj prvo pravljico" })).toBeVisible();
  await expect(friend.locator('meta[property="og:title"]')).toHaveAttribute(
    "content",
    /Vsak večer nova pravljica/,
  );
  await expect(friend.locator('meta[property="og:image"]')).toHaveCount(1);
  await friend.context().close();
});

test("brez menija za deljenje se povezava kopira", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true }),
  );
  await stubPush(page, "granted");
  await firstStory(page);
  await page.getByRole("button", { name: "Ne zdaj" }).click();
  await page.getByRole("button", { name: "Povej naprej" }).click();
  await expect(toast(page)).toContainText("Povezava je kopirana");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    new URL("/app", page.url()).href,
  );
});

test("izgubljena naročnina se ob obisku sama obnovi, stari naslov se odjavi", async ({ page }) => {
  await stubPush(page, "granted");
  await firstStory(page);
  await page.getByRole("button", { name: "Vklopi obvestila" }).click();
  await expect(toast(page)).toContainText("Obvestila so vklopljena");

  await page.evaluate(async () => {
    localStorage.removeItem("t-sub");
    await navigator.serviceWorker.register("/sw.js", { scope: "/poslusaj" });
  });
  const saved = page.waitForResponse(
    async (r) => r.url().endsWith("/api/web") && (await r.json()).push === "new",
  );
  await page.reload();
  await saved;
  await expect(page.getByText(/Obvestim te ob/)).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(async () =>
        (await navigator.serviceWorker.getRegistrations()).map((r) => new URL(r.scope).pathname),
      ),
    )
    .toEqual(["/app"]);

  // Dovoljenje izklopljeno v telefonu: aplikacija to pokaže in ne trdi, da obvestila delujejo
  await page.evaluate(() => localStorage.setItem("t-perm", "denied"));
  await page.reload();
  await expect(page.getByText("Obvestila na tej napravi ne delujejo več")).toBeVisible();
  await page.getByRole("button", { name: "Vklopi", exact: true }).click();
  await expect(heading(page, "Obvestila so blokirana")).toBeVisible();
});

test("vklop premaga prehodno napako, trajno pojasni in javi strežniku", async ({ page }) => {
  await stubPush(page, "granted");
  await page.addInitScript(() => {
    const ok = PushManager.prototype.subscribe;
    PushManager.prototype.subscribe = async function (o) {
      const left = Number(localStorage.getItem("t-fail") ?? 3);
      if (!left) return ok.call(this, o);
      localStorage.setItem("t-fail", String(left - 1));
      throw new DOMException("Registration failed - push service error", "AbortError");
    };
  });
  await firstStory(page);
  const problem = page.waitForRequest((r) => r.postData()?.includes("pushProblem") ?? false);
  await page.getByRole("button", { name: "Vklopi obvestila" }).click();
  expect((await problem).postDataJSON()).toEqual({
    action: "pushProblem",
    step: "subscribe",
    name: "AbortError",
    message: "Registration failed - push service error",
  });
  await expect(heading(page, "Telefon obvestil še ni vklopil")).toBeVisible();
  await expect(page.getByText("subscribe: AbortError")).toBeVisible();

  await page.evaluate(() => localStorage.setItem("t-fail", "2"));
  await page.getByRole("button", { name: "Poskusi znova" }).click();
  await expect(toast(page)).toContainText("Obvestila so vklopljena");
});

test("zavrnjena obvestila dobijo navodila, »Ne zdaj« ne nadleguje", async ({ page }) => {
  await stubPush(page, "denied");
  await firstStory(page);
  await page.getByRole("button", { name: "Ne zdaj" }).click();
  await expect(heading(page, "Za danes je to vse")).toBeVisible();
  await page.getByRole("button", { name: "Poslušaj še enkrat" }).click();
  await expect(page.getByRole("heading", { name: /Lahko noč, malček/ })).toBeVisible();
  await page.getByRole("button", { name: "Naprej", exact: true }).click();
  await expect(heading(page, "Za danes je to vse")).toBeVisible(); // brez drugega vabila

  await page.getByRole("button", { name: "Vklopi", exact: true }).click();
  await expect(heading(page, "Obvestila so blokirana")).toBeVisible();
  await page.getByRole("button", { name: "Preveri znova" }).click();
  await expect(toast(page)).toContainText("še vedno blokirana");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test("obvestilo odpre pravljico otroka, tuji ključ in tuj zvok ne", async ({ page, context }) => {
  await stubPush(page, "granted");
  await page.goto("/app");
  const first = await page.evaluate(async () => {
    const r = await fetch("/api/web", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "begin" }),
    });
    return (await r.json()).state;
  });
  const child = first.children[0];
  await page.goto(`/app?child=${child.id}`);
  await expect(heading(page, child.today.title)).toBeVisible();
  await page.getByRole("button", { name: "Predvajaj" }).click();
  await expect(page.getByRole("button", { name: "Pavza" })).toBeVisible();

  // Ikona na začetnem zaslonu nima piškotkov, prepozna jo osebni naslov
  const manifest = await page.locator('link[rel="manifest"]').getAttribute("href");
  const { start_url, display, scope } = await (await page.request.get(manifest!)).json();
  expect({ display, scope }).toEqual({ display: "standalone", scope: "/app" });
  await context.clearCookies();
  await page.goto("/app/open?k=ponarejen.kljuc");
  await expect(page.getByRole("button", { name: "Poslušaj prvo pravljico" })).toBeVisible();
  await page.goto(start_url);
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole("button", { name: "Nastavitve" })).toBeVisible();

  expect((await page.request.get("/api/web/audio/neznana")).status()).toBe(404);
});

test.describe("iPhone", () => {
  const iphone = devices["iPhone 14"];
  test.use({ viewport: iphone.viewport, userAgent: iphone.userAgent });

  test("v brskalniku Instagrama napoti v Safari in ne na začetni zaslon", async ({ browser }) => {
    const context = await browser.newContext({
      ...devices["iPhone 15"],
      defaultBrowserType: undefined,
      userAgent: `${devices["iPhone 15"].userAgent} Instagram 350.0.0`,
    } as object);
    const page = await context.newPage();
    await page.addInitScript(() => {
      delete (window as { PushManager?: unknown }).PushManager;
    });
    await firstStory(page);
    await page.getByRole("button", { name: "Vklopi", exact: true }).click();
    await expect(heading(page, "Ta brskalnik ne pošilja obvestil")).toBeVisible();
    await expect(page.getByText("odpri v Safariju")).toBeVisible();
    await context.close();
  });

  test("v Safariju tri koraki do ikone, z ikone vklop obvestil", async ({ page, context }) => {
    // Safari na iPhonu zunaj ikone nima PushManagerja
    await page.addInitScript(() => {
      delete (window as { PushManager?: unknown }).PushManager;
    });
    await firstStory(page);
    await page.getByRole("button", { name: "Vklopi obvestila" }).click();
    await expect(heading(page, "Še trije koraki do obvestil")).toBeVisible();
    const manifest = await page.locator('link[rel="manifest"]').getAttribute("href");
    const { start_url } = await (await page.request.get(manifest!)).json();
    expect(start_url).toMatch(/^\/app\/open\?k=.+/);

    const icon = await (
      await context.browser()!.newContext({
        viewport: iphone.viewport,
        userAgent: iphone.userAgent,
      })
    ).newPage();
    await stubPush(icon, "granted");
    await icon.addInitScript(() =>
      Object.defineProperty(navigator, "standalone", { get: () => true }),
    );
    await icon.goto(new URL(start_url, page.url()).href);
    await expect(heading(icon, "Jutri te čaka nova pravljica")).toBeVisible();
    await icon.getByRole("button", { name: "Vklopi obvestila" }).click();
    await expect(toast(icon)).toContainText("Obvestila so vklopljena");
    await icon.context().close();
  });
});
