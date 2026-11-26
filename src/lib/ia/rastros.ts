import "server-only";
import { createHash } from "node:crypto";
import type { TipoResposta } from "../conversa";
import { mascarar } from "../guardrails/mascaramento";
import type { Perfil } from "../perfil";
import { obterSupabase } from "../supabase";
import type { ContextoDados } from "./politica";

/**
 * Rastro de cada recuperação de conhecimento (tabela rag_rastros), para o RAG Inspector (Sprint 25).
 * Guarda a consulta e o contexto MASCARADOS (com o hash do contexto), os candidatos com pontuação e versão, o que a
 * autorização tirou, o que foi ao modelo, provedor, modelo, política, tipo da resposta, validação e tempos.
 * Retenção de 90 dias (configurável), aplicada pela limpeza diária. Falha ao gravar não interrompe o atendimento.
 */


export interface Rastro {
  conversaId: string | null;
  atendimentoId: string | null;
  perfil: Perfil | null;
  contextoDados: ContextoDados;
  consulta: string;
  servicoId: string | null;
  candidatos: { id: string; versao: number; tipo: string; pontos: number[]; termo: string; aproximado: boolean }[];
  bloqueados: { id: string; regra: string }[];
  selecionado: { id: string; versao: number } | null;
  enviadosAoModelo: { id: string; versao: number; rotulo: string }[];
  tarefa: string | null;
  provedor: string | null;
  modelo: string | null;
  politica: string | null;
  versaoPolitica: string | null;
  tipoResposta: TipoResposta;
  validacao: Record<string, unknown>;
  /** Contexto enviado ao modelo (já mascarado); guardado só o começo, com o hash do todo. */
  contexto: string | null;
  tempos: Record<string, number>;
  tokensEntrada?: number | null;
  tokensSaida?: number | null;
}

export interface RastroGravado extends Rastro {
  id: string;
  em: string;
  contextoHash: string | null;
}

export type { TipoResposta };

const escopo = globalThis as typeof globalThis & { __stiAtendeRastrosRag?: RastroGravado[] };
const memoria = (): RastroGravado[] => (escopo.__stiAtendeRastrosRag ??= []);

export async function registrarRastro(r: Rastro): Promise<string> {
  const id = crypto.randomUUID();
  // Defesa extra: o que vai ao registro é sempre mascarado (mesmo que já tenha vindo mascarado).
  const consulta = mascarar(r.consulta).texto.slice(0, 1000);
  const contexto = r.contexto ? mascarar(r.contexto).texto : null;
  const gravado: RastroGravado = {
    ...r,
    id,
    em: new Date().toISOString(),
    consulta,
    contexto: contexto?.slice(0, 1000) ?? null,
    contextoHash: contexto ? createHash("sha256").update(contexto).digest("hex") : null,
  };
  const db = obterSupabase();
  if (!db) {
    memoria().push(gravado);
    if (memoria().length > 2000) memoria().splice(0, 1000);
    return id;
  }
  const { error } = await db.from("rag_rastros").insert({
    id,
    conversa_id: r.conversaId,
    atendimento_id: r.atendimentoId,
    perfil: r.perfil,
    contexto_dados: r.contextoDados,
    consulta_mascarada: consulta,
    servico_id: r.servicoId,
    candidatos: r.candidatos,
    bloqueados: r.bloqueados,
    selecionado: r.selecionado,
    enviados_ao_modelo: r.enviadosAoModelo,
    tarefa: r.tarefa,
    provedor: r.provedor,
    modelo: r.modelo,
    politica: r.politica,
    versao_politica: r.versaoPolitica,
    tipo_resposta: r.tipoResposta,
    validacao: r.validacao,
    contexto_hash: gravado.contextoHash,
    contexto_trecho: gravado.contexto,
    tempos: r.tempos,
    tokens_entrada: r.tokensEntrada ?? null,
    tokens_saida: r.tokensSaida ?? null,
  });
  if (error) console.error(`[rastro-rag] Falha ao registrar: ${error.message}`);
  return id;
}

/** Rastros em memória (modo demonstração e testes). */
export const rastrosEmMemoria = (): RastroGravado[] => memoria();
