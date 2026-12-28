import { devices, expect, test, type Page } from "@playwright/test";

/** Brskalnik v testu nima prave potisne storitve, zato jo nadomesti naprava v strani. */
async function stubPush(page: Page, answer: "granted" | "denied") {
  await page.addInitScript((answer) => {
    const get = (k: string) => localStorage.getItem(k);
    Object.defineProperty(Notification, "permission", { get: () => get("t-perm") ?? "default" });
    Notification.requestPermission = async () => {
      localStorage.setItem("t-perm", answer);
      return answer;
    };
    const sub = () => ({
      endpoint: get("t-sub"),
      toJSON: () => ({
        endpoint: get("t-sub"),
        keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) },
      }),
      unsubscribe: async () => (localStorage.removeItem("t-sub"), true),
    });
    PushManager.prototype.subscribe = async () => {
      if (!get("t-sub"))
        localStorage.setItem("t-sub", `https://fcm.googleapis.com/fcm/send/${Math.random()}`);
      return sub() as unknown as PushSubscription;
    };
    PushManager.prototype.getSubscription = async () =>
      get("t-sub") ? (sub() as unknown as PushSubscription) : null;
  }, answer);
}

const heading = (page: Page, name: string | RegExp) =>
  page.getByRole("heading", { name, level: 1 });
const toast = (page: Page) => page.getByRole("status");

/** Prvi tap in poslušanje do konca (vzorčne epizode trajajo 3 sekunde). */
async function firstStory(page: Page) {
  await page.goto("/app");
  await page.getByRole("button", { name: "Poslušaj prvo pravljico" }).click();
  await expect(page.getByRole("button", { name: "Pavza" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Lahko noč, malček/ })).toBeVisible();
  await page.getByRole("button", { name: "Všeč nama je" }).click();
  await page.getByRole("button", { name: "Naprej", exact: true }).click();
}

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
  await page.getByRole("button", { name: "Druga tema" }).click();
  await page.getByRole("button", { name: /Zvezdni vlakec/ }).click();
  await expect(toast(page)).toContainText("Jutri začneva v svetu »Zvezdni vlakec«");

  // Drugi otrok ima svojo pravljico
  await page.getByRole("button", { name: "Nastavitve" }).click();
  await page.getByRole("button", { name: /^Dodaj otroka/ }).click();
  await page.getByLabel("Ime ali vzdevek (neobvezno)").fill("Tim");
  await page.getByRole("button", { name: "Dodaj", exact: true }).click();
  await expect(page.getByRole("button", { name: "Tim" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Poslušaj", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Nastavitve" }).click();
  await page.getByRole("button", { name: "Izbriši podatke" }).click();
  await page.getByRole("button", { name: "Da, izbriši vse" }).click();
  await expect(page.getByRole("button", { name: "Poslušaj prvo pravljico" })).toBeVisible();
  expect(errors).toEqual([]);
});

/** Potisna storitev v testu: obvestilo preda pravemu sw.js prek razvijalskega vmesnika. */
async function pushService(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const ids: { id: string; scope: string }[] = [];
  cdp.on("ServiceWorker.workerRegistrationUpdated", (e) => {
    for (const r of e.registrations)
      if (!r.isDeleted) ids.push({ id: r.registrationId, scope: new URL(r.scopeURL).pathname });
  });
  await cdp.send("ServiceWorker.enable");
  return async (data: object) => {
    await expect.poll(() => ids.some((r) => r.scope === "/app")).toBe(true);
    await cdp.send("ServiceWorker.deliverPushMessage", {
      origin: new URL(page.url()).origin,
      registrationId: ids.findLast((r) => r.scope === "/app")!.id,
      data: JSON.stringify(data),
    });
  };
}
const shown = (page: Page) =>
  page.evaluate(async () => {
    const r = await navigator.serviceWorker.getRegistration("/app");
    return ((await r?.getNotifications()) ?? []).map((n) => ({
      title: n.title,
      body: n.body,
      renotify: (n as unknown as { renotify: boolean }).renotify,
      url: n.data.url,
    }));
  });

test("obvestilo pride do naprave, poskusno to potrdi", async ({ page, context }) => {
  await context.grantPermissions(["notifications"]);
  await stubPush(page, "granted");
  await firstStory(page);
  const deliver = await pushService(page);
  await page.getByRole("button", { name: "Vklopi obvestila" }).click();
  await expect(toast(page)).toContainText("Obvestila so vklopljena");
  await deliver({ title: "Obvestila so vklopljena 🌙", body: "Tako.", url: "/app" });
  await expect.poll(() => shown(page)).toHaveLength(1);

  // Večerno zamenja prejšnje in vseeno zazvoni
  await deliver({ title: "Lahko noč, malček! 🌙", body: "Nova pravljica", url: "/app?child=x" });
  await expect
    .poll(() => shown(page))
    .toEqual([
      {
        title: "Lahko noč, malček! 🌙",
        body: "Nova pravljica",
        renotify: true,
        url: "/app?child=x",
      },
    ]);

  await page.getByRole("button", { name: "Nastavitve" }).click();
  await page.getByRole("button", { name: /^Obvestila/ }).click();
  const answered = page.waitForResponse("**/api/web");
  await page.getByRole("button", { name: "Pošlji poskusno obvestilo" }).click();
  expect((await (await answered).json()).push).toBe("sent");
  await deliver({ title: "Obvestila so vklopljena 🌙", body: "Tako.", url: "/app" });
  await expect(page.getByText("Obvestilo je prišlo na to napravo.")).toBeVisible();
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
