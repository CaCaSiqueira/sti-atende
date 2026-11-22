import "server-only";
import { z } from "zod";
import { listarAtendimentosParaAnalise } from "../atendimentos";
import { listarCatalogo } from "../catalogo-repo";
import { listarCategorias, listarClassificacoesParaAnalise } from "../categorias-repo";
import { carregarProcedimentos, listarProcedimentos } from "../conhecimento-repo";
import { listarConsultasParaAnalise } from "../consultas-repo";
import { calcularEfetividade, type EfetividadeAgente } from "./agente";
import { TIPOS_PROBLEMA, type TipoProblema } from "../chamado-preparado";
import { listarChamados, listarParaAnalise } from "../chamados";
import type { Usuario } from "../perfil";
import { SETORES } from "../setores";
import { carregarParametros } from "./parametros";
import {
  NAO_CLASSIFICADO,
  NAO_INFORMADO,
  SEM_RESPONSAVEL,
  calcularAnalise,
  intervaloDoPeriodo,
  montarTabela,
  reabertos,
  type AtendimentoAnalise,
  type ChamadoAnalise,
  type ColunaOrdem,
  type Filtros,
  type LinhaTabela,
  type Recorrencia,
  type ResultadoAnalise,
} from "./indicadores";

/**
 * Serviço da Inteligência de Chamados (TicketAnalyticsService + TicketSearchService): valida a consulta, lê do
 * banco com limites (período máximo e número máximo de chamados) e calcula tudo com as regras de indicadores.ts.
 * Nada de texto livre vira consulta ao banco: os filtros são campos tipados e conferidos aqui.
 */

/** Proteção do banco: período de até 2 anos e até 5.000 chamados por consulta (com aviso de corte). */
export const LIMITE_DIAS = 731;
export const LIMITE_CHAMADOS = 5000;

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const CODIGO = /^[a-z0-9_-]{2,40}$/;
const CATEGORIA = /^[a-z0-9-]{2,40}$/;

export const EntradaConsulta = z
  .object({
    filtros: z.object({
      inicio: z.string().regex(DATA),
      fim: z.string().regex(DATA),
      servicos: z.array(z.string().regex(CODIGO)).max(50).default([]),
      tipos: z.array(z.enum([...(Object.keys(TIPOS_PROBLEMA) as [TipoProblema, ...TipoProblema[]]), NAO_INFORMADO])).max(10).default([]),
      status: z.array(z.enum(["aberto", "em_analise", "aguardando_terceiros", "resolvido"])).max(4).default([]),
      prioridades: z.array(z.enum(["baixa", "media", "alta", "urgente"])).max(4).default([]),
      setores: z.array(z.enum(["CSTI", "GATI", "INFRA", "TRIAGEM"])).max(4).default([]),
      responsaveis: z.array(z.union([z.string().uuid(), z.literal(SEM_RESPONSAVEL), z.string().regex(/^local-[a-z]+$/)])).max(50).default([]),
      origens: z.array(z.enum(["chat", "manual"])).max(2).default([]),
      categorias: z.array(z.union([z.string().regex(CATEGORIA), z.literal(NAO_CLASSIFICADO)])).max(50).default([]),
      apenasValidadas: z.boolean().default(false),
      texto: z.string().trim().max(200).default(""),
    }),
    tabela: z
      .object({
        coluna: z.enum(["id", "abertoEm", "servico", "tipo", "categoria", "status", "prioridade", "setor", "responsavel", "tempoResolucao"]).default("abertoEm"),
        direcao: z.enum(["asc", "desc"]).default("desc"),
        pagina: z.number().int().min(1).max(10_000).default(1),
        tamanho: z.number().int().min(5).max(100).default(20),
      })
      .default({ coluna: "abertoEm", direcao: "desc", pagina: 1, tamanho: 20 }),
  })
  .superRefine((e, ctx) => {
    const { de, ate } = intervaloDoPeriodo(e.filtros.inicio, e.filtros.fim);
    if (Number.isNaN(de) || Number.isNaN(ate)) ctx.addIssue({ code: "custom", message: "Data inválida." });
    else if (de >= ate) ctx.addIssue({ code: "custom", message: "A data inicial é depois da final." });
    else if ((ate - de) / 86_400_000 > LIMITE_DIAS) ctx.addIssue({ code: "custom", message: "Período máximo de 2 anos." });
  });

export type EntradaConsulta = z.infer<typeof EntradaConsulta>;

export interface RespostaConsulta {
  versaoRegras: string;
  geradoEm: string;
  filtros: Filtros;
  truncado: boolean;
  cartoes: ResultadoAnalise["cartoes"];
  graficos: Omit<ResultadoAnalise["graficos"], "recorrencias"> & { recorrencias: RecorrenciaComSugestao[] };
  tabela: { linhas: LinhaTabela[]; total: number; pagina: number; paginas: number };
  /** Nomes para exibir (sistemas, tipos de erro, categorias técnicas, setores). */
  rotulos: { sistemas: Record<string, string>; tipos: Record<string, string>; categorias: Record<string, string>; setores: Record<string, string> };
}

/** Recorrência com a indicação de procedimento oficial (para a sugestão "transformar em procedimento"). */
export interface RecorrenciaComSugestao extends Recorrencia {
  /** Há procedimento oficial ativo para o sistema do grupo (ou para o sistema principal dele). */
  temProcedimento: boolean;
}

const ROTULO_NAO_INFORMADO = "Não informado";

