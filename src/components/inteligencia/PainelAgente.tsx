"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CircleAlert, Info } from "lucide-react";
import type { DesfechoAnalise } from "@/lib/analise/agente";
import type { Filtros } from "@/lib/analise/indicadores";
import type { RespostaAgente } from "@/lib/analise/servico";
import { BarraPartes, CORES_CATEGORICAS, CartaoGrafico, TabelaDados, type Parte } from "./graficos";

const ROTULO_DESFECHO: Record<DesfechoAnalise, string> = {
  resolvido_procedimento: "Resolvido pela IA (procedimento)",
  orientado: "Orientação ao cidadão",
  chamado_aberto: "Virou chamado",
  sincronizacao_car: "Pedido de sincronização do CAR",
  cancelado: "Cancelado pelo usuário",
  abandonado: "Abandonado",
  em_andamento: "Em andamento",
};
const ORDEM: DesfechoAnalise[] = ["resolvido_procedimento", "orientado", "chamado_aberto", "sincronizacao_car", "cancelado", "abandonado", "em_andamento"];

/** Por que valeram as regras e não a IA, em palavras. */
function motivoEmPalavras(m: string): string {
  if (m === "http_503") return "IA sobrecarregada no Google (503)";
  if (m === "http_429") return "Limite de uso da IA atingido (429)";
  if (m.startsWith("http_")) return `Erro da IA (${m.slice(5)})`;
  if (m === "tempo") return "IA demorou mais de 8 s";
  if (m === "sem_chave") return "IA não configurada";
  if (m === "recusada_antes_da_ia") return "Pedido fora do escopo (recusado antes da IA)";
  if (m.startsWith("formato")) return "Resposta da IA fora do formato";
  if (m === "json_invalido") return "Resposta da IA ilegível";
  if (m.startsWith("nao_resolveu")) return "A IA indicou algo que não existe";
  return "Outro erro da IA";
}

const pct = (n: number | null) => (n === null ? "—" : `${n.toLocaleString("pt-BR")}%`);

function Numero({ rotulo, valor, detalhe, regra }: { rotulo: string; valor: string; detalhe?: ReactNode; regra: string }) {
  return (
    <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
      <p className="flex items-start justify-between gap-1 text-xs font-semibold uppercase text-gray-500">
        {rotulo}
        <span title={regra} className="cursor-help text-gray-400">
          <Info className="size-3.5" aria-hidden />
          <span className="sr-only">Como é calculado: {regra}</span>
        </span>
      </p>
      <p className="mt-1 text-2xl font-bold text-gray-800">{valor}</p>
      {detalhe && <p className="mt-1 text-xs leading-snug text-gray-500">{detalhe}</p>}
    </div>
  );
}

