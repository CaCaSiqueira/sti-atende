"use client";

import Link from "next/link";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/Cabecalho";
import type { ColunaOrdem, LinhaTabela } from "@/lib/analise/indicadores";
import { PRIORIDADES, SETORES, STATUS } from "@/lib/setores";
import { dataHora, formatarHoras } from "./periodo";

export interface OrdemTabela {
  coluna: ColunaOrdem;
  direcao: "asc" | "desc";
}

const COLUNAS: { coluna: ColunaOrdem; rotulo: string }[] = [
  { coluna: "id", rotulo: "Nº" },
  { coluna: "abertoEm", rotulo: "Abertura" },
  { coluna: "servico", rotulo: "Sistema" },
  { coluna: "tipo", rotulo: "Tipo" },
  { coluna: "categoria", rotulo: "Categoria" },
];
const COLUNAS_FIM: { coluna: ColunaOrdem; rotulo: string }[] = [
  { coluna: "status", rotulo: "Situação" },
  { coluna: "prioridade", rotulo: "Prioridade" },
  { coluna: "setor", rotulo: "Setor" },
  { coluna: "responsavel", rotulo: "Analista" },
  { coluna: "tempoResolucao", rotulo: "Resolução" },
];

function Cabeca({ c, ordem, aoOrdenar }: { c: { coluna: ColunaOrdem; rotulo: string }; ordem: OrdemTabela; aoOrdenar: (o: OrdemTabela) => void }) {
  const ativa = ordem.coluna === c.coluna;
  const proxima = ativa && ordem.direcao === "desc" ? "asc" : "desc";
  return (
    <th scope="col" aria-sort={ativa ? (ordem.direcao === "asc" ? "ascending" : "descending") : "none"} className="px-2.5 py-2.5 font-medium">
      <button
        type="button"
        onClick={() => aoOrdenar({ coluna: c.coluna, direcao: proxima })}
        title={c.coluna === "tempoResolucao" ? "Tempo de resolução (horas corridas)" : c.coluna === "tipo" ? "Tipo de erro" : c.coluna === "categoria" ? "Categoria técnica (validada pela STI ou só sugerida)" : undefined}
        className="inline-flex items-center gap-1 whitespace-nowrap uppercase tracking-wider hover:text-gray-900"
      >
        {c.rotulo}
        {ativa && (ordem.direcao === "asc" ? <ArrowUp className="size-3.5" aria-hidden /> : <ArrowDown className="size-3.5" aria-hidden />)}
      </button>
    </th>
  );
}

