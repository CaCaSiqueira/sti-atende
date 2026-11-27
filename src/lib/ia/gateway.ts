import "server-only";
import { modoDoSistema } from "../ambiente";
import { auditar } from "../conversas";
import { mascarar, mascararObjeto, type TipoDado } from "../guardrails/mascaramento";
import { VERSAO_POLITICA, type CodigoRegra } from "../guardrails/regras";
import type { Perfil } from "../perfil";
import { estadoBloqueio } from "./bloqueio";
import { registrarEventos, type EventoSeguranca } from "./eventos";
import {
  ambienteIa,
  contextoDaConta,
  decidirPolitica,
  politicaAtiva,
  provedorDaTarefa,
  PROVEDORES_EXTERNOS,
  type AmbienteIa,
  type Classificacao,
  type ContextoDados,
  type NomePolitica,
  type Provedor,
  type Tarefa,
} from "./politica";
import { chamarGemini, modeloGemini } from "./provedores/gemini";
import { chamarOllama } from "./provedores/ollama";
import type { RespostaProvedor } from "./provedores/tipos";

/**
 * AI Gateway: o ÚNICO caminho do sistema até um modelo de IA (docs/AI_GATEWAY.md).
 *
 * Antes de chamar: bloqueio emergencial → provedor da tarefa → política (provedor, tarefa, classificação, ambiente,
 * conta) → mascaramento da entrada. Qualquer erro nesses controles BLOQUEIA a chamada (falha fechada).
 * Depois: tempo limite, JSON e esquema validados, dados pessoais mascarados na saída, registro (auditoria sem texto e
 * eventos de segurança). Falhou ou foi bloqueado: quem chamou usa a reserva local (regras ou procedimento literal).
 * NUNCA troca sozinho para outro provedor externo.
 */

export const TEMPO_LIMITE_IA_MS = 8000;

export interface ContextoIa {
  /** Identificador da conta, vindo do login (servidor). É o que decide se a conta é de demonstração. */
  usuarioId: string | null;
  perfil: Perfil | null;
  /** Conversa do chat (identificador da interação nos registros). */
  conversaId?: string | null;
  /** Classificação da informação enviada (a mais alta entre as partes). */
  classificacao: Classificacao;
  /** Conhecimento enviado junto é todo sintético (true), não é (false) ou não há conhecimento (null/ausente). */
  conhecimentoSintetico?: boolean | null;
}

export interface PedidoIa<T> {
  tarefa: Tarefa;
  instrucoes: string;
  entrada: string;
  /**
   * O que a pessoa escreveu (texto livre), para ver se há sinais de dado real. Sem ele, vale a entrada inteira.
   * Na resposta fundamentada, a entrada tem também o conhecimento (controlado), que não conta como texto livre.
   */
  textoLivre?: string;
  /** JSON Schema da resposta (saída estruturada). */
  esquema: object;
  /** Confere o formato (zod). Lança erro se a resposta não servir. */
  validar: (bruto: unknown) => T;
  contexto: ContextoIa;
  limiteMs?: number;
}

export type MotivoFalha = "bloqueio_emergencial" | "bloqueado_politica" | "sem_provedor" | "falha_controle" | "indisponivel" | "tempo_esgotado" | "saida_invalida";

export interface MetadadosIa {
  interacaoId: string;
  tarefa: Tarefa;
  provedor: Provedor;
  modelo: string | null;
  politica: NomePolitica;
  versaoPolitica: string;
  ambiente: AmbienteIa;
  contextoDados: ContextoDados;
  ms: number;
  /** Tipos e quantidades mascarados na entrada (nunca os valores). */
  mascarados: Partial<Record<TipoDado, number>>;
  tokensEntrada?: number;
  tokensSaida?: number;
}

export type ResultadoIa<T> = ({ ok: true; dados: T } | { ok: false; motivo: MotivoFalha; regra: CodigoRegra | null; detalhe: string }) & { meta: MetadadosIa };

// Telemetria leve para a Saúde do Sistema e a tela de agentes (por instância do servidor).
export interface EstadoChamadaIA {
  ok: boolean;
  ms: number;
  em: string;
  erro?: string;
}
const escopo = globalThis as typeof globalThis & { __stiAtendeUltimaIa?: EstadoChamadaIA | null };
export const obterUltimaChamadaIA = (): EstadoChamadaIA | null => escopo.__stiAtendeUltimaIa ?? null;

const env = () => process.env;
export const ambienteAtual = () => ambienteIa(env(), modoDoSistema() === "demonstracao");
/** Conta de demonstração? Só pelo identificador da conta, numa lista do servidor. */
export const contextoDados = (usuarioId: string | null) => contextoDaConta(usuarioId, env());

export function modeloDoProvedor(p: Provedor): string | null {
  if (p === "gemini") return modeloGemini();
  if (p === "ollama") return env().OLLAMA_MODELO ?? null;
  return null;
}

