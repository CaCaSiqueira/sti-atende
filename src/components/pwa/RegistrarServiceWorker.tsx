"use client";

import { useEffect } from "react";

/** Registra o service worker (tela "Sem conexão" no app instalado). Não renderiza nada. */
export function RegistrarServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
      // Sem service worker o app continua funcionando; só perde a tela offline.
    });
  }, []);
  return null;
}
