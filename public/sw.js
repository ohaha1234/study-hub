// The export step injects the file list into out/sw.js.
const files = /*FILES*/ [];
const name = "study-hub-/*VERSION*/";
const scope = self.registration.scope;
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(name);
      for (let i = 0; i < files.length; i += 24)
        await cache.addAll(
          files
            .slice(i, i + 24)
            .map(
              (path) => new Request(new URL(path, scope), { cache: "reload" }),
            ),
        );
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith("study-hub-") && key !== name)
          await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || !req.url.startsWith(scope)) return;
  event.respondWith(
    (async () => {
      const url = new URL(req.url);
      url.search = "";
      if (
        req.mode === "navigate" &&
        !url.pathname.endsWith("/") &&
        !url.pathname.includes(".")
      )
        url.pathname += "/";
      if (url.pathname.endsWith("/")) url.pathname += "index.html";
      return (await (await caches.open(name)).match(url.href)) || fetch(req);
    })(),
  );
});
