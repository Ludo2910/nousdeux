// NousDeux — service worker : l'appli s'ouvre même sans réseau
const VERSION = "nousdeux-v4.17.0";
const SHELL = ["./", "index.html", "style.css", "app.js", "config.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/badge-96.png", "icons/favicon-64.png", "icons/apple-touch-icon.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  // Données Supabase / ntfy : toujours en direct
  if (url.hostname.endsWith("supabase.co") || url.hostname.endsWith("ntfy.sh")) return;
  // Fichiers de l'appli et librairies : réseau d'abord, cache si hors ligne
  // Fichiers de l'appli : on demande toujours la dernière version (jamais une copie périmée)
  const req = url.origin === location.origin && e.request.mode !== "navigate" ? new Request(e.request, { cache: "no-cache" }) : e.request;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && (url.origin === location.origin || url.hostname === "cdn.jsdelivr.net")) {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match("index.html")))
  );
});

// ---------------------------------------------------------------
// Notifications de l'appli (Web Push) — version 2.1
// Sobre : une icône par type, un titre clair, une ligne de contexte.
// ---------------------------------------------------------------
const KINDS = ["courses", "mots", "taches_confiees", "taches_faites", "relances", "agenda", "rappels",
  "envies", "dates", "coffre", "matin", "rapides", "planning", "enfants", "sante", "ajouts", "test"];
const IS_IOS = /iPhone|iPad|iPod/.test(self.navigator.userAgent || "");

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { title: "NousDeux", body: e.data ? e.data.text() : "" }; }
  e.waitUntil(showStyled(d));
});

async function showStyled(d) {
  // v4.5 : le récap de la semaine ouvre sa page ; enfants / santé ont leur icône
  const byTag = { bar_chart: ["matin", "recap"], baby: ["enfants", "enfants"], syringe: ["sante", "sante"] }[d.tag];
  if (byTag) { d.kind = byTag[0]; d.page = byTag[1]; }
  // v4.6 : « l'autre a ajouté… » (recette, santé, liste…) : étiquette pg_<page>
  if (d.tag && d.tag.startsWith("pg_")) { d.kind = "ajouts"; d.page = d.tag.slice(3); }
  const kind = KINDS.includes(d.kind) ? d.kind : "test";
  let title = d.title || "NousDeux";
  let body = d.body || "";
  let tag = "nd-" + kind + "-" + (d.ts || Date.now());
  let items = null;

  // Appli ouverte devant soi : discrète bannière dans l'appli (l'iPhone exige une vraie notification)
  if (!d.forceSystem && !IS_IOS) {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const visible = wins.find((w) => w.visibilityState === "visible" && w.focused !== false);
    if (visible) { visible.postMessage({ banner: { title, body, kind, page: d.page || "accueil" } }); return; }
  }

  // Courses : plusieurs ajouts = une seule notification « 🛒 3 articles ajoutés / Lait, Pain, Œufs »
  if (kind === "courses") {
    tag = "nd-courses";
    const item = title.replace(/^🛒\s*/, "");
    const old = (await self.registration.getNotifications({ tag }))[0];
    items = ((old && old.data && old.data.items) || []).concat(item);
    if (items.length > 1) { title = "🛒 " + items.length + " articles ajoutés"; body = items.join(", "); }
  }

  await self.registration.showNotification(title, {
    body,
    lang: "fr",
    icon: IS_IOS ? "icons/icon-192.png" : "icons/notif/" + kind + ".png",
    badge: "icons/badge-96.png",
    tag,
    renotify: kind === "courses",
    timestamp: d.ts || Date.now(),
    silent: !!d.silent,
    data: { page: d.page || "accueil", kind, items },
  });
  try { if (self.navigator.setAppBadge) await self.navigator.setAppBadge((await self.registration.getNotifications()).length); } catch (_) {}
}

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const page = (e.notification.data && e.notification.data.page) || "accueil";
  const url = new URL("./#" + page, self.registration.scope).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const w of wins) {
      if ("focus" in w) { await w.focus(); w.postMessage({ page }); return; }
    }
    await self.clients.openWindow(url);
  })());
});

// Aperçu demandé par l'appli, ou ménage à l'ouverture de l'appli
self.addEventListener("message", (e) => {
  const m = e.data || {};
  if (m.preview) e.waitUntil(showStyled({ ...m.preview, ts: Date.now(), forceSystem: true }));
  if (m.clearAll) e.waitUntil((async () => {
    for (const n of await self.registration.getNotifications()) n.close();
    try { if (self.navigator.clearAppBadge) await self.navigator.clearAppBadge(); } catch (_) {}
  })());
});
