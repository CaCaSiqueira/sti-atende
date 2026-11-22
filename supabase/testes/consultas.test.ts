import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type pg from "pg";
import { SEM_BANCO, criarBancoDeTeste, type BancoDeTeste } from "./banco.ts";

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

test("registro das perguntas: começa vazio, sem coluna para o texto da pergunta", { skip: SEM_BANCO }, async () => {
  const { rows } = await c.query(`select count(*)::int n from public.consultas_inteligencia`);
  assert.equal(rows[0].n, 0);
  const colunas = (await c.query(`select column_name from information_schema.columns where table_schema = 'public' and table_name = 'consultas_inteligencia' order by ordinal_position`)).rows.map((r) => r.column_name);
  assert.deepEqual(colunas, ["id", "usuario_id", "origem", "resultado", "interpretacao", "duracao_ms", "criado_em"]);
});

test("registro das perguntas: só origens e resultados da lista; interpretação é um objeto", { skip: SEM_BANCO }, async () => {
  await c.query(`insert into public.consultas_inteligencia (origem, resultado, interpretacao, duracao_ms) values ('ia', 'respondida', '{"medida": "total"}', 1200)`);
  await c.query(`insert into public.consultas_inteligencia (origem, resultado) values ('regras', 'fora_do_escopo')`);
  await assert.rejects(c.query(`insert into public.consultas_inteligencia (origem, resultado) values ('outra', 'respondida')`), /check/);
  await assert.rejects(c.query(`insert into public.consultas_inteligencia (origem, resultado) values ('ia', 'apagada')`), /check/);
  await assert.rejects(c.query(`insert into public.consultas_inteligencia (origem, resultado, interpretacao) values ('ia', 'respondida', '"texto"')`), /check/);
  await assert.rejects(c.query(`insert into public.consultas_inteligencia (origem, resultado, duracao_ms) values ('ia', 'respondida', -1)`), /check/);
});

test("registro das perguntas: RLS ligado e sem políticas (o navegador não lê nada)", { skip: SEM_BANCO }, async () => {
  const { rows } = await c.query(`select relrowsecurity, (select count(*)::int from pg_policies where tablename = 'consultas_inteligencia') politicas from pg_class where relname = 'consultas_inteligencia'`);
  assert.deepEqual(rows[0], { relrowsecurity: true, politicas: 0 });
});
