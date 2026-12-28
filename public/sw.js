// Večerno obvestilo spletne aplikacije /app. Strani in zvoka ne shranjuje.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let d = {};
  try {
    d = e.data.json();
  } catch {
    /* obvestilo brez vsebine */
  }
  const shown = self.registration.showNotification(d.title || "Lahko noč! 🌙", {
    body: d.body || "Nova pravljica te že čaka.",
    icon: "/icons/app-192.png",
    badge: "/icons/badge-96.png",
    lang: "sl",
    tag: "pravljica",
    // Zamenja včerajšnje, a vseeno zazvoni; brez tega ga telefon zamenja potiho.
    renotify: true,
    data: { url: d.url || "/app" },
  });
  e.waitUntil(
    (async () => {
      await shown;
      // Odprta aplikacija staršu potrdi, da so obvestila prišla do naprave.
      for (const c of await self.clients.matchAll({ type: "window", includeUncontrolled: true }))
        c.postMessage("obvestilo");
    })(),
  );
});

// Brskalnik je naročnino zamenjal: strežnik mora dobiti novo, sicer obvestila utihnejo.
self.addEventListener("pushsubscriptionchange", (e) => {
  e.waitUntil(
    (async () => {
      const options = e.oldSubscription?.options;
      const sub =
        e.newSubscription ??
        (await self.registration.pushManager.getSubscription()) ??
        (options && (await self.registration.pushManager.subscribe(options)));
      if (!sub) return; // obnovi jo naslednji obisk aplikacije
      const { endpoint, keys } = sub.toJSON();
      await fetch("/api/web", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "subscribe",
          silent: true,
          subscription: { endpoint, p256dh: keys.p256dh, auth: keys.auth },
        }),
      });
    })(),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data.url, self.location.origin).href;
  e.waitUntil(
    (async () => {
      const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const app = open.find((c) => new URL(c.url).pathname === "/app");
      if (app) {
        try {
          await app.focus();
          if (await app.navigate(url)) return;
        } catch {
          /* okna ni mogoče preusmeriti, odpre se novo */
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});
