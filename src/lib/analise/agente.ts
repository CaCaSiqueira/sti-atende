import { desfechoEfetivo, filtrarAtendimentos, intervaloDoPeriodo, type AtendimentoAnalise, type Desfecho, type Filtros, type Parametros } from "./indicadores.ts";

/**
 * Efetividade do Assistente IA (regras versão 3, Sprint 21), em funções puras com testes de referência.
 * Base: os atendimentos do agente no período (com os filtros de sistema e tipo de erro, como na tela). Cada atendimento
 * tem um desfecho só; as taxas são sobre o total de atendimentos e somam 100%.
 */

export type DesfechoAnalise = Desfecho | "abandonado";
export const ORDEM_DESFECHOS: DesfechoAnalise[] = ["resolvido_procedimento", "orientado", "chamado_aberto", "sincronizacao_car", "cancelado", "abandonado", "em_andamento"];

export interface ClassificacaoAnalise {
  chamadoId: string;
  categoriaId: string | null;
  acao: "sugerida" | "validada" | "corrigida" | "removida";
  origem: "regras" | "pessoa";
  criadoEm: string;
}

export interface ConsultaAnalise {
  origem: "ia" | "regras";
  resultado: "respondida" | "nao_entendida" | "fora_do_escopo" | "falha";
  /** Por que valeram as regras e não a IA (sem texto da pergunta). */
  reservaIa: string | null;
  criadoEm: string;
}

export interface ProcedimentoBasico {
  id: string;
  titulo: string;
  ativo: boolean;
}

export interface EfetividadeAgente {
  atendimentos: number;
  /** Quantidade e percentual (do total de atendimentos) de cada desfecho. */
  desfechos: { chave: DesfechoAnalise; total: number; percentual: number | null }[];
  /** Resolvidos por procedimento + orientados ao cidadão: terminaram sem chamado e sem desistência. */
  semChamado: { total: number; percentual: number | null };
  /** Média de perguntas do agente nos atendimentos encerrados (sem os em andamento e abandonados). */
  mediaPerguntas: number | null;
  /** Quem interpretou a mensagem: IA ou regras (só atendimentos com essa informação). */
  interpretacao: { ia: number; regras: number; percentualIa: number | null };
  /** Por procedimento oferecido: resolveu (tocou em "Resolveu"), não resolveu (seguiu para chamado) ou sem resposta. */
  procedimentos: { id: string; titulo: string; ativo: boolean; oferecido: number; resolveu: number; naoResolveu: number; semResposta: number; taxa: number | null }[];
  /** Sugestão automática de categoria nos chamados filtrados: o que a STI fez com ela. */
  sugestoes: { sugeridas: number; confirmadas: number; corrigidas: number; retiradas: number; aguardando: number; acerto: number | null };
  /** Perguntas em linguagem natural feitas na Inteligência de Chamados no período. */
  perguntas: { total: number; ia: number; regras: number; respondidas: number; naoEntendidas: number; recusadas: number; reservas: { motivo: string; total: number }[] };
}

const pct = (parte: number, todo: number) => (todo ? Math.round((parte / todo) * 1000) / 10 : null);

/** O que a STI fez com a primeira sugestão de cada chamado (a primeira ação de pessoa depois dela). */
export function desfechoDasSugestoes(classificacoes: ClassificacaoAnalise[], chamados: Set<string>): EfetividadeAgente["sugestoes"] {
  const porChamado = new Map<string, ClassificacaoAnalise[]>();
  for (const c of classificacoes) if (chamados.has(c.chamadoId)) porChamado.set(c.chamadoId, [...(porChamado.get(c.chamadoId) ?? []), c]);
  const r = { sugeridas: 0, confirmadas: 0, corrigidas: 0, retiradas: 0, aguardando: 0 };
  for (const lista of porChamado.values()) {
    const ordem = [...lista].sort((a, b) => a.criadoEm.localeCompare(b.criadoEm));
    const i = ordem.findIndex((x) => x.acao === "sugerida" && x.origem === "regras");
    if (i < 0) continue;
    r.sugeridas++;
    const sugerida = ordem[i];
    const pessoa = ordem.slice(i + 1).find((x) => x.origem === "pessoa");
    if (!pessoa) r.aguardando++;
    else if (pessoa.acao === "removida") r.retiradas++;
    else if (pessoa.categoriaId === sugerida.categoriaId) r.confirmadas++;
    else r.corrigidas++;
  }
  return { ...r, acerto: pct(r.confirmadas, r.confirmadas + r.corrigidas + r.retiradas) };
}

