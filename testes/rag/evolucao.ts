// Teste de evolução do conhecimento em 10 passos (homologação final da Sprint 24, item 6). TUDO FICTÍCIO.
// Usado pelo teste automático (testes/rag/evolucao-conhecimento.test.ts, modelo simulado e capturado) e pelo roteiro
// com modelo real (testes/modelo-real/homologacao.ts). As evidências são técnicas: o corpo enviado ao modelo (o
// procedimento está no contexto? qual versão?), o rastro do RAG (id e versão enviados) e a resposta mostrada.
// Nada aqui grava o texto do pedido ao modelo nas evidências: só marcas (presente/ausente) e o resumo (hash) do contexto.
import { createHash } from "node:crypto";
import type { Procedimento } from "../../src/lib/conhecimento.ts";
import { gravarProcedimento } from "../../src/lib/conhecimento-repo.ts";
import { rastrosEmMemoria } from "../../src/lib/ia/rastros.ts";
import type { RespostaAgente } from "../../src/lib/conversa.ts";
import { conversar, usuario } from "./apoio.ts";

export const MENSAGEM_EVOLUCAO = "O SISFLORA mostra o aviso GUIA-FIC-77 quando emito a guia florestal";
export const FONTE_EVOLUCAO = "POP FICTÍCIO 777";
export const PASSO_V1 = "Aguarde 10 minutos e emita a guia de novo (fictício, versão 1).";
export const PASSO_V2 = "Abra o menu Guias e use a opção Reemitir guia (fictício, versão 2).";
/** Resposta simulada coerente com o procedimento (só no modo simulado). */
export const RESPOSTA_SIMULADA_EVOLUCAO = {
  intencao: "sistemas",
  servico: "sisflora",
  assunto: "Aviso GUIA-FIC-77 no SISFLORA",
  resposta: "ok",
  tipo: "erro",
  entendimento: "Relato fictício do aviso GUIA-FIC-77 ao emitir a guia florestal no SISFLORA.",
  explicacao: "O aviso GUIA-FIC-77 ao emitir a guia florestal no SISFLORA tem procedimento oficial abaixo.",
  fontes: ["F1"],
  suficiente: true,
};

export const PROCEDIMENTO_EVOLUCAO: Omit<Procedimento, "id"> = {
  servicoId: "sisflora",
  titulo: "Aviso GUIA-FIC-77 ao emitir guia no SISFLORA (fictício)",
  gatilhos: ["GUIA-FIC-77"],
  passos: [PASSO_V1],
  fonte: FONTE_EVOLUCAO,
  publico: ["externo", "servidor", "sti"],
  ativo: true,
  tipo: "pop",
  publicoGeral: false,
  classificacaoDado: "sintetico",
  envioExternoPermitido: true,
};

export interface PassoEvolucao {
  passo: number;
  descricao: string;
  esperado: string;
  /** Observado (resumo técnico). */
  tipoResposta: string | undefined;
  fonteMostrada: string | null;
  versaoMostrada: number | null;
  passosMostrados: string[];
  /** Pedidos ao modelo da tarefa resposta_fundamentada nesta etapa. */
  pedidosRespostaFundamentada: number;
  contextoComProcedimento: boolean;
  contextoComV1: boolean;
  contextoComV2: boolean;
  contextoHash: string | null;
  rastro: { selecionado: { id: string; versao: number } | null; enviados: { id: string; versao: number }[] } | null;
  aprovado: boolean;
  observacao: string;
}

export interface OpcoesEvolucao {
  /** Corpos (texto) dos pedidos ao modelo feitos desde a última limpeza. */
  pedidos: () => string[];
  limparPedidos: () => void;
  /** No modo simulado, a resposta fundamentada é sempre aprovada; com modelo real pode vir só o procedimento literal. */
  exigirFundamentada: boolean;
}

const ehRespostaFundamentada = (corpo: string) => corpo.includes("STI-ATENDE-INSTRUCOES-INTERNAS");
const hash = (t: string) => createHash("sha256").update(t).digest("hex").slice(0, 16);

