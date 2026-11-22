"use client";

import { useState, type ReactNode } from "react";
import { formatarHoras, rotuloDaChave } from "./periodo";

/**
 * Gráficos da Inteligência de Chamados, em HTML (sem biblioteca), seguindo o guia de visualização:
 * barras finas com ponta arredondada, uma cor por série, valor na ponta, linhas de grade discretas,
 * legenda quando há mais de uma série e "Ver dados em tabela" em todo gráfico. Clicar filtra a tela toda.
 */

/** Paleta validada (daltonismo e contraste) no fundo branco dos cartões. */
export const COR_SERIE = "#2a78d6";
export const CORES_SITUACAO = { aberto: "#2a78d6", em_analise: "#eb6834", aguardando_terceiros: "#1baf7a", resolvido: "#eda100" } as const;

const TEXTO_NA_COR: Record<string, string> = { "#eda100": "#0b0b0b" };

export function CartaoGrafico({ titulo, descricao, children, dados, acoes }: { titulo: string; descricao?: string; children: ReactNode; dados: ReactNode; acoes?: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="text-base font-bold text-gray-800">{titulo}</h2>
        {acoes}
      </div>
      {descricao && <p className="mt-0.5 text-xs text-gray-500">{descricao}</p>}
      <div className="mt-4 flex-1">{children}</div>
      <details className="mt-4 text-sm">
        <summary className="cursor-pointer text-xs font-medium text-brand-primary">Ver dados em tabela</summary>
        <div className="mt-2 overflow-x-auto">{dados}</div>
      </details>
    </section>
  );
}

