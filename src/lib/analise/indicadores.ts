import type { Prioridade, Setor, StatusChamado } from "../../types/chamado";
import { distancia, prepararTexto, toleranciaPara } from "../catalogo.ts";
import type { TipoProblema } from "../chamado-preparado.ts";
import { PRAZO_SLA_HORAS } from "../sla.ts";

/**
 * Inteligência de Chamados: regras dos indicadores (versão abaixo) em funções puras.
 * Mesma entrada → mesmo resultado: as contagens são reproduzíveis e conferidas por testes com consultas de
 * referência (supabase/testes/analise.test.ts). As regras estão descritas no README ("Regras dos indicadores").
 */

export const VERSAO_REGRAS = "4 (Sprint 24)";

const HORA_MS = 3_600_000;
const DIA_MS = 24 * HORA_MS;
/** Mato Grosso: UTC-4 o ano todo. Período, dias e semanas são contados no horário de Cuiabá. */
const FUSO = "-04:00";
const FUSO_MS = -4 * HORA_MS;

/** "Não informado": chamado sem sistema ou sem tipo de erro. Nunca é descartado nem distribuído entre os outros. */
export const NAO_INFORMADO = "nao_informado";
export const SEM_RESPONSAVEL = "sem_responsavel";
/** Chamado sem categoria técnica (ou, com "só validadas", com categoria ainda só sugerida). */
export const NAO_CLASSIFICADO = "nao_classificado";

export type Origem = "chat" | "manual";
export type Situacao = "aberto" | "em_andamento" | "resolvido";
export type Desfecho = "em_andamento" | "chamado_aberto" | "resolvido_procedimento" | "orientado" | "cancelado" | "sincronizacao_car";

/** Um chamado como a análise precisa (sem nome do solicitante). `textoBusca` fica no servidor. */
export interface ChamadoAnalise {
  id: string;
  assunto: string;
  textoBusca: string;
  abertoEm: string;
  resolvidoEm: string | null;
  status: StatusChamado;
  prioridade: Prioridade;
  setor: Setor;
  responsavel: string | null;
  responsavelId: string | null;
  servicoId: string | null;
  tipoProblema: TipoProblema | null;
  origem: Origem;
  reaberto: boolean;
  /** Categoria técnica atual (uma por chamado) e se foi só sugerida ou validada pela STI. */
  categoriaId: string | null;
  categoriaSituacao: "sugerida" | "validada" | null;
  /** Resolvido com nota de solução (solução documentada). */
  temSolucao: boolean;
}

/** Um atendimento do agente (um assunto dentro de uma conversa) e o desfecho dele. */
export interface AtendimentoAnalise {
  iniciadoEm: string;
  atualizadoEm: string;
  servicoId: string | null;
  tipoProblema: TipoProblema | null;
  desfecho: Desfecho;
  chamadoId: string | null;
  /** Efetividade do agente (Sprint 21): quem interpretou, perguntas feitas e o procedimento oferecido. */
  fonte?: "ia" | "regras" | null;
  perguntas?: number;
  procedimentoId?: string | null;
}

export interface Filtros {
  /** Datas no formato AAAA-MM-DD, horário de Cuiabá, com início e fim incluídos. */
  inicio: string;
  fim: string;
  /** Códigos do catálogo ou "nao_informado". Vazio = todos. */
  servicos: string[];
  tipos: string[];
  status: StatusChamado[];
  prioridades: Prioridade[];
  setores: Setor[];
  /** Ids dos responsáveis ou "sem_responsavel". */
  responsaveis: string[];
  origens: Origem[];
  /** Título, descrição ou mensagem de erro (sem acento, tolera erro de digitação). */
  texto: string;
  /** Categorias técnicas ou "nao_classificado". Vazio = todas. */
  categorias: string[];
  /** Só conta a categoria validada pela STI; a só sugerida vira "não classificado". */
  apenasValidadas: boolean;
}

