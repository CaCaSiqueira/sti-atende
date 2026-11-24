// Service worker do STI Atende.
// Só cuida das navegações: tenta a rede e, sem conexão, mostra /offline.html.
// Não guarda páginas nem dados de chamados em cache (são dados por usuário e precisam estar atuais).

const CACHE = "sti-atende-v1";
const OFFLINE = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add(OFFLINE)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const chaves = await caches.keys();
      await Promise.all(chaves.filter((c) => c !== CACHE).map((c) => caches.delete(c)));
      // Busca a página em paralelo com a partida do service worker.
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    (async () => {
      try {
        const preCarregada = await event.preloadResponse;
        if (preCarregada) return preCarregada;
        return await fetch(event.request);
      } catch {
        return (await caches.match(OFFLINE)) ?? Response.error();
      }
    })(),
  );
});
