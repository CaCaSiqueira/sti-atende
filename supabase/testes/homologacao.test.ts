// Base sintética do ambiente de homologação (scripts/homologacao/base-sintetica.sql): aplica sobre todas as migrações,
// versiona pelo gatilho da Sprint 24 e se recusa a rodar num banco com chamados ou com conhecimento não sintético.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type pg from "pg";
import { SEM_BANCO, criarBancoDeTeste, type BancoDeTeste } from "./banco.ts";
import { BASE_REFERENCIA } from "../../testes/referencia/conjunto-v1.ts";

const SEMENTE = readFileSync(new URL("../../scripts/homologacao/base-sintetica.sql", import.meta.url), "utf8");
let banco: BancoDeTeste;
let c: pg.Client;

before(async () => {
  if (SEM_BANCO) return;
  banco = await criarBancoDeTeste();
  c = await banco.cliente();
});
after(async () => {
  if (SEM_BANCO) return;
  await c?.end();
  await banco?.apagar();
});

test("base sintética: carrega os procedimentos fictícios do conjunto de referência, com versão 1", { skip: SEM_BANCO }, async () => {
  await c.query(SEMENTE);
  const { rows } = await c.query(`select fonte, classificacao_dado, envio_externo_permitido from public.procedimentos order by fonte`);
  assert.equal(rows.length, BASE_REFERENCIA.length);
  assert.deepEqual(rows.map((r) => r.fonte).sort(), BASE_REFERENCIA.map((p) => p.fonte).sort(), "igual ao conjunto de referência");
  assert.ok(rows.every((r) => ["sintetico", "demonstracao"].includes(r.classificacao_dado)), "só conhecimento fictício");
  const v = await c.query(`select count(*)::int as n from public.procedimentos_versoes where versao = 1`);
  assert.equal(v.rows[0].n, BASE_REFERENCIA.length, "o gatilho da Sprint 24 gravou a versão 1 de cada um");
  const ch = await c.query(`select count(*)::int as n from public.chamados`);
  assert.equal(ch.rows[0].n, 0, "os exemplos da migração inicial (com nomes) saem do HML");
});

test("base sintética: recusa banco com conhecimento que não é sintético", { skip: SEM_BANCO }, async () => {
  await c.query(`insert into public.procedimentos (servico_id, titulo, gatilhos, passos, fonte, classificacao_dado) values ('simlam', 'Procedimento real', array['x'], array['y'], 'POP REAL', 'real')`);
  await assert.rejects(c.query(SEMENTE), /não é sintético/);
});

test("base sintética: recusa banco que já tem chamados (proteção contra rodar na produção)", { skip: SEM_BANCO }, async () => {
  await c.query(`insert into public.chamados (id, assunto, setor) values ('INC-HML-1', 'Chamado fictício', 'CSTI')`);
  await assert.rejects(c.query(SEMENTE), /já tem chamados/);
});