export function TabelaChamados({
  linhas,
  total,
  pagina,
  paginas,
  ordem,
  nomes,
  aoOrdenar,
  aoPaginar,
}: {
  linhas: LinhaTabela[];
  total: number;
  pagina: number;
  paginas: number;
  ordem: OrdemTabela;
  nomes: { sistemas: Record<string, string>; tipos: Record<string, string>; categorias: Record<string, string> };
  aoOrdenar: (o: OrdemTabela) => void;
  aoPaginar: (pagina: number) => void;
}) {
  const sistema = (id: string | null) => (id ? (nomes.sistemas[id] ?? id) : "Não informado");
  const tipo = (id: string | null) => (id ? (nomes.tipos[id] ?? id) : "Não informado");
  const categoria = (l: LinhaTabela) => (l.categoriaId ? `${nomes.categorias[l.categoriaId] ?? l.categoriaId}${l.categoriaSituacao === "sugerida" ? " (sugerida)" : ""}` : "Não classificado");
  const naoInformado = "text-gray-400";
  return (
    <section className="rounded-xl border border-gray-200 bg-white shadow-sm" aria-labelledby="titulo-tabela">
      <div className="flex flex-wrap items-baseline justify-between gap-2 p-4 sm:p-5">
        <h2 id="titulo-tabela" className="text-base font-bold text-gray-800">Chamados ({total})</h2>
        <p className="text-xs text-gray-500">Clique no título de uma coluna para ordenar. O número abre o chamado.</p>
      </div>

      {/* Celular: cartões */}
      <ul className="space-y-2 px-4 pb-4 md:hidden">
        {linhas.map((l) => (
          <li key={l.id} className="rounded-lg border border-gray-100 p-3">
            <div className="flex items-start justify-between gap-2">
              <Link href={`/chamados/${l.id}`} className="font-semibold text-brand-primary hover:underline">#{l.id}</Link>
              <Badge classe={STATUS[l.status].badge}>{STATUS[l.status].rotulo}</Badge>
            </div>
            <p className="mt-1 text-sm font-medium text-gray-800">{l.assunto}</p>
            <p className="mt-1 text-xs text-gray-500">
              {dataHora(l.abertoEm)} · {sistema(l.servicoId)} · {tipo(l.tipoProblema)} · {categoria(l)} · {SETORES[l.setor].sigla} · {formatarHoras(l.tempoResolucaoHoras)}
            </p>
          </li>
        ))}
      </ul>

      {/* Tablet e desktop: tabela */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-left text-[13px] [&_td]:px-2.5 [&_td]:py-2.5">
          <thead>
            <tr className="border-y border-gray-200 bg-gray-50 text-xs text-gray-600">
              {COLUNAS.map((c) => <Cabeca key={c.coluna} c={c} ordem={ordem} aoOrdenar={aoOrdenar} />)}
              <th scope="col" className="px-2.5 py-2.5 text-xs font-medium uppercase tracking-wider">Assunto</th>
              {COLUNAS_FIM.map((c) => <Cabeca key={c.coluna} c={c} ordem={ordem} aoOrdenar={aoOrdenar} />)}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {linhas.map((l) => (
              <tr key={l.id} className="transition hover:bg-gray-50">
                <td className="whitespace-nowrap">
                  <Link href={`/chamados/${l.id}`} className="font-semibold text-brand-primary hover:underline">#{l.id}</Link>
                  {l.reaberto && (
                    <span className="ml-1 inline-flex align-middle text-amber-700" title="Reaberto">
                      <RotateCcw className="size-3.5" aria-hidden />
                      <span className="sr-only">(reaberto)</span>
                    </span>
                  )}
                </td>
                <td className="whitespace-nowrap tabular-nums text-gray-700">{dataHora(l.abertoEm)}</td>
                <td className={`max-w-36 ${l.servicoId ? "text-gray-800" : naoInformado}`}><span className="line-clamp-2" title={sistema(l.servicoId)}>{sistema(l.servicoId)}</span></td>
                <td className={`max-w-32 ${l.tipoProblema ? "text-gray-800" : naoInformado}`}><span className="line-clamp-2" title={tipo(l.tipoProblema)}>{tipo(l.tipoProblema)}</span></td>
                <td className={`max-w-36 ${!l.categoriaId ? naoInformado : l.categoriaSituacao === "sugerida" ? "italic text-gray-600" : "text-gray-800"}`}>
                  <span className="line-clamp-2" title={categoria(l)}>{categoria(l)}</span>
                </td>
                <td className="max-w-56 text-gray-800"><span className="line-clamp-2" title={l.assunto}>{l.assunto}</span></td>
                <td><Badge classe={STATUS[l.status].badge}>{STATUS[l.status].rotulo}</Badge></td>
                <td><Badge classe={PRIORIDADES[l.prioridade].badge}>{PRIORIDADES[l.prioridade].rotulo}</Badge></td>
                <td><Badge classe={SETORES[l.setor].badge}>{SETORES[l.setor].sigla}</Badge></td>
                <td className={l.responsavel ? "text-gray-800" : naoInformado}>{l.responsavel ?? "Na fila"}</td>
                <td className="whitespace-nowrap tabular-nums text-gray-700">{formatarHoras(l.tempoResolucaoHoras)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <nav className="flex items-center justify-between gap-2 border-t border-gray-100 p-3 text-sm" aria-label="Páginas da tabela">
        <button type="button" onClick={() => aoPaginar(pagina - 1)} disabled={pagina <= 1} className="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-1.5 text-gray-700 hover:bg-gray-50 disabled:opacity-40">
          <ChevronLeft className="size-4" aria-hidden /> Anterior
        </button>
        <span className="text-gray-600">Página {pagina} de {paginas}</span>
        <button type="button" onClick={() => aoPaginar(pagina + 1)} disabled={pagina >= paginas} className="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-1.5 text-gray-700 hover:bg-gray-50 disabled:opacity-40">
          Próxima <ChevronRight className="size-4" aria-hidden />
        </button>
      </nav>
    </section>
  );
}
