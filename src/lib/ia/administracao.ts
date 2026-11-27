import "server-only";
import { lerEmPaginas, obterSupabase } from "../supabase";
import { definirBloqueio, estadoBloqueio, type EstadoBloqueio } from "./bloqueio";
import { eventosEmMemoria, type EventoGravado } from "./eventos";
import { rastrosEmMemoria } from "./rastros";

/**
 * Administração dos registros de segurança da IA (só STI, pela API /api/ia/seguranca):
 * resumo dos eventos (sem textos originais), bloqueio emergencial, retenção excepcional e limpeza.
 * TODA consulta e mudança fica em auditoria_consultas_ia (quem, o quê, filtros e contagens; sem dados pessoais).
 */

export type RecursoAdmin = "eventos_seguranca" | "rastros_rag" | "bloqueio_ia" | "retencao_excepcional" | "limpeza" | "parametros";
export type AcaoAdmin = "consultar" | "ligar" | "desligar" | "reter" | "liberar" | "limpar" | "alterar";

interface RegistroAdmin {
  usuarioId: string | null;
  recurso: RecursoAdmin;
  acao: AcaoAdmin;
  detalhe: Record<string, unknown>;
  em: string;
}

const escopo = globalThis as typeof globalThis & { __stiAtendeAuditoriaAdminIa?: RegistroAdmin[] };
const memoria = (): RegistroAdmin[] => (escopo.__stiAtendeAuditoriaAdminIa ??= []);
export const auditoriaAdminEmMemoria = (): RegistroAdmin[] => memoria();

export async function registrarConsultaAdmin(usuarioId: string | null, recurso: RecursoAdmin, acao: AcaoAdmin, detalhe: Record<string, unknown> = {}): Promise<void> {
  const db = obterSupabase();
  if (!db) {
    memoria().push({ usuarioId, recurso, acao, detalhe, em: new Date().toISOString() });
    return;
  }
  const { error } = await db.from("auditoria_consultas_ia").insert({ usuario_id: usuarioId, recurso, acao, detalhe });
  if (error) throw new Error(`Falha ao registrar a consulta administrativa: ${error.message}`);
}

export interface EventoResumo {
  id: string | number;
  em: string;
  camada: string;
  regra: string;
  resultado: string;
  severidade: string;
  motivo: string | null;
  provedor: string | null;
  perfil: string | null;
  contextoDados: string;
  versaoPolitica: string;
  retencaoExcepcional: boolean;
}

export interface ResumoSeguranca {
  dias: number;
  total: number;
  porCamada: Record<string, number>;
  porRegra: Record<string, number>;
  /** Últimos eventos (sem detalhe, sem conversa): para conferência rápida. A tela completa é a da Sprint 25. */
  recentes: EventoResumo[];
  bloqueio: EstadoBloqueio;
  limite: boolean;
}

const LIMITE = 5000;

