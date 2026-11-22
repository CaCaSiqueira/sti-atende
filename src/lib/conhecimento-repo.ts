import "server-only";
import type { Procedimento } from "./conhecimento";
import { obterSupabase } from "./supabase";

/**
 * Onde a base de conhecimento fica: tabela procedimentos (banco) ou memória no modo demonstração.
 * Começa vazia: a STI cadastra os procedimentos oficiais. Cache curto por instância (vale em até 30 segundos).
 * Se o banco falhar na leitura, o agente segue sem procedimento (vai ao resumo do chamado): nunca inventa.
 */

const VALIDADE_MS = 30_000;

interface Carga {
  procedimentos: Procedimento[];
  falhou: boolean;
  em: number;
}

const escopo = globalThis as typeof globalThis & { __stiAtendeProcedimentos?: Procedimento[]; __stiAtendeCacheProcedimentos?: Carga | null };
const memoria = (): Procedimento[] => (escopo.__stiAtendeProcedimentos ??= []);

interface Linha {
  id: string;
  servico_id: string;
  titulo: string;
  gatilhos: string[];
  passos: string[];
  fonte: string;
  publico: Procedimento["publico"];
  ativo: boolean;
}

const COLUNAS = "id, servico_id, titulo, gatilhos, passos, fonte, publico, ativo";

const daLinha = (l: Linha): Procedimento => ({
  id: l.id,
  servicoId: l.servico_id,
  titulo: l.titulo,
  gatilhos: l.gatilhos,
  passos: l.passos,
  fonte: l.fonte,
  publico: l.publico,
  ativo: l.ativo,
});

/** Todos os procedimentos (ativos e desativados), sempre atuais: para a tela da STI. */
export async function listarProcedimentos(): Promise<Procedimento[]> {
  const db = obterSupabase();
  if (!db) return structuredClone(memoria());
  const { data, error } = await db.from("procedimentos").select(COLUNAS).order("servico_id").order("titulo");
  if (error) throw new Error(`Falha ao ler a base de conhecimento: ${error.message}`);
  return (data as Linha[]).map(daLinha);
}

async function carregar(): Promise<Carga> {
  const atual = escopo.__stiAtendeCacheProcedimentos;
  if (atual && Date.now() - atual.em < VALIDADE_MS) return atual;
  let carga: Carga;
  try {
    carga = { procedimentos: await listarProcedimentos(), falhou: false, em: Date.now() };
  } catch (e) {
    console.error("[conhecimento] seguindo sem procedimentos:", e instanceof Error ? e.message : e);
    carga = { procedimentos: [], falhou: true, em: Date.now() - VALIDADE_MS + 5_000 };
  }
  escopo.__stiAtendeCacheProcedimentos = carga;
  return carga;
}

/** Procedimentos que o atendimento usa (com cache curto). */
export async function carregarProcedimentos(): Promise<Procedimento[]> {
  return (await carregar()).procedimentos;
}

/** Para a Saúde do Sistema. */
export async function situacaoConhecimento(): Promise<{ ativos: number; falhou: boolean }> {
  const c = await carregar();
  return { ativos: c.procedimentos.filter((p) => p.ativo).length, falhou: c.falhou };
}

export type ResultadoGravacao = { ok: true; procedimento: Procedimento } | { ok: false; status: 404; erro: string };

/** Cria (sem id) ou atualiza um procedimento. Registra quem alterou e quando. */
export async function gravarProcedimento(p: Omit<Procedimento, "id"> & { id?: string }, usuarioId: string | null): Promise<ResultadoGravacao> {
  const db = obterSupabase();
  escopo.__stiAtendeCacheProcedimentos = null;
  if (!db) {
    const lista = memoria();
    if (!p.id) {
      const novo = { ...structuredClone(p), id: crypto.randomUUID() } as Procedimento;
      lista.push(novo);
      return { ok: true, procedimento: novo };
    }
    const i = lista.findIndex((x) => x.id === p.id);
    if (i < 0) return { ok: false, status: 404, erro: "Procedimento não encontrado." };
    lista[i] = structuredClone(p) as Procedimento;
    return { ok: true, procedimento: lista[i] };
  }
  const linha = {
    servico_id: p.servicoId,
    titulo: p.titulo,
    gatilhos: p.gatilhos,
    passos: p.passos,
    fonte: p.fonte,
    publico: p.publico,
    ativo: p.ativo,
    atualizado_em: new Date().toISOString(),
    atualizado_por: usuarioId,
  };
  if (!p.id) {
    const { data, error } = await db.from("procedimentos").insert(linha).select(COLUNAS).single();
    if (error) throw new Error(`Falha ao criar o procedimento: ${error.message}`);
    return { ok: true, procedimento: daLinha(data as Linha) };
  }
  const { data, error } = await db.from("procedimentos").update(linha).eq("id", p.id).select(COLUNAS);
  if (error) throw new Error(`Falha ao salvar o procedimento: ${error.message}`);
  if (!data?.length) return { ok: false, status: 404, erro: "Procedimento não encontrado." };
  return { ok: true, procedimento: daLinha(data[0] as Linha) };
}
