const CACHE_NAME = "siginak-hatti-cache-v102";
const STATIC_ASSETS = ["./manifest.json", "./icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then(async (c) => {
      try {
        const htmlRes = await fetch("./index.html", { cache: "no-store" });
        if (htmlRes && htmlRes.ok) {
          await c.put("./index.html", htmlRes.clone());
          await c.put("./", htmlRes);
        }
      } catch (_) {}
      await Promise.all(
        STATIC_ASSETS.map((url) =>
          fetch(url, { cache: "no-store" })
            .then((res) => (res && res.ok ? c.put(url, res) : null))
            .catch(() => null)
        )
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("message", (e) => {
  if (e.data && e.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);

  // Sadece kendi kaynağımızdaki istekleri yönet
  if (url.origin !== self.location.origin) return;

  // version.json ve sw.js asla önbellekten dönmez, her zaman canlı okunur
  if (url.pathname.endsWith("/version.json") || url.pathname === "version.json" ||
      url.pathname.endsWith("/sw.js") || url.pathname === "sw.js") {
    e.respondWith(fetch(e.request, { cache: "no-store" }));
    return;
  }

  // HTML / sayfa açılışları: HTTP disk önbelleğini atlayıp doğrudan GitHub'dan çek
  const isHtmlNav =
    e.request.mode === "navigate" ||
    url.pathname.endsWith("/") ||
    url.pathname.endsWith("/index.html") ||
    url.pathname.endsWith(".html");

  if (isHtmlNav) {
    e.respondWith(
      fetch(e.request, { cache: "no-store" })
        .then((res) => {
          if (res && res.status === 200) {
            const copy1 = res.clone();
            const copy2 = res.clone();
            caches.open(CACHE_NAME).then((c) => {
              c.put("./index.html", copy1);
              c.put("./", copy2);
            });
          }
          return res;
        })
        .catch(() =>
          caches.match("./index.html").then((hit) => hit || caches.match("./"))
        )
    );
    return;
  }

  // Diğer statik dosyalar (ikon, manifest): önce internet, yoksa önbellek
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
