import "server-only";
import type { ClassificacaoDado, Procedimento, TipoConhecimento } from "./conhecimento";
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

export interface VersaoProcedimento extends Procedimento {
  versao: number;
  registradoEm: string;
}

const escopo = globalThis as typeof globalThis & {
  __stiAtendeProcedimentos?: Procedimento[];
  __stiAtendeCacheProcedimentos?: Carga | null;
  __stiAtendeVersoesProcedimentos?: VersaoProcedimento[];
};
const memoria = (): Procedimento[] => (escopo.__stiAtendeProcedimentos ??= []);
const versoesEmMemoria = (): VersaoProcedimento[] => (escopo.__stiAtendeVersoesProcedimentos ??= []);

interface Linha {
  id: string;
  servico_id: string;
  titulo: string;
  gatilhos: string[];
  passos: string[];
  fonte: string;
  publico: Procedimento["publico"];
  ativo: boolean;
  versao: number;
  tipo: TipoConhecimento;
  publico_geral: boolean;
  classificacao_dado: ClassificacaoDado;
  envio_externo_permitido: boolean;
}

const COLUNAS = "id, servico_id, titulo, gatilhos, passos, fonte, publico, ativo, versao, tipo, publico_geral, classificacao_dado, envio_externo_permitido";

const daLinha = (l: Linha): Procedimento => ({
  id: l.id,
  servicoId: l.servico_id,
  titulo: l.titulo,
  gatilhos: l.gatilhos,
  passos: l.passos,
  fonte: l.fonte,
  publico: l.publico,
  ativo: l.ativo,
  versao: l.versao,
  tipo: l.tipo,
  publicoGeral: l.publico_geral,
  classificacaoDado: l.classificacao_dado,
  envioExternoPermitido: l.envio_externo_permitido,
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

/** Como carregarProcedimentos, dizendo se a leitura da base falhou (o atendimento segue, e o rastro registra). */
export async function carregarBase(): Promise<{ procedimentos: Procedimento[]; falhou: boolean }> {
  const c = await carregar();
  return { procedimentos: c.procedimentos, falhou: c.falhou };
}

/** Histórico de versões de um procedimento (o banco grava a cada mudança). */
export async function listarVersoes(id: string): Promise<VersaoProcedimento[]> {
  const db = obterSupabase();
  if (!db) return structuredClone(versoesEmMemoria().filter((v) => v.id === id));
  const { data, error } = await db
    .from("procedimentos_versoes")
    .select("procedimento_id, versao, servico_id, titulo, gatilhos, passos, fonte, publico, ativo, tipo, publico_geral, classificacao_dado, envio_externo_permitido, registrado_em")
    .eq("procedimento_id", id)
    .order("versao");
  if (error) throw new Error(`Falha ao ler as versões: ${error.message}`);
  return (data as (Omit<Linha, "id"> & { procedimento_id: string; registrado_em: string })[]).map((l) => ({ ...daLinha({ ...l, id: l.procedimento_id }), versao: l.versao, registradoEm: l.registrado_em }));
}

const CONTEUDO: (keyof Procedimento)[] = ["servicoId", "titulo", "gatilhos", "passos", "fonte", "publico", "ativo", "tipo", "publicoGeral", "classificacaoDado", "envioExternoPermitido"];
const mudouConteudo = (a: Procedimento, b: Procedimento) => CONTEUDO.some((k) => JSON.stringify(a[k] ?? null) !== JSON.stringify(b[k] ?? null));

/** Modo memória: a mesma regra do banco (Sprint 24): versão 1 ao criar, N+1 a cada mudança de conteúdo. */
function versionarEmMemoria(novo: Procedimento, antigo: Procedimento | null): Procedimento {
  const comPadrao: Procedimento = {
    ...novo,
    tipo: novo.tipo ?? antigo?.tipo ?? "nao_informado",
    publicoGeral: novo.publicoGeral ?? antigo?.publicoGeral ?? false,
    classificacaoDado: novo.classificacaoDado ?? antigo?.classificacaoDado ?? "nao_informado",
    envioExternoPermitido: novo.envioExternoPermitido ?? antigo?.envioExternoPermitido ?? false,
  };
  const versao = !antigo ? 1 : mudouConteudo(comPadrao, antigo) ? (antigo.versao ?? 1) + 1 : (antigo.versao ?? 1);
  const gravado = { ...comPadrao, versao };
  if (!antigo || versao !== antigo.versao) versoesEmMemoria().push({ ...structuredClone(gravado), versao, registradoEm: new Date().toISOString() });
  return gravado;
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
      const novo = versionarEmMemoria({ ...structuredClone(p), id: crypto.randomUUID() } as Procedimento, null);
      lista.push(novo);
      return { ok: true, procedimento: structuredClone(novo) };
    }
    const i = lista.findIndex((x) => x.id === p.id);
    if (i < 0) return { ok: false, status: 404, erro: "Procedimento não encontrado." };
    lista[i] = versionarEmMemoria(structuredClone(p) as Procedimento, lista[i]);
    return { ok: true, procedimento: structuredClone(lista[i]) };
  }
  const linha = {
    servico_id: p.servicoId,
    titulo: p.titulo,
    gatilhos: p.gatilhos,
    passos: p.passos,
    fonte: p.fonte,
    publico: p.publico,
    ativo: p.ativo,
    // Metadados da Sprint 24: só vão se vierem (o editor atual não os envia: o banco mantém o que já está).
    ...(p.tipo !== undefined ? { tipo: p.tipo } : {}),
    ...(p.publicoGeral !== undefined ? { publico_geral: p.publicoGeral } : {}),
    ...(p.classificacaoDado !== undefined ? { classificacao_dado: p.classificacaoDado } : {}),
    ...(p.envioExternoPermitido !== undefined ? { envio_externo_permitido: p.envioExternoPermitido } : {}),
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
