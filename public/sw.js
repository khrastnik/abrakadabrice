// Večerno obvestilo spletne aplikacije /poslusaj. Strani in zvoka ne shranjuje.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let d = {};
  try {
    d = e.data.json();
  } catch {
    /* obvestilo brez vsebine */
  }
  e.waitUntil(
    self.registration.showNotification(d.title || "Lahko noč! 🌙", {
      body: d.body || "Nova pravljica te že čaka.",
      icon: "/icons/app-192.png",
      badge: "/icons/badge-96.png",
      lang: "sl",
      tag: "pravljica",
      data: { url: d.url || "/poslusaj" },
    }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data.url, self.location.origin).href;
  e.waitUntil(
    (async () => {
      const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const app = open.find((c) => new URL(c.url).pathname === "/poslusaj");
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
