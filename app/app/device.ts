/** Naprava starša: podpora obvestil, naročnina, deljenje in nekaj lokalnih zapisov. Samo v brskalniku. */
import { SHARE_TEXT } from "@/modules/web/copy";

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

type InstallEvent = Event & { prompt: () => Promise<unknown> };
let installEvent: InstallEvent | null = null;
// Chrome dogodek pošlje enkrat, kmalu po odprtju strani, zato ga ujamemo že ob nalaganju kode.
if (typeof window !== "undefined")
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    installEvent = e as InstallEvent;
  });

/**
 * Klicati neposredno iz tapa. Odpre okno brskalnika za namestitev; false, če ga ta nima
 * (Safari, Firefox) ali ga je starš na tej strani že zaprl.
 */
export async function promptInstall(): Promise<boolean> {
  const e = installEvent;
  installEvent = null; // isti dogodek okna ne odpre dvakrat
  if (!e) return false;
  try {
    await e.prompt();
    return true;
  } catch {
    return false;
  }
}

export const canPush = () =>
  "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** Kaj starš na tej napravi potrebuje za obvestila. */
export function pushNeeds(): "ask" | "granted" | "denied" | "iphone" | "unsupported" {
  if (!canPush()) return isIos() && !isStandalone() && !isInApp() ? "iphone" : "unsupported";
  const p = Notification.permission;
  return p === "default" ? "ask" : p;
}

/** Kopira naslov; brez dovoljenja za odložišče ga pokaže. */
export async function copyLink(url: string, say: (t: string) => void) {
  try {
    await navigator.clipboard.writeText(url);
    say("Povezava je kopirana.");
  } catch {
    window.prompt("Kopiraj povezavo:", url);
  }
}

/**
 * Klicati neposredno iz tapa. Prijatelj dobi splošni naslov aplikacije, nikoli osebne povezave,
 * ker ta odpre profil družine.
 */
export async function shareApp(say: (t: string) => void) {
  const url = new URL("/app", window.location.origin).href;
  if (navigator.share)
    try {
      return await navigator.share({ title: "Abrakadabrica", text: SHARE_TEXT, url });
    } catch (e) {
      if ((e as Error).name === "AbortError") return; // starš je meni zaprl
    }
  await copyLink(url, say);
}

const keyBytes = (key: string) =>
  Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

const registration = () => navigator.serviceWorker.getRegistration("/app");

/** Kje je vklop na napravi obstal; brez tega strežnik zanj sploh ne izve. */
export class PushSetupError extends Error {
  constructor(
    public step: "sw" | "subscribe",
    public cause: Error,
  ) {
    super(cause.message);
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Premor pred ponovnim poskusom: povezava telefona s potisno storitvijo prvič pogosto ne uspe. */
const RETRY_MS = [1_000, 3_000];

async function pushManager(): Promise<PushManager> {
  try {
    await navigator.serviceWorker.register("/sw.js", { scope: "/app" });
    const ready = await Promise.race([
      navigator.serviceWorker.ready,
      wait(10_000).then(() => {
        throw new Error("sw.js se v 10 s ni zagnal");
      }),
    ]);
    return ready.pushManager;
  } catch (e) {
    throw new PushSetupError("sw", e as Error);
  }
}

/** Obstoječa ali nova naročnina; ob zamenjanem ključu strežnika naredi novo. */
export async function subscribeDevice(serverKey: string): Promise<PushSubscription> {
  const options = { userVisibleOnly: true, applicationServerKey: keyBytes(serverKey) };
  for (let attempt = 0; ; attempt++) {
    const manager = await pushManager();
    try {
      return await manager.subscribe(options);
    } catch (e) {
      await (await manager.getSubscription().catch(() => null))?.unsubscribe().catch(() => {});
      if (attempt >= RETRY_MS.length) throw new PushSetupError("subscribe", e as Error);
      await wait(RETRY_MS[attempt]);
      // Zadnji poskus začne s svežo registracijo, brez ostankov prejšnjih.
      if (attempt === RETRY_MS.length - 1) await (await registration())?.unregister();
    }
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