/** Resumo dos eventos dos últimos `dias` dias. Registra a consulta na auditoria administrativa. */
export async function resumoSeguranca(dias: number, usuarioId: string | null): Promise<ResumoSeguranca> {
  const desde = new Date(Date.now() - dias * 86_400_000).toISOString();
  let eventos: EventoResumo[];
  const db = obterSupabase();
  if (!db) {
    eventos = eventosEmMemoria()
      .filter((e) => e.em >= desde)
      .map((e: EventoGravado, i) => ({
        id: i + 1,
        em: e.em,
        camada: e.camada,
        regra: e.regra,
        resultado: e.resultado,
        severidade: e.severidade,
        motivo: e.motivo,
        provedor: e.provedor,
        perfil: e.perfil,
        contextoDados: e.contextoDados,
        versaoPolitica: e.versaoPolitica,
        retencaoExcepcional: false,
      }));
  } else {
    type Linha = { id: number; criado_em: string; camada: string; regra: string; resultado: string; severidade: string; motivo: string | null; provedor: string | null; perfil: string | null; contexto_dados: string; versao_politica: string; retencao_excepcional: boolean };
    const linhas = await lerEmPaginas<Linha>(
      (i, f) =>
        db
          .from("eventos_seguranca_ia")
          .select("id, criado_em, camada, regra, resultado, severidade, motivo, provedor, perfil, contexto_dados, versao_politica, retencao_excepcional")
          .gte("criado_em", desde)
          .order("criado_em", { ascending: false })
          .order("id")
          .range(i, f),
      LIMITE + 1,
    );
    eventos = linhas.map((l) => ({
      id: l.id,
      em: l.criado_em,
      camada: l.camada,
      regra: l.regra,
      resultado: l.resultado,
      severidade: l.severidade,
      motivo: l.motivo,
      provedor: l.provedor,
      perfil: l.perfil,
      contextoDados: l.contexto_dados,
      versaoPolitica: l.versao_politica,
      retencaoExcepcional: l.retencao_excepcional,
    }));
  }
  const limite = eventos.length > LIMITE;
  eventos = eventos.slice(0, LIMITE).sort((a, b) => b.em.localeCompare(a.em));
  const contar = (chave: (e: EventoResumo) => string) => eventos.reduce<Record<string, number>>((m, e) => ((m[chave(e)] = (m[chave(e)] ?? 0) + 1), m), {});
  await registrarConsultaAdmin(usuarioId, "eventos_seguranca", "consultar", { dias, total: eventos.length });
  return { dias, total: eventos.length, porCamada: contar((e) => e.camada), porRegra: contar((e) => e.regra), recentes: eventos.slice(0, 30), bloqueio: await estadoBloqueio(), limite };
}

/**
 * Liga ou desliga o bloqueio emergencial. Só por pessoa autenticada da STI. No banco, quem registra a auditoria
 * (responsável e motivo) é o próprio banco, por gatilho em `parametros`, valendo também para comando direto.
 */
export async function mudarBloqueio(ativo: boolean, motivo: string | null, usuarioId: string | null): Promise<EstadoBloqueio> {
  const estado = await definirBloqueio(ativo, motivo, usuarioId);
  if (!obterSupabase()) await registrarConsultaAdmin(usuarioId, "bloqueio_ia", ativo ? "ligar" : "desligar", { motivo: motivo?.slice(0, 200) ?? null });
  return estado;
}

/** Retenção excepcional (evidência de incidente) ou liberação. O banco exige o motivo e registra quem autorizou. */
export async function reterEventos(ids: number[], motivo: string, usuarioId: string | null, reter: boolean): Promise<number> {
  if (!usuarioId) throw new Error("A retenção excepcional exige uma pessoa identificada da STI.");
  const db = obterSupabase();
  if (!db) {
    await registrarConsultaAdmin(usuarioId, "retencao_excepcional", reter ? "reter" : "liberar", { eventos: ids.length });
    return ids.length;
  }
  const { data, error } = await db.rpc("reter_eventos_seguranca", { p_ids: ids, p_motivo: motivo, p_usuario: usuarioId, p_reter: reter });
  if (error) throw new Error(`Falha na retenção excepcional: ${error.message}`);
  return Number(data ?? 0);
}

/**
 * Limpeza dos registros vencidos (retenção configurável; agregados preservados). Chamada pelo agendamento diário.
 * Em memória (modo demonstração), apaga só os vencidos por 90 dias.
 */
export async function limparRegistrosIa(): Promise<Record<string, unknown>> {
  const db = obterSupabase();
  if (!db) {
    const limite = new Date(Date.now() - 90 * 86_400_000).toISOString();
    const antes = { e: eventosEmMemoria().length, r: rastrosEmMemoria().length };
    const ev = eventosEmMemoria().filter((e) => e.em >= limite);
    const ra = rastrosEmMemoria().filter((r) => r.em >= limite);
    eventosEmMemoria().splice(0, eventosEmMemoria().length, ...ev);
    rastrosEmMemoria().splice(0, rastrosEmMemoria().length, ...ra);
    return { executada: true, eventos_apagados: antes.e - ev.length, rastros_apagados: antes.r - ra.length, dias_eventos: 90, dias_rastros: 90 };
  }
  const { data, error } = await db.rpc("limpar_registros_ia");
  if (error) throw new Error(`Falha na limpeza dos registros da IA: ${error.message}`);
  return (data ?? {}) as Record<string, unknown>;
}
