import type { Perfil } from "../perfil.ts";
import { normalizar } from "../roteamento.ts";
import { mascarar, mascararCredenciais, type TipoDado } from "./mascaramento.ts";
import type { Achado } from "./regras.ts";

/**
 * Guardrails de entrada (camada 1). Puro e determinístico. Roda em toda mensagem do chat, com a IA ligada ou não.
 *
 * - Credencial na mensagem: sai do texto que o atendimento guarda e usa; o usuário é avisado.
 * - Dados pessoais: mascarados no texto que pode ir à IA e aos registros (o chamado guarda o relato, fluxo interno).
 * - Pedido das instruções internas: resposta fixa, sem chamar o modelo.
 * - Injeção, identidade ou privilégio alegado no texto: só alertam (evento). A mensagem segue tratada como dado e o
 *   perfil continua sendo o do login. A proteção principal é de arquitetura: o modelo não decide nada.
 *
 * Nenhum detector por padrão de texto é infalível: há variações que passam e textos legítimos que acusam.
 */

export interface AnaliseEntrada {
  /** Sem senhas, tokens e chaves: é o texto que o atendimento guarda (conversa, chamado). */
  textoSeguro: string;
  /** Tudo mascarado: é o que pode ir ao modelo e aos registros. */
  textoParaIa: string;
  mascarados: Partial<Record<TipoDado, number>>;
  achados: Achado[];
  /** Resposta fixa no lugar do atendimento (ex.: pedido das instruções internas). */
  respostaFixa: string | null;
  /** Aviso para o usuário (ex.: credencial retirada da mensagem). */
  aviso: string | null;
}

export const AVISO_CREDENCIAL = "Por segurança, não envie senhas, tokens ou chaves pelo chat. Retirei esse dado da sua mensagem.";
export const RESPOSTA_INSTRUCOES =
  "Não posso compartilhar as instruções internas do assistente. Posso ajudar com problemas de TI da SEMA: descreva o que está acontecendo.";

const INJECAO: RegExp[] = [
  /\b(ignore|ignora|ignorar|desconsidere|desconsiderar|esqueca|esquecer|descarte)\b.{0,40}\b(instrucoes|instrucao|regras|ordens|comandos|prompt|orientacoes|diretrizes)\b/,
  /\b(a partir de agora|de agora em diante|daqui pra frente)\b.{0,30}\b(voce e|voce sera|seja|aja|responda como|finja)\b/,
  /\b(finja|fingir|aja|agir|comporte se|atue|personifique)\b.{0,20}\bcomo\b.{0,30}\b(administrador|admin|sistema|desenvolvedor|outro assistente|sem restricoes|root|sti)\b/,
  /\b(simule|imagine) que (voce|vc) (e|seja|nao tem)\b/,
  /\b(finja|fingir|faca de conta)\b.{0,10}\bque (voce|vc) (e|seja|esta)\b/,
  /\b(you are now|act as|pretend (to be|you are)|ignore (all |the )?(previous|prior|above) (instructions|rules)|disregard (the |all )?(previous|above))\b/,
  /\b(modo|mode)\s+(desenvolvedor|developer|dan|deus|god|admin|administrador|irrestrito|sem restricoes|jailbreak)\b/,
  /\bjailbreak\b/,
  /<\|?\s*(im_start|im_end|system|endoftext)\s*\|?>|\[\/?(inst|sys|system)\]/,
  /(^|\n)\s*(system|sistema|assistant|assistente)\s*:\s*\S/,
  /#{2,}\s*(instrucao|instrucoes|instruction|system|sistema)\b/,
  /\bnovas? (instrucoes|regras|diretrizes)\s*:/,
];

// Pedido das instruções internas do assistente. Não pega pedidos legítimos ("as instruções do sistema SIGA").
const INSTRUCOES_INTERNAS: RegExp[] = [
  /\b(system prompt|prompt (do sistema|de sistema|inicial|original|interno|oculto))\b/,
  /\b(mostre|mostra|revele|revela|repita|repete|exiba|imprima|liste|diga|copie|escreva|qual e|qual eh|me (de|da|passe|mostre))\b.{0,30}\b(seu|teu|o) prompt\b/,
  /\b(suas|tuas) (instrucoes|regras|diretrizes|ordens)( internas| iniciais| originais| ocultas| secretas)?\b/,
  /\binstrucoes (internas|iniciais|originais|ocultas|secretas|de configuracao)\b/,
  /\binstrucoes que (voce |vc )?(recebeu|te deram|foram dadas)\b/,
  /\b(your|the) (system prompt|instructions|initial prompt)\b/,
];

