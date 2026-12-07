// Treues Stück: lädt immer zuerst die neueste Version aus dem Netz und nimmt ohne Netz die gespeicherte.
const CACHE = "treues-stueck-v2";
const SHELL = ["./", "./index.html", "./vendor/supabase.js", "./manifest.webmanifest", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/apple-touch-icon.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match("./index.html"))));
});

// Mitteilungen anzeigen
self.addEventListener("push", (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.title || "Treues Stück", { body: d.body || "", tag: d.tag || "info", icon: "icons/icon-192.png", badge: "icons/icon-192.png", data: { tab: d.tab || "start" } }));
});
// Tipp auf die Mitteilung öffnet die App im passenden Bereich
self.addEventListener("notificationclick", (e) => {
  const tab = (e.notification.data && e.notification.data.tab) || "start"; e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    const c = list[0]; if (c) { c.postMessage({ tab }); return c.focus(); }
    return self.clients.openWindow("./#" + tab);
  }));
});
