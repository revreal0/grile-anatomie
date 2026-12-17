// Funcționare fără internet: paginile și datele se iau întâi de pe rețea (ca să vezi mereu versiunea nouă),
// iar dacă nu e rețea, din copia salvată. Imaginile se iau din copia salvată, pentru că nu se schimbă.
const APP = "grile-app-v4";
const IMG = "grile-img-v1";
const FONTS = "grile-fonts-v1";
const CORE = ["./", "index.html", "styles.css", "app.js", "data/quiz.js", "data/netter.js", "manifest.webmanifest", "icons/icon-192.png", "icons/apple-touch-icon.png"];

self.addEventListener("install", (ev) => {
  ev.waitUntil(caches.open(APP).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (ev) => {
  ev.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => ![APP, IMG, FONTS].includes(k)).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms));

async function networkFirst(req) {
  const cache = await caches.open(APP);
  try {
    const res = await Promise.race([fetch(req), timeout(6000)]);
    if (res && res.ok) cache.put(req, res.clone());
    return res;
  } catch (e) {
    const hit = (await cache.match(req)) || (await cache.match(req, { ignoreSearch: true }));
    if (hit) return hit;
    if (req.mode === "navigate") { const idx = await cache.match("index.html"); if (idx) return idx; }
    throw e;
  }
}
async function cacheFirst(req, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(req, { ignoreSearch: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone());
  return res;
}

self.addEventListener("fetch", (ev) => {
  const req = ev.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (/\.(jpe?g|png|webp)$/i.test(url.pathname) && !url.pathname.includes("/icons/")) ev.respondWith(cacheFirst(req, IMG));
    else ev.respondWith(networkFirst(req));
  } else if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    ev.respondWith(cacheFirst(req, FONTS));
  }
});
