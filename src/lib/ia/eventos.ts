import "server-only";
import { mascararObjeto } from "../guardrails/mascaramento";
import { REGRAS, VERSAO_POLITICA, type Achado, type CodigoRegra } from "../guardrails/regras";
import type { Perfil } from "../perfil";
import { obterSupabase } from "../supabase";
import type { ContextoDados, Provedor, Tarefa } from "./politica";

/**
 * Eventos de segurança dos guardrails (tabela eventos_seguranca_ia). Registro mínimo e SEM valores originais:
 * regra, camada, versão da política, ação, resultado, motivo, provedor, modelo e um detalhe com tipos e contagens.
 * O identificador da interação é o da conversa (ou um novo, fora do chat). Falha ao gravar não interrompe o
 * atendimento: fica no log do servidor. A retenção (90 dias, configurável) é aplicada pela limpeza diária.
 */

export type Resultado = "mascarado" | "alertado" | "redirecionado" | "bloqueado" | "recusado";

export interface EventoSeguranca {
  interacaoId: string;
  conversaId?: string | null;
  perfil?: Perfil | null;
  contextoDados?: ContextoDados;
  regra: CodigoRegra;
  resultado?: Resultado;
  motivo?: string | null;
  tarefa?: Tarefa | null;
  provedor?: Provedor | null;
  modelo?: string | null;
  detalhe?: Achado["detalhe"];
}

export interface EventoGravado extends Required<Omit<EventoSeguranca, "detalhe">> {
  camada: string;
  severidade: string;
  acao: string;
  versaoPolitica: string;
  detalhe: Record<string, string | number | boolean | null>;
  em: string;
}

const escopo = globalThis as typeof globalThis & { __stiAtendeEventosIa?: EventoGravado[] };
const memoria = (): EventoGravado[] => (escopo.__stiAtendeEventosIa ??= []);

const RESULTADO_PADRAO: Record<string, Resultado> = { mascarar: "mascarado", alertar: "alertado", redirecionar: "redirecionado", bloquear: "bloqueado" };

/** Detalhe seguro: só valores simples, textos curtos e mascarados (defesa extra contra valor original). */
function detalheSeguro(d: Achado["detalhe"]): Record<string, string | number | boolean | null> {
  const simples = Object.fromEntries(
    Object.entries(d ?? {})
      .slice(0, 20)
      .map(([k, v]) => [k.slice(0, 40), typeof v === "string" ? v.slice(0, 120) : v]),
  );
  return mascararObjeto(simples).valor;
}

function montar(e: EventoSeguranca): EventoGravado {
  const r = REGRAS[e.regra];
  return {
    interacaoId: e.interacaoId,
    conversaId: e.conversaId ?? null,
    perfil: e.perfil ?? null,
    contextoDados: e.contextoDados ?? "real",
    regra: e.regra,
    camada: r.camada,
    severidade: r.severidade,
    acao: r.acao,
    resultado: e.resultado ?? RESULTADO_PADRAO[r.acao] ?? "bloqueado",
    motivo: e.motivo ? e.motivo.slice(0, 120) : null,
    tarefa: e.tarefa ?? null,
    provedor: e.provedor ?? null,
    modelo: e.modelo ?? null,
    versaoPolitica: VERSAO_POLITICA,
    detalhe: detalheSeguro(e.detalhe),
    em: new Date().toISOString(),
  };
}

export async function registrarEventos(eventos: EventoSeguranca[]): Promise<void> {
  if (!eventos.length) return;
  const linhas = eventos.map(montar);
  const db = obterSupabase();
  if (!db) {
    memoria().push(...linhas);
    if (memoria().length > 5000) memoria().splice(0, 2500);
    return;
  }
  const { error } = await db.from("eventos_seguranca_ia").insert(
    linhas.map((l) => ({
      interacao_id: l.interacaoId,
      conversa_id: l.conversaId,
      perfil: l.perfil,
      contexto_dados: l.contextoDados,
      camada: l.camada,
      regra: l.regra,
      versao_politica: l.versaoPolitica,
      acao: l.acao,
      resultado: l.resultado,
      motivo: l.motivo,
      severidade: l.severidade,
      tarefa: l.tarefa,
      provedor: l.provedor,
      modelo: l.modelo,
      detalhe: l.detalhe,
    })),
  );
  if (error) console.error(`[eventos-ia] Falha ao registrar ${linhas.length} evento(s): ${error.message}`);
}

export const registrarEvento = (e: EventoSeguranca) => registrarEventos([e]);

/** Eventos em memória (modo demonstração e testes). */
export const eventosEmMemoria = (): EventoGravado[] => memoria();