export interface Parametros {
  /** Problema recorrente: este número de chamados (ou mais)... */
  recorrenciaMinimo: number;
  /** ...do mesmo sistema e tipo de erro, dentro desta janela de dias. */
  recorrenciaDias: number;
  /** Atendimento parado há mais que isso, sem desfecho, conta como abandonado. */
  abandonoHoras: number;
}

export const PARAMETROS_PADRAO: Parametros = { recorrenciaMinimo: 3, recorrenciaDias: 30, abandonoHoras: 24 };

// ---------------------------------------------------------------------------------------------------------
// Regras básicas
// ---------------------------------------------------------------------------------------------------------

/** [de, ate) em epoch ms: do início do dia inicial ao fim do dia final, em Cuiabá. */
export function intervaloDoPeriodo(inicio: string, fim: string): { de: number; ate: number } {
  return { de: Date.parse(`${inicio}T00:00:00${FUSO}`), ate: Date.parse(`${fim}T00:00:00${FUSO}`) + DIA_MS };
}

/** Aberto = ninguém assumiu; em andamento = em análise ou aguardando terceiros; resolvido. */
export function situacaoDe(status: StatusChamado): Situacao {
  return status === "resolvido" ? "resolvido" : status === "aberto" ? "aberto" : "em_andamento";
}

/** Da abertura à (última) resolução, em horas corridas. Só para resolvidos. */
export function tempoResolucaoHoras(c: Pick<ChamadoAnalise, "status" | "abertoEm" | "resolvidoEm">): number | null {
  if (c.status !== "resolvido" || !c.resolvidoEm) return null;
  return Math.max(0, Date.parse(c.resolvidoEm) - Date.parse(c.abertoEm)) / HORA_MS;
}

export type SituacaoSla = "cumprido" | "violado" | "em_prazo";

/** Resolvido dentro do prazo da prioridade = cumprido; aberto e já fora do prazo = violado; senão, em prazo. */
export function situacaoSla(c: Pick<ChamadoAnalise, "status" | "abertoEm" | "resolvidoEm" | "prioridade">, agora: number): SituacaoSla {
  const prazo = PRAZO_SLA_HORAS[c.prioridade] * HORA_MS;
  const inicio = Date.parse(c.abertoEm);
  if (c.status === "resolvido" && c.resolvidoEm) return Date.parse(c.resolvidoEm) - inicio <= prazo ? "cumprido" : "violado";
  return agora - inicio > prazo ? "violado" : "em_prazo";
}

/** Reaberto: depois de um "resolvido" no histórico, veio outro status. Conta uma vez só. */
export function reabertos(eventos: { chamadoId: string; status: StatusChamado | null; criadoEm: string }[]): Set<string> {
  const porChamado = new Map<string, { status: StatusChamado | null; criadoEm: string }[]>();
  for (const e of eventos) porChamado.set(e.chamadoId, [...(porChamado.get(e.chamadoId) ?? []), e]);
  const saida = new Set<string>();
  for (const [id, lista] of porChamado) {
    let resolveu = false;
    for (const e of [...lista].sort((a, b) => a.criadoEm.localeCompare(b.criadoEm))) {
      if (e.status === "resolvido") resolveu = true;
      else if (resolveu && e.status) {
        saida.add(id);
        break;
      }
    }
  }
  return saida;
}

/** Cada palavra pesquisada (3+ letras) tem de aparecer: começo de palavra ou com erro de digitação. */
export function casaTexto(textoBusca: string, pesquisa: string): boolean {
  const termos = prepararTexto(pesquisa).split(" ").filter((t) => t.length >= 3 || /^\d+$/.test(t));
  if (!termos.length) return true;
  const palavras = prepararTexto(textoBusca).split(" ").filter(Boolean);
  return termos.every((t) =>
    palavras.some((p) => {
      if (p.startsWith(t)) return true;
      const tol = toleranciaPara(t.length);
      return tol > 0 && p[0] === t[0] && distancia(p.slice(0, t.length + tol), t, tol) <= tol;
    }),
  );
}

