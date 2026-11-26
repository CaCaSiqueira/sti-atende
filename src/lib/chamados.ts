import "server-only";
import type { Anexo, Chamado, ChamadoDetalhe, EventoChamado, Indicadores, Prioridade, Setor, StatusChamado } from "../types/chamado";
import { textoParaClassificar } from "./analise/classificacao";
import { aplicarFiltros, filtrarChamados } from "./busca";
import { TAMANHO_PAGINA_LISTA, termoDeBusca, type EntradaLista, type PaginaLista } from "./lista-chamados";
import { EXTENSAO, type TipoImagem } from "./imagem";
import type { Usuario } from "./perfil";
import { ehSti } from "./permissoes";
import { calcularIndicadores } from "./sla";
import { lerEmPaginas, obterSupabase } from "./supabase";

/**
 * Camada de acesso a chamados.
 * Com Supabase configurado, lê e grava no banco (prints no Storage, bucket privado "prints").
 * Sem ele, só no modo demonstração (nenhuma chave do Supabase, fora da Vercel), usa dados de exemplo em memória.
 * Se o banco configurado cair, as operações dão erro: a memória nunca substitui o banco em produção (ver lib/ambiente.ts).
 * Toda mudança registra um evento no histórico do chamado (tabela chamado_eventos).
 */

export interface NovoChamado {
  assunto: string;
  descricao: string;
  setor: Setor;
  prioridade: Prioridade;
  origem: "chat" | "manual";
  classificadoPor: "ia" | "regras" | "usuario";
  interno: boolean;
  rpEquipamento?: string;
  solicitante?: string;
  solicitanteId?: string;
  /** Sistema afetado (serviço do catálogo). */
  servicoId?: string | null;
  /** Tipo do problema e mensagem de erro (chamado preparado no chat). */
  tipoProblema?: string | null;
  mensagemErro?: string | null;
  /** Conversa que originou o chamado (o atendimento não é contado de novo como chamado). */
  conversaId?: string | null;
  /** Conta real ou de demonstração (Sprint 24), decidido pelo identificador da conta no servidor. */
  contextoDados?: "real" | "demonstracao";
}

export interface MudancasChamado {
  status?: StatusChamado;
  responsavel?: { id: string | null; nome: string };
  /** null remove o RP. */
  rpEquipamento?: string | null;
  /** Nota de solução (ao concluir); null apaga (ao reabrir). */
  solucao?: string | null;
}

/** Quem fez a mudança, para o histórico. */
export interface Autor {
  id: string | null;
  nome: string;
}

const BUCKET = "prints";

/** Números de chamado no formato INC-0500 / REQ-0102. Evita consultas com lixo vindo da URL. */
const ID_CHAMADO = /^[A-Z]{2,5}-\d{1,8}$/;
const ID_ANEXO = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const idChamadoValido = (id: string) => ID_CHAMADO.test(id);

interface LinhaChamado {
  id: string;
  assunto: string;
  descricao: string | null;
  solicitante: string;
  solicitante_id: string | null;
  setor: Setor;
  responsavel: string | null;
  responsavel_id: string | null;
  status: StatusChamado;
  prioridade: Prioridade;
  aberto_em: string;
  resolvido_em: string | null;
  rp_equipamento: string | null;
  interno: boolean;
  solucao: string | null;
  servico_id: string | null;
  tipo_problema: string | null;
  mensagem_erro: string | null;
  categoria_id: string | null;
  categoria_situacao: "sugerida" | "validada" | null;
  categoria_origem: "regras" | "pessoa" | null;
  categoria_confianca: number | string | null;
  chamado_anexos: { count: number }[];
}

interface LinhaAnexo {
  id: string;
  tipo: string;
  tamanho: number;
  enviado_por_nome: string | null;
  enviado_em: string;
}

interface LinhaEvento {
  id: number;
  tipo: EventoChamado["tipo"];
  status: StatusChamado | null;
  detalhe: string | null;
  autor_nome: string | null;
  criado_em: string;
}

const COLUNAS =
  "id, assunto, descricao, solicitante, solicitante_id, setor, responsavel, responsavel_id, status, prioridade, aberto_em, resolvido_em, rp_equipamento, interno, solucao, servico_id, tipo_problema, mensagem_erro, categoria_id, categoria_situacao, categoria_origem, categoria_confianca, chamado_anexos(count)";

type Registro = Omit<ChamadoDetalhe, "anexos" | "eventos"> & { origem?: "chat" | "manual"; classificadoPor?: "ia" | "regras" | "usuario" };
type NovoEvento = Pick<EventoChamado, "tipo"> & Partial<Pick<EventoChamado, "status" | "detalhe">>;

const mapear = (l: LinhaChamado): Registro => ({
  id: l.id,
  assunto: l.assunto,
  descricao: l.descricao,
  solicitante: l.solicitante,
  solicitanteId: l.solicitante_id,
  setor: l.setor,
  responsavel: l.responsavel,
  responsavelId: l.responsavel_id,
  status: l.status,
  prioridade: l.prioridade,
  abertoEm: l.aberto_em,
  resolvidoEm: l.resolvido_em,
  rpEquipamento: l.rp_equipamento,
  interno: l.interno,
  solucao: l.solucao,
  servicoId: l.servico_id ?? null,
  tipoProblema: l.tipo_problema ?? null,
  mensagemErro: l.mensagem_erro ?? null,
  categoriaId: l.categoria_id ?? null,
  categoriaSituacao: l.categoria_situacao ?? null,
  categoriaOrigem: l.categoria_origem ?? null,
  categoriaConfianca: l.categoria_confianca === null || l.categoria_confianca === undefined ? null : Number(l.categoria_confianca),
  totalAnexos: l.chamado_anexos?.[0]?.count ?? 0,
});