/** Há algum provedor configurado para a tarefa (sem olhar a política)? */
export const iaConfigurada = (tarefa: Tarefa = "classificar_mensagem") => provedorDaTarefa(tarefa, env()).provedor !== "nenhum";

/** Nome do modelo configurado para a tarefa (para as telas de saúde). */
export function modeloIA(tarefa: Tarefa = "classificar_mensagem"): string {
  const p = provedorDaTarefa(tarefa, env()).provedor;
  return (p === "ollama" ? `Ollama ${modeloDoProvedor(p) ?? ""}` : modeloDoProvedor(p)) ?? modeloGemini();
}

function motivoDoErro(e: unknown): { motivo: "tempo_esgotado" | "indisponivel"; detalhe: string } {
  const nome = e instanceof Error ? e.name : "";
  const msg = e instanceof Error ? e.message : "";
  if (/timeout|abort/i.test(nome) || /timed? ?out|aborted/i.test(msg)) return { motivo: "tempo_esgotado", detalhe: "tempo" };
  const status = (e as { status?: unknown })?.status;
  if (typeof status === "number") return { motivo: "indisponivel", detalhe: `http_${status}` };
  return { motivo: "indisponivel", detalhe: `erro: ${nome || "desconhecido"}`.slice(0, 60) };
}

function detalheDoFormato(e: unknown): string {
  const issues = (e as { issues?: { path?: (string | number)[] }[] })?.issues;
  if (Array.isArray(issues)) return `formato: ${[...new Set(issues.map((i) => (i.path ?? []).join(".") || "(raiz)"))].slice(0, 5).join(", ")}`;
  if (e instanceof SyntaxError) return "json_invalido";
  return "formato";
}

/** Chama o provedor (já autorizado). Separado para os testes poderem substituir só a rede, nunca os controles. */
async function chamarProvedor(provedor: Provedor, c: Parameters<typeof chamarGemini>[0]): Promise<RespostaProvedor> {
  if (provedor === "gemini") return chamarGemini(c);
  if (provedor === "ollama") return chamarOllama(c);
  throw new Error("sem_provedor");
}

