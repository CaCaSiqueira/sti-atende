// Achado A-04 (Sprint 24.2): duração máxima e inatividade da sessão.
import { test } from "node:test";
import assert from "node:assert/strict";
import { nomeCookie, regrasSessao, situacaoSessao } from "./sessao.ts";

const H = 3_600_000;
const agora = Date.parse("2026-11-27T20:00:00Z");
const regras = regrasSessao({});

test("padrão aprovado: 8 horas de duração máxima e 1 hora sem uso", () => {
  assert.deepEqual(regras, { maxMs: 8 * H, inatividadeMs: H });
});

test("configuração do servidor dentro dos limites; valor estranho volta ao padrão", () => {
  assert.deepEqual(regrasSessao({ SESSAO_MAX_HORAS: "4", SESSAO_INATIVIDADE_MIN: "30" }), { maxMs: 4 * H, inatividadeMs: 30 * 60_000 });
  assert.deepEqual(regrasSessao({ SESSAO_MAX_HORAS: "400", SESSAO_INATIVIDADE_MIN: "0" }), regras);
  assert.deepEqual(regrasSessao({ SESSAO_MAX_HORAS: "abc" }), regras);
});

test("sessão dentro dos limites é válida", () => {
  assert.equal(situacaoSessao({ agora, ultimoLogin: new Date(agora - 2 * H).toISOString(), ultimaAtividade: String(agora - 10 * 60_000), regras }), "valida");
  assert.equal(situacaoSessao({ agora, ultimoLogin: new Date(agora - 2 * H).toISOString(), ultimaAtividade: null, regras }), "valida", "sem cookie de atividade, vale a duração");
});

test("passou de 8 horas desde o login: expirada, mesmo com uso recente", () => {
  assert.equal(situacaoSessao({ agora, ultimoLogin: new Date(agora - 8 * H - 1).toISOString(), ultimaAtividade: String(agora - 1000), regras }), "expirada_duracao");
});

test("mais de 1 hora sem uso: expirada", () => {
  assert.equal(situacaoSessao({ agora, ultimoLogin: new Date(agora - 3 * H).toISOString(), ultimaAtividade: String(agora - H - 1), regras }), "expirada_inatividade");
});

test("falha fechada: hora do login ausente ou ilegível conta como expirada", () => {
  assert.equal(situacaoSessao({ agora, ultimoLogin: null, ultimaAtividade: String(agora), regras }), "expirada_duracao");
  assert.equal(situacaoSessao({ agora, ultimoLogin: "não é data", ultimaAtividade: String(agora), regras }), "expirada_duracao");
});

test("A-09: prefixo __Host- só em produção (exige HTTPS)", () => {
  assert.equal(nomeCookie("sti-sessao", true), "__Host-sti-sessao");
  assert.equal(nomeCookie("sti-sessao", false), "sti-sessao");
});

test("A-04: a validade do cookie é limitada a 8 h ao gravar; a remoção (0) não muda", async () => {
  const { limitarValidade } = await import("./sessao.ts");
  assert.equal(limitarValidade({ maxAge: 400 * 86400 })?.maxAge, 8 * 3600);
  assert.equal(limitarValidade({ maxAge: 3600 })?.maxAge, 3600);
  assert.equal(limitarValidade({ maxAge: 0 })?.maxAge, 0);
  assert.equal(limitarValidade(undefined), undefined);
});