/** Aba "Assistente IA" da Inteligência de Chamados: efetividade do agente com os filtros da tela. */
export function PainelAgente({ filtros }: { filtros: Filtros }) {
  const [dados, setDados] = useState<RespostaAgente | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);
  const pedido = useRef<AbortController | null>(null);

  useEffect(() => {
    const t = setTimeout(async () => {
      pedido.current?.abort();
      const controle = new AbortController();
      pedido.current = controle;
      setCarregando(true);
      try {
        const r = await fetch("/api/inteligencia/agente", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ filtros }), signal: controle.signal });
        const d = await r.json();
        if (!r.ok) throw new Error(d.erro);
        setDados(d);
        setErro(null);
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
        setErro(e instanceof Error && e.message ? e.message : "Não foi possível calcular agora.");
      } finally {
        if (pedido.current === controle) setCarregando(false);
      }
    }, 150);
    return () => clearTimeout(t);
  }, [filtros]);

  if (erro) return <p role="alert" className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"><CircleAlert className="size-4" aria-hidden /> {erro}</p>;
  if (!dados) return <p className="text-sm text-gray-500">Calculando a efetividade do agente...</p>;

  const e = dados.efetividade;
  const desf = (k: DesfechoAnalise) => e.desfechos.find((d) => d.chave === k);
  const partes: Parte[] = ORDEM.map((k, i) => ({ chave: k, rotulo: ROTULO_DESFECHO[k], total: desf(k)?.total ?? 0, cor: CORES_CATEGORICAS[i] })).filter((p) => p.total > 0);
  const s = e.sugestoes;
  const partesSug: Parte[] = [
    { chave: "confirmadas", rotulo: "Confirmadas pela STI", total: s.confirmadas, cor: CORES_CATEGORICAS[0] },
    { chave: "corrigidas", rotulo: "Corrigidas", total: s.corrigidas, cor: CORES_CATEGORICAS[1] },
    { chave: "retiradas", rotulo: "Retiradas", total: s.retiradas, cor: CORES_CATEGORICAS[2] },
    { chave: "aguardando", rotulo: "Aguardando a STI", total: s.aguardando, cor: CORES_CATEGORICAS[3] },
  ];
  const q = e.perguntas;
  const outrosFiltros = filtros.status.length + filtros.prioridades.length + filtros.setores.length + filtros.responsaveis.length + filtros.origens.length + (filtros.texto ? 1 : 0);

  return (
    <div className={`space-y-6 transition-opacity ${carregando ? "opacity-60" : ""}`} aria-busy={carregando}>
      <p className="flex items-start gap-2 rounded-lg bg-gray-50 p-3 text-xs text-gray-600">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        Nos atendimentos valem o período, o sistema e o tipo de erro.{outrosFiltros ? " Os demais filtros (situação, prioridade, setor, analista, origem e texto) são de chamado e só afetam o acerto da sugestão de categoria." : ""}
      </p>

      <section aria-label="Indicadores do Assistente IA" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero rotulo="Atendimentos" valor={String(e.atendimentos)} regra="Cada assunto tratado numa conversa do Assistente IA, iniciado no período." />
        <Numero rotulo="Resolvidos pela IA" valor={pct(desf("resolvido_procedimento")?.percentual ?? (e.atendimentos ? 0 : null))} detalhe={`${desf("resolvido_procedimento")?.total ?? 0} atendimento(s)`} regra="O usuário tocou em “Resolveu” num procedimento oficial. Percentual sobre todos os atendimentos." />
        <Numero rotulo="Sem abrir chamado" valor={pct(e.semChamado.percentual)} detalhe={`${e.semChamado.total} resolvido(s) ou orientado(s)`} regra="Resolvidos por procedimento + orientações ao cidadão, sobre todos os atendimentos." />
        <Numero rotulo="Viraram chamado" valor={pct(desf("chamado_aberto")?.percentual ?? (e.atendimentos ? 0 : null))} detalhe={`${desf("chamado_aberto")?.total ?? 0} chamado(s)`} regra="Atendimentos que terminaram com o chamado aberto (depois de o usuário confirmar o resumo)." />
        <Numero rotulo="Abandonados" valor={pct(desf("abandonado")?.percentual ?? (e.atendimentos ? 0 : null))} detalhe={`Parados há mais de ${dados.parametros.abandonoHoras} h sem desfecho`} regra="Em andamento sem atualização há mais que o parâmetro de abandono (tabela parametros)." />
        <Numero rotulo="Perguntas por atendimento" valor={e.mediaPerguntas === null ? "—" : e.mediaPerguntas.toLocaleString("pt-BR")} detalhe="Média até o desfecho" regra="Perguntas de esclarecimento do agente (sistema, módulo, mensagem de erro, RP), nos atendimentos encerrados." />
        <Numero rotulo="Interpretados pela IA" valor={pct(e.interpretacao.percentualIa)} detalhe={`${e.interpretacao.ia} pela IA · ${e.interpretacao.regras} pelas regras`} regra="Quem entendeu a primeira mensagem: a IA (pelo AI Gateway) ou as regras locais (quando a IA falha, demora mais de 8 s, está bloqueada ou não é autorizada pela política)." />
        <Numero rotulo="Acerto da sugestão de categoria" valor={pct(s.acerto)} detalhe={`${s.confirmadas} confirmada(s) de ${s.confirmadas + s.corrigidas + s.retiradas} decidida(s)`} regra="Das sugestões automáticas que a STI já decidiu, quantas foram confirmadas (sem correção nem retirada)." />
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <CartaoGrafico
          titulo="Como terminaram os atendimentos"
          descricao="Um desfecho por atendimento; os percentuais somam 100%."
          dados={<TabelaDados colunas={["Desfecho", "Atendimentos", "%"]} linhas={partes.map((p) => [p.rotulo, p.total, pct(desf(p.chave as DesfechoAnalise)?.percentual ?? null)])} />}
        >
          <BarraPartes partes={partes} />
        </CartaoGrafico>

        <CartaoGrafico
          titulo="Sugestão automática de categoria"
          descricao="O que a STI fez com a sugestão das regras, nos chamados filtrados."
          dados={<TabelaDados colunas={["Situação", "Chamados"]} linhas={partesSug.map((p) => [p.rotulo, p.total])} />}
        >
          {s.sugeridas ? <BarraPartes partes={partesSug} /> : <p className="py-6 text-center text-sm text-gray-500">Nenhuma sugestão automática nos chamados filtrados.</p>}
        </CartaoGrafico>
      </div>

      <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5" aria-labelledby="titulo-procedimentos">
        <h2 id="titulo-procedimentos" className="text-base font-bold text-gray-800">Procedimentos oficiais oferecidos</h2>
        <p className="mt-0.5 text-xs text-gray-500">Taxa = resolveu ÷ (resolveu + não resolveu). “Sem resposta”: o usuário cancelou ou abandonou antes de responder.</p>
        {e.procedimentos.length === 0 ? (
          <p className="py-6 text-center text-sm text-gray-500">Nenhum procedimento foi oferecido no período.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-xs uppercase tracking-wider text-gray-500">
                  <th scope="col" className="py-2 pr-3 font-medium">Procedimento</th>
                  <th scope="col" className="px-2 py-2 text-right font-medium">Oferecido</th>
                  <th scope="col" className="px-2 py-2 text-right font-medium">Resolveu</th>
                  <th scope="col" className="px-2 py-2 text-right font-medium">Não resolveu</th>
                  <th scope="col" className="px-2 py-2 text-right font-medium">Sem resposta</th>
                  <th scope="col" className="py-2 pl-2 text-right font-medium">Taxa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 tabular-nums">
                {e.procedimentos.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2 pr-3 text-gray-800">
                      {p.titulo}
                      {!p.ativo && <span className="ml-1 text-xs text-gray-500">(desativado)</span>}
                    </td>
                    <td className="px-2 py-2 text-right">{p.oferecido}</td>
                    <td className="px-2 py-2 text-right">{p.resolveu}</td>
                    <td className="px-2 py-2 text-right">{p.naoResolveu}</td>
                    <td className="px-2 py-2 text-right">{p.semResposta}</td>
                    <td className="py-2 pl-2 text-right font-semibold text-gray-800">{pct(p.taxa)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5" aria-labelledby="titulo-perguntas-ia">
        <h2 id="titulo-perguntas-ia" className="text-base font-bold text-gray-800">Perguntas em linguagem natural (Inteligência de Chamados)</h2>
        <p className="mt-1 text-sm text-gray-700">
          {q.total === 0
            ? "Nenhuma pergunta no período."
            : `${q.total} pergunta(s): ${q.ia} entendida(s) pela IA e ${q.regras} pelas regras · ${q.respondidas} respondida(s), ${q.naoEntendidas} não entendida(s) e ${q.recusadas} recusada(s).`}
        </p>
        {q.reservas.length > 0 && (
          <>
            <p className="mt-3 text-xs font-medium text-gray-500">Por que valeram as regras e não a IA</p>
            <ul className="mt-1 space-y-1 text-sm text-gray-700">
              {q.reservas.map((r) => (
                <li key={r.motivo} className="flex justify-between gap-2">
                  <span>{motivoEmPalavras(r.motivo)}</span>
                  <span className="font-semibold tabular-nums">{r.total}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <details className="rounded-xl border border-gray-200 bg-white p-4 text-sm shadow-sm">
        <summary className="cursor-pointer font-semibold text-gray-800">Como os números do agente são calculados (regras versão {dados.versaoRegras})</summary>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-gray-600">
          <li>Atendimento = cada assunto tratado numa conversa do Assistente IA, pela data de início (horário de Cuiabá).</li>
          <li>Cada atendimento tem um desfecho só. Em andamento parado há mais de {dados.parametros.abandonoHoras} h conta como abandonado.</li>
          <li>Resolvido pela IA = o usuário tocou em “Resolveu” num procedimento oficial. Orientação ao cidadão conta à parte.</li>
          <li>Procedimento: “não resolveu” quando o atendimento seguiu para o chamado depois de oferecido.</li>
          <li>Acerto da sugestão = confirmadas ÷ (confirmadas + corrigidas + retiradas); as que aguardam a STI não entram.</li>
          <li>Perguntas da Inteligência: do registro (sem o texto das perguntas).</li>
        </ul>
      </details>
    </div>
  );
}