const mapearAnexo = (l: LinhaAnexo): Anexo => ({
  id: l.id,
  tipo: l.tipo,
  tamanho: l.tamanho,
  enviadoPor: l.enviado_por_nome,
  enviadoEm: l.enviado_em,
});

const mapearEvento = (l: LinhaEvento): EventoChamado => ({
  id: String(l.id),
  tipo: l.tipo,
  status: l.status,
  detalhe: l.detalhe,
  autor: l.autor_nome,
  criadoEm: l.criado_em,
});

/** Só os campos da lista (sem descrição, solução nem id do solicitante). Lista branca: campo novo não vaza por engano. */
const paraLista = (c: Registro): Chamado => ({
  id: c.id,
  assunto: c.assunto,
  solicitante: c.solicitante,
  setor: c.setor,
  responsavel: c.responsavel,
  responsavelId: c.responsavelId,
  status: c.status,
  prioridade: c.prioridade,
  abertoEm: c.abertoEm,
  rpEquipamento: c.rpEquipamento,
  interno: c.interno,
  totalAnexos: c.totalAnexos,
  servicoId: c.servicoId,
});

// ---------- Fallback em memória ----------
const horasAtras = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
const exemplo = (
  c: Omit<
    Registro,
    "descricao" | "solicitanteId" | "responsavelId" | "totalAnexos" | "solucao" | "servicoId" | "tipoProblema" | "mensagemErro" | "categoriaId" | "categoriaSituacao" | "categoriaOrigem" | "categoriaConfianca"
  > & {
    solucao?: string;
    servicoId?: string;
    tipoProblema?: string;
  },
): Registro => ({
  descricao: null,
  solicitanteId: null,
  responsavelId: null,
  totalAnexos: 0,
  solucao: null,
  servicoId: null,
  tipoProblema: null,
  mensagemErro: null,
  categoriaId: null,
  categoriaSituacao: null,
  categoriaOrigem: null,
  categoriaConfianca: null,
  origem: "manual",
  ...c,
});
const EXEMPLOS_INICIAIS: Registro[] = [
  exemplo({ id: "INC-0492", servicoId: "car", tipoProblema: "erro", assunto: "Erro de sincronização CAR", solicitante: "João Henrique", setor: "CSTI", responsavel: "Thiago Andrade", status: "em_analise", prioridade: "media", abertoEm: horasAtras(5), resolvidoEm: null, rpEquipamento: null, interno: false }),
  exemplo({ id: "INC-0491", assunto: "Monitor piscando / cabo quebrado", solicitante: "Maria Cristina", setor: "GATI", responsavel: "Pitagoras", status: "resolvido", prioridade: "baixa", abertoEm: horasAtras(24), resolvidoEm: horasAtras(2), rpEquipamento: "245871", interno: true, solucao: "Cabo HDMI substituído e monitor testado com a servidora." }),
  exemplo({ id: "REQ-0102", assunto: "Queda de internet no setor", solicitante: "Carina B. Siqueira", setor: "INFRA", responsavel: "Jadiael", status: "em_analise", prioridade: "urgente", abertoEm: horasAtras(6), resolvidoEm: null, rpEquipamento: null, interno: true }),
  exemplo({ id: "INC-0490", servicoId: "sigpas", assunto: "SIGPAS não carrega relatório de licenças", solicitante: "Ana Paula", setor: "CSTI", responsavel: null, status: "aberto", prioridade: "alta", abertoEm: horasAtras(20), resolvidoEm: null, rpEquipamento: null, interno: true }),
  exemplo({ id: "INC-0489", assunto: "Impressora do protocolo sem toner", solicitante: "Roberto Lima", setor: "GATI", responsavel: "Fornecedor externo", status: "aguardando_terceiros", prioridade: "media", abertoEm: horasAtras(48), resolvidoEm: null, rpEquipamento: "198430", interno: true }),
];

/** Histórico inicial dos exemplos, igual ao que a migração da Sprint 6 gera no banco: abertura e resolução. */
const eventosIniciais = (chamados: Registro[]): (EventoChamado & { chamadoId: string })[] =>
  chamados.flatMap((c) => [
    { id: `${c.id}-a`, chamadoId: c.id, tipo: "aberto" as const, status: "aberto" as const, detalhe: null, autor: c.solicitante, criadoEm: c.abertoEm },
    ...(c.resolvidoEm
      ? [{ id: `${c.id}-r`, chamadoId: c.id, tipo: "status" as const, status: "resolvido" as const, detalhe: c.solucao, autor: null, criadoEm: c.resolvidoEm }]
      : []),
  ]);

/**
 * Estado em memória num único lugar do processo: rotas de API e páginas podem carregar cópias
 * separadas deste módulo (camadas diferentes do bundle) e precisam enxergar os mesmos chamados.
 */
