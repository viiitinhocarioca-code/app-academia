const CACHE_VERSION = "apexfit-shell-v7";
const IS_LOCAL_DEV =
  self.location.hostname === "localhost" ||
  self.location.hostname === "127.0.0.1" ||
  self.location.hostname.startsWith("192.168.");
const SHELL_ASSETS = [
  "/",
  "/app",
  "/app/rotina",
  "/app/hidratacao",
  "/app/corrida",
  "/app/corrida/planejamento",
  "/app/notificacoes",
  "/app/permissoes",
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
  if (IS_LOCAL_DEV) {
    event.waitUntil(self.skipWaiting());
    return;
  }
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
            .filter((k) => IS_LOCAL_DEV || k !== CACHE_VERSION)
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

  // Em desenvolvimento local, nunca intercepta nem serve chunks antigos do Turbopack
  if (IS_LOCAL_DEV || url.pathname.startsWith("/_next/webpack-hmr")) {
    return;
  }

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
    url.pathname.startsWith("/rotina-assets/") ||
    url.pathname.startsWith("/treinos-assets/") ||
    url.pathname.startsWith("/detalhes-treino-assets/") ||
    url.pathname.startsWith("/corrida-v2-assets/") ||
    url.pathname.startsWith("/assets/nutricao/") ||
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

// Infraestrutura Web Push preparada (depende de VAPID e permissões do navegador)
self.addEventListener("push", (event) => {
  if (!event.data) return;
  let payload = {
    title: "ApexFit",
    body: "Nova atualização disponível",
    url: "/app/notificacoes",
    tag: "apexfit-reminder",
  };
  try {
    const parsed = event.data.json();
    payload = {
      title: parsed.title || payload.title,
      body: parsed.body || payload.body,
      url: parsed.url || payload.url,
      tag: parsed.tag || payload.tag,
    };
  } catch {
    payload.body = event.data.text() || payload.body;
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: payload.tag,
      renotify: true,
      vibrate: [120, 60, 120],
      data: { url: payload.url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification.data && event.notification.data.url) || "/app/notificacoes";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          client.navigate?.(targetUrl);
          return client.focus();
        }
      }
      return self.clients.openWindow(targetUrl);
    }),
  );
});
