/** Naprava starša: podpora obvestil, naročnina in nekaj lokalnih zapisov. Samo v brskalniku. */

export const isIos = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  // iPad se predstavi kot Mac
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

export const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as { standalone?: boolean }).standalone === true;

export const canPush = () =>
  "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** Kaj starš na tej napravi potrebuje za obvestila. */
export function pushNeeds(): "ask" | "granted" | "denied" | "iphone" | "unsupported" {
  if (!canPush()) return isIos() && !isStandalone() ? "iphone" : "unsupported";
  const p = Notification.permission;
  return p === "default" ? "ask" : p;
}

const keyBytes = (key: string) =>
  Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

const registration = () => navigator.serviceWorker.getRegistration("/poslusaj");

/** Obstoječa ali nova naročnina; ob zamenjanem ključu strežnika naredi novo. */
export async function subscribeDevice(serverKey: string): Promise<PushSubscription> {
  await navigator.serviceWorker.register("/sw.js", { scope: "/poslusaj" });
  const { pushManager } = await navigator.serviceWorker.ready;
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