interface Memoria {
  chamados: Registro[];
  anexos: Map<string, Anexo & { chamadoId: string; bytes: Uint8Array }>;
  eventos?: (EventoChamado & { chamadoId: string })[];
  proximoNumero: number;
}
const escopo = globalThis as typeof globalThis & { __stiAtendeMemoria?: Memoria };
const memoria: Memoria = (escopo.__stiAtendeMemoria ??= { chamados: EXEMPLOS_INICIAIS, anexos: new Map(), proximoNumero: 500 });
const EXEMPLO = memoria.chamados;
const ANEXOS_MEMORIA = memoria.anexos;
// Processo que já tinha memória de uma versão anterior (sem histórico) ganha o histórico inicial aqui.
const EVENTOS_MEMORIA = (memoria.eventos ??= eventosIniciais(memoria.chamados));

const anexosMemoria = (chamadoId: string) =>
  [...ANEXOS_MEMORIA.values()].filter((a) => a.chamadoId === chamadoId).sort((a, b) => a.enviadoEm.localeCompare(b.enviadoEm));
const comTotal = (c: Registro): Registro => ({ ...c, totalAnexos: anexosMemoria(c.id).length });

/**
 * Registra eventos no histórico. Uma falha aqui não desfaz a mudança já gravada no chamado:
 * fica no log do servidor, e o usuário não recebe erro por algo que deu certo.
 */
async function registrarEventos(chamadoId: string, eventos: NovoEvento[], autor: Autor): Promise<void> {
  if (eventos.length === 0) return;
  const db = obterSupabase();
  if (!db) {
    const agora = new Date().toISOString();
    for (const e of eventos) {
      EVENTOS_MEMORIA.push({ id: crypto.randomUUID(), chamadoId, status: null, detalhe: null, ...e, autor: autor.nome, criadoEm: agora });
    }
    return;
  }
  const { error } = await db.from("chamado_eventos").insert(
    eventos.map((e) => ({
      chamado_id: chamadoId,
      tipo: e.tipo,
      status: e.status ?? null,
      detalhe: e.detalhe?.slice(0, 2000) ?? null,
      autor_id: autor.id,
      autor_nome: autor.nome.slice(0, 120),
    })),
  );
  if (error) console.error(`[historico] Falha ao registrar ${eventos.map((e) => e.tipo).join(", ")} em ${chamadoId}: ${error.message}`);
}

// ---------- API pública ----------
/** STI vê todos os chamados; usuários (externo e interno) veem só os que abriram. */
export async function listarChamados(usuario: Usuario | null): Promise<Chamado[]> {
  const soDoUsuario = !ehSti(usuario) && usuario !== null;
  const db = obterSupabase();
  if (!db) {
    return EXEMPLO.filter((c) => !soDoUsuario || c.solicitanteId === usuario.id)
      .sort((a, b) => b.abertoEm.localeCompare(a.abertoEm))
      .map((c) => paraLista(comTotal(c)));
  }
  let consulta = db.from("chamados").select(COLUNAS).order("aberto_em", { ascending: false }).limit(200);
  if (soDoUsuario) consulta = consulta.eq("solicitante_id", usuario.id);
  const { data, error } = await consulta;
  if (error) throw new Error(`Falha ao listar chamados: ${error.message}`);
  return (data as unknown as LinhaChamado[]).map((l) => paraLista(mapear(l)));
}

/**
 * Consulta de Chamados (STI: todos; usuário: só os que abriu) em páginas, com a busca e os filtros feitos no banco.
 * A busca usa a coluna `busca` (número, assunto, solicitante e RP sem acento), calculada pelo próprio banco.
 */
export async function buscarChamados(usuario: Usuario | null, e: EntradaLista): Promise<PaginaLista<Chamado>> {
  const soDoUsuario = !ehSti(usuario) && usuario !== null;
  const meuId = ehSti(usuario) ? (usuario?.id ?? null) : null;
  const termo = termoDeBusca(e.busca);
  const tamanho = TAMANHO_PAGINA_LISTA;
  const pagina = (total: number) => Math.min(e.pagina, Math.max(1, Math.ceil(total / tamanho)));
  const db = obterSupabase();
  if (!db) {
    const filtros = { status: e.status, setor: e.setor, meus: e.meus, servico: e.servico };
    const lista = aplicarFiltros(
      filtrarChamados(EXEMPLO.filter((c) => !soDoUsuario || c.solicitanteId === usuario.id), termo),
      filtros,
      meuId,
    ).sort((a, b) => b.abertoEm.localeCompare(a.abertoEm));
    const p = pagina(lista.length);
    return { chamados: lista.slice((p - 1) * tamanho, p * tamanho).map((c) => paraLista(comTotal(c))), total: lista.length, pagina: p, paginas: Math.max(1, Math.ceil(lista.length / tamanho)) };
  }
  const montar = (de: number, ate: number) => {
    let q = db.from("chamados").select(COLUNAS, { count: "exact" });
    if (soDoUsuario) q = q.eq("solicitante_id", usuario.id);
    if (termo) q = q.like("busca", `%${termo}%`);
    if (e.status === "nao_resolvidos") q = q.neq("status", "resolvido");
    else if (e.status !== "todos") q = q.eq("status", e.status);
    if (e.setor !== "todos") q = q.eq("setor", e.setor);
    if (e.servico === "nao_informado") q = q.is("servico_id", null);
    else if (e.servico !== "todos") q = q.eq("servico_id", e.servico);
    if (e.meus && meuId) q = q.eq("responsavel_id", meuId);
    return q.order("aberto_em", { ascending: false }).order("id").range(de, ate);
  };
  let { data, error, count } = await montar((e.pagina - 1) * tamanho, e.pagina * tamanho - 1);
  // Página além do fim (ex.: chamados resolvidos por outra pessoa reduziram o total): o banco recusa o intervalo
  // ("Requested range not satisfiable", PGRST103). Conta de novo e volta para a última página que existe.
  const alemDoFim = error?.code === "PGRST103" || /range not satisfiable/i.test(error?.message ?? "") || (!error && (data ?? []).length === 0);
  if (e.pagina > 1 && alemDoFim) {
    const contagem = await montar(0, 0);
    if (contagem.error) error = contagem.error;
    else {
      const p = pagina(contagem.count ?? 0);
      ({ data, error, count } = await montar((p - 1) * tamanho, p * tamanho - 1));
    }
  }
  if (error) throw new Error(`Falha ao buscar chamados: ${error.message}`);
  const total = count ?? 0;
  return { chamados: (data as unknown as LinhaChamado[]).map((l) => paraLista(mapear(l))), total, pagina: pagina(total), paginas: Math.max(1, Math.ceil(total / tamanho)) };
}

