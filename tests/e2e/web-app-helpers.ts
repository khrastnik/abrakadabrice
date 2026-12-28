import { expect, type Page } from "@playwright/test";

/** Brskalnik v testu nima prave potisne storitve, zato jo nadomesti naprava v strani. */
export async function stubPush(page: Page, answer: "granted" | "denied") {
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

export const heading = (page: Page, name: string | RegExp) =>
  page.getByRole("heading", { name, level: 1 });
export const toast = (page: Page) => page.getByRole("status");

/** Prvi tap in poslušanje do konca (vzorčne epizode trajajo 3 sekunde). */
export async function firstStory(page: Page) {
  await page.goto("/app");
  await page.getByRole("button", { name: "Poslušaj prvo pravljico" }).click();
  await expect(page.getByRole("button", { name: "Pavza" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Lahko noč, malček/ })).toBeVisible();
  await page.getByRole("button", { name: "Všeč nama je" }).click();
  await page.getByRole("button", { name: "Naprej", exact: true }).click();
}
