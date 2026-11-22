import type { Prioridade, Setor } from "../types/chamado";
import { identificarServico, OUTRO_SISTEMA, prepararTexto, type Esclarecimento, type Servico } from "./catalogo.ts";
import type { EstadoSync } from "./integracao-car";
import { classificar, normalizar, type Intencao } from "./roteamento.ts";
import { orientacaoExterno, type Acao } from "./orquestracao.ts";
import { SETORES } from "./setores.ts";

/**
 * Conversa do Assistente IA: tipos da resposta estruturada e regras puras do diálogo.
 * O servidor guarda o contexto (lib/atendimento.ts) e só executa ações que ele mesmo ofereceu;
 * o navegador apenas exibe o texto, os campos pendentes e os botões que recebe.
 */

export type EstadoConversa = "livre" | "aguardando_servico" | "aguardando_rp" | "pop_car" | "orientado" | "concluido";

/** Ações reais que o servidor sabe executar. Botão sem ação real não existe. */
export type IdAcao =
  | "escolher_servico"
  | "informar_rp"
  | "solicitar_sincronizacao_car"
  | "falar_com_analista_car"
  | "consultar_chamados"
  | "responder";

export interface AcaoDisponivel {
  id: IdAcao;
  rotulo: string;
  /** Parâmetros fixos (ex.: o texto de uma resposta pronta, o serviço escolhido). */
  parametros?: Record<string, string>;
  /** Campo que o usuário preenche antes de executar. */
  requer?: "rp";
}

export interface CampoPendente {
  campo: "rp";
  rotulo: string;
  ajuda: string;
  formato: "numeros";
}

export type ResultadoSyncCar =
  | { aceita: true; status: EstadoSync; simulacao: boolean; protocolo: string | null; liberaEm: number }
  | { aceita: false; liberaEm: number };

export interface ResumoChamado {
  id: string;
  assunto: string;
  status: string;
}

export interface RespostaAgente {
  conversaId: string;
  texto: string;
  /** Aviso destacado (ex.: regra de 24h do CAR). */
  aviso: string | null;
  fonte: "ia" | "regras" | "sistema";
  intencao: Intencao | null;
  /** Serviço do catálogo já identificado nesta conversa. */
  servico: ServicoNaConversa | null;
  estado: EstadoConversa;
  pendentes: CampoPendente[];
  acoes: AcaoDisponivel[];
  protocolo: string | null;
  resultadoSync?: ResultadoSyncCar;
  chamados?: ResumoChamado[];
}

export interface ServicoNaConversa {
  id: string;
  nome: string;
}

/** O que o servidor lembra da conversa entre uma mensagem e outra. */
export interface ContextoConversa {
  estado: EstadoConversa;
  intencao?: Intencao;
  servico?: ServicoNaConversa | null;
  /** Pergunta de esclarecimento em aberto: "sistema" (qual sistema) ou o id do sistema principal (qual módulo). */
  esclarecendo?: string | null;
  setor?: Setor;
  prioridade?: Prioridade;
  assunto?: string;
  relato?: string;
  fonte?: "ia" | "regras";
  /** Ações oferecidas na última resposta: só elas podem ser executadas. */
  acoes: AcaoDisponivel[];
  /** Chamado aberto nesta etapa: repetir o clique devolve o mesmo, sem duplicar. */
  protocolo?: string | null;
}

export const CONTEXTO_INICIAL: ContextoConversa = { estado: "livre", acoes: [] };

/** Texto das regras locais quando a IA não respondeu (o chamado já foi aberto). */
export const TEXTO_PADRAO: Record<Intencao, string> = {
  pop_car: "Identifiquei um erro no sistema CAR. Temos um procedimento operacional padrão (POP) para isso. Deseja solicitar a sincronização da base agora?",
  hardware: `Isso parece ser um problema de equipamento. Registrei sua solicitação para a ${SETORES.GATI.sigla} (${SETORES.GATI.nome}).`,
  sistemas: `Identifiquei um problema de sistemas. Encaminhei para um analista da ${SETORES.CSTI.sigla}.`,
  infraestrutura: `Isso indica uma falha de rede ou infraestrutura. O alerta foi enviado para a ${SETORES.INFRA.nome}.`,
  desconhecido: "Entendi. Não há um procedimento automatizado para isso, então registrei um chamado para a triagem de nível 1, que vai repassar à equipe correta.",
};

export const AVISO_SLA_CAR =
  "Atenção ao SLA: a sincronização só é permitida 1 vez a cada 24 horas para evitar sobrecarga no banco Oracle da SEMA.";