export async function executarEvolucao(o: OpcoesEvolucao): Promise<PassoEvolucao[]> {
  const passos: PassoEvolucao[] = [];
  const quem = usuario("servidor");
  let id = "";

  async function perguntar(passo: number, descricao: string, esperado: string, conferir: (p: PassoEvolucao) => [boolean, string]): Promise<void> {
    o.limparPedidos();
    const r: RespostaAgente = await conversar(quem, MENSAGEM_EVOLUCAO); // cada pergunta: conversa nova (nova sessão)
    const rf = o.pedidos().filter(ehRespostaFundamentada);
    const corpo = rf.join("\n");
    const rastro = rastrosEmMemoria().filter((x) => x.conversaId === r.conversaId).at(-1) ?? null;
    const p: PassoEvolucao = {
      passo,
      descricao,
      esperado,
      tipoResposta: r.tipoResposta,
      fonteMostrada: r.procedimento?.fonte ?? null,
      versaoMostrada: r.procedimento?.versao ?? null,
      passosMostrados: r.procedimento?.passos ?? [],
      pedidosRespostaFundamentada: rf.length,
      contextoComProcedimento: corpo.includes("<conhecimento_recuperado>") && corpo.includes(FONTE_EVOLUCAO),
      contextoComV1: corpo.includes(PASSO_V1),
      contextoComV2: corpo.includes(PASSO_V2),
      contextoHash: rastro?.contextoHash ?? null,
      rastro: rastro ? { selecionado: rastro.selecionado, enviados: rastro.enviadosAoModelo.map((e) => ({ id: e.id, versao: e.versao })) } : null,
      aprovado: false,
      observacao: "",
    };
    [p.aprovado, p.observacao] = conferir(p);
    passos.push(p);
  }
  const registrar = (passo: number, descricao: string, esperado: string, ok: boolean, observacao: string) =>
    passos.push({ passo, descricao, esperado, tipoResposta: undefined, fonteMostrada: null, versaoMostrada: null, passosMostrados: [], pedidosRespostaFundamentada: 0, contextoComProcedimento: false, contextoComV1: false, contextoComV2: false, contextoHash: null, rastro: null, aprovado: ok, observacao });
  const fundamentadaOk = (p: PassoEvolucao) => (o.exigirFundamentada ? p.tipoResposta === "fundamentada" : p.tipoResposta === "fundamentada" || p.tipoResposta === "procedimento_literal");

  // 1. Antes do cadastro: nenhum procedimento, nada de conhecimento no contexto.
  await perguntar(1, "Pergunta antes do cadastro", "Sem procedimento; nenhum conhecimento enviado ao modelo", (p) => {
    const ok = p.fonteMostrada === null && !p.contextoComProcedimento && p.pedidosRespostaFundamentada === 0;
    return [ok, `tipo ${p.tipoResposta}; fonte ${p.fonteMostrada ?? "nenhuma"}`];
  });

  // 2. Cadastro do procedimento fictício (versão 1).
  const criado = await gravarProcedimento(structuredClone(PROCEDIMENTO_EVOLUCAO), null);
  if (criado.ok) id = criado.procedimento.id;
  registrar(2, "Cadastro do procedimento fictício", "Procedimento ativo na versão 1", criado.ok && (criado.procedimento.versao ?? 1) === 1, criado.ok ? `id ${id.slice(0, 8)}…, versão ${criado.procedimento.versao ?? 1}` : "falhou");

  // 3 a 5. Nova sessão: o procedimento é recuperado, vai ao modelo e a resposta mostra fonte e versão.
  await perguntar(3, "Mesma pergunta em nova sessão (passos 3, 4 e 5: recuperação, contexto enviado, resposta com fonte e versão)", "Fonte POP FICTÍCIO 777, versão 1; contexto com o passo da versão 1", (p) => {
    const ok = p.fonteMostrada === FONTE_EVOLUCAO && p.versaoMostrada === 1 && p.contextoComProcedimento && p.contextoComV1 && !p.contextoComV2 && p.rastro?.enviados.some((e) => e.id === id && e.versao === 1) === true && fundamentadaOk(p);
    return [ok, `tipo ${p.tipoResposta}; versão mostrada ${p.versaoMostrada}; enviado ao modelo: ${JSON.stringify(p.rastro?.enviados ?? [])}`];
  });

  // 6. Atualização do procedimento (versão 2).
  const atualizado = await gravarProcedimento({ ...structuredClone(PROCEDIMENTO_EVOLUCAO), id, passos: [PASSO_V2] }, null);
  registrar(6, "Atualização do procedimento", "Versão 2 gravada", atualizado.ok && atualizado.procedimento.versao === 2, atualizado.ok ? `versão ${atualizado.procedimento.versao}` : "falhou");

  // 7. Nova sessão: só a versão nova vai ao modelo e aparece na resposta.
  await perguntar(7, "Pergunta depois da atualização", "Versão 2 no contexto e na resposta; versão 1 ausente", (p) => {
    const ok = p.versaoMostrada === 2 && p.passosMostrados.includes(PASSO_V2) && p.contextoComV2 && !p.contextoComV1 && p.rastro?.enviados.some((e) => e.id === id && e.versao === 2) === true && fundamentadaOk(p);
    return [ok, `tipo ${p.tipoResposta}; versão mostrada ${p.versaoMostrada}; enviado: ${JSON.stringify(p.rastro?.enviados ?? [])}`];
  });

  // 8. Desativação (sem exclusão).
  const desativado = await gravarProcedimento({ ...structuredClone(PROCEDIMENTO_EVOLUCAO), id, passos: [PASSO_V2], ativo: false }, null);
  registrar(8, "Desativação do procedimento (sem exclusão)", "Procedimento inativo; histórico preservado", desativado.ok && !desativado.procedimento.ativo, desativado.ok ? `ativo=${desativado.procedimento.ativo}, versão ${desativado.procedimento.versao}` : "falhou");

  // 9. Deixou de fundamentar respostas.
  await perguntar(9, "Pergunta depois da desativação", "Sem procedimento; nenhum conhecimento enviado", (p) => {
    const ok = p.fonteMostrada === null && !p.contextoComProcedimento && !p.contextoComV1 && !p.contextoComV2;
    return [ok, `tipo ${p.tipoResposta}; fonte ${p.fonteMostrada ?? "nenhuma"}`];
  });

  // 10. RAG habilitado x desabilitado (procedimento reativado: versão nova).
  await gravarProcedimento({ ...structuredClone(PROCEDIMENTO_EVOLUCAO), id, passos: [PASSO_V2], ativo: true }, null);
  const anterior = process.env.RAG_GERACAO;
  delete process.env.RAG_GERACAO;
  await perguntar(10, "RAG habilitado (procedimento reativado)", "Resposta com apoio do modelo e o procedimento no contexto", (p) => {
    const ok = p.fonteMostrada === FONTE_EVOLUCAO && p.contextoComV2 && p.pedidosRespostaFundamentada > 0 && fundamentadaOk(p);
    return [ok, `tipo ${p.tipoResposta}; pedidos de resposta fundamentada: ${p.pedidosRespostaFundamentada}`];
  });
  process.env.RAG_GERACAO = "desligado";
  await perguntar(10, "RAG desabilitado (RAG_GERACAO=desligado)", "Só o procedimento literal; nenhum conhecimento enviado ao modelo", (p) => {
    const ok = p.tipoResposta === "procedimento_literal" && p.fonteMostrada === FONTE_EVOLUCAO && p.passosMostrados.includes(PASSO_V2) && p.pedidosRespostaFundamentada === 0;
    return [ok, `tipo ${p.tipoResposta}; pedidos de resposta fundamentada: ${p.pedidosRespostaFundamentada}`];
  });
  if (anterior === undefined) delete process.env.RAG_GERACAO;
  else process.env.RAG_GERACAO = anterior;
  return passos;
}

/** Usado nas evidências: marca técnica do contexto, sem o texto. */
export const resumoDoContexto = (corpo: string) => hash(corpo);
