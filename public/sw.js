const CACHE_VERSION = "apexfit-shell-v2";
const SHELL_ASSETS = [
  "/",
  "/app",
  "/app/treinos",
  "/app/historico",
  "/app/evolucao",
  "/app/perfil",
  "/login",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
  "/icons/icon-192.svg",
  "/icons/icon-512.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(SHELL_ASSETS).catch(() => undefined))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CACHE_VERSION)
            .map((oldKey) => caches.delete(oldKey)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
  if (event.data && event.data.type === "CLEAR_CACHES") {
    event.waitUntil(
      caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))),
    );
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Nunca cacheia rotas de API autenticadas ou healthcheck em cache estático
  if (url.pathname.startsWith("/api/")) {
    return;
  }

  // Navegação HTML: Network-First, armazenando apenas shells públicos/estáticos listados em SHELL_ASSETS
  if (req.mode === "navigate") {
    const canCacheRoute = SHELL_ASSETS.includes(url.pathname);
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && canCacheRoute) {
            const clone = res.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(req, clone));
          }
          return res;
        })
        .catch(async () => {
          const cached = await caches.match(req);
          if (cached) return cached;
          const fallbackApp = await caches.match("/app");
          if (fallbackApp) return fallbackApp;
          return new Response(
            "<html><body style='background:#090909;color:#F5F5F5;font-family:sans-serif;padding:24px'><h1>Sem conexão</h1><p>Seus registros de treino estão salvos localmente neste dispositivo e serão sincronizados ao reconectar.</p></body></html>",
            { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } },
          );
        }),
    );
    return;
  }

  // Assets estáticos e mídias de exercícios sob demanda: Stale-While-Revalidate
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/media/exercises/") ||
    url.pathname === "/manifest.webmanifest"
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const fetchPromise = fetch(req)
          .then((res) => {
            if (res.ok) {
              const clone = res.clone();
              caches.open(CACHE_VERSION).then((cache) => cache.put(req, clone));
            }
            return res;
          })
          .catch(() => cached);
        return cached || fetchPromise;
      }),
    );
  }
});