const vazioOuInclui = <T,>(lista: T[], valor: T) => lista.length === 0 || lista.includes(valor);

/** A categoria que vale para a contagem: com "só validadas", a sugerida não conta. */
export const categoriaEfetiva = (c: Pick<ChamadoAnalise, "categoriaId" | "categoriaSituacao">, apenasValidadas: boolean) =>
  apenasValidadas && c.categoriaSituacao !== "validada" ? null : c.categoriaId;

/** Aplica todos os filtros. O banco já pré-filtra o período e alguns campos; aqui vale a regra completa. */
export function filtrarChamados(chamados: ChamadoAnalise[], f: Filtros): ChamadoAnalise[] {
  const { de, ate } = intervaloDoPeriodo(f.inicio, f.fim);
  return chamados.filter((c) => {
    const t = Date.parse(c.abertoEm);
    if (t < de || t >= ate) return false;
    if (!vazioOuInclui(f.servicos, c.servicoId ?? NAO_INFORMADO)) return false;
    if (!vazioOuInclui(f.tipos, c.tipoProblema ?? NAO_INFORMADO)) return false;
    if (!vazioOuInclui(f.status, c.status)) return false;
    if (!vazioOuInclui(f.prioridades, c.prioridade)) return false;
    if (!vazioOuInclui(f.setores, c.setor)) return false;
    if (!vazioOuInclui(f.responsaveis, c.responsavelId ?? SEM_RESPONSAVEL)) return false;
    if (!vazioOuInclui(f.origens, c.origem)) return false;
    if (!vazioOuInclui(f.categorias, categoriaEfetiva(c, f.apenasValidadas) ?? NAO_CLASSIFICADO)) return false;
    return !f.texto.trim() || casaTexto(c.textoBusca, f.texto);
  });
}

/** Atendimentos: só período, sistema e tipo de erro valem (situação, prioridade, setor, analista, origem e texto são de chamado). */
export function filtrarAtendimentos(atendimentos: AtendimentoAnalise[], f: Filtros): AtendimentoAnalise[] {
  const { de, ate } = intervaloDoPeriodo(f.inicio, f.fim);
  return atendimentos.filter((a) => {
    const t = Date.parse(a.iniciadoEm);
    return t >= de && t < ate && vazioOuInclui(f.servicos, a.servicoId ?? NAO_INFORMADO) && vazioOuInclui(f.tipos, a.tipoProblema ?? NAO_INFORMADO);
  });
}

/** Desfecho para a análise: atendimento em andamento parado há mais que o parâmetro conta como abandonado. */
export function desfechoEfetivo(a: Pick<AtendimentoAnalise, "desfecho" | "atualizadoEm">, p: Pick<Parametros, "abandonoHoras">, agora: number): Desfecho | "abandonado" {
  return a.desfecho === "em_andamento" && agora - Date.parse(a.atualizadoEm) > p.abandonoHoras * HORA_MS ? "abandonado" : a.desfecho;
}

// ---------------------------------------------------------------------------------------------------------
// Recorrência
// ---------------------------------------------------------------------------------------------------------

export interface Recorrencia {
  /** "cat:<categoria>" ou "tipo:<sistema>|<tipo>". */
  chave: string;
  /** Agrupado pela categoria técnica; sem ela, por sistema + tipo de erro. */
  categoriaId: string | null;
  /** Sistema do grupo (o mais frequente, num grupo por categoria). */
  servicoId: string | null;
  tipoProblema: TipoProblema | null;
  /** Chamados do grupo no período filtrado. */
  total: number;
  /** Maior quantidade dentro de uma janela de N dias. */
  maiorJanela: number;
  chamados: string[];
  /** Setor que mais recebeu os chamados do grupo. */
  setor: Setor;
  resolvidos: number;
  tempoMedioResolucaoHoras: number | null;
  /** Resolvidos com nota de solução (solução documentada). */
  comSolucao: number;
  /** Chamados por período, nas mesmas colunas do gráfico de evolução. */
  serie: number[];
}

