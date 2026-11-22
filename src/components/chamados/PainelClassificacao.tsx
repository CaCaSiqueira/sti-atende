"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Tags } from "lucide-react";

export interface CategoriaOpcao {
  id: string;
  nome: string;
  sistema: string | null;
}

export interface ItemHistoricoClassificacao {
  acao: "sugerida" | "validada" | "corrigida" | "removida";
  categoria: string | null;
  origem: "regras" | "pessoa";
  confianca: number | null;
  termo: string | null;
  autor: string | null;
  em: string;
}

interface Props {
  chamadoId: string;
  atual: { id: string; nome: string; situacao: "sugerida" | "validada"; confianca: number | null; termo: string | null } | null;
  /** Categorias ativas para escolher (as do sistema do chamado primeiro). */
  opcoes: CategoriaOpcao[];
  historico: ItemHistoricoClassificacao[];
}

const dataHora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Cuiaba", dateStyle: "short", timeStyle: "short" });

const ACAO: Record<ItemHistoricoClassificacao["acao"], string> = {
  sugerida: "Sugerida pelas regras",
  validada: "Confirmada",
  corrigida: "Corrigida",
  removida: "Categoria retirada",
};

/** STI: confirma, corrige ou tira a categoria técnica do chamado. Tudo vai para o histórico de classificação. */
export function PainelClassificacao({ chamadoId, atual, opcoes, historico }: Props) {
  const router = useRouter();
  const [escolha, setEscolha] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  async function enviar(categoriaId: string | null, mensagem: string) {
    setSalvando(true);
    setErro(null);
    setAviso(null);
    try {
      const res = await fetch(`/api/chamados/${chamadoId}/categoria`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ categoriaId }) });
      const dados = await res.json().catch(() => ({}));
      if (!res.ok) return setErro(dados.erro ?? "Não foi possível salvar agora.");
      setAviso(dados.acao === "sem_mudanca" ? "Nada mudou: o chamado já estava assim." : mensagem);
      setEscolha("");
      router.refresh();
    } catch {
      setErro("Sem conexão com o servidor. Tente novamente.");
    } finally {
      setSalvando(false);
    }
  }

  const outras = opcoes.filter((o) => o.id !== atual?.id);
  const detalhes = [atual?.termo ? `gatilho “${atual.termo}”` : null, atual?.confianca != null ? `confiança ${Math.round(atual.confianca * 100)}%` : null].filter(Boolean).join(", ");

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6" aria-labelledby="titulo-classificacao">
      <h2 id="titulo-classificacao" className="mb-3 flex items-center gap-2 text-lg font-bold text-gray-800">
        <Tags className="size-5 text-gray-500" aria-hidden /> Categoria técnica
      </h2>

      {atual ? (
        <div className={`rounded-lg border p-3 text-sm ${atual.situacao === "validada" ? "border-emerald-200 bg-emerald-50" : "border-amber-200 bg-amber-50"}`}>
          <p className="font-semibold text-gray-800">{atual.nome}</p>
          <p className="mt-0.5 text-xs text-gray-600">
            {atual.situacao === "validada" ? "Validada pela STI." : `Sugerida pelas regras${detalhes ? ` (${detalhes})` : ""}. Ainda não confirmada.`}
          </p>
          {atual.situacao === "sugerida" && (
            <button type="button" disabled={salvando} onClick={() => enviar(atual.id, "Categoria confirmada.")} className="mt-2 rounded-lg bg-brand-primary px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-accent disabled:opacity-60">
              Confirmar sugestão
            </button>
          )}
        </div>
      ) : (
        <p className="text-sm text-gray-600">Não classificado.</p>
      )}

      {opcoes.length === 0 ? (
        <p className="mt-3 text-xs text-gray-500">
          Nenhuma categoria ativa. Cadastre em <Link href="/categorias" className="font-medium text-brand-primary hover:underline">Categorias Técnicas</Link>.
        </p>
      ) : (
        <div className="mt-3 space-y-2">
          <label htmlFor="classificar-categoria" className="block text-sm font-medium text-gray-700">
            {atual ? "Corrigir para" : "Classificar como"}
          </label>
          <div className="flex gap-2">
            <select id="classificar-categoria" value={escolha} onChange={(e) => setEscolha(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white p-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary">
              <option value="">Escolha a categoria</option>
              {outras.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.nome}
                  {o.sistema ? ` (${o.sistema})` : ""}
                </option>
              ))}
            </select>
            <button type="button" disabled={salvando || !escolha} onClick={() => enviar(escolha, atual ? "Categoria corrigida." : "Chamado classificado.")} className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">
              Salvar
            </button>
          </div>
        </div>
      )}

      {atual && (
        <button type="button" disabled={salvando} onClick={() => enviar(null, "Categoria retirada.")} className="mt-3 text-xs font-medium text-red-700 hover:underline disabled:opacity-50">
          Tirar a categoria deste chamado
        </button>
      )}

      {erro && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-2 text-sm text-red-700">{erro}</p>}
      {aviso && <p role="status" className="mt-3 rounded-lg bg-green-50 p-2 text-sm text-green-800">{aviso}</p>}

      {historico.length > 0 && (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-xs font-medium text-brand-primary">Histórico de classificação ({historico.length})</summary>
          <ol className="mt-2 space-y-2">
            {[...historico].reverse().map((h, i) => (
              <li key={`${h.em}-${i}`} className="border-l-2 border-gray-200 pl-3">
                <p className="text-gray-800">
                  {ACAO[h.acao]}
                  {h.categoria ? `: ${h.categoria}` : ""}
                </p>
                <p className="text-xs text-gray-500">
                  {h.origem === "regras" ? `Regras${h.termo ? ` · gatilho “${h.termo}”` : ""}${h.confianca !== null ? ` · confiança ${Math.round(h.confianca * 100)}%` : ""}` : (h.autor ?? "Equipe da STI")} · {dataHora(h.em)}
                </p>
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  );
}
