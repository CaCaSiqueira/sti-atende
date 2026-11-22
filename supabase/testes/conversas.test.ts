import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { SEM_BANCO, criarBancoDeTeste, criarPool, type BancoDeTeste } from "./banco.ts";

let banco: BancoDeTeste;
let pool: pg.Pool;

before(async () => {
  if (SEM_BANCO) return;
  banco = await criarBancoDeTeste();
  pool = criarPool(banco);
});
after(async () => {
  if (SEM_BANCO) return;
  await pool?.end();
  await banco?.apagar();
});

test("trava contra clique duplo: 10 cliques simultâneos, só 1 passa a conversa para 'processando'", { skip: SEM_BANCO }, async () => {
  const { rows } = await pool.query("insert into public.conversas (perfil, estado) values ('servidor', 'aguardando_rp') returning id");
  const id = rows[0].id;
  // O mesmo update condicional usado por lib/conversas.ts (travarEtapa).
  const tentativas = await Promise.all(
    Array.from({ length: 10 }, () =>
      pool.query("update public.conversas set estado = 'processando' where id = $1 and estado = 'aguardando_rp' returning id", [id]),
    ),
  );
  assert.equal(tentativas.filter((t) => t.rowCount === 1).length, 1);
});

test("auditoria aceita só os eventos previstos e continua se a conversa for apagada", { skip: SEM_BANCO }, async () => {
  const { rows } = await pool.query("insert into public.conversas (perfil) values ('externo') returning id");
  const id = rows[0].id;
  await pool.query("insert into public.auditoria_atendimento (conversa_id, evento, detalhe) values ($1, 'decisao', '{\"acao\":\"abrir_chamado\"}')", [id]);
  await assert.rejects(pool.query("insert into public.auditoria_atendimento (conversa_id, evento) values ($1, 'qualquer')", [id]), /auditoria_atendimento_evento_check/);
  await pool.query("delete from public.conversas where id = $1", [id]);
  const restante = await pool.query("select conversa_id from public.auditoria_atendimento where detalhe->>'acao' = 'abrir_chamado'");
  assert.equal(restante.rows[0].conversa_id, null, "o registro fica, sem o vínculo");
});
