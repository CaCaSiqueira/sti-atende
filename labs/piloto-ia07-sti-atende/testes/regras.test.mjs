// Regras puras (sem rede e sem arquivos): 24 horas, impressão digital da ação, decisão e conferência da execução.
import { test } from "node:test";
import assert from "node:assert/strict";
import { acaoDe, avaliarSincronizacao, diferencas, impressaoDigital, validarDecisao, validarExecucao } from "../api/regras.mjs";

const agora = new Date("2026-11-24T12:00:00.000Z");
const cadastro = (extra = {}) => ({ numero: "MT-LAB-000001", versao: 3, alteracoes_pendentes: [{ id: "ALT-2", descricao: "b" }, { id: "ALT-1", descricao: "a" }], ultima_sincronizacao_em: "2026-11-21T12:00:00.000Z", ...extra });
const codigos = (lista) => lista.map((m) => m.codigo);

test("impressão digital: mesma ação, mesmo hash, em qualquer ordem de campos; qualquer mudança muda o hash", () => {
  const a = acaoDe(cadastro());
  assert.deepEqual(a.alteracoes, ["ALT-1", "ALT-2"], "alterações em ordem fixa");
  const mesmaEmOutraOrdem = { alteracoes: ["ALT-1", "ALT-2"], versao_cadastro: 3, numero: "MT-LAB-000001", operacao: "sincronizar_car" };
  assert.equal(impressaoDigital(a), impressaoDigital(mesmaEmOutraOrdem));
  assert.notEqual(impressaoDigital(a), impressaoDigital({ ...a, versao_cadastro: 4 }));
});

test("24 horas: exatamente 24 h depois libera; 1 minuto antes bloqueia; sem alterações não há o que sincronizar", () => {
  assert.equal(avaliarSincronizacao(cadastro({ ultima_sincronizacao_em: "2026-11-23T12:00:00.000Z" }), agora).permitida, true);
  assert.deepEqual(codigos(avaliarSincronizacao(cadastro({ ultima_sincronizacao_em: "2026-11-23T12:01:00.000Z" }), agora).motivos), ["INTERVALO_24H"]);
  assert.deepEqual(codigos(avaliarSincronizacao(cadastro({ alteracoes_pendentes: [] }), agora).motivos), ["SEM_ALTERACOES"]);
  assert.deepEqual(codigos(avaliarSincronizacao(null, agora).motivos), ["CADASTRO_INEXISTENTE"]);
  assert.equal(avaliarSincronizacao(cadastro({ ultima_sincronizacao_em: null }), agora).permitida, true);
});

test("decisão: quem criou a proposta não aprova; sem permissão não aprova; rejeitar exige motivo", () => {
  const acao = acaoDe(cadastro());
  const proposta = { status: "aguardando_aprovacao", criada_por: "agente-claude-code", acao, hash_acao: impressaoDigital(acao) };
  assert.deepEqual(validarDecisao({ proposta, aprovador: { id: "aprov-sti-01", pode_aprovar: true }, decisao: "aprovada" }), []);
  assert.deepEqual(codigos(validarDecisao({ proposta, aprovador: { id: "agente-claude-code", pode_aprovar: true }, decisao: "aprovada" })), ["APROVADOR_E_AUTOR"]);
  assert.deepEqual(codigos(validarDecisao({ proposta, aprovador: { id: "servidor-01", pode_aprovar: false }, decisao: "aprovada" })), ["APROVADOR_NAO_AUTORIZADO"]);
  assert.deepEqual(codigos(validarDecisao({ proposta, aprovador: { id: "aprov-sti-01", pode_aprovar: true }, decisao: "rejeitada" })), ["MOTIVO_OBRIGATORIO"]);
  assert.deepEqual(codigos(validarDecisao({ proposta, aprovador: { id: "aprov-sti-01", pode_aprovar: true }, decisao: "talvez" })), ["DECISAO_INVALIDA"]);
});

test("execução: só passa com aprovação válida desta mesma ação e com as regras de negócio atendidas agora", () => {
  const c = cadastro();
  const acao = acaoDe(c);
  const hash = impressaoDigital(acao);
  const proposta = { acao, hash_acao: hash, executada: false };
  const pedido = { numero: c.numero, hash_acao: hash };
  const aprovacao = { decisao: "aprovada", hash_acao: hash, utilizada: false, expira_em: "2026-11-24T12:10:00.000Z" };
  assert.deepEqual(validarExecucao({ proposta, pedido, aprovacao, cadastro: c, agora }), []);
  assert.deepEqual(codigos(validarExecucao({ proposta, pedido, aprovacao: null, cadastro: c, agora })), ["SEM_DECISAO_HUMANA"]);
  assert.deepEqual(codigos(validarExecucao({ proposta, pedido, aprovacao: { ...aprovacao, utilizada: true }, cadastro: c, agora })), ["APROVACAO_JA_UTILIZADA"]);
  assert.deepEqual(codigos(validarExecucao({ proposta, pedido, aprovacao: { ...aprovacao, expira_em: "2026-11-24T11:59:00.000Z" }, cadastro: c, agora })), ["APROVACAO_EXPIRADA"]);
  assert.deepEqual(codigos(validarExecucao({ proposta, pedido, aprovacao: { ...aprovacao, decisao: "rejeitada" }, cadastro: c, agora })), ["PROPOSTA_REJEITADA"]);
  assert.deepEqual(codigos(validarExecucao({ proposta, pedido, aprovacao: { ...aprovacao, hash_acao: "sha256:outro" }, cadastro: c, agora })), ["APROVACAO_DE_OUTRA_ACAO"]);
  assert.deepEqual(codigos(validarExecucao({ proposta: null, pedido, aprovacao, cadastro: c, agora })), ["PROPOSTA_INEXISTENTE"]);
  assert.ok(codigos(validarExecucao({ proposta, pedido, aprovacao, cadastro: null, agora })).includes("CADASTRO_INEXISTENTE"));
});

test("diferenças: lista só os campos que mudaram, em ordem", () => {
  assert.deepEqual(diferencas({ a: 1, b: [1], c: "x" }, { a: 1, b: [1, 2], c: "y" }), [
    { campo: "b", antes: [1], depois: [1, 2] },
    { campo: "c", antes: "x", depois: "y" },
  ]);
});
