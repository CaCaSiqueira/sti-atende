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

const inserir = (campos: Record<string, string>) => {
  const base: Record<string, string> = {
    servico_id: "'siga'",
    titulo: "'Usuário bloqueado'",
    gatilhos: "array['usuario bloqueado']",
    passos: "array['Passo 1']",
    fonte: "'POP CSTI nº 1'",
    ...campos,
  };
  return c.query(`insert into public.procedimentos (${Object.keys(base).join(", ")}) values (${Object.values(base).join(", ")}) returning id`);
};

test("a base de conhecimento começa vazia (nada inventado)", { skip: SEM_BANCO }, async () => {
  const { rows } = await c.query("select count(*)::int as n from public.procedimentos");
  assert.equal(rows[0].n, 0);
});

test("procedimento exige serviço do catálogo, gatilho, passo e fonte oficial", { skip: SEM_BANCO }, async () => {
  await inserir({});
  await assert.rejects(inserir({ servico_id: "'nao-existe'" }), /foreign key/);
  await assert.rejects(inserir({ gatilhos: "'{}'::text[]" }), /check/);
  await assert.rejects(inserir({ passos: "'{}'::text[]" }), /check/);
  await assert.rejects(inserir({ fonte: "''" }), /check/);
  await assert.rejects(inserir({ publico: "array['admin']" }), /check/);
});

test("serviço com procedimento não pode ser apagado do catálogo", { skip: SEM_BANCO }, async () => {
  await inserir({ servico_id: "'simlam'" });
  await assert.rejects(c.query("delete from public.catalogo_servicos where id = 'simlam'"), /foreign key/);
});

test("chamado guarda o sistema afetado (serviço do catálogo); chamados antigos ficam sem", { skip: SEM_BANCO }, async () => {
  const { rows } = await c.query("select count(*)::int as n from public.chamados where servico_id is not null");
  assert.equal(rows[0].n, 0, "nenhum chamado antigo ganha sistema por suposição");
  await c.query("update public.chamados set servico_id = 'sisflora' where id = 'INC-0492'");
  await assert.rejects(c.query("update public.chamados set servico_id = 'nao-existe' where id = 'INC-0492'"), /foreign key/);
});
