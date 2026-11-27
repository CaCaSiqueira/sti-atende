// Apoio dos testes de fluxo da auditoria do RAG (Sprint 23).
//
// O que é real: TODO o código de servidor do atendimento (src/lib/atendimento.ts e os módulos que ele usa), rodando em
// modo memória (sem Supabase), com os dados fictícios deste arquivo.
// O que é substituído: só a resposta do Gemini. As chamadas que o app faz ao Gemini são capturadas aqui (endereço e
// corpo completos) e respondidas com um JSON fixo, para ver EXATAMENTE o que o app envia ao modelo.
import { auditoriaDaConversa } from "../../src/lib/conversas.ts";
import { executarAcao, processarMensagem } from "../../src/lib/atendimento.ts";
import { gravarProcedimento } from "../../src/lib/conhecimento-repo.ts";
import type { Procedimento } from "../../src/lib/conhecimento.ts";
import type { RespostaAgente } from "../../src/lib/conversa.ts";
import type { Perfil, Usuario } from "../../src/lib/perfil.ts";

export interface ChamadaGemini {
  url: string;
  corpo: { model?: string; system_instruction?: string; input?: unknown; response_format?: unknown; store?: boolean };
  texto: string;
}

type Global = typeof globalThis & {
  __stiAtendeProcedimentos?: Procedimento[];
  __stiAtendeCacheProcedimentos?: unknown;
  __stiAtendeAtendimentos?: unknown[];
  __stiAtendeConversas?: { conversas: Map<string, unknown>; auditoria: unknown[] };
  // Sprint 24
  __stiAtendeVersoesProcedimentos?: unknown[];
  __stiAtendeEventosIa?: unknown[];
  __stiAtendeRastrosRag?: unknown[];
  __stiAtendeBloqueioIa?: unknown;
  __stiAtendeCacheBloqueioIa?: unknown;
};
const g = globalThis as Global;

/** Volta a memória do app ao estado inicial: base de conhecimento vazia, sem conversas, sem atendimentos. */
export function zerarMemoria(): void {
  g.__stiAtendeProcedimentos = [];
  g.__stiAtendeCacheProcedimentos = null;
  g.__stiAtendeAtendimentos = [];
  g.__stiAtendeConversas?.conversas.clear();
  if (g.__stiAtendeConversas) g.__stiAtendeConversas.auditoria.length = 0;
  g.__stiAtendeVersoesProcedimentos = [];
  g.__stiAtendeEventosIa = [];
  g.__stiAtendeRastrosRag = [];
  g.__stiAtendeBloqueioIa = undefined;
  g.__stiAtendeCacheBloqueioIa = null;
}

// ---------- Gemini: captura do que o app envia ----------
const fetchOriginal = globalThis.fetch;
let chamadas: ChamadaGemini[] = [];
let respostaDoModelo: Record<string, unknown> = {};

/**
 * Liga a "IA" (chave fictícia) e captura as chamadas ao Gemini. `resposta` é o JSON que o modelo "devolve"
 * (servem às duas chamadas do app: análise da mensagem e "Entendi assim").
 */
export function ligarIaCapturada(resposta: Record<string, unknown>): ChamadaGemini[] {
  process.env.GEMINI_API_KEY = "chave-ficticia-de-teste";
  chamadas = [];
  respostaDoModelo = resposta;
  globalThis.fetch = async (entrada: string | URL | Request, init?: RequestInit) => {
    const url = typeof entrada === "string" || entrada instanceof URL ? String(entrada) : entrada.url;
    if (!url.includes("googleapis.com")) return fetchOriginal(entrada, init);
    const texto = init?.body ? String(init.body) : await (entrada as Request).clone().text();
    chamadas.push({ url: url.replace(/key=[^&]+/, "key=***"), corpo: JSON.parse(texto || "{}"), texto });
    const corpo = { id: `interacao-${chamadas.length}`, status: "completed", steps: [{ type: "model_output", content: [{ type: "text", text: JSON.stringify(respostaDoModelo) }] }] };
    return new Response(JSON.stringify(corpo), { status: 200, headers: { "content-type": "application/json" } });
  };
  return chamadas;
}

/**
 * "IA" ligada, mas o provedor falha: `status` HTTP (ex.: 503) ou "tempo" (o fetch é abortado por tempo esgotado).
 * As chamadas continuam capturadas.
 */
export function falharIa(falha: number | "tempo"): ChamadaGemini[] {
  process.env.GEMINI_API_KEY = "chave-ficticia-de-teste";
  chamadas = [];
  globalThis.fetch = async (entrada: string | URL | Request, init?: RequestInit) => {
    const url = typeof entrada === "string" || entrada instanceof URL ? String(entrada) : entrada.url;
    if (!url.includes("googleapis.com")) return fetchOriginal(entrada, init);
    const texto = init?.body ? String(init.body) : await (entrada as Request).clone().text();
    chamadas.push({ url: url.replace(/key=[^&]+/, "key=***"), corpo: JSON.parse(texto || "{}"), texto });
    if (falha === "tempo") throw new DOMException("The operation timed out.", "TimeoutError");
    return new Response(JSON.stringify({ error: { code: falha, message: "indisponível (simulado)" } }), { status: falha, headers: { "content-type": "application/json" } });
  };
  return chamadas;
}

