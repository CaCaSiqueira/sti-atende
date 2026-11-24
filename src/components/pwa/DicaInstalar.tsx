"use client";

import { useState } from "react";
import { Download, Share, Smartphone, X } from "lucide-react";
import { useDicaFechada, useInstalacao } from "./useInstalacao";

function PassosIos() {
  return (
    <>
      Toque em <Share className="inline size-4 -translate-y-px" aria-label="Compartilhar" /> <strong>Compartilhar</strong> e depois em{" "}
      <strong>“Adicionar à Tela de Início”</strong>.
    </>
  );
}

/** Faixa no topo (só celular) convidando a instalar o app. Some ao instalar ou ao fechar. */
export function DicaInstalar() {
  const { modo, instalar } = useInstalacao();
  const [fechada, fechar] = useDicaFechada();
  if (fechada || (modo !== "prompt" && modo !== "ios")) return null;

  return (
    <div className="flex items-start gap-3 border-b border-blue-100 bg-brand-light px-4 py-3 text-sm text-gray-700 md:hidden" role="region" aria-label="Instalar o app">
      <Smartphone className="mt-0.5 size-5 shrink-0 text-brand-primary" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-gray-800">Use o STI Atende como app</p>
        {modo === "ios" ? (
          <p className="mt-0.5 text-gray-600"><PassosIos /></p>
        ) : (
          <>
            <p className="mt-0.5 text-gray-600">Abra direto da tela inicial, em tela cheia.</p>
            <button onClick={instalar} className="mt-2 flex items-center gap-1.5 rounded-lg bg-brand-primary px-3 py-1.5 font-medium text-white transition hover:bg-brand-accent">
              <Download className="size-4" aria-hidden /> Instalar
            </button>
          </>
        )}
      </div>
      <button onClick={fechar} aria-label="Fechar dica de instalação" className="-mr-2 -mt-1 rounded-lg p-2 text-gray-500 hover:bg-blue-100">
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}

/** Item da gaveta do celular (fundo escuro): continua disponível depois que a faixa foi fechada. */
export function ItemInstalarMenu() {
  const { modo, instalar } = useInstalacao();
  const [mostrarPassos, setMostrarPassos] = useState(false);
  if (modo !== "prompt" && modo !== "ios") return null;

  return (
    <div className="border-t border-gray-700 px-4 py-3">
      <button
        onClick={() => (modo === "prompt" ? instalar() : setMostrarPassos((v) => !v))}
        aria-expanded={modo === "ios" ? mostrarPassos : undefined}
        className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-left text-gray-300 transition hover:bg-gray-800 hover:text-white"
      >
        <Smartphone className="size-5 shrink-0" aria-hidden /> Instalar app no celular
      </button>
      {mostrarPassos && <p className="px-4 pb-1 pt-1 text-sm leading-relaxed text-gray-300"><PassosIos /></p>}
    </div>
  );
}
