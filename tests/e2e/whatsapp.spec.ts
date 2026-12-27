import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test.setTimeout(180_000);

test("landing → simuliran WhatsApp → prva pravljica → predvajalnik → MENI → večer → STOP", async ({
  page,
  context,
}) => {
  // Naročilo na spletni strani
  await page.goto("/landing");
  await expect(page.locator("body")).not.toContainText(/\bAI\b/);
  await page.getByLabel("Tvoja telefonska številka").fill("040 555 111");
  await page.getByRole("button", { name: "Začni v WhatsAppu" }).click();
  await expect(page).toHaveURL(/\/chat$/);
  const body = page.getByTestId("wa-body");
  await expect(body).toContainText("Živjo Abrakadabrica ✨");
  await expect(body).toContainText("Živjo! ✨ Sem Abrakadabrica");
  await expect(body).toContainText("Ustaviš z besedo STOP");

  // En tap do prve pravljice
  await page.getByRole("button", { name: "Da, začni ✨" }).last().click();
  await expect(body).toContainText("Tvoja prva pravljica");
  await expect(page.getByTestId("wa-next")).toContainText(/Naslednja pravljica: (nocoj|jutri) ob/);
  await expect(body).toContainText(/Pravljice bodo prihajale vsak večer ob [0-9][0-9]:[0-9][0-9]/);
  await expect(body).not.toContainText("Kako je ime");

  // Predvajalnik iz povezave »Poslušaj«
  const href = await page
    .getByRole("link", { name: /Poslušaj/ })
    .last()
    .getAttribute("href");
  expect(href).toMatch(/\/p\/[A-Za-z0-9]{22}$/);
  const player = await context.newPage();
  await player.goto(href!.replace(/^https?:\/\/[^/]+/, ""));
  await expect(player.getByRole("button", { name: /Predvajaj/ })).toBeVisible();
  await expect(player.getByText(/pripoveduje Maja/)).toBeVisible();
  const audio = await player.request.get(
    `${href!.replace(/^https?:\/\/[^/]+/, "")}`.replace("/p/", "/api/player/") + "/audio",
  );
  expect(audio.status()).toBe(200);
  expect(audio.headers()["content-type"]).toBe("audio/mpeg");
  await player.goto("/p/izmisljenizeton1234567");
  await expect(player.getByRole("heading", { name: "Ta povezava je potekla" })).toBeVisible();
  await player.close();

  // Druga tema
  await page.getByRole("button", { name: "Druga tema" }).last().click();
  await page
    .getByRole("button", { name: /Izberi temo/ })
    .last()
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Zvezdni vlakec/ })
    .click();
  await expect(body).toContainText(
    /Odlično ✓ Naslednja pravljica ob [0-9][0-9]:[0-9][0-9] bo že iz sveta »Zvezdni vlakec«/,
  );

  // MENI → Ime otroka (ime samo prek MENIja)
  await page.getByLabel("Sporočilo").fill("meni");
  await page.getByRole("button", { name: "Pošlji", exact: true }).click();
  await page
    .getByRole("button", { name: /Odpri meni/ })
    .last()
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Ime otroka/ })
    .click();
  await expect(body).toContainText("Napiši ime ali vzdevek otroka.");
  await page.getByLabel("Sporočilo").fill("Zala");
  await page.getByRole("button", { name: "Pošlji", exact: true }).click();
  await expect(body).toContainText("Lahko noč, Zala! 🌙");

  // Pozdrav: povezava do pravljice in gumb Meni v istem sporočilu
  await page.getByLabel("Sporočilo").fill("Živjo");
  await page.getByRole("button", { name: "Pošlji", exact: true }).click();
  await expect(body).toContainText("Živjo, lepo, da si tu!");
  await expect(page.getByRole("link", { name: /\/p\/[A-Za-z0-9]{22}$/ }).last()).toBeVisible();
  await page.getByRole("button", { name: "☰ Meni" }).last().click();
  await expect(body).toContainText("Kaj želiš urediti?");

  // Admin: simuliran naslednji večer
  const admin = await context.newPage();
  await login(admin);
  await admin.goto("/admin/druzine");
  await expect(admin.getByRole("link", { name: /\+386 •• ••• 5111/ })).toBeVisible();
  await admin.goto("/admin/dostava");
  await admin.getByRole("button", { name: "Simuliraj naslednji večer" }).click();
  await expect(admin.getByText(/poslanih [1-9]/)).toBeVisible({ timeout: 15000 });
  await admin.close();

  await expect(body).toContainText(
    "Lahko noč, Zala! 🌙 Naročena pravljica za danes je pripravljena",
    {
      timeout: 10000,
    },
  );
  await expect(body).toContainText("Ustavi: STOP · Nastavitve: MENI");
  await expect(page.getByRole("link", { name: /Poslušaj pravljico/ })).toBeVisible();

  // »Poslušaj spet« na spletni strani predvaja prejšnjo pravljico
  const evening = await page
    .getByRole("link", { name: /Poslušaj pravljico/ })
    .last()
    .getAttribute("href");
  const again = await context.newPage();
  await again.goto(evening!.replace(/^https?:\/\/[^/]+/, ""));
  await again.locator(".precent a").first().click();
  await expect(again).toHaveURL(/\?s=/);
  await expect(again.locator("audio")).toHaveAttribute("src", /\/audio\?s=/);
  const src = await again.locator("audio").getAttribute("src");
  expect((await again.request.get(src!)).status()).toBe(200);
  await again.close();

  // Pošlji kot zvok
  await page.getByRole("button", { name: "Pošlji kot zvok" }).last().click();
  await expect(page.locator("audio").last()).toBeAttached();

  // STOP
  await page.getByLabel("Sporočilo").fill("STOP");
  await page.getByRole("button", { name: "Pošlji", exact: true }).click();
  await expect(body).toContainText("Odjava je potrjena.");
});

