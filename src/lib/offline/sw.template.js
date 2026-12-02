/*
 * Service worker de BuildFlow : ouvre l'application sans réseau.
 * Ce fichier est un gabarit : la construction (vite.config.ts) y inscrit l'identifiant de la version et la liste
 * des fichiers à garder, puis l'émet à la racine (/sw.js).
 *
 * Ce qu'il fait, et rien d'autre :
 *  - page (index.html) : le réseau d'abord, toujours. La copie ne sert que si le réseau ne répond pas (5 s).
 *    Après un déploiement, une personne en ligne reçoit donc la nouvelle version, jamais l'ancienne ;
 *  - fichiers de /assets (noms uniques par version) : la copie d'abord, sinon le réseau ;
 *  - /api (données, fichiers, connexion) et /version.json : JAMAIS copiés ici. Aucune réponse de l'API ne reste
 *    dans ce cache ; les données consultées hors connexion viennent de la copie liée au compte (src/lib/offline/persist.ts).
 */
const BUILD = "__BUILD__";
const PRECACHE = __PRECACHE__;
const SHELL = `bf-shell-${BUILD}`;
const FONTS = "bf-fonts";
const SHELL_FILES = ["/favicon.svg", "/manifest.json", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/apple-touch-icon.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL);
      await cache.add(new Request("/index.html", { cache: "reload" }));
      // Un fichier manquant ne doit pas empêcher l'installation.
      await Promise.allSettled([...SHELL_FILES, ...PRECACHE].map((url) => cache.add(url)));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith("bf-shell-") && name !== SHELL) await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

async function page() {
  const cache = await caches.open(SHELL);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 5000);
  try {
    const res = await fetch("/index.html", { cache: "no-store", signal: ctl.signal });
    if (!res.ok) throw new Error(String(res.status));
    await cache.put("/index.html", res.clone());
    return res;
  } catch {
    return (await cache.match("/index.html")) || (await caches.match("/index.html")) || Response.error();
  } finally {
    clearTimeout(timer);
  }
}

async function cacheFirst(request, cacheName) {
  const hit = await caches.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok || res.type === "opaque") {
    const cache = await caches.open(cacheName);
    cache.put(request, res.clone()).catch(() => undefined);
  }
  return res;
}

async function networkFirst(request, cacheName) {
  try {
    const res = await fetch(request);
    if (res.ok) {
      const cache = await caches.open(cacheName);
      cache.put(request, res.clone()).catch(() => undefined);
    }
    return res;
  } catch (e) {
    const hit = await caches.match(request);
    if (hit) return hit;
    throw e;
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith("/api/") || url.pathname === "/version.json" || url.pathname === "/sw.js") return;
    if (request.mode === "navigate") {
      // Un fichier ouvert directement (…/modele.html, un PDF) n'est pas un écran de l'application : le réseau le sert.
      if (/\.[a-z0-9]+$/i.test(url.pathname) && url.pathname !== "/index.html") return;
      return event.respondWith(page());
    }
    if (url.pathname.startsWith("/assets/")) return event.respondWith(cacheFirst(request, SHELL));
    return event.respondWith(networkFirst(request, SHELL));
  }
  // Police de l'interface : sans elle l'application reste lisible, avec elle elle garde son allure hors connexion.
  if (url.hostname === "fonts.gstatic.com") return event.respondWith(cacheFirst(request, FONTS));
  if (url.hostname === "fonts.googleapis.com") return event.respondWith(networkFirst(request, FONTS));
});
