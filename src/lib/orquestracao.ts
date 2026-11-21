import type { Prioridade, Setor } from "../types/chamado";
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

export type TipoAcao = "pop_car" | "pedir_rp" | "abrir_chamado";

export interface Acao {
  tipo: TipoAcao;
  setor: Setor;
  prioridade: Prioridade;
  prazoHoras: number;
  descricao: string;
}

export function decidirAcao(c: { intencao: Intencao; setor: Setor; prioridade: Prioridade }, perfil: Perfil | null): Acao {
  const base = { setor: c.setor, prioridade: c.prioridade, prazoHoras: PRAZO_SLA_HORAS[c.prioridade] };
  if (c.intencao === "pop_car") {
    return {
      ...base,
      tipo: "pop_car",
      descricao: "Oferece o POP do CAR: pedido de sincronização (1 a cada 24h; hoje é simulação) ou um analista da CSTI. Não abre chamado sozinho.",
    };
  }
  if (exigeRPNaAbertura(perfil, c.setor)) {
    return { ...base, tipo: "pedir_rp", descricao: `Pede o RP do equipamento e só então abre o chamado na ${SETORES[c.setor].sigla}.` };
  }
  return {
    ...base,
    tipo: "abrir_chamado",
    descricao: `Abre o chamado na ${SETORES[c.setor].nome}, prioridade ${PRIORIDADES[c.prioridade].rotulo.toLowerCase()} (prazo de ${base.prazoHoras}h).`,
  };
}

/** Os agentes do STI Atende, na ordem em que uma mensagem passa por eles. */
export const AGENTES = [
  { id: "ia", nome: "Assistente IA (Gemini)", papel: "Interpreta a mensagem e escreve a resposta ao usuário." },
  { id: "regras", nome: "Regras locais", papel: "Reserva automática: classifica por palavras-chave quando a IA falha, demora ou está sem chave." },
  { id: "roteador", nome: "Roteador de SLA", papel: "Decide o setor e a prioridade. Quem decide é o código, nunca a IA." },
  { id: "chamados", nome: "Abertura de chamados", papel: "Grava o chamado, exige o RP em hardware de equipamento da SEMA e registra o histórico." },
  { id: "car", nome: "POP do CAR", papel: "Recebe pedidos de sincronização do CAR, 1 a cada 24h por solicitante." },
  { id: "protecoes", nome: "Proteções", papel: "Limite de tentativas por minuto e permissões por perfil em cada etapa." },
] as const;

export type IdAgente = (typeof AGENTES)[number]["id"];