/** Tabela simples (o "gêmeo" acessível de cada gráfico). */
export function TabelaDados({ colunas, linhas }: { colunas: string[]; linhas: (string | number)[][] }) {
  return (
    <table className="w-full text-left text-xs">
      <thead>
        <tr className="border-b border-gray-200 text-gray-500">
          {colunas.map((c) => (
            <th key={c} scope="col" className="py-1 pr-3 font-medium">{c}</th>
          ))}
        </tr>
      </thead>
      <tbody className="tabular-nums">
        {linhas.map((l, i) => (
          <tr key={i} className="border-b border-gray-100 last:border-0">
            {l.map((v, j) => (
              <td key={j} className="py-1 pr-3 text-gray-700">{v}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const Vazio = ({ texto = "Sem chamados neste recorte." }: { texto?: string }) => <p className="py-6 text-center text-sm text-gray-500">{texto}</p>;

export interface ItemBarra {
  chave: string;
  rotulo: string;
  total: number;
}

/** Barras horizontais em ordem decrescente, uma cor só. Cada linha é um botão que filtra pela categoria. */
export function BarrasRanking({ itens, ativo, aoClicar, unidade = "chamado" }: { itens: ItemBarra[]; ativo: string | null; aoClicar: (chave: string) => void; unidade?: string }) {
  if (!itens.length) return <Vazio />;
  const maximo = Math.max(...itens.map((i) => i.total), 1);
  return (
    <ul className="space-y-1.5">
      {itens.map((i) => {
        const selecionado = ativo === i.chave;
        return (
          <li key={i.chave}>
            <button
              type="button"
              onClick={() => aoClicar(i.chave)}
              aria-pressed={selecionado}
              aria-label={`${i.rotulo}: ${i.total} ${unidade}${i.total === 1 ? "" : "s"}. ${selecionado ? "Filtro aplicado; clique para remover." : "Clique para filtrar."}`}
              className={`group grid w-full grid-cols-[minmax(0,9rem)_1fr] items-center gap-2 rounded px-1 py-0.5 text-left transition hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary sm:grid-cols-[minmax(0,11rem)_1fr] ${selecionado ? "bg-brand-light" : ""}`}
            >
              <span className={`truncate text-sm ${selecionado ? "font-semibold text-gray-900" : "text-gray-700"}`} title={i.rotulo}>
                {i.rotulo}
              </span>
              <span className="flex items-center gap-2">
                <span
                  className="block h-4 rounded-r transition group-hover:opacity-80"
                  style={{ width: `${Math.max((i.total / maximo) * 100, 1.5)}%`, maxWidth: "calc(100% - 2.5rem)", background: COR_SERIE }}
                  aria-hidden
                />
                <span className="text-sm font-semibold tabular-nums text-gray-800">{i.total}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export interface PontoEvolucao {
  chave: string;
  total: number;
  resolvidos: number;
}

/** Colunas por dia, semana ou mês. Passar o mouse (ou o foco) mostra os números; clicar filtra o período. */
export function ColunasEvolucao({ pontos, granularidade, aoClicar }: { pontos: PontoEvolucao[]; granularidade: "dia" | "semana" | "mes"; aoClicar: (chave: string) => void }) {
  const [foco, setFoco] = useState<PontoEvolucao | null>(null);
  if (!pontos.length || pontos.every((p) => p.total === 0)) return <Vazio />;
  const maximo = Math.max(...pontos.map((p) => p.total), 1);
  const marcas = [maximo, Math.round(maximo / 2), 0].filter((v, i, a) => a.indexOf(v) === i);
  const unidade = granularidade === "dia" ? "dia" : granularidade === "semana" ? "semana" : "mês";
  const meio = pontos.length > 6 ? pontos[Math.floor(pontos.length / 2)] : null;
  return (
    <div>
      <p className="mb-2 min-h-8 text-xs text-gray-600" aria-live="polite">
        {foco ? (
          <>
            <strong className="text-gray-900">{foco.total}</strong> chamado{foco.total === 1 ? "" : "s"} · {foco.resolvidos} resolvido{foco.resolvidos === 1 ? "" : "s"} ·{" "}
            {granularidade === "semana" ? "semana de " : ""}
            {rotuloDaChave(foco.chave, granularidade)}
          </>
        ) : (
          `Passe o mouse ou toque numa coluna (cada coluna = um ${unidade}). Clique para filtrar.`
        )}
      </p>
      <div className="flex gap-2">
        <div className="flex h-36 flex-col justify-between text-right text-[11px] tabular-nums text-gray-500" aria-hidden>
          {marcas.map((m) => (
            <span key={m}>{m}</span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-36" aria-hidden>
            {marcas.map((m) => (
              <div key={m} className="absolute inset-x-0 border-t border-gray-200" style={{ top: `${(1 - m / maximo) * 100}%` }} />
            ))}
          </div>
          <div className="relative flex h-36 items-end gap-[2px]" onPointerLeave={() => setFoco(null)}>
            {pontos.map((p) => (
              <button
                key={p.chave}
                type="button"
                onPointerEnter={() => setFoco(p)}
                onFocus={() => setFoco(p)}
                onBlur={() => setFoco(null)}
                onClick={() => aoClicar(p.chave)}
                aria-label={`${rotuloDaChave(p.chave, granularidade)}: ${p.total} chamados, ${p.resolvidos} resolvidos. Clique para filtrar este período.`}
                className="group flex h-full min-w-0 max-w-6 flex-1 items-end justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
              >
                <span
                  className="block w-full rounded-t transition group-hover:opacity-75"
                  style={{ height: p.total ? `${Math.max((p.total / maximo) * 100, 2)}%` : "0%", background: COR_SERIE }}
                  aria-hidden
                />
              </button>
            ))}
          </div>
          {/* Só a primeira, a do meio e a última data: as outras ficam no "passe o mouse" e na tabela. */}
          <div className="mt-1 flex justify-between border-t border-gray-300 pt-1 text-[11px] tabular-nums text-gray-500" aria-hidden>
            <span>{rotuloDaChave(pontos[0].chave, granularidade)}</span>
            {meio && <span>{rotuloDaChave(meio.chave, granularidade)}</span>}
            {pontos.length > 1 && <span>{rotuloDaChave(pontos[pontos.length - 1].chave, granularidade)}</span>}
          </div>
        </div>
      </div>
    </div>
  );
}

export interface ParteSituacao {
  chave: keyof typeof CORES_SITUACAO;
  rotulo: string;
  total: number;
}

/** Uma barra dividida (situação dos chamados): cada parte com o número dentro quando cabe, e a legenda abaixo. */
export function BarraSituacao({ partes, ativo, aoClicar }: { partes: ParteSituacao[]; ativo: string | null; aoClicar: (chave: string) => void }) {
  const total = partes.reduce((s, p) => s + p.total, 0);
  if (!total) return <Vazio />;
  return (
    <div>
      <div className="flex h-7 gap-[2px]" role="img" aria-label={partes.map((p) => `${p.rotulo}: ${p.total}`).join("; ")}>
        {partes
          .filter((p) => p.total > 0)
          .map((p) => {
            const cor = CORES_SITUACAO[p.chave];
            const largura = (p.total / total) * 100;
            return (
              <div
                key={p.chave}
                className="flex items-center rounded px-2 text-xs font-semibold"
                style={{ width: `${largura}%`, background: cor, color: TEXTO_NA_COR[cor] ?? "#ffffff" }}
                title={`${p.rotulo}: ${p.total}`}
              >
                {largura >= 8 ? p.total : ""}
              </div>
            );
          })}
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-1">
        {partes.map((p) => {
          const selecionado = ativo === p.chave;
          return (
            <li key={p.chave}>
              <button
                type="button"
                onClick={() => aoClicar(p.chave)}
                aria-pressed={selecionado}
                className={`flex w-full items-center gap-2 rounded px-1.5 py-1 text-left text-sm transition hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary ${selecionado ? "bg-brand-light font-semibold" : "text-gray-700"}`}
              >
                <span className="size-3 shrink-0 rounded-sm" style={{ background: CORES_SITUACAO[p.chave] }} aria-hidden />
                <span className="min-w-0 flex-1 truncate">{p.rotulo}</span>
                <span className="font-semibold tabular-nums text-gray-800">{p.total}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export interface LinhaEquipe {
  chave: string;
  rotulo: string;
  total: number;
  resolvidos: number;
  tempoMedioResolucaoHoras: number | null;
  slaPercentual: number | null;
}

/** Uma linha por setor: barra do volume e os números ao lado (tempo e SLA não dividem eixo com o volume). */
export function ListaEquipes({ linhas, ativo, aoClicar }: { linhas: LinhaEquipe[]; ativo: string | null; aoClicar: (chave: string) => void }) {
  if (!linhas.length) return <Vazio />;
  const maximo = Math.max(...linhas.map((l) => l.total), 1);
  return (
    <ul className="space-y-3">
      {linhas.map((l) => {
        const selecionado = ativo === l.chave;
        return (
          <li key={l.chave}>
            <button
              type="button"
              onClick={() => aoClicar(l.chave)}
              aria-pressed={selecionado}
              className={`w-full rounded px-1.5 py-1 text-left transition hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary ${selecionado ? "bg-brand-light" : ""}`}
            >
              <span className="flex items-baseline justify-between gap-2">
                <span className={`text-sm ${selecionado ? "font-semibold text-gray-900" : "font-medium text-gray-800"}`}>{l.rotulo}</span>
                <span className="text-sm font-semibold tabular-nums text-gray-800">{l.total}</span>
              </span>
              <span className="mt-1 block h-2 rounded-full bg-gray-100" aria-hidden>
                <span className="block h-2 rounded-full" style={{ width: `${(l.total / maximo) * 100}%`, background: COR_SERIE }} />
              </span>
              <span className="mt-1 block text-xs text-gray-500">
                {l.resolvidos} resolvido{l.resolvidos === 1 ? "" : "s"} · tempo médio {formatarHoras(l.tempoMedioResolucaoHoras)} · SLA{" "}
                {l.slaPercentual === null ? "—" : `${l.slaPercentual.toLocaleString("pt-BR")}%`}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Paleta categórica validada (daltonismo e visão normal), na ordem fixa. Contraste baixo de 3 cores: sempre com rótulo e tabela. */
export const CORES_CATEGORICAS = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#6250d6"] as const;
const TEXTO_NAS_CORES: Record<string, string> = { "#eda100": "#0b0b0b", "#e87ba4": "#0b0b0b", "#1baf7a": "#0b0b0b" };

export interface Parte {
  chave: string;
  rotulo: string;
  total: number;
  cor: string;
}

/** Uma barra dividida em partes (cada uma com cor fixa por categoria), com a legenda de número e percentual. */
export function BarraPartes({ partes }: { partes: Parte[] }) {
  const total = partes.reduce((s, p) => s + p.total, 0);
  if (!total) return <Vazio />;
  const pct = (n: number) => `${(Math.round((n / total) * 1000) / 10).toLocaleString("pt-BR")}%`;
  return (
    <div>
      <div className="flex h-7 gap-[2px]" role="img" aria-label={partes.map((p) => `${p.rotulo}: ${p.total} (${pct(p.total)})`).join("; ")}>
        {partes
          .filter((p) => p.total > 0)
          .map((p) => {
            const largura = (p.total / total) * 100;
            return (
              <div key={p.chave} className="flex items-center rounded px-2 text-xs font-semibold" style={{ width: `${largura}%`, background: p.cor, color: TEXTO_NAS_CORES[p.cor] ?? "#ffffff" }} title={`${p.rotulo}: ${p.total} (${pct(p.total)})`}>
                {largura >= 8 ? p.total : ""}
              </div>
            );
          })}
      </div>
      <ul className="mt-3 grid grid-cols-1 gap-1 sm:grid-cols-2">
        {partes.map((p) => (
          <li key={p.chave} className="flex items-center gap-2 px-1.5 py-1 text-sm text-gray-700">
            <span className="size-3 shrink-0 rounded-sm" style={{ background: p.cor }} aria-hidden />
            <span className="min-w-0 flex-1 truncate">{p.rotulo}</span>
            <span className="font-semibold tabular-nums text-gray-800">{p.total}</span>
            <span className="w-12 text-right text-xs tabular-nums text-gray-500">{pct(p.total)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