const maisFrequente = <T extends string>(xs: T[]): T => {
  const m = new Map<T, number>();
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
};

/**
 * Problema recorrente: chamados do mesmo grupo com `recorrenciaMinimo` ou mais dentro de alguma janela de
 * `recorrenciaDias` dias. Grupo = a categoria técnica (com "só validadas", só a validada); sem categoria, o mesmo
 * sistema e o mesmo tipo de erro. Cada chamado cai em um grupo só (sem contar duas vezes). Sem categoria, sistema ou
 * tipo, não forma grupo (não dá para dizer que é o mesmo problema).
 */
export function recorrencias(chamados: ChamadoAnalise[], p: Parametros, apenasValidadas = false, chavesSerie: { chaves: string[]; g: Granularidade } | null = null): Recorrencia[] {
  const grupos = new Map<string, ChamadoAnalise[]>();
  for (const c of chamados) {
    const cat = categoriaEfetiva(c, apenasValidadas);
    const chave = cat ? `cat:${cat}` : c.servicoId && c.tipoProblema ? `tipo:${c.servicoId}|${c.tipoProblema}` : null;
    if (chave) grupos.set(chave, [...(grupos.get(chave) ?? []), c]);
  }
  const janela = p.recorrenciaDias * DIA_MS;
  const saida: Recorrencia[] = [];
  for (const [chave, lista] of grupos) {
    const tempos = lista.map((c) => Date.parse(c.abertoEm)).sort((a, b) => a - b);
    let maior = 0;
    for (let i = 0, j = 0; j < tempos.length; j++) {
      while (tempos[j] - tempos[i] >= janela) i++;
      maior = Math.max(maior, j - i + 1);
    }
    if (maior < p.recorrenciaMinimo) continue;
    const porCategoria = chave.startsWith("cat:");
    const servicos = lista.map((c) => c.servicoId).filter((x): x is string => x !== null);
    const resolvidos = lista.filter((c) => c.status === "resolvido");
    const tempos2 = resolvidos.map(tempoResolucaoHoras).filter((x): x is number => x !== null);
    const porPeriodo = chavesSerie ? contar(lista, (c) => chaveDoPeriodo(c.abertoEm, chavesSerie.g)) : null;
    saida.push({
      chave,
      categoriaId: porCategoria ? chave.slice(4) : null,
      servicoId: porCategoria ? (servicos.length ? maisFrequente(servicos) : null) : lista[0].servicoId,
      tipoProblema: porCategoria ? null : lista[0].tipoProblema,
      total: lista.length,
      maiorJanela: maior,
      chamados: lista.map((c) => c.id),
      setor: maisFrequente(lista.map((c) => c.setor)),
      resolvidos: resolvidos.length,
      tempoMedioResolucaoHoras: arred(media(tempos2)),
      comSolucao: resolvidos.filter((c) => c.temSolucao).length,
      serie: chavesSerie ? chavesSerie.chaves.map((k) => porPeriodo!.get(k) ?? 0) : [],
    });
  }
  return saida.sort((a, b) => b.total - a.total || a.chave.localeCompare(b.chave));
}

// ---------------------------------------------------------------------------------------------------------
// Séries dos gráficos
// ---------------------------------------------------------------------------------------------------------

export type Granularidade = "dia" | "semana" | "mes";

/** Até 31 dias: por dia; até 180: por semana (começa na segunda); acima: por mês. */
export function granularidadePara(inicio: string, fim: string): Granularidade {
  const { de, ate } = intervaloDoPeriodo(inicio, fim);
  const dias = Math.round((ate - de) / DIA_MS);
  return dias <= 31 ? "dia" : dias <= 180 ? "semana" : "mes";
}