export const TEXTO_PEDE_RP = `Isso parece ser um problema em equipamento da SEMA. Para abrir o chamado para a ${SETORES.GATI.sigla}, preciso do RP (número de patrimônio) do equipamento.`;

export const CAMPO_RP: CampoPendente = {
  campo: "rp",
  rotulo: "RP do equipamento (nº de patrimônio)",
  ajuda: "Fica na etiqueta de patrimônio, geralmente atrás ou embaixo do equipamento. Sem o RP, o chamado de equipamento não é aberto.",
  formato: "numeros",
};

/** Atalhos depois da orientação ao cidadão: respostas prontas sobre os sistemas da SEMA. */
const ATALHOS_SISTEMAS = ["Problema no SIGA", "Problema no SISFLORA", "Problema no SIMLAM", "Erro no CAR"];

const responder = (texto: string): AcaoDisponivel => ({ id: "responder", rotulo: texto, parametros: { texto } });
export const ACAO_CONSULTAR: AcaoDisponivel = { id: "consultar_chamados", rotulo: "Ver meus chamados" };

interface Interpretacao {
  intencao: Intencao;
  setor: Setor;
  prioridade: Prioridade;
  assunto: string;
  resposta: string | null;
  fonte: "ia" | "regras";
  /** Com as ações do catálogo, o CAR só oferece os botões que a STI deixou ligados. */
  servico?: (Pick<Servico, "id" | "nome"> & Partial<Pick<Servico, "acoes">>) | null;
}

const escolher = (o: { id: string; rotulo: string }): AcaoDisponivel => ({ id: "escolher_servico", rotulo: o.rotulo, parametros: { servico: o.id } });

/**
 * Monta a próxima etapa da conversa a partir da decisão da orquestração.
 * "abrir_chamado" volta sem protocolo: quem abre o chamado é o servidor, que depois preenche o número.
 * "esclarecer_servico" precisa da pergunta e das opções do catálogo (montarEsclarecimento).
 */
export function etapaParaDecisao(
  acao: Acao,
  analise: Interpretacao,
  relato: string,
  esclarecimento?: Esclarecimento | null,
): { contexto: ContextoConversa; texto: string; aviso: string | null; pendentes: CampoPendente[] } {
  const servico = analise.servico ? { id: analise.servico.id, nome: analise.servico.nome } : null;
  const base = {
    intencao: analise.intencao,
    servico,
    esclarecendo: null,
    setor: analise.setor,
    prioridade: analise.prioridade,
    assunto: analise.assunto,
    relato,
    fonte: analise.fonte,
  };
  switch (acao.tipo) {
    case "esclarecer_servico": {
      if (!esclarecimento) throw new Error("Pergunta de esclarecimento sem opções do catálogo.");
      return {
        contexto: { ...base, estado: "aguardando_servico", esclarecendo: esclarecimento.alvo, acoes: esclarecimento.opcoes.map(escolher) },
        texto: esclarecimento.pergunta,
        aviso: null,
        pendentes: [],
      };
    }
    case "pop_car": {
      const botoes: AcaoDisponivel[] = [
        { id: "solicitar_sincronizacao_car", rotulo: "Solicitar sincronização" },
        { id: "falar_com_analista_car", rotulo: "Falar com analista (CSTI)" },
      ];
      const doCatalogo = analise.servico?.acoes;
      const acoes = doCatalogo ? botoes.filter((b) => doCatalogo.includes(b.id as "solicitar_sincronizacao_car" | "falar_com_analista_car")) : botoes;
      return {
        contexto: { ...base, estado: "pop_car", acoes },
        texto: analise.resposta ?? TEXTO_PADRAO.pop_car,
        aviso: acoes.some((a) => a.id === "solicitar_sincronizacao_car") ? AVISO_SLA_CAR : null,
        pendentes: [],
      };
    }
    case "orientar_externo":
      return {
        contexto: { ...base, estado: "orientado", acoes: ATALHOS_SISTEMAS.map(responder) },
        texto: orientacaoExterno(analise.setor),
        aviso: null,
        pendentes: [],
      };
    case "pedir_rp":
      return {
        contexto: { ...base, estado: "aguardando_rp", acoes: [{ id: "informar_rp", rotulo: "Abrir chamado", requer: "rp" }] },
        texto: TEXTO_PEDE_RP,
        aviso: null,
        pendentes: [CAMPO_RP],
      };
    case "abrir_chamado":
      return {
        contexto: { ...base, estado: "concluido", acoes: [ACAO_CONSULTAR] },
        texto: analise.resposta ?? TEXTO_PADRAO[analise.intencao],
        aviso: null,
        pendentes: [],
      };
  }
}

