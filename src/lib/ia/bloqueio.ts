import "server-only";
import { obterSupabase } from "../supabase";

/**
 * Bloqueio emergencial da IA (AI Kill Switch). Ligado, NENHUMA chamada a modelo sai, e o atendimento segue pelas
 * regras locais e pelo procedimento literal. Duas formas de ligar:
 * - variável do servidor `IA_BLOQUEIO_EMERGENCIAL=sim` (vale depois de publicar a configuração);
 * - parâmetro `ia_bloqueio_emergencial` no banco, ligado pela STI na tela de Configurações (vale em até 15 s em
 *   todas as instâncias).
 * Falhou a leitura do banco: conta como LIGADO (na dúvida, a IA não é chamada).
 */

export const CHAVE_BLOQUEIO = "ia_bloqueio_emergencial";
const VALIDADE_MS = 15_000;

export interface EstadoBloqueio {
  ativo: boolean;
  origem: "variavel_servidor" | "banco" | "falha_leitura" | "nenhuma";
  motivo: string | null;
  desde: string | null;
}

interface Valor {
  ativo?: unknown;
  motivo?: unknown;
  desde?: unknown;
}

const escopo = globalThis as typeof globalThis & {
  __stiAtendeBloqueioIa?: { ativo: boolean; motivo: string | null; desde: string | null };
  __stiAtendeCacheBloqueioIa?: { estado: EstadoBloqueio; em: number } | null;
};

const LIGADO = /^(sim|1|true|ligado|ativo)$/i;

export function bloqueioPorVariavel(env: Record<string, string | undefined> = process.env): boolean {
  return LIGADO.test(env.IA_BLOQUEIO_EMERGENCIAL?.trim() ?? "");
}

async function lerDoBanco(): Promise<EstadoBloqueio> {
  const db = obterSupabase();
  if (!db) {
    const m = escopo.__stiAtendeBloqueioIa;
    return m?.ativo ? { ativo: true, origem: "banco", motivo: m.motivo, desde: m.desde } : { ativo: false, origem: "nenhuma", motivo: null, desde: null };
  }
  const { data, error } = await db.from("parametros").select("valor").eq("chave", CHAVE_BLOQUEIO).maybeSingle();
  if (error) return { ativo: true, origem: "falha_leitura", motivo: "Falha ao ler o bloqueio emergencial: a IA fica desligada.", desde: null };
  const v = (data?.valor ?? null) as Valor | null;
  if (v?.ativo === true) return { ativo: true, origem: "banco", motivo: typeof v.motivo === "string" ? v.motivo : null, desde: typeof v.desde === "string" ? v.desde : null };
  return { ativo: false, origem: "nenhuma", motivo: null, desde: null };
}

/** Estado do bloqueio (com cache curto). Qualquer erro aqui conta como bloqueado. */
export async function estadoBloqueio(): Promise<EstadoBloqueio> {
  if (bloqueioPorVariavel()) return { ativo: true, origem: "variavel_servidor", motivo: "Bloqueio pela configuração do servidor.", desde: null };
  const cache = escopo.__stiAtendeCacheBloqueioIa;
  if (cache && Date.now() - cache.em < VALIDADE_MS) return cache.estado;
  let estado: EstadoBloqueio;
  try {
    estado = await lerDoBanco();
  } catch {
    estado = { ativo: true, origem: "falha_leitura", motivo: "Falha ao ler o bloqueio emergencial: a IA fica desligada.", desde: null };
  }
  escopo.__stiAtendeCacheBloqueioIa = { estado, em: Date.now() };
  return estado;
}

/**
 * Liga ou desliga o bloqueio no banco. Só a API de Configurações (perfil STI, pessoa autenticada) chama esta função:
 * o modelo não tem ferramentas e não altera a própria política.
 */
export async function definirBloqueio(ativo: boolean, motivo: string | null, usuarioId: string | null): Promise<EstadoBloqueio> {
  const desde = ativo ? new Date().toISOString() : null;
  const valor = { ativo, motivo: ativo ? motivo : null, desde };
  const db = obterSupabase();
  escopo.__stiAtendeCacheBloqueioIa = null;
  if (!db) {
    escopo.__stiAtendeBloqueioIa = { ativo, motivo: valor.motivo, desde };
  } else {
    const { error } = await db
      .from("parametros")
      .upsert({ chave: CHAVE_BLOQUEIO, valor, descricao: "Bloqueio emergencial da IA (Sprint 24)", atualizado_em: new Date().toISOString(), atualizado_por: usuarioId });
    if (error) throw new Error(`Falha ao gravar o bloqueio emergencial: ${error.message}`);
  }
  return estadoBloqueio();
}
