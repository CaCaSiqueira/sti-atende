import "server-only";
import type { ClassificacaoAnalise } from "./analise/agente";
import type { Categoria } from "./analise/classificacao";
import { lerEmPaginas, obterSupabase } from "./supabase";

/**
 * Categorias técnicas (tabela categorias_problema) e o histórico de classificação dos chamados
 * (tabela classificacoes_chamado). Banco ou memória (modo demonstração); cache curto por instância (30 s).
 */

const VALIDADE_MS = 30_000;

export type AcaoClassificacao = "sugerida" | "validada" | "corrigida" | "removida";

export interface RegistroClassificacao {
  categoriaId: string | null;
  acao: AcaoClassificacao;
  origem: "regras" | "pessoa";
  confianca: number | null;
  termo: string | null;
  autorNome: string | null;
  criadoEm: string;
}

interface Memoria {
  categorias: Categoria[];
  historico: (RegistroClassificacao & { chamadoId: string; autorId: string | null })[];
}
const escopo = globalThis as typeof globalThis & { __stiAtendeCategorias?: Memoria; __stiAtendeCacheCategorias?: { lista: Categoria[]; em: number } | null };
const memoria = (): Memoria => (escopo.__stiAtendeCategorias ??= { categorias: [], historico: [] });

interface Linha {
  id: string;
  nome: string;
  servico_id: string | null;
  descricao: string | null;
  gatilhos: string[];
  ativo: boolean;
}
const daLinha = (l: Linha): Categoria => ({ id: l.id, nome: l.nome, servicoId: l.servico_id, descricao: l.descricao, gatilhos: l.gatilhos, ativo: l.ativo });

/** Todas as categorias (ativas e desativadas), sempre atuais: para a tela da STI. */
export async function listarCategorias(): Promise<Categoria[]> {
  const db = obterSupabase();
  if (!db) return structuredClone(memoria().categorias).sort((a, b) => a.nome.localeCompare(b.nome));
  const { data, error } = await db.from("categorias_problema").select("id, nome, servico_id, descricao, gatilhos, ativo").order("nome");
  if (error) throw new Error(`Falha ao ler as categorias: ${error.message}`);
  return (data as Linha[]).map(daLinha);
}

/** Categorias para a sugestão automática (cache curto). Se o banco falhar, não sugere nada (nunca inventa). */
export async function carregarCategorias(): Promise<Categoria[]> {
  const c = escopo.__stiAtendeCacheCategorias;
  if (c && Date.now() - c.em < VALIDADE_MS) return c.lista;
  try {
    const lista = await listarCategorias();
    escopo.__stiAtendeCacheCategorias = { lista, em: Date.now() };
    return lista;
  } catch (e) {
    console.error("[categorias] seguindo sem sugestão:", e instanceof Error ? e.message : e);
    return [];
  }
}

export type ResultadoGravacao = { ok: true; categoria: Categoria } | { ok: false; status: 404 | 409; erro: string };

export async function gravarCategoria(c: Categoria, novo: boolean, usuarioId: string | null): Promise<ResultadoGravacao> {
  const db = obterSupabase();
  escopo.__stiAtendeCacheCategorias = null;
  if (!db) {
    const lista = memoria().categorias;
    const i = lista.findIndex((x) => x.id === c.id);
    if (novo && i >= 0) return { ok: false, status: 409, erro: "Já existe uma categoria com esse código." };
    if (!novo && i < 0) return { ok: false, status: 404, erro: "Categoria não encontrada." };
    if (novo) lista.push(structuredClone(c));
    else lista[i] = structuredClone(c);
    return { ok: true, categoria: c };
  }
  const linha = { id: c.id, nome: c.nome, servico_id: c.servicoId, descricao: c.descricao, gatilhos: c.gatilhos, ativo: c.ativo, atualizado_em: new Date().toISOString(), atualizado_por: usuarioId };
  if (novo) {
    const { error } = await db.from("categorias_problema").insert(linha);
    if (error?.code === "23505") return { ok: false, status: 409, erro: "Já existe uma categoria com esse código." };
    if (error) throw new Error(`Falha ao criar a categoria: ${error.message}`);
    return { ok: true, categoria: c };
  }
  const { data, error } = await db.from("categorias_problema").update(linha).eq("id", c.id).select("id");
  if (error) throw new Error(`Falha ao salvar a categoria: ${error.message}`);
  if (!data?.length) return { ok: false, status: 404, erro: "Categoria não encontrada." };
  return { ok: true, categoria: c };
}