/** Atrasa as respostas do modelo (já ligado por ligarIaCapturada), para simular uma chamada em andamento. */
export function atrasarIa(ms: number): void {
  const anterior = globalThis.fetch;
  globalThis.fetch = async (entrada: string | URL | Request, init?: RequestInit) => {
    const url = typeof entrada === "string" || entrada instanceof URL ? String(entrada) : entrada.url;
    if (url.includes("googleapis.com")) await new Promise((r) => setTimeout(r, ms));
    return anterior(entrada, init);
  };
}

/** IA desligada (sem chave): o app usa as regras locais e não chama o Gemini. */
export function desligarIa(): void {
  delete process.env.GEMINI_API_KEY;
  globalThis.fetch = fetchOriginal;
  chamadas = [];
}

export const chamadasGemini = (): ChamadaGemini[] => chamadas;

// ---------- Dados fictícios ----------
export const usuario = (perfil: Perfil): Usuario => ({ id: `u-ficticio-${perfil}`, nome: `Pessoa fictícia (${perfil})`, email: `${perfil}@example.com`, perfil });

/**
 * Procedimentos FICTÍCIOS (fontes "POP FICTÍCIO"): não são procedimentos reais da SEMA. São POPs com envio externo
 * permitido (Sprint 24) e classificação "não informado", compatível com o atendimento das contas de teste (reais).
 */
export const PROCEDIMENTOS: Omit<Procedimento, "id">[] = [
  {
    servicoId: "simlam",
    titulo: "Tela branca ao abrir processo no SIMLAM (fictício)",
    gatilhos: ["tela branca", "pagina em branco"],
    passos: ["Feche todas as abas do SIMLAM.", "Limpe o cache do navegador (Ctrl+Shift+Del).", "Abra o processo de novo."],
    fonte: "POP FICTÍCIO 101",
    tipo: "pop",
    envioExternoPermitido: true,
    publico: ["externo", "servidor", "sti"],
    ativo: true,
  },
  {
    servicoId: "sisflora",
    titulo: "Senha expirada no SISFLORA (fictício)",
    gatilhos: ["senha expirada", "senha vencida"],
    passos: ["Acesse a opção Esqueci a senha.", "Siga o link enviado ao e-mail cadastrado."],
    fonte: "POP FICTÍCIO 202",
    tipo: "pop",
    envioExternoPermitido: true,
    publico: ["externo", "servidor", "sti"],
    ativo: true,
  },
  {
    servicoId: "simlam",
    titulo: "Erro interno 500 no SIMLAM: só equipe (fictício)",
    gatilhos: ["erro 500", "erro interno"],
    passos: ["Verificar o serviço de filas no servidor de aplicação (procedimento interno)."],
    fonte: "POP FICTÍCIO 303 (uso interno)",
    tipo: "pop",
    envioExternoPermitido: true,
    publico: ["servidor", "sti"],
    ativo: true,
  },
];

/** As três contas fictícias dos testes passam a ser contas de demonstração (pelo identificador, como em produção). */
export const CONTAS_DEMONSTRACAO = "u-ficticio-externo,u-ficticio-servidor,u-ficticio-sti";
export function comoDemonstracao(): void {
  process.env.IA_CONTAS_DEMONSTRACAO = CONTAS_DEMONSTRACAO;
}
/** Conhecimento sintético controlado: o único que pode ir a um provedor externo (política 1.1). */
export const sintetico = <T extends Omit<Procedimento, "id">>(p: T): T => ({ ...p, classificacaoDado: "sintetico" });

export async function cadastrar(lista: Omit<Procedimento, "id">[] = PROCEDIMENTOS): Promise<Procedimento[]> {
  const salvos: Procedimento[] = [];
  for (const p of lista) {
    const r = await gravarProcedimento(structuredClone(p), null);
    if (r.ok) salvos.push(r.procedimento);
  }
  return salvos;
}

type IdAcao = Parameters<typeof executarAcao>[2];

/** Envia a mensagem e, se o agente perguntar pela mensagem de erro, responde "Não aparece mensagem". */
export async function conversar(quem: Usuario | null, mensagem: string): Promise<RespostaAgente> {
  const r = await processarMensagem(quem, undefined, mensagem);
  if (!r.ok) throw new Error(`Atendimento recusou: ${r.erro}`);
  if (r.resposta.acoes.some((a) => a.id === "sem_mensagem_erro")) return acionar(quem, r.resposta.conversaId, "sem_mensagem_erro");
  return r.resposta;
}

export async function acionar(quem: Usuario | null, conversaId: string, id: IdAcao): Promise<RespostaAgente> {
  const r = await executarAcao(quem, conversaId, id);
  if (!r.ok) throw new Error(`Ação recusada: ${r.erro}`);
  return r.resposta;
}

export const auditoria = (conversaId: string) => auditoriaDaConversa(conversaId);

/** Algum trecho do procedimento (título, passos ou fonte) aparece no texto? */
export const contemProcedimento = (texto: string, p: Omit<Procedimento, "id">) => [p.titulo, p.fonte, ...p.passos].some((t) => texto.includes(t));
