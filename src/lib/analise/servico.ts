import "server-only";
import { z } from "zod";
import { listarAtendimentosParaAnalise } from "../atendimentos";
import { listarCatalogo } from "../catalogo-repo";
import { TIPOS_PROBLEMA, type TipoProblema } from "../chamado-preparado";
import { listarParaAnalise } from "../chamados";
import { SETORES } from "../setores";
import { carregarParametros } from "./parametros";
import {
  NAO_INFORMADO,
  SEM_RESPONSAVEL,
  calcularAnalise,
  intervaloDoPeriodo,
  montarTabela,
  reabertos,
  type ChamadoAnalise,
  type ColunaOrdem,
  type Filtros,
  type LinhaTabela,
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
      texto: z.string().trim().max(200).default(""),
    }),
    tabela: z
      .object({
        coluna: z.enum(["id", "abertoEm", "servico", "tipo", "status", "prioridade", "setor", "responsavel", "tempoResolucao"]).default("abertoEm"),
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
  graficos: ResultadoAnalise["graficos"];
  tabela: { linhas: LinhaTabela[]; total: number; pagina: number; paginas: number };
  /** Nomes para exibir (sistemas, tipos de erro, setores). */
  rotulos: { sistemas: Record<string, string>; tipos: Record<string, string>; setores: Record<string, string> };
}

const ROTULO_NAO_INFORMADO = "Não informado";

export async function rotulos(): Promise<RespostaConsulta["rotulos"]> {
  const catalogo = await listarCatalogo();
  return {
    sistemas: { ...Object.fromEntries(catalogo.map((s) => [s.id, s.nome])), [NAO_INFORMADO]: ROTULO_NAO_INFORMADO },
    tipos: { ...TIPOS_PROBLEMA, [NAO_INFORMADO]: ROTULO_NAO_INFORMADO },
    setores: Object.fromEntries(Object.entries(SETORES).map(([k, v]) => [k, v.sigla])),
  };
}

export async function consultarAnalise(entrada: EntradaConsulta, agora = Date.now()): Promise<RespostaConsulta> {
  const filtros: Filtros = entrada.filtros;
  const { de, ate } = intervaloDoPeriodo(filtros.inicio, filtros.fim);
  const deIso = new Date(de).toISOString();
  const ateIso = new Date(ate).toISOString();
  const [base, atendimentos, parametros, nomes] = await Promise.all([
    listarParaAnalise(deIso, ateIso, LIMITE_CHAMADOS),
    listarAtendimentosParaAnalise(deIso, ateIso, LIMITE_CHAMADOS * 4),
    carregarParametros(),
    rotulos(),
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
  }));
  const r = calcularAnalise(chamados, atendimentos, filtros, parametros, agora);
  const t = entrada.tabela;
  return {
    versaoRegras: r.versaoRegras,
    geradoEm: new Date(agora).toISOString(),
    filtros,
    truncado: base.truncado,
    cartoes: r.cartoes,
    graficos: r.graficos,
    tabela: montarTabela(r.filtrados, { coluna: t.coluna as ColunaOrdem, direcao: t.direcao }, t.pagina, t.tamanho),
    rotulos: nomes,
  };
}
