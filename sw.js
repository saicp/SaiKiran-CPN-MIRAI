// Each project on the GitHub Pages origin shares Cache Storage.
const prefix = "mirai:" + self.registration.scope + ":";
const cacheName = prefix + "v6";
const assets = new Set([
  "./", "index.html", "style.css", "main.js", "chat.css", "chat.js",
  "assistant.css", "assistant.js",
  "mark.svg", "mirai.png", "mirai-qr.png", "manifest.webmanifest", "apple-touch-icon.png",
  "icon-192.png", "icon-512.png", "icon-maskable-512.png"
].map(path => new URL(path, self.registration.scope).href));

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll([...assets].map(url => new Request(url, { cache: "reload" })));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter(name => name.startsWith(prefix) && name !== cacheName)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

async function loadAsset(request, key) {
  // Revalidate online. Use a saved copy when offline or during a server outage.
  let response;
  try {
    response = await fetch(request, { cache: "no-cache" });
  } catch {
    return (await caches.match(key, { cacheName })) || Response.error();
  }
  if (response.status >= 500) {
    return (await caches.match(key, { cacheName })) || response;
  }
  if (response.status === 200 && response.type === "basic" && !response.redirected && request.url === key) {
    try {
      const cache = await caches.open(cacheName);
      await cache.put(key, response.clone());
    } catch {
      // A storage limit must not block an otherwise successful response.
    }
  }
  return response;
}

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (request.mode === "navigate") url.search = "";
  url.hash = "";
  // Never intercept chat requests, analytics or unrelated GitHub Pages files.
  if (assets.has(url.href)) event.respondWith(loadAsset(request, url.href));
});
