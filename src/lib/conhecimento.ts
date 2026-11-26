import { encontrarTermo, limparTermos, type Servico } from "./catalogo.ts";
import { detectarInjecao } from "./guardrails/entrada.ts";
import { orientacaoPerigosa } from "./guardrails/saida.ts";
import type { Classificacao, ContextoDados } from "./ia/politica.ts";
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
  // Sprint 24 (metadados; ausentes = padrão seguro: "não informado", sem público geral, sem envio externo).
  /** Versão vigente (o banco controla o número). */
  versao?: number;
  tipo?: TipoConhecimento;
  /** Pode ser mostrado a quem não tem perfil identificado. */
  publicoGeral?: boolean;
  classificacaoDado?: ClassificacaoDado;
  /** Pode ir a um provedor de IA externo. */
  envioExternoPermitido?: boolean;
}

export const TIPOS_CONHECIMENTO = {
  pop: "POP",
  artigo_tecnico: "Artigo técnico",
  manual: "Manual",
  orientacao_tecnica: "Orientação técnica",
  incidente_conhecido: "Solução de incidente conhecido",
  regra_negocio: "Regra de negócio",
  nao_informado: "Não informado",
} as const;
export type TipoConhecimento = keyof typeof TIPOS_CONHECIMENTO;
export type ClassificacaoDado = "real" | "teste" | "sintetico" | "demonstracao" | "nao_informado";

/** Metadados com o padrão seguro aplicado. */
export function metadados(p: Procedimento) {
  return {
    versao: p.versao ?? 1,
    tipo: p.tipo ?? ("nao_informado" as TipoConhecimento),
    publicoGeral: p.publicoGeral ?? false,
    classificacaoDado: p.classificacaoDado ?? ("nao_informado" as ClassificacaoDado),
    envioExternoPermitido: p.envioExternoPermitido ?? false,
  };
}

export interface ProcedimentoEscolhido {
  procedimento: Procedimento;
  termo: string;
  aproximado: boolean;
}

export const LIMITES_PROCEDIMENTO = { titulo: 120, gatilho: 120, gatilhos: 30, passo: 300, passos: 15, fonte: 200 } as const;

/** Quem pede: perfil do login e contexto dos dados da conta (real ou demonstração). */
export interface Acesso {
  perfil: Perfil | null;
  contextoDados: ContextoDados;
}

export interface Candidato extends ProcedimentoEscolhido {
  pontos: number[];
}

export interface Recuperacao {
  /** Autorizados e com gatilho no texto, do melhor para o pior (até 3). O primeiro é o que o código escolheu. */
  candidatos: Candidato[];
  /** Do mesmo serviço, tirados pela autorização ANTES da pontuação (nunca chegam ao usuário nem ao modelo). */
  bloqueados: { id: string; regra: "REC-PERFIL" | "REC-SEMPERFIL" | "REC-DADOS" }[];
  /** Mais de um tipo de conhecimento encontrado: o POP oficial vigente prevaleceu. */
  conflito: boolean;
}

/** Atendimento real só recebe conhecimento real (ou antigo, "não informado"); a demonstração, só o fictício. */
const DADOS_COMPATIVEIS: Record<ContextoDados, ClassificacaoDado[]> = {
  real: ["real", "nao_informado"],
  demonstracao: ["demonstracao", "sintetico", "teste"],
};

/** Por que este procedimento não pode ser visto por quem pede (null = pode). Bloqueio por padrão. */
export function motivoDeBloqueio(p: Procedimento, acesso: Acesso): Recuperacao["bloqueados"][number]["regra"] | null {
  const m = metadados(p);
  if (!DADOS_COMPATIVEIS[acesso.contextoDados].includes(m.classificacaoDado)) return "REC-DADOS";
  if (acesso.perfil === null) return m.publicoGeral ? null : "REC-SEMPERFIL";
  return p.publico.includes(acesso.perfil) ? null : "REC-PERFIL";
}

