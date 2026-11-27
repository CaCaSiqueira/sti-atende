import "server-only";
import { obterSupabase } from "./supabase";
import { detalheSeguro, metodoValido, pseudonimizarIp, rotaSegura, type TipoEventoSeguranca } from "./eventos-seguranca-regras";
import type { Perfil } from "./perfil";

/**
 * Eventos de segurança da aplicação (Sprint 24.2, achado A-10): login, MFA, troca de senha e acesso negado.
 * - Banco: tabela `eventos_seguranca_app` (migração 20261127120000_sprint24_2.sql). Sem banco (modo demonstração e
 *   testes): memória.
 * - Também vai uma linha estruturada para os logs do servidor (sem dado pessoal).
 * - Registrar nunca derruba a operação: falha no registro só vai para o log de erro.
 */
export interface EventoSeguranca {
  tipo: TipoEventoSeguranca;
  usuarioId?: string | null;
  perfil?: Perfil | null;
  rota?: string | null;
  metodo?: string | null;
  ip?: string | null;
  detalhe?: Record<string, unknown>;
}

type Gravado = Omit<EventoSeguranca, "ip"> & { ipHash: string | null; criadoEm: string };
const escopo = globalThis as typeof globalThis & { __stiAtendeEventosApp?: Gravado[] };
const memoria = () => (escopo.__stiAtendeEventosApp ??= []);
export const eventosAppEmMemoria = (): readonly Gravado[] => memoria();

/** Chave do resumo do IP: a do servidor, nunca enviada a ninguém. */
const chaveIp = () => process.env.REGISTRO_CHAVE_IP || process.env.SUPABASE_SECRET_KEY || "";

export async function registrarEventoSeguranca(e: EventoSeguranca): Promise<void> {
  const gravado: Gravado = {
    tipo: e.tipo,
    usuarioId: e.usuarioId ?? null,
    perfil: e.perfil ?? null,
    rota: rotaSegura(e.rota),
    metodo: metodoValido(e.metodo),
    detalhe: detalheSeguro(e.detalhe),
    ipHash: pseudonimizarIp(e.ip, chaveIp()),
    criadoEm: new Date().toISOString(),
  };
  console.info(JSON.stringify({ origem: "seguranca", evento: gravado.tipo, perfil: gravado.perfil, rota: gravado.rota, metodo: gravado.metodo, em: gravado.criadoEm }));
  try {
    const db = obterSupabase();
    if (!db) {
      memoria().push(gravado);
      return;
    }
    const { error } = await db.from("eventos_seguranca_app").insert({
      tipo: gravado.tipo,
      usuario_id: gravado.usuarioId && /^[0-9a-f-]{36}$/.test(gravado.usuarioId) ? gravado.usuarioId : null,
      perfil: gravado.perfil,
      rota: gravado.rota,
      metodo: gravado.metodo,
      ip_hash: gravado.ipHash,
      detalhe: gravado.detalhe,
    });
    if (error) console.error("[seguranca] evento não registrado:", error.message);
  } catch (erro) {
    console.error("[seguranca] evento não registrado:", erro instanceof Error ? erro.message : erro);
  }
}

/** Retenção (padrão 90 dias, parâmetro `retencao_eventos_app`): apaga os vencidos. Chamado pela limpeza diária. */
export async function limparEventosApp(agora = Date.now()): Promise<{ apagados: number }> {
  const db = obterSupabase();
  if (!db) {
    const corte = new Date(agora - 90 * 86_400_000).toISOString();
    const antes = memoria().length;
    escopo.__stiAtendeEventosApp = memoria().filter((g) => g.criadoEm >= corte);
    return { apagados: antes - memoria().length };
  }
  const { data } = await db.from("parametros").select("valor").eq("chave", "retencao_eventos_app").maybeSingle();
  const dias = Number((data?.valor as { dias?: unknown } | undefined)?.dias);
  const corte = new Date(agora - (Number.isFinite(dias) && dias >= 7 ? dias : 90) * 86_400_000).toISOString();
  const { count, error } = await db.from("eventos_seguranca_app").delete({ count: "exact" }).lt("criado_em", corte);
  if (error) throw new Error(`Falha na retenção dos eventos de segurança: ${error.message}`);
  return { apagados: count ?? 0 };
}
