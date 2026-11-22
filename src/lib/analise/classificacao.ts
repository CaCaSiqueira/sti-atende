import { encontrarTermo, limparTermos, type Servico } from "../catalogo.ts";

/**
 * Categorias técnicas (cadastradas e validadas pela STI) e a sugestão automática de categoria de um chamado.
 * Sugestão é só sugestão: fica marcada como "sugerida", com a origem (regras), a confiança e o termo que casou,
 * até alguém da STI confirmar ou corrigir. Semelhança de texto não é causa confirmada.
 */

export interface Categoria {
  /** Código fixo, gerado do nome (ex.: "sincronizacao-car"). */
  id: string;
  nome: string;
  /** Sistema do catálogo; null = vale para qualquer sistema. Categoria do sistema principal vale para os módulos. */
  servicoId: string | null;
  descricao: string | null;
  /** Palavras ou mensagens de erro que indicam a categoria (com tolerância a erro de digitação). */
  gatilhos: string[];
  ativo: boolean;
}

export type SituacaoCategoria = "sugerida" | "validada";

export interface Sugestao {
  categoria: Categoria;
  termo: string;
  aproximado: boolean;
  /** 0 a 1: acerto exato 0,8; com erro de digitação 0,6; +0,1 se a categoria é do próprio sistema. */
  confianca: number;
}

/**
 * Melhor categoria para o texto do chamado (título, descrição e mensagem de erro), entre as ativas que valem para o
 * sistema dele. Sem gatilho no texto, não sugere nada (o chamado fica "não classificado").
 */
export function sugerirCategoria(texto: string, servico: Pick<Servico, "id" | "grupo"> | null, categorias: Categoria[]): Sugestao | null {
  let melhor: Sugestao | null = null;
  for (const c of categorias) {
    if (!c.ativo) continue;
    const doSistema = c.servicoId !== null && servico !== null && (c.servicoId === servico.id || c.servicoId === servico.grupo);
    if (c.servicoId !== null && !doSistema) continue;
    const achado = encontrarTermo(texto, c.gatilhos);
    if (!achado) continue;
    const confianca = Math.round(((achado.aproximado ? 0.6 : 0.8) + (doSistema ? 0.1 : 0)) * 100) / 100;
    const s: Sugestao = { categoria: c, termo: achado.termo, aproximado: achado.aproximado, confianca };
    if (!melhor || confianca > melhor.confianca || (confianca === melhor.confianca && achado.termo.length > melhor.termo.length)) melhor = s;
  }
  return melhor;
}

/** Linhas que o próprio sistema escreve na descrição do chamado do chat (não são palavras do usuário). */
const LINHAS_DO_SISTEMA = /^(Entendimento do atendimento|Sistema afetado \(catálogo\)|O que já foi tentado|Resumo confirmado pelo usuário)/;

/**
 * Texto que a sugestão compara com os gatilhos: título, o relato e a mensagem de erro. Tira as linhas escritas pelo
 * sistema (entendimento, sistema afetado, procedimentos tentados), que trariam palavras como "senha" ou "permissão"
 * em todo chamado de acesso e gerariam sugestões falsas.
 */
export function textoParaClassificar(assunto: string, descricao: string | null, mensagemErro: string | null): string {
  const relato = (descricao ?? "")
    .split("\n")
    .filter((l) => !LINHAS_DO_SISTEMA.test(l.trim()))
    .map((l) => l.replace(/^(Relato do usuário|Mensagem de erro):\s*/, ""))
    .join(" ");
  return [assunto, relato, mensagemErro].filter(Boolean).join(" ");
}

export const LIMITES_CATEGORIA = { nome: 80, descricao: 300, gatilhos: 30, gatilho: 120 } as const;

export const normalizarCategoria = (c: Categoria): Categoria => ({
  ...c,
  nome: c.nome.trim(),
  descricao: c.descricao?.trim() || null,
  gatilhos: limparTermos(c.gatilhos),
});

/** Regras que a tela e a API conferem antes de gravar. */
export function validarCategoria(c: Categoria, catalogo: Pick<Servico, "id">[]): string[] {
  const erros: string[] = [];
  const L = LIMITES_CATEGORIA;
  if (c.nome.length < 3 || c.nome.length > L.nome) erros.push(`Nome com 3 a ${L.nome} letras.`);
  if (c.servicoId !== null && !catalogo.some((s) => s.id === c.servicoId)) erros.push("Escolha um sistema do catálogo (ou “Todos os sistemas”).");
  if (!c.gatilhos.length) erros.push("Informe ao menos um gatilho: palavras ou a mensagem de erro que indicam a categoria.");
  if (c.gatilhos.length > L.gatilhos || c.gatilhos.some((g) => g.length > L.gatilho)) erros.push(`Até ${L.gatilhos} gatilhos, cada um com até ${L.gatilho} letras.`);
  if ((c.descricao?.length ?? 0) > L.descricao) erros.push(`Descrição com até ${L.descricao} letras.`);
  return erros;
}