/** Quem da STI já assumiu chamados (em todo o banco), para os filtros e as perguntas por analista. */
export async function listarResponsaveis(): Promise<{ id: string; nome: string }[]> {
  const db = obterSupabase();
  const unicos = (l: { id: string | null; nome: string | null }[]) =>
    [...new Map(l.filter((x) => x.id && x.nome).map((x) => [x.id!, x.nome!])).entries()].map(([id, nome]) => ({ id, nome })).sort((a, b) => a.nome.localeCompare(b.nome));
  if (!db) return unicos(EXEMPLO.map((c) => ({ id: c.responsavelId, nome: c.responsavel })));
  const linhas = await lerEmPaginas<{ responsavel_id: string | null; responsavel: string | null }>(
    (i, f) => db.from("chamados").select("responsavel_id, responsavel").not("responsavel_id", "is", null).order("id").range(i, f),
    LIMITE_VISAO_GERAL,
  ).catch((e: Error) => {
    throw new Error(`Falha ao listar analistas: ${e.message}`);
  });
  return unicos(linhas.map((l) => ({ id: l.responsavel_id, nome: l.responsavel })));
}

/** Chamado completo, com prints e histórico. null se o número não existe (ou é inválido). */
export async function obterChamado(id: string): Promise<ChamadoDetalhe | null> {
  if (!idChamadoValido(id)) return null;
  const db = obterSupabase();
  if (!db) {
    const c = EXEMPLO.find((x) => x.id === id);
    if (!c) return null;
    const anexos = anexosMemoria(id).map((a): Anexo => ({ id: a.id, tipo: a.tipo, tamanho: a.tamanho, enviadoPor: a.enviadoPor, enviadoEm: a.enviadoEm }));
    const eventos = EVENTOS_MEMORIA.filter((e) => e.chamadoId === id)
      .sort((a, b) => a.criadoEm.localeCompare(b.criadoEm))
      .map((e): EventoChamado => ({ id: e.id, tipo: e.tipo, status: e.status, detalhe: e.detalhe, autor: e.autor, criadoEm: e.criadoEm }));
    return { ...c, totalAnexos: anexos.length, anexos, eventos };
  }
  const [chamado, anexos, eventos] = await Promise.all([
    db.from("chamados").select(COLUNAS).eq("id", id).maybeSingle(),
    db.from("chamado_anexos").select("id, tipo, tamanho, enviado_por_nome, enviado_em").eq("chamado_id", id).order("enviado_em"),
    db.from("chamado_eventos").select("id, tipo, status, detalhe, autor_nome, criado_em").eq("chamado_id", id).order("criado_em").order("id"),
  ]);
  if (chamado.error) throw new Error(`Falha ao abrir o chamado: ${chamado.error.message}`);
  if (anexos.error) throw new Error(`Falha ao listar os prints: ${anexos.error.message}`);
  if (eventos.error) throw new Error(`Falha ao ler o histórico: ${eventos.error.message}`);
  if (!chamado.data) return null;
  return {
    ...mapear(chamado.data as unknown as LinhaChamado),
    anexos: (anexos.data as LinhaAnexo[]).map(mapearAnexo),
    eventos: (eventos.data as LinhaEvento[]).map(mapearEvento),
  };
}

/** Visão Geral: todos os chamados até este limite (proteção do banco). */
const LIMITE_VISAO_GERAL = 20_000;

export async function obterIndicadores(): Promise<Indicadores> {
  const db = obterSupabase();
  if (!db) return calcularIndicadores(EXEMPLO, Date.now());
  // Em páginas de 1.000 (limite por pedido do Supabase): antes, acima de 1.000 chamados os números saíam incompletos.
  const brutas = await lerEmPaginas<Pick<LinhaChamado, "setor" | "status" | "prioridade" | "aberto_em" | "resolvido_em">>(
    (i, f) => db.from("chamados").select("setor, status, prioridade, aberto_em, resolvido_em").order("aberto_em", { ascending: false }).order("id").range(i, f),
    LIMITE_VISAO_GERAL,
  ).catch((e: Error) => {
    throw new Error(`Falha ao calcular indicadores: ${e.message}`);
  });
  const linhas = brutas.map((l) => ({
    setor: l.setor,
    status: l.status,
    prioridade: l.prioridade,
    abertoEm: l.aberto_em,
    resolvidoEm: l.resolvido_em,
  }));
  return calcularIndicadores(linhas, Date.now());
}