export async function rotulos(): Promise<RespostaConsulta["rotulos"]> {
  const [catalogo, categorias] = await Promise.all([listarCatalogo(), listarCategorias()]);
  return {
    sistemas: { ...Object.fromEntries(catalogo.map((s) => [s.id, s.nome])), [NAO_INFORMADO]: ROTULO_NAO_INFORMADO },
    tipos: { ...TIPOS_PROBLEMA, [NAO_INFORMADO]: ROTULO_NAO_INFORMADO },
    categorias: { ...Object.fromEntries(categorias.map((c) => [c.id, c.ativo ? c.nome : `${c.nome} (desativada)`])), [NAO_CLASSIFICADO]: "Não classificado" },
    setores: Object.fromEntries(Object.entries(SETORES).map(([k, v]) => [k, v.sigla])),
  };
}

/**
 * Lê os chamados e atendimentos do período (com os limites de proteção) e calcula tudo com as regras de
 * indicadores.ts. Usado pela tela (consultarAnalise) e pelas perguntas em linguagem natural: mesmos números.
 */
export async function analisar(filtros: Filtros, agora = Date.now()): Promise<{ r: ReturnType<typeof calcularAnalise>; truncado: boolean; parametros: Awaited<ReturnType<typeof carregarParametros>>; atendimentos: AtendimentoAnalise[] }> {
  const { de, ate } = intervaloDoPeriodo(filtros.inicio, filtros.fim);
  const deIso = new Date(de).toISOString();
  const ateIso = new Date(ate).toISOString();
  const [base, atendimentos, parametros] = await Promise.all([
    listarParaAnalise(deIso, ateIso, LIMITE_CHAMADOS),
    listarAtendimentosParaAnalise(deIso, ateIso, LIMITE_CHAMADOS * 4),
    carregarParametros(),
  ]);
  const reabertura = reabertos(base.eventos);
  const chamados: ChamadoAnalise[] = base.linhas.map((l) => ({
    id: l.id,
    assunto: l.assunto,
    textoBusca: [l.assunto, l.descricao, l.mensagemErro].filter(Boolean).join(" "),
    abertoEm: l.abertoEm,
    resolvidoEm: l.resolvidoEm,
    status: l.status,
    prioridade: l.prioridade,
    setor: l.setor,
    responsavel: l.responsavel,
    responsavelId: l.responsavelId,
    servicoId: l.servicoId,
    tipoProblema: (l.tipoProblema as TipoProblema | null) ?? null,
    origem: l.origem,
    reaberto: reabertura.has(l.id),
    categoriaId: l.categoriaId,
    categoriaSituacao: l.categoriaSituacao,
    temSolucao: l.temSolucao,
  }));
  return { r: calcularAnalise(chamados, atendimentos, filtros, parametros, agora), truncado: base.truncado, parametros, atendimentos };
}

export async function consultarAnalise(entrada: EntradaConsulta, agora = Date.now()): Promise<RespostaConsulta> {
  const filtros: Filtros = entrada.filtros;
  const [{ r, truncado }, nomes, procedimentos, catalogo] = await Promise.all([analisar(filtros, agora), rotulos(), carregarProcedimentos(), listarCatalogo()]);
  const t = entrada.tabela;
  const comProcedimento = new Set(procedimentos.filter((x) => x.ativo).map((x) => x.servicoId));
  const grupoDe = new Map(catalogo.map((s) => [s.id, s.grupo]));
  const temProcedimento = (servicoId: string | null) => servicoId !== null && (comProcedimento.has(servicoId) || comProcedimento.has(grupoDe.get(servicoId) ?? ""));
  return {
    versaoRegras: r.versaoRegras,
    geradoEm: new Date(agora).toISOString(),
    filtros,
    truncado,
    cartoes: r.cartoes,
    graficos: { ...r.graficos, recorrencias: r.graficos.recorrencias.map((x) => ({ ...x, temProcedimento: temProcedimento(x.servicoId) })) },
    tabela: montarTabela(r.filtrados, { coluna: t.coluna as ColunaOrdem, direcao: t.direcao }, t.pagina, t.tamanho),
    rotulos: nomes,
  };
}

/** Analistas: quem da STI já assumiu chamados (nome e id; nada do solicitante). Para filtros e perguntas. */
export async function listarAnalistas(usuario: Usuario | null): Promise<{ id: string; nome: string }[]> {
  const chamados = await listarChamados(usuario);
  return [...new Map(chamados.filter((c) => c.responsavelId && c.responsavel).map((c) => [c.responsavelId!, c.responsavel!])).entries()]
    .map(([id, nome]) => ({ id, nome }))
    .sort((a, b) => a.nome.localeCompare(b.nome));
}

export interface RespostaAgente {
  versaoRegras: string;
  filtros: Filtros;
  truncado: boolean;
  efetividade: EfetividadeAgente;
  parametros: { abandonoHoras: number };
}

/** Aba "Assistente IA": efetividade do agente com os mesmos filtros e limites da tela. */
export async function consultarEfetividade(filtros: Filtros, agora = Date.now()): Promise<RespostaAgente> {
  const { de, ate } = intervaloDoPeriodo(filtros.inicio, filtros.fim);
  const [{ r, truncado, parametros, atendimentos }, classificacoes, consultas, procedimentos] = await Promise.all([
    analisar(filtros, agora),
    listarClassificacoesParaAnalise(new Date(de).toISOString()),
    listarConsultasParaAnalise(new Date(de).toISOString(), new Date(ate).toISOString()),
    listarProcedimentos(),
  ]);
  const efetividade = calcularEfetividade(
    { atendimentos, chamadosFiltrados: new Set(r.filtrados.map((c) => c.id)), classificacoes, consultas, procedimentos: procedimentos.map((p) => ({ id: p.id, titulo: p.titulo, ativo: p.ativo })) },
    filtros,
    parametros,
    agora,
  );
  return { versaoRegras: r.versaoRegras, filtros, truncado, efetividade, parametros: { abandonoHoras: parametros.abandonoHoras } };
}
