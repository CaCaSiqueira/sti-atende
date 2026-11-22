import type { Prioridade, Setor } from "../types/chamado";
import type { EstadoSync } from "./integracao-car";
import { normalizar, type Intencao } from "./roteamento.ts";
import { orientacaoExterno, type Acao } from "./orquestracao.ts";
import { SETORES } from "./setores.ts";

/**
 * Conversa do Assistente IA: tipos da resposta estruturada e regras puras do diálogo.
 * O servidor guarda o contexto (lib/atendimento.ts) e só executa ações que ele mesmo ofereceu;
 * o navegador apenas exibe o texto, os campos pendentes e os botões que recebe.
 */

export type EstadoConversa = "livre" | "aguardando_rp" | "pop_car" | "orientado" | "concluido";

/** Ações reais que o servidor sabe executar. Botão sem ação real não existe. */
export type IdAcao = "informar_rp" | "solicitar_sincronizacao_car" | "falar_com_analista_car" | "consultar_chamados" | "responder";

export interface AcaoDisponivel {
  id: IdAcao;
  rotulo: string;
  /** Parâmetros fixos (ex.: o texto de uma resposta pronta). */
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
  estado: EstadoConversa;
  pendentes: CampoPendente[];
  acoes: AcaoDisponivel[];
  protocolo: string | null;
  resultadoSync?: ResultadoSyncCar;
  chamados?: ResumoChamado[];
}

/** O que o servidor lembra da conversa entre uma mensagem e outra. */
export interface ContextoConversa {
  estado: EstadoConversa;
  intencao?: Intencao;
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
}

/**
 * Monta a próxima etapa da conversa a partir da decisão da orquestração.
 * "abrir_chamado" volta sem protocolo: quem abre o chamado é o servidor, que depois preenche o número.
 */
export function etapaParaDecisao(
  acao: Acao,
  analise: Interpretacao,
  relato: string,
): { contexto: ContextoConversa; texto: string; aviso: string | null; pendentes: CampoPendente[] } {
  const base = { intencao: analise.intencao, setor: analise.setor, prioridade: analise.prioridade, assunto: analise.assunto, relato, fonte: analise.fonte };
  switch (acao.tipo) {
    case "pop_car":
      return {
        contexto: {
          ...base,
          estado: "pop_car",
          acoes: [
            { id: "solicitar_sincronizacao_car", rotulo: "Solicitar sincronização" },
            { id: "falar_com_analista_car", rotulo: "Falar com analista (CSTI)" },
          ],
        },
        texto: analise.resposta ?? TEXTO_PADRAO.pop_car,
        aviso: AVISO_SLA_CAR,
        pendentes: [],
      };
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

/** Só executa a ação se ela foi oferecida na última resposta desta conversa. */
export function acaoOferecida(contexto: ContextoConversa, id: IdAcao): AcaoDisponivel | null {
  return contexto.acoes.find((a) => a.id === id) ?? null;
}

/** "meus chamados", "status do meu chamado", "consultar chamado"... */
export function pedeConsultaDeChamados(mensagem: string): boolean {
  const t = normalizar(mensagem);
  return /\b(meus chamados|status do (meu )?chamado|consultar (meus |o )?chamados?|acompanhar (o |meu )?chamado|ver (meus )?chamados)\b/.test(t);
}