/**
 * Se o assistente está esperando o RP e o usuário o escreveu na mensagem ("245871", "o RP é 245871"),
 * devolve o número: não precisa perguntar de novo nem reclassificar. Qualquer outra coisa é assunto novo.
 */
export function rpNaMensagem(contexto: ContextoConversa, mensagem: string): string | null {
  if (contexto.estado !== "aguardando_rp") return null;
  const t = normalizar(mensagem).trim().replace(/[.\s]+$/g, "");
  const m = t.match(/^(?:(?:o\s+)?(?:rp|patrimonio|numero do rp|n[ºo°]?\s*rp)\s*(?:e|eh|:|-|=)?\s*)?(\d{1,15})$/);
  return m ? m[1] : null;
}

/**
 * Só executa a ação se ela foi oferecida na última resposta desta conversa.
 * Na escolha de serviço, a opção escolhida também tem de estar entre as oferecidas.
 */
export function acaoOferecida(contexto: ContextoConversa, id: IdAcao, servico?: string): AcaoDisponivel | null {
  return contexto.acoes.find((a) => a.id === id && (id !== "escolher_servico" || a.parametros?.servico === servico)) ?? null;
}

const RESPOSTA_OUTRO = /^(outro|outro sistema|nenhum|nenhum deles|nenhum desses|outra coisa)$/;
const RESPOSTA_NAO_SEI = /^(nao sei|nao sei o modulo|nao sei qual|nao sei qual e|sei la)$/;

/**
 * Resposta escrita à pergunta "em qual sistema/módulo?":
 * - `{ servico }`: escolheu uma das opções (pelo nome, sinônimo ou expressão, mesmo com erro de digitação,
 *   ou um módulo do sistema oferecido, ou "outro" / "não sei");
 * - `"repetir"`: resposta curta que não diz qual (pergunta de novo, sem abrir chamado);
 * - `null`: não é resposta à pergunta (assunto novo).
 */
export function respostaDeEscolha(contexto: ContextoConversa, mensagem: string, catalogo: Servico[]): { servico: string } | "repetir" | null {
  if (contexto.estado !== "aguardando_servico") return null;
  const opcoes = contexto.acoes.filter((a) => a.id === "escolher_servico");
  const oferecidos = opcoes.map((a) => a.parametros?.servico ?? "");
  const t = prepararTexto(mensagem);
  // O nome da opção, como está no botão: "SIGA", "Hídrico", "SIGA - Licenciamento", "CAR".
  const pelaOpcao = opcoes.find((a) => {
    const rotulo = prepararTexto(a.rotulo.replace(/\(.*\)/, ""));
    return t === rotulo || (a.rotulo.includes(" - ") && t === rotulo.split(" ").at(-1));
  });
  if (pelaOpcao?.parametros?.servico) return { servico: pelaOpcao.parametros.servico };
  if (RESPOSTA_OUTRO.test(t) && oferecidos.includes(OUTRO_SISTEMA.id)) return { servico: OUTRO_SISTEMA.id };
  if (RESPOSTA_NAO_SEI.test(t) && contexto.esclarecendo && oferecidos.includes(contexto.esclarecendo)) return { servico: contexto.esclarecendo };
  const achado = identificarServico(mensagem, catalogo);
  if (achado && (oferecidos.includes(achado.servico.id) || (achado.servico.grupo !== null && oferecidos.includes(achado.servico.grupo)))) {
    return { servico: achado.servico.id };
  }
  if (achado) return null;
  // Nada reconhecido: resposta curta e vaga pergunta de novo; frase longa ou de outro assunto é assunto novo.
  const curta = t.split(" ").filter(Boolean).length <= 6;
  const intencao = classificar(mensagem).intencao;
  return curta && (intencao === "sistemas" || intencao === "desconhecido") ? "repetir" : null;
}

export const TEXTO_REPETIR_ESCOLHA = "Não consegui identificar qual é. Toque em uma das opções abaixo ou escreva o nome do sistema.";

/** "meus chamados", "status do meu chamado", "consultar chamado"... */
export function pedeConsultaDeChamados(mensagem: string): boolean {
  const t = normalizar(mensagem);
  return /\b(meus chamados|status do (meu )?chamado|consultar (meus |o )?chamados?|acompanhar (o |meu )?chamado|ver (meus )?chamados)\b/.test(t);
}