export async function gerar<T>(p: PedidoIa<T>): Promise<ResultadoIa<T>> {
  const inicio = performance.now();
  const interacaoId = p.contexto.conversaId ?? crypto.randomUUID();
  const eventos: EventoSeguranca[] = [];
  const base = { interacaoId, conversaId: p.contexto.conversaId ?? null, perfil: p.contexto.perfil, tarefa: p.tarefa };
  const meta: MetadadosIa = {
    interacaoId,
    tarefa: p.tarefa,
    provedor: "nenhum",
    modelo: null,
    politica: "v1-conservadora",
    versaoPolitica: VERSAO_POLITICA,
    ambiente: "producao",
    contextoDados: "real",
    ms: 0,
    mascarados: {},
  };

  const terminar = async (r: { ok: true; dados: T } | { ok: false; motivo: MotivoFalha; regra: CodigoRegra | null; detalhe: string }): Promise<ResultadoIa<T>> => {
    meta.ms = Math.round(performance.now() - inicio);
    for (const e of eventos) Object.assign(e, { contextoDados: meta.contextoDados, provedor: e.provedor ?? (meta.provedor === "nenhum" ? null : meta.provedor), modelo: e.modelo ?? meta.modelo });
    await registrarEventos(eventos);
    if (p.contexto.conversaId) {
      await auditar(p.contexto.conversaId, p.contexto.usuarioId, "chamada_ia", {
        tarefa: p.tarefa,
        provedor: meta.provedor,
        modelo: meta.modelo,
        ok: r.ok,
        motivo: r.ok ? null : r.motivo,
        politica: meta.politica,
        versao_politica: VERSAO_POLITICA,
        contexto_dados: meta.contextoDados,
        ms: meta.ms,
        mascarados: meta.mascarados,
        tokens_entrada: meta.tokensEntrada ?? null,
        tokens_saida: meta.tokensSaida ?? null,
      });
    }
    return { ...r, meta };
  };

  // 1) Controles antes da chamada. Qualquer erro aqui bloqueia (falha fechada).
  let entradaSegura: string;
  try {
    meta.ambiente = ambienteAtual();
    meta.contextoDados = contextoDados(p.contexto.usuarioId);
    meta.politica = politicaAtiva(env());

    const bloqueio = await estadoBloqueio();
    if (bloqueio.ativo) {
      eventos.push({ ...base, regra: "OPE-BLOQUEIO", motivo: bloqueio.origem });
      return terminar({ ok: false, motivo: "bloqueio_emergencial", regra: "OPE-BLOQUEIO", detalhe: bloqueio.origem });
    }

    const { provedor, configuracaoInvalida } = provedorDaTarefa(p.tarefa, env());
    if (configuracaoInvalida) eventos.push({ ...base, regra: "OPE-PROVEDOR", motivo: "configuracao_invalida" });
    if (provedor === "nenhum") return terminar({ ok: false, motivo: "sem_provedor", regra: configuracaoInvalida ? "OPE-PROVEDOR" : null, detalhe: "sem_provedor" });
    meta.provedor = provedor;
    meta.modelo = modeloDoProvedor(provedor);

    const sinais = mascarar(p.textoLivre ?? p.entrada);
    const decisao = decidirPolitica({
      politica: meta.politica,
      provedor,
      tarefa: p.tarefa,
      ambiente: meta.ambiente,
      contextoDados: meta.contextoDados,
      classificacao: p.contexto.classificacao,
      localAutorizadoEmProducao: /^sim$/i.test(env().IA_OLLAMA_PRODUCAO_AUTORIZADO?.trim() ?? ""),
      sinaisDeDadoReal: sinais.total > 0,
      conhecimentoSintetico: p.contexto.conhecimentoSintetico ?? null,
    });
    if (!decisao.permitido) {
      eventos.push({ ...base, regra: decisao.regra, motivo: decisao.motivo, detalhe: { classificacao: p.contexto.classificacao, externo: PROVEDORES_EXTERNOS.has(provedor), ...sinais.ocorrencias } });
      return terminar({ ok: false, motivo: "bloqueado_politica", regra: decisao.regra, detalhe: decisao.motivo });
    }

    const m = mascarar(p.entrada);
    entradaSegura = m.texto;
    meta.mascarados = m.ocorrencias;
  } catch (e) {
    eventos.push({ ...base, regra: "OPE-FALHA-CONTROLE", motivo: e instanceof Error ? e.name : "erro" });
    return terminar({ ok: false, motivo: "falha_controle", regra: "OPE-FALHA-CONTROLE", detalhe: "falha_controle" });
  }

  // 2) Chamada ao provedor autorizado, com tempo limite. Sem nova tentativa e sem trocar de provedor.
  const limiteMs = p.limiteMs ?? TEMPO_LIMITE_IA_MS;
  const inicioModelo = performance.now();
  let resposta: RespostaProvedor;
  try {
    resposta = await chamarProvedor(meta.provedor, { modelo: meta.modelo ?? "", instrucoes: p.instrucoes, entrada: entradaSegura, esquema: p.esquema, limiteMs });
  } catch (e) {
    const { motivo, detalhe } = motivoDoErro(e);
    escopo.__stiAtendeUltimaIa = { ok: false, ms: Math.round(performance.now() - inicioModelo), em: new Date().toISOString(), erro: detalhe };
    console.error(`[ia] ${p.tarefa}: ${meta.provedor} falhou (${detalhe}); vale a reserva local.`);
    eventos.push({ ...base, regra: "OPE-INDISP", motivo: detalhe });
    return terminar({ ok: false, motivo, regra: "OPE-INDISP", detalhe });
  }
  meta.tokensEntrada = resposta.tokensEntrada;
  meta.tokensSaida = resposta.tokensSaida;

  // O bloqueio pode ter sido ligado enquanto o modelo respondia: a resposta é descartada (o que já foi enviado não
  // tem como voltar; por isso o envio só acontece com tudo autorizado). Falha nesta conferência também descarta.
  try {
    const depois = await estadoBloqueio();
    if (depois.ativo) {
      eventos.push({ ...base, regra: "OPE-BLOQUEIO", motivo: "ligado_durante_a_chamada" });
      return terminar({ ok: false, motivo: "bloqueio_emergencial", regra: "OPE-BLOQUEIO", detalhe: "ligado_durante_a_chamada" });
    }
  } catch {
    eventos.push({ ...base, regra: "OPE-FALHA-CONTROLE", motivo: "conferencia_pos_chamada" });
    return terminar({ ok: false, motivo: "falha_controle", regra: "OPE-FALHA-CONTROLE", detalhe: "falha_controle" });
  }
  escopo.__stiAtendeUltimaIa = { ok: true, ms: Math.round(performance.now() - inicioModelo), em: new Date().toISOString() };

  // 3) Saída: JSON, esquema e dados pessoais mascarados.
  let dados: T;
  try {
    dados = p.validar(JSON.parse(resposta.texto));
  } catch (e) {
    const detalhe = detalheDoFormato(e);
    eventos.push({ ...base, regra: "SAI-ESQUEMA", motivo: detalhe });
    return terminar({ ok: false, motivo: "saida_invalida", regra: "SAI-ESQUEMA", detalhe });
  }
  const saida = mascararObjeto(dados);
  if (saida.total > 0) eventos.push({ ...base, regra: "SAI-PII", detalhe: { ...saida.ocorrencias } });
  return terminar({ ok: true, dados: saida.valor });
}
