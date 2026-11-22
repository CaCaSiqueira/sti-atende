import { encontrarTermo, limparTermos, type Servico } from "./catalogo.ts";
import type { Perfil } from "./perfil";

/**
 * Base de conhecimento: procedimentos oficiais cadastrados pela STI, cada um ligado a um serviço do catálogo.
 * O agente só orienta com o que está aqui (nunca inventa passos): quem escolhe o procedimento é o código,
 * comparando os gatilhos com o que o usuário escreveu. Sem procedimento, vai direto ao resumo do chamado.
 */

export interface Procedimento {
  id: string;
  /** Serviço do catálogo. Procedimento do sistema principal (ex.: SIGA) vale para todos os módulos. */
  servicoId: string;
  titulo: string;
  /** Mensagens de erro ou palavras que disparam o procedimento (com tolerância a erros de digitação). */
  gatilhos: string[];
  /** Passos em linguagem simples, na ordem. */
  passos: string[];
  /** Documento oficial de onde veio (ex.: "POP CSTI nº 12"). Obrigatório. */
  fonte: string;
  publico: Perfil[];
  ativo: boolean;
}

export interface ProcedimentoEscolhido {
  procedimento: Procedimento;
  termo: string;
  aproximado: boolean;
}

export const LIMITES_PROCEDIMENTO = { titulo: 120, gatilho: 120, gatilhos: 30, passo: 300, passos: 15, fonte: 200 } as const;

/**
 * Procedimento para oferecer: do serviço (ou do sistema principal dele), ativo, para o perfil, ainda não
 * tentado nesta conversa e com algum gatilho no texto. Prefere acerto exato, gatilho mais longo e o
 * procedimento do próprio módulo ao do sistema principal.
 */
export function escolherProcedimento(
  texto: string,
  servico: Pick<Servico, "id" | "grupo"> | null,
  procedimentos: Procedimento[],
  perfil: Perfil | null,
  jaTentados: string[] = [],
): ProcedimentoEscolhido | null {
  if (!servico || !texto.trim()) return null;
  let melhor: (ProcedimentoEscolhido & { pontos: number[] }) | null = null;
  for (const p of procedimentos) {
    if (!p.ativo || jaTentados.includes(p.id)) continue;
    if (perfil !== null && !p.publico.includes(perfil)) continue;
    const doModulo = p.servicoId === servico.id;
    if (!doModulo && p.servicoId !== servico.grupo) continue;
    const achado = encontrarTermo(texto, p.gatilhos);
    if (!achado) continue;
    const pontos = [...achado.pontos, doModulo ? 1 : 0];
    if (!melhor || compara(pontos, melhor.pontos) > 0) melhor = { procedimento: p, termo: achado.termo, aproximado: achado.aproximado, pontos };
  }
  return melhor ? { procedimento: melhor.procedimento, termo: melhor.termo, aproximado: melhor.aproximado } : null;
}

function compara(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

/** Limpa os passos: sem vazios, sem espaços sobrando. */
export const limparPassos = (passos: string[]) => passos.map((p) => p.trim().replace(/\s+/g, " ")).filter(Boolean);

export function normalizarProcedimento(p: Procedimento): Procedimento {
  return { ...p, titulo: p.titulo.trim(), fonte: p.fonte.trim(), gatilhos: limparTermos(p.gatilhos), passos: limparPassos(p.passos), publico: [...new Set(p.publico)] };
}

/** Regras que a tela e a API conferem antes de gravar. Devolve as mensagens de erro (vazio = pode gravar). */
export function validarProcedimento(p: Procedimento, catalogo: Pick<Servico, "id">[]): string[] {
  const erros: string[] = [];
  const L = LIMITES_PROCEDIMENTO;
  if (!catalogo.some((s) => s.id === p.servicoId)) erros.push("Escolha um serviço do catálogo.");
  if (p.titulo.length < 3 || p.titulo.length > L.titulo) erros.push(`Título com 3 a ${L.titulo} letras.`);
  if (!p.gatilhos.length) erros.push("Informe ao menos um gatilho: a mensagem de erro ou as palavras que o usuário escreve.");
  if (p.gatilhos.length > L.gatilhos || p.gatilhos.some((g) => g.length > L.gatilho)) erros.push(`Até ${L.gatilhos} gatilhos, cada um com até ${L.gatilho} letras.`);
  if (!p.passos.length) erros.push("Informe ao menos um passo.");
  if (p.passos.length > L.passos || p.passos.some((x) => x.length > L.passo)) erros.push(`Até ${L.passos} passos, cada um com até ${L.passo} letras.`);
  if (p.fonte.length < 3 || p.fonte.length > L.fonte) erros.push("Informe a fonte oficial (ex.: POP CSTI nº 12): o agente só orienta com procedimento oficial.");
  if (!p.publico.length) erros.push("Escolha ao menos um perfil.");
  return erros;
}
