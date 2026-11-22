import "server-only";
import { CATALOGO_PADRAO, type Servico } from "./catalogo";
import { obterSupabase } from "./supabase";

/**
 * Onde o catálogo fica: tabela catalogo_servicos (banco) ou memória no modo demonstração.
 * O atendimento lê com cache curto por instância do servidor: uma edição da STI vale em até 30 segundos.
 * Se o banco falhar na leitura, o chat continua com o catálogo padrão (e a Saúde do Sistema mostra a falha).
 */

const VALIDADE_MS = 30_000;

export type FonteCatalogo = "banco" | "memoria" | "padrao_por_falha";

interface Carga {
  servicos: Servico[];
  fonte: FonteCatalogo;
  em: number;
}

const escopo = globalThis as typeof globalThis & { __stiAtendeCatalogo?: Servico[]; __stiAtendeCacheCatalogo?: Carga | null };
const memoria = (): Servico[] => (escopo.__stiAtendeCatalogo ??= structuredClone(CATALOGO_PADRAO));

interface Linha {
  id: string;
  nome: string;
  grupo: string | null;
  intencao: Servico["intencao"];
  sinonimos: string[];
  expressoes: string[];
  pergunta: string | null;
  dados_obrigatorios: Servico["dadosObrigatorios"];
  acoes: Servico["acoes"];
  integracao: Servico["integracao"];
  setor: Servico["setor"];
  equipe: string | null;
  prioridade: Servico["prioridade"];
  publico: Servico["publico"];
  ativo: boolean;
  ordem: number;
}

const COLUNAS =
  "id, nome, grupo, intencao, sinonimos, expressoes, pergunta, dados_obrigatorios, acoes, integracao, setor, equipe, prioridade, publico, ativo, ordem";

const daLinha = (l: Linha): Servico => ({
  id: l.id,
  nome: l.nome,
  grupo: l.grupo,
  intencao: l.intencao,
  sinonimos: l.sinonimos,
  expressoes: l.expressoes,
  pergunta: l.pergunta,
  dadosObrigatorios: l.dados_obrigatorios,
  acoes: l.acoes,
  integracao: l.integracao,
  setor: l.setor,
  equipe: l.equipe,
  prioridade: l.prioridade,
  publico: l.publico,
  ativo: l.ativo,
  ordem: l.ordem,
});

const paraLinha = (s: Servico): Linha => ({
  id: s.id,
  nome: s.nome,
  grupo: s.grupo,
  intencao: s.intencao,
  sinonimos: s.sinonimos,
  expressoes: s.expressoes,
  pergunta: s.pergunta,
  dados_obrigatorios: s.dadosObrigatorios,
  acoes: s.acoes,
  integracao: s.integracao,
  setor: s.setor,
  equipe: s.equipe,
  prioridade: s.prioridade,
  publico: s.publico,
  ativo: s.ativo,
  ordem: s.ordem,
});

/** Catálogo completo (ativos e desativados), sempre atual: para a tela da STI. */
export async function listarCatalogo(): Promise<Servico[]> {
  const db = obterSupabase();
  if (!db) return structuredClone(memoria()).sort((a, b) => a.ordem - b.ordem);
  const { data, error } = await db.from("catalogo_servicos").select(COLUNAS).order("ordem").order("id");
  if (error) throw new Error(`Falha ao ler o catálogo: ${error.message}`);
  return (data as Linha[]).map(daLinha);
}

async function carregar(): Promise<Carga> {
  const atual = escopo.__stiAtendeCacheCatalogo;
  if (atual && Date.now() - atual.em < VALIDADE_MS) return atual;
  let carga: Carga;
  try {
    const db = obterSupabase();
    carga = { servicos: await listarCatalogo(), fonte: db ? "banco" : "memoria", em: Date.now() };
  } catch (e) {
    console.error("[catalogo] usando o catálogo padrão:", e instanceof Error ? e.message : e);
    // Tenta de novo em 5 segundos, não em 30.
    carga = { servicos: structuredClone(CATALOGO_PADRAO), fonte: "padrao_por_falha", em: Date.now() - VALIDADE_MS + 5_000 };
  }
  escopo.__stiAtendeCacheCatalogo = carga;
  return carga;
}

/** Catálogo que o atendimento usa (com cache curto). */
export async function carregarCatalogo(): Promise<Servico[]> {
  return (await carregar()).servicos;
}

/** Para a Saúde do Sistema: de onde veio o catálogo e quantos serviços estão ativos. */
export async function situacaoCatalogo(): Promise<{ fonte: FonteCatalogo; ativos: number; total: number }> {
  const c = await carregar();
  return { fonte: c.fonte, ativos: c.servicos.filter((s) => s.ativo).length, total: c.servicos.length };
}

export type ResultadoGravacao = { ok: true; servico: Servico } | { ok: false; status: 404 | 409; erro: string };

/** Cria (novo = true) ou atualiza um serviço. Registra quem alterou e quando. */
export async function gravarServico(s: Servico, novo: boolean, usuarioId: string | null): Promise<ResultadoGravacao> {
  const db = obterSupabase();
  escopo.__stiAtendeCacheCatalogo = null;
  if (!db) {
    const lista = memoria();
    const i = lista.findIndex((x) => x.id === s.id);
    if (novo && i >= 0) return { ok: false, status: 409, erro: "Já existe um serviço com esse código." };
    if (!novo && i < 0) return { ok: false, status: 404, erro: "Serviço não encontrado." };
    if (novo) lista.push(structuredClone(s));
    else lista[i] = structuredClone(s);
    return { ok: true, servico: s };
  }
  const linha = { ...paraLinha(s), atualizado_em: new Date().toISOString(), atualizado_por: usuarioId };
  if (novo) {
    const { error } = await db.from("catalogo_servicos").insert(linha);
    if (error?.code === "23505") return { ok: false, status: 409, erro: "Já existe um serviço com esse código." };
    if (error) throw new Error(`Falha ao criar o serviço: ${error.message}`);
    return { ok: true, servico: s };
  }
  const { data, error } = await db.from("catalogo_servicos").update(linha).eq("id", s.id).select("id");
  if (error) throw new Error(`Falha ao salvar o serviço: ${error.message}`);
  if (!data?.length) return { ok: false, status: 404, erro: "Serviço não encontrado." };
  return { ok: true, servico: s };
}