export async function criarChamado(novo: NovoChamado): Promise<Chamado> {
  const autor: Autor = { id: novo.solicitanteId ?? null, nome: novo.solicitante ?? "Usuário Interno" };
  const abertura: NovoEvento[] = [{ tipo: "aberto", status: "aberto" }];
  if (novo.rpEquipamento) abertura.push({ tipo: "rp", detalhe: novo.rpEquipamento });

  const db = obterSupabase();
  if (!db) {
    const c: Registro = {
      id: `INC-${String(memoria.proximoNumero++).padStart(4, "0")}`,
      assunto: novo.assunto,
      descricao: novo.descricao,
      solicitante: autor.nome,
      solicitanteId: autor.id,
      setor: novo.setor,
      responsavel: null,
      responsavelId: null,
      status: "aberto",
      prioridade: novo.prioridade,
      abertoEm: new Date().toISOString(),
      resolvidoEm: null,
      rpEquipamento: novo.rpEquipamento ?? null,
      interno: novo.interno,
      solucao: null,
      servicoId: novo.servicoId ?? null,
      tipoProblema: novo.tipoProblema ?? null,
      mensagemErro: novo.mensagemErro ?? null,
      categoriaId: null,
      categoriaSituacao: null,
      categoriaOrigem: null,
      categoriaConfianca: null,
      totalAnexos: 0,
      origem: novo.origem,
      classificadoPor: novo.classificadoPor,
    };
    EXEMPLO.push(c);
    await registrarEventos(c.id, abertura, autor);
    return paraLista(c);
  }
  const { data, error } = await db
    .from("chamados")
    .insert({
      assunto: novo.assunto,
      descricao: novo.descricao,
      setor: novo.setor,
      prioridade: novo.prioridade,
      origem: novo.origem,
      classificado_por: novo.classificadoPor,
      interno: novo.interno,
      ...(novo.rpEquipamento ? { rp_equipamento: novo.rpEquipamento } : {}),
      ...(novo.servicoId ? { servico_id: novo.servicoId } : {}),
      ...(novo.tipoProblema ? { tipo_problema: novo.tipoProblema } : {}),
      ...(novo.mensagemErro ? { mensagem_erro: novo.mensagemErro.slice(0, 500) } : {}),
      ...(novo.conversaId ? { conversa_id: novo.conversaId } : {}),
      ...(novo.contextoDados ? { contexto_dados: novo.contextoDados } : {}),
      ...(novo.solicitante ? { solicitante: novo.solicitante.slice(0, 120) } : {}),
      ...(novo.solicitanteId ? { solicitante_id: novo.solicitanteId } : {}),
    })
    .select(COLUNAS)
    .single();
  if (error) throw new Error(`Falha ao criar chamado: ${error.message}`);
  const criado = mapear(data as unknown as LinhaChamado);
  await registrarEventos(criado.id, abertura, autor);
  return paraLista(criado);
}

/**
 * Assumir, mudar status, informar o RP e gravar a nota de solução. Passe `status` só quando ele mudar:
 * resolver grava a data de resolução; qualquer outro status a limpa (reabertura).
 */
export async function atualizarChamado(id: string, m: MudancasChamado, autor: Autor): Promise<void> {
  const campos: Partial<Pick<LinhaChamado, "status" | "resolvido_em" | "responsavel" | "responsavel_id" | "rp_equipamento" | "solucao">> = {};
  const eventos: NovoEvento[] = [];
  if (m.responsavel) {
    campos.responsavel = m.responsavel.nome.slice(0, 120);
    campos.responsavel_id = m.responsavel.id;
    eventos.push({ tipo: "assumido" });
  }
  if (m.status !== undefined) {
    campos.status = m.status;
    campos.resolvido_em = m.status === "resolvido" ? new Date().toISOString() : null;
    eventos.push({ tipo: "status", status: m.status, detalhe: m.status === "resolvido" ? (m.solucao ?? null) : null });
  }
  if (m.rpEquipamento !== undefined) {
    campos.rp_equipamento = m.rpEquipamento;
    eventos.push({ tipo: "rp", detalhe: m.rpEquipamento });
  }
  if (m.solucao !== undefined) campos.solucao = m.solucao;
  if (Object.keys(campos).length === 0) return;

  const db = obterSupabase();
  if (!db) {
    const c = EXEMPLO.find((x) => x.id === id);
    if (!c) throw new Error(`Chamado ${id} não encontrado`);
    if (campos.status !== undefined) c.status = campos.status;
    if (campos.resolvido_em !== undefined) c.resolvidoEm = campos.resolvido_em;
    if (campos.responsavel !== undefined) c.responsavel = campos.responsavel;
    if (campos.responsavel_id !== undefined) c.responsavelId = campos.responsavel_id;
    if (campos.rp_equipamento !== undefined) c.rpEquipamento = campos.rp_equipamento;
    if (campos.solucao !== undefined) c.solucao = campos.solucao;
  } else {
    const { error } = await db.from("chamados").update(campos).eq("id", id);
    if (error) throw new Error(`Falha ao atualizar o chamado: ${error.message}`);
  }
  await registrarEventos(id, eventos, autor);
}

