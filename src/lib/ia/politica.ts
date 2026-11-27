import type { CodigoRegra } from "../guardrails/regras.ts";

/**
 * Política de uso da IA (AI Gateway). Pura e testada. Uma chamada só acontece se TODAS as dimensões permitirem:
 * provedor, finalidade e tarefa, classificação da informação, ambiente e conta (real ou de demonstração).
 * Bloqueio por padrão: valor desconhecido vale como o mais restritivo. Ver docs/AI_GATEWAY.md §3.
 */

export const TAREFAS = ["classificar_mensagem", "entender_problema", "pergunta_inteligencia", "resposta_fundamentada"] as const;
export type Tarefa = (typeof TAREFAS)[number];

export const PROVEDORES = ["gemini", "ollama", "nenhum"] as const;
export type Provedor = (typeof PROVEDORES)[number];
/** Provedores fora da infraestrutura da SEMA. */
export const PROVEDORES_EXTERNOS: ReadonlySet<Provedor> = new Set(["gemini"]);

export type AmbienteIa = "desenvolvimento" | "homologacao" | "demonstracao" | "producao";
/** Contexto dos dados da interação: conta de demonstração (dados fictícios) ou conta real. */
export type ContextoDados = "real" | "demonstracao";
/** Classificação da informação enviada (a mais alta entre as partes). */
export type Classificacao = "publica" | "interna" | "restrita_sti";
/** Desde a política 1.1 só existe a conservadora: o antigo "legado" (Gemini com texto real mascarado) foi retirado. */
export type NomePolitica = "v1-conservadora";

type Ambiente = Record<string, string | undefined>;

const ORDEM_CLASSIFICACAO: Record<Classificacao, number> = { publica: 0, interna: 1, restrita_sti: 2 };
export const maiorClassificacao = (lista: Classificacao[]): Classificacao =>
  lista.reduce<Classificacao>((a, b) => (ORDEM_CLASSIFICACAO[b] > ORDEM_CLASSIFICACAO[a] ? b : a), "publica");

/**
 * Política ativa: sempre a conservadora (decisão de 26/11/2026: não publicar com o "legado"). Qualquer valor antigo de
 * `IA_POLITICA_ATIVA` é ignorado; o parâmetro fica só para compatibilidade da configuração.
 */
export function politicaAtiva(_env: Ambiente): NomePolitica {
  return "v1-conservadora";
}

/**
 * Ambiente da IA. Valor desconhecido: produção (o mais restritivo). **Na Vercel, sem `IA_AMBIENTE`, é sempre produção,
 * inclusive nas prévias**: uma prévia pode usar as chaves e o banco de produção (revisão de 27/11/2026).
 */
export function ambienteIa(env: Ambiente, modoDemonstracao = false): AmbienteIa {
  const v = env.IA_AMBIENTE?.trim();
  if (v) return (["desenvolvimento", "homologacao", "demonstracao", "producao"] as const).find((a) => a === v) ?? "producao";
  if (env.VERCEL) return "producao";
  return modoDemonstracao ? "demonstracao" : "desenvolvimento";
}

/**
 * Conta de demonstração: só pelo identificador da conta (vindo do login, no servidor), numa lista explícita.
 * Nunca pelo perfil nem pelo que o usuário escreve. Lista ausente ou com valor estranho: nenhuma conta é demonstração.
 */
export function contextoDaConta(usuarioId: string | null, env: Ambiente): ContextoDados {
  if (!usuarioId) return "real";
  const lista = (env.IA_CONTAS_DEMONSTRACAO ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => /^[A-Za-z0-9_-]{6,64}$/.test(s));
  return lista.includes(usuarioId) ? "demonstracao" : "real";
}

/** Provedor configurado para a tarefa (`IA_PROVEDOR_<TAREFA>`, depois `IA_PROVEDOR`, depois Gemini se houver chave). */
export function provedorDaTarefa(tarefa: Tarefa, env: Ambiente): { provedor: Provedor; configuracaoInvalida: boolean } {
  const pedido = (env[`IA_PROVEDOR_${tarefa.toUpperCase()}`] ?? env.IA_PROVEDOR)?.trim();
  if (!pedido) return { provedor: env.GEMINI_API_KEY ? "gemini" : "nenhum", configuracaoInvalida: false };
  const p = PROVEDORES.find((x) => x === pedido);
  if (!p) return { provedor: "nenhum", configuracaoInvalida: true };
  if (p === "gemini" && !env.GEMINI_API_KEY) return { provedor: "nenhum", configuracaoInvalida: true };
  if (p === "ollama" && (!env.OLLAMA_URL || !env.OLLAMA_MODELO)) return { provedor: "nenhum", configuracaoInvalida: true };
  return { provedor: p, configuracaoInvalida: false };
}

export interface EntradaPolitica {
  politica: NomePolitica;
  provedor: Provedor;
  tarefa: Tarefa;
  ambiente: AmbienteIa;
  contextoDados: ContextoDados;
  classificacao: Classificacao;
  /** Modelo local liberado para produção (rede privada e autorizada da SEMA). */
  localAutorizadoEmProducao: boolean;
  /**
   * O texto livre (o que a pessoa escreveu) tem sinais de dado real: algo foi mascarado (CPF, nome, endereço, contato,
   * credencial...). Na dúvida, não vai a provedor externo.
   */
  sinaisDeDadoReal: boolean;
  /**
   * Conhecimento enviado junto: true = todo ele classificado como sintético, demonstração ou teste; false = algum
   * não é; null = a tarefa não envia conhecimento. Ao provedor externo só vai conhecimento sintético controlado.
   */
  conhecimentoSintetico: boolean | null;
}

export type DecisaoPolitica = { permitido: true; motivo: string } | { permitido: false; regra: CodigoRegra; motivo: string };

const nega = (regra: CodigoRegra, motivo: string): DecisaoPolitica => ({ permitido: false, regra, motivo });
const permite = (motivo: string): DecisaoPolitica => ({ permitido: true, motivo });

export function decidirPolitica(e: EntradaPolitica): DecisaoPolitica {
  if (e.provedor === "nenhum") return nega("OPE-PROVEDOR", "sem_provedor");
  if (!PROVEDORES_EXTERNOS.has(e.provedor)) {
    // Modelo local (Ollama): qualquer classificação, mas em produção só com autorização expressa.
    if (e.ambiente === "producao" && !e.localAutorizadoEmProducao) return nega("OPE-PROVEDOR", "local_nao_autorizado_em_producao");
    return permite("provedor_local");
  }
  // Provedor externo. Política 1.2 (27/11/2026): em produção, NENHUMA chamada externa, para nenhuma conta, inclusive
  // as de demonstração, até a validação institucional. Um texto livre não vira "sintético" só porque o mascaramento
  // não achou dado pessoal: o externo só é usado fora de produção, em ambiente segregado e com dados fictícios.
  if (e.ambiente === "producao") return nega("OPE-EXTERNO", "producao_aguarda_validacao_institucional");
  if (e.classificacao === "restrita_sti") return nega("OPE-EXTERNO", "conteudo_restrito_a_sti");
  if (e.conhecimentoSintetico === false) return nega("OPE-EXTERNO", "conhecimento_nao_sintetico");
  if (e.sinaisDeDadoReal) return nega("OPE-EXTERNO", "texto_possivelmente_real");
  return permite("ambiente_nao_produtivo_dados_ficticios");
}
