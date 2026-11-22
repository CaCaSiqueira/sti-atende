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

test("começa vazio: nenhuma categoria e nenhum chamado classificado por suposição", { skip: SEM_BANCO }, async () => {
  const { rows } = await c.query(`select (select count(*) from public.categorias_problema)::int as categorias,
    (select count(*) from public.chamados where categoria_id is not null)::int as classificados,
    (select count(*) from public.classificacoes_chamado)::int as historico`);
  assert.deepEqual(rows[0], { categorias: 0, classificados: 0, historico: 0 });
});

test("categoria exige nome, gatilho e sistema do catálogo (ou nenhum = todos)", { skip: SEM_BANCO }, async () => {
  await c.query(`insert into public.categorias_problema (id, nome, servico_id, gatilhos) values ('sincronizacao-car', 'Sincronização do CAR', 'car', array['nao sincroniza'])`);
  await c.query(`insert into public.categorias_problema (id, nome, gatilhos) values ('acesso-bloqueado', 'Acesso bloqueado', array['usuario bloqueado'])`);
  await assert.rejects(c.query(`insert into public.categorias_problema (id, nome, gatilhos) values ('sem-gatilho', 'Sem gatilho', '{}'::text[])`), /check/);
  await assert.rejects(c.query(`insert into public.categorias_problema (id, nome, servico_id, gatilhos) values ('x-y', 'Inválida', 'inventado', array['a b'])`), /foreign key/);
  await assert.rejects(c.query(`insert into public.categorias_problema (id, nome, gatilhos) values ('Com Espaço', 'Inválida', array['a b'])`), /check/);
});

test("uma categoria atual por chamado, coerente com a situação", { skip: SEM_BANCO }, async () => {
  await c.query(`update public.chamados set categoria_id = 'sincronizacao-car', categoria_situacao = 'sugerida', categoria_origem = 'regras', categoria_confianca = 0.9 where id = 'INC-0492'`);
  await assert.rejects(c.query(`update public.chamados set categoria_id = 'acesso-bloqueado', categoria_situacao = null where id = 'INC-0490'`), /chamados_categoria_coerente/);
  await assert.rejects(c.query(`update public.chamados set categoria_id = null, categoria_situacao = 'validada' where id = 'INC-0490'`), /chamados_categoria_coerente/);
  await assert.rejects(c.query(`update public.chamados set categoria_situacao = 'confirmada' where id = 'INC-0492'`), /check/);
  await assert.rejects(c.query(`update public.chamados set categoria_confianca = 1.5 where id = 'INC-0492'`), /check/);
});

test("histórico guarda sugestão e correção; apagar o chamado apaga o histórico; a categoria em uso não some do chamado sem querer", { skip: SEM_BANCO }, async () => {
  await c.query(`insert into public.classificacoes_chamado (chamado_id, categoria_id, acao, origem, confianca, termo) values ('INC-0492', 'sincronizacao-car', 'sugerida', 'regras', 0.9, 'nao sincroniza')`);
  await c.query(`insert into public.classificacoes_chamado (chamado_id, categoria_id, acao, origem, autor_nome) values ('INC-0492', 'sincronizacao-car', 'validada', 'pessoa', 'STI')`);
  await assert.rejects(c.query(`insert into public.classificacoes_chamado (chamado_id, acao, origem) values ('INC-0492', 'apagada', 'pessoa')`), /check/);
  const { rows } = await c.query(`select acao, origem from public.classificacoes_chamado where chamado_id = 'INC-0492' order by id`);
  assert.deepEqual(rows, [{ acao: "sugerida", origem: "regras" }, { acao: "validada", origem: "pessoa" }]);
});
