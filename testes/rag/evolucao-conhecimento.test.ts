// Evolução do conhecimento em 10 passos (homologação final da Sprint 24, item 6), com o modelo SIMULADO e capturado.
// Prova o que o código envia ao modelo em cada etapa (cadastro, atualização, desativação, RAG ligado e desligado).
// A mesma sequência roda com o modelo real em testes/modelo-real/homologacao.ts (MODELO_REAL=sim).
import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { chamadasGemini, comoDemonstracao, ligarIaCapturada, zerarMemoria } from "./apoio.ts";
import { executarEvolucao, RESPOSTA_SIMULADA_EVOLUCAO } from "./evolucao.ts";

beforeEach(() => {
  zerarMemoria();
  comoDemonstracao();
  delete process.env.IA_AMBIENTE;
  delete process.env.RAG_GERACAO;
});
afterEach(() => {
  delete process.env.IA_CONTAS_DEMONSTRACAO;
  delete process.env.RAG_GERACAO;
});

test("evolução do conhecimento: os 10 passos aprovados, com evidência do contexto enviado em cada um", async () => {
  ligarIaCapturada(RESPOSTA_SIMULADA_EVOLUCAO);
  let inicio = 0;
  const passos = await executarEvolucao({
    pedidos: () => chamadasGemini().slice(inicio).map((c) => c.texto),
    limparPedidos: () => {
      inicio = chamadasGemini().length;
    },
    exigirFundamentada: true,
  });
  for (const p of passos) assert.ok(p.aprovado, `passo ${p.passo} (${p.descricao}): ${p.observacao}`);
  assert.deepEqual([...new Set(passos.map((p) => p.passo))], [1, 2, 3, 6, 7, 8, 9, 10]);
  const [antes, , v1, , v2, , depois, ligado, desligado] = passos;
  assert.equal(antes.pedidosRespostaFundamentada, 0, "antes do cadastro, nada de conhecimento ao modelo");
  assert.ok(v1.contextoComV1 && !v1.contextoComV2, "versão 1 no contexto");
  assert.ok(v2.contextoComV2 && !v2.contextoComV1, "só a versão 2 no contexto depois da atualização");
  assert.notEqual(v1.contextoHash, v2.contextoHash, "o contexto mudou com a versão");
  assert.equal(depois.fonteMostrada, null, "desativado não fundamenta");
  assert.equal(ligado.tipoResposta, "fundamentada");
  assert.equal(desligado.tipoResposta, "procedimento_literal");
  assert.equal(desligado.pedidosRespostaFundamentada, 0);
});

test("evolução em produção (política 1.2): o procedimento aparece literal e nada vai ao provedor externo", async () => {
  ligarIaCapturada(RESPOSTA_SIMULADA_EVOLUCAO);
  process.env.IA_AMBIENTE = "producao";
  const passos = await executarEvolucao({ pedidos: () => chamadasGemini().map((c) => c.texto), limparPedidos: () => undefined, exigirFundamentada: false });
  assert.equal(chamadasGemini().length, 0);
  assert.equal(passos.find((p) => p.passo === 7)?.versaoMostrada, 2, "a versão nova aparece mesmo sem IA");
  assert.equal(passos.find((p) => p.passo === 9)?.fonteMostrada, null);
});