/** Guarda o print no Storage e registra no banco. Desfaz o upload se o registro falhar. */
export async function adicionarAnexo(chamadoId: string, arquivo: { bytes: Uint8Array; tipo: TipoImagem }, autor: Autor): Promise<Anexo> {
  const id = crypto.randomUUID();
  const anexo: Anexo = { id, tipo: arquivo.tipo, tamanho: arquivo.bytes.length, enviadoPor: autor.nome, enviadoEm: new Date().toISOString() };
  const db = obterSupabase();
  if (!db) {
    ANEXOS_MEMORIA.set(id, { ...anexo, chamadoId, bytes: arquivo.bytes });
    await registrarEventos(chamadoId, [{ tipo: "print" }], autor);
    return anexo;
  }
  const caminho = `${chamadoId}/${id}.${EXTENSAO[arquivo.tipo]}`;
  const envio = await db.storage.from(BUCKET).upload(caminho, arquivo.bytes, { contentType: arquivo.tipo, upsert: false });
  if (envio.error) throw new Error(`Falha ao guardar o print: ${envio.error.message}`);
  const { error } = await db.from("chamado_anexos").insert({
    id,
    chamado_id: chamadoId,
    caminho,
    tipo: arquivo.tipo,
    tamanho: arquivo.bytes.length,
    enviado_por: autor.id,
    enviado_por_nome: autor.nome.slice(0, 120),
  });
  if (error) {
    await db.storage.from(BUCKET).remove([caminho]);
    throw new Error(`Falha ao registrar o print: ${error.message}`);
  }
  await registrarEventos(chamadoId, [{ tipo: "print" }], autor);
  return anexo;
}

/** Bytes do print e o chamado a que pertence (para conferir a permissão antes de entregar). */
export async function lerAnexo(id: string): Promise<{ chamadoId: string; tipo: string; bytes: Uint8Array } | null> {
  if (!ID_ANEXO.test(id)) return null;
  const db = obterSupabase();
  if (!db) {
    const a = ANEXOS_MEMORIA.get(id);
    return a ? { chamadoId: a.chamadoId, tipo: a.tipo, bytes: a.bytes } : null;
  }
  const { data, error } = await db.from("chamado_anexos").select("chamado_id, caminho, tipo").eq("id", id).maybeSingle();
  if (error) throw new Error(`Falha ao buscar o print: ${error.message}`);
  if (!data) return null;
  const arquivo = await db.storage.from(BUCKET).download(data.caminho);
  if (arquivo.error) throw new Error(`Falha ao baixar o print: ${arquivo.error.message}`);
  return { chamadoId: data.chamado_id, tipo: data.tipo, bytes: new Uint8Array(await arquivo.data.arrayBuffer()) };
}

export interface AtividadeChat {
  dias: number;
  total: number;
  /** Quem interpretou a mensagem: a IA ou as regras locais (reserva). */
  porFonte: { ia: number; regras: number };
  porSetor: Partial<Record<Setor, number>>;
}

/** Chamados abertos pelo chat nos últimos dias: quantos a IA interpretou, quantos ficaram com as regras e para onde foram. */
export async function resumirAtividadeChat(dias = 7): Promise<AtividadeChat> {
  const desde = Date.now() - dias * 24 * 3_600_000;
  let linhas: { setor: Setor; classificado_por: string | null }[];
  const db = obterSupabase();
  if (!db) {
    linhas = EXEMPLO.filter((c) => c.origem === "chat" && Date.parse(c.abertoEm) >= desde).map((c) => ({ setor: c.setor, classificado_por: c.classificadoPor ?? null }));
  } else {
    const { data, error } = await db
      .from("chamados")
      .select("setor, classificado_por")
      .eq("origem", "chat")
      .gte("aberto_em", new Date(desde).toISOString())
      .limit(5000);
    if (error) throw new Error(`Falha ao resumir a atividade do chat: ${error.message}`);
    linhas = data as typeof linhas;
  }
  const porSetor: Partial<Record<Setor, number>> = {};
  for (const l of linhas) porSetor[l.setor] = (porSetor[l.setor] ?? 0) + 1;
  return {
    dias,
    total: linhas.length,
    porFonte: { ia: linhas.filter((l) => l.classificado_por === "ia").length, regras: linhas.filter((l) => l.classificado_por === "regras").length },
    porSetor,
  };
}

/** Mede a latência de uma consulta real ao banco (usado pela Saúde do Sistema e pelo cron diário). */
export async function pingBanco(): Promise<{ ok: boolean; ms: number; erro?: string } | null> {
  const db = obterSupabase();
  if (!db) return null;
  const inicio = performance.now();
  const { error } = await db.from("chamados").select("id", { head: true, count: "exact" }).limit(1).abortSignal(AbortSignal.timeout(3000));
  return { ok: !error, ms: Math.round(performance.now() - inicio), erro: error?.message };
}

// ---------- Inteligência de Chamados ----------

/** Chamado com os campos que a análise usa. Sem nome nem id do solicitante. */
export interface LinhaAnalitica {
  id: string;
  assunto: string;
  descricao: string | null;
  mensagemErro: string | null;
  abertoEm: string;
  resolvidoEm: string | null;
  status: StatusChamado;
  prioridade: Prioridade;
  setor: Setor;
  responsavel: string | null;
  responsavelId: string | null;
  servicoId: string | null;
  tipoProblema: string | null;
  origem: "chat" | "manual";
  categoriaId: string | null;
  categoriaSituacao: "sugerida" | "validada" | null;
  /** Resolvido com nota de solução. */
  temSolucao: boolean;
}

export interface EventoStatus {
  chamadoId: string;
  status: StatusChamado | null;
  criadoEm: string;
}

/**
 * Chamados abertos em [de, ate) para a análise, do mais novo ao mais antigo, até `limite` (o banco não
 * recebe consulta sem limite), e as mudanças de status deles (para identificar reabertura).
 */
