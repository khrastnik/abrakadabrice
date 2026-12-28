/** Naprava starša: podpora obvestil, naročnina in nekaj lokalnih zapisov. Samo v brskalniku. */

export const isIos = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  // iPad se predstavi kot Mac
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** Brskalnik v aplikaciji (Instagram, Facebook …): ne pozna obvestil ne ikone na začetnem zaslonu. */
export const isInApp = () =>
  /FBAN|FBAV|FB_IAB|Instagram|TikTok|musical_ly|BytedanceWebview|Snapchat|LinkedInApp|Line\//.test(
    navigator.userAgent,
  );

export const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as { standalone?: boolean }).standalone === true;

export const canPush = () =>
  "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** Kaj starš na tej napravi potrebuje za obvestila. */
export function pushNeeds(): "ask" | "granted" | "denied" | "iphone" | "unsupported" {
  if (!canPush()) return isIos() && !isStandalone() && !isInApp() ? "iphone" : "unsupported";
  const p = Notification.permission;
  return p === "default" ? "ask" : p;
}

const keyBytes = (key: string) =>
  Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

const registration = () => navigator.serviceWorker.getRegistration("/app");

/** Obstoječa ali nova naročnina; ob zamenjanem ključu strežnika naredi novo. */
export async function subscribeDevice(serverKey: string): Promise<PushSubscription> {
  await navigator.serviceWorker.register("/sw.js", { scope: "/app" });
  const { pushManager } = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, no) => setTimeout(() => no(new Error("sw")), 10_000)),
  ]);
  const options = { userVisibleOnly: true, applicationServerKey: keyBytes(serverKey) };
  try {
    return await pushManager.subscribe(options);
  } catch (e) {
    const old = await pushManager.getSubscription();
    if (!old) throw e;
    await old.unsubscribe();
    return pushManager.subscribe(options);
  }
}

export const currentSubscription = async () =>
  canPush() ? ((await (await registration())?.pushManager.getSubscription()) ?? null) : null;

/** Naročnine s prejšnjega naslova aplikacije; brez odjave bi naprava dobila dve obvestili. */
export async function dropOldRegistrations(forget: (endpoint: string) => Promise<unknown>) {
  if (!canPush()) return;
  for (const r of await navigator.serviceWorker.getRegistrations()) {
    if (new URL(r.scope).pathname === "/app") continue;
    const sub = await r.pushManager.getSubscription();
    if (sub) await forget(sub.endpoint);
    await r.unregister();
  }
}

/** Ali je obvestilo v nekaj sekundah prišlo do naprave (sporoči sw.js). Klicati pred pošiljanjem. */
export function pushArrival(ms = 20_000) {
  let done!: (ok: boolean) => void;
  const arrived = new Promise<boolean>((resolve) => (done = resolve));
  const onMessage = (e: MessageEvent) => e.data === "obvestilo" && done(true);
  navigator.serviceWorker.addEventListener("message", onMessage);
  navigator.serviceWorker.startMessages();
  const timer = setTimeout(() => done(false), ms);
  void arrived.then(() => {
    clearTimeout(timer);
    navigator.serviceWorker.removeEventListener("message", onMessage);
  });
  return arrived;
}

export function subscriptionBody(s: PushSubscription) {
  const { endpoint, keys } = s.toJSON();
  return { endpoint: endpoint!, p256dh: keys!.p256dh, auth: keys!.auth };
}

/**
 * Vabilo k obvestilom: po prvi pravljici in še enkrat dve pravljici pozneje, nato nikoli več samo.
 * `choice` je izbira starša na tej napravi.
 */
export type Invite = { choice: "on" | "off" | null; asks: number; askedAt: number };
const NEW: Invite = { choice: null, asks: 0, askedAt: 0 };
const KEY = "abk-web-obvestila";

export function readInvite(): Invite {
  try {
    return { ...NEW, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return NEW;
  }
}

export function writeInvite(i: Invite | null) {
  try {
    if (i) localStorage.setItem(KEY, JSON.stringify(i));
    else localStorage.removeItem(KEY);
  } catch {
    /* zasebno okno */
  }
}

export const shouldInvite = (i: Invite, heard: number) =>
  i.choice === null && heard > 0 && (i.asks === 0 || (i.asks === 1 && heard >= i.askedAt + 2));
