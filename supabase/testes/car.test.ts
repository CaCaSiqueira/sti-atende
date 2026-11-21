import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { SEM_BANCO, criarBancoDeTeste, type BancoDeTeste } from "./banco.ts";

let banco: BancoDeTeste;
let pool: pg.Pool;

before(async () => {
  if (SEM_BANCO) return;
  banco = await criarBancoDeTeste();
  // Uma conexão por pedido simultâneo, como instâncias diferentes da Vercel.
  pool = new pg.Pool({ connectionString: banco.url, max: 20 });
});
after(async () => {
  if (SEM_BANCO) return;
  await pool?.end();
  await banco?.apagar();
});

interface Resultado {
  aceita: boolean;
  sincronizacao_id: string;
  libera_em: Date;
}
const solicitar = async (cliente: string, janela = 86400): Promise<Resultado> =>
  (await pool.query("select * from public.solicitar_sincronizacao_car($1, $2)", [cliente, janela])).rows[0];

test("10 pedidos simultâneos do mesmo solicitante: só 1 aceito; os 9 recebem a mesma próxima liberação", { skip: SEM_BANCO }, async () => {
  const resultados = await Promise.all(Array.from({ length: 10 }, () => solicitar("usuario-a")));
  const aceitos = resultados.filter((r) => r.aceita);
  const recusados = resultados.filter((r) => !r.aceita);
  assert.equal(aceitos.length, 1);
  assert.equal(recusados.length, 9);
  const liberacao = aceitos[0].libera_em.getTime();
  assert.ok(recusados.every((r) => r.libera_em.getTime() === liberacao), "todos com a mesma próxima liberação");
  assert.ok(recusados.every((r) => r.sincronizacao_id === aceitos[0].sincronizacao_id), "todos apontam para o mesmo pedido");
  const { rows } = await pool.query("select count(*)::int as n from public.car_sincronizacoes where cliente_id = 'usuario-a'");
  assert.equal(rows[0].n, 1, "um único registro no banco");
});

test("solicitantes diferentes não se bloqueiam", { skip: SEM_BANCO }, async () => {
  const [b, c] = await Promise.all([solicitar("usuario-b"), solicitar("usuario-c")]);
  assert.equal(b.aceita, true);
  assert.equal(c.aceita, true);
});

test("passada a janela, um novo pedido é aceito", { skip: SEM_BANCO }, async () => {
  assert.equal((await solicitar("usuario-d", 1)).aceita, true);
  assert.equal((await solicitar("usuario-d", 1)).aceita, false);
  await new Promise((r) => setTimeout(r, 1100));
  assert.equal((await solicitar("usuario-d", 1)).aceita, true);
});

test("pedido nasce como 'solicitada' e simulação; 'concluída' exige protocolo do serviço real", { skip: SEM_BANCO }, async () => {
  const { sincronizacao_id: id } = await solicitar("usuario-e");
  const { rows } = await pool.query("select status, simulacao, protocolo from public.car_sincronizacoes where id = $1", [id]);
  assert.deepEqual(rows[0], { status: "solicitada", simulacao: true, protocolo: null });
  await assert.rejects(pool.query("update public.car_sincronizacoes set status = 'concluida' where id = $1", [id]), /car_concluida_rastreavel/);
  await assert.rejects(
    pool.query("update public.car_sincronizacoes set status = 'concluida', protocolo = 'CAR-1' where id = $1", [id]),
    /car_concluida_rastreavel/,
    "com protocolo, mas ainda marcado como simulação",
  );
  await pool.query("update public.car_sincronizacoes set status = 'concluida', protocolo = 'CAR-1', simulacao = false where id = $1", [id]);
});

test("o navegador (anon e authenticated) não pode pedir sincronização direto no banco", { skip: SEM_BANCO }, async () => {
  const c = await pool.connect();
  try {
    for (const papel of ["anon", "authenticated"]) {
      await c.query("begin");
      await c.query(`set local role ${papel}`);
      await assert.rejects(c.query("select * from public.solicitar_sincronizacao_car('x')"), /permission denied for function/, papel);
      await c.query("rollback");
    }
  } finally {
    c.release();
  }
});
