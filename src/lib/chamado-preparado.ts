import type { Prioridade, Setor } from "../types/chamado";
import { prepararTexto } from "./catalogo.ts";
import type { Intencao } from "./roteamento.ts";
import { SETORES } from "./setores.ts";

/**
 * Chamado preparado: antes de abrir, o agente entende o problema pelo texto (sem ler o print) e mostra o
 * resumo para o usuário confirmar. Funções puras: usadas pelo atendimento, pela tela e pelos testes.
 */

export type TipoProblema = "acesso" | "erro" | "lentidao" | "indisponivel" | "duvida" | "equipamento" | "rede" | "outro";

export const TIPOS_PROBLEMA: Record<TipoProblema, string> = {
  acesso: "Acesso (login, senha ou permissão)",
  erro: "Erro ao usar o sistema",
  lentidao: "Lentidão",
  indisponivel: "Fora do ar ou não abre",
  duvida: "Dúvida de uso",
  equipamento: "Equipamento",
  rede: "Internet e rede",
  outro: "Outro",
};

const FRASE: Record<TipoProblema, string> = {
  acesso: "Problema de acesso",
  erro: "Erro ao usar o sistema",
  lentidao: "Lentidão",
  indisponivel: "Sistema fora do ar ou que não abre",
  duvida: "Dúvida sobre como usar",
  equipamento: "Problema no equipamento",
  rede: "Problema de internet ou rede",
  outro: "Problema relatado",
};

/**
 * Tipo do problema pelas palavras do relato (reserva quando a IA não responde). Se nada casar e o usuário
 * escreveu uma mensagem de erro, é "erro ao usar o sistema".
 */
export function tipoPorRegras(texto: string, intencao: Intencao, mensagemErro: string | null = null): TipoProblema {
  if (intencao === "hardware") return "equipamento";
  if (intencao === "infraestrutura") return "rede";
  const t = ` ${prepararTexto(texto)} `;
  const tem = (r: RegExp) => r.test(t);
  if (tem(/ (senha|login|logar|entrar|acesso|acessar|bloquead\w*|permiss\w*|usuario invalido|credencia\w*) /)) return "acesso";
  if (tem(/ (lent\w*|demora\w*|devagar|travando) /)) return "lentidao";
  if (tem(/ (fora do ar|nao abre|nao carrega|indisponivel|caiu|nao funciona|pagina em branco|tela branca) /)) return "indisponivel";
  if (tem(/ (como (faco|faz|eu)|duvida|onde (fica|encontro)|qual o caminho) /)) return "duvida";
  if (tem(/ (erro|falha|mensagem|nao salva|nao consigo (salvar|emitir|enviar|gerar)) /)) return "erro";
  return mensagemErro?.trim() ? "erro" : "outro";
}

/**
 * Mensagem de erro que o usuário escreveu: texto entre aspas ou depois de "erro:" / "mensagem:".
 * Só copia o que está na mensagem (nunca completa nem adivinha).
 */
export function extrairMensagemErro(texto: string): string | null {
  const aspas = texto.match(/["“”«»'‘’]([^"“”«»'‘’]{3,200})["“”«»'‘’]/);
  if (aspas) return aspas[1].trim();
  const depois = texto.match(/(?:erro|mensagem)(?:\s+(?:que\s+aparece|diz|dizendo|aparece))?\s*[:=-]\s*(.{3,200})$/i);
  return depois ? depois[1].trim().replace(/[.\s]+$/, "") : null;
}

/** A mensagem de erro (da IA) só vale se estiver, de fato, no que o usuário escreveu. */
export function mensagemEstaNoTexto(mensagemErro: string, texto: string): boolean {
  const m = prepararTexto(mensagemErro);
  return m.length >= 3 && prepararTexto(texto).includes(m);
}

/** "Entendi assim" pelas regras: tipo, sistema e a mensagem de erro, sem supor causa. */
export function entendimentoPorRegras(tipo: TipoProblema, sistema: string | null, mensagemErro: string | null): string {
  return `${FRASE[tipo]}${sistema ? ` no ${sistema}` : ""}${mensagemErro ? `, com a mensagem “${mensagemErro}”` : ""}.`;
}

export interface ChamadoPreparado {
  assunto: string;
  sistema: { id: string; nome: string } | null;
  /** Relato do usuário e o que ele acrescentou no resumo. */
  descricao: string;
  mensagemErro: string | null;
  entendimento: string;
  tipo: TipoProblema;
  /** O que já foi tentado na conversa (procedimentos oficiais que não resolveram). */
  tentativas: string[];
  setor: Setor;
  equipe: string | null;
  prioridade: Prioridade;
  prazoHoras: number;
  rp: string | null;
}

/** Descrição gravada no chamado, em partes, para a STI ler de uma vez. */
export function descricaoDoChamado(p: ChamadoPreparado): string {
  return [
    `Relato do usuário: ${p.descricao}`,
    p.mensagemErro ? `Mensagem de erro: ${p.mensagemErro}` : null,
    `Entendimento do atendimento: ${p.entendimento} (tipo: ${TIPOS_PROBLEMA[p.tipo]})`,
    p.tentativas.length ? `O que já foi tentado: ${p.tentativas.join("; ")}` : null,
    p.sistema ? `Sistema afetado (catálogo): ${p.sistema.nome}. Responsável: ${SETORES[p.setor].sigla}${p.equipe ? ` · ${p.equipe}` : ""}.` : null,
    "Resumo confirmado pelo usuário no Assistente IA antes da abertura.",
  ]
    .filter(Boolean)
    .join("\n")
    .slice(0, 4000);
}

// Respostas escritas nas etapas do chamado preparado (comparadas sem acento e sem pontuação).
export const RESPOSTA_SEM_MENSAGEM = /^(nao|nada|nenhuma|sem mensagem|nao aparece|nao aparece nada|nao aparece mensagem|nao aparece nenhuma mensagem|nao tem|nao tem mensagem|nenhuma mensagem)$/;
export const RESPOSTA_RESOLVEU = /^(sim|resolveu|sim resolveu|funcionou|deu certo|consegui|ja resolveu|resolvido)$/;
export const RESPOSTA_NAO_RESOLVEU = /^(nao|nao resolveu|nao funcionou|nao deu certo|continua|continua igual|ainda nao|nao consegui)$/;
export const RESPOSTA_CONFIRMA = /^(sim|confirmo|confirmar|pode abrir|pode|ok|isso|correto|abrir|abre|sim pode abrir)$/;
export const RESPOSTA_CANCELA = /^(nao|cancelar|cancela|nao precisa|deixa|deixa pra la|desisto|nao quero)$/;
