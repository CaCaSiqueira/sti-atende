"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { CircleAlert, Filter, MessageCircleQuestion, Send } from "lucide-react";
import type { Filtros } from "@/lib/analise/indicadores";
import type { Dimensao } from "@/lib/analise/pergunta";
import type { RespostaApiPergunta } from "@/lib/analise/perguntas";
import { STATUS } from "@/lib/setores";
import { Badge } from "@/components/ui/Cabecalho";
import { BarrasRanking, ColunasEvolucao } from "./graficos";
import { periodoDaColuna } from "./periodo";

const EXEMPLOS = [
  "Qual sistema teve mais chamados este mês?",
  "Como está o SLA da CSTI?",
  "Quais problemas estão se repetindo?",
  "Quantos casos a IA resolveu sem abrir chamado?",
];

/** Campo dos filtros da tela para cada dimensão do ranking (clicar numa barra da resposta filtra a tela). */
const CAMPO: Record<Dimensao, keyof Filtros> = {
  sistema: "servicos",
  tipo: "tipos",
  categoria: "categorias",
  setor: "setores",
  situacao: "status",
  prioridade: "prioridades",
  analista: "responsaveis",
  origem: "origens",
};

/**
 * "O que você deseja saber sobre os chamados?" (topo da Inteligência de Chamados, só STI).
 * A resposta vem escrita pelo sistema, com os números das regras da tela; "Como entendi" mostra o que foi aplicado.
 */