test("obstoječe številke drug brskalnik ne more odpreti", async ({ browser }) => {
  const a = await browser.newContext();
  const pa = await a.newPage();
  await pa.goto("/landing");
  await pa.getByLabel("Tvoja telefonska številka").fill("041 777 888");
  await pa.getByRole("button", { name: "Začni v WhatsAppu" }).click();
  await expect(pa).toHaveURL(/\/chat$/);
  const b = await browser.newContext();
  const pb = await b.newPage();
  await pb.goto("/landing");
  await pb.getByLabel("Tvoja telefonska številka").fill("041 777 888");
  await pb.getByRole("button", { name: "Začni v WhatsAppu" }).click();
  await expect(pb.getByText(/že prijavljena/)).toBeVisible();
  await pb.goto("/chat");
  await expect(pb).toHaveURL(/\/landing$/);
  await a.close();
  await b.close();
});

test("seznam testnih številk: neznana številka ne odpre simulacije", async ({ page, browser }) => {
  await login(page);
  await page.goto("/admin/nastavitve");
  await page.getByLabel("Testne številke za simulacijo").fill("040 777 001");
  await page.getByRole("button", { name: "Shrani nastavitve" }).click();
  await expect(page.getByText("Shranjeno.")).toBeVisible();

  const guest = await browser.newPage();
  try {
    await guest.goto("/landing");
    await guest.getByLabel("Tvoja telefonska številka").fill("040 777 002");
    await guest.getByRole("button", { name: "Začni v WhatsAppu" }).click();
    await expect(guest.getByText(/zaprtem preizkusu/)).toBeVisible();
    await expect(guest).toHaveURL(/\/landing/);

    await guest.getByLabel("Tvoja telefonska številka").fill("040 777 001");
    await guest.getByRole("button", { name: "Začni v WhatsAppu" }).click();
    await expect(guest).toHaveURL(/\/chat$/);
  } finally {
    await guest.close();
    // Seznam izprazni, da drugi testi ostanejo odprti.
    await page.getByLabel("Testne številke za simulacijo").fill("");
    await page.getByRole("button", { name: "Shrani nastavitve" }).click();
    await expect(page.getByText("Shranjeno.")).toBeVisible();
  }
});
