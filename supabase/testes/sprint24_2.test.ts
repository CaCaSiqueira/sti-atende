// Migração da Sprint 24.2 (auditoria AppSec, achado A-10): eventos de segurança da aplicação.
// Banco Postgres local (integração). Nada aqui toca o Supabase de produção nem o de homologação. Dados FICTÍCIOS.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type pg from "pg";
import { SEM_BANCO, criarBancoDeTeste, type BancoDeTeste } from "./banco.ts";

let banco: BancoDeTeste;
let c: pg.Client;
const CONTA = "33333333-3333-4333-8333-333333333333";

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

test("o servidor grava e lê eventos de segurança sem dado pessoal", { skip: SEM_BANCO }, async () => {
  await c.query(
    `insert into public.eventos_seguranca_app (tipo, usuario_id, perfil, rota, metodo, ip_hash, detalhe) values
       ('login_falha', null, null, '/api/auth/login', 'POST', 'a1b2c3d4e5f60718', '{}'),
       ('acesso_negado', $1, 'externo', '/api/chamados/INC-0492', 'PATCH', 'a1b2c3d4e5f60718', '{"motivo":"nao_e_dono"}')`,
    [CONTA],
  );
  const { rows } = await c.query(`select tipo, perfil from public.eventos_seguranca_app order by id`);
  assert.deepEqual(rows, [{ tipo: "login_falha", perfil: null }, { tipo: "acesso_negado", perfil: "externo" }]);
});

test("tipo, perfil, método e IP fora do formato são recusados", { skip: SEM_BANCO }, async () => {
  await assert.rejects(c.query(`insert into public.eventos_seguranca_app (tipo) values ('qualquer')`), /check/);
  await assert.rejects(c.query(`insert into public.eventos_seguranca_app (tipo, perfil) values ('logout', 'gestor')`), /check/);
  await assert.rejects(c.query(`insert into public.eventos_seguranca_app (tipo, metodo) values ('logout', 'TRACE')`), /check/);
  await assert.rejects(c.query(`insert into public.eventos_seguranca_app (tipo, ip_hash) values ('logout', '192.168.0.1')`), /check/, "IP em claro não entra");
  await assert.rejects(c.query(`insert into public.eventos_seguranca_app (tipo, detalhe) values ('logout', '[1,2]')`), /check/);
});

test("registro íntegro: não pode ser alterado; os vencidos podem ser apagados (retenção)", { skip: SEM_BANCO }, async () => {
  await assert.rejects(c.query(`update public.eventos_seguranca_app set tipo = 'logout'`), /não pode ser alterado/);
  await c.query(`insert into public.eventos_seguranca_app (criado_em, tipo) values (now() - interval '100 days', 'logout')`);
  const r = await c.query(`delete from public.eventos_seguranca_app where criado_em < now() - interval '90 days'`);
  assert.equal(r.rowCount, 1);
});

test("retenção de 90 dias no parâmetro", { skip: SEM_BANCO }, async () => {
  const { rows } = await c.query(`select valor from public.parametros where chave = 'retencao_eventos_app'`);
  assert.deepEqual(rows[0]?.valor, { dias: 90 });
});

test("o navegador (anon e authenticated) não tem nenhum privilégio na tabela", { skip: SEM_BANCO }, async () => {
  for (const papel of ["anon", "authenticated"]) {
    await c.query("begin");
    try {
      await c.query(`set local role ${papel}`);
      await assert.rejects(c.query(`select * from public.eventos_seguranca_app`), /permission denied/, papel);
    } finally {
      await c.query("rollback");
    }
    await c.query("begin");
    try {
      await c.query(`set local role ${papel}`);
      await assert.rejects(c.query(`insert into public.eventos_seguranca_app (tipo) values ('logout')`), /permission denied/, papel);
    } finally {
      await c.query("rollback");
    }
  }
});