/** Registra uma sugestão, confirmação, correção ou remoção no histórico do chamado. */
export async function registrarClassificacao(chamadoId: string, r: Omit<RegistroClassificacao, "criadoEm">, autorId: string | null): Promise<void> {
  const db = obterSupabase();
  if (!db) {
    memoria().historico.push({ ...r, chamadoId, autorId, criadoEm: new Date().toISOString() });
    return;
  }
  const { error } = await db.from("classificacoes_chamado").insert({
    chamado_id: chamadoId,
    categoria_id: r.categoriaId,
    acao: r.acao,
    origem: r.origem,
    confianca: r.confianca,
    termo: r.termo?.slice(0, 120) ?? null,
    autor_id: autorId,
    autor_nome: r.autorNome?.slice(0, 120) ?? null,
  });
  if (error) throw new Error(`Falha ao registrar a classificação: ${error.message}`);
}

/** Histórico de classificação de um chamado, do mais antigo ao mais novo. */
export async function historicoDeClassificacao(chamadoId: string): Promise<RegistroClassificacao[]> {
  const db = obterSupabase();
  const tira = ({ categoriaId, acao, origem, confianca, termo, autorNome, criadoEm }: RegistroClassificacao) => ({ categoriaId, acao, origem, confianca, termo, autorNome, criadoEm });
  if (!db) return memoria().historico.filter((h) => h.chamadoId === chamadoId).map(tira);
  const { data, error } = await db
    .from("classificacoes_chamado")
    .select("categoria_id, acao, origem, confianca, termo, autor_nome, criado_em")
    .eq("chamado_id", chamadoId)
    .order("id");
  if (error) throw new Error(`Falha ao ler o histórico de classificação: ${error.message}`);
  return (data as { categoria_id: string | null; acao: AcaoClassificacao; origem: "regras" | "pessoa"; confianca: number | string | null; termo: string | null; autor_nome: string | null; criado_em: string }[]).map((l) => ({
    categoriaId: l.categoria_id,
    acao: l.acao,
    origem: l.origem,
    confianca: l.confianca === null ? null : Number(l.confianca),
    termo: l.termo,
    autorNome: l.autor_nome,
    criadoEm: l.criado_em,
  }));
}

/** Chamados em que alguém da STI já decidiu a categoria (a sugestão automática não passa por cima). */
export async function chamadosDecididosPelaSti(ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const db = obterSupabase();
  if (!db) return new Set(memoria().historico.filter((h) => h.origem === "pessoa" && ids.includes(h.chamadoId)).map((h) => h.chamadoId));
  // Em lotes de 100 números, para o endereço da consulta não ficar grande demais.
  const decididos = new Set<string>();
  for (let i = 0; i < ids.length; i += 100) {
    const lote = ids.slice(i, i + 100);
    const linhas = await lerEmPaginas<{ chamado_id: string }>(
      (de, ate) => db.from("classificacoes_chamado").select("chamado_id").eq("origem", "pessoa").in("chamado_id", lote).order("id").range(de, ate),
      10_000,
    ).catch((e: Error) => {
      throw new Error(`Falha ao ler o histórico de classificação: ${e.message}`);
    });
    for (const l of linhas) decididos.add(l.chamado_id);
  }
  return decididos;
}

/** Histórico de classificação desde `de` (para o acerto da sugestão de categoria na Inteligência de Chamados). */
export async function listarClassificacoesParaAnalise(de: string, limite = 20_000): Promise<ClassificacaoAnalise[]> {
  const db = obterSupabase();
  if (!db) return memoria().historico.filter((h) => h.criadoEm >= de).map((h) => ({ chamadoId: h.chamadoId, categoriaId: h.categoriaId, acao: h.acao, origem: h.origem, criadoEm: h.criadoEm }));
  type Linha = { chamado_id: string; categoria_id: string | null; acao: AcaoClassificacao; origem: "regras" | "pessoa"; criado_em: string };
  const linhas = await lerEmPaginas<Linha>((i, f) => db.from("classificacoes_chamado").select("chamado_id, categoria_id, acao, origem, criado_em").gte("criado_em", de).order("id").range(i, f), limite).catch((e: Error) => {
    throw new Error(`Falha ao ler o histórico de classificação: ${e.message}`);
  });
  return linhas.map((l) => ({ chamadoId: l.chamado_id, categoriaId: l.categoria_id, acao: l.acao, origem: l.origem, criadoEm: l.criado_em }));
}
