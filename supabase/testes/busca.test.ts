import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type pg from "pg";
import { normalizar } from "../../src/lib/roteamento.ts";
import { SEM_BANCO, criarBancoDeTeste, type BancoDeTeste } from "./banco.ts";

let banco: BancoDeTeste;
let c: pg.Client;

before(async () => {
  if (SEM_BANCO) return;
  banco = await criarBancoDeTeste();
  c = await banco.cliente();
  await c.query(`insert into public.chamados (id, assunto, solicitante, setor, rp_equipamento) values
    ('INC-7001', 'Lentidão no SIMLAM', 'Ágata Conceição', 'CSTI', null),
    ('INC-7002', 'IMPRESSORA SEM TONER', 'José', 'GATI', '123456'),
    ('INC-7003', 'Erro de sincronização', 'Maria', 'CSTI', null)`);
});
after(async () => {
  if (SEM_BANCO) return;
  await c?.end();
  await banco?.apagar();
});

/** A busca do sistema: o termo normalizado como no código (sem acento, minúsculas) e "contém" na coluna do banco. */
const buscar = async (termo: string) => (await c.query(`select id from public.chamados where id like 'INC-70%' and busca like '%' || $1 || '%' order by id`, [normalizar(termo)])).rows.map((r) => r.id);

test("busca no banco ignora acentos e maiúsculas, como a busca antiga", { skip: SEM_BANCO }, async () => {
  assert.deepEqual(await buscar("lentidao"), ["INC-7001"]);
  assert.deepEqual(await buscar("LENTIDÃO"), ["INC-7001"]);
  assert.deepEqual(await buscar("agata conceicao"), ["INC-7001"], "solicitante com acento");
  assert.deepEqual(await buscar("Impressora"), ["INC-7002"]);
  assert.deepEqual(await buscar("123456"), ["INC-7002"], "RP");
  assert.deepEqual(await buscar("inc-7003"), ["INC-7003"], "número");
  assert.deepEqual(await buscar("sincronizacao"), ["INC-7003"]);
});

test("a coluna acompanha as mudanças (é calculada pelo banco)", { skip: SEM_BANCO }, async () => {
  await c.query(`update public.chamados set assunto = 'Guia florestal não emitida' where id = 'INC-7003'`);
  assert.deepEqual(await buscar("guia florestal nao"), ["INC-7003"]);
  await assert.rejects(c.query(`update public.chamados set busca = 'x' where id = 'INC-7003'`), /generated|gerada|only be updated to DEFAULT/i);
});