export function PerguntaInteligencia({ aoAplicar }: { aoAplicar: (f: Filtros) => void }) {
  const [texto, setTexto] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [dados, setDados] = useState<RespostaApiPergunta | null>(null);
  /** Quantas respostas já chegaram (cada nova resposta é um bloco novo para leitores de tela e testes). */
  const [numero, setNumero] = useState(0);

  async function perguntar(pergunta: string) {
    const p = pergunta.trim();
    if (p.length < 3) return setErro("Escreva a pergunta.");
    setCarregando(true);
    setErro(null);
    setDados(null); // a resposta anterior some enquanto a nova é calculada
    try {
      const res = await fetch("/api/inteligencia/pergunta", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pergunta: p }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDados(null);
        setErro(d.erro ?? "Não foi possível responder agora.");
      } else {
        setDados(d);
        setNumero((n) => n + 1);
      }
    } catch {
      setErro("Sem conexão com o servidor. Tente de novo.");
    } finally {
      setCarregando(false);
    }
  }

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    void perguntar(texto);
  };
  const exemplo = (t: string) => {
    setTexto(t);
    void perguntar(t);
  };

  const r = dados?.resposta;
  const f = dados?.filtros ?? null;
  const filtrarPor = (chave: string) => {
    if (!f) return;
    if (dados?.medida === "recorrencias") {
      // "cat:<categoria>" ou "tipo:<sistema>|<tipo>"
      if (chave.startsWith("cat:")) aoAplicar({ ...f, categorias: [chave.slice(4)] });
      else {
        const [servico, tipo] = chave.slice(5).split("|");
        aoAplicar({ ...f, servicos: [servico], tipos: [tipo] });
      }
      return;
    }
    if (dados?.agruparPor) aoAplicar({ ...f, [CAMPO[dados.agruparPor]]: [chave] } as Filtros);
  };

  return (
    <section className="rounded-xl border border-brand-primary/30 bg-white p-4 shadow-sm" aria-labelledby="titulo-pergunta">
      <h2 id="titulo-pergunta" className="flex items-center gap-2 text-base font-bold text-gray-800">
        <MessageCircleQuestion className="size-5 text-brand-primary" aria-hidden /> O que você deseja saber sobre os chamados?
      </h2>
      <form onSubmit={enviar} className="mt-3 flex flex-col gap-2 sm:flex-row">
        <label htmlFor="pergunta" className="sr-only">
          Sua pergunta sobre os chamados
        </label>
        <input
          id="pergunta"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          maxLength={300}
          placeholder="Ex.: Quantos chamados do SIMLAM tivemos nos últimos 30 dias?"
          className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary"
        />
        <button type="submit" disabled={carregando} className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-primary px-4 py-2 text-sm font-medium text-white hover:bg-brand-accent disabled:opacity-60">
          <Send className="size-4" aria-hidden /> {carregando ? "Analisando..." : "Perguntar"}
        </button>
      </form>
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-gray-500">
        <span>Exemplos:</span>
        {EXEMPLOS.map((t) => (
          <button key={t} type="button" onClick={() => exemplo(t)} disabled={carregando} className="rounded-full border border-gray-200 px-2.5 py-0.5 text-gray-700 hover:bg-gray-50 disabled:opacity-50">
            {t}
          </button>
        ))}
      </div>

      {erro && (
        <p role="alert" className="mt-3 flex items-center gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          <CircleAlert className="size-4 shrink-0" aria-hidden /> {erro}
        </p>
      )}

      <div aria-live="polite">
        {dados && !r && (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900" data-resposta="nao" data-numero={numero}>
            <p className="font-semibold">{dados.mensagem}</p>
            {dados.situacao === "nao_entendida" && (
              <>
                <p className="mt-2">Tente perguntar de outro jeito, por exemplo:</p>
                <ul className="mt-1 list-disc pl-5">
                  {dados.exemplos.map((t) => (
                    <li key={t}>
                      <button type="button" onClick={() => exemplo(t)} className="text-left underline">
                        {t}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}

        {r && (
          <div className="mt-4 space-y-3 rounded-lg border border-gray-200 bg-gray-50 p-4" data-resposta="sim" data-numero={numero}>
            <p className="text-base font-semibold leading-snug text-gray-900">{r.texto}</p>
            {r.detalhes.length > 0 && (
              <ul className="space-y-1 text-sm text-gray-700">
                {r.detalhes.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            )}
            {r.grafico?.tipo === "ranking" && (
              <div className="rounded-lg bg-white p-3">
                <p className="mb-2 text-xs font-medium text-gray-500">{r.grafico.titulo} · clique para filtrar a tela</p>
                <BarrasRanking itens={r.grafico.itens} ativo={null} aoClicar={filtrarPor} />
              </div>
            )}
            {r.grafico?.tipo === "evolucao" && f && (
              <div className="rounded-lg bg-white p-3">
                <ColunasEvolucao pontos={r.grafico.pontos} granularidade={r.grafico.granularidade} aoClicar={(chave) => r.grafico?.tipo === "evolucao" && aoAplicar({ ...f, ...periodoDaColuna(chave, r.grafico.granularidade, f) })} />
              </div>
            )}
            {r.chamados && (
              <ul className="divide-y divide-gray-200 rounded-lg bg-white">
                {r.chamados.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
                    <Link href={`/chamados/${c.id}`} className="font-semibold text-brand-primary hover:underline">
                      #{c.id}
                    </Link>
                    <span className="min-w-0 flex-1 text-gray-800">{c.assunto}</span>
                    <Badge classe={STATUS[c.status].badge}>{STATUS[c.status].rotulo}</Badge>
                  </li>
                ))}
              </ul>
            )}
            <details className="text-sm">
              <summary className="cursor-pointer text-xs font-medium text-brand-primary">Como entendi a pergunta</summary>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {dados.entendimento.map((e) => (
                  <li key={e} className="rounded-full bg-white px-2.5 py-0.5 text-xs text-gray-700 ring-1 ring-gray-200">
                    {e}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-gray-500">
                {dados.origem === "ia"
                  ? "A IA interpretou a pergunta; o sistema conferiu e fez as contas com as mesmas regras da tela."
                  : "Interpretada pelas regras do sistema (a IA não respondeu a tempo ou não está disponível). As contas seguem as mesmas regras da tela."}
              </p>
            </details>
            {f && (
              <button type="button" onClick={() => aoAplicar(f)} className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-100">
                <Filter className="size-4" aria-hidden /> Aplicar na tela
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
