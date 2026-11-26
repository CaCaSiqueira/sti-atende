import "server-only";
import type { TipoProblema } from "./chamado-preparado";
import type { AtendimentoAnalise, Desfecho } from "./analise/indicadores";
import type { Perfil } from "./perfil";
import type { Intencao } from "./roteamento";
import { lerEmPaginas, obterSupabase } from "./supabase";

/**
 * Atendimentos do agente: cada assunto dentro de uma conversa, com o desfecho (chamado aberto, resolvido por
 * procedimento, orientado, cancelado, sincronização do CAR). Base dos indicadores do agente, separada dos chamados:
 * o atendimento que gerou chamado aponta para ele e não é contado de novo.
 * Falha aqui não interrompe o atendimento: fica no log do servidor (como a auditoria).
 */

export interface DadosAtendimento {
  intencao?: Intencao | null;
  servicoId?: string | null;
  tipoProblema?: TipoProblema | null;
  fonte?: "ia" | "regras" | null;
  perguntas?: number;
  desfecho?: Desfecho;
  procedimentoId?: string | null;
  chamadoId?: string | null;
  /** Conta real ou de demonstração (Sprint 24): os indicadores operacionais deixam a demonstração de fora. */
  contextoDados?: "real" | "demonstracao";
}

interface Registro extends AtendimentoAnalise {
  id: string;
  conversaId: string;
  perfil: Perfil | null;
  intencao: Intencao | null;
  fonte: "ia" | "regras" | null;
  perguntas: number;
  procedimentoId: string | null;
  encerradoEm: string | null;
  contextoDados: "real" | "demonstracao" | "nao_informado";
}

const escopo = globalThis as typeof globalThis & { __stiAtendeAtendimentos?: Registro[] };
const memoria = (): Registro[] => (escopo.__stiAtendeAtendimentos ??= []);

const encerra = (d: DadosAtendimento) => d.desfecho !== undefined && d.desfecho !== "em_andamento";

const paraLinha = (d: DadosAtendimento) => ({
  ...(d.intencao !== undefined ? { intencao: d.intencao } : {}),
  ...(d.servicoId !== undefined ? { servico_id: d.servicoId } : {}),
  ...(d.tipoProblema !== undefined ? { tipo_problema: d.tipoProblema } : {}),
  ...(d.fonte !== undefined ? { fonte: d.fonte } : {}),
  ...(d.perguntas !== undefined ? { perguntas: d.perguntas } : {}),
  ...(d.desfecho !== undefined ? { desfecho: d.desfecho } : {}),
  ...(d.procedimentoId !== undefined ? { procedimento_id: d.procedimentoId } : {}),
  ...(d.chamadoId !== undefined ? { chamado_id: d.chamadoId } : {}),
  ...(d.contextoDados !== undefined ? { contexto_dados: d.contextoDados } : {}),
});

/** Começa um atendimento (assunto novo). Devolve o id, ou null se não conseguiu gravar. */
export async function iniciarAtendimento(conversaId: string, perfil: Perfil | null, d: DadosAtendimento): Promise<string | null> {
  const agora = new Date().toISOString();
  const db = obterSupabase();
  if (!db) {
    const r: Registro = {
      id: crypto.randomUUID(),
      conversaId,
      perfil,
      intencao: d.intencao ?? null,
      servicoId: d.servicoId ?? null,
      tipoProblema: d.tipoProblema ?? null,
      fonte: d.fonte ?? null,
      perguntas: d.perguntas ?? 0,
      desfecho: d.desfecho ?? "em_andamento",
      procedimentoId: d.procedimentoId ?? null,
      chamadoId: d.chamadoId ?? null,
      contextoDados: d.contextoDados ?? "nao_informado",
      iniciadoEm: agora,
      atualizadoEm: agora,
      encerradoEm: encerra(d) ? agora : null,
    };
    memoria().push(r);
    return r.id;
  }
  const { data, error } = await db
    .from("atendimentos")
    .insert({ conversa_id: conversaId, perfil, ...paraLinha(d), ...(encerra(d) ? { encerrado_em: agora } : {}) })
    .select("id")
    .single();
  if (error) {
    console.error(`[atendimentos] Falha ao iniciar: ${error.message}`);
    return null;
  }
  return data.id;
}

/** Atualiza o atendimento (sistema escolhido, perguntas, desfecho...). Desfecho final grava o encerramento. */
export async function atualizarAtendimento(id: string | null | undefined, d: DadosAtendimento): Promise<void> {
  if (!id) return;
  const agora = new Date().toISOString();
  const db = obterSupabase();
  if (!db) {
    const r = memoria().find((x) => x.id === id);
    if (!r) return;
    Object.assign(r, Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined)), { atualizadoEm: agora, ...(encerra(d) ? { encerradoEm: agora } : {}) });
    return;
  }
  const { error } = await db
    .from("atendimentos")
    .update({ ...paraLinha(d), atualizado_em: agora, ...(encerra(d) ? { encerrado_em: agora } : {}) })
    .eq("id", id);
  if (error) console.error(`[atendimentos] Falha ao atualizar ${id}: ${error.message}`);
}

/** Atendimentos iniciados em [de, ate), para a análise (até `limite`). */
export async function listarAtendimentosParaAnalise(de: string, ate: string, limite: number): Promise<AtendimentoAnalise[]> {
  const db = obterSupabase();
  if (!db) {
    return memoria()
      .filter((a) => a.iniciadoEm >= de && a.iniciadoEm < ate && a.contextoDados !== "demonstracao")
      .slice(0, limite)
      .map(({ iniciadoEm, atualizadoEm, servicoId, tipoProblema, desfecho, chamadoId, fonte, perguntas, procedimentoId }) => ({ iniciadoEm, atualizadoEm, servicoId, tipoProblema, desfecho, chamadoId, fonte, perguntas, procedimentoId }));
  }
  type Linha = { iniciado_em: string; atualizado_em: string; servico_id: string | null; tipo_problema: TipoProblema | null; desfecho: Desfecho; chamado_id: string | null; fonte: "ia" | "regras" | null; perguntas: number; procedimento_id: string | null };
  const linhas = await lerEmPaginas<Linha>(
    (i, f) =>
      db
        .from("atendimentos")
        .select("iniciado_em, atualizado_em, servico_id, tipo_problema, desfecho, chamado_id, fonte, perguntas, procedimento_id")
        // Sprint 24: contas de demonstração ficam fora dos indicadores operacionais.
        .neq("contexto_dados", "demonstracao")
        .gte("iniciado_em", de)
        .lt("iniciado_em", ate)
        .order("iniciado_em", { ascending: false })
        .order("id")
        .range(i, f),
    limite,
  ).catch((e: Error) => {
    throw new Error(`Falha ao ler os atendimentos: ${e.message}`);
  });
  return linhas.map((l) => ({
    iniciadoEm: l.iniciado_em,
    atualizadoEm: l.atualizado_em,
    servicoId: l.servico_id,
    tipoProblema: l.tipo_problema,
    desfecho: l.desfecho,
    chamadoId: l.chamado_id,
    fonte: l.fonte,
    perguntas: l.perguntas,
    procedimentoId: l.procedimento_id,
  }));
}