/** Chave do período (dia AAAA-MM-DD, semana = segunda AAAA-MM-DD, mês AAAA-MM) no horário de Cuiabá. */
export function chaveDoPeriodo(iso: string | number, g: Granularidade): string {
  const local = new Date((typeof iso === "number" ? iso : Date.parse(iso)) + FUSO_MS);
  if (g === "mes") return local.toISOString().slice(0, 7);
  if (g === "semana") {
    const recuo = (local.getUTCDay() + 6) % 7; // segunda = 0
    return new Date(local.getTime() - recuo * DIA_MS).toISOString().slice(0, 10);
  }
  return local.toISOString().slice(0, 10);
}

/** Todas as chaves do período, inclusive as sem chamado (o gráfico não esconde os dias zerados). */
export function chavesDoPeriodo(inicio: string, fim: string, g: Granularidade): string[] {
  const { de, ate } = intervaloDoPeriodo(inicio, fim);
  const chaves: string[] = [];
  for (let t = de; t < ate; t += DIA_MS) {
    const k = chaveDoPeriodo(t, g);
    if (chaves.at(-1) !== k) chaves.push(k);
  }
  return chaves;
}

const contar = <T,>(lista: T[], chave: (x: T) => string) => {
  const m = new Map<string, number>();
  for (const x of lista) m.set(chave(x), (m.get(chave(x)) ?? 0) + 1);
  return m;
};
const ranking = (m: Map<string, number>) => [...m.entries()].map(([chave, total]) => ({ chave, total })).sort((a, b) => b.total - a.total || a.chave.localeCompare(b.chave));
/** Contagem por uma chave, do maior para o menor (mesma ordem dos gráficos). */
export const rankingPor = <T,>(lista: T[], chave: (x: T) => string) => ranking(contar(lista, chave));
const media = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
const arred = (x: number | null, casas = 1) => (x === null ? null : Math.round(x * 10 ** casas) / 10 ** casas);

function resumoSla(chamados: ChamadoAnalise[], agora: number) {
  const c = contar(chamados, (x) => situacaoSla(x, agora));
  const cumpridos = c.get("cumprido") ?? 0;
  const violados = c.get("violado") ?? 0;
  return { cumpridos, violados, emPrazo: c.get("em_prazo") ?? 0, percentual: cumpridos + violados ? arred((100 * cumpridos) / (cumpridos + violados)) : null };
}

export interface ResultadoAnalise {
  versaoRegras: string;
  cartoes: {
    total: number;
    abertos: number;
    emAndamento: { total: number; emAnalise: number; aguardandoTerceiros: number };
    resolvidos: number;
    reabertos: number;
    tempoMedioResolucaoHoras: number | null;
    sla: { cumpridos: number; violados: number; emPrazo: number; percentual: number | null };
    recorrentes: number;
    agente: { atendimentos: number; resolvidosSemChamado: number; orientacoes: number; viraramChamado: number; cancelados: number; abandonados: number; emAndamento: number };
  };
  graficos: {
    porSistema: { chave: string; total: number }[];
    porTipo: { chave: string; total: number }[];
    /** Por categoria técnica (com "só validadas", a sugerida conta como não classificado). */
    porCategoria: { chave: string; total: number }[];
    /** Quantos chamados têm categoria só sugerida e quantos validada (para a STI saber o que falta confirmar). */
    classificacao: { validadas: number; sugeridas: number; naoClassificados: number };
    evolucao: { granularidade: Granularidade; pontos: { chave: string; total: number; resolvidos: number }[] };
    porSituacao: { aberto: number; em_analise: number; aguardando_terceiros: number; resolvido: number };
    porEquipe: { setor: Setor; total: number; resolvidos: number; tempoMedioResolucaoHoras: number | null; slaPercentual: number | null }[];
    recorrencias: Recorrencia[];
  };
}