export async function listarParaAnalise(de: string, ate: string, limite: number): Promise<{ linhas: LinhaAnalitica[]; eventos: EventoStatus[]; truncado: boolean }> {
  const db = obterSupabase();
  if (!db) {
    const dentro = EXEMPLO.filter((c) => c.abertoEm >= de && c.abertoEm < ate).sort((a, b) => b.abertoEm.localeCompare(a.abertoEm));
    const linhas = dentro.slice(0, limite).map(
      (c): LinhaAnalitica => ({
        id: c.id,
        assunto: c.assunto,
        descricao: c.descricao,
        mensagemErro: c.mensagemErro,
        abertoEm: c.abertoEm,
        resolvidoEm: c.resolvidoEm,
        status: c.status,
        prioridade: c.prioridade,
        setor: c.setor,
        responsavel: c.responsavel,
        responsavelId: c.responsavelId,
        servicoId: c.servicoId,
        tipoProblema: c.tipoProblema,
        origem: c.origem ?? "manual",
        categoriaId: c.categoriaId,
        categoriaSituacao: c.categoriaSituacao,
        temSolucao: Boolean(c.solucao),
      }),
    );
    const ids = new Set(linhas.map((l) => l.id));
    const eventos = EVENTOS_MEMORIA.filter((e) => e.tipo === "status" && ids.has(e.chamadoId)).map((e) => ({ chamadoId: e.chamadoId, status: e.status, criadoEm: e.criadoEm }));
    return { linhas, eventos, truncado: dentro.length > limite };
  }
  type Linha = { id: string; assunto: string; descricao: string | null; mensagem_erro: string | null; aberto_em: string; resolvido_em: string | null; status: StatusChamado; prioridade: Prioridade; setor: Setor; responsavel: string | null; responsavel_id: string | null; servico_id: string | null; tipo_problema: string | null; origem: "chat" | "manual"; categoria_id: string | null; categoria_situacao: "sugerida" | "validada" | null; solucao: string | null };
  const brutas = await lerEmPaginas<Linha>(
    (i, f) =>
      db
        .from("chamados")
        .select("id, assunto, descricao, mensagem_erro, aberto_em, resolvido_em, status, prioridade, setor, responsavel, responsavel_id, servico_id, tipo_problema, origem, categoria_id, categoria_situacao, solucao")
        // Sprint 24: contas de demonstração ficam fora dos indicadores operacionais.
        .neq("contexto_dados", "demonstracao")
        .gte("aberto_em", de)
        .lt("aberto_em", ate)
        .order("aberto_em", { ascending: false })
        .order("id")
        .range(i, f),
    limite + 1,
  ).catch((e: Error) => {
    throw new Error(`Falha ao ler os chamados para a análise: ${e.message}`);
  });
  const linhas = brutas.slice(0, limite).map(
    (l): LinhaAnalitica => ({
      id: l.id,
      assunto: l.assunto,
      descricao: l.descricao,
      mensagemErro: l.mensagem_erro,
      abertoEm: l.aberto_em,
      resolvidoEm: l.resolvido_em,
      status: l.status,
      prioridade: l.prioridade,
      setor: l.setor,
      responsavel: l.responsavel,
      responsavelId: l.responsavel_id,
      servicoId: l.servico_id,
      tipoProblema: l.tipo_problema,
      origem: l.origem,
      categoriaId: l.categoria_id,
      categoriaSituacao: l.categoria_situacao,
      temSolucao: Boolean(l.solucao),
    }),
  );
  // Mudanças de status dos chamados do período: todas acontecem depois da abertura (>= de).
  const ids = new Set(linhas.map((l) => l.id));
  const ev = await lerEmPaginas<{ chamado_id: string; status: StatusChamado | null; criado_em: string }>(
    (i, f) => db.from("chamado_eventos").select("chamado_id, status, criado_em").eq("tipo", "status").gte("criado_em", de).order("id").range(i, f),
    limite * 10,
  ).catch((e: Error) => {
    throw new Error(`Falha ao ler o histórico para a análise: ${e.message}`);
  });
  const eventos = ev
    .filter((e) => ids.has(e.chamado_id))
    .map((e) => ({ chamadoId: e.chamado_id, status: e.status, criadoEm: e.criado_em }));
  return { linhas, eventos, truncado: brutas.length > limite };
}

// ---------- Categoria técnica (Sprint 19) ----------

export interface CategoriaDoChamado {
  categoriaId: string;
  situacao: "sugerida" | "validada";
  origem: "regras" | "pessoa";
  confianca: number | null;
}

/**
 * Grava a categoria atual do chamado (null tira). O histórico fica em lib/categorias-repo.ts.
 * `somenteSeVazio` (sugestão automática): só grava se o chamado ainda estiver sem categoria, para nunca passar por cima
 * de quem a STI classificou no mesmo instante. Devolve se gravou.
 */
