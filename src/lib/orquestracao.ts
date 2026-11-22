import type { Prioridade, Setor } from "../types/chamado";
import type { ResumoServico } from "./catalogo";
import type { Perfil } from "./perfil";
import { exigeRPNaAbertura } from "./permissoes.ts";
import type { Intencao } from "./roteamento";
import { PRIORIDADES, SETORES } from "./setores.ts";
import { PRAZO_SLA_HORAS } from "./sla.ts";

/**
 * Orquestração do atendimento: depois que a IA (ou as regras) interpretou a mensagem e o roteador
 * definiu setor e prioridade, ESTA função decide o que o sistema faz. É a mesma usada pelo chat de verdade
 * (/api/chat) e pelo "Testar a orquestração" da Saúde do Sistema: a demonstração nunca diverge do sistema.
 */

export type TipoAcao = "pop_car" | "orientar_externo" | "esclarecer_servico" | "pedir_rp" | "abrir_chamado";

/**
 * Equipamento e internet do cidadão (usuário externo) não são da SEMA: não viram chamado.
 * Texto fixo, em linguagem simples, que não depende da IA (ela não pode prometer atendimento).
 */
export function orientacaoExterno(setor: Setor): string {
  const motivo =
    setor === "INFRA"
      ? "Problemas na sua internet não são atendidos pela SEMA. Fale com a sua operadora (a empresa que fornece a sua internet)."
      : "Problemas no seu computador, impressora ou outro equipamento pessoal não são atendidos pela SEMA. Procure um técnico de sua confiança ou a assistência do fabricante.";
  return `${motivo} Se o problema for em um sistema da SEMA (SIGA, SIMLAM, SISFLORA ou CAR), me diga qual é que eu ajudo.`;
}

/** Equipamento (GATI) ou internet (Infraestrutura) do usuário externo: orienta e não abre chamado. */
export function ehProblemaDoCidadao(perfil: Perfil | null, setor: Setor): boolean {
  return perfil === "externo" && (setor === "GATI" || setor === "INFRA");
}

export interface Acao {
  tipo: TipoAcao;
  setor: Setor;
  prioridade: Prioridade;
  prazoHoras: number;
  descricao: string;
}

/**
 * `servico` (catálogo): null = a mensagem fala de um sistema sem dizer qual; com `modulos` > 0, falta o módulo.
 * Nos dois casos, num problema de sistema, pergunta antes de abrir o chamado. Ausente = sem catálogo.
 */
export function decidirAcao(
  c: { intencao: Intencao; setor: Setor; prioridade: Prioridade; servico?: ResumoServico | null },
  perfil: Perfil | null,
): Acao {
  const base = { setor: c.setor, prioridade: c.prioridade, prazoHoras: PRAZO_SLA_HORAS[c.prioridade] };
  if (c.intencao === "pop_car") {
    return {
      ...base,
      tipo: "pop_car",
      descricao: "Oferece o POP do CAR: pedido de sincronização (1 a cada 24h; hoje é simulação) ou um analista da CSTI. Não abre chamado sozinho.",
    };
  }
  if (ehProblemaDoCidadao(perfil, c.setor)) {
    return {
      ...base,
      tipo: "orientar_externo",
      descricao: "Não abre chamado: equipamento e internet do cidadão não são atendidos pela SEMA. Orienta em linguagem simples.",
    };
  }
  if (c.intencao === "sistemas" && (c.servico === null || (c.servico && c.servico.modulos > 0))) {
    return {
      ...base,
      tipo: "esclarecer_servico",
      descricao: c.servico
        ? `Pergunta em qual módulo do ${c.servico.nome} (opções do catálogo) antes de abrir o chamado.`
        : "Sistema ainda não confirmado: pergunta qual é, com as opções do catálogo, antes de abrir o chamado.",
    };
  }
  if (exigeRPNaAbertura(perfil, c.setor)) {
    return {
      ...base,
      tipo: "pedir_rp",
      descricao: `Pede o RP do equipamento e, com ele, mostra o resumo do chamado na ${SETORES[c.setor].sigla} para o usuário confirmar.`,
    };
  }
  const investigacao = c.intencao === "sistemas" ? "Pergunta a mensagem de erro, procura um procedimento oficial e prepara" : "Prepara";
  return {
    ...base,
    tipo: "abrir_chamado",
    descricao: `${investigacao} o chamado na ${SETORES[c.setor].nome}, prioridade ${PRIORIDADES[c.prioridade].rotulo.toLowerCase()} (prazo de ${base.prazoHoras}h): só abre depois que o usuário confirmar o resumo.`,
  };
}

/** Os agentes do STI Atende, na ordem em que uma mensagem passa por eles. */
export const AGENTES = [
  { id: "ia", nome: "Assistente IA (Gemini)", papel: "Interpreta a mensagem e escreve a resposta ao usuário." },
  { id: "regras", nome: "Regras locais", papel: "Reserva automática: classifica por palavras-chave quando a IA falha, demora ou está sem chave." },
  {
    id: "catalogo",
    nome: "Catálogo de serviços",
    papel: "Reconhece o sistema, o equipamento ou a rede pelos sinônimos e expressões que a STI cadastra, mesmo com erro de digitação, e pergunta o que falta.",
  },
  { id: "roteador", nome: "Roteador de SLA", papel: "Decide o setor e a prioridade pelo catálogo (ou pela intenção). Quem decide é o código, nunca a IA." },
  {
    id: "conhecimento",
    nome: "Base de conhecimento",
    papel: "Oferece o procedimento oficial cadastrado pela STI para o problema, antes do chamado. Nunca inventa passos.",
  },
  {
    id: "chamados",
    nome: "Abertura de chamados",
    papel: "Mostra o resumo e só abre o chamado depois que o usuário confirma. Exige o RP em equipamento da SEMA e registra o histórico.",
  },
  { id: "car", nome: "POP do CAR", papel: "Recebe pedidos de sincronização do CAR, 1 a cada 24h por solicitante." },
  { id: "protecoes", nome: "Proteções", papel: "Limite de tentativas por minuto e permissões por perfil em cada etapa." },
] as const;

export type IdAgente = (typeof AGENTES)[number]["id"];