/** Todos os indicadores de uma vez, sobre os mesmos chamados filtrados: cartões, gráficos e tabela batem entre si. */
export function calcularAnalise(
  base: ChamadoAnalise[],
  atendimentos: AtendimentoAnalise[],
  f: Filtros,
  p: Parametros,
  agora: number,
): ResultadoAnalise & { filtrados: ChamadoAnalise[] } {
  const filtrados = filtrarChamados(base, f);
  const status = contar(filtrados, (c) => c.status);
  const resolvidosLista = filtrados.filter((c) => c.status === "resolvido");
  const tempos = resolvidosLista.map(tempoResolucaoHoras).filter((x): x is number => x !== null);

  const atend = filtrarAtendimentos(atendimentos, f);
  const desfecho = (a: AtendimentoAnalise) => desfechoEfetivo(a, p, agora);
  const d = contar(atend, desfecho);

  const g = granularidadePara(f.inicio, f.fim);
  const porPeriodo = contar(filtrados, (c) => chaveDoPeriodo(c.abertoEm, g));
  const resolvidosPorPeriodo = contar(resolvidosLista, (c) => chaveDoPeriodo(c.abertoEm, g));
  const setores = [...new Set(filtrados.map((c) => c.setor))].sort();
  const chaves = chavesDoPeriodo(f.inicio, f.fim, g);
  const rec = recorrencias(filtrados, p, f.apenasValidadas, { chaves, g });

  return {
    versaoRegras: VERSAO_REGRAS,
    filtrados,
    cartoes: {
      total: filtrados.length,
      abertos: status.get("aberto") ?? 0,
      emAndamento: {
        total: (status.get("em_analise") ?? 0) + (status.get("aguardando_terceiros") ?? 0),
        emAnalise: status.get("em_analise") ?? 0,
        aguardandoTerceiros: status.get("aguardando_terceiros") ?? 0,
      },
      resolvidos: resolvidosLista.length,
      reabertos: filtrados.filter((c) => c.reaberto).length,
      tempoMedioResolucaoHoras: arred(media(tempos)),
      sla: resumoSla(filtrados, agora),
      recorrentes: rec.length,
      agente: {
        atendimentos: atend.length,
        resolvidosSemChamado: d.get("resolvido_procedimento") ?? 0,
        orientacoes: d.get("orientado") ?? 0,
        viraramChamado: d.get("chamado_aberto") ?? 0,
        cancelados: d.get("cancelado") ?? 0,
        abandonados: d.get("abandonado") ?? 0,
        emAndamento: d.get("em_andamento") ?? 0,
      },
    },
    graficos: {
      porSistema: ranking(contar(filtrados, (c) => c.servicoId ?? NAO_INFORMADO)),
      porTipo: ranking(contar(filtrados, (c) => c.tipoProblema ?? NAO_INFORMADO)),
      porCategoria: ranking(contar(filtrados, (c) => categoriaEfetiva(c, f.apenasValidadas) ?? NAO_CLASSIFICADO)),
      classificacao: {
        validadas: filtrados.filter((c) => c.categoriaSituacao === "validada").length,
        sugeridas: filtrados.filter((c) => c.categoriaSituacao === "sugerida").length,
        naoClassificados: filtrados.filter((c) => !c.categoriaId).length,
      },
      evolucao: {
        granularidade: g,
        pontos: chaves.map((chave) => ({ chave, total: porPeriodo.get(chave) ?? 0, resolvidos: resolvidosPorPeriodo.get(chave) ?? 0 })),
      },
      porSituacao: {
        aberto: status.get("aberto") ?? 0,
        em_analise: status.get("em_analise") ?? 0,
        aguardando_terceiros: status.get("aguardando_terceiros") ?? 0,
        resolvido: status.get("resolvido") ?? 0,
      },
      porEquipe: setores.map((setor) => {
        const doSetor = filtrados.filter((c) => c.setor === setor);
        const tempoSetor = doSetor.map(tempoResolucaoHoras).filter((x): x is number => x !== null);
        return {
          setor,
          total: doSetor.length,
          resolvidos: doSetor.filter((c) => c.status === "resolvido").length,
          tempoMedioResolucaoHoras: arred(media(tempoSetor)),
          slaPercentual: resumoSla(doSetor, agora).percentual,
        };
      }),
      recorrencias: rec,
    },
  };
}