export function calcularEfetividade(
  dados: { atendimentos: AtendimentoAnalise[]; chamadosFiltrados: Set<string>; classificacoes: ClassificacaoAnalise[]; consultas: ConsultaAnalise[]; procedimentos: ProcedimentoBasico[] },
  f: Filtros,
  p: Pick<Parametros, "abandonoHoras">,
  agora: number,
): EfetividadeAgente {
  const at = filtrarAtendimentos(dados.atendimentos, f);
  const total = at.length;
  const efetivo = at.map((a) => ({ a, d: desfechoEfetivo(a, p, agora) }));
  const contagem = new Map<DesfechoAnalise, number>();
  for (const { d } of efetivo) contagem.set(d, (contagem.get(d) ?? 0) + 1);
  const desfechos = ORDEM_DESFECHOS.filter((k) => contagem.get(k)).map((chave) => ({ chave, total: contagem.get(chave)!, percentual: pct(contagem.get(chave)!, total) }));
  const semChamado = (contagem.get("resolvido_procedimento") ?? 0) + (contagem.get("orientado") ?? 0);

  const encerrados = efetivo.filter(({ d }) => d !== "em_andamento" && d !== "abandonado");
  const mediaPerguntas = encerrados.length ? Math.round((encerrados.reduce((s, { a }) => s + (a.perguntas ?? 0), 0) / encerrados.length) * 10) / 10 : null;
  const ia = at.filter((a) => a.fonte === "ia").length;
  const regras = at.filter((a) => a.fonte === "regras").length;

  const porProc = new Map<string, { oferecido: number; resolveu: number; naoResolveu: number; semResposta: number }>();
  for (const { a, d } of efetivo) {
    if (!a.procedimentoId) continue;
    const x = porProc.get(a.procedimentoId) ?? { oferecido: 0, resolveu: 0, naoResolveu: 0, semResposta: 0 };
    x.oferecido++;
    if (d === "resolvido_procedimento") x.resolveu++;
    else if (d === "chamado_aberto") x.naoResolveu++;
    else x.semResposta++;
    porProc.set(a.procedimentoId, x);
  }
  const procedimentos = [...porProc.entries()]
    .map(([id, x]) => {
      const proc = dados.procedimentos.find((pr) => pr.id === id);
      return { id, titulo: proc?.titulo ?? "Procedimento apagado", ativo: proc?.ativo ?? false, ...x, taxa: pct(x.resolveu, x.resolveu + x.naoResolveu) };
    })
    .sort((a, b) => b.oferecido - a.oferecido || a.titulo.localeCompare(b.titulo));

  const { de, ate } = intervaloDoPeriodo(f.inicio, f.fim);
  const cons = dados.consultas.filter((c) => {
    const t = Date.parse(c.criadoEm);
    return t >= de && t < ate;
  });
  const reservas = new Map<string, number>();
  for (const c of cons) if (c.origem === "regras" && c.reservaIa) reservas.set(c.reservaIa, (reservas.get(c.reservaIa) ?? 0) + 1);

  return {
    atendimentos: total,
    desfechos,
    semChamado: { total: semChamado, percentual: pct(semChamado, total) },
    mediaPerguntas,
    interpretacao: { ia, regras, percentualIa: pct(ia, ia + regras) },
    procedimentos,
    sugestoes: desfechoDasSugestoes(dados.classificacoes, dados.chamadosFiltrados),
    perguntas: {
      total: cons.length,
      ia: cons.filter((c) => c.origem === "ia").length,
      regras: cons.filter((c) => c.origem === "regras").length,
      respondidas: cons.filter((c) => c.resultado === "respondida").length,
      naoEntendidas: cons.filter((c) => c.resultado === "nao_entendida").length,
      recusadas: cons.filter((c) => c.resultado === "fora_do_escopo").length,
      reservas: [...reservas.entries()].map(([motivo, n]) => ({ motivo, total: n })).sort((a, b) => b.total - a.total || a.motivo.localeCompare(b.motivo)),
    },
  };
}
