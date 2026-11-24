"use client";

import { useSyncExternalStore } from "react";

/**
 * Estado de instalação do app no celular.
 * - "instalado": já está aberto como app (tela inicial).
 * - "prompt": Android/Chrome/Edge oferece instalação direta (evento beforeinstallprompt).
 * - "ios": iPhone/iPad, onde a instalação é manual (Compartilhar > Adicionar à Tela de Início).
 * - "indisponivel": navegador sem suporte ou ainda carregando.
 */
export type ModoInstalacao = "instalado" | "prompt" | "ios" | "indisponivel";

interface EventoInstalacao extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let eventoGuardado: EventoInstalacao | null = null;
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((f) => f());

// O evento chega uma vez por carregamento, às vezes antes da tela montar: escuta desde o import.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // a dica do próprio app substitui a barra automática do Chrome
    eventoGuardado = e as EventoInstalacao;
    avisar();
  });
  window.addEventListener("appinstalled", () => {
    eventoGuardado = null;
    avisar();
  });
}

function ehStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function ehIos(): boolean {
  const ua = navigator.userAgent;
  // iPadOS se apresenta como Mac; o toque denuncia.
  return /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
}

function lerModo(): ModoInstalacao {
  if (ehStandalone()) return "instalado";
  if (eventoGuardado) return "prompt";
  if (ehIos()) return "ios";
  return "indisponivel";
}

function assinar(aoMudar: () => void) {
  ouvintes.add(aoMudar);
  return () => {
    ouvintes.delete(aoMudar);
  };
}

/** Abre o diálogo de instalação do navegador (só no modo "prompt"). */
async function instalar(): Promise<void> {
  const evento = eventoGuardado;
  if (!evento) return;
  await evento.prompt();
  await evento.userChoice;
  eventoGuardado = null; // só pode ser usado uma vez
  avisar();
}

export function useInstalacao(): { modo: ModoInstalacao; instalar: () => Promise<void> } {
  const modo = useSyncExternalStore(assinar, lerModo, () => "indisponivel" as const);
  return { modo, instalar };
}

// Dica "Instale o app" fechada pelo usuário (fica guardada no aparelho).
const CHAVE_DICA = "sti-atende:dica-instalar-fechada";
const ouvintesDica = new Set<() => void>();
let fechadaNestaVisita = false; // vale mesmo quando o localStorage está bloqueado (modo privado)

export function useDicaFechada(): [boolean, () => void] {
  const fechada = useSyncExternalStore(
    (f) => {
      ouvintesDica.add(f);
      return () => {
        ouvintesDica.delete(f);
      };
    },
    () => {
      if (fechadaNestaVisita) return true;
      try {
        return localStorage.getItem(CHAVE_DICA) === "1";
      } catch {
        return false;
      }
    },
    () => true, // no servidor não mostra (evita piscar)
  );
  const fechar = () => {
    fechadaNestaVisita = true;
    try {
      localStorage.setItem(CHAVE_DICA, "1");
    } catch {
      // modo privado: fecha só nesta visita
    }
    ouvintesDica.forEach((f) => f());
  };
  return [fechada, fechar];
}