// ---------------------------------------------------------------------------------------------------------
// Tabela detalhada
// ---------------------------------------------------------------------------------------------------------

export type ColunaOrdem = "id" | "abertoEm" | "servico" | "tipo" | "categoria" | "status" | "prioridade" | "setor" | "responsavel" | "tempoResolucao";

export interface LinhaTabela {
  id: string;
  abertoEm: string;
  servicoId: string | null;
  tipoProblema: TipoProblema | null;
  assunto: string;
  status: StatusChamado;
  prioridade: Prioridade;
  setor: Setor;
  responsavel: string | null;
  tempoResolucaoHoras: number | null;
  reaberto: boolean;
  categoriaId: string | null;
  categoriaSituacao: "sugerida" | "validada" | null;
}

const PESO_PRIORIDADE: Record<Prioridade, number> = { baixa: 0, media: 1, alta: 2, urgente: 3 };
const PESO_STATUS: Record<StatusChamado, number> = { aberto: 0, em_analise: 1, aguardando_terceiros: 2, resolvido: 3 };

function valorOrdem(l: LinhaTabela, coluna: ColunaOrdem): string | number {
  switch (coluna) {
    case "id":
      return l.id;
    case "abertoEm":
      return Date.parse(l.abertoEm);
    case "servico":
      return l.servicoId ?? "~";
    case "tipo":
      return l.tipoProblema ?? "~";
    case "categoria":
      return l.categoriaId ?? "~";
    case "status":
      return PESO_STATUS[l.status];
    case "prioridade":
      return PESO_PRIORIDADE[l.prioridade];
    case "setor":
      return l.setor;
    case "responsavel":
      return l.responsavel ?? "~";
    case "tempoResolucao":
      return l.tempoResolucaoHoras ?? Number.POSITIVE_INFINITY;
  }
}

/** Ordena (desempate pelo número, para a página ser estável) e pagina. Página começa em 1. */
export function montarTabela(
  chamados: ChamadoAnalise[],
  ordem: { coluna: ColunaOrdem; direcao: "asc" | "desc" },
  pagina: number,
  tamanho: number,
): { linhas: LinhaTabela[]; total: number; pagina: number; paginas: number } {
  const linhas: LinhaTabela[] = chamados.map((c) => ({
    id: c.id,
    abertoEm: c.abertoEm,
    servicoId: c.servicoId,
    tipoProblema: c.tipoProblema,
    assunto: c.assunto,
    status: c.status,
    prioridade: c.prioridade,
    setor: c.setor,
    responsavel: c.responsavel,
    tempoResolucaoHoras: arred(tempoResolucaoHoras(c)),
    reaberto: c.reaberto,
    categoriaId: c.categoriaId,
    categoriaSituacao: c.categoriaSituacao,
  }));
  const sinal = ordem.direcao === "asc" ? 1 : -1;
  linhas.sort((a, b) => {
    const va = valorOrdem(a, ordem.coluna);
    const vb = valorOrdem(b, ordem.coluna);
    if (va < vb) return -sinal;
    if (va > vb) return sinal;
    return a.id.localeCompare(b.id);
  });
  const paginas = Math.max(1, Math.ceil(linhas.length / tamanho));
  const atual = Math.min(Math.max(1, pagina), paginas);
  return { linhas: linhas.slice((atual - 1) * tamanho, atual * tamanho), total: linhas.length, pagina: atual, paginas };
}
