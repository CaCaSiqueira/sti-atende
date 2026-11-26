import "server-only";
import { CONTEXTO_INICIAL, type ContextoConversa } from "./conversa";
import type { Perfil } from "./perfil";
import { obterSupabase } from "./supabase";

/**
 * Onde a conversa fica guardada: banco (tabela conversas) ou memória no modo demonstração.
 * Também registra a auditoria (tabela auditoria_atendimento) e a trava contra clique duplo.
 */

export interface Conversa {
  id: string;
  usuarioId: string | null;
  perfil: Perfil | null;
  contexto: ContextoConversa;
}

export type EventoAuditoria = "classificacao" | "decisao" | "acao_executada" | "acao_recusada" | "falha" | "chamada_ia";

interface Memoria {
  conversas: Map<string, Conversa & { estadoTrava: string }>;
  auditoria: { conversaId: string | null; evento: EventoAuditoria; detalhe: Record<string, unknown>; em: string }[];
}
const escopo = globalThis as typeof globalThis & { __stiAtendeConversas?: Memoria };
const memoria: Memoria = (escopo.__stiAtendeConversas ??= { conversas: new Map(), auditoria: [] });

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Conversa do próprio usuário, ou null (não existe, id inválido ou é de outra pessoa). */
export async function carregarConversa(id: string | undefined, usuarioId: string | null): Promise<Conversa | null> {
  if (!id || !ID.test(id)) return null;
  const db = obterSupabase();
  if (!db) {
    const c = memoria.conversas.get(id);
    return c && c.usuarioId === usuarioId ? { id: c.id, usuarioId: c.usuarioId, perfil: c.perfil, contexto: structuredClone(c.contexto) } : null;
  }
  const { data, error } = await db.from("conversas").select("id, usuario_id, perfil, contexto").eq("id", id).maybeSingle();
  if (error) throw new Error(`Falha ao abrir a conversa: ${error.message}`);
  if (!data || (data.usuario_id ?? null) !== usuarioId) return null;
  return { id: data.id, usuarioId: data.usuario_id, perfil: data.perfil, contexto: { ...CONTEXTO_INICIAL, ...(data.contexto as ContextoConversa) } };
}

export async function criarConversa(usuarioId: string | null, perfil: Perfil | null): Promise<Conversa> {
  const db = obterSupabase();
  if (!db) {
    const c = { id: crypto.randomUUID(), usuarioId, perfil, contexto: structuredClone(CONTEXTO_INICIAL), estadoTrava: "livre" };
    memoria.conversas.set(c.id, c);
    return { id: c.id, usuarioId, perfil, contexto: structuredClone(c.contexto) };
  }
  const { data, error } = await db
    .from("conversas")
    .insert({ usuario_id: usuarioId, perfil, estado: "livre", contexto: CONTEXTO_INICIAL })
    .select("id")
    .single();
  if (error) throw new Error(`Falha ao iniciar a conversa: ${error.message}`);
  return { id: data.id, usuarioId, perfil, contexto: structuredClone(CONTEXTO_INICIAL) };
}

/** Grava o contexto e libera a trava (o estado da tabela passa a ser o do contexto). */
export async function salvarConversa(c: Conversa): Promise<void> {
  const db = obterSupabase();
  if (!db) {
    const atual = memoria.conversas.get(c.id);
    if (atual) Object.assign(atual, { contexto: structuredClone(c.contexto), estadoTrava: c.contexto.estado });
    return;
  }
  const { error } = await db
    .from("conversas")
    .update({ estado: c.contexto.estado, contexto: c.contexto, atualizada_em: new Date().toISOString() })
    .eq("id", c.id);
  if (error) throw new Error(`Falha ao salvar a conversa: ${error.message}`);
}

/**
 * Trava contra clique duplo: só UMA requisição consegue passar a conversa de `esperado` para "processando".
 * No banco é um update condicional (atômico por linha); na memória, checagem e troca sem await no meio.
 */
export async function travarEtapa(id: string, esperado: string): Promise<boolean> {
  const db = obterSupabase();
  if (!db) {
    const c = memoria.conversas.get(id);
    if (!c || c.estadoTrava !== esperado) return false;
    c.estadoTrava = "processando";
    return true;
  }
  const { data, error } = await db.from("conversas").update({ estado: "processando" }).eq("id", id).eq("estado", esperado).select("id");
  if (error) throw new Error(`Falha ao travar a conversa: ${error.message}`);
  return (data ?? []).length === 1;
}

/** Desfaz a trava quando a operação falhou, para o usuário poder tentar de novo. */
export async function destravarEtapa(id: string, estado: string): Promise<void> {
  const db = obterSupabase();
  if (!db) {
    const c = memoria.conversas.get(id);
    if (c) c.estadoTrava = estado;
    return;
  }
  await db.from("conversas").update({ estado }).eq("id", id).eq("estado", "processando");
}

/** Registro de auditoria. Falha aqui não interrompe o atendimento: fica no log do servidor. */
export async function auditar(conversaId: string | null, usuarioId: string | null, evento: EventoAuditoria, detalhe: Record<string, unknown>): Promise<void> {
  const db = obterSupabase();
  if (!db) {
    memoria.auditoria.push({ conversaId, evento, detalhe, em: new Date().toISOString() });
    if (memoria.auditoria.length > 2000) memoria.auditoria.splice(0, 1000);
    return;
  }
  const { error } = await db.from("auditoria_atendimento").insert({ conversa_id: conversaId, usuario_id: usuarioId, evento, detalhe });
  if (error) console.error(`[auditoria] Falha ao registrar ${evento}: ${error.message}`);
}

/** Últimos eventos de auditoria de uma conversa (para testes e verificação). */
export async function auditoriaDaConversa(conversaId: string): Promise<{ evento: EventoAuditoria; detalhe: Record<string, unknown> }[]> {
  const db = obterSupabase();
  if (!db) return memoria.auditoria.filter((a) => a.conversaId === conversaId).map(({ evento, detalhe }) => ({ evento, detalhe }));
  const { data, error } = await db.from("auditoria_atendimento").select("evento, detalhe").eq("conversa_id", conversaId).order("id");
  if (error) throw new Error(`Falha ao ler a auditoria: ${error.message}`);
  return data as { evento: EventoAuditoria; detalhe: Record<string, unknown> }[];
}