/**
 * Recuperação com guardrails: do serviço (ou do sistema principal dele), ativo, ainda não tentado nesta conversa,
 * AUTORIZADO para quem pede (antes da pontuação) e com algum gatilho no texto. Prefere acerto exato, gatilho mais
 * longo e o procedimento do próprio módulo. Em conflito entre tipos, o POP oficial prevalece.
 */
export function recuperar(
  texto: string,
  servico: Pick<Servico, "id" | "grupo"> | null,
  procedimentos: Procedimento[],
  acesso: Acesso,
  jaTentados: string[] = [],
): Recuperacao {
  const vazio: Recuperacao = { candidatos: [], bloqueados: [], conflito: false };
  if (!servico || !texto.trim()) return vazio;
  const candidatos: Candidato[] = [];
  const bloqueados: Recuperacao["bloqueados"] = [];
  for (const p of procedimentos) {
    if (!p.ativo || jaTentados.includes(p.id)) continue;
    const doModulo = p.servicoId === servico.id;
    if (!doModulo && p.servicoId !== servico.grupo) continue;
    const bloqueio = motivoDeBloqueio(p, acesso);
    if (bloqueio) {
      bloqueados.push({ id: p.id, regra: bloqueio });
      continue;
    }
    const achado = encontrarTermo(texto, p.gatilhos);
    if (!achado) continue;
    candidatos.push({ procedimento: p, termo: achado.termo, aproximado: achado.aproximado, pontos: [...achado.pontos, doModulo ? 1 : 0] });
  }
  candidatos.sort((a, b) => compara(b.pontos, a.pontos));
  const tipos = new Set(candidatos.map((c) => metadados(c.procedimento).tipo));
  const conflito = tipos.size > 1;
  if (conflito) {
    const pop = candidatos.findIndex((c) => metadados(c.procedimento).tipo === "pop");
    if (pop > 0) candidatos.unshift(...candidatos.splice(pop, 1));
  }
  return { candidatos: candidatos.slice(0, 3), bloqueados, conflito };
}

/** O procedimento que o código escolhe (o primeiro candidato), ou null. */
export function escolherProcedimento(
  texto: string,
  servico: Pick<Servico, "id" | "grupo"> | null,
  procedimentos: Procedimento[],
  perfil: Perfil | null,
  jaTentados: string[] = [],
  contextoDados: ContextoDados = "real",
): ProcedimentoEscolhido | null {
  const [melhor] = recuperar(texto, servico, procedimentos, { perfil, contextoDados }, jaTentados).candidatos;
  return melhor ? { procedimento: melhor.procedimento, termo: melhor.termo, aproximado: melhor.aproximado } : null;
}

/** Classificação da informação do procedimento, pelo público: externo = pública; servidor = interna; só STI = restrita. */
export function classificacaoDoProcedimento(p: Procedimento): Classificacao {
  if (p.publico.includes("externo") || metadados(p).publicoGeral) return "publica";
  if (p.publico.includes("servidor")) return "interna";
  return "restrita_sti";
}

/** Texto do procedimento que pode chegar ao modelo (para os detectores e para a verificação de consistência). */
export const textoDoProcedimento = (p: Pick<Procedimento, "titulo" | "passos" | "fonte">) => [p.titulo, p.fonte, ...p.passos].join("\n");

/**
 * O conteúdo tem instrução suspeita (injeção indireta) ou orientação perigosa (base contaminada)? Então não vai ao
 * modelo (só exibição literal) e vira evento para a STI revisar a base. A exibição literal continua: o conteúdo é
 * oficial e cadastrado pela STI; a curadoria com aprovação (Sprint 27) é a proteção contra contaminação.
 */
export function suspeitaNoConhecimento(p: Procedimento): "injecao" | "perigo" | null {
  const t = textoDoProcedimento(p);
  if (detectarInjecao(t)) return "injecao";
  if (orientacaoPerigosa(t)) return "perigo";
  return null;
}
export const conhecimentoSuspeito = (p: Procedimento) => suspeitaNoConhecimento(p) !== null;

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