export async function definirCategoria(chamadoId: string, c: CategoriaDoChamado | null, somenteSeVazio = false): Promise<boolean> {
  const db = obterSupabase();
  if (!db) {
    const r = EXEMPLO.find((x) => x.id === chamadoId);
    if (!r || (somenteSeVazio && r.categoriaId)) return false;
    Object.assign(r, { categoriaId: c?.categoriaId ?? null, categoriaSituacao: c?.situacao ?? null, categoriaOrigem: c?.origem ?? null, categoriaConfianca: c?.confianca ?? null });
    return true;
  }
  let consulta = db
    .from("chamados")
    .update({ categoria_id: c?.categoriaId ?? null, categoria_situacao: c?.situacao ?? null, categoria_origem: c?.origem ?? null, categoria_confianca: c?.confianca ?? null })
    .eq("id", chamadoId);
  if (somenteSeVazio) consulta = consulta.is("categoria_id", null);
  const { data, error } = await consulta.select("id");
  if (error) throw new Error(`Falha ao gravar a categoria do chamado: ${error.message}`);
  return Boolean(data?.length);
}

/** Chamado como os "parecidos" precisam: o texto é só o do usuário (sem as linhas escritas pelo sistema). */
export interface LinhaSemelhanca {
  id: string;
  assunto: string;
  texto: string;
  servicoId: string | null;
  tipoProblema: string | null;
  categoriaId: string | null;
  categoriaSituacao: "sugerida" | "validada" | null;
  abertoEm: string;
}

/** Chamados abertos desde `de` (os mais novos primeiro), para comparar com um chamado. Sem histórico nem solicitante. */
export async function listarParaSemelhanca(de: string, limite: number): Promise<LinhaSemelhanca[]> {
  const db = obterSupabase();
  if (!db) {
    return EXEMPLO.filter((c) => c.abertoEm >= de)
      .sort((a, b) => b.abertoEm.localeCompare(a.abertoEm))
      .slice(0, limite)
      .map((c) => ({ id: c.id, assunto: c.assunto, texto: textoParaClassificar("", c.descricao, c.mensagemErro), servicoId: c.servicoId, tipoProblema: c.tipoProblema, categoriaId: c.categoriaId, categoriaSituacao: c.categoriaSituacao, abertoEm: c.abertoEm }));
  }
  type Linha = { id: string; assunto: string; descricao: string | null; mensagem_erro: string | null; servico_id: string | null; tipo_problema: string | null; categoria_id: string | null; categoria_situacao: "sugerida" | "validada" | null; aberto_em: string };
  const linhas = await lerEmPaginas<Linha>(
    (i, f) =>
      db
        .from("chamados")
        .select("id, assunto, descricao, mensagem_erro, servico_id, tipo_problema, categoria_id, categoria_situacao, aberto_em")
        .gte("aberto_em", de)
        .order("aberto_em", { ascending: false })
        .order("id")
        .range(i, f),
    limite,
  ).catch((e: Error) => {
    throw new Error(`Falha ao ler os chamados para comparar: ${e.message}`);
  });
  return linhas.map((l) => ({
    id: l.id,
    assunto: l.assunto,
    texto: textoParaClassificar("", l.descricao, l.mensagem_erro),
    servicoId: l.servico_id,
    tipoProblema: l.tipo_problema,
    categoriaId: l.categoria_id,
    categoriaSituacao: l.categoria_situacao,
    abertoEm: l.aberto_em,
  }));
}

/** Chamados ainda sem categoria (os mais novos primeiro), com o texto para sugerir uma. */
export async function listarSemCategoria(limite: number): Promise<{ id: string; texto: string; servicoId: string | null }[]> {
  const db = obterSupabase();
  if (!db) {
    return EXEMPLO.filter((c) => !c.categoriaId)
      .sort((a, b) => b.abertoEm.localeCompare(a.abertoEm))
      .slice(0, limite)
      .map((c) => ({ id: c.id, texto: textoParaClassificar(c.assunto, c.descricao, c.mensagemErro), servicoId: c.servicoId }));
  }
  const { data, error } = await db
    .from("chamados")
    .select("id, assunto, descricao, mensagem_erro, servico_id")
    .is("categoria_id", null)
    .order("aberto_em", { ascending: false })
    .limit(limite);
  if (error) throw new Error(`Falha ao listar chamados sem categoria: ${error.message}`);
  return (data as { id: string; assunto: string; descricao: string | null; mensagem_erro: string | null; servico_id: string | null }[]).map((l) => ({
    id: l.id,
    texto: textoParaClassificar(l.assunto, l.descricao, l.mensagem_erro),
    servicoId: l.servico_id,
  }));
}

/** Quantos chamados cada categoria tem (validados e só sugeridos) e quantos estão sem categoria. */
export async function contarPorCategoria(): Promise<{ porCategoria: Record<string, { validadas: number; sugeridas: number }>; semCategoria: number }> {
  const db = obterSupabase();
  let linhas: { categoria_id: string | null; categoria_situacao: "sugerida" | "validada" | null }[];
  if (!db) {
    linhas = EXEMPLO.map((c) => ({ categoria_id: c.categoriaId, categoria_situacao: c.categoriaSituacao }));
  } else {
    linhas = await lerEmPaginas<(typeof linhas)[number]>((i, f) => db.from("chamados").select("categoria_id, categoria_situacao").order("id").range(i, f), 20_000).catch((e: Error) => {
      throw new Error(`Falha ao contar as categorias: ${e.message}`);
    });
  }
  const porCategoria: Record<string, { validadas: number; sugeridas: number }> = {};
  let semCategoria = 0;
  for (const l of linhas) {
    if (!l.categoria_id) {
      semCategoria++;
      continue;
    }
    const c = (porCategoria[l.categoria_id] ??= { validadas: 0, sugeridas: 0 });
    if (l.categoria_situacao === "validada") c.validadas++;
    else c.sugeridas++;
  }
  return { porCategoria, semCategoria };
}
