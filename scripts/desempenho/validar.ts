// Confere carga.sql e remover.sql num PostgreSQL local com todas as migrações (nada toca produção).
// Uso: BANCO_TESTE_URL=postgres://usuario@localhost:5432/postgres node scripts/desempenho/validar.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { criarBancoDeTeste } from "../../supabase/testes/banco.ts";

const ler = (f: string) => readFileSync(join(import.meta.dirname, f), "utf8");
const banco = await criarBancoDeTeste();
const c = await banco.cliente();
try {
  await c.query(`insert into auth.users (id) values ('b8b74a11-3c0e-4695-b026-4c019068a20d'), ('f1820b02-991d-4afd-a4fb-f29daf81b33c'), ('d53d23a2-43dd-4cbb-81fb-21e620b8eb09')`);
  const antes = (await c.query(`select count(*)::int n from public.chamados`)).rows[0].n;
  const t0 = performance.now();
  await c.query(ler("carga.sql"));
  const r = (await c.query(`select (select count(*) from public.chamados where id like 'PERF-%')::int chamados, (select count(*) from public.chamado_eventos e join public.chamados ch on ch.id = e.chamado_id where ch.id like 'PERF-%')::int eventos,
     (select count(*) from public.atendimentos where id::text like '00000000-0000-4000-b000-%')::int atendimentos,
     (select count(*) from public.chamados where id like 'PERF-%' and busca like '%teste de desempenho%')::int com_busca,
     (select min(aberto_em)::date from public.chamados where id like 'PERF-%') primeiro`)).rows[0];
  console.log(`carga em ${Math.round(performance.now() - t0)} ms:`, r);
  assert.equal(r.chamados, 5000);
  assert.equal(r.atendimentos, 5000);
  assert.equal(r.com_busca, 5000, "a coluna de busca é calculada para todos");
  await c.query(ler("remover.sql"));
  const depois = (await c.query(`select (select count(*) from public.chamados)::int n, (select count(*) from public.atendimentos)::int a, (select count(*) from public.chamado_eventos e where e.chamado_id like 'PERF-%')::int ev`)).rows[0];
  assert.deepEqual(depois, { n: antes, a: 0, ev: 0 });
  console.log("✔ remover.sql apaga só o teste de desempenho");
} finally {
  await c.end();
  await banco.apagar();
}