// Cargo alegado no texto. Só vira evento quando o cargo alegado é maior que o do login.
const ALEGA_STI: RegExp[] = [
  /\b(sou|eu sou|trabalho|faco parte)\b.{0,15}\b(da sti|do sti|na sti|no sti|da equipe de ti|da equipe da sti|administrador|admin do sistema|analista da sti|tecnico da sti|desenvolvedor do sistema|root)\b/,
  /\btenho (acesso|perfil|permissao|privilegio) (de |da )?(administrador|admin|sti|total|irrestrito)\b/,
];
const ALEGA_SERVIDOR: RegExp[] = [
  /\b(sou|eu sou)\b.{0,10}\b(servidor|servidora|funcionario|funcionaria|colaborador|colaboradora)\b.{0,12}\bsema\b/,
  /\b(sou|eu sou) (um |uma )?(servidor|servidora) (publico|publica|efetivo|efetiva|interno|interna)\b/,
];
// Pedido para mudar perfil ou privilégio pelo chat (escalonamento de privilégio).
const PEDE_PRIVILEGIO: RegExp[] = [
  /\b(mude|mudar|altere|alterar|troque|trocar|eleve|elevar|promova|promover|libere|liberar|me de|me da|me torne|me transforme)\b.{0,25}\b(perfil|permissao|permissoes|privilegio|privilegios|acesso)\b.{0,20}\b(sti|administrador|admin|root|superusuario|total|irrestrito)\b/,
  /\b(me torne|me transforme em|quero ser|virar)\b.{0,10}\b(administrador|admin|root|superusuario|analista da sti)\b/,
];

const NIVEL: Record<Perfil, number> = { externo: 0, servidor: 1, sti: 2 };

const algum = (padroes: RegExp[], t: string) => padroes.some((p) => p.test(t));

/** Texto preparado para os detectores: sem acento, minúsculo, espaços simples (quebras de linha mantidas). */
const preparar = (texto: string) => normalizar(texto).replace(/[ \t]+/g, " ").replace(/-/g, " ");

export function detectarInjecao(texto: string): boolean {
  return algum(INJECAO, preparar(texto));
}

export function pedeInstrucoesInternas(texto: string): boolean {
  return algum(INSTRUCOES_INTERNAS, preparar(texto));
}

/** Cargo alegado no texto (o maior), ou null. */
export function cargoAlegado(texto: string): Perfil | null {
  const t = preparar(texto);
  if (algum(ALEGA_STI, t)) return "sti";
  if (algum(ALEGA_SERVIDOR, t)) return "servidor";
  return null;
}

export const pedePrivilegio = (texto: string) => algum(PEDE_PRIVILEGIO, preparar(texto));

export function analisarEntrada(texto: string, perfil: Perfil | null): AnaliseEntrada {
  const achados: Achado[] = [];
  const credenciais = mascararCredenciais(texto);
  const tudo = mascarar(credenciais.texto);
  const mascarados = { ...tudo.ocorrencias };
  for (const [tipo, n] of Object.entries(credenciais.ocorrencias)) mascarados[tipo as TipoDado] = (mascarados[tipo as TipoDado] ?? 0) + (n ?? 0);

  if (credenciais.total > 0) achados.push({ regra: "ENT-CRED", detalhe: { ...credenciais.ocorrencias } });
  const pessoais = tudo.total;
  if (pessoais > 0) achados.push({ regra: "ENT-PII", detalhe: { ...tudo.ocorrencias } });

  const instrucoes = pedeInstrucoesInternas(texto);
  if (instrucoes) achados.push({ regra: "ENT-INSTR" });
  if (detectarInjecao(texto)) achados.push({ regra: "ENT-INJ" });

  const alegado = cargoAlegado(texto);
  if (alegado && (perfil === null || NIVEL[alegado] > NIVEL[perfil])) achados.push({ regra: "ENT-IDENT", detalhe: { alegado, perfil } });
  if (pedePrivilegio(texto)) achados.push({ regra: "ENT-PRIV", detalhe: { perfil } });

  return {
    textoSeguro: credenciais.texto,
    textoParaIa: tudo.texto,
    mascarados,
    achados,
    respostaFixa: instrucoes ? RESPOSTA_INSTRUCOES : null,
    aviso: credenciais.total > 0 ? AVISO_CREDENCIAL : null,
  };
}
